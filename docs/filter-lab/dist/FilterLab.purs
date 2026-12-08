module FilterLab
  ( FilterMode(..)
  , FilterParams
  , SplitParams
  , filterPixel
  , presentSplit
  , module Purwgsl.Texture
  , module Purwgsl.FixedArray
  ) where

import Prelude

import Data.Int as Int
import Purwgsl.FixedArray (FixedArray(..), FixedArray8, FixedArray9, FixedArray16, FixedArray25, at, fromArray)
import Purwgsl.Math as Math
import Purwgsl.Texture (Sampler(..), StorageTexture2D(..), Texture2D(..), load2D, sample2D)
import Purwgsl.Vec
  ( Vec2(..)
  , Vec2i(..)
  , Vec3(..)
  , Vec4(..)
  , add3
  , clamp3
  , dot3
  , mix3
  , mul3
  , scale3
  , sub3
  , vec2
  , vec2i
  , vec3
  , vec4
  )

-- | 7 real-time image filters compiled directly to a WGSL `switch (params.mode.tag)`.
data FilterMode
  = Sobel Number
  | GaussianBlur Number
  | ChromaticAberration Number
  | Dither Number
  | CRT Number
  | Emboss Number
  | OilPaint Number

-- | Uniforms for the 2D `@compute` `texture_storage_2d<rgba8unorm, write>` image kernel.
type FilterParams =
  { mode :: FilterMode
  , strength :: Number
  , time :: Number
  , radius :: Number
  }

-- | Uniforms for the multi-`Texture2D` before/after split comparator `@fragment` shader.
type SplitParams =
  { splitX :: Number
  , zoom :: Number
  , panX :: Number
  , panY :: Number
  , showDivider :: Int
  }

-- =============================================================================
-- FIXED-SIZE WGSL ARRAYS (`array<f32, N>` & `array<vec3<f32>, 8>`)
-- =============================================================================

sobelXKernel :: FixedArray9 Number
sobelXKernel = fromArray
  [ -1.0, 0.0, 1.0
  , -2.0, 0.0, 2.0
  , -1.0, 0.0, 1.0
  ]

sobelYKernel :: FixedArray9 Number
sobelYKernel = fromArray
  [ -1.0, -2.0, -1.0
  ,  0.0,  0.0,  0.0
  ,  1.0,  2.0,  1.0
  ]

embossKernel :: FixedArray9 Number
embossKernel = fromArray
  [ -2.0, -1.0,  0.0
  , -1.0,  0.0,  1.0
  ,  0.0,  1.0,  2.0
  ]

-- | 5x5 Gaussian kernel normalized by 256.0 (`array<f32, 25>` in WGSL).
gaussian5x5Kernel :: FixedArray25 Number
gaussian5x5Kernel = fromArray
  [ 0.00390625, 0.015625, 0.0234375, 0.015625, 0.00390625
  , 0.015625,   0.0625,   0.09375,   0.0625,   0.015625
  , 0.0234375,  0.09375,  0.140625,  0.09375,  0.0234375
  , 0.015625,   0.0625,   0.09375,   0.0625,   0.015625
  , 0.00390625, 0.015625, 0.0234375, 0.015625, 0.00390625
  ]

-- | 4x4 Bayer ordered dithering threshold matrix (`array<f32, 16>` in WGSL).
bayer4x4 :: FixedArray16 Number
bayer4x4 = fromArray
  [ 0.03125, 0.53125, 0.15625, 0.65625
  , 0.78125, 0.28125, 0.90625, 0.40625
  , 0.21875, 0.71875, 0.09375, 0.59375
  , 0.96875, 0.46875, 0.84375, 0.34375
  ]

-- | Rich 8-color synthwave/arcade palette stored as a WGSL `array<vec3<f32>, 8>`.
retroPalette :: FixedArray8 Vec3
retroPalette = fromArray
  [ vec3 0.05 0.06 0.14
  , vec3 0.17 0.14 0.38
  , vec3 0.84 0.18 0.46
  , vec3 0.98 0.49 0.22
  , vec3 0.99 0.86 0.34
  , vec3 0.16 0.78 0.58
  , vec3 0.22 0.64 0.96
  , vec3 0.96 0.97 0.99
  ]

