module Ocean
  ( Weather(..)
  , Vertex
  , Varyings
  , Params
  , displaceVertex
  , shadeOcean
  , shadeSky
  , evalOceanSurface
  ) where

import Prelude

import Purwgsl.Mat (Mat4, mulMat4Vec4)
import Purwgsl.Math as Math
import Purwgsl.Vec
  ( Vec2(..)
  , Vec3(..)
  , Vec4(..)
  , add2
  , add3
  , clamp3
  , cross3
  , dot2
  , dot3
  , length3
  , mix3
  , mul3
  , normalize2
  , normalize3
  , pow3
  , reflect3
  , scale2
  , scale3
  , sub3
  , vec2
  , vec3
  , vec4
  )

-- | Ocean weather & lighting mood compiled directly to a tagged WGSL uniform struct.
data Weather
  = CalmBay Number Number
  | StormSwell Number Number
  | SunsetGlass Number Number
  | ArcticNight Number Number

-- | Mesh vertex input record; `purwgsl` derives `@location(0..1)` and `VERTEX_LAYOUT`.
type Vertex =
  { gridPos :: Vec2
  , uv :: Vec2
  }

-- | Vertex-to-fragment interpolants; `purwgsl` maps `clipPos` -> `@builtin(position)`
-- | and remaining fields -> `@location(0..2)`.
type Varyings =
  { clipPos :: Vec4
  , worldPos :: Vec3
  , normal :: Vec3
  , foam :: Number
  }

-- | Shared graphics uniforms (native `Mat4` camera matrices + `Weather` ADT).
type Params =
  { viewProj :: Mat4
  , invViewProj :: Mat4
  , cameraPos :: Vec3
  , weather :: Weather
  , time :: Number
  , waveScale :: Number
  , gridExtent :: Number
  }

type WaveAcc =
  { disp :: Vec3
  , tangent :: Vec3
  , binormal :: Vec3
  , foam :: Number
  }

-- | Sin-less portable 2D hash & value-noise FBM for organic seafoam, clouds, and aurora
-- | (deterministic across CPU f64 JS and GPU f32 Metal/Vulkan with zero trig drift).
hash2 :: Vec2 -> Number
hash2 p =
  let
    x = case p of Vec2 vx _ -> vx
    y = case p of Vec2 _ vy -> vy
    p3x = Math.fract (x * 0.1031)
    p3y = Math.fract (y * 0.1031)
    p3z = Math.fract (x * 0.1031)
    d = p3x * (p3y + 33.33) + p3y * (p3z + 33.33) + p3z * (p3x + 33.33)
    q1 = p3x + d
    q2 = p3y + d
    q3 = p3z + d
  in
    Math.fract ((q1 + q2) * q3)

valueNoise2 :: Vec2 -> Number
valueNoise2 p =
  let
    px = case p of Vec2 x _ -> x
    py = case p of Vec2 _ y -> y
    ix = Math.floor px
    iy = Math.floor py
    fx = px - ix
    fy = py - iy
    ux = fx * fx * (3.0 - 2.0 * fx)
    uy = fy * fy * (3.0 - 2.0 * fy)
    a = hash2 (vec2 ix iy)
    b = hash2 (vec2 (ix + 1.0) iy)
    c = hash2 (vec2 ix (iy + 1.0))
    d = hash2 (vec2 (ix + 1.0) (iy + 1.0))
    ab = Math.mix a b ux
    cd = Math.mix c d ux
  in
    Math.mix ab cd uy

rotNoise :: Vec2 -> Vec2
rotNoise p =
  let
    x = case p of Vec2 vx _ -> vx
    y = case p of Vec2 _ vy -> vy
  in
    vec2 (0.8 * x - 0.6 * y) (0.6 * x + 0.8 * y)

fbm3 :: Vec2 -> Number
fbm3 p0 =
  let
    n0 = valueNoise2 p0
    p1 = add2 (scale2 2.03 (rotNoise p0)) (vec2 17.3 9.1)
    n1 = valueNoise2 p1
    p2 = add2 (scale2 2.07 (rotNoise p1)) (vec2 (-11.4) 23.7)
    n2 = valueNoise2 p2
  in
    n0 * 0.56 + n1 * 0.29 + n2 * 0.15

