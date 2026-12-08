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
  ) where

import Prelude

import Data.Int as Int
import Purwgsl.Buffer as Buffer
import Purwgsl.Mat (Mat4, mulMat4Vec4)
import Purwgsl.Math as Math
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

-- | Local 3D F1 car mesh vertex input (`VERTEX_LAYOUT` auto-derived from TAST).
type CarVertex =
  { pos :: Vec3
  , normal :: Vec3
  , partId :: Int
  }

-- | Interpolants passed from instanced `vsCar` to `fsCar`.
type CarVaryings =
  { clipPos :: Vec4
  , worldPos :: Vec3
  , normal :: Vec3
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
  , kind :: Int
  }

-- | Unit box vertex input for procedurally instanced grandstands & floodlight arches.
type SceneryVertex =
  { pos :: Vec3
  , normal :: Vec3
  }

type SceneryVaryings =
  { clipPos :: Vec4
  , worldPos :: Vec3
  , normal :: Vec3
  , style :: Int
  , s :: Number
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
-- | overtake steering cues, and wheel-to-wheel collision repulsion.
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
        , pushLat: Math.clampF push (-12.0) 12.0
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
          dLat = olat - myLat
          absLat = Math.abs dLat
          -- Slipstream towing zone: 4m to 28m directly behind another F1 car
          inDraft = longMeters > 4.0 && longMeters < 28.0 && absLat < 2.4
          draftAdd = if inDraft then (1.0 - (longMeters - 4.0) / 24.0) * 0.65 else 0.0
          -- Look-ahead overtake avoidance when closing fast on a car ahead
          closing = longMeters > 2.0 && longMeters < 20.0 && absLat < 3.4 && mySpeed > (ospd - 2.0)
          avoidDir = if dLat >= 0.0 then (-1.0) else 1.0
          avoidW = if closing then (1.0 - longMeters / 20.0) * 0.95 else 0.0
          brakeAdd = if longMeters > 2.0 && longMeters < 7.5 && absLat < 1.9 && mySpeed > ospd then 0.65 else 0.0
          -- Soft wheel-to-wheel side collision deflection
          closeLong = Math.abs longMeters < 4.6
          closeSide = absLat < 2.15
          pushDir = if dLat >= 0.0 then (-1.0) else 1.0
          pushAdd = if closeLong && closeSide then pushDir * (2.15 - absLat) * 9.0 else 0.0
        in
          go (i + 1) (draft + draftAdd) (steerAv + avoidDir * avoidW) (brakeAv + brakeAdd) (push + pushAdd)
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
          -- Responsive speed-sensitive F1 steering
          steerNorm = Math.clampF params.steerInput (-1.0) 1.0
          steerEff = steerNorm * (0.65 + 0.35 * Math.clampF (spd1 / 38.0) 0.0 1.0)
          latVel = steerEff * Math.minF 23.0 (spd1 * 0.36) + traffic.pushLat
          latRaw = lat0 + latVel * dt
          hitWall = Math.abs latRaw > 14.2
          lat1 = Math.clampF latRaw (-14.2) 14.2
          spdFinal = if hitWall then spd1 * 0.84 else spd1
          steerVis = steerNorm * 0.38
          headingVis = Math.clampF (steerNorm * 0.16) (-0.28) 0.28
        in
          { speed: spdFinal, lat: lat1, heading: headingVis, steer: steerVis, drs: drsOpen }
      else
        let
          fi = Int.toNumber idx
          skill = 0.86 + driverHash (fi * 1.37) * 0.24
          prefLane = (driverHash (fi * 3.11 + 5.0) * 2.0 - 1.0) * 7.8
          -- Hug inside apex in corners, weave to overtake traffic on straights
          apexLine = Math.clampF (frame.curvature * (-1250.0)) (-8.2) 8.2
          weave = Math.sin (params.time * (0.45 + driverHash (fi * 2.1) * 0.4) + fi) * 1.4 * modeCfg.aggr
          targetLat = Math.clampF (prefLane * 0.42 + apexLine * 0.58 + weave + traffic.steerAvoid * 5.8) (-9.6) 9.6
          latErr = targetLat - lat0
          latStep = Math.clampF (latErr * (2.2 * modeCfg.aggr) + traffic.pushLat) (-15.0) 15.0
          lat1 = Math.clampF (lat0 + latStep * dt) (-13.6) 13.6
          -- Brake smoothly for tighter corners, open DRS on fast straights
          cornerTarget = Math.clampF (95.0 - absCurv * 5200.0) 44.0 95.0
          aiDrs = if absCurv < 0.0022 && traffic.brakeAvoid < 0.1 && modeCfg.limitSpd > 70.0 then 1.0 else 0.0
          baseTarget = Math.minF modeCfg.limitSpd (cornerTarget * skill * modeCfg.paceScale + traffic.draft * 9.0 + aiDrs * 6.5)
          desiredSpd = baseTarget * (1.0 - traffic.brakeAvoid * 0.32)
          spdErr = desiredSpd - spd0
          accelLim = if spdErr >= 0.0 then 22.0 else 42.0
          spd1 = Math.clampF (spd0 + Math.clampF (spdErr * 2.8) (negate accelLim) accelLim * dt) 18.0 105.0
          steerVis = Math.clampF (latStep * 0.035) (-0.36) 0.36
          headingVis = Math.clampF (latStep * 0.014) (-0.22) 0.22
        in
          { speed: spd1, lat: lat1, heading: headingVis, steer: steerVis, drs: aiDrs }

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

    -- Animate front wheel steering pivot (`partId == 2`)
    isFrontWheel = v.partId == 2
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
    braking = if spd < 52.0 && racer.drs < 0.1 then 1.0 else 0.0
  in
    { clipPos
    , worldPos
    , normal: worldN
    , team: racer.team
    , partId: v.partId
    , drs: racer.drs
    , braking
    }

-- | PBR-inspired Formula 1 metallic car shader with clearcoat sky reflections,
-- | carbon aero, Pirelli slick sidewalls, glowing DRS/ERS tail lights, and fog.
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
    fresnel = 0.04 + 0.96 * Math.pow (1.0 - ndotv) 5.0
    reflDir = reflect3 incDir n
    skyRefl = skyColorForDir params.timeOfDay params.time reflDir

    pal = teamPalette v.team

    mat =
      if v.partId == 1 then
        -- Woven carbon fiber wings, Halo & floor
        { base: vec3 0.055 0.060 0.070, specPow: 38.0, specStr: 0.45, reflStr: 0.25, emissive: vec3 0.0 0.0 0.0 }
      else if v.partId == 2 || v.partId == 3 then
        -- Matte rubber Pirelli slick tires
        { base: vec3 0.032 0.034 0.038, specPow: 16.0, specStr: 0.16, reflStr: 0.08, emissive: vec3 0.0 0.0 0.0 }
      else if v.partId == 4 then
        -- Rear DRS wing flap (team accent + cyan edge glint when DRS active)
        let drsGlow = scale3 (v.drs * 0.55) (vec3 0.05 0.95 0.52)
        in { base: pal.accent, specPow: 96.0, specStr: 0.95, reflStr: 0.55, emissive: drsGlow }
      else if v.partId == 5 then
        -- Glowing FIA red rear ERS / rain LED
        let pulse = 0.55 + 0.45 * Math.sin (params.time * 14.0)
            em = scale3 (1.6 + v.braking * 2.2 + pulse * 0.8) (vec3 1.0 0.06 0.04)
        in { base: vec3 0.45 0.02 0.02, specPow: 64.0, specStr: 0.6, reflStr: 0.2, emissive: em }
      else if v.partId == 6 then
        -- Metallic driver helmet + visor
        { base: pal.stripe, specPow: 160.0, specStr: 1.4, reflStr: 0.72, emissive: vec3 0.0 0.0 0.0 }
      else if v.partId == 7 then
        -- Grounded under-car contact shadow plate
        { base: vec3 0.012 0.014 0.018, specPow: 4.0, specStr: 0.0, reflStr: 0.0, emissive: vec3 0.0 0.0 0.0 }
      else
        -- Glossy metallic clearcoat F1 bodywork
        { base: pal.primary, specPow: 140.0, specStr: 1.35, reflStr: 0.65, emissive: vec3 0.0 0.0 0.0 }

    -- Ground-proximity AO darkens lower underfloor for grounded realism
    ny = case n of Vec3 _ y _ -> y
    hemiAo = 0.62 + 0.38 * Math.clampF (ny * 0.5 + 0.5) 0.0 1.0
    diff = mul3 mat.base (add3 (scale3 ndotl sCol) (scale3 hemiAo ambCol))
    spec = scale3 (Math.pow ndoth mat.specPow * mat.specStr) sCol
    refl = scale3 (fresnel * mat.reflStr) skyRefl
    lit = add3 (add3 (add3 diff spec) refl) mat.emissive
    col = toneMap (applyFog params v.worldPos lit)
    cr = case col of Vec3 r _ _ -> r
    cg = case col of Vec3 _ g _ -> g
    cb = case col of Vec3 _ _ b -> b
  in
    vec4 cr cg cb 1.0

-- | Procedural 3D Grand Prix circuit `@vertex` shader.
vsTrack :: RenderParams -> TrackVertex -> TrackVaryings
vsTrack params v =
  let
    frame = trackFrame v.s
    -- Kind 0 = track asphalt/kerbs, Kind 1 = grass/gravel runoff, Kind 2/3 = Armco safety wall, Kind 4 = valley ground skirt
    wallH = if v.kind == 2 then 1.35 else 0.0
    hillLift =
      if v.kind == 1 then
        let excess = Math.maxF 0.0 (Math.abs v.lat - 16.0)
        in Math.clampF (excess * 0.06) 0.0 0.75 - 0.06
      else if v.kind == 4 then (-4.5)
      else 0.0
    basePos =
      if v.kind == 4 then vec3 (v.s * 760.0) (-1.8) (v.lat * 760.0)
      else add3 frame.pos (add3 (scale3 v.lat frame.right) (scale3 (wallH + hillLift) frame.up))
    wallSign = if v.lat >= 0.0 then (-1.0) else 1.0
    normal =
      if v.kind == 2 || v.kind == 3 then scale3 wallSign frame.right
      else if v.kind == 4 then vec3 0.0 1.0 0.0
      else frame.up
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
    , kind: v.kind
    }

