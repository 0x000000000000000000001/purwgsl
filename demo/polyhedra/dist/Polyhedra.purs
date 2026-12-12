module Polyhedra
  ( ProjectionMode(..)
  , ViewLayout(..)
  , ColorTheme(..)
  , Params
  , shadePixel
  ) where

import Prelude

import Purwgsl.Mat (Mat2, mulMat2, mulVec2Mat2, rot2)
import Purwgsl.Math (abs, clampF, cos, maxF, mix, pi, sin, smoothstep, tau)
import Purwgsl.Vec (Vec2, Vec3, Vec4, add3, dot2, length2, mul3, scale2, scale3, sub2, vec2, vec2X, vec2Y, vec3, vec3X, vec3Y, vec3Z, vec4)

-- | Compacted bare `u32` projection enum (toggle with `P` key, matching Shadertoy McsXz8).
data ProjectionMode
  = Perspective
  | Orthographic

-- | Compacted bare `u32` layout enum (Shadertoy split-screen default, or zoomed single polyhedron).
data ViewLayout
  = SplitDual
  | LeftStellaIcosa
  | RightStellaDodeca

-- | Compacted bare `u32` glow palette enum (`ShadertoyClassic` reproduces McsXz8 colors 1-for-1).
data ColorTheme
  = ShadertoyClassic
  | NeonPrism
  | LaserGold
  | IceCyan

type Params =
  { time :: Number
  , aspect :: Number
  , mouse :: Vec2
  , mouseActive :: Boolean
  , manualMorph :: Boolean
  , morphFactor :: Number
  , glowScale :: Number
  , projection :: ProjectionMode
  , layout :: ViewLayout
  , theme :: ColorTheme
  , extraTilt :: Mat2
  }

-- | Smooth cosine oscillation between `a` and `b` (matches GLSL `#define O(x,a,b)`).
osc :: Number -> Number -> Number -> Number
osc x a b =
  smoothstep 0.0 1.0 (cos (x * tau) * 0.5 + 0.5) * (a - b) + b

-- | Closest 2D distance from pixel `p` to projected 3D segment `(a3, b3)` with depth cue
-- | (wireframe helper from FabriceNeyret2, Shadertoy XfS3DK / McsXz8).
segDist :: Vec2 -> Vec3 -> Vec3 -> Number
segDist p a3 b3 =
  let
    a = vec2 (vec3X a3) (vec3Y a3)
    b = sub2 (vec2 (vec3X b3) (vec3Y b3)) a
    pa = sub2 p a
    h = clampF (dot2 pa b / maxF 1.0e-7 (dot2 b b)) 0.0 1.0
  in
    length2 (sub2 pa (scale2 h b)) + 0.01 * mix (vec3Z a3) (vec3Z b3) h

-- | Rotate 3D point using native WGSL `mat2x2<f32>` pitch (`v`) & yaw (`h`) matrices
-- | (`p.zy *= v; p.zx *= h;`) and optionally apply perspective projection (`P` key).
projectPt :: ProjectionMode -> Mat2 -> Mat2 -> Vec3 -> Vec3
projectPt proj v h pt =
  let
    zy = mulVec2Mat2 (vec2 (vec3Z pt) (vec3Y pt)) v
    zx = mulVec2Mat2 (vec2 (vec2X zy) (vec3X pt)) h
    p1 = vec3 (vec2Y zx) (vec2Y zy) (vec2X zx)
  in
    case proj of
      Perspective -> scale3 (6.0 / (vec3Z p1 + 6.0)) p1
      Orthographic -> p1

-- | Accumulate inverse-distance neon glow for a single 3D wireframe edge.
edgeGlow :: ProjectionMode -> Mat2 -> Mat2 -> Vec2 -> Vec3 -> Vec3 -> Number
edgeGlow proj v h u p1 p2 =
  0.02 / abs (segDist u (projectPt proj v h p1) (projectPt proj v h p2) + 0.01)

