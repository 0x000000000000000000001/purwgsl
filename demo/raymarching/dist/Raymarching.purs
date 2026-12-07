module Raymarching
  ( Scene(..)
  , Look(..)
  , Params
  , Hit
  , class Sdf
  , evalSdf
  , Sphere(..)
  , Torus(..)
  , RoundBox(..)
  , shadePixel
  , mapScene
  , raymarch
  ) where

import Prelude

import Data.Int as Int
import Data.Maybe (Maybe(..))
import Purwgsl.Math as Math
import Purwgsl.Vec
  ( Vec2(..)
  , Vec3(..)
  , Vec4
  , abs3
  , add3
  , clamp3
  , cross3
  , dot3
  , length2
  , length3
  , max3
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

-- | Polymorphic SDF typeclass — monomorphized at compile time by PBO so zero
-- | dictionary passing remains in the generated WGSL shader.
class Sdf a where
  evalSdf :: a -> Vec3 -> Number

data Sphere = Sphere Vec3 Number

data Torus = Torus Vec3 Number Number

data RoundBox = RoundBox Vec3 Vec3 Number

instance Sdf Sphere where
  evalSdf (Sphere center radius) p =
    length3 (sub3 p center) - radius

instance Sdf Torus where
  evalSdf (Torus center major minor) p =
    let
      q = sub3 p center
      qx = case q of Vec3 x _ _ -> x
      qy = case q of Vec3 _ y _ -> y
      qz = case q of Vec3 _ _ z -> z
      ring = length2 (vec2 qx qz) - major
    in
      length2 (vec2 ring qy) - minor

instance Sdf RoundBox where
  evalSdf (RoundBox center halfSize radius) p =
    let
      q = sub3 (abs3 (sub3 p center)) halfSize
      qx = case q of Vec3 x _ _ -> x
      qy = case q of Vec3 _ y _ -> y
      qz = case q of Vec3 _ _ z -> z
      outside = length3 (max3 q (vec3 0.0 0.0 0.0))
      inside = Math.minF (Math.maxF qx (Math.maxF qy qz)) 0.0
    in
      outside + inside - radius

-- | Selectable 3D Signed Distance Field worlds compiled to a tagged WGSL struct.
data Scene
  = OrbitalMorph Number
  | TwistedTorus Number Number
  | CarvedMonolith Number
  | SolarAtom Number

-- | Material / lighting aesthetic compiled to a tagged WGSL struct.
data Look
  = LiquidChrome Vec3 Number
  | Iridescent Number
  | StudioCeramic Vec3
  | CyberNeon Vec3 Vec3

-- | Uniform parameters passed from JS host to the compiled `@fragment` shader.
type Params =
  { scene :: Scene
  , look :: Look
  , resolution :: Vec2
  , cameraPos :: Vec3
  , cameraTarget :: Vec3
  , time :: Number
  , blend :: Number
  , reflectStrength :: Number
  }

-- | Raymarch intersection result wrapped in standard `Data.Maybe.Maybe Hit`.
type Hit =
  { dist :: Number
  , pos :: Vec3
  , matId :: Int
  }

type Sample =
  { d :: Number
  , matId :: Int
  }

-- | Polynomial smooth minimum (Inigo Quilez) for liquid organic blending.
smin :: Number -> Number -> Number -> Number
smin a b k =
  let
    h = Math.clampF (0.5 + 0.5 * (b - a) / k) 0.0 1.0
  in
    Math.mix b a h - k * h * (1.0 - h)

-- | Smooth subtraction for CSG carving.
smax :: Number -> Number -> Number -> Number
smax a b k = negate (smin (negate a) (negate b) k)

rotY :: Number -> Vec3 -> Vec3
rotY a (Vec3 x y z) =
  let
    c = Math.cos a
    s = Math.sin a
  in
    vec3 (c * x + s * z) y (negate s * x + c * z)

rotX :: Number -> Vec3 -> Vec3
rotX a (Vec3 x y z) =
  let
    c = Math.cos a
    s = Math.sin a
  in
    vec3 x (c * y - s * z) (s * y + c * z)

rotZ :: Number -> Vec3 -> Vec3
rotZ a (Vec3 x y z) =
  let
    c = Math.cos a
    s = Math.sin a
  in
    vec3 (c * x - s * y) (s * x + c * y) z

-- | Generic polymorphic helper combining any two `Sdf` shapes with smooth union.
smoothUnionSdf :: forall a b. Sdf a => Sdf b => Number -> a -> b -> Vec3 -> Number
smoothUnionSdf k a b p = smin (evalSdf a p) (evalSdf b p) k

pickClosest :: Sample -> Sample -> Sample
pickClosest a b = if a.d < b.d then a else b

-- | Evaluate the active 3D scene SDF at point `p`.
mapScene :: Params -> Vec3 -> Sample
mapScene params p =
  let
    py = case p of Vec3 _ y _ -> y
    floorSample = { d: py + 1.15, matId: 0 }
    t = params.time
    k = Math.maxF 0.02 params.blend
    heroSample = case params.scene of
      OrbitalMorph speed ->
        let
          phase = t * speed
          core = Sphere (vec3 0.0 (0.15 + Math.sin phase * 0.14) 0.0) 0.62
          sat1 = Sphere (vec3 (Math.cos phase * 0.95) (0.2 + Math.sin (phase * 1.4) * 0.35) (Math.sin phase * 0.95)) 0.34
          sat2 = Sphere (vec3 (Math.cos (phase * 0.7 + 2.1) * 1.05) (0.05 + Math.cos (phase * 1.1) * 0.3) (Math.sin (phase * 0.7 + 2.1) * 1.05)) 0.28
          qRing = rotX (0.45 + Math.sin (phase * 0.6) * 0.25) (rotY (phase * 0.5) (sub3 p (vec3 0.0 0.15 0.0)))
          ring = Torus (vec3 0.0 0.0 0.0) 1.12 0.11
          dBlob = smin (smoothUnionSdf k core sat1 p) (evalSdf sat2 p) k
          dRing = evalSdf ring qRing
        in
          pickClosest { d: dBlob, matId: 1 } { d: dRing, matId: 2 }

      TwistedTorus twist speed ->
        let
          phase = t * speed
          q0 = rotY (phase * 0.55) (rotX (phase * 0.35) (sub3 p (vec3 0.0 0.12 0.0)))
          qy = case q0 of Vec3 _ y _ -> y
          qTwisted = rotY (qy * twist + phase * 0.4) q0
          torus1 = Torus (vec3 0.0 0.0 0.0) 0.88 0.24
          torus2 = Torus (vec3 0.0 0.0 0.0) 0.88 0.14
          dMain = evalSdf torus1 qTwisted
          dCross = evalSdf torus2 (rotZ 1.5707963 qTwisted)
          dCore = evalSdf (Sphere (vec3 0.0 0.12 0.0) (0.34 + 0.05 * Math.sin (phase * 2.0))) p
          dCombined = smin dMain dCross k
        in
          pickClosest { d: dCombined, matId: 1 } { d: dCore, matId: 2 }

      CarvedMonolith speed ->
        let
          phase = t * speed
          q = rotY (phase * 0.45) (sub3 p (vec3 0.0 0.08 0.0))
          box = RoundBox (vec3 0.0 0.0 0.0) (vec3 0.68 0.68 0.68) 0.12
          cutSphere = Sphere (vec3 0.0 0.0 0.0) (0.86 + 0.08 * Math.sin (phase * 1.3))
          dShell = smax (evalSdf box q) (negate (evalSdf cutSphere q)) (k * 0.45)
          innerOrb = Sphere (vec3 0.0 (0.08 + Math.sin (phase * 1.8) * 0.12) 0.0) 0.36
          dOrb = evalSdf innerOrb p
        in
          pickClosest { d: dShell, matId: 1 } { d: dOrb, matId: 2 }

      SolarAtom speed ->
        let
          phase = t * speed
          nucleus = Sphere (vec3 0.0 0.15 0.0) (0.42 + 0.04 * Math.sin (phase * 2.4))
          pRel = sub3 p (vec3 0.0 0.15 0.0)
          r1 = evalSdf (Torus (vec3 0.0 0.0 0.0) 1.05 0.055) (rotX 0.95 (rotY phase pRel))
          r2 = evalSdf (Torus (vec3 0.0 0.0 0.0) 1.05 0.055) (rotZ 0.95 (rotY (phase * 0.8 + 2.094) pRel))
          r3 = evalSdf (Torus (vec3 0.0 0.0 0.0) 1.05 0.055) (rotX (negate 0.95) (rotZ (phase * 0.7 + 4.188) pRel))
          dRings = Math.minF r1 (Math.minF r2 r3)
          dNuc = evalSdf nucleus p
        in
          pickClosest { d: dNuc, matId: 2 } { d: dRings, matId: 1 }
  in
    pickClosest floorSample heroSample

mapDist :: Params -> Vec3 -> Number
mapDist params p = (mapScene params p).d

-- | Tail-recursive sphere-tracing loop compiled directly to WGSL `loop { ... continue; }`.
-- | Returns polymorphic `Maybe Hit` (`Just hit` on surface intersection, `Nothing` on sky).
raymarch :: Params -> Vec3 -> Vec3 -> Int -> Number -> Maybe Hit
raymarch params ro rd maxSteps maxDist =
  let
    go i t =
      if i >= maxSteps || t > maxDist then
        Nothing
      else
        let
          p = add3 ro (scale3 t rd)
          s = mapScene params p
          eps = 0.0012 * Math.maxF 1.0 t
        in
          if s.d < eps then
            Just { dist: t, pos: p, matId: s.matId }
          else
            go (i + 1) (t + s.d * 0.92)
  in
    go 0 0.02

-- | Tetrahedron finite-difference surface normal (4 SDF evaluations).
calcNormal :: Params -> Vec3 -> Vec3
calcNormal params p =
  let
    e = 0.0015
    k1 = vec3 1.0 (-1.0) (-1.0)
    k2 = vec3 (-1.0) (-1.0) 1.0
    k3 = vec3 (-1.0) 1.0 (-1.0)
    k4 = vec3 1.0 1.0 1.0
    s1 = scale3 (mapDist params (add3 p (scale3 e k1))) k1
    s2 = scale3 (mapDist params (add3 p (scale3 e k2))) k2
    s3 = scale3 (mapDist params (add3 p (scale3 e k3))) k3
    s4 = scale3 (mapDist params (add3 p (scale3 e k4))) k4
  in
    normalize3 (add3 (add3 s1 s2) (add3 s3 s4))

-- | Tail-recursive Inigo Quilez penumbra soft shadows compiled to WGSL `loop`.
calcSoftShadow :: Params -> Vec3 -> Vec3 -> Number -> Number -> Number
calcSoftShadow params ro rd maxDist hardness =
  let
    go i t res =
      if i >= 28 || t >= maxDist then
        Math.clampF res 0.0 1.0
      else
        let
          h = mapDist params (add3 ro (scale3 t rd))
        in
          if h < 0.001 then
            0.0
          else
            let
              res' = Math.minF res (hardness * h / t)
              stepLen = Math.clampF h 0.02 0.35
            in
              go (i + 1) (t + stepLen) res'
  in
    go 0 0.03 1.0

-- | Tail-recursive 4-sample SDF ambient occlusion.
calcAO :: Params -> Vec3 -> Vec3 -> Number
calcAO params p n =
  let
    go i occ sca =
      if i >= 4 then
        Math.clampF (1.0 - 2.6 * occ) 0.12 1.0
      else
        let
          h = 0.04 + 0.14 * Int.toNumber i
          d = mapDist params (add3 p (scale3 h n))
        in
          go (i + 1) (occ + (h - d) * sca) (sca * 0.72)
  in
    go 0 0.0 1.0

-- | Atmospheric studio gradient sky with directional sun halo.
skyColor :: Params -> Vec3 -> Vec3
skyColor params rd =
  let
    ry = case rd of Vec3 _ y _ -> y
    t = Math.clampF (ry * 0.5 + 0.5) 0.0 1.0
    horizonGlow = Math.pow (1.0 - Math.abs ry) 5.0
    baseSky = case params.look of
      LiquidChrome _ _ ->
        add3
          (mix3 (vec3 0.006 0.012 0.028) (vec3 0.032 0.085 0.19) (Math.pow t 0.85))
          (scale3 (horizonGlow * 0.16) (vec3 0.18 0.55 0.95))
      Iridescent _ ->
        add3
          (mix3 (vec3 0.010 0.006 0.026) (vec3 0.055 0.035 0.16) (Math.pow t 0.85))
          (scale3 (horizonGlow * 0.18) (vec3 0.55 0.25 0.90))
      StudioCeramic _ ->
        mix3 (vec3 0.035 0.042 0.062) (vec3 0.16 0.20 0.27) (Math.pow t 0.75)
      CyberNeon primary accent ->
        add3
          (mix3 (vec3 0.005 0.004 0.016) (scale3 0.09 accent) (Math.pow t 0.9))
          (scale3 (horizonGlow * 0.22) (mix3 accent primary 0.35))
    lightDir = normalize3 (vec3 0.55 0.72 0.42)
    sunAmt = Math.maxF (dot3 rd lightDir) 0.0
    sunGlow = scale3 (Math.pow sunAmt 24.0 * 0.65 + Math.pow sunAmt 160.0 * 1.8) (vec3 1.0 0.93 0.84)
  in
    add3 baseSky sunGlow

-- | Procedural cosine palette for iridescence (Inigo Quilez).
iridescentColor :: Number -> Vec3
iridescentColor phase =
  vec3
    (0.52 + 0.46 * Math.cos (6.28318 * (phase + 0.00)))
    (0.52 + 0.46 * Math.cos (6.28318 * (phase + 0.33)))
    (0.52 + 0.46 * Math.cos (6.28318 * (phase + 0.67)))

floorAlbedo :: Params -> Vec3 -> Vec3
floorAlbedo params p =
  let
    px = case p of Vec3 x _ _ -> x
    pz = case p of Vec3 _ _ z -> z
    fx = Math.floor (px * 1.25)
    fz = Math.floor (pz * 1.25)
    checker = Math.modF (fx + fz) 2.0
    gx = Math.abs (Math.fract (px * 1.25 + 0.5) - 0.5)
    gz = Math.abs (Math.fract (pz * 1.25 + 0.5) - 0.5)
    gridLine = 1.0 - Math.smoothstep 0.0 0.045 (Math.minF gx gz)
  in
    case params.look of
      CyberNeon _ accent ->
        add3 (mix3 (vec3 0.025 0.03 0.06) (vec3 0.05 0.06 0.11) checker) (scale3 (gridLine * 0.55) accent)
      StudioCeramic _ ->
        mix3 (vec3 0.16 0.18 0.22) (vec3 0.25 0.27 0.32) checker
      _ ->
        add3 (mix3 (vec3 0.015 0.022 0.042) (vec3 0.045 0.062 0.105) checker) (scale3 (gridLine * 0.14) (vec3 0.22 0.76 1.0))

-- | Shade a hit surface (direct lighting, soft shadows, AO, specular, Fresnel).
shadeSurface :: Params -> Vec3 -> Hit -> { color :: Vec3, reflectivity :: Number, normal :: Vec3 }
shadeSurface params rd hit =
  let
    n = calcNormal params hit.pos
    lightDir = normalize3 (vec3 0.55 0.72 0.42)
    rimDir = normalize3 (vec3 (-0.65) 0.35 (-0.65))
    viewDir = scale3 (-1.0) rd
    halfVec = normalize3 (add3 lightDir viewDir)
    ndotl = Math.maxF (dot3 n lightDir) 0.0
    ndotv = Math.maxF (dot3 n viewDir) 0.0
    fresnel = Math.pow (1.0 - ndotv) 4.0
    shadow = calcSoftShadow params (add3 hit.pos (scale3 0.012 n)) lightDir 8.0 14.0
    ao = calcAO params hit.pos n
    albedoAndSpec =
      if hit.matId == 0 then
        { albedo: floorAlbedo params hit.pos, specPow: 32.0, specStr: 0.35, refl: 0.24, emissive: vec3 0.0 0.0 0.0 }
      else
        case params.look of
          LiquidChrome tint rough ->
            let
              base = if hit.matId == 2 then vec3 0.92 0.58 0.22 else scale3 0.48 tint
              sp = Math.mix 180.0 28.0 rough
            in
              { albedo: base, specPow: sp, specStr: 1.65, refl: Math.mix 0.90 0.30 rough, emissive: vec3 0.0 0.0 0.0 }
          Iridescent shift ->
            let
              phase = ndotv * 0.85 + shift + params.time * 0.12 + (if hit.matId == 2 then 0.35 else 0.0)
            in
              { albedo: iridescentColor phase, specPow: 96.0, specStr: 1.1, refl: 0.65, emissive: scale3 (fresnel * 0.22) (iridescentColor (phase + 0.25)) }
          StudioCeramic baseCol ->
            let
              col = if hit.matId == 2 then vec3 0.96 0.46 0.32 else baseCol
            in
              { albedo: col, specPow: 48.0, specStr: 0.55, refl: 0.18, emissive: vec3 0.0 0.0 0.0 }
          CyberNeon primary accent ->
            let
              col = if hit.matId == 2 then accent else primary
              em = scale3 (0.18 + fresnel * 0.75) col
            in
              { albedo: scale3 0.35 col, specPow: 110.0, specStr: 1.2, refl: 0.58, emissive: em }
    spec = Math.pow (Math.maxF (dot3 n halfVec) 0.0) albedoAndSpec.specPow * albedoAndSpec.specStr * shadow
    diffuse = scale3 (ndotl * shadow * 1.15) albedoAndSpec.albedo
    hemi = scale3 (0.28 * ao) (mul3 albedoAndSpec.albedo (vec3 0.55 0.72 1.0))
    rim = scale3 (Math.maxF (dot3 n rimDir) 0.0 * fresnel * 0.65) (vec3 0.38 0.78 1.0)
    direct = add3 (add3 (add3 diffuse hemi) (scale3 spec (vec3 1.0 0.97 0.92))) (add3 rim albedoAndSpec.emissive)
    -- Distance fog into sky
    fog = 1.0 - Math.exp (negate (hit.dist * hit.dist * 0.0085))
    fogged = mix3 direct (skyColor params rd) (Math.clampF fog 0.0 1.0)
    reflAmount = Math.clampF (albedoAndSpec.refl * (0.35 + 0.65 * fresnel) * params.reflectStrength) 0.0 0.92
  in
    { color: fogged, reflectivity: reflAmount, normal: n }

-- | Cheap single-bounce shading for secondary reflection rays.
shadeBounce :: Params -> Vec3 -> Hit -> Vec3
shadeBounce params rd hit =
  let
    n = calcNormal params hit.pos
    lightDir = normalize3 (vec3 0.55 0.72 0.42)
    ndotl = Math.maxF (dot3 n lightDir) 0.0
    albedo =
      if hit.matId == 0 then floorAlbedo params hit.pos
      else case params.look of
        LiquidChrome tint _ -> if hit.matId == 2 then vec3 0.95 0.65 0.35 else tint
        Iridescent shift -> iridescentColor (0.4 + shift + params.time * 0.12)
        StudioCeramic baseCol -> if hit.matId == 2 then vec3 0.96 0.46 0.32 else baseCol
        CyberNeon primary accent -> if hit.matId == 2 then accent else primary
    lit = add3 (scale3 (0.25 + ndotl * 0.95) albedo) (scale3 0.15 (skyColor params n))
    fog = 1.0 - Math.exp (negate (hit.dist * hit.dist * 0.014))
  in
    mix3 lit (skyColor params rd) (Math.clampF fog 0.0 1.0)

-- | ACES filmic tone mapping + sRGB gamma encoding.
toneMap :: Vec3 -> Vec3
toneMap x =
  let
    a = 2.51
    b = 0.03
    c = 2.43
    d = 0.59
    e = 0.14
    num = mul3 x (add3 (scale3 a x) (vec3 b b b))
    den = add3 (mul3 x (add3 (scale3 c x) (vec3 d d d))) (vec3 e e e)
    rx = case num of Vec3 vx _ _ -> vx
    ry = case num of Vec3 _ vy _ -> vy
    rz = case num of Vec3 _ _ vz -> vz
    dx = case den of Vec3 vx _ _ -> vx
    dy = case den of Vec3 _ vy _ -> vy
    dz = case den of Vec3 _ _ vz -> vz
    mapped = clamp3 (vec3 (rx / dx) (ry / dy) (rz / dz)) (vec3 0.0 0.0 0.0) (vec3 1.0 1.0 1.0)
  in
    pow3 mapped (vec3 0.454545 0.454545 0.454545)

-- | Pure pixel shader executed BOTH on CPU (PureScript JS -> Canvas ImageData)
-- | and on GPU (compiled directly to WebGPU `@vertex` + `@fragment` WGSL by `purwgsl`).
shadePixel :: Params -> Vec2 -> Vec4
shadePixel params uv =
  let
    u = case uv of Vec2 x _ -> x
    v = case uv of Vec2 _ y -> y
    resW = case params.resolution of Vec2 w _ -> w
    resH = case params.resolution of Vec2 _ h -> h
    aspect = resW / Math.maxF 1.0 resH
    px = (u * 2.0 - 1.0) * aspect
    py = 1.0 - v * 2.0
    -- Camera look-at orthonormal basis
    fwd = normalize3 (sub3 params.cameraTarget params.cameraPos)
    right = normalize3 (cross3 fwd (vec3 0.0 1.0 0.0))
    up = cross3 right fwd
    rd = normalize3 (add3 (add3 (scale3 px right) (scale3 py up)) (scale3 1.65 fwd))
    rawColor = case raymarch params params.cameraPos rd 72 22.0 of
      Nothing ->
        skyColor params rd
      Just hit ->
        let
          shaded = shadeSurface params rd hit
        in
          if shaded.reflectivity > 0.02 then
            let
              reflDir = reflect3 rd shaded.normal
              reflOrigin = add3 hit.pos (scale3 0.015 shaded.normal)
              reflCol = case raymarch params reflOrigin reflDir 36 14.0 of
                Nothing -> skyColor params reflDir
                Just hit2 -> shadeBounce params reflDir hit2
            in
              mix3 shaded.color reflCol shaded.reflectivity
          else
            shaded.color
    -- Subtle cinematic vignette
    dx = u - 0.5
    dy = v - 0.5
    vig = 1.0 - (dx * dx + dy * dy) * 0.42
    finalCol = toneMap (scale3 (Math.clampF vig 0.65 1.0) rawColor)
    cr = case finalCol of Vec3 r _ _ -> r
    cg = case finalCol of Vec3 _ g _ -> g
    cb = case finalCol of Vec3 _ _ b -> b
  in
    vec4 cr cg cb 1.0
