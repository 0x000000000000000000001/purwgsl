module CloudFlight
  ( SkyMood(..)
  , CloudParams
  , Aircraft
  , JetParams
  , JetVertex
  , JetVaryings
  , FlightInput
  , bakeCloudVoxel
  , shadeClouds
  , vsJet
  , fsJet
  , stepAircraft
  , evalCloudDensityAt
  , module Purwgsl.Texture
  ) where

import Prelude

import Data.Int as Int
import Purwgsl.Buffer as Buffer
import Purwgsl.Mat (Mat4, mulMat4Vec4)
import Purwgsl.Math as Math
import Purwgsl.Texture (Sampler(..), Texture3D(..), sample3D)
import Purwgsl.Vec
  ( Vec2(..)
  , Vec3(..)
  , Vec3i(..)
  , Vec4(..)
  , add3
  , clamp3
  , cross3
  , dot3
  , mix3
  , mul3
  , normalize3
  , pow3
  , reflect3
  , scale3
  , sub3
  , vec3
  , vec4
  )

-- | Atmospheric sky & cloud lighting mood compiled directly to a tagged WGSL struct.
data SkyMood
  = AzureCumulus Number
  | GoldenAlps Number
  | CrimsonSunset Number
  | StormFront Number

-- | Uniforms for volumetric cloud raymarching (`passMode`: 0 = background + far clouds, 1 = near cloud mist over jet).
type CloudParams =
  { invViewProj :: Mat4
  , cameraPos :: Vec3
  , mood :: SkyMood
  , time :: Number
  , splitDist :: Number
  , cloudCoverage :: Number
  , passMode :: Int
  }

-- | Full 6-DOF aircraft state (orthonormal basis: zero gimbal lock for loops & barrel rolls).
type Aircraft =
  { pos :: Vec3
  , fwd :: Vec3
  , right :: Vec3
  , up :: Vec3
  , speed :: Number
  , rollInput :: Number
  , pitchInput :: Number
  , boost :: Number
  , livery :: Int
  }

-- | Shared graphics uniforms for the instanced 3D jet squadron.
type JetParams =
  { viewProj :: Mat4
  , cameraPos :: Vec3
  , mood :: SkyMood
  , time :: Number
  }

-- | Local 3D jet mesh vertex input (`VERTEX_LAYOUT` auto-derived from TAST).
type JetVertex =
  { pos :: Vec3
  , normal :: Vec3
  , partId :: Int
  }

type JetVaryings =
  { clipPos :: Vec4
  , worldPos :: Vec3
  , normal :: Vec3
  , partId :: Int
  , livery :: Int
  , boost :: Number
  }

type FlightInput =
  { dt :: Number
  , time :: Number
  , pitch :: Number
  , roll :: Number
  , yaw :: Number
  , boost :: Number
  , autopilot :: Number
  }

-- ===========================================================================
-- 1. 3D @compute @workgroup_size(4, 4, 4): Seamless Tileable 3D Perlin-Worley
-- ===========================================================================

-- | Exact non-overflowing positive modulo (strictly `< 2^30`, bit-identical on CPU JS & GPU i32).
modPos :: Int -> Int -> Int
modPos a b = a - (a / b) * b

-- | Deterministic 3D integer hash returning an exact dyadic rational in `[0, 1)` (0 ulp drift CPU <-> GPU).
hashInt1 :: Int -> Int -> Int -> Int -> Number
hashInt1 ix iy iz salt =
  let
    n0 = ix * 374761 + iy * 668265 + iz * 1147483 + salt * 492871 + 123457
    m1 = modPos n0 30011
    m2 = modPos (m1 * m1 + m1 * 173 + 31337) 30011
    m3 = modPos (m2 * 4093 + m1 * 97 + 9157) 4096
  in
    Int.toNumber m3 / 4096.0

hash33 :: Int -> Int -> Int -> Vec3
hash33 ix iy iz =
  vec3 (hashInt1 ix iy iz 0) (hashInt1 ix iy iz 1) (hashInt1 ix iy iz 2)

hash31 :: Int -> Int -> Int -> Number
hash31 ix iy iz = hashInt1 ix iy iz 0

wrapI :: Int -> Int -> Int
wrapI v period = modPos (v + period * 4) period

