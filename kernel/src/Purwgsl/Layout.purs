module Purwgsl.Layout
  ( FieldLayout
  , StructLayout
  , LayoutBundle
  , VertexAttrMeta
  , MultiKernelEntryMeta
  , MixedStageEntryMeta
  , ShaderMeta(..)
  , computeLayouts
  , emitLayoutJs
  ) where

import Prelude

import Data.Array as Array
import Data.Foldable (foldl)
import Data.Map (Map)
import Data.Map as Map
import Data.Maybe (Maybe(..))
import Data.Set (Set)
import Data.Set as Set
import Data.String as String
import Data.Tuple (Tuple(..))
import Purwgsl.Types (StructFieldInfo, StructInfo, StructKind(..), SumCtorInfo, TypeRegistry, lookupStruct, orderedStructs)
import Purwgsl.WgslAst (WgslAddrSpace(..), WgslBinding, WgslExpr(..), WgslOverride, WgslStruct, WgslStructField, WgslType(..))

type FieldLayout =
  { psName :: String
  , wgslName :: String
  , ty :: WgslType
  , isBoolAsU32 :: Boolean
  , enumCtors :: Maybe (Array String)
  , offset :: Int
  , align :: Int
  , size :: Int
  , explicitAlign :: Maybe Int
  , explicitSize :: Maybe Int
  }

type StructLayout =
  { name :: String
  , isUniform :: Boolean
  , align :: Int
  , size :: Int
  , stride :: Int
  , fields :: Array FieldLayout
  , info :: StructInfo
  }

type LayoutBundle =
  { layouts :: Map String StructLayout
  , wgslStructs :: Array WgslStruct
  }

type VertexAttrMeta =
  { name :: String
  , psName :: String
  , location :: Int
  , offset :: Int
  , size :: Int
  , format :: String
  , ty :: WgslType
  }

type MultiKernelEntryMeta =
  { name :: String
  , mode :: String
  , workgroup :: { x :: Int, y :: Int, z :: Int }
  , dimensions :: Int
  , paramsStruct :: Maybe String
  , itemStruct :: Maybe String
  , bindings :: Array Int
  }

type MixedStageEntryMeta =
  { kind :: String
  , name :: String
  , entryPoint :: Maybe String
  , vertexEntryPoint :: Maybe String
  , fragmentEntryPoint :: Maybe String
  , paramsStruct :: Maybe String
  , itemStruct :: Maybe String
  , workgroup :: Maybe { x :: Int, y :: Int, z :: Int }
  , dimensions :: Int
  , bindings :: Array Int
  }

data ShaderMeta
  = ComputeShaderMeta
      { paramsStruct :: Maybe String
      , inItemStruct :: Maybe String
      , itemStruct :: Maybe String
      , workgroup :: { x :: Int, y :: Int, z :: Int }
      , dimensions :: Int
      , gridBinding :: Maybe Int
      , textureBinding :: Maybe Int
      , storageTextureBinding :: Maybe Int
      , storageTextureFormat :: Maybe String
      , pingPong :: Boolean
      , mode :: String
      }
  | MultiComputeShaderMeta
      { entries :: Array MultiKernelEntryMeta
      , maxDimensions :: Int
      }
  | FragmentShaderMeta
      { paramsStruct :: Maybe String
      , vertexEntryPoint :: String
      , fragmentEntryPoint :: String
      , textureBinding :: Maybe Int
      , textureDimension :: Maybe String
      , textureBindings :: Array Int
      , textureDimensions :: Array String
      , samplerBinding :: Maybe Int
      , samplerBindings :: Array Int
      }
  | GraphicsShaderMeta
      { paramsStruct :: Maybe String
      , vertexStruct :: String
      , varyingsStruct :: String
      , vertexEntryPoint :: String
      , fragmentEntryPoint :: String
      , vertexStride :: Int
      , vertexAttrs :: Array VertexAttrMeta
      , instanced :: Boolean
      , instanceStruct :: Maybe String
      , instanceBinding :: Maybe Int
      , textureBinding :: Maybe Int
      , textureDimension :: Maybe String
      , textureBindings :: Array Int
      , textureDimensions :: Array String
      , samplerBinding :: Maybe Int
      , samplerBindings :: Array Int
      }
  | MixedStageShaderMeta
      { stages :: Array MixedStageEntryMeta
      , maxDimensions :: Int
      , vertexStride :: Maybe Int
      , vertexAttrs :: Array VertexAttrMeta
      }

roundUp :: Int -> Int -> Int
roundUp k n
  | k <= 1 = n
  | otherwise = ((n + k - 1) / k) * k

-- | Compute exact W3C WGSL §14.4 memory layouts (offsets, alignment, size) for
-- | every registered struct, enforcing uniform address-space constraints
-- | (`@align(16)` and `@size(roundUp(16, sizeOf(T)))` on nested struct fields).
computeLayouts :: Set String -> TypeRegistry -> LayoutBundle
computeLayouts uniformRoots reg =
  let
    allInfos = orderedStructs reg
    uniformStructs = collectUniformReachable reg uniformRoots
    layouts = foldl (\acc info -> Map.insert info.name (layoutStruct acc (Set.member info.name uniformStructs) info) acc) Map.empty allInfos
    wgslStructs = Array.mapMaybe (\info -> toDecoratedWgslStruct <$> Map.lookup info.name layouts) allInfos
  in
    { layouts, wgslStructs }

