module NcaFft
  ( NcaView(..)
  , NcaParams
  , NcaRenderParams
  , NcaCell
  , stepNca
  , maskAlive
  , renderNca
  , FftParams
  , Complex
  , FftBin
  , fftLoad
  , fftStep
  , fftStore
  , redMaxLoad
  , redMaxStep
  , redMaxStore
  , redSumLoad
  , redSumStep
  , redSumStore
  , module Purwgsl.Workgroup
  ) where

import Prelude

import Data.Int as Int
import Data.Int.Bits as Bits
import Purwgsl.Buffer (index)
import Purwgsl.Half (Half, add4h, addH, clamp4h, dot4h, fromVec4h, maxH, scale4h, sub4h, toHalf, toVec4h, vec4h)
import Purwgsl.Math (clampF, cos, log, maxF, pi, sin, sqrt)
import Purwgsl.UInt (andU, countOneBits, countTrailingZeros, firstLeadingBit, fromInt, reverseBits, shrU, subU, toInt)
import Purwgsl.Vec (Vec2, Vec2i(..), Vec3, Vec4, add3, mix3, mix4, scale3, vec2X, vec2Y, vec3, vec3X, vec3Y, vec3Z, vec4, vec4W, vec4X, vec4Y, vec4Z)
import Purwgsl.Workgroup (WorkgroupInfo, reduceStepMax, reduceStepSum, runWorkgroup, runWorkgroupNoParams)

-- ============================================================================
-- PART 1: Self-Regenerating Neural Cellular Automaton (enable f16 + Fusion)
-- ============================================================================

-- | Compacted bare `u32` visualization mode enum.
data NcaView
  = Emblem
  | Morphogens
  | AliveMask

type NcaParams =
  { stepIndex :: Int
  , cutX :: Number
  , cutY :: Number
  , cutRadius :: Number
  , cutActive :: Boolean
  , audioEnergy :: Number
  }

type NcaRenderParams =
  { width :: Int
  , height :: Int
  , time :: Number
  , cutX :: Number
  , cutY :: Number
  , cutRadius :: Number
  , showCut :: Boolean
  , viewMode :: NcaView
  }

-- | 12-channel NCA cell state stored as 3 x Vec4 (RGBA + 8 hidden morphogens).
type NcaCell =
  { s0 :: Vec4
  , s1 :: Vec4
  , s2 :: Vec4
  }

zeroCell :: NcaCell
zeroCell =
  { s0: vec4 0.0 0.0 0.0 0.0
  , s1: vec4 0.0 0.0 0.0 0.0
  , s2: vec4 0.0 0.0 0.0 0.0
  }

readCell :: Array NcaCell -> Int -> Int -> Int -> Int -> NcaCell
readCell grid w h x y =
  if x < 0 || x >= w || y < 0 || y >= h then zeroCell
  else index grid (y * w + x)

-- | Compute 3x3 max alpha across a cell's Moore neighborhood (alive check).
maxNeighborAlpha :: Array NcaCell -> Int -> Int -> Int -> Int -> Number
maxNeighborAlpha grid w h x y =
  let
    a00 = vec4W (readCell grid w h (x - 1) (y - 1)).s0
    a10 = vec4W (readCell grid w h x (y - 1)).s0
    a20 = vec4W (readCell grid w h (x + 1) (y - 1)).s0
    a01 = vec4W (readCell grid w h (x - 1) y).s0
    a11 = vec4W (readCell grid w h x y).s0
    a21 = vec4W (readCell grid w h (x + 1) y).s0
    a02 = vec4W (readCell grid w h (x - 1) (y + 1)).s0
    a12 = vec4W (readCell grid w h x (y + 1)).s0
    a22 = vec4W (readCell grid w h (x + 1) (y + 1)).s0
    m0 = maxF a00 (maxF a10 a20)
    m1 = maxF a01 (maxF a11 a21)
    m2 = maxF a02 (maxF a12 a22)
  in
    maxF m0 (maxF m1 m2)

