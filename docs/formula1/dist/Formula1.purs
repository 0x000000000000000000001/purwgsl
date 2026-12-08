module Formula1
  ( TrackPos(..)
  , LateralOff(..)
  , SpeedMs(..)
  , TeamId(..)
  , TimeOfDay(..)
  , RaceMode(..)
  , Racer
  , SimParams
  , RenderParams
  , TrackFrame
  , CarVertex
  , CarVaryings
  , TrackVertex
  , TrackVaryings
  , SceneryVertex
  , SceneryVaryings
  , trackFrame
  , stepRacer
  , vsCar
  , fsCar
  , vsTrack
  , fsTrack
  , vsScenery
  , fsScenery
  , shadeSky
  , module Purwgsl.Texture
  ) where

import Prelude

import Data.Int as Int
import Purwgsl.Buffer as Buffer
import Purwgsl.Mat (Mat4, mulMat4Vec4)
import Purwgsl.Math as Math
import Purwgsl.Texture (Sampler(..), Texture2D(..), sample2D)
import Purwgsl.Vec
  ( Vec2(..)
  , Vec3(..)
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
  , vec2
  , vec3
  , vec4
  )

-- | Zero-cost PureScript newtypes erased directly to scalar `f32`/`i32` in WGSL.
newtype TrackPos = TrackPos Number
newtype LateralOff = LateralOff Number
newtype SpeedMs = SpeedMs Number
newtype TeamId = TeamId Int

-- | Grand Prix lighting & sky atmosphere compiled to a tagged WGSL uniform struct.
data TimeOfDay
  = SunnyGP Number
  | SunsetGP Number
  | NightGP Number

-- | AI grid race dynamics compiled to a tagged WGSL uniform struct.
data RaceMode
  = GrandPrix Number
  | SafetyCar Number
  | ChaosSprint Number

-- | Shared per-car state updated by `@compute` (`stepRacer`) and read zero-copy
-- | by `@vertex` (`vsCar`) via `var<storage, read> buf_instances: array<Racer>`.
type Racer =
  { s :: TrackPos
  , lat :: LateralOff
  , speed :: SpeedMs
  , heading :: Number
  , steer :: Number
  , drs :: Number
  , team :: TeamId
  , lap :: Int
  }

-- | Compute simulation uniforms (player live inputs + AI race mode).
type SimParams =
  { mode :: RaceMode
  , dt :: Number
  , time :: Number
  , throttle :: Number
  , brake :: Number
  , steerInput :: Number
  , drsInput :: Number
  , autopilot :: Number
  }

-- | Shared graphics uniforms used by sky, track, scenery, and instanced cars.
type RenderParams =
  { viewProj :: Mat4
  , invViewProj :: Mat4
  , cameraPos :: Vec3
  , timeOfDay :: TimeOfDay
  , time :: Number
  , playerSpeed :: Number
  }

-- | Analytical 3D circuit frame at normalized lap progress `s in [0, 1)`.
type TrackFrame =
  { pos :: Vec3
  , fwd :: Vec3
  , right :: Vec3
  , up :: Vec3
  , arcLen :: Number
  , curvature :: Number
  }

-- | Local 3D sculpted 2026 F1 car mesh vertex input (`VERTEX_LAYOUT` auto-derived from TAST).
type CarVertex =
  { pos :: Vec3
  , normal :: Vec3
  , uv :: Vec2
  , partId :: Int
  }

-- | Interpolants passed from instanced `vsCar` to `fsCar`.
type CarVaryings =
  { clipPos :: Vec4
  , worldPos :: Vec3
  , normal :: Vec3
  , uv :: Vec2
  , team :: TeamId
  , partId :: Int
  , drs :: Number
  , braking :: Number
  }

-- | Circuit ribbon vertex input `(s, lat, kind)`.
type TrackVertex =
  { s :: Number
  , lat :: Number
  , kind :: Int
  }

type TrackVaryings =
  { clipPos :: Vec4
  , worldPos :: Vec3
  , normal :: Vec3
  , s :: Number
  , lat :: Number
  , curv :: Number
  , kind :: Int
  }

-- | Rich textured circuit scenery & CC0 photogrammetry prop vertex (`pos, normal, uv, tint, partId`).
type SceneryVertex =
  { pos :: Vec3
  , normal :: Vec3
  , uv :: Vec2
  , tint :: Vec3
  , partId :: Int
  }

type SceneryVaryings =
  { clipPos :: Vec4
  , worldPos :: Vec3
  , normal :: Vec3
  , uv :: Vec2
  , tint :: Vec3
  , partId :: Int
  }

-- | Closed 3D Grand Prix circuit (~1,520m) with sweeping elevation, fast esses,
-- | wide hairpin, and long main start/finish straight.
trackPosRaw :: Number -> Vec3
trackPosRaw th =
  let
    x = 225.0 * Math.cos th + 54.0 * Math.cos (2.0 * th - 0.35) + 24.0 * Math.sin (3.0 * th)
    z = 160.0 * Math.sin th - 42.0 * Math.sin (2.0 * th + 0.22) + 20.0 * Math.cos (3.0 * th)
    y = 5.2 * Math.sin (2.0 * th + 0.55) + 2.4 * Math.cos (3.0 * th - 0.4) + 5.0
  in
    vec3 x y z

trackDerivRaw :: Number -> Vec3
trackDerivRaw th =
  let
    dx = (-225.0) * Math.sin th - 108.0 * Math.sin (2.0 * th - 0.35) + 72.0 * Math.cos (3.0 * th)
    dz = 160.0 * Math.cos th - 84.0 * Math.cos (2.0 * th + 0.22) - 60.0 * Math.sin (3.0 * th)
    dy = 10.4 * Math.cos (2.0 * th + 0.55) - 7.2 * Math.sin (3.0 * th - 0.4)
  in
    vec3 dx dy dz

trackDeriv2Raw :: Number -> Vec3
trackDeriv2Raw th =
  let
    ddx = (-225.0) * Math.cos th - 216.0 * Math.cos (2.0 * th - 0.35) - 216.0 * Math.sin (3.0 * th)
    ddz = (-160.0) * Math.sin th + 168.0 * Math.sin (2.0 * th + 0.22) - 180.0 * Math.cos (3.0 * th)
    ddy = (-20.8) * Math.sin (2.0 * th + 0.55) - 21.6 * Math.cos (3.0 * th - 0.4)
  in
    vec3 ddx ddy ddz

-- | Compute orthonormal 3D frame, local arc-length scale, and signed horizontal curvature.
trackFrame :: Number -> TrackFrame
trackFrame sRaw =
  let
    s = Math.fract sRaw
    th = s * 6.2831853
    pos = trackPosRaw th
    d1 = trackDerivRaw th
    d2 = trackDeriv2Raw th
    d1Len = Math.maxF 1.0 (length3 d1)
    fwd = scale3 (1.0 / d1Len) d1
    worldUp = vec3 0.0 1.0 0.0
    right = normalize3 (cross3 fwd worldUp)
    up = normalize3 (cross3 right fwd)
    d1x = case d1 of Vec3 x _ _ -> x
    d1z = case d1 of Vec3 _ _ z -> z
    d2x = case d2 of Vec3 x _ _ -> x
    d2z = case d2 of Vec3 _ _ z -> z
    horizSpeed = Math.maxF 1.0 (Math.sqrt (d1x * d1x + d1z * d1z))
    curvature = (d1x * d2z - d1z * d2x) / (horizSpeed * horizSpeed * horizSpeed)
  in
    { pos
    , fwd
    , right
    , up
    , arcLen: d1Len * 6.2831853
    , curvature
    }