collectUniformReachable :: TypeRegistry -> Set String -> Set String
collectUniformReachable reg roots = go roots (Array.fromFoldable roots)
  where
  go visited queue = case Array.uncons queue of
    Nothing -> visited
    Just { head: name, tail: rest } ->
      let
        children = case lookupStruct name reg of
          Nothing -> []
          Just info -> structChildNames info
        fresh = Array.filter (\c -> not (Set.member c visited)) children
        visited' = foldl (\s c -> Set.insert c s) visited fresh
      in
        go visited' (rest <> fresh)

structChildNames :: StructInfo -> Array String
structChildNames info = case info.kind of
  RecordStruct fs -> Array.mapMaybe (extractStructName <<< _.ty) fs
  ProductAdtStruct p -> Array.mapMaybe (extractStructName <<< _.ty) p.fields
  SumAdtStruct s -> Array.concatMap (\c -> Array.mapMaybe (extractStructName <<< _.ty) c.fields) s.constructors

extractStructName :: WgslType -> Maybe String
extractStructName = case _ of
  TStruct n -> Just n
  _ -> Nothing

typeAlignAndSize :: Map String StructLayout -> WgslType -> { align :: Int, size :: Int }
typeAlignAndSize layouts = case _ of
  TF32 -> { align: 4, size: 4 }
  TF64 -> { align: 8, size: 8 }
  TF16 -> { align: 2, size: 2 }
  TI32 -> { align: 4, size: 4 }
  TU32 -> { align: 4, size: 4 }
  TBool -> { align: 4, size: 4 }
  TVoid -> { align: 4, size: 4 }
  TVec2 -> { align: 8, size: 8 }
  TVec3 -> { align: 16, size: 12 }
  TVec4 -> { align: 16, size: 16 }
  TVec4h -> { align: 8, size: 8 }
  TVec2i -> { align: 8, size: 8 }
  TVec2u -> { align: 8, size: 8 }
  TVec3i -> { align: 16, size: 12 }
  TVec3u -> { align: 16, size: 12 }
  TMat2 -> { align: 8, size: 16 }
  TMat3 -> { align: 16, size: 48 }
  TMat4 -> { align: 16, size: 64 }
  TTexture2D -> { align: 4, size: 4 }
  TTexture3D -> { align: 4, size: 4 }
  TStorageTexture2D -> { align: 4, size: 4 }
  TSampler -> { align: 4, size: 4 }
  TAtomicU32 -> { align: 4, size: 4 }
  TAtomicI32 -> { align: 4, size: 4 }
  TStruct name -> case Map.lookup name layouts of
    Just l -> { align: l.align, size: l.size }
    Nothing -> { align: 4, size: 4 }
  TArray elem (Just n) ->
    let es = typeAlignAndSize layouts elem
        stride = roundUp es.align es.size
    in { align: es.align, size: stride * n }
  TArray elem Nothing ->
    let es = typeAlignAndSize layouts elem
    in { align: es.align, size: roundUp es.align es.size }

layoutStruct :: Map String StructLayout -> Boolean -> StructInfo -> StructLayout
layoutStruct prevLayouts isUniform info =
  let
    rawFields :: Array StructFieldInfo
    rawFields = case info.kind of
      RecordStruct fs -> fs
      ProductAdtStruct p -> p.fields
      SumAdtStruct s ->
        Array.cons
          { psName: "tag", wgslName: "tag", ty: TU32, isBoolAsU32: false, enumCtors: Nothing }
          (Array.concatMap _.fields s.constructors)

    step { offset, maxAlign, acc } f =
      let
        base = typeAlignAndSize prevLayouts f.ty
        needsUniformStructPad = isUniform && case f.ty of
          TStruct _ -> true
          _ -> false
        reqAlign = if needsUniformStructPad then max 16 base.align else base.align
        reqSize = if needsUniformStructPad then roundUp 16 base.size else base.size
        alignedOff = roundUp reqAlign offset
        explicitAlign = if needsUniformStructPad then Just reqAlign else Nothing
        explicitSize = if needsUniformStructPad && reqSize /= base.size then Just reqSize else Nothing
        fl :: FieldLayout
        fl =
          { psName: f.psName
          , wgslName: f.wgslName
          , ty: f.ty
          , isBoolAsU32: f.isBoolAsU32
          , enumCtors: f.enumCtors
          , offset: alignedOff
          , align: reqAlign
          , size: reqSize
          , explicitAlign
          , explicitSize
          }
      in
        { offset: alignedOff + reqSize
        , maxAlign: max maxAlign reqAlign
        , acc: Array.snoc acc fl
        }

    final = foldl step { offset: 0, maxAlign: 1, acc: [] } rawFields
    structAlign = final.maxAlign
    structSize = roundUp structAlign final.offset
    bufferSize = if isUniform then roundUp 16 structSize else structSize
  in
    { name: info.name
    , isUniform
    , align: structAlign
    , size: structSize
    , stride: bufferSize
    , fields: final.acc
    , info
    }

toDecoratedWgslStruct :: StructLayout -> WgslStruct
toDecoratedWgslStruct sl =
  { name: sl.name
  , doc: sl.info.doc
  , fields: map toField sl.fields
  }
  where
  toField :: FieldLayout -> WgslStructField
  toField f =
    { name: f.wgslName
    , ty: f.ty
    , align: f.explicitAlign
    , size: f.explicitSize
    , ioAttr: Nothing
    }

