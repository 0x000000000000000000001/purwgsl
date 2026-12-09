module BitonicScan
  ( SortOrder(..)
  , ScanOp(..)
  , SortItem
  , SortParams
  , ScanParams
  , VisParams
  , QuadVertex
  , VisVaryings
  , loadBitonic
  , stepBitonic
  , storeBitonic
  , stepBitonicGlobal
  , loadScan
  , stepScan
  , storeScan
  , stepScanCombine
  , vsSortVis
  , vsScanVis
  , fsSortVis
  , module Purwgsl.Workgroup
  , module Purwgsl.FixedArray
  , module Purwgsl.Random
  ) where

import Prelude

import Data.Int as Int
import Data.Int.Bits as Bits
import Purwgsl.Buffer as Buffer
import Purwgsl.FixedArray (FixedArray, at, fromArray)
import Purwgsl.Math as Math
import Purwgsl.Random (pcgHash, rand01)
import Purwgsl.Vec (Vec2(..), Vec3(..), Vec3i(..), Vec4, add3, clamp3, mix3, scale3, vec3, vec4)
import Purwgsl.Workgroup (WorkgroupInfo, runWorkgroup)

-- | Sort ordering strategies compiled directly to WGSL `switch (params.order.tag)`.
data SortOrder
  = Ascending Number
  | Descending Number
  | WaveSplit Number

-- | Parallel prefix scan operators compiled directly to WGSL `switch (params.op.tag)`.
data ScanOp
  = InclusiveSum Number
  | ExclusiveSum Number
  | PrefixMax Number

-- | Key-value item stored in GPU global storage buffers AND `var<workgroup>` shared tiles.
type SortItem =
  { key :: Number
  , value :: Int
  }

-- | Uniforms for both local `var<workgroup>` bitonic passes and global merge passes.
-- | - `roundOffset`: 0 for full 36-round local sort (`k=2..256`); 28 for 8-round local merge (`j=128..1`)
-- | - `rounds`: number of synchronized `workgroupBarrier()` rounds executed inside `var<workgroup>`
-- | - `globalBlock`: active global bitonic block size `k` (0 during initial local sort, >=512 during merge)
-- | - `globalStride`: active compare-swap partner distance `j` for global passes (`j >= 256`)
type SortParams =
  { order :: SortOrder
  , roundOffset :: Int
  , rounds :: Int
  , globalBlock :: Int
  , globalStride :: Int
  , totalCount :: Int
  }

-- | Uniforms for `var<workgroup>` parallel prefix scan & hierarchical multi-block combine.
type ScanParams =
  { op :: ScanOp
  , rounds :: Int
  , mode :: Int -- 0 = workgroup scan, 1 = extract block totals, 2 = add scanned block offsets
  , dataLen :: Int
  , totalsOffset :: Int
  , blockSize :: Int
  }

-- | Uniforms for the zero-copy instanced GPU spectrum/bar visualizer.
type VisParams =
  { visMode :: Int -- 0 = Rainbow Spectrum Bars, 1 = 2D Color Tapestry Grid, 2 = Prefix Scan Curve
  , count :: Int
  , maxVal :: Number
  , time :: Number
  }

type QuadVertex =
  { pos :: Vec2
  }

type VisVaryings =
  { clipPos :: Vec4
  , color :: Vec3
  , uv :: Vec2
  }

-- =============================================================================
-- COMPILE-TIME BITONIC NETWORK SCHEDULE (`array<i32, 36>` via Purwgsl.FixedArray)
-- =============================================================================

bitonicLocalK :: FixedArray "36" Int
bitonicLocalK = fromArray
  [ 2
  , 4, 4
  , 8, 8, 8
  , 16, 16, 16, 16
  , 32, 32, 32, 32, 32
  , 64, 64, 64, 64, 64, 64
  , 128, 128, 128, 128, 128, 128, 128
  , 256, 256, 256, 256, 256, 256, 256, 256
  ]

bitonicLocalJ :: FixedArray "36" Int
bitonicLocalJ = fromArray
  [ 1
  , 2, 1
  , 4, 2, 1
  , 8, 4, 2, 1
  , 16, 8, 4, 2, 1
  , 32, 16, 8, 4, 2, 1
  , 64, 32, 16, 8, 4, 2, 1
  , 128, 64, 32, 16, 8, 4, 2, 1
  ]

