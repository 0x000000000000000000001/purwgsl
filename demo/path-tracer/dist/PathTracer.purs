module PathTracer
  ( Material(..)
  , ScenePreset(..)
  , TraceParams
  , PresentParams
  , Ray
  , Hit
  , tracePixel
  , presentPathTrace
  ) where

import Prelude

import Data.Int as Int
import Data.Maybe (Maybe(..))
import Purwgsl.Buffer (index)
import Purwgsl.Hof (foldRange, foldRangeWhile, iterateN, sampleHemisphere)
import Purwgsl.Math (abs, clampF, cos, floor, maxF, minF, sin, sqrt)
import Purwgsl.Random (imul, rand01)
import Purwgsl.Vec (Vec2, Vec2i(..), Vec3, Vec4, add3, cross3, dot3, max3, min3, mix3, mul3, neg3, normalize3, pow3, reflect3, scale3, sub3, vec2X, vec2Y, vec3, vec3X, vec3Y, vec3Z, vec4, vec4W, vec4X, vec4Y, vec4Z)

-- | Physically-based material ADT lowered to WGSL `switch (mat.tag)`.
data Material
  = Lambertian Vec3
  | Metal Vec3 Number
  | Dielectric Number Vec3
  | Emissive Vec3

-- | Switchable lighting & showcase scene presets.
data ScenePreset
  = ClassicCornell
  | PrismGallery
  | TwilightLantern

type TraceParams =
  { camPos :: Vec3
  , camTarget :: Vec3
  , fovScale :: Number
  , frameIndex :: Int
  , maxBounces :: Int
  , spp :: Int
  , glassIor :: Number
  , metalRoughness :: Number
  , lightPower :: Number
  , preset :: ScenePreset
  }

type PresentParams =
  { width :: Int
  , height :: Int
  , exposure :: Number
  , splitPos :: Number
  }

type Ray =
  { origin :: Vec3
  , dir :: Vec3
  }

type Hit =
  { t :: Number
  , pos :: Vec3
  , normal :: Vec3
  , frontFace :: Boolean
  , mat :: Material
  , isCeilingLight :: Boolean
  }

type PathState =
  { ray :: Ray
  , throughput :: Vec3
  , radiance :: Vec3
  , rng :: Int
  , active :: Boolean
  , specularBounce :: Boolean
  }

-- | User-defined Higher-Order Function: probes `n` geometric primitives using
-- | `probe i`, tracks the closest `Maybe Hit`, and passes the result to a
-- | continuation `onHit` or `onMiss`. Fully defunctionalized and inlined at
-- | compile time with zero closures in WGSL.
withClosestHit :: forall a. Int -> (Int -> Maybe Hit) -> (Hit -> a) -> a -> a
withClosestHit count probe onHit onMiss =
  let
    best = foldRange 0 count Nothing (\i acc -> pickCloser acc (probe i))
  in
    case best of
      Just h -> onHit h
      Nothing -> onMiss

pickCloser :: Maybe Hit -> Maybe Hit -> Maybe Hit
pickCloser current cand = case cand of
  Nothing -> current
  Just hNew -> case current of
    Nothing -> Just hNew
    Just hOld -> if hNew.t < hOld.t then Just hNew else Just hOld

-- | Advance deterministic PCG32 stream state.
nextRng :: Int -> Int
nextRng s = imul s 747796405 + 1013904223

-- | Exact ray-sphere intersection with front/back face tracking for glass refraction.
hitSphere :: Vec3 -> Number -> Material -> Ray -> Number -> Maybe Hit
hitSphere center radius mat ray maxT =
  let
    oc = sub3 ray.origin center
    b = dot3 oc ray.dir
    c = dot3 oc oc - radius * radius
    disc = b * b - c
  in
    if disc < 0.0 then Nothing
    else
      let
        sq = sqrt disc
        t0 = -b - sq
        t1 = -b + sq
        t = if t0 > 0.0012 && t0 < maxT then t0
            else if t1 > 0.0012 && t1 < maxT then t1
            else -1.0
      in
        if t < 0.0 then Nothing
        else
          let
            pos = add3 ray.origin (scale3 t ray.dir)
            outward = scale3 (1.0 / radius) (sub3 pos center)
            front = dot3 ray.dir outward < 0.0
            n = if front then outward else neg3 outward
          in
            Just { t, pos, normal: n, frontFace: front, mat, isCeilingLight: false }

