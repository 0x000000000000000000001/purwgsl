module SuperWorld
  ( WorldTheme(..)
  , SparkleKind(..)
  , WorldParams
  , WorldVertex
  , ShadowVaryings
  , WorldVaryings
  , Actor
  , ActorVaryings
  , Sparkle
  , SparkleParams
  , SparkleVertex
  , SparkleVaryings
  , Bone
  , HeroVertex
  , HeroVaryings
  , GrassBlade
  , GrassVertex
  , GrassVaryings
  , PostParams
  , shadeWorldSky
  , vsWorldShadow
  , vsActorShadow
  , vsHeroShadow
  , fsShadow
  , vsWorld
  , fsWorld
  , vsActor
  , fsActor
  , vsHero
  , fsHero
  , vsGrass
  , fsGrass
  , stepSparkle
  , vsSparkle
  , fsSparkle
  , fsBloomExtract
  , fsBloomBlur
  , fsPost
  , module Purwgsl.Texture
  , module Purwgsl.Random
  , module Purwgsl.UInt
  ) where

import Prelude

import Purwgsl.Buffer as Buffer
import Purwgsl.Mat (Mat4, mulMat4Vec4)
import Purwgsl.Math as Math
import Purwgsl.Random (pcgHash, rand01)
import Purwgsl.Texture (Sampler(..), Texture2D(..), sample2D)
import Purwgsl.UInt (UInt, andU, fromInt, shrU, toInt, unpack4x8unorm)
import Purwgsl.Vec
  ( Vec2(..)
  , Vec3(..)
  , Vec4(..)
  , add3
  , clamp3
  , dot3
  , mix3
  , mul3
  , normalize3
  , pow3
  , reflect3
  , scale3
  , sub3
  , vec2
  , vec3
  , vec4
  )

-- | Kingdom atmosphere themes compiled directly to a WGSL `switch (theme.tag)`.
data WorldTheme
  = SunnyMeadow Number
  | SunsetHills Number
  | StarlightNight Number

-- | Particle burst variants sharing one zero-copy `@compute` -> `@vertex` GPU buffer.
data SparkleKind
  = DustPuff Number
  | CoinStar Number
  | BrickShard Number
  | Firework Number

-- | Shared graphics uniforms for sky, real-time shadow pass, static world, actors, grass & sparkles.
-- | `postMode`: 0.0 = direct SDR sRGB (CPU fallback), 1.0 = linear HDR + CoC alpha, 2.0 = Victory Celebration HDR.
type WorldParams =
  { viewProj :: Mat4
  , invViewProj :: Mat4
  , lightViewProj :: Mat4
  , cameraPos :: Vec3
  , heroPos :: Vec3
  , theme :: WorldTheme
  , time :: Number
  , postMode :: Number
  }

-- | Sculpted 3D vertex format shared by the static World 1-1 diorama and all 9 actor meshes.
type WorldVertex =
  { pos :: Vec3
  , normal :: Vec3
  , uv :: Vec2
  , tint :: Vec3
  , partId :: Int
  }

type ShadowVaryings =
  { clipPos :: Vec4
  , depth :: Number
  }

type WorldVaryings =
  { clipPos :: Vec4
  , worldPos :: Vec3
  , normal :: Vec3
  , uv :: Vec2
  , tint :: Vec3
  , partId :: Int
  }

-- | Dynamic instanced actor (Hero, Goombas, `?`/Brick blocks, Coins, Super Mushroom, Platforms, Flag).
type Actor =
  { pos :: Vec3
  , scale :: Vec3
  , yaw :: Number
  , animPhase :: Number
  , animMode :: Int
  , state :: Number
  , tint :: Vec3
  , kind :: Int
  }

type ActorVaryings =
  { clipPos :: Vec4
  , worldPos :: Vec3
  , normal :: Vec3
  , uv :: Vec2
  , tint :: Vec3
  , partId :: Int
  , glow :: Number
  }

-- | GPU `@compute` simulated particle burst element (dust, coin stars, brick shards, castle fireworks).
type Sparkle =
  { pos :: Vec3
  , vel :: Vec3
  , life :: Number
  , maxLife :: Number
  , scale :: Number
  , phase :: Number
  , kind :: SparkleKind
  , seed :: Int
  }

type SparkleParams =
  { dt :: Number
  , time :: Number
  , burstX :: Number
  , burstY :: Number
  , burstKind :: Int
  , burstSeed :: Int
  , burstActive :: Int
  , cameraX :: Number
  }

type SparkleVertex =
  { pos :: Vec3
  , normal :: Vec3
  }

type SparkleVaryings =
  { clipPos :: Vec4
  , worldPos :: Vec3
  , normal :: Vec3
  , color :: Vec3
  , glow :: Number
  }

-- | World-space skeletal skinning matrix (`M_world * M_bone_i * M_invBind_i`, 14 bones per hero).
type Bone =
  { mat :: Mat4
  }

-- | Compact 44-byte GPU-skinned hero vertex with bit-packed 4x8-bit `joints` and
-- | `pack4x8unorm` `weights` decoded natively in WGSL via `Purwgsl.UInt`.
type HeroVertex =
  { pos :: Vec3
  , normal :: Vec3
  , uv :: Vec2
  , joints :: UInt
  , weights :: UInt
  , matId :: Int
  }

type HeroVaryings =
  { clipPos :: Vec4
  , worldPos :: Vec3
  , normal :: Vec3
  , uv :: Vec2
  , matId :: Int
  }

-- | Static GPU-instanced 3D meadow grass tuft (`array<GrassBlade>`, 32 bytes aligned).
type GrassBlade =
  { pos :: Vec3
  , scale :: Number
  , yaw :: Number
  , phase :: Number
  , kind :: Number
  , pad :: Number
  }

type GrassVertex =
  { pos :: Vec3
  , normal :: Vec3
  , bend :: Number
  }

type GrassVaryings =
  { clipPos :: Vec4
  , worldPos :: Vec3
  , normal :: Vec3
  , bend :: Number
  , kind :: Number
  }

-- | Uniforms for the 3-shader Switch Cinema HDR Post-Processing pipeline (Bloom + Bokeh DoF + God Rays).
type PostParams =
  { texelSize :: Vec2
  , sunScreen :: Vec2
  , sunVisible :: Number
  , bloomStrength :: Number
  , dofStrength :: Number
  , nightFactor :: Number
  , time :: Number
  , victoryBoost :: Number
  }

-- =============================================================================
-- SHARED LIGHTING, THEME PALETTE & 16-BIT EXACT-TEXEL PCF SHADOW MAP HELPERS
-- =============================================================================

type ThemeLight =
  { sunDir :: Vec3
  , skyOrbDir :: Vec3
  , sunCol :: Vec3
  , skyZenith :: Vec3
  , skyMid :: Vec3
  , skyHorizon :: Vec3
  , cloudLight :: Vec3
  , cloudShadow :: Vec3
  , ambientSky :: Vec3
  , ambientGround :: Vec3
  , fogCol :: Vec3
  , nightFactor :: Number
  , lanternGlow :: Number
  }

themeLight :: WorldTheme -> ThemeLight
themeLight theme = case theme of
  SunnyMeadow _ ->
    { sunDir: normalize3 (vec3 0.44 0.82 0.36)
    , skyOrbDir: normalize3 (vec3 0.40 0.36 (-0.84))
    , sunCol: vec3 1.42 1.32 1.12
    , skyZenith: vec3 0.04 0.34 0.92
    , skyMid: vec3 0.18 0.58 0.98
    , skyHorizon: vec3 0.68 0.88 1.00
    , cloudLight: vec3 1.06 1.05 1.02
    , cloudShadow: vec3 0.58 0.74 0.94
    , ambientSky: vec3 0.32 0.50 0.78
    , ambientGround: vec3 0.24 0.30 0.16
    , fogCol: vec3 0.56 0.82 0.98
    , nightFactor: 0.0
    , lanternGlow: 0.08
    }
  SunsetHills _ ->
    { sunDir: normalize3 (vec3 (-0.50) 0.52 0.69)
    , skyOrbDir: normalize3 (vec3 (-0.44) 0.20 (-0.88))
    , sunCol: vec3 1.62 0.82 0.38
    , skyZenith: vec3 0.12 0.12 0.44
    , skyMid: vec3 0.86 0.34 0.28
    , skyHorizon: vec3 1.14 0.64 0.26
    , cloudLight: vec3 1.16 0.78 0.44
    , cloudShadow: vec3 0.42 0.24 0.44
    , ambientSky: vec3 0.36 0.24 0.44
    , ambientGround: vec3 0.24 0.16 0.12
    , fogCol: vec3 0.94 0.52 0.32
    , nightFactor: 0.0
    , lanternGlow: 0.42
    }
  StarlightNight _ ->
    { sunDir: normalize3 (vec3 0.36 0.80 0.48)
    , skyOrbDir: normalize3 (vec3 0.34 0.38 (-0.86))
    , sunCol: vec3 0.38 0.52 0.88
    , skyZenith: vec3 0.008 0.015 0.065
    , skyMid: vec3 0.022 0.055 0.17
    , skyHorizon: vec3 0.06 0.12 0.28
    , cloudLight: vec3 0.18 0.26 0.44
    , cloudShadow: vec3 0.04 0.07 0.15
    , ambientSky: vec3 0.08 0.13 0.28
    , ambientGround: vec3 0.04 0.06 0.12
    , fogCol: vec3 0.05 0.09 0.20
    , nightFactor: 1.0
    , lanternGlow: 0.78
    }

acesTonemap :: Vec3 -> Vec3
acesTonemap col =
  let
    x = case col of Vec3 r _ _ -> r
    y = case col of Vec3 _ g _ -> g
    z = case col of Vec3 _ _ b -> b
    tm v = Math.clampF ((v * (2.51 * v + 0.03)) / (v * (2.43 * v + 0.59) + 0.14)) 0.0 1.0
  in
    vec3 (tm x) (tm y) (tm z)

-- | Computes per-pixel Optical Circle-of-Confusion (CoC in [0, 1]) around the Hero focus plane.
-- | Keeps the entire gameplay strip & castle facade razor-sharp (`coc = 0`) while softly bokeh-ing distant hills & sky.
focusCoc :: Vec3 -> Vec3 -> Vec3 -> Number
focusCoc camPos heroPos worldPos =
  let
    fVec = sub3 heroPos camPos
    pVec = sub3 worldPos camPos
    fDist = Math.sqrt (dot3 fVec fVec)
    pDist = Math.sqrt (dot3 pVec pVec)
    delta = Math.abs (pDist - fDist)
  in
    Math.clampF ((delta - 6.5) / 14.0) 0.0 1.0

-- | Unified HDR / SDR output encoder:
-- | When `postMode > 0.5` (WebGPU HDR pipeline), outputs raw linear HDR in `.rgb` and optical CoC in `.a`.
-- | Otherwise (CPU JS fallback / raw SDR), applies ACES tonemapping + sRGB gamma directly.
finishColor :: Number -> Vec3 -> Number -> Vec4
finishColor postMode linearRgb coc =
  if postMode > 0.5 then
    vec4
      (case linearRgb of Vec3 r _ _ -> r)
      (case linearRgb of Vec3 _ g _ -> g)
      (case linearRgb of Vec3 _ _ b -> b)
      coc
  else
    let
      mapped = acesTonemap linearRgb
      outRgb = pow3 (clamp3 mapped (vec3 0.0 0.0 0.0) (vec3 1.0 1.0 1.0)) (vec3 (1.0 / 2.2) (1.0 / 2.2) (1.0 / 2.2))
    in
      vec4
        (case outRgb of Vec3 r _ _ -> r)
        (case outRgb of Vec3 _ g _ -> g)
        (case outRgb of Vec3 _ _ b -> b)
        1.0

-- | Analytical smooth-falloff point light with stylized Nintendo Switch wrap diffuse.
pointLight :: Vec3 -> Vec3 -> Vec3 -> Vec3 -> Number -> Number -> Vec3
pointLight worldPos normal lightPos lightCol radius intensity =
  let
    toL = sub3 lightPos worldPos
    d2 = dot3 toL toL
    invR2 = 1.0 / (radius * radius)
    fall = Math.maxF 0.0 (1.0 - d2 * invR2)
    atten = fall * fall * intensity
    invD = 1.0 / Math.maxF 0.06 (Math.sqrt d2)
    lDir = scale3 invD toL
    ndotl = Math.clampF ((dot3 normal lDir + 0.35) / 1.35) 0.0 1.0
  in
    scale3 (atten * ndotl) lightCol

