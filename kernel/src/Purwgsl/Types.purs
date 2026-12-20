module Purwgsl.Types
  ( StructFieldInfo
  , SumCtorInfo
  , StructKind(..)
  , StructInfo
  , TypeRegistry
  , NewtypeInfo
  , emptyRegistry
  , setRegistryEnableF16
  , setRegistryEmitNativeF64
  , registerDataDecls
  , seedStandardDataDecls
  , registerNewtypes
  , resolveExprType
  , registerNamedRecord
  , lookupStruct
  , lookupRecordByFields
  , lookupSumCtor
  , lookupProductCtor
  , lookupCompactEnumCtor
  , lookupCompactEnum
  , orderedStructs
  , wgslTypeKey
  , toWgslStruct
  , stripTypeWrappers
  , extractFuncSignature
  ) where

import Prelude

import Data.Array as Array
import Data.Either (Either(..))
import Data.Foldable (foldl)
import Data.Int as Int
import Data.Map (Map)
import Data.Map as Map
import Data.Maybe (Maybe(..), fromMaybe)
import Data.Newtype (unwrap)
import Data.Set (Set)
import Data.Set as Set
import Data.String as String
import Data.String.Pattern (Pattern(..))
import Data.Tuple (Tuple(..))
import PureScript.Backend.Optimizer.CoreFn (DataDecl, ExprType(..), ModuleName(..))
import PureScript.Backend.Optimizer.Substitute (substituteExprType)
import Purwgsl.WgslAst (WgslStruct, WgslType(..), sanitizeIdent)

type StructFieldInfo =
  { psName :: String
  , wgslName :: String
  , ty :: WgslType
  , isBoolAsU32 :: Boolean
  , enumCtors :: Maybe (Array String)
  }

type SumCtorInfo =
  { name :: String
  , tag :: Int
  , fields :: Array StructFieldInfo
  }

data StructKind
  = RecordStruct (Array StructFieldInfo)
  | ProductAdtStruct
      { fqn :: String
      , ctorName :: String
      , fields :: Array StructFieldInfo
      }
  | SumAdtStruct
      { fqn :: String
      , constructors :: Array SumCtorInfo
      }

type StructInfo =
  { name :: String
  , kind :: StructKind
  , doc :: Maybe String
  }

type NewtypeInfo =
  { newtypeTypes :: Set String
  , newtypeCtors :: Set String
  }

type TypeRegistry =
  { dataDecls :: Map String DataDecl
  , newtypeTypes :: Set String
  , newtypeCtors :: Set String
  , structs :: Map String StructInfo
  , structOrder :: Array String
  , recordIndex :: Map String String
  , adtIndex :: Map String String
  , ctorToStruct :: Map String { structName :: String, ctorIndex :: Int, isSum :: Boolean }
  , compactEnums :: Map String (Array String)
  , ctorToEnum :: Map String { enumFqn :: String, tag :: Int, ctors :: Array String }
  , enableF16 :: Boolean
  , emitNativeF64 :: Boolean
  }

emptyRegistry :: TypeRegistry
emptyRegistry =
  { dataDecls: Map.empty
  , newtypeTypes: Set.empty
  , newtypeCtors: Set.empty
  , structs: Map.empty
  , structOrder: []
  , recordIndex: Map.empty
  , adtIndex: Map.empty
  , ctorToStruct: Map.empty
  , compactEnums: Map.empty
  , ctorToEnum: Map.empty
  , enableF16: false
  , emitNativeF64: false
  }

setRegistryEnableF16 :: Boolean -> TypeRegistry -> TypeRegistry
setRegistryEnableF16 flag reg = reg { enableF16 = flag }

setRegistryEmitNativeF64 :: Boolean -> TypeRegistry -> TypeRegistry
setRegistryEmitNativeF64 flag reg = reg { emitNativeF64 = flag }

