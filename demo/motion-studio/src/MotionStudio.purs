-- | POC #19: Motion Design Studio (Template Video Compositor)
-- | Compiled into ONE unified mixed-stage WGSL module (`motion-studio.wgsl`) uniting:
-- |   1. `@compute fn evalTimeline`: keyframe, CSS cubic-bezier & analytical spring solver
-- |   2. `@vertex fn vsLayer_vs` + `@fragment fn fsLayer_fs`: instanced vector SDF, MSDF text,
-- |      Ken Burns media & live frosted-glass compositor with multi-Texture2D & multi-Sampler
-- |   3. `@fragment fn fsKawaseBlur_fs`: multi-pass Kawase frosted-glass backdrop blur
-- |   4. `@fragment fn fsTransition_fs`: dual-scene editorial transitions & studio grade
module MotionStudio
  ( Easing(..)
  , MaskKind(..)
  , BlendMode(..)
  , LayerKind(..)
  , Transition(..)
  , StudioParams
  , Layer
  , ResolvedLayer
  , QuadVertex
  , LayerVaryings
  , BlurParams
  , TransitionParams
  , evalEasing
  , evalTimeline
  , vsLayer
  , fsLayer
  , fsKawaseBlur
  , fsTransition
  , module Purwgsl.Curves
  , module Purwgsl.Texture
  ) where

import Prelude

import Purwgsl.Buffer as Buffer
import Purwgsl.Curves
  ( aaFill
  , aaStroke
  , cubicBezier1D
  , easeLinear
  , easeOutBack
  , easeOutBounce
  , evalSpring
  , msdfAlpha
  , sdCapsule
  , sdCircle
  , sdQuadBezier
  , sdRing
  , sdRoundedBox
  )
import Purwgsl.Mat (mulMat2Vec2, rot2)
import Purwgsl.Math as Math
import Purwgsl.Texture (Sampler(..), Texture2D(..), sample2D)
import Purwgsl.Vec (Vec2(..), Vec3(..), Vec4(..), add3, clamp3, length2, mix2, mix3, scale2, scale3, sub2, vec2, vec3, vec4)

-- =============================================================================
-- 1. DECLARATIVE NESTED MULTI-PAYLOAD SUM ADTs (Shared Across All 4 Stages!)
-- =============================================================================

-- | Analytical motion easing & harmonic spring curve ADT embedded inside `Layer`.
data Easing
  = EaseLinear
  | EaseCubicBezier Vec4
  | EaseSpring Number Number
  | EaseBack Number
  | EaseBounce

-- | Per-layer animated reveal / clipping mask ADT embedded inside `Layer`.
data MaskKind
  = NoMask
  | RevealWipe Number Number
  | CircleIris Number
  | RoundedFrame Number

-- | Layer compositing blend mode (payload-free enum compacted to bare `u32`).
data BlendMode
  = BlendNormal
  | BlendAdd
  | BlendScreen
  | BlendMultiply

-- | Multi-payload layer visual kind ADT dispatched via native WGSL `switch`.
data LayerKind
  = GradientBackdrop Vec4 Vec4 Number
  | FrostedGlassCard Number Number Vec4
  | VectorPill Number Number
  | VectorArc Number Number Number
  | VectorCurve Vec2 Vec2 Number
  | MsdfTextQuad Vec4 Number
  | MediaCard Vec4 Number

-- | Dual-scene editorial video transition ADT.
data Transition
  = TransCrossDissolve
  | TransWipe Number Number
  | TransZoomBlur Number
  | TransSplitReveal Number
  | TransIris

-- =============================================================================
-- 2. UNIFORM, STORAGE & GRAPHICS STRUCTS (Exact W3C WGSL §14.4 Layouts)
-- =============================================================================

type StudioParams =
  { slideTime :: Number
  , globalTime :: Number
  , aspect :: Number
  , beatPulse :: Number
  , brandPrimary :: Vec4
  , brandAccent :: Vec4
  , brandDark :: Vec4
  , slideDuration :: Number
  }

-- | Declarative keyframed motion layer stored in `array<Layer>` (input to `@compute`).
type Layer =
  { pos0 :: Vec2
  , pos1 :: Vec2
  , size0 :: Vec2
  , size1 :: Vec2
  , rot0 :: Number
  , rot1 :: Number
  , alpha0 :: Number
  , alpha1 :: Number
  , tStart :: Number
  , tDur :: Number
  , tOutStart :: Number
  , beatReact :: Number
  , colorA :: Vec4
  , colorB :: Vec4
  , kind :: LayerKind
  , easing :: Easing
  , mask :: MaskKind
  , blend :: BlendMode
  }

-- | Zero-copy `@compute` -> `@vertex` + `@fragment` evaluated per-frame layer state.
type ResolvedLayer =
  { pos :: Vec2
  , size :: Vec2
  , rot :: Number
  , alpha :: Number
  , animU :: Number
  , maskU :: Number
  , colorA :: Vec4
  , colorB :: Vec4
  , kind :: LayerKind
  , mask :: MaskKind
  , blend :: BlendMode
  }

type QuadVertex =
  { pos :: Vec2
  , uv :: Vec2
  }

type LayerVaryings =
  { clipPos :: Vec4
  , localUv :: Vec2
  , screenUv :: Vec2
  , localMetric :: Vec2
  , halfMetric :: Vec2
  , layerIdx :: Int
  , alpha :: Number
  , animU :: Number
  , maskU :: Number
  }

type BlurParams =
  { texelSize :: Vec2
  , offset :: Number
  , tintStrength :: Number
  }

type TransitionParams =
  { progress :: Number
  , aspect :: Number
  , time :: Number
  , beatPulse :: Number
  , accentColor :: Vec4
  , transition :: Transition
  }