-- | 5-light Royal Palace illumination cluster: cozy warm pools from torches, courtyard lanterns & rose-window jewel wash!
computeCastleLights :: ThemeLight -> Number -> Number -> Vec3 -> Vec3 -> Vec3
computeCastleLights lt t postMode worldPos normal =
  let
    kVic = if postMode > 1.5 then 1.18 else 1.0
    kL = lt.lanternGlow * kVic
    f1 = (0.92 + 0.08 * Math.sin (t * 6.4 + 0.5)) * kL
    f2 = (0.92 + 0.08 * Math.sin (t * 5.8 + 2.3)) * kL
    amber = vec3 1.42 0.62 0.14
    roseCol = vec3 1.15 0.38 0.88
    l1 = pointLight worldPos normal (vec3 115.68 3.00 2.68) amber 4.2 (0.68 * f1)
    l2 = pointLight worldPos normal (vec3 119.32 3.00 2.68) amber 4.2 (0.68 * f2)
    l3 = pointLight worldPos normal (vec3 114.35 1.42 3.35) amber 3.8 (0.58 * f2)
    l4 = pointLight worldPos normal (vec3 120.65 1.42 3.35) amber 3.8 (0.58 * f1)
    l5 = pointLight worldPos normal (vec3 117.50 7.80 2.15) roseCol 4.8 (0.46 * kL)
  in
    add3 (add3 l1 l2) (add3 (add3 l3 l4) l5)

-- | Fast dynamic local lighting across World 1-1: nearest glowing trail lantern + night hero bounce + Castle cluster!
computeLocalLights :: ThemeLight -> Number -> Number -> Vec3 -> Vec3 -> Vec3 -> Vec3
computeLocalLights lt t postMode heroPos worldPos normal =
  let
    wx = case worldPos of Vec3 x _ _ -> x
    flicker = (0.93 + 0.07 * Math.sin (t * 5.9 + wx * 0.4)) * lt.lanternGlow
    amber = vec3 1.42 0.66 0.16
    lampPos =
      if wx < 18.0 then vec3 1.44 1.98 (-2.05)
      else if wx < 38.0 then vec3 35.64 1.98 (-2.05)
      else if wx < 52.0 then vec3 40.94 1.98 (-2.05)
      else if wx < 68.5 then vec3 63.24 3.48 (-2.05)
      else if wx < 79.0 then vec3 73.64 3.48 (-2.05)
      else if wx < 96.0 then vec3 84.24 1.98 (-2.05)
      else vec3 108.04 1.98 (-2.05)
    trailLight = pointLight worldPos normal lampPos amber 5.6 (0.78 * flicker)
    heroLightPos = add3 heroPos (vec3 0.0 1.05 0.55)
    heroBounce = pointLight worldPos normal heroLightPos (vec3 1.05 0.88 0.68) 4.2 (0.26 * lt.nightFactor)
    castleGlow = if wx > 109.0 then computeCastleLights lt t postMode worldPos normal else vec3 0.0 0.0 0.0
  in
    add3 (add3 trailLight heroBounce) castleGlow

-- | Exact-texel-center 16-bit RG depth sample from the 1024x1024 real-time shadow map.
-- | Snapping to `(floor(u * 1024) + 0.5) / 1024` reads the exact stored texel even through
-- | a linear sampler (shared with `tex_0` PBR albedo atlas), avoiding RG byte-wrap artifacts.
shadowTap :: Texture2D -> Sampler -> Number -> Number -> Number -> Number
shadowTap shadowTex smp u v compareZ =
  let
    tu = (Math.floor (u * 1024.0) + 0.5) / 1024.0
    tv = (Math.floor (v * 1024.0) + 0.5) / 1024.0
    enc = sample2D shadowTex smp (vec2 tu tv)
    r = case enc of Vec4 x _ _ _ -> x
    g = case enc of Vec4 _ y _ _ -> y
    zMap = r + g / 255.0
  in
    if compareZ <= zMap then 1.0 else 0.0

-- | 5-tap PCF soft shadow filter in light orthographic clip space.
computeSoftShadow :: Mat4 -> Texture2D -> Sampler -> Vec3 -> Vec3 -> Vec3 -> Number
computeSoftShadow lightVP shadowTex smp worldPos n sunDir =
  let
    wx = case worldPos of Vec3 x _ _ -> x
    wy = case worldPos of Vec3 _ y _ -> y
    wz = case worldPos of Vec3 _ _ z -> z
    -- Slight normal pushout eliminates self-shadowing acne on angled bevels and limbs
    nx = case n of Vec3 x _ _ -> x
    ny = case n of Vec3 _ y _ -> y
    nz = case n of Vec3 _ _ z -> z
    lp = mulMat4Vec4 lightVP (vec4 (wx + nx * 0.06) (wy + ny * 0.06) (wz + nz * 0.06) 1.0)
    lx = case lp of Vec4 x _ _ _ -> x
    ly = case lp of Vec4 _ y _ _ -> y
    lz = case lp of Vec4 _ _ z _ -> z
    lw = case lp of Vec4 _ _ _ w -> w
    invW = 1.0 / Math.maxF 0.0001 lw
    su = lx * invW * 0.5 + 0.5
    sv = 0.5 - ly * invW * 0.5
    sz = lz * invW
    ndotl = Math.maxF 0.0 (dot3 n sunDir)
    bias = 0.0024 + 0.0038 * (1.0 - ndotl)
    cmp = sz - bias
    stepUV = 1.35 / 1024.0
  in
    if su > 0.01 && su < 0.99 && sv > 0.01 && sv < 0.99 && sz > 0.0 && sz < 0.998 then
      let
        s0 = shadowTap shadowTex smp su sv cmp
        s1 = shadowTap shadowTex smp (su - stepUV) (sv - stepUV) cmp
        s2 = shadowTap shadowTex smp (su + stepUV) (sv - stepUV) cmp
        s3 = shadowTap shadowTex smp (su - stepUV) (sv + stepUV) cmp
        s4 = shadowTap shadowTex smp (su + stepUV) (sv + stepUV) cmp
      in
        s0 * 0.32 + (s1 + s2 + s3 + s4) * 0.17
    else
      1.0

-- =============================================================================
-- SHADER 1: NINTENDO SWITCH-STYLE SKY, PUFFY CUMULUS CLOUDS & DISTANT PEAKS
-- =============================================================================

cloudPuff :: Number -> Number -> Number -> Number -> Number -> Number -> Number
cloudPuff x y cx cy rx ry =
  let
    dx = (x - cx) / rx
    dy = (y - cy) / ry
    d = Math.sqrt (dx * dx + dy * dy)
  in
    1.0 - Math.smoothstep 0.72 1.0 d

shadeWorldSky :: WorldParams -> Vec2 -> Vec4
shadeWorldSky params (Vec2 u v) =
  let
    lt = themeLight params.theme
    ndcX = u * 2.0 - 1.0
    ndcY = 1.0 - v * 2.0
    clipFar = mulMat4Vec4 params.invViewProj (vec4 ndcX ndcY 1.0 1.0)
    fw = case clipFar of Vec4 _ _ _ w -> w
    invW = 1.0 / Math.maxF 0.0001 (Math.abs fw)
    fx = (case clipFar of Vec4 x _ _ _ -> x) * invW
    fy = (case clipFar of Vec4 _ y _ _ -> y) * invW
    fz = (case clipFar of Vec4 _ _ z _ -> z) * invW
    rayDir = normalize3 (sub3 (vec3 fx fy fz) params.cameraPos)
    ry = case rayDir of Vec3 _ y _ -> y
    rx = case rayDir of Vec3 x _ _ -> x
    camX = case params.cameraPos of Vec3 x _ _ -> x

    -- Rich 3-band Switch sky gradient
    upT = Math.clampF (ry * 1.45 + 0.18) 0.0 1.0
    skyLo = mix3 lt.skyHorizon lt.skyMid (Math.smoothstep 0.0 0.48 upT)
    skyBase = mix3 skyLo lt.skyZenith (Math.smoothstep 0.34 0.96 upT)

    -- Visible Sky Sun / Full Moon disc + golden HDR bloom halo (drives silky God Rays in fsPost!)
    sunDot = Math.maxF 0.0 (dot3 rayDir lt.skyOrbDir)
    sunDisc = Math.smoothstep 0.9962 0.9986 sunDot
    sunHalo = Math.pow sunDot 12.0 * 0.42 + Math.pow sunDot 84.0 * 0.68
    orbTint = if lt.nightFactor > 0.5 then vec3 0.88 0.96 1.25 else vec3 1.38 1.22 0.88
    sunCol = add3 (scale3 sunHalo lt.sunCol) (scale3 (sunDisc * 2.8) orbTint)

    -- Starlight Night twinkling constellation stars (zero cost in day via nightFactor)
    starU = Math.floor ((u + camX * 0.002) * 140.0)
    starV = Math.floor (v * 82.0)
    starHash = Math.fract (Math.sin (starU * 127.1 + starV * 311.7) * 43758.5453)
    starCellU = Math.fract ((u + camX * 0.002) * 140.0) - 0.5
    starCellV = Math.fract (v * 82.0) - 0.5
    starDist = Math.sqrt (starCellU * starCellU + starCellV * starCellV)
    twinkle = 0.65 + 0.35 * Math.sin (params.time * 3.4 + starHash * 28.0)
    starMask =
      if starHash > 0.972 && ry > 0.02 then
        (1.0 - Math.smoothstep 0.04 0.24 starDist) * twinkle * lt.nightFactor
      else
        0.0

    -- Soft pastel rainbow arc in Sunny Meadow sky!
    rbX = u - 0.72 + Math.sin (camX * 0.006) * 0.08
    rbY = (1.0 - v) - 0.10
    rbR = Math.sqrt (rbX * rbX + rbY * rbY)
    rbBand = (1.0 - Math.smoothstep 0.0 0.065 (Math.abs (rbR - 0.44))) * (1.0 - lt.nightFactor) * Math.smoothstep 0.0 0.16 ry
    rbPhase = Math.clampF ((rbR - 0.38) / 0.12) 0.0 1.0
    rbCol = vec3
      (0.5 + 0.5 * Math.cos (6.283 * (rbPhase + 0.0)))
      (0.5 + 0.5 * Math.cos (6.283 * (rbPhase + 0.33)))
      (0.5 + 0.5 * Math.cos (6.283 * (rbPhase + 0.67)))

    -- Stylized plump Nintendo Switch parallax cumulus clouds (5-puff rich volumetric shading!)
    scrollFar = camX * 0.007 + params.time * 0.005
    cx1 = Math.fract (u * 1.9 + scrollFar)
    cy1 = 1.0 - v
    p1a = Math.maxF (cloudPuff cx1 cy1 0.28 0.74 0.14 0.058) (cloudPuff cx1 cy1 0.40 0.79 0.14 0.084)
    p1b = Math.maxF (cloudPuff cx1 cy1 0.53 0.77 0.15 0.076) (cloudPuff cx1 cy1 0.66 0.73 0.13 0.054)
    p1 = Math.maxF p1a p1b
    scrollNear = camX * 0.013 + params.time * 0.009
    cx2 = Math.fract (u * 1.35 + scrollNear + 0.41)
    p2a = Math.maxF (cloudPuff cx2 cy1 0.24 0.61 0.13 0.048) (cloudPuff cx2 cy1 0.37 0.66 0.13 0.070)
    p2b = Math.maxF (cloudPuff cx2 cy1 0.50 0.63 0.14 0.062) (cloudPuff cx2 cy1 0.61 0.59 0.12 0.046)
    p2 = Math.maxF p2a p2b
    cloudAlpha = Math.clampF (Math.maxF p1 p2) 0.0 1.0
    cloudTopShade = Math.smoothstep 0.54 0.83 cy1
    cloudColor = mix3 lt.cloudShadow lt.cloudLight (0.28 + 0.72 * cloudTopShade)

    -- Layered painterly distant alpine mountain silhouettes with sunlit snow-capped peaks!
    mX = rx * 2.6 + camX * 0.022
    mRidge =
      0.045
        + 0.082 * Math.sin (mX * 1.15 + 0.6)
        + 0.046 * Math.cos (mX * 2.45 - 0.8)
        + 0.022 * Math.sin (mX * 4.30 + 1.2)
    mMask = 1.0 - Math.smoothstep (mRidge - 0.006) (mRidge + 0.006) ry
    snowBand = Math.smoothstep (mRidge - 0.042) (mRidge - 0.010) ry * Math.smoothstep 0.085 0.135 mRidge
    mSlope = mix3 (scale3 0.66 lt.fogCol) lt.skyMid 0.36
    mCol = mix3 mSlope (scale3 1.08 lt.cloudLight) (snowBand * 0.72)

    c0 = add3 skyBase sunCol
    c1 = add3 c0 (scale3 (starMask * 1.4) (vec3 0.94 0.96 1.08))
    c2 = add3 c1 (scale3 (rbBand * 0.18) rbCol)
    c3 = mix3 c2 cloudColor (cloudAlpha * 0.94)
    c4 = mix3 c3 mCol (mMask * 0.78)
  in
    finishColor params.postMode c4 0.70

