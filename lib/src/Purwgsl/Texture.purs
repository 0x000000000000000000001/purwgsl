module Purwgsl.Texture
  ( Texture2D(..)
  , Texture3D(..)
  , StorageTexture2D(..)
  , Sampler(..)
  , sample2D
  , sample3D
  , load2D
  , dimensions2D
  , dimensions3D
  ) where

import Prelude

import Data.Int as Int
import Data.Int.Bits as Bits
import Data.Number as Number
import Purwgsl.Buffer as Buffer
import Purwgsl.Vec (Vec2(..), Vec2i(..), Vec3(..), Vec3i(..), Vec4(..), mix4)

-- | 2D sampled texture (`texture_2d<f32>` in WGSL).
-- | On CPU (JS), stores packed `rgba8unorm` texels produced by `pack4x8unorm` or host loaders.
data Texture2D = Texture2D Int Int (Array Int)

-- | 3D sampled volume texture (`texture_3d<f32>` in WGSL).
-- | On CPU (JS), stores packed `rgba8unorm` voxels in `(z * height + y) * width + x` order.
data Texture3D = Texture3D Int Int Int (Array Int)

-- | 2D write-only storage texture (`texture_storage_2d<rgba8unorm, write>` in WGSL).
-- | Target handle for 2D `@compute` image filters writing pixels via `textureStore`.
data StorageTexture2D = StorageTexture2D Int Int (Array Int)

-- | Hardware texture sampler (`sampler` in WGSL).
data Sampler
  = LinearRepeat
  | LinearClamp

unpackRgba8 :: Int -> Vec4
unpackRgba8 p =
  let
    r = Int.toNumber (Bits.and p 255) / 255.0
    g = Int.toNumber (Bits.and (Bits.zshr p 8) 255) / 255.0
    b = Int.toNumber (Bits.and (Bits.zshr p 16) 255) / 255.0
    a = Int.toNumber (Bits.and (Bits.zshr p 24) 255) / 255.0
  in
    Vec4 r g b a

wrapIdx :: Sampler -> Int -> Int -> Int
wrapIdx smp dim i = case smp of
  LinearRepeat ->
    let m = mod i dim
    in if m < 0 then m + dim else m
  LinearClamp ->
    if i < 0 then 0 else if i >= dim then dim - 1 else i

-- | Sample a 2D texture with hardware bilinear filtering (`textureSampleLevel(t, s, uv, 0.0)`).
sample2D :: Texture2D -> Sampler -> Vec2 -> Vec4
sample2D (Texture2D w h pixels) smp (Vec2 u v) =
  let
    fx = u * Int.toNumber w - 0.5
    fy = v * Int.toNumber h - 0.5
    x0 = Int.floor fx
    y0 = Int.floor fy
    tx = fx - Number.floor fx
    ty = fy - Number.floor fy
    ix0 = wrapIdx smp w x0
    ix1 = wrapIdx smp w (x0 + 1)
    iy0 = wrapIdx smp h y0
    iy1 = wrapIdx smp h (y0 + 1)
    at x y = unpackRgba8 (Buffer.index pixels (y * w + x))
    c00 = at ix0 iy0
    c10 = at ix1 iy0
    c01 = at ix0 iy1
    c11 = at ix1 iy1
  in
    mix4 (mix4 c00 c10 tx) (mix4 c01 c11 tx) ty

-- | Sample a 3D volume texture with hardware trilinear filtering (`textureSampleLevel(t, s, uvw, 0.0)`).
sample3D :: Texture3D -> Sampler -> Vec3 -> Vec4
sample3D (Texture3D w h d voxels) smp (Vec3 u v wCoord) =
  let
    fx = u * Int.toNumber w - 0.5
    fy = v * Int.toNumber h - 0.5
    fz = wCoord * Int.toNumber d - 0.5
    x0 = Int.floor fx
    y0 = Int.floor fy
    z0 = Int.floor fz
    tx = fx - Number.floor fx
    ty = fy - Number.floor fy
    tz = fz - Number.floor fz
    ix0 = wrapIdx smp w x0
    ix1 = wrapIdx smp w (x0 + 1)
    iy0 = wrapIdx smp h y0
    iy1 = wrapIdx smp h (y0 + 1)
    iz0 = wrapIdx smp d z0
    iz1 = wrapIdx smp d (z0 + 1)
    at x y z = unpackRgba8 (Buffer.index voxels ((z * h + y) * w + x))
    c000 = at ix0 iy0 iz0
    c100 = at ix1 iy0 iz0
    c010 = at ix0 iy1 iz0
    c110 = at ix1 iy1 iz0
    c001 = at ix0 iy0 iz1
    c101 = at ix1 iy0 iz1
    c011 = at ix0 iy1 iz1
    c111 = at ix1 iy1 iz1
    c0 = mix4 (mix4 c000 c100 tx) (mix4 c010 c110 tx) ty
    c1 = mix4 (mix4 c001 c101 tx) (mix4 c011 c111 tx) ty
  in
    mix4 c0 c1 tz

-- | Load an exact integer texel from a 2D texture with clamped coordinates
-- | (`textureLoad(t, clamp(coord, vec2<i32>(0), dims - vec2<i32>(1)), 0)` in WGSL).
load2D :: Texture2D -> Vec2i -> Vec4
load2D (Texture2D w h pixels) (Vec2i x y) =
  let
    cx = if x < 0 then 0 else if x >= w then w - 1 else x
    cy = if y < 0 then 0 else if y >= h then h - 1 else y
  in
    unpackRgba8 (Buffer.index pixels (cy * w + cx))

dimensions2D :: Texture2D -> Vec2i
dimensions2D (Texture2D w h _) = Vec2i w h

dimensions3D :: Texture3D -> Vec3i
dimensions3D (Texture3D w h d _) = Vec3i w h d