-- | Generate a zero-dependency ES module (`*.layout.js`) containing exact WGSL
-- | byte layouts and PureScript-compatible `pack<Struct>` / `unpack<Struct>`
-- | serializers for CPU <-> GPU WebGPU buffer transfers.
emitLayoutJs :: String -> Maybe ShaderMeta -> Array WgslBinding -> Array WgslOverride -> LayoutBundle -> TypeRegistry -> String
emitLayoutJs moduleName mbMeta bindings overrides bundle reg =
  let
    allInfos = orderedStructs reg
    allLayouts = Array.mapMaybe (\i -> Map.lookup i.name bundle.layouts) allInfos
    header =
      [ "// Generated by purwgsl from PureScript module " <> moduleName
      , "// Exact W3C WGSL memory layouts and CPU <-> GPU pack/unpack helpers."
      , ""
      ]
    layoutObj =
      [ "export const LAYOUT = {"
      , String.joinWith ",\n" (map emitLayoutMeta allLayouts)
      , "};"
      , ""
      ]
    hostBindings = Array.filter (\b -> b.addrSpace /= Workgroup) bindings
    emitBindingMeta b =
      let
        addrStr = case b.addrSpace of
          Uniform -> "uniform"
          StorageRead -> "storage, read"
          StorageReadWrite -> "storage, read_write"
          Handle -> "handle"
          Workgroup -> "workgroup"
      in
        "  { group: " <> show b.group
          <> ", binding: " <> show b.binding
          <> ", name: \"" <> b.name <> "\""
          <> ", addressSpace: \"" <> addrStr <> "\""
          <> ", type: \"" <> showWgslTypeShort b.ty <> "\" }"
    bindingsObj =
      [ "export const BINDINGS = ["
      , String.joinWith ",\n" (map emitBindingMeta hostBindings)
      , "];"
      , ""
      ]
    emitOverrideDefault = case _ of
      ELitF32 x -> show x
      ELitF64 x -> show x
      ELitI32 n -> show n
      ELitU32 n -> show n
      ELitBool b -> if b then "true" else "false"
      _ -> "0"
    overridesObj =
      (if Array.null overrides then []
       else
         [ "export const OVERRIDES = ["
         , String.joinWith ",\n" (map (\o -> "  { name: \"" <> o.name <> "\", type: \"" <> showWgslTypeShort o.ty <> "\", defaultValue: " <> emitOverrideDefault o.defaultExpr <> " }") overrides)
         , "];"
         , ""
         ])
      <> [ "export const REQUIRES_F16 = " <> (if reg.enableF16 then "true" else "false") <> ";", "" ]
    metaLines = case mbMeta of
      Nothing -> []
      Just (ComputeShaderMeta k) ->
        let
          wgObj = "{ x: " <> show k.workgroup.x <> ", y: " <> show k.workgroup.y <> ", z: " <> show k.workgroup.z <> " }"
          gridBindStr = case k.gridBinding of
            Nothing -> "null"
            Just b -> show b
          gridHelper =
            if k.dimensions >= 2 then
              [ "export function packGridDims(width, height, depth = 1) {"
              , "  return new Uint32Array([width >>> 0, height >>> 0, depth >>> 0, 0]);"
              , "}"
              , ""
              ]
            else []
        in
          [ "export const KERNEL = {"
          , "  paramsStruct: " <> maybeJsonStr k.paramsStruct <> ","
          , "  inItemStruct: " <> maybeJsonStr k.inItemStruct <> ","
          , "  itemStruct: " <> maybeJsonStr k.itemStruct <> ","
          , "  workgroupSize: " <> show k.workgroup.x <> ","
          , "  workgroup: " <> wgObj <> ","
          , "  dimensions: " <> show k.dimensions <> ","
          , "  gridBinding: " <> gridBindStr <> ","
          , "  pingPong: " <> (if k.pingPong then "true" else "false")
          , "};"
          , ""
          , "export const SHADER = {"
          , "  stage: \"compute\","
          , "  mode: \"" <> k.mode <> "\","
          , "  entryPoint: \"main\","
          , "  paramsStruct: " <> maybeJsonStr k.paramsStruct <> ","
          , "  inItemStruct: " <> maybeJsonStr k.inItemStruct <> ","
          , "  itemStruct: " <> maybeJsonStr k.itemStruct <> ","
          , "  workgroupSize: " <> show k.workgroup.x <> ","
          , "  workgroup: " <> wgObj <> ","
          , "  dimensions: " <> show k.dimensions <> ","
          , "  gridBinding: " <> gridBindStr <> ","
          , "  textureBinding: " <> (case k.textureBinding of
              Just b -> show b
              Nothing -> "null") <> ","
          , "  storageTextureBinding: " <> (case k.storageTextureBinding of
              Just b -> show b
              Nothing -> "null") <> ","
          , "  storageTextureFormat: " <> maybeJsonStr k.storageTextureFormat <> ","
          , "  pingPong: " <> (if k.pingPong then "true" else "false")
          , "};"
          , ""
          ] <> gridHelper
      Just (MultiComputeShaderMeta mc) ->
        let
          emitEntry e =
            let
              wgObj = "{ x: " <> show e.workgroup.x <> ", y: " <> show e.workgroup.y <> ", z: " <> show e.workgroup.z <> " }"
              bArr = "[" <> String.joinWith ", " (map show e.bindings) <> "]"
            in
              "  { name: \"" <> e.name <> "\", mode: \"" <> e.mode <> "\", workgroup: " <> wgObj
                <> ", dimensions: " <> show e.dimensions
                <> ", paramsStruct: " <> maybeJsonStr e.paramsStruct
                <> ", itemStruct: " <> maybeJsonStr e.itemStruct
                <> ", bindings: " <> bArr <> " }"
          gridHelper =
            if mc.maxDimensions >= 2 then
              [ "export function packGridDims(width, height, depth = 1) {"
              , "  return new Uint32Array([width >>> 0, height >>> 0, depth >>> 0, 0]);"
              , "}"
              , ""
              ]
            else []
          epNames = "[" <> String.joinWith ", " (map (\e -> "\"" <> e.name <> "\"") mc.entries) <> "]"
        in
          [ "export const ENTRYPOINTS = ["
          , String.joinWith ",\n" (map emitEntry mc.entries)
          , "];"
          , ""
          , "export const SHADER = {"
          , "  stage: \"compute\","
          , "  mode: \"multi-kernel\","
          , "  entryPoints: " <> epNames <> ","
          , "  dimensions: " <> show mc.maxDimensions
          , "};"
          , ""
          ] <> gridHelper
      Just (FragmentShaderMeta f) ->
        [ "export const SHADER = {"
        , "  stage: \"fragment\","
        , "  vertexEntryPoint: \"" <> f.vertexEntryPoint <> "\","
        , "  fragmentEntryPoint: \"" <> f.fragmentEntryPoint <> "\","
        , "  paramsStruct: " <> maybeJsonStr f.paramsStruct <> ","
        , "  textureBinding: " <> (case f.textureBinding of
            Just b -> show b
            Nothing -> "null") <> ","
        , "  textureDimension: " <> maybeJsonStr f.textureDimension <> ","
        , "  textureBindings: [" <> String.joinWith ", " (map show f.textureBindings) <> "],"
        , "  textureDimensions: [" <> String.joinWith ", " (map (\d -> "\"" <> d <> "\"") f.textureDimensions) <> "],"
        , "  samplerBinding: " <> (case f.samplerBinding of
            Just b -> show b
            Nothing -> "null") <> ","
        , "  samplerBindings: [" <> String.joinWith ", " (map show f.samplerBindings) <> "]"
        , "};"
        , ""
        ]
      Just (GraphicsShaderMeta g) ->
        let
          emitAttr a =
            "    { shaderLocation: " <> show a.location
              <> ", offset: " <> show a.offset
              <> ", format: \"" <> a.format <> "\""
              <> ", name: \"" <> a.psName <> "\" }"
          packLines = Array.concatMap
            (\a -> emitWriteField bundle.layouts ("val." <> a.psName)
              { psName: a.psName
              , wgslName: a.name
              , ty: a.ty
              , isBoolAsU32: false
              , enumCtors: Nothing
              , offset: a.offset
              , align: 4
              , size: a.size
              , explicitAlign: Nothing
              , explicitSize: Nothing
              }
            )
            g.vertexAttrs
        in
          [ "export const SHADER = {"
          , "  stage: \"graphics\","
          , "  vertexEntryPoint: \"" <> g.vertexEntryPoint <> "\","
          , "  fragmentEntryPoint: \"" <> g.fragmentEntryPoint <> "\","
          , "  paramsStruct: " <> maybeJsonStr g.paramsStruct <> ","
          , "  vertexStruct: \"" <> g.vertexStruct <> "\","
          , "  varyingsStruct: \"" <> g.varyingsStruct <> "\","
          , "  instanced: " <> (if g.instanced then "true" else "false") <> ","
          , "  instanceStruct: " <> maybeJsonStr g.instanceStruct <> ","
          , "  instanceBinding: " <> (case g.instanceBinding of
              Just b -> show b
              Nothing -> "null") <> ","
          , "  textureBinding: " <> (case g.textureBinding of
              Just b -> show b
              Nothing -> "null") <> ","
          , "  textureDimension: " <> maybeJsonStr g.textureDimension <> ","
          , "  textureBindings: [" <> String.joinWith ", " (map show g.textureBindings) <> "],"
          , "  textureDimensions: [" <> String.joinWith ", " (map (\d -> "\"" <> d <> "\"") g.textureDimensions) <> "],"
          , "  samplerBinding: " <> (case g.samplerBinding of
              Just b -> show b
              Nothing -> "null") <> ","
          , "  samplerBindings: [" <> String.joinWith ", " (map show g.samplerBindings) <> "]"
          , "};"
          , ""
          , "export const VERTEX_LAYOUT = {"
          , "  arrayStride: " <> show g.vertexStride <> ","
          , "  attributes: ["
          , String.joinWith ",\n" (map emitAttr g.vertexAttrs)
          , "  ]"
          , "};"
          , ""
          , "export function packVertexInput(val, view, base = 0) {"
          ]
          <> packLines
          <> [ "}"
             , ""
             ]
      Just (MixedStageShaderMeta ms) ->
        let
          emitStage s =
            let
              wgStr = case s.workgroup of
                Just w -> "{ x: " <> show w.x <> ", y: " <> show w.y <> ", z: " <> show w.z <> " }"
                Nothing -> "null"
              bArr = "[" <> String.joinWith ", " (map show s.bindings) <> "]"
            in
              "  " <> s.name <> ": { kind: \"" <> s.kind <> "\""
                <> ", entryPoint: " <> maybeJsonStr s.entryPoint
                <> ", vertexEntryPoint: " <> maybeJsonStr s.vertexEntryPoint
                <> ", fragmentEntryPoint: " <> maybeJsonStr s.fragmentEntryPoint
                <> ", paramsStruct: " <> maybeJsonStr s.paramsStruct
                <> ", itemStruct: " <> maybeJsonStr s.itemStruct
                <> ", workgroup: " <> wgStr
                <> ", dimensions: " <> show s.dimensions
                <> ", bindings: " <> bArr <> " }"
          stageNames = "[" <> String.joinWith ", " (map (\s -> "\"" <> s.name <> "\"") ms.stages) <> "]"
          gridHelper =
            if ms.maxDimensions >= 2 then
              [ "export function packGridDims(width, height, depth = 1) {"
              , "  return new Uint32Array([width >>> 0, height >>> 0, depth >>> 0, 0]);"
              , "}"
              , ""
              ]
            else []
          vLayoutLines = case ms.vertexStride of
            Nothing -> []
            Just vStride ->
              let
                emitAttr a =
                  "    { shaderLocation: " <> show a.location
                    <> ", offset: " <> show a.offset
                    <> ", format: \"" <> a.format <> "\""
                    <> ", name: \"" <> a.psName <> "\" }"
                packLines = Array.concatMap
                  (\a -> emitWriteField bundle.layouts ("val." <> a.psName)
                    { psName: a.psName
                    , wgslName: a.name
                    , ty: a.ty
                    , isBoolAsU32: false
                    , enumCtors: Nothing
                    , offset: a.offset
                    , align: 4
                    , size: a.size
                    , explicitAlign: Nothing
                    , explicitSize: Nothing
                    }
                  )
                  ms.vertexAttrs
              in
                [ "export const VERTEX_LAYOUT = {"
                , "  arrayStride: " <> show vStride <> ","
                , "  attributes: ["
                , String.joinWith ",\n" (map emitAttr ms.vertexAttrs)
                , "  ]"
                , "};"
                , ""
                , "export function packVertexInput(val, view, base = 0) {"
                ]
                <> packLines
                <> [ "}"
                   , ""
                   ]
        in
          [ "export const STAGES = {"
          , String.joinWith ",\n" (map emitStage ms.stages)
          , "};"
          , ""
          , "export const SHADER = {"
          , "  stage: \"mixed\","
          , "  mode: \"mixed-stage\","
          , "  stages: " <> stageNames <> ","
          , "  dimensions: " <> show ms.maxDimensions
          , "};"
          , ""
          ] <> gridHelper <> vLayoutLines
    vecHelpers =
      [ "function readVec2(v) {"
      , "  if (Array.isArray(v)) return [v[0], v[1]];"
      , "  if (typeof v.value0 === 'number') return [v.value0, v.value1];"
      , "  return [v.x, v.y];"
      , "}"
      , "function readVec3(v) {"
      , "  if (Array.isArray(v)) return [v[0], v[1], v[2]];"
      , "  if (typeof v.value0 === 'number') return [v.value0, v.value1, v.value2];"
      , "  return [v.x, v.y, v.z];"
      , "}"
      , "function readVec4(v) {"
      , "  if (Array.isArray(v)) return [v[0], v[1], v[2], v[3]];"
      , "  if (typeof v.value0 === 'number') return [v.value0, v.value1, v.value2, v.value3];"
      , "  return [v.x, v.y, v.z, v.w];"
      , "}"
      , "function readMat2(m) {"
      , "  if (ArrayBuffer.isView(m) || (Array.isArray(m) && typeof m[0] === 'number')) {"
      , "    return [[m[0], m[1]], [m[2], m[3]]];"
      , "  }"
      , "  if (m && m.value0 !== undefined) return [readVec2(m.value0), readVec2(m.value1)];"
      , "  return [readVec2(m[0]), readVec2(m[1])];"
      , "}"
      , "function readMat3(m) {"
      , "  if (ArrayBuffer.isView(m) || (Array.isArray(m) && typeof m[0] === 'number')) {"
      , "    return [[m[0], m[1], m[2]], [m[3], m[4], m[5]], [m[6], m[7], m[8]]];"
      , "  }"
      , "  if (m && m.value0 !== undefined) return [readVec3(m.value0), readVec3(m.value1), readVec3(m.value2)];"
      , "  return [readVec3(m[0]), readVec3(m[1]), readVec3(m[2])];"
      , "}"
      , "function readMat4(m) {"
      , "  if (ArrayBuffer.isView(m) || (Array.isArray(m) && typeof m[0] === 'number')) {"
      , "    return [[m[0], m[1], m[2], m[3]], [m[4], m[5], m[6], m[7]], [m[8], m[9], m[10], m[11]], [m[12], m[13], m[14], m[15]]];"
      , "  }"
      , "  if (m && m.value0 !== undefined) return [readVec4(m.value0), readVec4(m.value1), readVec4(m.value2), readVec4(m.value3)];"
      , "  return [readVec4(m[0]), readVec4(m[1]), readVec4(m[2]), readVec4(m[3])];"
      , "}"
      , "function packEnumTag(val, ctors) {"
      , "  if (typeof val === 'number') return val >>> 0;"
      , "  const raw = (val && typeof val.tag === 'string') ? val.tag : (val && val.constructor && val.constructor.name !== 'Object') ? val.constructor.name : '';"
      , "  const name = ctors.includes(raw) ? raw : raw.replace(/\\d+$/, '');"
      , "  const idx = ctors.indexOf(name);"
      , "  if (idx >= 0) return idx >>> 0;"
      , "  throw new Error('Unknown enum constructor: ' + raw + ' (expected one of ' + ctors.join(', ') + ')');"
      , "}"
      , "function unpackEnumTag(tag, ctors) {"
      , "  const name = ctors[tag];"
      , "  if (name !== undefined) return { tag: name };"
      , "  throw new Error('Unknown enum tag: ' + tag);"
      , "}"
      , ""
      ]
    codecs = Array.concatMap (emitStructCodec bundle.layouts) allLayouts
  in
    String.joinWith "\n" (header <> layoutObj <> bindingsObj <> overridesObj <> metaLines <> vecHelpers <> codecs) <> "\n"