-- | Register CoreFn newtype type/constructor FQNs for guaranteed zero-cost WGSL erasure.
registerNewtypes :: NewtypeInfo -> TypeRegistry -> TypeRegistry
registerNewtypes nt reg =
  reg
    { newtypeTypes = Set.union nt.newtypeTypes reg.newtypeTypes
    , newtypeCtors = Set.union nt.newtypeCtors reg.newtypeCtors
    }

-- | Register all TAST `dataDecls` for a module into the global registry.
-- | Payload-free multi-constructor sum ADTs (enums) are automatically registered
-- | for bare `u32` compaction (zero `struct { tag: u32 }` wrapper overhead).
registerDataDecls :: ModuleName -> Array DataDecl -> TypeRegistry -> TypeRegistry
registerDataDecls modName decls reg =
  foldl insertDecl reg decls
  where
  modStr = unwrap modName
  insertDecl r decl =
    let
      fqn = modStr <> "." <> decl.name
      r1 = r { dataDecls = Map.insert fqn decl r.dataDecls }
      isCompactEnum =
        fqn /= "Purwgsl.Texture.Sampler"
          && Array.null decl.vars
          && Array.length decl.constructors >= 2
          && Array.all (\c -> Array.null c.fields) decl.constructors
    in
      if isCompactEnum then
        let
          ctors = map _.name decl.constructors
          ctorEntries = foldl
            (\m (Tuple idx c) -> Map.insert (modStr <> "." <> c.name) { enumFqn: fqn, tag: idx, ctors } m)
            r1.ctorToEnum
            (Array.mapWithIndex Tuple decl.constructors)
        in
          r1
            { compactEnums = Map.insert fqn ctors r1.compactEnums
            , ctorToEnum = ctorEntries
            }
      else r1

-- | Seed standard PureScript prelude ADTs (`Maybe`, `Ordering`, `Tuple`, `Either`)
-- | so single-module kernel compilation (where external stdlib `BackendModule`s are
-- | omitted) still resolves their exact WGSL sum/product layouts cleanly.
seedStandardDataDecls :: TypeRegistry -> TypeRegistry
seedStandardDataDecls =
  registerDataDecls (ModuleName "Data.Maybe")
    [ { name: "Maybe"
      , vars: [ "a" ]
      , constructors:
          [ { name: "Nothing", fields: [] }
          , { name: "Just", fields: [ TypeVar "a" ] }
          ]
      }
    ]
    >>> registerDataDecls (ModuleName "Data.Ordering")
      [ { name: "Ordering"
        , vars: []
        , constructors:
            [ { name: "LT", fields: [] }
            , { name: "GT", fields: [] }
            , { name: "EQ", fields: [] }
            ]
        }
      ]
    >>> registerDataDecls (ModuleName "Data.Tuple")
      [ { name: "Tuple"
        , vars: [ "a", "b" ]
        , constructors:
            [ { name: "Tuple", fields: [ TypeVar "a", TypeVar "b" ] }
            ]
        }
      ]
    >>> registerDataDecls (ModuleName "Data.Either")
      [ { name: "Either"
        , vars: [ "a", "b" ]
        , constructors:
            [ { name: "Left", fields: [ TypeVar "a" ] }
            , { name: "Right", fields: [ TypeVar "b" ] }
            ]
        }
      ]

stripTypeWrappers :: ExprType -> ExprType
stripTypeWrappers = case _ of
  ForAll _ inner -> stripTypeWrappers inner
  ConstrainedType _ inner -> stripTypeWrappers inner
  other -> other

-- | Extract flattened `(argTypes, returnType)` from a TAST `ExprType`.
extractFuncSignature :: ExprType -> { args :: Array ExprType, ret :: ExprType }
extractFuncSignature ty = case stripTypeWrappers ty of
  Func args ret ->
    let nested = extractFuncSignature ret
    in { args: args <> nested.args, ret: nested.ret }
  other ->
    { args: [], ret: other }