-- | Procedural 3D Grand Prix track `@fragment` shader: dark asphalt, rubber groove,
-- | red/white FIA apex kerbs, checkered Start/Finish line, gravel, grass & barriers.
fsTrack :: RenderParams -> TrackVaryings -> Vec4
fsTrack params v =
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

    absLat = Math.abs v.lat
    wx = case v.worldPos of Vec3 x _ _ -> x
    wz = case v.worldPos of Vec3 _ _ z -> z
    g1 = Math.fract (wx * 0.371 + wz * 0.523)
    g2 = Math.fract (wx * 0.739 - wz * 0.293)
    grain = Math.fract ((g1 + g2) * (g1 * 17.3 + g2 * 13.7 + 1.0))

    -- Checkered start/finish band around s = 0
    sNearStart = v.s < 0.0045 || v.s > 0.9955
    sStartDist = if v.s > 0.5 then (1.0 - v.s) * 1520.0 else v.s * 1520.0
    chkU = Math.floor (sStartDist * 0.95)
    chkV = Math.floor ((v.lat + 12.0) * 0.95)
    chkParity = Math.fract ((chkU + chkV) * 0.5)
    isCheckered = sNearStart && absLat < 10.6

    -- Alternating red & white FIA apex kerbs along track borders
    kerbStripe = Math.fract (Math.floor (v.s * 340.0) * 0.5) > 0.25
    isKerb = absLat >= 10.85 && absLat <= 12.35
    isWhiteLine = absLat >= 10.35 && absLat < 10.85
    isCenterDash = absLat < 0.14 && Math.fract (v.s * 110.0) < 0.42

    -- Subtle overhead stadium floodlight pools at NightGP
    lampPool = Math.pow (0.5 + 0.5 * Math.cos (v.s * 6.2831853 * 32.0)) 6.0
    nightBoost = case params.timeOfDay of
      NightGP _ -> scale3 (lampPool * 0.65) (vec3 0.88 0.94 1.0)
      _ -> vec3 0.0 0.0 0.0

    surf =
      if v.kind == 4 then
        -- Distant lush Grand Prix valley plain
        let patch = 0.5 + 0.5 * Math.sin (wx * 0.025) * Math.cos (wz * 0.025)
        in { albedo: mix3 (vec3 0.032 0.115 0.032) (vec3 0.055 0.155 0.042) patch, spec: 0.02 }
      else if v.kind == 2 || v.kind == 3 then
        -- Trackside Armco barrier with crisp Grand Prix red/white/blue chevron panels
        let panel = Math.fract (Math.floor (v.s * 180.0) * 0.3333)
            pCol = if panel < 0.33 then vec3 0.82 0.08 0.10
                   else if panel < 0.66 then vec3 0.86 0.88 0.92
                   else vec3 0.08 0.26 0.62
        in { albedo: pCol, spec: 0.35 }
      else if v.kind == 1 then
        -- Runoff gravel strip transitioning into rich circuit grass
        if absLat < 18.5 then
          { albedo: mix3 (vec3 0.44 0.41 0.36) (vec3 0.32 0.30 0.26) grain, spec: 0.05 }
        else
          let mow = 0.5 + 0.5 * Math.sin (v.s * 6.2831853 * 90.0)
          in { albedo: mix3 (vec3 0.055 0.165 0.045) (vec3 0.085 0.225 0.062) (mow * 0.6 + grain * 0.4), spec: 0.04 }
      else if isCheckered then
        let c = if chkParity > 0.25 then vec3 0.94 0.95 0.98 else vec3 0.04 0.04 0.05
        in { albedo: c, spec: 0.25 }
      else if isKerb then
        let c = if kerbStripe then vec3 0.88 0.07 0.07 else vec3 0.94 0.95 0.97
        in { albedo: c, spec: 0.22 }
      else if isWhiteLine then
        { albedo: vec3 0.92 0.94 0.96, spec: 0.24 }
      else
        -- Dark textured tarmac with darker rubbered-in racing grooves
        let groove = Math.exp (negate ((Math.abs (absLat - 3.6)) * 0.65)) * 0.22
            baseAsphalt = vec3 (0.085 - groove * 0.12 + grain * 0.018) (0.090 - groove * 0.12 + grain * 0.018) (0.100 - groove * 0.12 + grain * 0.020)
            marked = if isCenterDash then mix3 baseAsphalt (vec3 0.45 0.48 0.52) 0.45 else baseAsphalt
        in { albedo: marked, spec: 0.38 }

    diff = mul3 surf.albedo (add3 (scale3 ndotl sCol) (add3 ambCol nightBoost))
    spec = scale3 (Math.pow ndoth 28.0 * surf.spec) (add3 sCol nightBoost)
    lit = add3 diff spec
    col = toneMap (applyFog params v.worldPos lit)
    cr = case col of Vec3 r _ _ -> r
    cg = case col of Vec3 _ g _ -> g
    cb = case col of Vec3 _ _ b -> b
  in
    vec4 cr cg cb 1.0