-- =============================================================================
-- SHARED ARTICULATED ACTOR DEFORMATION (Used by BOTH Shadow Pass & Main Pass!)
-- =============================================================================

type DeformedVertex =
  { worldPos :: Vec3
  , worldNorm :: Vec3
  }

rotZ :: Number -> Number -> Number -> Number -> Number -> { x :: Number, y :: Number }
rotZ x y px py ang =
  let
    dx = x - px
    dy = y - py
    c = Math.cos ang
    s = Math.sin ang
  in
    { x: px + dx * c - dy * s
    , y: py + dx * s + dy * c
    }

rotNormZ :: Number -> Number -> Number -> { x :: Number, y :: Number }
rotNormZ nx ny ang =
  let
    c = Math.cos ang
    s = Math.sin ang
  in
    { x: nx * c - ny * s
    , y: nx * s + ny * c
    }

deformActorVertex :: WorldParams -> Actor -> WorldVertex -> DeformedVertex
deformActorVertex params a v =
  let
    lx0 = case v.pos of Vec3 x _ _ -> x
    ly0 = case v.pos of Vec3 _ y _ -> y
    lz0 = case v.pos of Vec3 _ _ z -> z
    nx0 = case v.normal of Vec3 x _ _ -> x
    ny0 = case v.normal of Vec3 _ y _ -> y
    nz0 = case v.normal of Vec3 _ _ z -> z

    -- Per-actor procedural articulation (runs cleanly on GPU for both shadow & main pass!)
    localAnim = case a.animMode of
      -- 1: Articulated Nintendo Switch Plumber Hero!
      1 ->
        let
          isWin = a.state >= 3.5
          isAir = a.state >= 1.5 && a.state < 3.5
          runBlend = if a.state < 1.5 then Math.clampF a.state 0.0 1.0 else 0.0
          swing = Math.sin a.animPhase * 0.92 * runBlend
          bob = Math.abs (Math.sin a.animPhase) * 0.075 * runBlend
          idleBreath = Math.sin (params.time * 3.2) * 0.015 * (1.0 - runBlend)
        in
          case v.partId of
            -- Left Arm (shoulder pivot y=0.94)
            2 ->
              let
                ang =
                  if isWin then 2.45 + 0.18 * Math.sin (params.time * 8.0)
                  else if isAir then -0.88
                  else negate swing * 1.05
                p = rotZ lx0 ly0 0.0 0.94 ang
                n = rotNormZ nx0 ny0 ang
              in
                { x: p.x, y: p.y + bob + idleBreath, z: lz0, nx: n.x, ny: n.y, nz: nz0 }
            -- Right Arm (iconic upward Mario jump fist!)
            3 ->
              let
                ang =
                  if isWin then 2.45 - 0.18 * Math.sin (params.time * 8.0)
                  else if isAir then 2.48
                  else swing * 1.05
                p = rotZ lx0 ly0 0.0 0.94 ang
                n = rotNormZ nx0 ny0 ang
              in
                { x: p.x, y: p.y + bob + idleBreath, z: lz0, nx: n.x, ny: n.y, nz: nz0 }
            -- Left Leg (hip pivot y=0.44)
            4 ->
              let
                ang = if isAir then 0.72 else if isWin then 0.08 else swing
                p = rotZ lx0 ly0 0.0 0.44 ang
                n = rotNormZ nx0 ny0 ang
              in
                { x: p.x, y: p.y + bob * 0.5, z: lz0, nx: n.x, ny: n.y, nz: nz0 }
            -- Right Leg (hip pivot y=0.44)
            5 ->
              let
                ang = if isAir then -0.62 else if isWin then -0.08 else negate swing
                p = rotZ lx0 ly0 0.0 0.44 ang
                n = rotNormZ nx0 ny0 ang
              in
                { x: p.x, y: p.y + bob * 0.5, z: lz0, nx: n.x, ny: n.y, nz: nz0 }
            -- Head & Torso (slight sprint lean + playful bob)
            _ ->
              let
                lean = if isAir then -0.06 else -0.14 * runBlend
                p = rotZ lx0 ly0 0.0 0.65 lean
                n = rotNormZ nx0 ny0 lean
              in
                { x: p.x, y: p.y + bob + idleBreath, z: lz0, nx: n.x, ny: n.y, nz: nz0 }

      -- 2: Waddling / Squishable Goomba Mushroom Enemy!
      2 ->
        let
          squish = Math.clampF a.state 0.0 1.0
          waddle = Math.sin a.animPhase * (1.0 - squish)
          sqY = 1.0 - 0.76 * squish
          sqXZ = 1.0 + 0.36 * squish
        in
          case v.partId of
            4 ->
              { x: (lx0 + waddle * 0.14) * sqXZ
              , y: (ly0 + Math.maxF 0.0 waddle * 0.07) * sqY
              , z: lz0 * sqXZ
              , nx: nx0, ny: ny0, nz: nz0
              }
            5 ->
              { x: (lx0 - waddle * 0.14) * sqXZ
              , y: (ly0 + Math.maxF 0.0 (negate waddle) * 0.07) * sqY
              , z: lz0 * sqXZ
              , nx: nx0, ny: ny0, nz: nz0
              }
            _ ->
              let
                tilt = waddle * 0.15
                ct = Math.cos tilt
                st = Math.sin tilt
                dy = ly0 - 0.45
                ry = 0.45 + dy * ct - lz0 * st + Math.abs waddle * 0.05
                rz = dy * st + lz0 * ct
              in
                { x: lx0 * sqXZ
                , y: ry * sqY
                , z: rz * sqXZ
                , nx: nx0
                , ny: ny0 * ct - nz0 * st
                , nz: ny0 * st + nz0 * ct
                }

      -- 3: Gleaming Spinning Gold Coin
      3 ->
        let
          bob = Math.sin (a.animPhase * 0.55) * 0.08
        in
          { x: lx0, y: ly0 + bob, z: lz0, nx: nx0, ny: ny0, nz: nz0 }

      -- 4: Fluttering Crimson Castle Pennant Flag
      4 ->
        let
          wave = Math.sin (params.time * 5.6 + lx0 * 3.8) * 0.12 * Math.maxF 0.0 (negate lx0)
        in
          { x: lx0, y: ly0, z: lz0 + wave, nx: nx0, ny: ny0, nz: nz0 }

      -- 0: Static / Bouncing Block, Super Mushroom, or Moving Platform
      _ ->
        { x: lx0, y: ly0, z: lz0, nx: nx0, ny: ny0, nz: nz0 }

    -- Apply per-instance non-uniform scale (squash & stretch, Super scale, platform width!)
    sx = case a.scale of Vec3 x _ _ -> x
    sy = case a.scale of Vec3 _ y _ -> y
    sz = case a.scale of Vec3 _ _ z -> z
    px = localAnim.x * sx
    py = localAnim.y * sy
    pz = localAnim.z * sz

    -- Rotate around Y by `a.yaw` (plus `a.animPhase` spin for coins!)
    spinYaw = if a.animMode == 3 then a.yaw + a.animPhase else a.yaw
    cy = Math.cos spinYaw
    syaw = Math.sin spinYaw
    wx = (case a.pos of Vec3 x _ _ -> x) + px * cy + pz * syaw
    wy = (case a.pos of Vec3 _ y _ -> y) + py
    wz = (case a.pos of Vec3 _ _ z -> z) - px * syaw + pz * cy

    rn = normalize3
      ( vec3
          (localAnim.nx / Math.maxF 0.15 sx * cy + localAnim.nz / Math.maxF 0.15 sz * syaw)
          (localAnim.ny / Math.maxF 0.15 sy)
          (negate (localAnim.nx / Math.maxF 0.15 sx) * syaw + localAnim.nz / Math.maxF 0.15 sz * cy)
      )
  in
    { worldPos: vec3 wx wy wz
    , worldNorm: rn
    }

-- =============================================================================
-- LIVING WORLD WIND & ROYAL BELFRY BELL ANIMATION (Shared by Shadow & Main Pass)
-- =============================================================================

evalWorldWind :: Number -> Number -> WorldVertex -> Vec3
evalWorldWind t postMode v =
  let
    wx0 = case v.pos of Vec3 x _ _ -> x
    wy0 = case v.pos of Vec3 _ y _ -> y
    wz0 = case v.pos of Vec3 _ _ z -> z
    ny0 = case v.normal of Vec3 _ y _ -> y
    nz0 = case v.normal of Vec3 _ _ z -> z
    tg = case v.tint of Vec3 _ g _ -> g
  in
    if v.partId == 4 then
      let
        swX = Math.sin (t * 2.0 + wx0 * 0.45 + wy0 * 0.35) * 0.095 + Math.sin (t * 4.3 + wz0 * 0.9) * 0.025
        swZ = Math.cos (t * 1.7 + wx0 * 0.38 - wy0 * 0.25) * 0.055
      in
        vec3 (wx0 + swX) wy0 (wz0 + swZ)
    else if v.partId == 3 && wx0 > 110.0 then
      if wy0 > 11.9 && Math.abs ny0 < 0.05 && Math.abs nz0 > 0.95 && tg > 0.5 then
        let
          flapZ = Math.sin (t * 7.2 + wx0 * 0.9 + wy0 * 0.4) * 0.24
          flapY = Math.cos (t * 5.4 + wx0 * 0.7) * 0.06
        in
          vec3 wx0 (wy0 + flapY) (wz0 + flapZ)
      else if wx0 > 114.3 && wx0 < 120.7 && wy0 > 2.25 && wy0 < 4.72 && wz0 > 2.42 then
        let
          hang = Math.clampF ((4.72 - wy0) / 2.45) 0.0 1.0
          wave = hang * hang * 0.13 * Math.sin (t * 3.8 + wx0 * 1.4 - wy0 * 2.2)
        in
          vec3 wx0 wy0 (wz0 + wave)
      else if wx0 > 116.7 && wx0 < 118.3 && wy0 > 10.9 && wy0 < 12.35 && wz0 > -1.3 && wz0 < 0.2 then
        let
          bellAmp = if postMode > 1.5 then 0.38 else 0.065
          bellFreq = if postMode > 1.5 then 6.8 else 2.2
          ang = Math.sin (t * bellFreq) * bellAmp
          dy = wy0 - 12.35
          dx = wx0 - 117.5
          ca = Math.cos ang
          sa = Math.sin ang
        in
          vec3 (117.5 + dx * ca - dy * sa) (12.35 + dx * sa + dy * ca) wz0
      else
        v.pos
    else
      v.pos

-- =============================================================================
-- SHADERS 2 & 3: REAL-TIME SHADOW MAP DEPTH PASS (Static World + Articulated Actors)
-- =============================================================================