-- =============================================================================
-- 3. STAGE 1 (@compute): TIMELINE KEYFRAME, CUBIC-BEZIER & SPRING EVALUATOR
-- =============================================================================

evalEasing :: Easing -> Number -> Number -> Number
evalEasing easing normT rawElapsed = case easing of
  EaseLinear -> easeLinear normT
  EaseCubicBezier ctrl ->
    let
      x1 = case ctrl of Vec4 a _ _ _ -> a
      y1 = case ctrl of Vec4 _ b _ _ -> b
      x2 = case ctrl of Vec4 _ _ c _ -> c
      y2 = case ctrl of Vec4 _ _ _ d -> d
    in
      cubicBezier1D x1 y1 x2 y2 normT
  EaseSpring omega zeta ->
    evalSpring omega zeta rawElapsed
  EaseBack overshoot ->
    easeOutBack overshoot normT
  EaseBounce ->
    easeOutBounce normT

-- | `@compute` kernel: evaluates all declarative motion layers in parallel into
-- | `ResolvedLayer` read zero-copy by `@vertex` and `@fragment`.
evalTimeline :: StudioParams -> Array Layer -> Int -> ResolvedLayer
evalTimeline params layers idx =
  let
    l = Buffer.index layers idx
    elapsed = params.slideTime - l.tStart
    dur = Math.maxF 0.001 l.tDur
    normIn = Math.clampF (elapsed / dur) 0.0 1.0
    uIn = if elapsed <= 0.0 then 0.0 else evalEasing l.easing normIn elapsed

    -- Smooth exit fade-out near end of slide (when `tOutStart > 0`)
    outFade =
      if l.tOutStart > 0.01 && params.slideTime > l.tOutStart then
        1.0 - Math.smoothstep l.tOutStart (l.tOutStart + 0.32) params.slideTime
      else
        1.0

    -- Subtle beat-synced kinetic scale pulse for badges, rings & CTA pills!
    beatScale = 1.0 + params.beatPulse * l.beatReact * 0.06
    curPos = mix2 l.pos0 l.pos1 uIn
    rawSize = mix2 l.size0 l.size1 uIn
    curSize = scale2 beatScale rawSize
    curRot = Math.mix l.rot0 l.rot1 uIn
    alphaFade = Math.mix l.alpha0 l.alpha1 (Math.clampF (normIn * 1.45) 0.0 1.0)
    curAlpha = Math.clampF (alphaFade * outFade) 0.0 1.0
    visAlpha = if elapsed < 0.0 then 0.0 else curAlpha
  in
    { pos: curPos
    , size: curSize
    , rot: curRot
    , alpha: visAlpha
    , animU: Math.clampF uIn 0.0 1.35
    , maskU: Math.clampF normIn 0.0 1.0
    , colorA: l.colorA
    , colorB: l.colorB
    , kind: l.kind
    , mask: l.mask
    , blend: l.blend
    }

-- =============================================================================
-- 4. STAGE 2 (@vertex + @fragment): INSTANCED MOTION GRAPHICS COMPOSITOR
--    Uses 3 Texture2D (`tex_0` MSDF text, `tex_1` Media/Pattern, `tex_2` Frosted Glass)
--    and 2 Samplers (`smp_0` LinearClamp, `smp_1` LinearRepeat)!
-- =============================================================================

vsLayer :: StudioParams -> Array ResolvedLayer -> Int -> QuadVertex -> LayerVaryings
vsLayer params layers iid v =
  let
    l = Buffer.index layers iid
    qx = case v.pos of Vec2 x _ -> x
    qy = case v.pos of Vec2 _ y -> y
    sw = case l.size of Vec2 x _ -> x
    sh = case l.size of Vec2 _ y -> y
    -- Aspect-corrected metric coordinates so circles, rounded corners & rotations never skew!
    halfW = sw * params.aspect
    halfH = sh
    localM = vec2 (qx * 2.0 * halfW) (qy * 2.0 * halfH)
    rotM = mulMat2Vec2 (rot2 l.rot) localM
    rx = case rotM of Vec2 x _ -> x
    ry = case rotM of Vec2 _ y -> y
    px = case l.pos of Vec2 x _ -> x
    py = case l.pos of Vec2 _ y -> y
    -- Hide invisible layers off-screen cleanly
    vis = if l.alpha <= 0.002 then 0.0 else 1.0
    ndcX = px + (rx / Math.maxF 0.1 params.aspect) * vis
    ndcY = py + ry * vis
    screenU = ndcX * 0.5 + 0.5
    screenV = 0.5 - ndcY * 0.5
  in
    { clipPos: vec4 ndcX ndcY 0.0 1.0
    , localUv: v.uv
    , screenUv: vec2 screenU screenV
    , localMetric: localM
    , halfMetric: vec2 halfW halfH
    , layerIdx: iid
    , alpha: l.alpha
    , animU: l.animU
    , maskU: l.maskU
    }

-- | Evaluate per-layer `MaskKind` Sum ADT reveal alpha in [0, 1].
evalLayerMask :: MaskKind -> Vec2 -> Vec2 -> Vec2 -> Number -> Number
evalLayerMask mask localUv localM halfM maskU = case mask of
  NoMask -> 1.0
  RevealWipe angle feather ->
    let
      u = (case localUv of Vec2 x _ -> x) - 0.5
      v = (case localUv of Vec2 _ y -> y) - 0.5
      proj = u * Math.cos angle + v * Math.sin angle + 0.5
      edge = maskU * 1.15 - 0.06
      f = Math.maxF 0.008 feather
    in
      1.0 - Math.smoothstep (edge - f) (edge + f) proj
  CircleIris feather ->
    let
      hw = case halfM of Vec2 x _ -> x
      hh = case halfM of Vec2 _ y -> y
      maxR = Math.sqrt (hw * hw + hh * hh) + 0.05
      curR = maskU * maxR
      d = sdCircle localM curR
    in
      aaFill d (Math.maxF 0.008 feather)
  RoundedFrame cornerR ->
    let
      d = sdRoundedBox localM halfM cornerR
    in
      aaFill d 0.0020

