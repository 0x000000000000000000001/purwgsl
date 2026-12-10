module FluidSim
  ( ViewMode(..)
  , FluidParams
  , RenderParams
  , FluidCell
  , splat
  , vorticity
  , advect
  , divergence
  , jacobi
  , project
  , renderFluid
  ) where

import Prelude

import Data.Int as Int
import Purwgsl.Buffer (index)
import Purwgsl.Math (abs, clampF, cos, exp, maxF, mix, sin, sqrt)
import Purwgsl.Vec (Vec2, Vec2i(..), Vec3, Vec4, add2, add3, length2, mix2, mix3, mul3, pow3, scale2, scale3, sub2, vec2, vec2X, vec2Y, vec3, vec3X, vec3Y, vec3Z, vec4)

-- | Payload-free visualization mode enum (compacted to bare `u32`).
data ViewMode
  = DyeGlow
  | Vorticity
  | VelocityField
  | PressureMap

type FluidParams =
  { dt :: Number
  , time :: Number
  , velDissipation :: Number
  , dyeDissipation :: Number
  , curlStrength :: Number
  , splatRadius :: Number
  , splatPos :: Vec2
  , splatForce :: Vec2
  , splatColor :: Vec3
  , splatActive :: Boolean
  , autoJets :: Boolean
  }

type RenderParams =
  { width :: Int
  , height :: Int
  , exposure :: Number
  , viewMode :: ViewMode
  }

-- | 32-byte aligned Navier-Stokes cell shared across all 6 compute kernels in one WGSL module.
type FluidCell =
  { vel :: Vec2
  , pressure :: Number
  , div :: Number
  , dye :: Vec3
  , curl :: Number
  }

-- | Shared helper (emitted ONCE across all 6 kernels in fluid-sim.wgsl).
clampCoord :: Int -> Int -> Int
clampCoord i n =
  if i < 0 then 0
  else if i >= n then n - 1
  else i

readCell :: Array FluidCell -> Int -> Int -> Int -> Int -> FluidCell
readCell grid w h x y =
  let
    cx = clampCoord x w
    cy = clampCoord y h
  in
    index grid (cy * w + cx)

-- | Shared bilinear grid sampler for smooth semi-Lagrangian advection and rendering.
sampleBilinear :: Array FluidCell -> Int -> Int -> Number -> Number -> FluidCell
sampleBilinear grid w h fx fy =
  let
    maxX = Int.toNumber (w - 1) - 0.001
    maxY = Int.toNumber (h - 1) - 0.001
    cx = clampF fx 0.0 maxX
    cy = clampF fy 0.0 maxY
    x0 = Int.floor cx
    y0 = Int.floor cy
    x1 = clampCoord (x0 + 1) w
    y1 = clampCoord (y0 + 1) h
    tx = cx - Int.toNumber x0
    ty = cy - Int.toNumber y0
    c00 = readCell grid w h x0 y0
    c10 = readCell grid w h x1 y0
    c01 = readCell grid w h x0 y1
    c11 = readCell grid w h x1 y1
    vel0 = mix2 c00.vel c10.vel tx
    vel1 = mix2 c01.vel c11.vel tx
    dye0 = mix3 c00.dye c10.dye tx
    dye1 = mix3 c01.dye c11.dye tx
    p0 = mix c00.pressure c10.pressure tx
    p1 = mix c01.pressure c11.pressure tx
    curl0 = mix c00.curl c10.curl tx
    curl1 = mix c01.curl c11.curl tx
  in
    { vel: mix2 vel0 vel1 ty
    , pressure: mix p0 p1 ty
    , div: c00.div
    , dye: mix3 dye0 dye1 ty
    , curl: mix curl0 curl1 ty
    }