vsWorldShadow :: WorldParams -> WorldVertex -> ShadowVaryings
vsWorldShadow params v =
  let
    wPos = evalWorldWind params.time params.postMode v
    wx = case wPos of Vec3 x _ _ -> x
    wy = case wPos of Vec3 _ y _ -> y
    wz = case wPos of Vec3 _ _ z -> z
    clipPos = mulMat4Vec4 params.lightViewProj (vec4 wx wy wz 1.0)
    cz = case clipPos of Vec4 _ _ z _ -> z
    cw = case clipPos of Vec4 _ _ _ w -> w
  in
    { clipPos, depth: cz / Math.maxF 0.0001 cw }

vsActorShadow :: WorldParams -> Array Actor -> Int -> WorldVertex -> ShadowVaryings
vsActorShadow params actors iid v =
  let
    a = Buffer.index actors iid
    def = deformActorVertex params a v
    wx = case def.worldPos of Vec3 x _ _ -> x
    wy = case def.worldPos of Vec3 _ y _ -> y
    wz = case def.worldPos of Vec3 _ _ z -> z
    clipPos = mulMat4Vec4 params.lightViewProj (vec4 wx wy wz 1.0)
    cz = case clipPos of Vec4 _ _ z _ -> z
    cw = case clipPos of Vec4 _ _ _ w -> w
  in
    { clipPos, depth: cz / Math.maxF 0.0001 cw }

fsShadow :: WorldParams -> ShadowVaryings -> Vec4
fsShadow _ sv =
  let
    z = Math.clampF sv.depth 0.0 1.0
    scaled = z * 255.0
    hi = Math.floor scaled
    lo = scaled - hi
  in
    vec4 (hi / 255.0) lo 0.0 1.0

-- =============================================================================
-- SHADER 4: STATIC WORLD 1-1 DIORAMA (PBR Atlas tex_0 + 5-Tap PCF Shadow tex_1)
-- =============================================================================

vsWorld :: WorldParams -> WorldVertex -> WorldVaryings
vsWorld params v =
  let
    wPos = evalWorldWind params.time params.postMode v
    wx = case wPos of Vec3 x _ _ -> x
    wy = case wPos of Vec3 _ y _ -> y
    wz = case wPos of Vec3 _ _ z -> z
    clipPos = mulMat4Vec4 params.viewProj (vec4 wx wy wz 1.0)
  in
    { clipPos
    , worldPos: wPos
    , normal: normalize3 v.normal
    , uv: v.uv
    , tint: v.tint
    , partId: v.partId
    }

shadeCastleEnamel :: ThemeLight -> Vec3 -> Vec3 -> Vec3 -> Vec3 -> Number -> Number -> Number -> Number -> Number -> Vec3
shadeCastleEnamel lt n viewDir halfDir tintLin wy ndotl shadowVis fres rawShadow =
  let
    ndoth = Math.maxF 0.0 (dot3 n halfDir)
    wrapDiff = Math.clampF ((ndotl + 0.18) / 1.18) 0.0 1.0
    ny = case n of Vec3 _ y _ -> y
    amb = mix3 lt.ambientGround lt.ambientSky (Math.clampF (ny * 0.5 + 0.5) 0.0 1.0)
    rim = fres * (0.35 + 0.65 * Math.maxF 0.0 (ndotl + 0.3))
    tr = case tintLin of Vec3 r _ _ -> r
    tg = case tintLin of Vec3 _ g _ -> g
    tb = case tintLin of Vec3 _ _ b -> b
    isGold = tr > 0.72 && tg > 0.38 && tb < 0.12
    isRoof = tr > 0.40 && tg < 0.08 && wy > 6.5
    shingle = if isRoof then 0.88 + 0.14 * Math.sin (wy * 11.5) else 1.0
    base = scale3 shingle tintLin
    refl = reflect3 (scale3 (-1.0) viewDir) n
    skyRefl = mix3 (vec3 0.95 0.66 0.12) lt.skyHorizon (Math.clampF ((case refl of Vec3 _ y _ -> y) * 0.5 + 0.5) 0.0 1.0)
    goldK1 = if isGold then 1.15 else 0.52
    goldK2 = if isGold then 1.65 else 0.72
    spec1 = Math.pow ndoth 36.0 * goldK1 * shadowVis
    spec2 = Math.pow ndoth 140.0 * goldK2 * rawShadow
    specTint = if isGold then vec3 1.32 1.08 0.48 else add3 (scale3 0.35 base) (vec3 0.65 0.65 0.65)
    envBounce = if isGold then scale3 (0.22 + fres * 0.36) skyRefl else scale3 (rim * 0.26) lt.sunCol
  in
    add3 (mul3 base (add3 (scale3 0.84 amb) (scale3 (wrapDiff * shadowVis) lt.sunCol)))
      (add3 (scale3 (spec1 + spec2) specTint) envBounce)

shadeMeadowRiver :: ThemeLight -> Number -> Vec3 -> Vec3 -> Number -> Vec3
shadeMeadowRiver lt t worldPos viewDir rawShadow =
  let
    wx = case worldPos of Vec3 x _ _ -> x
    wz = case worldPos of Vec3 _ _ z -> z
    w1 = Math.sin (wx * 1.9 + wz * 0.8 + t * 2.2)
    w2 = Math.cos (wz * 2.4 - wx * 1.1 - t * 1.8)
    w3 = Math.sin ((wx * 2.7 - wz * 3.1) + t * 3.0)
    w4 = Math.cos ((wx * 4.6 + wz * 4.2) - t * 3.7)
    wn = normalize3 (vec3 ((w1 * 0.5 + w3 * 0.35 + w4 * 0.2) * 0.11) 1.0 ((w2 * 0.5 - w3 * 0.35 + w4 * 0.2) * 0.11))
    wHalf = normalize3 (add3 lt.sunDir viewDir)
    whDot = Math.maxF 0.0 (dot3 wn wHalf)
    sparkle = Math.pow whDot 160.0 * 2.6 * rawShadow + Math.pow whDot 28.0 * 0.22 * rawShadow
    wfres = Math.pow (1.0 - Math.maxF 0.0 (dot3 wn viewDir)) 2.6
    cWeb = Math.abs (Math.sin (wx * 1.7 + w2 * 0.9 + t * 1.2) + Math.cos (wz * 1.9 + w1 * 0.9 - t * 1.0))
    caustic = 0.84 + (1.0 - Math.smoothstep 0.0 0.45 cWeb) * 0.26
    depthT = Math.clampF ((negate wz + 2.5) / 14.0) 0.0 1.0
    waterBase = scale3 caustic (mix3 (vec3 0.03 0.46 0.68) (vec3 0.01 0.20 0.56) depthT)
    dBank1 = Math.minF (Math.abs (wx - 36.0)) (Math.abs (wx - 39.5))
    dBank2 = Math.minF (Math.abs (wx - 74.0)) (Math.abs (wx - 83.0))
    dBank = Math.minF dBank1 dBank2
    foamWave = 0.65 + 0.25 * Math.sin (wz * 2.8 + t * 2.8) + 0.15 * w3
    foam = (1.0 - Math.smoothstep 0.18 (0.72 * foamWave) dBank) * Math.smoothstep (-4.5) (-1.5) wz
    skyBounce = mix3 lt.skyHorizon lt.skyZenith 0.42
    wCol = mix3 waterBase skyBounce (0.16 + wfres * 0.48)
    withFoam = mix3 wCol (scale3 1.06 lt.cloudLight) (foam * 0.72)
  in
    add3 withFoam (scale3 sparkle lt.sunCol)

shadeRollingHill :: ThemeLight -> Vec3 -> Vec3 -> Vec3 -> Number -> Number -> Vec3
shadeRollingHill lt worldPos amb tint wrapDiff rim =
  let
    wx = case worldPos of Vec3 x _ _ -> x
    wy = case worldPos of Vec3 _ y _ -> y
    diag1 = Math.sin ((wx + wy * 0.72) * 0.92)
    diag2 = Math.cos ((wx - wy * 0.72) * 0.92)
    hillPat = 0.86 + 0.15 * (diag1 * diag2)
    heightGrad = Math.clampF ((wy + 2.0) / 14.0) 0.0 1.0
    hillBase = scale3 hillPat (mul3 (mix3 (vec3 0.05 0.30 0.12) (vec3 0.20 0.60 0.16) heightGrad) tint)
  in
    add3 (mul3 hillBase (add3 (scale3 1.04 amb) (scale3 (wrapDiff * 0.92) lt.sunCol)))
      (scale3 (rim * 0.36) (mix3 lt.sunCol (vec3 0.75 1.02 0.48) 0.45))

