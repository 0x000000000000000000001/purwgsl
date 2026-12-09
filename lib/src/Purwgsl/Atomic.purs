module Purwgsl.Atomic
  ( AtomicU32Buffer
  , AtomicI32Buffer
  , newAtomicU32Buffer
  , newAtomicI32Buffer
  , fromIntArrayU32
  , fromIntArrayI32
  , toIntArrayU32
  , toIntArrayI32
  , clearU32
  , clearI32
  , lengthU32
  , lengthI32
  , loadU32
  , storeU32
  , addU32
  , subU32
  , maxU32
  , minU32
  , andU32
  , orU32
  , xorU32
  , exchangeU32
  , casOldU32
  , casExchangedU32
  , loadI32
  , storeI32
  , addI32
  , subI32
  , maxI32
  , minI32
  , andI32
  , orI32
  , xorI32
  , exchangeI32
  , casOldI32
  , casExchangedI32
  , doAtomic
  ) where

import Prelude

-- | Read-write storage buffer of WGSL `array<atomic<u32>>` (backed by `Uint32Array` on CPU JS).
foreign import data AtomicU32Buffer :: Type

-- | Read-write storage buffer of WGSL `array<atomic<i32>>` (backed by `Int32Array` on CPU JS).
foreign import data AtomicI32Buffer :: Type

-- CPU host helpers (for JS parity testing and CPU fallback execution)
foreign import newAtomicU32Buffer :: Int -> AtomicU32Buffer
foreign import newAtomicI32Buffer :: Int -> AtomicI32Buffer
foreign import fromIntArrayU32 :: Array Int -> AtomicU32Buffer
foreign import fromIntArrayI32 :: Array Int -> AtomicI32Buffer
foreign import toIntArrayU32 :: AtomicU32Buffer -> Array Int
foreign import toIntArrayI32 :: AtomicI32Buffer -> Array Int
foreign import clearU32 :: AtomicU32Buffer -> Unit
foreign import clearI32 :: AtomicI32Buffer -> Unit

-- | Length of an atomic storage buffer (`i32(arrayLength(&buf))`).
foreign import lengthU32 :: AtomicU32Buffer -> Int
foreign import lengthI32 :: AtomicI32Buffer -> Int

-- | WGSL `atomic<u32>` intrinsics (values passed/returned as 32-bit `Int`, cast via `u32`/`i32` in WGSL).
foreign import loadU32 :: AtomicU32Buffer -> Int -> Int
foreign import storeU32 :: AtomicU32Buffer -> Int -> Int -> Unit
foreign import addU32 :: AtomicU32Buffer -> Int -> Int -> Int
foreign import subU32 :: AtomicU32Buffer -> Int -> Int -> Int
foreign import maxU32 :: AtomicU32Buffer -> Int -> Int -> Int
foreign import minU32 :: AtomicU32Buffer -> Int -> Int -> Int
foreign import andU32 :: AtomicU32Buffer -> Int -> Int -> Int
foreign import orU32 :: AtomicU32Buffer -> Int -> Int -> Int
foreign import xorU32 :: AtomicU32Buffer -> Int -> Int -> Int
foreign import exchangeU32 :: AtomicU32Buffer -> Int -> Int -> Int
foreign import casOldU32 :: AtomicU32Buffer -> Int -> Int -> Int -> Int
foreign import casExchangedU32 :: AtomicU32Buffer -> Int -> Int -> Int -> Boolean

-- | WGSL `atomic<i32>` intrinsics.
foreign import loadI32 :: AtomicI32Buffer -> Int -> Int
foreign import storeI32 :: AtomicI32Buffer -> Int -> Int -> Unit
foreign import addI32 :: AtomicI32Buffer -> Int -> Int -> Int
foreign import subI32 :: AtomicI32Buffer -> Int -> Int -> Int
foreign import maxI32 :: AtomicI32Buffer -> Int -> Int -> Int
foreign import minI32 :: AtomicI32Buffer -> Int -> Int -> Int
foreign import andI32 :: AtomicI32Buffer -> Int -> Int -> Int
foreign import orI32 :: AtomicI32Buffer -> Int -> Int -> Int
foreign import xorI32 :: AtomicI32Buffer -> Int -> Int -> Int
foreign import exchangeI32 :: AtomicI32Buffer -> Int -> Int -> Int
foreign import casOldI32 :: AtomicI32Buffer -> Int -> Int -> Int -> Int
foreign import casExchangedI32 :: AtomicI32Buffer -> Int -> Int -> Int -> Boolean

-- | Strictly evaluate an atomic side-effect expression before continuing to the next expression.
-- | Marked `InlineNever` in PBO so dead-code elimination never drops side-effecting atomics,
-- | and lowered in tail-call position so loops remain zero-overhead WGSL `loop { ... continue; }`.
foreign import doAtomic :: forall a b. a -> b -> b