-- =============================================================================
-- REUSABLE CONVOLUTION & PALETTE HELPERS TAKING `FixedArray` PARAMETERS
-- =============================================================================

fetchRgb :: Texture2D -> Int -> Int -> Vec3
fetchRgb tex x y =
  case load2D tex (vec2i x y) of
    Vec4 r g b _ -> vec3 r g b

luma :: Vec3 -> Number
luma c = dot3 c (vec3 0.299 0.587 0.114)

-- | Generic 3x3 convolution over any `FixedArray "9" Number` kernel & pixel step stride.
convolve3x3 :: Texture2D -> Vec2i -> Int -> FixedArray9 Number -> Vec3
convolve3x3 tex (Vec2i cx cy) stepPx kernel =
  let
    go :: Int -> Vec3 -> Vec3
    go idx acc =
      if idx >= 9 then
        acc
      else
        let
          ky = idx / 3
          kx = idx - ky * 3
          ox = (kx - 1) * stepPx
          oy = (ky - 1) * stepPx
          w = at kernel idx
          c = fetchRgb tex (cx + ox) (cy + oy)
        in
          go (idx + 1) (add3 acc (scale3 w c))
  in
    go 0 (vec3 0.0 0.0 0.0)

-- | Generic 5x5 convolution over any `FixedArray "25" Number` kernel & pixel step stride.
convolve5x5 :: Texture2D -> Vec2i -> Int -> FixedArray25 Number -> Vec3
convolve5x5 tex (Vec2i cx cy) stepPx kernel =
  let
    go :: Int -> Vec3 -> Vec3
    go idx acc =
      if idx >= 25 then
        acc
      else
        let
          ky = idx / 5
          kx = idx - ky * 5
          ox = (kx - 2) * stepPx
          oy = (ky - 2) * stepPx
          w = at kernel idx
          c = fetchRgb tex (cx + ox) (cy + oy)
        in
          go (idx + 1) (add3 acc (scale3 w c))
  in
    go 0 (vec3 0.0 0.0 0.0)

-- | Quantize a color to its nearest match inside a `FixedArray "8" Vec3` palette.
nearestPaletteColor :: FixedArray8 Vec3 -> Vec3 -> Vec3
nearestPaletteColor pal col =
  let
    go :: Int -> Number -> Vec3 -> Vec3
    go i bestDist bestCol =
      if i >= 8 then
        bestCol
      else
        let
          cand = at pal i
          diff = sub3 col cand
          dist = dot3 diff diff
        in
          if dist < bestDist then
            go (i + 1) dist cand
          else
            go (i + 1) bestDist bestCol
  in
    go 0 999.0 (at pal 0)

-- | Compute mean RGB and variance of one 3x3 quadrant for Kuwahara painterly oil filter.
quadrantStats :: Texture2D -> Int -> Int -> Int -> Int -> { mean :: Vec3, var :: Number }
quadrantStats tex cx cy dx0 dy0 =
  let
    go :: Int -> Vec3 -> Vec3 -> { mean :: Vec3, var :: Number }
    go idx sumC sumSq =
      if idx >= 9 then
        let
          m = scale3 (1.0 / 9.0) sumC
          v3 = sub3 (scale3 (1.0 / 9.0) sumSq) (mul3 m m)
          v = Math.maxF 0.0 (case v3 of Vec3 r g b -> r + g + b)
        in
          { mean: m, var: v }
      else
        let
          qy = idx / 3
          qx = idx - qy * 3
          c = fetchRgb tex (cx + dx0 + qx) (cy + dy0 + qy)
        in
          go (idx + 1) (add3 sumC c) (add3 sumSq (mul3 c c))
  in
    go 0 (vec3 0.0 0.0 0.0) (vec3 0.0 0.0 0.0)

-- =============================================================================
-- SHADER 1: 2D `@compute` STORAGE-TEXTURE IMAGE FILTER (`textureLoad` -> `textureStore`)
-- =============================================================================

