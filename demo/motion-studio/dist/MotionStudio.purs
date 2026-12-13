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
import Purwgsl.Vec (Vec2(..), Vec3(..), Vec4(..), add2, add3, clamp3, length2, mix2, mix3, scale2, scale3, sub2, vec2, vec3, vec4)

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
    -- Smooth organic SaaS mesh gradient with flowing color orbs!
    w1 = Math.sin (su * 3.1 + t * 0.65) * Math.cos (sv * 2.6 - t * 0.48) * waveAmp
    w2 = Math.cos ((su - sv) * 3.8 + t * 0.52) * waveAmp * 0.65
    gradT = Math.clampF (su * 0.55 + sv * 0.45 + w1 + w2) 0.0 1.0
    cA = vec3 (case colA of Vec4 r _ _ _ -> r) (case colA of Vec4 _ g _ _ -> g) (case colA of Vec4 _ _ b _ -> b)
    cB = vec3 (case colB of Vec4 r _ _ _ -> r) (case colB of Vec4 _ g _ _ -> g) (case colB of Vec4 _ _ b _ -> b)
    acc = vec3 (case params.brandAccent of Vec4 r _ _ _ -> r) (case params.brandAccent of Vec4 _ g _ _ -> g) (case params.brandAccent of Vec4 _ _ b _ -> b)
    base = mix3 cA cB gradT

    -- Floating luminous bokeh gradient orb driven by brandAccent + beatPulse
    orbCenter = vec2 (0.74 + Math.sin (t * 0.45) * 0.12) (0.28 + Math.cos (t * 0.38) * 0.10)
    orbDist = length2 (vec2 ((su - (case orbCenter of Vec2 x _ -> x)) * params.aspect) (sv - (case orbCenter of Vec2 _ y -> y)))
    orbGlow = Math.exp (negate orbDist * orbDist * 3.4) * (0.34 + params.beatPulse * 0.14)

    -- Subtle repeating editorial dot-grid pattern sampled with `smp_1` (LinearRepeat)!
    patUv = vec2 (su * 8.0 * params.aspect + t * 0.05) (sv * 8.0 - t * 0.035)
    patS = sample2D patTex repSmp patUv
    patLuma = (case patS of Vec4 _ _ _ a -> a) * 0.095

    rgb = add3 (add3 base (scale3 orbGlow acc)) (scale3 patLuma (vec3 1.0 1.0 1.0))
  in
    vec4 (case rgb of Vec3 r _ _ -> r) (case rgb of Vec3 _ g _ -> g) (case rgb of Vec3 _ _ b -> b) 1.0

shadeGlassCard :: Texture2D -> Sampler -> Vec2 -> Vec2 -> Vec2 -> Vec4 -> Number -> Number -> Vec4 -> Vec4
shadeGlassCard blurTex clampSmp screenUv localM halfM tintCol cornerR borderW borderCol =
  let
    d = sdRoundedBox localM halfM cornerR
    fillA = aaFill d 0.0018
    -- Sample real multi-pass Kawase blurred backdrop texture (`tex_2`) with subtle lens refraction!
    refractUv = add2 screenUv (scale2 0.0045 localM)
    bgS = sample2D blurTex clampSmp (vec2 (Math.clampF (case refractUv of Vec2 x _ -> x) 0.002 0.998) (Math.clampF (case refractUv of Vec2 _ y -> y) 0.002 0.998))
    bgRgb = vec3 (case bgS of Vec4 r _ _ _ -> r) (case bgS of Vec4 _ g _ _ -> g) (case bgS of Vec4 _ _ b _ -> b)
    tRgb = vec3 (case tintCol of Vec4 r _ _ _ -> r) (case tintCol of Vec4 _ g _ _ -> g) (case tintCol of Vec4 _ _ b _ -> b)
    tAlpha = case tintCol of Vec4 _ _ _ a -> a
    bRgb = vec3 (case borderCol of Vec4 r _ _ _ -> r) (case borderCol of Vec4 _ g _ _ -> g) (case borderCol of Vec4 _ _ b _ -> b)
    bAlpha = case borderCol of Vec4 _ _ _ a -> a

    -- Crisp diagonal glass specular highlight + razor-fine top-left rim catchlight
    lx = case localM of Vec2 x _ -> x
    ly = case localM of Vec2 _ y -> y
    hw = Math.maxF 0.05 (case halfM of Vec2 x _ -> x)
    hh = Math.maxF 0.05 (case halfM of Vec2 _ y -> y)
    topSheen = Math.smoothstep 0.18 1.0 (ly / hh) * 0.16
    rimCatch = Math.smoothstep (-0.2) 1.0 ((ly / hh) * 0.72 - (lx / hw) * 0.28)
    frosted = add3 (mix3 bgRgb tRgb tAlpha) (scale3 topSheen (vec3 1.0 1.0 1.0))
    bw = Math.maxF 0.0022 (borderW * 0.55)
    borderMask = aaStroke (d + bw * 0.5) (bw * 0.5) 0.0015
    rimBoost = Math.clampF (bAlpha * (0.68 + rimCatch * 0.72)) 0.0 1.0
    rgb = mix3 frosted bRgb (borderMask * rimBoost)

    -- Soft ambient drop shadow outside the glass perimeter (exact Porter-Duff over, zero dark corner seam!)
    shadowA = (1.0 - Math.smoothstep 0.0 0.055 (Math.maxF 0.0 d)) * 0.30 * (1.0 - fillA)
    outA = fillA + shadowA * (1.0 - fillA)
    fgW = fillA / Math.maxF 0.001 outA
    outRgb = mix3 (vec3 0.02 0.03 0.08) rgb fgW
  in
    vec4 (case outRgb of Vec3 r _ _ -> r) (case outRgb of Vec3 _ g _ -> g) (case outRgb of Vec3 _ _ b -> b) outA

