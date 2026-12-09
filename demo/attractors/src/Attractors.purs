module Attractors
  ( AttractorKind(..)
  , Seed
  , ClearParams
  , SplatParams
  , TonemapParams
  , clearBuffers
  , splatAttractor
  , tonemapAttractor
  , stepAttractor
  , module Purwgsl.Atomic
  , module Purwgsl.Random
  ) where

import Prelude

import Data.Int as Int
import Purwgsl.Atomic (AtomicU32Buffer)
import Purwgsl.Atomic as Atomic
import Purwgsl.Buffer as Buffer
import Purwgsl.Math as Math
import Purwgsl.Random (pcgHash, rand01, randRange)
import Purwgsl.Vec (Vec2(..), Vec3(..), Vec4(..), add3, clamp3, mix3, scale3, vec2, vec3, vec4)

-- | Strange attractor mathematical families compiled directly to WGSL `switch (params.kind.tag)`.
data AttractorKind
  = Clifford Number
  | PeterDeJong Number
  | Ikeda Number
  | Svensson Number

-- | Heterogeneous read-only per-thread seed struct (`@binding(4) var<storage, read> buf_in_0: array<Seed>`).
type Seed =
  { start :: Vec2
  , salt :: Int
  , weight :: Number
  }

-- | Uniforms for Pass 1 (`clearBuffers`): full clear (decayNum == 0) or silky atomic trail decay.
type ClearParams =
  { pixelCount :: Int
  , decayNum :: Int -- 0 = hard clear, 1..99 = multiplicative trail retention percentage
  }

-- | Uniforms for Pass 2 (`splatAttractor`): multi-million point atomic histogram accumulation.
type SplatParams =
  { kind :: AttractorKind
  , a :: Number
  , b :: Number
  , c :: Number
  , d :: Number
  , zoom :: Number
  , panX :: Number
  , panY :: Number
  , width :: Int
  , height :: Int
  , numThreads :: Int
  , itersPerThread :: Int
  , frameSeed :: Int
  }

-- | Uniforms for Pass 3 (`tonemapAttractor`): logarithmic HDR density veil + velocity palette tonemap.
type TonemapParams =
  { width :: Int
  , height :: Int
  , exposure :: Number
  , gamma :: Number
  , colorMix :: Number
  , glow :: Number
  }

-- =============================================================================
-- STRANGE ATTRACTOR ITERATION EQUATIONS (NATIVE WGSL `switch`)
-- =============================================================================

stepAttractor :: AttractorKind -> Number -> Number -> Number -> Number -> Number -> Number -> Vec2
stepAttractor kind a b c d x y = case kind of
  Clifford _ ->
    vec2
      (Math.sin (a * y) + c * Math.cos (a * x))
      (Math.sin (b * x) + d * Math.cos (b * y))
  PeterDeJong _ ->
    vec2
      (Math.sin (a * y) - Math.cos (b * x))
      (Math.sin (c * x) - Math.cos (d * y))
  Ikeda _ ->
    let
      r2 = x * x + y * y
      t = c - d / (1.0 + r2)
      ct = Math.cos t
      st = Math.sin t
    in
      vec2
        (1.0 + a * (x * ct - y * st))
        (b * (x * st + y * ct))
  Svensson _ ->
    vec2
      (d * Math.sin (a * x) - Math.sin (b * y))
      (c * Math.cos (a * x) + Math.cos (b * y))

-- =============================================================================
-- PASS 1: ATOMIC BUFFER CLEAR / MOTION-TRAIL DECAY (`atomicStore` / `atomicExchange`)
--   Bindings derived automatically:
--     @binding(0) u_params: ClearParams
--     @binding(1) buf_atomic_0: array<atomic<u32>> (histDensity)
--     @binding(2) buf_atomic_1: array<atomic<u32>> (histVelocity)
--     @binding(3) buf_atomic_2: array<atomic<u32>> (stats)
-- =============================================================================

clearBuffers
  :: ClearParams
  -> AtomicU32Buffer
  -> AtomicU32Buffer
  -> AtomicU32Buffer
  -> Int
  -> Unit
clearBuffers params histDensity histVelocity stats idx =
  let
    clearStats =
      if idx == 0 && Atomic.lengthU32 stats >= 4 then
        Atomic.doAtomic (Atomic.storeU32 stats 0 0)
          (Atomic.doAtomic (Atomic.storeU32 stats 1 0)
            (Atomic.doAtomic (Atomic.storeU32 stats 2 2147483647)
              (Atomic.storeU32 stats 3 0)))
      else
        unit
    clearPixel =
      if idx < params.pixelCount && idx < Atomic.lengthU32 histDensity then
        if params.decayNum <= 0 then
          Atomic.doAtomic (Atomic.storeU32 histDensity idx 0)
            (Atomic.storeU32 histVelocity idx 0)
        else
          let
            oldD = Atomic.loadU32 histDensity idx
            oldV = Atomic.loadU32 histVelocity idx
            newD = (oldD * params.decayNum) / 100
            newV = (oldV * params.decayNum) / 100
          in
            Atomic.doAtomic (Atomic.exchangeU32 histDensity idx newD)
              (Atomic.doAtomic (Atomic.exchangeU32 histVelocity idx newV) unit)
      else
        unit
  in
    Atomic.doAtomic clearStats clearPixel