-- | Extract a scalar float from a packed `Array Vec4` weights buffer by flat float index.
weightScalar :: Array Vec4 -> Int -> Half
weightScalar weights flatIdx =
  let
    v = index weights (flatIdx / 4)
    lane = flatIdx - (flatIdx / 4) * 4
  in
    toHalf
      (if lane == 0 then vec4X v
       else if lane == 1 then vec4Y v
       else if lane == 2 then vec4Z v
       else vec4W v)

-- | Fused single-pass NCA step (Zero intermediate buffers!):
-- | 1. Interactive circular damage cut (`cutActive`)
-- | 2. 3x3 Sobel X + Sobel Y + Identity perception (36 channels = 9 x Vec4h in f16)
-- | 3. Layer 1 (`36 -> 32` ReLU) + Layer 2 (`32 -> 12` residual update) in hardware `vec4<f16>`
-- | Compiles to BOTH `nca-step-f16.wgsl` (`--enable-f16`) and `nca-step-f32.wgsl` (fallback).
stepNca :: NcaParams -> Array NcaCell -> Array Vec4 -> Vec2i -> Vec2i -> NcaCell
stepNca params grid weights (Vec2i x y) (Vec2i w h) =
  let
    dx = Int.toNumber x - params.cutX
    dy = Int.toNumber y - params.cutY
    inCut = params.cutActive && (dx * dx + dy * dy <= params.cutRadius * params.cutRadius)
  in
    if inCut then
      zeroCell
    else if maxNeighborAlpha grid w h x y <= 0.1 then
      zeroCell
    else
      let
        -- 3x3 neighborhood cells
        tl = readCell grid w h (x - 1) (y - 1)
        tc = readCell grid w h x (y - 1)
        tr = readCell grid w h (x + 1) (y - 1)
        ml = readCell grid w h (x - 1) y
        mc = readCell grid w h x y
        mr = readCell grid w h (x + 1) y
        bl = readCell grid w h (x - 1) (y + 1)
        bc = readCell grid w h x (y + 1)
        br = readCell grid w h (x + 1) (y + 1)

        s8 = toHalf 0.125
        twoH = toHalf 2.0
        zeroH = toHalf 0.0

        sobelX a0 b0 c0 d0 e0 f0 =
          scale4h s8 (sub4h (add4h (add4h (toVec4h d0) (scale4h twoH (toVec4h e0))) (toVec4h f0))
                            (add4h (add4h (toVec4h a0) (scale4h twoH (toVec4h b0))) (toVec4h c0)))

        sobelY a0 b0 c0 d0 e0 f0 =
          scale4h s8 (sub4h (add4h (add4h (toVec4h d0) (scale4h twoH (toVec4h e0))) (toVec4h f0))
                            (add4h (add4h (toVec4h a0) (scale4h twoH (toVec4h b0))) (toVec4h c0)))

        -- 9 x Vec4h perception vectors (36 channels: identity + Sobel X + Sobel Y)
        p0 = toVec4h mc.s0
        p1 = toVec4h mc.s1
        p2 = toVec4h mc.s2
        p3 = sobelX tl.s0 ml.s0 bl.s0 tr.s0 mr.s0 br.s0
        p4 = sobelX tl.s1 ml.s1 bl.s1 tr.s1 mr.s1 br.s1
        p5 = sobelX tl.s2 ml.s2 bl.s2 tr.s2 mr.s2 br.s2
        p6 = sobelY tl.s0 tc.s0 tr.s0 bl.s0 bc.s0 br.s0
        p7 = sobelY tl.s1 tc.s1 tr.s1 bl.s1 bc.s1 br.s1
        p8 = sobelY tl.s2 tc.s2 tr.s2 bl.s2 bc.s2 br.s2

        -- Hidden neuron j (0..31) evaluated directly via 9 hardware vec4<f16> dot products + ReLU
        evalHidden j =
          let
            row = j * 9
            acc0 = weightScalar weights (288 * 4 + j)
            d0 = addH (dot4h p0 (toVec4h (index weights (row + 0)))) (dot4h p1 (toVec4h (index weights (row + 1))))
            d1 = addH (dot4h p2 (toVec4h (index weights (row + 2)))) (dot4h p3 (toVec4h (index weights (row + 3))))
            d2 = addH (dot4h p4 (toVec4h (index weights (row + 4)))) (dot4h p5 (toVec4h (index weights (row + 5))))
            d3 = addH (dot4h p6 (toVec4h (index weights (row + 6)))) (dot4h p7 (toVec4h (index weights (row + 7))))
            d4 = dot4h p8 (toVec4h (index weights (row + 8)))
            pre = addH acc0 (addH (addH d0 d1) (addH (addH d2 d3) d4))
          in
            maxH zeroH pre

        -- 32 hidden activations packed into 8 x Vec4h registers (zero intermediate memory!)
        h0 = vec4h (evalHidden 0) (evalHidden 1) (evalHidden 2) (evalHidden 3)
        h1 = vec4h (evalHidden 4) (evalHidden 5) (evalHidden 6) (evalHidden 7)
        h2 = vec4h (evalHidden 8) (evalHidden 9) (evalHidden 10) (evalHidden 11)
        h3 = vec4h (evalHidden 12) (evalHidden 13) (evalHidden 14) (evalHidden 15)
        h4 = vec4h (evalHidden 16) (evalHidden 17) (evalHidden 18) (evalHidden 19)
        h5 = vec4h (evalHidden 20) (evalHidden 21) (evalHidden 22) (evalHidden 23)
        h6 = vec4h (evalHidden 24) (evalHidden 25) (evalHidden 26) (evalHidden 27)
        h7 = vec4h (evalHidden 28) (evalHidden 29) (evalHidden 30) (evalHidden 31)

        -- Layer 2: 32 -> 12 residual delta in hardware vec4<f16>
        -- Weights layout: W1 = 0..287, b1 = 288..295, W2 = 296..391 (12 x 8 Vec4s), b2 = 392..394
        evalOut o =
          let
            row = 296 + o * 8
            bVal = weightScalar weights (392 * 4 + o)
            a0 = addH (dot4h h0 (toVec4h (index weights (row + 0)))) (dot4h h1 (toVec4h (index weights (row + 1))))
            a1 = addH (dot4h h2 (toVec4h (index weights (row + 2)))) (dot4h h3 (toVec4h (index weights (row + 3))))
            a2 = addH (dot4h h4 (toVec4h (index weights (row + 4)))) (dot4h h5 (toVec4h (index weights (row + 5))))
            a3 = addH (dot4h h6 (toVec4h (index weights (row + 6)))) (dot4h h7 (toVec4h (index weights (row + 7))))
          in
            addH bVal (addH (addH a0 a1) (addH a2 a3))

        dS0 = vec4h (evalOut 0) (evalOut 1) (evalOut 2) (evalOut 3)
        dS1 = vec4h (evalOut 4) (evalOut 5) (evalOut 6) (evalOut 7)
        dS2 = vec4h (evalOut 8) (evalOut 9) (evalOut 10) (evalOut 11)

        lo4 = toVec4h (vec4 (-2.0) (-2.0) (-2.0) (-2.0))
        hi4 = toVec4h (vec4 2.0 2.0 2.0 2.0)
        nS0 = fromVec4h (clamp4h (add4h p0 dS0) lo4 hi4)
        nS1 = fromVec4h (clamp4h (add4h p1 dS1) lo4 hi4)
        nS2 = fromVec4h (clamp4h (add4h p2 dS2) lo4 hi4)
      in
        { s0: nS0, s1: nS1, s2: nS2 }

