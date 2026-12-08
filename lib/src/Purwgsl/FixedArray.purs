module Purwgsl.FixedArray
  ( FixedArray(..)
  , FixedArray4
  , FixedArray8
  , FixedArray9
  , FixedArray16
  , FixedArray25
  , fromArray
  , at
  , length
  ) where

import Prelude

import Purwgsl.Buffer as Buffer

-- | Fixed-size array lowered directly to a stack/register WGSL `array<T, N>`.
-- | `n` is a type-level `Symbol` holding the decimal length (e.g. `FixedArray "9" Number`
-- | compiles to `array<f32, 9>`, `FixedArray "8" Vec3` to `array<vec3<f32>, 8>`).
-- | On CPU (JS), stores a plain PureScript `Array a` for 1:1 CPU/GPU parity.
data FixedArray (n :: Symbol) a = FixedArray (Array a)

type FixedArray4 a = FixedArray "4" a
type FixedArray8 a = FixedArray "8" a
type FixedArray9 a = FixedArray "9" a
type FixedArray16 a = FixedArray "16" a
type FixedArray25 a = FixedArray "25" a

-- | Construct a compile-time fixed-size array from a PureScript array literal.
fromArray :: forall (n :: Symbol) a. Array a -> FixedArray n a
fromArray = FixedArray

-- | Clamped element read (`arr[u32(clamp(i, 0, N - 1))]` in WGSL).
at :: forall (n :: Symbol) a. FixedArray n a -> Int -> a
at (FixedArray xs) i =
  let
    n = Buffer.length xs
    ci = if i < 0 then 0 else if i >= n then n - 1 else i
  in
    Buffer.index xs ci

-- | Compile-time array length (`N` constant in WGSL).
length :: forall (n :: Symbol) a. FixedArray n a -> Int
length (FixedArray xs) = Buffer.length xs
