module DigitMlp
  ( LayerParams
  , TilePair
  , SoftmaxParams
  , Prediction
  , loadL1
  , accumL1
  , storeL1
  , loadL2
  , accumL2
  , storeL2
  , classifyBatch
  , module Purwgsl.UInt
  , module Purwgsl.Override
  , module Purwgsl.Workgroup
  ) where

import Prelude

import Purwgsl.Buffer as Buffer
import Purwgsl.Math as Math
import Purwgsl.Override (overrideInt, overrideNumber)
import Purwgsl.UInt (UInt, pack4x8snorm, pack4x8unorm, unpack4x8snorm, unpack4x8unorm)
import Purwgsl.Vec (Vec3i(..), Vec4, dot4, vec4)
import Purwgsl.Workgroup (WorkgroupInfo, runWorkgroupTiled2D)

-- | Uniforms shared by both 2D tiled MatMul layers.
type LayerParams =
  { batchSize :: Int
  , rounds :: Int
  }

-- | Cooperative 16x16 shared-memory tile holding one unpacked vec4 of input A and one vec4 of weight B.
type TilePair =
  { a :: Vec4
  , b :: Vec4
  }

-- | Uniforms for batch softmax classification.
type SoftmaxParams =
  { batchSize :: Int
  }

-- | Compact 16-byte GPU classification output for each digit in a batch (up to 10,000+ digits).
type Prediction =
  { digit :: Int
  , confidence :: Number
  , margin :: Number
  , entropy :: Number
  }

-- =============================================================================
-- LAYER 1: 2D TILED MATMUL (`var<workgroup>` 16x16) WITH QUANTIZED 4x8 PACKING
--   Computes `H[M x 64] = ReLU((X_u8[M x 784] * W1_i8[784 x 64]) * WEIGHT_SCALE_1 + B1[64])`
--   - `@binding(0)` u_params: LayerParams
--   - `@binding(1)` buf_in_0: array<u32> (packed 4x8unorm input pixels, 196 u32s/image)
--   - `@binding(2)` buf_in_1: array<u32> (packed 4x8snorm int8 weights, 196 x 64 u32s)
--   - `@binding(3)` buf_in_2: array<f32> (hidden biases, 64 floats)
--   - `@binding(4)` buf_out:  array<f32> (hidden activations, M x 64 floats)
--   - `@binding(5)` u_grid:   vec4<u32>  (cols = 64, rows = batchSize)
--   - `var<workgroup> wg_shared: array<TilePair, 256>`
-- =============================================================================

loadL1
  :: LayerParams
  -> Array UInt
  -> Array UInt
  -> Array Number
  -> Int
  -> WorkgroupInfo
  -> TilePair
loadL1 params inputs weights _ tile info =
  let
    inVec4Dim = overrideInt "IN_VEC4_DIM" 196
    hiddenDim = overrideInt "HIDDEN_DIM" 64
    lx = case info.localId of Vec3i x _ _ -> x
    ly = case info.localId of Vec3i _ y _ -> y
    gx = case info.globalId of Vec3i x _ _ -> x
    gy = case info.globalId of Vec3i _ y _ -> y
    aCol = tile * 16 + lx
    bRow = tile * 16 + ly
    aVec =
      if gy < params.batchSize && aCol < inVec4Dim then
        unpack4x8unorm (Buffer.index inputs (gy * inVec4Dim + aCol))
      else
        vec4 0.0 0.0 0.0 0.0
    bVec =
      if bRow < inVec4Dim && gx < hiddenDim then
        unpack4x8snorm (Buffer.index weights (bRow * hiddenDim + gx))
      else
        vec4 0.0 0.0 0.0 0.0
  in
    { a: aVec, b: bVec }

accumL1
  :: LayerParams
  -> Int
  -> Array TilePair
  -> Number
  -> WorkgroupInfo
  -> Number
accumL1 _ _ shared acc0 info =
  let
    lx = case info.localId of Vec3i x _ _ -> x
    ly = case info.localId of Vec3i _ y _ -> y
    rowBase = ly * 16
    go k acc =
      if k >= 16 then
        acc
      else
        let
          aItem = Buffer.index shared (rowBase + k)
          bItem = Buffer.index shared (k * 16 + lx)
        in
          go (k + 1) (acc + dot4 aItem.a bItem.b)
  in
    go 0 acc0

storeL1
  :: LayerParams
  -> Array UInt
  -> Array UInt
  -> Array Number
  -> Number
  -> WorkgroupInfo
  -> Number
storeL1 _ _ _ biases acc info =
  let
    weightScale1 = overrideNumber "WEIGHT_SCALE_1" 0.848889
    leakySlope = overrideNumber "LEAKY_SLOPE" 0.0
    col = case info.globalId of Vec3i x _ _ -> x
    bias = Buffer.index biases col
    pre = acc * weightScale1 + bias
  in
    if pre > 0.0 then pre else pre * leakySlope

-- =============================================================================
-- LAYER 2: 2D TILED MATMUL (`var<workgroup>` 16x16) HIDDEN -> LOGITS
--   Computes `Logits[M x 10] = (H[M x 64] * W2_i8[64 x 10]) * WEIGHT_SCALE_2 + B2[10]`
--   - `@binding(0)` u_params: LayerParams
--   - `@binding(1)` buf_in_0: array<f32> (hidden activations, M x 64 floats)
--   - `@binding(2)` buf_in_1: array<u32> (packed 4x8snorm int8 weights, 16 x 10 u32s)
--   - `@binding(3)` buf_in_2: array<f32> (class biases, 10 floats)
--   - `@binding(4)` buf_out:  array<f32> (class logits, M x 10 floats)
--   - `@binding(5)` u_grid:   vec4<u32>  (cols = 10, rows = batchSize)
--   - `var<workgroup> wg_shared: array<TilePair, 256>`
-- =============================================================================