-- | Signed shortest progress delta on the periodic circuit in `[-0.5, 0.5)`.
wrapDeltaS :: Number -> Number
wrapDeltaS d =
  if d > 0.5 then d - 1.0
  else if d < (-0.5) then d + 1.0
  else d

-- | Deterministic sin-less hash for AI driver personality (exact across CPU f64 & GPU f32).
driverHash :: Number -> Number
driverHash x =
  let
    p = Math.fract (x * 0.1031)
    q = p * (p + 33.33)
  in
    Math.fract (q * (p + 0.1731))

-- | Scan all other racers in `buf_in` to compute aerodynamic slipstream draft,
-- | smooth overtake steering cues, and C1-continuous wheel-to-wheel separation.
scanTraffic
  :: Array Racer
  -> Int
  -> Number
  -> Number
  -> Number
  -> { draft :: Number, steerAvoid :: Number, brakeAvoid :: Number, pushLat :: Number }
scanTraffic racers selfIdx myS myLat mySpeed =
  let
    n = Buffer.length racers
    go :: Int -> Number -> Number -> Number -> Number -> { draft :: Number, steerAvoid :: Number, brakeAvoid :: Number, pushLat :: Number }
    go i draft steerAv brakeAv push =
      if i >= n then
        { draft: Math.clampF draft 0.0 1.0
        , steerAvoid: Math.clampF steerAv (-1.0) 1.0
        , brakeAvoid: Math.clampF brakeAv 0.0 1.0
        , pushLat: Math.clampF push (-6.5) 6.5
        }
      else if i == selfIdx then
        go (i + 1) draft steerAv brakeAv push
      else
        let
          other = Buffer.index racers i
          os = case other.s of TrackPos v -> v
          olat = case other.lat of LateralOff v -> v
          ospd = case other.speed of SpeedMs v -> v
          ds = wrapDeltaS (os - myS)
          longMeters = ds * 1520.0
          absLong = Math.abs longMeters
          dLat = olat - myLat
          absLat = Math.abs dLat

          -- Slipstream towing zone: smooth envelope 4m to 28m directly behind another F1 car
          inDraft = longMeters > 4.0 && longMeters < 28.0 && absLat < 2.4
          draftAdd = if inDraft then (1.0 - (longMeters - 4.0) / 24.0) * (1.0 - absLat / 2.4) * 0.65 else 0.0

          -- Smooth C1 look-ahead overtake avoidance: commit to the side of the track with more room
          -- (avoids left-right oscillation when `dLat` crosses 0 behind a weaving rival)
          aheadLongW =
            if longMeters > 1.5 && longMeters < 24.0 then
              Math.smoothstep 1.5 4.5 longMeters * (1.0 - Math.smoothstep 8.0 24.0 longMeters)
            else
              0.0
          aheadLatW = 1.0 - Math.smoothstep 0.8 3.6 absLat
          closingW = Math.smoothstep (-3.5) 5.0 (mySpeed - ospd)
          -- Blend smoothly from track-room preference near dLat=0 to away-from-rival when offset
          roomDir = if olat >= 0.0 then (-1.0) else 1.0
          offsetDir = negate (Math.clampF (dLat / 1.4) (-1.0) 1.0)
          avoidDir = Math.mix roomDir offsetDir (Math.smoothstep 0.4 1.8 absLat)
          avoidAdd = avoidDir * aheadLongW * aheadLatW * closingW * 0.92

          -- Smooth nose-to-tail speed matching so cars never clip into a slower rival's rear wing
          brakeLongW =
            if longMeters > 0.5 && longMeters < 9.5 then
              1.0 - Math.smoothstep 3.8 9.5 longMeters
            else
              0.0
          brakeLatW = 1.0 - Math.smoothstep 0.9 2.35 absLat
          brakeAdd = brakeLongW * brakeLatW * Math.smoothstep (-1.5) 6.0 (mySpeed - ospd) * 0.78

          -- C1-continuous quadratic side-by-side separation (zero binary cliffs, deterministic tie-breaker)
          longContactW = 1.0 - Math.smoothstep 3.0 5.8 absLong
          sidePen = 1.0 - Math.smoothstep 0.0 2.75 absLat
          tieDir = if selfIdx < i then (-1.0) else 1.0
          awayDir = negate (Math.clampF (dLat / 0.85) (-1.0) 1.0)
          sepDir = Math.mix tieDir awayDir (Math.smoothstep 0.05 0.65 absLat)
          pushAdd = sepDir * sidePen * sidePen * longContactW * 7.2
        in
          go (i + 1) (draft + draftAdd) (steerAv + avoidAdd) (brakeAv + brakeAdd) (push + pushAdd)
  in
    go 0 0.0 0.0 0.0 0.0

