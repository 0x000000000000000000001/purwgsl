module Purwgsl.Math
  ( sqrt
  , sin
  , cos
  , tan
  , asin
  , acos
  , atan
  , atan2
  , abs
  , minF
  , maxF
  , clampF
  , floor
  , ceil
  , fract
  , pow
  , exp
  , log
  , mix
  , smoothstep
  , sign
  , step
  , saturate
  , modF
  , pack4x8unorm
  , pi
  , tau
  ) where

import Prelude

import Data.Int as Int
import Data.Int.Bits as Bits
import Data.Number as Number
import Purwgsl.Vec (Vec4(..))

sqrt :: Number -> Number
sqrt = Number.sqrt

sin :: Number -> Number
sin = Number.sin

cos :: Number -> Number
cos = Number.cos

tan :: Number -> Number
tan = Number.tan

asin :: Number -> Number
asin = Number.asin

acos :: Number -> Number
acos = Number.acos

atan :: Number -> Number
atan = Number.atan

atan2 :: Number -> Number -> Number
atan2 = Number.atan2

abs :: Number -> Number
abs = Number.abs

minF :: Number -> Number -> Number
minF a b = if a < b then a else b

maxF :: Number -> Number -> Number
maxF a b = if a > b then a else b

clampF :: Number -> Number -> Number -> Number
clampF x lo hi = maxF lo (minF hi x)

floor :: Number -> Number
floor = Number.floor

ceil :: Number -> Number
ceil = Number.ceil

fract :: Number -> Number
fract x = x - Number.floor x

pow :: Number -> Number -> Number
pow = Number.pow

exp :: Number -> Number
exp = Number.exp

log :: Number -> Number
log = Number.log

mix :: Number -> Number -> Number -> Number
mix a b t = a + (b - a) * t

smoothstep :: Number -> Number -> Number -> Number
smoothstep edge0 edge1 x =
  let t = clampF ((x - edge0) / (edge1 - edge0)) 0.0 1.0
  in t * t * (3.0 - 2.0 * t)

sign :: Number -> Number
sign x =
  if x > 0.0 then 1.0
  else if x < 0.0 then -1.0
  else 0.0

step :: Number -> Number -> Number
step edge x =
  if x < edge then 0.0 else 1.0

saturate :: Number -> Number
saturate x = clampF x 0.0 1.0

modF :: Number -> Number -> Number
modF x y = x - y * Number.floor (x / y)

-- | Pack normalized RGBA float4 in `[0, 1]` into 4 little-endian 8-bit unsigned bytes
-- | (`rgba8unorm` layout). Compiles to native WGSL `bitcast<i32>(pack4x8unorm(v))`.
pack4x8unorm :: Vec4 -> Int
pack4x8unorm (Vec4 r g b a) =
  let
    q x = Int.floor (clampF x 0.0 1.0 * 255.0 + 0.5)
    r8 = Bits.and (q r) 255
    g8 = Bits.and (q g) 255
    b8 = Bits.and (q b) 255
    a8 = Bits.and (q a) 255
  in
    Bits.or r8 (Bits.or (Bits.shl g8 8) (Bits.or (Bits.shl b8 16) (Bits.shl a8 24)))

pi :: Number
pi = Number.pi

tau :: Number
tau = Number.tau