-- | Tileable 3D smooth value noise with exact integer period.
tileValueNoise3 :: Vec3 -> Int -> Number
tileValueNoise3 p period =
  let
    pf = Int.toNumber period
    sx = (case p of Vec3 x _ _ -> x) * pf
    sy = (case p of Vec3 _ y _ -> y) * pf
    sz = (case p of Vec3 _ _ z -> z) * pf
    ix = Int.floor sx
    iy = Int.floor sy
    iz = Int.floor sz
    fx = sx - Int.toNumber ix
    fy = sy - Int.toNumber iy
    fz = sz - Int.toNumber iz
    ux = fx * fx * (3.0 - 2.0 * fx)
    uy = fy * fy * (3.0 - 2.0 * fy)
    uz = fz * fz * (3.0 - 2.0 * fz)
    x0 = wrapI ix period
    x1 = wrapI (ix + 1) period
    y0 = wrapI iy period
    y1 = wrapI (iy + 1) period
    z0 = wrapI iz period
    z1 = wrapI (iz + 1) period
    n000 = hash31 x0 y0 z0
    n100 = hash31 x1 y0 z0
    n010 = hash31 x0 y1 z0
    n110 = hash31 x1 y1 z0
    n001 = hash31 x0 y0 z1
    n101 = hash31 x1 y0 z1
    n011 = hash31 x0 y1 z1
    n111 = hash31 x1 y1 z1
    nx00 = Math.mix n000 n100 ux
    nx10 = Math.mix n010 n110 ux
    nx01 = Math.mix n001 n101 ux
    nx11 = Math.mix n011 n111 ux
    nxy0 = Math.mix nx00 nx10 uy
    nxy1 = Math.mix nx01 nx11 uy
  in
    Math.mix nxy0 nxy1 uz

-- | Tileable 3D inverted Worley cellular noise (produces billowy cauliflower cumulus lobes).
tileWorley3 :: Vec3 -> Int -> Number
tileWorley3 p cells =
  let
    cf = Int.toNumber cells
    sx = (case p of Vec3 x _ _ -> x) * cf
    sy = (case p of Vec3 _ y _ -> y) * cf
    sz = (case p of Vec3 _ _ z -> z) * cf
    ix = Int.floor sx
    iy = Int.floor sy
    iz = Int.floor sz
    fx = sx - Int.toNumber ix
    fy = sy - Int.toNumber iy
    fz = sz - Int.toNumber iz
    minD2 =
      let
        go :: Int -> Number -> Number
        go idx minD =
          if idx >= 27 then minD
          else
            let
              izOff = idx / 9
              rem = idx - izOff * 9
              iyOff = rem / 3
              ixOff = rem - iyOff * 3
              oxI = ixOff - 1
              oyI = iyOff - 1
              ozI = izOff - 1
              cx = wrapI (ix + oxI) cells
              cy = wrapI (iy + oyI) cells
              cz = wrapI (iz + ozI) cells
              jitter = hash33 cx cy cz
              jx = case jitter of Vec3 v _ _ -> v
              jy = case jitter of Vec3 _ v _ -> v
              jz = case jitter of Vec3 _ _ v -> v
              vx = Int.toNumber oxI + jx - fx
              vy = Int.toNumber oyI + jy - fy
              vz = Int.toNumber ozI + jz - fz
              d2 = vx * vx + vy * vy + vz * vz
            in
              go (idx + 1) (Math.minF minD d2)
      in
        go 0 4.0
    closest = Math.sqrt minD2
  in
    Math.clampF (1.0 - closest) 0.0 1.0

-- | Generative 3D `@compute @workgroup_size(4, 4, 4)` kernel baking a seamless
-- | 64x64x64 Perlin-Worley cumulus cloud density volume packed into `rgba8unorm`.
bakeCloudVoxel :: Vec3i -> Vec3i -> Int
bakeCloudVoxel coord dims =
  let
    cx = case coord of Vec3i x _ _ -> x
    cy = case coord of Vec3i _ y _ -> y
    cz = case coord of Vec3i _ _ z -> z
    dx = case dims of Vec3i x _ _ -> x
    dy = case dims of Vec3i _ y _ -> y
    dz = case dims of Vec3i _ _ z -> z
    u = (Int.toNumber cx + 0.5) / Int.toNumber dx
    v = (Int.toNumber cy + 0.5) / Int.toNumber dy
    w = (Int.toNumber cz + 0.5) / Int.toNumber dz
    p = vec3 u v w

    -- Multi-octave tileable Perlin-like FBM
    fbm =
      tileValueNoise3 p 4 * 0.52
        + tileValueNoise3 p 8 * 0.28
        + tileValueNoise3 p 16 * 0.14
        + tileValueNoise3 p 32 * 0.06

    -- Multi-octave tileable Worley cauliflower billows
    wLow = tileWorley3 p 4
    wMid = tileWorley3 p 8
    wHi = tileWorley3 p 16

    -- Perlin-Worley primary cumulus shape (R) + detail octaves (G, B, A)
    shape = Math.clampF (Math.mix fbm wLow 0.48 * 1.18 - 0.06) 0.0 1.0
    billow = Math.clampF (wLow * 0.62 + wMid * 0.28 + wHi * 0.10) 0.0 1.0
    detail = Math.clampF (wMid * 0.65 + wHi * 0.35) 0.0 1.0
    wisps = Math.clampF (tileValueNoise3 p 16 * 0.65 + wHi * 0.35) 0.0 1.0
  in
    Math.pack4x8unorm (vec4 shape billow detail wisps)

