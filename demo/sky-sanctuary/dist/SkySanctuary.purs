module SkySanctuary
  ( SanctuaryMood(..)
  , SpiritKind(..)
  , SkyParams
  , IslandParams
  , IslandVertex
  , IslandVaryings
  , Spirit
  , SpiritParams
  , SpiritVertex
  , SpiritVaryings
  , bakeSanctuaryCloud
  , shadeSanctuarySky
  , vsIsland
  , fsIsland
  , stepSpirit
  , vsSpirit
  , fsSpirit
  , module Purwgsl.Texture
  , module Purwgsl.Random
  ) where

import Prelude

import Data.Int as Int
import Purwgsl.Buffer as Buffer
import Purwgsl.Mat (Mat4, mulMat4Vec4)
import Purwgsl.Math as Math
import Purwgsl.Random (hash3i, pcgHash, rand01, randVec3)
import Purwgsl.Texture (Sampler(..), Texture2D(..), Texture3D(..), sample2D, sample3D)
import Purwgsl.Vec
  ( Vec2(..)
  , Vec3(..)
  , Vec3i(..)
  , Vec4(..)
  , add3
  , clamp3
  , cross3
  , dot3
  , length3
  , mix3
  , mul3
  , normalize3
  , pow3
  , reflect3
  , scale3
  , sub3
  , vec3
  , vec3i
  , vec4
  )

-- | Serene sky moods compiled directly to a WGSL `switch (mood.tag)` dispatch.
data SanctuaryMood
  = AzureMorning Number
  | GoldenGrace Number
  | RoseBlossom Number
  | StarlitHeaven Number

-- | Ascending sanctuary spirits sharing one zero-copy `@compute` -> `@vertex` GPU buffer.
data SpiritKind
  = BlossomPetal Number
  | GoldenMote Number
  | WhiteDove Number

-- | Uniforms for painterly Ghibli sky, god-rays & volumetric `Texture3D` cumulus sea.
type SkyParams =
  { invViewProj :: Mat4
  , cameraPos :: Vec3
  , mood :: SanctuaryMood
  , time :: Number
  , splitDist :: Number
  , passMode :: Int
  }

-- | Shared graphics uniforms for the floating garden island, tree, and ascending spirits.
type IslandParams =
  { viewProj :: Mat4
  , cameraPos :: Vec3
  , mood :: SanctuaryMood
  , time :: Number
  }

-- | Sculpted 3D floating sanctuary vertex (`VERTEX_LAYOUT` auto-derived from TAST).
type IslandVertex =
  { pos :: Vec3
  , normal :: Vec3
  , uv :: Vec2
  , tint :: Vec3
  , partId :: Int
  }

type IslandVaryings =
  { clipPos :: Vec4
  , worldPos :: Vec3
  , normal :: Vec3
  , uv :: Vec2
  , tint :: Vec3
  , partId :: Int
  }

-- | Zero-copy `@compute` -> `@vertex` sky spirit particle (petal, golden light mote, or white dove).
type Spirit =
  { pos :: Vec3
  , vel :: Vec3
  , phase :: Number
  , scale :: Number
  , life :: Number
  , maxLife :: Number
  , kind :: SpiritKind
  , seed :: Int
  }

type SpiritParams =
  { dt :: Number
  , time :: Number
  , breeze :: Number
  , releasePulse :: Number
  }

type SpiritVertex =
  { pos :: Vec3
  , normal :: Vec3
  , uv :: Vec2
  }

type SpiritVaryings =
  { clipPos :: Vec4
  , worldPos :: Vec3
  , normal :: Vec3
  , uv :: Vec2
  , kindTag :: Int
  , glow :: Number
  , alpha :: Number
  }

-- ===========================================================================
-- 1. 3D @compute (4x4x4): Bit-Exact PCG32 Tileable Cumulus Volume (`Purwgsl.Random`)
-- ===========================================================================

modPos :: Int -> Int -> Int
modPos a b = a - (a / b) * b

wrapI :: Int -> Int -> Int
wrapI v period = modPos (v + period * 4) period

hashCell1 :: Int -> Int -> Int -> Number
hashCell1 ix iy iz = rand01 (hash3i (vec3i ix iy iz))

hashCell3 :: Int -> Int -> Int -> Vec3
hashCell3 ix iy iz = randVec3 (hash3i (vec3i ix iy iz))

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
    n000 = hashCell1 x0 y0 z0
    n100 = hashCell1 x1 y0 z0
    n010 = hashCell1 x0 y1 z0
    n110 = hashCell1 x1 y1 z0
    n001 = hashCell1 x0 y0 z1
    n101 = hashCell1 x1 y0 z1
    n011 = hashCell1 x0 y1 z1
    n111 = hashCell1 x1 y1 z1
    nx00 = Math.mix n000 n100 ux
    nx10 = Math.mix n010 n110 ux
    nx01 = Math.mix n001 n101 ux
    nx11 = Math.mix n011 n111 ux
    nxy0 = Math.mix nx00 nx10 uy
    nxy1 = Math.mix nx01 nx11 uy
  in
    Math.mix nxy0 nxy1 uz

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
              jitter = hashCell3 cx cy cz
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
-- | 64x64x64 painterly Perlin-Worley cumulus volume via `Purwgsl.Random` + `pack4x8unorm`.
bakeSanctuaryCloud :: Vec3i -> Vec3i -> Int
bakeSanctuaryCloud coord dims =
  let
    cx = case coord of Vec3i x _ _ -> x
    cy = case coord of Vec3i _ y _ -> y
    cz = case coord of Vec3i _ _ z -> z
    dx = case dims of Vec3i x _ _ -> x
    dy = case dims of Vec3i _ y _ -> y
    dz = case dims of Vec3i _ _ z -> z
    p = vec3
      ((Int.toNumber cx + 0.5) / Int.toNumber dx)
      ((Int.toNumber cy + 0.5) / Int.toNumber dy)
      ((Int.toNumber cz + 0.5) / Int.toNumber dz)

    fbm =
      tileValueNoise3 p 4 * 0.54
        + tileValueNoise3 p 8 * 0.28
        + tileValueNoise3 p 16 * 0.13
        + tileValueNoise3 p 32 * 0.05

    wLow = tileWorley3 p 4
    wMid = tileWorley3 p 8
    wHi = tileWorley3 p 16

    shape = Math.clampF (Math.mix fbm wLow 0.52 * 1.18 - 0.05) 0.0 1.0
    billow = Math.clampF (wLow * 0.64 + wMid * 0.26 + wHi * 0.10) 0.0 1.0
    detail = Math.clampF (wMid * 0.65 + wHi * 0.35) 0.0 1.0
    wisps = Math.clampF (tileValueNoise3 p 16 * 0.65 + wHi * 0.35) 0.0 1.0
  in
    Math.pack4x8unorm (vec4 shape billow detail wisps)

