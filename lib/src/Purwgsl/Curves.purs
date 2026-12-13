-- | PureScript -> WGSL motion graphics, easing, spring physics, 2D vector SDF,
-- | and MSDF typography standard library.
-- | Every function executes identically on CPU (PureScript JS) and GPU (WGSL).
module Purwgsl.Curves
  ( easeLinear
  , easeInQuad
  , easeOutQuad
  , easeInOutQuad
  , easeOutCubic
  , easeInOutCubic
  , easeOutExpo
  , easeOutBack
  , easeOutBounce
  , cubicBezierSample
  , cubicBezierDeriv
  , cubicBezier1D
  , evalSpring
  , sdCircle
  , sdRing
  , sdRoundedBox
  , sdCapsule
  , sdQuadBezier
  , sdSmoothUnion
  , sdSmoothSub
  , aaFill
  , aaStroke
  , median3
  , msdfAlpha
  ) where

import Prelude

import Purwgsl.Math as Math
import Purwgsl.Vec (Vec2(..), Vec3(..), dot2, length2, sub2)

-- =============================================================================
-- 1. ANALYTICAL EASING, CSS CUBIC-BEZIER & DAMPED SPRING SOLVERS
-- =============================================================================

easeLinear :: Number -> Number
easeLinear t = Math.clampF t 0.0 1.0

easeInQuad :: Number -> Number
easeInQuad t =
  let u = Math.clampF t 0.0 1.0
  in u * u

easeOutQuad :: Number -> Number
easeOutQuad t =
  let u = 1.0 - Math.clampF t 0.0 1.0
  in 1.0 - u * u

easeInOutQuad :: Number -> Number
easeInOutQuad t =
  let u = Math.clampF t 0.0 1.0
  in if u < 0.5 then 2.0 * u * u else 1.0 - 2.0 * (1.0 - u) * (1.0 - u)

easeOutCubic :: Number -> Number
easeOutCubic t =
  let u = 1.0 - Math.clampF t 0.0 1.0
  in 1.0 - u * u * u

easeInOutCubic :: Number -> Number
easeInOutCubic t =
  let u = Math.clampF t 0.0 1.0
  in if u < 0.5 then 4.0 * u * u * u else 1.0 - 4.0 * (1.0 - u) * (1.0 - u) * (1.0 - u)

easeOutExpo :: Number -> Number
easeOutExpo t =
  let u = Math.clampF t 0.0 1.0
  in if u >= 0.999 then 1.0 else 1.0 - Math.pow 2.0 (negate 10.0 * u)

-- | Overshooting motion-graphics pop curve (c1 = 1.70158 standard Back easing).
easeOutBack :: Number -> Number -> Number
easeOutBack overshoot t =
  let
    u = Math.clampF t 0.0 1.0 - 1.0
    c1 = Math.maxF 0.0 overshoot
    c3 = c1 + 1.0
  in
    1.0 + c3 * u * u * u + c1 * u * u

easeOutBounce :: Number -> Number
easeOutBounce t =
  let
    x = Math.clampF t 0.0 1.0
    n1 = 7.5625
    d1 = 2.75
  in
    if x < 1.0 / d1 then
      n1 * x * x
    else if x < 2.0 / d1 then
      let u = x - 1.5 / d1
      in n1 * u * u + 0.75
    else if x < 2.5 / d1 then
      let u = x - 2.25 / d1
      in n1 * u * u + 0.9375
    else
      let u = x - 2.625 / d1
      in n1 * u * u + 0.984375

-- | Evaluate 1D cubic Bezier with endpoints (0, 1) and handles (p1, p2) at parameter s.
cubicBezierSample :: Number -> Number -> Number -> Number
cubicBezierSample p1 p2 s =
  let
    a = 3.0 * p1 - 3.0 * p2 + 1.0
    b = 3.0 * p2 - 6.0 * p1
    c = 3.0 * p1
  in
    ((a * s + b) * s + c) * s

cubicBezierDeriv :: Number -> Number -> Number -> Number
cubicBezierDeriv p1 p2 s =
  let
    a = 3.0 * p1 - 3.0 * p2 + 1.0
    b = 3.0 * p2 - 6.0 * p1
    c = 3.0 * p1
  in
    (3.0 * a * s + 2.0 * b) * s + c