-- | Procedurally instanced trackside architecture (`@builtin(instance_index)`):
-- | 16 complete 3-part overhead FIA gantries (48 instances) + 32 convex-outside grandstands = 80 instances!
vsScenery :: RenderParams -> Int -> SceneryVertex -> SceneryVaryings
vsScenery params iid v =
  let
    lx = case v.pos of Vec3 x _ _ -> x
    ly = case v.pos of Vec3 _ y _ -> y
    lz = case v.pos of Vec3 _ _ z -> z
    nx = case v.normal of Vec3 x _ _ -> x
    ny = case v.normal of Vec3 _ y _ -> y
    nz = case v.normal of Vec3 _ _ z -> z

    isGantry = iid < 48
    gIdx = iid / 3
    gPart = iid - gIdx * 3
    s =
      if isGantry then Int.toNumber gIdx / 16.0
      else Math.fract (Int.toNumber (iid - 48) / 32.0 + 0.015)
    frame = trackFrame s
    isStartGantry = gIdx == 0

    -- Always place grandstands on the convex OUTSIDE of each corner (never overlapping inside bends!)
    outSide = if frame.curvature >= 0.0 then (-1.0) else 1.0

    placed =
      if isGantry then
        if gPart == 0 then
          let beamW = 32.2
              beamH = if isStartGantry then 1.9 else 0.85
              beamD = if isStartGantry then 1.4 else 0.75
              style = if isStartGantry then 0 else 1
          in { px: lx * beamW, py: 8.2 + ly * beamH, pz: lz * beamD, style }
        else
          let legSide = if gPart == 1 then (-15.9) else 15.9
              legW = if isStartGantry then 0.95 else 0.65
          in { px: legSide + lx * legW, py: 4.2 + ly * 8.6, pz: lz * legW, style: 3 }
      else
        let latBase = outSide * 24.0
            px = latBase + lx * 8.0
            py = 3.0 + ly * 6.0
            pz = lz * 16.0
        in { px, py, pz, style: 2 }

    worldPos = add3 frame.pos (add3 (scale3 placed.px frame.right) (add3 (scale3 placed.py frame.up) (scale3 placed.pz frame.fwd)))
    worldN = normalize3 (add3 (scale3 nx frame.right) (add3 (scale3 ny frame.up) (scale3 nz frame.fwd)))
    wx = case worldPos of Vec3 x _ _ -> x
    wy = case worldPos of Vec3 _ y _ -> y
    wz = case worldPos of Vec3 _ _ z -> z
    clipPos = mulMat4Vec4 params.viewProj (vec4 wx wy wz 1.0)
  in
    { clipPos
    , worldPos
    , normal: worldN
    , style: placed.style
    , s
    }