fsWorld :: WorldParams -> Texture2D -> Texture2D -> Sampler -> WorldVaryings -> Vec4
fsWorld params atlasTex shadowTex smp v =
  let
    lt = themeLight params.theme
    n = normalize3 v.normal
    viewDir = normalize3 (sub3 params.cameraPos v.worldPos)
    halfDir = normalize3 (add3 lt.sunDir viewDir)
    wx = case v.worldPos of Vec3 x _ _ -> x
    wy = case v.worldPos of Vec3 _ y _ -> y
    wz = case v.worldPos of Vec3 _ _ z -> z
    ny = case n of Vec3 _ y _ -> y

    -- Sample PBR albedo atlas (`tex_0`) and convert sRGB -> linear
    texS = sample2D atlasTex smp v.uv
    texLin = pow3 (vec3 (case texS of Vec4 r _ _ _ -> r) (case texS of Vec4 _ g _ _ -> g) (case texS of Vec4 _ _ b _ -> b)) (vec3 2.15 2.15 2.15)

    -- Real-time 5-tap PCF soft shadow (`tex_1`) with crisp Nintendo Switch contrast!
    rawShadow = computeSoftShadow params.lightViewProj shadowTex smp v.worldPos n lt.sunDir
    shadowVis = 0.22 + 0.78 * rawShadow

    -- Convert untextured vertex sRGB colors to linear so pipes, castle spires, stained glass & finials pop richly!
    tintLin = pow3 (clamp3 v.tint (vec3 0.0 0.0 0.0) (vec3 1.5 1.5 1.5)) (vec3 2.2 2.2 2.2)

    -- Switch-style lively wrap diffuse + soft hemisphere ambient + sunny rim!
    ndotl = dot3 n lt.sunDir
    wrapDiff = Math.clampF ((ndotl + 0.18) / 1.18) 0.0 1.0
    hemi = Math.clampF (ny * 0.5 + 0.5) 0.0 1.0
    amb = mix3 lt.ambientGround lt.ambientSky hemi
    ndotv = Math.maxF 0.0 (dot3 n viewDir)
    fres = Math.pow (1.0 - ndotv) 3.0
    rim = fres * (0.35 + 0.65 * Math.maxF 0.0 (ndotl + 0.3))
    ndoth = Math.maxF 0.0 (dot3 n halfDir)

    shaded = case v.partId of
      -- 0: Lush Sun-Dappled Nintendo Emerald Grass Turf, Multi-Puff Bushes & Topiaries!
      0 ->
        let
          dapple = 0.88 + 0.14 * Math.sin (wx * 0.44 + wz * 0.36) * Math.cos (wx * 0.19 - wz * 0.42)
          base = scale3 dapple (mul3 (mul3 texLin (vec3 0.86 0.94 0.76)) v.tint)
          velvet = Math.pow (1.0 - ndotv) 2.2 * 0.18 * (0.4 + 0.6 * wrapDiff)
          spec = Math.pow ndoth 20.0 * 0.12 * rawShadow
        in
          add3 (mul3 base (add3 amb (scale3 (wrapDiff * shadowVis) lt.sunCol)))
            (add3 (scale3 (spec + rim * 0.18) lt.sunCol) (scale3 velvet (vec3 0.28 0.58 0.16)))

      -- 1: Warm Sunlit Castle Limestone Masonry, Layered Canyon Cliffs, Wood & Bark!
      1 ->
        let
          strata = 0.88 + 0.16 * Math.sin (wy * 3.4 + Math.sin (wx * 0.52) * 0.85)
          topsoilAO = Math.smoothstep (-1.25) (-0.28) wy
          cliffMod = if wy < -0.15 then strata * (1.0 - topsoilAO * 0.32) else 0.96 + 0.05 * Math.sin (wx * 0.9 + wy * 0.7)
          base = scale3 cliffMod (mul3 texLin v.tint)
          spec = Math.pow ndoth 28.0 * 0.16 * rawShadow
        in
          add3 (mul3 base (add3 amb (scale3 (wrapDiff * shadowVis) lt.sunCol))) (scale3 (spec + rim * 0.12) lt.sunCol)

      -- 2: Glossy Lacquered Ceramic Emerald Warp Pipes (bold Nintendo dual-specular sheen!)
      2 ->
        let
          base = mul3 tintLin (vec3 0.88 0.96 0.88)
          specBroad = Math.pow ndoth 24.0 * 0.62 * shadowVis
          specSharp = Math.pow ndoth 140.0 * 1.45 * rawShadow
          refl = reflect3 (scale3 (-1.0) viewDir) n
          skyRefl = mix3 lt.skyHorizon lt.skyZenith (Math.clampF ((case refl of Vec3 _ y _ -> y) * 0.5 + 0.5) 0.0 1.0)
        in
          add3 (mul3 base (add3 (scale3 0.88 amb) (scale3 (wrapDiff * shadowVis) lt.sunCol)))
            (add3 (scale3 (specBroad + specSharp) (vec3 1.02 1.04 1.02)) (scale3 (fres * 0.28) skyRefl))

      -- 3: Glazed Fairytale Crimson Roof Shingles, Gleaming 24k Gold Spires, Banners & Flowers!
      3 ->
        shadeCastleEnamel lt n viewDir halfDir tintLin wy ndotl shadowVis fres rawShadow

      -- 4: Real 3D CC0 Photogrammetry Tree Foliage (sunlit subsurface backlit leaves!)
      4 ->
        let
          base = mul3 texLin v.tint
          backlit = Math.pow (Math.maxF 0.0 (dot3 (scale3 (-1.0) viewDir) lt.sunDir)) 3.0 * 0.44 * rawShadow
          sss = scale3 (backlit + Math.maxF 0.0 (0.35 - ndotl) * 0.18) (mul3 base (vec3 1.18 1.26 0.62))
        in
          add3 (mul3 base (add3 (scale3 1.08 amb) (scale3 (wrapDiff * shadowVis) lt.sunCol))) sss

      -- 5: Crystal Switch Meadow River (turquoise depth, animated shoreline foam, caustics & diamond sparkles!)
      5 ->
        shadeMeadowRiver lt params.time v.worldPos viewDir rawShadow

      -- 6: Radiant Castle Stained-Glass Rose Window, Arched Windows & Cozy Glowing Lanterns (HDR Bloom Drivers!)
      6 ->
        let
          flicker = 0.94 + 0.08 * Math.sin (params.time * 3.8 + wx * 1.7 + wy * 0.9)
          vicPulse = if params.postMode > 1.5 then 1.18 + 0.12 * Math.sin (params.time * 6.5 + wy * 0.8) else 1.0
          -- Rich saturated jewel glow (bright enough to bloom crisply without washing stained-glass colors to white!)
          boost = (1.15 + 1.05 * lt.lanternGlow) * flicker * vicPulse
          glassCol = mul3 tintLin (vec3 1.12 1.06 1.02)
        in
          add3 (scale3 boost glassCol) (scale3 (rim * 0.22) lt.sunCol)

      -- 7: Iconic Stylized Nintendo Switch Rolling Background Hills!
      _ ->
        shadeRollingHill lt v.worldPos amb v.tint wrapDiff rim

    -- Warm dynamic local point lights (Castle portal torches, courtyard lanterns, rose window wash & trail lanterns!)
    localLight =
      if v.partId == 6 || v.partId == 7 then vec3 0.0 0.0 0.0
      else scale3 0.72 (mul3 (mix3 texLin tintLin 0.45) (computeLocalLights lt params.time params.postMode params.heroPos v.worldPos n))
    litWorld = add3 shaded localLight

    -- Gentle Switch aerial perspective haze for distant hills & trees (keeps foreground & castle razor-crisp!)
    depthDist = Math.maxF 0.0 (negate wz - 5.5)
    fogAmt = Math.clampF (1.0 - Math.exp (negate depthDist * 0.020)) 0.0 0.56
    hazeCol = mix3 litWorld lt.fogCol fogAmt
  in
    finishColor params.postMode hazeCol (focusCoc params.cameraPos params.heroPos v.worldPos)

-- =============================================================================
-- SHADER 5: INSTANCED ARTICULATED ACTORS (Hero, Goombas, Blocks, Coins, Mushrooms)
-- =============================================================================

vsActor :: WorldParams -> Array Actor -> Int -> WorldVertex -> ActorVaryings
vsActor params actors iid v =
  let
    a = Buffer.index actors iid
    def = deformActorVertex params a v
    wx = case def.worldPos of Vec3 x _ _ -> x
    wy = case def.worldPos of Vec3 _ y _ -> y
    wz = case def.worldPos of Vec3 _ _ z -> z
    clipPos = mulMat4Vec4 params.viewProj (vec4 wx wy wz 1.0)
    -- Combine baked mesh vertex tint with per-instance actor tint
    combTint = mul3 v.tint a.tint
    -- Active `?` blocks (`a.kind == 1`) get a joyful warm Nintendo shimmer pulse!
    glow =
      if a.kind == 1 then 0.22 + 0.14 * Math.sin (params.time * 4.2 + wx * 0.8)
      else if a.kind == 2 then 0.25
      else 0.0
  in
    { clipPos
    , worldPos: def.worldPos
    , normal: def.worldNorm
    , uv: v.uv
    , tint: combTint
    , partId: v.partId
    , glow
    }

fsActor :: WorldParams -> Texture2D -> Texture2D -> Sampler -> ActorVaryings -> Vec4
fsActor params atlasTex shadowTex smp v =
  let
    lt = themeLight params.theme
    n = normalize3 v.normal
    viewDir = normalize3 (sub3 params.cameraPos v.worldPos)
    halfDir = normalize3 (add3 lt.sunDir viewDir)
    ny = case n of Vec3 _ y _ -> y

    rawShadow = computeSoftShadow params.lightViewProj shadowTex smp v.worldPos n lt.sunDir
    shadowVis = 0.28 + 0.72 * rawShadow
    -- Convert untextured actor sRGB palette to linear so red cap, cobalt denim, gold coins & chestnut Goombas are ultra-vibrant!
    tintLin = pow3 (clamp3 v.tint (vec3 0.0 0.0 0.0) (vec3 1.5 1.5 1.5)) (vec3 2.2 2.2 2.2)
    ndotl = dot3 n lt.sunDir
    -- Playful Nintendo Switch stylized wrap diffuse (never muddy dark sides!)
    wrapDiff = Math.clampF ((ndotl + 0.28) / 1.28) 0.0 1.0
    hemi = Math.clampF (ny * 0.5 + 0.5) 0.0 1.0
    amb = mix3 lt.ambientGround lt.ambientSky hemi
    fres = Math.pow (1.0 - Math.maxF 0.0 (dot3 n viewDir)) 2.8
    rim = fres * (0.40 + 0.60 * Math.maxF 0.0 (ndotl + 0.4))

    shaded = case v.partId of
      -- 6: Textured `?` Question Block, Used Bronze Block, Terracotta Brick, or Oak Moving Platform!
      6 ->
        let
          texS = sample2D atlasTex smp v.uv
          texLin = pow3 (vec3 (case texS of Vec4 r _ _ _ -> r) (case texS of Vec4 _ g _ _ -> g) (case texS of Vec4 _ _ b _ -> b)) (vec3 2.15 2.15 2.15)
          base = mul3 texLin v.tint
          spec = Math.pow (Math.maxF 0.0 (dot3 n halfDir)) 36.0 * 0.38 * shadowVis
          warmPulse = scale3 (v.glow * (0.65 + 1.15 * lt.nightFactor)) (mul3 base (vec3 1.15 0.90 0.35))
          lit = add3 (mul3 base (add3 (scale3 1.05 amb) (scale3 (wrapDiff * shadowVis) lt.sunCol)))
            (add3 (scale3 (spec + rim * 0.18) lt.sunCol) warmPulse)
        in
          lit

      -- 7: Gleaming Sculpted Metallic 24k Gold Coin / Platform Trim / Castle Flag Star!
      7 ->
        let
          -- Deep rich burnished 24k Nintendo gold with high specular contrast!
          base = mul3 tintLin (vec3 0.94 0.72 0.18)
          spec1 = Math.pow (Math.maxF 0.0 (dot3 n halfDir)) 34.0 * 1.45
          spec2 = Math.pow (Math.maxF 0.0 (dot3 n halfDir)) 160.0 * 2.20
          refl = reflect3 (scale3 (-1.0) viewDir) n
          reflY = Math.clampF ((case refl of Vec3 _ y _ -> y) * 0.5 + 0.5) 0.0 1.0
          envCol = mix3 (vec3 0.62 0.34 0.02) (vec3 1.25 1.08 0.55) reflY
          lit = add3 (mul3 base (add3 (scale3 0.55 amb) (scale3 (wrapDiff * shadowVis * 1.12) lt.sunCol)))
            (add3 (scale3 (spec1 * 0.65 + spec2 * 0.58) (vec3 1.38 1.16 0.52)) (scale3 (0.18 + fres * 0.42) envCol))
        in
          lit

      -- 0..5: Sculpted Switch Hero, Goomba, Super Mushroom & Crimson Flag!
      _ ->
        let
          base = tintLin
          specSoft = Math.pow (Math.maxF 0.0 (dot3 n halfDir)) 24.0 * 0.32 * shadowVis
          specGloss = Math.pow (Math.maxF 0.0 (dot3 n halfDir)) 96.0 * 0.42 * rawShadow
          lit = add3 (mul3 base (add3 (scale3 1.08 amb) (scale3 (wrapDiff * shadowVis) lt.sunCol)))
            (add3 (scale3 (specSoft + specGloss) lt.sunCol) (scale3 (rim * 0.36) (add3 (scale3 0.45 lt.sunCol) (vec3 0.55 0.55 0.55))))
        in
          lit

    localLight = scale3 0.65 (mul3 tintLin (computeLocalLights lt params.time params.postMode params.heroPos v.worldPos n))
    litActor = add3 shaded localLight
  in
    finishColor params.postMode litActor (focusCoc params.cameraPos params.heroPos v.worldPos)

-- =============================================================================
-- SHADER 6: GPU `@compute` PARTICLE BURSTS (PCG32 `Purwgsl.Random` + `switch` ADT)
-- =============================================================================