-- | Pass 1: Inject user pointer velocity/dye splats + optional twin counter-swirling emitters.
splat :: FluidParams -> Array FluidCell -> Vec2i -> Vec2i -> FluidCell
splat params grid (Vec2i x y) (Vec2i w h) =
  let
    c = readCell grid w h x y
    u = (Int.toNumber x + 0.5) / Int.toNumber w
    v = (Int.toNumber y + 0.5) / Int.toNumber h
    aspect = Int.toNumber w / maxF 1.0 (Int.toNumber h)
    r2 = maxF 0.00015 (params.splatRadius * params.splatRadius)

    -- Interactive pointer jet
    du = (u - vec2X params.splatPos) * aspect
    dv = v - vec2Y params.splatPos
    gPtr = if params.splatActive then exp (-(du * du + dv * dv) / r2) else 0.0
    vel1 = add2 c.vel (scale2 gPtr params.splatForce)
    dye1 = add3 c.dye (scale3 gPtr params.splatColor)

    -- Twin animated colliding colorful plumes when autoJets is enabled
    t = params.time
    e1x = 0.22 + 0.04 * sin (t * 0.9)
    e1y = 0.50 + 0.14 * sin (t * 1.15)
    d1u = (u - e1x) * aspect
    d1v = v - e1y
    g1 = if params.autoJets then exp (-(d1u * d1u + d1v * d1v) / 0.0014) else 0.0
    ang1 = 0.38 * sin (t * 1.4)
    f1 = scale2 1.35 (vec2 (cos ang1) (sin ang1))
    col1 = vec3 (0.08 + 0.18 * (0.5 + 0.5 * sin (t * 0.7))) (0.22 + 0.14 * (0.5 + 0.5 * cos (t * 0.9))) 0.38

    e2x = 0.78 - 0.04 * sin (t * 0.85)
    e2y = 0.50 - 0.14 * sin (t * 1.15)
    d2u = (u - e2x) * aspect
    d2v = v - e2y
    g2 = if params.autoJets then exp (-(d2u * d2u + d2v * d2v) / 0.0014) else 0.0
    ang2 = 3.14159265 - 0.38 * sin (t * 1.35)
    f2 = scale2 1.35 (vec2 (cos ang2) (sin ang2))
    col2 = vec3 0.40 (0.14 + 0.14 * (0.5 + 0.5 * sin (t * 1.1))) (0.09 + 0.18 * (0.5 + 0.5 * cos (t * 0.8)))

    vel2 = add2 (add2 vel1 (scale2 g1 f1)) (scale2 g2 f2)
    dye2 = add3 (add3 dye1 (scale3 g1 col1)) (scale3 g2 col2)
    isBorder = x <= 0 || x >= (w - 1) || y <= 0 || y >= (h - 1)
  in
    if isBorder then
      c { vel = vec2 0.0 0.0, dye = scale3 0.92 dye2 }
    else
      c { vel = vel2, dye = dye2 }

-- | Pass 2: Compute curl (vorticity) and apply vorticity confinement force for crisp swirling eddies.
vorticity :: FluidParams -> Array FluidCell -> Vec2i -> Vec2i -> FluidCell
vorticity params grid (Vec2i x y) (Vec2i w h) =
  let
    c = readCell grid w h x y
    cL = readCell grid w h (x - 1) y
    cR = readCell grid w h (x + 1) y
    cD = readCell grid w h x (y - 1)
    cU = readCell grid w h x (y + 1)

    curlAt cx cy =
      let
        l = readCell grid w h (cx - 1) cy
        r = readCell grid w h (cx + 1) cy
        d = readCell grid w h cx (cy - 1)
        u = readCell grid w h cx (cy + 1)
      in
        0.5 * ((vec2Y r.vel - vec2Y l.vel) - (vec2X u.vel - vec2X d.vel))

    wC = 0.5 * ((vec2Y cR.vel - vec2Y cL.vel) - (vec2X cU.vel - vec2X cD.vel))
    wL = abs (curlAt (x - 1) y)
    wR = abs (curlAt (x + 1) y)
    wD = abs (curlAt x (y - 1))
    wU = abs (curlAt x (y + 1))

    gx = 0.5 * (wR - wL)
    gy = 0.5 * (wU - wD)
    gLen = sqrt (gx * gx + gy * gy) + 0.0001
    nx = gx / gLen
    ny = gy / gLen
    -- Vorticity confinement force: N x omega = (ny * wC, -nx * wC)
    force = scale2 (params.curlStrength * params.dt) (vec2 (ny * wC) (-(nx * wC)))
    isBorder = x <= 0 || x >= (w - 1) || y <= 0 || y >= (h - 1)
    nextVel = if isBorder then vec2 0.0 0.0 else add2 c.vel force
  in
    c { vel = nextVel, curl = wC }

-- | Pass 3: Semi-Lagrangian bilinear advection of velocity & RGB dye fields.
advect :: FluidParams -> Array FluidCell -> Vec2i -> Vec2i -> FluidCell
advect params grid (Vec2i x y) (Vec2i w h) =
  let
    c = readCell grid w h x y
    backX = Int.toNumber x - params.dt * vec2X c.vel * Int.toNumber w * 0.25
    backY = Int.toNumber y - params.dt * vec2Y c.vel * Int.toNumber h * 0.25
    sampled = sampleBilinear grid w h backX backY
    vDecay = 1.0 / (1.0 + params.velDissipation * params.dt)
    dDecay = 1.0 / (1.0 + params.dyeDissipation * params.dt)
    isBorder = x <= 0 || x >= (w - 1) || y <= 0 || y >= (h - 1)
  in
    { vel: if isBorder then vec2 0.0 0.0 else scale2 vDecay sampled.vel
    , pressure: sampled.pressure
    , div: c.div
    , dye: scale3 dDecay sampled.dye
    , curl: sampled.curl
    }

-- | Pass 4: Velocity divergence calculation & pressure warm-start damping.
divergence :: FluidParams -> Array FluidCell -> Vec2i -> Vec2i -> FluidCell
divergence _params grid (Vec2i x y) (Vec2i w h) =
  let
    c = readCell grid w h x y
    vL = if x <= 0 then -(vec2X c.vel) else vec2X (readCell grid w h (x - 1) y).vel
    vR = if x >= (w - 1) then -(vec2X c.vel) else vec2X (readCell grid w h (x + 1) y).vel
    vD = if y <= 0 then -(vec2Y c.vel) else vec2Y (readCell grid w h x (y - 1)).vel
    vU = if y >= (h - 1) then -(vec2Y c.vel) else vec2Y (readCell grid w h x (y + 1)).vel
    divVal = 0.5 * ((vR - vL) + (vU - vD))
  in
    c { div = divVal, pressure = c.pressure * 0.78 }

