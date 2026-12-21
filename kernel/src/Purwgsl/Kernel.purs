-- | Reusable host-neutral kernel compiler API for `purwgsl`.
-- |
-- | Allows native host backends (`purust`, `gopurs`, etc.) to inspect in-memory
-- | PBO-optimized PureScript modules, check strict bit-exact GPU eligibility,
-- | estimate per-element compute cost, and emit WGSL `@compute` shaders plus
-- | host-neutral `LayoutBundle` metadata without spawning a CLI subprocess or
-- | generating JavaScript layout bridges.
module Purwgsl.Kernel
  ( IneligibleReason(..)
  , showIneligibleReason
  , FoldAssocOp(..)
  , KernelOptions
  , defaultKernelOptions
  , KernelCost
  , MapKernelSpec
  , MapCapsKernelSpec
  , RangeMapKernelSpec
  , FoldKernelSpec
  , RangeFoldKernelSpec
  , RecordRangeFoldKernelSpec
  , ZipWithKernelSpec
  , ZipFoldKernelSpec
  , FilterKernelSpec
  , MapMaybeKernelSpec
  , ScanKernelSpec
  , ScanKernelArtifact
  , TiledMatMulSpec
  , TiledMatMulArtifact
  , HistogramKernelSpec
  , KernelArtifact
  , checkTypeEligibility
  , checkFunctionEligibility
  , estimateKernelCost
  , tryCompileMapKernel
  , tryCompileMapWithCapsKernel
  , tryCompileRangeMapKernel
  , tryCompileFoldKernel
  , tryCompileRangeFoldKernel
  , tryCompileRecordRangeFoldKernel
  , tryCompileZipWithKernel
  , tryCompileZipFoldKernel
  , tryCompileFilterKernel
  , tryCompileMapMaybeKernel
  , tryCompileScanKernel
  , tryCompileTiledMatMulKernel
  , tryCompileTiledMatMulF32Kernel
  , tryCompileHistogramKernel
  ) where

import Prelude

import Data.Array as Array
import Data.Array.NonEmpty as NEA
import Data.Either (Either(..))
import Data.Foldable (foldl)
import Data.Int.Bits as Bits
import Data.Map (Map)
import Data.Map as Map
import Data.Maybe (Maybe(..), fromMaybe, isJust, maybe)
import Data.Set (Set)
import Data.Set as Set
import Data.String as String
import Data.Tuple (Tuple(..))
import PureScript.Backend.Optimizer.Convert (BackendModule)
import PureScript.Backend.Optimizer.CoreFn (ExprType(..), Ident(..), Literal(..), ModuleName(..), Prop(..), ProperName(..), Qualified(..))
import PureScript.Backend.Optimizer.Semantics (NeutralExpr(..))
import PureScript.Backend.Optimizer.Substitute (substituteExprType)
import PureScript.Backend.Optimizer.Syntax (BackendOperator(..), BackendOperator1(..), BackendOperator2(..), BackendOperatorNum(..), BackendSyntax(Abs, Accessor, App, Branch, CtorDef, CtorSaturated, EffectBind, EffectDefer, EffectPure, Fail, Let, LetRec, Lit, Local, PrimEffect, PrimOp, PrimUndefined, Typed, UncurriedAbs, UncurriedApp, UncurriedEffectAbs, UncurriedEffectApp, Update, Var), Pair(..))
import PureScript.Backend.Optimizer.Syntax as Syn
import Purwgsl.Builtins (isBuiltinQualified)
import Purwgsl.CodeGen (CompiledHelperFn, compileHelperFunction, desugarTopSelfTailRec)
import Purwgsl.Layout (LayoutBundle, computeLayouts)
import Purwgsl.Printer (printModule)
import Purwgsl.Types (NewtypeInfo, StructKind(..), TypeRegistry, emptyRegistry, extractFuncSignature, lookupStruct, registerDataDecls, registerNewtypes, seedStandardDataDecls, setRegistryEmitNativeF64, setRegistryEnableF16, stripTypeWrappers)
import Purwgsl.WgslAst (WgslAddrSpace(..), WgslBinding, WgslExpr(..), WgslFn, WgslModule, WgslStmt(..), WgslType(..))

data IneligibleReason
  = UsesFloat64Number String
  | UsesUnsupportedType String
  | UsesRecursiveAdt String
  | UsesUnsupportedEffect String
  | UsesTrappingOrUnsafeOp String
  | UsesUnsupportedBuiltin String
  | UsesDynamicClosure String
  | UnsupportedSignature String
  | MissingBinding String
  | CodegenRejected String

derive instance Eq IneligibleReason

showIneligibleReason :: IneligibleReason -> String
showIneligibleReason = case _ of
  UsesFloat64Number detail -> "Float64 Number requires explicit f32 opt-in: " <> detail
  UsesUnsupportedType detail -> "Unsupported GPU kernel type: " <> detail
  UsesRecursiveAdt fqn -> "Recursive ADT is not eligible for flat GPU kernels: " <> fqn
  UsesUnsupportedEffect detail -> "Effectful or ST operation cannot run on GPU: " <> detail
  UsesTrappingOrUnsafeOp detail -> "Potentially trapping or unsafe operation cannot run on GPU: " <> detail
  UsesUnsupportedBuiltin name -> "Unsupported external/foreign reference: " <> name
  UsesDynamicClosure detail -> "Dynamic closure or higher-order function value cannot materialize on GPU: " <> detail
  UnsupportedSignature detail -> "Unsupported kernel signature: " <> detail
  MissingBinding name -> "Kernel binding not found in optimized modules: " <> name
  CodegenRejected err -> "WGSL codegen rejected kernel: " <> err

data FoldAssocOp
  = FoldAddI32
  | FoldMulI32
  | FoldBitAndI32
  | FoldBitOrI32
  | FoldBitXorI32
  | FoldMinI32
  | FoldMaxI32

derive instance Eq FoldAssocOp

type KernelOptions =
  { workgroupSize :: Int
  , allowF32 :: Boolean
  , emitNativeF64 :: Boolean
  , enableF16 :: Boolean
  , strictEuclideanInt :: Boolean
  , paramsName :: String
  , itemName :: String
  , outItemName :: String
  }

defaultKernelOptions :: KernelOptions
defaultKernelOptions =
  { workgroupSize: 256
  , allowF32: false
  , emitNativeF64: false
  , enableF16: false
  , strictEuclideanInt: true
  , paramsName: "KernelParams"
  , itemName: "KernelItem"
  , outItemName: "KernelOut"
  }

type KernelCost =
  { estimatedOps :: Int
  , hasLoop :: Boolean
  , loopCount :: Int
  }

type MapKernelSpec =
  { mainModule :: ModuleName
  , targetFn :: Qualified Ident
  , withIndex :: Boolean
  , hasParams :: Boolean
  }

type MapCapsKernelSpec =
  { mainModule :: ModuleName
  , targetFn :: Qualified Ident
  , withIndex :: Boolean
  , hasParams :: Boolean
  , arrayCapCount :: Int
  }

type RangeMapKernelSpec =
  { mainModule :: ModuleName
  , targetFn :: Qualified Ident
  , withIndex :: Boolean
  , hasParams :: Boolean
  , arrayCapCount :: Int
  }

type FoldKernelSpec =
  { mainModule :: ModuleName
  , assocOp :: FoldAssocOp
  , mapFn :: Maybe (Qualified Ident)
  , withIndex :: Boolean
  , hasParams :: Boolean
  }

type RangeFoldKernelSpec =
  { mainModule :: ModuleName
  , assocOp :: FoldAssocOp
  , mapFn :: Qualified Ident
  , hasParams :: Boolean
  }

type RecordRangeFoldKernelSpec =
  { mainModule :: ModuleName
  , fieldOps :: Array { psName :: String, assocOp :: FoldAssocOp }
  , mapFn :: Qualified Ident
  , hasParams :: Boolean
  }

type ZipWithKernelSpec =
  { mainModule :: ModuleName
  , targetFn :: Qualified Ident
  , hasParams :: Boolean
  }

type ZipFoldKernelSpec =
  { mainModule :: ModuleName
  , assocOp :: FoldAssocOp
  , mapFn :: Qualified Ident
  , hasParams :: Boolean
  }

type FilterKernelSpec =
  { mainModule :: ModuleName
  , predFn :: Qualified Ident
  , hasParams :: Boolean
  }

type MapMaybeKernelSpec =
  { mainModule :: ModuleName
  , mapFn :: Qualified Ident
  , hasParams :: Boolean
  }

type ScanKernelSpec =
  { assocOp :: FoldAssocOp
  }

type ScanKernelArtifact =
  { blockScanWgsl :: String
  , applyPrefixWgsl :: String
  , workgroupSize :: Int
  }

type KernelArtifact =
  { wgsl :: String
  , wgslModule :: WgslModule
  , layoutBundle :: LayoutBundle
  , bindings :: Array WgslBinding
  , workgroupSize :: Int
  , hasParams :: Boolean
  , paramsType :: Maybe WgslType
  , paramsStorageType :: Maybe WgslType
  , paramsIsBoolAsU32 :: Boolean
  , inElemType :: WgslType
  , inStorageType :: WgslType
  , inIsBoolAsU32 :: Boolean
  , outElemType :: WgslType
  , outStorageType :: WgslType
  , outIsBoolAsU32 :: Boolean
  , cost :: KernelCost
  }

-- ---------------------------------------------------------------------------
-- Shared module indexing helpers
-- ---------------------------------------------------------------------------

buildRegistry :: Boolean -> Boolean -> NewtypeInfo -> Array BackendModule -> TypeRegistry
buildRegistry enableF16 emitNativeF64 newtypes modules =
  setRegistryEmitNativeF64 emitNativeF64
    (setRegistryEnableF16 enableF16
      (registerNewtypes newtypes (foldl (\r m -> registerDataDecls m.name m.dataDecls r) (seedStandardDataDecls emptyRegistry) modules)))

collectGlobalExprs :: Array BackendModule -> Map (Qualified Ident) NeutralExpr
collectGlobalExprs =
  foldl
    (\acc mod ->
      foldl
        (\m group ->
          foldl (\m' (Tuple ident expr) ->
            let q = Qualified (Just mod.name) ident
            in Map.insert q (desugarTopSelfTailRec q expr) m'
          ) m group.bindings
        )
        acc
        mod.bindings
    )
    Map.empty

collectGlobalTypes :: Map (Qualified Ident) ExprType -> Array BackendModule -> Map (Qualified Ident) ExprType
collectGlobalTypes rawTypes modules =
  let
    fromMods = foldl
      (\acc mod ->
        foldl
          (\m group ->
            foldl
              (\m' (Tuple ident expr) -> case expr of
                NeutralExpr (Typed ty _) -> Map.insert (Qualified (Just mod.name) ident) ty m'
                _ -> m'
              )
              m
              group.bindings
          )
          acc
          mod.bindings
      )
      Map.empty
      modules
  in
    Map.union fromMods rawTypes

qualName :: Qualified Ident -> String
qualName (Qualified mbMod (Ident nm)) = case mbMod of
  Just (ModuleName m) -> m <> "." <> nm
  Nothing -> nm

-- ---------------------------------------------------------------------------
-- 1. Strict Type Eligibility (bit-exact by default, detects recursive ADTs)
-- ---------------------------------------------------------------------------

checkTypeEligibility :: Boolean -> TypeRegistry -> ExprType -> Either IneligibleReason Unit
checkTypeEligibility allowF32 reg ty = checkTypeRec false allowF32 reg Set.empty ty

checkInternalTypedEligibility :: Boolean -> TypeRegistry -> ExprType -> Either IneligibleReason Unit
checkInternalTypedEligibility allowF32 reg ty = checkTypeRec true allowF32 reg Set.empty ty