-- ===========================================================================
-- 2. Miyazaki / Ghibli Sky Palettes (`switch (mood.tag)`) & Filmic Tone Mapping
-- ===========================================================================

sunDirForMood :: SanctuaryMood -> Vec3
sunDirForMood = case _ of
  AzureMorning _ -> normalize3 (vec3 0.52 0.44 (-0.73))
  GoldenGrace _ -> normalize3 (vec3 0.46 0.24 (-0.85))
  RoseBlossom _ -> normalize3 (vec3 0.36 0.28 (-0.89))
  StarlitHeaven _ -> normalize3 (vec3 0.22 0.52 (-0.82))

moodPalette :: SanctuaryMood ->
  { skyZenith :: Vec3
  , skyMid :: Vec3
  , skyHorizon :: Vec3
  , sunCol :: Vec3
  , cloudBright :: Vec3
  , cloudShadow :: Vec3
  , rayCol :: Vec3
  , foliageSun :: Vec3
  , skyBounce :: Vec3
  , starVis :: Number
  }
moodPalette = case _ of
  -- Iconic Porco Rosso / Laputa summer morning: rich vibrant cerulean zenith, sunlit ivory clouds, periwinkle shadows
  AzureMorning _ ->
    { skyZenith: vec3 0.014 0.145 0.58
    , skyMid: vec3 0.075 0.36 0.82
    , skyHorizon: vec3 0.42 0.74 0.96
    , sunCol: vec3 2.10 1.92 1.56
    , cloudBright: vec3 1.48 1.45 1.38
    , cloudShadow: vec3 0.22 0.38 0.72
    , rayCol: vec3 1.42 1.32 1.05
    , foliageSun: vec3 1.32 1.24 1.04
    , skyBounce: vec3 0.28 0.52 0.88
    , starVis: 0.0
    }
  -- Porco Rosso golden afternoon above the sea of clouds (porco007.jpg): honey-gold clouds & serene azure dome
  GoldenGrace _ ->
    { skyZenith: vec3 0.032 0.135 0.44
    , skyMid: vec3 0.22 0.39 0.68
    , skyHorizon: vec3 1.06 0.56 0.26
    , sunCol: vec3 2.40 1.45 0.68
    , cloudBright: vec3 1.64 1.18 0.76
    , cloudShadow: vec3 0.22 0.22 0.48
    , rayCol: vec3 1.65 1.08 0.54
    , foliageSun: vec3 1.42 1.04 0.68
    , skyBounce: vec3 0.34 0.38 0.68
    , starVis: 0.0
    }
  -- Dreamy sakura pastel dawn: powdery sapphire zenith, warm rose-peach horizon, blush-cream cumulus
  RoseBlossom _ ->
    { skyZenith: vec3 0.045 0.145 0.50
    , skyMid: vec3 0.28 0.40 0.76
    , skyHorizon: vec3 1.02 0.56 0.68
    , sunCol: vec3 2.15 1.48 1.42
    , cloudBright: vec3 1.54 1.28 1.34
    , cloudShadow: vec3 0.28 0.30 0.62
    , rayCol: vec3 1.48 1.12 1.20
    , foliageSun: vec3 1.32 1.08 1.10
    , skyBounce: vec3 0.40 0.42 0.76
    , starVis: 0.12
    }
  -- Serene twilight sanctuary above the clouds: deep velvet indigo sky, twinkling stars, glowing golden river of light
  StarlitHeaven _ ->
    { skyZenith: vec3 0.003 0.008 0.048
    , skyMid: vec3 0.012 0.034 0.135
    , skyHorizon: vec3 0.055 0.105 0.265
    , sunCol: vec3 1.45 1.26 0.92
    , cloudBright: vec3 0.26 0.35 0.56
    , cloudShadow: vec3 0.025 0.042 0.115
    , rayCol: vec3 1.32 1.10 0.62
    , foliageSun: vec3 0.34 0.44 0.70
    , skyBounce: vec3 0.08 0.16 0.38
    , starVis: 1.0
    }

softToneMap :: Vec3 -> Vec3
softToneMap x =
  let
    -- Gentle ACES filmic curve that keeps pastel sky blues and ivory clouds clean & luminous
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