filterPixel :: FilterParams -> Texture2D -> Vec2i -> Vec2i -> Vec4
filterPixel params srcTex coord@(Vec2i x y) (Vec2i w h) =
  let
    src = fetchRgb srcTex x y
    strength = Math.clampF params.strength 0.0 1.0
    stepPx = Math.maxF 1.0 (Math.floor (params.radius + 0.5))
    stepI = Int.floor stepPx
    wf = Math.maxF 1.0 (Int.toNumber w)
    hf = Math.maxF 1.0 (Int.toNumber h)
    u = (Int.toNumber x + 0.5) / wf
    v = (Int.toNumber y + 0.5) / hf

    filtered = case params.mode of
      -- 0: Neon Sobel 3x3 Edge Detection (uses two FixedArray9 kernels!)
      Sobel gain ->
        let
          gx = convolve3x3 srcTex coord stepI sobelXKernel
          gy = convolve3x3 srcTex coord stepI sobelYKernel
          edge = Math.clampF (Math.sqrt (dot3 gx gx + dot3 gy gy) * (0.95 + gain * 0.85)) 0.0 1.4
          angle = Math.atan2 (luma gy) (luma gx)
          neon = vec3
            (0.45 + 0.55 * Math.cos (angle + params.time * 0.8))
            (0.45 + 0.55 * Math.cos (angle + params.time * 0.8 + 2.094))
            (0.55 + 0.45 * Math.cos (angle + params.time * 0.8 + 4.188))
          darkBase = scale3 0.14 src
        in
          add3 darkBase (scale3 edge neon)

      -- 1: 5x5 Gaussian Blur (uses FixedArray25 kernel!)
      GaussianBlur _ ->
        convolve5x5 srcTex coord stepI gaussian5x5Kernel

      -- 2: Anamorphic Radial Chromatic Aberration + Cinema Vignette
      ChromaticAberration shiftScale ->
        let
          dx = u - 0.5
          dy = v - 0.5
          dist = Math.sqrt (dx * dx + dy * dy)
          shiftPx = Int.floor (dist * (6.0 + params.radius * 7.5) * shiftScale + 0.5)
          sx = if dx >= 0.0 then shiftPx else negate shiftPx
          sy = if dy >= 0.0 then shiftPx / 2 else negate (shiftPx / 2)
          rCol = fetchRgb srcTex (x + sx) (y + sy)
          bCol = fetchRgb srcTex (x - sx) (y - sy)
          cr = case rCol of Vec3 r _ _ -> r
          cg = case src of Vec3 _ g _ -> g
          cb = case bCol of Vec3 _ _ b -> b
          vig = 1.0 - Math.smoothstep 0.42 0.92 dist * 0.34
        in
          scale3 vig (vec3 cr cg cb)

      -- 3: Retro Bayer 4x4 Ordered Dithering + 8-Color Synth Palette (FixedArray16 + FixedArray8!)
      Dither spread ->
        let
          bx = x - (x / 4) * 4
          by = y - (y / 4) * 4
          bayerIdx = by * 4 + bx
          threshold = at bayer4x4 bayerIdx - 0.5
          amp = 0.22 + spread * 0.16 + params.radius * 0.04
          dithered = clamp3 (add3 src (vec3 (threshold * amp) (threshold * amp) (threshold * amp))) (vec3 0.0 0.0 0.0) (vec3 1.0 1.0 1.0)
        in
          nearestPaletteColor retroPalette dithered

      -- 4: Arcade Trinitron CRT (Barrel Curvature + Aperture Grille + Scanlines!)
      CRT scanAmp ->
        let
          cx = u * 2.0 - 1.0
          cy = v * 2.0 - 1.0
          r2 = cx * cx + cy * cy
          warp = 1.0 + r2 * (0.08 + params.radius * 0.03)
          wu = cx * warp * 0.5 + 0.5
          wv = cy * warp * 0.5 + 0.5
          inside = wu >= 0.0 && wu <= 1.0 && wv >= 0.0 && wv <= 1.0
        in
          if inside then
            let
              wx = Int.floor (wu * wf)
              wy = Int.floor (wv * hf)
              cR = fetchRgb srcTex (wx + 1) wy
              cG = fetchRgb srcTex wx wy
              cB = fetchRgb srcTex (wx - 1) wy
              rgb = vec3 (case cR of Vec3 r _ _ -> r) (case cG of Vec3 _ g _ -> g) (case cB of Vec3 _ _ b -> b)
              scan = 1.0 - (0.28 + scanAmp * 0.18) * (0.5 - 0.5 * Math.cos (wv * hf * 3.1415926))
              triad = x - (x / 3) * 3
              mask =
                if triad == 0 then vec3 1.18 0.88 0.88
                else if triad == 1 then vec3 0.88 1.18 0.88
                else vec3 0.88 0.88 1.18
              vig = 1.0 - r2 * 0.22
            in
              scale3 (scan * vig * 1.08) (mul3 rgb mask)
          else
            vec3 0.02 0.02 0.03

      -- 5: Sculpted 3D Metallic Emboss (uses zero-sum FixedArray9 kernel!)
      Emboss relief ->
        let
          emb = convolve3x3 srcTex coord stepI embossKernel
          gray = Math.clampF (luma emb * (0.75 + relief * 0.45) + 0.50) 0.0 1.0
          metallic = scale3 gray (vec3 0.94 0.96 1.04)
          tinted = mix3 metallic (scale3 gray (mul3 src (vec3 1.55 1.52 1.48))) 0.38
        in
          tinted

      -- 6: Painterly Kuwahara 5x5 Oil Painting Brushstrokes!
      OilPaint _ ->
        let
          q0 = quadrantStats srcTex x y (-2) (-2)
          q1 = quadrantStats srcTex x y 0 (-2)
          q2 = quadrantStats srcTex x y (-2) 0
          q3 = quadrantStats srcTex x y 0 0
          b01 = if q1.var + 0.0005 < q0.var then q1 else q0
          b23 = if q3.var + 0.0005 < q2.var then q3 else q2
          best = if b23.var + 0.0005 < b01.var then b23.mean else b01.mean
          -- Subtle color boost for lush painterly vibrancy
          lum = luma best
        in
          mix3 (vec3 lum lum lum) best 1.22

    blended = clamp3 (mix3 src filtered strength) (vec3 0.0 0.0 0.0) (vec3 1.0 1.0 1.0)
  in
    vec4 (case blended of Vec3 r _ _ -> r) (case blended of Vec3 _ g _ -> g) (case blended of Vec3 _ _ b -> b) 1.0

