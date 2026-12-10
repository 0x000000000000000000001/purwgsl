module Purwgsl.UInt
  ( UInt
  , fromInt
  , toInt
  , toNumber
  , fromNumber
  , addU
  , subU
  , mulU
  , divU
  , remU
  , andU
  , orU
  , xorU
  , shlU
  , shrU
  , minU
  , maxU
  , clampU
  , eqU
  , neqU
  , ltU
  , lteU
  , gtU
  , gteU
  , pack4x8snorm
  , unpack4x8snorm
  , pack4x8unorm
  , unpack4x8unorm
  , reverseBits
  , countTrailingZeros
  , firstLeadingBit
  , countOneBits
  ) where

import Purwgsl.Vec (Vec4, vec4)

-- | First-class 32-bit unsigned integer lowered directly to WGSL `u32` (backed by JS `>>> 0` on CPU).
foreign import data UInt :: Type

foreign import fromInt :: Int -> UInt
foreign import toInt :: UInt -> Int
foreign import toNumber :: UInt -> Number
foreign import fromNumber :: Number -> UInt

foreign import addU :: UInt -> UInt -> UInt
foreign import subU :: UInt -> UInt -> UInt
foreign import mulU :: UInt -> UInt -> UInt
foreign import divU :: UInt -> UInt -> UInt
foreign import remU :: UInt -> UInt -> UInt

foreign import andU :: UInt -> UInt -> UInt
foreign import orU :: UInt -> UInt -> UInt
foreign import xorU :: UInt -> UInt -> UInt
foreign import shlU :: UInt -> UInt -> UInt
foreign import shrU :: UInt -> UInt -> UInt

foreign import minU :: UInt -> UInt -> UInt
foreign import maxU :: UInt -> UInt -> UInt
foreign import clampU :: UInt -> UInt -> UInt -> UInt

foreign import eqU :: UInt -> UInt -> Boolean
foreign import neqU :: UInt -> UInt -> Boolean
foreign import ltU :: UInt -> UInt -> Boolean
foreign import lteU :: UInt -> UInt -> Boolean
foreign import gtU :: UInt -> UInt -> Boolean
foreign import gteU :: UInt -> UInt -> Boolean

-- | Pack 4 signed floats in [-1, 1] into 4x8-bit signed normalized bytes inside a `u32`.
foreign import pack4x8snorm :: Vec4 -> UInt

foreign import unpack4x8snormImpl :: (Number -> Number -> Number -> Number -> Vec4) -> UInt -> Vec4

-- | Unpack 4x8-bit signed normalized bytes from a `u32` into `Vec4` in [-1, 1].
unpack4x8snorm :: UInt -> Vec4
unpack4x8snorm = unpack4x8snormImpl vec4

-- | Pack 4 unsigned floats in [0, 1] into 4x8-bit unsigned normalized bytes inside a `u32`.
foreign import pack4x8unorm :: Vec4 -> UInt

foreign import unpack4x8unormImpl :: (Number -> Number -> Number -> Number -> Vec4) -> UInt -> Vec4

-- | Unpack 4x8-bit unsigned normalized bytes from a `u32` into `Vec4` in [0, 1].
unpack4x8unorm :: UInt -> Vec4
unpack4x8unorm = unpack4x8unormImpl vec4

-- | W3C WGSL 17.6 bit-level intrinsics (exact 32-bit unsigned parity on CPU JS and GPU WGSL).
foreign import reverseBits :: UInt -> UInt
foreign import countTrailingZeros :: UInt -> UInt
foreign import firstLeadingBit :: UInt -> UInt
foreign import countOneBits :: UInt -> UInt