skyBackdrop :: SanctuaryMood -> Number -> Vec3 -> Vec3
skyBackdrop mood time rd =
  let
    pal = moodPalette mood
    rx = case rd of Vec3 x _ _ -> x
    ry = case rd of Vec3 _ y _ -> y
    rz = case rd of Vec3 _ _ z -> z
    upY = Math.maxF 0.0 ry
    sDir = sunDirForMood mood
    sDot = Math.maxF (dot3 rd sDir) 0.0

    -- Three-band Miyazaki sky dome: glowing horizon -> cerulean mid-sky -> rich azure zenith
    lowerSky = mix3 pal.skyHorizon pal.skyMid (Math.smoothstep 0.0 0.30 upY)
    upperSky = mix3 lowerSky pal.skyZenith (Math.smoothstep 0.22 0.88 upY)
    -- Soft luminous glow below horizon for the infinite bright sea of clouds
    belowGlow = mix3 pal.skyHorizon pal.cloudShadow (Math.clampF (negate ry * 2.2) 0.0 1.0)
    baseSky = if ry >= 0.0 then upperSky else mix3 pal.skyHorizon belowGlow 0.55

    -- Radiant soft sun halo + peaceful crepuscular god-rays fanning gently through the sky
    sunHalo = scale3 (Math.pow sDot 10.0 * 0.36 + Math.pow sDot 180.0 * 1.9) pal.sunCol
    rayAng = Math.atan2 (ry - (case sDir of Vec3 _ y _ -> y)) (rx - (case sDir of Vec3 x _ _ -> x))
    shafts =
      (0.5 + 0.5 * Math.sin (rayAng * 6.0 + time * 0.08))
        * (0.55 + 0.45 * Math.cos (rayAng * 11.0 - time * 0.06))
    godRays = scale3 (Math.pow sDot 3.2 * shafts * 0.22 * Math.smoothstep (-0.15) 0.35 ry) pal.rayCol

    -- Deterministic pinpoint twinkling stars in StarlitHeaven (aspect-correct 3D hash via Purwgsl.Random.hash3i!)
    stars =
      if pal.starVis <= 0.01 || ry <= 0.02 then
        vec3 0.0 0.0 0.0
      else
        let
          sx = rx * 95.0
          sy = ry * 95.0
          sz = rz * 95.0
          cell = vec3i (Int.floor sx) (Int.floor sy) (Int.floor sz)
          h = hash3i cell
          prob = rand01 h
          fx = Math.fract sx - 0.5
          fy = Math.fract sy - 0.5
          fz = Math.fract sz - 0.5
          d2 = fx * fx + fy * fy + fz * fz
          twinkle = 0.62 + 0.38 * Math.sin (time * 2.2 + rand01 (h + 17) * 6.28)
          spark = if prob > 0.968 then Math.smoothstep 0.08 0.0 d2 * twinkle * pal.starVis * Math.smoothstep 0.02 0.24 ry else 0.0
        in
          scale3 (spark * 2.4) (vec3 1.0 0.96 0.86)
  in
    add3 (add3 (add3 baseSky sunHalo) godRays) stars

-- ===========================================================================
-- 3. Volumetric Painterly Cumulus Sea (`Texture3D` + `Sampler`)
-- ===========================================================================

hgPhase :: Number -> Number -> Number
hgPhase cosTheta g =
  let
    g2 = g * g
    denom = Math.maxF 0.06 (1.0 + g2 - 2.0 * g * cosTheta)
  in
    (1.0 - g2) / (12.56637 * Math.pow denom 1.5)

-- | Volumetric cloud density shaping a luminous sea of clouds below the island (`y in [-64, -14]`)
-- | and sculpted Laputa/Porco Rosso cumulus castles along the horizon (`r > 56m`, `y in [-24, +24]`),
-- | leaving the upper summer sky crystal-clear azure behind the blossoming sanctuary tree!
evalSanctuaryCloud :: Texture3D -> Sampler -> Vec3 -> Number -> Number
evalSanctuaryCloud vol smp p time =
  let
    px = case p of Vec3 x _ _ -> x
    py = case p of Vec3 _ y _ -> y
    pz = case p of Vec3 _ _ z -> z
  in
    if py < (-68.0) || py > 28.0 then
      0.0
    else
      let
        rHoriz = Math.sqrt (px * px + pz * pz)
        -- 1. Lower infinite sunlit sea of clouds drifting serenely below the floating sanctuary
        hSea = (py - (-64.0)) / 48.0
        seaMask =
          if hSea <= 0.0 || hSea >= 1.0 then 0.0
          else Math.smoothstep 0.0 0.25 hSea * (1.0 - Math.smoothstep 0.52 1.0 hSea)
        -- 2. Distinct towering Miyazaki cumulus castles framing the lower-mid horizon (`y <= +24`)
        hCastle = (py - (-26.0)) / 52.0
        castleY =
          if hCastle <= 0.0 || hCastle >= 1.0 then 0.0
          else Math.smoothstep 0.0 0.22 hCastle * (1.0 - Math.smoothstep 0.45 1.0 hCastle)
        castleRing = Math.smoothstep 54.0 95.0 rHoriz
        -- 3. Delicate misty wisps hugging only the very bottom rock spire beneath the island
        wispMask = Math.smoothstep (-24.0) (-17.0) py * (1.0 - Math.smoothstep (-14.0) (-10.0) py) * (1.0 - Math.smoothstep 10.0 28.0 rHoriz) * 0.26
        heightMask = Math.maxF (Math.maxF (seaMask * 0.88) (castleY * castleRing * 0.95)) wispMask
      in
        if heightMask <= 0.005 then
          0.0
        else
          let
            driftX = time * 1.15
            driftZ = time * 0.55
            uvwBase = vec3 ((px + driftX) * 0.0036) (py * 0.0052) ((pz + driftZ) * 0.0036)
            baseS = sample3D vol smp uvwBase
            shape = case baseS of Vec4 r _ _ _ -> r
            billow = case baseS of Vec4 _ g _ _ -> g
            uvwDet = vec3 ((px + driftX * 1.35) * 0.0135) (py * 0.0145) ((pz - driftZ) * 0.0135)
            detS = sample3D vol smp uvwDet
            detail = case detS of Vec4 _ _ b _ -> b
            wisps = case detS of Vec4 _ _ _ a -> a
            field = (shape * 0.58 + billow * 0.42) * heightMask
            eroded = field - (1.0 - detail) * 0.16 - (1.0 - wisps) * 0.06
            dens = Math.smoothstep 0.40 0.64 eroded
          in
            dens * 0.145

