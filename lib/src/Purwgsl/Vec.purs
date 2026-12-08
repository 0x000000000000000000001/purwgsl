module Purwgsl.Vec
  ( Vec2(..)
  , Vec3(..)
  , Vec4(..)
  , Vec2i(..)
  , Vec2u(..)
  , vec2
  , vec2X
  , vec2Y
  , add2
  , sub2
  , mul2
  , scale2
  , dot2
  , length2
  , normalize2
  , mix2
  , neg2
  , abs2
  , min2
  , max2
  , vec3
  , vec3X
  , vec3Y
  , vec3Z
  , add3
  , sub3
  , mul3
  , scale3
  , dot3
  , cross3
  , length3
  , normalize3
  , mix3
  , neg3
  , abs3
  , min3
  , max3
  , clamp3
  , reflect3
  , pow3
  , vec4
  , vec4X
  , vec4Y
  , vec4Z
  , vec4W
  , add4
  , sub4
  , mul4
  , scale4
  , dot4
  , length4
  , mix4
  , vec2i
  , vec2iX
  , vec2iY
  , add2i
  , sub2i
  , mul2i
  , scale2i
  , vec2u
  , vec2uX
  , vec2uY
  , add2u
  , sub2u
  , mul2u
  , Vec3i(..)
  , vec3i
  , vec3iX
  , vec3iY
  , vec3iZ
  , add3i
  , sub3i
  , mul3i
  , scale3i
  , Vec3u(..)
  , vec3u
  , vec3uX
  , vec3uY
  , vec3uZ
  , add3u
  , sub3u
  , mul3u
  ) where

import Prelude

import Data.Number as Number

-- | 2D float vector. Compiles to native WGSL `vec2<f32>` on GPU and runs as a
-- | plain algebraic data type on CPU (JS).
data Vec2 = Vec2 Number Number

derive instance Eq Vec2

vec2 :: Number -> Number -> Vec2
vec2 = Vec2

vec2X :: Vec2 -> Number
vec2X (Vec2 x _) = x

vec2Y :: Vec2 -> Number
vec2Y (Vec2 _ y) = y

add2 :: Vec2 -> Vec2 -> Vec2
add2 (Vec2 x1 y1) (Vec2 x2 y2) = Vec2 (x1 + x2) (y1 + y2)

sub2 :: Vec2 -> Vec2 -> Vec2
sub2 (Vec2 x1 y1) (Vec2 x2 y2) = Vec2 (x1 - x2) (y1 - y2)

mul2 :: Vec2 -> Vec2 -> Vec2
mul2 (Vec2 x1 y1) (Vec2 x2 y2) = Vec2 (x1 * x2) (y1 * y2)

scale2 :: Number -> Vec2 -> Vec2
scale2 s (Vec2 x y) = Vec2 (x * s) (y * s)

dot2 :: Vec2 -> Vec2 -> Number
dot2 (Vec2 x1 y1) (Vec2 x2 y2) = x1 * x2 + y1 * y2

length2 :: Vec2 -> Number
length2 (Vec2 x y) = Number.sqrt (x * x + y * y)

normalize2 :: Vec2 -> Vec2
normalize2 v@(Vec2 x y) =
  let len = length2 v
  in if len == 0.0 then Vec2 0.0 0.0 else Vec2 (x / len) (y / len)

mix2 :: Vec2 -> Vec2 -> Number -> Vec2
mix2 (Vec2 x1 y1) (Vec2 x2 y2) t =
  Vec2 (x1 + (x2 - x1) * t) (y1 + (y2 - y1) * t)

neg2 :: Vec2 -> Vec2
neg2 (Vec2 x y) = Vec2 (negate x) (negate y)

abs2 :: Vec2 -> Vec2
abs2 (Vec2 x y) = Vec2 (Number.abs x) (Number.abs y)

min2 :: Vec2 -> Vec2 -> Vec2
min2 (Vec2 x1 y1) (Vec2 x2 y2) =
  Vec2 (if x1 < x2 then x1 else x2) (if y1 < y2 then y1 else y2)

max2 :: Vec2 -> Vec2 -> Vec2
max2 (Vec2 x1 y1) (Vec2 x2 y2) =
  Vec2 (if x1 > x2 then x1 else x2) (if y1 > y2 then y1 else y2)

-- | 3D float vector. Compiles to native WGSL `vec3<f32>` on GPU.
data Vec3 = Vec3 Number Number Number

derive instance Eq Vec3

vec3 :: Number -> Number -> Number -> Vec3
vec3 = Vec3

vec3X :: Vec3 -> Number
vec3X (Vec3 x _ _) = x

vec3Y :: Vec3 -> Number
vec3Y (Vec3 _ y _) = y

vec3Z :: Vec3 -> Number
vec3Z (Vec3 _ _ z) = z

add3 :: Vec3 -> Vec3 -> Vec3
add3 (Vec3 x1 y1 z1) (Vec3 x2 y2 z2) = Vec3 (x1 + x2) (y1 + y2) (z1 + z2)

