module KernelCases where

import Prelude

import Data.Array as Array
import Data.Int as Int
import Data.Int.Bits (and, shl, shr, xor, zshr)
import Data.Maybe (Maybe(..), fromMaybe)
import Data.Number as Number
import Data.Tuple (Tuple(..))
import Purwgsl.Random (imul)

newtype Score = Score Int

data Mode
  = ModeAdd
  | ModeXor
  | ModeClamp

data IntOp
  = AddI Int Int
  | MulI Int Int
  | ZeroI

data IntList
  = IntNil
  | IntCons Int IntList

type CellParams =
  { factor :: Int
  , bias :: Int
  , mode :: Mode
  , invert :: Boolean
  }

type CellState =
  { val :: Int
  , score :: Score
  , active :: Boolean
  }

-- 1) Simple single-op kernel (hasLoop = false, low cost)
simpleAdd1 :: Int -> Int
simpleAdd1 x = x + 1

-- 2) 64-round 32-bit bit-mixing kernel (hasLoop = true, high cost, bit-exact)
bitmix64 :: Int -> Int
bitmix64 x = go 0 (x + (-1640531527))
  where
  go r h
    | r >= 64 = h
    | otherwise =
        let
          h1 = xor h (zshr h 16)
          h2 = imul h1 2146121005
          h3 = xor h2 (zshr h2 15)
          h4 = imul h3 (-2073254261)
          h5 = xor h4 ((zshr h4 16) + r)
        in
          go (r + 1) h5

-- 3) Signed Euclidean division & modulo edge cases (negative, zero, INT_MIN / -1)
euclidSigned :: Int -> Int
euclidSigned x =
  let
    d1 = div x 3
    m1 = mod x 3
    d2 = div x (-5)
    m2 = mod x (-5)
    dz = div x 0
    mz = mod x 0
    dMinConst = div (-2147483648) (if x == 0 then -1 else 2)
    dMinDyn = div x (if x < -2147483640 then -1 else 2)
    mMinDyn = mod x (if x < -2147483640 then -1 else 2)
  in
    d1 + m1 + d2 + m2 + dz + mz + dMinConst + dMinDyn + mMinDyn

-- 4) Indexed Mandelbrot fixed-point Q12 kernel (mapWithIndex: Int -> Int -> Int)
mandelbrotQ12 :: Int -> Int -> Int
mandelbrotQ12 idx _dummy =
  let
    w = 32
    px = mod idx w
    py = div idx w
    cx = div (px * 12288) w - 8192
    cy = div (py * 12288) w - 6144
  in
    go 0 0 0 cx cy
  where
  go iter zx zy cx cy
    | iter >= 64 = iter
    | otherwise =
        let
          zx2 = shr (zx * zx) 12
          zy2 = shr (zy * zy) 12
        in
          if zx2 + zy2 > 16384 then iter
          else
            let
              nzy = shr (zx * zy) 11 + cy
              nzx = (zx2 - zy2) + cx
            in
              go (iter + 1) nzx nzy cx cy

-- 5) Int -> Boolean (tests outIsBoolAsU32 storage encoding)
isEven :: Int -> Boolean
isEven x = and x 1 == 0

-- 6) Boolean -> Int (tests inIsBoolAsU32 storage decoding)
boolToScore :: Boolean -> Int
boolToScore b = if b then 42 else -7

-- 7) Record + newtype + compact enum + Boolean + uniform captures
stepCell :: CellParams -> CellState -> CellState
stepCell params cell =
  let
    Score s = cell.score
    raw = case params.mode of
      ModeAdd -> cell.val * params.factor + params.bias
      ModeXor -> xor (shl cell.val 1) params.bias
      ModeClamp -> if cell.val > params.bias then params.bias else cell.val
    nextVal = if params.invert then negate raw else raw
    nextScore = Score (s + (if cell.active then nextVal else 1))
  in
    { val: nextVal
    , score: nextScore
    , active: not cell.active
    }

-- 8) Sum ADT with heterogeneous Int payloads -> Int
evalOp :: IntOp -> Int
evalOp = case _ of
  AddI a b -> a + b
  MulI a b -> imul a b
  ZeroI -> 0