-- | Accumulate one analytical 3D Gerstner wave (horizontal crest pinching,
-- | vertical lift, exact tangent/binormal derivatives, and crest steepness).
addGerstnerWave
  :: Vec2
  -> Number
  -> Number
  -> Number
  -> Number
  -> Vec2
  -> WaveAcc
  -> WaveAcc
addGerstnerWave rawDir steepness wavelength speed time p acc =
  let
    d = normalize2 rawDir
    dx = case d of Vec2 x _ -> x
    dz = case d of Vec2 _ z -> z
    k = 6.2831853 / wavelength
    c = Math.sqrt (9.8 / k) * speed
    f = k * (dot2 d p - c * time)
    a = steepness / k
    cf = Math.cos f
    sf = Math.sin f
    disp = add3 acc.disp (vec3 (dx * a * cf) (a * sf) (dz * a * cf))
    tDelta = vec3
      (negate (dx * dx * steepness * sf))
      (dx * steepness * cf)
      (negate (dx * dz * steepness * sf))
    bDelta = vec3
      (negate (dx * dz * steepness * sf))
      (dz * steepness * cf)
      (negate (dz * dz * steepness * sf))
    crest = Math.maxF 0.0 (sf - 0.55) * steepness * 2.1
  in
    { disp
    , tangent: add3 acc.tangent tDelta
    , binormal: add3 acc.binormal bDelta
    , foam: acc.foam + crest
    }

weatherWaveScale :: Weather -> { steep :: Number, speed :: Number }
weatherWaveScale = case _ of
  CalmBay steep spd -> { steep, speed: spd }
  StormSwell steep spd -> { steep, speed: spd }
  SunsetGlass steep spd -> { steep, speed: spd }
  ArcticNight steep spd -> { steep, speed: spd }

-- | Evaluate 6 layered directional Gerstner waves at flat ocean grid coordinate `(x, z)`.
evalOceanSurface :: Params -> Vec2 -> { worldPos :: Vec3, normal :: Vec3, foam :: Number }
evalOceanSurface params p =
  let
    px = case p of Vec2 x _ -> x
    pz = case p of Vec2 _ z -> z
    ws = weatherWaveScale params.weather
    s = ws.steep * params.waveScale
    spd = ws.speed
    t = params.time
    acc0 =
      { disp: vec3 px 0.0 pz
      , tangent: vec3 1.0 0.0 0.0
      , binormal: vec3 0.0 0.0 1.0
      , foam: 0.0
      }
    acc1 = addGerstnerWave (vec2 1.0 0.34) (0.24 * s) 17.5 (1.0 * spd) t p acc0
    acc2 = addGerstnerWave (vec2 0.72 (-0.68)) (0.20 * s) 11.2 (1.08 * spd) t p acc1
    acc3 = addGerstnerWave (vec2 (-0.44) 0.90) (0.16 * s) 6.6 (1.16 * spd) t p acc2
    acc4 = addGerstnerWave (vec2 0.28 0.96) (0.12 * s) 3.9 (1.26 * spd) t p acc3
    acc5 = addGerstnerWave (vec2 (-0.88) (-0.48)) (0.10 * s) 2.3 (1.35 * spd) t p acc4
    acc6 = addGerstnerWave (vec2 0.94 (-0.28)) (0.08 * s) 1.45 (1.42 * spd) t p acc5
    n = normalize3 (cross3 acc6.binormal acc6.tangent)
    wy = case acc6.disp of Vec3 _ y _ -> y
    foam = Math.clampF (acc6.foam + Math.maxF 0.0 (wy * 0.26 - 0.24)) 0.0 1.0
  in
    { worldPos: acc6.disp, normal: n, foam }