shadeVectorArc :: Vec2 -> Vec4 -> Vec4 -> Number -> Number -> Number -> Number -> Vec4
shadeVectorArc localM colA colB radius thick sweepFrac animU =
  let
    px = case localM of Vec2 x _ -> x
    py = case localM of Vec2 _ y -> y
    -- Track background ring (subtle translucent dark halo)
    dTrack = sdRing localM radius thick
    trackA = aaFill dTrack 0.0018 * 0.24
    -- Angle clockwise starting from 12 o'clock (top)
    ang = Math.modF (Math.atan2 px py + Math.tau) Math.tau
    maxAng = Math.clampF (sweepFrac * Math.clampF animU 0.0 1.0) 0.001 0.999 * Math.tau
    inArc = if ang <= maxAng then 1.0 else 0.0
    -- Rounded glowing end-caps at start (0) and tip (maxAng)
    pStart = vec2 0.0 radius
    pEnd = vec2 (Math.sin maxAng * radius) (Math.cos maxAng * radius)
    capStart = aaFill (sdCircle (sub2 localM pStart) thick) 0.0018
    capEnd = aaFill (sdCircle (sub2 localM pEnd) thick) 0.0018
    arcA = Math.maxF (aaFill dTrack 0.0018 * inArc) (Math.maxF capStart capEnd)

    cA = vec3 (case colA of Vec4 r _ _ _ -> r) (case colA of Vec4 _ g _ _ -> g) (case colA of Vec4 _ _ b _ -> b)
    cB = vec3 (case colB of Vec4 r _ _ _ -> r) (case colB of Vec4 _ g _ _ -> g) (case colB of Vec4 _ _ b _ -> b)
    gradCol = mix3 cA cB (Math.clampF (ang / Math.maxF 0.01 maxAng) 0.0 1.0)
    tipGlow = Math.exp (negate (length2 (sub2 localM pEnd)) * 18.0) * 0.45 * (if animU > 0.05 then 1.0 else 0.0)
    rgb = add3 (mix3 (vec3 0.9 0.95 1.0) gradCol (Math.clampF (arcA * 1.4) 0.0 1.0)) (scale3 tipGlow cB)
    outA = Math.maxF trackA (Math.maxF arcA (tipGlow * 0.6))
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
    reveal = 1.0 - Math.smoothstep (animU - 0.02) (animU + 0.015) u
    strokeA = aaFill (d - thick) 0.0018 * reveal
    glowA = Math.exp (negate (Math.maxF 0.0 d) * 32.0) * 0.34 * reveal
    cA = vec3 (case colA of Vec4 r _ _ _ -> r) (case colA of Vec4 _ g _ _ -> g) (case colA of Vec4 _ _ b _ -> b)
    cB = vec3 (case colB of Vec4 r _ _ _ -> r) (case colB of Vec4 _ g _ _ -> g) (case colB of Vec4 _ _ b _ -> b)
    rgb = mix3 cA cB u
    outA = Math.maxF strokeA glowA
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
    -- Clean subtle drop shadow composited via exact Porter-Duff over (zero dark fringe on glyph edges!)
    sSh = sample2D atlasTex clampSmp (vec2 (au - uw * 0.0018) (av - vh * 0.009))
    shRgb = vec3 (case sSh of Vec4 r _ _ _ -> r) (case sSh of Vec4 _ g _ _ -> g) (case sSh of Vec4 _ _ b _ -> b)
    shA = msdfAlpha shRgb (pxRange * 0.38) * 0.28

    cA = vec3 (case colA of Vec4 r _ _ _ -> r) (case colA of Vec4 _ g _ _ -> g) (case colA of Vec4 _ _ b _ -> b)
    cB = vec3 (case colB of Vec4 r _ _ _ -> r) (case colB of Vec4 _ g _ _ -> g) (case colB of Vec4 _ _ b _ -> b)
    fillCol = mix3 cA cB lu
    outA = textA + shA * (1.0 - textA)
    fgW = textA / Math.maxF 0.001 outA
    rgb = mix3 (vec3 0.02 0.03 0.08) fillCol fgW
  in
    vec4 (case rgb of Vec3 r _ _ -> r) (case rgb of Vec3 _ g _ -> g) (case rgb of Vec3 _ _ b -> b) outA