sub3 :: Vec3 -> Vec3 -> Vec3
sub3 (Vec3 x1 y1 z1) (Vec3 x2 y2 z2) = Vec3 (x1 - x2) (y1 - y2) (z1 - z2)

mul3 :: Vec3 -> Vec3 -> Vec3
mul3 (Vec3 x1 y1 z1) (Vec3 x2 y2 z2) = Vec3 (x1 * x2) (y1 * y2) (z1 * z2)

scale3 :: Number -> Vec3 -> Vec3
scale3 s (Vec3 x y z) = Vec3 (x * s) (y * s) (z * s)

dot3 :: Vec3 -> Vec3 -> Number
dot3 (Vec3 x1 y1 z1) (Vec3 x2 y2 z2) = x1 * x2 + y1 * y2 + z1 * z2

cross3 :: Vec3 -> Vec3 -> Vec3
cross3 (Vec3 x1 y1 z1) (Vec3 x2 y2 z2) =
  Vec3 (y1 * z2 - z1 * y2) (z1 * x2 - x1 * z2) (x1 * y2 - y1 * x2)

length3 :: Vec3 -> Number
length3 (Vec3 x y z) = Number.sqrt (x * x + y * y + z * z)

normalize3 :: Vec3 -> Vec3
normalize3 v@(Vec3 x y z) =
  let len = length3 v
  in if len == 0.0 then Vec3 0.0 0.0 0.0 else Vec3 (x / len) (y / len) (z / len)

mix3 :: Vec3 -> Vec3 -> Number -> Vec3
mix3 (Vec3 x1 y1 z1) (Vec3 x2 y2 z2) t =
  Vec3 (x1 + (x2 - x1) * t) (y1 + (y2 - y1) * t) (z1 + (z2 - z1) * t)

neg3 :: Vec3 -> Vec3
neg3 (Vec3 x y z) = Vec3 (negate x) (negate y) (negate z)

abs3 :: Vec3 -> Vec3
abs3 (Vec3 x y z) = Vec3 (Number.abs x) (Number.abs y) (Number.abs z)

min3 :: Vec3 -> Vec3 -> Vec3
min3 (Vec3 x1 y1 z1) (Vec3 x2 y2 z2) =
  Vec3
    (if x1 < x2 then x1 else x2)
    (if y1 < y2 then y1 else y2)
    (if z1 < z2 then z1 else z2)

max3 :: Vec3 -> Vec3 -> Vec3
max3 (Vec3 x1 y1 z1) (Vec3 x2 y2 z2) =
  Vec3
    (if x1 > x2 then x1 else x2)
    (if y1 > y2 then y1 else y2)
    (if z1 > z2 then z1 else z2)

clamp3 :: Vec3 -> Vec3 -> Vec3 -> Vec3
clamp3 v lo hi = max3 lo (min3 hi v)

reflect3 :: Vec3 -> Vec3 -> Vec3
reflect3 i n = sub3 i (scale3 (2.0 * dot3 n i) n)

pow3 :: Vec3 -> Vec3 -> Vec3
pow3 (Vec3 x1 y1 z1) (Vec3 x2 y2 z2) =
  Vec3 (Number.pow x1 x2) (Number.pow y1 y2) (Number.pow z1 z2)

-- | 4D float vector. Compiles to native WGSL `vec4<f32>` on GPU.
data Vec4 = Vec4 Number Number Number Number

derive instance Eq Vec4

vec4 :: Number -> Number -> Number -> Number -> Vec4
vec4 = Vec4

vec4X :: Vec4 -> Number
vec4X (Vec4 x _ _ _) = x

vec4Y :: Vec4 -> Number
vec4Y (Vec4 _ y _ _) = y

vec4Z :: Vec4 -> Number
vec4Z (Vec4 _ _ z _) = z

vec4W :: Vec4 -> Number
vec4W (Vec4 _ _ _ w) = w

add4 :: Vec4 -> Vec4 -> Vec4
add4 (Vec4 x1 y1 z1 w1) (Vec4 x2 y2 z2 w2) = Vec4 (x1 + x2) (y1 + y2) (z1 + z2) (w1 + w2)

sub4 :: Vec4 -> Vec4 -> Vec4
sub4 (Vec4 x1 y1 z1 w1) (Vec4 x2 y2 z2 w2) = Vec4 (x1 - x2) (y1 - y2) (z1 - z2) (w1 - w2)

mul4 :: Vec4 -> Vec4 -> Vec4
mul4 (Vec4 x1 y1 z1 w1) (Vec4 x2 y2 z2 w2) = Vec4 (x1 * x2) (y1 * y2) (z1 * z2) (w1 * w2)

scale4 :: Number -> Vec4 -> Vec4
scale4 s (Vec4 x y z w) = Vec4 (x * s) (y * s) (z * s) (w * s)

dot4 :: Vec4 -> Vec4 -> Number
dot4 (Vec4 x1 y1 z1 w1) (Vec4 x2 y2 z2 w2) = x1 * x2 + y1 * y2 + z1 * z2 + w1 * w2

length4 :: Vec4 -> Number
length4 (Vec4 x y z w) = Number.sqrt (x * x + y * y + z * z + w * w)