shadeBackdrop :: StudioParams -> Texture2D -> Sampler -> Vec2 -> Vec4 -> Vec4 -> Number -> Vec4
shadeBackdrop params patTex repSmp screenUv colA colB waveAmp =
  let
    su = case screenUv of Vec2 x _ -> x
    sv = case screenUv of Vec2 _ y -> y
    t = params.globalTime
    -- Rich multi-wave studio aurora mesh gradient
    w1 = Math.sin (su * 3.2 + t * 0.58) * Math.cos (sv * 2.5 - t * 0.44) * waveAmp
    w2 = Math.cos ((su - sv) * 3.9 + t * 0.48) * waveAmp * 0.68
    w3 = Math.sin ((su + sv) * 2.2 - t * 0.35) * waveAmp * 0.45
    gradT = Math.clampF (su * 0.52 + sv * 0.48 + w1 + w2 + w3) 0.0 1.0
    cA = vec3 (case colA of Vec4 r _ _ _ -> r) (case colA of Vec4 _ g _ _ -> g) (case colA of Vec4 _ _ b _ -> b)
    cB = vec3 (case colB of Vec4 r _ _ _ -> r) (case colB of Vec4 _ g _ _ -> g) (case colB of Vec4 _ _ b _ -> b)
    pri = vec3 (case params.brandPrimary of Vec4 r _ _ _ -> r) (case params.brandPrimary of Vec4 _ g _ _ -> g) (case params.brandPrimary of Vec4 _ _ b _ -> b)
    acc = vec3 (case params.brandAccent of Vec4 r _ _ _ -> r) (case params.brandAccent of Vec4 _ g _ _ -> g) (case params.brandAccent of Vec4 _ _ b _ -> b)
    base = mix3 cA cB gradT

    -- 3 orbiting luminous aurora bokeh orbs (feed directly into Kawase frosted glass refraction!)
    o1x = 0.76 + Math.sin (t * 0.42) * 0.14
    o1y = 0.24 + Math.cos (t * 0.36) * 0.11
    d1 = length2 (vec2 ((su - o1x) * params.aspect) (sv - o1y))
    g1 = Math.exp (negate d1 * d1 * 2.9) * (0.42 + params.beatPulse * 0.16)

    o2x = 0.22 + Math.cos (t * 0.34) * 0.14
    o2y = 0.78 + Math.sin (t * 0.40) * 0.11
    d2 = length2 (vec2 ((su - o2x) * params.aspect) (sv - o2y))
    g2 = Math.exp (negate d2 * d2 * 2.6) * (0.38 + params.beatPulse * 0.12)

    o3x = 0.50 + Math.sin (t * 0.28 + 1.4) * 0.26
    o3y = 0.48 + Math.cos (t * 0.31 + 0.8) * 0.16
    d3 = length2 (vec2 ((su - o3x) * params.aspect) (sv - o3y))
    g3 = Math.exp (negate d3 * d3 * 4.5) * 0.18

    -- Subtle volumetric diagonal studio light-beam sweep
    beamPos = Math.modF (t * 0.14) 1.8 - 0.4
    beamDist = Math.abs ((su * 0.72 + sv * 0.28) - beamPos)
    beam = Math.exp (negate beamDist * beamDist * 26.0) * 0.11

    -- Crisp repeating architectural dot-grid sampled via `smp_1` (LinearRepeat)
    patUv = vec2 (su * 9.0 * params.aspect + t * 0.04) (sv * 9.0 - t * 0.028)
    patS = sample2D patTex repSmp patUv
    patLuma = (case patS of Vec4 _ _ _ a -> a) * 0.085

    -- Analytical drifting studio bokeh micro-rings (zero texture cost, crisp at 2K!)
    b1x = Math.modF (0.18 + t * 0.025) 1.0
    b1y = Math.modF (0.85 - t * 0.042 + 10.0) 1.0
    b1d = Math.abs (length2 (vec2 ((su - b1x) * params.aspect) (sv - b1y)) - 0.032)
    b1g = Math.exp (negate b1d * 95.0) * 0.16

    b2x = Math.modF (0.82 - t * 0.018 + 10.0) 1.0
    b2y = Math.modF (0.62 - t * 0.035 + 10.0) 1.0
    b2d = Math.abs (length2 (vec2 ((su - b2x) * params.aspect) (sv - b2y)) - 0.022)
    b2g = Math.exp (negate b2d * 110.0) * 0.14

    orbs = add3 (add3 (scale3 g1 acc) (scale3 g2 pri)) (scale3 (g3 + beam + b1g + b2g) (mix3 acc (vec3 1.0 1.0 1.0) 0.55))
    rgb = add3 (add3 base orbs) (scale3 patLuma (vec3 1.0 1.0 1.0))
  in
    vec4 (case rgb of Vec3 r _ _ -> r) (case rgb of Vec3 _ g _ -> g) (case rgb of Vec3 _ _ b -> b) 1.0