-- | Analytical CSS / After Effects `cubic-bezier(x1, y1, x2, y2)` curve solved via
-- | 4 Newton-Raphson iterations (zero integration error, frame-accurate video export).
cubicBezier1D :: Number -> Number -> Number -> Number -> Number -> Number
cubicBezier1D x1 y1 x2 y2 t =
  let
    x = Math.clampF t 0.0 1.0
    step s =
      let
        err = cubicBezierSample x1 x2 s - x
        d = cubicBezierDeriv x1 x2 s
      in
        if Math.abs d > 0.0001 then Math.clampF (s - err / d) 0.0 1.0 else s
    s1 = step x
    s2 = step s1
    s3 = step s2
    s4 = step s3
  in
    cubicBezierSample y1 y2 s4

-- | Closed-form underdamped/critically damped harmonic spring response (0 -> 1).
-- | Parameters: stiffness `omega` (rad/s, e.g. 12..24), damping ratio `zeta` (0.35..1.0), elapsed `t`.
evalSpring :: Number -> Number -> Number -> Number
evalSpring omega zeta t =
  if t <= 0.0 then
    0.0
  else
    let
      w = Math.maxF 1.0 omega
      z = Math.clampF zeta 0.12 1.2
      env = Math.exp (negate z * w * t)
    in
      if z < 0.995 then
        let
          wd = w * Math.sqrt (1.0 - z * z)
          ratio = (z * w) / Math.maxF 0.001 wd
        in
          1.0 - env * (Math.cos (wd * t) + ratio * Math.sin (wd * t))
      else
        1.0 - env * (1.0 + w * t)

-- =============================================================================
-- 2. 2D VECTOR MOTION GRAPHICS SIGNED DISTANCE FIELDS (SDFs)
-- =============================================================================

sdCircle :: Vec2 -> Number -> Number
sdCircle p r = length2 p - r

sdRing :: Vec2 -> Number -> Number -> Number
sdRing p r halfThick = Math.abs (length2 p - r) - halfThick

-- | Rounded rectangle centered at origin with half-extents `b` and corner radius `r`.
sdRoundedBox :: Vec2 -> Vec2 -> Number -> Number
sdRoundedBox p b r =
  let
    px = case p of Vec2 x _ -> Math.abs x
    py = case p of Vec2 _ y -> Math.abs y
    bx = case b of Vec2 x _ -> x
    by = case b of Vec2 _ y -> y
    rr = Math.minF r (Math.minF bx by)
    qx = px - bx + rr
    qy = py - by + rr
    ox = Math.maxF qx 0.0
    oy = Math.maxF qy 0.0
    outside = Math.sqrt (ox * ox + oy * oy)
    inside = Math.minF (Math.maxF qx qy) 0.0
  in
    outside + inside - rr

-- | Line segment / capsule SDF from `a` to `b` with radius `r`.
sdCapsule :: Vec2 -> Vec2 -> Vec2 -> Number -> Number
sdCapsule p a b r =
  let
    pa = sub2 p a
    ba = sub2 b a
    denom = Math.maxF 0.00001 (dot2 ba ba)
    h = Math.clampF (dot2 pa ba / denom) 0.0 1.0
    pax = case pa of Vec2 x _ -> x
    pay = case pa of Vec2 _ y -> y
    bax = case ba of Vec2 x _ -> x
    bay = case ba of Vec2 _ y -> y
    dx = pax - bax * h
    dy = pay - bay * h
  in
    Math.sqrt (dx * dx + dy * dy) - r