cloudSunSample :: Texture3D -> Sampler -> Vec3 -> Vec3 -> Number -> Number
cloudSunSample vol smp p sDir time =
  let
    d1 = evalSanctuaryCloud vol smp (add3 p (scale3 6.5 sDir)) time
    d2 = evalSanctuaryCloud vol smp (add3 p (scale3 18.0 sDir)) time
    d3 = evalSanctuaryCloud vol smp (add3 p (scale3 38.0 sDir)) time
    opt = d1 * 7.5 + d2 * 14.0 + d3 * 22.0
    beer = Math.exp (negate (opt * 0.95))
    -- Generous multi-scattering keeps cumulus clouds airy, luminous, and painted-bright!
    softScatter = Math.exp (negate (opt * 0.24)) * 0.58
  in
    Math.maxF beer softScatter

marchSanctuaryClouds
  :: SkyParams
  -> Texture3D
  -> Sampler
  -> Vec3
  -> Vec3
  -> Vec3
  -> Number
  -> Number
  -> Number
  -> Int
  -> Number
  -> { col :: Vec3, trans :: Number }
marchSanctuaryClouds params vol smp ro rd sDir sunBoost marchStart stepLen numSteps marchSpan =
  let
    pal = moodPalette params.mood
    march :: Int -> Vec3 -> Number -> { col :: Vec3, trans :: Number }
    march i accum trans =
      if i >= numSteps || trans < 0.03 || marchSpan <= 0.1 then
        { col: accum, trans }
      else
        let
          t = marchStart + (Int.toNumber i + 0.5) * stepLen
          pos = add3 ro (scale3 t rd)
          dens = evalSanctuaryCloud vol smp pos params.time
        in
          if dens <= 0.001 then
            march (i + 1) accum trans
          else
            let
              py = case pos of Vec3 _ y _ -> y
              hNorm = Math.clampF ((py + 58.0) / 100.0) 0.0 1.0
              sunLit = cloudSunSample vol smp pos sDir params.time
              powder = 1.0 - Math.exp (negate (dens * stepLen * 2.0)) * 0.32
              -- Hand-painted Miyazaki sunlit ivory tops + luminous periwinkle-sky undersides
              litCol = mix3 pal.cloudShadow pal.cloudBright (Math.clampF (sunLit * 0.82 + hNorm * 0.32) 0.0 1.0)
              silver = scale3 (sunLit * sunBoost * powder * 0.32) pal.sunCol
              sampleCol = add3 litCol silver
              aerial = Math.clampF (1.0 - Math.exp (negate (t * 0.0022))) 0.0 0.72
              hazedCol = mix3 sampleCol pal.skyHorizon aerial
              stepTrans = Math.exp (negate (dens * stepLen * 1.10))
              contrib = scale3 (trans * (1.0 - stepTrans)) hazedCol
            in
              march (i + 1) (add3 accum contrib) (trans * stepTrans)
  in
    march 0 (vec3 0.0 0.0 0.0) 1.0

-- | Fullscreen volumetric sky & painterly cumulus sea `@fragment` shader (`Texture3D` + `Sampler`).
shadeSanctuarySky :: SkyParams -> Texture3D -> Sampler -> Vec2 -> Vec4
shadeSanctuarySky params vol smp uv =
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
    rd = normalize3 (sub3 (vec3 (fx * invW) (fy * invW) (fz * invW)) params.cameraPos)
    ro = params.cameraPos
    roy = case ro of Vec3 _ y _ -> y
    rdy = case rd of Vec3 _ y _ -> y

    sDir = sunDirForMood params.mood
    cosTheta = dot3 rd sDir
    phase = Math.mix (hgPhase cosTheta 0.68) (hgPhase cosTheta (-0.18)) 0.35
    sunBoost = 0.55 + phase * 3.0

    -- Analytical intersection with volumetric cloud slab y in [-68, +28]
    slabLo = -68.0
    slabHi = 28.0
    invRdy = if Math.abs rdy < 0.001 then 1000.0 else 1.0 / rdy
    tA = (slabLo - roy) * invRdy
    tB = (slabHi - roy) * invRdy
    tMin = Math.minF tA tB
    tMax = Math.maxF tA tB
    inside = roy >= slabLo && roy <= slabHi
    rawStart = if inside then 1.0 else Math.maxF 1.0 tMin
    rawEnd = if Math.abs rdy < 0.001 then (if inside then 360.0 else 0.0) else Math.minF 380.0 tMax

    isFg = params.passMode == 1
    marchStart = if isFg then Math.maxF 1.0 rawStart else Math.maxF params.splitDist rawStart
    marchEnd = if isFg then Math.minF params.splitDist rawEnd else rawEnd
    numSteps = if isFg then 10 else 44
    marchSpan = Math.maxF 0.0 (marchEnd - marchStart)
    stepLen = marchSpan / Int.toNumber numSteps

    res = marchSanctuaryClouds params vol smp ro rd sDir sunBoost marchStart stepLen numSteps marchSpan
  in
    if isFg then
      let
        alpha = Math.clampF (1.0 - res.trans) 0.0 0.72
        mapped = softToneMap res.col
        r = (case mapped of Vec3 x _ _ -> x) * alpha
        g = (case mapped of Vec3 _ y _ -> y) * alpha
        b = (case mapped of Vec3 _ _ z -> z) * alpha
      in
        vec4 r g b alpha
    else
      let
        pal = moodPalette params.mood
        bg = skyBackdrop params.mood params.time rd
        -- Gentle heavenly vertical light pillar rising silently above the sanctuary tree in golden/starlit moods
        -- Project closest point on ray to the vertical sanctuary axis (x = -1.5, z = -1.2)
        rox = case ro of Vec3 x _ _ -> x
        roz = case ro of Vec3 _ _ z -> z
        rdx = case rd of Vec3 x _ _ -> x
        rdz = case rd of Vec3 _ _ z -> z
        hd2 = Math.maxF 0.0001 (rdx * rdx + rdz * rdz)
        tAxis = Math.maxF 0.0 ((((-1.5) - rox) * rdx + ((-1.2) - roz) * rdz) / hd2)
        ax = rox + rdx * tAxis - (-1.5)
        az = roz + rdz * tAxis - (-1.2)
        ay = roy + rdy * tAxis
        axisDist = Math.sqrt (ax * ax + az * az)
        beamStrength = Math.exp (negate (axisDist * axisDist * 0.016)) * Math.smoothstep 6.0 34.0 ay * (0.14 + pal.starVis * 0.34)
        beam = scale3 beamStrength pal.rayCol

        composed = add3 (add3 res.col (scale3 res.trans bg)) (scale3 (0.45 + 0.55 * res.trans) beam)
        col = softToneMap composed
        r = case col of Vec3 x _ _ -> x
        g = case col of Vec3 _ y _ -> y
        b = case col of Vec3 _ _ z -> z
      in
        vec4 r g b 1.0