-- | Determine desired sort direction at global index `gIdx` for bitonic stage size `k`.
-- | Note: for any compare-swap partner `gIdx ^ j` with `j < k` (both powers of 2),
-- | bit `k` is identical on both partners, so both threads always agree on direction.
wantAscending :: SortOrder -> Int -> Int -> Boolean
wantAscending order gIdx k =
  let
    bitK = Bits.and gIdx k /= 0
  in
    case order of
      Ascending _ -> not bitK
      Descending _ -> bitK
      WaveSplit _ -> not bitK

isWaveSplit :: SortOrder -> Boolean
isWaveSplit order = case order of
  WaveSplit _ -> true
  _ -> false

pickItem :: SortItem -> SortItem -> Boolean -> Boolean -> SortItem
pickItem a b isLeft asc =
  let
    aLess = if a.key == b.key then a.value < b.value else a.key < b.key
    takeMin = (isLeft && asc) || (not isLeft && not asc)
  in
    if takeMin then
      (if aLess then a else b)
    else
      (if aLess then b else a)

-- =============================================================================
-- SHADER 1: WORKGROUP SHARED-MEMORY BITONIC SORT (`var<workgroup>` + `workgroupBarrier`)
--   256 elements per workgroup sorted completely on-chip in 36 barrier rounds
--   (or 8 final merge rounds `j = 128..1` when merging larger blocks `k >= 512`)!
-- =============================================================================

loadBitonic :: SortParams -> Array SortItem -> WorkgroupInfo -> SortItem
loadBitonic _ bufIn info =
  let
    gIdx = case info.globalId of Vec3i x _ _ -> x
    n = Buffer.length bufIn
  in
    if gIdx < n then
      Buffer.index bufIn gIdx
    else
      { key: 1.0e20, value: 2147483647 }

stepBitonic :: SortParams -> Int -> Array SortItem -> WorkgroupInfo -> SortItem
stepBitonic params round shared info =
  let
    rIdx = params.roundOffset + round
    lIdx = info.localIndex
    gIdx = case info.globalId of Vec3i x _ _ -> x
    j = at bitonicLocalJ rIdx
    kLocal = at bitonicLocalK rIdx
    kEff = if params.globalBlock > 0 then params.globalBlock else kLocal
    partner = Bits.xor lIdx j
    me = Buffer.index shared lIdx
    other = Buffer.index shared partner
    asc = wantAscending params.order gIdx kEff
  in
    if isWaveSplit params.order && kEff >= params.totalCount then
      me
    else
      pickItem me other (lIdx < partner) asc

storeBitonic :: SortParams -> Array SortItem -> WorkgroupInfo -> SortItem
storeBitonic _ shared info =
  Buffer.index shared info.localIndex

-- =============================================================================
-- SHADER 2: GLOBAL BITONIC MERGE STEP (for partner strides `j >= 256`)
-- =============================================================================

stepBitonicGlobal :: SortParams -> Array SortItem -> Int -> SortItem
stepBitonicGlobal params bufIn idx =
  let
    j = params.globalStride
    k = params.globalBlock
    partner = Bits.xor idx j
    n = Buffer.length bufIn
    me = Buffer.index bufIn idx
  in
    if isWaveSplit params.order && k >= params.totalCount then
      me
    else if partner >= 0 && partner < n then
      let
        other = Buffer.index bufIn partner
        asc = wantAscending params.order idx k
      in
        pickItem me other (idx < partner) asc
    else
      me

-- =============================================================================
-- SHADER 3: WORKGROUP SHARED-MEMORY PARALLEL PREFIX SCAN (`var<workgroup>` + `workgroupBarrier`)
--   Computes InclusiveSum, ExclusiveSum, or PrefixMax over 256-element tiles on-chip!
-- =============================================================================

scanIdentity :: ScanOp -> Number
scanIdentity op = case op of
  InclusiveSum _ -> 0.0
  ExclusiveSum _ -> 0.0
  PrefixMax _ -> -1.0e20

scanCombineOp :: ScanOp -> Number -> Number -> Number
scanCombineOp op a b = case op of
  InclusiveSum _ -> a + b
  ExclusiveSum _ -> a + b
  PrefixMax _ -> Math.maxF a b

loadScan :: ScanParams -> Array Number -> WorkgroupInfo -> Number
loadScan params bufIn info =
  let
    gIdx = case info.globalId of Vec3i x _ _ -> x
    n = Buffer.length bufIn
  in
    if gIdx < params.dataLen && gIdx < n then
      Buffer.index bufIn gIdx
    else
      scanIdentity params.op