wgslTypeKey :: WgslType -> String
wgslTypeKey = case _ of
  TF32 -> "f32"
  TF64 -> "f64"
  TF16 -> "f16"
  TI32 -> "i32"
  TU32 -> "u32"
  TBool -> "bool"
  TVoid -> "void"
  TVec2 -> "vec2f"
  TVec3 -> "vec3f"
  TVec4 -> "vec4f"
  TVec4h -> "vec4h"
  TVec2i -> "vec2i"
  TVec2u -> "vec2u"
  TVec3i -> "vec3i"
  TVec3u -> "vec3u"
  TMat2 -> "mat2f"
  TMat3 -> "mat3f"
  TMat4 -> "mat4f"
  TTexture2D -> "tex2d"
  TTexture3D -> "tex3d"
  TStorageTexture2D -> "stex2d"
  TSampler -> "smp"
  TAtomicU32 -> "au32"
  TAtomicI32 -> "ai32"
  TStruct name -> "S_" <> name
  TArray elem Nothing -> "Arr_" <> wgslTypeKey elem
  TArray elem (Just n) -> "Arr" <> show n <> "_" <> wgslTypeKey elem

-- | Canonical structural key for deduplicating record types regardless of field
-- | declaration ordering in PureScript row literals.
recordCanonicalKey :: Array (Tuple String WgslType) -> String
recordCanonicalKey fields =
  let
    sorted = Array.sortWith (\(Tuple k _) -> k) fields
  in
    String.joinWith ";" (map (\(Tuple k t) -> k <> ":" <> wgslTypeKey t) sorted)

-- | Convert a field type for storage inside a WGSL host-shareable struct.
-- | `bool` is not host-shareable in WGSL, so struct fields store `u32` (0u/1u).
structStorageType :: WgslType -> { ty :: WgslType, isBoolAsU32 :: Boolean }
structStorageType = case _ of
  TBool -> { ty: TU32, isBoolAsU32: true }
  other -> { ty: other, isBoolAsU32: false }

-- | Unwrap any zero-cost newtype wrappers around an `ExprType`.
unwrapNewtypeType :: TypeRegistry -> ExprType -> ExprType
unwrapNewtypeType reg rawTy = case stripTypeWrappers rawTy of
  ADT fqn _ typeArgs | Set.member fqn reg.newtypeTypes ->
    case Map.lookup fqn reg.dataDecls of
      Just decl -> case decl.constructors of
        [ singleCtor ] -> case singleCtor.fields of
          [ innerTy ] ->
            let substMap = Map.fromFoldable (Array.zip decl.vars typeArgs)
            in unwrapNewtypeType reg (substituteExprType substMap innerTy)
          _ -> rawTy
        _ -> rawTy
      Nothing -> rawTy
  other -> other

-- | Pre-register a concrete Record type with an explicit preferred WGSL struct
-- | name (for example `Params` or `Particle` from the kernel signature).
registerNamedRecord :: String -> ExprType -> TypeRegistry -> Either String (Tuple WgslType TypeRegistry)
registerNamedRecord preferredName rawTy reg = case unwrapNewtypeType reg rawTy of
  Record (Row fields Nothing) ->
    resolveRecordWithName (Just preferredName) fields reg
  other ->
    resolveExprType other reg