-- ===========================================================================
-- 4. Floating Sanctuary Island & Blossoming Tree (`@vertex` + `@fragment`)
-- ===========================================================================

vsIsland :: IslandParams -> IslandVertex -> IslandVaryings
vsIsland params v =
  let
    px0 = case v.pos of Vec3 x _ _ -> x
    py0 = case v.pos of Vec3 _ y _ -> y
    pz0 = case v.pos of Vec3 _ _ z -> z

    -- Peaceful buoyant hover of the entire floating island
    bobY = Math.sin (params.time * 0.52) * 0.34

    -- Soft warm sky breeze gently swaying 3D leaves (`partId == 4`) & blossoms/wildflowers (`partId == 7`)
    isFoliage = v.partId == 4 || v.partId == 7
    swayAmp = if isFoliage then Math.clampF ((py0 - 1.5) * 0.018) 0.015 0.22 else 0.0
    swayX = Math.sin (params.time * 1.35 + px0 * 0.42 + py0 * 0.28) * swayAmp
    swayZ = Math.cos (params.time * 1.10 + pz0 * 0.38 - py0 * 0.22) * swayAmp * 0.8
    swayY = Math.sin (params.time * 1.75 + px0 * 0.5 + pz0 * 0.5) * swayAmp * 0.25

    wx = px0 + swayX
    wy = py0 + bobY + swayY
    wz = pz0 + swayZ
    worldPos = vec3 wx wy wz
    clipPos = mulMat4Vec4 params.viewProj (vec4 wx wy wz 1.0)
  in
    { clipPos
    , worldPos
    , normal: v.normal
    , uv: v.uv
    , tint: v.tint
    , partId: v.partId
    }