shadeGlassCard :: StudioParams -> Texture2D -> Sampler -> Vec2 -> Vec2 -> Vec2 -> Vec4 -> Number -> Number -> Vec4 -> Vec4
shadeGlassCard params blurTex clampSmp screenUv localM halfM tintCol cornerR borderW borderCol =
  let
    d = sdRoundedBox localM halfM cornerR
    fillA = aaFill d 0.0014
    -- Prismatic chromatic glass refraction sampling live half-res Kawase blur (`tex_2`)!
    su = case screenUv of Vec2 x _ -> x
    sv = case screenUv of Vec2 _ y -> y
    lx = case localM of Vec2 x _ -> x
    ly = case localM of Vec2 _ y -> y
    rx = Math.clampF (su + lx * 0.0055) 0.002 0.998
    ry = Math.clampF (sv + ly * 0.0055) 0.002 0.998
    gx = Math.clampF (su + lx * 0.0040) 0.002 0.998
    gy = Math.clampF (sv + ly * 0.0040) 0.002 0.998
    bx = Math.clampF (su + lx * 0.0025) 0.002 0.998
    by = Math.clampF (sv + ly * 0.0025) 0.002 0.998
    sR = sample2D blurTex clampSmp (vec2 rx ry)
    sG = sample2D blurTex clampSmp (vec2 gx gy)
    sB = sample2D blurTex clampSmp (vec2 bx by)
    bgRgb = vec3 (case sR of Vec4 r _ _ _ -> r) (case sG of Vec4 _ g _ _ -> g) (case sB of Vec4 _ _ b _ -> b)

    tRgb = vec3 (case tintCol of Vec4 r _ _ _ -> r) (case tintCol of Vec4 _ g _ _ -> g) (case tintCol of Vec4 _ _ b _ -> b)
    tAlpha = case tintCol of Vec4 _ _ _ a -> a
    bRgb = vec3 (case borderCol of Vec4 r _ _ _ -> r) (case borderCol of Vec4 _ g _ _ -> g) (case borderCol of Vec4 _ _ b _ -> b)
    bAlpha = case borderCol of Vec4 _ _ _ a -> a
    accRgb = vec3 (case params.brandAccent of Vec4 r _ _ _ -> r) (case params.brandAccent of Vec4 _ g _ _ -> g) (case params.brandAccent of Vec4 _ _ b _ -> b)

    -- Studio glass reflections: top sheen + animated diagonal specular shimmer sweep!
    hw = Math.maxF 0.05 (case halfM of Vec2 x _ -> x)
    hh = Math.maxF 0.05 (case halfM of Vec2 _ y -> y)
    nx = lx / hw
    ny = ly / hh
    topSheen = Math.smoothstep 0.10 1.0 ny * 0.17
    sweepPos = Math.modF (params.slideTime * 0.42 + 0.35) 2.4 - 1.2
    diag = nx * 0.65 - ny * 0.35
    shimmer = Math.exp (negate (diag - sweepPos) * (diag - sweepPos) * 18.0) * 0.11
    -- Subtle inner luminous edge glow inside the glass lip
    innerGlow = Math.exp (negate (Math.maxF 0.0 (negate d)) * 22.0) * 0.10

    frostedBase = mix3 bgRgb tRgb tAlpha
    frosted = add3 (add3 frostedBase (scale3 (topSheen + shimmer) (vec3 1.0 1.0 1.0))) (scale3 innerGlow accRgb)

    -- Razor-fine 1.5px specular glass rim with directional brand-accent catchlight!
    rimCatch = Math.smoothstep (-0.25) 1.0 (ny * 0.72 - nx * 0.32)
    bw = Math.maxF 0.0018 (borderW * 0.48)
    borderMask = aaStroke (d + bw * 0.5) (bw * 0.5) 0.0012
    rimCol = mix3 bRgb (mix3 (vec3 1.0 1.0 1.0) accRgb 0.35) rimCatch
    rimBoost = Math.clampF (bAlpha * (0.72 + rimCatch * 0.95)) 0.0 1.0
    rgb = mix3 frosted rimCol (borderMask * rimBoost)

    -- Soft drop shadow cleanly tapered inside the rounded corner cutout (zero clipped quad corners!)
    edgeFade = Math.smoothstep 0.0 0.12 (Math.minF (1.0 - Math.abs nx) (1.0 - Math.abs ny))
    dd = Math.maxF 0.0 d
    shadowA = (1.0 - Math.smoothstep 0.0 0.045 dd) * 0.28 * edgeFade * (1.0 - fillA)
    outA = fillA + shadowA * (1.0 - fillA)
    fgW = fillA / Math.maxF 0.001 outA
    outRgb = mix3 (vec3 0.015 0.02 0.06) rgb fgW
  in
    vec4 (case outRgb of Vec3 r _ _ -> r) (case outRgb of Vec3 _ g _ -> g) (case outRgb of Vec3 _ _ b -> b) outA