-- =============================================================================
-- PASS 2: ATOMIC HISTOGRAM SPLAT (`atomicAdd`, `atomicMax`, `atomicMin`, `atomicCompareExchangeWeak`)
--   Multiple heterogeneous storage bindings derived automatically:
--     @binding(0) u_params: SplatParams
--     @binding(1) buf_atomic_0: array<atomic<u32>> (histDensity)
--     @binding(2) buf_atomic_1: array<atomic<u32>> (histVelocity)
--     @binding(3) buf_atomic_2: array<atomic<u32>> (stats: [maxDensity, totalHits, minHit, firstThread])
--     @binding(4) buf_in_0: array<Seed> (heterogeneous read-only seed buffer)
-- =============================================================================

runBurnIn :: AttractorKind -> Number -> Number -> Number -> Number -> Number -> Number -> Vec2
runBurnIn kind a b c d x0 y0 =
  go 0 x0 y0
  where
  go step x y =
    if step >= 16 then
      vec2 x y
    else
      let p = stepAttractor kind a b c d x y
      in case p of Vec2 nx ny -> go (step + 1) nx ny

splatAttractor
  :: SplatParams
  -> AtomicU32Buffer
  -> AtomicU32Buffer
  -> AtomicU32Buffer
  -> Array Seed
  -> Int
  -> Unit
splatAttractor params histDensity histVelocity stats seeds tid =
  if tid >= params.numThreads then
    unit
  else
    let
      seedCount = Buffer.length seeds
      seedIdx = if seedCount > 0 then tid - (tid / seedCount) * seedCount else 0
      seed = Buffer.index seeds seedIdx
      sx0 = case seed.start of Vec2 x _ -> x
      sy0 = case seed.start of Vec2 _ y -> y
      h1 = pcgHash (seed.salt + tid * 7919 + params.frameSeed * 104729)
      h2 = pcgHash (h1 + 1337)
      -- Subtle deterministic perturbation per frame/thread so orbits explore full fine structure
      xInit = sx0 + randRange h1 (-0.35) 0.35 * seed.weight
      yInit = sy0 + randRange h2 (-0.35) 0.35 * seed.weight
      settled = runBurnIn params.kind params.a params.b params.c params.d xInit yInit
      startX = case settled of Vec2 x _ -> x
      startY = case settled of Vec2 _ y -> y

      w = params.width
      h = params.height
      wF = Int.toNumber w
      hF = Int.toNumber h
      aspect = wF / Math.maxF 1.0 hF
      halfW = wF * 0.5
      halfH = hF * 0.5
      scaleY = halfH * params.zoom
      scaleX = scaleY / Math.maxF 0.0001 (if aspect < 1.0 then aspect else 1.0)
      histLen = Atomic.lengthU32 histDensity

      -- Main tail-recursive WGSL `loop`: splats `itersPerThread` points into atomic histogram
      go iter x y localMax localMin localHits =
        if iter >= params.itersPerThread then
          if localHits > 0 then
            Atomic.doAtomic (Atomic.maxU32 stats 0 localMax)
              (Atomic.doAtomic (Atomic.addU32 stats 1 localHits)
                (Atomic.doAtomic (Atomic.minU32 stats 2 localMin)
                  (Atomic.doAtomic (Atomic.casExchangedU32 stats 3 0 (tid + 1)) unit)))
          else
            unit
        else
          let
            nxt = stepAttractor params.kind params.a params.b params.c params.d x y
            nx = case nxt of Vec2 vx _ -> vx
            ny = case nxt of Vec2 _ vy -> vy
            dx = nx - x
            dy = ny - y
            speed = Math.sqrt (dx * dx + dy * dy)
            -- Quantize local jump speed to [1..64] so velocity sum never overflows i32/u32
            velBin = Int.floor (Math.clampF (speed * 16.0) 1.0 64.0)
            px = Int.floor (halfW + (nx - params.panX) * scaleX)
            py = Int.floor (halfH - (ny - params.panY) * scaleY)
          in
            if px >= 0 && px < w && py >= 0 && py < h then
              let
                pixIdx = py * w + px
              in
                if pixIdx >= 0 && pixIdx < histLen then
                  let
                    oldCount = Atomic.addU32 histDensity pixIdx 1
                    newCount = oldCount + 1
                    nextMax = if newCount > localMax then newCount else localMax
                    nextMin = if newCount < localMin then newCount else localMin
                  in
                    Atomic.doAtomic (Atomic.addU32 histVelocity pixIdx velBin)
                      (go (iter + 1) nx ny nextMax nextMin (localHits + 1))
                else
                  go (iter + 1) nx ny localMax localMin localHits
            else
              go (iter + 1) nx ny localMax localMin localHits
    in
      go 0 startX startY 0 2147483647 0