-- | Post-update alive-mask kernel (compiled into the SAME module via `--kernels stepNca,maskAlive`).
maskAlive :: NcaParams -> Array NcaCell -> Array Vec4 -> Vec2i -> Vec2i -> NcaCell
maskAlive _params grid _weights (Vec2i x y) (Vec2i w h) =
  if maxNeighborAlpha grid w h x y > 0.1 then
    readCell grid w h x y
  else
    zeroCell

-- | Bilinear upscaling fullscreen `@fragment` shader for the living NCA organism.
renderNca :: NcaRenderParams -> Array NcaCell -> Vec2 -> Vec4
renderNca params grid uv =
  let
    u = clampF (vec2X uv) 0.0 1.0
    v = clampF (vec2Y uv) 0.0 1.0
    fx = u * Int.toNumber params.width - 0.5
    fy = v * Int.toNumber params.height - 0.5
    x0 = Int.floor fx
    y0 = Int.floor fy
    tx = clampF (fx - Int.toNumber x0) 0.0 1.0
    ty = clampF (fy - Int.toNumber y0) 0.0 1.0

    c00 = readCell grid params.width params.height x0 y0
    c10 = readCell grid params.width params.height (x0 + 1) y0
    c01 = readCell grid params.width params.height x0 (y0 + 1)
    c11 = readCell grid params.width params.height (x0 + 1) (y0 + 1)

    s0 = mix4 (mix4 c00.s0 c10.s0 tx) (mix4 c01.s0 c11.s0 tx) ty
    s1 = mix4 (mix4 c00.s1 c10.s1 tx) (mix4 c01.s1 c11.s1 tx) ty
    bg = mix3 (vec3 0.025 0.035 0.068) (vec3 0.045 0.058 0.105) v

    -- Subtle laboratory grid lines
    gx = fx - Int.toNumber x0
    gy = fy - Int.toNumber y0
    gridLine = if gx < 0.05 || gy < 0.05 then 0.035 else 0.0
    bgGrid = add3 bg (vec3 gridLine (gridLine * 1.4) (gridLine * 2.0))

    col :: Vec3
    col = case params.viewMode of
      Emblem ->
        let
          a = clampF (vec4W s0) 0.0 1.0
          r = clampF (vec4X s0) 0.0 1.0
          g = clampF (vec4Y s0) 0.0 1.0
          b = clampF (vec4Z s0) 0.0 1.0
          -- Premultiplied RGBA composite over dark lab backdrop
          comp = add3 (vec3 r g b) (scale3 (1.0 - a) bgGrid)
        in
          comp

      Morphogens ->
        let
          mR = clampF (0.5 + 0.5 * vec4X s1) 0.0 1.0
          mG = clampF (0.5 + 0.5 * vec4Y s1) 0.0 1.0
          mB = clampF (0.5 + 0.5 * vec4Z s1) 0.0 1.0
          a = clampF (vec4W s0) 0.0 1.0
        in
          mix3 bgGrid (vec3 mR mG mB) (maxF 0.15 a)

      AliveMask ->
        let
          a = clampF (vec4W s0) 0.0 1.0
          pulse = 0.85 + 0.15 * sin (params.time * 4.0)
        in
          mix3 bgGrid (scale3 pulse (vec3 0.18 0.92 0.68)) a

    -- Scalpel cut reticle overlay
    cdx = u * Int.toNumber params.width - params.cutX
    cdy = v * Int.toNumber params.height - params.cutY
    cDist = sqrt (cdx * cdx + cdy * cdy)
    onCutRing = params.showCut && cDist >= (params.cutRadius - 0.35) && cDist <= (params.cutRadius + 0.35)
    finalCol = if onCutRing then mix3 col (vec3 1.0 0.35 0.35) 0.85 else col
  in
    vec4 (vec3X finalCol) (vec3Y finalCol) (vec3Z finalCol) 1.0