-- | Pure `@compute` kernel stepping BOTH the playable car (`idx == 0`) and
-- | all GPU-simulated AI F1 cars (`idx > 0`) with zero-copy output to `@vertex`.
stepRacer :: SimParams -> Array Racer -> Int -> Racer
stepRacer params racers idx =
  let
    me = Buffer.index racers idx
    s0 = case me.s of TrackPos v -> v
    lat0 = case me.lat of LateralOff v -> v
    spd0 = case me.speed of SpeedMs v -> v
    dt = Math.clampF params.dt 0.001 0.04
    frame = trackFrame s0
    absCurv = Math.abs frame.curvature
    traffic = scanTraffic racers idx s0 lat0 spd0

    modeCfg = case params.mode of
      GrandPrix pace -> { paceScale: pace, aggr: 1.0, limitSpd: 96.0 }
      SafetyCar pace -> { paceScale: pace * 0.56, aggr: 0.45, limitSpd: 58.0 }
      ChaosSprint pace -> { paceScale: pace * 1.12, aggr: 1.65, limitSpd: 102.0 }

    isHuman = idx == 0 && params.autopilot < 0.5

    res =
      if isHuman then
        let
          onGravel = Math.abs lat0 > 11.4
          drsOpen = if params.drsInput > 0.5 && params.brake < 0.1 && not onGravel then 1.0 else 0.0
          topSpeed = (if onGravel then 44.0 else 86.0) + drsOpen * 12.5 + traffic.draft * 8.5
          accel = params.throttle * (if onGravel then 14.0 else 28.0 + drsOpen * 6.5)
          braking = params.brake * 48.0
          aeroDrag = spd0 * spd0 * (if onGravel then 0.0055 else 0.00165)
          rollDrag = 2.6 + (if onGravel then 10.0 else 0.0)
          spd1 = Math.clampF (spd0 + (accel - braking - aeroDrag - rollDrag) * dt) 0.0 topSpeed
          -- Responsive speed-sensitive F1 steering with smooth chassis yaw inertia
          steerNorm = Math.clampF params.steerInput (-1.0) 1.0
          steerEff = steerNorm * (0.65 + 0.35 * Math.clampF (spd1 / 38.0) 0.0 1.0)
          latScale = Math.maxF 26.0 (spd1 * 0.72)
          desiredLatVel = steerEff * Math.minF 22.0 (spd1 * 0.36) + traffic.pushLat * 0.85
          targetHead = Math.clampF (desiredLatVel / latScale) (-0.24) 0.24
          heading1 = Math.mix me.heading targetHead (Math.minF 1.0 (dt * 12.5))
          latRaw = lat0 + heading1 * latScale * dt
          hitWall = Math.abs latRaw > 14.2
          lat1 = Math.clampF latRaw (-14.2) 14.2
          spdFinal = if hitWall then spd1 * 0.84 else spd1
          steer1 = Math.mix me.steer (steerNorm * 0.38) (Math.minF 1.0 (dt * 14.0))
        in
          { speed: spdFinal, lat: lat1, heading: if hitWall then heading1 * 0.3 else heading1, steer: steer1, drs: drsOpen }
      else
        let
          fi = Int.toNumber idx
          skill = 0.86 + driverHash (fi * 1.37) * 0.24
          prefLane = (driverHash (fi * 3.11 + 5.0) * 2.0 - 1.0) * 7.8
          -- Hug inside apex in corners, weave gently to overtake traffic on straights
          apexLine = Math.clampF (frame.curvature * (-1250.0)) (-8.2) 8.2
          weave = Math.sin (params.time * (0.45 + driverHash (fi * 2.1) * 0.4) + fi) * 1.2 * modeCfg.aggr
          targetLat = Math.clampF (prefLane * 0.42 + apexLine * 0.58 + weave + traffic.steerAvoid * 4.8) (-9.6) 9.6
          latErr = targetLat - lat0
          -- Brake smoothly for tighter corners & traffic ahead, open DRS on fast straights
          cornerTarget = Math.clampF (95.0 - absCurv * 5200.0) 44.0 95.0
          aiDrs = if absCurv < 0.0022 && traffic.brakeAvoid < 0.1 && modeCfg.limitSpd > 70.0 then 1.0 else 0.0
          baseTarget = Math.minF modeCfg.limitSpd (cornerTarget * skill * modeCfg.paceScale + traffic.draft * 9.0 + aiDrs * 6.5)
          desiredSpd = baseTarget * (1.0 - traffic.brakeAvoid * 0.36)
          spdErr = desiredSpd - spd0
          accelLim = if spdErr >= 0.0 then 22.0 else 42.0
          spd1 = Math.clampF (spd0 + Math.clampF (spdErr * 2.8) (negate accelLim) accelLim * dt) 18.0 105.0
          -- Critically-damped yaw inertia: lateral motion integrates smoothed `heading1`, eliminating all contact trembling!
          latScale = Math.maxF 32.0 (spd1 * 0.68)
          desiredLatVel = Math.clampF (latErr * (1.55 * modeCfg.aggr) + traffic.pushLat) (-9.5) 9.5
          targetHead = Math.clampF (desiredLatVel / latScale) (-0.19) 0.19
          heading1 = Math.mix me.heading targetHead (Math.minF 1.0 (dt * 5.8))
          latRaw = lat0 + heading1 * latScale * dt
          lat1 = Math.clampF latRaw (-13.4) 13.4
          steerTarget = Math.clampF (heading1 * 1.9) (-0.34) 0.34
          steer1 = Math.mix me.steer steerTarget (Math.minF 1.0 (dt * 8.0))
        in
          { speed: spd1, lat: lat1, heading: heading1, steer: steer1, drs: aiDrs }

    ds = (res.speed * dt) / frame.arcLen
    sUnwrapped = s0 + ds
    crossedLine = sUnwrapped >= 1.0
    s1 = Math.fract sUnwrapped
    lap1 = if crossedLine then me.lap + 1 else me.lap
  in
    { s: TrackPos s1
    , lat: LateralOff res.lat
    , speed: SpeedMs res.speed
    , heading: res.heading
    , steer: res.steer
    , drs: res.drs
    , team: me.team
    , lap: lap1
    }

-- | Shared HDR linear sun/sky lighting helpers for all 4 graphics passes.
sunDirForTime :: TimeOfDay -> Vec3
sunDirForTime = case _ of
  SunnyGP _ -> normalize3 (vec3 0.45 0.62 (-0.64))
  SunsetGP _ -> normalize3 (vec3 0.25 0.16 (-0.95))
  NightGP _ -> normalize3 (vec3 (-0.22) 0.48 (-0.85))

sunColorForTime :: TimeOfDay -> Vec3
sunColorForTime = case _ of
  SunnyGP _ -> vec3 1.45 1.38 1.24
  SunsetGP _ -> vec3 1.85 0.92 0.42
  NightGP _ -> vec3 0.55 0.72 1.05

ambientForTime :: TimeOfDay -> Vec3
ambientForTime = case _ of
  SunnyGP _ -> vec3 0.24 0.34 0.48
  SunsetGP _ -> vec3 0.28 0.18 0.24
  NightGP _ -> vec3 0.08 0.12 0.20

skyColorForDir :: TimeOfDay -> Number -> Vec3 -> Vec3
skyColorForDir tod time rd =
  let
    rx = case rd of Vec3 x _ _ -> x
    ry = case rd of Vec3 _ y _ -> y
    rz = case rd of Vec3 _ _ z -> z
    upY = Math.maxF 0.0 ry
    t = Math.clampF upY 0.0 1.0
    sDir = sunDirForTime tod
    sDot = Math.maxF (dot3 rd sDir) 0.0
    cloudWave = 0.5 + 0.5 * Math.sin (rx * 4.5 / (upY + 0.22) + time * 0.06) * Math.cos (rz * 3.8 / (upY + 0.22) - time * 0.04)
    cloudFade = Math.smoothstep 0.05 0.28 upY
  in
    case tod of
      SunnyGP _ ->
        let
          base = mix3 (vec3 0.32 0.54 0.78) (vec3 0.04 0.15 0.42) (Math.pow t 0.55)
          clouds = mix3 base (vec3 0.92 0.96 1.0) (Math.smoothstep 0.62 0.94 cloudWave * cloudFade * 0.35)
          sun = scale3 (Math.pow sDot 18.0 * 0.35 + Math.pow sDot 420.0 * 4.0) (vec3 1.0 0.95 0.82)
        in
          add3 clouds sun
      SunsetGP _ ->
        let
          base = mix3 (vec3 0.95 0.30 0.09) (vec3 0.04 0.05 0.18) (Math.pow t 0.46)
          haze = scale3 (Math.pow (1.0 - t) 6.0 * 0.65) (vec3 1.25 0.55 0.18)
          sun = scale3 (Math.pow sDot 20.0 * 0.85 + Math.pow sDot 460.0 * 6.0) (vec3 1.0 0.76 0.36)
        in
          add3 (add3 base haze) sun
      NightGP _ ->
        let
          base = mix3 (vec3 0.025 0.055 0.115) (vec3 0.004 0.008 0.024) (Math.pow t 0.55)
          cityGlow = scale3 (Math.pow (1.0 - t) 8.0 * 0.35) (vec3 0.14 0.38 0.62)
          moon = scale3 (Math.pow sDot 36.0 * 0.25 + Math.pow sDot 540.0 * 3.2) (vec3 0.82 0.92 1.0)
        in
          add3 (add3 base cityGlow) moon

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

applyFog :: RenderParams -> Vec3 -> Vec3 -> Vec3
applyFog params worldPos lit =
  let
    toCam = sub3 params.cameraPos worldPos
    dist = length3 toCam
    viewRay = normalize3 (scale3 (-1.0) toCam)
    fogAmt = Math.clampF (1.0 - Math.exp (negate (Math.maxF 0.0 (dist - 120.0) * 0.0022))) 0.0 0.92
    hzDir = normalize3 (vec3 (case viewRay of Vec3 x _ _ -> x) 0.03 (case viewRay of Vec3 _ _ z -> z))
    fogCol = skyColorForDir params.timeOfDay params.time hzDir
  in
    mix3 lit fogCol fogAmt