-- | Painterly Studio Ghibli island shader with CC0 PBR albedo atlas (`Texture2D` + `Sampler`):
-- | photogrammetry bark, 3D backlit botanical leaves, mossy boulders, wooden bench & lantern,
-- | pearlescent sakura blossoms, rippling sky-mirror pond, and warm candle/crystal glow.
fsIsland :: IslandParams -> Texture2D -> Sampler -> IslandVaryings -> Vec4
fsIsland params atlas smp v =
  let
    pal = moodPalette params.mood
    sDir = sunDirForMood params.mood
    viewDir = normalize3 (sub3 params.cameraPos v.worldPos)
    wpX = case v.worldPos of Vec3 x _ _ -> x
    wpY = case v.worldPos of Vec3 _ y _ -> y
    wpZ = case v.worldPos of Vec3 _ _ z -> z

    -- Sample CC0 PBR albedo atlas and decode sRGB -> linear for crisp filmic contrast
    texS = sample2D atlas smp v.uv
    tr = case texS of Vec4 xr _ _ _ -> xr
    tg = case texS of Vec4 _ xg _ _ -> xg
    tb = case texS of Vec4 _ _ xb _ -> xb
    texLin = pow3 (clamp3 (vec3 tr tg tb) (vec3 0.0 0.0 0.0) (vec3 1.0 1.0 1.0)) (vec3 2.2 2.2 2.2)

    -- Subtle warm candlelight pool radiating from the wooden garden lantern beside the bench!
    lanPos = vec3 3.55 (2.45 + Math.sin (params.time * 0.52) * 0.34) 7.15
    toLan = sub3 lanPos v.worldPos
    lanDist2 = dot3 toLan toLan
    lanFlicker = 0.90 + 0.10 * Math.sin (params.time * 5.3) * Math.cos (params.time * 3.1)
    lanStrength = (0.38 + pal.starVis * 1.15) * lanFlicker / (1.0 + lanDist2 * 0.16)
    lanLight = scale3 lanStrength (vec3 1.45 0.78 0.24)

    -- Gentle concentric ripples on the tranquil sky-mirror garden pond (`partId == 5`)
    rawN = normalize3 v.normal
    twoSidedN = if dot3 rawN viewDir < 0.0 then scale3 (-1.0) rawN else rawN
    n = case v.partId of
      5 ->
        let
          rx = wpX - 4.6
          rz = wpZ - 3.6
          rDist = Math.sqrt (rx * rx + rz * rz)
          rip = Math.cos (rDist * 4.5 - params.time * 1.8) * 0.035 + Math.sin (wpX * 2.3 + params.time * 1.2) * 0.015
        in
          normalize3 (vec3 (rip * 0.9) 1.0 (rip * 0.7))
      4 -> twoSidedN
      7 -> twoSidedN
      _ -> rawN

    ny = case n of Vec3 _ y _ -> y
    ndotl = dot3 n sDir
    ndotv = Math.maxF (dot3 n viewDir) 0.0
    fresnel = Math.pow (1.0 - ndotv) 3.5

    lit = case v.partId of
      5 ->
        -- Tranquil sky-mirror garden pond reflecting the sky dome, warm sunlight & lantern sparkle
        let
          reflDir = reflect3 (scale3 (-1.0) viewDir) n
          skyRefl = skyBackdrop params.mood params.time reflDir
          halfV = normalize3 (add3 sDir viewDir)
          spec = scale3 (Math.pow (Math.maxF (dot3 n halfV) 0.0) 140.0 * 1.4) pal.sunCol
          waterBase = mul3 v.tint (add3 (scale3 0.55 pal.foliageSun) (scale3 0.45 pal.skyBounce))
        in
          add3 (add3 (mix3 waterBase skyRefl (0.45 + 0.48 * fresnel)) spec) (scale3 0.25 lanLight)
      6 ->
        -- Warm glowing lantern candle glass & cerulean Laputa levitation crystal
        let
          pulse = 0.88 + 0.16 * Math.sin (params.time * 2.6 + wpX)
          nightBoost = 0.92 + pal.starVis * 0.58
          glow = scale3 (pulse * nightBoost * (1.10 + fresnel * 0.95)) v.tint
        in
          add3 glow (scale3 0.14 pal.skyBounce)
      4 ->
        -- Real 3D botanical leaves (`island_tree_02`): textured albedo + warm sun translucency & sky bounce
        let
          leafAlbedo = mul3 texLin v.tint
          sunStep = Math.smoothstep (-0.30) 0.78 ndotl
          backlit = Math.pow (Math.maxF (dot3 viewDir (scale3 (-1.0) sDir)) 0.0) 2.5
          hemi = mix3 pal.cloudShadow pal.skyBounce (Math.clampF (ny * 0.5 + 0.5) 0.0 1.0)
          direct = scale3 (sunStep * 1.35 + 0.22) pal.foliageSun
          ambient = scale3 0.52 hemi
          translucency = scale3 (backlit * 0.62) pal.sunCol
          rim = scale3 (fresnel * (0.20 + 0.22 * Math.maxF 0.0 ndotl)) pal.cloudBright
        in
          add3 (mul3 leafAlbedo (add3 (add3 (add3 direct ambient) translucency) (scale3 0.45 lanLight))) rim
      7 ->
        -- Delicate 3D sakura blossom sprigs & meadow wildflowers (pure pearlescent petals)
        let
          petalLin = pow3 (clamp3 v.tint (vec3 0.0 0.0 0.0) (vec3 1.5 1.5 1.5)) (vec3 1.8 1.8 1.8)
          sunStep = Math.smoothstep (-0.25) 0.74 ndotl
          backlit = Math.pow (Math.maxF (dot3 viewDir (scale3 (-1.0) sDir)) 0.0) 2.6
          hemi = mix3 pal.cloudShadow pal.skyBounce (Math.clampF (ny * 0.5 + 0.5) 0.0 1.0)
          direct = scale3 (sunStep * 1.15 + 0.18) pal.foliageSun
          ambient = scale3 0.46 hemi
          translucency = scale3 (backlit * 0.48) pal.sunCol
          rim = scale3 (fresnel * 0.22) pal.cloudBright
        in
          add3 (mul3 petalLin (add3 (add3 (add3 direct ambient) translucency) (scale3 0.6 lanLight))) rim
      8 ->
        -- Weathered pale Laputa limestone garden archway, plinth & stepping stones (desaturated stone grain)
        let
          luma = dot3 texLin (vec3 0.30 0.58 0.12)
          stoneTex = mix3 (vec3 luma luma luma) texLin 0.22
          stoneGrain = add3 (scale3 0.72 stoneTex) (vec3 0.24 0.23 0.20)
          albedo = mul3 stoneGrain v.tint
          sunStep = Math.smoothstep (-0.18) 0.80 ndotl
          hemi = mix3 pal.cloudShadow pal.skyBounce (Math.clampF (ny * 0.5 + 0.5) 0.0 1.0)
          direct = scale3 (sunStep * 1.15 + 0.14) pal.foliageSun
          ambient = scale3 0.44 hemi
          rim = scale3 (fresnel * 0.14 * Math.maxF 0.0 (ny * 0.5 + 0.5)) pal.cloudBright
        in
          add3 (mul3 albedo (add3 (add3 direct ambient) lanLight)) rim
      _ ->
        -- Textured photogrammetry cliff/boulders (0), meadow grass (1), bench/lantern (2), bark/branches (3)
        let
          albedo = mul3 texLin v.tint
          sunStep = Math.smoothstep (-0.18) 0.80 ndotl
          hemi = mix3 pal.cloudShadow pal.skyBounce (Math.clampF (ny * 0.5 + 0.5) 0.0 1.0)
          cliffAo = case v.partId of
            0 -> Math.smoothstep (-18.5) 1.5 wpY * 0.52 + 0.48
            _ -> 1.0
          direct = scale3 (sunStep * 1.28 + 0.14) pal.foliageSun
          ambient = scale3 (0.48 * cliffAo) hemi
          rim = scale3 (fresnel * 0.14 * Math.maxF 0.0 (ny * 0.5 + 0.5)) pal.cloudBright
        in
          add3 (mul3 albedo (add3 (add3 direct ambient) lanLight)) rim

    -- Subtle warm aerial integration (keeps island crisp & vibrant in foreground)
    camDist = length3 (sub3 v.worldPos params.cameraPos)
    haze = Math.clampF (1.0 - Math.exp (negate (Math.maxF 0.0 (camDist - 42.0) * 0.0035))) 0.0 0.18
    finalHdr = mix3 lit pal.skyHorizon haze
    col = softToneMap finalHdr
    r = case col of Vec3 x _ _ -> x
    g = case col of Vec3 _ y _ -> y
    b = case col of Vec3 _ _ z -> z
  in
    vec4 r g b 1.0

-- ===========================================================================
-- 5. Zero-Copy `@compute` -> `@vertex` Rising Petals, Golden Motes & White Doves
--    Uses `Purwgsl.Random` (PCG32) + WGSL `switch (kind.tag)`!
-- ===========================================================================