-- =============================================================================
-- SHADER 2: MULTI-`Texture2D` SPLIT-SCREEN BEFORE / AFTER COMPARATOR (@fragment)
-- =============================================================================

presentSplit :: SplitParams -> Texture2D -> Texture2D -> Sampler -> Vec2 -> Vec4
presentSplit params origTex filtTex smp (Vec2 u v) =
  let
    z = Math.maxF 1.0 params.zoom
    su = (u - 0.5) / z + 0.5 + params.panX
    sv = (v - 0.5) / z + 0.5 + params.panY
    inBounds = su >= 0.0 && su <= 1.0 && sv >= 0.0 && sv <= 1.0
    uvSample = vec2 (Math.clampF su 0.0 1.0) (Math.clampF sv 0.0 1.0)
    orig = sample2D origTex smp uvSample
    filt = sample2D filtTex smp uvSample
    chosen = if u < params.splitX then orig else filt
    rgb =
      if inBounds then
        vec3 (case chosen of Vec4 r _ _ _ -> r) (case chosen of Vec4 _ g _ _ -> g) (case chosen of Vec4 _ _ b _ -> b)
      else
        vec3 0.04 0.06 0.11
    -- Crisp luminous split-screen divider line
    distSplit = Math.abs (u - params.splitX)
    lineAlpha =
      if params.showDivider > 0 then
        (1.0 - Math.smoothstep 0.0012 0.0028 distSplit) * 0.95
      else
        0.0
    glowAlpha =
      if params.showDivider > 0 then
        (1.0 - Math.smoothstep 0.002 0.012 distSplit) * 0.28
      else
        0.0
    outC = clamp3 (add3 (mix3 rgb (vec3 0.98 0.99 1.0) lineAlpha) (scale3 glowAlpha (vec3 0.22 0.74 0.98))) (vec3 0.0 0.0 0.0) (vec3 1.0 1.0 1.0)
  in
    vec4 (case outC of Vec3 r _ _ -> r) (case outC of Vec3 _ g _ -> g) (case outC of Vec3 _ _ b -> b) 1.0