-- | Axis-aligned plane quad intersection for the Cornell Box walls and ceiling light.
hitWallX :: Number -> Number -> Number -> Number -> Number -> Number -> Material -> Ray -> Maybe Hit
hitWallX xPlane nx y0 y1 z0 z1 mat ray =
  let
    dx = vec3X ray.dir
  in
    if abs dx < 0.00001 then Nothing
    else
      let
        t = (xPlane - vec3X ray.origin) / dx
      in
        if t <= 0.0012 then Nothing
        else
          let
            pos = add3 ray.origin (scale3 t ray.dir)
            py = vec3Y pos
            pz = vec3Z pos
          in
            if py >= y0 && py <= y1 && pz >= z0 && pz <= z1 then
              let
                outN = vec3 nx 0.0 0.0
                front = dot3 ray.dir outN < 0.0
                n = if front then outN else neg3 outN
              in
                Just { t, pos, normal: n, frontFace: front, mat, isCeilingLight: false }
            else Nothing

hitWallY :: Number -> Number -> Number -> Number -> Number -> Number -> Boolean -> Material -> Ray -> Maybe Hit
hitWallY yPlane ny x0 x1 z0 z1 isLight mat ray =
  let
    dy = vec3Y ray.dir
  in
    if abs dy < 0.00001 then Nothing
    else
      let
        t = (yPlane - vec3Y ray.origin) / dy
      in
        if t <= 0.0012 then Nothing
        else
          let
            pos = add3 ray.origin (scale3 t ray.dir)
            px = vec3X pos
            pz = vec3Z pos
          in
            if px >= x0 && px <= x1 && pz >= z0 && pz <= z1 then
              let
                outN = vec3 0.0 ny 0.0
                front = dot3 ray.dir outN < 0.0
                n = if front then outN else neg3 outN
              in
                Just { t, pos, normal: n, frontFace: front, mat, isCeilingLight: isLight }
            else Nothing

hitWallZ :: Number -> Number -> Number -> Number -> Number -> Number -> Material -> Ray -> Maybe Hit
hitWallZ zPlane nz x0 x1 y0 y1 mat ray =
  let
    dz = vec3Z ray.dir
  in
    if abs dz < 0.00001 then Nothing
    else
      let
        t = (zPlane - vec3Z ray.origin) / dz
      in
        if t <= 0.0012 then Nothing
        else
          let
            pos = add3 ray.origin (scale3 t ray.dir)
            px = vec3X pos
            py = vec3Y pos
          in
            if px >= x0 && px <= x1 && py >= y0 && py <= y1 then
              let
                outN = vec3 0.0 0.0 nz
                front = dot3 ray.dir outN < 0.0
                n = if front then outN else neg3 outN
              in
                Just { t, pos, normal: n, frontFace: front, mat, isCeilingLight: false }
            else Nothing

-- | Subtle architectural tile checker for the Cornell Box floor.
floorColorAt :: ScenePreset -> Vec3 -> Vec3
floorColorAt preset p =
  let
    cx = floor ((vec3X p + 4.0) * 2.0)
    cz = floor ((vec3Z p + 4.0) * 2.0)
    parity = abs (cx + cz - 2.0 * floor ((cx + cz) * 0.5))
    isAlt = parity > 0.5
  in
    case preset of
      ClassicCornell ->
        if isAlt then vec3 0.74 0.72 0.69 else vec3 0.62 0.60 0.58
      PrismGallery ->
        if isAlt then vec3 0.24 0.26 0.32 else vec3 0.16 0.18 0.23
      TwilightLantern ->
        if isAlt then vec3 0.36 0.32 0.30 else vec3 0.24 0.22 0.22

ceilingLightRadiance :: TraceParams -> Vec3
ceilingLightRadiance params =
  let
    pwr = params.lightPower
  in
    case params.preset of
      ClassicCornell -> scale3 pwr (vec3 12.5 11.4 9.6)
      PrismGallery -> scale3 pwr (vec3 10.5 11.8 14.0)
      TwilightLantern -> scale3 pwr (vec3 4.8 5.2 7.2)