-- 9) Rejected by default (allowF32 = false), accepted when allowF32 = true
floatKernel :: Number -> Number
floatKernel x = x * 2.5 + 1.0

-- 10) Rejected: String type
stringKernel :: String -> Int
stringKernel s = if s == "ok" then 1 else 0

-- 11) Rejected: Recursive ADT (must return UsesRecursiveAdt without stack overflow)
listKernel :: IntList -> Int
listKernel = case _ of
  IntNil -> 0
  IntCons h _ -> h

-- 12) Rejected: Partial function (can trap at runtime)
partialKernel :: Partial => Int -> Int
partialKernel x = case x of
  0 -> 1

-- 13) Rejected: Dynamic closure parameter
closureKernel :: (Int -> Int) -> Int -> Int
closureKernel f x = f x

-- 14) Rejected: Top-level direct recursion (not local LetRec tail loop)
topLevelRecKernel :: Int -> Int
topLevelRecKernel n
  | n <= 0 = 0
  | otherwise = n + topLevelRecKernel (n - 1)

-- 15) General flat Int record (non-alphabetical fields) for record range fold & map
type Stats4 =
  { z :: Int
  , a :: Int
  , m :: Int
  , b :: Int
  }

statsRangeItem :: Int -> Stats4
statsRangeItem x =
  let h = bitmix64 x
  in
    { z: and h 1023
    , a: xor h x
    , m: h - 500
    , b: h + 500
    }

statsRangeItemWithParam :: Int -> Int -> Stats4
statsRangeItemWithParam salt x = statsRangeItem (xor x salt)

-- 16) Rejected for record range fold: contains Float64 Number field
mixedFloatRec :: Int -> { x :: Int, y :: Number }
mixedFloatRec i = { x: i + 1, y: 1.5 }

-- 17) Phase 6: Zero-upload range map (with/without index & uniform)
rangeWithIdx :: Int -> Int -> Int -> Int
rangeWithIdx salt idx elem = xor (bitmix64 (elem + salt)) (shl idx 3)

-- 18) Phase 6: 1D stencil with read-only Array Int capture + OOB Maybe/fromMaybe + Array.length
stencil1D :: Array Int -> Int -> Int
stencil1D arr i =
  let
    l = fromMaybe 7 (Array.index arr (i - 1))
    c = case Array.index arr i of
      Just v -> v
      Nothing -> (-3)
    r = fromMaybe 11 (Array.index arr (i + 1))
  in
    l + shl c 1 + r + Array.length arr

-- 19) Phase 6: 2D stencil with uniform width + read-only Array Int capture
stencil2D :: Int -> Array Int -> Int -> Int
stencil2D w grid idx =
  let
    row = div idx w
    col = mod idx w
    center = fromMaybe 0 (Array.index grid idx)
    up = if row > 0 then fromMaybe 0 (Array.index grid ((row - 1) * w + col)) else 0
    down = fromMaybe 0 (Array.index grid ((row + 1) * w + col))
    left = if col > 0 then fromMaybe 0 (Array.index grid (row * w + (col - 1))) else 0
    right = if col + 1 < w then fromMaybe 0 (Array.index grid (row * w + (col + 1))) else 0
  in
    shl center 2 - up - down - left - right

-- 20) Phase 6: LUT lookup (also tests empty LUT len == 0 -> Nothing -> fallback)
lutLookup :: Array Int -> Int -> Int
lutLookup lut x =
  case Array.index lut x of
    Just v -> v + 100
    Nothing -> (-999) + Array.length lut

-- 21) Phase 6: Small integer MatMul (2 captured Array Int buffers + uniform N + local tail loop)
matMulCell :: Int -> Array Int -> Array Int -> Int -> Int
matMulCell n a b idx =
  let
    row = div idx n
    col = mod idx n
  in
    go 0 0 row col
  where
  go k acc row col
    | k >= n = acc
    | otherwise =
        let
          av = fromMaybe 0 (Array.index a (row * n + k))
          bv = fromMaybe 0 (Array.index b (k * n + col))
        in
          go (k + 1) (acc + imul av bv) row col