-- | Left polyhedron: Stellated Icosahedron <-> Dodecahedron (30 edges).
stellaIcosaToDodeca :: ProjectionMode -> Mat2 -> Mat2 -> Vec2 -> Vec3 -> Number
stellaIcosaToDodeca proj v h u p =
  let
    px = vec3X p
    py = vec3Y p
    pz = vec3Z p
    nx = 0.0 - px
    ny = 0.0 - py
    nz = 0.0 - pz
    s a b = edgeGlow proj v h u a b

    g1 =
      s (vec3 nz px 0.0) (vec3 nz nx 0.0)
        + s (vec3 nz px 0.0) (vec3 py ny ny)
        + s (vec3 nz px 0.0) (vec3 py ny py)
        + s (vec3 nz nx 0.0) (vec3 py py ny)
        + s (vec3 nz nx 0.0) (vec3 py py py)
    g2 =
      s (vec3 pz px 0.0) (vec3 pz nx 0.0)
        + s (vec3 pz px 0.0) (vec3 ny ny py)
        + s (vec3 pz px 0.0) (vec3 ny ny ny)
        + s (vec3 pz nx 0.0) (vec3 ny py py)
        + s (vec3 pz nx 0.0) (vec3 ny py ny)
    g3 =
      s (vec3 px 0.0 nz) (vec3 nx 0.0 nz)
        + s (vec3 px 0.0 nz) (vec3 ny py py)
        + s (vec3 px 0.0 nz) (vec3 ny ny py)
        + s (vec3 nx 0.0 nz) (vec3 py ny py)
        + s (vec3 nx 0.0 nz) (vec3 py py py)
    g4 =
      s (vec3 px 0.0 pz) (vec3 nx 0.0 pz)
        + s (vec3 px 0.0 pz) (vec3 ny py ny)
        + s (vec3 px 0.0 pz) (vec3 ny ny ny)
        + s (vec3 nx 0.0 pz) (vec3 py py ny)
        + s (vec3 nx 0.0 pz) (vec3 py ny ny)
    g5 =
      s (vec3 0.0 pz px) (vec3 0.0 pz nx)
        + s (vec3 0.0 pz px) (vec3 py ny ny)
        + s (vec3 0.0 pz px) (vec3 ny ny ny)
        + s (vec3 0.0 pz nx) (vec3 py ny py)
        + s (vec3 0.0 pz nx) (vec3 ny ny py)
    g6 =
      s (vec3 0.0 nz px) (vec3 0.0 nz nx)
        + s (vec3 0.0 nz px) (vec3 py py ny)
        + s (vec3 0.0 nz px) (vec3 ny py ny)
        + s (vec3 0.0 nz nx) (vec3 ny py py)
        + s (vec3 0.0 nz nx) (vec3 py py py)
  in
    g1 + g2 + g3 + g4 + g5 + g6

-- | Right polyhedron: Stellated Dodecahedron <-> Icosahedron (30 edges).
stellaDodecaToIcosa :: ProjectionMode -> Mat2 -> Mat2 -> Vec2 -> Vec3 -> Number
stellaDodecaToIcosa proj v h u p =
  let
    py = vec3Y p
    pz = vec3Z p
    ny = 0.0 - py
    nz = 0.0 - pz
    s a b = edgeGlow proj v h u a b

    g1 =
      s (vec3 ny pz 0.0) (vec3 0.0 ny nz)
        + s (vec3 ny pz 0.0) (vec3 0.0 ny pz)
        + s (vec3 ny pz 0.0) (vec3 pz 0.0 ny)
        + s (vec3 ny pz 0.0) (vec3 pz 0.0 py)
        + s (vec3 py pz 0.0) (vec3 py nz 0.0)
    g2 =
      s (vec3 py pz 0.0) (vec3 0.0 ny nz)
        + s (vec3 py pz 0.0) (vec3 0.0 ny pz)
        + s (vec3 py pz 0.0) (vec3 nz 0.0 ny)
        + s (vec3 py pz 0.0) (vec3 nz 0.0 py)
        + s (vec3 ny nz 0.0) (vec3 ny pz 0.0)
    g3 =
      s (vec3 ny nz 0.0) (vec3 0.0 py nz)
        + s (vec3 ny nz 0.0) (vec3 0.0 py pz)
        + s (vec3 ny nz 0.0) (vec3 pz 0.0 ny)
        + s (vec3 ny nz 0.0) (vec3 pz 0.0 py)
        + s (vec3 py nz 0.0) (vec3 0.0 py nz)
    g4 =
      s (vec3 py nz 0.0) (vec3 0.0 py pz)
        + s (vec3 py nz 0.0) (vec3 nz 0.0 ny)
        + s (vec3 py nz 0.0) (vec3 nz 0.0 py)
        + s (vec3 0.0 py nz) (vec3 0.0 py pz)
        + s (vec3 0.0 py nz) (vec3 pz 0.0 py)
    g5 =
      s (vec3 0.0 py nz) (vec3 nz 0.0 py)
        + s (vec3 0.0 ny nz) (vec3 0.0 ny pz)
        + s (vec3 0.0 ny nz) (vec3 pz 0.0 py)
        + s (vec3 0.0 ny nz) (vec3 nz 0.0 py)
        + s (vec3 nz 0.0 ny) (vec3 pz 0.0 ny)
    g6 =
      s (vec3 nz 0.0 py) (vec3 pz 0.0 py)
        + s (vec3 nz 0.0 ny) (vec3 0.0 py pz)
        + s (vec3 nz 0.0 ny) (vec3 0.0 ny pz)
        + s (vec3 pz 0.0 ny) (vec3 0.0 py pz)
        + s (vec3 pz 0.0 ny) (vec3 0.0 ny pz)
  in
    g1 + g2 + g3 + g4 + g5 + g6

