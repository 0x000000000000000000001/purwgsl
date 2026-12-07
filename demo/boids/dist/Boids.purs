module Boids
  ( Boid
  , Cue(..)
  , Params
  , FlockAccum
  , stepBoid
  , accumulateFlock
  , applyCue
  ) where

import Prelude

import Data.Int as Int
import Purwgsl.Buffer as Buffer
import Purwgsl.Math as Math
import Purwgsl.Vec (Vec2(..), add2, dot2, length2, normalize2, scale2, sub2, vec2)

-- | Individual flocking agent stored in ping-pong GPU storage buffers (`buf_in` -> `buf_out`).
type Boid =
  { pos :: Vec2
  , vel :: Vec2
  , species :: Int
  , energy :: Number
  }

-- | Interactive pointer cue compiled directly to a tagged WGSL uniform struct.
data Cue
  = Predator Vec2 Number Number
  | Beacon Vec2 Number Number
  | VortexCue Vec2 Number Number
  | FreeFlock

-- | Simulation uniforms shared between CPU JS and GPU WGSL.
type Params =
  { cue :: Cue
  , bounds :: Vec2
  , dt :: Number
  , viewRadius :: Number
  , sepRadius :: Number
  , sepWeight :: Number
  , alignWeight :: Number
  , cohWeight :: Number
  , maxSpeed :: Number
  , minSpeed :: Number
  }

type FlockAccum =
  { sep :: Vec2
  , align :: Vec2
  , coh :: Vec2
  , sameCount :: Int
  , nearCount :: Int
  }

-- | Helper taking the read-only storage buffer (`Array Boid`), automatically
-- | specialized by `purwgsl` to read directly from `@binding(1) var<storage, read> buf_in`.
accumulateFlock :: Params -> Array Boid -> Int -> Boid -> FlockAccum
accumulateFlock params boids selfIdx self =
  let
    n = Buffer.length boids
    viewR2 = params.viewRadius * params.viewRadius
    sepR2 = params.sepRadius * params.sepRadius
    go j sep align coh sameCount nearCount =
      if j >= n then
        { sep, align, coh, sameCount, nearCount }
      else if j == selfIdx then
        go (j + 1) sep align coh sameCount nearCount
      else
        let
          other = Buffer.index boids j
          diff = sub2 self.pos other.pos
          d2 = dot2 diff diff
        in
          if d2 < viewR2 && d2 > 0.000001 then
            let
              same = other.species == self.species
              sep' =
                if d2 < sepR2 then
                  let invD = 1.0 / (Math.sqrt d2 + 0.005)
                  in add2 sep (scale2 (invD * invD * params.sepRadius) diff)
                else if not same && d2 < sepR2 * 2.2 then
                  let invD = 1.0 / (Math.sqrt d2 + 0.01)
                  in add2 sep (scale2 (invD * 0.45) diff)
                else
                  sep
              align' = if same then add2 align other.vel else align
              coh' = if same then add2 coh other.pos else coh
              sameCount' = if same then sameCount + 1 else sameCount
            in
              go (j + 1) sep' align' coh' sameCount' (nearCount + 1)
          else
            go (j + 1) sep align coh sameCount nearCount
  in
    go 0 (vec2 0.0 0.0) (vec2 0.0 0.0) (vec2 0.0 0.0) 0 0