shadeMediaCard :: StudioParams -> Texture2D -> Sampler -> Vec2 -> Vec2 -> Vec2 -> Vec4 -> Vec4 -> Number -> Vec4
shadeMediaCard params mediaTex clampSmp localUv localM halfM tintCol uvRect cornerR =
  let
    d = sdRoundedBox localM halfM cornerR
    maskA = aaFill d 0.0018
    lu = case localUv of Vec2 x _ -> x
    lv = case localUv of Vec2 _ y -> y
    -- Smooth cinematic Ken Burns zoom & gentle pan across the slide duration!
    kbT = Math.clampF (params.slideTime / Math.maxF 0.5 params.slideDuration) 0.0 1.0
    zoom = 1.0 - kbT * 0.11
    u0 = case uvRect of Vec4 a _ _ _ -> a
    v0 = case uvRect of Vec4 _ b _ _ -> b
    uw = case uvRect of Vec4 _ _ c _ -> c
    vh = case uvRect of Vec4 _ _ _ d' -> d'
    ku = u0 + ((lu - 0.5) * zoom + 0.5 + (kbT - 0.5) * 0.05) * uw
    kv = v0 + ((lv - 0.5) * zoom + 0.5) * vh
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
        shadeGlassCard blurTex clampSmp v.screenUv v.localMetric v.halfMetric l.colorA cornerR borderW borderCol

      VectorPill cornerR strokeW ->
        let
          d = sdRoundedBox v.localMetric v.halfMetric cornerR
          fillA = aaFill d 0.0018
          cA = vec3 (case l.colorA of Vec4 r _ _ _ -> r) (case l.colorA of Vec4 _ g _ _ -> g) (case l.colorA of Vec4 _ _ b _ -> b)
          cB = vec3 (case l.colorB of Vec4 r _ _ _ -> r) (case l.colorB of Vec4 _ g _ _ -> g) (case l.colorB of Vec4 _ _ b _ -> b)
          lu = case v.localUv of Vec2 x _ -> x
          lv = case v.localUv of Vec2 _ y -> y
          grad = mix3 cA cB (lu * 0.7 + lv * 0.3)
          sheen = Math.smoothstep 0.5 0.0 lv * 0.14
          borderM = if strokeW > 0.001 then aaStroke (d + strokeW * 0.35) (strokeW * 0.35) 0.0015 else 0.0
          rgb = mix3 (add3 grad (scale3 sheen (vec3 1.0 1.0 1.0))) (vec3 1.0 1.0 1.0) (borderM * 0.45)
        in
          vec4 (case rgb of Vec3 r _ _ -> r) (case rgb of Vec3 _ g _ -> g) (case rgb of Vec3 _ _ b -> b) fillA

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
              m = 1.0 - Math.smoothstep (edge - 0.04) (edge + 0.04) proj
              streak = Math.exp (negate (Math.abs (proj - edge)) * 22.0) * glowAmt * Math.sin (p * Math.pi)
            in
              add3 (mix3 colA colB m) (scale3 streak acc)

          TransZoomBlur strength ->
            let
              pe = cubicBezier1D 0.72 0.0 0.28 1.0 p
              blurAmt = Math.sin (p * Math.pi) * strength * 0.045
              du = (u - 0.5) * blurAmt
              dv = (v - 0.5) * blurAmt
              zA = scale3 0.3333 (add3 (add3 (sampleRgb texA smp u v) (sampleRgb texA smp (u - du) (v - dv))) (sampleRgb texA smp (u - du * 2.0) (v - dv * 2.0)))
              zB = scale3 0.3333 (add3 (add3 (sampleRgb texB smp u v) (sampleRgb texB smp (u + du) (v + dv))) (sampleRgb texB smp (u + du * 2.0) (v + dv * 2.0)))
              flash = Math.pow (Math.sin (p * Math.pi)) 3.0 * 0.14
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

    -- Subtle broadcast cinema vignette + 8-bit anti-banding dither for silky 1080p gradients
    vx = u * 2.0 - 1.0
    vy = v * 2.0 - 1.0
    vign = 1.0 - (vx * vx * 0.38 + vy * vy * 0.52) * 0.10
    dither = (Math.fract (Math.sin (u * 1298.98 + v * 7823.3) * 43758.5453) - 0.5) / 255.0
    ditherV = vec3 dither dither dither
    graded = clamp3 (add3 (scale3 vign blended) ditherV) (vec3 0.0 0.0 0.0) (vec3 1.0 1.0 1.0)
  in
    vec4
      (case graded of Vec3 r _ _ -> r)
      (case graded of Vec3 _ g _ -> g)
      (case graded of Vec3 _ _ b -> b)
      1.0