-- | Palette lookup compiled to native WGSL `switch` on compacted `ColorTheme` u32.
sideTint :: ColorTheme -> Boolean -> Vec3
sideTint theme isLeft = case theme of
  ShadertoyClassic ->
    if isLeft then vec3 0.15 0.1 0.075 -- k.brg where k = vec3(2,1,4)/40 + 0.05
    else vec3 0.1 0.075 0.15
  NeonPrism ->
    if isLeft then vec3 0.16 0.055 0.13
    else vec3 0.045 0.14 0.17
  LaserGold ->
    if isLeft then vec3 0.17 0.125 0.04
    else vec3 0.14 0.07 0.16
  IceCyan ->
    if isLeft then vec3 0.05 0.135 0.17
    else vec3 0.09 0.095 0.175

-- | Fullscreen `@fragment` entrypoint matching Shadertoy McsXz8.
shadePixel :: Params -> Vec2 -> Vec4
shadePixel params uv =
  let
    -- Match Shadertoy `u = (U + U - R) / R.y * 2.0` (Y-up centered coordinates)
    ux0 = (2.0 * vec2X uv - 1.0) * params.aspect * 2.0
    uy0 = (1.0 - 2.0 * vec2Y uv) * 2.0
    t = params.time / 60.0
    o = if params.manualMorph then params.morphFactor * 0.5 else t * 6.0

    -- Figure-8 auto orbit when not dragging, else direct mouse pitch/yaw
    m =
      if params.mouseActive then params.mouse
      else vec2 (sin (t * tau) * 2.0) (sin (t * tau * 2.0))

    -- Native WGSL `mat2x2<f32>` rotation matrices combined with uniform `extraTilt :: Mat2`
    v = mulMat2 (rot2 (vec2Y m * pi)) params.extraTilt
    h = rot2 (vec2X m * pi)

    isLeft = case params.layout of
      SplitDual -> ux0 <= 0.0
      LeftStellaIcosa -> true
      RightStellaDodeca -> false

    u = case params.layout of
      SplitDual ->
        let j = if ux0 > 0.0 then 1.0 else -1.0
        in vec2 (ux0 - (j + j * 0.7)) uy0
      LeftStellaIcosa -> vec2 (ux0 * 0.72) (uy0 * 0.72)
      RightStellaDodeca -> vec2 (ux0 * 0.72) (uy0 * 0.72)

    k = scale3 params.glowScale (sideTint params.theme isLeft)

    glowSum =
      if isLeft then
        let p = vec3 (osc o 1.0 0.382) (osc o 0.618 (-0.618)) (osc o 0.382 1.0)
        in stellaIcosaToDodeca params.projection v h u p
      else
        let p = vec3 0.0 (osc o 0.618 1.0) (osc o 1.0 (-0.618))
        in stellaDodecaToIcosa params.projection v h u p

    c = scale3 glowSum k
    bloom = add3 c (mul3 c c)
  in
    vec4 (vec3X bloom) (vec3Y bloom) (vec3Z bloom) 1.0
