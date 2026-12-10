module Purwgsl.Half
  ( Half
  , Vec4h
  , toHalf
  , fromHalf
  , addH
  , subH
  , mulH
  , fmaH
  , maxH
  , minH
  , clampH
  , tanhH
  , vec4h
  , toVec4h
  , fromVec4h
  , add4h
  , sub4h
  , mul4h
  , scale4h
  , dot4h
  , max4h
  , min4h
  , clamp4h
  ) where

import Purwgsl.Vec (Vec4, vec4)

-- | IEEE-754 half-precision float (`f16` when compiled with `--enable-f16`,
-- | automatically lowered to `f32` fallback when `--enable-f16` is omitted).
foreign import data Half :: Type

-- | 4-lane half-precision vector (`vec4<f16>` with `--enable-f16`,
-- | automatically lowered to `vec4<f32>` fallback otherwise).
foreign import data Vec4h :: Type

foreign import toHalf :: Number -> Half
foreign import fromHalf :: Half -> Number

foreign import addH :: Half -> Half -> Half
foreign import subH :: Half -> Half -> Half
foreign import mulH :: Half -> Half -> Half
foreign import fmaH :: Half -> Half -> Half -> Half
foreign import maxH :: Half -> Half -> Half
foreign import minH :: Half -> Half -> Half
foreign import clampH :: Half -> Half -> Half -> Half
foreign import tanhH :: Half -> Half

foreign import vec4h :: Half -> Half -> Half -> Half -> Vec4h
foreign import toVec4h :: Vec4 -> Vec4h
foreign import fromVec4hImpl :: (Number -> Number -> Number -> Number -> Vec4) -> Vec4h -> Vec4

fromVec4h :: Vec4h -> Vec4
fromVec4h = fromVec4hImpl vec4

foreign import add4h :: Vec4h -> Vec4h -> Vec4h
foreign import sub4h :: Vec4h -> Vec4h -> Vec4h
foreign import mul4h :: Vec4h -> Vec4h -> Vec4h
foreign import scale4h :: Half -> Vec4h -> Vec4h
foreign import dot4h :: Vec4h -> Vec4h -> Half
foreign import max4h :: Vec4h -> Vec4h -> Vec4h
foreign import min4h :: Vec4h -> Vec4h -> Vec4h
foreign import clamp4h :: Vec4h -> Vec4h -> Vec4h -> Vec4h
