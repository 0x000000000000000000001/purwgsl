module Particles
  ( Particle
  , Params
  , Force(..)
  , stepParticle
  , applyForce
  , bounceAxis
  ) where

import Prelude

import Purwgsl.Math as Math
import Purwgsl.Vec (Vec2(..), add2, length2, scale2, sub2, vec2)

-- | Shared CPU/GPU particle state.
-- | `purwgsl` derives the exact WGSL `struct` and host byte layout from TAST.
type Particle =
  { pos :: Vec2
  , vel :: Vec2
  , life :: Number
  , seed :: Number
  }

-- | Algebraic Data Type compiled directly to a tagged WGSL `struct` + `if/else`
-- | dispatch on GPU, while running natively as JS constructors on CPU.
data Force
  = Vortex Vec2 Number Number
  | Repulsor Vec2 Number Number
  | Attractor Vec2 Number Number
  | Gravity Number Number

-- | Uniform parameters passed from host (JS) to the GPU compute kernel.
type Params =
  { force :: Force
  , dt :: Number
  , damping :: Number
  , bounds :: Vec2
  , time :: Number
  }

applyForce :: Force -> Vec2 -> Vec2
applyForce force pos = case force of
  Vortex center swirl pull ->
    let
      delta = sub2 center pos
      distSq = dotSelf delta + 0.015
      invDist = 1.0 / Math.sqrt distSq
      dx = case delta of Vec2 x _ -> x
      dy = case delta of Vec2 _ y -> y
      tangent = vec2 (negate dy * invDist) (dx * invDist)
      radial = scale2 (invDist * pull) delta
      falloff = 1.0 / (1.0 + distSq * 1.8)
    in
      add2 (scale2 (swirl * falloff) tangent) (scale2 falloff radial)

  Repulsor center strength radius ->
    let
      delta = sub2 pos center
      dist = length2 delta + 0.001
      factor = Math.maxF 0.0 (1.0 - dist / radius)
      push = strength * factor * factor / dist
    in
      scale2 push delta

  Attractor center strength softening ->
    let
      delta = sub2 center pos
      distSq = dotSelf delta + softening
      invDist3 = 1.0 / (distSq * Math.sqrt distSq)
    in
      scale2 (strength * invDist3) delta

  Gravity gx gy ->
    vec2 gx gy

dotSelf :: Vec2 -> Number
dotSelf (Vec2 x y) = x * x + y * y

clampSpeed :: Number -> Vec2 -> Vec2
clampSpeed maxSpeed v =
  let speed = length2 v
  in if speed > maxSpeed then scale2 (maxSpeed / speed) v else v

bounceAxis :: Number -> Number -> Number -> { p :: Number, v :: Number }
bounceAxis limit p v =
  if p > limit then { p: limit, v: negate (Math.abs v) * 0.82 }
  else if p < negate limit then { p: negate limit, v: Math.abs v * 0.82 }
  else { p, v }

-- | Pure simulation step executed BOTH on CPU (PureScript JS) and on GPU
-- | (compiled to a WebGPU WGSL compute shader by `purwgsl`).
stepParticle :: Params -> Particle -> Particle
stepParticle params p =
  let
    acc = applyForce params.force p.pos
    -- Subtle curl turbulence so particles stay alive and organic
    px = case p.pos of Vec2 x _ -> x
    py = case p.pos of Vec2 _ y -> y
    turbulence = vec2
      (Math.sin (py * 4.0 + params.time * 1.1 + p.seed) * 0.12)
      (Math.cos (px * 4.0 - params.time * 0.9 + p.seed) * 0.12)
    totalAcc = add2 acc turbulence
    vel0 = scale2 params.damping (add2 p.vel (scale2 params.dt totalAcc))
    vel1 = clampSpeed 2.8 vel0
    pos0 = add2 p.pos (scale2 params.dt vel1)
    bx = case params.bounds of Vec2 x _ -> x
    by = case params.bounds of Vec2 _ y -> y
    rx = bounceAxis bx (case pos0 of Vec2 x _ -> x) (case vel1 of Vec2 x _ -> x)
    ry = bounceAxis by (case pos0 of Vec2 _ y -> y) (case vel1 of Vec2 _ y -> y)
    finalPos = vec2 rx.p ry.p
    finalVel = vec2 rx.v ry.v
    speed = length2 finalVel
    newLife = Math.clampF (speed * 0.55) 0.05 1.0
  in
    p { pos = finalPos, vel = finalVel, life = newLife }