-- 22) Phase 6: Tree level join (mapWithIndex + read-only Array Int capture, tests aliasing too)
treeAuditElem :: Array Int -> Int -> Int -> Int
treeAuditElem prev i stored =
  let
    l = fromMaybe 0 (Array.index prev (shl i 1))
    r = fromMaybe 0 (Array.index prev (shl i 1 + 1))
    m = xor (imul (l + 17) 31) r
  in
    m + xor m stored

-- 23) Phase 6: Rejected captures (Array Number, Array String, >4 array captures)
badNumArrCap :: Array Number -> Int -> Int
badNumArrCap xs i = Array.length xs + i

badStrArrCap :: Array String -> Int -> Int
badStrArrCap xs i = Array.length xs + i

tooManyArrCaps :: Array Int -> Array Int -> Array Int -> Array Int -> Array Int -> Int -> Int
tooManyArrCaps a b c d e i =
  fromMaybe 0 (Array.index a i)
    + fromMaybe 0 (Array.index b i)
    + fromMaybe 0 (Array.index c i)
    + fromMaybe 0 (Array.index d i)
    + fromMaybe 0 (Array.index e i)

-- 24) Phase 6: Constant-bounded LetRec unrolling + constant LUT fold + simultaneous multi-var swap
smallLut :: Int -> Int
smallLut = case _ of
  0 -> 0x13579
  1 -> 0x2468a
  2 -> 0x3579b
  3 -> 0x468ac
  4 -> 0x579bd
  5 -> 0x68ace
  6 -> 0x79bdf
  _ -> 0x8ace0

unrollLutSwap :: Int -> Int
unrollLutSwap seed = go 0 seed (xor seed 0x5555)
  where
  go k a b
    | k >= 8 = xor a (shl b 1)
    | otherwise =
        let
          kVal = smallLut k
          nextA = xor b (a + kVal)
          nextB = xor a (zshr b 3)
        in
          go (k + 1) nextA nextB

-- 25) Phase 9.1: zipWith & zipFold kernels (Int/Bool output, uniform params, float rejection)
zipMix :: Int -> Int -> Int
zipMix a b = xor (imul (a + 17) (b - 3)) (zshr (a + b) 5)

zipWithParam :: Int -> Int -> Int -> Int
zipWithParam k a b = imul k (xor a b) + (a - b)

zipLt :: Int -> Int -> Boolean
zipLt a b = (a * 3 + 1) < (b * 2 - 5)

zipFloatReject :: Number -> Number -> Number
zipFloatReject a b = a * b + 1.0

-- 26) Phase 9.2: filter & mapMaybe stream compaction kernels
filterPredParam :: Int -> Int -> Boolean
filterPredParam thresh x = (xor (imul x (-1640531535)) (zshr x 13)) > thresh

mapMaybeParam :: Int -> Int -> Maybe Int
mapMaybeParam thresh x =
  let h = xor (imul x 1664525) (zshr x 11)
  in if h > thresh then Just (h + x) else Nothing

-- 27) Phase 9.6: Shared-memory atomic histogram bucket functions (unweighted, param, OOB, weighted Tuple)
histBucket :: Int -> Int
histBucket x =
  let h = xor (imul x 1664525 + 1013904223) (zshr x 7)
  in if and h 15 == 0 then -1 else if and h 15 == 1 then 999 else and h 63

histBucketParam :: Int -> Int -> Int
histBucketParam mask x = and (xor (imul x 13) (zshr x 4)) mask

histWeighted :: Int -> Tuple Int Int
histWeighted x =
  let b = and (xor x (zshr x 5)) 31
      w = if and x 1 == 0 then 3 else -2
  in Tuple b w

-- 28) Phase 11.1: Native SHADER_F64 kernels (element-wise f64, Number -> Int projection, transcendental reject)
f64Poly :: Number -> Number
f64Poly x =
  let a = Number.abs x + 1.0
      s = Number.sqrt a
  in (s * x - 0.5) / (a + 0.25)

f64RangeToInt :: Int -> Int
f64RangeToInt i =
  let x = Int.toNumber i * 0.01 - 1.5
      y = x * x + 0.25
  in if y <= 4.0 then Int.floor (y * 100.0) else 0

f64SinReject :: Number -> Number
f64SinReject x = Number.sin x + 1.0
