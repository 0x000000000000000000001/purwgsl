module Purwgsl.Hof
  ( foldRange
  , iterateN
  , foldRangeWhile
  , sampleHemisphere
  , composeWith
  ) where

import Prelude

import Purwgsl.Math (cos, pi, sin, sqrt)
import Purwgsl.Vec (Vec3, add3, normalize3, scale3, vec3, vec3X, vec3Y, vec3Z)

-- | Static integer-range fold `[start, end)`.
-- | Specialized and inlined into a zero-closure WGSL `loop` at compile time.
foldRange :: forall s. Int -> Int -> s -> (Int -> s -> s) -> s
foldRange start end init step = go start init
  where
  go i acc =
    if i >= end then acc
    else go (i + 1) (step i acc)

-- | Repeat `step i acc` for `i = 0, 1, ..., n - 1`.
iterateN :: forall s. Int -> s -> (Int -> s -> s) -> s
iterateN n init step = foldRange 0 n init step

-- | Integer-range fold `[start, end)` with an early-exit predicate `keepGoing`.
-- | Specialized into a zero-closure WGSL `loop` with `break` on predicate failure.
foldRangeWhile :: forall s. Int -> Int -> s -> (s -> Boolean) -> (Int -> s -> s) -> s
foldRangeWhile start end init keepGoing step = go start init
  where
  go i acc =
    if i >= end then acc
    else if keepGoing acc then go (i + 1) (step i acc)
    else acc

-- | Cosine-weighted hemisphere sampling around unit normal `n` from uniform
-- | randoms `u1, u2` in `[0, 1)`, passing `(sampledDir, pdf)` directly to `k`.
-- | Uses Duff et al. (2017) branchless orthonormal basis (singularity-free).
sampleHemisphere :: forall a. Vec3 -> Number -> Number -> (Vec3 -> Number -> a) -> a
sampleHemisphere n u1 u2 k =
  let
    phi = 2.0 * pi * u1
    r = sqrt (if u2 < 0.0 then 0.0 else u2)
    lx = r * cos phi
    ly = r * sin phi
    lz2 = 1.0 - u2
    lz = sqrt (if lz2 > 0.0 then lz2 else 0.0)
    nx = vec3X n
    ny = vec3Y n
    nz = vec3Z n
    sgn = if nz < 0.0 then -1.0 else 1.0
    a = -1.0 / (sgn + nz)
    b = nx * ny * a
    tangent = vec3 (1.0 + sgn * nx * nx * a) (sgn * b) (-(sgn * nx))
    bitangent = vec3 b (sgn + ny * ny * a) (-ny)
    worldDir = normalize3 (add3 (add3 (scale3 lx tangent) (scale3 ly bitangent)) (scale3 lz n))
    pdf = lz / pi
  in
    k worldDir pdf

-- | Function composition combinator specialized statically at compile time.
composeWith :: forall a b c. (b -> c) -> (a -> b) -> a -> c
composeWith f g x = f (g x)