stepSparkle :: SparkleParams -> Sparkle -> Sparkle
stepSparkle params sp =
  let
    nextLife = sp.life - params.dt
  in
    if nextLife <= 0.0 then
      if params.burstActive > 0 then
        -- Respawn dead slot into the active gameplay burst (coin pickup, block smash, stomp, firework!)
        let
          h0 = pcgHash (sp.seed + params.burstSeed * 37 + 101)
          h1 = pcgHash (h0 + 17)
          h2 = pcgHash (h1 + 31)
          h3 = pcgHash (h2 + 53)
          ang = rand01 h0 * 6.283185
          elev = rand01 h1 * 1.15 - 0.15
          spd = 2.4 + rand01 h2 * 5.2
          vz = (rand01 h3 - 0.5) * 3.4
          rScale = 0.75 + rand01 (pcgHash (h3 + 7)) * 0.65
          rLife = 0.48 + rand01 (pcgHash (h3 + 19)) * 0.42
        in
          case params.burstKind of
            -- 0: Soft Dust Puff
            0 ->
              { pos: vec3 (params.burstX + Math.cos ang * 0.22) (params.burstY + 0.12) (Math.sin ang * 0.25)
              , vel: vec3 (Math.cos ang * (1.2 + rand01 h2 * 1.6)) (0.8 + rand01 h1 * 1.5) (vz * 0.4)
              , life: rLife * 0.75
              , maxLife: rLife * 0.75
              , scale: 0.22 * rScale
              , phase: ang
              , kind: DustPuff 1.0
              , seed: h3
              }
            -- 1: Gleaming Gold Coin / Stomp Star Burst
            1 ->
              { pos: vec3 params.burstX params.burstY 0.15
              , vel: vec3 (Math.cos ang * spd * 0.78) (Math.sin ang * spd * 0.62 + 3.2) vz
              , life: rLife
              , maxLife: rLife
              , scale: 0.24 * rScale
              , phase: ang
              , kind: CoinStar 1.0
              , seed: h3
              }
            -- 2: Tumbling Terracotta Brick Shards
            2 ->
              { pos: vec3 (params.burstX + Math.cos ang * 0.28) (params.burstY + Math.sin ang * 0.28) 0.10
              , vel: vec3 (Math.cos ang * (2.5 + rand01 h2 * 3.2)) (4.8 + rand01 h1 * 4.4) (vz * 0.9)
              , life: rLife * 1.35
              , maxLife: rLife * 1.35
              , scale: 0.26 * rScale
              , phase: ang
              , kind: BrickShard 1.0
              , seed: h3
              }
            -- 3: Celebratory Kingdom Castle Fireworks!
            _ ->
              let
                cEl = Math.cos elev
              in
                { pos: vec3 params.burstX params.burstY (-0.5)
                , vel: vec3 (Math.cos ang * cEl * (spd + 2.2)) (Math.sin elev * (spd + 2.2) + 2.5) (Math.sin ang * cEl * 3.0)
                , life: rLife * 1.45
                , maxLife: rLife * 1.45
                , scale: 0.30 * rScale
                , phase: rand01 h0 * 6.28
                , kind: Firework (rand01 h2)
                , seed: h3
                }
      else
        -- Ambient gentle floating sunlit meadow pollen / firefly dust motes around the camera!
        let
          h0 = pcgHash (sp.seed + 911)
          h1 = pcgHash (h0 + 29)
          h2 = pcgHash (h1 + 47)
          rx = params.cameraX + (rand01 h0 - 0.5) * 26.0
          ry = 0.6 + rand01 h1 * 7.8
          rz = (rand01 h2 - 0.5) * 6.0 - 0.8
          rLife = 2.4 + rand01 (pcgHash (h2 + 13)) * 2.6
        in
          { pos: vec3 rx ry rz
          , vel: vec3 ((rand01 h1 - 0.5) * 0.45) (0.28 + rand01 h0 * 0.32) ((rand01 h2 - 0.5) * 0.25)
          , life: rLife
          , maxLife: rLife
          , scale: 0.08 + rand01 h0 * 0.06
          , phase: rand01 h1 * 6.283
          , kind: DustPuff 0.0
          , seed: h2
          }
    else
      -- Per-variant physics via WGSL `switch (sp.kind.tag)`!
      let
        vx = case sp.vel of Vec3 x _ _ -> x
        vy = case sp.vel of Vec3 _ y _ -> y
        vz = case sp.vel of Vec3 _ _ z -> z
        nextVel = case sp.kind of
          DustPuff mode ->
            if mode > 0.5 then
              vec3 (vx * 0.94) (vy * 0.94 + 0.6 * params.dt) (vz * 0.94)
            else
              vec3 (vx + Math.sin (params.time * 1.5 + sp.phase) * 0.12 * params.dt) vy vz
          CoinStar _ ->
            vec3 (vx * 0.96) (vy - 10.5 * params.dt) (vz * 0.96)
          BrickShard _ ->
            vec3 (vx * 0.99) (vy - 18.5 * params.dt) (vz * 0.99)
          Firework _ ->
            vec3 (vx * 0.95) (vy - 5.2 * params.dt) (vz * 0.95)
        nextPos = add3 sp.pos (scale3 params.dt nextVel)
      in
        { pos: nextPos
        , vel: nextVel
        , life: nextLife
        , maxLife: sp.maxLife
        , scale: sp.scale
        , phase: sp.phase + params.dt * 7.5
        , kind: sp.kind
        , seed: sp.seed
        }

-- =============================================================================
-- SHADER 7: ZERO-COPY INSTANCED 3D SPARKLES, DUST, BRICK SHARDS & FIREWORKS
-- =============================================================================

vsSparkle :: WorldParams -> Array Sparkle -> Int -> SparkleVertex -> SparkleVaryings
vsSparkle params sparkles iid v =
  let
    sp = Buffer.index sparkles iid
    tLife = Math.clampF (sp.life / Math.maxF 0.05 sp.maxLife) 0.0 1.0
    env = Math.smoothstep 0.0 0.14 tLife * Math.smoothstep 0.0 0.25 (1.0 - tLife + 0.12)
    sc = sp.scale * env
    lx = case v.pos of Vec3 x _ _ -> x
    ly = case v.pos of Vec3 _ y _ -> y
    lz = case v.pos of Vec3 _ _ z -> z
    c = Math.cos sp.phase
    s = Math.sin sp.phase
    rx = lx * c - lz * s
    rz = lx * s + lz * c
    wPos = add3 sp.pos (scale3 sc (vec3 rx ly rz))
    wNorm = normalize3 (vec3 ((case v.normal of Vec3 x _ _ -> x) * c - (case v.normal of Vec3 _ _ z -> z) * s) (case v.normal of Vec3 _ y _ -> y) ((case v.normal of Vec3 x _ _ -> x) * s + (case v.normal of Vec3 _ _ z -> z) * c))

    styled = case sp.kind of
      DustPuff mode ->
        if mode > 0.5 then { color: vec3 1.15 1.12 1.04, glow: 0.25 }
        else { color: vec3 1.25 1.18 0.72, glow: 0.95 }
      CoinStar _ ->
        { color: vec3 1.45 1.15 0.18, glow: 1.35 }
      BrickShard _ ->
        { color: vec3 0.92 0.36 0.18, glow: 0.08 }
      Firework hue ->
        let
          r = 0.65 + 0.55 * Math.cos (6.283 * (hue + 0.0))
          g = 0.65 + 0.55 * Math.cos (6.283 * (hue + 0.33))
          b = 0.65 + 0.55 * Math.cos (6.283 * (hue + 0.67))
        in
          { color: vec3 (r * 1.4) (g * 1.4) (b * 1.4), glow: 1.85 }

    wx = case wPos of Vec3 x _ _ -> x
    wy = case wPos of Vec3 _ y _ -> y
    wz = case wPos of Vec3 _ _ z -> z
    clipPos = mulMat4Vec4 params.viewProj (vec4 wx wy wz 1.0)
  in
    { clipPos
    , worldPos: wPos
    , normal: wNorm
    , color: styled.color
    , glow: styled.glow
    }

fsSparkle :: WorldParams -> SparkleVaryings -> Vec4
fsSparkle params v =
  let
    lt = themeLight params.theme
    n = normalize3 v.normal
    ndotl = Math.maxF 0.0 (dot3 n lt.sunDir)
    -- Boost glowing fireflies & fireworks in HDR so they radiate silky bloom halos!
    glowBoost = v.glow * (1.15 + 0.95 * lt.lanternGlow)
    lit = add3 (scale3 (0.55 + 0.55 * ndotl) v.color) (scale3 glowBoost v.color)
  in
    finishColor params.postMode lit (focusCoc params.cameraPos params.heroPos v.worldPos)

-- =============================================================================
-- SHADERS 8 & 9: 14-BONE GPU SKELETAL SKINNING HERO + SWITCH PBR & PCF SHADOWS
-- =============================================================================

-- | Pure 4-bone Linear Blend Skinning (LBS) using unpacked 8-bit bone weights.
blendSkinnedVertex
  :: Bone -> Bone -> Bone -> Bone -> Vec4 -> Vec3 -> Vec3 -> { worldPos :: Vec3, worldNorm :: Vec3 }
blendSkinnedVertex b0 b1 b2 b3 wVec pos normal =
  let
    w0 = case wVec of Vec4 a _ _ _ -> a
    w1 = case wVec of Vec4 _ b _ _ -> b
    w2 = case wVec of Vec4 _ _ c _ -> c
    w3 = case wVec of Vec4 _ _ _ d -> d
    px = case pos of Vec3 x _ _ -> x
    py = case pos of Vec3 _ y _ -> y
    pz = case pos of Vec3 _ _ z -> z
    nx = case normal of Vec3 x _ _ -> x
    ny = case normal of Vec3 _ y _ -> y
    nz = case normal of Vec3 _ _ z -> z
    p4 = vec4 px py pz 1.0
    n4 = vec4 nx ny nz 0.0
    sp0 = mulMat4Vec4 b0.mat p4
    sp1 = mulMat4Vec4 b1.mat p4
    sp2 = mulMat4Vec4 b2.mat p4
    sp3 = mulMat4Vec4 b3.mat p4
    sn0 = mulMat4Vec4 b0.mat n4
    sn1 = mulMat4Vec4 b1.mat n4
    sn2 = mulMat4Vec4 b2.mat n4
    sn3 = mulMat4Vec4 b3.mat n4
    wx = (case sp0 of Vec4 x _ _ _ -> x) * w0 + (case sp1 of Vec4 x _ _ _ -> x) * w1 + (case sp2 of Vec4 x _ _ _ -> x) * w2 + (case sp3 of Vec4 x _ _ _ -> x) * w3
    wy = (case sp0 of Vec4 _ y _ _ -> y) * w0 + (case sp1 of Vec4 _ y _ _ -> y) * w1 + (case sp2 of Vec4 _ y _ _ -> y) * w2 + (case sp3 of Vec4 _ y _ _ -> y) * w3
    wz = (case sp0 of Vec4 _ _ z _ -> z) * w0 + (case sp1 of Vec4 _ _ z _ -> z) * w1 + (case sp2 of Vec4 _ _ z _ -> z) * w2 + (case sp3 of Vec4 _ _ z _ -> z) * w3
    wnx = (case sn0 of Vec4 x _ _ _ -> x) * w0 + (case sn1 of Vec4 x _ _ _ -> x) * w1 + (case sn2 of Vec4 x _ _ _ -> x) * w2 + (case sn3 of Vec4 x _ _ _ -> x) * w3
    wny = (case sn0 of Vec4 _ y _ _ -> y) * w0 + (case sn1 of Vec4 _ y _ _ -> y) * w1 + (case sn2 of Vec4 _ y _ _ -> y) * w2 + (case sn3 of Vec4 _ y _ _ -> y) * w3
    wnz = (case sn0 of Vec4 _ _ z _ -> z) * w0 + (case sn1 of Vec4 _ _ z _ -> z) * w1 + (case sn2 of Vec4 _ _ z _ -> z) * w2 + (case sn3 of Vec4 _ _ z _ -> z) * w3
  in
    { worldPos: vec3 wx wy wz
    , worldNorm: normalize3 (vec3 wnx wny wnz)
    }

-- | Shadow Pass for the 14-bone GPU-skinned Hero (animated limbs cast live PCF shadows!).
vsHeroShadow :: WorldParams -> Array Bone -> Int -> HeroVertex -> ShadowVaryings
vsHeroShadow params bones iid v =
  let
    base = iid * 14
    mask = fromInt 255
    j0 = toInt (andU v.joints mask)
    j1 = toInt (andU (shrU v.joints (fromInt 8)) mask)
    j2 = toInt (andU (shrU v.joints (fromInt 16)) mask)
    j3 = toInt (andU (shrU v.joints (fromInt 24)) mask)
    b0 = Buffer.index bones (base + j0)
    b1 = Buffer.index bones (base + j1)
    b2 = Buffer.index bones (base + j2)
    b3 = Buffer.index bones (base + j3)
    sk = blendSkinnedVertex b0 b1 b2 b3 (unpack4x8unorm v.weights) v.pos v.normal
    wx = case sk.worldPos of Vec3 x _ _ -> x
    wy = case sk.worldPos of Vec3 _ y _ -> y
    wz = case sk.worldPos of Vec3 _ _ z -> z
    clipPos = mulMat4Vec4 params.lightViewProj (vec4 wx wy wz 1.0)
    cz = case clipPos of Vec4 _ _ z _ -> z
    cw = case clipPos of Vec4 _ _ _ w -> w
  in
    { clipPos, depth: cz / Math.maxF 0.0001 cw }