applyCue :: Cue -> Vec2 -> Vec2
applyCue cue pos = case cue of
  Predator center radius strength ->
    let
      delta = sub2 pos center
      dist = length2 delta + 0.002
    in
      if dist < radius then
        let factor = 1.0 - dist / radius
        in scale2 (strength * factor * factor / dist) delta
      else
        vec2 0.0 0.0

  Beacon center radius strength ->
    let
      delta = sub2 center pos
      dist = length2 delta + 0.01
    in
      if dist < radius then
        let
          dx = case delta of Vec2 x _ -> x
          dy = case delta of Vec2 _ y -> y
          tang = vec2 (negate dy / dist) (dx / dist)
          pull = scale2 (strength * 0.65 / dist) delta
          orbit = scale2 (strength * 0.55) tang
        in
          add2 pull orbit
      else
        vec2 0.0 0.0

  VortexCue center swirl pull ->
    let
      delta = sub2 center pos
      distSq = dot2 delta delta + 0.03
      invDist = 1.0 / Math.sqrt distSq
      dx = case delta of Vec2 x _ -> x
      dy = case delta of Vec2 _ y -> y
      tangent = vec2 (negate dy * invDist) (dx * invDist)
      radial = scale2 (invDist * pull) delta
      falloff = 1.0 / (1.0 + distSq * 1.4)
    in
      add2 (scale2 (swirl * falloff) tangent) (scale2 falloff radial)

  FreeFlock ->
    vec2 0.0 0.0

softBounds :: Vec2 -> Vec2 -> Vec2
softBounds (Vec2 bx by) (Vec2 px py) =
  let
    margin = 0.22
    turn = 3.8
    fx =
      if px > bx - margin then negate turn * ((px - (bx - margin)) / margin)
      else if px < negate bx + margin then turn * (((negate bx + margin) - px) / margin)
      else 0.0
    fy =
      if py > by - margin then negate turn * ((py - (by - margin)) / margin)
      else if py < negate by + margin then turn * (((negate by + margin) - py) / margin)
      else 0.0
  in
    vec2 fx fy

clampVelocity :: Number -> Number -> Vec2 -> Vec2
clampVelocity minSp maxSp v =
  let speed = length2 v
  in
    if speed > maxSp then
      scale2 (maxSp / speed) v
    else if speed < minSp then
      if speed < 0.0001 then vec2 minSp 0.0
      else scale2 (minSp / speed) v
    else
      v

-- | Inter-thread compute kernel executed BOTH on CPU (PureScript JS) and on GPU
-- | (WebGPU WGSL with read-only `buf_in` and ping-pong `buf_out`).
stepBoid :: Params -> Array Boid -> Int -> Boid
stepBoid params boids idx =
  let
    self = Buffer.index boids idx
    acc = accumulateFlock params boids idx self
    sepForce = scale2 params.sepWeight acc.sep
    alignAndCoh =
      if acc.sameCount > 0 then
        let
          invN = 1.0 / Int.toNumber acc.sameCount
          avgVel = scale2 invN acc.align
          avgPos = scale2 invN acc.coh
          alignSteer = scale2 params.alignWeight (sub2 (scale2 params.maxSpeed (normalize2 avgVel)) self.vel)
          cohDir = sub2 avgPos self.pos
          cohSteer = scale2 params.cohWeight cohDir
        in
          add2 alignSteer cohSteer
      else
        vec2 0.0 0.0
    cueForce = applyCue params.cue self.pos
    wallForce = softBounds params.bounds self.pos
    totalForce = add2 (add2 sepForce alignAndCoh) (add2 cueForce wallForce)
    vel1 = clampVelocity params.minSpeed params.maxSpeed (add2 self.vel (scale2 params.dt totalForce))
    posRaw = add2 self.pos (scale2 params.dt vel1)
    bx = case params.bounds of Vec2 x _ -> x
    by = case params.bounds of Vec2 _ y -> y
    px = Math.clampF (case posRaw of Vec2 x _ -> x) (negate bx) bx
    py = Math.clampF (case posRaw of Vec2 _ y -> y) (negate by) by
    density = Math.clampF (Int.toNumber acc.nearCount / 22.0) 0.0 1.0
    speedNorm = Math.clampF ((length2 vel1 - params.minSpeed) / Math.maxF 0.05 (params.maxSpeed - params.minSpeed)) 0.0 1.0
    targetEnergy = Math.clampF (density * 0.65 + speedNorm * 0.45) 0.12 1.0
    newEnergy = Math.mix self.energy targetEnergy 0.14
  in
    { pos: vec2 px py
    , vel: vel1
    , species: self.species
    , energy: newEnergy
    }
