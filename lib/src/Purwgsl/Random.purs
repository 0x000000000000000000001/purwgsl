module Purwgsl.Random
  ( imul
  , bitcastF32
  , bitcastI32
  , pcgHash
  , hash2i
  , hash3i
  , rand01
  , randRange
  , randVec2
  , randVec3
  ) where

import Prelude

import Data.Int as Int
import Data.Int.Bits as Bits
import Purwgsl.Vec (Vec2, Vec2i(..), Vec3, Vec3i(..), vec2, vec3)

-- | Exact 32-bit wrapping integer multiplication (`Math.imul` on JS, `i32 * i32` on WGSL).
foreign import imul :: Int -> Int -> Int

-- | Reinterpret 32-bit signed integer bits as IEEE-754 `f32` (`bitcast<f32>` in WGSL).
foreign import bitcastF32 :: Int -> Number

-- | Reinterpret IEEE-754 `f32` bits as a 32-bit signed integer (`bitcast<i32>` in WGSL).
foreign import bitcastI32 :: Number -> Int

-- | Deterministic 32-bit bijective hash (Murmur3/PCG-style avalanche).
-- | Bit-for-bit identical between CPU JS and GPU WGSL.
pcgHash :: Int -> Int
pcgHash x =
  let
    h0 = imul (x + 123456789) 747796405 + (-1403630843)
    h1 = Bits.xor h0 (Bits.zshr h0 16)
    h2 = imul h1 (-2048144789)
    h3 = Bits.xor h2 (Bits.zshr h2 13)
    h4 = imul h3 (-1028477387)
  in
    Bits.xor h4 (Bits.zshr h4 16)

-- | Deterministic 2D integer coordinate hash.
hash2i :: Vec2i -> Int
hash2i (Vec2i x y) =
  pcgHash (Bits.xor (imul x 374761393) (imul y 668265263))

-- | Deterministic 3D integer coordinate hash.
hash3i :: Vec3i -> Int
hash3i (Vec3i x y z) =
  pcgHash (Bits.xor (Bits.xor (imul x 374761393) (imul y 668265263)) (imul z 2147483647))

-- | Uniform pseudorandom float in `[0, 1)` derived from the top 24 bits of `pcgHash` (0 ULP drift CPU <-> GPU).
rand01 :: Int -> Number
rand01 seed =
  let
    h = pcgHash seed
    mant = Bits.zshr h 8
  in
    Int.toNumber mant / 16777216.0

-- | Uniform pseudorandom float in `[lo, hi)` (bit-exact across CPU JS and GPU WGSL).
randRange :: Int -> Number -> Number -> Number
randRange seed lo hi = lo + (hi - lo) * rand01 seed

-- | Uniform pseudorandom `Vec2` in `[0, 1)^2`.
randVec2 :: Int -> Vec2
randVec2 seed =
  vec2 (rand01 seed) (rand01 (seed + 1013904223))

-- | Uniform pseudorandom `Vec3` in `[0, 1)^3`.
randVec3 :: Int -> Vec3
randVec3 seed =
  vec3 (rand01 seed) (rand01 (seed + 1013904223)) (rand01 (seed + 1664525))