-- | 8 iconic Formula 1 team liveries keyed by zero-cost `TeamId`.
teamPalette :: TeamId -> { primary :: Vec3, accent :: Vec3, stripe :: Vec3 }
teamPalette (TeamId tid) =
  let
    m = tid - (tid / 8) * 8
  in
    if m == 0 then
      -- Player Scuderia Scarlet
      { primary: vec3 0.86 0.04 0.05, accent: vec3 0.98 0.82 0.08, stripe: vec3 0.96 0.96 0.98 }
    else if m == 1 then
      -- Papaya Orange
      { primary: vec3 0.98 0.34 0.02, accent: vec3 0.06 0.56 0.92, stripe: vec3 0.98 0.98 0.98 }
    else if m == 2 then
      -- Silver Arrows & Petronas Teal
      { primary: vec3 0.62 0.68 0.74, accent: vec3 0.02 0.82 0.72, stripe: vec3 0.92 0.96 1.0 }
    else if m == 3 then
      -- Midnight Navy & Racing Red/Gold
      { primary: vec3 0.04 0.08 0.28, accent: vec3 0.95 0.10 0.14, stripe: vec3 0.98 0.78 0.05 }
    else if m == 4 then
      -- British Racing Emerald & Lime
      { primary: vec3 0.01 0.28 0.20, accent: vec3 0.72 0.98 0.12, stripe: vec3 0.94 0.98 0.96 }
    else if m == 5 then
      -- Electric Cobalt & Neon Pink
      { primary: vec3 0.05 0.32 0.88, accent: vec3 0.96 0.24 0.64, stripe: vec3 0.94 0.96 1.0 }
    else if m == 6 then
      -- Acid Lime & Carbon
      { primary: vec3 0.16 0.88 0.12, accent: vec3 0.04 0.05 0.06, stripe: vec3 0.92 1.0 0.90 }
    else
      -- Championship White & Crimson
      { primary: vec3 0.88 0.90 0.94, accent: vec3 0.82 0.05 0.10, stripe: vec3 0.10 0.14 0.22 }

-- | Instanced `@vertex` shader reading `buf_instances: array<Racer>` zero-copy
-- | from the compute simulation and transforming all F1 cars in 1 GPU draw call!
vsCar :: RenderParams -> Array Racer -> Int -> CarVertex -> CarVaryings
vsCar params racers iid v =
  let
    racer = Buffer.index racers iid
    s = case racer.s of TrackPos x -> x
    lat = case racer.lat of LateralOff x -> x
    spd = case racer.speed of SpeedMs x -> x
    frame = trackFrame s

    lx0 = case v.pos of Vec3 x _ _ -> x
    ly0 = case v.pos of Vec3 _ y _ -> y
    lz0 = case v.pos of Vec3 _ _ z -> z
    nx0 = case v.normal of Vec3 x _ _ -> x
    ny0 = case v.normal of Vec3 _ y _ -> y
    nz0 = case v.normal of Vec3 _ _ z -> z

    -- Animate DRS rear-wing top flap opening (`partId == 4`)
    isDrsFlap = v.partId == 4
    drsAngle = if isDrsFlap then racer.drs * 0.42 else 0.0
    cd = Math.cos drsAngle
    sd = Math.sin drsAngle
    pivY = 0.86
    pivZ = -2.28
    dy0 = ly0 - pivY
    dz0 = lz0 - pivZ
    ly1 = if isDrsFlap then pivY + dy0 * cd - dz0 * sd else ly0
    lz1 = if isDrsFlap then pivZ + dy0 * sd + dz0 * cd else lz0
    ny1 = if isDrsFlap then ny0 * cd - nz0 * sd else ny0
    nz1 = if isDrsFlap then ny0 * sd + nz0 * cd else nz0

    -- Animate front wheel steering pivot (`partId == 2` tire, `9` alloy rim, `11` front brake disc, `13` carbon brow winglet)
    isFrontWheel = case v.partId of
      2 -> true
      9 -> true
      11 -> true
      13 -> true
      _ -> false
    stAng = if isFrontWheel then racer.steer else 0.0
    cs = Math.cos stAng
    ss = Math.sin stAng
    wheelSign = if lx0 >= 0.0 then 1.0 else (-1.0)
    hubX = wheelSign * 0.86
    hubZ = 1.62
    wx0 = lx0 - hubX
    wz0 = lz1 - hubZ
    lx2 = if isFrontWheel then hubX + wx0 * cs + wz0 * ss else lx0
    lz2 = if isFrontWheel then hubZ - wx0 * ss + wz0 * cs else lz1
    nx2 = if isFrontWheel then nx0 * cs + nz1 * ss else nx0
    nz2 = if isFrontWheel then (-nx0) * ss + nz1 * cs else nz1

    -- Rotate local car chassis by slip/heading angle
    ch = Math.cos racer.heading
    sh = Math.sin racer.heading
    rx = lx2 * ch + lz2 * sh
    rz = (-lx2) * sh + lz2 * ch
    rnx = nx2 * ch + nz2 * sh
    rnz = (-nx2) * sh + nz2 * ch

    -- Map local car frame into 3D world circuit frame
    basePos = add3 frame.pos (scale3 lat frame.right)
    worldPos = add3 basePos (add3 (scale3 rx frame.right) (add3 (scale3 ly1 frame.up) (scale3 rz frame.fwd)))
    worldN = normalize3 (add3 (scale3 rnx frame.right) (add3 (scale3 ny1 frame.up) (scale3 rnz frame.fwd)))
    px = case worldPos of Vec3 x _ _ -> x
    py = case worldPos of Vec3 _ y _ -> y
    pz = case worldPos of Vec3 _ _ z -> z
    clipPos = mulMat4Vec4 params.viewProj (vec4 px py pz 1.0)
    braking = if spd < 60.0 && racer.drs < 0.1 then Math.clampF ((60.0 - spd) / 22.0) 0.25 1.0 else 0.0
  in
    { clipPos
    , worldPos
    , normal: worldN
    , uv: v.uv
    , team: racer.team
    , partId: v.partId
    , drs: racer.drs
    , braking
    }