fsScenery :: RenderParams -> SceneryVaryings -> Vec4
fsScenery params v =
  let
    n = normalize3 v.normal
    sDir = sunDirForTime params.timeOfDay
    sCol = sunColorForTime params.timeOfDay
    ambCol = ambientForTime params.timeOfDay
    ndotl = Math.maxF (dot3 n sDir) 0.0
    wy = case v.worldPos of Vec3 _ y _ -> y
    wx = case v.worldPos of Vec3 x _ _ -> x
    wz = case v.worldPos of Vec3 _ _ z -> z

    isNight = case params.timeOfDay of
      NightGP _ -> 1.0
      _ -> 0.0

    lit =
      if v.style == 0 then
        -- Iconic Start/Finish timing bridge: carbon truss + 5 FIA start light pods + cyan stripe
        let band = Math.fract ((wx + wz) * 0.22)
            isPod = band > 0.35 && band < 0.65
            podCol = if isPod then scale3 (1.1 + isNight * 1.4) (vec3 0.05 0.95 0.42) else vec3 0.04 0.06 0.10
            base = vec3 0.06 0.08 0.12
        in add3 (mul3 base (add3 (scale3 ndotl sCol) ambCol)) podCol
      else if v.style == 1 then
        -- Circuit light arches & sponsor banners
        let lampGlow = scale3 (0.18 + isNight * 1.85) (vec3 0.90 0.96 1.0)
            base = vec3 0.10 0.14 0.22
        in add3 (mul3 base (add3 (scale3 ndotl sCol) ambCol)) lampGlow
      else if v.style == 3 then
        -- Metallic gantry support columns
        mul3 (vec3 0.20 0.24 0.30) (add3 (scale3 ndotl sCol) ambCol)
      else
        -- Architectural Grand Prix grandstands (concrete tiers + subtle spectator dots + dark roof)
        let tier = Math.fract (wy * 0.85)
            seat = Math.fract ((wx * 0.85 + wz * 0.65))
            crowd =
              if seat < 0.25 then vec3 0.52 0.12 0.14
              else if seat < 0.5 then vec3 0.14 0.34 0.56
              else if seat < 0.75 then vec3 0.58 0.48 0.16
              else vec3 0.44 0.48 0.54
            albedo = if tier > 0.42 then crowd else vec3 0.16 0.18 0.22
        in mul3 albedo (add3 (scale3 ndotl sCol) ambCol)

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