maybeJsonStr :: Maybe String -> String
maybeJsonStr = case _ of
  Nothing -> "null"
  Just s -> "\"" <> s <> "\""

emitLayoutMeta :: StructLayout -> String
emitLayoutMeta sl =
  let
    fieldsStr = String.joinWith ",\n" (map emitFieldMeta sl.fields)
  in
    "  " <> sl.name <> ": {\n"
      <> "    size: " <> show sl.size <> ",\n"
      <> "    align: " <> show sl.align <> ",\n"
      <> "    stride: " <> show sl.stride <> ",\n"
      <> "    addressSpace: \"" <> (if sl.isUniform then "uniform" else "storage") <> "\",\n"
      <> "    fields: [\n"
      <> fieldsStr <> "\n"
      <> "    ]\n"
      <> "  }"

emitFieldMeta :: FieldLayout -> String
emitFieldMeta f =
  "      { name: \"" <> f.wgslName <> "\", psName: \"" <> f.psName <> "\", type: \"" <> showWgslTypeShort f.ty <> "\", offset: " <> show f.offset <> ", size: " <> show f.size <> ", align: " <> show f.align <> " }"

showWgslTypeShort :: WgslType -> String
showWgslTypeShort = case _ of
  TF32 -> "f32"
  TF64 -> "f64"
  TF16 -> "f16"
  TI32 -> "i32"
  TU32 -> "u32"
  TBool -> "bool"
  TVoid -> "void"
  TVec2 -> "vec2<f32>"
  TVec3 -> "vec3<f32>"
  TVec4 -> "vec4<f32>"
  TVec4h -> "vec4<f16>"
  TVec2i -> "vec2<i32>"
  TVec2u -> "vec2<u32>"
  TVec3i -> "vec3<i32>"
  TVec3u -> "vec3<u32>"
  TMat2 -> "mat2x2<f32>"
  TMat3 -> "mat3x3<f32>"
  TMat4 -> "mat4x4<f32>"
  TTexture2D -> "texture_2d<f32>"
  TTexture3D -> "texture_3d<f32>"
  TStorageTexture2D -> "texture_storage_2d<rgba8unorm, write>"
  TSampler -> "sampler"
  TAtomicU32 -> "atomic<u32>"
  TAtomicI32 -> "atomic<i32>"
  TStruct n -> n
  TArray t Nothing -> "array<" <> showWgslTypeShort t <> ">"
  TArray t (Just n) -> "array<" <> showWgslTypeShort t <> ", " <> show n <> ">"