-- ===========================================================================
-- 2. Shared Sky Mood & Volumetric 3D Cloud Lighting
-- ===========================================================================

sunDirForMood :: SkyMood -> Vec3
sunDirForMood = case _ of
  AzureCumulus _ -> normalize3 (vec3 0.42 0.44 (-0.79))
  GoldenAlps _ -> normalize3 (vec3 0.34 0.19 (-0.92))
  CrimsonSunset _ -> normalize3 (vec3 0.18 0.09 (-0.98))
  StormFront _ -> normalize3 (vec3 (-0.30) 0.28 (-0.91))

moodPalette :: SkyMood -> Number ->
  { skyHorizon :: Vec3
  , skyZenith :: Vec3
  , sunCol :: Vec3
  , cloudBright :: Vec3
  , cloudShadow :: Vec3
  , oceanDeep :: Vec3
  , oceanShallow :: Vec3
  , fogTint :: Vec3
  , lightning :: Number
  }
moodPalette mood time = case mood of
  AzureCumulus _ ->
    { skyHorizon: vec3 0.28 0.56 0.90
    , skyZenith: vec3 0.018 0.11 0.44
    , sunCol: vec3 2.0 1.85 1.55
    , cloudBright: vec3 1.48 1.44 1.38
    , cloudShadow: vec3 0.14 0.24 0.46
    , oceanDeep: vec3 0.008 0.052 0.145
    , oceanShallow: vec3 0.018 0.18 0.30
    , fogTint: vec3 0.34 0.58 0.88
    , lightning: 0.0
    }
  GoldenAlps _ ->
    { skyHorizon: vec3 0.98 0.50 0.20
    , skyZenith: vec3 0.032 0.095 0.30
    , sunCol: vec3 2.55 1.38 0.62
    , cloudBright: vec3 1.65 1.16 0.72
    , cloudShadow: vec3 0.14 0.16 0.34
    , oceanDeep: vec3 0.010 0.032 0.082
    , oceanShallow: vec3 0.055 0.095 0.15
    , fogTint: vec3 0.88 0.52 0.28
    , lightning: 0.0
    }
  CrimsonSunset _ ->
    { skyHorizon: vec3 1.18 0.22 0.07
    , skyZenith: vec3 0.025 0.022 0.12
    , sunCol: vec3 2.85 0.82 0.30
    , cloudBright: vec3 1.75 0.70 0.36
    , cloudShadow: vec3 0.085 0.055 0.18
    , oceanDeep: vec3 0.010 0.014 0.045
    , oceanShallow: vec3 0.065 0.032 0.075
    , fogTint: vec3 0.84 0.26 0.16
    , lightning: 0.0
    }
  StormFront _ ->
    let
      flash = Math.pow (Math.maxF 0.0 (Math.sin (time * 3.7) * Math.sin (time * 9.3 + 1.1))) 14.0
    in
      { skyHorizon: vec3 0.12 0.18 0.26
      , skyZenith: vec3 0.015 0.028 0.062
      , sunCol: vec3 0.42 0.52 0.68
      , cloudBright: vec3 0.65 0.75 0.88
      , cloudShadow: vec3 0.042 0.065 0.115
      , oceanDeep: vec3 0.008 0.020 0.038
      , oceanShallow: vec3 0.018 0.048 0.065
      , fogTint: vec3 0.12 0.18 0.26
      , lightning: flash * 2.8
      }

skyBackdrop :: SkyMood -> Number -> Vec3 -> Vec3
skyBackdrop mood time rd =
  let
    pal = moodPalette mood time
    ry = case rd of Vec3 _ y _ -> y
    upY = Math.maxF 0.0 ry
    sDir = sunDirForMood mood
    sDot = Math.maxF (dot3 rd sDir) 0.0
    grad = mix3 pal.skyHorizon pal.skyZenith (Math.pow upY 0.52)
    haze = scale3 (Math.pow (1.0 - upY) 7.0 * 0.28) pal.fogTint
    sunHalo = scale3 (Math.pow sDot 14.0 * 0.42 + Math.pow sDot 420.0 * 5.2) pal.sunCol
  in
    add3 (add3 grad haze) sunHalo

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