-- | Analytical quadratic Bezier curve distance (p0 -> p1 -> p2) evaluated via
-- | closed-form cubic root projection (accurate vector strokes & motion arcs).
sdQuadBezier :: Vec2 -> Vec2 -> Vec2 -> Vec2 -> Number
sdQuadBezier pos p0 p1 p2 =
  let
    ax = (case p1 of Vec2 x _ -> x) - (case p0 of Vec2 x _ -> x)
    ay = (case p1 of Vec2 _ y -> y) - (case p0 of Vec2 _ y -> y)
    bx = (case p0 of Vec2 x _ -> x) - 2.0 * (case p1 of Vec2 x _ -> x) + (case p2 of Vec2 x _ -> x)
    by = (case p0 of Vec2 _ y -> y) - 2.0 * (case p1 of Vec2 _ y -> y) + (case p2 of Vec2 _ y -> y)
    cx = ax * 2.0
    cy = ay * 2.0
    dx = (case p0 of Vec2 x _ -> x) - (case pos of Vec2 x _ -> x)
    dy = (case p0 of Vec2 _ y -> y) - (case pos of Vec2 _ y -> y)
    bb = bx * bx + by * by
    -- Degenerate straight-line fallback
    kk = 1.0 / Math.maxF 0.00001 bb
    kx = kk * (ax * bx + ay * by)
    ky = kk * (2.0 * (ax * ax + ay * ay) + (dx * bx + dy * by)) / 3.0
    kz = kk * (dx * ax + dy * ay)
    p = ky - kx * kx
    p3 = p * p * p
    q = kx * (2.0 * kx * kx - 3.0 * ky) + kz
    h = q * q + 4.0 * p3
    evalDist tRaw =
      let
        t = Math.clampF tRaw 0.0 1.0
        qx = dx + (cx + bx * t) * t
        qy = dy + (cy + by * t) * t
      in
        qx * qx + qy * qy
    res2 =
      if bb < 0.00002 then
        let
          dSeg = sdCapsule pos p0 p2 0.0
        in
          dSeg * dSeg
      else if h >= 0.0 then
        let
          sh = Math.sqrt h
          u1 = (sh - q) * 0.5
          v1 = (negate sh - q) * 0.5
          cu = Math.sign u1 * Math.pow (Math.abs u1) (1.0 / 3.0)
          cv = Math.sign v1 * Math.pow (Math.abs v1) (1.0 / 3.0)
        in
          evalDist (cu + cv - kx)
      else
        let
          z = Math.sqrt (negate p)
          v = Math.acos (Math.clampF (q / Math.maxF 0.00001 (p * z * 2.0)) (-1.0) 1.0) / 3.0
          m = Math.cos v
          n = Math.sin v * 1.732050808
          t0 = (m + m) * z - kx
          t1 = (negate n - m) * z - kx
          t2 = (n - m) * z - kx
        in
          Math.minF (evalDist t0) (Math.minF (evalDist t1) (evalDist t2))
  in
    Math.sqrt (Math.maxF 0.0 res2)

sdSmoothUnion :: Number -> Number -> Number -> Number
sdSmoothUnion d1 d2 k =
  let
    kk = Math.maxF 0.0001 k
    h = Math.clampF (0.5 + 0.5 * (d2 - d1) / kk) 0.0 1.0
  in
    Math.mix d2 d1 h - kk * h * (1.0 - h)

sdSmoothSub :: Number -> Number -> Number -> Number
sdSmoothSub d1 d2 k =
  let
    kk = Math.maxF 0.0001 k
    h = Math.clampF (0.5 - 0.5 * (d2 + d1) / kk) 0.0 1.0
  in
    Math.mix d2 (negate d1) h + kk * h * (1.0 - h)

-- | Anti-aliased SDF fill coverage (`d < 0` inside -> 1.0, `d > 0` outside -> 0.0).
aaFill :: Number -> Number -> Number
aaFill d aaWidth =
  let w = Math.maxF 0.0002 aaWidth
  in 1.0 - Math.smoothstep (negate w) w d

-- | Anti-aliased SDF stroke coverage centered at `d = 0` with half-width `halfW`.
aaStroke :: Number -> Number -> Number -> Number
aaStroke d halfW aaWidth = aaFill (Math.abs d - halfW) aaWidth

-- =============================================================================
-- 3. MSDF CRISP VECTOR TYPOGRAPHY DECODER
-- =============================================================================

-- | Exact 3-channel median for Multi-Channel Signed Distance Field (MSDF) glyphs.
median3 :: Number -> Number -> Number -> Number
median3 r g b = Math.maxF (Math.minF r g) (Math.minF (Math.maxF r g) b)

-- | Decode an RGB MSDF atlas texel (0.5 = glyph contour) to crisp anti-aliased opacity.
-- | `pxRange` controls edge sharpness scaled by current glyph screen size.
msdfAlpha :: Vec3 -> Number -> Number
msdfAlpha rgb pxRange =
  let
    r = case rgb of Vec3 x _ _ -> x
    g = case rgb of Vec3 _ y _ -> y
    b = case rgb of Vec3 _ _ z -> z
    sd = median3 r g b - 0.5
    screenDist = sd * Math.maxF 0.5 pxRange
  in
    Math.clampF (screenDist + 0.5) 0.0 1.0