emitStructCodec :: Map String StructLayout -> StructLayout -> Array String
emitStructCodec allLayouts sl = case sl.info.kind of
  RecordStruct _ ->
    let
      packLines = Array.concatMap (\f -> emitWriteField allLayouts ("val." <> f.psName) f) sl.fields
      unpackFields = map (\f -> "    " <> f.psName <> ": " <> emitReadField f) sl.fields
    in
      [ "export function pack" <> sl.name <> "(val, view, base = 0) {" ]
      <> packLines
      <> [ "}"
         , "export function unpack" <> sl.name <> "(view, base = 0) {"
         , "  return {"
         , String.joinWith ",\n" unpackFields
         , "  };"
         , "}"
         , ""
         ]

  ProductAdtStruct p ->
    let
      packLines = Array.concatMap (\f -> emitWriteField allLayouts ("val." <> f.psName) f) sl.fields
      unpackFields = map (\f -> "    " <> f.psName <> ": " <> emitReadField f) sl.fields
    in
      [ "export function pack" <> sl.name <> "(val, view, base = 0) {" ]
      <> packLines
      <> [ "}"
         , "export function unpack" <> sl.name <> "(view, base = 0) {"
         , "  return {"
         , "    tag: \"" <> p.ctorName <> "\","
         , String.joinWith ",\n" unpackFields
         , "  };"
         , "}"
         , ""
         ]

  SumAdtStruct s ->
    let
      fieldMap = Map.fromFoldable (map (\f -> Tuple f.wgslName f) sl.fields)
      emitCtorPack :: SumCtorInfo -> Array String
      emitCtorPack c =
        let
          writes = Array.concatMap
            (\cf -> case Map.lookup cf.wgslName fieldMap of
              Nothing -> []
              Just fl -> emitWriteField allLayouts ("val." <> cf.psName) fl
            )
            c.fields
        in
          [ "  if (ctor === \"" <> c.name <> "\") {"
          , "    view.setUint32(base + 0, " <> show c.tag <> ", true);"
          ]
          <> map (\l -> "  " <> l) writes
          <> [ "    return;"
             , "  }"
             ]

      emitCtorUnpack :: SumCtorInfo -> Array String
      emitCtorUnpack c =
        let
          reads = map
            (\cf -> case Map.lookup cf.wgslName fieldMap of
              Nothing -> "      " <> cf.psName <> ": 0"
              Just fl -> "      " <> cf.psName <> ": " <> emitReadField fl
            )
            c.fields
        in
          [ "  if (tag === " <> show c.tag <> ") {"
          , "    return {"
          , "      tag: \"" <> c.name <> "\"" <> (if Array.null reads then "" else ",")
          , String.joinWith ",\n" reads
          , "    };"
          , "  }"
          ]
    in
      [ "export function pack" <> sl.name <> "(val, view, base = 0) {"
      , "  new Uint8Array(view.buffer, view.byteOffset + base, " <> show sl.size <> ").fill(0);"
      , "  const rawCtor = (val && typeof val.tag === 'string') ? val.tag : (val && val.constructor && val.constructor.name !== 'Object') ? val.constructor.name : '';"
      , "  const ctor = [" <> String.joinWith ", " (map (\c -> "\"" <> c.name <> "\"") s.constructors) <> "].includes(rawCtor) ? rawCtor : rawCtor.replace(/\\d+$/, '');"
      ]
      <> Array.concatMap emitCtorPack s.constructors
      <> [ "  throw new Error('Unknown " <> sl.name <> " constructor: ' + ctor);"
         , "}"
         , "export function unpack" <> sl.name <> "(view, base = 0) {"
         , "  const tag = view.getUint32(base + 0, true);"
         ]
      <> Array.concatMap emitCtorUnpack s.constructors
      <> [ "  throw new Error('Unknown " <> sl.name <> " tag: ' + tag);"
         , "}"
         , ""
         ]