-- =============================================================================
-- PASS 3: LOGARITHMIC HDR DENSITY VEIL TONEMAP (`--fragment` + 4 HETEROGENEOUS STORAGE BUFFERS!)
--   Bindings derived automatically:
--     @binding(0) u_params: TonemapParams
--     @binding(1) buf_in_0: array<i32> (histDensity, zero-copy)
--     @binding(2) buf_in_1: array<i32> (histVelocity, zero-copy)
--     @binding(3) buf_in_2: array<i32> (stats, zero-copy)
--     @binding(4) buf_in_3: array<vec4<f32>> (256-entry HDR color palette LUT)
-- =============================================================================

samplePalette :: Array Vec4 -> Number -> Vec3
samplePalette palette tRaw =
  let
    n = Buffer.length palette
    t = Math.clampF tRaw 0.0 1.0
    pos = t * Int.toNumber (if n > 1 then n - 1 else 1)
    i0 = Int.floor pos
    i1 = if i0 + 1 < n then i0 + 1 else n - 1
    f = pos - Int.toNumber i0
    c0 = Buffer.index palette (if i0 < 0 then 0 else if i0 >= n then n - 1 else i0)
    c1 = Buffer.index palette (if i1 < 0 then 0 else i1)
    v0 = case c0 of Vec4 r g b _ -> vec3 r g b
    v1 = case c1 of Vec4 r g b _ -> vec3 r g b
  in
    mix3 v0 v1 f

readBin :: Array Int -> Int -> Int -> Int -> Int -> Number
readBin buf w h x y =
  let
    cx = if x < 0 then 0 else if x >= w then w - 1 else x
    cy = if y < 0 then 0 else if y >= h then h - 1 else y
    idx = cy * w + cx
  in
    Int.toNumber (Buffer.index buf idx)

tonemapAttractor
  :: TonemapParams
  -> Array Int
  -> Array Int
  -> Array Int
  -> Array Vec4
  -> Vec2
  -> Vec4
tonemapAttractor params histDensity histVelocity stats palette uv =
  let
    u = case uv of Vec2 x _ -> x
    v = case uv of Vec2 _ y -> y
    w = params.width
    h = params.height
    px = Int.floor (Math.clampF u 0.0 0.999999 * Int.toNumber w)
    py = Int.floor (Math.clampF v 0.0 0.999999 * Int.toNumber h)
    idx = py * w + px

    rawCount = Int.toNumber (Buffer.index histDensity idx)
    rawVel = Int.toNumber (Buffer.index histVelocity idx)
    maxPeak = Math.maxF 4.0 (Int.toNumber (Buffer.index stats 0))

    -- Subtle 4-neighbor optical glow halo from adjacent histogram bins
    nL = readBin histDensity w h (px - 1) py
    nR = readBin histDensity w h (px + 1) py
    nU = readBin histDensity w h px (py - 1)
    nD = readBin histDensity w h px (py + 1)
    haloCount = (nL + nR + nU + nD) * 0.25

    -- Logarithmic density compression: preserves both whisper-faint silk strands & blazing cores
    denom = Math.log (1.0 + maxPeak * 0.85)
    coreLog = Math.log (1.0 + rawCount * params.exposure) / Math.maxF 0.001 denom
    haloLog = Math.log (1.0 + haloCount * params.exposure * 0.7) / Math.maxF 0.001 denom
    density = Math.clampF (coreLog + haloLog * params.glow * 0.42) 0.0 1.45

    -- Mean trajectory velocity shifts palette hue cleanly across fast arcs vs tight vortices
    meanSpeed = if rawCount > 0.5 then (rawVel / rawCount) / 48.0 else 0.35
    palT = Math.clampF (density * (1.0 - params.colorMix * 0.45) + meanSpeed * params.colorMix * 0.65) 0.0 1.0
    palCol = samplePalette palette palT

    -- Deep midnight radial vignette backdrop
    dx = u - 0.5
    dy = v - 0.5
    vig = Math.clampF (1.0 - (dx * dx + dy * dy) * 1.15) 0.25 1.0
    bgCol = scale3 vig (vec3 0.018 0.026 0.056)

    -- Gamma-shaped luminous density veil with white-hot filaments at peak density
    intensity = Math.pow (Math.clampF density 0.0 1.0) (1.0 / Math.maxF 0.25 params.gamma)
    hotCore = Math.pow (Math.clampF (coreLog * 1.08) 0.0 1.0) 3.2 * 0.55
    veil = add3 (scale3 (intensity * 1.18) palCol) (vec3 hotCore (hotCore * 0.96) (hotCore * 1.04))
    rgb = clamp3 (add3 bgCol veil) (vec3 0.0 0.0 0.0) (vec3 1.0 1.0 1.0)
  in
    case rgb of Vec3 r g b -> vec4 r g b 1.0
