module Smoke
  ( SmallCfg(..)
  , Op(..)
  , CfgParams
  , SmokeItem
  , stepSmoke
  ) where

import Prelude

import Data.Int as Int
import Purwgsl.Math as Math
import Purwgsl.Vec (Vec2(..), add2, length2, scale2, vec2)

-- | 12-byte product ADT (3 × f32): tests WGSL uniform @align(16) @size(16) padding!
data SmallCfg = SmallCfg Number Number Number

-- | Sum ADT with mixed arities (1, 2, and 0 fields)
data Op
  = Scale Number
  | Bias Number Number
  | ZeroOp

type CfgParams =
  { cfg :: SmallCfg
  , op :: Op
  , iterations :: Int
  , active :: Boolean
  }

type SmokeItem =
  { pos :: Vec2
  , value :: Number
  , count :: Int
  }

-- | Polymorphic helper (monomorphized via PBO TAST before WGSL codegen)
addTwice :: forall a. Semiring a => a -> a
addTwice x = x + x

-- | Local tail-recursive loop compiled to WGSL `loop { ... continue; }`
accumulateLoop :: Int -> Number -> Number -> Number
accumulateLoop n step initVal =
  let
    go i acc =
      if i <= 0 then acc
      else go (i - 1) (acc + step * Int.toNumber i)
  in
    go n initVal

evalOp :: Op -> Number -> Number
evalOp op x = case op of
  Scale k -> x * k
  Bias m b -> x * m + b
  ZeroOp -> 0.0

stepSmoke :: CfgParams -> SmokeItem -> SmokeItem
stepSmoke params item =
  case params.cfg of
    SmallCfg a b c ->
      let
        base = evalOp params.op item.value
        loopSum = accumulateLoop params.iterations a base
        boosted = if params.active then addTwice b + c else c
        nextPos = add2 item.pos (scale2 0.1 (vec2 (Math.sin loopSum) (Math.cos boosted)))
        nextVal = loopSum + boosted + length2 nextPos
      in
        item { pos = nextPos, value = nextVal, count = item.count + params.iterations }