-- | Pass 5: One Jacobi relaxation step solving Poisson pressure equation `laplacian(p) = div`.
jacobi :: FluidParams -> Array FluidCell -> Vec2i -> Vec2i -> FluidCell
jacobi _params grid (Vec2i x y) (Vec2i w h) =
  let
    c = readCell grid w h x y
    pL = (readCell grid w h (x - 1) y).pressure
    pR = (readCell grid w h (x + 1) y).pressure
    pD = (readCell grid w h x (y - 1)).pressure
    pU = (readCell grid w h x (y + 1)).pressure
    pNew = (pL + pR + pD + pU - c.div) * 0.25
  in
    c { pressure = pNew }

-- | Pass 6: Helmholtz-Hodge projection subtracting `grad(p)` for divergence-free velocity.
project :: FluidParams -> Array FluidCell -> Vec2i -> Vec2i -> FluidCell
project _params grid (Vec2i x y) (Vec2i w h) =
  let
    c = readCell grid w h x y
    pL = (readCell grid w h (x - 1) y).pressure
    pR = (readCell grid w h (x + 1) y).pressure
    pD = (readCell grid w h x (y - 1)).pressure
    pU = (readCell grid w h x (y + 1)).pressure
    gradP = vec2 (0.5 * (pR - pL)) (0.5 * (pU - pD))
    isBorder = x <= 0 || x >= (w - 1) || y <= 0 || y >= (h - 1)
    nextVel = if isBorder then vec2 0.0 0.0 else sub2 c.vel gradP
  in
    c { vel = nextVel }

-- | ACES filmic tonemapping for lush HDR dye & glowing eddies.
acesTone :: Vec3 -> Vec3
acesTone x =
  let
    num = mul3 x (add3 (scale3 2.51 x) (vec3 0.03 0.03 0.03))
    den = add3 (mul3 x (add3 (scale3 2.43 x) (vec3 0.59 0.59 0.59))) (vec3 0.14 0.14 0.14)
    rx = clampF (vec3X num / maxF 0.0001 (vec3X den)) 0.0 1.0
    ry = clampF (vec3Y num / maxF 0.0001 (vec3Y den)) 0.0 1.0
    rz = clampF (vec3Z num / maxF 0.0001 (vec3Z den)) 0.0 1.0
  in
    pow3 (vec3 rx ry rz) (vec3 0.454545 0.454545 0.454545)

-- | Fullscreen `@fragment` visualizer reading `Array FluidCell` zero-copy with bilinear filtering.
renderFluid :: RenderParams -> Array FluidCell -> Vec2 -> Vec4
renderFluid params grid uv =
  let
    u = clampF (vec2X uv) 0.0 1.0
    v = clampF (vec2Y uv) 0.0 1.0
    fx = u * Int.toNumber (params.width - 1)
    fy = v * Int.toNumber (params.height - 1)
    c = sampleBilinear grid params.width params.height fx fy
    bg = mix3 (vec3 0.015 0.022 0.042) (vec3 0.032 0.040 0.072) v

    col :: Vec3
    col = case params.viewMode of
      DyeGlow ->
        let
          vortHighlight = clampF (abs c.curl * 0.28) 0.0 0.45
          sheen = scale3 vortHighlight (vec3 0.25 0.48 0.72)
          hdr = add3 bg (scale3 params.exposure (add3 c.dye sheen))
        in
          acesTone hdr

      Vorticity ->
        let
          w = clampF (c.curl * 0.55) (-1.0) 1.0
        in
          if w >= 0.0 then
            mix3 (vec3 0.03 0.04 0.08) (vec3 0.15 0.85 1.0) w
          else
            mix3 (vec3 0.03 0.04 0.08) (vec3 1.0 0.34 0.18) (-w)

      VelocityField ->
        let
          spd = clampF (length2 c.vel * 0.42) 0.0 1.0
          vx = clampF (0.5 + 0.5 * vec2X c.vel) 0.0 1.0
          vy = clampF (0.5 + 0.5 * vec2Y c.vel) 0.0 1.0
          hueCol = vec3 vx (0.35 + 0.65 * vy) (1.0 - 0.5 * vx)
        in
          mix3 (vec3 0.02 0.03 0.06) hueCol spd

      PressureMap ->
        let
          p = clampF (c.pressure * 2.2) (-1.0) 1.0
        in
          if p >= 0.0 then
            mix3 (vec3 0.05 0.06 0.10) (vec3 0.98 0.78 0.20) p
          else
            mix3 (vec3 0.05 0.06 0.10) (vec3 0.38 0.24 0.96) (-p)
  in
    vec4 (vec3X col) (vec3Y col) (vec3Z col) 1.0