-- | Probe geometric primitive `idx` in `[0, 10)`.
-- | 0..5: Cornell Box walls & ceiling area light, 6..10: 5 physically-based hero spheres.
probePrimitive :: TraceParams -> Ray -> Int -> Maybe Hit
probePrimitive params ray idx =
  let
    leftColor = case params.preset of
      ClassicCornell -> vec3 0.78 0.13 0.11
      PrismGallery -> vec3 0.14 0.42 0.82
      TwilightLantern -> vec3 0.62 0.18 0.36
    rightColor = case params.preset of
      ClassicCornell -> vec3 0.12 0.64 0.30
      PrismGallery -> vec3 0.85 0.32 0.52
      TwilightLantern -> vec3 0.14 0.52 0.58
    backColor = case params.preset of
      ClassicCornell -> vec3 0.76 0.75 0.74
      PrismGallery -> vec3 0.28 0.30 0.36
      TwilightLantern -> vec3 0.26 0.27 0.35
    orbEmission = case params.preset of
      ClassicCornell -> scale3 params.lightPower (vec3 7.5 4.2 1.4)
      PrismGallery -> scale3 params.lightPower (vec3 2.6 8.5 9.8)
      TwilightLantern -> scale3 params.lightPower (vec3 14.5 7.4 2.2)
  in
    if idx == 0 then
      -- Floor (y = 0) with tile pattern
      case hitWallY 0.0 1.0 (-1.5) 1.5 (-1.5) 1.5 false (Lambertian (vec3 0.7 0.7 0.7)) ray of
        Nothing -> Nothing
        Just h -> Just (h { mat = Lambertian (floorColorAt params.preset h.pos) })
    else if idx == 1 then
      -- Ceiling (y = 2.6) with embedded area light rectangle
      case hitWallY 2.6 (-1.0) (-1.5) 1.5 (-1.5) 1.5 false (Lambertian backColor) ray of
        Nothing -> Nothing
        Just h ->
          let
            px = vec3X h.pos
            pz = vec3Z h.pos
            inLamp = px >= -0.62 && px <= 0.62 && pz >= -0.52 && pz <= 0.52
          in
            if inLamp then
              Just (h { mat = Emissive (ceilingLightRadiance params), isCeilingLight = true })
            else
              Just h
    else if idx == 2 then
      -- Left wall (x = -1.5)
      hitWallX (-1.5) 1.0 0.0 2.6 (-1.5) 1.5 (Lambertian leftColor) ray
    else if idx == 3 then
      -- Right wall (x = +1.5)
      hitWallX 1.5 (-1.0) 0.0 2.6 (-1.5) 1.5 (Lambertian rightColor) ray
    else if idx == 4 then
      -- Back wall (z = -1.5)
      hitWallZ (-1.5) 1.0 (-1.5) 1.5 0.0 2.6 (Lambertian backColor) ray
    else if idx == 5 then
      -- Glass refractive hero sphere (front-left)
      hitSphere (vec3 (-0.54) 0.54 0.24) 0.54 (Dielectric params.glassIor (vec3 0.96 0.99 1.0)) ray 100.0
    else if idx == 6 then
      -- Brushed gold / chrome hero sphere (back-right)
      hitSphere (vec3 0.58 0.62 (-0.34)) 0.62 (Metal (vec3 0.95 0.81 0.48) params.metalRoughness) ray 100.0
    else if idx == 7 then
      -- Matte indigo ceramic sphere (back-left)
      hitSphere (vec3 (-0.64) 0.42 (-0.62)) 0.42 (Lambertian (vec3 0.22 0.44 0.86)) ray 100.0
    else if idx == 8 then
      -- Emissive warm accent orb (front-right)
      hitSphere (vec3 0.72 0.26 0.54) 0.26 (Emissive orbEmission) ray 100.0
    else
      -- Polished mirror silver sphere (center-front)
      hitSphere (vec3 0.10 0.24 0.74) 0.24 (Metal (vec3 0.92 0.95 0.99) 0.02) ray 100.0