-- | Resolve any TAST `ExprType` into a `WgslType`, registering any needed WGSL
-- | structs (records, product ADTs, sum ADTs) in dependency-first order.
resolveExprType :: ExprType -> TypeRegistry -> Either String (Tuple WgslType TypeRegistry)
resolveExprType rawTy reg = case stripTypeWrappers rawTy of
  Number -> Right (Tuple (if reg.emitNativeF64 then TF64 else TF32) reg)
  Int -> Right (Tuple TI32 reg)
  Boolean -> Right (Tuple TBool reg)
  Unit -> Right (Tuple TU32 reg)
  ADT "Purwgsl.Vec.Vec2" _ _ -> Right (Tuple TVec2 reg)
  ADT "Purwgsl.Vec.Vec3" _ _ -> Right (Tuple TVec3 reg)
  ADT "Purwgsl.Vec.Vec4" _ _ -> Right (Tuple TVec4 reg)
  ADT "Purwgsl.Vec.Vec2i" _ _ -> Right (Tuple TVec2i reg)
  ADT "Purwgsl.Vec.Vec2u" _ _ -> Right (Tuple TVec2u reg)
  ADT "Purwgsl.Vec.Vec3i" _ _ -> Right (Tuple TVec3i reg)
  ADT "Purwgsl.Vec.Vec3u" _ _ -> Right (Tuple TVec3u reg)
  ADT "Purwgsl.Mat.Mat2" _ _ -> Right (Tuple TMat2 reg)
  ADT "Purwgsl.Mat.Mat3" _ _ -> Right (Tuple TMat3 reg)
  ADT "Purwgsl.Mat.Mat4" _ _ -> Right (Tuple TMat4 reg)
  ADT "Purwgsl.Texture.Texture2D" _ _ -> Right (Tuple TTexture2D reg)
  ADT "Purwgsl.Texture.Texture3D" _ _ -> Right (Tuple TTexture3D reg)
  ADT "Purwgsl.Texture.StorageTexture2D" _ _ -> Right (Tuple TStorageTexture2D reg)
  ADT "Purwgsl.Texture.Sampler" _ _ -> Right (Tuple TSampler reg)
  ADT "Purwgsl.Atomic.AtomicU32Buffer" _ _ -> Right (Tuple (TArray TAtomicU32 Nothing) reg)
  ADT "Purwgsl.Atomic.AtomicI32Buffer" _ _ -> Right (Tuple (TArray TAtomicI32 Nothing) reg)
  ADT "Purwgsl.UInt.UInt" _ _ -> Right (Tuple TU32 reg)
  ADT "Data.Float32.Float32" _ _ -> Right (Tuple TF32 reg)
  ADT _ [ "Data", "Float32", "Float32" ] _ -> Right (Tuple TF32 reg)
  ADT "Purwgsl.Half.Half" _ _ -> Right (Tuple (if reg.enableF16 then TF16 else TF32) reg)
  ADT "Purwgsl.Half.Vec4h" _ _ -> Right (Tuple (if reg.enableF16 then TVec4h else TVec4) reg)
  ADT "Purwgsl.FixedArray.FixedArray" _ [ nTy, elemTy ] ->
    case stripTypeWrappers nTy of
      TypeLevelString nStr -> case Int.fromString nStr of
        Just n | n > 0 -> do
          Tuple elemWgsl reg1 <- resolveExprType elemTy reg
          Right (Tuple (TArray elemWgsl (Just n)) reg1)
        _ -> Left ("Purwgsl.FixedArray size must be a positive integer Symbol, got: \"" <> nStr <> "\"")
      other -> Left ("Purwgsl.FixedArray first type argument must be a type-level Symbol (e.g. \"9\"), got: " <> showTypeBrief other)
  ADT "Prim.Number" _ _ -> Right (Tuple (if reg.emitNativeF64 then TF64 else TF32) reg)
  ADT "Prim.Int" _ _ -> Right (Tuple TI32 reg)
  ADT "Prim.Boolean" _ _ -> Right (Tuple TBool reg)
  ADT "Data.Unit.Unit" _ _ -> Right (Tuple TU32 reg)
  ADT fqn _ typeArgs -> resolveAdt fqn typeArgs reg
  Record (Row fields Nothing) -> resolveRecordWithName Nothing fields reg
  Record (Row _ (Just _)) -> Left "Open polymorphic row types cannot be lowered directly to WGSL structs."
  String -> Left "String values are not supported in WGSL shaders."
  Char -> Left "Char values are not supported in WGSL shaders."
  Array elemTy -> do
    Tuple elemWgsl reg1 <- resolveExprType elemTy reg
    Right (Tuple (TArray elemWgsl Nothing) reg1)
  Func _ _ -> Left "First-class function values cannot be stored in WGSL structs or variables."
  TypeVar v -> Left ("Uninstantiated type variable '" <> v <> "' reached WGSL codegen.")
  Any -> Left "Dynamic 'Any' type reached WGSL codegen (missing TAST type information)."
  other -> Left ("Unsupported TAST type in WGSL codegen: " <> showTypeBrief other)