-- | Studio-grade automotive PBR Formula 1 car shader:
-- | dual-lobe metallic clearcoat paint + team racing stripes, 2x2 twill carbon fiber weave,
-- | Pirelli compound tire rings, 10-spoke alloy rims, glowing hot brake discs, mirror visor & DRS!
fsCar :: RenderParams -> CarVaryings -> Vec4
fsCar params v =
  let
    n = normalize3 v.normal
    toCam = sub3 params.cameraPos v.worldPos
    viewDir = normalize3 toCam
    incDir = scale3 (-1.0) viewDir
    sDir = sunDirForTime params.timeOfDay
    sCol = sunColorForTime params.timeOfDay
    ambCol = ambientForTime params.timeOfDay
    ndotl = Math.maxF (dot3 n sDir) 0.0
    halfV = normalize3 (add3 sDir viewDir)
    ndoth = Math.maxF (dot3 n halfV) 0.0
    ndotv = Math.maxF (dot3 n viewDir) 0.0
    fresnel = 0.04 + 0.96 * Math.pow (1.0 - ndotv) 4.5
    reflDir = reflect3 incDir n
    skyRefl = skyColorForDir params.timeOfDay params.time reflDir

    pal = teamPalette v.team
    u = case v.uv of Vec2 x _ -> x
    vv = case v.uv of Vec2 _ y -> y
    tid = case v.team of TeamId i -> i
    compMod = tid - (tid / 3) * 3
    pirelliRing = case compMod of
      0 -> vec3 0.96 0.08 0.08  -- Soft P-Zero Red
      1 -> vec3 0.98 0.80 0.06  -- Medium P-Zero Yellow
      _ -> vec3 0.94 0.96 0.98  -- Hard P-Zero White

    -- Dynamic stadium floodlight boost on cars during NightGP
    wx = case v.worldPos of Vec3 x _ _ -> x
    wz = case v.worldPos of Vec3 _ _ z -> z
    nightSpot = case params.timeOfDay of
      NightGP _ -> scale3 (0.35 + 0.45 * Math.pow (0.5 + 0.5 * Math.sin (wx * 0.06 + wz * 0.05)) 4.0) (vec3 0.88 0.94 1.0)
      _ -> vec3 0.0 0.0 0.0

    mat = case v.partId of
      1 ->
        -- Woven 2x2 diagonal twill carbon fiber aero (floor, Halo, diffuser, wings, wishbones)
        let
          weave = 0.5 + 0.5 * Math.sin ((u * 80.0 + vv * 80.0) * 6.283) * Math.sin ((u * 80.0 - vv * 80.0) * 6.283)
          cBase = mix3 (vec3 0.028 0.032 0.038) (vec3 0.082 0.088 0.098) weave
        in
          { base: cBase, specPow: 52.0, specStr: 0.58, coatStr: 0.22, reflStr: 0.20, emissive: vec3 0.0 0.0 0.0 }
      13 ->
        -- Front steering woven carbon fiber wheel-brow aero deflectors
        { base: vec3 0.038 0.042 0.048, specPow: 48.0, specStr: 0.52, coatStr: 0.18, reflStr: 0.18, emissive: vec3 0.0 0.0 0.0 }
      2 ->
        -- Front Pirelli slick rubber with vivid compound sidewall ring (`uv.x in [0.40, 0.56]`)
        let
          isRing = u > 0.38 && u < 0.56
          tCol = if isRing then pirelliRing else vec3 0.025 0.027 0.031
        in
          { base: tCol, specPow: 18.0, specStr: 0.18, coatStr: 0.0, reflStr: 0.06, emissive: vec3 0.0 0.0 0.0 }
      3 ->
        -- Wide rear Pirelli slick rubber with vivid compound sidewall ring
        let
          isRing = u > 0.38 && u < 0.56
          tCol = if isRing then pirelliRing else vec3 0.025 0.027 0.031
        in
          { base: tCol, specPow: 18.0, specStr: 0.18, coatStr: 0.0, reflStr: 0.06, emissive: vec3 0.0 0.0 0.0 }
      4 ->
        -- Animated DRS top airfoil flap (team accent paint + subtle emerald active glint)
        let drsGlow = scale3 (v.drs * 0.42) (vec3 0.05 0.95 0.52)
        in { base: pal.accent, specPow: 86.0, specStr: 0.85, coatStr: 0.55, reflStr: 0.32, emissive: drsGlow }
      5 ->
        -- Glowing FIA crimson rear ERS / rain LED & rear wing endplate light strips
        let pulse = 0.55 + 0.45 * Math.sin (params.time * 14.0)
            em = scale3 (1.6 + v.braking * 2.4 + pulse * 0.9) (vec3 1.0 0.05 0.03)
        in { base: vec3 0.45 0.02 0.02, specPow: 64.0, specStr: 0.6, coatStr: 0.3, reflStr: 0.15, emissive: em }
      6 ->
        -- Glossy metallic driver helmet with racing crown accent band
        let helmBand = Math.abs (vv - 0.50) < 0.08
            hCol = if helmBand then pal.accent else pal.stripe
        in { base: hCol, specPow: 160.0, specStr: 1.2, coatStr: 0.85, reflStr: 0.42, emissive: vec3 0.0 0.0 0.0 }
      7 ->
        -- Grounded under-car radial contact shadow plate
        { base: vec3 0.008 0.010 0.013, specPow: 4.0, specStr: 0.0, coatStr: 0.0, reflStr: 0.0, emissive: vec3 0.0 0.0 0.0 }
      8 ->
        -- Iridescent mirror helmet visor & broadcast T-Cam optical housing
        { base: vec3 0.02 0.05 0.11, specPow: 240.0, specStr: 1.8, coatStr: 1.1, reflStr: 0.85, emissive: vec3 0.0 0.0 0.0 }
      9 ->
        -- Front steering 10-spoke forged metallic alloy rim
        { base: vec3 0.44 0.47 0.52, specPow: 120.0, specStr: 1.45, coatStr: 0.5, reflStr: 0.48, emissive: vec3 0.0 0.0 0.0 }
      10 ->
        -- Rear 10-spoke forged metallic alloy rim + titanium exhaust tailpipe
        { base: vec3 0.46 0.49 0.54, specPow: 120.0, specStr: 1.45, coatStr: 0.5, reflStr: 0.48, emissive: vec3 0.0 0.0 0.0 }
      11 ->
        -- Front carbon-ceramic brake disc (incandescent cherry-orange glow under heavy braking!)
        let heat = scale3 (v.braking * 2.4) (vec3 1.0 0.24 0.03)
        in { base: vec3 0.16 0.17 0.19, specPow: 64.0, specStr: 0.75, coatStr: 0.0, reflStr: 0.18, emissive: heat }
      12 ->
        -- Rear carbon-ceramic brake disc (glows hot under braking)
        let heat = scale3 (v.braking * 2.0) (vec3 1.0 0.22 0.03)
        in { base: vec3 0.16 0.17 0.19, specPow: 64.0, specStr: 0.75, coatStr: 0.0, reflStr: 0.18, emissive: heat }
      _ ->
        -- Rich automotive dual-lobe metallic clearcoat F1 bodywork with sleek racing livery stripes!
        let
          centerPin = Math.abs (vv - 0.50) < 0.025 && u > 0.46 && u < 0.90
          sideAccent = Math.abs (vv - 0.74) < 0.042 && u > 0.28 && u < 0.68
          sideAccentL = Math.abs (vv - 0.26) < 0.042 && u > 0.28 && u < 0.68
          bodyCol =
            if centerPin then pal.stripe
            else if sideAccent || sideAccentL then pal.accent
            else pal.primary
        in
          { base: bodyCol, specPow: 46.0, specStr: 0.65, coatStr: 1.15, reflStr: 0.30, emissive: vec3 0.0 0.0 0.0 }

    -- Ground-proximity hemisphere AO darkens lower underfloor for crisp grounded weight
    ny = case n of Vec3 _ y _ -> y
    hemiAo = 0.56 + 0.44 * Math.clampF (ny * 0.5 + 0.5) 0.0 1.0
    lightCol = add3 sCol nightSpot
    diff = mul3 mat.base (add3 (scale3 ndotl lightCol) (scale3 hemiAo (add3 ambCol (scale3 0.45 nightSpot))))
    specBroad = scale3 (Math.pow ndoth mat.specPow * mat.specStr) lightCol
    specCoat = scale3 (Math.pow ndoth 210.0 * mat.coatStr) lightCol
    refl = scale3 (fresnel * mat.reflStr) skyRefl
    lit = add3 (add3 (add3 (add3 diff specBroad) specCoat) refl) mat.emissive
    col = toneMap (applyFog params v.worldPos lit)
    cr = case col of Vec3 r _ _ -> r
    cg = case col of Vec3 _ g _ -> g
    cb = case col of Vec3 _ _ b -> b
  in
    vec4 cr cg cb 1.0

-- | Seamless triangle-wave tile sampler inside `f1-atlas.jpg` (zero seam bleeding!).
sampleAtlasTile :: Texture2D -> Sampler -> Number -> Number -> Number -> Number -> Number -> Number -> Vec3
sampleAtlasTile atlas smp uRep vRep u0 v0 u1 v1 =
  let
    pad = 0.0048
    fu = 1.0 - Math.abs (Math.fract (uRep * 0.5) * 2.0 - 1.0)
    fv = 1.0 - Math.abs (Math.fract (vRep * 0.5) * 2.0 - 1.0)
    au = u0 + pad + fu * (u1 - u0 - pad * 2.0)
    av = v0 + pad + fv * (v1 - v0 - pad * 2.0)
    s = sample2D atlas smp (vec2 au av)
    sr = case s of Vec4 xr _ _ _ -> xr
    sg = case s of Vec4 _ xg _ _ -> xg
    sb = case s of Vec4 _ _ xb _ -> xb
  in
    pow3 (clamp3 (vec3 sr sg sb) (vec3 0.0 0.0 0.0) (vec3 1.0 1.0 1.0)) (vec3 2.2 2.2 2.2)