-- | Check if a shadow ray from `origin` toward `target` is unoccluded.
isVisible :: TraceParams -> Vec3 -> Vec3 -> Number -> Boolean
isVisible params origin dir dist =
  let
    ray = { origin, dir }
    blocked = foldRange 0 10 false (\i hitYet ->
      if hitYet then true
      else case probePrimitive params ray i of
        Nothing -> false
        Just h -> (not h.isCeilingLight) && h.t < (dist - 0.01)
    )
  in
    not blocked

-- | Direct area-light Next-Event Estimation (NEE) for low-noise diffuse convergence.
sampleCeilingLight :: TraceParams -> Vec3 -> Vec3 -> Vec3 -> Int -> Vec3
sampleCeilingLight params hitPos hitNormal albedo rng =
  let
    u1 = rand01 rng
    u2 = rand01 (nextRng rng)
    lx = -0.62 + 1.24 * u1
    lz = -0.52 + 1.04 * u2
    lightPos = vec3 lx 2.596 lz
    toLight = sub3 lightPos hitPos
    dist2 = maxF 0.04 (dot3 toLight toLight)
    dist = sqrt dist2
    lightDir = scale3 (1.0 / dist) toLight
    cosSurf = dot3 hitNormal lightDir
    cosLight = -(vec3Y lightDir)
  in
    if cosSurf <= 0.001 || cosLight <= 0.001 then
      vec3 0.0 0.0 0.0
    else if isVisible params (add3 hitPos (scale3 0.002 hitNormal)) lightDir dist then
      let
        lightArea = 1.24 * 1.04
        -- Lambertian BRDF (albedo / pi) * L_e * (cosSurf * cosLight * area / dist^2)
        geom = (cosSurf * cosLight * lightArea) / (3.14159265 * dist2)
        direct = mul3 albedo (scale3 geom (ceilingLightRadiance params))
      in
        min3 direct (vec3 14.0 14.0 14.0)
    else
      vec3 0.0 0.0 0.0

-- | Schlick Fresnel approximation for glass/dielectric interfaces.
schlick :: Number -> Number -> Number
schlick cosine refIdx =
  let
    r0a = (1.0 - refIdx) / (1.0 + refIdx)
    r0 = r0a * r0a
    om = clampF (1.0 - cosine) 0.0 1.0
    om2 = om * om
  in
    r0 + (1.0 - r0) * om2 * om2 * om

-- | Random point on unit sphere for metal microfacet roughness perturbation.
randomUnitVec :: Int -> Vec3
randomUnitVec s =
  let
    z = 2.0 * rand01 s - 1.0
    a = 6.2831853 * rand01 (nextRng s)
    r = sqrt (maxF 0.0 (1.0 - z * z))
  in
    vec3 (r * cos a) (r * sin a) z