mix4 :: Vec4 -> Vec4 -> Number -> Vec4
mix4 (Vec4 x1 y1 z1 w1) (Vec4 x2 y2 z2 w2) t =
  Vec4 (x1 + (x2 - x1) * t) (y1 + (y2 - y1) * t) (z1 + (z2 - z1) * t) (w1 + (w2 - w1) * t)

-- | 2D signed integer vector. Compiles to native WGSL `vec2<i32>` on GPU.
data Vec2i = Vec2i Int Int

derive instance Eq Vec2i

vec2i :: Int -> Int -> Vec2i
vec2i = Vec2i

vec2iX :: Vec2i -> Int
vec2iX (Vec2i x _) = x

vec2iY :: Vec2i -> Int
vec2iY (Vec2i _ y) = y

add2i :: Vec2i -> Vec2i -> Vec2i
add2i (Vec2i x1 y1) (Vec2i x2 y2) = Vec2i (x1 + x2) (y1 + y2)

sub2i :: Vec2i -> Vec2i -> Vec2i
sub2i (Vec2i x1 y1) (Vec2i x2 y2) = Vec2i (x1 - x2) (y1 - y2)

mul2i :: Vec2i -> Vec2i -> Vec2i
mul2i (Vec2i x1 y1) (Vec2i x2 y2) = Vec2i (x1 * x2) (y1 * y2)

scale2i :: Int -> Vec2i -> Vec2i
scale2i s (Vec2i x y) = Vec2i (x * s) (y * s)

-- | 2D unsigned integer vector. Compiles to native WGSL `vec2<u32>` on GPU.
data Vec2u = Vec2u Int Int

derive instance Eq Vec2u

vec2u :: Int -> Int -> Vec2u
vec2u = Vec2u

vec2uX :: Vec2u -> Int
vec2uX (Vec2u x _) = x

vec2uY :: Vec2u -> Int
vec2uY (Vec2u _ y) = y

add2u :: Vec2u -> Vec2u -> Vec2u
add2u (Vec2u x1 y1) (Vec2u x2 y2) = Vec2u (x1 + x2) (y1 + y2)

sub2u :: Vec2u -> Vec2u -> Vec2u
sub2u (Vec2u x1 y1) (Vec2u x2 y2) = Vec2u (x1 - x2) (y1 - y2)

mul2u :: Vec2u -> Vec2u -> Vec2u
mul2u (Vec2u x1 y1) (Vec2u x2 y2) = Vec2u (x1 * x2) (y1 * y2)

-- | 3D signed integer vector. Compiles to native WGSL `vec3<i32>` on GPU.
data Vec3i = Vec3i Int Int Int

derive instance Eq Vec3i

vec3i :: Int -> Int -> Int -> Vec3i
vec3i = Vec3i

vec3iX :: Vec3i -> Int
vec3iX (Vec3i x _ _) = x

vec3iY :: Vec3i -> Int
vec3iY (Vec3i _ y _) = y

vec3iZ :: Vec3i -> Int
vec3iZ (Vec3i _ _ z) = z

add3i :: Vec3i -> Vec3i -> Vec3i
add3i (Vec3i x1 y1 z1) (Vec3i x2 y2 z2) = Vec3i (x1 + x2) (y1 + y2) (z1 + z2)

sub3i :: Vec3i -> Vec3i -> Vec3i
sub3i (Vec3i x1 y1 z1) (Vec3i x2 y2 z2) = Vec3i (x1 - x2) (y1 - y2) (z1 - z2)

mul3i :: Vec3i -> Vec3i -> Vec3i
mul3i (Vec3i x1 y1 z1) (Vec3i x2 y2 z2) = Vec3i (x1 * x2) (y1 * y2) (z1 * z2)

scale3i :: Int -> Vec3i -> Vec3i
scale3i s (Vec3i x y z) = Vec3i (x * s) (y * s) (z * s)

-- | 3D unsigned integer vector. Compiles to native WGSL `vec3<u32>` on GPU.
data Vec3u = Vec3u Int Int Int

derive instance Eq Vec3u

vec3u :: Int -> Int -> Int -> Vec3u
vec3u = Vec3u

vec3uX :: Vec3u -> Int
vec3uX (Vec3u x _ _) = x

vec3uY :: Vec3u -> Int
vec3uY (Vec3u _ y _) = y

vec3uZ :: Vec3u -> Int
vec3uZ (Vec3u _ _ z) = z

add3u :: Vec3u -> Vec3u -> Vec3u
add3u (Vec3u x1 y1 z1) (Vec3u x2 y2 z2) = Vec3u (x1 + x2) (y1 + y2) (z1 + z2)

sub3u :: Vec3u -> Vec3u -> Vec3u
sub3u (Vec3u x1 y1 z1) (Vec3u x2 y2 z2) = Vec3u (x1 - x2) (y1 - y2) (z1 - z2)

mul3u :: Vec3u -> Vec3u -> Vec3u
mul3u (Vec3u x1 y1 z1) (Vec3u x2 y2 z2) = Vec3u (x1 * x2) (y1 * y2) (z1 * z2)