-- | Pure `@vertex` shader executed BOTH on CPU (JS toggle & parity verifier)
-- | and on GPU (compiled directly to WebGPU `@vertex fn vs_main` with `mat4x4<f32>`).
displaceVertex :: Params -> Vertex -> Varyings
displaceVertex params v =
  let
    gx = case v.gridPos of Vec2 x _ -> x
    gz = case v.gridPos of Vec2 _ z -> z
    worldXZ = vec2 (gx * params.gridExtent) (gz * params.gridExtent)
    surf = evalOceanSurface params worldXZ
    wx = case surf.worldPos of Vec3 x _ _ -> x
    wy = case surf.worldPos of Vec3 _ y _ -> y
    wz = case surf.worldPos of Vec3 _ _ z -> z
    clipPos = mulMat4Vec4 params.viewProj (vec4 wx wy wz 1.0)
  in
    { clipPos
    , worldPos: surf.worldPos
    , normal: surf.normal
    , foam: surf.foam
    }

sunDirection :: Weather -> Vec3
sunDirection = case _ of
  CalmBay _ _ -> normalize3 (vec3 0.38 0.42 (-0.82))
  StormSwell _ _ -> normalize3 (vec3 (-0.30) 0.26 (-0.92))
  SunsetGlass _ _ -> normalize3 (vec3 0.04 0.13 (-0.99))
  ArcticNight _ _ -> normalize3 (vec3 (-0.18) 0.34 (-0.92))