-- | One Monte Carlo path bounce step, dispatched through `withClosestHit` HOF
-- | and `sampleHemisphere` continuation HOF.
stepPathBounce :: TraceParams -> Int -> PathState -> PathState
stepPathBounce params bounceIdx st =
  withClosestHit
    10
    (probePrimitive params st.ray)
    (\hit ->
      let
        r1 = nextRng st.rng
        r2 = nextRng r1
        r3 = nextRng r2
      in
        case hit.mat of
          Emissive emitCol ->
            let
              -- Avoid double-counting the ceiling area light after diffuse NEE bounces
              contrib =
                if hit.isCeilingLight && (not st.specularBounce) then
                  vec3 0.0 0.0 0.0
                else
                  mul3 st.throughput emitCol
            in
              st { radiance = add3 st.radiance contrib, active = false, rng = r1 }

          Lambertian albedo ->
            let
              direct = mul3 st.throughput (sampleCeilingLight params hit.pos hit.normal albedo r1)
              u1 = rand01 r2
              u2 = rand01 r3
              origin = add3 hit.pos (scale3 0.002 hit.normal)
            in
              sampleHemisphere hit.normal u1 u2 (\bounceDir _pdf ->
                let
                  nextThroughput = mul3 st.throughput albedo
                  -- Russian Roulette after bounce 2
                  pSurvive = clampF (maxF (vec3X nextThroughput) (maxF (vec3Y nextThroughput) (vec3Z nextThroughput))) 0.15 0.95
                  r4 = nextRng r3
                  survives = bounceIdx < 2 || rand01 r4 < pSurvive
                  scaledThroughput =
                    if bounceIdx < 2 then nextThroughput
                    else scale3 (1.0 / pSurvive) nextThroughput
                in
                  st
                    { ray = { origin, dir: bounceDir }
                    , throughput = scaledThroughput
                    , radiance = add3 st.radiance direct
                    , rng = nextRng r4
                    , active = survives
                    , specularBounce = false
                    }
              )

          Metal albedo rough ->
            let
              reflected = reflect3 st.ray.dir hit.normal
              fuzz = clampF rough 0.0 0.85
              jitter = scale3 fuzz (randomUnitVec r1)
              scatterDir = normalize3 (add3 reflected jitter)
              valid = dot3 scatterDir hit.normal > 0.0
              origin = add3 hit.pos (scale3 0.002 hit.normal)
            in
              st
                { ray = { origin, dir: scatterDir }
                , throughput = mul3 st.throughput albedo
                , rng = r3
                , active = valid
                , specularBounce = true
                }

          Dielectric ior tint ->
            let
              eta = if hit.frontFace then 1.0 / ior else ior
              cosTheta = minF (dot3 (neg3 st.ray.dir) hit.normal) 1.0
              sinTheta = sqrt (maxF 0.0 (1.0 - cosTheta * cosTheta))
              cannotRefract = eta * sinTheta > 1.0
              reflectProb = schlick cosTheta eta
              doReflect = cannotRefract || rand01 r1 < reflectProb
              outDir =
                if doReflect then
                  normalize3 (reflect3 st.ray.dir hit.normal)
                else
                  let
                    rOutPerp = scale3 eta (add3 st.ray.dir (scale3 cosTheta hit.normal))
                    rOutPar = scale3 (-(sqrt (maxF 0.0 (1.0 - dot3 rOutPerp rOutPerp)))) hit.normal
                  in
                    normalize3 (add3 rOutPerp rOutPar)
              offsetSign = if doReflect then 0.002 else -0.002
              origin = add3 hit.pos (scale3 offsetSign hit.normal)
              nextThroughput =
                if hit.frontFace then st.throughput
                else mul3 st.throughput tint
            in
              st
                { ray = { origin, dir: outDir }
                , throughput = nextThroughput
                , rng = r2
                , active = true
                , specularBounce = true
                }
    )
    -- Sky / dark studio backdrop if ray escapes the open front of the Cornell Box
    (let
      tSky = clampF (0.5 * (vec3Y st.ray.dir + 1.0)) 0.0 1.0
      skyCol = case params.preset of
        ClassicCornell -> mix3 (vec3 0.02 0.025 0.035) (vec3 0.06 0.08 0.12) tSky
        PrismGallery -> mix3 (vec3 0.03 0.04 0.08) (vec3 0.10 0.14 0.24) tSky
        TwilightLantern -> mix3 (vec3 0.015 0.02 0.04) (vec3 0.05 0.07 0.16) tSky
     in
      st { radiance = add3 st.radiance (mul3 st.throughput skyCol), active = false }
    )

-- | Build a jittered primary camera ray for anti-aliased Monte Carlo sampling.
makeCameraRay :: TraceParams -> Vec2i -> Vec2i -> Int -> Ray
makeCameraRay params (Vec2i px py) (Vec2i w h) rng =
  let
    jx = rand01 rng
    jy = rand01 (nextRng rng)
    fw = maxF 1.0 (Int.toNumber w)
    fh = maxF 1.0 (Int.toNumber h)
    aspect = fw / fh
    ndcX = ((Int.toNumber px + jx) / fw) * 2.0 - 1.0
    ndcY = 1.0 - ((Int.toNumber py + jy) / fh) * 2.0
    forward = normalize3 (sub3 params.camTarget params.camPos)
    right = normalize3 (cross3 forward (vec3 0.0 1.0 0.0))
    up = cross3 right forward
    dir = normalize3
      (add3
        (add3 (scale3 (ndcX * aspect * params.fovScale) right) (scale3 (ndcY * params.fovScale) up))
        forward
      )
  in
    { origin: params.camPos, dir }