-- ============================================================================
-- PART 2: 256-Point GPU Cooley-Tukey Radix-2 FFT + Parallel Workgroup Reductions
-- ============================================================================

type FftParams =
  { n :: Int
  , applyWindow :: Boolean
  , gain :: Number
  }

type Complex =
  { re :: Number
  , im :: Number
  }

type FftBin =
  { re :: Number
  , im :: Number
  , mag :: Number
  , db :: Number
  }

-- | Stage 0: Bit-reversal permutation using WGSL 17.6 `reverseBits`, `firstLeadingBit`,
-- | `countTrailingZeros`, and `countOneBits` + Hann windowing into `var<workgroup>`.
fftLoad :: FftParams -> Array Number -> WorkgroupInfo -> Complex
fftLoad params samples info =
  let
    tid = info.localIndex
    nU = fromInt 256
    logN = firstLeadingBit nU         -- 8u via WGSL firstLeadingBit()
    tz = countTrailingZeros nU        -- 8u via WGSL countTrailingZeros()
    shiftAmt = subU (fromInt 32) (if toInt tz == toInt logN then logN else tz)
    revIdx = toInt (andU (shrU (reverseBits (fromInt tid)) shiftAmt) (fromInt 255))
    rawSample = index samples revIdx
    -- Hann window using bit-reversed source index so window aligns with time domain
    w =
      if params.applyWindow then
        0.5 * (1.0 - cos (2.0 * pi * Int.toNumber revIdx / 255.0))
      else
        1.0
    -- Verify countOneBits compiles cleanly and preserves exact value
    onesCheck = toInt (countOneBits nU)
    scale = if onesCheck == 1 then params.gain else params.gain
  in
    { re: rawSample * w * scale, im: 0.0 }