resolveRecordWithName
  :: Maybe String
  -> Array (Tuple String ExprType)
  -> TypeRegistry
  -> Either String (Tuple WgslType TypeRegistry)
resolveRecordWithName mbName fields reg0 = do
  Tuple resolvedFields reg1 <- resolveFields fields reg0
  let
    key = recordCanonicalKey (map (\(Tuple k info) -> Tuple k info.ty) resolvedFields)
  case Map.lookup key reg1.recordIndex of
    Just existingName -> Right (Tuple (TStruct existingName) reg1)
    Nothing ->
      let
        baseName = case mbName of
          Just n -> sanitizeIdent n
          Nothing ->
            let suffix = String.joinWith "_" (map (\(Tuple k _) -> sanitizeIdent k) resolvedFields)
            in sanitizeIdent ("Rec_" <> suffix)
        structName = ensureUniqueName baseName reg1.structs
        structFields = map (\(Tuple k info) ->
          { psName: k
          , wgslName: sanitizeIdent k
          , ty: info.ty
          , isBoolAsU32: info.isBoolAsU32
          , enumCtors: info.enumCtors
          }) resolvedFields
        structInfo =
          { name: structName
          , kind: RecordStruct structFields
          , doc: Just ("PureScript record { " <> String.joinWith ", " (map _.psName structFields) <> " }")
          }
        reg2 = reg1
          { structs = Map.insert structName structInfo reg1.structs
          , structOrder = Array.snoc reg1.structOrder structName
          , recordIndex = Map.insert key structName reg1.recordIndex
          }
      in
        Right (Tuple (TStruct structName) reg2)
  where
  resolveFields fs r =
    foldl
      (\acc (Tuple label fty) -> do
        Tuple prev r' <- acc
        Tuple wgslTy r'' <- resolveExprType fty r'
        let stored = structStorageType wgslTy
        let enumCtors = lookupEnumCtorsForType r'' fty
        Right (Tuple (Array.snoc prev (Tuple label { ty: stored.ty, isBoolAsU32: stored.isBoolAsU32, enumCtors })) r'')
      )
      (Right (Tuple [] r))
      fs

lookupEnumCtorsForType :: TypeRegistry -> ExprType -> Maybe (Array String)
lookupEnumCtorsForType reg rawTy = case unwrapNewtypeType reg rawTy of
  ADT fqn _ [] -> Map.lookup fqn reg.compactEnums
  _ -> Nothing