shadeVectorArc :: Vec2 -> Vec4 -> Vec4 -> Number -> Number -> Number -> Number -> Vec4
shadeVectorArc localM colA colB radius thick sweepFrac animU =
  let
    px = case localM of Vec2 x _ -> x
    py = case localM of Vec2 _ y -> y
    distR = length2 localM
    -- Track background ring + subtle 24-notch radial precision ticks!
    dTrack = sdRing localM radius thick
    trackA = aaFill dTrack 0.0014 * 0.22
    ang = Math.modF (Math.atan2 px py + Math.tau) Math.tau
    tickWave = Math.smoothstep 0.86 0.98 (Math.cos (ang * 24.0))
    tickBand = aaFill (Math.abs (distR - (radius + thick * 1.45)) - 0.004) 0.0014
    tickA = tickWave * tickBand * 0.38

    maxAng = Math.clampF (sweepFrac * Math.clampF animU 0.0 1.0) 0.001 0.999 * Math.tau
    inArc = if ang <= maxAng then 1.0 else 0.0
    pStart = vec2 0.0 radius
    pEnd = vec2 (Math.sin maxAng * radius) (Math.cos maxAng * radius)
    capStart = aaFill (sdCircle (sub2 localM pStart) thick) 0.0014
    capEnd = aaFill (sdCircle (sub2 localM pEnd) thick) 0.0014
    arcA = Math.maxF (aaFill dTrack 0.0014 * inArc) (Math.maxF capStart capEnd)

    -- Glossy inner specular ridge running along center of the ring
    coreRidge = aaFill (sdRing localM radius (thick * 0.32)) 0.004 * inArc * 0.28
    cA = vec3 (case colA of Vec4 r _ _ _ -> r) (case colA of Vec4 _ g _ _ -> g) (case colA of Vec4 _ _ b _ -> b)
    cB = vec3 (case colB of Vec4 r _ _ _ -> r) (case colB of Vec4 _ g _ _ -> g) (case colB of Vec4 _ _ b _ -> b)
    gradCol = mix3 cA cB (Math.clampF (ang / Math.maxF 0.01 maxAng) 0.0 1.0)
    arcCol = add3 gradCol (scale3 coreRidge (vec3 1.0 1.0 1.0))

    -- White-hot comet flare at the moving tip (`pEnd`)
    tipD = length2 (sub2 localM pEnd)
    tipCore = Math.exp (negate tipD * 58.0) * 0.85 * (if animU > 0.05 then 1.0 else 0.0)
    tipHalo = Math.exp (negate tipD * 16.0) * 0.50 * (if animU > 0.05 then 1.0 else 0.0)
    baseRgb = mix3 (vec3 0.88 0.94 1.0) arcCol (Math.clampF (arcA * 1.25) 0.0 1.0)
    rgb = add3 (add3 baseRgb (scale3 tipHalo cB)) (scale3 tipCore (vec3 1.0 1.0 1.0))
    outA = Math.maxF (Math.maxF trackA tickA) (Math.maxF arcA (Math.maxF (tipHalo * 0.65) tipCore))
  in
    vec4 (case rgb of Vec3 r _ _ -> r) (case rgb of Vec3 _ g _ -> g) (case rgb of Vec3 _ _ b -> b) outA

shadeVectorCurve :: Vec2 -> Vec2 -> Vec2 -> Vec4 -> Vec4 -> Vec2 -> Vec2 -> Number -> Number -> Vec4
shadeVectorCurve localUv localM halfM colA colB ctrlOff endOff thick animU =
  let
    hw = case halfM of Vec2 x _ -> x
    hh = case halfM of Vec2 _ y -> y
    p0 = vec2 (negate hw * 0.88) (negate hh * 0.55)
    p1 = vec2 ((case ctrlOff of Vec2 x _ -> x) * hw) ((case ctrlOff of Vec2 _ y -> y) * hh)
    p2 = vec2 ((case endOff of Vec2 x _ -> x) * hw) ((case endOff of Vec2 _ y -> y) * hh)
    d = sdQuadBezier localM p0 p1 p2
    u = case localUv of Vec2 x _ -> x
    v = case localUv of Vec2 _ y -> y
    prog = Math.clampF animU 0.0 1.0
    reveal = 1.0 - Math.smoothstep (prog - 0.015) (prog + 0.012) u
    quadFade = Math.smoothstep 0.0 0.14 (Math.minF (Math.minF u (1.0 - u)) (Math.minF v (1.0 - v)))
    strokeA = aaFill (d - thick) 0.0014 * reveal
    coreA = aaFill (d - thick * 0.36) 0.002 * reveal
    glowA = Math.exp (negate (Math.maxF 0.0 d) * 32.0) * 0.42 * reveal * quadFade

    -- Analytical glowing comet spark riding the exact Bezier tip `B(prog)`!
    omp = 1.0 - prog
    tipX = omp * omp * (case p0 of Vec2 x _ -> x) + 2.0 * omp * prog * (case p1 of Vec2 x _ -> x) + prog * prog * (case p2 of Vec2 x _ -> x)
    tipY = omp * omp * (case p0 of Vec2 _ y -> y) + 2.0 * omp * prog * (case p1 of Vec2 _ y -> y) + prog * prog * (case p2 of Vec2 _ y -> y)
    tipD = length2 (sub2 localM (vec2 tipX tipY))
    sparkVis = Math.smoothstep 0.02 0.10 prog
    sparkCore = Math.exp (negate tipD * 52.0) * 0.95 * sparkVis
    sparkHalo = Math.exp (negate tipD * 18.0) * 0.50 * sparkVis * quadFade

    cA = vec3 (case colA of Vec4 r _ _ _ -> r) (case colA of Vec4 _ g _ _ -> g) (case colA of Vec4 _ _ b _ -> b)
    cB = vec3 (case colB of Vec4 r _ _ _ -> r) (case colB of Vec4 _ g _ _ -> g) (case colB of Vec4 _ _ b _ -> b)
    rgb = add3 (add3 (mix3 cA cB u) (scale3 (coreA * 0.42 + sparkCore) (vec3 1.0 1.0 1.0))) (scale3 sparkHalo cB)
    outA = Math.clampF (Math.maxF (Math.maxF strokeA glowA) (Math.maxF sparkCore (sparkHalo * 0.7))) 0.0 1.0
  in
    vec4 (case rgb of Vec3 r _ _ -> r) (case rgb of Vec3 _ g _ -> g) (case rgb of Vec3 _ _ b -> b) outA