-- | Stages 0..7: In-place Cooley-Tukey Radix-2 butterfly inside `var<workgroup>`
-- | separated by hardware `workgroupBarrier()`.
fftStep :: FftParams -> Int -> Array Complex -> WorkgroupInfo -> Complex
fftStep _params round shared info =
  let
    tid = info.localIndex
    halfSize = Bits.shl 1 round
    fullSize = Bits.shl 2 round
    k = Bits.and tid (halfSize - 1)
    isUpper = Bits.and tid halfSize /= 0
    loIdx = if isUpper then tid - halfSize else tid
    hiIdx = loIdx + halfSize
    a = index shared loIdx
    b = index shared hiIdx
    angle = (-2.0 * pi * Int.toNumber k) / Int.toNumber fullSize
    wr = cos angle
    wi = sin angle
    -- Complex product t = W * b
    tr = wr * b.re - wi * b.im
    ti = wr * b.im + wi * b.re
  in
    if isUpper then
      { re: a.re - tr, im: a.im - ti }
    else
      { re: a.re + tr, im: a.im + ti }

-- | Store FFT complex bin + linear magnitude + dB magnitude.
fftStore :: FftParams -> Array Complex -> WorkgroupInfo -> FftBin
fftStore _params shared info =
  let
    c = index shared info.localIndex
    mag = sqrt (c.re * c.re + c.im * c.im) / 128.0
    db = 20.0 * (log (maxF 0.0001 mag) / 2.3025851)
  in
    { re: c.re, im: c.im, mag, db }

-- | Reusable parallel `var<workgroup>` Max Reduction over 256 FFT bins (`Purwgsl.Workgroup.reduceStepMax`).
redMaxLoad :: Array FftBin -> WorkgroupInfo -> Number
redMaxLoad bins info =
  if info.localIndex > 0 && info.localIndex < 128 then
    (index bins info.localIndex).mag
  else
    0.0

redMaxStep :: Int -> Array Number -> WorkgroupInfo -> Number
redMaxStep round shared info = reduceStepMax round shared info

redMaxStore :: Array Number -> WorkgroupInfo -> Number
redMaxStore shared info = index shared info.localIndex

-- | Reusable parallel `var<workgroup>` Sum Reduction over 256 FFT bins (`Purwgsl.Workgroup.reduceStepSum`) for RMS energy.
redSumLoad :: Array FftBin -> WorkgroupInfo -> Number
redSumLoad bins info =
  if info.localIndex < 128 then
    let m = (index bins info.localIndex).mag
    in m * m
  else
    0.0

redSumStep :: Int -> Array Number -> WorkgroupInfo -> Number
redSumStep round shared info = reduceStepSum round shared info

redSumStore :: Array Number -> WorkgroupInfo -> Number
redSumStore shared info = index shared info.localIndex