-- | Henyey-Greenstein anisotropic scattering phase function (bright silver linings toward sun).
hgPhase :: Number -> Number -> Number
hgPhase cosTheta g =
  let
    g2 = g * g
    denom = Math.maxF 0.05 (1.0 + g2 - 2.0 * g * cosTheta)
  in
    (1.0 - g2) / (12.56637 * Math.pow denom 1.5)

-- | Evaluate volumetric cumulus cloud density at world position `p` by sampling
-- | the GPU-baked `64x64x64` 3D Perlin-Worley texture (`textureSampleLevel`).
evalCloudDensityAt :: Texture3D -> Sampler -> Vec3 -> Number -> Number -> Number
evalCloudDensityAt vol smp p time coverage =
  let
    px = case p of Vec3 x _ _ -> x
    py = case p of Vec3 _ y _ -> y
    pz = case p of Vec3 _ _ z -> z
    -- Volumetric cloud layer spans altitude y in [130m, 530m]
    h = (py - 130.0) / 400.0
  in
    if h <= 0.0 || h >= 1.0 then
      0.0
    else
      let
        -- Flat cumulus cloud base with distinct towering cauliflower cloud castles
        heightMask = Math.smoothstep 0.0 0.18 h * (1.0 - Math.smoothstep 0.48 1.0 h)
        windX = time * 4.5
        windZ = time * 2.2
        uvwBase = vec3 ((px + windX) * 0.00088) (py * 0.00145) ((pz + windZ) * 0.00088)
        baseSample = sample3D vol smp uvwBase
        shape = case baseSample of Vec4 r _ _ _ -> r
        billow = case baseSample of Vec4 _ g _ _ -> g
        -- Fine billowing edge erosion at higher tiling frequency
        uvwDet = vec3 ((px + windX * 1.4) * 0.0034) (py * 0.0040) ((pz - windZ) * 0.0034)
        detSample = sample3D vol smp uvwDet
        detail = case detSample of Vec4 _ _ b _ -> b
        wisps = case detSample of Vec4 _ _ _ a -> a
        baseField = (shape * 0.62 + billow * 0.38) * heightMask
        threshold = Math.mix 0.62 0.36 coverage
        eroded = baseField - (1.0 - detail) * 0.18 - (1.0 - wisps) * 0.07
        dens = Math.smoothstep threshold (threshold + 0.24) eroded
      in
        dens * 0.088

-- | Directional sun self-shadowing inside the volumetric cloud using 3 stepped 3D texture fetches.
cloudSunLight :: Texture3D -> Sampler -> Vec3 -> Vec3 -> Number -> Number -> Number
cloudSunLight vol smp p sunDir time coverage =
  let
    d1 = evalCloudDensityAt vol smp (add3 p (scale3 24.0 sunDir)) time coverage
    d2 = evalCloudDensityAt vol smp (add3 p (scale3 68.0 sunDir)) time coverage
    d3 = evalCloudDensityAt vol smp (add3 p (scale3 145.0 sunDir)) time coverage
    optDepth = d1 * 26.0 + d2 * 48.0 + d3 * 80.0
    beer = Math.exp (negate (optDepth * 1.25))
    -- Multi-scattering approximation so deep clouds keep soft inner glow
    multiScatter = Math.exp (negate (optDepth * 0.28)) * 0.42
  in
    Math.maxF beer multiScatter

marchClouds
  :: CloudParams
  -> Texture3D
  -> Sampler
  -> Vec3
  -> Vec3
  -> Vec3
  -> Number
  -> Number
  -> Number
  -> Number
  -> Int
  -> Number
  -> { col :: Vec3, trans :: Number }