-- | Main Pass `@vertex`: 4-bone GPU Skeletal Skinning with `UInt` bit-unpacked joints & weights.
vsHero :: WorldParams -> Array Bone -> Int -> HeroVertex -> HeroVaryings
vsHero params bones iid v =
  let
    base = iid * 14
    mask = fromInt 255
    j0 = toInt (andU v.joints mask)
    j1 = toInt (andU (shrU v.joints (fromInt 8)) mask)
    j2 = toInt (andU (shrU v.joints (fromInt 16)) mask)
    j3 = toInt (andU (shrU v.joints (fromInt 24)) mask)
    b0 = Buffer.index bones (base + j0)
    b1 = Buffer.index bones (base + j1)
    b2 = Buffer.index bones (base + j2)
    b3 = Buffer.index bones (base + j3)
    sk = blendSkinnedVertex b0 b1 b2 b3 (unpack4x8unorm v.weights) v.pos v.normal
    wx = case sk.worldPos of Vec3 x _ _ -> x
    wy = case sk.worldPos of Vec3 _ y _ -> y
    wz = case sk.worldPos of Vec3 _ _ z -> z
    clipPos = mulMat4Vec4 params.viewProj (vec4 wx wy wz 1.0)
  in
    { clipPos
    , worldPos: sk.worldPos
    , normal: sk.worldNorm
    , uv: v.uv
    , matId: v.matId
    }

-- | Main Pass `@fragment`: Studio PBR hero shading (`hero-atlas.jpg` tex_0 + 5-tap PCF shadow tex_1)
-- | with per-material response (skin SSS, glossy corneal eye catchlight, velvet cap, matte denim, brass buttons).
fsHero :: WorldParams -> Texture2D -> Texture2D -> Sampler -> HeroVaryings -> Vec4
fsHero params heroTex shadowTex smp v =
  let
    lt = themeLight params.theme
    n = normalize3 v.normal
    viewDir = normalize3 (sub3 params.cameraPos v.worldPos)
    halfDir = normalize3 (add3 lt.sunDir viewDir)
    ny = case n of Vec3 _ y _ -> y

    -- Sample 1024x1024 multi-view hero PBR albedo atlas (`tex_0`) and linearize sRGB
    texS = sample2D heroTex smp v.uv
    alb = pow3
      (vec3 (case texS of Vec4 r _ _ _ -> r) (case texS of Vec4 _ g _ _ -> g) (case texS of Vec4 _ _ b _ -> b))
      (vec3 2.15 2.15 2.15)

    -- Real-time 5-tap PCF soft shadows (`tex_1`) with generous fill so hero face always pops brightly!
    rawShadow = computeSoftShadow params.lightViewProj shadowTex smp v.worldPos n lt.sunDir
    shadowVis = 0.42 + 0.58 * rawShadow

    ndotl = dot3 n lt.sunDir
    -- Friendly key + bounce + warm studio rim lighting
    hemi = Math.clampF (ny * 0.5 + 0.5) 0.0 1.0
    amb = scale3 1.25 (mix3 lt.ambientGround lt.ambientSky hemi)
    ndotv = Math.maxF 0.0 (dot3 n viewDir)
    fres = Math.pow (1.0 - ndotv) 2.9
    rim = fres * (0.45 + 0.55 * Math.maxF 0.0 (ndotl + 0.35))
    ndoth = Math.maxF 0.0 (dot3 n halfDir)

    shaded = case v.matId of
      -- 0: Expressive Warm Skin (subsurface wrap lighting + rosy shadow scatter!)
      0 ->
        let
          wrapSkin = Math.clampF ((ndotl + 0.42) / 1.42) 0.0 1.0
          sssBand = Math.clampF (1.0 - Math.abs ndotl * 1.4) 0.0 1.0 * 0.14
          sssCol = mul3 alb (vec3 1.22 0.72 0.52)
          spec = Math.pow ndoth 24.0 * 0.14 * shadowVis
          lit = add3
            (mul3 alb (add3 (scale3 1.15 amb) (scale3 (wrapSkin * shadowVis) lt.sunCol)))
            (add3 (scale3 sssBand sssCol) (scale3 (spec + rim * 0.24) lt.sunCol))
        in
          lit

      -- 1: Sparkling Glossy Eyes (crisp corneal catchlight highlight!)
      1 ->
        let
          wrapEye = Math.clampF ((ndotl + 0.48) / 1.48) 0.0 1.0
          catchlight = Math.pow ndoth 140.0 * 1.55 + Math.pow ndoth 28.0 * 0.28
          lit = add3
            (mul3 alb (add3 (scale3 1.28 amb) (scale3 (wrapEye * shadowVis) lt.sunCol)))
            (scale3 catchlight (vec3 1.05 1.05 1.08))
        in
          lit

      -- 2: Vibrant Red Peaked Cap & Crew-Neck Shirt (plush cloth sheen!)
      2 ->
        let
          wrapCloth = Math.clampF ((ndotl + 0.32) / 1.32) 0.0 1.0
          sheen = Math.pow (1.0 - ndotv) 2.2 * 0.22 * (0.4 + 0.6 * wrapCloth)
          spec = Math.pow ndoth 18.0 * 0.12 * shadowVis
          lit = add3
            (mul3 alb (add3 (scale3 1.12 amb) (scale3 (wrapCloth * shadowVis) lt.sunCol)))
            (add3 (scale3 sheen (add3 (scale3 0.55 alb) (vec3 0.45 0.35 0.35))) (scale3 (spec + rim * 0.22) lt.sunCol))
        in
          lit

      -- 3: Tactile Cobalt Woven Denim Overalls (matte weave + soft fuzzy grazing rim!)
      3 ->
        let
          wrapDenim = Math.clampF ((ndotl + 0.28) / 1.28) 0.0 1.0
          fuzz = Math.pow (1.0 - ndotv) 2.5 * 0.28
          lit = add3
            (mul3 alb (add3 (scale3 1.10 amb) (scale3 (wrapDenim * shadowVis) lt.sunCol)))
            (scale3 fuzz (mix3 alb (vec3 0.55 0.72 0.96) 0.45))
        in
          lit

      -- 4: Gleaming Brass Overall Buttons (metallic gold specular!)
      4 ->
        let
          wrapMet = Math.clampF ((ndotl + 0.25) / 1.25) 0.0 1.0
          spec1 = Math.pow ndoth 48.0 * 1.15
          spec2 = Math.pow ndoth 150.0 * 1.35
          lit = add3
            (mul3 alb (add3 (scale3 0.90 amb) (scale3 (wrapMet * shadowVis) lt.sunCol)))
            (scale3 (spec1 * 0.6 + spec2 * 0.5) (vec3 1.28 1.02 0.44))
        in
          lit

      -- 5: Plush Satin White 5-Finger Gloves
      5 ->
        let
          wrapGlove = Math.clampF ((ndotl + 0.40) / 1.40) 0.0 1.0
          spec = Math.pow ndoth 28.0 * 0.22 * shadowVis
          lit = add3
            (mul3 alb (add3 (scale3 1.22 amb) (scale3 (wrapGlove * shadowVis) lt.sunCol)))
            (scale3 (spec + rim * 0.28) (vec3 1.0 1.0 1.04))
        in
          lit

      -- 6: Semi-Gloss Stitched Brown Leather Boots & Fluffy Chestnut Hair
      _ ->
        let
          wrapL = Math.clampF ((ndotl + 0.30) / 1.30) 0.0 1.0
          specSoft = Math.pow ndoth 32.0 * 0.34 * shadowVis
          specSharp = Math.pow ndoth 96.0 * 0.26 * rawShadow
          lit = add3
            (mul3 alb (add3 (scale3 1.12 amb) (scale3 (wrapL * shadowVis) lt.sunCol)))
            (scale3 (specSoft + specSharp + rim * 0.24) lt.sunCol)
        in
          lit

    -- Warm local lantern & stained-glass reflections on the Hero's face, overalls & buttons!
    localLight = scale3 0.55 (mul3 alb (computeLocalLights lt params.time params.postMode params.heroPos v.worldPos n))
    litHero = scale3 1.18 (add3 shaded localLight)
  in
    finishColor params.postMode litHero (focusCoc params.cameraPos params.heroPos v.worldPos)

-- =============================================================================
-- SHADER 10: GPU-INSTANCED INTERACTIVE 3D MEADOW GRASS (Wind Waves + Hero Footstep Bending!)
-- =============================================================================

vsGrass :: WorldParams -> Array GrassBlade -> Int -> GrassVertex -> GrassVaryings
vsGrass params blades iid v =
  let
    g = Buffer.index blades iid
    bx = case g.pos of Vec3 x _ _ -> x
    by = case g.pos of Vec3 _ y _ -> y
    bz = case g.pos of Vec3 _ _ z -> z
    lx = (case v.pos of Vec3 x _ _ -> x) * g.scale
    ly = (case v.pos of Vec3 _ y _ -> y) * g.scale
    lz = (case v.pos of Vec3 _ _ z -> z) * g.scale
    cy = Math.cos g.yaw
    sy = Math.sin g.yaw
    rx = lx * cy + lz * sy
    rz = negate lx * sy + lz * cy
    nx0 = case v.normal of Vec3 x _ _ -> x
    ny0 = case v.normal of Vec3 _ y _ -> y
    nz0 = case v.normal of Vec3 _ _ z -> z
    rnx = nx0 * cy + nz0 * sy
    rnz = negate nx0 * sy + nz0 * cy

    -- Rolling 2-octave wind waves rippling across the Switch meadow!
    bend2 = v.bend * v.bend
    gust1 = Math.sin (params.time * 2.3 + bx * 0.42 + bz * 0.35 + g.phase) * 0.17
    gust2 = Math.sin (params.time * 4.8 + bx * 1.15 - bz * 0.85) * 0.055
    windX = (gust1 + gust2) * bend2 * g.scale
    windZ = Math.cos (params.time * 1.9 + bx * 0.36 + g.phase) * 0.08 * bend2 * g.scale

    -- Real-time Hero footstep repulsion: blades physically part & bow around the running/jumping Hero!
    hx = case params.heroPos of Vec3 x _ _ -> x
    hy = case params.heroPos of Vec3 _ y _ -> y
    hz = case params.heroPos of Vec3 _ _ z -> z
    dx = bx - hx
    dy = by - hy
    dz = bz - hz
    d3 = Math.sqrt (dx * dx + dz * dz + dy * dy * 1.35)
    push = Math.clampF (1.0 - d3 / 1.85) 0.0 1.0
    push2 = push * push * v.bend
    invHoriz = 1.0 / Math.maxF 0.14 (Math.sqrt (dx * dx + dz * dz))
    pushX = dx * invHoriz * push2 * 0.62
    pushZ = dz * invHoriz * push2 * 0.62
    pushY = negate push2 * 0.25 * g.scale

    wx = bx + rx + windX + pushX
    wy = by + ly + pushY
    wz = bz + rz + windZ + pushZ
    clipPos = mulMat4Vec4 params.viewProj (vec4 wx wy wz 1.0)
  in
    { clipPos
    , worldPos: vec3 wx wy wz
    , normal: normalize3 (vec3 (rnx + windX * 0.5 + pushX * 0.8) (ny0 + 0.65) (rnz + windZ * 0.5 + pushZ * 0.8))
    , bend: v.bend
    , kind: g.kind
    }

fsGrass :: WorldParams -> Texture2D -> Sampler -> GrassVaryings -> Vec4
fsGrass params shadowTex smp v =
  let
    lt = themeLight params.theme
    n = normalize3 v.normal
    viewDir = normalize3 (sub3 params.cameraPos v.worldPos)
    rawShadow = computeSoftShadow params.lightViewProj shadowTex smp v.worldPos n lt.sunDir
    shadowVis = 0.30 + 0.70 * rawShadow

    -- Lush Nintendo Switch root-to-tip emerald-to-sunlit-lime gradient + meadow clover accents!
    rootCol = vec3 0.025 0.16 0.035
    tipGreen = vec3 0.18 0.58 0.08
    tipClover = vec3 0.92 0.84 0.20
    tipCol = if v.kind > 0.88 then mix3 tipGreen tipClover (Math.smoothstep 0.58 1.0 v.bend) else tipGreen
    baseCol = mix3 rootCol tipCol (Math.smoothstep 0.0 0.95 v.bend)

    ndotl = Math.clampF ((dot3 n lt.sunDir + 0.38) / 1.38) 0.0 1.0
    amb = mix3 lt.ambientGround lt.ambientSky (0.35 + 0.55 * v.bend)
    -- Sunlit subsurface blade translucency when grazed by sunlight
    backLit = Math.pow (Math.maxF 0.0 (dot3 (scale3 (-1.0) viewDir) lt.sunDir)) 3.0 * v.bend * 0.42 * rawShadow
    sss = scale3 backLit (mul3 (vec3 0.58 0.92 0.22) lt.sunCol)
    localLight = scale3 0.60 (mul3 baseCol (computeLocalLights lt params.time params.postMode params.heroPos v.worldPos n))
    lit = add3 (mul3 baseCol (add3 (scale3 (0.85 + 0.35 * v.bend) amb) (scale3 (ndotl * shadowVis) lt.sunCol))) (add3 sss localLight)
  in
    finishColor params.postMode lit (focusCoc params.cameraPos params.heroPos v.worldPos)

