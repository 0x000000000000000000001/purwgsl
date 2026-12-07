module Purwgsl.Math
  ( sqrt
  , sin
  , cos
  , tan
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
  , pi
  , tau
  ) where

import Prelude

import Data.Number as Number

sqrt :: Number -> Number
sqrt = Number.sqrt

sin :: Number -> Number
sin = Number.sin

cos :: Number -> Number
cos = Number.cos

tan :: Number -> Number
tan = Number.tan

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

pi :: Number
pi = Number.pi

tau :: Number
tau = Number.tau