marchClouds params vol smp ro rd sDir sunBoost dither marchStart stepLen numSteps marchSpan =
  let
    pal = moodPalette params.mood params.time
    slabMin = 130.0
    march :: Int -> Vec3 -> Number -> { col :: Vec3, trans :: Number }
    march i accum trans =
      if i >= numSteps || trans < 0.025 || marchSpan <= 0.1 then
        { col: accum, trans }
      else
        let
          t = marchStart + (Int.toNumber i + dither) * stepLen
          pos = add3 ro (scale3 t rd)
          dens = evalCloudDensityAt vol smp pos params.time params.cloudCoverage
        in
          if dens <= 0.0008 then
            march (i + 1) accum trans
          else
            let
              py = case pos of Vec3 _ y _ -> y
              hNorm = Math.clampF ((py - slabMin) / 400.0) 0.0 1.0
              sunLit = cloudSunLight vol smp pos sDir params.time params.cloudCoverage
              powder = 1.0 - Math.exp (negate (dens * stepLen * 2.2)) * 0.45
              direct = scale3 (sunLit * sunBoost * powder) pal.cloudBright
              ambient = mix3 pal.cloudShadow pal.cloudBright (0.25 + hNorm * 0.55)
              stormGlow = scale3 (pal.lightning * Math.clampF (1.0 - hNorm) 0.2 1.0) (vec3 0.65 0.82 1.25)
              sampleCol = add3 (add3 (scale3 0.72 direct) (scale3 0.42 ambient)) stormGlow
              aerial = Math.clampF (1.0 - Math.exp (negate (t * 0.00055))) 0.0 0.78
              hazedCol = mix3 sampleCol pal.fogTint aerial
              stepTrans = Math.exp (negate (dens * stepLen * 1.15))
              contrib = scale3 (trans * (1.0 - stepTrans)) hazedCol
            in
              march (i + 1) (add3 accum contrib) (trans * stepTrans)
  in
    march 0 (vec3 0.0 0.0 0.0) 1.0

-- | Fullscreen volumetric cloud & sky `@fragment` shader sampling `Texture3D` via `Sampler`.
-- | Supports both Pass 0 (background sky + distant ocean + far clouds) and Pass 1 (near clouds over jet).
shadeClouds :: CloudParams -> Texture3D -> Sampler -> Vec2 -> Vec4
shadeClouds params vol smp uv =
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
    ro = params.cameraPos
    roy = case ro of Vec3 _ y _ -> y
    rdy = case rd of Vec3 _ y _ -> y

    pal = moodPalette params.mood params.time
    sDir = sunDirForMood params.mood
    cosTheta = dot3 rd sDir
    phase = Math.mix (hgPhase cosTheta 0.72) (hgPhase cosTheta (-0.22)) 0.35
    sunBoost = 0.55 + phase * 3.6

    -- Midpoint raymarch offset (48 smooth trilinear steps over 1650m = silky clouds, zero grain/striping)
    dither = 0.5

    -- Analytical intersection with volumetric cloud slab y in [130m, 530m]
    slabMin = 130.0
    slabMax = 530.0
    invRdy = if Math.abs rdy < 0.0008 then 1250.0 else 1.0 / rdy
    tA = (slabMin - roy) * invRdy
    tB = (slabMax - roy) * invRdy
    tSlabLo = Math.minF tA tB
    tSlabHi = Math.maxF tA tB
    insideSlab = roy >= slabMin && roy <= slabMax
    rawStart = if insideSlab then 0.5 else Math.maxF 0.5 tSlabLo
    rawEnd = if Math.abs rdy < 0.0008 then (if insideSlab then 1550.0 else 0.0) else Math.minF 1650.0 tSlabHi

    -- Pass 0 marches behind `splitDist` (background); Pass 1 marches `[0.8, splitDist]` (foreground mist over jet)
    isFg = params.passMode == 1
    marchStart = if isFg then Math.maxF 0.8 rawStart else Math.maxF params.splitDist rawStart
    marchEnd = if isFg then Math.minF params.splitDist rawEnd else rawEnd
    numSteps = if isFg then 12 else 48
    marchSpan = Math.maxF 0.0 (marchEnd - marchStart)
    stepLen = marchSpan / Int.toNumber numSteps

    res = marchClouds params vol smp ro rd sDir sunBoost dither marchStart stepLen numSteps marchSpan
  in
    if isFg then
      -- Premultiplied alpha foreground cloud mist enveloping the jet when flying inside a cloud!
      let
        alpha = Math.clampF (1.0 - res.trans) 0.0 0.96
        fgCol = toneMap res.col
        r = case fgCol of Vec3 x _ _ -> x
        g = case fgCol of Vec3 _ y _ -> y
        b = case fgCol of Vec3 _ _ z -> z
      in
        vec4 (r * alpha) (g * alpha) (b * alpha) alpha
    else
      -- Background pass: atmospheric sky + sunlit distant ocean below y = 0 + volumetric clouds
      let
        skyCol = skyBackdrop params.mood params.time rd
        bgCol =
          if rdy < (-0.006) && roy > 1.0 then
            let
              tOcean = (0.0 - roy) / rdy
              hitP = add3 ro (scale3 tOcean rd)
              hx = case hitP of Vec3 x _ _ -> x
              hz = case hitP of Vec3 _ _ z -> z
              seaFade = Math.clampF (1.0 - tOcean * 0.00055) 0.12 1.0
              w1 = Math.cos (hx * 0.037 + hz * 0.019 + params.time * 1.1)
              w2 = Math.cos (hx * (-0.029) + hz * 0.051 - params.time * 1.4)
              w3 = Math.cos (hx * 0.071 - hz * 0.043 + params.time * 1.8)
              rx = (w1 * 0.45 - w2 * 0.35 + w3 * 0.20) * 0.026 * seaFade
              rz = (w1 * 0.22 + w2 * 0.45 - w3 * 0.25) * 0.026 * seaFade
              wNorm = normalize3 (vec3 rx 1.0 rz)
              wRefl = reflect3 rd wNorm
              fres = 0.04 + 0.96 * Math.pow (1.0 - Math.maxF (dot3 (scale3 (-1.0) rd) wNorm) 0.0) 5.0
              waterBase = mix3 pal.oceanDeep pal.oceanShallow (Math.clampF (1.0 - tOcean * 0.00035) 0.0 1.0)
              spec = scale3 (Math.pow (Math.maxF (dot3 wRefl sDir) 0.0) 120.0 * 1.6) pal.sunCol
              waterLit = add3 (mix3 waterBase (skyBackdrop params.mood params.time wRefl) (fres * 0.72)) spec
              seaFog = Math.clampF (1.0 - Math.exp (negate (tOcean * 0.00042))) 0.0 0.96
            in
              mix3 waterLit pal.fogTint seaFog
          else
            skyCol
        composited = add3 res.col (scale3 res.trans bgCol)
        mapped = toneMap composited
        r = case mapped of Vec3 x _ _ -> x
        g = case mapped of Vec3 _ y _ -> y
        b = case mapped of Vec3 _ _ z -> z
      in
        vec4 r g b 1.0