-- | Procedural 3D Grand Prix circuit `@vertex` shader with 3D beveled FIA apex kerbs.
vsTrack :: RenderParams -> TrackVertex -> TrackVaryings
vsTrack params v =
  let
    frame = trackFrame v.s
    -- Kind 0 = asphalt, Kind 5 = 3D raised beveled FIA kerbs, Kind 1 = gravel/grass runoff,
    -- Kind 2/3 = Armco/concrete safety wall, Kind 4 = expansive valley plain
    wallH = case v.kind of
      2 -> 1.42
      5 -> if Math.abs v.lat > 11.15 && Math.abs v.lat < 12.15 then 0.085 else 0.01
      _ -> 0.0
    hillLift = case v.kind of
      1 ->
        -- Slope outer grass embankment gently downward into the valley floor (zero floating shelves!)
        let excess = Math.maxF 0.0 (Math.abs v.lat - 16.0)
        in (-0.06) - Math.clampF (excess * 0.22) 0.0 2.6
      4 -> (-4.5)
      _ -> 0.0
    basePos = case v.kind of
      4 -> vec3 (v.s * 820.0) (-1.8) (v.lat * 820.0)
      _ -> add3 frame.pos (add3 (scale3 v.lat frame.right) (scale3 (wallH + hillLift) frame.up))
    wallSign = if v.lat >= 0.0 then (-1.0) else 1.0
    normal = case v.kind of
      2 -> scale3 wallSign frame.right
      3 -> scale3 wallSign frame.right
      4 -> vec3 0.0 1.0 0.0
      5 ->
        let kerbSlope = if Math.abs v.lat < 11.4 then (-wallSign) * 0.24 else wallSign * 0.14
        in normalize3 (add3 frame.up (scale3 kerbSlope frame.right))
      _ -> frame.up
    px = case basePos of Vec3 x _ _ -> x
    py = case basePos of Vec3 _ y _ -> y
    pz = case basePos of Vec3 _ _ z -> z
    clipPos = mulMat4Vec4 params.viewProj (vec4 px py pz 1.0)
  in
    { clipPos
    , worldPos: basePos
    , normal
    , s: v.s
    , lat: v.lat
    , curv: frame.curvature
    , kind: v.kind
    }

-- | Textured CC0 PBR Grand Prix track `@fragment` shader (`Texture2D` + `Sampler`):
-- | real photogrammetry racetrack asphalt, apex-hugging rubber groove, 20-car F1 starting grid,
-- | checkered Start/Finish line, 3D red/white FIA kerbs, gravel traps, manicured turf & barriers!
fsTrack :: RenderParams -> Texture2D -> Sampler -> TrackVaryings -> Vec4
fsTrack params atlas smp v =
  let
    n = normalize3 v.normal
    sDir = sunDirForTime params.timeOfDay
    sCol = sunColorForTime params.timeOfDay
    ambCol = ambientForTime params.timeOfDay
    ndotl = Math.maxF (dot3 n sDir) 0.0
    toCam = sub3 params.cameraPos v.worldPos
    viewDir = normalize3 toCam
    halfV = normalize3 (add3 sDir viewDir)
    ndoth = Math.maxF (dot3 n halfV) 0.0
    ndotv = Math.maxF (dot3 n viewDir) 0.0
    fresnel = Math.pow (1.0 - ndotv) 4.0

    absLat = Math.abs v.lat
    wx = case v.worldPos of Vec3 x _ _ -> x
    wz = case v.worldPos of Vec3 _ _ z -> z
    wy = case v.worldPos of Vec3 _ y _ -> y
    sMeters = v.s * 1520.0

    -- Sample real CC0 Poly Haven textures seamlessly across the circuit!
    asphaltTex = sampleAtlasTile atlas smp (sMeters * 0.22) (v.lat * 0.22) 0.0 0.0 0.5 0.5
    gravelTex = sampleAtlasTile atlas smp (sMeters * 0.25) (v.lat * 0.25) 0.5 0.0 1.0 0.5
    grassTex = sampleAtlasTile atlas smp (wx * 0.065) (wz * 0.065) 0.0 0.5 0.5 1.0
    wallTex = sampleAtlasTile atlas smp (sMeters * 0.20) (wy * 0.45) 0.75 0.5 1.0 0.75

    -- Checkered start/finish band around s = 0
    sNearStart = v.s < 0.0038 || v.s > 0.9962
    sStartDist = if v.s > 0.5 then (1.0 - v.s) * 1520.0 else v.s * 1520.0
    chkU = Math.floor (sStartDist * 1.15)
    chkV = Math.floor ((v.lat + 12.0) * 1.15)
    chkParity = Math.fract ((chkU + chkV) * 0.5)
    isCheckered = sNearStart && absLat < 10.45

    -- 20-car Formula 1 Starting Grid white bracket boxes (`s in [0.922, 0.990]`, staggered left/right!)
    inGridZone = v.s > 0.920 && v.s < 0.990 && absLat < 7.2
    gridSlot = Math.floor ((0.990 - v.s) * 142.0)
    slotFrac = Math.fract ((0.990 - v.s) * 142.0)
    slotSide = if Math.fract (gridSlot * 0.5) > 0.25 then 3.2 else (-3.2)
    dBoxX = Math.abs (v.lat - slotSide)
    isGridFront = inGridZone && slotFrac < 0.075 && dBoxX < 1.35
    isGridSide = inGridZone && slotFrac < 0.42 && Math.abs (dBoxX - 1.35) < 0.14
    isGridMark = isGridFront || isGridSide

    -- Alternating vivid red & white FIA apex kerbs along track borders
    kerbStripe = Math.fract (Math.floor (sMeters * 0.28) * 0.5) > 0.25
    isWhiteLine = absLat >= 10.32 && absLat < 10.82
    -- DRS activation white line at s ~ 0.065 & s ~ 0.52
    isDrsLine = (Math.abs (v.s - 0.065) < 0.0005 || Math.abs (v.s - 0.52) < 0.0005) && absLat < 10.35

    -- Overhead stadium floodlight pools at NightGP (aligned with the 32 stadium light towers!)
    lampPool = Math.pow (0.5 + 0.5 * Math.cos (v.s * 6.2831853 * 32.0)) 5.0
    nightBoost = case params.timeOfDay of
      NightGP _ -> scale3 (lampPool * 0.95 + 0.14) (vec3 0.90 0.95 1.02)
      _ -> vec3 0.0 0.0 0.0

    surf = case v.kind of
      4 ->
        -- Expansive lush circuit valley plain textured with CC0 leafy_grass
        let patch = 0.85 + 0.25 * Math.sin (wx * 0.018) * Math.cos (wz * 0.018)
        in { albedo: scale3 (patch * 0.85) grassTex, spec: 0.03, specPow: 12.0 }
      2 ->
        -- Trackside corrugated steel Armco barrier with crisp Grand Prix red/white/navy panels
        let panel = Math.fract (Math.floor (sMeters * 0.14) * 0.3333)
            pTint = if panel < 0.33 then vec3 0.98 0.12 0.14
                    else if panel < 0.66 then vec3 1.05 1.07 1.10
                    else vec3 0.12 0.34 0.82
        in { albedo: mul3 wallTex pTint, spec: 0.42, specPow: 36.0 }
      3 ->
        let panel = Math.fract (Math.floor (sMeters * 0.14) * 0.3333)
            pTint = if panel < 0.33 then vec3 0.98 0.12 0.14
                    else if panel < 0.66 then vec3 1.05 1.07 1.10
                    else vec3 0.12 0.34 0.82
        in { albedo: mul3 wallTex pTint, spec: 0.42, specPow: 36.0 }
      5 ->
        -- 3D beveled FIA sawtooth kerbs with real asphalt aggregate texture
        let kCol = if kerbStripe then vec3 0.88 0.05 0.06 else vec3 0.95 0.96 0.98
            kGrain = add3 (scale3 0.35 asphaltTex) (vec3 0.72 0.72 0.72)
        in { albedo: mul3 kCol kGrain, spec: 0.26, specPow: 24.0 }
      1 ->
        -- Real CC0 gravel trap pebbles transitioning smoothly into manicured striped circuit turf
        if absLat < 18.6 then
          let rake = 0.90 + 0.12 * Math.sin (absLat * 6.5)
          in { albedo: scale3 rake gravelTex, spec: 0.06, specPow: 14.0 }
        else
          let mow = 0.84 + 0.24 * Math.sin (sMeters * 0.38)
          in { albedo: scale3 mow grassTex, spec: 0.05, specPow: 16.0 }
      _ ->
        -- Real CC0 racetrack tarmac with curvature-hugging rubber racing line + grid markings!
        if isCheckered then
          let c = if chkParity > 0.25 then vec3 0.95 0.96 0.98 else vec3 0.025 0.028 0.032
          in { albedo: c, spec: 0.32, specPow: 32.0 }
        else if isWhiteLine || isGridMark || isDrsLine then
          let paint = add3 (scale3 0.30 asphaltTex) (vec3 0.82 0.84 0.86)
          in { albedo: paint, spec: 0.34, specPow: 34.0 }
        else
          let
            -- Authentic dark rubbered-in racing line shifting smoothly toward corner apexes!
            apexLat = Math.clampF (v.curv * (-1250.0)) (-7.4) 7.4
            dLine = Math.abs (v.lat - apexLat)
            rubber = Math.exp (negate (dLine * dLine * 0.16)) * 0.52
            tarmac = scale3 (1.68 - rubber) asphaltTex
            -- Polished rubber line catches extra specular sheen from low sun & stadium floodlights!
            specAmt = 0.28 + rubber * 0.62 + fresnel * 0.26
          in
            { albedo: tarmac, spec: specAmt, specPow: 38.0 + rubber * 40.0 }

    lightCol = add3 sCol nightBoost
    diff = mul3 surf.albedo (add3 (scale3 ndotl lightCol) (add3 ambCol (scale3 0.55 nightBoost)))
    spec = scale3 (Math.pow ndoth surf.specPow * surf.spec) lightCol
    lit = add3 diff spec
    col = toneMap (applyFog params v.worldPos lit)
    cr = case col of Vec3 r _ _ -> r
    cg = case col of Vec3 _ g _ -> g
    cb = case col of Vec3 _ _ b -> b
  in
    vec4 cr cg cb 1.0