stepScan :: ScanParams -> Int -> Array Number -> WorkgroupInfo -> Number
stepScan params round shared info =
  let
    lIdx = info.localIndex
    stride = Bits.shl 1 round
    cur = Buffer.index shared lIdx
  in
    if lIdx >= stride then
      let prev = Buffer.index shared (lIdx - stride)
      in scanCombineOp params.op prev cur
    else
      cur

storeScan :: ScanParams -> Array Number -> WorkgroupInfo -> Number
storeScan params shared info =
  let
    lIdx = info.localIndex
  in
    case params.op of
      ExclusiveSum _ ->
        -- Single-block mode (mode == 0) shifts right by 1 immediately;
        -- multi-block mode (mode == 3) keeps inclusive tile sums so block totals stay exact.
        if params.mode == 0 then
          (if lIdx == 0 then 0.0 else Buffer.index shared (lIdx - 1))
        else
          Buffer.index shared lIdx
      _ ->
        Buffer.index shared lIdx

-- =============================================================================
-- SHADER 4: HIERARCHICAL MULTI-BLOCK SCAN COMBINE (up to 1,048,576 elements!)
--   Operates on one contiguous storage buffer:
--     `buf[0 .. dataLen-1]` = scanned workgroup tiles (inclusive per tile)
--     `buf[totalsOffset ..]` = scanned block totals (inclusive prefix of totals)
-- =============================================================================

stepScanCombine :: ScanParams -> Array Number -> Int -> Number
stepScanCombine params bufIn idx =
  let
    bs = if params.blockSize < 1 then 256 else params.blockSize
    cur = Buffer.index bufIn idx
  in
    if params.mode == 1 then
      -- Mode 1: Copy each block's final inclusive total into the totals slice `[totalsOffset..]`
      let
        numBlocks = params.dataLen / bs
        blockIdx = idx - params.totalsOffset
      in
        if blockIdx >= 0 && blockIdx < numBlocks then
          let
            lastElemIdx = (blockIdx + 1) * bs - 1
          in
            Buffer.index bufIn lastElemIdx
        else
          cur
    else
      -- Mode 2: Combine block prefix offsets into every element of `[0 .. dataLen-1]`
      if idx < params.dataLen then
        case params.op of
          ExclusiveSum _ ->
            if idx == 0 then
              0.0
            else
              let
                prevIdx = idx - 1
                prevBlock = prevIdx / bs
                prevVal = Buffer.index bufIn prevIdx
              in
                if prevBlock > 0 then
                  Buffer.index bufIn (params.totalsOffset + prevBlock - 1) + prevVal
                else
                  prevVal
          _ ->
            let
              blockIdx = idx / bs
            in
              if blockIdx > 0 then
                let blockOffset = Buffer.index bufIn (params.totalsOffset + blockIdx - 1)
                in scanCombineOp params.op blockOffset cur
              else
                cur
      else
        cur

-- =============================================================================
-- SHADER 5: ZERO-COPY INSTANCED GPU SPECTRUM / TAPESTRY / SCAN VISUALIZER
-- =============================================================================

spectrumColor :: Number -> Vec3
spectrumColor tRaw =
  let
    t = Math.clampF tRaw 0.0 1.0
    -- Lush perceptual rainbow spectrum (indigo -> cyan -> emerald -> gold -> coral -> magenta)
    r = 0.52 + 0.48 * Math.cos (6.283185 * (t * 0.85 + 0.02))
    g = 0.52 + 0.48 * Math.cos (6.283185 * (t * 0.85 + 0.34))
    b = 0.54 + 0.46 * Math.cos (6.283185 * (t * 0.85 + 0.67))
  in
    clamp3 (vec3 r g b) (vec3 0.0 0.0 0.0) (vec3 1.0 1.0 1.0)