emitWriteField :: Map String StructLayout -> String -> FieldLayout -> Array String
emitWriteField _ expr f =
  let off = "base + " <> show f.offset
  in case f.ty of
    TF32 -> [ "  view.setFloat32(" <> off <> ", " <> expr <> ", true);" ]
    TF64 -> [ "  view.setFloat64(" <> off <> ", " <> expr <> ", true);" ]
    TF16 -> [ "  view.setUint16(" <> off <> ", " <> expr <> ", true);" ]
    TI32 -> [ "  view.setInt32(" <> off <> ", " <> expr <> ", true);" ]
    TU32 ->
      if f.isBoolAsU32 then
        [ "  view.setUint32(" <> off <> ", " <> expr <> " ? 1 : 0, true);" ]
      else case f.enumCtors of
        Just ctors ->
          let ctorsJs = "[" <> String.joinWith ", " (map (\c -> "\"" <> c <> "\"") ctors) <> "]"
          in [ "  view.setUint32(" <> off <> ", packEnumTag(" <> expr <> ", " <> ctorsJs <> "), true);" ]
        Nothing ->
          [ "  view.setUint32(" <> off <> ", " <> expr <> " >>> 0, true);" ]
    TBool -> [ "  view.setUint32(" <> off <> ", " <> expr <> " ? 1 : 0, true);" ]
    TVoid -> []
    TVec2 ->
      [ "  { const _v = readVec2(" <> expr <> "); view.setFloat32(" <> off <> ", _v[0], true); view.setFloat32(" <> off <> " + 4, _v[1], true); }" ]
    TVec3 ->
      [ "  { const _v = readVec3(" <> expr <> "); view.setFloat32(" <> off <> ", _v[0], true); view.setFloat32(" <> off <> " + 4, _v[1], true); view.setFloat32(" <> off <> " + 8, _v[2], true); }" ]
    TVec4 ->
      [ "  { const _v = readVec4(" <> expr <> "); view.setFloat32(" <> off <> ", _v[0], true); view.setFloat32(" <> off <> " + 4, _v[1], true); view.setFloat32(" <> off <> " + 8, _v[2], true); view.setFloat32(" <> off <> " + 12, _v[3], true); }" ]
    TVec4h -> []
    TVec2i ->
      [ "  { const _v = readVec2(" <> expr <> "); view.setInt32(" <> off <> ", _v[0], true); view.setInt32(" <> off <> " + 4, _v[1], true); }" ]
    TVec2u ->
      [ "  { const _v = readVec2(" <> expr <> "); view.setUint32(" <> off <> ", _v[0] >>> 0, true); view.setUint32(" <> off <> " + 4, _v[1] >>> 0, true); }" ]
    TVec3i ->
      [ "  { const _v = readVec3(" <> expr <> "); view.setInt32(" <> off <> ", _v[0], true); view.setInt32(" <> off <> " + 4, _v[1], true); view.setInt32(" <> off <> " + 8, _v[2], true); }" ]
    TVec3u ->
      [ "  { const _v = readVec3(" <> expr <> "); view.setUint32(" <> off <> ", _v[0] >>> 0, true); view.setUint32(" <> off <> " + 4, _v[1] >>> 0, true); view.setUint32(" <> off <> " + 8, _v[2] >>> 0, true); }" ]
    TMat2 ->
      [ "  { const _m = readMat2(" <> expr <> "); for (let _c = 0; _c < 2; _c++) { const _co = " <> off <> " + _c * 8; view.setFloat32(_co, _m[_c][0], true); view.setFloat32(_co + 4, _m[_c][1], true); } }" ]
    TMat3 ->
      [ "  { const _m = readMat3(" <> expr <> "); for (let _c = 0; _c < 3; _c++) { const _co = " <> off <> " + _c * 16; view.setFloat32(_co, _m[_c][0], true); view.setFloat32(_co + 4, _m[_c][1], true); view.setFloat32(_co + 8, _m[_c][2], true); } }" ]
    TMat4 ->
      [ "  { const _m = readMat4(" <> expr <> "); for (let _c = 0; _c < 4; _c++) { const _co = " <> off <> " + _c * 16; view.setFloat32(_co, _m[_c][0], true); view.setFloat32(_co + 4, _m[_c][1], true); view.setFloat32(_co + 8, _m[_c][2], true); view.setFloat32(_co + 12, _m[_c][3], true); } }" ]
    TTexture2D -> []
    TTexture3D -> []
    TStorageTexture2D -> []
    TSampler -> []
    TAtomicU32 -> []
    TAtomicI32 -> []
    TStruct childName ->
      [ "  pack" <> childName <> "(" <> expr <> ", view, " <> off <> ");" ]
    TArray _ _ -> []