shadeMsdfText :: Texture2D -> Sampler -> Vec2 -> Vec4 -> Vec4 -> Vec4 -> Number -> Vec4
shadeMsdfText atlasTex clampSmp localUv colA colB uvRect pxRange =
  let
    lu = case localUv of Vec2 x _ -> x
    lv = case localUv of Vec2 _ y -> y
    u0 = case uvRect of Vec4 a _ _ _ -> a
    v0 = case uvRect of Vec4 _ b _ _ -> b
    uw = case uvRect of Vec4 _ _ c _ -> c
    vh = case uvRect of Vec4 _ _ _ d -> d
    au = u0 + lu * uw
    av = v0 + lv * vh
    s = sample2D atlasTex clampSmp (vec2 au av)
    msdfRgb = vec3 (case s of Vec4 r _ _ _ -> r) (case s of Vec4 _ g _ _ -> g) (case s of Vec4 _ _ b _ -> b)
    textA = msdfAlpha msdfRgb pxRange
    -- Clean soft broadcast drop shadow composited via exact Porter-Duff over (zero dark fringe!)
    sSh = sample2D atlasTex clampSmp (vec2 (au - uw * 0.0018) (av - vh * 0.011))
    shRgb = vec3 (case sSh of Vec4 r _ _ _ -> r) (case sSh of Vec4 _ g _ _ -> g) (case sSh of Vec4 _ _ b _ -> b)
    shA = msdfAlpha shRgb (pxRange * 0.32) * 0.34

    cA = vec3 (case colA of Vec4 r _ _ _ -> r) (case colA of Vec4 _ g _ _ -> g) (case colA of Vec4 _ _ b _ -> b)
    cB = vec3 (case colB of Vec4 r _ _ _ -> r) (case colB of Vec4 _ g _ _ -> g) (case colB of Vec4 _ _ b _ -> b)
    -- Subtle vertical Keynote top-sheen on crisp glyphs
    baseFill = mix3 cA cB lu
    fillCol = mix3 baseFill (vec3 1.0 1.0 1.0) (Math.smoothstep 0.70 0.05 lv * 0.14)
    outA = textA + shA * (1.0 - textA)
    fgW = textA / Math.maxF 0.001 outA
    rgb = mix3 (vec3 0.015 0.02 0.06) fillCol fgW
  in
    vec4 (case rgb of Vec3 r _ _ -> r) (case rgb of Vec3 _ g _ -> g) (case rgb of Vec3 _ _ b -> b) outA

shadeMediaCard :: StudioParams -> Texture2D -> Sampler -> Vec2 -> Vec2 -> Vec2 -> Vec4 -> Vec4 -> Number -> Vec4
shadeMediaCard params mediaTex clampSmp localUv localM halfM tintCol uvRect cornerR =
  let
    d = sdRoundedBox localM halfM cornerR
    maskA = aaFill d 0.0018
    lu = case localUv of Vec2 x _ -> x
    lv = case localUv of Vec2 _ y -> y
    -- Smooth cinematic Ken Burns zoom & object-fit: cover aspect preservation (zero oval distortion!)
    kbT = Math.clampF (params.slideTime / Math.maxF 0.5 params.slideDuration) 0.0 1.0
    zoom = 1.0 - kbT * 0.11
    hw = Math.maxF 0.01 (case halfM of Vec2 x _ -> x)
    hh = Math.maxF 0.01 (case halfM of Vec2 _ y -> y)
    cardAspect = hw / hh
    scaleU = if cardAspect < 1.0 then cardAspect else 1.0
    scaleV = if cardAspect > 1.0 then 1.0 / cardAspect else 1.0
    u0 = case uvRect of Vec4 a _ _ _ -> a
    v0 = case uvRect of Vec4 _ b _ _ -> b
    uw = case uvRect of Vec4 _ _ c _ -> c
    vh = case uvRect of Vec4 _ _ _ d' -> d'
    ku = u0 + ((lu - 0.5) * zoom * scaleU + 0.5 + (kbT - 0.5) * 0.04) * uw
    kv = v0 + ((lv - 0.5) * zoom * scaleV + 0.5) * vh
    s = sample2D mediaTex clampSmp (vec2 (Math.clampF ku 0.002 0.998) (Math.clampF kv 0.002 0.998))
    mRgb = vec3 (case s of Vec4 r _ _ _ -> r) (case s of Vec4 _ g _ _ -> g) (case s of Vec4 _ _ b _ -> b)
    tRgb = vec3 (case tintCol of Vec4 r _ _ _ -> r) (case tintCol of Vec4 _ g _ _ -> g) (case tintCol of Vec4 _ _ b _ -> b)
    -- Subtle editorial bottom-edge gradient for lower-third contrast + crisp white hair-border
    vign = 1.0 - Math.smoothstep 0.55 1.0 lv * 0.28
    border = aaStroke (d + 0.0022) 0.0022 0.0015 * 0.42
    rgb = add3 (scale3 vign (mix3 mRgb (vec3 ((case mRgb of Vec3 r _ _ -> r) * (case tRgb of Vec3 r _ _ -> r)) ((case mRgb of Vec3 _ g _ -> g) * (case tRgb of Vec3 _ g _ -> g)) ((case mRgb of Vec3 _ _ b -> b) * (case tRgb of Vec3 _ _ b -> b))) 0.18)) (scale3 border (vec3 1.0 1.0 1.0))
  in
    vec4 (case rgb of Vec3 r _ _ -> r) (case rgb of Vec3 _ g _ -> g) (case rgb of Vec3 _ _ b -> b) maskA

-- | `@fragment` compositor: reads `Array ResolvedLayer` zero-copy, binds 3 `Texture2D`
-- | handles (`msdfAtlas`, `mediaTex`, `blurTex`) and 2 `Sampler` handles (`clampSmp`, `repeatSmp`).
fsLayer
  :: StudioParams
  -> Array ResolvedLayer
  -> Texture2D
  -> Texture2D
  -> Texture2D
  -> Sampler
  -> Sampler
  -> LayerVaryings
  -> Vec4