loadL2
  :: LayerParams
  -> Array Number
  -> Array UInt
  -> Array Number
  -> Int
  -> WorkgroupInfo
  -> TilePair
loadL2 params hidden weights _ tile info =
  let
    hiddenDim = overrideInt "HIDDEN_DIM" 64
    numClasses = overrideInt "NUM_CLASSES" 10
    hiddenVec4 = hiddenDim / 4
    lx = case info.localId of Vec3i x _ _ -> x
    ly = case info.localId of Vec3i _ y _ -> y
    gx = case info.globalId of Vec3i x _ _ -> x
    gy = case info.globalId of Vec3i _ y _ -> y
    aCol = tile * 16 + lx
    bRow = tile * 16 + ly
    aVec =
      if gy < params.batchSize && aCol < hiddenVec4 then
        let
          base = gy * hiddenDim + aCol * 4
        in
          vec4
            (Buffer.index hidden base)
            (Buffer.index hidden (base + 1))
            (Buffer.index hidden (base + 2))
            (Buffer.index hidden (base + 3))
      else
        vec4 0.0 0.0 0.0 0.0
    bVec =
      if bRow < hiddenVec4 && gx < numClasses then
        unpack4x8snorm (Buffer.index weights (bRow * numClasses + gx))
      else
        vec4 0.0 0.0 0.0 0.0
  in
    { a: aVec, b: bVec }

accumL2
  :: LayerParams
  -> Int
  -> Array TilePair
  -> Number
  -> WorkgroupInfo
  -> Number
accumL2 _ _ shared acc0 info =
  let
    lx = case info.localId of Vec3i x _ _ -> x
    ly = case info.localId of Vec3i _ y _ -> y
    rowBase = ly * 16
    go k acc =
      if k >= 16 then
        acc
      else
        let
          aItem = Buffer.index shared (rowBase + k)
          bItem = Buffer.index shared (k * 16 + lx)
        in
          go (k + 1) (acc + dot4 aItem.a bItem.b)
  in
    go 0 acc0

storeL2
  :: LayerParams
  -> Array Number
  -> Array UInt
  -> Array Number
  -> Number
  -> WorkgroupInfo
  -> Number
storeL2 _ _ _ biases acc info =
  let
    weightScale2 = overrideNumber "WEIGHT_SCALE_2" 1.248027
    col = case info.globalId of Vec3i x _ _ -> x
    bias = Buffer.index biases col
  in
    acc * weightScale2 + bias

-- =============================================================================
-- LAYER 3: NUMERICALLY STABLE SOFTMAX & BATCH CLASSIFICATION (`override`)
-- =============================================================================

findTopTwo :: Array Number -> Int -> Int -> Number -> { bestIdx :: Int, maxL :: Number, secondL :: Number }
findTopTwo logits base numClasses invTemp =
  go 0 0 (-1.0e20) (-1.0e20)
  where
  go k bestIdx maxL secondL =
    if k >= numClasses then
      { bestIdx, maxL, secondL }
    else
      let v = Buffer.index logits (base + k) * invTemp
      in
        if v > maxL then go (k + 1) k v maxL
        else if v > secondL then go (k + 1) bestIdx maxL v
        else go (k + 1) bestIdx maxL secondL

sumExpLogits :: Array Number -> Int -> Int -> Number -> Number -> Number
sumExpLogits logits base numClasses invTemp maxL =
  go 0 0.0
  where
  go k acc =
    if k >= numClasses then acc
    else go (k + 1) (acc + Math.exp (Buffer.index logits (base + k) * invTemp - maxL))

computeEntropy :: Array Number -> Int -> Int -> Number -> Number -> Number -> Number
computeEntropy logits base numClasses invTemp maxL sumE =
  go 0 0.0
  where
  go k acc =
    if k >= numClasses then acc
    else
      let
        p = Math.exp (Buffer.index logits (base + k) * invTemp - maxL) / Math.maxF 1.0e-12 sumE
        term = if p > 1.0e-7 then -p * Math.log p else 0.0
      in
        go (k + 1) (acc + term)

classifyBatch :: SoftmaxParams -> Array Number -> Int -> Prediction
classifyBatch params logits idx =
  let
    numClasses = overrideInt "NUM_CLASSES" 10
    temp = overrideNumber "TEMPERATURE" 1.0
    invTemp = 1.0 / Math.maxF 0.05 temp
  in
    if idx >= params.batchSize then
      { digit: 0, confidence: 0.0, margin: 0.0, entropy: 0.0 }
    else
      let
        base = idx * numClasses
        top = findTopTwo logits base numClasses invTemp
        sumE = sumExpLogits logits base numClasses invTemp top.maxL
        pBest = 1.0 / Math.maxF 1.0e-12 sumE
        pSecond = Math.exp (top.secondL - top.maxL) / Math.maxF 1.0e-12 sumE
        ent = computeEntropy logits base numClasses invTemp top.maxL sumE
      in
        { digit: top.bestIdx
        , confidence: pBest
        , margin: pBest - pSecond
        , entropy: ent
        }