-- | Advance each sky spirit deterministically on GPU `@compute` (and identically on CPU JS).
stepSpirit :: SpiritParams -> Spirit -> Spirit
stepSpirit params sp =
  let
    dt = Math.clampF params.dt 0.001 0.04
    px = case sp.pos of Vec3 x _ _ -> x
    py = case sp.pos of Vec3 _ y _ -> y
    pz = case sp.pos of Vec3 _ _ z -> z
    nextLife = sp.life + dt
    nextSeed = pcgHash (sp.seed + 17)
  in
    case sp.kind of
      BlossomPetal _ ->
        -- Delicate sakura-white petals drifting from the blossoming canopy up into the sky!
        if nextLife >= sp.maxLife || py > 46.0 then
          let
            r0 = rand01 nextSeed
            r1 = rand01 (nextSeed + 101)
            r2 = rand01 (nextSeed + 211)
            ang = r0 * 6.2831853
            rad = 2.0 + Math.sqrt r1 * 10.5
            nx = (-1.5) + Math.cos ang * rad
            ny = 9.8 + r2 * 6.2
            nz = (-1.2) + Math.sin ang * rad
          in
            sp
              { pos = vec3 nx ny nz
              , vel = vec3 (Math.cos (ang + 1.2) * 0.8) (1.2 + r1 * 0.9) (Math.sin (ang + 1.2) * 0.8)
              , life = 0.0
              , seed = nextSeed
              }
        else
          let
            swirlAng = params.time * 0.55 + sp.phase + py * 0.09
            lift = 1.45 + params.breeze * 0.75 + params.releasePulse * 3.8 + 0.35 * Math.sin (params.time * 1.6 + sp.phase)
            vx = Math.cos swirlAng * (1.35 + params.breeze * 0.9)
            vz = Math.sin swirlAng * (1.35 + params.breeze * 0.9)
            nPos = add3 sp.pos (scale3 dt (vec3 vx lift vz))
          in
            sp { pos = nPos, vel = vec3 vx lift vz, life = nextLife }

      GoldenMote _ ->
        -- Luminous golden light motes ascending in a gentle heavenward spiral ribbon from the tree!
        if nextLife >= sp.maxLife || py > 58.0 then
          let
            r0 = rand01 nextSeed
            r1 = rand01 (nextSeed + 307)
            r2 = rand01 (nextSeed + 419)
            ang = r0 * 6.2831853
            rad = 1.4 + Math.sqrt r1 * 9.5
            nx = (-1.4) + Math.cos ang * rad
            ny = 2.4 + r2 * 11.5
            nz = (-1.0) + Math.sin ang * rad
          in
            sp
              { pos = vec3 nx ny nz
              , vel = vec3 0.0 (1.8 + r2 * 1.4) 0.0
              , life = 0.0
              , seed = nextSeed
              }
        else
          let
            -- Gently narrow into a serene ascending ribbon of light as motes rise higher into the sky
            dx = px - (-1.4)
            dz = pz - (-1.0)
            rad = Math.maxF 0.4 (Math.sqrt (dx * dx + dz * dz))
            tangX = negate (dz / rad)
            tangZ = dx / rad
            pullIn = Math.clampF ((py - 12.0) * 0.015) 0.0 0.45
            vx = tangX * 1.65 - (dx / rad) * pullIn + Math.sin (params.time * 0.9 + sp.phase) * 0.35
            vz = tangZ * 1.65 - (dz / rad) * pullIn + Math.cos (params.time * 0.8 + sp.phase) * 0.35
            vy = 2.05 + params.releasePulse * 4.5 + 0.45 * Math.sin (params.time * 1.3 + sp.phase)
            nPos = add3 sp.pos (scale3 dt (vec3 vx vy vz))
          in
            sp { pos = nPos, vel = vec3 vx vy vz, life = nextLife }

      WhiteDove _ ->
        -- Graceful white doves soaring peacefully high in the sky around the sanctuary tree & clouds
        let
          orbitSpeed = 0.18 + 0.04 * Math.sin sp.phase
          ang = sp.phase + params.time * orbitSpeed
          orbitR = 20.0 + 7.5 * Math.sin (sp.phase * 2.3) + 2.2 * Math.sin (params.time * 0.30 + sp.phase)
          alt = 19.5 + 6.0 * Math.cos (sp.phase * 1.7) + 2.2 * Math.sin (params.time * 0.40 + sp.phase * 1.3)
          nx = (-1.2) + Math.cos ang * orbitR
          nz = (-1.0) + Math.sin ang * orbitR
          ny = alt
          -- Analytical tangent velocity so dove body aligns smoothly with flight path
          vx = negate (Math.sin ang) * orbitR * orbitSpeed
          vz = Math.cos ang * orbitR * orbitSpeed
          vy = 2.2 * 0.40 * Math.cos (params.time * 0.40 + sp.phase * 1.3)
        in
          sp
            { pos = vec3 nx ny nz
            , vel = vec3 vx vy vz
            , life = nextLife
            }