-- ===========================================================================
-- 3. Instanced 3D Supersonic Jet Squadron (`@vertex` + `@fragment`)
-- ===========================================================================

-- | Instanced `@vertex` shader transforming the player jet (`iid == 0`) and
-- | AI wingmen squadron (`iid > 0`) with animated ailerons, elevators, & afterburner!
vsJet :: JetParams -> Array Aircraft -> Int -> JetVertex -> JetVaryings
vsJet params fleet iid v =
  let
    ac = Buffer.index fleet iid
    lx0 = case v.pos of Vec3 x _ _ -> x
    ly0 = case v.pos of Vec3 _ y _ -> y
    lz0 = case v.pos of Vec3 _ _ z -> z
    nx0 = case v.normal of Vec3 x _ _ -> x
    ny0 = case v.normal of Vec3 _ y _ -> y
    nz0 = case v.normal of Vec3 _ _ z -> z

    -- Animate left/right ailerons (`partId == 2` / `3`) and tail elevators (`partId == 4`)
    deflect =
      if v.partId == 2 then ac.rollInput * 0.42
      else if v.partId == 3 then negate (ac.rollInput * 0.42)
      else if v.partId == 4 then ac.pitchInput * 0.38
      else 0.0
    cd = Math.cos deflect
    sd = Math.sin deflect
    hingeZ = if v.partId == 4 then (-4.1) else (-1.8)
    hasDeflect = v.partId == 2 || v.partId == 3 || v.partId == 4
    dz0 = lz0 - hingeZ
    ly1 = if hasDeflect then ly0 * cd - dz0 * sd else ly0
    lz1 = if hasDeflect then hingeZ + ly0 * sd + dz0 * cd else lz0
    ny1 = if hasDeflect then ny0 * cd - nz0 * sd else ny0
    nz1 = if hasDeflect then ny0 * sd + nz0 * cd else nz0

    -- Animate pulsing afterburner exhaust plume (`partId == 5`) stretching back with boost!
    isFlame = v.partId == 5
    pulse = 1.0 + 0.14 * Math.sin (params.time * 42.0 + Int.toNumber iid * 1.7)
    flameScaleZ = (0.55 + ac.boost * 1.65) * pulse
    flameScaleXY = 0.72 + ac.boost * 0.42
    nozzleZ = -4.65
    lx2 = if isFlame then lx0 * flameScaleXY else lx0
    ly2 = if isFlame then ly1 * flameScaleXY else ly1
    lz2 = if isFlame then nozzleZ + (lz1 - nozzleZ) * flameScaleZ else lz1

    -- Transform local aircraft mesh via orthonormal 6-DOF basis `(right, up, fwd)`
    worldPos = add3 ac.pos (add3 (scale3 lx2 ac.right) (add3 (scale3 ly2 ac.up) (scale3 lz2 ac.fwd)))
    worldN = normalize3 (add3 (scale3 nx0 ac.right) (add3 (scale3 ny1 ac.up) (scale3 nz1 ac.fwd)))
    wx = case worldPos of Vec3 x _ _ -> x
    wy = case worldPos of Vec3 _ y _ -> y
    wz = case worldPos of Vec3 _ _ z -> z
    clipPos = mulMat4Vec4 params.viewProj (vec4 wx wy wz 1.0)
  in
    { clipPos
    , worldPos
    , normal: worldN
    , partId: v.partId
    , livery: ac.livery
    , boost: ac.boost
    }