checkTypeRec :: Boolean -> Boolean -> TypeRegistry -> Set String -> ExprType -> Either IneligibleReason Unit
checkTypeRec allowTypeVars allowF32 reg visiting rawTy = case stripTypeWrappers rawTy of
  Int -> Right unit
  Boolean -> Right unit
  Unit -> Right unit
  Number ->
    if allowF32 || reg.emitNativeF64 then Right unit
    else Left (UsesFloat64Number "Prim.Number")
  String -> Left (UsesUnsupportedType "Prim.String")
  Char -> Left (UsesUnsupportedType "Prim.Char")
  Func _ _ -> Left (UsesDynamicClosure "Function value in data type")
  Array _ -> Left (UsesUnsupportedType "Nested dynamic Prim.Array inside kernel value")
  TypeVar v ->
    if allowTypeVars then Right unit
    else Left (UsesUnsupportedType ("Uninstantiated type variable " <> v))
  Any -> Left (UsesUnsupportedType "Dynamic Any type")
  TypeLevelString _ -> Right unit
  Record (Row fields Nothing) ->
    foldl (\acc (Tuple _ fty) -> acc *> checkTypeRec allowTypeVars allowF32 reg visiting fty) (Right unit) fields
  Record (Row _ (Just _)) ->
    Left (UsesUnsupportedType "Open polymorphic record row")
  Row _ _ ->
    Left (UsesUnsupportedType "Bare Row type")
  TypeApp _ _ ->
    Left (UsesUnsupportedType "Unresolved TypeApp")
  TypeLam _ _ ->
    Left (UsesUnsupportedType "Unresolved TypeLam")
  ADT "Prim.Int" _ _ -> Right unit
  ADT "Prim.Boolean" _ _ -> Right unit
  ADT "Data.Unit.Unit" _ _ -> Right unit
  ADT "Purwgsl.UInt.UInt" _ _ -> Right unit
  ADT "Data.Float32.Float32" _ _ -> Right unit
  ADT _ [ "Data", "Float32", "Float32" ] _ -> Right unit
  ADT "Purwgsl.Vec.Vec2i" _ _ -> Right unit
  ADT "Purwgsl.Vec.Vec2u" _ _ -> Right unit
  ADT "Purwgsl.Vec.Vec3i" _ _ -> Right unit
  ADT "Purwgsl.Vec.Vec3u" _ _ -> Right unit
  ADT "Prim.Number" _ _ ->
    if allowF32 || reg.emitNativeF64 then Right unit else Left (UsesFloat64Number "Prim.Number")
  ADT "Purwgsl.Vec.Vec2" _ _ ->
    if allowF32 then Right unit else Left (UsesFloat64Number "Purwgsl.Vec.Vec2 (f32)")
  ADT "Purwgsl.Vec.Vec3" _ _ ->
    if allowF32 then Right unit else Left (UsesFloat64Number "Purwgsl.Vec.Vec3 (f32)")
  ADT "Purwgsl.Vec.Vec4" _ _ ->
    if allowF32 then Right unit else Left (UsesFloat64Number "Purwgsl.Vec.Vec4 (f32)")
  ADT "Purwgsl.Mat.Mat2" _ _ ->
    if allowF32 then Right unit else Left (UsesFloat64Number "Purwgsl.Mat.Mat2 (f32)")
  ADT "Purwgsl.Mat.Mat3" _ _ ->
    if allowF32 then Right unit else Left (UsesFloat64Number "Purwgsl.Mat.Mat3 (f32)")
  ADT "Purwgsl.Mat.Mat4" _ _ ->
    if allowF32 then Right unit else Left (UsesFloat64Number "Purwgsl.Mat.Mat4 (f32)")
  ADT "Purwgsl.Half.Half" _ _ ->
    if allowF32 then Right unit else Left (UsesFloat64Number "Purwgsl.Half.Half (f16/f32)")
  ADT "Purwgsl.Half.Vec4h" _ _ ->
    if allowF32 then Right unit else Left (UsesFloat64Number "Purwgsl.Half.Vec4h (f16/f32)")
  ADT "Purwgsl.FixedArray.FixedArray" _ [ _, elemTy ] ->
    checkTypeRec allowTypeVars allowF32 reg visiting elemTy
  ADT fqn _ typeArgs ->
    if Set.member fqn visiting then
      Left (UsesRecursiveAdt fqn)
    else if isEffectOrStType fqn then
      Left (UsesUnsupportedEffect fqn)
    else if Array.null typeArgs && Map.member fqn reg.compactEnums then
      Right unit
    else if Set.member fqn reg.newtypeTypes then
      case Map.lookup fqn reg.dataDecls of
        Nothing -> Left (UsesUnsupportedType ("Unknown newtype: " <> fqn))
        Just decl -> case decl.constructors of
          [ singleCtor ] -> case singleCtor.fields of
            [ innerTy ] ->
              let substMap = Map.fromFoldable (Array.zip decl.vars typeArgs)
              in checkTypeRec allowTypeVars allowF32 reg (Set.insert fqn visiting) (substituteExprType substMap innerTy)
            _ -> Left (UsesUnsupportedType ("Invalid newtype fields: " <> fqn))
          _ -> Left (UsesUnsupportedType ("Invalid newtype constructors: " <> fqn))
    else
      case Map.lookup fqn reg.dataDecls of
        Nothing -> Left (UsesUnsupportedType ("Unknown or foreign ADT: " <> fqn))
        Just decl ->
          let
            visiting' = Set.insert fqn visiting
            substMap = Map.fromFoldable (Array.zip decl.vars typeArgs)
          in
            foldl
              (\acc ctor ->
                foldl
                  (\a fty -> a *> checkTypeRec allowTypeVars allowF32 reg visiting' (substituteExprType substMap fty))
                  acc
                  ctor.fields
              )
              (Right unit)
              decl.constructors
  _ -> Left (UsesUnsupportedType "Unsupported non-flat TAST type")

isEffectOrStType :: String -> Boolean
isEffectOrStType fqn =
  fqn == "Effect.Effect"
    || fqn == "Effect.Aff.Aff"
    || fqn == "Control.Monad.ST.Internal.ST"
    || fqn == "Control.Monad.ST.Internal.STRef"
    || fqn == "Effect.Ref.Ref"
    || fqn == "Data.Array.ST.STArray"

-- ---------------------------------------------------------------------------
-- 2. Reachable Expression Eligibility Check
-- ---------------------------------------------------------------------------

checkFunctionEligibility
  :: KernelOptions
  -> Qualified Ident
  -> Map (Qualified Ident) ExprType
  -> NewtypeInfo
  -> Array BackendModule
  -> Either IneligibleReason Unit
checkFunctionEligibility opts targetFn rawTypes newtypes modules =
  let
    reg = buildRegistry opts.enableF16 opts.emitNativeF64 newtypes modules
    globalExprs = collectGlobalExprs modules
    globalTypes = collectGlobalTypes rawTypes modules
  in
    checkFnRec opts reg globalExprs globalTypes Set.empty targetFn

checkFnRec
  :: KernelOptions
  -> TypeRegistry
  -> Map (Qualified Ident) NeutralExpr
  -> Map (Qualified Ident) ExprType
  -> Set (Qualified Ident)
  -> Qualified Ident
  -> Either IneligibleReason Unit
checkFnRec opts reg globalExprs globalTypes visiting qFn =
  if Set.member qFn visiting then
    Left (UsesUnsupportedBuiltin ("Top-level recursive call not supported in WGSL: " <> qualName qFn))
  else
    case Map.lookup qFn globalExprs of
      Nothing -> Left (MissingBinding (qualName qFn))
      Just expr -> do
        -- Check signature argument and return value types when known
        case Map.lookup qFn globalTypes of
          Nothing -> Right unit
          Just rawSig -> do
            when (hasPartialConstraint rawSig) $
              Left (UsesTrappingOrUnsafeOp ("Partial constraint on " <> qualName qFn))
            let sig = extractFuncSignature rawSig
            _ <- foldl (\acc argTy -> acc *> checkArgOrValueType opts.allowF32 reg argTy) (Right unit) sig.args
            checkTypeEligibility opts.allowF32 reg sig.ret
        checkTopLambda opts reg globalExprs globalTypes (Set.insert qFn visiting) expr

hasPartialConstraint :: ExprType -> Boolean
hasPartialConstraint = case _ of
  ForAll _ inner -> hasPartialConstraint inner
  ConstrainedType constraints inner ->
    Array.any (\(Tuple clsParts _) -> clsParts == [ "Prim", "Partial" ]) constraints
      || hasPartialConstraint inner
  _ -> false

checkArgOrValueType :: Boolean -> TypeRegistry -> ExprType -> Either IneligibleReason Unit
checkArgOrValueType allowF32 reg ty = case stripTypeWrappers ty of
  -- Static HOF parameters can exist on intermediate helpers inlined by PBO/Purwgsl.Hof,
  -- but we still reject top-level kernel arguments of Func type directly in `checkSignature`.
  Func _ _ -> Left (UsesDynamicClosure "Function-typed parameter in reachable kernel helper")
  -- Top-level read-only `Array Int` / `Array Float32` (and `SHADER_F64` `Array Number`)
  -- storage buffer captures (1..4) are eligible as read-only parameters.
  Array elemTy ->
    let et = stripTypeWrappers elemTy
    in if et == Int || isFloat32Type et || ((allowF32 || reg.emitNativeF64) && et == Number) then Right unit
       else Left (UsesUnsupportedType "Only read-only Array Int / Float32 captures are supported in GPU kernels")
  other -> checkTypeEligibility allowF32 reg other

-- | Unwrap outer `Typed` and function parameter abstractions (`Abs` / `UncurriedAbs`)
-- | at the entry of a top-level function or `LetRec` loop binding.
checkTopLambda
  :: KernelOptions
  -> TypeRegistry
  -> Map (Qualified Ident) NeutralExpr
  -> Map (Qualified Ident) ExprType
  -> Set (Qualified Ident)
  -> NeutralExpr
  -> Either IneligibleReason Unit
checkTopLambda opts reg globalExprs globalTypes visiting (NeutralExpr syn) = case syn of
  Typed _ inner -> checkTopLambda opts reg globalExprs globalTypes visiting inner
  Abs _ body -> checkTopLambda opts reg globalExprs globalTypes visiting body
  UncurriedAbs _ body -> checkTopLambda opts reg globalExprs globalTypes visiting body
  _ -> checkExprRec opts reg globalExprs globalTypes visiting (NeutralExpr syn)

checkExprRec
  :: KernelOptions
  -> TypeRegistry
  -> Map (Qualified Ident) NeutralExpr
  -> Map (Qualified Ident) ExprType
  -> Set (Qualified Ident)
  -> NeutralExpr
  -> Either IneligibleReason Unit
checkExprRec opts reg globalExprs globalTypes visiting (NeutralExpr syn) = case syn of
  Typed ty inner -> do
    case inner of
      NeutralExpr (Abs _ _) -> Right unit
      NeutralExpr (UncurriedAbs _ _) -> Right unit
      NeutralExpr (Local _ _) -> case stripTypeWrappers ty of
        Array elemTy ->
          let et = stripTypeWrappers elemTy
          in if et == Int || isFloat32Type et || ((opts.allowF32 || reg.emitNativeF64) && et == Number) then Right unit
             else case et of
               TypeVar _ -> Right unit
               _ -> Left (UsesUnsupportedType "Only read-only Array Int / Float32 captures are supported in GPU kernels")
        _ -> checkValueOrFuncType ty
      NeutralExpr (Var _) -> checkValueOrFuncType ty
      _ -> checkValueOrFuncType ty
    checkExprRec opts reg globalExprs globalTypes visiting inner
    where
    checkValueOrFuncType t = case stripTypeWrappers t of
      Func _ _ -> Right unit
      other -> checkInternalTypedEligibility opts.allowF32 reg other

  Local _ _ -> Right unit
  PrimUndefined -> Right unit

  Lit lit -> case lit of
    LitInt _ -> Right unit
    LitBoolean _ -> Right unit
    LitNumber _ ->
      if opts.allowF32 || opts.emitNativeF64 then Right unit
      else Left (UsesFloat64Number "Float literal")
    LitString _ -> Left (UsesUnsupportedType "String literal")
    LitChar _ -> Left (UsesUnsupportedType "Char literal")
    LitArray elems ->
      foldl (\acc e -> acc *> checkExprRec opts reg globalExprs globalTypes visiting e) (Right unit) elems
    LitRecord props ->
      foldl (\acc (Prop _ e) -> acc *> checkExprRec opts reg globalExprs globalTypes visiting e) (Right unit) props

  Var q -> checkVarRef opts reg globalExprs globalTypes visiting q

  App fn args -> do
    let argArr = NEA.toArray args
    if isArrayIndexImplExpr fn then
      checkSafeIndexImplArgs opts reg globalExprs globalTypes visiting argArr
    else if isFloat32FromNumberLit fn argArr then
      Right unit
    else if isHofCallExpr fn then
      foldl (\acc a -> acc *> checkTopLambda opts reg globalExprs globalTypes visiting a) (Right unit) argArr
    else do
      _ <- checkExprRec opts reg globalExprs globalTypes visiting fn
      foldl (\acc a -> acc *> checkExprRec opts reg globalExprs globalTypes visiting a) (Right unit) argArr

  UncurriedApp fn args -> do
    if isArrayIndexImplExpr fn then
      checkSafeIndexImplArgs opts reg globalExprs globalTypes visiting args
    else if isFloat32FromNumberLit fn args then
      Right unit
    else if isHofCallExpr fn then
      foldl (\acc a -> acc *> checkTopLambda opts reg globalExprs globalTypes visiting a) (Right unit) args
    else do
      _ <- checkExprRec opts reg globalExprs globalTypes visiting fn
      foldl (\acc a -> acc *> checkExprRec opts reg globalExprs globalTypes visiting a) (Right unit) args

  CtorSaturated _ _ _ _ fields ->
    foldl (\acc (Tuple _ e) -> acc *> checkExprRec opts reg globalExprs globalTypes visiting e) (Right unit) fields

  Accessor target _ ->
    checkExprRec opts reg globalExprs globalTypes visiting target

  Update target props -> do
    _ <- checkExprRec opts reg globalExprs globalTypes visiting target
    foldl (\acc (Prop _ e) -> acc *> checkExprRec opts reg globalExprs globalTypes visiting e) (Right unit) props

  PrimOp op -> checkPrimOp opts reg globalExprs globalTypes visiting op

  Let _ _ valExpr bodyExpr -> do
    _ <- checkExprRec opts reg globalExprs globalTypes visiting valExpr
    checkExprRec opts reg globalExprs globalTypes visiting bodyExpr

  LetRec _ bindings bodyExpr -> do
    _ <- foldl (\acc (Tuple _ rhs) -> acc *> checkTopLambda opts reg globalExprs globalTypes visiting rhs) (Right unit) (NEA.toArray bindings)
    checkExprRec opts reg globalExprs globalTypes visiting bodyExpr

  Branch branches fallback -> do
    _ <- foldl
      (\acc (Pair cond body) ->
        acc
          *> checkExprRec opts reg globalExprs globalTypes visiting cond
          *> checkExprRec opts reg globalExprs globalTypes visiting body
      )
      (Right unit)
      (NEA.toArray branches)
    if isUnreachableFallback fallback then Right unit
    else checkExprRec opts reg globalExprs globalTypes visiting fallback

  Abs _ _ ->
    Left (UsesDynamicClosure "Lambda expression cannot be materialized as a GPU runtime value")
  UncurriedAbs _ _ ->
    Left (UsesDynamicClosure "Uncurried lambda cannot be materialized as a GPU runtime value")
  CtorDef _ _ _ _ ->
    Left (UsesDynamicClosure "Unapplied constructor function value")
  EffectBind _ _ _ _ ->
    Left (UsesUnsupportedEffect "EffectBind")
  EffectPure _ ->
    Left (UsesUnsupportedEffect "EffectPure")
  EffectDefer _ ->
    Left (UsesUnsupportedEffect "EffectDefer")
  UncurriedEffectApp _ _ ->
    Left (UsesUnsupportedEffect "UncurriedEffectApp")
  UncurriedEffectAbs _ _ ->
    Left (UsesUnsupportedEffect "UncurriedEffectAbs")
  PrimEffect _ ->
    Left (UsesUnsupportedEffect "PrimEffect")
  Fail msg ->
    Left (UsesTrappingOrUnsafeOp ("Reachable Fail/partial branch: " <> msg))
  Syn.TypeApp inner _ ->
    checkExprRec opts reg globalExprs globalTypes visiting inner

isUnreachableFallback :: NeutralExpr -> Boolean
isUnreachableFallback (NeutralExpr syn) = case syn of
  Typed _ inner -> isUnreachableFallback inner
  Fail _ -> true
  PrimUndefined -> true
  _ -> false

isHofCallExpr :: NeutralExpr -> Boolean
isHofCallExpr (NeutralExpr syn) = case syn of
  Typed _ inner -> isHofCallExpr inner
  Var (Qualified (Just (ModuleName "Purwgsl.Hof")) _) -> true
  _ -> false

isArrayIndexImplExpr :: NeutralExpr -> Boolean
isArrayIndexImplExpr (NeutralExpr syn) = case syn of
  Typed _ inner -> isArrayIndexImplExpr inner
  Syn.TypeApp inner _ -> isArrayIndexImplExpr inner
  Var (Qualified (Just (ModuleName "Data.Array")) (Ident "indexImpl")) -> true
  _ -> false

isFloat32FromNumberLit :: NeutralExpr -> Array NeutralExpr -> Boolean
isFloat32FromNumberLit fn args = isFromNum fn && case args of
  [ a ] -> isNumLit a
  _ -> false
  where
  isFromNum (NeutralExpr syn) = case syn of
    Typed _ inner -> isFromNum inner
    Syn.TypeApp inner _ -> isFromNum inner
    Var (Qualified (Just (ModuleName "Data.Float32")) (Ident "fromNumber")) -> true
    _ -> false
  isNumLit (NeutralExpr syn) = case syn of
    Typed _ inner -> isNumLit inner
    Lit (LitNumber _) -> true
    PrimOp (Op1 OpNumberNegate x) -> isNumLit x
    _ -> false

isKernelMaybeJust :: NeutralExpr -> Boolean
isKernelMaybeJust (NeutralExpr syn) = case syn of
  Typed _ inner -> isKernelMaybeJust inner
  Syn.TypeApp inner _ -> isKernelMaybeJust inner
  CtorDef _ (ProperName "Maybe") (Ident "Just") _ -> true
  Var (Qualified (Just (ModuleName "Data.Maybe")) (Ident "Just")) -> true
  Abs binders body | NEA.length binders == 1 ->
    let Tuple _ lvl = NEA.head binders
    in case body of
      NeutralExpr (Typed _ b) -> isJustSat lvl b
      other -> isJustSat lvl other
  _ -> false
  where
  isJustSat lvl (NeutralExpr s) = case s of
    Typed _ inner -> isJustSat lvl inner
    CtorSaturated (Qualified (Just (ModuleName "Data.Maybe")) (Ident "Just")) _ _ _ [ Tuple _ arg ] ->
      isLocalLvl lvl arg
    _ -> false
  isLocalLvl lvl (NeutralExpr s) = case s of
    Typed _ inner -> isLocalLvl lvl inner
    Local _ l -> l == lvl
    _ -> false

isKernelMaybeNothing :: NeutralExpr -> Boolean
isKernelMaybeNothing (NeutralExpr syn) = case syn of
  Typed _ inner -> isKernelMaybeNothing inner
  Syn.TypeApp inner _ -> isKernelMaybeNothing inner
  CtorSaturated (Qualified (Just (ModuleName "Data.Maybe")) (Ident "Nothing")) _ _ _ [] -> true
  Var (Qualified (Just (ModuleName "Data.Maybe")) (Ident "Nothing")) -> true
  _ -> false

checkSafeIndexImplArgs
  :: KernelOptions
  -> TypeRegistry
  -> Map (Qualified Ident) NeutralExpr
  -> Map (Qualified Ident) ExprType
  -> Set (Qualified Ident)
  -> Array NeutralExpr
  -> Either IneligibleReason Unit
checkSafeIndexImplArgs opts reg globalExprs globalTypes visiting = case _ of
  [ jArg, nArg, arrArg, idxArg ]
    | isKernelMaybeJust jArg && isKernelMaybeNothing nArg ->
        checkExprRec opts reg globalExprs globalTypes visiting arrArg
          *> checkExprRec opts reg globalExprs globalTypes visiting idxArg
    | otherwise ->
        Left (UsesDynamicClosure "Data.Array.indexImpl with non-Maybe callbacks")
  _ ->
    Left (UnsupportedSignature "Data.Array.indexImpl expected 4 arguments")

checkPrimOp
  :: KernelOptions
  -> TypeRegistry
  -> Map (Qualified Ident) NeutralExpr
  -> Map (Qualified Ident) ExprType
  -> Set (Qualified Ident)
  -> BackendOperator NeutralExpr
  -> Either IneligibleReason Unit
checkPrimOp opts reg globalExprs globalTypes visiting = case _ of
  Op1 op1 a -> do
    case op1 of
      OpNumberNegate | not (opts.allowF32 || opts.emitNativeF64) -> Left (UsesFloat64Number "OpNumberNegate")
      _ -> Right unit
    checkExprRec opts reg globalExprs globalTypes visiting a
  Op2 op2 a b -> do
    case op2 of
      OpNumberNum _ | not (opts.allowF32 || opts.emitNativeF64) -> Left (UsesFloat64Number "OpNumberNum")
      OpNumberOrd _ | not (opts.allowF32 || opts.emitNativeF64) -> Left (UsesFloat64Number "OpNumberOrd")
      OpStringAppend -> Left (UsesUnsupportedType "OpStringAppend")
      OpStringOrd _ -> Left (UsesUnsupportedType "OpStringOrd")
      OpCharOrd _ -> Left (UsesUnsupportedType "OpCharOrd")
      _ -> Right unit
    _ <- checkExprRec opts reg globalExprs globalTypes visiting a
    checkExprRec opts reg globalExprs globalTypes visiting b

checkVarRef
  :: KernelOptions
  -> TypeRegistry
  -> Map (Qualified Ident) NeutralExpr
  -> Map (Qualified Ident) ExprType
  -> Set (Qualified Ident)
  -> Qualified Ident
  -> Either IneligibleReason Unit
checkVarRef opts reg globalExprs globalTypes visiting q@(Qualified mbMod (Ident nm)) =
  let
    fqn = qualName q
    modStr = case mbMod of
      Just (ModuleName m) -> m
      Nothing -> ""
  in
    if isTrappingModule modStr then
      Left (UsesTrappingOrUnsafeOp fqn)
    else if isEffectModule modStr then
      Left (UsesUnsupportedEffect fqn)
    else if not opts.allowF32 && modStr == "Data.Float32" && nm == "toNumber" && not opts.emitNativeF64 then
      Left (UsesFloat64Number fqn)
    else if not opts.allowF32 && isFloatBuiltin modStr nm && not (opts.emitNativeF64 && isF64SupportedBuiltin modStr nm) then
      Left (UsesFloat64Number fqn)
    else if isBuiltinQualified q || modStr == "Purwgsl.Hof" || isKnownCtorInRegistry reg fqn then
      Right unit
    else if Map.member q globalExprs then
      checkFnRec opts reg globalExprs globalTypes visiting q
    else
      Left (UsesUnsupportedBuiltin fqn)

isTrappingModule :: String -> Boolean
isTrappingModule m =
  m == "Partial.Unsafe"
    || m == "Partial"
    || m == "Effect.Exception"
    || m == "Effect.Exception.Unsafe"
    || m == "Unsafe.Coerce"
    || m == "Debug"
    || m == "Debug.Trace"

isEffectModule :: String -> Boolean
isEffectModule m =
  m == "Effect"
    || m == "Effect.Unsafe"
    || m == "Effect.Ref"
    || m == "Effect.Console"
    || m == "Effect.Aff"
    || m == "Control.Monad.ST"
    || m == "Control.Monad.ST.Internal"
    || m == "Control.Monad.ST.Ref"
    || m == "Data.Array.ST"

isFloatBuiltin :: String -> String -> Boolean
isFloatBuiltin modStr nm =
  modStr == "Data.Number"
    || modStr == "Purwgsl.Math"
    || modStr == "Purwgsl.Half"
    || modStr == "Purwgsl.Mat"
    || (modStr == "Data.Int" && (nm == "toNumber" || nm == "floor" || nm == "ceil" || nm == "round"))
    || (modStr == "Purwgsl.Vec" && not (String.contains (String.Pattern "i") nm || String.contains (String.Pattern "u") nm))
    || (modStr == "Purwgsl.UInt" && (nm == "toNumber" || nm == "fromNumber"))

-- | Subset of float builtins guaranteed to have native IEEE-754 `f64` support in
-- | WGSL/Naga/SPIR-V (`SHADER_F64`), excluding 32-bit-only GLSL.std.450 transcendentals.
isF64SupportedBuiltin :: String -> String -> Boolean
isF64SupportedBuiltin modStr nm =
  (modStr == "Data.Number" && (nm == "abs" || nm == "sqrt" || nm == "floor" || nm == "ceil" || nm == "round" || nm == "min" || nm == "max" || nm == "pi" || nm == "tau" || nm == "e"))
    || (modStr == "Data.Int" && (nm == "toNumber" || nm == "floor" || nm == "ceil" || nm == "round"))
    || (modStr == "Purwgsl.UInt" && (nm == "toNumber" || nm == "fromNumber"))

isKnownCtorInRegistry :: TypeRegistry -> String -> Boolean
isKnownCtorInRegistry reg fqn =
  Map.member fqn reg.ctorToEnum
    || Set.member fqn reg.newtypeCtors
    || isJust (Array.find hasCtor (Array.fromFoldable (Map.values reg.dataDecls)))
  where
  hasCtor decl =
    Array.any (\c -> String.contains (String.Pattern ("." <> c.name)) fqn && endsWith ("." <> c.name) fqn) decl.constructors
  endsWith suffix str =
    let
      sLen = String.length suffix
      len = String.length str
    in
      len >= sLen && String.drop (len - sLen) str == suffix

-- ---------------------------------------------------------------------------
-- 3. Static Kernel Cost Estimation (drives host CPU / GPU routing thresholds)
-- ---------------------------------------------------------------------------

estimateKernelCost :: Qualified Ident -> Array BackendModule -> KernelCost
estimateKernelCost targetFn modules =
  let
    globalExprs = collectGlobalExprs modules
  in
    estimateFnCost globalExprs Set.empty targetFn

emptyCost :: KernelCost
emptyCost = { estimatedOps: 0, hasLoop: false, loopCount: 0 }

addCost :: KernelCost -> KernelCost -> KernelCost
addCost a b =
  { estimatedOps: a.estimatedOps + b.estimatedOps
  , hasLoop: a.hasLoop || b.hasLoop
  , loopCount: a.loopCount + b.loopCount
  }

maxCost :: KernelCost -> KernelCost -> KernelCost
maxCost a b =
  { estimatedOps: max a.estimatedOps b.estimatedOps
  , hasLoop: a.hasLoop || b.hasLoop
  , loopCount: max a.loopCount b.loopCount
  }

scaleCost :: Int -> KernelCost -> KernelCost
scaleCost factor c =
  c { estimatedOps = c.estimatedOps * factor }

estimateFnCost :: Map (Qualified Ident) NeutralExpr -> Set (Qualified Ident) -> Qualified Ident -> KernelCost
estimateFnCost globalExprs visiting qFn =
  if Set.member qFn visiting then emptyCost
  else case Map.lookup qFn globalExprs of
    Nothing -> { estimatedOps: 1, hasLoop: false, loopCount: 0 }
    Just expr -> estimateExprCost globalExprs (Set.insert qFn visiting) expr

estimateExprCost :: Map (Qualified Ident) NeutralExpr -> Set (Qualified Ident) -> NeutralExpr -> KernelCost
estimateExprCost globalExprs visiting (NeutralExpr syn) = case syn of
  Typed _ inner -> estimateExprCost globalExprs visiting inner
  Syn.TypeApp inner _ -> estimateExprCost globalExprs visiting inner
  Abs _ body -> estimateExprCost globalExprs visiting body
  UncurriedAbs _ body -> estimateExprCost globalExprs visiting body
  Local _ _ -> emptyCost
  Lit _ -> emptyCost
  PrimUndefined -> emptyCost
  Fail _ -> emptyCost
  Var q ->
    if Map.member q globalExprs then estimateFnCost globalExprs visiting q
    else emptyCost
  PrimOp op -> case op of
    Op1 _ a -> addCost { estimatedOps: 1, hasLoop: false, loopCount: 0 } (estimateExprCost globalExprs visiting a)
    Op2 op2 a b ->
      let
        w = case op2 of
          OpIntNum OpMultiply -> 2
          OpIntNum OpDivide -> 4
          OpIntNum OpMod -> 4
          OpNumberNum OpDivide -> 3
          _ -> 1
      in
        addCost
          { estimatedOps: w, hasLoop: false, loopCount: 0 }
          (addCost (estimateExprCost globalExprs visiting a) (estimateExprCost globalExprs visiting b))
  App fn args ->
    let
      fnCost = estimateExprCost globalExprs visiting fn
      argsCost = foldl (\acc a -> addCost acc (estimateExprCost globalExprs visiting a)) emptyCost (NEA.toArray args)
    in
      addCost { estimatedOps: 1, hasLoop: false, loopCount: 0 } (addCost fnCost argsCost)
  UncurriedApp fn args ->
    let
      fnCost = estimateExprCost globalExprs visiting fn
      argsCost = foldl (\acc a -> addCost acc (estimateExprCost globalExprs visiting a)) emptyCost args
    in
      addCost { estimatedOps: 1, hasLoop: false, loopCount: 0 } (addCost fnCost argsCost)
  CtorSaturated _ _ _ _ fields ->
    foldl (\acc (Tuple _ e) -> addCost acc (estimateExprCost globalExprs visiting e)) { estimatedOps: 1, hasLoop: false, loopCount: 0 } fields
  Accessor target _ ->
    addCost { estimatedOps: 1, hasLoop: false, loopCount: 0 } (estimateExprCost globalExprs visiting target)
  Update target props ->
    foldl
      (\acc (Prop _ e) -> addCost acc (estimateExprCost globalExprs visiting e))
      (addCost { estimatedOps: 1, hasLoop: false, loopCount: 0 } (estimateExprCost globalExprs visiting target))
      props
  Let _ _ val body ->
    addCost (estimateExprCost globalExprs visiting val) (estimateExprCost globalExprs visiting body)
  LetRec _ bindings body ->
    let
      loopsCost = foldl
        (\acc (Tuple _ rhs) ->
          let
            rawBody = estimateExprCost globalExprs visiting rhs
            tripHint = fromMaybe 16 (extractLoopTripHint rhs)
            scaled = scaleCost tripHint (if rawBody.estimatedOps < 1 then rawBody { estimatedOps = 1 } else rawBody)
          in
            addCost acc { estimatedOps: scaled.estimatedOps, hasLoop: true, loopCount: scaled.loopCount + 1 }
        )
        emptyCost
        (NEA.toArray bindings)
      bodyCost = estimateExprCost globalExprs visiting body
    in
      addCost loopsCost bodyCost
  Branch branches fallback ->
    let
      condsCost = foldl (\acc (Pair c _) -> addCost acc (estimateExprCost globalExprs visiting c)) emptyCost (NEA.toArray branches)
      armsMax = foldl (\acc (Pair _ b) -> maxCost acc (estimateExprCost globalExprs visiting b)) emptyCost (NEA.toArray branches)
      fbCost = if isUnreachableFallback fallback then emptyCost else estimateExprCost globalExprs visiting fallback
    in
      addCost { estimatedOps: 2, hasLoop: false, loopCount: 0 } (addCost condsCost (maxCost armsMax fbCost))
  _ -> emptyCost

-- | Heuristic trip-count hint for constant-bounded `LetRec` loops (e.g. `r >= 64` or `iter < 256`).
extractLoopTripHint :: NeutralExpr -> Maybe Int
extractLoopTripHint (NeutralExpr syn) = case syn of
  Typed _ inner -> extractLoopTripHint inner
  Abs _ body -> extractLoopTripHint body
  UncurriedAbs _ body -> extractLoopTripHint body
  Branch branches _ ->
    case NEA.head branches of
      Pair cond _ -> extractBoundFromCond cond
  Let _ _ _ body -> extractLoopTripHint body
  _ -> Nothing

extractBoundFromCond :: NeutralExpr -> Maybe Int
extractBoundFromCond (NeutralExpr syn) = case syn of
  Typed _ inner -> extractBoundFromCond inner
  PrimOp (Op2 (OpIntOrd _) a b) ->
    case extractIntLit a, extractIntLit b of
      Just k, Nothing | k > 1 -> Just (min 256 (max 4 k))
      Nothing, Just k | k > 1 -> Just (min 256 (max 4 k))
      _, _ -> Nothing
  _ -> Nothing

extractIntLit :: NeutralExpr -> Maybe Int
extractIntLit (NeutralExpr syn) = case syn of
  Typed _ inner -> extractIntLit inner
  Lit (LitInt k) -> Just k
  _ -> Nothing

-- ---------------------------------------------------------------------------
-- 4. Compute Kernel Compilation (`tryCompileMapKernel` & `tryCompileFoldKernel`)
-- ---------------------------------------------------------------------------

storageHostType :: WgslType -> { storageTy :: WgslType, isBoolAsU32 :: Boolean }
storageHostType = case _ of
  TBool -> { storageTy: TU32, isBoolAsU32: true }
  other -> { storageTy: other, isBoolAsU32: false }

decodeStorageVal :: Boolean -> WgslExpr -> WgslExpr
decodeStorageVal isBool e =
  if isBool then EBinOp "!=" e (ELitU32 0) else e

encodeStorageVal :: Boolean -> WgslExpr -> WgslExpr
encodeStorageVal isBool e =
  if isBool then ECall "select" [ ELitU32 0, ELitU32 1, e ] else e

structNameOf :: WgslType -> Maybe String
structNameOf = case _ of
  TStruct n -> Just n
  _ -> Nothing

validateWorkgroupSize :: Int -> Either IneligibleReason Unit
validateWorkgroupSize wg =
  if wg > 0 && wg <= 256 && Bits.and wg (wg - 1) == 0 then Right unit
  else Left (UnsupportedSignature ("workgroupSize must be a power of 2 in 1..256, got " <> show wg))

-- | Compile a pure `Data.Array.map` / `mapWithIndex` kernel (with optional
-- | captured uniform params) into a host-neutral WGSL `@compute` artifact.
tryCompileMapKernel
  :: KernelOptions
  -> MapKernelSpec
  -> Map (Qualified Ident) ExprType
  -> NewtypeInfo
  -> Array BackendModule
  -> Either IneligibleReason KernelArtifact
tryCompileMapKernel opts spec =
  tryCompileMapWithCapsKernel opts
    { mainModule: spec.mainModule
    , targetFn: spec.targetFn
    , withIndex: spec.withIndex
    , hasParams: spec.hasParams
    , arrayCapCount: 0
    }

buildCapStorageBindings
  :: Int
  -> Int
  -> { storageBindings :: Array (Tuple Int String), capLenExprs :: Map String WgslExpr }
buildCapStorageBindings startArgIdx capCount =
  let
    axes = [ "x", "y", "z", "w" ]
    idxs = Array.range 0 (capCount - 1)
    storageBindings =
      if capCount <= 0 then []
      else map (\k -> Tuple (startArgIdx + k) ("cap_" <> show k)) idxs
    capLenExprs =
      if capCount <= 0 then Map.empty
      else Map.fromFoldable $ Array.mapMaybe
        (\k -> map (\ax -> Tuple ("cap_" <> show k) (EField (EVar "u_cap_lens") ax)) (Array.index axes k))
        idxs
  in
    { storageBindings, capLenExprs }

assignBindingIndices :: Array { addrSpace :: WgslAddrSpace, name :: String, ty :: WgslType } -> Array WgslBinding
assignBindingIndices =
  Array.mapWithIndex (\idx b -> { group: 0, binding: idx, addrSpace: b.addrSpace, name: b.name, ty: b.ty })

-- | Compile a pure `Data.Array.map` / `mapWithIndex` kernel with optional uniform
-- | params AND `0 <= arrayCapCount <= 4` read-only captured `Array Int` storage
-- | buffers (with exact logical lengths supplied via `u_cap_lens: vec4<i32>`).
tryCompileMapWithCapsKernel
  :: KernelOptions
  -> MapCapsKernelSpec
  -> Map (Qualified Ident) ExprType
  -> NewtypeInfo
  -> Array BackendModule
  -> Either IneligibleReason KernelArtifact
tryCompileMapWithCapsKernel opts spec rawTypes newtypes modules = do
  validateWorkgroupSize opts.workgroupSize
  when (spec.arrayCapCount < 0 || spec.arrayCapCount > 4) $
    Left (UnsupportedSignature ("arrayCapCount must be in 0..4, got " <> show spec.arrayCapCount))
  let
    reg = buildRegistry opts.enableF16 opts.emitNativeF64 newtypes modules
    globalTypes = collectGlobalTypes rawTypes modules
  rawSig <- case Map.lookup spec.targetFn globalTypes of
    Just ty -> Right ty
    Nothing -> Left (MissingBinding (qualName spec.targetFn))
  let sig = extractFuncSignature rawSig
  _ <- validateMapCapsSignature opts.allowF32 reg spec.hasParams spec.arrayCapCount spec.withIndex false sig
  _ <- checkFunctionEligibility opts spec.targetFn rawTypes newtypes modules
  let
    cost = estimateKernelCost spec.targetFn modules
    capStartIdx = if spec.hasParams then 1 else 0
    capSpec = buildCapStorageBindings capStartIdx spec.arrayCapCount
  compiled <- case compileHelperFunction
    { mainModule: spec.mainModule
    , targetFn: spec.targetFn
    , hasParams: spec.hasParams
    , withIndex: spec.withIndex
    , storageBindings: capSpec.storageBindings
    , capLenExprs: capSpec.capLenExprs
    , enableF16: opts.enableF16
    , emitNativeF64: opts.emitNativeF64
    , strictEuclideanInt: opts.strictEuclideanInt
    , workgroupSize: opts.workgroupSize
    , paramsName: opts.paramsName
    , itemName: opts.itemName
    , outItemName: opts.outItemName
    }
    rawTypes
    newtypes
    modules of
      Left err -> Left (CodegenRejected err)
      Right c -> Right c
  buildMapCapsArtifact opts spec capSpec.storageBindings compiled cost

-- | Compile a zero-upload `map` / `mapWithIndex` kernel directly over
-- | `Array.range lo hi` / `enumFromTo lo hi` (`u_range: vec4<i32>` carries
-- | `[lo, step, len, 0]`), with optional uniform params and `0..4` read-only
-- | captured `Array Int` storage buffers.
tryCompileRangeMapKernel
  :: KernelOptions
  -> RangeMapKernelSpec
  -> Map (Qualified Ident) ExprType
  -> NewtypeInfo
  -> Array BackendModule
  -> Either IneligibleReason KernelArtifact
tryCompileRangeMapKernel opts spec rawTypes newtypes modules = do
  validateWorkgroupSize opts.workgroupSize
  when (spec.arrayCapCount < 0 || spec.arrayCapCount > 4) $
    Left (UnsupportedSignature ("arrayCapCount must be in 0..4, got " <> show spec.arrayCapCount))
  let
    reg = buildRegistry opts.enableF16 opts.emitNativeF64 newtypes modules
    globalTypes = collectGlobalTypes rawTypes modules
  rawSig <- case Map.lookup spec.targetFn globalTypes of
    Just ty -> Right ty
    Nothing -> Left (MissingBinding (qualName spec.targetFn))
  let sig = extractFuncSignature rawSig
  _ <- validateMapCapsSignature opts.allowF32 reg spec.hasParams spec.arrayCapCount spec.withIndex true sig
  _ <- checkFunctionEligibility opts spec.targetFn rawTypes newtypes modules
  let
    cost = estimateKernelCost spec.targetFn modules
    capStartIdx = if spec.hasParams then 1 else 0
    capSpec = buildCapStorageBindings capStartIdx spec.arrayCapCount
  compiled <- case compileHelperFunction
    { mainModule: spec.mainModule
    , targetFn: spec.targetFn
    , hasParams: spec.hasParams
    , withIndex: spec.withIndex
    , storageBindings: capSpec.storageBindings
    , capLenExprs: capSpec.capLenExprs
    , enableF16: opts.enableF16
    , emitNativeF64: opts.emitNativeF64
    , strictEuclideanInt: opts.strictEuclideanInt
    , workgroupSize: opts.workgroupSize
    , paramsName: opts.paramsName
    , itemName: opts.itemName
    , outItemName: opts.outItemName
    }
    rawTypes
    newtypes
    modules of
      Left err -> Left (CodegenRejected err)
      Right c -> Right c
  buildRangeMapArtifact opts spec capSpec.storageBindings compiled cost

validateMapCapsSignature
  :: Boolean
  -> TypeRegistry
  -> Boolean
  -> Int
  -> Boolean
  -> Boolean
  -> { args :: Array ExprType, ret :: ExprType }
  -> Either IneligibleReason Unit
validateMapCapsSignature allowF32 reg hasParams capCount withIndex requireIntElem sig = do
  _ <- checkTypeEligibility allowF32 reg sig.ret
  let
    expectedArity = (if hasParams then 1 else 0) + capCount + (if withIndex then 1 else 0) + 1
  when (Array.length sig.args /= expectedArity) $
    Left (UnsupportedSignature ("Expected " <> show expectedArity <> " arguments, got " <> show (Array.length sig.args)))
  let
    capStart = if hasParams then 1 else 0
    capEnd = capStart + capCount
    afterCaps = Array.drop capEnd sig.args
  _ <- if hasParams then
      case Array.index sig.args 0 of
        Just pTy -> checkTypeEligibility allowF32 reg pTy
        Nothing -> Left (UnsupportedSignature "Missing params argument")
    else Right unit
  _ <- foldl
    (\acc k -> acc *> case Array.index sig.args (capStart + k) of
      Just cTy -> case stripTypeWrappers cTy of
        Array elTy | stripTypeWrappers elTy == Int || isFloat32Type elTy || ((allowF32 || reg.emitNativeF64) && stripTypeWrappers elTy == Number) -> Right unit
        _ -> Left (UsesUnsupportedType ("Captured array argument #" <> show k <> " must have type Array Int"))
      Nothing -> Left (UnsupportedSignature "Missing captured array argument")
    )
    (Right unit)
    (if capCount <= 0 then [] else Array.range 0 (capCount - 1))
  case withIndex, afterCaps of
    false, [ inTy ] ->
      if requireIntElem then
        if stripTypeWrappers inTy == Int then Right unit
        else Left (UnsupportedSignature "Range map kernel element argument must be Int")
      else checkTypeEligibility allowF32 reg inTy
    true, [ idxTy, inTy ] ->
      if stripTypeWrappers idxTy /= Int then
        Left (UnsupportedSignature "mapWithIndex kernel index argument must be Int")
      else if requireIntElem then
        if stripTypeWrappers inTy == Int then Right unit
        else Left (UnsupportedSignature "Range mapWithIndex kernel element argument must be Int")
      else checkTypeEligibility allowF32 reg inTy
    _, _ ->
      Left (UnsupportedSignature "Invalid trailing argument layout for map kernel")

validateMapSignature
  :: Boolean
  -> TypeRegistry
  -> Boolean
  -> Boolean
  -> { args :: Array ExprType, ret :: ExprType }
  -> Either IneligibleReason Unit
validateMapSignature allowF32 reg hasParams withIndex sig =
  validateMapCapsSignature allowF32 reg hasParams 0 withIndex false sig

isFloat32Type :: ExprType -> Boolean
isFloat32Type ty = case stripTypeWrappers ty of
  ADT "Data.Float32.Float32" _ _ -> true
  ADT _ [ "Data", "Float32", "Float32" ] _ -> true
  _ -> false

extractNonStorageMapParams
  :: Boolean
  -> Boolean
  -> Array (Tuple Int String)
  -> Array WgslType
  -> Either IneligibleReason { paramsTy :: Maybe WgslType, inTy :: WgslType, capBindings :: Array { addrSpace :: WgslAddrSpace, name :: String, ty :: WgslType } }
extractNonStorageMapParams hasParams withIndex storageBindings compiledParams = do
  let
    storageSet = Set.fromFoldable (map (\(Tuple idx _) -> idx) storageBindings)
    capBindings = Array.mapMaybe
      (\(Tuple idx nm) -> case Array.index compiledParams idx of
        Just t@(TArray TI32 Nothing) -> Just { addrSpace: StorageRead, name: nm, ty: t }
        Just t@(TArray TF32 Nothing) -> Just { addrSpace: StorageRead, name: nm, ty: t }
        Just t@(TArray TF64 Nothing) -> Just { addrSpace: StorageRead, name: nm, ty: t }
        _ -> Nothing
      )
      storageBindings
  when (Array.length capBindings /= Array.length storageBindings) $
    Left (UnsupportedSignature "Lowered WGSL captured array parameter must have type array<i32>, array<f32>, or array<f64>")
  let
    nonStorage = Array.mapMaybe
      (\(Tuple idx ty) -> if Set.member idx storageSet then Nothing else Just ty)
      (Array.mapWithIndex Tuple compiledParams)
  case hasParams, withIndex, nonStorage of
    false, false, [ inT ] -> Right { paramsTy: Nothing, inTy: inT, capBindings }
    false, true, [ TI32, inT ] -> Right { paramsTy: Nothing, inTy: inT, capBindings }
    true, false, [ pT, inT ] -> Right { paramsTy: Just pT, inTy: inT, capBindings }
    true, true, [ pT, TI32, inT ] -> Right { paramsTy: Just pT, inTy: inT, capBindings }
    _, _, _ -> Left (UnsupportedSignature "Lowered WGSL parameter types do not match map kernel spec")

buildMapCapsArtifact
  :: KernelOptions
  -> MapCapsKernelSpec
  -> Array (Tuple Int String)
  -> CompiledHelperFn
  -> KernelCost
  -> Either IneligibleReason KernelArtifact
buildMapCapsArtifact opts spec storageBindings compiled cost = do
  { paramsTy, inTy, capBindings } <- extractNonStorageMapParams spec.hasParams spec.withIndex storageBindings compiled.params
  let
    outTy = compiled.ret
    inHost = storageHostType inTy
    outHost = storageHostType outTy
    paramsHostMb = map storageHostType paramsTy
    uniformStructs = case paramsTy >>= structNameOf of
      Just sName -> Set.singleton sName
      Nothing -> Set.empty
    layoutBundle = computeLayouts uniformStructs compiled.registry
    rawBindings =
      (case paramsHostMb of
        Just pHost -> [ { addrSpace: Uniform, name: "u_params", ty: pHost.storageTy } ]
        Nothing -> [])
        <> (if spec.arrayCapCount > 0 then [ { addrSpace: Uniform, name: "u_cap_lens", ty: TStruct "vec4<i32>" } ] else [])
        <> [ { addrSpace: StorageRead, name: "buf_in", ty: TArray inHost.storageTy Nothing } ]
        <> capBindings
        <> [ { addrSpace: StorageReadWrite, name: "buf_out", ty: TArray outHost.storageTy Nothing } ]
    bindings = assignBindingIndices rawBindings
    inValExpr = decodeStorageVal inHost.isBoolAsU32 (EIndex (EVar "buf_in") (EVar "idx"))
    callArgs =
      (case paramsHostMb of
        Just pHost -> [ decodeStorageVal pHost.isBoolAsU32 (EVar "u_params") ]
        Nothing -> [])
        <> (if spec.withIndex then [ ECall "i32" [ EVar "idx" ] ] else [])
        <> [ inValExpr ]
    resExpr = encodeStorageVal outHost.isBoolAsU32 (ECall compiled.wgslName callArgs)
    entryFn :: WgslFn
    entryFn =
      { attrs: [ "@compute @workgroup_size(" <> show opts.workgroupSize <> ")" ]
      , name: "main"
      , params: [ { name: "gid", ty: TStruct "vec3<u32>", builtin: Just "global_invocation_id" } ]
      , ret: TVoid
      , retAttr: Nothing
      , body:
          [ SIf
              (EBinOp ">=" (EField (EVar "gid") "x") (ECall "arrayLength" [ ERef (EVar "buf_in") ]))
              [ SReturn Nothing ]
              []
          , SLet "idx" (Just TU32) (EField (EVar "gid") "x")
          , SAssign (EIndex (EVar "buf_out") (EVar "idx")) resExpr
          ]
      }
    wgslModule :: WgslModule
    wgslModule =
      { header:
          [ "Generated by purwgsl (Purwgsl.Kernel map) from " <> qualName spec.targetFn
          , "Strict bit-exact mode: " <> show (not opts.allowF32)
          ]
      , enables: if opts.enableF16 then [ "f16" ] else []
      , overrides: compiled.overrides
      , structs: layoutBundle.wgslStructs
      , bindings
      , functions: compiled.helpers <> compiled.emittedFns <> [ entryFn ]
      }
  Right
    { wgsl: printModule wgslModule
    , wgslModule
    , layoutBundle
    , bindings
    , workgroupSize: opts.workgroupSize
    , hasParams: isJust paramsTy
    , paramsType: paramsTy
    , paramsStorageType: map _.storageTy paramsHostMb
    , paramsIsBoolAsU32: fromMaybe false (map _.isBoolAsU32 paramsHostMb)
    , inElemType: inTy
    , inStorageType: inHost.storageTy
    , inIsBoolAsU32: inHost.isBoolAsU32
    , outElemType: outTy
    , outStorageType: outHost.storageTy
    , outIsBoolAsU32: outHost.isBoolAsU32
    , cost
    }

buildRangeMapArtifact
  :: KernelOptions
  -> RangeMapKernelSpec
  -> Array (Tuple Int String)
  -> CompiledHelperFn
  -> KernelCost
  -> Either IneligibleReason KernelArtifact
buildRangeMapArtifact opts spec storageBindings compiled cost = do
  { paramsTy, inTy, capBindings } <- extractNonStorageMapParams spec.hasParams spec.withIndex storageBindings compiled.params
  when (inTy /= TI32) $
    Left (UnsupportedSignature "Range map kernel element type must lower to i32")
  let
    outTy = compiled.ret
    outHost = storageHostType outTy
    paramsHostMb = map storageHostType paramsTy
    uniformStructs = case paramsTy >>= structNameOf of
      Just sName -> Set.singleton sName
      Nothing -> Set.empty
    layoutBundle = computeLayouts uniformStructs compiled.registry
    rawBindings =
      [ { addrSpace: Uniform, name: "u_range", ty: TStruct "vec4<i32>" } ]
        <> (case paramsHostMb of
            Just pHost -> [ { addrSpace: Uniform, name: "u_params", ty: pHost.storageTy } ]
            Nothing -> [])
        <> (if spec.arrayCapCount > 0 then [ { addrSpace: Uniform, name: "u_cap_lens", ty: TStruct "vec4<i32>" } ] else [])
        <> capBindings
        <> [ { addrSpace: StorageReadWrite, name: "buf_out", ty: TArray outHost.storageTy Nothing } ]
    bindings = assignBindingIndices rawBindings
    elemExpr = EBinOp "+" (EField (EVar "u_range") "x") (EBinOp "*" (ECall "i32" [ EVar "idx" ]) (EField (EVar "u_range") "y"))
    callArgs =
      (case paramsHostMb of
        Just pHost -> [ decodeStorageVal pHost.isBoolAsU32 (EVar "u_params") ]
        Nothing -> [])
        <> (if spec.withIndex then [ ECall "i32" [ EVar "idx" ] ] else [])
        <> [ elemExpr ]
    resExpr = encodeStorageVal outHost.isBoolAsU32 (ECall compiled.wgslName callArgs)
    entryFn :: WgslFn
    entryFn =
      { attrs: [ "@compute @workgroup_size(" <> show opts.workgroupSize <> ")" ]
      , name: "main"
      , params: [ { name: "gid", ty: TStruct "vec3<u32>", builtin: Just "global_invocation_id" } ]
      , ret: TVoid
      , retAttr: Nothing
      , body:
          [ SLet "idx" (Just TU32) (EField (EVar "gid") "x")
          , SIf
              (EBinOp ">=" (EVar "idx") (ECall "u32" [ EField (EVar "u_range") "z" ]))
              [ SReturn Nothing ]
              []
          , SAssign (EIndex (EVar "buf_out") (EVar "idx")) resExpr
          ]
      }
    wgslModule :: WgslModule
    wgslModule =
      { header:
          [ "Generated by purwgsl (Purwgsl.Kernel zero-upload range map) from " <> qualName spec.targetFn
          , "Strict bit-exact mode: " <> show (not opts.allowF32)
          ]
      , enables: if opts.enableF16 then [ "f16" ] else []
      , overrides: compiled.overrides
      , structs: layoutBundle.wgslStructs
      , bindings
      , functions: compiled.helpers <> compiled.emittedFns <> [ entryFn ]
      }
  Right
    { wgsl: printModule wgslModule
    , wgslModule
    , layoutBundle
    , bindings
    , workgroupSize: opts.workgroupSize
    , hasParams: isJust paramsTy
    , paramsType: paramsTy
    , paramsStorageType: map _.storageTy paramsHostMb
    , paramsIsBoolAsU32: fromMaybe false (map _.isBoolAsU32 paramsHostMb)
    , inElemType: TI32
    , inStorageType: TI32
    , inIsBoolAsU32: false
    , outElemType: outTy
    , outStorageType: outHost.storageTy
    , outIsBoolAsU32: outHost.isBoolAsU32
    , cost
    }

-- | Compile an associative 32-bit `Int` workgroup tree-reduction kernel
-- | (`Data.Array.foldl op init arr`), optionally fusing a pure `map` step
-- | directly into the load phase (`map f >>> foldl op init`).
tryCompileFoldKernel
  :: KernelOptions
  -> FoldKernelSpec
  -> Map (Qualified Ident) ExprType
  -> NewtypeInfo
  -> Array BackendModule
  -> Either IneligibleReason KernelArtifact
tryCompileFoldKernel opts spec rawTypes newtypes modules = do
  validateWorkgroupSize opts.workgroupSize
  case spec.mapFn of
    Nothing ->
      buildDirectFoldArtifact opts spec
    Just qMapFn -> do
      let
        reg = buildRegistry opts.enableF16 opts.emitNativeF64 newtypes modules
        globalTypes = collectGlobalTypes rawTypes modules
      rawSig <- case Map.lookup qMapFn globalTypes of
        Just ty -> Right ty
        Nothing -> Left (MissingBinding (qualName qMapFn))
      let sig = extractFuncSignature rawSig
      when (stripTypeWrappers sig.ret /= Int) $
        Left (UnsupportedSignature "Fused map-fold kernel map function must return Int")
      _ <- validateMapSignature opts.allowF32 reg spec.hasParams spec.withIndex sig
      _ <- checkFunctionEligibility opts qMapFn rawTypes newtypes modules
      let mapCost = estimateKernelCost qMapFn modules
      compiled <- case compileHelperFunction
        { mainModule: spec.mainModule
        , targetFn: qMapFn
        , hasParams: spec.hasParams
        , withIndex: spec.withIndex
        , storageBindings: []
        , capLenExprs: Map.empty
        , enableF16: opts.enableF16
    , emitNativeF64: opts.emitNativeF64
        , strictEuclideanInt: opts.strictEuclideanInt
        , workgroupSize: opts.workgroupSize
        , paramsName: opts.paramsName
        , itemName: opts.itemName
        , outItemName: opts.outItemName
        }
        rawTypes
        newtypes
        modules of
          Left err -> Left (CodegenRejected err)
          Right c -> Right c
      buildFusedFoldArtifact opts spec compiled mapCost

foldIdentityExpr :: FoldAssocOp -> WgslExpr
foldIdentityExpr = case _ of
  FoldAddI32 -> ELitI32 0
  FoldMulI32 -> ELitI32 1
  FoldBitAndI32 -> ELitI32 (-1)
  FoldBitOrI32 -> ELitI32 0
  FoldBitXorI32 -> ELitI32 0
  FoldMinI32 -> ELitI32 2147483647
  FoldMaxI32 -> ECall "bitcast<i32>" [ EBinOp "<<" (ELitU32 1) (ELitU32 31) ]

foldCombineExpr :: FoldAssocOp -> WgslExpr -> WgslExpr -> WgslExpr
foldCombineExpr op a b = case op of
  FoldAddI32 -> EBinOp "+" a b
  FoldMulI32 -> EBinOp "*" a b
  FoldBitAndI32 -> EBinOp "&" a b
  FoldBitOrI32 -> EBinOp "|" a b
  FoldBitXorI32 -> EBinOp "^" a b
  FoldMinI32 -> ECall "min" [ a, b ]
  FoldMaxI32 -> ECall "max" [ a, b ]

buildFoldEntryFn :: Int -> FoldAssocOp -> WgslExpr -> WgslFn
buildFoldEntryFn wg assocOp loadExpr =
  buildFoldEntryFnWithBound wg assocOp (ECall "arrayLength" [ ERef (EVar "buf_in") ]) loadExpr

buildFoldEntryFnWithBound :: Int -> FoldAssocOp -> WgslExpr -> WgslExpr -> WgslFn
buildFoldEntryFnWithBound wg assocOp boundExpr loadExpr =
  { attrs: [ "@compute @workgroup_size(" <> show wg <> ")" ]
  , name: "main"
  , params:
      [ { name: "gid", ty: TStruct "vec3<u32>", builtin: Just "global_invocation_id" }
      , { name: "lid", ty: TStruct "vec3<u32>", builtin: Just "local_invocation_id" }
      , { name: "wid", ty: TStruct "vec3<u32>", builtin: Just "workgroup_id" }
      ]
  , ret: TVoid
  , retAttr: Nothing
  , body:
      [ SLet "idx" (Just TU32) (EField (EVar "gid") "x")
      , SLet "tid" (Just TU32) (EField (EVar "lid") "x")
      , SVar "acc" (Just TI32) (Just (foldIdentityExpr assocOp))
      , SIf
          (EBinOp "<" (EVar "idx") boundExpr)
          [ SAssign (EVar "acc") loadExpr ]
          []
      , SAssign (EIndex (EVar "wg_acc") (EVar "tid")) (EVar "acc")
      , SExpr (ECall "workgroupBarrier" [])
      , SVar "stride" (Just TU32) (Just (ELitU32 (wg / 2)))
      , SLoop
          [ SIf (EBinOp "==" (EVar "stride") (ELitU32 0)) [ SBreak ] []
          , SIf
              (EBinOp "<" (EVar "tid") (EVar "stride"))
              [ SAssign
                  (EIndex (EVar "wg_acc") (EVar "tid"))
                  (foldCombineExpr assocOp
                    (EIndex (EVar "wg_acc") (EVar "tid"))
                    (EIndex (EVar "wg_acc") (EBinOp "+" (EVar "tid") (EVar "stride")))
                  )
              ]
              []
          , SExpr (ECall "workgroupBarrier" [])
          , SAssign (EVar "stride") (EBinOp ">>" (EVar "stride") (ELitU32 1))
          ]
      , SIf
          (EBinOp "==" (EVar "tid") (ELitU32 0))
          [ SAssign (EIndex (EVar "buf_out") (EField (EVar "wid") "x")) (EIndex (EVar "wg_acc") (ELitU32 0)) ]
          []
      ]
  }

buildDirectFoldArtifact :: KernelOptions -> FoldKernelSpec -> Either IneligibleReason KernelArtifact
buildDirectFoldArtifact opts spec =
  let
    wg = opts.workgroupSize
    bindings =
      [ { group: 0, binding: 0, addrSpace: StorageRead, name: "buf_in", ty: TArray TI32 Nothing }
      , { group: 0, binding: 1, addrSpace: StorageReadWrite, name: "buf_out", ty: TArray TI32 Nothing }
      , { group: 0, binding: 0, addrSpace: Workgroup, name: "wg_acc", ty: TArray TI32 (Just wg) }
      ]
    entryFn = buildFoldEntryFn wg spec.assocOp (EIndex (EVar "buf_in") (EVar "idx"))
    layoutBundle = computeLayouts Set.empty emptyRegistry
    wgslModule :: WgslModule
    wgslModule =
      { header: [ "Generated by purwgsl (Purwgsl.Kernel associative i32 fold)" ]
      , enables: []
      , overrides: []
      , structs: []
      , bindings
      , functions: [ entryFn ]
      }
  in
    Right
      { wgsl: printModule wgslModule
      , wgslModule
      , layoutBundle
      , bindings
      , workgroupSize: wg
      , hasParams: false
      , paramsType: Nothing
      , paramsStorageType: Nothing
      , paramsIsBoolAsU32: false
      , inElemType: TI32
      , inStorageType: TI32
      , inIsBoolAsU32: false
      , outElemType: TI32
      , outStorageType: TI32
      , outIsBoolAsU32: false
      , cost: { estimatedOps: 2, hasLoop: false, loopCount: 0 }
      }

buildFusedFoldArtifact
  :: KernelOptions
  -> FoldKernelSpec
  -> CompiledHelperFn
  -> KernelCost
  -> Either IneligibleReason KernelArtifact
buildFusedFoldArtifact opts spec compiled mapCost = do
  { paramsTy, inTy } <- case spec.hasParams, spec.withIndex, compiled.params of
    false, false, [ inT ] -> Right { paramsTy: Nothing, inTy: inT }
    false, true, [ TI32, inT ] -> Right { paramsTy: Nothing, inTy: inT }
    true, false, [ pT, inT ] -> Right { paramsTy: Just pT, inTy: inT }
    true, true, [ pT, TI32, inT ] -> Right { paramsTy: Just pT, inTy: inT }
    _, _, _ -> Left (UnsupportedSignature "Lowered WGSL parameter types do not match FoldKernelSpec")
  let
    wg = opts.workgroupSize
    inHost = storageHostType inTy
    paramsHostMb = map storageHostType paramsTy
    uniformStructs = case paramsTy >>= structNameOf of
      Just sName -> Set.singleton sName
      Nothing -> Set.empty
    layoutBundle = computeLayouts uniformStructs compiled.registry
    wgBinding = { group: 0, binding: 0, addrSpace: Workgroup, name: "wg_acc", ty: TArray TI32 (Just wg) }
    bindings = case paramsHostMb of
      Just pHost ->
        [ { group: 0, binding: 0, addrSpace: Uniform, name: "u_params", ty: pHost.storageTy }
        , { group: 0, binding: 1, addrSpace: StorageRead, name: "buf_in", ty: TArray inHost.storageTy Nothing }
        , { group: 0, binding: 2, addrSpace: StorageReadWrite, name: "buf_out", ty: TArray TI32 Nothing }
        , wgBinding
        ]
      Nothing ->
        [ { group: 0, binding: 0, addrSpace: StorageRead, name: "buf_in", ty: TArray inHost.storageTy Nothing }
        , { group: 0, binding: 1, addrSpace: StorageReadWrite, name: "buf_out", ty: TArray TI32 Nothing }
        , wgBinding
        ]
    inValExpr = decodeStorageVal inHost.isBoolAsU32 (EIndex (EVar "buf_in") (EVar "idx"))
    callArgs =
      (case paramsHostMb of
        Just pHost -> [ decodeStorageVal pHost.isBoolAsU32 (EVar "u_params") ]
        Nothing -> [])
        <> (if spec.withIndex then [ ECall "i32" [ EVar "idx" ] ] else [])
        <> [ inValExpr ]
    loadExpr = ECall compiled.wgslName callArgs
    entryFn = buildFoldEntryFn wg spec.assocOp loadExpr
    wgslModule :: WgslModule
    wgslModule =
      { header:
          [ "Generated by purwgsl (Purwgsl.Kernel fused map+fold) from " <> maybe "" qualName spec.mapFn
          , "Strict bit-exact mode: " <> show (not opts.allowF32)
          ]
      , enables: if opts.enableF16 then [ "f16" ] else []
      , overrides: compiled.overrides
      , structs: layoutBundle.wgslStructs
      , bindings
      , functions: compiled.helpers <> compiled.emittedFns <> [ entryFn ]
      }
  Right
    { wgsl: printModule wgslModule
    , wgslModule
    , layoutBundle
    , bindings
    , workgroupSize: wg
    , hasParams: isJust paramsTy
    , paramsType: paramsTy
    , paramsStorageType: map _.storageTy paramsHostMb
    , paramsIsBoolAsU32: fromMaybe false (map _.isBoolAsU32 paramsHostMb)
    , inElemType: inTy
    , inStorageType: inHost.storageTy
    , inIsBoolAsU32: inHost.isBoolAsU32
    , outElemType: TI32
    , outStorageType: TI32
    , outIsBoolAsU32: false
    , cost: addCost mapCost { estimatedOps: 2, hasLoop: false, loopCount: 0 }
    }

-- | Compile a fused `foldl op init (map f (range lo hi))` kernel with zero
-- | input array upload (`u_range: vec4<i32>` carries `[lo, step, len, 0]`).
tryCompileRangeFoldKernel
  :: KernelOptions
  -> RangeFoldKernelSpec
  -> Map (Qualified Ident) ExprType
  -> NewtypeInfo
  -> Array BackendModule
  -> Either IneligibleReason KernelArtifact
tryCompileRangeFoldKernel opts spec rawTypes newtypes modules = do
  validateWorkgroupSize opts.workgroupSize
  let
    reg = buildRegistry opts.enableF16 opts.emitNativeF64 newtypes modules
    globalTypes = collectGlobalTypes rawTypes modules
  rawSig <- case Map.lookup spec.mapFn globalTypes of
    Just ty -> Right ty
    Nothing -> Left (MissingBinding (qualName spec.mapFn))
  let sig = extractFuncSignature rawSig
  when (stripTypeWrappers sig.ret /= Int) $
    Left (UnsupportedSignature "Range fold map function must return Int")
  _ <- case spec.hasParams, sig.args of
    false, [ inTy ] | stripTypeWrappers inTy == Int -> Right unit
    true, [ paramsTy, inTy ] | stripTypeWrappers inTy == Int -> checkTypeEligibility opts.allowF32 reg paramsTy
    _, _ -> Left (UnsupportedSignature "Range fold map function must take (Int) or (Params, Int)")
  _ <- checkFunctionEligibility opts spec.mapFn rawTypes newtypes modules
  let mapCost = estimateKernelCost spec.mapFn modules
  compiled <- case compileHelperFunction
    { mainModule: spec.mainModule
    , targetFn: spec.mapFn
    , hasParams: spec.hasParams
    , withIndex: false
    , storageBindings: []
    , capLenExprs: Map.empty
    , enableF16: opts.enableF16
    , emitNativeF64: opts.emitNativeF64
    , strictEuclideanInt: opts.strictEuclideanInt
    , workgroupSize: opts.workgroupSize
    , paramsName: opts.paramsName
    , itemName: opts.itemName
    , outItemName: opts.outItemName
    }
    rawTypes
    newtypes
    modules of
      Left err -> Left (CodegenRejected err)
      Right c -> Right c
  paramsTy <- case spec.hasParams, compiled.params of
    false, [ TI32 ] -> Right Nothing
    true, [ pT, TI32 ] -> Right (Just pT)
    _, _ -> Left (UnsupportedSignature "Lowered WGSL range-fold parameters do not match RangeFoldKernelSpec")
  let
    wg = opts.workgroupSize
    paramsHostMb = map storageHostType paramsTy
    uniformStructs = case paramsTy >>= structNameOf of
      Just sName -> Set.singleton sName
      Nothing -> Set.empty
    layoutBundle = computeLayouts uniformStructs compiled.registry
    wgBinding = { group: 0, binding: 0, addrSpace: Workgroup, name: "wg_acc", ty: TArray TI32 (Just wg) }
    rangeTy = TStruct "vec4<i32>"
    bindings = case paramsHostMb of
      Just pHost ->
        [ { group: 0, binding: 0, addrSpace: Uniform, name: "u_range", ty: rangeTy }
        , { group: 0, binding: 1, addrSpace: Uniform, name: "u_params", ty: pHost.storageTy }
        , { group: 0, binding: 2, addrSpace: StorageReadWrite, name: "buf_out", ty: TArray TI32 Nothing }
        , wgBinding
        ]
      Nothing ->
        [ { group: 0, binding: 0, addrSpace: Uniform, name: "u_range", ty: rangeTy }
        , { group: 0, binding: 1, addrSpace: StorageReadWrite, name: "buf_out", ty: TArray TI32 Nothing }
        , wgBinding
        ]
    elemExpr = EBinOp "+" (EField (EVar "u_range") "x") (EBinOp "*" (ECall "i32" [ EVar "idx" ]) (EField (EVar "u_range") "y"))
    callArgs =
      (case paramsHostMb of
        Just pHost -> [ decodeStorageVal pHost.isBoolAsU32 (EVar "u_params") ]
        Nothing -> [])
        <> [ elemExpr ]
    loadExpr = ECall compiled.wgslName callArgs
    boundExpr = ECall "u32" [ EField (EVar "u_range") "z" ]
    entryFn = buildFoldEntryFnWithBound wg spec.assocOp boundExpr loadExpr
    wgslModule :: WgslModule
    wgslModule =
      { header:
          [ "Generated by purwgsl (Purwgsl.Kernel fused range+map+fold) from " <> qualName spec.mapFn
          , "Strict bit-exact mode: " <> show (not opts.allowF32)
          ]
      , enables: if opts.enableF16 then [ "f16" ] else []
      , overrides: compiled.overrides
      , structs: layoutBundle.wgslStructs
      , bindings
      , functions: compiled.helpers <> compiled.emittedFns <> [ entryFn ]
      }
  Right
    { wgsl: printModule wgslModule
    , wgslModule
    , layoutBundle
    , bindings
    , workgroupSize: wg
    , hasParams: isJust paramsTy
    , paramsType: paramsTy
    , paramsStorageType: map _.storageTy paramsHostMb
    , paramsIsBoolAsU32: fromMaybe false (map _.isBoolAsU32 paramsHostMb)
    , inElemType: TI32
    , inStorageType: TI32
    , inIsBoolAsU32: false
    , outElemType: TI32
    , outStorageType: TI32
    , outIsBoolAsU32: false
    , cost: addCost mapCost { estimatedOps: 2, hasLoop: false, loopCount: 0 }
    }

-- | Compile a fused associative reduction over a flat closed `Record` of `Int`
-- | fields (`1 <= K <= 16`) produced by `mapFn` over `range lo hi` with zero
-- | input array upload and `num_workgroups * K` `i32` output words.
tryCompileRecordRangeFoldKernel
  :: KernelOptions
  -> RecordRangeFoldKernelSpec
  -> Map (Qualified Ident) ExprType
  -> NewtypeInfo
  -> Array BackendModule
  -> Either IneligibleReason KernelArtifact
tryCompileRecordRangeFoldKernel opts spec rawTypes newtypes modules = do
  let k = Array.length spec.fieldOps
  when (k < 1 || k > 64) $
    Left (UnsupportedSignature ("Record range fold requires 1..64 Int fields, got " <> show k))
  let wg = if k <= 8 then opts.workgroupSize else if k <= 32 then min 128 opts.workgroupSize else min 64 opts.workgroupSize
  validateWorkgroupSize wg
  let
    reg = buildRegistry opts.enableF16 opts.emitNativeF64 newtypes modules
    globalTypes = collectGlobalTypes rawTypes modules
  rawSig <- case Map.lookup spec.mapFn globalTypes of
    Just ty -> Right ty
    Nothing -> Left (MissingBinding (qualName spec.mapFn))
  let sig = extractFuncSignature rawSig
  _ <- case stripTypeWrappers sig.ret of
    Record (Row fields Nothing)
      | Array.length fields == k && Array.all (\(Tuple _ ft) -> stripTypeWrappers ft == Int) fields ->
          Right unit
    _ ->
      Left (UnsupportedSignature "Record range fold map function must return a flat closed Record of Int fields")
  _ <- case spec.hasParams, sig.args of
    false, [ inTy ] | stripTypeWrappers inTy == Int -> Right unit
    true, [ paramsTy, inTy ] | stripTypeWrappers inTy == Int -> checkTypeEligibility opts.allowF32 reg paramsTy
    _, _ -> Left (UnsupportedSignature "Record range fold map function must take (Int) or (Params, Int)")
  _ <- checkFunctionEligibility opts spec.mapFn rawTypes newtypes modules
  let mapCost = estimateKernelCost spec.mapFn modules
  compiled <- case compileHelperFunction
    { mainModule: spec.mainModule
    , targetFn: spec.mapFn
    , hasParams: spec.hasParams
    , withIndex: false
    , storageBindings: []
    , capLenExprs: Map.empty
    , enableF16: opts.enableF16
    , emitNativeF64: opts.emitNativeF64
    , strictEuclideanInt: opts.strictEuclideanInt
    , workgroupSize: wg
    , paramsName: opts.paramsName
    , itemName: opts.itemName
    , outItemName: opts.outItemName
    }
    rawTypes
    newtypes
    modules of
      Left err -> Left (CodegenRejected err)
      Right c -> Right c
  paramsTy <- case spec.hasParams, compiled.params of
    false, [ TI32 ] -> Right Nothing
    true, [ pT, TI32 ] -> Right (Just pT)
    _, _ -> Left (UnsupportedSignature "Lowered WGSL record range-fold parameters do not match RecordRangeFoldKernelSpec")
  outStructName <- case structNameOf compiled.ret of
    Just sn -> Right sn
    Nothing -> Left (UnsupportedSignature "Record range fold map function did not lower to a WGSL struct")
  let
    paramsHostMb = map storageHostType paramsTy
    uniformStructs = case paramsTy >>= structNameOf of
      Just sName -> Set.singleton sName
      Nothing -> Set.empty
    layoutBundle = computeLayouts uniformStructs compiled.registry
  outLayout <- case Map.lookup outStructName layoutBundle.layouts of
    Just st -> Right st
    Nothing -> Left (UnsupportedSignature ("Missing layout metadata for record fold struct " <> outStructName))
  let
    wgslNameByPs = Map.fromFoldable (map (\f -> Tuple f.psName f.wgslName) outLayout.fields)
  resolvedFields <- case Array.foldM
    (\acc f -> case Map.lookup f.psName wgslNameByPs of
      Just wn -> Just (Array.snoc acc { wgslName: wn, assocOp: f.assocOp })
      Nothing -> Nothing)
    []
    spec.fieldOps of
      Just rs -> Right rs
      Nothing -> Left (UnsupportedSignature "Record range fold field names do not match lowered WGSL struct")
  let
    wgBinding = { group: 0, binding: 0, addrSpace: Workgroup, name: "wg_acc", ty: TArray TI32 (Just (wg * k)) }
    rangeTy = TStruct "vec4<i32>"
    bindings = case paramsHostMb of
      Just pHost ->
        [ { group: 0, binding: 0, addrSpace: Uniform, name: "u_range", ty: rangeTy }
        , { group: 0, binding: 1, addrSpace: Uniform, name: "u_params", ty: pHost.storageTy }
        , { group: 0, binding: 2, addrSpace: StorageReadWrite, name: "buf_out", ty: TArray TI32 Nothing }
        , wgBinding
        ]
      Nothing ->
        [ { group: 0, binding: 0, addrSpace: Uniform, name: "u_range", ty: rangeTy }
        , { group: 0, binding: 1, addrSpace: StorageReadWrite, name: "buf_out", ty: TArray TI32 Nothing }
        , wgBinding
        ]
    elemExpr = EBinOp "+" (EField (EVar "u_range") "x") (EBinOp "*" (ECall "i32" [ EVar "idx" ]) (EField (EVar "u_range") "y"))
    callArgs =
      (case paramsHostMb of
        Just pHost -> [ decodeStorageVal pHost.isBoolAsU32 (EVar "u_params") ]
        Nothing -> [])
        <> [ elemExpr ]
    loadExpr = ECall compiled.wgslName callArgs
    boundExpr = ECall "u32" [ EField (EVar "u_range") "z" ]
    entryFn = buildRecordFoldEntryFnWithBound wg resolvedFields boundExpr loadExpr
    wgslModule :: WgslModule
    wgslModule =
      { header:
          [ "Generated by purwgsl (Purwgsl.Kernel fused record range+map+fold) from " <> qualName spec.mapFn
          , "Strict bit-exact mode: " <> show (not opts.allowF32)
          ]
      , enables: if opts.enableF16 then [ "f16" ] else []
      , overrides: compiled.overrides
      , structs: layoutBundle.wgslStructs
      , bindings
      , functions: compiled.helpers <> compiled.emittedFns <> [ entryFn ]
      }
  Right
    { wgsl: printModule wgslModule
    , wgslModule
    , layoutBundle
    , bindings
    , workgroupSize: wg
    , hasParams: isJust paramsTy
    , paramsType: paramsTy
    , paramsStorageType: map _.storageTy paramsHostMb
    , paramsIsBoolAsU32: fromMaybe false (map _.isBoolAsU32 paramsHostMb)
    , inElemType: TI32
    , inStorageType: TI32
    , inIsBoolAsU32: false
    , outElemType: compiled.ret
    , outStorageType: TI32
    , outIsBoolAsU32: false
    , cost: addCost mapCost { estimatedOps: k * 2, hasLoop: false, loopCount: 0 }
    }

buildRecordFoldEntryFnWithBound
  :: Int
  -> Array { wgslName :: String, assocOp :: FoldAssocOp }
  -> WgslExpr
  -> WgslExpr
  -> WgslFn
buildRecordFoldEntryFnWithBound wg fieldOps boundExpr loadExpr =
  let
    k = Array.length fieldOps
    kLit = ELitU32 k
    slotAt baseExpr j = EIndex (EVar "wg_acc") (EBinOp "+" baseExpr (ELitU32 j))
    inBoundsWrites =
      [ SLet "rec_val" Nothing loadExpr ]
        <> Array.mapWithIndex (\j f -> SAssign (slotAt (EVar "base_t") j) (EField (EVar "rec_val") f.wgslName)) fieldOps
    outBoundsWrites =
      Array.mapWithIndex (\j f -> SAssign (slotAt (EVar "base_t") j) (foldIdentityExpr f.assocOp)) fieldOps
    reduceWrites =
      [ SLet "base_o" (Just TU32) (EBinOp "*" (EBinOp "+" (EVar "tid") (EVar "stride")) kLit) ]
        <> Array.mapWithIndex
            (\j f -> SAssign (slotAt (EVar "base_t") j) (foldCombineExpr f.assocOp (slotAt (EVar "base_t") j) (slotAt (EVar "base_o") j)))
            fieldOps
    emitWrites =
      [ SLet "out_base" (Just TU32) (EBinOp "*" (EField (EVar "wid") "x") kLit) ]
        <> Array.mapWithIndex
            (\j _ -> SAssign (EIndex (EVar "buf_out") (EBinOp "+" (EVar "out_base") (ELitU32 j))) (EIndex (EVar "wg_acc") (ELitU32 j)))
            fieldOps
  in
    { attrs: [ "@compute @workgroup_size(" <> show wg <> ")" ]
    , name: "main"
    , params:
        [ { name: "gid", ty: TStruct "vec3<u32>", builtin: Just "global_invocation_id" }
        , { name: "lid", ty: TStruct "vec3<u32>", builtin: Just "local_invocation_id" }
        , { name: "wid", ty: TStruct "vec3<u32>", builtin: Just "workgroup_id" }
        ]
    , ret: TVoid
    , retAttr: Nothing
    , body:
        [ SLet "idx" (Just TU32) (EField (EVar "gid") "x")
        , SLet "tid" (Just TU32) (EField (EVar "lid") "x")
        , SLet "base_t" (Just TU32) (EBinOp "*" (EVar "tid") kLit)
        , SIf (EBinOp "<" (EVar "idx") boundExpr) inBoundsWrites outBoundsWrites
        , SExpr (ECall "workgroupBarrier" [])
        , SVar "stride" (Just TU32) (Just (ELitU32 (wg / 2)))
        , SLoop
            [ SIf (EBinOp "==" (EVar "stride") (ELitU32 0)) [ SBreak ] []
            , SIf (EBinOp "<" (EVar "tid") (EVar "stride")) reduceWrites []
            , SExpr (ECall "workgroupBarrier" [])
            , SAssign (EVar "stride") (EBinOp ">>" (EVar "stride") (ELitU32 1))
            ]
        , SIf (EBinOp "==" (EVar "tid") (ELitU32 0)) emitWrites []
        ]
    }

-- ---------------------------------------------------------------------------
-- 7. Phase 9.1: zipWith & fused foldl (zipWith f a b)
-- ---------------------------------------------------------------------------

validateZipSignature
  :: Boolean
  -> TypeRegistry
  -> Boolean
  -> { args :: Array ExprType, ret :: ExprType }
  -> Either IneligibleReason Unit
validateZipSignature allowF32 reg hasParams sig = do
  case hasParams, sig.args of
    true, [ paramsTy, aTy, bTy ] -> do
      checkTypeEligibility allowF32 reg paramsTy
      checkTypeEligibility allowF32 reg aTy
      checkTypeEligibility allowF32 reg bTy
    false, [ aTy, bTy ] -> do
      checkTypeEligibility allowF32 reg aTy
      checkTypeEligibility allowF32 reg bTy
    _, _ ->
      Left (UnsupportedSignature ("Unexpected zipWith kernel arity (" <> show (Array.length sig.args) <> " args, hasParams=" <> show hasParams <> ")"))
  checkTypeEligibility allowF32 reg sig.ret

extractZipParams
  :: Boolean
  -> Array WgslType
  -> Either IneligibleReason { paramsTy :: Maybe WgslType, aTy :: WgslType, bTy :: WgslType }
extractZipParams hasParams ps = case hasParams, ps of
  true, [ p, a, b ] -> Right { paramsTy: Just p, aTy: a, bTy: b }
  false, [ a, b ] -> Right { paramsTy: Nothing, aTy: a, bTy: b }
  _, _ -> Left (UnsupportedSignature ("Compiled zipWith helper has unexpected parameter count: " <> show (Array.length ps)))

-- | Compile a pure `Data.Array.zipWith f a b` kernel (with optional captured
-- | uniform params) into a host-neutral WGSL `@compute` artifact.
-- | Supports aliasing (`buf_a === buf_b`) and unequal lengths (`min(lenA, lenB)`).
tryCompileZipWithKernel
  :: KernelOptions
  -> ZipWithKernelSpec
  -> Map (Qualified Ident) ExprType
  -> NewtypeInfo
  -> Array BackendModule
  -> Either IneligibleReason KernelArtifact
tryCompileZipWithKernel opts spec rawTypes newtypes modules = do
  validateWorkgroupSize opts.workgroupSize
  let
    reg = buildRegistry opts.enableF16 opts.emitNativeF64 newtypes modules
    globalTypes = collectGlobalTypes rawTypes modules
  rawSig <- case Map.lookup spec.targetFn globalTypes of
    Just ty -> Right ty
    Nothing -> Left (MissingBinding (qualName spec.targetFn))
  let sig = extractFuncSignature rawSig
  _ <- validateZipSignature opts.allowF32 reg spec.hasParams sig
  _ <- checkFunctionEligibility opts spec.targetFn rawTypes newtypes modules
  let cost = estimateKernelCost spec.targetFn modules
  compiled <- case compileHelperFunction
    { mainModule: spec.mainModule
    , targetFn: spec.targetFn
    , hasParams: spec.hasParams
    , withIndex: false
    , storageBindings: []
    , capLenExprs: Map.empty
    , enableF16: opts.enableF16
    , emitNativeF64: opts.emitNativeF64
    , strictEuclideanInt: opts.strictEuclideanInt
    , workgroupSize: opts.workgroupSize
    , paramsName: opts.paramsName
    , itemName: opts.itemName
    , outItemName: opts.outItemName
    }
    rawTypes
    newtypes
    modules of
      Left err -> Left (CodegenRejected err)
      Right c -> Right c
  { paramsTy, aTy, bTy } <- extractZipParams spec.hasParams compiled.params
  let
    outTy = compiled.ret
    aHost = storageHostType aTy
    bHost = storageHostType bTy
    outHost = storageHostType outTy
    paramsHostMb = map storageHostType paramsTy
    uniformStructs = case paramsTy >>= structNameOf of
      Just sName -> Set.singleton sName
      Nothing -> Set.empty
    layoutBundle = computeLayouts uniformStructs compiled.registry
    rawBindings =
      (case paramsHostMb of
        Just pHost -> [ { addrSpace: Uniform, name: "u_params", ty: pHost.storageTy } ]
        Nothing -> [])
        <> [ { addrSpace: StorageRead, name: "buf_a", ty: TArray aHost.storageTy Nothing }
           , { addrSpace: StorageRead, name: "buf_b", ty: TArray bHost.storageTy Nothing }
           , { addrSpace: StorageReadWrite, name: "buf_out", ty: TArray outHost.storageTy Nothing }
           ]
    bindings = assignBindingIndices rawBindings
    aValExpr = decodeStorageVal aHost.isBoolAsU32 (EIndex (EVar "buf_a") (EVar "idx"))
    bValExpr = decodeStorageVal bHost.isBoolAsU32 (EIndex (EVar "buf_b") (EVar "idx"))
    callArgs =
      (case paramsHostMb of
        Just pHost -> [ decodeStorageVal pHost.isBoolAsU32 (EVar "u_params") ]
        Nothing -> [])
        <> [ aValExpr, bValExpr ]
    resExpr = encodeStorageVal outHost.isBoolAsU32 (ECall compiled.wgslName callArgs)
    boundExpr = ECall "min"
      [ ECall "arrayLength" [ ERef (EVar "buf_a") ]
      , ECall "arrayLength" [ ERef (EVar "buf_b") ]
      ]
    entryFn :: WgslFn
    entryFn =
      { attrs: [ "@compute @workgroup_size(" <> show opts.workgroupSize <> ")" ]
      , name: "main"
      , params: [ { name: "gid", ty: TStruct "vec3<u32>", builtin: Just "global_invocation_id" } ]
      , ret: TVoid
      , retAttr: Nothing
      , body:
          [ SLet "n" (Just TU32) boundExpr
          , SIf (EBinOp ">=" (EField (EVar "gid") "x") (EVar "n")) [ SReturn Nothing ] []
          , SLet "idx" (Just TU32) (EField (EVar "gid") "x")
          , SAssign (EIndex (EVar "buf_out") (EVar "idx")) resExpr
          ]
      }
    wgslModule :: WgslModule
    wgslModule =
      { header:
          [ "Generated by purwgsl (Purwgsl.Kernel zipWith) from " <> qualName spec.targetFn
          , "Strict bit-exact mode: " <> show (not opts.allowF32)
          ]
      , enables: if opts.enableF16 then [ "f16" ] else []
      , overrides: compiled.overrides
      , structs: layoutBundle.wgslStructs
      , bindings
      , functions: compiled.helpers <> compiled.emittedFns <> [ entryFn ]
      }
  Right
    { wgsl: printModule wgslModule
    , wgslModule
    , layoutBundle
    , bindings
    , workgroupSize: opts.workgroupSize
    , hasParams: isJust paramsTy
    , paramsType: paramsTy
    , paramsStorageType: map _.storageTy paramsHostMb
    , paramsIsBoolAsU32: fromMaybe false (map _.isBoolAsU32 paramsHostMb)
    , inElemType: aTy
    , inStorageType: aHost.storageTy
    , inIsBoolAsU32: aHost.isBoolAsU32
    , outElemType: outTy
    , outStorageType: outHost.storageTy
    , outIsBoolAsU32: outHost.isBoolAsU32
    , cost
    }

-- | Compile a fused `foldl assocOp init (zipWith f a b)` kernel into a single
-- | workgroup tree-reduction WGSL `@compute` shader (0 intermediate array).
tryCompileZipFoldKernel
  :: KernelOptions
  -> ZipFoldKernelSpec
  -> Map (Qualified Ident) ExprType
  -> NewtypeInfo
  -> Array BackendModule
  -> Either IneligibleReason KernelArtifact
tryCompileZipFoldKernel opts spec rawTypes newtypes modules = do
  validateWorkgroupSize opts.workgroupSize
  let
    reg = buildRegistry opts.enableF16 opts.emitNativeF64 newtypes modules
    globalTypes = collectGlobalTypes rawTypes modules
  rawSig <- case Map.lookup spec.mapFn globalTypes of
    Just ty -> Right ty
    Nothing -> Left (MissingBinding (qualName spec.mapFn))
  let sig = extractFuncSignature rawSig
  when (stripTypeWrappers sig.ret /= Int) $
    Left (UnsupportedSignature "Fused zipWith-fold kernel map function must return Int")
  _ <- validateZipSignature opts.allowF32 reg spec.hasParams sig
  _ <- checkFunctionEligibility opts spec.mapFn rawTypes newtypes modules
  let mapCost = estimateKernelCost spec.mapFn modules
  compiled <- case compileHelperFunction
    { mainModule: spec.mainModule
    , targetFn: spec.mapFn
    , hasParams: spec.hasParams
    , withIndex: false
    , storageBindings: []
    , capLenExprs: Map.empty
    , enableF16: opts.enableF16
    , emitNativeF64: opts.emitNativeF64
    , strictEuclideanInt: opts.strictEuclideanInt
    , workgroupSize: opts.workgroupSize
    , paramsName: opts.paramsName
    , itemName: opts.itemName
    , outItemName: opts.outItemName
    }
    rawTypes
    newtypes
    modules of
      Left err -> Left (CodegenRejected err)
      Right c -> Right c
  { paramsTy, aTy, bTy } <- extractZipParams spec.hasParams compiled.params
  when (compiled.ret /= TI32) $
    Left (UnsupportedSignature "Fused zipWith-fold helper must lower to i32")
  let
    aHost = storageHostType aTy
    bHost = storageHostType bTy
    paramsHostMb = map storageHostType paramsTy
    uniformStructs = case paramsTy >>= structNameOf of
      Just sName -> Set.singleton sName
      Nothing -> Set.empty
    layoutBundle = computeLayouts uniformStructs compiled.registry
    rawBindings =
      (case paramsHostMb of
        Just pHost -> [ { addrSpace: Uniform, name: "u_params", ty: pHost.storageTy } ]
        Nothing -> [])
        <> [ { addrSpace: StorageRead, name: "buf_a", ty: TArray aHost.storageTy Nothing }
           , { addrSpace: StorageRead, name: "buf_b", ty: TArray bHost.storageTy Nothing }
           , { addrSpace: StorageReadWrite, name: "buf_out", ty: TArray TI32 Nothing }
           , { addrSpace: Workgroup, name: "wg_acc", ty: TArray TI32 (Just opts.workgroupSize) }
           ]
    bindings = assignBindingIndices rawBindings
    aValExpr = decodeStorageVal aHost.isBoolAsU32 (EIndex (EVar "buf_a") (EVar "idx"))
    bValExpr = decodeStorageVal bHost.isBoolAsU32 (EIndex (EVar "buf_b") (EVar "idx"))
    callArgs =
      (case paramsHostMb of
        Just pHost -> [ decodeStorageVal pHost.isBoolAsU32 (EVar "u_params") ]
        Nothing -> [])
        <> [ aValExpr, bValExpr ]
    loadExpr = ECall compiled.wgslName callArgs
    boundExpr = ECall "min"
      [ ECall "arrayLength" [ ERef (EVar "buf_a") ]
      , ECall "arrayLength" [ ERef (EVar "buf_b") ]
      ]
    entryFn = buildFoldEntryFnWithBound opts.workgroupSize spec.assocOp boundExpr loadExpr
    wgslModule :: WgslModule
    wgslModule =
      { header:
          [ "Generated by purwgsl (Purwgsl.Kernel zipFold) from " <> qualName spec.mapFn
          , "Strict bit-exact mode: " <> show (not opts.allowF32)
          ]
      , enables: if opts.enableF16 then [ "f16" ] else []
      , overrides: compiled.overrides
      , structs: layoutBundle.wgslStructs
      , bindings
      , functions: compiled.helpers <> compiled.emittedFns <> [ entryFn ]
      }
  Right
    { wgsl: printModule wgslModule
    , wgslModule
    , layoutBundle
    , bindings
    , workgroupSize: opts.workgroupSize
    , hasParams: isJust paramsTy
    , paramsType: paramsTy
    , paramsStorageType: map _.storageTy paramsHostMb
    , paramsIsBoolAsU32: fromMaybe false (map _.isBoolAsU32 paramsHostMb)
    , inElemType: aTy
    , inStorageType: aHost.storageTy
    , inIsBoolAsU32: aHost.isBoolAsU32
    , outElemType: TI32
    , outStorageType: TI32
    , outIsBoolAsU32: false
    , cost: { estimatedOps: mapCost.estimatedOps + 2, hasLoop: mapCost.hasLoop, loopCount: mapCost.loopCount }
    }

-- ---------------------------------------------------------------------------
-- Phase 9.2: Parallel order-preserving stream compaction (`filter`, `mapMaybe`)
-- ---------------------------------------------------------------------------

-- | Emit workgroup-local Blelloch exclusive prefix sum over `wg_scan: array<u32, wgSize>`.
-- | Saves the block total into `buf_block_sums[wid.x]` and leaves each thread's
-- | local exclusive offset in `wg_scan[lid]`. All barriers are in uniform control flow.
blellochScanU32Stmts :: Int -> Array WgslStmt
blellochScanU32Stmts wgSize =
  let
    halfWg = Bits.zshr wgSize 1
    lastIdx = wgSize - 1
  in
    [ SVar "offset" (Just TU32) (Just (ELitU32 1))
    , SVar "d_up" (Just TU32) (Just (ELitU32 halfWg))
    , SLoop
        [ SIf (EBinOp "==" (EVar "d_up") (ELitU32 0)) [ SBreak ] []
        , SExpr (ECall "workgroupBarrier" [])
        , SIf (EBinOp "<" (EVar "lid") (EVar "d_up"))
            [ SLet "ai" (Just TU32)
                (EBinOp "-" (EBinOp "*" (EVar "offset") (EBinOp "+" (EBinOp "*" (ELitU32 2) (EVar "lid")) (ELitU32 1))) (ELitU32 1))
            , SLet "bi" (Just TU32)
                (EBinOp "-" (EBinOp "*" (EVar "offset") (EBinOp "+" (EBinOp "*" (ELitU32 2) (EVar "lid")) (ELitU32 2))) (ELitU32 1))
            , SAssign (EIndex (EVar "wg_scan") (EVar "bi"))
                (EBinOp "+" (EIndex (EVar "wg_scan") (EVar "bi")) (EIndex (EVar "wg_scan") (EVar "ai")))
            ]
            []
        , SAssign (EVar "offset") (EBinOp "<<" (EVar "offset") (ELitU32 1))
        , SAssign (EVar "d_up") (EBinOp ">>" (EVar "d_up") (ELitU32 1))
        ]
    , SExpr (ECall "workgroupBarrier" [])
    , SIf (EBinOp "==" (EVar "lid") (ELitU32 0))
        [ SAssign (EIndex (EVar "buf_block_sums") (EField (EVar "wid") "x"))
            (EIndex (EVar "wg_scan") (ELitU32 lastIdx))
        , SAssign (EIndex (EVar "wg_scan") (ELitU32 lastIdx)) (ELitU32 0)
        ]
        []
    , SVar "d_dn" (Just TU32) (Just (ELitU32 1))
    , SLoop
        [ SIf (EBinOp ">=" (EVar "d_dn") (ELitU32 wgSize)) [ SBreak ] []
        , SAssign (EVar "offset") (EBinOp ">>" (EVar "offset") (ELitU32 1))
        , SExpr (ECall "workgroupBarrier" [])
        , SIf (EBinOp "<" (EVar "lid") (EVar "d_dn"))
            [ SLet "ai" (Just TU32)
                (EBinOp "-" (EBinOp "*" (EVar "offset") (EBinOp "+" (EBinOp "*" (ELitU32 2) (EVar "lid")) (ELitU32 1))) (ELitU32 1))
            , SLet "bi" (Just TU32)
                (EBinOp "-" (EBinOp "*" (EVar "offset") (EBinOp "+" (EBinOp "*" (ELitU32 2) (EVar "lid")) (ELitU32 2))) (ELitU32 1))
            , SLet "tmp" (Just TU32) (EIndex (EVar "wg_scan") (EVar "ai"))
            , SAssign (EIndex (EVar "wg_scan") (EVar "ai")) (EIndex (EVar "wg_scan") (EVar "bi"))
            , SAssign (EIndex (EVar "wg_scan") (EVar "bi")) (EBinOp "+" (EIndex (EVar "wg_scan") (EVar "bi")) (EVar "tmp"))
            ]
            []
        , SAssign (EVar "d_dn") (EBinOp "<<" (EVar "d_dn") (ELitU32 1))
        ]
    , SExpr (ECall "workgroupBarrier" [])
    ]

-- | Compile Pass 1 of 2-pass order-preserving stream compaction for `Data.Array.filter`
-- | on `Array Int` (`pred :: (params?, Int) -> Boolean`).
-- | Outputs `buf_meta[i] = (local_exclusive_offset << 1u) | keep` and `buf_block_sums[wg]`.
tryCompileFilterKernel
  :: KernelOptions
  -> FilterKernelSpec
  -> Map (Qualified Ident) ExprType
  -> NewtypeInfo
  -> Array BackendModule
  -> Either IneligibleReason KernelArtifact
tryCompileFilterKernel opts spec rawTypes newtypes modules = do
  validateWorkgroupSize opts.workgroupSize
  let
    reg = buildRegistry opts.enableF16 opts.emitNativeF64 newtypes modules
    globalTypes = collectGlobalTypes rawTypes modules
  rawSig <- case Map.lookup spec.predFn globalTypes of
    Just ty -> Right ty
    Nothing -> Left (MissingBinding (qualName spec.predFn))
  let sig = extractFuncSignature rawSig
  when (stripTypeWrappers sig.ret /= Boolean) $
    Left (UnsupportedSignature "Filter kernel predicate must return Boolean")
  _ <- validateMapSignature opts.allowF32 reg spec.hasParams false sig
  _ <- checkFunctionEligibility opts spec.predFn rawTypes newtypes modules
  let predCost = estimateKernelCost spec.predFn modules
  compiled <- case compileHelperFunction
    { mainModule: spec.mainModule
    , targetFn: spec.predFn
    , hasParams: spec.hasParams
    , withIndex: false
    , storageBindings: []
    , capLenExprs: Map.empty
    , enableF16: opts.enableF16
    , emitNativeF64: opts.emitNativeF64
    , strictEuclideanInt: opts.strictEuclideanInt
    , workgroupSize: opts.workgroupSize
    , paramsName: opts.paramsName
    , itemName: opts.itemName
    , outItemName: opts.outItemName
    }
    rawTypes
    newtypes
    modules of
      Left err -> Left (CodegenRejected err)
      Right c -> Right c
  { paramsTy, inTy } <- extractNonStorageMapParams spec.hasParams false [] compiled.params
  when (inTy /= TI32 || compiled.ret /= TBool) $
    Left (UnsupportedSignature "Filter kernel must have lowered signature (params?, i32) -> bool")
  let
    paramsHostMb = map storageHostType paramsTy
    uniformStructs = case paramsTy >>= structNameOf of
      Just sName -> Set.singleton sName
      Nothing -> Set.empty
    layoutBundle = computeLayouts uniformStructs compiled.registry
    rawBindings =
      (case paramsHostMb of
        Just pHost -> [ { addrSpace: Uniform, name: "u_params", ty: pHost.storageTy } ]
        Nothing -> [])
        <> [ { addrSpace: StorageRead, name: "buf_in", ty: TArray TI32 Nothing }
           , { addrSpace: StorageReadWrite, name: "buf_meta", ty: TArray TU32 Nothing }
           , { addrSpace: StorageReadWrite, name: "buf_block_sums", ty: TArray TU32 Nothing }
           , { addrSpace: Workgroup, name: "wg_scan", ty: TArray TU32 (Just opts.workgroupSize) }
           ]
    bindings = assignBindingIndices rawBindings
    callArgs =
      (case paramsHostMb of
        Just pHost -> [ decodeStorageVal pHost.isBoolAsU32 (EVar "u_params") ]
        Nothing -> [])
        <> [ EIndex (EVar "buf_in") (EVar "idx") ]
    entryFn :: WgslFn
    entryFn =
      { attrs: [ "@compute @workgroup_size(" <> show opts.workgroupSize <> ")" ]
      , name: "main"
      , params:
          [ { name: "gid", ty: TStruct "vec3<u32>", builtin: Just "global_invocation_id" }
          , { name: "lid_v", ty: TStruct "vec3<u32>", builtin: Just "local_invocation_id" }
          , { name: "wid", ty: TStruct "vec3<u32>", builtin: Just "workgroup_id" }
          ]
      , ret: TVoid
      , retAttr: Nothing
      , body:
          [ SLet "idx" (Just TU32) (EField (EVar "gid") "x")
          , SLet "lid" (Just TU32) (EField (EVar "lid_v") "x")
          , SLet "n" (Just TU32) (ECall "arrayLength" [ ERef (EVar "buf_in") ])
          , SVar "keep" (Just TU32) (Just (ELitU32 0))
          , SIf (EBinOp "<" (EVar "idx") (EVar "n"))
              [ SIf (ECall compiled.wgslName callArgs)
                  [ SAssign (EVar "keep") (ELitU32 1) ]
                  []
              ]
              []
          , SAssign (EIndex (EVar "wg_scan") (EVar "lid")) (EVar "keep")
          ]
          <> blellochScanU32Stmts opts.workgroupSize
          <> [ SIf (EBinOp "<" (EVar "idx") (EVar "n"))
                 [ SAssign (EIndex (EVar "buf_meta") (EVar "idx"))
                     (EBinOp "|" (EBinOp "<<" (EIndex (EVar "wg_scan") (EVar "lid")) (ELitU32 1)) (EVar "keep"))
                 ]
                 []
             ]
      }
    wgslModule :: WgslModule
    wgslModule =
      { header:
          [ "Generated by purwgsl (Purwgsl.Kernel filter-scan) from " <> qualName spec.predFn
          , "Strict bit-exact mode: " <> show (not opts.allowF32)
          ]
      , enables: if opts.enableF16 then [ "f16" ] else []
      , overrides: compiled.overrides
      , structs: layoutBundle.wgslStructs
      , bindings
      , functions: compiled.helpers <> compiled.emittedFns <> [ entryFn ]
      }
  Right
    { wgsl: printModule wgslModule
    , wgslModule
    , layoutBundle
    , bindings
    , workgroupSize: opts.workgroupSize
    , hasParams: isJust paramsTy
    , paramsType: paramsTy
    , paramsStorageType: map _.storageTy paramsHostMb
    , paramsIsBoolAsU32: fromMaybe false (map _.isBoolAsU32 paramsHostMb)
    , inElemType: TI32
    , inStorageType: TI32
    , inIsBoolAsU32: false
    , outElemType: TI32
    , outStorageType: TI32
    , outIsBoolAsU32: false
    , cost: { estimatedOps: predCost.estimatedOps + 6, hasLoop: predCost.hasLoop, loopCount: predCost.loopCount }
    }

-- | Compile Pass 1 of 2-pass order-preserving stream compaction for `Data.Array.mapMaybe`
-- | on `Array Int` (`f :: (params?, Int) -> Maybe Int`).
-- | Writes extracted values to `buf_vals`, `(local_offset << 1u) | keep` to `buf_meta`,
-- | and per-workgroup totals to `buf_block_sums`.
tryCompileMapMaybeKernel
  :: KernelOptions
  -> MapMaybeKernelSpec
  -> Map (Qualified Ident) ExprType
  -> NewtypeInfo
  -> Array BackendModule
  -> Either IneligibleReason KernelArtifact
tryCompileMapMaybeKernel opts spec rawTypes newtypes modules = do
  validateWorkgroupSize opts.workgroupSize
  let
    reg = buildRegistry opts.enableF16 opts.emitNativeF64 newtypes modules
    globalTypes = collectGlobalTypes rawTypes modules
  rawSig <- case Map.lookup spec.mapFn globalTypes of
    Just ty -> Right ty
    Nothing -> Left (MissingBinding (qualName spec.mapFn))
  let sig = extractFuncSignature rawSig
  _ <- validateMapSignature opts.allowF32 reg spec.hasParams false sig
  _ <- checkFunctionEligibility opts spec.mapFn rawTypes newtypes modules
  let mapCost = estimateKernelCost spec.mapFn modules
  compiled <- case compileHelperFunction
    { mainModule: spec.mainModule
    , targetFn: spec.mapFn
    , hasParams: spec.hasParams
    , withIndex: false
    , storageBindings: []
    , capLenExprs: Map.empty
    , enableF16: opts.enableF16
    , emitNativeF64: opts.emitNativeF64
    , strictEuclideanInt: opts.strictEuclideanInt
    , workgroupSize: opts.workgroupSize
    , paramsName: opts.paramsName
    , itemName: opts.itemName
    , outItemName: opts.outItemName
    }
    rawTypes
    newtypes
    modules of
      Left err -> Left (CodegenRejected err)
      Right c -> Right c
  { paramsTy, inTy } <- extractNonStorageMapParams spec.hasParams false [] compiled.params
  when (inTy /= TI32) $
    Left (UnsupportedSignature "MapMaybe kernel input element must lower to i32")
  { maybeStructName, justTag, justField } <- case compiled.ret of
    TStruct sName -> case lookupStruct sName compiled.registry of
      Just { kind: SumAdtStruct { fqn, constructors } }
        | fqn == "Data.Maybe.Maybe" ->
            case Array.find (\c -> c.name == "Just") constructors of
              Just jc -> case jc.fields of
                [ f0 ] | f0.ty == TI32 -> Right { maybeStructName: sName, justTag: jc.tag, justField: f0.wgslName }
                _ -> Left (UnsupportedSignature "MapMaybe kernel must return Maybe Int")
              Nothing -> Left (UnsupportedSignature "Maybe struct missing Just constructor")
      _ -> Left (UnsupportedSignature "MapMaybe kernel must return Data.Maybe.Maybe Int")
    _ -> Left (UnsupportedSignature "MapMaybe kernel must return Data.Maybe.Maybe Int")
  let
    paramsHostMb = map storageHostType paramsTy
    uniformStructs = case paramsTy >>= structNameOf of
      Just sName -> Set.singleton sName
      Nothing -> Set.empty
    layoutBundle = computeLayouts uniformStructs compiled.registry
    rawBindings =
      (case paramsHostMb of
        Just pHost -> [ { addrSpace: Uniform, name: "u_params", ty: pHost.storageTy } ]
        Nothing -> [])
        <> [ { addrSpace: StorageRead, name: "buf_in", ty: TArray TI32 Nothing }
           , { addrSpace: StorageReadWrite, name: "buf_vals", ty: TArray TI32 Nothing }
           , { addrSpace: StorageReadWrite, name: "buf_meta", ty: TArray TU32 Nothing }
           , { addrSpace: StorageReadWrite, name: "buf_block_sums", ty: TArray TU32 Nothing }
           , { addrSpace: Workgroup, name: "wg_scan", ty: TArray TU32 (Just opts.workgroupSize) }
           ]
    bindings = assignBindingIndices rawBindings
    callArgs =
      (case paramsHostMb of
        Just pHost -> [ decodeStorageVal pHost.isBoolAsU32 (EVar "u_params") ]
        Nothing -> [])
        <> [ EIndex (EVar "buf_in") (EVar "idx") ]
    entryFn :: WgslFn
    entryFn =
      { attrs: [ "@compute @workgroup_size(" <> show opts.workgroupSize <> ")" ]
      , name: "main"
      , params:
          [ { name: "gid", ty: TStruct "vec3<u32>", builtin: Just "global_invocation_id" }
          , { name: "lid_v", ty: TStruct "vec3<u32>", builtin: Just "local_invocation_id" }
          , { name: "wid", ty: TStruct "vec3<u32>", builtin: Just "workgroup_id" }
          ]
      , ret: TVoid
      , retAttr: Nothing
      , body:
          [ SLet "idx" (Just TU32) (EField (EVar "gid") "x")
          , SLet "lid" (Just TU32) (EField (EVar "lid_v") "x")
          , SLet "n" (Just TU32) (ECall "arrayLength" [ ERef (EVar "buf_in") ])
          , SVar "keep" (Just TU32) (Just (ELitU32 0))
          , SVar "out_val" (Just TI32) (Just (ELitI32 0))
          , SIf (EBinOp "<" (EVar "idx") (EVar "n"))
              [ SLet "mb_res" (Just (TStruct maybeStructName)) (ECall compiled.wgslName callArgs)
              , SIf (EBinOp "==" (EField (EVar "mb_res") "tag") (ELitU32 justTag))
                  [ SAssign (EVar "keep") (ELitU32 1)
                  , SAssign (EVar "out_val") (EField (EVar "mb_res") justField)
                  ]
                  []
              ]
              []
          , SAssign (EIndex (EVar "wg_scan") (EVar "lid")) (EVar "keep")
          ]
          <> blellochScanU32Stmts opts.workgroupSize
          <> [ SIf (EBinOp "<" (EVar "idx") (EVar "n"))
                 [ SAssign (EIndex (EVar "buf_vals") (EVar "idx")) (EVar "out_val")
                 , SAssign (EIndex (EVar "buf_meta") (EVar "idx"))
                     (EBinOp "|" (EBinOp "<<" (EIndex (EVar "wg_scan") (EVar "lid")) (ELitU32 1)) (EVar "keep"))
                 ]
                 []
             ]
      }
    wgslModule :: WgslModule
    wgslModule =
      { header:
          [ "Generated by purwgsl (Purwgsl.Kernel mapMaybe-scan) from " <> qualName spec.mapFn
          , "Strict bit-exact mode: " <> show (not opts.allowF32)
          ]
      , enables: if opts.enableF16 then [ "f16" ] else []
      , overrides: compiled.overrides
      , structs: layoutBundle.wgslStructs
      , bindings
      , functions: compiled.helpers <> compiled.emittedFns <> [ entryFn ]
      }
  Right
    { wgsl: printModule wgslModule
    , wgslModule
    , layoutBundle
    , bindings
    , workgroupSize: opts.workgroupSize
    , hasParams: isJust paramsTy
    , paramsType: paramsTy
    , paramsStorageType: map _.storageTy paramsHostMb
    , paramsIsBoolAsU32: fromMaybe false (map _.isBoolAsU32 paramsHostMb)
    , inElemType: TI32
    , inStorageType: TI32
    , inIsBoolAsU32: false
    , outElemType: TI32
    , outStorageType: TI32
    , outIsBoolAsU32: false
    , cost: { estimatedOps: mapCost.estimatedOps + 6, hasLoop: mapCost.hasLoop, loopCount: mapCost.loopCount }
    }

-- ---------------------------------------------------------------------------
-- Phase 9.3: Associative 32-bit `Int` Blelloch prefix scan (`Data.Array.scanl`)
-- ---------------------------------------------------------------------------

blellochScanI32Stmts :: Int -> FoldAssocOp -> Array WgslStmt
blellochScanI32Stmts wgSize op =
  let
    halfWg = Bits.zshr wgSize 1
    lastIdx = wgSize - 1
    idExpr = foldIdentityExpr op
  in
    [ SVar "offset" (Just TU32) (Just (ELitU32 1))
    , SVar "d_up" (Just TU32) (Just (ELitU32 halfWg))
    , SLoop
        [ SIf (EBinOp "==" (EVar "d_up") (ELitU32 0)) [ SBreak ] []
        , SExpr (ECall "workgroupBarrier" [])
        , SIf (EBinOp "<" (EVar "lid") (EVar "d_up"))
            [ SLet "ai" (Just TU32)
                (EBinOp "-" (EBinOp "*" (EVar "offset") (EBinOp "+" (EBinOp "*" (ELitU32 2) (EVar "lid")) (ELitU32 1))) (ELitU32 1))
            , SLet "bi" (Just TU32)
                (EBinOp "-" (EBinOp "*" (EVar "offset") (EBinOp "+" (EBinOp "*" (ELitU32 2) (EVar "lid")) (ELitU32 2))) (ELitU32 1))
            , SAssign (EIndex (EVar "wg_scan") (EVar "bi"))
                (foldCombineExpr op (EIndex (EVar "wg_scan") (EVar "ai")) (EIndex (EVar "wg_scan") (EVar "bi")))
            ]
            []
        , SAssign (EVar "offset") (EBinOp "<<" (EVar "offset") (ELitU32 1))
        , SAssign (EVar "d_up") (EBinOp ">>" (EVar "d_up") (ELitU32 1))
        ]
    , SExpr (ECall "workgroupBarrier" [])
    , SIf (EBinOp "==" (EVar "lid") (ELitU32 0))
        [ SAssign (EIndex (EVar "buf_block_totals") (EField (EVar "wid") "x"))
            (EIndex (EVar "wg_scan") (ELitU32 lastIdx))
        , SAssign (EIndex (EVar "wg_scan") (ELitU32 lastIdx)) idExpr
        ]
        []
    , SVar "d_dn" (Just TU32) (Just (ELitU32 1))
    , SLoop
        [ SIf (EBinOp ">=" (EVar "d_dn") (ELitU32 wgSize)) [ SBreak ] []
        , SAssign (EVar "offset") (EBinOp ">>" (EVar "offset") (ELitU32 1))
        , SExpr (ECall "workgroupBarrier" [])
        , SIf (EBinOp "<" (EVar "lid") (EVar "d_dn"))
            [ SLet "ai" (Just TU32)
                (EBinOp "-" (EBinOp "*" (EVar "offset") (EBinOp "+" (EBinOp "*" (ELitU32 2) (EVar "lid")) (ELitU32 1))) (ELitU32 1))
            , SLet "bi" (Just TU32)
                (EBinOp "-" (EBinOp "*" (EVar "offset") (EBinOp "+" (EBinOp "*" (ELitU32 2) (EVar "lid")) (ELitU32 2))) (ELitU32 1))
            , SLet "tmp" (Just TI32) (EIndex (EVar "wg_scan") (EVar "ai"))
            , SAssign (EIndex (EVar "wg_scan") (EVar "ai")) (EIndex (EVar "wg_scan") (EVar "bi"))
            , SAssign (EIndex (EVar "wg_scan") (EVar "bi"))
                (foldCombineExpr op (EIndex (EVar "wg_scan") (EVar "bi")) (EVar "tmp"))
            ]
            []
        , SAssign (EVar "d_dn") (EBinOp "<<" (EVar "d_dn") (ELitU32 1))
        ]
    , SExpr (ECall "workgroupBarrier" [])
    ]

-- | Compile 2-pass Blelloch inclusive prefix-scan shaders (`Data.Array.scanl`)
-- | for any associative 32-bit `Int` monoid (`+`, `^`, `&`, `|`, `min`, `max`).
-- | Rejects `FoldMulI32` conservatively (JS `int_mul` 53-bit safety).
tryCompileScanKernel :: KernelOptions -> ScanKernelSpec -> Either IneligibleReason ScanKernelArtifact
tryCompileScanKernel opts spec = do
  validateWorkgroupSize opts.workgroupSize
  when (spec.assocOp == FoldMulI32) $
    Left (UnsupportedSignature "Blelloch scanl rejects FoldMulI32 for strict bit-exact safety")
  let
    idExpr = foldIdentityExpr spec.assocOp
    pass1Bindings = assignBindingIndices
      [ { addrSpace: StorageRead, name: "buf_in", ty: TArray TI32 Nothing }
      , { addrSpace: StorageReadWrite, name: "buf_out", ty: TArray TI32 Nothing }
      , { addrSpace: StorageReadWrite, name: "buf_block_totals", ty: TArray TI32 Nothing }
      , { addrSpace: Workgroup, name: "wg_scan", ty: TArray TI32 (Just opts.workgroupSize) }
      ]
    pass1Fn :: WgslFn
    pass1Fn =
      { attrs: [ "@compute @workgroup_size(" <> show opts.workgroupSize <> ")" ]
      , name: "main"
      , params:
          [ { name: "gid", ty: TStruct "vec3<u32>", builtin: Just "global_invocation_id" }
          , { name: "lid_v", ty: TStruct "vec3<u32>", builtin: Just "local_invocation_id" }
          , { name: "wid", ty: TStruct "vec3<u32>", builtin: Just "workgroup_id" }
          ]
      , ret: TVoid
      , retAttr: Nothing
      , body:
          [ SLet "idx" (Just TU32) (EField (EVar "gid") "x")
          , SLet "lid" (Just TU32) (EField (EVar "lid_v") "x")
          , SLet "n" (Just TU32) (ECall "arrayLength" [ ERef (EVar "buf_in") ])
          , SVar "my_val" (Just TI32) (Just idExpr)
          , SIf (EBinOp "<" (EVar "idx") (EVar "n"))
              [ SAssign (EVar "my_val") (EIndex (EVar "buf_in") (EVar "idx")) ]
              []
          , SAssign (EIndex (EVar "wg_scan") (EVar "lid")) (EVar "my_val")
          ]
          <> blellochScanI32Stmts opts.workgroupSize spec.assocOp
          <> [ SIf (EBinOp "<" (EVar "idx") (EVar "n"))
                 [ SAssign (EIndex (EVar "buf_out") (EVar "idx"))
                     (foldCombineExpr spec.assocOp (EIndex (EVar "wg_scan") (EVar "lid")) (EVar "my_val"))
                 ]
                 []
             ]
      }
    pass1Mod :: WgslModule
    pass1Mod =
      { header: [ "Generated by purwgsl (Purwgsl.Kernel Blelloch scanl pass1)" ]
      , enables: []
      , overrides: []
      , structs: []
      , bindings: pass1Bindings
      , functions: [ pass1Fn ]
      }
    pass2Bindings = assignBindingIndices
      [ { addrSpace: StorageRead, name: "buf_prefixes", ty: TArray TI32 Nothing }
      , { addrSpace: StorageReadWrite, name: "buf_out", ty: TArray TI32 Nothing }
      ]
    pass2Fn :: WgslFn
    pass2Fn =
      { attrs: [ "@compute @workgroup_size(" <> show opts.workgroupSize <> ")" ]
      , name: "main"
      , params:
          [ { name: "gid", ty: TStruct "vec3<u32>", builtin: Just "global_invocation_id" }
          , { name: "wid", ty: TStruct "vec3<u32>", builtin: Just "workgroup_id" }
          ]
      , ret: TVoid
      , retAttr: Nothing
      , body:
          [ SLet "idx" (Just TU32) (EField (EVar "gid") "x")
          , SIf (EBinOp ">=" (EVar "idx") (ECall "arrayLength" [ ERef (EVar "buf_out") ]))
              [ SReturn Nothing ]
              []
          , SAssign (EIndex (EVar "buf_out") (EVar "idx"))
              (foldCombineExpr spec.assocOp (EIndex (EVar "buf_prefixes") (EField (EVar "wid") "x")) (EIndex (EVar "buf_out") (EVar "idx")))
          ]
      }
    pass2Mod :: WgslModule
    pass2Mod =
      { header: [ "Generated by purwgsl (Purwgsl.Kernel Blelloch scanl pass2)" ]
      , enables: []
      , overrides: []
      , structs: []
      , bindings: pass2Bindings
      , functions: [ pass2Fn ]
      }
  Right
    { blockScanWgsl: printModule pass1Mod
    , applyPrefixWgsl: printModule pass2Mod
    , workgroupSize: opts.workgroupSize
    }

type TiledMatMulSpec =
  { transposeB :: Boolean
  }

type TiledMatMulArtifact =
  { wgsl :: String
  , tileM :: Int
  , tileN :: Int
  , tileK :: Int
  , workgroupX :: Int
  , workgroupY :: Int
  }

-- | Emit a 64x64 register-tiled (4x4 outputs/thread, 16x16 workgroup, BK=16)
-- | `var<workgroup>` shared-memory WGSL compute shader for bit-exact 32-bit `Int`
-- | matrix multiplication `C[m, n] = sum_{k=0..K-1} A[m, k] * B[k, n]` (or `B^T[n, k]`)
-- | with exact OOB `0i` semantics for arbitrary dimensions and input lengths.
buildTiledMatMulArtifact :: String -> String -> TiledMatMulSpec -> TiledMatMulArtifact
buildTiledMatMulArtifact elemTyName zeroLit spec =
  let
    bIdxExpr =
      if spec.transposeB then "gc * k_dim + gr"
      else "gr * n + gc"
    wgsl =
      "// Generated by purwgsl (Purwgsl.Kernel 64x64 var<workgroup> tiled MatMul<" <> elemTyName <> ">, transposeB=" <> show spec.transposeB <> ")\n"
        <> "@group(0) @binding(0) var<uniform> u_dims: vec4<u32>;\n"
        <> "@group(0) @binding(1) var<uniform> u_lens: vec4<u32>;\n"
        <> "@group(0) @binding(2) var<storage, read> buf_a: array<" <> elemTyName <> ">;\n"
        <> "@group(0) @binding(3) var<storage, read> buf_b: array<" <> elemTyName <> ">;\n"
        <> "@group(0) @binding(4) var<storage, read_write> buf_c: array<" <> elemTyName <> ">;\n"
        <> "var<workgroup> tile_a: array<" <> elemTyName <> ", 1088>;\n"
        <> "var<workgroup> tile_b: array<" <> elemTyName <> ", 1040>;\n\n"
        <> "@compute @workgroup_size(16, 16, 1)\n"
        <> "fn main(@builtin(workgroup_id) wid: vec3<u32>, @builtin(local_invocation_id) lid: vec3<u32>) {\n"
        <> "  let m: u32 = u_dims.x;\n"
        <> "  let k_dim: u32 = u_dims.y;\n"
        <> "  let n: u32 = u_dims.z;\n"
        <> "  let len_a: u32 = u_dims.w;\n"
        <> "  let len_b: u32 = u_lens.x;\n"
        <> "  let lx: u32 = lid.x;\n"
        <> "  let ly: u32 = lid.y;\n"
        <> "  let base_r: u32 = wid.y * 64u;\n"
        <> "  let base_c: u32 = wid.x * 64u;\n"
        <> "  var acc: array<array<" <> elemTyName <> ", 4>, 4>;\n"
        <> "  for (var i: u32 = 0u; i < 4u; i = i + 1u) {\n"
        <> "    for (var j: u32 = 0u; j < 4u; j = j + 1u) {\n"
        <> "      acc[i][j] = " <> zeroLit <> ";\n"
        <> "    }\n"
        <> "  }\n"
        <> "  let num_tiles: u32 = (k_dim + 15u) / 16u;\n"
        <> "  for (var t: u32 = 0u; t < num_tiles; t = t + 1u) {\n"
        <> "    let tk: u32 = t * 16u;\n"
        <> "    for (var i: u32 = 0u; i < 4u; i = i + 1u) {\n"
        <> "      let ar: u32 = ly * 4u + i;\n"
        <> "      let gr: u32 = base_r + ar;\n"
        <> "      let gc: u32 = tk + lx;\n"
        <> "      var v: " <> elemTyName <> " = " <> zeroLit <> ";\n"
        <> "      if (gr < m && gc < k_dim) {\n"
        <> "        let a_idx: u32 = gr * k_dim + gc;\n"
        <> "        if (a_idx < len_a) { v = buf_a[a_idx]; }\n"
        <> "      }\n"
        <> "      tile_a[ar * 17u + lx] = v;\n"
        <> "    }\n"
        <> "    for (var j: u32 = 0u; j < 4u; j = j + 1u) {\n"
        <> "      let bc: u32 = lx + j * 16u;\n"
        <> "      let gr: u32 = tk + ly;\n"
        <> "      let gc: u32 = base_c + bc;\n"
        <> "      var v: " <> elemTyName <> " = " <> zeroLit <> ";\n"
        <> "      if (gr < k_dim && gc < n) {\n"
        <> "        let b_idx: u32 = " <> bIdxExpr <> ";\n"
        <> "        if (b_idx < len_b) { v = buf_b[b_idx]; }\n"
        <> "      }\n"
        <> "      tile_b[ly * 65u + bc] = v;\n"
        <> "    }\n"
        <> "    workgroupBarrier();\n"
        <> "    for (var kk: u32 = 0u; kk < 16u; kk = kk + 1u) {\n"
        <> "      let a0: " <> elemTyName <> " = tile_a[(ly * 4u + 0u) * 17u + kk];\n"
        <> "      let a1: " <> elemTyName <> " = tile_a[(ly * 4u + 1u) * 17u + kk];\n"
        <> "      let a2: " <> elemTyName <> " = tile_a[(ly * 4u + 2u) * 17u + kk];\n"
        <> "      let a3: " <> elemTyName <> " = tile_a[(ly * 4u + 3u) * 17u + kk];\n"
        <> "      let b0: " <> elemTyName <> " = tile_b[kk * 65u + (lx * 4u + 0u)];\n"
        <> "      let b1: " <> elemTyName <> " = tile_b[kk * 65u + (lx * 4u + 1u)];\n"
        <> "      let b2: " <> elemTyName <> " = tile_b[kk * 65u + (lx * 4u + 2u)];\n"
        <> "      let b3: " <> elemTyName <> " = tile_b[kk * 65u + (lx * 4u + 3u)];\n"
        <> "      acc[0][0] = acc[0][0] + a0 * b0; acc[0][1] = acc[0][1] + a0 * b1; acc[0][2] = acc[0][2] + a0 * b2; acc[0][3] = acc[0][3] + a0 * b3;\n"
        <> "      acc[1][0] = acc[1][0] + a1 * b0; acc[1][1] = acc[1][1] + a1 * b1; acc[1][2] = acc[1][2] + a1 * b2; acc[1][3] = acc[1][3] + a1 * b3;\n"
        <> "      acc[2][0] = acc[2][0] + a2 * b0; acc[2][1] = acc[2][1] + a2 * b1; acc[2][2] = acc[2][2] + a2 * b2; acc[2][3] = acc[2][3] + a2 * b3;\n"
        <> "      acc[3][0] = acc[3][0] + a3 * b0; acc[3][1] = acc[3][1] + a3 * b1; acc[3][2] = acc[3][2] + a3 * b2; acc[3][3] = acc[3][3] + a3 * b3;\n"
        <> "    }\n"
        <> "    workgroupBarrier();\n"
        <> "  }\n"
        <> "  for (var i: u32 = 0u; i < 4u; i = i + 1u) {\n"
        <> "    let gr: u32 = base_r + ly * 4u + i;\n"
        <> "    if (gr < m) {\n"
        <> "      for (var j: u32 = 0u; j < 4u; j = j + 1u) {\n"
        <> "        let gc: u32 = base_c + lx * 4u + j;\n"
        <> "        if (gc < n) {\n"
        <> "          buf_c[gr * n + gc] = acc[i][j];\n"
        <> "        }\n"
        <> "      }\n"
        <> "    }\n"
        <> "  }\n"
        <> "}\n"
  in
    { wgsl, tileM: 64, tileN: 64, tileK: 16, workgroupX: 16, workgroupY: 16 }

tryCompileTiledMatMulKernel :: TiledMatMulSpec -> TiledMatMulArtifact
tryCompileTiledMatMulKernel = buildTiledMatMulArtifact "i32" "0i"

tryCompileTiledMatMulF32Kernel :: TiledMatMulSpec -> TiledMatMulArtifact
tryCompileTiledMatMulF32Kernel = buildTiledMatMulArtifact "f32" "0.0"

type HistogramKernelSpec =
  { mainModule :: ModuleName
  , bucketFn :: Qualified Ident
  , hasParams :: Boolean
  , maxBuckets :: Int
  }

-- | Compile a workgroup-shared atomic histogram WGSL compute shader (`var<workgroup> array<atomic<u32>, maxBuckets>`)
-- | for `bucketFn :: (params?, Int) -> Int` (weight 1) or `(params?, Int) -> Tuple Int Int` (bucket, weight).
-- | Out-of-bounds bucket indices (`b < 0 || b >= u_hist.x`) are ignored identically to PureScript `STArray.modify`.
tryCompileHistogramKernel
  :: KernelOptions
  -> HistogramKernelSpec
  -> Map (Qualified Ident) ExprType
  -> NewtypeInfo
  -> Array BackendModule
  -> Either IneligibleReason KernelArtifact
tryCompileHistogramKernel opts spec rawTypes newtypes modules = do
  validateWorkgroupSize opts.workgroupSize
  when (spec.maxBuckets < 1 || spec.maxBuckets > 256 || spec.maxBuckets > opts.workgroupSize) $
    Left (UnsupportedSignature "Histogram maxBuckets must be in 1..256 and <= workgroupSize")
  let
    reg = buildRegistry opts.enableF16 opts.emitNativeF64 newtypes modules
    globalTypes = collectGlobalTypes rawTypes modules
  rawSig <- case Map.lookup spec.bucketFn globalTypes of
    Just ty -> Right ty
    Nothing -> Left (MissingBinding (qualName spec.bucketFn))
  let sig = extractFuncSignature rawSig
  _ <- validateMapSignature opts.allowF32 reg spec.hasParams false sig
  _ <- checkFunctionEligibility opts spec.bucketFn rawTypes newtypes modules
  let histCost = estimateKernelCost spec.bucketFn modules
  compiled <- case compileHelperFunction
    { mainModule: spec.mainModule
    , targetFn: spec.bucketFn
    , hasParams: spec.hasParams
    , withIndex: false
    , storageBindings: []
    , capLenExprs: Map.empty
    , enableF16: opts.enableF16
    , emitNativeF64: opts.emitNativeF64
    , strictEuclideanInt: opts.strictEuclideanInt
    , workgroupSize: opts.workgroupSize
    , paramsName: opts.paramsName
    , itemName: opts.itemName
    , outItemName: opts.outItemName
    }
    rawTypes
    newtypes
    modules of
      Left err -> Left (CodegenRejected err)
      Right c -> Right c
  { paramsTy, inTy } <- extractNonStorageMapParams spec.hasParams false [] compiled.params
  when (inTy /= TI32) $
    Left (UnsupportedSignature "Histogram input element must lower to i32")
  weightedFieldsMb <- case compiled.ret of
    TI32 -> Right Nothing
    TStruct sName -> case lookupStruct sName compiled.registry of
      Just { kind: ProductAdtStruct { fqn, fields } }
        | fqn == "Data.Tuple.Tuple" -> case fields of
            [ f0, f1 ] | f0.ty == TI32 && f1.ty == TI32 -> Right (Just { structName: sName, bucketField: f0.wgslName, weightField: f1.wgslName })
            _ -> Left (UnsupportedSignature "Weighted histogram must return Tuple Int Int")
      _ -> Left (UnsupportedSignature "Histogram function must return Int or Tuple Int Int")
    _ -> Left (UnsupportedSignature "Histogram function must return Int or Tuple Int Int")
  let
    paramsHostMb = map storageHostType paramsTy
    uniformStructs = case paramsTy >>= structNameOf of
      Just sName -> Set.singleton sName
      Nothing -> Set.empty
    layoutBundle = computeLayouts uniformStructs compiled.registry
    rawBindings =
      [ { addrSpace: Uniform, name: "u_hist", ty: TStruct "vec4<u32>" } ]
        <> (case paramsHostMb of
              Just pHost -> [ { addrSpace: Uniform, name: "u_params", ty: pHost.storageTy } ]
              Nothing -> [])
        <> [ { addrSpace: StorageRead, name: "buf_in", ty: TArray TI32 Nothing }
           , { addrSpace: StorageReadWrite, name: "buf_out", ty: TArray (TStruct "atomic<u32>") Nothing }
           , { addrSpace: Workgroup, name: "wg_hist", ty: TArray (TStruct "atomic<u32>") (Just spec.maxBuckets) }
           ]
    bindings = assignBindingIndices rawBindings
    callArgs =
      (case paramsHostMb of
        Just pHost -> [ decodeStorageVal pHost.isBoolAsU32 (EVar "u_params") ]
        Nothing -> [])
        <> [ EIndex (EVar "buf_in") (EVar "idx") ]
    accumStmts = case weightedFieldsMb of
      Nothing ->
        [ SLet "b" (Just TI32) (ECall compiled.wgslName callArgs)
        , SIf (EBinOp "&&" (EBinOp ">=" (EVar "b") (ELitI32 0)) (EBinOp "<" (ECall "u32" [ EVar "b" ]) (EVar "nb")))
            [ SExpr (ECall "atomicAdd" [ ERef (EIndex (EVar "wg_hist") (ECall "u32" [ EVar "b" ])), ELitU32 1 ]) ]
            []
        ]
      Just wf ->
        [ SLet "bw" (Just (TStruct wf.structName)) (ECall compiled.wgslName callArgs)
        , SLet "b" (Just TI32) (EField (EVar "bw") wf.bucketField)
        , SLet "w" (Just TU32) (ECall "bitcast<u32>" [ EField (EVar "bw") wf.weightField ])
        , SIf (EBinOp "&&" (EBinOp ">=" (EVar "b") (ELitI32 0)) (EBinOp "<" (ECall "u32" [ EVar "b" ]) (EVar "nb")))
            [ SExpr (ECall "atomicAdd" [ ERef (EIndex (EVar "wg_hist") (ECall "u32" [ EVar "b" ])), EVar "w" ]) ]
            []
        ]
    entryFn :: WgslFn
    entryFn =
      { attrs: [ "@compute @workgroup_size(" <> show opts.workgroupSize <> ")" ]
      , name: "main"
      , params:
          [ { name: "gid", ty: TStruct "vec3<u32>", builtin: Just "global_invocation_id" }
          , { name: "lid_v", ty: TStruct "vec3<u32>", builtin: Just "local_invocation_id" }
          ]
      , ret: TVoid
      , retAttr: Nothing
      , body:
          [ SLet "idx" (Just TU32) (EField (EVar "gid") "x")
          , SLet "lid" (Just TU32) (EField (EVar "lid_v") "x")
          , SLet "nb" (Just TU32) (EField (EVar "u_hist") "x")
          , SIf (EBinOp "<" (EVar "lid") (ELitU32 spec.maxBuckets))
              [ SExpr (ECall "atomicStore" [ ERef (EIndex (EVar "wg_hist") (EVar "lid")), ELitU32 0 ]) ]
              []
          , SExpr (ECall "workgroupBarrier" [])
          , SIf (EBinOp "<" (EVar "idx") (ECall "arrayLength" [ ERef (EVar "buf_in") ]))
              accumStmts
              []
          , SExpr (ECall "workgroupBarrier" [])
          , SIf (EBinOp "<" (EVar "lid") (EVar "nb"))
              [ SLet "c" (Just TU32) (ECall "atomicLoad" [ ERef (EIndex (EVar "wg_hist") (EVar "lid")) ])
              , SIf (EBinOp "!=" (EVar "c") (ELitU32 0))
                  [ SExpr (ECall "atomicAdd" [ ERef (EIndex (EVar "buf_out") (EVar "lid")), EVar "c" ]) ]
                  []
              ]
              []
          ]
      }
    wgslModule :: WgslModule
    wgslModule =
      { header:
          [ "Generated by purwgsl (Purwgsl.Kernel shared-memory atomic histogram) from " <> qualName spec.bucketFn
          , "Strict bit-exact mode: " <> show (not opts.allowF32)
          ]
      , enables: if opts.enableF16 then [ "f16" ] else []
      , overrides: compiled.overrides
      , structs: layoutBundle.wgslStructs
      , bindings
      , functions: compiled.helpers <> compiled.emittedFns <> [ entryFn ]
      }
  Right
    { wgsl: printModule wgslModule
    , wgslModule
    , layoutBundle
    , bindings
    , workgroupSize: opts.workgroupSize
    , hasParams: isJust paramsTy
    , paramsType: paramsTy
    , paramsStorageType: map _.storageTy paramsHostMb
    , paramsIsBoolAsU32: fromMaybe false (map _.isBoolAsU32 paramsHostMb)
    , inElemType: TI32
    , inStorageType: TI32
    , inIsBoolAsU32: false
    , outElemType: TI32
    , outStorageType: TI32
    , outIsBoolAsU32: false
    , cost: histCost
    }