-- | Procedural linear-HDR sky dome with clouds & Arctic aurora borealis ribbons,
-- | shared by both the fullscreen sky backdrop and Fresnel water reflections.
skyGradient :: Weather -> Number -> Vec3 -> Vec3
skyGradient weather time rd =
  let
    rx = case rd of Vec3 x _ _ -> x
    ry = case rd of Vec3 _ y _ -> y
    rz = case rd of Vec3 _ _ z -> z
    upY = Math.maxF 0.0 ry
    t = Math.clampF upY 0.0 1.0
    horizon = Math.pow (1.0 - t) 4.5
    sunDir = sunDirection weather
    sunDot = Math.maxF (dot3 rd sunDir) 0.0
    cloudPlane = scale2 (1.0 / (upY + 0.14)) (vec2 rx rz)
    cloudUv = add2 (scale2 0.24 cloudPlane) (vec2 (time * 0.018) (time * 0.008))
    cloudFade = Math.smoothstep 0.02 0.22 upY
    cloudVal = fbm3 cloudUv
  in
    case weather of
      CalmBay _ _ ->
        let
          base = mix3 (vec3 0.26 0.46 0.68) (vec3 0.025 0.11 0.34) (Math.pow t 0.55)
          haze = scale3 (horizon * 0.22) (vec3 0.52 0.70 0.85)
          cloudMask = Math.smoothstep 0.48 0.82 cloudVal * cloudFade * 0.55
          withClouds = mix3 (add3 base haze) (vec3 0.92 0.95 1.0) cloudMask
          sunGlow = scale3 (Math.pow sunDot 16.0 * 0.32 + Math.pow sunDot 380.0 * 3.8) (vec3 1.0 0.94 0.80)
        in
          add3 withClouds sunGlow
      StormSwell _ _ ->
        let
          base = mix3 (vec3 0.09 0.13 0.18) (vec3 0.015 0.028 0.052) (Math.pow t 0.58)
          stormClouds = Math.smoothstep 0.34 0.78 (fbm3 (scale2 1.45 cloudUv)) * cloudFade
          cloudCol = mix3 (vec3 0.035 0.05 0.072) (vec3 0.18 0.23 0.28) (Math.pow sunDot 4.0 * 0.65 + 0.25)
          withClouds = mix3 base cloudCol (stormClouds * 0.78)
          breakGlow = scale3 (Math.pow sunDot 12.0 * 0.26 + horizon * 0.08) (vec3 0.42 0.52 0.62)
        in
          add3 withClouds breakGlow
      SunsetGlass _ _ ->
        let
          base = mix3 (vec3 0.92 0.24 0.06) (vec3 0.025 0.032 0.135) (Math.pow t 0.45)
          band = scale3 (Math.pow (1.0 - t) 7.0 * 0.72) (vec3 1.25 0.52 0.14)
          cloudMask = Math.smoothstep 0.44 0.78 cloudVal * cloudFade * 0.65
          cloudTint = mix3 (vec3 0.16 0.06 0.14) (vec3 1.35 0.46 0.14) (Math.pow sunDot 3.0 * 0.8 + 0.2)
          withClouds = mix3 (add3 base band) cloudTint cloudMask
          sun = scale3 (Math.pow sunDot 20.0 * 0.75 + Math.pow sunDot 480.0 * 6.5) (vec3 1.0 0.78 0.38)
        in
          add3 withClouds sun
      ArcticNight _ _ ->
        let
          base = mix3 (vec3 0.015 0.042 0.088) (vec3 0.002 0.005 0.018) (Math.pow t 0.55)
          skyX = rx / (upY + 0.25)
          wave1 = 0.24 + 0.08 * Math.sin (skyX * 1.3 + time * 0.22) + 0.05 * Math.cos (skyX * 2.7 - time * 0.16)
          dist1 = Math.abs (upY - wave1)
          curtain1 = Math.exp (negate (dist1 * 11.0)) * Math.smoothstep 0.22 0.78 (fbm3 (vec2 (skyX * 3.8 + time * 0.12) (upY * 2.4 - time * 0.08)))
          wave2 = 0.34 + 0.06 * Math.cos (skyX * 1.9 - time * 0.18 + 1.4)
          dist2 = Math.abs (upY - wave2)
          curtain2 = Math.exp (negate (dist2 * 14.0)) * Math.smoothstep 0.28 0.80 (fbm3 (vec2 (skyX * 5.2 - time * 0.10) (upY * 3.0 + time * 0.06)))
          aurFade = Math.smoothstep 0.03 0.16 upY * (1.0 - Math.smoothstep 0.45 0.85 upY)
          aurCol1 = scale3 (curtain1 * aurFade * 0.95) (vec3 0.04 0.95 0.58)
          aurCol2 = scale3 (curtain2 * aurFade * 0.75) (vec3 0.14 0.48 1.0)
          starGridX = skyX * 52.0
          starGridY = upY * 52.0
          starIx = Math.floor starGridX
          starIy = Math.floor starGridY
          starFx = starGridX - starIx - 0.5
          starFy = starGridY - starIy - 0.5
          starRad = Math.sqrt (starFx * starFx + starFy * starFy)
          starSpark = Math.smoothstep 0.988 1.0 (hash2 (vec2 starIx starIy)) * (1.0 - Math.smoothstep 0.04 0.22 starRad) * Math.smoothstep 0.10 0.32 upY * 0.9
          stars = scale3 starSpark (vec3 0.85 0.92 1.0)
          moon = scale3 (Math.pow sunDot 32.0 * 0.22 + Math.pow sunDot 640.0 * 4.2) (vec3 0.84 0.94 1.0)
        in
          add3 (add3 (add3 base (add3 aurCol1 aurCol2)) stars) moon

-- | Distance-attenuated multi-directional capillary micro-ripples perturbed onto
-- | the analytical Gerstner surface normal (non-orthogonal waves, zero grid artifacts).
microRippleNormal :: Vec3 -> Number -> Number -> Vec3 -> Vec3
microRippleNormal worldPos time camDist baseN =
  let
    wx = case worldPos of Vec3 x _ _ -> x
    wz = case worldPos of Vec3 _ _ z -> z
    fade = Math.clampF (1.0 - camDist * 0.016) 0.08 1.0
    p1 = wx * 2.7 + wz * 1.3 + time * 2.2
    p2 = wx * (-1.9) + wz * 3.4 - time * 2.7
    p3 = wx * 4.8 - wz * 3.1 + time * 3.3
    p4 = wx * (-3.6) - wz * 5.2 - time * 3.9
    px = (Math.cos p1 * 0.42 - Math.cos p2 * 0.32 + Math.cos p3 * 0.18 - Math.cos p4 * 0.12) * 0.068 * fade
    pz = (Math.cos p1 * 0.20 + Math.cos p2 * 0.42 - Math.cos p3 * 0.14 - Math.cos p4 * 0.18) * 0.068 * fade
  in
    normalize3 (add3 baseN (vec3 px 0.0 pz))