fsLayer params layers msdfTex mediaTex blurTex clampSmp repeatSmp v =
  let
    l = Buffer.index layers v.layerIdx
    maskCov = evalLayerMask l.mask v.localUv v.localMetric v.halfMetric v.maskU
    raw = case l.kind of
      GradientBackdrop colA colB waveAmp ->
        shadeBackdrop params mediaTex repeatSmp v.screenUv colA colB waveAmp

      FrostedGlassCard cornerR borderW borderCol ->
        shadeGlassCard params blurTex clampSmp v.screenUv v.localMetric v.halfMetric l.colorA cornerR borderW borderCol

      VectorPill cornerR strokeW ->
        let
          d = sdRoundedBox v.localMetric v.halfMetric cornerR
          fillA = aaFill d 0.0014
          cA = vec3 (case l.colorA of Vec4 r _ _ _ -> r) (case l.colorA of Vec4 _ g _ _ -> g) (case l.colorA of Vec4 _ _ b _ -> b)
          cB = vec3 (case l.colorB of Vec4 r _ _ _ -> r) (case l.colorB of Vec4 _ g _ _ -> g) (case l.colorB of Vec4 _ _ b _ -> b)
          lu = case v.localUv of Vec2 x _ -> x
          lv = case v.localUv of Vec2 _ y -> y
          grad = mix3 cA cB (lu * 0.65 + (1.0 - lv) * 0.35)
          -- Glossy studio highlight across top half + crisp specular hairline rim
          sheen = Math.smoothstep 0.55 0.0 lv * 0.20
          borderM = if strokeW > 0.0008 then aaStroke (d + strokeW * 0.32) (strokeW * 0.32) 0.0012 else 0.0
          pillCol = mix3 (add3 grad (scale3 sheen (vec3 1.0 1.0 1.0))) (vec3 1.0 1.0 1.0) (borderM * 0.58)
          -- Subtle ambient glow right outside glossy pill/bars (exact Porter-Duff over)
          glowA = Math.exp (negate (Math.maxF 0.0 d) * 34.0) * 0.22 * (1.0 - fillA)
          outA = fillA + glowA * (1.0 - fillA)
          fgW = fillA / Math.maxF 0.001 outA
          rgb = mix3 grad pillCol fgW
        in
          vec4 (case rgb of Vec3 r _ _ -> r) (case rgb of Vec3 _ g _ -> g) (case rgb of Vec3 _ _ b -> b) outA

      VectorArc radius thick sweepFrac ->
        shadeVectorArc v.localMetric l.colorA l.colorB radius thick sweepFrac v.animU

      VectorCurve ctrlOff endOff thick ->
        shadeVectorCurve v.localUv v.localMetric v.halfMetric l.colorA l.colorB ctrlOff endOff thick v.animU

      MsdfTextQuad uvRect pxRange ->
        shadeMsdfText msdfTex clampSmp v.localUv l.colorA l.colorB uvRect pxRange

      MediaCard uvRect cornerR ->
        shadeMediaCard params mediaTex clampSmp v.localUv v.localMetric v.halfMetric l.colorA uvRect cornerR

    rr = case raw of Vec4 r _ _ _ -> r
    rg = case raw of Vec4 _ g _ _ -> g
    rb = case raw of Vec4 _ _ b _ -> b
    ra = case raw of Vec4 _ _ _ a -> a
    -- Apply blend-mode stylistic boost (Additive / Screen light-leaks & badges pop brightly!)
    boosted = case l.blend of
      BlendNormal -> vec3 rr rg rb
      BlendAdd -> scale3 1.35 (vec3 rr rg rb)
      BlendScreen -> vec3 (1.0 - (1.0 - rr) * 0.72) (1.0 - (1.0 - rg) * 0.72) (1.0 - (1.0 - rb) * 0.72)
      BlendMultiply -> scale3 0.78 (vec3 rr rg rb)
    finalA = Math.clampF (ra * v.alpha * maskCov) 0.0 1.0
  in
    vec4
      (case boosted of Vec3 x _ _ -> x)
      (case boosted of Vec3 _ y _ -> y)
      (case boosted of Vec3 _ _ z -> z)
      finalA

-- =============================================================================
-- 5. STAGE 3 (@fragment): MULTI-PASS KAWASE FROSTED-GLASS BACKDROP BLUR
-- =============================================================================

sampleRgb :: Texture2D -> Sampler -> Number -> Number -> Vec3
sampleRgb tex smp u v =
  let s = sample2D tex smp (vec2 (Math.clampF u 0.002 0.998) (Math.clampF v 0.002 0.998))
  in vec3 (case s of Vec4 r _ _ _ -> r) (case s of Vec4 _ g _ _ -> g) (case s of Vec4 _ _ b _ -> b)

fsKawaseBlur :: BlurParams -> Texture2D -> Sampler -> Vec2 -> Vec4
fsKawaseBlur params srcTex smp uv =
  let
    u = case uv of Vec2 x _ -> x
    v = case uv of Vec2 _ y -> y
    dx = (case params.texelSize of Vec2 x _ -> x) * (params.offset + 0.5)
    dy = (case params.texelSize of Vec2 _ y -> y) * (params.offset + 0.5)
    c0 = sampleRgb srcTex smp u v
    c1 = sampleRgb srcTex smp (u - dx) (v - dy)
    c2 = sampleRgb srcTex smp (u + dx) (v - dy)
    c3 = sampleRgb srcTex smp (u - dx) (v + dy)
    c4 = sampleRgb srcTex smp (u + dx) (v + dy)
    avg = add3 (scale3 0.20 c0) (scale3 0.20 (add3 (add3 c1 c2) (add3 c3 c4)))
  in
    vec4
      (case avg of Vec3 r _ _ -> r)
      (case avg of Vec3 _ g _ -> g)
      (case avg of Vec3 _ _ b -> b)
      1.0