resolveAdt :: String -> Array ExprType -> TypeRegistry -> Either String (Tuple WgslType TypeRegistry)
resolveAdt fqn typeArgs reg0 =
  if Array.null typeArgs && Map.member fqn reg0.compactEnums then
    -- Compact payload-free sum ADT directly to bare `u32` (zero struct wrapper)
    Right (Tuple TU32 reg0)
  else if Set.member fqn reg0.newtypeTypes then
    case Map.lookup fqn reg0.dataDecls of
      Just decl -> case decl.constructors of
        [ singleCtor ] -> case singleCtor.fields of
          [ innerTy ] ->
            let substMap = Map.fromFoldable (Array.zip decl.vars typeArgs)
            in resolveExprType (substituteExprType substMap innerTy) reg0
          _ -> Left ("Newtype '" <> fqn <> "' must have exactly 1 constructor field.")
        _ -> Left ("Newtype '" <> fqn <> "' must have exactly 1 constructor.")
      Nothing -> Left ("Unknown newtype in TAST dataDecls: " <> fqn)
  else do
    -- Resolve type arguments first so canonical key uses concrete WGSL types
    Tuple argWgslTypes reg1 <- foldl
      (\acc argTy -> do
        Tuple prev r <- acc
        Tuple w r' <- resolveExprType argTy r
        Right (Tuple (Array.snoc prev w) r')
      )
      (Right (Tuple [] reg0))
      typeArgs
    let
      instKey =
        if Array.null argWgslTypes then fqn
        else fqn <> "<" <> String.joinWith "," (map wgslTypeKey argWgslTypes) <> ">"
    case Map.lookup instKey reg1.adtIndex of
      Just existingName -> Right (Tuple (TStruct existingName) reg1)
      Nothing -> case Map.lookup fqn reg1.dataDecls of
        Nothing -> Left ("Unknown ADT in TAST dataDecls: " <> fqn)
        Just decl ->
          let
            substMap = Map.fromFoldable (Array.zip decl.vars typeArgs)
            baseShort = shortAdtName fqn
            rawName =
              if Array.null argWgslTypes then sanitizeIdent baseShort
              else sanitizeIdent (baseShort <> "_" <> String.joinWith "_" (map wgslTypeKey argWgslTypes))
            structName = ensureUniqueName rawName reg1.structs
          in
            case decl.constructors of
              [ singleCtor ] -> do
                Tuple fields reg2 <- resolveCtorFields substMap (\j -> "_" <> show j) singleCtor.fields reg1
                let
                  finalFields =
                    if Array.null fields then
                      [ { psName: "_unit", wgslName: "_unit", ty: TU32, isBoolAsU32: false, enumCtors: Nothing } ]
                    else fields
                  info =
                    { name: structName
                    , kind: ProductAdtStruct { fqn, ctorName: singleCtor.name, fields: finalFields }
                    , doc: Just ("PureScript product ADT " <> fqn)
                    }
                  ctorKey = modulePrefix fqn <> "." <> singleCtor.name
                  reg3 = reg2
                    { structs = Map.insert structName info reg2.structs
                    , structOrder = Array.snoc reg2.structOrder structName
                    , adtIndex = Map.insert instKey structName reg2.adtIndex
                    , ctorToStruct = Map.insert ctorKey { structName, ctorIndex: 0, isSum: false } reg2.ctorToStruct
                    }
                Right (Tuple (TStruct structName) reg3)

              manyCtors -> do
                Tuple sumCtors reg2 <- foldl
                  (\acc (Tuple idx ctor) -> do
                    Tuple prev r <- acc
                    Tuple cFields r' <- resolveCtorFields substMap (\j -> "c" <> show idx <> "_" <> show j) ctor.fields r
                    Right (Tuple (Array.snoc prev { name: ctor.name, tag: idx, fields: cFields }) r')
                  )
                  (Right (Tuple [] reg1))
                  (Array.mapWithIndex Tuple manyCtors)
                let
                  info =
                    { name: structName
                    , kind: SumAdtStruct { fqn, constructors: sumCtors }
                    , doc: Just ("PureScript sum ADT " <> fqn <> " (" <> String.joinWith " | " (map _.name sumCtors) <> ")")
                    }
                  modPfx = modulePrefix fqn
                  ctorEntries = foldl
                    (\m c -> Map.insert (modPfx <> "." <> c.name) { structName, ctorIndex: c.tag, isSum: true } m)
                    reg2.ctorToStruct
                    sumCtors
                  reg3 = reg2
                    { structs = Map.insert structName info reg2.structs
                    , structOrder = Array.snoc reg2.structOrder structName
                    , adtIndex = Map.insert instKey structName reg2.adtIndex
                    , ctorToStruct = ctorEntries
                    }
                Right (Tuple (TStruct structName) reg3)

resolveCtorFields
  :: Map String ExprType
  -> (Int -> String)
  -> Array ExprType
  -> TypeRegistry
  -> Either String (Tuple (Array StructFieldInfo) TypeRegistry)
resolveCtorFields substMap mkName rawFields reg0 =
  foldl
    (\acc (Tuple idx fty) -> do
      Tuple prev r <- acc
      let instantiated = substituteExprType substMap fty
      Tuple wgslTy r' <- resolveExprType instantiated r
      let stored = structStorageType wgslTy
      let enumCtors = lookupEnumCtorsForType r' instantiated
      let fieldName = mkName idx
      Right (Tuple (Array.snoc prev { psName: "value" <> show idx, wgslName: fieldName, ty: stored.ty, isBoolAsU32: stored.isBoolAsU32, enumCtors }) r')
    )
    (Right (Tuple [] reg0))
    (Array.mapWithIndex Tuple rawFields)

shortAdtName :: String -> String
shortAdtName fqn =
  fromMaybe fqn (Array.last (String.split (Pattern ".") fqn))

modulePrefix :: String -> String
modulePrefix fqn =
  let parts = String.split (Pattern ".") fqn
  in String.joinWith "." (Array.take (Array.length parts - 1) parts)

ensureUniqueName :: String -> Map String StructInfo -> String
ensureUniqueName base existing =
  if not (Map.member base existing) then base
  else go 2
  where
  go n =
    let candidate = base <> "_" <> show n
    in if not (Map.member candidate existing) then candidate else go (n + 1)

lookupStruct :: String -> TypeRegistry -> Maybe StructInfo
lookupStruct name reg = Map.lookup name reg.structs

lookupRecordByFields :: Array (Tuple String WgslType) -> TypeRegistry -> Maybe StructInfo
lookupRecordByFields fields reg = do
  let stored = map (\(Tuple k t) -> Tuple k (structStorageType t).ty) fields
  let key = recordCanonicalKey stored
  name <- Map.lookup key reg.recordIndex
  Map.lookup name reg.structs

lookupSumCtor :: String -> TypeRegistry -> Maybe { structInfo :: StructInfo, ctorIndex :: Int }
lookupSumCtor ctorFqn reg = do
  entry <- Map.lookup ctorFqn reg.ctorToStruct
  if entry.isSum then do
    info <- Map.lookup entry.structName reg.structs
    pure { structInfo: info, ctorIndex: entry.ctorIndex }
  else Nothing

lookupProductCtor :: String -> TypeRegistry -> Maybe StructInfo
lookupProductCtor ctorFqn reg = do
  entry <- Map.lookup ctorFqn reg.ctorToStruct
  if not entry.isSum then Map.lookup entry.structName reg.structs
  else Nothing

lookupCompactEnumCtor :: String -> TypeRegistry -> Maybe { enumFqn :: String, tag :: Int, ctors :: Array String }
lookupCompactEnumCtor ctorFqn reg = Map.lookup ctorFqn reg.ctorToEnum

lookupCompactEnum :: String -> TypeRegistry -> Maybe (Array String)
lookupCompactEnum fqn reg = Map.lookup fqn reg.compactEnums

orderedStructs :: TypeRegistry -> Array StructInfo
orderedStructs reg = Array.mapMaybe (\n -> Map.lookup n reg.structs) reg.structOrder

toWgslStruct :: StructInfo -> WgslStruct
toWgslStruct info =
  { name: info.name
  , doc: info.doc
  , fields: case info.kind of
      RecordStruct fs -> map toField fs
      ProductAdtStruct p -> map toField p.fields
      SumAdtStruct s ->
        Array.cons { name: "tag", ty: TU32, align: Nothing, size: Nothing, ioAttr: Nothing }
          (Array.concatMap (\c -> map toField c.fields) s.constructors)
  }
  where
  toField f = { name: f.wgslName, ty: f.ty, align: Nothing, size: Nothing, ioAttr: Nothing }

showTypeBrief :: ExprType -> String
showTypeBrief = case _ of
  Int -> "Int"
  Number -> "Number"
  String -> "String"
  Char -> "Char"
  Boolean -> "Boolean"
  Unit -> "Unit"
  Any -> "Any"
  TypeLevelString s -> "\"" <> s <> "\""
  Array t -> "Array (" <> showTypeBrief t <> ")"
  TypeVar v -> v
  ADT name _ _ -> name
  TypeApp a _ -> "TypeApp (" <> showTypeBrief a <> ")"
  Func _ _ -> "Func"
  Row _ _ -> "Row"
  Record _ -> "Record"
  ForAll _ _ -> "ForAll"
  ConstrainedType _ _ -> "ConstrainedType"
  TypeLam _ _ -> "TypeLam"