-- | PBR-inspired aerospace shader: metallic fuselage, golden canopy reflections,
-- | navigation wingtip lights, and incandescent plasma afterburner flame.
fsJet :: JetParams -> JetVaryings -> Vec4
fsJet params v =
  let
    n = normalize3 v.normal
    toCam = sub3 params.cameraPos v.worldPos
    viewDir = normalize3 toCam
    incDir = scale3 (-1.0) viewDir
    sDir = sunDirForMood params.mood
    pal = moodPalette params.mood params.time
    ndotl = Math.maxF (dot3 n sDir) 0.0
    halfV = normalize3 (add3 sDir viewDir)
    ndoth = Math.maxF (dot3 n halfV) 0.0
    ndotv = Math.maxF (dot3 n viewDir) 0.0
    fresnel = 0.05 + 0.95 * Math.pow (1.0 - ndotv) 5.0
    reflDir = reflect3 incDir n
    skyRefl = skyBackdrop params.mood params.time reflDir

    isPlayer = v.livery == 0
    stripeCol = if isPlayer then vec3 0.92 0.14 0.12 else vec3 0.08 0.56 0.95

    mat =
      if v.partId == 1 then
        -- Dark stealth carbon leading edges, intakes & exhaust nozzles
        { base: vec3 0.09 0.11 0.14, specPow: 64.0, specStr: 0.65, reflStr: 0.35, em: vec3 0.0 0.0 0.0 }
      else if v.partId == 2 || v.partId == 3 || v.partId == 4 then
        -- Squadron-painted movable ailerons & tail stabilizers
        { base: stripeCol, specPow: 110.0, specStr: 1.1, reflStr: 0.52, em: vec3 0.0 0.0 0.0 }
      else if v.partId == 5 then
        -- Incandescent fiery-amber to plasma-cyan jet afterburner plume
        let core = mix3 (vec3 2.1 0.42 0.04) (vec3 0.18 0.72 2.4) (Math.clampF v.boost 0.0 1.0)
            em = scale3 (0.85 + v.boost * 0.95) core
        in { base: vec3 0.15 0.08 0.04, specPow: 8.0, specStr: 0.0, reflStr: 0.0, em }
      else if v.partId == 6 then
        -- Gold-tinted fighter bubble canopy with strong Fresnel sky mirror
        { base: vec3 0.12 0.10 0.06, specPow: 240.0, specStr: 2.2, reflStr: 0.92, em: vec3 0.0 0.0 0.0 }
      else if v.partId == 7 then
        -- Left wingtip aviation red navigation strobe
        { base: vec3 0.5 0.04 0.04, specPow: 32.0, specStr: 0.4, reflStr: 0.1, em: vec3 2.8 0.12 0.08 }
      else if v.partId == 8 then
        -- Right wingtip aviation emerald navigation strobe
        { base: vec3 0.04 0.5 0.12, specPow: 32.0, specStr: 0.4, reflStr: 0.1, em: vec3 0.08 2.8 0.35 }
      else
        -- Brushed aerospace pearl-white / silver-grey titanium airframe
        let airframe = if isPlayer then vec3 0.84 0.87 0.91 else vec3 0.62 0.68 0.76
        in { base: airframe, specPow: 128.0, specStr: 1.25, reflStr: 0.62, em: vec3 0.0 0.0 0.0 }

    ny = case n of Vec3 _ y _ -> y
    amb = mix3 pal.cloudShadow pal.cloudBright (0.35 + 0.45 * Math.clampF (ny * 0.5 + 0.5) 0.0 1.0)
    diff = mul3 mat.base (add3 (scale3 ndotl pal.sunCol) (scale3 0.48 amb))
    spec = scale3 (Math.pow ndoth mat.specPow * mat.specStr) pal.sunCol
    refl = scale3 (fresnel * mat.reflStr) skyRefl
    lit = add3 (add3 (add3 diff spec) refl) mat.em
    col = toneMap lit
    r = case col of Vec3 x _ _ -> x
    g = case col of Vec3 _ y _ -> y
    b = case col of Vec3 _ _ z -> z
  in
    vec4 r g b 1.0