-- =============================================================================
-- 6. STAGE 4 (@fragment): DUAL-SCENE EDITORIAL TRANSITIONS & BROADCAST GRADE
-- =============================================================================

fsTransition :: TransitionParams -> Texture2D -> Texture2D -> Sampler -> Vec2 -> Vec4
fsTransition params texA texB smp uv =
  let
    u = case uv of Vec2 x _ -> x
    v = case uv of Vec2 _ y -> y
    p = Math.clampF params.progress 0.0 1.0
    colA = sampleRgb texA smp u v
    colB = sampleRgb texB smp u v
    acc = vec3
      (case params.accentColor of Vec4 r _ _ _ -> r)
      (case params.accentColor of Vec4 _ g _ _ -> g)
      (case params.accentColor of Vec4 _ _ b _ -> b)

    blended =
      if p <= 0.001 then
        colA
      else if p >= 0.999 then
        colB
      else
        case params.transition of
          TransCrossDissolve ->
            mix3 colA colB (Math.smoothstep 0.0 1.0 p)

          TransWipe angle glowAmt ->
            let
              pe = cubicBezier1D 0.65 0.0 0.35 1.0 p
              proj = (u - 0.5) * Math.cos angle + (v - 0.5) * Math.sin angle + 0.5
              edge = pe * 1.35 - 0.175
              m = 1.0 - Math.smoothstep (edge - 0.032) (edge + 0.032) proj
              env = Math.sin (p * Math.pi)
              streak = Math.exp (negate (Math.abs (proj - edge)) * 22.0) * glowAmt * env
              core = Math.exp (negate (Math.abs (proj - edge)) * 85.0) * 0.65 * env
            in
              add3 (add3 (mix3 colA colB m) (scale3 streak acc)) (scale3 core (vec3 1.0 1.0 1.0))

          TransZoomBlur strength ->
            let
              pe = cubicBezier1D 0.72 0.0 0.28 1.0 p
              env = Math.sin (p * Math.pi)
              blurAmt = env * strength * 0.048
              du = (u - 0.5) * blurAmt
              dv = (v - 0.5) * blurAmt
              -- Prismatic chromatic zoom-burst across R / G / B channels!
              a0 = sampleRgb texA smp (u - du * 1.3) (v - dv * 1.3)
              a1 = sampleRgb texA smp (u - du * 0.7) (v - dv * 0.7)
              a2 = sampleRgb texA smp (u - du * 2.1) (v - dv * 2.1)
              zA = vec3 (case a2 of Vec3 r _ _ -> r) (case a0 of Vec3 _ g _ -> g) (case a1 of Vec3 _ _ b -> b)
              b0 = sampleRgb texB smp (u + du * 1.3) (v + dv * 1.3)
              b1 = sampleRgb texB smp (u + du * 0.7) (v + dv * 0.7)
              b2 = sampleRgb texB smp (u + du * 2.1) (v + dv * 2.1)
              zB = vec3 (case b2 of Vec3 r _ _ -> r) (case b0 of Vec3 _ g _ -> g) (case b1 of Vec3 _ _ b -> b)
              flash = Math.pow env 3.0 * 0.16
            in
              add3 (mix3 zA zB pe) (scale3 flash acc)

          TransSplitReveal gap ->
            let
              pe = cubicBezier1D 0.76 0.0 0.24 1.0 p
              distY = Math.abs (v - 0.5)
              door = pe * 0.56
              inB = 1.0 - Math.smoothstep (door - 0.012) (door + 0.012) distY
              rim = Math.exp (negate (Math.abs (distY - door)) * 42.0) * gap * Math.sin (p * Math.pi)
              -- Slide outgoing scene A apart vertically like sleek broadcast shutters
              shiftV = if v < 0.5 then v + door * 0.35 else v - door * 0.35
              slideA = sampleRgb texA smp u shiftV
            in
              add3 (mix3 slideA colB inB) (scale3 rim acc)

          TransIris ->
            let
              pe = cubicBezier1D 0.68 0.0 0.32 1.0 p
              dx = (u - 0.5) * params.aspect
              dy = v - 0.5
              r = Math.sqrt (dx * dx + dy * dy)
              maxR = Math.sqrt (0.25 * params.aspect * params.aspect + 0.25) + 0.05
              curR = pe * maxR
              inB = 1.0 - Math.smoothstep (curR - 0.018) (curR + 0.018) r
              ring = Math.exp (negate (Math.abs (r - curR)) * 34.0) * 0.65 * Math.sin (p * Math.pi)
            in
              add3 (mix3 colA colB inB) (scale3 ring acc)

    -- Subtle broadcast cinema contrast lift, vignette & 8-bit anti-banding dither (2K ready!)
    vx = u * 2.0 - 1.0
    vy = v * 2.0 - 1.0
    vign = 1.0 - (vx * vx * 0.35 + vy * vy * 0.48) * 0.10
    vCol = scale3 vign blended
    -- Subtle studio highlight lift for luminous glass & accents
    vr = case vCol of Vec3 r _ _ -> r
    vg = case vCol of Vec3 _ g _ -> g
    vb = case vCol of Vec3 _ _ b -> b
    luma = vr * 0.299 + vg * 0.587 + vb * 0.114
    punch = 1.0 + Math.smoothstep 0.45 1.0 luma * 0.08
    dither = (Math.fract (Math.sin (u * 1298.98 + v * 7823.3) * 43758.5453) - 0.5) / 255.0
    ditherV = vec3 dither dither dither
    graded = clamp3 (add3 (scale3 punch vCol) ditherV) (vec3 0.0 0.0 0.0) (vec3 1.0 1.0 1.0)
  in
    vec4
      (case graded of Vec3 r _ _ -> r)
      (case graded of Vec3 _ g _ -> g)
      (case graded of Vec3 _ _ b -> b)
      1.0