-- | Procedurally instanced trackside architecture & CC0 photogrammetry props (`@builtin(instance_index)`):
-- | - iid == 0: unique world-space FIA Start Bridge, Race Control Tower, Pit Garages, 14 Grandstands & Hills
-- | - iid in [1..96]: 96 instanced CC0 Poly Haven photogrammetry trees (`island_tree_02`) lining the circuit
-- | - iid in [100..131]: 32 instanced sculpted FIA stadium floodlight towers
-- | - iid in [200..243]: 44 instanced CC0 Poly Haven photogrammetry FIA tire-barrier stacks (`old_tyre`)
vsScenery :: RenderParams -> Int -> SceneryVertex -> SceneryVaryings
vsScenery params iid v =
  let
    lx = case v.pos of Vec3 x _ _ -> x
    ly = case v.pos of Vec3 _ y _ -> y
    lz = case v.pos of Vec3 _ _ z -> z
    nx = case v.normal of Vec3 x _ _ -> x
    ny = case v.normal of Vec3 _ y _ -> y
    nz = case v.normal of Vec3 _ _ z -> z

    placed =
      if iid == 0 then
        -- Unique world-space baked architecture (bridge, pits, grandstands, hills)
        { wPos: v.pos, wNorm: v.normal }
      else if iid < 100 then
        -- 96 instanced CC0 Poly Haven photogrammetry trees grounded firmly along the outer circuit perimeter!
        let
          ti = Int.toNumber (iid - 1)
          -- Span s in [0.04, 0.90] so trees frame the circuit forest without clipping the Pit Complex / Start Bridge
          s = 0.04 + (ti / 96.0) * 0.86 + driverHash (ti * 1.91) * 0.005
          frame = trackFrame s
          -- Always place on the convex outside of bends so trees NEVER intrude into inner chicanes!
          outSide = if frame.curvature >= 0.0 then (-1.0) else 1.0
          dist = 38.0 + driverHash (ti * 5.43 + 7.0) * 44.0
          sc = 4.2 + driverHash (ti * 7.13 + 1.0) * 3.0
          yaw = driverHash (ti * 11.3 + 4.0) * 6.2831853
          cy = Math.cos yaw
          sy = Math.sin yaw
          sway = if v.partId == 9 then Math.sin (params.time * 1.6 + ti + ly) * 0.05 else 0.0
          rx = (lx * cy + lz * sy + sway) * sc
          rz = ((-lx) * sy + lz * cy) * sc
          ry = ly * sc
          rnx = nx * cy + nz * sy
          rnz = (-nx) * sy + nz * cy
          fpx = case frame.pos of Vec3 x _ _ -> x
          fpz = case frame.pos of Vec3 _ _ z -> z
          rxDir = case frame.right of Vec3 x _ _ -> x
          rzDir = case frame.right of Vec3 _ _ z -> z
          tx = fpx + rxDir * (outSide * dist)
          tz = fpz + rzDir * (outSide * dist)
          -- Root firmly into the valley plain (`y = -2.2`) so zero trees ever float in midair!
          ty = -2.35
        in
          { wPos: vec3 (tx + rx) (ty + ry) (tz + rz), wNorm: normalize3 (vec3 rnx ny rnz) }
      else if iid < 200 then
        -- 32 sculpted FIA stadium floodlight towers evenly lighting the circuit!
        let
          li = Int.toNumber (iid - 100)
          s = Math.fract ((li + 0.5) / 32.0)
          frame = trackFrame s
          outSide = if frame.curvature >= 0.0 then (-1.0) else 1.0
          px = outSide * 16.8 + lx * outSide
          py = ly
          pz = lz
          wPos = add3 frame.pos (add3 (scale3 px frame.right) (add3 (scale3 py frame.up) (scale3 pz frame.fwd)))
          wNorm = normalize3 (add3 (scale3 (nx * outSide) frame.right) (add3 (scale3 ny frame.up) (scale3 nz frame.fwd)))
        in
          { wPos, wNorm }
      else
        -- 44 CC0 Poly Haven photogrammetry FIA tire-barrier stacks lining outer corner apexes!
        let
          wi = Int.toNumber (iid - 200)
          s = Math.fract (wi / 44.0 + 0.011)
          frame = trackFrame s
          outSide = if frame.curvature >= 0.0 then (-1.0) else 1.0
          px = outSide * 15.0 + lx * outSide
          py = ly
          pz = lz
          wPos = add3 frame.pos (add3 (scale3 px frame.right) (add3 (scale3 py frame.up) (scale3 pz frame.fwd)))
          wNorm = normalize3 (add3 (scale3 (nx * outSide) frame.right) (add3 (scale3 ny frame.up) (scale3 nz frame.fwd)))
        in
          { wPos, wNorm }

    wx = case placed.wPos of Vec3 x _ _ -> x
    wy = case placed.wPos of Vec3 _ y _ -> y
    wz = case placed.wPos of Vec3 _ _ z -> z
    clipPos = mulMat4Vec4 params.viewProj (vec4 wx wy wz 1.0)
  in
    { clipPos
    , worldPos: placed.wPos
    , normal: placed.wNorm
    , uv: v.uv
    , tint: v.tint
    , partId: v.partId
    }

