module ReactionDiffusion
  ( Cell
  , Regime(..)
  , Brush(..)
  , Params
  , stepCell
  , sampleCell
  , laplacian9
  ) where

import Prelude

import Data.Int as Int
import Purwgsl.Buffer as Buffer
import Purwgsl.Math as Math
import Purwgsl.Vec (Vec2i(..), add2i, vec2i)

-- | Chemical concentrations (U, V) stored per cell in 2D ping-pong storage buffers.
type Cell =
  { u :: Number
  , v :: Number
  }

-- | Gray-Scott Turing pattern regime compiled to a tagged WGSL uniform struct.
data Regime
  = Coral Number Number
  | Mitosis Number Number
  | Fingerprint Number Number
  | Solitons Number Number

-- | Interactive 2D brush expressed in integer grid coordinates (`Vec2i`).
data Brush
  = NoBrush
  | SeedBrush Vec2i Number
  | EraseBrush Vec2i Number

-- | Simulation uniforms shared between CPU JS and GPU WGSL.
type Params =
  { regime :: Regime
  , brush :: Brush
  , diffU :: Number
  , diffV :: Number
  , dt :: Number
  }

wrapAxis :: Int -> Int -> Int
wrapAxis v lim =
  if v < 0 then v + lim
  else if v >= lim then v - lim
  else v

-- | Toroidal 2D grid read using `Vec2i` coordinates (`buf_in` specialized by `purwgsl`).
sampleCell :: Array Cell -> Vec2i -> Vec2i -> Cell
sampleCell grid (Vec2i x y) (Vec2i w h) =
  let
    wx = wrapAxis x w
    wy = wrapAxis y h
  in
    Buffer.index grid (wy * w + wx)

-- | Isotropic 9-point 2D Laplacian stencil (center -1.0, orthogonal +0.2, diagonal +0.05).
laplacian9 :: Array Cell -> Vec2i -> Vec2i -> { lu :: Number, lv :: Number }
laplacian9 grid coord dims =
  let
    c = sampleCell grid coord dims
    n = sampleCell grid (add2i coord (vec2i 0 (-1))) dims
    s = sampleCell grid (add2i coord (vec2i 0 1)) dims
    e = sampleCell grid (add2i coord (vec2i 1 0)) dims
    w = sampleCell grid (add2i coord (vec2i (-1) 0)) dims
    ne = sampleCell grid (add2i coord (vec2i 1 (-1))) dims
    nw = sampleCell grid (add2i coord (vec2i (-1) (-1))) dims
    se = sampleCell grid (add2i coord (vec2i 1 1)) dims
    sw = sampleCell grid (add2i coord (vec2i (-1) 1)) dims
    lu = (n.u + s.u + e.u + w.u) * 0.2 + (ne.u + nw.u + se.u + sw.u) * 0.05 - c.u
    lv = (n.v + s.v + e.v + w.v) * 0.2 + (ne.v + nw.v + se.v + sw.v) * 0.05 - c.v
  in
    { lu, lv }

regimeRates :: Regime -> { feed :: Number, kill :: Number }
regimeRates = case _ of
  Coral f k -> { feed: f, kill: k }
  Mitosis f k -> { feed: f, kill: k }
  Fingerprint f k -> { feed: f, kill: k }
  Solitons f k -> { feed: f, kill: k }

applyBrush :: Brush -> Vec2i -> Cell -> Cell
applyBrush brush (Vec2i x y) cell = case brush of
  NoBrush -> cell
  SeedBrush (Vec2i bx by) radius ->
    let
      dx = Int.toNumber (x - bx)
      dy = Int.toNumber (y - by)
      d2 = dx * dx + dy * dy
      r2 = radius * radius
    in
      if d2 < r2 then
        let
          falloff = 1.0 - Math.sqrt d2 / Math.maxF 1.0 radius
          vNew = Math.maxF cell.v (0.55 + 0.35 * falloff)
          uNew = Math.minF cell.u (0.35 * (1.0 - falloff))
        in
          { u: uNew, v: vNew }
      else
        cell
  EraseBrush (Vec2i bx by) radius ->
    let
      dx = Int.toNumber (x - bx)
      dy = Int.toNumber (y - by)
    in
      if dx * dx + dy * dy < radius * radius then
        { u: 1.0, v: 0.0 }
      else
        cell

-- | 2D compute kernel executed BOTH on CPU (PureScript JS) and on GPU
-- | (WebGPU `@compute @workgroup_size(8, 8)` with `u_grid` and ping-pong storage buffers).
stepCell :: Params -> Array Cell -> Vec2i -> Vec2i -> Cell
stepCell params grid coord dims =
  let
    cur = sampleCell grid coord dims
    lap = laplacian9 grid coord dims
    rates = regimeRates params.regime
    uvv = cur.u * cur.v * cur.v
    du = params.diffU * lap.lu - uvv + rates.feed * (1.0 - cur.u)
    dv = params.diffV * lap.lv + uvv - (rates.feed + rates.kill) * cur.v
    nextU = Math.clampF (cur.u + du * params.dt) 0.0 1.0
    nextV = Math.clampF (cur.v + dv * params.dt) 0.0 1.0
  in
    applyBrush params.brush coord { u: nextU, v: nextV }