emitReadField :: FieldLayout -> String
emitReadField f =
  let off = "base + " <> show f.offset
  in case f.ty of
    TF32 -> "view.getFloat32(" <> off <> ", true)"
    TF64 -> "view.getFloat64(" <> off <> ", true)"
    TF16 -> "view.getUint16(" <> off <> ", true)"
    TI32 -> "view.getInt32(" <> off <> ", true)"
    TU32 ->
      if f.isBoolAsU32 then "(view.getUint32(" <> off <> ", true) !== 0)"
      else case f.enumCtors of
        Just ctors ->
          let ctorsJs = "[" <> String.joinWith ", " (map (\c -> "\"" <> c <> "\"") ctors) <> "]"
          in "unpackEnumTag(view.getUint32(" <> off <> ", true), " <> ctorsJs <> ")"
        Nothing ->
          "view.getUint32(" <> off <> ", true)"
    TBool -> "(view.getUint32(" <> off <> ", true) !== 0)"
    TVoid -> "undefined"
    TVec2 -> "{ value0: view.getFloat32(" <> off <> ", true), value1: view.getFloat32(" <> off <> " + 4, true) }"
    TVec3 -> "{ value0: view.getFloat32(" <> off <> ", true), value1: view.getFloat32(" <> off <> " + 4, true), value2: view.getFloat32(" <> off <> " + 8, true) }"
    TVec4 -> "{ value0: view.getFloat32(" <> off <> ", true), value1: view.getFloat32(" <> off <> " + 4, true), value2: view.getFloat32(" <> off <> " + 8, true), value3: view.getFloat32(" <> off <> " + 12, true) }"
    TVec4h -> "{ value0: 0, value1: 0, value2: 0, value3: 0 }"
    TVec2i -> "{ value0: view.getInt32(" <> off <> ", true), value1: view.getInt32(" <> off <> " + 4, true) }"
    TVec2u -> "{ value0: view.getUint32(" <> off <> ", true), value1: view.getUint32(" <> off <> " + 4, true) }"
    TVec3i -> "{ value0: view.getInt32(" <> off <> ", true), value1: view.getInt32(" <> off <> " + 4, true), value2: view.getInt32(" <> off <> " + 8, true) }"
    TVec3u -> "{ value0: view.getUint32(" <> off <> ", true), value1: view.getUint32(" <> off <> " + 4, true), value2: view.getUint32(" <> off <> " + 8, true) }"
    TMat2 -> "{ value0: { value0: view.getFloat32(" <> off <> ", true), value1: view.getFloat32(" <> off <> " + 4, true) }, value1: { value0: view.getFloat32(" <> off <> " + 8, true), value1: view.getFloat32(" <> off <> " + 12, true) } }"
    TMat3 -> "{ value0: { value0: view.getFloat32(" <> off <> ", true), value1: view.getFloat32(" <> off <> " + 4, true), value2: view.getFloat32(" <> off <> " + 8, true) }, value1: { value0: view.getFloat32(" <> off <> " + 16, true), value1: view.getFloat32(" <> off <> " + 20, true), value2: view.getFloat32(" <> off <> " + 24, true) }, value2: { value0: view.getFloat32(" <> off <> " + 32, true), value1: view.getFloat32(" <> off <> " + 36, true), value2: view.getFloat32(" <> off <> " + 40, true) } }"
    TMat4 -> "{ value0: { value0: view.getFloat32(" <> off <> ", true), value1: view.getFloat32(" <> off <> " + 4, true), value2: view.getFloat32(" <> off <> " + 8, true), value3: view.getFloat32(" <> off <> " + 12, true) }, value1: { value0: view.getFloat32(" <> off <> " + 16, true), value1: view.getFloat32(" <> off <> " + 20, true), value2: view.getFloat32(" <> off <> " + 24, true), value3: view.getFloat32(" <> off <> " + 28, true) }, value2: { value0: view.getFloat32(" <> off <> " + 32, true), value1: view.getFloat32(" <> off <> " + 36, true), value2: view.getFloat32(" <> off <> " + 40, true), value3: view.getFloat32(" <> off <> " + 44, true) }, value3: { value0: view.getFloat32(" <> off <> " + 48, true), value1: view.getFloat32(" <> off <> " + 52, true), value2: view.getFloat32(" <> off <> " + 56, true), value3: view.getFloat32(" <> off <> " + 60, true) } }"
    TTexture2D -> "null"
    TTexture3D -> "null"
    TStorageTexture2D -> "null"
    TSampler -> "null"
    TAtomicU32 -> "0"
    TAtomicI32 -> "0"
    TStruct childName -> "unpack" <> childName <> "(view, " <> off <> ")"
    TArray _ _ -> "[]"