toneMap :: Vec3 -> Vec3
toneMap x =
  let
    num = mul3 x (add3 (scale3 2.51 x) (vec3 0.03 0.03 0.03))
    den = add3 (mul3 x (add3 (scale3 2.43 x) (vec3 0.59 0.59 0.59))) (vec3 0.14 0.14 0.14)
    rx = case num of Vec3 vx _ _ -> vx
    ry = case num of Vec3 _ vy _ -> vy
    rz = case num of Vec3 _ _ vz -> vz
    dx = case den of Vec3 vx _ _ -> vx
    dy = case den of Vec3 _ vy _ -> vy
    dz = case den of Vec3 _ _ vz -> vz
    mapped = clamp3 (vec3 (rx / dx) (ry / dy) (rz / dz)) (vec3 0.0 0.0 0.0) (vec3 1.0 1.0 1.0)
  in
    pow3 mapped (vec3 0.454545 0.454545 0.454545)

-- | Pure `@fragment` shader compiled directly to WebGPU `@fragment fn fs_main`,
-- | receiving hardware-interpolated `Varyings` from `displaceVertex`.
shadeOcean :: Params -> Varyings -> Vec4
shadeOcean params v =
  let
    toCam = sub3 params.cameraPos v.worldPos
    camDist = length3 toCam
    viewDir = normalize3 toCam
    incDir = scale3 (-1.0) viewDir
    n = microRippleNormal v.worldPos params.time camDist (normalize3 v.normal)
    sunDir = sunDirection params.weather
    reflDir = reflect3 incDir n
    reflY = case reflDir of Vec3 _ y _ -> y
    safeRefl = normalize3 (vec3 (case reflDir of Vec3 x _ _ -> x) (Math.maxF 0.02 reflY) (case reflDir of Vec3 _ _ z -> z))
    ndotv = Math.maxF (dot3 n viewDir) 0.0
    fresnel = 0.03 + 0.97 * Math.pow (1.0 - ndotv) 5.0
    halfVec = normalize3 (add3 sunDir viewDir)
    ndoth = Math.maxF (dot3 n halfVec) 0.0
    ndotl = Math.maxF (dot3 n sunDir) 0.0
    wy = case v.worldPos of Vec3 _ y _ -> y
    wx = case v.worldPos of Vec3 x _ _ -> x
    wz = case v.worldPos of Vec3 _ _ z -> z

    -- Subsurface scattering through backlit thin wave crests
    backLight = Math.pow (Math.maxF (dot3 viewDir (scale3 (-1.0) (add3 sunDir (scale3 0.42 n)))) 0.0) 3.2
    crestHeight = Math.clampF (wy * 0.45 + 0.28) 0.0 1.0
    sssAmt = (backLight * 0.85 + ndotl * 0.22) * crestHeight

    -- Weather-tuned linear HDR water absorption, SSS tint, sun specular, and foam tint
    palette = case params.weather of
      CalmBay _ _ ->
        { deep: vec3 0.004 0.035 0.095
        , shallow: vec3 0.012 0.165 0.245
        , sss: vec3 0.035 0.56 0.52
        , sunCol: vec3 1.0 0.94 0.80
        , foamCol: vec3 0.86 0.94 0.98
        , specBoost: 3.4
        , foamBias: 0.02
        }
      StormSwell _ _ ->
        { deep: vec3 0.006 0.018 0.030
        , shallow: vec3 0.022 0.068 0.082
        , sss: vec3 0.04 0.26 0.27
        , sunCol: vec3 0.62 0.74 0.84
        , foamCol: vec3 0.72 0.80 0.86
        , specBoost: 1.8
        , foamBias: 0.14
        }
      SunsetGlass _ _ ->
        { deep: vec3 0.008 0.012 0.045
        , shallow: vec3 0.045 0.048 0.105
        , sss: vec3 0.82 0.26 0.08
        , sunCol: vec3 1.0 0.66 0.26
        , foamCol: vec3 0.98 0.76 0.58
        , specBoost: 5.2
        , foamBias: (-0.04)
        }
      ArcticNight _ _ ->
        { deep: vec3 0.003 0.010 0.032
        , shallow: vec3 0.008 0.052 0.112
        , sss: vec3 0.04 0.68 0.76
        , sunCol: vec3 0.76 0.90 1.0
        , foamCol: vec3 0.28 0.86 0.88
        , specBoost: 3.6
        , foamBias: 0.04
        }

    waterBase = mix3 palette.deep palette.shallow (Math.clampF (ndotl * 0.55 + crestHeight * 0.45) 0.0 1.0)
    sssLight = scale3 (sssAmt * 0.68) palette.sss
    skyRefl = skyGradient params.weather params.time safeRefl
    specBroad = Math.pow ndoth 56.0 * 0.42
    specSharp = Math.pow ndoth 420.0 * palette.specBoost
    specular = scale3 (specBroad + specSharp) palette.sunCol

    -- Organic domain-warped FBM seafoam lacing concentrated strictly on breaking crests
    foamUv = vec2 (wx * 0.55 + params.time * 0.16) (wz * 0.55 - params.time * 0.12)
    fLarge = fbm3 foamUv
    fFine = fbm3 (add2 (scale2 3.1 foamUv) (vec2 (fLarge * 1.8) (negate (fLarge * 1.4))))
    foamSignal = v.foam + palette.foamBias + (fFine - 0.52) * 0.42 + (fLarge - 0.5) * 0.22
    foamMask = Math.smoothstep 0.46 0.84 foamSignal * Math.smoothstep 0.28 0.72 fFine
    waterLit = add3 (mix3 (add3 waterBase sssLight) skyRefl fresnel) specular
    withFoam = mix3 waterLit palette.foamCol (foamMask * 0.82)

    -- Seamless horizon fog blending into the sky gradient
    fogDist = Math.maxF 0.0 (camDist - 18.0)
    fogFactor = Math.clampF (1.0 - Math.exp (negate (fogDist * fogDist * 0.0014))) 0.0 1.0
    horizonSky = skyGradient params.weather params.time (normalize3 (vec3 (case incDir of Vec3 x _ _ -> x) 0.0 (case incDir of Vec3 _ _ z -> z)))
    fogged = mix3 withFoam horizonSky fogFactor
    finalCol = toneMap fogged
    cr = case finalCol of Vec3 r _ _ -> r
    cg = case finalCol of Vec3 _ g _ -> g
    cb = case finalCol of Vec3 _ _ b -> b
  in
    vec4 cr cg cb 1.0

