module Purwgsl.Override
  ( overrideInt
  , overrideUInt
  , overrideNumber
  , overrideBool
  ) where

import Purwgsl.UInt (UInt)

-- | Declare a WGSL pipeline-overridable specialization constant (`override NAME: i32 = def;`).
-- | Evaluates to `def` on CPU (JS) and can be specialized at WebGPU pipeline creation time.
overrideInt :: String -> Int -> Int
overrideInt _ def = def

-- | Declare a WGSL `override NAME: u32 = def;` specialization constant.
overrideUInt :: String -> UInt -> UInt
overrideUInt _ def = def

-- | Declare a WGSL `override NAME: f32 = def;` specialization constant.
overrideNumber :: String -> Number -> Number
overrideNumber _ def = def

-- | Declare a WGSL `override NAME: bool = def;` specialization constant.
overrideBool :: String -> Boolean -> Boolean
overrideBool _ def = def