-- =============================================================================
-- SHADERS 11, 12 & 13: SWITCH CINEMA HDR POST-PROCESSING (Bloom + Bokeh DoF + God Rays)
-- =============================================================================

sampleHdrRgb :: Texture2D -> Sampler -> Number -> Number -> Vec3
sampleHdrRgb tex smp u v =
  let
    s = sample2D tex smp (vec2 (Math.clampF u 0.001 0.999) (Math.clampF v 0.001 0.999))
  in
    vec3 (case s of Vec4 r _ _ _ -> r) (case s of Vec4 _ g _ _ -> g) (case s of Vec4 _ _ b _ -> b)

-- | Shader 11 (`@fragment`): 4-tap tent downsample + soft-knee HDR bright-pass extractor.
fsBloomExtract :: PostParams -> Texture2D -> Sampler -> Vec2 -> Vec4
fsBloomExtract params sceneTex smp uv =
  let
    u = case uv of Vec2 x _ -> x
    v = case uv of Vec2 _ y -> y
    dx = (case params.texelSize of Vec2 x _ -> x) * 0.5
    dy = (case params.texelSize of Vec2 _ y -> y) * 0.5
    c0 = sampleHdrRgb sceneTex smp (u - dx) (v - dy)
    c1 = sampleHdrRgb sceneTex smp (u + dx) (v - dy)
    c2 = sampleHdrRgb sceneTex smp (u - dx) (v + dy)
    c3 = sampleHdrRgb sceneTex smp (u + dx) (v + dy)
    avg = scale3 0.25 (add3 (add3 c0 c1) (add3 c2 c3))
    r = case avg of Vec3 x _ _ -> x
    g = case avg of Vec3 _ y _ -> y
    b = case avg of Vec3 _ _ z -> z
    luma = Math.maxF r (Math.maxF g b)
    thresh = 1.24 - 0.10 * params.nightFactor
    knee = 0.38
    soft = Math.clampF (luma - thresh + knee) 0.0 (2.0 * knee)
    softContrib = (soft * soft) / (4.0 * knee + 0.0001)
    contrib = Math.maxF softContrib (luma - thresh) / Math.maxF 0.0001 luma
    bloomRgb = clamp3 (scale3 contrib avg) (vec3 0.0 0.0 0.0) (vec3 3.5 3.5 3.5)
  in
    vec4
      (case bloomRgb of Vec3 x _ _ -> x)
      (case bloomRgb of Vec3 _ y _ -> y)
      (case bloomRgb of Vec3 _ _ z -> z)
      1.0

-- | Shader 12 (`@fragment`): Separable 9-tap Gaussian bloom blur (dispatched H then V at dual radii).
fsBloomBlur :: PostParams -> Texture2D -> Sampler -> Vec2 -> Vec4
fsBloomBlur params srcTex smp uv =
  let
    u = case uv of Vec2 x _ -> x
    v = case uv of Vec2 _ y -> y
    sx = case params.texelSize of Vec2 x _ -> x
    sy = case params.texelSize of Vec2 _ y -> y
    c0 = scale3 0.227027 (sampleHdrRgb srcTex smp u v)
    c1 = scale3 0.194595 (add3 (sampleHdrRgb srcTex smp (u + sx) (v + sy)) (sampleHdrRgb srcTex smp (u - sx) (v - sy)))
    c2 = scale3 0.121622 (add3 (sampleHdrRgb srcTex smp (u + sx * 2.0) (v + sy * 2.0)) (sampleHdrRgb srcTex smp (u - sx * 2.0) (v - sy * 2.0)))
    c3 = scale3 0.054054 (add3 (sampleHdrRgb srcTex smp (u + sx * 3.0) (v + sy * 3.0)) (sampleHdrRgb srcTex smp (u - sx * 3.0) (v - sy * 3.0)))
    c4 = scale3 0.016216 (add3 (sampleHdrRgb srcTex smp (u + sx * 4.0) (v + sy * 4.0)) (sampleHdrRgb srcTex smp (u - sx * 4.0) (v - sy * 4.0)))
    acc = add3 (add3 (add3 c0 c1) (add3 c2 c3)) c4
  in
    vec4
      (case acc of Vec3 x _ _ -> x)
      (case acc of Vec3 _ y _ -> y)
      (case acc of Vec3 _ _ z -> z)
      1.0

dofTap :: Texture2D -> Sampler -> Number -> Number -> Number -> Number -> { rgb :: Vec3, w :: Number }
dofTap sceneTex smp u v ox oy =
  let
    s = sample2D sceneTex smp (vec2 (Math.clampF (u + ox) 0.001 0.999) (Math.clampF (v + oy) 0.001 0.999))
    tapCoc = case s of Vec4 _ _ _ a -> a
    w = Math.smoothstep 0.0 0.22 (tapCoc + 0.06)
    col = vec3 (case s of Vec4 r _ _ _ -> r) (case s of Vec4 _ g _ _ -> g) (case s of Vec4 _ _ b _ -> b)
  in
    { rgb: scale3 w col, w }

-- | CoC-aware 8-tap Golden-Ring Bokeh Depth-of-Field gather (prevents sharp foreground bleed!).
gatherDioramaDof :: Texture2D -> Sampler -> Vec2 -> Vec2 -> Number -> Vec4 -> Vec3
gatherDioramaDof sceneTex smp uv texelSize dofStrength centerS =
  let
    u = case uv of Vec2 x _ -> x
    v = case uv of Vec2 _ y -> y
    cRgb = vec3 (case centerS of Vec4 r _ _ _ -> r) (case centerS of Vec4 _ g _ _ -> g) (case centerS of Vec4 _ _ b _ -> b)
    cCoc = case centerS of Vec4 _ _ _ a -> a
    edgeTilt = Math.smoothstep 0.37 0.50 (Math.abs (v - 0.5)) * 0.22
    coc = Math.clampF (Math.maxF cCoc edgeTilt * dofStrength) 0.0 1.0
  in
    if coc < 0.025 then
      cRgb
    else
      let
        radX = (case texelSize of Vec2 x _ -> x) * coc * 3.8
        radY = (case texelSize of Vec2 _ y -> y) * coc * 3.8
        dX = radX * 0.7071
        dY = radY * 0.7071
        t0 = dofTap sceneTex smp u v radX 0.0
        t1 = dofTap sceneTex smp u v (negate radX) 0.0
        t2 = dofTap sceneTex smp u v 0.0 radY
        t3 = dofTap sceneTex smp u v 0.0 (negate radY)
        t4 = dofTap sceneTex smp u v dX dY
        t5 = dofTap sceneTex smp u v (negate dX) dY
        t6 = dofTap sceneTex smp u v dX (negate dY)
        t7 = dofTap sceneTex smp u v (negate dX) (negate dY)
        sumRgb = add3 (add3 (add3 t0.rgb t1.rgb) (add3 t2.rgb t3.rgb)) (add3 (add3 t4.rgb t5.rgb) (add3 t6.rgb t7.rgb))
        sumW = t0.w + t1.w + t2.w + t3.w + t4.w + t5.w + t6.w + t7.w
        blurCol = scale3 (1.0 / (1.0 + sumW)) (add3 cRgb sumRgb)
      in
        mix3 cRgb blurCol (Math.smoothstep 0.025 0.35 coc)

-- | Silky 6-tap volumetric sun shafts radiating from the sky Sun/Moon disc via pre-filtered HDR bloom!
gatherGodRays :: Texture2D -> Sampler -> Vec2 -> Vec2 -> Number -> Number -> Vec3
gatherGodRays bloomTex smp uv sunScreen sunVisible nightFactor =
  if sunVisible < 0.01 then
    vec3 0.0 0.0 0.0
  else
    let
      u = case uv of Vec2 x _ -> x
      v = case uv of Vec2 _ y -> y
      su = case sunScreen of Vec2 x _ -> x
      sv = case sunScreen of Vec2 _ y -> y
      du = (su - u) * 0.13
      dv = (sv - v) * 0.13
      dist = Math.sqrt ((su - u) * (su - u) + (sv - v) * (sv - v))
      prox = Math.clampF (1.0 - dist * 0.85) 0.0 1.0
      r1 = scale3 0.30 (sampleHdrRgb bloomTex smp (u + du) (v + dv))
      r2 = scale3 0.24 (sampleHdrRgb bloomTex smp (u + du * 2.0) (v + dv * 2.0))
      r3 = scale3 0.18 (sampleHdrRgb bloomTex smp (u + du * 3.0) (v + dv * 3.0))
      r4 = scale3 0.13 (sampleHdrRgb bloomTex smp (u + du * 4.0) (v + dv * 4.0))
      r5 = scale3 0.09 (sampleHdrRgb bloomTex smp (u + du * 5.0) (v + dv * 5.0))
      r6 = scale3 0.06 (sampleHdrRgb bloomTex smp (u + du * 6.0) (v + dv * 6.0))
      rays = add3 (add3 (add3 r1 r2) (add3 r3 r4)) (add3 r5 r6)
      rayTint = if nightFactor > 0.5 then vec3 0.72 0.86 1.18 else vec3 1.16 1.02 0.76
      strength = sunVisible * prox * (0.26 - 0.10 * nightFactor)
    in
      scale3 strength (mul3 rays rayTint)

-- | Shader 13 (`@fragment`): Final Nintendo Switch Cinema Composite (Bokeh DoF + HDR Bloom + God Rays + ACES + Vibrance).
fsPost :: PostParams -> Texture2D -> Texture2D -> Sampler -> Vec2 -> Vec4
fsPost params sceneTex bloomTex smp uv =
  let
    u = case uv of Vec2 x _ -> x
    v = case uv of Vec2 _ y -> y
    centerS = sample2D sceneTex smp uv
    dofRgb = gatherDioramaDof sceneTex smp uv params.texelSize params.dofStrength centerS
    bloomRgb = sampleHdrRgb bloomTex smp u v
    godRays = gatherGodRays bloomTex smp uv params.sunScreen params.sunVisible params.nightFactor
    bloomScale = params.bloomStrength * (1.0 + 0.18 * params.victoryBoost)
    hdr = add3 dofRgb (add3 (scale3 bloomScale bloomRgb) godRays)

    -- Filmic ACES tonemapping + Switch joyful vibrance polish + subtle warm edge vignette!
    mapped = acesTonemap hdr
    luma = dot3 mapped (vec3 0.2126 0.7152 0.0722)
    vivid = clamp3 (mix3 (vec3 luma luma luma) mapped 1.09) (vec3 0.0 0.0 0.0) (vec3 1.0 1.0 1.0)
    vx = u * 2.0 - 1.0
    vy = v * 2.0 - 1.0
    vign = 1.0 - (vx * vx * 0.58 + vy * vy * 0.82) * 0.14
    finalLin = scale3 vign vivid
    outRgb = pow3 (clamp3 finalLin (vec3 0.0 0.0 0.0) (vec3 1.0 1.0 1.0)) (vec3 (1.0 / 2.2) (1.0 / 2.2) (1.0 / 2.2))
  in
    vec4
      (case outRgb of Vec3 r _ _ -> r)
      (case outRgb of Vec3 _ g _ -> g)
      (case outRgb of Vec3 _ _ b -> b)
      1.0