-- | Trace one full multi-bounce path sample using `foldRangeWhile` HOF.
traceSingleSample :: TraceParams -> Vec2i -> Vec2i -> Int -> Vec3
traceSingleSample params coord dims seed =
  let
    ray = makeCameraRay params coord dims seed
    initState :: PathState
    initState =
      { ray
      , throughput: vec3 1.0 1.0 1.0
      , radiance: vec3 0.0 0.0 0.0
      , rng: nextRng (nextRng seed)
      , active: true
      , specularBounce: true
      }
    finalState = foldRangeWhile 0 params.maxBounces initState (\st -> st.active) (stepPathBounce params)
  in
    -- Soft firefly clamp preserving HDR highlight range
    min3 (max3 finalState.radiance (vec3 0.0 0.0 0.0)) (vec3 16.0 16.0 16.0)

-- | 2D progressive Monte Carlo path-tracing `@compute` kernel (`workgroup_size(8, 8)`).
-- | Accumulates `vec4(sumR, sumG, sumB, sampleCount)` across frames via ping-pong storage buffers.
tracePixel :: TraceParams -> Array Vec4 -> Vec2i -> Vec2i -> Vec4
tracePixel params prevAccum coord@(Vec2i px py) dims@(Vec2i w _h) =
  let
    idx = py * w + px
    baseSeed = imul (px + 1) 1973 + imul (py + 1) 9277 + imul (params.frameIndex + 1) 26699
    spp = if params.spp < 1 then 1 else if params.spp > 8 then 8 else params.spp
    sampleSum = iterateN spp (vec3 0.0 0.0 0.0) (\s acc ->
      let
        sSeed = baseSeed + imul (s + 1) 7919
      in
        add3 acc (traceSingleSample params coord dims sSeed)
    )
    frameCount = Int.toNumber spp
  in
    if params.frameIndex <= 0 then
      vec4 (vec3X sampleSum) (vec3Y sampleSum) (vec3Z sampleSum) frameCount
    else
      let
        prev = index prevAccum idx
      in
        vec4
          (vec4X prev + vec3X sampleSum)
          (vec4Y prev + vec3Y sampleSum)
          (vec4Z prev + vec3Z sampleSum)
          (vec4W prev + frameCount)

-- | ACES filmic tonemapping curve (Narkowicz 2015).
acesFilmic :: Vec3 -> Vec3
acesFilmic x =
  let
    a = 2.51
    b = 0.03
    c = 2.43
    d = 0.59
    e = 0.14
    num = mul3 x (add3 (scale3 a x) (vec3 b b b))
    den = add3 (mul3 x (add3 (scale3 c x) (vec3 d d d))) (vec3 e e e)
    rx = clampF (vec3X num / maxF 0.0001 (vec3X den)) 0.0 1.0
    ry = clampF (vec3Y num / maxF 0.0001 (vec3Y den)) 0.0 1.0
    rz = clampF (vec3Z num / maxF 0.0001 (vec3Z den)) 0.0 1.0
  in
    vec3 rx ry rz

-- | Fullscreen `@fragment` presenter reading the zero-copy `Array Vec4` HDR accumulation buffer.
presentPathTrace :: PresentParams -> Array Vec4 -> Vec2 -> Vec4
presentPathTrace params accumBuf uv =
  let
    u = clampF (vec2X uv) 0.0 0.9999
    v = clampF (vec2Y uv) 0.0 0.9999
    ix = Int.floor (u * Int.toNumber params.width)
    iy = Int.floor (v * Int.toNumber params.height)
    cx = if ix < 0 then 0 else if ix >= params.width then params.width - 1 else ix
    cy = if iy < 0 then 0 else if iy >= params.height then params.height - 1 else iy
    raw = index accumBuf (cy * params.width + cx)
    samples = maxF 1.0 (vec4W raw)
    hdr = scale3 (params.exposure / samples) (vec3 (vec4X raw) (vec4Y raw) (vec4Z raw))
    mapped = acesFilmic hdr
    gamma = pow3 mapped (vec3 0.454545 0.454545 0.454545)
  in
    vec4 (vec3X gamma) (vec3Y gamma) (vec3Z gamma) 1.0