vsSortVis :: VisParams -> Array SortItem -> Int -> QuadVertex -> VisVaryings
vsSortVis params items iid v =
  let
    n = Math.maxF 1.0 (Int.toNumber params.count)
    totalBuf = Buffer.length items
    -- Subsample evenly across the full sorted buffer (e.g. 262,144 elements mapped to 1,024..4,096 crisp bars!)
    sampleIdx = Int.floor ((Int.toNumber iid / n) * Int.toNumber totalBuf)
    clampedIdx = if sampleIdx >= totalBuf then totalBuf - 1 else if sampleIdx < 0 then 0 else sampleIdx
    item = Buffer.index items clampedIdx
    normKey = Math.clampF (item.key / Math.maxF 0.0001 params.maxVal) 0.0 1.0
    lx = case v.pos of Vec2 x _ -> x
    ly = case v.pos of Vec2 _ y -> y

    geom =
      if params.visMode == 1 then
        -- 2D Color Tapestry Grid (64x64 = 4,096 luminous sorted tiles!)
        let
          cols = 64
          row = iid / cols
          col = iid - row * cols
          cellW = 1.88 / Int.toNumber cols
          cellH = 1.62 / Int.toNumber cols
          cx = -0.94 + (Int.toNumber col + 0.5) * cellW
          cy = 0.80 - (Int.toNumber row + 0.5) * cellH
          px = cx + (lx - 0.5) * cellW * 0.92
          py = cy + (ly - 0.5) * cellH * 0.92
        in
          { x: px, y: py, col: spectrumColor normKey }
      else if params.visMode == 2 then
        -- Parallel Prefix Scan Curve + glowing area fill
        let
          barW = 1.90 / n
          x0 = -0.95 + Int.toNumber iid * barW
          h = 0.04 + normKey * 1.54
          px = x0 + lx * barW * 1.15
          py = -0.82 + ly * h
          cLo = vec3 0.08 0.36 0.84
          cHi = vec3 0.30 0.96 0.88
          c = mix3 cLo cHi (Math.clampF (ly * 0.85 + normKey * 0.25) 0.0 1.0)
        in
          { x: px, y: py, col: c }
      else
        -- Classic Glowing Rainbow Spectrum Height Bars!
        let
          barW = 1.92 / n
          x0 = -0.96 + Int.toNumber iid * barW
          h = 0.06 + normKey * 1.56
          px = x0 + lx * barW * 0.88
          py = -0.82 + ly * h
          baseCol = spectrumColor normKey
          c = mix3 (scale3 0.55 baseCol) (add3 (scale3 0.88 baseCol) (vec3 0.16 0.16 0.20)) ly
        in
          { x: px, y: py, col: c }
  in
    { clipPos: vec4 geom.x geom.y 0.0 1.0
    , color: geom.col
    , uv: v.pos
    }

fsSortVis :: VisParams -> VisVaryings -> Vec4
fsSortVis _ v =
  let
    vy = case v.uv of Vec2 _ y -> y
    tipGlow = Math.smoothstep 0.88 1.0 vy * 0.28
    c = clamp3 (add3 v.color (vec3 tipGlow tipGlow tipGlow)) (vec3 0.0 0.0 0.0) (vec3 1.0 1.0 1.0)
  in
    vec4 (case c of Vec3 r _ _ -> r) (case c of Vec3 _ g _ -> g) (case c of Vec3 _ _ b -> b) 1.0

-- =============================================================================
-- SHADER 6: ZERO-COPY INSTANCED GPU PREFIX SCAN CURVE VISUALIZER (`array<f32>`)
-- =============================================================================

vsScanVis :: VisParams -> Array Number -> Int -> QuadVertex -> VisVaryings
vsScanVis params vals iid v =
  let
    n = Math.maxF 1.0 (Int.toNumber params.count)
    totalBuf = Buffer.length vals
    sampleIdx = Int.floor ((Int.toNumber iid / n) * Int.toNumber totalBuf)
    clampedIdx = if sampleIdx >= totalBuf then totalBuf - 1 else if sampleIdx < 0 then 0 else sampleIdx
    rawVal = Buffer.index vals clampedIdx
    normVal = Math.clampF (rawVal / Math.maxF 0.0001 params.maxVal) 0.0 1.0
    lx = case v.pos of Vec2 x _ -> x
    ly = case v.pos of Vec2 _ y -> y
    barW = 1.92 / n
    x0 = -0.96 + Int.toNumber iid * barW
    h = 0.03 + normVal * 1.58
    px = x0 + lx * barW * 1.12
    py = -0.82 + ly * h
    cLo =
      if params.visMode == 1 then vec3 0.14 0.18 0.36
      else vec3 0.06 0.32 0.78
    cHi =
      if params.visMode == 1 then vec3 0.48 0.64 0.98
      else vec3 0.24 0.98 0.86
    c = mix3 cLo cHi (Math.clampF (ly * 0.80 + normVal * 0.30) 0.0 1.0)
  in
    { clipPos: vec4 px py 0.0 1.0
    , color: c
    , uv: v.pos
    }