-- | Zero-copy instanced `@vertex` shader reading the GPU `@compute` `Spirit` buffer directly.
vsSpirit :: IslandParams -> Array Spirit -> Int -> SpiritVertex -> SpiritVaryings
vsSpirit params spirits iid v =
  let
    sp = Buffer.index spirits iid
    lx = case v.pos of Vec3 x _ _ -> x
    ly = case v.pos of Vec3 _ y _ -> y
    lz = case v.pos of Vec3 _ _ z -> z
    lifeFrac = Math.clampF (sp.life / Math.maxF 0.1 sp.maxLife) 0.0 1.0
    fade = Math.smoothstep 0.0 0.12 lifeFrac * (1.0 - Math.smoothstep 0.80 1.0 lifeFrac)

    out = case sp.kind of
      BlossomPetal _ ->
        let
          tSpin = params.time * 2.1 + sp.phase
          tTilt = params.time * 1.6 + sp.phase * 1.7
          sc = sp.scale * 0.17
          -- Softly curved fluttering sakura petal tumbling in 3D
          px = lx * sc * 0.62
          py = (ly + lx * lx * 0.18) * sc
          pz = lz * sc * 0.88
          cs = Math.cos tSpin
          ss = Math.sin tSpin
          ct = Math.cos tTilt
          st = Math.sin tTilt
          rx1 = px * cs - pz * ss
          rz1 = px * ss + pz * cs
          ry2 = py * ct - rz1 * st
          rz2 = py * st + rz1 * ct
          wPos = add3 sp.pos (vec3 rx1 ry2 rz2)
          wNorm = normalize3 (vec3 (ss * st) ct (cs * st))
        in
          { wPos, wNorm, tag: 0, glow: 0.35, alpha: fade * 0.92 }

      GoldenMote _ ->
        -- Camera-facing glowing stardust / warm golden sky lantern rising heavenward
        let
          toCam = normalize3 (sub3 params.cameraPos sp.pos)
          camRight = normalize3 (cross3 (vec3 0.0 1.0 0.0) toCam)
          camUp = normalize3 (cross3 toCam camRight)
          shimmer = 0.80 + 0.30 * Math.sin (params.time * 3.2 + sp.phase * 2.5)
          sc = sp.scale * 0.24 * shimmer
          wPos = add3 sp.pos (add3 (scale3 (lx * sc * 0.80) camRight) (scale3 (lz * sc * 0.98) camUp))
        in
          { wPos, wNorm: toCam, tag: 1, glow: shimmer * 1.65, alpha: fade * 0.96 }

      WhiteDove _ ->
        -- Sculpted white dove oriented along its gliding trajectory with gentle rhythmic wingbeats!
        let
          fwd = normalize3 sp.vel
          right0 = normalize3 (cross3 fwd (vec3 0.0 1.0 0.0))
          up0 = normalize3 (cross3 right0 fwd)
          bank = 0.24
          cb = Math.cos bank
          sb = Math.sin bank
          right = add3 (scale3 cb right0) (scale3 sb up0)
          up = sub3 (scale3 cb up0) (scale3 sb right0)
          glideCycle = Math.sin (params.time * 0.75 + sp.phase)
          flapAmp = if glideCycle > (-0.15) then 0.52 else 0.12
          wingBeat = Math.sin (params.time * 6.8 + sp.phase * 3.0) * flapAmp
          wingLift = Math.abs lx * wingBeat + Math.abs lx * 0.14
          sc = sp.scale * 0.62
          wPos = add3 sp.pos
            ( add3 (scale3 (lx * sc) right)
                (add3 (scale3 ((ly + wingLift) * sc) up) (scale3 (lz * sc) fwd))
            )
          wNorm = normalize3 (add3 (scale3 (negate (Math.sign lx) * wingBeat * 0.4) right) up)
        in
          { wPos, wNorm, tag: 2, glow: 0.2, alpha: 1.0 }

    wx = case out.wPos of Vec3 x _ _ -> x
    wy = case out.wPos of Vec3 _ y _ -> y
    wz = case out.wPos of Vec3 _ _ z -> z
    clipPos = mulMat4Vec4 params.viewProj (vec4 wx wy wz 1.0)
  in
    { clipPos
    , worldPos: out.wPos
    , normal: out.wNorm
    , uv: v.uv
    , kindTag: out.tag
    , glow: out.glow
    , alpha: out.alpha
    }

fsSpirit :: IslandParams -> SpiritVaryings -> Vec4
fsSpirit params v =
  let
    pal = moodPalette params.mood
    sDir = sunDirForMood params.mood
    n = normalize3 v.normal
    ndotl = Math.abs (dot3 n sDir) * 0.65 + 0.35
    u = case v.uv of Vec2 x _ -> x
    vv = case v.uv of Vec2 _ y -> y

    res =
      if v.kindTag == 1 then
        -- Warm radiant golden stardust / floating light mote (premultiplied soft glow)
        let
          dx = (u - 0.5) * 2.0
          dy = (vv - 0.5) * 2.0
          r2 = dx * dx + dy * dy
          halo = Math.exp (negate (r2 * 4.5))
          core = Math.exp (negate (r2 * 16.0))
          goldCol = add3 (scale3 (halo * 1.45 * v.glow) (vec3 1.0 0.84 0.42)) (scale3 (core * 2.4 * v.glow) (vec3 1.0 0.98 0.88))
        in
          { col: goldCol, alpha: Math.clampF (halo * v.alpha) 0.0 1.0 }
      else if v.kindTag == 2 then
        -- Pure luminous white dove feathers bathed in sunlight and sky bounce
        let
          featherLit = add3 (scale3 (ndotl * 1.15) pal.cloudBright) (scale3 0.32 pal.skyBounce)
        in
          { col: featherLit, alpha: 1.0 }
      else
        -- Delicate rounded pearlescent blush-pink sakura blossom petal (soft oval alpha mask)
        let
          dx = (u - 0.5) * 2.2
          dy = (vv - 0.5) * 1.85
          r2 = dx * dx + dy * dy
          petalMask = Math.smoothstep 0.92 0.22 r2
          petalBase = mix3 (vec3 1.0 0.72 0.82) (vec3 1.0 0.95 0.96) vv
          petalLit = mul3 petalBase (add3 (scale3 (ndotl * 1.15) pal.foliageSun) (scale3 0.42 pal.cloudBright))
        in
          { col: petalLit, alpha: v.alpha * petalMask }

    mapped = softToneMap res.col
    r = case mapped of Vec3 x _ _ -> x
    g = case mapped of Vec3 _ y _ -> y
    b = case mapped of Vec3 _ _ z -> z
  in
    vec4 r g b res.alpha