-- | Textured CC0 PBR circuit scenery & photogrammetry prop shader (`Texture2D` + `Sampler`):
-- | concrete grandstands + colorful spectators, metallic roof trusses, blazing FIA start lights
-- | & stadium floodlights, glass control tower, CC0 tire stacks & 96 backlit 3D trees!
fsScenery :: RenderParams -> Texture2D -> Sampler -> SceneryVaryings -> Vec4
fsScenery params atlas smp v =
  let
    rawN = normalize3 v.normal
    viewDir = normalize3 (sub3 params.cameraPos v.worldPos)
    n = case v.partId of
      9 -> if dot3 rawN viewDir < 0.0 then scale3 (-1.0) rawN else rawN
      _ -> rawN
    sDir = sunDirForTime params.timeOfDay
    sCol = sunColorForTime params.timeOfDay
    ambCol = ambientForTime params.timeOfDay
    ndotl = Math.maxF (dot3 n sDir) 0.0
    ndotv = Math.maxF (dot3 n viewDir) 0.0
    fresnel = Math.pow (1.0 - ndotv) 3.5
    wy = case v.worldPos of Vec3 _ y _ -> y
    wx = case v.worldPos of Vec3 x _ _ -> x
    wz = case v.worldPos of Vec3 _ _ z -> z

    texS = sample2D atlas smp v.uv
    tr = case texS of Vec4 xr _ _ _ -> xr
    tg = case texS of Vec4 _ xg _ _ -> xg
    tb = case texS of Vec4 _ _ xb _ -> xb
    texLin = pow3 (clamp3 (vec3 tr tg tb) (vec3 0.0 0.0 0.0) (vec3 1.0 1.0 1.0)) (vec3 2.2 2.2 2.2)

    isNight = case params.timeOfDay of
      NightGP _ -> 1.0
      _ -> 0.0

    lit = case v.partId of
      5 ->
        -- Emissive FIA start lights, pit garage bays, and blazing NightGP stadium floodlights!
        let boost = 1.25 + isNight * 2.2
        in scale3 boost v.tint
      6 ->
        -- Sky-reflective tinted architectural glass (Race Control Tower & Paddock Club)
        let
          reflDir = reflect3 (scale3 (-1.0) viewDir) n
          skyRefl = skyColorForDir params.timeOfDay params.time reflDir
          interiorGlow = scale3 (isNight * 0.55) (vec3 1.0 0.85 0.58)
        in
          add3 (add3 (mul3 (scale3 0.25 v.tint) (add3 (scale3 ndotl sCol) ambCol)) (scale3 (0.35 + 0.60 * fresnel) skyRefl)) interiorGlow
      4 ->
        -- Colorful animated Formula 1 grandstand spectator crowd seated on concrete tiers!
        let
          seatHash = Math.fract (Math.sin (Math.floor (wx * 1.45) * 12.989 + Math.floor (wz * 1.45) * 78.233 + Math.floor (wy * 1.2) * 37.719) * 43758.54)
          crowdCol =
            if seatHash < 0.20 then vec3 0.82 0.08 0.10       -- Scuderia red fans
            else if seatHash < 0.38 then vec3 0.96 0.40 0.04  -- Papaya fans
            else if seatHash < 0.56 then vec3 0.10 0.38 0.84  -- Blue team fans
            else if seatHash < 0.72 then vec3 0.92 0.86 0.18  -- Yellow caps
            else if seatHash < 0.86 then vec3 0.86 0.88 0.92  -- White shirts
            else vec3 0.14 0.16 0.20                          -- Dark seats
          standLight = add3 (scale3 (ndotl * 0.9 + 0.18) sCol) (add3 ambCol (scale3 (isNight * 0.38) (vec3 0.9 0.94 1.0)))
        in
          mul3 crowdCol standLight
      9 ->
        -- Real 3D CC0 photogrammetry tree leaves (backlit sunlit emerald crown!)
        let
          albedo = mul3 texLin v.tint
          sunStep = Math.smoothstep (-0.28) 0.78 (dot3 n sDir)
          backlit = Math.pow (Math.maxF (dot3 viewDir (scale3 (-1.0) sDir)) 0.0) 2.5
          direct = scale3 (sunStep * 1.25 + 0.18) sCol
          translucency = scale3 (backlit * 0.45) sCol
        in
          mul3 albedo (add3 (add3 direct (scale3 1.15 ambCol)) translucency)
      10 ->
        -- Real CC0 photogrammetry FIA rubber tire-barrier stacks (`old_tyre`)
        let
          albedo = mul3 (add3 (scale3 0.75 texLin) (vec3 0.12 0.12 0.13)) v.tint
          halfV = normalize3 (add3 sDir viewDir)
          spec = scale3 (Math.pow (Math.maxF (dot3 n halfV) 0.0) 24.0 * 0.25) sCol
        in
          add3 (mul3 albedo (add3 (scale3 ndotl sCol) (add3 ambCol (scale3 (isNight * 0.32) (vec3 0.9 0.95 1.0))))) spec
      _ ->
        -- Concrete grandstands (1), corrugated metal canopies/masts (2), livery fascia (3), valley hills (7), tree bark (8)
        let
          albedo = mul3 texLin v.tint
          halfV = normalize3 (add3 sDir viewDir)
          specPow = case v.partId of
            2 -> 42.0
            3 -> 56.0
            _ -> 18.0
          specStr = case v.partId of
            2 -> 0.55
            3 -> 0.45
            _ -> 0.08
          spec = scale3 (Math.pow (Math.maxF (dot3 n halfV) 0.0) specPow * specStr) sCol
          -- Keep distant valley hills & forest trees dark under moonlight at NightGP (only stadium structures get floodlight fill!)
          isDistantNature = case v.partId of
            7 -> true
            8 -> true
            _ -> false
          nightFill = if isDistantNature then vec3 0.0 0.0 0.0 else scale3 (isNight * 0.24) (vec3 0.88 0.93 1.0)
          hillDim = if v.partId == 7 then (1.0 - isNight * 0.65) else 1.0
        in
          add3 (mul3 (scale3 hillDim albedo) (add3 (scale3 ndotl sCol) (add3 ambCol nightFill))) spec

    col = toneMap (applyFog params v.worldPos lit)
    cr = case col of Vec3 r _ _ -> r
    cg = case col of Vec3 _ g _ -> g
    cb = case col of Vec3 _ _ b -> b
  in
    vec4 cr cg cb 1.0

-- | Fullscreen `@fragment` sky backdrop sharing `RenderParams` + `TimeOfDay` ADT.
shadeSky :: RenderParams -> Vec2 -> Vec4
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
    col = toneMap (skyColorForDir params.timeOfDay params.time rd)
    cr = case col of Vec3 r _ _ -> r
    cg = case col of Vec3 _ g _ -> g
    cb = case col of Vec3 _ _ b -> b
  in
    vec4 cr cg cb 1.0