-- | Pure `@fragment` sky backdrop compiled from the same PureScript module,
-- | sharing `Params`, `invViewProj :: Mat4`, `Weather`, `skyGradient`, and `toneMap`.
shadeSky :: Params -> Vec2 -> Vec4
shadeSky params uv =
  let
    u = case uv of Vec2 x _ -> x
    v = case uv of Vec2 _ y -> y
    ndcX = u * 2.0 - 1.0
    ndcY = 1.0 - v * 2.0
    farH = mulMat4Vec4 params.invViewProj (vec4 ndcX ndcY 1.0 1.0)
    fx = case farH of Vec4 x _ _ _ -> x
    fy = case farH of Vec4 _ y _ _ -> y
    fz = case farH of Vec4 _ _ z _ -> z
    fw = case farH of Vec4 _ _ _ w -> w
    invW = 1.0 / fw
    worldFar = vec3 (fx * invW) (fy * invW) (fz * invW)
    rd = normalize3 (sub3 worldFar params.cameraPos)
    ry = case rd of Vec3 _ y _ -> y
    skyDir = normalize3 (vec3 (case rd of Vec3 x _ _ -> x) (Math.maxF 0.0 ry) (case rd of Vec3 _ _ z -> z))
    col = toneMap (skyGradient params.weather params.time skyDir)
    cr = case col of Vec3 r _ _ -> r
    cg = case col of Vec3 _ g _ -> g
    cb = case col of Vec3 _ _ b -> b
  in
    vec4 cr cg cb 1.0