-- ===========================================================================
-- 4. PureScript 6-DOF Flight Physics (Rodrigues Basis Rotation, Zero Gimbal Lock)
-- ===========================================================================

rotateAroundAxis :: Vec3 -> Vec3 -> Number -> Vec3
rotateAroundAxis v axis angle =
  let
    c = Math.cos angle
    s = Math.sin angle
    t1 = scale3 c v
    t2 = scale3 s (cross3 axis v)
    t3 = scale3 (dot3 axis v * (1.0 - c)) axis
  in
    add3 (add3 t1 t2) t3

-- | Advance the player's 6-DOF jet state smoothly in PureScript (used identically on CPU & HUD).
stepAircraft :: FlightInput -> Aircraft -> Aircraft
stepAircraft inp ac =
  let
    dt = Math.clampF inp.dt 0.001 0.04
    py = case ac.pos of Vec3 _ y _ -> y
    fy = case ac.fwd of Vec3 _ y _ -> y
    ry = case ac.right of Vec3 _ y _ -> y

    -- Autopilot flies graceful sweeping banked S-turns right through the cloud deck!
    ctl =
      if inp.autopilot > 0.5 then
        let
          targetAlt = 295.0 + Math.sin (inp.time * 0.28) * 95.0
          altErr = Math.clampF ((targetAlt - py) * 0.014) (-0.55) 0.55
          targetRoll = Math.sin (inp.time * 0.22) * 0.52
          rollErr = Math.clampF (targetRoll + ry * 1.45) (-0.8) 0.8
          pitchCmd = Math.clampF ((altErr - fy) * 1.4) (-0.75) 0.75
          boostCmd = if Math.sin (inp.time * 0.35) > 0.45 then 0.85 else 0.2
        in
          { pitch: pitchCmd, roll: rollErr, yaw: 0.0, boost: boostCmd }
      else
        { pitch: inp.pitch, roll: inp.roll, yaw: inp.yaw, boost: inp.boost }

    -- Gentle safety pull-up if diving too close to the ocean surface
    seaGuard = if py < 40.0 && fy < 0.1 then Math.clampF ((40.0 - py) * 0.05) 0.0 1.2 else 0.0
    pitchRate = (ctl.pitch + seaGuard) * 1.38 * dt
    rollRate = ctl.roll * 2.35 * dt
    -- Natural coordinated bank-to-turn yaw (banking right drops right.y < 0 -> negative world-up rotation = turn right)
    bankTurnYaw = ry * 0.72 * dt - ctl.yaw * 0.85 * dt

    -- Apply local pitch around `right`, local roll around `fwd`, and world-up coordinated turn
    fwd1 = normalize3 (rotateAroundAxis ac.fwd ac.right pitchRate)
    right2 = normalize3 (rotateAroundAxis ac.right fwd1 rollRate)

    worldUp = vec3 0.0 1.0 0.0
    fwd3 = normalize3 (rotateAroundAxis fwd1 worldUp bankTurnYaw)
    right3 = normalize3 (rotateAroundAxis right2 worldUp bankTurnYaw)
    up3 = normalize3 (cross3 right3 fwd3)
    rightFinal = normalize3 (cross3 fwd3 up3)

    -- Airspeed responds to afterburner boost & climb/dive gravity energy
    targetSpd = 128.0 + ctl.boost * 115.0 - fy * 32.0
    spd1 = Math.clampF (ac.speed + (targetSpd - ac.speed) * Math.minF 1.0 (dt * 2.4)) 82.0 265.0
    posRaw = add3 ac.pos (scale3 (spd1 * dt) fwd3)
    px1 = case posRaw of Vec3 x _ _ -> x
    py1 = Math.clampF (case posRaw of Vec3 _ y _ -> y) 18.0 820.0
    pz1 = case posRaw of Vec3 _ _ z -> z
  in
    { pos: vec3 px1 py1 pz1
    , fwd: fwd3
    , right: rightFinal
    , up: up3
    , speed: spd1
    , rollInput: ac.rollInput + (ctl.roll - ac.rollInput) * Math.minF 1.0 (dt * 9.0)
    , pitchInput: ac.pitchInput + (ctl.pitch - ac.pitchInput) * Math.minF 1.0 (dt * 9.0)
    , boost: ac.boost + (ctl.boost - ac.boost) * Math.minF 1.0 (dt * 6.0)
    , livery: ac.livery
    }
