module Purwgsl.CodeGen
  ( CompileConfig
  , CompileOutput
  , compileToWgsl
  ) where

import Prelude

import Control.Monad.State (StateT, get, gets, modify_, runStateT)
import Control.Monad.Trans.Class (lift)
import Data.Array as Array
import Data.Array.NonEmpty as NEA
import Data.Either (Either(..))
import Data.Foldable (foldl)
import Data.Map (Map)
import Data.Map as Map
import Data.Maybe (Maybe(..), fromMaybe, isNothing)
import Data.Newtype (unwrap)
import Data.Set (Set)
import Data.Set as Set
import Data.String as String
import Data.String.Pattern (Pattern(..))
import Data.Traversable (traverse)
import Data.Tuple (Tuple(..))
import PureScript.Backend.Optimizer.Convert (BackendModule)
import PureScript.Backend.Optimizer.CoreFn (ConstructorType(..), ExprType(..), Ident(..), Literal(..), ModuleName(..), Prop(..), Qualified(..))
import PureScript.Backend.Optimizer.Semantics (NeutralExpr(..))
import PureScript.Backend.Optimizer.Syntax (BackendAccessor(..), BackendOperator(..), BackendOperator1(..), BackendOperator2(..), BackendOperatorNum(..), BackendOperatorOrd(..), BackendSyntax(Abs, Accessor, App, Branch, CtorDef, CtorSaturated, EffectBind, EffectDefer, EffectPure, Fail, Let, LetRec, Lit, Local, PrimEffect, PrimOp, PrimUndefined, Typed, UncurriedAbs, UncurriedApp, UncurriedEffectAbs, UncurriedEffectApp, Update, Var), Level, Pair(..))
import PureScript.Backend.Optimizer.Syntax as Syn
import Purwgsl.Builtins (BuiltinLowering(..), lookupBuiltin, lookupBuiltinConst)
import Purwgsl.Layout (LayoutBundle, ShaderMeta(..), VertexAttrMeta, computeLayouts, emitLayoutJs)
import Purwgsl.Options (WorkgroupKernelSpec, WorkgroupSize)
import Purwgsl.Printer (printModule, printType)
import Purwgsl.Types (NewtypeInfo, StructFieldInfo, StructInfo, StructKind(..), TypeRegistry, emptyRegistry, extractFuncSignature, lookupProductCtor, lookupRecordByFields, lookupStruct, lookupSumCtor, registerDataDecls, registerNamedRecord, registerNewtypes, resolveExprType, stripTypeWrappers)
import Purwgsl.WgslAst (WgslAddrSpace(..), WgslBinding, WgslExpr(..), WgslFn, WgslModule, WgslOverride, WgslStmt(..), WgslStruct, WgslType(..), sanitizeIdent, zeroExprForType)

type CompileConfig =
  { mainModule :: ModuleName
  , kernel :: Maybe String
  , workgroupKernel :: Maybe WorkgroupKernelSpec
  , workgroupRounds :: Maybe Int
  , vertex :: Maybe String
  , fragment :: Maybe String
  , workgroupSize :: WorkgroupSize
  , explicitWorkgroupSize :: Boolean
  , paramsName :: String
  , itemName :: String
  , vertexName :: String
  , varyingsName :: String
  , instanceName :: String
  }

type CompileOutput =
  { wgsl :: String
  , layoutJs :: String
  , layoutBundle :: LayoutBundle
  , wgslModule :: WgslModule
  }

type FnKey = Tuple (Qualified Ident) (Array (Tuple Int String))

type FnSig =
  { wgslName :: String
  , params :: Array WgslType
  , ret :: WgslType
  }

type CGState =
  { registry :: TypeRegistry
  , globalExprs :: Map (Qualified Ident) NeutralExpr
  , globalTypes :: Map (Qualified Ident) ExprType
  , fnSigs :: Map FnKey FnSig
  , emittedFns :: Array WgslFn
  , visiting :: Set FnKey
  , usedFnNames :: Set String
  , fnUsedNames :: Set String
  , nextTemp :: Int
  , needSafeNorm2 :: Boolean
  , needSafeNorm3 :: Boolean
  , workgroupTotal :: Int
  , overrides :: Array WgslOverride
  , overrideSet :: Set String
  , mainMod :: ModuleName
  }

type LocalInfo =
  { name :: String
  , ty :: WgslType
  , isStorageBinding :: Boolean
  , isVar :: Boolean
  }

type TailLoopTarget =
  { fnLevel :: Level
  , paramVars :: Array (Maybe String)
  , resultVar :: Maybe String
  }

type Scope =
  { locals :: Map Level LocalInfo
  , usedNames :: Set String
  , tailLoop :: Maybe TailLoopTarget
  }

type CG a = StateT CGState (Either String) a

failCG :: forall a. String -> CG a
failCG msg = lift (Left msg)

freshTemp :: String -> CG String
freshTemp prefix = do
  n <- gets _.nextTemp
  modify_ (\s -> s { nextTemp = n + 1 })
  pure ("_" <> prefix <> show n)

resolveTypeCG :: ExprType -> CG WgslType
resolveTypeCG ty = do
  reg <- gets _.registry
  case resolveExprType ty reg of
    Left err -> failCG err
    Right (Tuple wgslTy reg') -> do
      modify_ (\s -> s { registry = reg' })
      pure wgslTy

registerNamedRecordCG :: String -> ExprType -> CG WgslType
registerNamedRecordCG preferred ty = do
  reg <- gets _.registry
  case registerNamedRecord preferred ty reg of
    Left err -> failCG err
    Right (Tuple wgslTy reg') -> do
      modify_ (\s -> s { registry = reg' })
      pure wgslTy

-- | Compile optimized PBO modules into WGSL source and an aligned JS host
-- | memory-layout bridge.
compileToWgsl
  :: CompileConfig
  -> Map (Qualified Ident) ExprType
  -> NewtypeInfo
  -> Array BackendModule
  -> Either String CompileOutput
compileToWgsl cfg rawTypes newtypes modules = do
  let
    initReg = registerNewtypes newtypes (foldl (\r m -> registerDataDecls m.name m.dataDecls r) emptyRegistry modules)
    globalExprs = foldl collectModuleExprs Map.empty modules
    globalTypes = Map.union (foldl collectExprTypes Map.empty modules) rawTypes
    initState :: CGState
    initState =
      { registry: initReg
      , globalExprs
      , globalTypes
      , fnSigs: Map.empty
      , emittedFns: []
      , visiting: Set.empty
      , usedFnNames: Set.fromFoldable [ "main", "vs_main", "fs_main" ]
      , fnUsedNames: Set.empty
      , nextTemp: 0
      , needSafeNorm2: false
      , needSafeNorm3: false
      , workgroupTotal: cfg.workgroupSize.x * cfg.workgroupSize.y * cfg.workgroupSize.z
      , overrides: []
      , overrideSet: Set.empty
      , mainMod: cfg.mainModule
      }
  Tuple result finalState <- runStateT (compileProgram cfg modules) initState
  let
    layoutBundle = computeLayouts result.uniformStructs finalState.registry
    helpers = buildBuiltinHelpers finalState
    wgslModule :: WgslModule
    wgslModule =
      { header:
          [ "Generated by purwgsl from PureScript module " <> unwrap cfg.mainModule
          , "Types and memory layouts derived directly from PureScript TAST (tcorefn)."
          ]
      , overrides: finalState.overrides
      , structs: layoutBundle.wgslStructs <> result.extraStructs
      , bindings: result.bindings
      , functions: helpers <> finalState.emittedFns <> result.entrypoints
      }
    wgsl = printModule wgslModule
    layoutJs = emitLayoutJs (unwrap cfg.mainModule) result.shaderMeta result.bindings finalState.overrides layoutBundle finalState.registry
  Right { wgsl, layoutJs, layoutBundle, wgslModule }

collectModuleExprs :: Map (Qualified Ident) NeutralExpr -> BackendModule -> Map (Qualified Ident) NeutralExpr
collectModuleExprs acc mod =
  foldl
    (\m group ->
      foldl (\m' (Tuple ident expr) -> Map.insert (Qualified (Just mod.name) ident) expr m') m group.bindings
    )
    acc
    mod.bindings

collectExprTypes :: Map (Qualified Ident) ExprType -> BackendModule -> Map (Qualified Ident) ExprType
collectExprTypes acc mod =
  foldl
    (\m group ->
      foldl
        (\m' (Tuple ident expr) -> case extractOuterType expr of
          Just ty -> Map.insert (Qualified (Just mod.name) ident) ty m'
          Nothing -> m'
        )
        m
        group.bindings
    )
    acc
    mod.bindings

extractOuterType :: NeutralExpr -> Maybe ExprType
extractOuterType (NeutralExpr syn) = case syn of
  Typed ty _ -> Just ty
  _ -> Nothing

buildBuiltinHelpers :: CGState -> Array WgslFn
buildBuiltinHelpers st =
  (if st.needSafeNorm2 then [ safeNormFn 2 TVec2 ] else [])
    <> (if st.needSafeNorm3 then [ safeNormFn 3 TVec3 ] else [])
  where
  safeNormFn n vecTy =
    let
      fnName = "purwgsl_normalize" <> show n
      zeroVec = zeroExprForType vecTy
    in
      { attrs: []
      , name: fnName
      , params: [ { name: "v", ty: vecTy, builtin: Nothing } ]
      , ret: vecTy
      , retAttr: Nothing
      , body:
          [ SLet "len" (Just TF32) (ECall "length" [ EVar "v" ])
          , SIf (EBinOp "==" (EVar "len") (ELitF32 0.0))
              [ SReturn (Just zeroVec) ]
              [ SReturn (Just (EBinOp "/" (EVar "v") (EVar "len"))) ]
          ]
      }

type ProgramResult =
  { extraStructs :: Array WgslStruct
  , bindings :: Array WgslBinding
  , entrypoints :: Array WgslFn
  , uniformStructs :: Set String
  , shaderMeta :: Maybe ShaderMeta
  }

compileProgram :: CompileConfig -> Array BackendModule -> CG ProgramResult
compileProgram cfg modules = case cfg.workgroupKernel, cfg.kernel, cfg.vertex, cfg.fragment of
  Just wgSpec, _, _, _ ->
    compileWorkgroupProgram cfg wgSpec

  Nothing, Just kernelName, _, _ -> do
    let qKernel = Qualified (Just cfg.mainModule) (Ident kernelName)
    -- Pre-register nice struct names for kernel Params & Item records from TAST,
    -- and detect read-only storage arrays, atomic buffers, or texture handles.
    st0 <- get
    Tuple initStorageBindings isVoidReturn <- case Map.lookup qKernel st0.globalTypes of
      Just rawSig -> do
        let
          sig = extractFuncSignature rawSig
          voidRet = isUnitExprType sig.ret
        binds <- case sig.args of
          [ paramsTy, arrTy, _coordTy, _dimsTy ] | Array inItemTy <- stripTypeWrappers arrTy -> do
            _ <- registerNamedRecordCG cfg.paramsName paramsTy
            _ <- registerNamedRecordCG cfg.itemName inItemTy
            pure [ Tuple 1 "buf_in" ]
          [ paramsTy, texTy, _coordTy, _dimsTy ] | isTextureExprType texTy -> do
            _ <- registerNamedRecordCG cfg.paramsName paramsTy
            pure [ Tuple 1 "tex_0" ]
          [ texTy, _coordTy, _dimsTy ] | isTextureExprType texTy ->
            pure [ Tuple 0 "tex_0" ]
          [ arrTy, _coordTy, _dimsTy ] | Array inItemTy <- stripTypeWrappers arrTy -> do
            _ <- registerNamedRecordCG cfg.itemName inItemTy
            pure [ Tuple 0 "buf_in" ]
          [ paramsTy, arrTy, _idxTy ] | Array inItemTy <- stripTypeWrappers arrTy -> do
            _ <- registerNamedRecordCG cfg.paramsName paramsTy
            _ <- registerNamedRecordCG cfg.itemName inItemTy
            pure [ Tuple 1 "buf_in" ]
          [ arrTy, _idxTy ] | Array inItemTy <- stripTypeWrappers arrTy -> do
            _ <- registerNamedRecordCG cfg.itemName inItemTy
            pure [ Tuple 0 "buf_in" ]
          [ paramsTy, coordTy, _dimsTy ] | isGridCoordExprType coordTy -> do
            _ <- registerNamedRecordCG cfg.paramsName paramsTy
            _ <- registerNamedRecordCG cfg.itemName sig.ret
            pure []
          [ coordTy, _dimsTy ] | isGridCoordExprType coordTy -> do
            _ <- registerNamedRecordCG cfg.itemName sig.ret
            pure []
          [ paramsTy, itemTy ] -> do
            _ <- registerNamedRecordCG cfg.paramsName paramsTy
            _ <- registerNamedRecordCG cfg.itemName itemTy
            pure []
          [ paramsTy, _idxTy, itemTy ] -> do
            _ <- registerNamedRecordCG cfg.paramsName paramsTy
            _ <- registerNamedRecordCG cfg.itemName itemTy
            pure []
          [ itemTy ] -> do
            _ <- registerNamedRecordCG cfg.itemName itemTy
            pure []
          args ->
            detectMultiStorageComputeArgs cfg args sig.ret
        pure (Tuple binds voidRet)
      Nothing -> pure (Tuple [] false)

    fnSig <- ensureFunctionSpec qKernel initStorageBindings
    buildComputeEntrypoint cfg fnSig isVoidReturn

  Nothing, Nothing, Just vsName, Just fsName -> do
    let
      qVs = Qualified (Just cfg.mainModule) (Ident vsName)
      qFs = Qualified (Just cfg.mainModule) (Ident fsName)
    st0 <- get
    initVsStorageBindings <- case Map.lookup qVs st0.globalTypes of
      Just rawVs -> do
        let sig = extractFuncSignature rawVs
        case sig.args of
          [ paramsTy, arrTy, _iidTy, vertexTy ] | Array instTy <- stripTypeWrappers arrTy -> do
            _ <- registerNamedRecordCG cfg.paramsName paramsTy
            _ <- registerNamedRecordCG cfg.instanceName instTy
            _ <- registerNamedRecordCG cfg.vertexName vertexTy
            _ <- registerNamedRecordCG cfg.varyingsName sig.ret
            pure [ Tuple 1 "buf_instances" ]
          [ arrTy, _iidTy, vertexTy ] | Array instTy <- stripTypeWrappers arrTy -> do
            _ <- registerNamedRecordCG cfg.instanceName instTy
            _ <- registerNamedRecordCG cfg.vertexName vertexTy
            _ <- registerNamedRecordCG cfg.varyingsName sig.ret
            pure [ Tuple 0 "buf_instances" ]
          [ paramsTy, _iidTy, vertexTy ] -> do
            _ <- registerNamedRecordCG cfg.paramsName paramsTy
            _ <- registerNamedRecordCG cfg.vertexName vertexTy
            _ <- registerNamedRecordCG cfg.varyingsName sig.ret
            pure []
          [ firstTy, vertexTy ] -> do
            case stripTypeWrappers firstTy of
              Int -> pure unit
              _ -> void (registerNamedRecordCG cfg.paramsName firstTy)
            _ <- registerNamedRecordCG cfg.vertexName vertexTy
            _ <- registerNamedRecordCG cfg.varyingsName sig.ret
            pure []
          [ vertexTy ] -> do
            _ <- registerNamedRecordCG cfg.vertexName vertexTy
            _ <- registerNamedRecordCG cfg.varyingsName sig.ret
            pure []
          _ -> pure []
      Nothing -> pure []
    initFsBindings <- case Map.lookup qFs st0.globalTypes of
      Just rawFs -> do
        let sig = extractFuncSignature rawFs
        case sig.args of
          [ paramsTy, tex0Ty, tex1Ty, smpTy, varyingsTy ] | isTextureExprType tex0Ty && isTextureExprType tex1Ty && isSamplerExprType smpTy -> do
            _ <- registerNamedRecordCG cfg.paramsName paramsTy
            _ <- registerNamedRecordCG cfg.varyingsName varyingsTy
            pure [ Tuple 1 "tex_0", Tuple 2 "tex_1", Tuple 3 "smp_0" ]
          [ tex0Ty, tex1Ty, smpTy, varyingsTy ] | isTextureExprType tex0Ty && isTextureExprType tex1Ty && isSamplerExprType smpTy -> do
            _ <- registerNamedRecordCG cfg.varyingsName varyingsTy
            pure [ Tuple 0 "tex_0", Tuple 1 "tex_1", Tuple 2 "smp_0" ]
          [ paramsTy, texTy, smpTy, varyingsTy ] | isTextureExprType texTy && isSamplerExprType smpTy -> do
            _ <- registerNamedRecordCG cfg.paramsName paramsTy
            _ <- registerNamedRecordCG cfg.varyingsName varyingsTy
            pure [ Tuple 1 "tex_0", Tuple 2 "smp_0" ]
          [ texTy, smpTy, varyingsTy ] | isTextureExprType texTy && isSamplerExprType smpTy -> do
            _ <- registerNamedRecordCG cfg.varyingsName varyingsTy
            pure [ Tuple 0 "tex_0", Tuple 1 "smp_0" ]
          [ paramsTy, varyingsTy ] -> do
            _ <- registerNamedRecordCG cfg.paramsName paramsTy
            _ <- registerNamedRecordCG cfg.varyingsName varyingsTy
            pure []
          [ varyingsTy ] -> do
            _ <- registerNamedRecordCG cfg.varyingsName varyingsTy
            pure []
          _ -> pure []
      Nothing -> pure []

    vsSig <- ensureFunctionSpec qVs initVsStorageBindings
    fsSig <- ensureFunctionSpec qFs initFsBindings
    buildGraphicsEntrypoints vsSig fsSig

  Nothing, Nothing, Nothing, Just fragName -> do
    let qFrag = Qualified (Just cfg.mainModule) (Ident fragName)
    -- Pre-register nice struct name for fragment Params record and detect Texture/Sampler handles.
    st0 <- get
    initFragBindings <- case Map.lookup qFrag st0.globalTypes of
      Just rawSig -> do
        let sig = extractFuncSignature rawSig
        case sig.args of
          [ paramsTy, t0, t1, smpTy, _uvTy ] | isTextureExprType t0 && isTextureExprType t1 && isSamplerExprType smpTy -> do
            _ <- registerNamedRecordCG cfg.paramsName paramsTy
            pure [ Tuple 1 "tex_0", Tuple 2 "tex_1", Tuple 3 "smp_0" ]
          [ t0, t1, smpTy, _uvTy ] | isTextureExprType t0 && isTextureExprType t1 && isSamplerExprType smpTy ->
            pure [ Tuple 0 "tex_0", Tuple 1 "tex_1", Tuple 2 "smp_0" ]
          [ paramsTy, texTy, smpTy, _uvTy ] | isTextureExprType texTy && isSamplerExprType smpTy -> do
            _ <- registerNamedRecordCG cfg.paramsName paramsTy
            pure [ Tuple 1 "tex_0", Tuple 2 "smp_0" ]
          [ texTy, smpTy, _uvTy ] | isTextureExprType texTy && isSamplerExprType smpTy ->
            pure [ Tuple 0 "tex_0", Tuple 1 "smp_0" ]
          [ paramsTy, _uvTy ] -> do
            _ <- registerNamedRecordCG cfg.paramsName paramsTy
            pure []
          args ->
            detectMultiStorageFragArgs cfg args
      Nothing -> pure []

    fnSig <- ensureFunctionSpec qFrag initFragBindings
    buildFragmentEntrypoints fnSig

  Nothing, Nothing, Just _, Nothing ->
    failCG "--vertex requires --fragment to emit a complete graphics pipeline."

  Nothing, Nothing, Nothing, Nothing -> do
    -- Library mode: compile all pure non-constructor bindings in mainModule
    case Array.find (\m -> m.name == cfg.mainModule) modules of
      Nothing -> failCG ("Main module not found: " <> unwrap cfg.mainModule)
      Just mainMod -> do
        let
          targets = Array.concatMap
            (\g -> Array.mapMaybe
              (\(Tuple ident expr) ->
                if isConstructorExpr expr then Nothing
                else Just (Qualified (Just mainMod.name) ident)
              )
              g.bindings
            )
            mainMod.bindings
        _ <- traverse ensureFunction targets
        pure
          { extraStructs: []
          , bindings: []
          , entrypoints: []
          , uniformStructs: Set.empty
          , shaderMeta: Nothing
          }

isGridCoordExprType :: ExprType -> Boolean
isGridCoordExprType raw = case stripTypeWrappers raw of
  ADT "Purwgsl.Vec.Vec2i" _ _ -> true
  ADT "Purwgsl.Vec.Vec3i" _ _ -> true
  _ -> false

isTextureExprType :: ExprType -> Boolean
isTextureExprType raw = case stripTypeWrappers raw of
  ADT "Purwgsl.Texture.Texture2D" _ _ -> true
  ADT "Purwgsl.Texture.Texture3D" _ _ -> true
  _ -> false

isSamplerExprType :: ExprType -> Boolean
isSamplerExprType raw = case stripTypeWrappers raw of
  ADT "Purwgsl.Texture.Sampler" _ _ -> true
  _ -> false

isAtomicExprType :: ExprType -> Boolean
isAtomicExprType raw = case stripTypeWrappers raw of
  ADT "Purwgsl.Atomic.AtomicU32Buffer" _ _ -> true
  ADT "Purwgsl.Atomic.AtomicI32Buffer" _ _ -> true
  _ -> false

isStorageBufExprType :: ExprType -> Boolean
isStorageBufExprType raw = case stripTypeWrappers raw of
  Array _ -> true
  other -> isAtomicExprType other

isUnitExprType :: ExprType -> Boolean
isUnitExprType raw = case stripTypeWrappers raw of
  Unit -> true
  ADT "Data.Unit.Unit" _ _ -> true
  _ -> false

isAtomicWgslType :: WgslType -> Boolean
isAtomicWgslType = case _ of
  TArray TAtomicU32 Nothing -> true
  TArray TAtomicI32 Nothing -> true
  _ -> false

isStorageBufWgslType :: WgslType -> Boolean
isStorageBufWgslType = case _ of
  TArray _ Nothing -> true
  _ -> false

isIntExprType :: ExprType -> Boolean
isIntExprType raw = case stripTypeWrappers raw of
  Int -> true
  ADT "Prim.Int" _ _ -> true
  _ -> false

isVec2ExprType :: ExprType -> Boolean
isVec2ExprType raw = case stripTypeWrappers raw of
  ADT "Purwgsl.Vec.Vec2" _ _ -> true
  _ -> false

isVec2iExprType :: ExprType -> Boolean
isVec2iExprType raw = case stripTypeWrappers raw of
  ADT "Purwgsl.Vec.Vec2i" _ _ -> true
  _ -> false

-- | Assign sequential WGSL module variable names (`buf_atomic_0..`, `buf_in_0..`)
-- | for a list of heterogeneous storage/atomic buffer parameters.
assignStorageParamNames :: Int -> Array ExprType -> Array (Tuple Int String)
assignStorageParamNames startIdx bufTys =
  (foldl step { idx: startIdx, atomicN: 0, roN: 0, acc: [] } bufTys).acc
  where
  step st ty =
    if isAtomicExprType ty then
      { idx: st.idx + 1, atomicN: st.atomicN + 1, roN: st.roN, acc: Array.snoc st.acc (Tuple st.idx ("buf_atomic_" <> show st.atomicN)) }
    else
      { idx: st.idx + 1, atomicN: st.atomicN, roN: st.roN + 1, acc: Array.snoc st.acc (Tuple st.idx ("buf_in_" <> show st.roN)) }

assignStorageWgslBindings :: Int -> Array WgslType -> Array WgslBinding
assignStorageWgslBindings startBinding bufTys =
  (foldl step { bIdx: startBinding, atomicN: 0, roN: 0, acc: [] } bufTys).acc
  where
  step st ty =
    if isAtomicWgslType ty then
      let b = { group: 0, binding: st.bIdx, addrSpace: StorageReadWrite, name: "buf_atomic_" <> show st.atomicN, ty }
      in { bIdx: st.bIdx + 1, atomicN: st.atomicN + 1, roN: st.roN, acc: Array.snoc st.acc b }
    else
      let b = { group: 0, binding: st.bIdx, addrSpace: StorageRead, name: "buf_in_" <> show st.roN, ty }
      in { bIdx: st.bIdx + 1, atomicN: st.atomicN, roN: st.roN + 1, acc: Array.snoc st.acc b }

-- | Detect arbitrary multi-storage or atomic compute kernel signatures:
-- |   `(Params ->)? B_0 -> ... -> B_{m-1} -> Int -> Ret`
-- |   `(Params ->)? B_0 -> ... -> B_{m-1} -> Vec2i -> Vec2i -> Ret`
detectMultiStorageComputeArgs :: CompileConfig -> Array ExprType -> ExprType -> CG (Array (Tuple Int String))
detectMultiStorageComputeArgs cfg args retTy = do
  let n = Array.length args
  let
    mbTailLen =
      if n >= 3 && isVec2iExprType (fromMaybe Int (Array.index args (n - 1))) && isVec2iExprType (fromMaybe Int (Array.index args (n - 2))) then
        Just 2
      else if n >= 2 && isIntExprType (fromMaybe Unit (Array.index args (n - 1))) then
        Just 1
      else
        Nothing
  case mbTailLen of
    Nothing -> pure []
    Just tailLen -> do
      let prefix = Array.take (n - tailLen) args
      case Array.uncons prefix of
        Nothing -> pure []
        Just { head: firstArg, tail: restPrefix } -> do
          let
            hasParams = not (isStorageBufExprType firstArg)
            bufArgs = if hasParams then restPrefix else prefix
            startIdx = if hasParams then 1 else 0
          if not (Array.null bufArgs) && Array.all isStorageBufExprType bufArgs then do
            when hasParams $ void (registerNamedRecordCG cfg.paramsName firstArg)
            let
              nonAtomicElems = Array.mapMaybe (\t -> case stripTypeWrappers t of
                Array el -> Just el
                _ -> Nothing) bufArgs
            case nonAtomicElems of
              [ singleEl ] -> void (registerNamedRecordCG cfg.itemName singleEl)
              _ -> pure unit
            when (not (isUnitExprType retTy)) $ void (registerNamedRecordCG cfg.itemName retTy)
            pure (assignStorageParamNames startIdx bufArgs)
          else
            pure []

-- | Detect fullscreen fragment shaders reading arbitrary heterogeneous storage buffers:
-- |   `(Params ->)? Array T_0 -> ... -> Array T_{m-1} -> Vec2 -> Vec4`
detectMultiStorageFragArgs :: CompileConfig -> Array ExprType -> CG (Array (Tuple Int String))
detectMultiStorageFragArgs cfg args = do
  let n = Array.length args
  if n < 2 || not (isVec2ExprType (fromMaybe Unit (Array.index args (n - 1)))) then
    pure []
  else do
    let prefix = Array.take (n - 1) args
    case Array.uncons prefix of
      Nothing -> pure []
      Just { head: firstArg, tail: restPrefix } -> do
        let
          hasParams = not (isStorageBufExprType firstArg)
          bufArgs = if hasParams then restPrefix else prefix
          startIdx = if hasParams then 1 else 0
          isReadOnlyArr t = case stripTypeWrappers t of
            Array _ -> true
            _ -> false
        if not (Array.null bufArgs) && Array.all isReadOnlyArr bufArgs then do
          when hasParams $ void (registerNamedRecordCG cfg.paramsName firstArg)
          pure (assignStorageParamNames startIdx bufArgs)
        else
          pure []

isConstructorExpr :: NeutralExpr -> Boolean
isConstructorExpr (NeutralExpr syn) = case syn of
  Typed _ inner -> isConstructorExpr inner
  CtorDef _ _ _ _ -> true
  _ -> false

formatWorkgroupAttr :: WorkgroupSize -> String
formatWorkgroupAttr wg
  | wg.z > 1 = "@compute @workgroup_size(" <> show wg.x <> ", " <> show wg.y <> ", " <> show wg.z <> ")"
  | wg.y > 1 = "@compute @workgroup_size(" <> show wg.x <> ", " <> show wg.y <> ")"
  | otherwise = "@compute @workgroup_size(" <> show wg.x <> ")"

-- | Compile a race-free cooperative `var<workgroup>` + `workgroupBarrier()` compute
-- | pipeline from 3 pure PureScript phase functions:
-- |   load  :: (Params ->) Array InItem -> WorkgroupInfo -> Shared
-- |   step  :: (Params ->) Int -> Array Shared -> WorkgroupInfo -> Shared
-- |   store :: (Params ->) Array Shared -> WorkgroupInfo -> OutItem
-- | All threads in each workgroup participate uniformly in `load`, `rounds` synchronized
-- | `workgroupBarrier()` steps over `var<workgroup> wg_shared: array<Shared, W>`, and
-- | bounds-guarded global `store` into `buf_out`.
compileWorkgroupProgram :: CompileConfig -> WorkgroupKernelSpec -> CG ProgramResult
compileWorkgroupProgram cfg wgSpec = do
  let
    qLoad = Qualified (Just cfg.mainModule) (Ident wgSpec.loadFn)
    qStep = Qualified (Just cfg.mainModule) (Ident wgSpec.stepFn)
    qStore = Qualified (Just cfg.mainModule) (Ident wgSpec.storeFn)
    wg = if cfg.explicitWorkgroupSize then cfg.workgroupSize else { x: 256, y: 1, z: 1 }
    wgTotal = wg.x * wg.y * wg.z
    wgAttr = formatWorkgroupAttr wg
  modify_ (\s -> s { workgroupTotal = wgTotal })
  st0 <- get
  loadRaw <- case Map.lookup qLoad st0.globalTypes of
    Just t -> pure (extractFuncSignature t)
    Nothing -> failCG ("Unresolved workgroup load function: " <> wgSpec.loadFn)
  stepRaw <- case Map.lookup qStep st0.globalTypes of
    Just t -> pure (extractFuncSignature t)
    Nothing -> failCG ("Unresolved workgroup step function: " <> wgSpec.stepFn)
  storeRaw <- case Map.lookup qStore st0.globalTypes of
    Just t -> pure (extractFuncSignature t)
    Nothing -> failCG ("Unresolved workgroup store function: " <> wgSpec.storeFn)

  -- Check if this is Multi-Storage Tiled-Accumulation Mode:
  --   load  :: (Params ->)? B_0 -> ... -> B_{m-1} -> Int -> WorkgroupInfo -> Shared
  --   step  :: (Params ->)? Int -> Array Shared -> Acc -> WorkgroupInfo -> Acc
  --   store :: (Params ->)? (B_0 -> ... -> B_{m-1} ->)? Acc -> WorkgroupInfo -> Out
  let
    loadN = Array.length loadRaw.args
    isTiledMode =
      loadN >= 3
        && isIntExprType (fromMaybe Unit (Array.index loadRaw.args (loadN - 2)))
  if isTiledMode then
    compileWorkgroupTiledProgram cfg wgSpec wg wgTotal wgAttr qLoad qStep qStore loadRaw stepRaw storeRaw
  else
    compileWorkgroupIterativeProgram cfg wgSpec wg wgTotal wgAttr qLoad qStep qStore loadRaw stepRaw storeRaw

compileWorkgroupIterativeProgram
  :: CompileConfig
  -> WorkgroupKernelSpec
  -> WorkgroupSize
  -> Int
  -> String
  -> Qualified Ident
  -> Qualified Ident
  -> Qualified Ident
  -> { args :: Array ExprType, ret :: ExprType }
  -> { args :: Array ExprType, ret :: ExprType }
  -> { args :: Array ExprType, ret :: ExprType }
  -> CG ProgramResult
compileWorkgroupIterativeProgram cfg wgSpec wg wgTotal wgAttr qLoad qStep qStore loadRaw stepRaw storeRaw = do
  { hasParams, loadBindings, stepBindings, storeBindings, wgInfoTy } <- case loadRaw.args of
    [ paramsTy, arrTy, infoTy ] | Array inItemTy <- stripTypeWrappers arrTy -> do
      _ <- registerNamedRecordCG cfg.paramsName paramsTy
      _ <- registerNamedRecordCG cfg.itemName inItemTy
      infoW <- registerNamedRecordCG "WorkgroupInfo" infoTy
      _ <- registerNamedRecordCG "WorkgroupShared" loadRaw.ret
      pure
        { hasParams: true
        , loadBindings: [ Tuple 1 "buf_in" ]
        , stepBindings: [ Tuple 2 "wg_shared" ]
        , storeBindings: [ Tuple 1 "wg_shared" ]
        , wgInfoTy: infoW
        }
    [ arrTy, infoTy ] | Array inItemTy <- stripTypeWrappers arrTy -> do
      _ <- registerNamedRecordCG cfg.itemName inItemTy
      infoW <- registerNamedRecordCG "WorkgroupInfo" infoTy
      _ <- registerNamedRecordCG "WorkgroupShared" loadRaw.ret
      pure
        { hasParams: false
        , loadBindings: [ Tuple 0 "buf_in" ]
        , stepBindings: [ Tuple 1 "wg_shared" ]
        , storeBindings: [ Tuple 0 "wg_shared" ]
        , wgInfoTy: infoW
        }
    _ ->
      failCG ("Workgroup load function '" <> wgSpec.loadFn <> "' must have signature `(Params ->) Array InItem -> WorkgroupInfo -> Shared`.")

  -- Sanity check step and store arities
  when (Array.length stepRaw.args /= (if hasParams then 4 else 3)) $
    failCG ("Workgroup step function '" <> wgSpec.stepFn <> "' must have signature `(Params ->) Int -> Array Shared -> WorkgroupInfo -> Shared`.")
  when (Array.length storeRaw.args /= (if hasParams then 3 else 2)) $
    failCG ("Workgroup store function '" <> wgSpec.storeFn <> "' must have signature `(Params ->) Array Shared -> WorkgroupInfo -> OutItem`.")

  loadSig <- ensureFunctionSpec qLoad loadBindings
  stepSig <- ensureFunctionSpec qStep stepBindings
  storeSig <- ensureFunctionSpec qStore storeBindings

  let
    mbParamsTy = if hasParams then Array.head loadSig.params else Nothing
    inItemTy = case (if hasParams then Array.index loadSig.params 1 else Array.head loadSig.params) of
      Just (TArray el Nothing) -> el
      _ -> loadSig.ret
    sharedTy = loadSig.ret
    outItemTy = storeSig.ret
  when (stepSig.ret /= sharedTy) $
    failCG ("Workgroup step function '" <> wgSpec.stepFn <> "' return type must match shared type of '" <> wgSpec.loadFn <> "'.")

  -- Construct `WorkgroupInfo(...)` respecting exact field order registered from TAST
  regFinal <- gets _.registry
  wgInfoStructName <- case wgInfoTy of
    TStruct n -> pure n
    _ -> failCG "WorkgroupInfo parameter must be a PureScript record type."
  wgInfoFields <- case lookupStruct wgInfoStructName regFinal of
    Just { kind: RecordStruct fs } -> pure fs
    _ -> failCG ("Expected record struct for WorkgroupInfo: " <> wgInfoStructName)
  let
    wgFieldExpr f = case f.psName of
      "globalId" -> ECall "vec3<i32>" [ EVar "gid" ]
      "localId" -> ECall "vec3<i32>" [ EVar "lid" ]
      "localIndex" -> ECall "i32" [ EVar "lidx" ]
      "workgroupId" -> ECall "vec3<i32>" [ EVar "wgid" ]
      "numWorkgroups" -> ECall "vec3<i32>" [ EVar "nwgs" ]
      _ -> zeroExprForType f.ty
    wgInfoInit = SLet "wg_info" (Just wgInfoTy) (ECall wgInfoStructName (map wgFieldExpr wgInfoFields))

    roundsLimitExpr = case cfg.workgroupRounds of
      Just n -> ELitI32 n
      Nothing ->
        if hasParams then EField (EVar "u_params") "rounds"
        else ELitI32 0

    loadCall =
      if hasParams then ECall loadSig.wgslName [ EVar "u_params", EVar "wg_info" ]
      else ECall loadSig.wgslName [ EVar "wg_info" ]
    stepCall =
      if hasParams then ECall stepSig.wgslName [ EVar "u_params", EVar "_round", EVar "wg_info" ]
      else ECall stepSig.wgslName [ EVar "_round", EVar "wg_info" ]
    storeCall =
      if hasParams then ECall storeSig.wgslName [ EVar "u_params", EVar "wg_info" ]
      else ECall storeSig.wgslName [ EVar "wg_info" ]

    barrierStmt = SExpr (ECall "workgroupBarrier" [])
    roundLoop =
      [ SVar "_round" (Just TI32) (Just (ELitI32 0))
      , SLoop
          [ SIf (EBinOp ">=" (EVar "_round") roundsLimitExpr) [ SBreak ] []
          , SLet "_next_sh" (Just sharedTy) stepCall
          , barrierStmt
          , SAssign (EIndex (EVar "wg_shared") (EVar "lidx")) (EVar "_next_sh")
          , barrierStmt
          , SAssign (EVar "_round") (EBinOp "+" (EVar "_round") (ELitI32 1))
          ]
      ]
    storeGuard =
      SIf
        (EBinOp "<" (EField (EVar "gid") "x") (ECall "arrayLength" [ ERef (EVar "buf_out") ]))
        [ SAssign (EIndex (EVar "buf_out") (EField (EVar "gid") "x")) storeCall ]
        []

    entryFn :: WgslFn
    entryFn =
      { attrs: [ wgAttr ]
      , name: "main"
      , params:
          [ { name: "gid", ty: TStruct "vec3<u32>", builtin: Just "global_invocation_id" }
          , { name: "lid", ty: TStruct "vec3<u32>", builtin: Just "local_invocation_id" }
          , { name: "lidx", ty: TU32, builtin: Just "local_invocation_index" }
          , { name: "wgid", ty: TStruct "vec3<u32>", builtin: Just "workgroup_id" }
          , { name: "nwgs", ty: TStruct "vec3<u32>", builtin: Just "num_workgroups" }
          ]
      , ret: TVoid
      , retAttr: Nothing
      , body:
          [ wgInfoInit
          , SAssign (EIndex (EVar "wg_shared") (EVar "lidx")) loadCall
          , barrierStmt
          ]
            <> roundLoop
            <> [ storeGuard ]
      }

    uniformNames = case mbParamsTy of
      Just (TStruct n) -> Set.singleton n
      _ -> Set.empty
    bindings =
      (case mbParamsTy of
        Just pTy ->
          [ { group: 0, binding: 0, addrSpace: Uniform, name: "u_params", ty: pTy }
          , { group: 0, binding: 1, addrSpace: StorageRead, name: "buf_in", ty: TArray inItemTy Nothing }
          , { group: 0, binding: 2, addrSpace: StorageReadWrite, name: "buf_out", ty: TArray outItemTy Nothing }
          ]
        Nothing ->
          [ { group: 0, binding: 0, addrSpace: StorageRead, name: "buf_in", ty: TArray inItemTy Nothing }
          , { group: 0, binding: 1, addrSpace: StorageReadWrite, name: "buf_out", ty: TArray outItemTy Nothing }
          ]
      )
        <> [ { group: 0, binding: 0, addrSpace: Workgroup, name: "wg_shared", ty: TArray sharedTy (Just wgTotal) } ]

    pingPong = inItemTy == outItemTy
    shaderMeta = Just $ ComputeShaderMeta
      { paramsStruct: mbParamsTy >>= structNameOf
      , inItemStruct: structNameOf inItemTy
      , itemStruct: structNameOf outItemTy
      , workgroup: wg
      , dimensions: 1
      , gridBinding: Nothing
      , textureBinding: Nothing
      , storageTextureBinding: Nothing
      , storageTextureFormat: Nothing
      , pingPong
      , mode: if pingPong then "workgroup-ping-pong" else "workgroup-map"
      }
  pure { extraStructs: [], bindings, entrypoints: [ entryFn ], uniformStructs: uniformNames, shaderMeta }

-- | Compile a multi-storage tiled `var<workgroup>` + `workgroupBarrier()` accumulation kernel
-- | (e.g. 2D Tiled Matrix Multiplication `C[M x N] = A[M x K] * B[K x N] + bias`):
-- |   load  :: (Params ->)? B_0 -> ... -> B_{m-1} -> Int -> WorkgroupInfo -> Shared
-- |   step  :: (Params ->)? Int -> Array Shared -> Acc -> WorkgroupInfo -> Acc
-- |   store :: (Params ->)? (B_0 -> ... -> B_{m-1} ->)? Acc -> WorkgroupInfo -> Out
compileWorkgroupTiledProgram
  :: CompileConfig
  -> WorkgroupKernelSpec
  -> WorkgroupSize
  -> Int
  -> String
  -> Qualified Ident
  -> Qualified Ident
  -> Qualified Ident
  -> { args :: Array ExprType, ret :: ExprType }
  -> { args :: Array ExprType, ret :: ExprType }
  -> { args :: Array ExprType, ret :: ExprType }
  -> CG ProgramResult
compileWorkgroupTiledProgram cfg wgSpec wg wgTotal wgAttr qLoad qStep qStore loadRaw stepRaw storeRaw = do
  let
    loadN = Array.length loadRaw.args
    prefix = Array.take (loadN - 2) loadRaw.args
    infoExprTy = fromMaybe Unit (Array.index loadRaw.args (loadN - 1))
  { hasParams, bufExprTys, loadBindings } <- case Array.uncons prefix of
    Nothing -> failCG ("Tiled workgroup load '" <> wgSpec.loadFn <> "' requires at least one storage buffer argument.")
    Just { head: firstArg, tail: restPrefix } -> do
      let
        hasP = not (isStorageBufExprType firstArg)
        bufs = if hasP then restPrefix else prefix
        startIdx = if hasP then 1 else 0
      when (Array.null bufs || not (Array.all isStorageBufExprType bufs)) $
        failCG ("Tiled workgroup load '" <> wgSpec.loadFn <> "' must have signature `(Params ->)? Buffer... -> Int -> WorkgroupInfo -> Shared`.")
      when hasP $ void (registerNamedRecordCG cfg.paramsName firstArg)
      pure { hasParams: hasP, bufExprTys: bufs, loadBindings: assignStorageParamNames startIdx bufs }

  wgInfoTy <- registerNamedRecordCG "WorkgroupInfo" infoExprTy
  _ <- registerNamedRecordCG "WorkgroupShared" loadRaw.ret
  _ <- registerNamedRecordCG cfg.itemName storeRaw.ret

  let
    stepSharedIdx = if hasParams then 2 else 1
    expectedStepArity = if hasParams then 5 else 4
    storeN = Array.length storeRaw.args
    bufCount = Array.length bufExprTys
    storeHasBufs = storeN == (if hasParams then 1 else 0) + bufCount + 2
    storeBindings =
      if storeHasBufs then assignStorageParamNames (if hasParams then 1 else 0) bufExprTys
      else []
  when (Array.length stepRaw.args /= expectedStepArity) $
    failCG ("Tiled workgroup step '" <> wgSpec.stepFn <> "' must have signature `(Params ->)? Int -> Array Shared -> Acc -> WorkgroupInfo -> Acc`.")
  when (not storeHasBufs && storeN /= (if hasParams then 3 else 2)) $
    failCG ("Tiled workgroup store '" <> wgSpec.storeFn <> "' must have signature `(Params ->)? (Buffer... ->)? Acc -> WorkgroupInfo -> Out`.")

  loadSig <- ensureFunctionSpec qLoad loadBindings
  stepSig <- ensureFunctionSpec qStep [ Tuple stepSharedIdx "wg_shared" ]
  storeSig <- ensureFunctionSpec qStore storeBindings

  let
    mbParamsTy = if hasParams then Array.head loadSig.params else Nothing
    bufWgslTys = Array.slice (if hasParams then 1 else 0) ((if hasParams then 1 else 0) + bufCount) loadSig.params
    sharedTy = loadSig.ret
    accTy = stepSig.ret
    outItemTy = storeSig.ret
    is2D = wg.y > 1

  regFinal <- gets _.registry
  wgInfoStructName <- case wgInfoTy of
    TStruct n -> pure n
    _ -> failCG "WorkgroupInfo parameter must be a PureScript record type."
  wgInfoFields <- case lookupStruct wgInfoStructName regFinal of
    Just { kind: RecordStruct fs } -> pure fs
    _ -> failCG ("Expected record struct for WorkgroupInfo: " <> wgInfoStructName)
  let
    wgFieldExpr f = case f.psName of
      "globalId" -> ECall "vec3<i32>" [ EVar "gid" ]
      "localId" -> ECall "vec3<i32>" [ EVar "lid" ]
      "localIndex" -> ECall "i32" [ EVar "lidx" ]
      "workgroupId" -> ECall "vec3<i32>" [ EVar "wgid" ]
      "numWorkgroups" -> ECall "vec3<i32>" [ EVar "nwgs" ]
      _ -> zeroExprForType f.ty
    wgInfoInit = SLet "wg_info" (Just wgInfoTy) (ECall wgInfoStructName (map wgFieldExpr wgInfoFields))

    roundsLimitExpr = case cfg.workgroupRounds of
      Just n -> ELitI32 n
      Nothing ->
        if hasParams then EField (EVar "u_params") "rounds"
        else ELitI32 0

    loadCall =
      if hasParams then ECall loadSig.wgslName [ EVar "u_params", EVar "_tile", EVar "wg_info" ]
      else ECall loadSig.wgslName [ EVar "_tile", EVar "wg_info" ]
    stepCall =
      if hasParams then ECall stepSig.wgslName [ EVar "u_params", EVar "_tile", EVar "_acc", EVar "wg_info" ]
      else ECall stepSig.wgslName [ EVar "_tile", EVar "_acc", EVar "wg_info" ]
    storeCall =
      if hasParams then ECall storeSig.wgslName [ EVar "u_params", EVar "_acc", EVar "wg_info" ]
      else ECall storeSig.wgslName [ EVar "_acc", EVar "wg_info" ]

    barrierStmt = SExpr (ECall "workgroupBarrier" [])
    tileLoop =
      [ SVar "_acc" (Just accTy) (Just (zeroExprForType accTy))
      , SVar "_tile" (Just TI32) (Just (ELitI32 0))
      , SLoop
          [ SIf (EBinOp ">=" (EVar "_tile") roundsLimitExpr) [ SBreak ] []
          , SAssign (EIndex (EVar "wg_shared") (EVar "lidx")) loadCall
          , barrierStmt
          , SAssign (EVar "_acc") stepCall
          , barrierStmt
          , SAssign (EVar "_tile") (EBinOp "+" (EVar "_tile") (ELitI32 1))
          ]
      ]
    storeGuard =
      if is2D then
        SIf
          (EBinOp "&&"
            (EBinOp "<" (EField (EVar "gid") "x") (EField (EVar "u_grid") "x"))
            (EBinOp "<" (EField (EVar "gid") "y") (EField (EVar "u_grid") "y"))
          )
          [ SLet "_out_idx" (Just TU32)
              (EBinOp "+" (EBinOp "*" (EField (EVar "gid") "y") (EField (EVar "u_grid") "x")) (EField (EVar "gid") "x"))
          , SIf
              (EBinOp "<" (EVar "_out_idx") (ECall "arrayLength" [ ERef (EVar "buf_out") ]))
              [ SAssign (EIndex (EVar "buf_out") (EVar "_out_idx")) storeCall ]
              []
          ]
          []
      else
        SIf
          (EBinOp "<" (EField (EVar "gid") "x") (ECall "arrayLength" [ ERef (EVar "buf_out") ]))
          [ SAssign (EIndex (EVar "buf_out") (EField (EVar "gid") "x")) storeCall ]
          []

    entryFn :: WgslFn
    entryFn =
      { attrs: [ wgAttr ]
      , name: "main"
      , params:
          [ { name: "gid", ty: TStruct "vec3<u32>", builtin: Just "global_invocation_id" }
          , { name: "lid", ty: TStruct "vec3<u32>", builtin: Just "local_invocation_id" }
          , { name: "lidx", ty: TU32, builtin: Just "local_invocation_index" }
          , { name: "wgid", ty: TStruct "vec3<u32>", builtin: Just "workgroup_id" }
          , { name: "nwgs", ty: TStruct "vec3<u32>", builtin: Just "num_workgroups" }
          ]
      , ret: TVoid
      , retAttr: Nothing
      , body: [ wgInfoInit ] <> tileLoop <> [ storeGuard ]
      }

    uniformNames = case mbParamsTy of
      Just (TStruct n) -> Set.singleton n
      _ -> Set.empty
    uBinds = case mbParamsTy of
      Just pTy -> [ { group: 0, binding: 0, addrSpace: Uniform, name: "u_params", ty: pTy } ]
      Nothing -> []
    sBinds = assignStorageWgslBindings (Array.length uBinds) bufWgslTys
    outBindIdx = Array.length uBinds + Array.length sBinds
    outBind = [ { group: 0, binding: outBindIdx, addrSpace: StorageReadWrite, name: "buf_out", ty: TArray outItemTy Nothing } ]
    gridBindIdx = outBindIdx + 1
    gridBind =
      if is2D then [ { group: 0, binding: gridBindIdx, addrSpace: Uniform, name: "u_grid", ty: TStruct "vec4<u32>" } ]
      else []
    wgBind = [ { group: 0, binding: 0, addrSpace: Workgroup, name: "wg_shared", ty: TArray sharedTy (Just wgTotal) } ]
    bindings = uBinds <> sBinds <> outBind <> gridBind <> wgBind
    shaderMeta = Just $ ComputeShaderMeta
      { paramsStruct: mbParamsTy >>= structNameOf
      , inItemStruct: Nothing
      , itemStruct: structNameOf outItemTy
      , workgroup: wg
      , dimensions: if is2D then 2 else 1
      , gridBinding: if is2D then Just gridBindIdx else Nothing
      , textureBinding: Nothing
      , storageTextureBinding: Nothing
      , storageTextureFormat: Nothing
      , pingPong: false
      , mode: if is2D then "workgroup-tiled-2d" else "workgroup-tiled"
      }
  pure { extraStructs: [], bindings, entrypoints: [ entryFn ], uniformStructs: uniformNames, shaderMeta }

buildComputeEntrypoint :: CompileConfig -> FnSig -> Boolean -> CG ProgramResult
buildComputeEntrypoint cfg sig isVoidReturn =
  let
    wg1D = cfg.workgroupSize
    wg2D = if cfg.explicitWorkgroupSize then cfg.workgroupSize else { x: 8, y: 8, z: 1 }
    wg3D = if cfg.explicitWorkgroupSize then cfg.workgroupSize else { x: 4, y: 4, z: 4 }
    wgAttr = formatWorkgroupAttr wg1D
    wgAttr2D = formatWorkgroupAttr wg2D
    wgAttr3D = formatWorkgroupAttr wg3D
    gidParam = { name: "gid", ty: TStruct "vec3<u32>", builtin: Just "global_invocation_id" }
    guardStmt = SIf
      (EBinOp ">=" (EField (EVar "gid") "x") (ECall "arrayLength" [ ERef (EVar "buf_items") ]))
      [ SReturn Nothing ]
      []
    idxStmt = SLet "idx" (Just TU32) (EField (EVar "gid") "x")
    guardStmt2D = SIf
      (EBinOp "||"
        (EBinOp ">=" (EField (EVar "gid") "x") (EField (EVar "u_grid") "x"))
        (EBinOp ">=" (EField (EVar "gid") "y") (EField (EVar "u_grid") "y"))
      )
      [ SReturn Nothing ]
      []
    idxStmt2D = SLet "idx" (Just TU32)
      (EBinOp "+" (EBinOp "*" (EField (EVar "gid") "y") (EField (EVar "u_grid") "x")) (EField (EVar "gid") "x"))
    coord2DExpr = ECall "vec2<i32>"
      [ ECall "i32" [ EField (EVar "gid") "x" ]
      , ECall "i32" [ EField (EVar "gid") "y" ]
      ]
    dims2DExpr = ECall "vec2<i32>"
      [ ECall "i32" [ EField (EVar "u_grid") "x" ]
      , ECall "i32" [ EField (EVar "u_grid") "y" ]
      ]
    guardStmt3D = SIf
      (EBinOp "||"
        (EBinOp "||"
          (EBinOp ">=" (EField (EVar "gid") "x") (EField (EVar "u_grid") "x"))
          (EBinOp ">=" (EField (EVar "gid") "y") (EField (EVar "u_grid") "y"))
        )
        (EBinOp ">=" (EField (EVar "gid") "z") (EField (EVar "u_grid") "z"))
      )
      [ SReturn Nothing ]
      []
    idxStmt3D = SLet "idx" (Just TU32)
      (EBinOp "+"
        (EBinOp "*"
          (EBinOp "+" (EBinOp "*" (EField (EVar "gid") "z") (EField (EVar "u_grid") "y")) (EField (EVar "gid") "y"))
          (EField (EVar "u_grid") "x")
        )
        (EField (EVar "gid") "x")
      )
    coord3DExpr = ECall "vec3<i32>"
      [ ECall "i32" [ EField (EVar "gid") "x" ]
      , ECall "i32" [ EField (EVar "gid") "y" ]
      , ECall "i32" [ EField (EVar "gid") "z" ]
      ]
    dims3DExpr = ECall "vec3<i32>"
      [ ECall "i32" [ EField (EVar "u_grid") "x" ]
      , ECall "i32" [ EField (EVar "u_grid") "y" ]
      , ECall "i32" [ EField (EVar "u_grid") "z" ]
      ]
  in
    case sig.params of
      [ paramsTy, itemTy ] | itemTy == sig.ret -> do
        let
          uniformNames = case paramsTy of
            TStruct n -> Set.singleton n
            _ -> Set.empty
          bindings =
            [ { group: 0, binding: 0, addrSpace: Uniform, name: "u_params", ty: paramsTy }
            , { group: 0, binding: 1, addrSpace: StorageReadWrite, name: "buf_items", ty: TArray itemTy Nothing }
            ]
          entryFn =
            { attrs: [ wgAttr ]
            , name: "main"
            , params: [ gidParam ]
            , ret: TVoid
            , retAttr: Nothing
            , body:
                [ guardStmt
                , idxStmt
                , SAssign
                    (EIndex (EVar "buf_items") (EVar "idx"))
                    (ECall sig.wgslName [ EVar "u_params", EIndex (EVar "buf_items") (EVar "idx") ])
                ]
            }
          shaderMeta = Just $ ComputeShaderMeta
            { paramsStruct: structNameOf paramsTy
            , inItemStruct: Nothing
            , itemStruct: structNameOf itemTy
            , workgroup: wg1D
            , dimensions: 1
            , gridBinding: Nothing
            , textureBinding: Nothing
            , storageTextureBinding: Nothing
            , storageTextureFormat: Nothing
            , pingPong: false
            , mode: "in-place"
            }
        pure { extraStructs: [], bindings, entrypoints: [ entryFn ], uniformStructs: uniformNames, shaderMeta }

      [ paramsTy, TI32, itemTy ] | itemTy == sig.ret -> do
        let
          uniformNames = case paramsTy of
            TStruct n -> Set.singleton n
            _ -> Set.empty
          bindings =
            [ { group: 0, binding: 0, addrSpace: Uniform, name: "u_params", ty: paramsTy }
            , { group: 0, binding: 1, addrSpace: StorageReadWrite, name: "buf_items", ty: TArray itemTy Nothing }
            ]
          entryFn =
            { attrs: [ wgAttr ]
            , name: "main"
            , params: [ gidParam ]
            , ret: TVoid
            , retAttr: Nothing
            , body:
                [ guardStmt
                , idxStmt
                , SAssign
                    (EIndex (EVar "buf_items") (EVar "idx"))
                    (ECall sig.wgslName [ EVar "u_params", ECall "i32" [ EVar "idx" ], EIndex (EVar "buf_items") (EVar "idx") ])
                ]
            }
          shaderMeta = Just $ ComputeShaderMeta
            { paramsStruct: structNameOf paramsTy
            , inItemStruct: Nothing
            , itemStruct: structNameOf itemTy
            , workgroup: wg1D
            , dimensions: 1
            , gridBinding: Nothing
            , textureBinding: Nothing
            , storageTextureBinding: Nothing
            , storageTextureFormat: Nothing
            , pingPong: false
            , mode: "in-place"
            }
        pure { extraStructs: [], bindings, entrypoints: [ entryFn ], uniformStructs: uniformNames, shaderMeta }

      [ itemTy ] | itemTy == sig.ret -> do
        let
          bindings =
            [ { group: 0, binding: 0, addrSpace: StorageReadWrite, name: "buf_items", ty: TArray itemTy Nothing }
            ]
          entryFn =
            { attrs: [ wgAttr ]
            , name: "main"
            , params: [ gidParam ]
            , ret: TVoid
            , retAttr: Nothing
            , body:
                [ guardStmt
                , idxStmt
                , SAssign
                    (EIndex (EVar "buf_items") (EVar "idx"))
                    (ECall sig.wgslName [ EIndex (EVar "buf_items") (EVar "idx") ])
                ]
            }
          shaderMeta = Just $ ComputeShaderMeta
            { paramsStruct: Nothing
            , inItemStruct: Nothing
            , itemStruct: structNameOf itemTy
            , workgroup: wg1D
            , dimensions: 1
            , gridBinding: Nothing
            , textureBinding: Nothing
            , storageTextureBinding: Nothing
            , storageTextureFormat: Nothing
            , pingPong: false
            , mode: "in-place"
            }
        pure { extraStructs: [], bindings, entrypoints: [ entryFn ], uniformStructs: Set.empty, shaderMeta }

      [ paramsTy, TArray inItemTy Nothing, TI32 ] -> do
        let
          outItemTy = sig.ret
          pingPong = inItemTy == outItemTy
          uniformNames = case paramsTy of
            TStruct n -> Set.singleton n
            _ -> Set.empty
          bindings =
            [ { group: 0, binding: 0, addrSpace: Uniform, name: "u_params", ty: paramsTy }
            , { group: 0, binding: 1, addrSpace: StorageRead, name: "buf_in", ty: TArray inItemTy Nothing }
            , { group: 0, binding: 2, addrSpace: StorageReadWrite, name: "buf_out", ty: TArray outItemTy Nothing }
            ]
          outGuardStmt = SIf
            (EBinOp ">=" (EField (EVar "gid") "x") (ECall "arrayLength" [ ERef (EVar "buf_out") ]))
            [ SReturn Nothing ]
            []
          entryFn =
            { attrs: [ wgAttr ]
            , name: "main"
            , params: [ gidParam ]
            , ret: TVoid
            , retAttr: Nothing
            , body:
                [ outGuardStmt
                , idxStmt
                , SAssign
                    (EIndex (EVar "buf_out") (EVar "idx"))
                    (ECall sig.wgslName [ EVar "u_params", ECall "i32" [ EVar "idx" ] ])
                ]
            }
          shaderMeta = Just $ ComputeShaderMeta
            { paramsStruct: structNameOf paramsTy
            , inItemStruct: structNameOf inItemTy
            , itemStruct: structNameOf outItemTy
            , workgroup: wg1D
            , dimensions: 1
            , gridBinding: Nothing
            , textureBinding: Nothing
            , storageTextureBinding: Nothing
            , storageTextureFormat: Nothing
            , pingPong
            , mode: if pingPong then "ping-pong" else "map"
            }
        pure { extraStructs: [], bindings, entrypoints: [ entryFn ], uniformStructs: uniformNames, shaderMeta }

      [ TArray inItemTy Nothing, TI32 ] -> do
        let
          outItemTy = sig.ret
          pingPong = inItemTy == outItemTy
          bindings =
            [ { group: 0, binding: 0, addrSpace: StorageRead, name: "buf_in", ty: TArray inItemTy Nothing }
            , { group: 0, binding: 1, addrSpace: StorageReadWrite, name: "buf_out", ty: TArray outItemTy Nothing }
            ]
          outGuardStmt = SIf
            (EBinOp ">=" (EField (EVar "gid") "x") (ECall "arrayLength" [ ERef (EVar "buf_out") ]))
            [ SReturn Nothing ]
            []
          entryFn =
            { attrs: [ wgAttr ]
            , name: "main"
            , params: [ gidParam ]
            , ret: TVoid
            , retAttr: Nothing
            , body:
                [ outGuardStmt
                , idxStmt
                , SAssign
                    (EIndex (EVar "buf_out") (EVar "idx"))
                    (ECall sig.wgslName [ ECall "i32" [ EVar "idx" ] ])
                ]
            }
          shaderMeta = Just $ ComputeShaderMeta
            { paramsStruct: Nothing
            , inItemStruct: structNameOf inItemTy
            , itemStruct: structNameOf outItemTy
            , workgroup: wg1D
            , dimensions: 1
            , gridBinding: Nothing
            , textureBinding: Nothing
            , storageTextureBinding: Nothing
            , storageTextureFormat: Nothing
            , pingPong
            , mode: if pingPong then "ping-pong" else "map"
            }
        pure { extraStructs: [], bindings, entrypoints: [ entryFn ], uniformStructs: Set.empty, shaderMeta }

      [ paramsTy, TArray inItemTy Nothing, TVec2i, TVec2i ] -> do
        let
          outItemTy = sig.ret
          pingPong = inItemTy == outItemTy
          uniformNames = case paramsTy of
            TStruct n -> Set.singleton n
            _ -> Set.empty
          bindings =
            [ { group: 0, binding: 0, addrSpace: Uniform, name: "u_params", ty: paramsTy }
            , { group: 0, binding: 1, addrSpace: StorageRead, name: "buf_in", ty: TArray inItemTy Nothing }
            , { group: 0, binding: 2, addrSpace: StorageReadWrite, name: "buf_out", ty: TArray outItemTy Nothing }
            , { group: 0, binding: 3, addrSpace: Uniform, name: "u_grid", ty: TStruct "vec4<u32>" }
            ]
          entryFn =
            { attrs: [ wgAttr2D ]
            , name: "main"
            , params: [ gidParam ]
            , ret: TVoid
            , retAttr: Nothing
            , body:
                [ guardStmt2D
                , idxStmt2D
                , SAssign
                    (EIndex (EVar "buf_out") (EVar "idx"))
                    (ECall sig.wgslName [ EVar "u_params", coord2DExpr, dims2DExpr ])
                ]
            }
          shaderMeta = Just $ ComputeShaderMeta
            { paramsStruct: structNameOf paramsTy
            , inItemStruct: structNameOf inItemTy
            , itemStruct: structNameOf outItemTy
            , workgroup: wg2D
            , dimensions: 2
            , gridBinding: Just 3
            , textureBinding: Nothing
            , storageTextureBinding: Nothing
            , storageTextureFormat: Nothing
            , pingPong
            , mode: if pingPong then "ping-pong-2d" else "map-2d"
            }
        pure { extraStructs: [], bindings, entrypoints: [ entryFn ], uniformStructs: uniformNames, shaderMeta }

      [ TArray inItemTy Nothing, TVec2i, TVec2i ] -> do
        let
          outItemTy = sig.ret
          pingPong = inItemTy == outItemTy
          bindings =
            [ { group: 0, binding: 0, addrSpace: StorageRead, name: "buf_in", ty: TArray inItemTy Nothing }
            , { group: 0, binding: 1, addrSpace: StorageReadWrite, name: "buf_out", ty: TArray outItemTy Nothing }
            , { group: 0, binding: 2, addrSpace: Uniform, name: "u_grid", ty: TStruct "vec4<u32>" }
            ]
          entryFn =
            { attrs: [ wgAttr2D ]
            , name: "main"
            , params: [ gidParam ]
            , ret: TVoid
            , retAttr: Nothing
            , body:
                [ guardStmt2D
                , idxStmt2D
                , SAssign
                    (EIndex (EVar "buf_out") (EVar "idx"))
                    (ECall sig.wgslName [ coord2DExpr, dims2DExpr ])
                ]
            }
          shaderMeta = Just $ ComputeShaderMeta
            { paramsStruct: Nothing
            , inItemStruct: structNameOf inItemTy
            , itemStruct: structNameOf outItemTy
            , workgroup: wg2D
            , dimensions: 2
            , gridBinding: Just 2
            , textureBinding: Nothing
            , storageTextureBinding: Nothing
            , storageTextureFormat: Nothing
            , pingPong
            , mode: if pingPong then "ping-pong-2d" else "map-2d"
            }
        pure { extraStructs: [], bindings, entrypoints: [ entryFn ], uniformStructs: Set.empty, shaderMeta }

      [ paramsTy, TTexture2D, TVec2i, TVec2i ] | sig.ret == TVec4 -> do
        let
          uniformNames = case paramsTy of
            TStruct n -> Set.singleton n
            _ -> Set.empty
          bindings =
            [ { group: 0, binding: 0, addrSpace: Uniform, name: "u_params", ty: paramsTy }
            , { group: 0, binding: 1, addrSpace: Handle, name: "tex_0", ty: TTexture2D }
            , { group: 0, binding: 2, addrSpace: Handle, name: "tex_out", ty: TStorageTexture2D }
            ]
          dimsDecl = SLet "dims" (Just TVec2i) (ECall "vec2<i32>" [ ECall "textureDimensions" [ EVar "tex_0" ] ])
          imgGuard = SIf
            (EBinOp "||"
              (EBinOp ">=" (ECall "i32" [ EField (EVar "gid") "x" ]) (EField (EVar "dims") "x"))
              (EBinOp ">=" (ECall "i32" [ EField (EVar "gid") "y" ]) (EField (EVar "dims") "y"))
            )
            [ SReturn Nothing ]
            []
          coordDecl = SLet "coord" (Just TVec2i) coord2DExpr
          zero4 = ECall "vec4<f32>" [ ELitF32 0.0, ELitF32 0.0, ELitF32 0.0, ELitF32 0.0 ]
          one4 = ECall "vec4<f32>" [ ELitF32 1.0, ELitF32 1.0, ELitF32 1.0, ELitF32 1.0 ]
          colorDecl = SLet "color" (Just TVec4)
            (ECall "clamp" [ ECall sig.wgslName [ EVar "u_params", EVar "coord", EVar "dims" ], zero4, one4 ])
          storeStmt = SExpr (ECall "textureStore" [ EVar "tex_out", EVar "coord", EVar "color" ])
          entryFn =
            { attrs: [ wgAttr2D ]
            , name: "main"
            , params: [ gidParam ]
            , ret: TVoid
            , retAttr: Nothing
            , body: [ dimsDecl, imgGuard, coordDecl, colorDecl, storeStmt ]
            }
          shaderMeta = Just $ ComputeShaderMeta
            { paramsStruct: structNameOf paramsTy
            , inItemStruct: Nothing
            , itemStruct: Nothing
            , workgroup: wg2D
            , dimensions: 2
            , gridBinding: Nothing
            , textureBinding: Just 1
            , storageTextureBinding: Just 2
            , storageTextureFormat: Just "rgba8unorm"
            , pingPong: false
            , mode: "storage-image-2d"
            }
        pure { extraStructs: [], bindings, entrypoints: [ entryFn ], uniformStructs: uniformNames, shaderMeta }

      [ TTexture2D, TVec2i, TVec2i ] | sig.ret == TVec4 -> do
        let
          bindings =
            [ { group: 0, binding: 0, addrSpace: Handle, name: "tex_0", ty: TTexture2D }
            , { group: 0, binding: 1, addrSpace: Handle, name: "tex_out", ty: TStorageTexture2D }
            ]
          dimsDecl = SLet "dims" (Just TVec2i) (ECall "vec2<i32>" [ ECall "textureDimensions" [ EVar "tex_0" ] ])
          imgGuard = SIf
            (EBinOp "||"
              (EBinOp ">=" (ECall "i32" [ EField (EVar "gid") "x" ]) (EField (EVar "dims") "x"))
              (EBinOp ">=" (ECall "i32" [ EField (EVar "gid") "y" ]) (EField (EVar "dims") "y"))
            )
            [ SReturn Nothing ]
            []
          coordDecl = SLet "coord" (Just TVec2i) coord2DExpr
          zero4 = ECall "vec4<f32>" [ ELitF32 0.0, ELitF32 0.0, ELitF32 0.0, ELitF32 0.0 ]
          one4 = ECall "vec4<f32>" [ ELitF32 1.0, ELitF32 1.0, ELitF32 1.0, ELitF32 1.0 ]
          colorDecl = SLet "color" (Just TVec4)
            (ECall "clamp" [ ECall sig.wgslName [ EVar "coord", EVar "dims" ], zero4, one4 ])
          storeStmt = SExpr (ECall "textureStore" [ EVar "tex_out", EVar "coord", EVar "color" ])
          entryFn =
            { attrs: [ wgAttr2D ]
            , name: "main"
            , params: [ gidParam ]
            , ret: TVoid
            , retAttr: Nothing
            , body: [ dimsDecl, imgGuard, coordDecl, colorDecl, storeStmt ]
            }
          shaderMeta = Just $ ComputeShaderMeta
            { paramsStruct: Nothing
            , inItemStruct: Nothing
            , itemStruct: Nothing
            , workgroup: wg2D
            , dimensions: 2
            , gridBinding: Nothing
            , textureBinding: Just 0
            , storageTextureBinding: Just 1
            , storageTextureFormat: Just "rgba8unorm"
            , pingPong: false
            , mode: "storage-image-2d"
            }
        pure { extraStructs: [], bindings, entrypoints: [ entryFn ], uniformStructs: Set.empty, shaderMeta }

      [ paramsTy, TVec2i, TVec2i ] -> do
        let
          outItemTy = sig.ret
          uniformNames = case paramsTy of
            TStruct n -> Set.singleton n
            _ -> Set.empty
          bindings =
            [ { group: 0, binding: 0, addrSpace: Uniform, name: "u_params", ty: paramsTy }
            , { group: 0, binding: 1, addrSpace: StorageReadWrite, name: "buf_out", ty: TArray outItemTy Nothing }
            , { group: 0, binding: 2, addrSpace: Uniform, name: "u_grid", ty: TStruct "vec4<u32>" }
            ]
          entryFn =
            { attrs: [ wgAttr2D ]
            , name: "main"
            , params: [ gidParam ]
            , ret: TVoid
            , retAttr: Nothing
            , body:
                [ guardStmt2D
                , idxStmt2D
                , SAssign
                    (EIndex (EVar "buf_out") (EVar "idx"))
                    (ECall sig.wgslName [ EVar "u_params", coord2DExpr, dims2DExpr ])
                ]
            }
          shaderMeta = Just $ ComputeShaderMeta
            { paramsStruct: structNameOf paramsTy
            , inItemStruct: Nothing
            , itemStruct: structNameOf outItemTy
            , workgroup: wg2D
            , dimensions: 2
            , gridBinding: Just 2
            , textureBinding: Nothing
            , storageTextureBinding: Nothing
            , storageTextureFormat: Nothing
            , pingPong: false
            , mode: "generate-2d"
            }
        pure { extraStructs: [], bindings, entrypoints: [ entryFn ], uniformStructs: uniformNames, shaderMeta }

      [ TVec2i, TVec2i ] -> do
        let
          outItemTy = sig.ret
          bindings =
            [ { group: 0, binding: 0, addrSpace: StorageReadWrite, name: "buf_out", ty: TArray outItemTy Nothing }
            , { group: 0, binding: 1, addrSpace: Uniform, name: "u_grid", ty: TStruct "vec4<u32>" }
            ]
          entryFn =
            { attrs: [ wgAttr2D ]
            , name: "main"
            , params: [ gidParam ]
            , ret: TVoid
            , retAttr: Nothing
            , body:
                [ guardStmt2D
                , idxStmt2D
                , SAssign
                    (EIndex (EVar "buf_out") (EVar "idx"))
                    (ECall sig.wgslName [ coord2DExpr, dims2DExpr ])
                ]
            }
          shaderMeta = Just $ ComputeShaderMeta
            { paramsStruct: Nothing
            , inItemStruct: Nothing
            , itemStruct: structNameOf outItemTy
            , workgroup: wg2D
            , dimensions: 2
            , gridBinding: Just 1
            , textureBinding: Nothing
            , storageTextureBinding: Nothing
            , storageTextureFormat: Nothing
            , pingPong: false
            , mode: "generate-2d"
            }
        pure { extraStructs: [], bindings, entrypoints: [ entryFn ], uniformStructs: Set.empty, shaderMeta }

      [ paramsTy, TArray inItemTy Nothing, TVec3i, TVec3i ] -> do
        let
          outItemTy = sig.ret
          pingPong = inItemTy == outItemTy
          uniformNames = case paramsTy of
            TStruct n -> Set.singleton n
            _ -> Set.empty
          bindings =
            [ { group: 0, binding: 0, addrSpace: Uniform, name: "u_params", ty: paramsTy }
            , { group: 0, binding: 1, addrSpace: StorageRead, name: "buf_in", ty: TArray inItemTy Nothing }
            , { group: 0, binding: 2, addrSpace: StorageReadWrite, name: "buf_out", ty: TArray outItemTy Nothing }
            , { group: 0, binding: 3, addrSpace: Uniform, name: "u_grid", ty: TStruct "vec4<u32>" }
            ]
          entryFn =
            { attrs: [ wgAttr3D ]
            , name: "main"
            , params: [ gidParam ]
            , ret: TVoid
            , retAttr: Nothing
            , body:
                [ guardStmt3D
                , idxStmt3D
                , SAssign
                    (EIndex (EVar "buf_out") (EVar "idx"))
                    (ECall sig.wgslName [ EVar "u_params", coord3DExpr, dims3DExpr ])
                ]
            }
          shaderMeta = Just $ ComputeShaderMeta
            { paramsStruct: structNameOf paramsTy
            , inItemStruct: structNameOf inItemTy
            , itemStruct: structNameOf outItemTy
            , workgroup: wg3D
            , dimensions: 3
            , gridBinding: Just 3
            , textureBinding: Nothing
            , storageTextureBinding: Nothing
            , storageTextureFormat: Nothing
            , pingPong
            , mode: if pingPong then "ping-pong-3d" else "map-3d"
            }
        pure { extraStructs: [], bindings, entrypoints: [ entryFn ], uniformStructs: uniformNames, shaderMeta }

      [ TArray inItemTy Nothing, TVec3i, TVec3i ] -> do
        let
          outItemTy = sig.ret
          pingPong = inItemTy == outItemTy
          bindings =
            [ { group: 0, binding: 0, addrSpace: StorageRead, name: "buf_in", ty: TArray inItemTy Nothing }
            , { group: 0, binding: 1, addrSpace: StorageReadWrite, name: "buf_out", ty: TArray outItemTy Nothing }
            , { group: 0, binding: 2, addrSpace: Uniform, name: "u_grid", ty: TStruct "vec4<u32>" }
            ]
          entryFn =
            { attrs: [ wgAttr3D ]
            , name: "main"
            , params: [ gidParam ]
            , ret: TVoid
            , retAttr: Nothing
            , body:
                [ guardStmt3D
                , idxStmt3D
                , SAssign
                    (EIndex (EVar "buf_out") (EVar "idx"))
                    (ECall sig.wgslName [ coord3DExpr, dims3DExpr ])
                ]
            }
          shaderMeta = Just $ ComputeShaderMeta
            { paramsStruct: Nothing
            , inItemStruct: structNameOf inItemTy
            , itemStruct: structNameOf outItemTy
            , workgroup: wg3D
            , dimensions: 3
            , gridBinding: Just 2
            , textureBinding: Nothing
            , storageTextureBinding: Nothing
            , storageTextureFormat: Nothing
            , pingPong
            , mode: if pingPong then "ping-pong-3d" else "map-3d"
            }
        pure { extraStructs: [], bindings, entrypoints: [ entryFn ], uniformStructs: Set.empty, shaderMeta }

      [ paramsTy, TVec3i, TVec3i ] -> do
        let
          outItemTy = sig.ret
          uniformNames = case paramsTy of
            TStruct n -> Set.singleton n
            _ -> Set.empty
          bindings =
            [ { group: 0, binding: 0, addrSpace: Uniform, name: "u_params", ty: paramsTy }
            , { group: 0, binding: 1, addrSpace: StorageReadWrite, name: "buf_out", ty: TArray outItemTy Nothing }
            , { group: 0, binding: 2, addrSpace: Uniform, name: "u_grid", ty: TStruct "vec4<u32>" }
            ]
          entryFn =
            { attrs: [ wgAttr3D ]
            , name: "main"
            , params: [ gidParam ]
            , ret: TVoid
            , retAttr: Nothing
            , body:
                [ guardStmt3D
                , idxStmt3D
                , SAssign
                    (EIndex (EVar "buf_out") (EVar "idx"))
                    (ECall sig.wgslName [ EVar "u_params", coord3DExpr, dims3DExpr ])
                ]
            }
          shaderMeta = Just $ ComputeShaderMeta
            { paramsStruct: structNameOf paramsTy
            , inItemStruct: Nothing
            , itemStruct: structNameOf outItemTy
            , workgroup: wg3D
            , dimensions: 3
            , gridBinding: Just 2
            , textureBinding: Nothing
            , storageTextureBinding: Nothing
            , storageTextureFormat: Nothing
            , pingPong: false
            , mode: "generate-3d"
            }
        pure { extraStructs: [], bindings, entrypoints: [ entryFn ], uniformStructs: uniformNames, shaderMeta }

      [ TVec3i, TVec3i ] -> do
        let
          outItemTy = sig.ret
          bindings =
            [ { group: 0, binding: 0, addrSpace: StorageReadWrite, name: "buf_out", ty: TArray outItemTy Nothing }
            , { group: 0, binding: 1, addrSpace: Uniform, name: "u_grid", ty: TStruct "vec4<u32>" }
            ]
          entryFn =
            { attrs: [ wgAttr3D ]
            , name: "main"
            , params: [ gidParam ]
            , ret: TVoid
            , retAttr: Nothing
            , body:
                [ guardStmt3D
                , idxStmt3D
                , SAssign
                    (EIndex (EVar "buf_out") (EVar "idx"))
                    (ECall sig.wgslName [ coord3DExpr, dims3DExpr ])
                ]
            }
          shaderMeta = Just $ ComputeShaderMeta
            { paramsStruct: Nothing
            , inItemStruct: Nothing
            , itemStruct: structNameOf outItemTy
            , workgroup: wg3D
            , dimensions: 3
            , gridBinding: Just 1
            , textureBinding: Nothing
            , storageTextureBinding: Nothing
            , storageTextureFormat: Nothing
            , pingPong: false
            , mode: "generate-3d"
            }
        pure { extraStructs: [], bindings, entrypoints: [ entryFn ], uniformStructs: Set.empty, shaderMeta }

      _ ->
        -- General multi-storage / atomic compute kernel:
        --   (Params ->)? B_0 -> ... -> B_{m-1} -> Int -> Ret
        --   (Params ->)? B_0 -> ... -> B_{m-1} -> Vec2i -> Vec2i -> Ret
        let
          pn = Array.length sig.params
          is2D = pn >= 3
            && Array.index sig.params (pn - 1) == Just TVec2i
            && Array.index sig.params (pn - 2) == Just TVec2i
          is1D = pn >= 2
            && Array.index sig.params (pn - 1) == Just TI32
          tailLen = if is2D then 2 else if is1D then 1 else 0
          prefix = if tailLen > 0 then Array.take (pn - tailLen) sig.params else []
          mbMulti = case Array.uncons prefix of
            Nothing -> Nothing
            Just { head: firstP, tail: restP } ->
              let
                hasParams = not (isStorageBufWgslType firstP)
                bufParams = if hasParams then restP else prefix
              in
                if tailLen > 0 && not (Array.null bufParams) && Array.all isStorageBufWgslType bufParams then
                  Just { hasParams, paramsTy: firstP, bufParams, is2D }
                else
                  Nothing
        in
          case mbMulti of
            Just multi -> do
              let
                uniformNames =
                  if multi.hasParams then case multi.paramsTy of
                    TStruct n -> Set.singleton n
                    _ -> Set.empty
                  else Set.empty
                uBindings =
                  if multi.hasParams then
                    [ { group: 0, binding: 0, addrSpace: Uniform, name: "u_params", ty: multi.paramsTy } ]
                  else []
                bufStartBind = Array.length uBindings
                storageBinds = assignStorageWgslBindings bufStartBind multi.bufParams
                afterBufBind = bufStartBind + Array.length storageBinds
                outBinds =
                  if isVoidReturn then []
                  else [ { group: 0, binding: afterBufBind, addrSpace: StorageReadWrite, name: "buf_out", ty: TArray sig.ret Nothing } ]
                gridBindIdx = afterBufBind + Array.length outBinds
                gridBinds =
                  if multi.is2D then
                    [ { group: 0, binding: gridBindIdx, addrSpace: Uniform, name: "u_grid", ty: TStruct "vec4<u32>" } ]
                  else []
                bindings = uBindings <> storageBinds <> outBinds <> gridBinds
                callArgs =
                  (if multi.hasParams then [ EVar "u_params" ] else [])
                    <> (if multi.is2D then [ coord2DExpr, dims2DExpr ] else [ ECall "i32" [ EField (EVar "gid") "x" ] ])
                callExpr = ECall sig.wgslName callArgs
                outGuard1D = SIf
                  (EBinOp ">=" (EField (EVar "gid") "x") (ECall "arrayLength" [ ERef (EVar "buf_out") ]))
                  [ SReturn Nothing ]
                  []
                body =
                  if multi.is2D then
                    if isVoidReturn then
                      [ guardStmt2D, SAssign (EVar "_") callExpr ]
                    else
                      [ guardStmt2D, idxStmt2D, SAssign (EIndex (EVar "buf_out") (EVar "idx")) callExpr ]
                  else
                    if isVoidReturn then
                      [ SAssign (EVar "_") callExpr ]
                    else
                      [ outGuard1D, idxStmt, SAssign (EIndex (EVar "buf_out") (EVar "idx")) callExpr ]
                entryFn =
                  { attrs: [ if multi.is2D then wgAttr2D else wgAttr ]
                  , name: "main"
                  , params: [ gidParam ]
                  , ret: TVoid
                  , retAttr: Nothing
                  , body
                  }
                hasAtomics = Array.any isAtomicWgslType multi.bufParams
                modeStr =
                  (if hasAtomics then "atomic" else "multi-storage")
                    <> (if multi.is2D then "-2d" else "")
                    <> (if isVoidReturn then "-scatter" else "-map")
                shaderMeta = Just $ ComputeShaderMeta
                  { paramsStruct: if multi.hasParams then structNameOf multi.paramsTy else Nothing
                  , inItemStruct: Nothing
                  , itemStruct: if isVoidReturn then Nothing else structNameOf sig.ret
                  , workgroup: if multi.is2D then wg2D else wg1D
                  , dimensions: if multi.is2D then 2 else 1
                  , gridBinding: if multi.is2D then Just gridBindIdx else Nothing
                  , textureBinding: Nothing
                  , storageTextureBinding: Nothing
                  , storageTextureFormat: Nothing
                  , pingPong: false
                  , mode: modeStr
                  }
              pure { extraStructs: [], bindings, entrypoints: [ entryFn ], uniformStructs: uniformNames, shaderMeta }
            Nothing ->
              failCG
                ( "Kernel '" <> sig.wgslName
                    <> "' must have a supported compute signature (`Item -> Item`, `Params -> Item -> Item`, `Array In -> Int -> Out`, `(Params ->) (Buffer... ->) Int/Vec2i -> Ret`, or `Texture2D -> Vec2i -> Vec2i -> Vec4`)."
                )

-- | Emit a fullscreen triangle `@vertex` (`vs_main`) + `@fragment` (`fs_main`)
-- | graphics pipeline wrapping a pure PureScript pixel shader (`Params -> Vec2 -> Vec4`
-- | or `Vec2 -> Vec4`), where `uv` is in `[0, 1] x [0, 1]` top-left to bottom-right.
buildFragmentEntrypoints :: FnSig -> CG ProgramResult
buildFragmentEntrypoints sig =
  let
    vsOutStruct :: WgslStruct
    vsOutStruct =
      { name: "PurwgslVsOut"
      , doc: Just "Fullscreen triangle vertex-to-fragment interpolants"
      , fields:
          [ { name: "pos", ty: TVec4, align: Nothing, size: Nothing, ioAttr: Just "@builtin(position)" }
          , { name: "uv", ty: TVec2, align: Nothing, size: Nothing, ioAttr: Just "@location(0)" }
          ]
      }
    vsFn :: WgslFn
    vsFn =
      { attrs: [ "@vertex" ]
      , name: "vs_main"
      , params: [ { name: "vid", ty: TU32, builtin: Just "vertex_index" } ]
      , ret: TStruct "PurwgslVsOut"
      , retAttr: Nothing
      , body:
          [ SLet "x" (Just TF32)
              (EBinOp "-" (ECall "f32" [ EBinOp "<<" (EBinOp "&" (EVar "vid") (ELitU32 1)) (ELitU32 2) ]) (ELitF32 1.0))
          , SLet "y" (Just TF32)
              (EBinOp "-" (ECall "f32" [ EBinOp "<<" (EBinOp "&" (EVar "vid") (ELitU32 2)) (ELitU32 1) ]) (ELitF32 1.0))
          , SReturn $ Just $ ECall "PurwgslVsOut"
              [ ECall "vec4<f32>" [ EVar "x", EVar "y", ELitF32 0.0, ELitF32 1.0 ]
              , ECall "vec2<f32>"
                  [ EBinOp "*" (EBinOp "+" (EVar "x") (ELitF32 1.0)) (ELitF32 0.5)
                  , EBinOp "*" (EBinOp "-" (ELitF32 1.0) (EVar "y")) (ELitF32 0.5)
                  ]
              ]
          ]
      }
    mkFsFn callExpr =
      { attrs: [ "@fragment" ]
      , name: "fs_main"
      , params: [ { name: "vs_in", ty: TStruct "PurwgslVsOut", builtin: Nothing } ]
      , ret: TVec4
      , retAttr: Just "@location(0)"
      , body: [ SReturn (Just callExpr) ]
      }
  in
    case sig.params, sig.ret of
      [ paramsTy, t0, t1, TSampler, TVec2 ], TVec4 | (t0 == TTexture2D || t0 == TTexture3D) && (t1 == TTexture2D || t1 == TTexture3D) -> do
        let
          uniformNames = case paramsTy of
            TStruct n -> Set.singleton n
            _ -> Set.empty
          d0 = if t0 == TTexture3D then "3d" else "2d"
          d1 = if t1 == TTexture3D then "3d" else "2d"
          bindings =
            [ { group: 0, binding: 0, addrSpace: Uniform, name: "u_params", ty: paramsTy }
            , { group: 0, binding: 1, addrSpace: Handle, name: "tex_0", ty: t0 }
            , { group: 0, binding: 2, addrSpace: Handle, name: "tex_1", ty: t1 }
            , { group: 0, binding: 3, addrSpace: Handle, name: "smp_0", ty: TSampler }
            ]
          fsFn = mkFsFn (ECall sig.wgslName [ EVar "u_params", EField (EVar "vs_in") "uv" ])
          shaderMeta = Just $ FragmentShaderMeta
            { paramsStruct: structNameOf paramsTy
            , vertexEntryPoint: "vs_main"
            , fragmentEntryPoint: "fs_main"
            , textureBinding: Just 1
            , textureDimension: Just d0
            , textureBindings: [ 1, 2 ]
            , textureDimensions: [ d0, d1 ]
            , samplerBinding: Just 3
            }
        pure { extraStructs: [ vsOutStruct ], bindings, entrypoints: [ vsFn, fsFn ], uniformStructs: uniformNames, shaderMeta }

      [ t0, t1, TSampler, TVec2 ], TVec4 | (t0 == TTexture2D || t0 == TTexture3D) && (t1 == TTexture2D || t1 == TTexture3D) -> do
        let
          d0 = if t0 == TTexture3D then "3d" else "2d"
          d1 = if t1 == TTexture3D then "3d" else "2d"
          bindings =
            [ { group: 0, binding: 0, addrSpace: Handle, name: "tex_0", ty: t0 }
            , { group: 0, binding: 1, addrSpace: Handle, name: "tex_1", ty: t1 }
            , { group: 0, binding: 2, addrSpace: Handle, name: "smp_0", ty: TSampler }
            ]
          fsFn = mkFsFn (ECall sig.wgslName [ EField (EVar "vs_in") "uv" ])
          shaderMeta = Just $ FragmentShaderMeta
            { paramsStruct: Nothing
            , vertexEntryPoint: "vs_main"
            , fragmentEntryPoint: "fs_main"
            , textureBinding: Just 0
            , textureDimension: Just d0
            , textureBindings: [ 0, 1 ]
            , textureDimensions: [ d0, d1 ]
            , samplerBinding: Just 2
            }
        pure { extraStructs: [ vsOutStruct ], bindings, entrypoints: [ vsFn, fsFn ], uniformStructs: Set.empty, shaderMeta }

      [ paramsTy, texTy, TSampler, TVec2 ], TVec4 | texTy == TTexture2D || texTy == TTexture3D -> do
        let
          uniformNames = case paramsTy of
            TStruct n -> Set.singleton n
            _ -> Set.empty
          d0 = if texTy == TTexture3D then "3d" else "2d"
          bindings =
            [ { group: 0, binding: 0, addrSpace: Uniform, name: "u_params", ty: paramsTy }
            , { group: 0, binding: 1, addrSpace: Handle, name: "tex_0", ty: texTy }
            , { group: 0, binding: 2, addrSpace: Handle, name: "smp_0", ty: TSampler }
            ]
          fsFn = mkFsFn (ECall sig.wgslName [ EVar "u_params", EField (EVar "vs_in") "uv" ])
          shaderMeta = Just $ FragmentShaderMeta
            { paramsStruct: structNameOf paramsTy
            , vertexEntryPoint: "vs_main"
            , fragmentEntryPoint: "fs_main"
            , textureBinding: Just 1
            , textureDimension: Just d0
            , textureBindings: [ 1 ]
            , textureDimensions: [ d0 ]
            , samplerBinding: Just 2
            }
        pure
          { extraStructs: [ vsOutStruct ]
          , bindings
          , entrypoints: [ vsFn, fsFn ]
          , uniformStructs: uniformNames
          , shaderMeta
          }

      [ texTy, TSampler, TVec2 ], TVec4 | texTy == TTexture2D || texTy == TTexture3D -> do
        let
          d0 = if texTy == TTexture3D then "3d" else "2d"
          bindings =
            [ { group: 0, binding: 0, addrSpace: Handle, name: "tex_0", ty: texTy }
            , { group: 0, binding: 1, addrSpace: Handle, name: "smp_0", ty: TSampler }
            ]
          fsFn = mkFsFn (ECall sig.wgslName [ EField (EVar "vs_in") "uv" ])
          shaderMeta = Just $ FragmentShaderMeta
            { paramsStruct: Nothing
            , vertexEntryPoint: "vs_main"
            , fragmentEntryPoint: "fs_main"
            , textureBinding: Just 0
            , textureDimension: Just d0
            , textureBindings: [ 0 ]
            , textureDimensions: [ d0 ]
            , samplerBinding: Just 1
            }
        pure
          { extraStructs: [ vsOutStruct ]
          , bindings
          , entrypoints: [ vsFn, fsFn ]
          , uniformStructs: Set.empty
          , shaderMeta
          }

      [ paramsTy, TVec2 ], TVec4 -> do
        let
          uniformNames = case paramsTy of
            TStruct n -> Set.singleton n
            _ -> Set.empty
          bindings =
            [ { group: 0, binding: 0, addrSpace: Uniform, name: "u_params", ty: paramsTy } ]
          fsFn = mkFsFn (ECall sig.wgslName [ EVar "u_params", EField (EVar "vs_in") "uv" ])
          shaderMeta = Just $ FragmentShaderMeta
            { paramsStruct: structNameOf paramsTy
            , vertexEntryPoint: "vs_main"
            , fragmentEntryPoint: "fs_main"
            , textureBinding: Nothing
            , textureDimension: Nothing
            , textureBindings: []
            , textureDimensions: []
            , samplerBinding: Nothing
            }
        pure
          { extraStructs: [ vsOutStruct ]
          , bindings
          , entrypoints: [ vsFn, fsFn ]
          , uniformStructs: uniformNames
          , shaderMeta
          }

      [ TVec2 ], TVec4 -> do
        let
          fsFn = mkFsFn (ECall sig.wgslName [ EField (EVar "vs_in") "uv" ])
          shaderMeta = Just $ FragmentShaderMeta
            { paramsStruct: Nothing
            , vertexEntryPoint: "vs_main"
            , fragmentEntryPoint: "fs_main"
            , textureBinding: Nothing
            , textureDimension: Nothing
            , textureBindings: []
            , textureDimensions: []
            , samplerBinding: Nothing
            }
        pure
          { extraStructs: [ vsOutStruct ]
          , bindings: []
          , entrypoints: [ vsFn, fsFn ]
          , uniformStructs: Set.empty
          , shaderMeta
          }

      params, TVec4 ->
        -- General fullscreen fragment shader reading arbitrary heterogeneous storage buffers:
        --   (Params ->)? Array T_0 -> ... -> Array T_{m-1} -> Vec2 -> Vec4
        let
          pn = Array.length params
          endsWithUv = pn >= 2 && Array.index params (pn - 1) == Just TVec2
          prefix = if endsWithUv then Array.take (pn - 1) params else []
          mbFragMulti = case Array.uncons prefix of
            Nothing -> Nothing
            Just { head: firstP, tail: restP } ->
              let
                hasParams = not (isStorageBufWgslType firstP)
                bufParams = if hasParams then restP else prefix
              in
                if endsWithUv && not (Array.null bufParams) && Array.all (\t -> isStorageBufWgslType t && not (isAtomicWgslType t)) bufParams then
                  Just { hasParams, paramsTy: firstP, bufParams }
                else
                  Nothing
        in
          case mbFragMulti of
            Just fm -> do
              let
                uniformNames =
                  if fm.hasParams then case fm.paramsTy of
                    TStruct n -> Set.singleton n
                    _ -> Set.empty
                  else Set.empty
                uBinds =
                  if fm.hasParams then
                    [ { group: 0, binding: 0, addrSpace: Uniform, name: "u_params", ty: fm.paramsTy } ]
                  else []
                sBinds = assignStorageWgslBindings (Array.length uBinds) fm.bufParams
                bindings = uBinds <> sBinds
                callArgs = (if fm.hasParams then [ EVar "u_params" ] else []) <> [ EField (EVar "vs_in") "uv" ]
                fsFn = mkFsFn (ECall sig.wgslName callArgs)
                shaderMeta = Just $ FragmentShaderMeta
                  { paramsStruct: if fm.hasParams then structNameOf fm.paramsTy else Nothing
                  , vertexEntryPoint: "vs_main"
                  , fragmentEntryPoint: "fs_main"
                  , textureBinding: Nothing
                  , textureDimension: Nothing
                  , textureBindings: []
                  , textureDimensions: []
                  , samplerBinding: Nothing
                  }
              pure { extraStructs: [ vsOutStruct ], bindings, entrypoints: [ vsFn, fsFn ], uniformStructs: uniformNames, shaderMeta }
            Nothing ->
              failCG
                ( "Fragment shader '" <> sig.wgslName
                    <> "' must have signature `Vec2 -> Vec4`, `Params -> Vec2 -> Vec4`, `(Params ->) Texture -> Sampler -> Vec2 -> Vec4`, or `(Params ->) (Array T ->)+ Vec2 -> Vec4`."
                )

      _, _ ->
        failCG
          ( "Fragment shader '" <> sig.wgslName
              <> "' must have signature `(Params ->) (Texture2D/3D -> Sampler ->) Vec2 -> Vec4`."
          )

-- | Emit a complete dual-stage `@vertex` (`vs_main`) + `@fragment` (`fs_main`)
-- | graphics pipeline from two PureScript functions sharing `Params` and `Varyings`,
-- | deriving `@location(0..N)`, `@builtin(position)`, `@interpolate(flat)`, and
-- | `VERTEX_LAYOUT` (`GPUVertexBufferLayout`) directly from TAST record types.
buildGraphicsEntrypoints :: FnSig -> FnSig -> CG ProgramResult
buildGraphicsEntrypoints vsSig fsSig = do
  { mbVsParams, mbInstanceTy, hasInstanceIdx, vertexTy } <- case vsSig.params of
    [ pTy, TArray instTy Nothing, TI32, vTy ] ->
      pure { mbVsParams: Just pTy, mbInstanceTy: Just instTy, hasInstanceIdx: true, vertexTy: vTy }
    [ TArray instTy Nothing, TI32, vTy ] ->
      pure { mbVsParams: Nothing, mbInstanceTy: Just instTy, hasInstanceIdx: true, vertexTy: vTy }
    [ pTy, TI32, vTy ] ->
      pure { mbVsParams: Just pTy, mbInstanceTy: Nothing, hasInstanceIdx: true, vertexTy: vTy }
    [ TI32, vTy ] ->
      pure { mbVsParams: Nothing, mbInstanceTy: Nothing, hasInstanceIdx: true, vertexTy: vTy }
    [ pTy, vTy ] ->
      pure { mbVsParams: Just pTy, mbInstanceTy: Nothing, hasInstanceIdx: false, vertexTy: vTy }
    [ vTy ] ->
      pure { mbVsParams: Nothing, mbInstanceTy: Nothing, hasInstanceIdx: false, vertexTy: vTy }
    _ ->
      failCG ("Vertex shader '" <> vsSig.wgslName <> "' must have signature `Vertex -> Varyings`, `Params -> Vertex -> Varyings`, `(Params ->) Int -> Vertex -> Varyings`, or `(Params ->) Array Instance -> Int -> Vertex -> Varyings`.")
  let varyingsTy = vsSig.ret
  { mbFsParams, fsTexTys, fsInTy } <- case fsSig.params of
    [ pTy, t0, t1, TSampler, vTy ] | (t0 == TTexture2D || t0 == TTexture3D) && (t1 == TTexture2D || t1 == TTexture3D) ->
      pure { mbFsParams: Just pTy, fsTexTys: [ t0, t1 ], fsInTy: vTy }
    [ t0, t1, TSampler, vTy ] | (t0 == TTexture2D || t0 == TTexture3D) && (t1 == TTexture2D || t1 == TTexture3D) ->
      pure { mbFsParams: Nothing, fsTexTys: [ t0, t1 ], fsInTy: vTy }
    [ pTy, texTy, TSampler, vTy ] | texTy == TTexture2D || texTy == TTexture3D ->
      pure { mbFsParams: Just pTy, fsTexTys: [ texTy ], fsInTy: vTy }
    [ texTy, TSampler, vTy ] | texTy == TTexture2D || texTy == TTexture3D ->
      pure { mbFsParams: Nothing, fsTexTys: [ texTy ], fsInTy: vTy }
    [ pTy, vTy ] -> pure { mbFsParams: Just pTy, fsTexTys: [], fsInTy: vTy }
    [ vTy ] -> pure { mbFsParams: Nothing, fsTexTys: [], fsInTy: vTy }
    _ -> failCG ("Fragment shader '" <> fsSig.wgslName <> "' must have signature `(Params ->) (Texture2D/3D -> ... -> Sampler ->) Varyings -> Vec4`.")
  when (fsSig.ret /= TVec4) $
    failCG ("Fragment shader '" <> fsSig.wgslName <> "' must return `Vec4` (RGBA color).")
  when (fsInTy /= varyingsTy) $
    failCG ("Vertex shader return type does not match fragment shader input varyings type.")
  mbParamsTy <- case mbVsParams, mbFsParams of
    Just p1, Just p2 | p1 == p2 -> pure (Just p1)
    Just _, Just _ -> failCG "Vertex and fragment shaders must share the same `Params` type."
    Just p1, Nothing -> pure (Just p1)
    Nothing, Just p2 -> pure (Just p2)
    Nothing, Nothing -> pure Nothing

  reg <- gets _.registry
  vertexStructName <- case vertexTy of
    TStruct n -> pure n
    _ -> failCG "Vertex shader input must be a PureScript record type."
  varyingsStructName <- case varyingsTy of
    TStruct n -> pure n
    _ -> failCG "Vertex shader output (Varyings) must be a PureScript record type."

  vertexFields <- case lookupStruct vertexStructName reg of
    Just { kind: RecordStruct fs } -> pure fs
    _ -> failCG ("Vertex input '" <> vertexStructName <> "' must be a record struct.")
  varyingsFields <- case lookupStruct varyingsStructName reg of
    Just { kind: RecordStruct fs } -> pure fs
    _ -> failCG ("Varyings output '" <> varyingsStructName <> "' must be a record struct.")

  -- Build @location(0..k) vertex inputs and tightly packed GPUVertexBufferLayout
  { attrs: vertexAttrs, stride: vertexStride, wgslFields: vsInWgslFields } <-
    foldl
      (\accM (Tuple idx f) -> do
        acc <- accM
        { fmt, byteSize } <- vertexAttrFormat f.ty
        let
          attr :: VertexAttrMeta
          attr =
            { name: f.wgslName
            , psName: f.psName
            , location: idx
            , offset: acc.stride
            , size: byteSize
            , format: fmt
            , ty: f.ty
            }
          wf =
            { name: f.wgslName
            , ty: f.ty
            , align: Nothing
            , size: Nothing
            , ioAttr: Just ("@location(" <> show idx <> ")")
            }
        pure
          { attrs: Array.snoc acc.attrs attr
          , stride: acc.stride + byteSize
          , wgslFields: Array.snoc acc.wgslFields wf
          }
      )
      (pure { attrs: [], stride: 0, wgslFields: [] })
      (Array.mapWithIndex Tuple vertexFields)

  -- Pick the clip-position Vec4 field in Varyings -> @builtin(position)
  posFieldName <-
    case Array.find (\f -> f.ty == TVec4 && (f.psName == "clipPos" || f.psName == "position" || f.psName == "pos")) varyingsFields of
      Just f -> pure f.wgslName
      Nothing -> case Array.find (\f -> f.ty == TVec4) varyingsFields of
        Just f -> pure f.wgslName
        Nothing -> failCG ("Varyings record '" <> varyingsStructName <> "' must include a `Vec4` clip-position field (e.g. `clipPos :: Vec4`).")

  let
    vsOutBuild = foldl
      (\acc f ->
        if f.wgslName == posFieldName then
          let wf = { name: f.wgslName, ty: f.ty, align: Nothing, size: Nothing, ioAttr: Just "@builtin(position)" }
          in { loc: acc.loc, fields: Array.snoc acc.fields wf }
        else
          let
            flatSuffix = if isIntegerWgslType f.ty then " @interpolate(flat)" else ""
            wf = { name: f.wgslName, ty: f.ty, align: Nothing, size: Nothing, ioAttr: Just ("@location(" <> show acc.loc <> ")" <> flatSuffix) }
          in { loc: acc.loc + 1, fields: Array.snoc acc.fields wf }
      )
      { loc: 0, fields: [] }
      varyingsFields

    vsInStruct =
      { name: "PurwgslVsIn"
      , doc: Just ("Vertex buffer input attributes derived from " <> vertexStructName)
      , fields: vsInWgslFields
      }
    vsOutStruct =
      { name: "PurwgslVsOut"
      , doc: Just ("Vertex-to-fragment interpolants derived from " <> varyingsStructName)
      , fields: vsOutBuild.fields
      }
    uniformNames = case mbParamsTy of
      Just (TStruct n) -> Set.singleton n
      _ -> Set.empty
    instanceBindSlot = case mbParamsTy, mbInstanceTy of
      Just _, Just _ -> Just 1
      Nothing, Just _ -> Just 0
      _, Nothing -> Nothing
    nextBindSlot =
      (case mbParamsTy of
        Just _ -> 1
        Nothing -> 0
      ) +
      (case mbInstanceTy of
        Just _ -> 1
        Nothing -> 0
      )
    texBindingsMeta = Array.mapWithIndex
      (\i texTy ->
        { slot: nextBindSlot + i
        , name: "tex_" <> show i
        , ty: texTy
        , dim: if texTy == TTexture3D then "3d" else "2d"
        }
      )
      fsTexTys
    texBindSlots = map _.slot texBindingsMeta
    texDimStrs = map _.dim texBindingsMeta
    texBindSlot = Array.head texBindSlots
    texDimStr = Array.head texDimStrs
    smpBindSlot =
      if Array.null texBindingsMeta then Nothing
      else Just (nextBindSlot + Array.length texBindingsMeta)
    bindings =
      (case mbParamsTy of
        Just pTy -> [ { group: 0, binding: 0, addrSpace: Uniform, name: "u_params", ty: pTy } ]
        Nothing -> []
      )
      <>
      (case mbInstanceTy, instanceBindSlot of
        Just instTy, Just slot ->
          [ { group: 0, binding: slot, addrSpace: StorageRead, name: "buf_instances", ty: TArray instTy Nothing } ]
        _, _ -> []
      )
      <>
      map (\tb -> { group: 0, binding: tb.slot, addrSpace: Handle, name: tb.name, ty: tb.ty }) texBindingsMeta
      <>
      (case smpBindSlot of
        Just sSlot -> [ { group: 0, binding: sSlot, addrSpace: Handle, name: "smp_0", ty: TSampler } ]
        Nothing -> []
      )
    vertexValExpr = ECall vertexStructName (map (\f -> EField (EVar "vs_in") f.wgslName) vertexFields)
    iidExpr = ECall "i32" [ EVar "purwgsl_iid" ]
    vsCallArgs = case mbVsParams, hasInstanceIdx of
      Just _, true -> [ EVar "u_params", iidExpr, vertexValExpr ]
      Nothing, true -> [ iidExpr, vertexValExpr ]
      Just _, false -> [ EVar "u_params", vertexValExpr ]
      Nothing, false -> [ vertexValExpr ]
    vsParams =
      [ { name: "vs_in", ty: TStruct "PurwgslVsIn", builtin: Nothing } ]
      <> (if hasInstanceIdx then [ { name: "purwgsl_iid", ty: TU32, builtin: Just "instance_index" } ] else [])
    vsFn =
      { attrs: [ "@vertex" ]
      , name: "vs_main"
      , params: vsParams
      , ret: TStruct "PurwgslVsOut"
      , retAttr: Nothing
      , body:
          [ SLet "_v" (Just varyingsTy) (ECall vsSig.wgslName vsCallArgs)
          , SReturn $ Just $ ECall "PurwgslVsOut" (map (\f -> EField (EVar "_v") f.wgslName) varyingsFields)
          ]
      }
    varyingsValExpr = ECall varyingsStructName (map (\f -> EField (EVar "vs_in") f.wgslName) varyingsFields)
    fsCallArgs = case mbFsParams of
      Just _ -> [ EVar "u_params", varyingsValExpr ]
      Nothing -> [ varyingsValExpr ]
    fsFn =
      { attrs: [ "@fragment" ]
      , name: "fs_main"
      , params: [ { name: "vs_in", ty: TStruct "PurwgslVsOut", builtin: Nothing } ]
      , ret: TVec4
      , retAttr: Just "@location(0)"
      , body: [ SReturn $ Just $ ECall fsSig.wgslName fsCallArgs ]
      }
    shaderMeta = Just $ GraphicsShaderMeta
      { paramsStruct: mbParamsTy >>= structNameOf
      , vertexStruct: vertexStructName
      , varyingsStruct: varyingsStructName
      , vertexEntryPoint: "vs_main"
      , fragmentEntryPoint: "fs_main"
      , vertexStride
      , vertexAttrs
      , instanced: hasInstanceIdx
      , instanceStruct: mbInstanceTy >>= structNameOf
      , instanceBinding: instanceBindSlot
      , textureBinding: texBindSlot
      , textureDimension: texDimStr
      , textureBindings: texBindSlots
      , textureDimensions: texDimStrs
      , samplerBinding: smpBindSlot
      }
  pure
    { extraStructs: [ vsInStruct, vsOutStruct ]
    , bindings
    , entrypoints: [ vsFn, fsFn ]
    , uniformStructs: uniformNames
    , shaderMeta
    }

vertexAttrFormat :: WgslType -> CG { fmt :: String, byteSize :: Int }
vertexAttrFormat = case _ of
  TF32 -> pure { fmt: "float32", byteSize: 4 }
  TVec2 -> pure { fmt: "float32x2", byteSize: 8 }
  TVec3 -> pure { fmt: "float32x3", byteSize: 12 }
  TVec4 -> pure { fmt: "float32x4", byteSize: 16 }
  TI32 -> pure { fmt: "sint32", byteSize: 4 }
  TU32 -> pure { fmt: "uint32", byteSize: 4 }
  TVec2i -> pure { fmt: "sint32x2", byteSize: 8 }
  TVec2u -> pure { fmt: "uint32x2", byteSize: 8 }
  other -> failCG ("Unsupported vertex input attribute type in WGSL graphics pipeline: " <> showWgslTypeErr other)

isIntegerWgslType :: WgslType -> Boolean
isIntegerWgslType = case _ of
  TI32 -> true
  TU32 -> true
  TVec2i -> true
  TVec2u -> true
  TVec3i -> true
  TVec3u -> true
  _ -> false

showWgslTypeErr :: WgslType -> String
showWgslTypeErr = case _ of
  TMat3 -> "mat3x3<f32>"
  TMat4 -> "mat4x4<f32>"
  TStruct n -> n
  TArray _ _ -> "array"
  _ -> "scalar/vec"

structNameOf :: WgslType -> Maybe String
structNameOf = case _ of
  TStruct n -> Just n
  _ -> Nothing

-- | Ensure a top-level PureScript binding is compiled into a WGSL function.
ensureFunction :: Qualified Ident -> CG FnSig
ensureFunction qIdent = ensureFunctionSpec qIdent []

-- | Ensure a top-level PureScript binding is compiled into a WGSL function,
-- | specializing any runtime-sized storage array parameters (`Array T`) directly
-- | to their module-scope WGSL `var<storage, read>` bindings (portable WGSL 1.0).
ensureFunctionSpec :: Qualified Ident -> Array (Tuple Int String) -> CG FnSig
ensureFunctionSpec qIdent storageBindings = do
  let key = Tuple qIdent storageBindings
  st <- get
  case Map.lookup key st.fnSigs of
    Just sig -> pure sig
    Nothing -> do
      when (Set.member key st.visiting) $
        failCG ("Direct recursion is forbidden in WGSL (function " <> showQual qIdent <> "). Use a local tail-recursive loop instead.")
      expr <- case Map.lookup qIdent st.globalExprs of
        Just e -> pure e
        Nothing -> failCG ("Unresolved PureScript binding in WGSL codegen: " <> showQual qIdent)
      let
        peeled = peelLambdas expr
        rawType = case Map.lookup qIdent st.globalTypes of
          Just t -> Just t
          Nothing -> peeled.outerType
      rawSig <- case rawType of
        Just t -> pure (extractFuncSignature t)
        Nothing -> failCG ("Missing TAST type annotation for binding: " <> showQual qIdent)
      let
        paramCount = Array.length peeled.params
        -- If the function's TAST signature has more args than syntactic params
        -- (eta-reduced), we only take up to paramCount; if fewer, error.
        argExprTypes = Array.take paramCount rawSig.args
        retExprType =
          if Array.length rawSig.args > paramCount then
            Func (Array.drop paramCount rawSig.args) rawSig.ret
          else rawSig.ret
      when (Array.length argExprTypes /= paramCount) $
        failCG ("Arity mismatch between TAST type and lambda parameters for " <> showQual qIdent)

      paramWgslTypes <- traverse resolveTypeCG argExprTypes
      retWgslType <- resolveTypeCG retExprType

      let storageMap = Map.fromFoldable storageBindings
      -- Verify every runtime-sized storage array or texture/sampler handle is bound to a module var
      _ <- traverse
        (\(Tuple idx ty) -> case ty of
          TArray _ Nothing ->
            case Map.lookup idx storageMap of
              Just _ -> pure unit
              Nothing -> failCG ("Runtime-sized Array parameter #" <> show idx <> " of '" <> showQual qIdent <> "' must be bound to a GPU storage buffer.")
          TTexture2D ->
            case Map.lookup idx storageMap of
              Just _ -> pure unit
              Nothing -> failCG ("Texture2D parameter #" <> show idx <> " of '" <> showQual qIdent <> "' must be bound to a GPU texture handle.")
          TTexture3D ->
            case Map.lookup idx storageMap of
              Just _ -> pure unit
              Nothing -> failCG ("Texture3D parameter #" <> show idx <> " of '" <> showQual qIdent <> "' must be bound to a GPU texture handle.")
          TSampler ->
            case Map.lookup idx storageMap of
              Just _ -> pure unit
              Nothing -> failCG ("Sampler parameter #" <> show idx <> " of '" <> showQual qIdent <> "' must be bound to a GPU sampler handle.")
          _ -> pure unit
        )
        (Array.mapWithIndex Tuple paramWgslTypes)

      wgslName <- allocateFnName qIdent
      let sig = { wgslName, params: paramWgslTypes, ret: retWgslType }
      savedFnUsedNames <- gets _.fnUsedNames
      modify_ (\s -> s { visiting = Set.insert key s.visiting, fnSigs = Map.insert key sig s.fnSigs, fnUsedNames = Set.empty })

      initScopeAndParams <- foldl
        (\accM (Tuple idx (Tuple (Tuple mbIdent lvl) ty)) -> do
          acc <- accM
          case Map.lookup idx storageMap of
            Just bindingName ->
              let
                scope' = acc.scope
                  { locals = Map.insert lvl { name: bindingName, ty, isStorageBinding: true, isVar: false } acc.scope.locals
                  }
              in
                pure { scope: scope', params: acc.params, preStmts: acc.preStmts }
            Nothing -> do
              let
                rawBase = case mbIdent of
                  Just (Ident n) -> sanitizeIdent n
                  Nothing -> "arg"
              uniqueName <- allocLocalName rawBase
              let param = { name: uniqueName, ty, builtin: Nothing }
              -- Copy fixed-size array parameters once into a function-scope `var` so dynamic
              -- runtime indexing `arr[i]` is always valid WGSL 1.0 with zero per-access copies.
              case ty of
                TArray _ (Just _) -> do
                  varCopy <- allocLocalName (rawBase <> "_var")
                  let
                    scope' = acc.scope
                      { locals = Map.insert lvl { name: varCopy, ty, isStorageBinding: false, isVar: true } acc.scope.locals
                      , usedNames = Set.insert varCopy (Set.insert uniqueName acc.scope.usedNames)
                      }
                  pure
                    { scope: scope'
                    , params: Array.snoc acc.params param
                    , preStmts: Array.snoc acc.preStmts (SVar varCopy (Just ty) (Just (EVar uniqueName)))
                    }
                _ ->
                  let
                    scope' = acc.scope
                      { locals = Map.insert lvl { name: uniqueName, ty, isStorageBinding: false, isVar: false } acc.scope.locals
                      , usedNames = Set.insert uniqueName acc.scope.usedNames
                      }
                  in
                    pure { scope: scope', params: Array.snoc acc.params param, preStmts: acc.preStmts }
        )
        (pure { scope: { locals: Map.empty, usedNames: Set.empty, tailLoop: Nothing }, params: [], preStmts: [] })
        (Array.mapWithIndex Tuple (Array.zip peeled.params paramWgslTypes))

      bodyStmts <- lowerReturn initScopeAndParams.scope (Just retWgslType) peeled.body

      let
        fn :: WgslFn
        fn =
          { attrs: []
          , name: wgslName
          , params: initScopeAndParams.params
          , ret: retWgslType
          , retAttr: Nothing
          , body: initScopeAndParams.preStmts <> bodyStmts
          }
      modify_ (\s -> s
        { visiting = Set.delete key s.visiting
        , emittedFns = Array.snoc s.emittedFns fn
        , fnUsedNames = savedFnUsedNames
        })
      pure sig

allocateFnName :: Qualified Ident -> CG String
allocateFnName (Qualified mbMod (Ident ident)) = do
  st <- get
  let
    raw = case mbMod of
      Just m | m == st.mainMod -> sanitizeIdent ident
      Just (ModuleName m) ->
        let shortMod = fromMaybe m (Array.last (String.split (Pattern ".") m))
        in sanitizeIdent (shortMod <> "_" <> ident)
      Nothing -> sanitizeIdent ident
    chosen = ensureFreshFn raw st.usedFnNames
  modify_ (\s -> s { usedFnNames = Set.insert chosen s.usedFnNames })
  pure chosen
  where
  ensureFreshFn base used =
    if not (Set.member base used) then base
    else go 2
    where
    go n =
      let cand = base <> "_" <> show n
      in if not (Set.member cand used) then cand else go (n + 1)

allocLocalName :: String -> CG String
allocLocalName base = do
  used <- gets _.fnUsedNames
  let name = freshLocalName base used
  modify_ (\s -> s { fnUsedNames = Set.insert name s.fnUsedNames })
  pure name

freshLocalName :: String -> Set String -> String
freshLocalName base used =
  if not (Set.member base used) then base
  else go 1
  where
  go n =
    let cand = base <> "_" <> show n
    in if not (Set.member cand used) then cand else go (n + 1)

peelLambdas :: NeutralExpr -> { params :: Array (Tuple (Maybe Ident) Level), body :: NeutralExpr, outerType :: Maybe ExprType }
peelLambdas = go [] Nothing
  where
  go acc firstTy (NeutralExpr syn) = case syn of
    Typed ty inner ->
      let nextTy = case firstTy of
            Nothing -> Just ty
            Just _ -> firstTy
      in go acc nextTy inner
    Abs ps inner -> go (acc <> NEA.toArray ps) firstTy inner
    UncurriedAbs ps inner -> go (acc <> ps) firstTy inner
    _ -> { params: acc, body: NeutralExpr syn, outerType: firstTy }

-- | Lower an expression in tail (return) position.
lowerReturn :: Scope -> Maybe WgslType -> NeutralExpr -> CG (Array WgslStmt)
lowerReturn scope expectedTy expr = case expr of
  NeutralExpr (Typed ty inner) -> do
    wTy <- resolveTypeCG ty
    lowerReturn scope (Just wTy) inner

  NeutralExpr (Syn.TypeApp inner _) ->
    lowerReturn scope expectedTy inner

  NeutralExpr (Let mbIdent lvl valExpr bodyExpr) ->
    lowerLet scope mbIdent lvl valExpr \scope' -> lowerReturn scope' expectedTy bodyExpr

  NeutralExpr (Branch branches fallback) ->
    lowerBranch scope expectedTy branches fallback (\sc ty e -> lowerReturn sc ty e)

  NeutralExpr (LetRec baseLvl bindings bodyExpr) ->
    lowerLetRec scope expectedTy Nothing baseLvl bindings bodyExpr

  NeutralExpr (App fn args) ->
    case checkTailLoopCall scope fn (NEA.toArray args) of
      Just (Tuple target callArgs) -> lowerTailContinue scope target callArgs
      Nothing -> case checkSeqCallExpr expr of
        Just (Tuple effExpr contExpr) -> do
          effStmts <- lowerEffectExpr scope effExpr
          restStmts <- lowerReturn scope expectedTy contExpr
          pure (effStmts <> restStmts)
        Nothing -> lowerExprReturn scope expectedTy expr

  NeutralExpr (UncurriedApp fn args) ->
    case checkTailLoopCall scope fn args of
      Just (Tuple target callArgs) -> lowerTailContinue scope target callArgs
      Nothing -> case checkSeqCallExpr expr of
        Just (Tuple effExpr contExpr) -> do
          effStmts <- lowerEffectExpr scope effExpr
          restStmts <- lowerReturn scope expectedTy contExpr
          pure (effStmts <> restStmts)
        Nothing -> lowerExprReturn scope expectedTy expr

  _ -> lowerExprReturn scope expectedTy expr

-- | Detect `Purwgsl.Atomic.doAtomic eff cont` in curried or uncurried call spines.
checkSeqCallExpr :: NeutralExpr -> Maybe (Tuple NeutralExpr NeutralExpr)
checkSeqCallExpr expr =
  let Tuple headExpr argExprs = collectAppSpine expr
  in case stripTypeExpr headExpr, argExprs of
    NeutralExpr (Var qIdent), [ effExpr, contExpr ] ->
      case lookupBuiltin qIdent of
        Just BuiltinSeq -> Just (Tuple effExpr contExpr)
        _ -> Nothing
    _, _ -> Nothing

-- | Lower a side-effecting expression (such as `atomicAdd` / `atomicStore` / branching atomic ops)
-- | into statements without dropping side effects or emitting redundant phony assignments for literals.
lowerEffectExpr :: Scope -> NeutralExpr -> CG (Array WgslStmt)
lowerEffectExpr scope expr = case expr of
  NeutralExpr (Typed _ inner) -> lowerEffectExpr scope inner
  NeutralExpr (Syn.TypeApp inner _) -> lowerEffectExpr scope inner
  NeutralExpr (Let mbIdent lvl valExpr bodyExpr) ->
    lowerLet scope mbIdent lvl valExpr \scope' -> lowerEffectExpr scope' bodyExpr
  NeutralExpr (Branch branches fallback) ->
    lowerBranch scope Nothing branches fallback (\sc _ e -> lowerEffectExpr sc e)
  _ -> case checkSeqCallExpr expr of
    Just (Tuple a b) -> do
      sa <- lowerEffectExpr scope a
      sb <- lowerEffectExpr scope b
      pure (sa <> sb)
    Nothing -> do
      { stmts, expr: wgslExpr, ty } <- lowerExpr scope Nothing expr
      case wgslExpr of
        ELitU32 _ -> pure stmts
        ELitI32 _ -> pure stmts
        ELitF32 _ -> pure stmts
        ELitBool _ -> pure stmts
        EVar _ -> pure stmts
        _ ->
          if ty == TVoid then pure (Array.snoc stmts (SExpr wgslExpr))
          else pure (Array.snoc stmts (SAssign (EVar "_") wgslExpr))

lowerExprReturn :: Scope -> Maybe WgslType -> NeutralExpr -> CG (Array WgslStmt)
lowerExprReturn scope expectedTy expr = do
  { stmts, expr: wgslExpr } <- lowerExpr scope expectedTy expr
  pure (Array.snoc stmts (SReturn (Just wgslExpr)))

-- | Lower an expression whose result should be assigned to `targetVar`.
lowerAssign :: Scope -> Maybe WgslType -> String -> NeutralExpr -> CG (Array WgslStmt)
lowerAssign scope expectedTy targetVar expr = case expr of
  NeutralExpr (Typed ty inner) -> do
    wTy <- resolveTypeCG ty
    lowerAssign scope (Just wTy) targetVar inner

  NeutralExpr (Syn.TypeApp inner _) ->
    lowerAssign scope expectedTy targetVar inner

  NeutralExpr (Let mbIdent lvl valExpr bodyExpr) ->
    lowerLet scope mbIdent lvl valExpr \scope' -> lowerAssign scope' expectedTy targetVar bodyExpr

  NeutralExpr (Branch branches fallback) ->
    lowerBranch scope expectedTy branches fallback (\sc ty e -> lowerAssign sc ty targetVar e)

  NeutralExpr (LetRec baseLvl bindings bodyExpr) ->
    lowerLetRec scope expectedTy (Just targetVar) baseLvl bindings bodyExpr

  NeutralExpr (App fn args) ->
    case checkTailLoopCall scope fn (NEA.toArray args) of
      Just (Tuple target callArgs) -> lowerTailContinue scope target callArgs
      Nothing -> case checkSeqCallExpr expr of
        Just (Tuple effExpr contExpr) -> do
          effStmts <- lowerEffectExpr scope effExpr
          restStmts <- lowerAssign scope expectedTy targetVar contExpr
          pure (effStmts <> restStmts)
        Nothing -> do
          { stmts, expr: wgslExpr } <- lowerExpr scope expectedTy expr
          pure (Array.snoc stmts (SAssign (EVar targetVar) wgslExpr))

  NeutralExpr (UncurriedApp fn args) ->
    case checkTailLoopCall scope fn args of
      Just (Tuple target callArgs) -> lowerTailContinue scope target callArgs
      Nothing -> case checkSeqCallExpr expr of
        Just (Tuple effExpr contExpr) -> do
          effStmts <- lowerEffectExpr scope effExpr
          restStmts <- lowerAssign scope expectedTy targetVar contExpr
          pure (effStmts <> restStmts)
        Nothing -> do
          { stmts, expr: wgslExpr } <- lowerExpr scope expectedTy expr
          pure (Array.snoc stmts (SAssign (EVar targetVar) wgslExpr))

  _ -> do
    { stmts, expr: wgslExpr } <- lowerExpr scope expectedTy expr
    pure (Array.snoc stmts (SAssign (EVar targetVar) wgslExpr))

lookupStorageBinding :: Scope -> NeutralExpr -> Maybe LocalInfo
lookupStorageBinding scope expr = case stripTypeExpr expr of
  NeutralExpr (Local _ lvl) -> do
    info <- Map.lookup lvl scope.locals
    if info.isStorageBinding then Just info else Nothing
  _ -> Nothing

lowerLet
  :: Scope
  -> Maybe Ident
  -> Level
  -> NeutralExpr
  -> (Scope -> CG (Array WgslStmt))
  -> CG (Array WgslStmt)
lowerLet scope mbIdent lvl valExpr cont =
  case lookupStorageBinding scope valExpr of
    Just storageInfo ->
      -- Alias a storage buffer binding without emitting an unconstructible `let arr: array<T>`
      cont (scope { locals = Map.insert lvl storageInfo scope.locals })
    Nothing -> do
      let
        rawBase = case mbIdent of
          Just (Ident n) -> sanitizeIdent n
          Nothing -> "tmp"
      varName <- allocLocalName rawBase
      if needsStatements valExpr then do
        valTy <- inferExprWgslType scope valExpr
        let assignScope = scope { usedNames = Set.insert varName scope.usedNames }
        assignStmts <- lowerAssign assignScope (Just valTy) varName valExpr
        let
          scope' = assignScope
            { locals = Map.insert lvl { name: varName, ty: valTy, isStorageBinding: false, isVar: true } scope.locals
            }
        restStmts <- cont scope'
        pure ([ SVar varName (Just valTy) Nothing ] <> assignStmts <> restStmts)
      else do
        { stmts: preStmts, expr: wgslVal, ty: valTy } <- lowerExpr scope Nothing valExpr
        let
          isFixedArr = case valTy of
            TArray _ (Just _) -> true
            _ -> false
          declStmt =
            if isFixedArr then SVar varName (Just valTy) (Just wgslVal)
            else SLet varName (Just valTy) wgslVal
          scope' = scope
            { locals = Map.insert lvl { name: varName, ty: valTy, isStorageBinding: false, isVar: isFixedArr } scope.locals
            , usedNames = Set.insert varName scope.usedNames
            }
        restStmts <- cont scope'
        pure (preStmts <> [ declStmt ] <> restStmts)

needsStatements :: NeutralExpr -> Boolean
needsStatements (NeutralExpr syn) = case syn of
  Typed _ inner -> needsStatements inner
  Syn.TypeApp inner _ -> needsStatements inner
  Branch _ _ -> true
  Let _ _ _ _ -> true
  LetRec _ _ _ -> true
  _ -> false

-- | Lower a multi-branch `Branch` into WGSL `switch` (for 3+ way Sum ADT tag dispatch
-- | outside loops) or `if / else if / else`.
-- | If the fallback is `Fail` or `PrimUndefined` (exhaustive ADT match from PBO),
-- | the last branch becomes the unconditional `default` / `else` so WGSL sees definite return.
lowerBranch
  :: Scope
  -> Maybe WgslType
  -> NEA.NonEmptyArray (Pair NeutralExpr)
  -> NeutralExpr
  -> (Scope -> Maybe WgslType -> NeutralExpr -> CG (Array WgslStmt))
  -> CG (Array WgslStmt)
lowerBranch scope expectedTy branches fallback lowerBody =
  let
    branchArr = NEA.toArray branches
  in
    if isUnreachableExpr fallback then
      case Array.unsnoc branchArr of
        Nothing -> failCG "Empty branch in WGSL codegen"
        Just { init, last: Pair _ lastBody } ->
          lowerArms init lastBody
    else
      lowerArms branchArr fallback
  where
  lowerArms pairs finalElse = do
    -- Lower all conditions once; if >= 2 arms test distinct u32 tags on the same scrutinee
    -- outside a tailLoop (where WGSL `break` would target `switch` instead of `loop`),
    -- emit a native WGSL `switch (x.tag) { case 0u: ... default: ... }`.
    loweredConds <- traverse (\(Pair c b) -> (\lc -> { cond: lc, body: b }) <$> lowerExpr scope (Just TBool) c) pairs
    case extractSwitchArms loweredConds of
      Just sw | isNothing scope.tailLoop -> do
        caseArms <- traverse (\arm -> Tuple [ arm.tag ] <$> lowerBody scope expectedTy arm.body) sw.arms
        defStmts <- lowerBody scope expectedTy finalElse
        pure (sw.preStmts <> [ SSwitch sw.scrut caseArms defStmts ])
      _ ->
        lowerChain loweredConds finalElse

  extractSwitchArms items =
    if Array.length items < 2 then Nothing
    else
      case Array.uncons items of
        Nothing -> Nothing
        Just { head, tail } -> case head.cond.expr of
          EBinOp "==" scrut (ELitU32 tag0) ->
            let
              go acc seen rem = case Array.uncons rem of
                Nothing -> Just { preStmts: head.cond.stmts, scrut, arms: acc }
                Just { head: h, tail: t } ->
                  if not (Array.null h.cond.stmts) then Nothing
                  else case h.cond.expr of
                    EBinOp "==" s2 (ELitU32 tag) | s2 == scrut && not (Set.member tag seen) ->
                      go (Array.snoc acc { tag, body: h.body }) (Set.insert tag seen) t
                    _ -> Nothing
            in
              go [ { tag: tag0, body: head.body } ] (Set.singleton tag0) tail
          _ -> Nothing

  lowerChain items finalElse = case Array.uncons items of
    Nothing -> lowerBody scope expectedTy finalElse
    Just { head, tail: rest } -> do
      thenStmts <- lowerBody scope expectedTy head.body
      elseStmts <- lowerChain rest finalElse
      pure (head.cond.stmts <> [ SIf head.cond.expr thenStmts elseStmts ])

isUnreachableExpr :: NeutralExpr -> Boolean
isUnreachableExpr (NeutralExpr syn) = case syn of
  Typed _ inner -> isUnreachableExpr inner
  Fail _ -> true
  PrimUndefined -> true
  _ -> false

-- | Lower a single self-tail-recursive `LetRec` (`let go a b = ... in go x y`)
-- | into a WGSL `loop { ... }` with mutable state variables.
lowerLetRec
  :: Scope
  -> Maybe WgslType
  -> Maybe String
  -> Level
  -> NEA.NonEmptyArray (Tuple Ident NeutralExpr)
  -> NeutralExpr
  -> CG (Array WgslStmt)
lowerLetRec scope expectedTy mbTargetVar baseLvl bindings bodyExpr =
  case NEA.toArray bindings of
    [ Tuple _ fnExpr ] -> do
      let peeled = peelLambdas fnExpr
      case unwrapAppToLevel baseLvl bodyExpr of
        Nothing ->
          failCG "Only direct self-tail-recursive local loops (`let go ... in go ...`) are supported in WGSL."
        Just initArgExprs -> do
          when (Array.length initArgExprs /= Array.length peeled.params) $
            failCG "Loop argument count mismatch in LetRec."
          initLowered <- traverse (\a -> Tuple (lookupStorageBinding scope a) <$> lowerExpr scope Nothing a) initArgExprs
          let preStmts = Array.concatMap (\(Tuple _ l) -> l.stmts) initLowered
          setup <- foldl
            (\accM (Tuple (Tuple mbIdent lvl) (Tuple mbStorage lowered)) -> do
              acc <- accM
              case mbStorage of
                Just storageInfo ->
                  let
                    scope' = acc.scope
                      { locals = Map.insert lvl storageInfo acc.scope.locals }
                  in
                    pure { scope: scope', vars: Array.snoc acc.vars Nothing, decls: acc.decls }
                Nothing -> do
                  let
                    base = case mbIdent of
                      Just (Ident n) -> sanitizeIdent n
                      Nothing -> "loop_v"
                  vName <- allocLocalName base
                  let
                    scope' = acc.scope
                      { locals = Map.insert lvl { name: vName, ty: lowered.ty, isStorageBinding: false, isVar: true } acc.scope.locals
                      , usedNames = Set.insert vName acc.scope.usedNames
                      }
                    decl = SVar vName (Just lowered.ty) (Just lowered.expr)
                  pure { scope: scope', vars: Array.snoc acc.vars (Just vName), decls: Array.snoc acc.decls decl }
            )
            (pure { scope, vars: [], decls: [] })
            (Array.zip peeled.params initLowered)
          let
            loopScope = setup.scope
              { tailLoop = Just { fnLevel: baseLvl, paramVars: setup.vars, resultVar: mbTargetVar } }
          case mbTargetVar of
            Nothing -> do
              resTy <- case expectedTy of
                Just t -> pure t
                Nothing -> inferExprWgslType loopScope peeled.body
              resVar <- freshTemp "res"
              let loopScope' = loopScope { tailLoop = Just { fnLevel: baseLvl, paramVars: setup.vars, resultVar: Just resVar } }
              stmts <- lowerAssign loopScope' (Just resTy) resVar peeled.body
              pure
                ( preStmts
                    <> setup.decls
                    <> [ SVar resVar (Just resTy) Nothing
                       , SLoop (appendBreakToLeaves stmts)
                       , SReturn (Just (EVar resVar))
                       ]
                )
            Just tv -> do
              stmts <- lowerAssign loopScope expectedTy tv peeled.body
              pure (preStmts <> setup.decls <> [ SLoop (appendBreakToLeaves stmts) ])
    _ ->
      failCG "Mutually recursive LetRec blocks are not supported in WGSL."

appendBreakToLeaves :: Array WgslStmt -> Array WgslStmt
appendBreakToLeaves stmts = case Array.unsnoc stmts of
  Nothing -> [ SBreak ]
  Just { init, last } -> case last of
    SContinue -> stmts
    SReturn _ -> stmts
    SBreak -> stmts
    SIf c t e -> Array.snoc init (SIf c (appendBreakToLeaves t) (appendBreakToLeaves e))
    _ -> Array.snoc stmts SBreak

unwrapAppToLevel :: Level -> NeutralExpr -> Maybe (Array NeutralExpr)
unwrapAppToLevel targetLvl expr =
  let Tuple headExpr args = collectAppSpine expr
  in case stripTypeExpr headExpr of
    NeutralExpr (Local _ lvl) | lvl == targetLvl -> Just args
    _ -> Nothing

checkTailLoopCall :: Scope -> NeutralExpr -> Array NeutralExpr -> Maybe (Tuple TailLoopTarget (Array NeutralExpr))
checkTailLoopCall scope fn args = do
  target <- scope.tailLoop
  let Tuple headExpr extraArgs = collectAppSpine fn
  case stripTypeExpr headExpr of
    NeutralExpr (Local _ lvl) | lvl == target.fnLevel ->
      Just (Tuple target (extraArgs <> args))
    _ -> Nothing

lowerTailContinue :: Scope -> TailLoopTarget -> Array NeutralExpr -> CG (Array WgslStmt)
lowerTailContinue scope target argExprs = do
  let
    runtimePairs = Array.mapMaybe
      (\(Tuple mbVar argExpr) -> case mbVar of
        Just v -> Just (Tuple v argExpr)
        Nothing -> Nothing
      )
      (Array.zip target.paramVars argExprs)
  lowered <- traverse (\(Tuple v a) -> Tuple v <$> lowerExpr scope Nothing a) runtimePairs
  let preStmts = Array.concatMap (\(Tuple _ l) -> l.stmts) lowered
  -- Stage next values into temporaries first so simultaneous updates (e.g. swap a b) are safe
  temps <- traverse
    (\(Tuple v l) -> do
      t <- freshTemp "next"
      pure { varName: v, name: t, ty: l.ty, expr: l.expr }
    )
    lowered
  let
    stageStmts = map (\t -> SLet t.name (Just t.ty) t.expr) temps
    assignStmts = map (\t -> SAssign (EVar t.varName) (EVar t.name)) temps
  pure (preStmts <> stageStmts <> assignStmts <> [ SContinue ])

type LoweredExpr =
  { stmts :: Array WgslStmt
  , expr :: WgslExpr
  , ty :: WgslType
  }

-- | Lower an expression to a WGSL expression + any hoisted prelude statements + its type.
lowerExpr :: Scope -> Maybe WgslType -> NeutralExpr -> CG LoweredExpr
lowerExpr scope expectedTy expr = case expr of
  NeutralExpr (Typed ty inner) -> do
    wTy <- resolveTypeCG ty
    lowerExpr scope (Just wTy) inner

  NeutralExpr (Syn.TypeApp inner _) ->
    lowerExpr scope expectedTy inner

  NeutralExpr (Lit lit) -> lowerLit scope expectedTy lit

  NeutralExpr (Local _ lvl) ->
    case Map.lookup lvl scope.locals of
      Just info -> pure { stmts: [], expr: EVar info.name, ty: info.ty }
      Nothing -> failCG ("Unbound local variable at level " <> show (unwrap lvl))

  NeutralExpr (Var qIdent) -> lowerVar qIdent expectedTy

  NeutralExpr (App _ _) -> lowerApp scope expectedTy expr
  NeutralExpr (UncurriedApp _ _) -> lowerApp scope expectedTy expr

  NeutralExpr (CtorSaturated qIdent ctorType _ (Ident ctorName) fieldPairs) ->
    lowerCtorSaturated scope expectedTy qIdent ctorType ctorName fieldPairs

  NeutralExpr (Accessor target acc) ->
    lowerAccessor scope expectedTy target acc

  NeutralExpr (Update target props) ->
    lowerUpdate scope expectedTy target props

  NeutralExpr (PrimOp op) ->
    lowerPrimOp scope expectedTy op

  -- Statement-producing expressions hoisted into a fresh temporary
  NeutralExpr (Let _ _ _ _) -> hoistToTemp scope expectedTy expr
  NeutralExpr (Branch _ _) -> hoistToTemp scope expectedTy expr
  NeutralExpr (LetRec _ _ _) -> hoistToTemp scope expectedTy expr

  NeutralExpr (Abs _ _) ->
    failCG "Higher-order closures cannot be materialized as runtime WGSL values."
  NeutralExpr (UncurriedAbs _ _) ->
    failCG "Higher-order closures cannot be materialized as runtime WGSL values."
  NeutralExpr (CtorDef _ _ _ _) ->
    failCG "Unapplied ADT constructor value cannot be materialized in WGSL."
  NeutralExpr (EffectBind _ _ _ _) ->
    failCG "Effectful computations cannot run inside pure WGSL shaders."
  NeutralExpr (EffectPure _) ->
    failCG "Effectful computations cannot run inside pure WGSL shaders."
  NeutralExpr (EffectDefer _) ->
    failCG "Effectful computations cannot run inside pure WGSL shaders."
  NeutralExpr (UncurriedEffectApp _ _) ->
    failCG "Effectful calls cannot run inside pure WGSL shaders."
  NeutralExpr (UncurriedEffectAbs _ _) ->
    failCG "Effectful closures cannot run inside pure WGSL shaders."
  NeutralExpr (PrimEffect _) ->
    failCG "Mutable Effect refs cannot run inside pure WGSL shaders."
  NeutralExpr (Fail msg) ->
    failCG ("Reached partial/Fail expression in WGSL codegen: " <> msg)
  NeutralExpr PrimUndefined ->
    case expectedTy of
      Just ty -> pure { stmts: [], expr: zeroExprForType ty, ty }
      Nothing -> pure { stmts: [], expr: ELitU32 0, ty: TU32 }

hoistToTemp :: Scope -> Maybe WgslType -> NeutralExpr -> CG LoweredExpr
hoistToTemp scope expectedTy expr = do
  ty <- case expectedTy of
    Just t -> pure t
    Nothing -> inferExprWgslType scope expr
  tmp <- freshTemp "val"
  stmts <- lowerAssign scope (Just ty) tmp expr
  pure { stmts: [ SVar tmp (Just ty) Nothing ] <> stmts, expr: EVar tmp, ty }

lowerLit :: Scope -> Maybe WgslType -> Literal NeutralExpr -> CG LoweredExpr
lowerLit scope expectedTy = case _ of
  LitNumber n -> pure { stmts: [], expr: ELitF32 n, ty: TF32 }
  LitInt i -> pure { stmts: [], expr: ELitI32 i, ty: TI32 }
  LitBoolean b -> pure { stmts: [], expr: ELitBool b, ty: TBool }
  LitString s -> failCG ("String literal '" <> s <> "' is not supported in WGSL.")
  LitChar c -> failCG ("Char literal '" <> show c <> "' is not supported in WGSL.")
  LitArray elems -> lowerLitArray scope expectedTy elems
  LitRecord props -> lowerLitRecord scope expectedTy props

lowerLitArray :: Scope -> Maybe WgslType -> Array NeutralExpr -> CG LoweredExpr
lowerLitArray scope expectedTy elems = do
  let
    n = Array.length elems
    elemExpected = case expectedTy of
      Just (TArray eTy _) -> Just eTy
      _ -> Nothing
  when (n == 0) $
    failCG "Empty array literals are not supported in WGSL fixed-size arrays."
  lowered <- traverse (lowerExpr scope elemExpected) elems
  let
    preStmts = Array.concatMap _.stmts lowered
    elemTy = case elemExpected of
      Just t -> t
      Nothing -> fromMaybe TF32 (_.ty <$> Array.head lowered)
    arrTy = TArray elemTy (Just n)
    ctorName = "array<" <> printType elemTy <> ", " <> show n <> ">"
  pure { stmts: preStmts, expr: ECall ctorName (map _.expr lowered), ty: arrTy }

lowerLitRecord :: Scope -> Maybe WgslType -> Array (Prop NeutralExpr) -> CG LoweredExpr
lowerLitRecord scope expectedTy props = do
  -- Evaluate all fields first
  evaluated <- traverse
    (\(Prop key valExpr) -> do
      res <- lowerExpr scope Nothing valExpr
      pure (Tuple key res)
    )
    props
  let
    preStmts = Array.concatMap (\(Tuple _ r) -> r.stmts) evaluated
    fieldMap = Map.fromFoldable (map (\(Tuple k r) -> Tuple k r) evaluated)
  -- Resolve target struct (prefer expectedTy so exact struct name & field order match!)
  structInfo <- case expectedTy of
    Just (TStruct sName) -> do
      reg <- gets _.registry
      case lookupStruct sName reg of
        Just info -> pure info
        Nothing -> failCG ("Unknown record struct: " <> sName)
    _ -> do
      reg <- gets _.registry
      let fieldTypes = map (\(Tuple k r) -> Tuple k r.ty) evaluated
      case lookupRecordByFields fieldTypes reg of
        Just info -> pure info
        Nothing -> do
          -- Register anonymous record struct on demand from evaluated field types
          let rowFields = map (\(Tuple k r) -> Tuple k (wgslToApproxExprType r.ty)) evaluated
          wTy <- resolveTypeCG (Record (Row rowFields Nothing))
          case wTy of
            TStruct sName -> do
              reg' <- gets _.registry
              case lookupStruct sName reg' of
                Just info -> pure info
                Nothing -> failCG ("Failed to register record struct: " <> sName)
            _ -> failCG "Expected struct type for record literal."

  case structInfo.kind of
    RecordStruct structFields -> do
      orderedArgs <- traverse
        (\sf -> case Map.lookup sf.psName fieldMap of
          Just r -> pure (encodeStructField sf r.expr)
          Nothing -> failCG ("Missing field '" <> sf.psName <> "' when constructing WGSL struct " <> structInfo.name)
        )
        structFields
      pure { stmts: preStmts, expr: ECall structInfo.name orderedArgs, ty: TStruct structInfo.name }
    _ ->
      failCG ("Expected RecordStruct for record literal, got: " <> structInfo.name)

-- Temporary fallback only if a LitRecord had no TAST Typed annotation
wgslToApproxExprType :: WgslType -> ExprType
wgslToApproxExprType = case _ of
  TF32 -> Number
  TI32 -> Int
  TU32 -> Unit
  TBool -> Boolean
  TVec2 -> ADT "Purwgsl.Vec.Vec2" [ "Purwgsl", "Vec", "Vec2" ] []
  TVec3 -> ADT "Purwgsl.Vec.Vec3" [ "Purwgsl", "Vec", "Vec3" ] []
  TVec4 -> ADT "Purwgsl.Vec.Vec4" [ "Purwgsl", "Vec", "Vec4" ] []
  TVec2i -> ADT "Purwgsl.Vec.Vec2i" [ "Purwgsl", "Vec", "Vec2i" ] []
  TVec2u -> ADT "Purwgsl.Vec.Vec2u" [ "Purwgsl", "Vec", "Vec2u" ] []
  TVec3i -> ADT "Purwgsl.Vec.Vec3i" [ "Purwgsl", "Vec", "Vec3i" ] []
  TVec3u -> ADT "Purwgsl.Vec.Vec3u" [ "Purwgsl", "Vec", "Vec3u" ] []
  TMat3 -> ADT "Purwgsl.Mat.Mat3" [ "Purwgsl", "Mat", "Mat3" ] []
  TMat4 -> ADT "Purwgsl.Mat.Mat4" [ "Purwgsl", "Mat", "Mat4" ] []
  _ -> Number

encodeStructField :: StructFieldInfo -> WgslExpr -> WgslExpr
encodeStructField sf e =
  if sf.isBoolAsU32 then ECall "select" [ ELitU32 0, ELitU32 1, e ]
  else e

decodeStructField :: StructFieldInfo -> WgslExpr -> { expr :: WgslExpr, ty :: WgslType }
decodeStructField sf e =
  if sf.isBoolAsU32 then { expr: EBinOp "!=" e (ELitU32 0), ty: TBool }
  else { expr: e, ty: sf.ty }

lowerVar :: Qualified Ident -> Maybe WgslType -> CG LoweredExpr
lowerVar qIdent expectedTy =
  if qualToFqn qIdent == "Data.Unit.unit" then
    pure { stmts: [], expr: ELitU32 0, ty: TU32 }
  else case lookupBuiltinConst qIdent of
    Just constExpr -> pure { stmts: [], expr: constExpr, ty: TF32 }
    Nothing -> do
      -- Check if it's a nullary ADT constructor (e.g., `Nothing`, `Red`).
      -- Prefer `expectedTy` first so polymorphic ADTs (`Maybe A` vs `Maybe B`) resolve unambiguously.
      reg <- gets _.registry
      let
        ctorFqn = qualToFqn qIdent
        Ident ctorName = unwrapQualIdent qIdent
      case expectedTy of
        Just (TStruct sName) -> case lookupStruct sName reg of
          Just info@{ kind: SumAdtStruct s } ->
            case Array.find (\c -> c.name == ctorName) s.constructors of
              Just c -> constructSumCtor info c.tag []
              Nothing -> lookupFallback reg ctorFqn
          Just info@{ kind: ProductAdtStruct p } | p.ctorName == ctorName ->
            constructAdtFromInfo [] info ctorName []
          _ -> lookupFallback reg ctorFqn
        _ -> lookupFallback reg ctorFqn
  where
  lookupFallback reg ctorFqn =
    case lookupSumCtor ctorFqn reg of
      Just { structInfo, ctorIndex } ->
        constructSumCtor structInfo ctorIndex []
      Nothing ->
        case lookupProductCtor ctorFqn reg of
          Just info -> constructAdtFromInfo [] info (let Ident n = unwrapQualIdent qIdent in n) []
          Nothing -> callZeroArgFn qIdent

callZeroArgFn :: Qualified Ident -> CG LoweredExpr
callZeroArgFn qIdent = do
  sig <- ensureFunction qIdent
  if Array.null sig.params then
    pure { stmts: [], expr: ECall sig.wgslName [], ty: sig.ret }
  else
    failCG ("Function '" <> showQual qIdent <> "' used as a first-class value without arguments (unsupported in WGSL).")

lowerApp :: Scope -> Maybe WgslType -> NeutralExpr -> CG LoweredExpr
lowerApp scope expectedTy expr = do
  let Tuple headExpr argExprs = collectAppSpine expr
  case stripTypeExpr headExpr of
    NeutralExpr (Var qIdent) ->
      case lookupBuiltin qIdent of
        Just BuiltinSeq -> case argExprs of
          [ effExpr, contExpr ] -> do
            effStmts <- lowerEffectExpr scope effExpr
            res <- lowerExpr scope expectedTy contExpr
            pure (res { stmts = effStmts <> res.stmts })
          _ -> failCG "Purwgsl.Atomic.doAtomic expected 2 arguments."
        Just (BuiltinOverride ovTy) -> case argExprs of
          [ nameArg, defArg ] -> do
            ovName <- case stripTypeExpr nameArg of
              NeutralExpr (Lit (LitString s)) -> pure (sanitizeIdent s)
              _ -> failCG "Purwgsl.Override first argument must be a compile-time String literal."
            defLowered <- lowerExpr scope (Just ovTy) defArg
            stOv <- get
            when (not (Set.member ovName stOv.overrideSet)) $
              modify_ (\s -> s
                { overrides = Array.snoc s.overrides { name: ovName, ty: ovTy, defaultExpr: defLowered.expr }
                , overrideSet = Set.insert ovName s.overrideSet
                })
            pure { stmts: [], expr: EVar ovName, ty: ovTy }
          _ -> failCG "Purwgsl.Override expected 2 arguments (name literal, default literal)."
        Just lowering -> lowerBuiltinCall scope lowering argExprs
        Nothing -> do
          -- Check if callee is an ADT constructor call (preferring expectedTy for polymorphic ADTs)
          reg <- gets _.registry
          let
            ctorFqn = qualToFqn qIdent
            Ident ctorName = unwrapQualIdent qIdent
            matchedByExpected = case expectedTy of
              Just (TStruct sName) -> case lookupStruct sName reg of
                Just info@{ kind: SumAdtStruct s } ->
                  if Array.any (\c -> c.name == ctorName) s.constructors then Just info else Nothing
                Just info@{ kind: ProductAdtStruct p } | p.ctorName == ctorName -> Just info
                _ -> Nothing
              _ -> Nothing
          case matchedByExpected of
            Just info -> do
              loweredArgs <- traverse (lowerExpr scope Nothing) argExprs
              let preStmts = Array.concatMap _.stmts loweredArgs
              constructAdtFromInfo preStmts info ctorName (map _.expr loweredArgs)
            Nothing -> case lookupSumCtor ctorFqn reg of
              Just { structInfo, ctorIndex } -> do
                loweredArgs <- traverse (lowerExpr scope Nothing) argExprs
                let preStmts = Array.concatMap _.stmts loweredArgs
                res <- constructSumCtor structInfo ctorIndex (map _.expr loweredArgs)
                pure (res { stmts = preStmts <> res.stmts })
              Nothing -> case lookupProductCtor ctorFqn reg of
                Just info -> do
                  loweredArgs <- traverse (lowerExpr scope Nothing) argExprs
                  let preStmts = Array.concatMap _.stmts loweredArgs
                  constructAdtFromInfo preStmts info ctorName (map _.expr loweredArgs)
                Nothing -> do
                  let
                    indexedArgs = Array.mapWithIndex Tuple argExprs
                    storageBindings = Array.mapMaybe
                      (\(Tuple idx a) -> Tuple idx <<< _.name <$> lookupStorageBinding scope a)
                      indexedArgs
                    storageIndices = Set.fromFoldable (map (\(Tuple idx _) -> idx) storageBindings)
                  sig <- ensureFunctionSpec qIdent storageBindings
                  when (Array.length argExprs /= Array.length sig.params) $
                    failCG ("Partial application of '" <> showQual qIdent <> "' (expected " <> show (Array.length sig.params) <> " args, got " <> show (Array.length argExprs) <> ") is not supported in WGSL.")
                  let
                    runtimePairs = Array.mapMaybe
                      (\(Tuple idx (Tuple a pTy)) ->
                        if Set.member idx storageIndices then Nothing
                        else Just (Tuple a pTy)
                      )
                      (Array.mapWithIndex Tuple (Array.zip argExprs sig.params))
                  loweredArgs <- traverse
                    (\(Tuple a pTy) -> lowerExpr scope (Just pTy) a)
                    runtimePairs
                  let preStmts = Array.concatMap _.stmts loweredArgs
                  pure { stmts: preStmts, expr: ECall sig.wgslName (map _.expr loweredArgs), ty: sig.ret }
    _ ->
      failCG ("Unsupported indirect/closure function call in WGSL (callee is not a static function).")

lowerBuiltinCall :: Scope -> BuiltinLowering -> Array NeutralExpr -> CG LoweredExpr
lowerBuiltinCall scope lowering argExprs = do
  lowered <- traverse (lowerExpr scope Nothing) argExprs
  let
    preStmts = Array.concatMap _.stmts lowered
    es = map _.expr lowered
    ts = map _.ty lowered
  case lowering of
    BuiltinFn wgslFn arity -> do
      when (Array.length es /= arity) $
        failCG ("WGSL builtin '" <> wgslFn <> "' expected " <> show arity <> " arguments, got " <> show (Array.length es))
      let
        retTy = case wgslFn of
          "vec2<f32>" -> TVec2
          "vec3<f32>" -> TVec3
          "vec4<f32>" -> TVec4
          "vec2<i32>" -> TVec2i
          "vec2<u32>" -> TVec2u
          "mat3x3<f32>" -> TMat3
          "mat4x4<f32>" -> TMat4
          "dot" -> TF32
          "length" -> TF32
          "cross" -> TVec3
          _ -> fromMaybe TF32 (Array.head ts)
      pure { stmts: preStmts, expr: ECall wgslFn es, ty: retTy }

    BuiltinUnary op -> case es, ts of
      [ a ], [ t1 ] -> pure { stmts: preStmts, expr: EUnary op a, ty: t1 }
      _, _ -> failCG ("WGSL unary op '" <> op <> "' expected 1 argument.")

    BuiltinBinOp op -> case es, ts of
      [ a, b ], [ t1, _ ] -> pure { stmts: preStmts, expr: EBinOp op a b, ty: t1 }
      _, _ -> failCG ("WGSL binary op '" <> op <> "' expected 2 arguments.")

    BuiltinMatVecMul retTy -> case es of
      [ m, v ] -> pure { stmts: preStmts, expr: EBinOp "*" m v, ty: retTy }
      _ -> failCG "WGSL matrix-vector multiply expected 2 arguments."

    BuiltinScale -> case es, ts of
      [ s, v ], [ _, vTy ] -> pure { stmts: preStmts, expr: EBinOp "*" v s, ty: vTy }
      _, _ -> failCG "WGSL scale expected 2 arguments (scalar, vector)."

    BuiltinField field -> case es of
      [ v ] -> pure { stmts: preStmts, expr: EField v field, ty: TF32 }
      _ -> failCG ("WGSL field accessor '." <> field <> "' expected 1 argument.")

    BuiltinIntField field -> case es of
      [ v ] -> pure { stmts: preStmts, expr: EField v field, ty: TI32 }
      _ -> failCG ("WGSL int field accessor '." <> field <> "' expected 1 argument.")

    BuiltinUintFieldToInt field -> case es of
      [ v ] -> pure { stmts: preStmts, expr: ECall "i32" [ EField v field ], ty: TI32 }
      _ -> failCG ("WGSL uint field accessor '." <> field <> "' expected 1 argument.")

    BuiltinVec2uCtor -> case es of
      [ a, b ] -> pure { stmts: preStmts, expr: ECall "vec2<u32>" [ ECall "u32" [ a ], ECall "u32" [ b ] ], ty: TVec2u }
      _ -> failCG "WGSL vec2u expected 2 arguments."

    BuiltinVec3uCtor -> case es of
      [ a, b, c ] -> pure { stmts: preStmts, expr: ECall "vec3<u32>" [ ECall "u32" [ a ], ECall "u32" [ b ], ECall "u32" [ c ] ], ty: TVec3u }
      _ -> failCG "WGSL vec3u expected 3 arguments."

    BuiltinPack4x8Unorm -> case es of
      [ v ] -> pure { stmts: preStmts, expr: ECall "bitcast<i32>" [ ECall "pack4x8unorm" [ v ] ], ty: TI32 }
      _ -> failCG "WGSL pack4x8unorm expected 1 Vec4 argument."

    BuiltinSampleLevel -> case es of
      [ tex, smp, coord ] -> pure { stmts: preStmts, expr: ECall "textureSampleLevel" [ tex, smp, coord, ELitF32 0.0 ], ty: TVec4 }
      _ -> failCG "WGSL Purwgsl.Texture.sample2D/3D expected 3 arguments (texture, sampler, coord)."

    BuiltinTexLoad2D -> case es of
      [ tex, coord ] ->
        let
          zero2i = ECall "vec2<i32>" [ ELitI32 0, ELitI32 0 ]
          one2i = ECall "vec2<i32>" [ ELitI32 1, ELitI32 1 ]
          maxCoord = EBinOp "-" (ECall "vec2<i32>" [ ECall "textureDimensions" [ tex ] ]) one2i
          clamped = ECall "clamp" [ coord, zero2i, maxCoord ]
        in
          pure { stmts: preStmts, expr: ECall "textureLoad" [ tex, clamped, ELitI32 0 ], ty: TVec4 }
      _ -> failCG "WGSL Purwgsl.Texture.load2D expected 2 arguments (texture, coord)."

    BuiltinTexDims dim -> case es of
      [ tex ] ->
        if dim == 2 then pure { stmts: preStmts, expr: ECall "vec2<i32>" [ ECall "textureDimensions" [ tex ] ], ty: TVec2i }
        else pure { stmts: preStmts, expr: ECall "vec3<i32>" [ ECall "textureDimensions" [ tex ] ], ty: TVec3i }
      _ -> failCG "WGSL Purwgsl.Texture.dimensions expected 1 texture argument."

    BuiltinFixedArrayCtor -> case es, ts of
      [ arr ], [ arrTy@(TArray _ (Just _)) ] ->
        pure { stmts: preStmts, expr: arr, ty: arrTy }
      _, _ ->
        failCG "WGSL Purwgsl.FixedArray.fromArray expects a fixed-size array literal."

    BuiltinFixedArrayIndex -> case argExprs, es, ts of
      [ arrArg, _ ], [ arr, idx ], [ arrTy@(TArray elemTy (Just n)), _ ] ->
        let
          clampedIdx = ECall "u32" [ ECall "clamp" [ idx, ELitI32 0, ELitI32 (n - 1) ] ]
          isVarLocal = case stripTypeExpr arrArg of
            NeutralExpr (Local _ lvl) -> case Map.lookup lvl scope.locals of
              Just info -> info.isVar
              Nothing -> false
            _ -> false
        in
          if isVarLocal then
            pure { stmts: preStmts, expr: EIndex arr clampedIdx, ty: elemTy }
          else do
            tmpArr <- freshTemp "fa"
            pure
              { stmts: preStmts <> [ SVar tmpArr (Just arrTy) (Just arr) ]
              , expr: EIndex (EVar tmpArr) clampedIdx
              , ty: elemTy
              }
      _, _, _ -> failCG "WGSL Purwgsl.FixedArray.at expected 2 arguments (FixedArray n a, Int)."

    BuiltinFixedArrayLength -> case ts of
      [ TArray _ (Just n) ] ->
        pure { stmts: preStmts, expr: ELitI32 n, ty: TI32 }
      _ -> failCG "WGSL Purwgsl.FixedArray.length expected 1 FixedArray argument."

    BuiltinSafeNormalize n -> case es of
      [ v ] -> do
        if n == 2 then do
          modify_ (\s -> s { needSafeNorm2 = true })
          pure { stmts: preStmts, expr: ECall "purwgsl_normalize2" [ v ], ty: TVec2 }
        else do
          modify_ (\s -> s { needSafeNorm3 = true })
          pure { stmts: preStmts, expr: ECall "purwgsl_normalize3" [ v ], ty: TVec3 }
      _ -> failCG "WGSL normalize expected 1 argument."

    BuiltinCast target -> case es of
      [ x ] ->
        let retTy = if target == "f32" then TF32 else if target == "i32" then TI32 else TU32
        in pure { stmts: preStmts, expr: ECall target [ x ], ty: retTy }
      _ -> failCG ("WGSL cast '" <> target <> "' expected 1 argument.")

    BuiltinBitcast target -> case es of
      [ x ] ->
        let retTy = if target == "f32" then TF32 else if target == "i32" then TI32 else TU32
        in pure { stmts: preStmts, expr: ECall ("bitcast<" <> target <> ">") [ x ], ty: retTy }
      _ -> failCG ("WGSL bitcast<" <> target <> "> expected 1 argument.")

    BuiltinFloorToInt -> case es of
      [ x ] -> pure { stmts: preStmts, expr: ECall "i32" [ ECall "floor" [ x ] ], ty: TI32 }
      _ -> failCG "WGSL Data.Int.floor expected 1 argument."

    BuiltinArrayLength -> case es, ts of
      [ EVar "wg_shared" ], _ -> do
        wt <- gets _.workgroupTotal
        pure { stmts: preStmts, expr: ELitI32 wt, ty: TI32 }
      [ _ ], [ TArray _ (Just n) ] ->
        pure { stmts: preStmts, expr: ELitI32 n, ty: TI32 }
      [ arr ], _ -> pure { stmts: preStmts, expr: ECall "i32" [ ECall "arrayLength" [ ERef arr ] ], ty: TI32 }
      _, _ -> failCG "WGSL Purwgsl.Buffer.length expected 1 argument."

    BuiltinArrayIndex -> case es, ts of
      [ arr, idx ], [ arrTy, idxTy ] ->
        let
          elemTy = case arrTy of
            TArray el _ -> el
            _ -> TF32
          idxExpr = if idxTy == TI32 then ECall "u32" [ idx ] else idx
        in
          pure { stmts: preStmts, expr: EIndex arr idxExpr, ty: elemTy }
      _, _ -> failCG "WGSL Purwgsl.Buffer.index expected 2 arguments."

    BuiltinAtomicLoad isU32 -> case es of
      [ buf, idx ] ->
        let
          ptr = ERef (EIndex buf (ECall "u32" [ idx ]))
          call = ECall "atomicLoad" [ ptr ]
          outExpr = if isU32 then ECall "i32" [ call ] else call
        in
          pure { stmts: preStmts, expr: outExpr, ty: TI32 }
      _ -> failCG "WGSL Purwgsl.Atomic.load expected 2 arguments (buffer, index)."

    BuiltinAtomicStore isU32 -> case es of
      [ buf, idx, val ] ->
        let
          ptr = ERef (EIndex buf (ECall "u32" [ idx ]))
          valExpr = if isU32 then ECall "u32" [ val ] else val
          storeStmt = SExpr (ECall "atomicStore" [ ptr, valExpr ])
        in
          pure { stmts: Array.snoc preStmts storeStmt, expr: ELitU32 0, ty: TU32 }
      _ -> failCG "WGSL Purwgsl.Atomic.store expected 3 arguments (buffer, index, value)."

    BuiltinAtomicOp opName isU32 -> case es of
      [ buf, idx, val ] ->
        let
          ptr = ERef (EIndex buf (ECall "u32" [ idx ]))
          valExpr = if isU32 then ECall "u32" [ val ] else val
          call = ECall opName [ ptr, valExpr ]
          outExpr = if isU32 then ECall "i32" [ call ] else call
        in
          pure { stmts: preStmts, expr: outExpr, ty: TI32 }
      _ -> failCG ("WGSL Purwgsl.Atomic." <> opName <> " expected 3 arguments (buffer, index, value).")

    BuiltinAtomicCas isU32 returnExchanged -> case es of
      [ buf, idx, cmp, val ] ->
        let
          ptr = ERef (EIndex buf (ECall "u32" [ idx ]))
          cmpExpr = if isU32 then ECall "u32" [ cmp ] else cmp
          valExpr = if isU32 then ECall "u32" [ val ] else val
          call = ECall "atomicCompareExchangeWeak" [ ptr, cmpExpr, valExpr ]
        in
          if returnExchanged then
            pure { stmts: preStmts, expr: EField call "exchanged", ty: TBool }
          else
            let
              oldExpr = EField call "old_value"
              outExpr = if isU32 then ECall "i32" [ oldExpr ] else oldExpr
            in
              pure { stmts: preStmts, expr: outExpr, ty: TI32 }
      _ -> failCG "WGSL Purwgsl.Atomic.cas expected 4 arguments (buffer, index, compare, value)."

    BuiltinSeq ->
      failCG "Purwgsl.Atomic.doAtomic must be fully applied with 2 arguments."

    BuiltinUIntOp op retTy -> case es of
      [ a, b ] -> pure { stmts: preStmts, expr: EBinOp op a b, ty: retTy }
      _ -> failCG ("WGSL UInt operator '" <> op <> "' expected 2 arguments.")

    BuiltinUIntFn fnName arity retTy ->
      if Array.length es == arity then
        pure { stmts: preStmts, expr: ECall fnName es, ty: retTy }
      else
        failCG ("WGSL UInt builtin '" <> fnName <> "' expected " <> show arity <> " arguments.")

    BuiltinOverride _ ->
      failCG "Purwgsl.Override must be fully applied with 2 arguments."

lowerCtorSaturated
  :: Scope
  -> Maybe WgslType
  -> Qualified Ident
  -> ConstructorType
  -> String
  -> Array (Tuple String NeutralExpr)
  -> CG LoweredExpr
lowerCtorSaturated scope expectedTy qIdent ctorType ctorName fieldPairs = do
  lowered <- traverse (\(Tuple _ e) -> lowerExpr scope Nothing e) fieldPairs
  let
    preStmts = Array.concatMap _.stmts lowered
    argExprs = map _.expr lowered
    fqn = qualToFqn qIdent
  case fqn of
    "Purwgsl.Vec.Vec2" -> pure { stmts: preStmts, expr: ECall "vec2<f32>" argExprs, ty: TVec2 }
    "Purwgsl.Vec.Vec3" -> pure { stmts: preStmts, expr: ECall "vec3<f32>" argExprs, ty: TVec3 }
    "Purwgsl.Vec.Vec4" -> pure { stmts: preStmts, expr: ECall "vec4<f32>" argExprs, ty: TVec4 }
    "Purwgsl.Vec.Vec2i" -> pure { stmts: preStmts, expr: ECall "vec2<i32>" argExprs, ty: TVec2i }
    "Purwgsl.Vec.Vec2u" -> case argExprs of
      [ a, b ] -> pure { stmts: preStmts, expr: ECall "vec2<u32>" [ ECall "u32" [ a ], ECall "u32" [ b ] ], ty: TVec2u }
      _ -> failCG "Purwgsl.Vec.Vec2u expected 2 arguments."
    "Purwgsl.Vec.Vec3i" -> pure { stmts: preStmts, expr: ECall "vec3<i32>" argExprs, ty: TVec3i }
    "Purwgsl.Vec.Vec3u" -> case argExprs of
      [ a, b, c ] -> pure { stmts: preStmts, expr: ECall "vec3<u32>" [ ECall "u32" [ a ], ECall "u32" [ b ], ECall "u32" [ c ] ], ty: TVec3u }
      _ -> failCG "Purwgsl.Vec.Vec3u expected 3 arguments."
    "Purwgsl.Mat.Mat3" -> pure { stmts: preStmts, expr: ECall "mat3x3<f32>" argExprs, ty: TMat3 }
    "Purwgsl.Mat.Mat4" -> pure { stmts: preStmts, expr: ECall "mat4x4<f32>" argExprs, ty: TMat4 }
    "Purwgsl.FixedArray.FixedArray" -> case lowered of
      [ single ] -> pure { stmts: preStmts, expr: single.expr, ty: single.ty }
      _ -> failCG "Purwgsl.FixedArray.FixedArray expected 1 array argument."
    _ -> do
      reg <- gets _.registry
      if Set.member fqn reg.newtypeCtors then
        case lowered of
          [ single ] -> pure { stmts: preStmts, expr: single.expr, ty: single.ty }
          _ -> failCG ("Newtype constructor '" <> fqn <> "' expected 1 argument.")
      else case expectedTy of
        Just (TStruct sName) -> case lookupStruct sName reg of
          Just info -> constructAdtFromInfo preStmts info ctorName argExprs
          Nothing -> failCG ("Unknown ADT struct in CtorSaturated: " <> sName)
        _ -> case ctorType of
          SumType -> case lookupSumCtor fqn reg of
            Just { structInfo, ctorIndex } -> do
              res <- constructSumCtor structInfo ctorIndex argExprs
              pure (res { stmts = preStmts <> res.stmts })
            Nothing -> failCG ("Unregistered sum ADT constructor: " <> fqn)
          ProductType -> case Map.lookup fqn reg.ctorToStruct >>= (\e -> Map.lookup e.structName reg.structs) of
            Just info -> constructAdtFromInfo preStmts info ctorName argExprs
            Nothing -> failCG ("Unregistered product ADT constructor: " <> fqn)

constructAdtFromInfo :: Array WgslStmt -> StructInfo -> String -> Array WgslExpr -> CG LoweredExpr
constructAdtFromInfo preStmts info ctorName argExprs = case info.kind of
  ProductAdtStruct p ->
    let
      encoded =
        if Array.null argExprs then [ ELitU32 0 ]
        else Array.zipWith encodeStructField p.fields argExprs
    in
      pure { stmts: preStmts, expr: ECall info.name encoded, ty: TStruct info.name }
  SumAdtStruct s ->
    case Array.find (\c -> c.name == ctorName) s.constructors of
      Just c -> do
        res <- constructSumCtor info c.tag argExprs
        pure (res { stmts = preStmts <> res.stmts })
      Nothing -> failCG ("Constructor '" <> ctorName <> "' not found in sum struct " <> info.name)
  RecordStruct _ ->
    failCG ("Expected ADT struct for constructor '" <> ctorName <> "', got record " <> info.name)

constructSumCtor :: StructInfo -> Int -> Array WgslExpr -> CG LoweredExpr
constructSumCtor info ctorTag argExprs = case info.kind of
  SumAdtStruct s ->
    let
      payloadArgs = Array.concatMap
        (\c ->
          if c.tag == ctorTag then
            Array.zipWith encodeStructField c.fields argExprs
          else
            map (\f -> zeroExprForType f.ty) c.fields
        )
        s.constructors
      allArgs = Array.cons (ELitU32 ctorTag) payloadArgs
    in
      pure { stmts: [], expr: ECall info.name allArgs, ty: TStruct info.name }
  _ -> failCG ("Expected SumAdtStruct for " <> info.name)

lowerAccessor :: Scope -> Maybe WgslType -> NeutralExpr -> BackendAccessor -> CG LoweredExpr
lowerAccessor scope _ targetExpr acc = do
  target <- lowerExpr scope Nothing targetExpr
  case acc of
    GetProp propName -> case target.ty of
      TStruct sName -> do
        reg <- gets _.registry
        case lookupStruct sName reg of
          Just { kind: RecordStruct fields } ->
            case Array.find (\f -> f.psName == propName) fields of
              Just sf ->
                let decoded = decodeStructField sf (EField target.expr sf.wgslName)
                in pure { stmts: target.stmts, expr: decoded.expr, ty: decoded.ty }
              Nothing -> failCG ("Field '" <> propName <> "' not found in WGSL struct " <> sName)
          _ -> failCG ("Cannot access property '" <> propName <> "' on non-record struct " <> sName)
      _ -> failCG ("Cannot access property '" <> propName <> "' on non-struct value.")

    GetIndex idx ->
      let
        elemTy = case target.ty of
          TArray el _ -> el
          _ -> TF32
      in
        pure { stmts: target.stmts, expr: EIndex target.expr (ELitI32 idx), ty: elemTy }

    GetCtorField qCtor _ _ (Ident ctorName) _ fieldIdx -> do
      reg0 <- gets _.registry
      let ctorFqn = qualToFqn qCtor
      if Set.member ctorFqn reg0.newtypeCtors then
        pure target
      else case target.ty of
        TVec2 -> vecField target fieldIdx [ "x", "y" ]
        TVec3 -> vecField target fieldIdx [ "x", "y", "z" ]
        TVec4 -> vecField target fieldIdx [ "x", "y", "z", "w" ]
        TVec2i -> case Array.index [ "x", "y" ] fieldIdx of
          Just axis -> pure { stmts: target.stmts, expr: EField target.expr axis, ty: TI32 }
          Nothing -> failCG ("Vec2i component index out of bounds: " <> show fieldIdx)
        TVec2u -> case Array.index [ "x", "y" ] fieldIdx of
          Just axis -> pure { stmts: target.stmts, expr: ECall "i32" [ EField target.expr axis ], ty: TI32 }
          Nothing -> failCG ("Vec2u component index out of bounds: " <> show fieldIdx)
        TVec3i -> case Array.index [ "x", "y", "z" ] fieldIdx of
          Just axis -> pure { stmts: target.stmts, expr: EField target.expr axis, ty: TI32 }
          Nothing -> failCG ("Vec3i component index out of bounds: " <> show fieldIdx)
        TVec3u -> case Array.index [ "x", "y", "z" ] fieldIdx of
          Just axis -> pure { stmts: target.stmts, expr: ECall "i32" [ EField target.expr axis ], ty: TI32 }
          Nothing -> failCG ("Vec3u component index out of bounds: " <> show fieldIdx)
        TStruct sName -> do
          reg <- gets _.registry
          case lookupStruct sName reg of
            Just { kind: ProductAdtStruct p } ->
              case Array.index p.fields fieldIdx of
                Just sf ->
                  let decoded = decodeStructField sf (EField target.expr sf.wgslName)
                  in pure { stmts: target.stmts, expr: decoded.expr, ty: decoded.ty }
                Nothing -> failCG ("Field index " <> show fieldIdx <> " out of bounds for product ADT " <> sName)
            Just { kind: SumAdtStruct s } ->
              case Array.find (\c -> c.name == ctorName) s.constructors of
                Just c -> case Array.index c.fields fieldIdx of
                  Just sf ->
                    let decoded = decodeStructField sf (EField target.expr sf.wgslName)
                    in pure { stmts: target.stmts, expr: decoded.expr, ty: decoded.ty }
                  Nothing -> failCG ("Field index " <> show fieldIdx <> " out of bounds for constructor " <> ctorName)
                Nothing -> failCG ("Constructor '" <> ctorName <> "' not found in sum ADT " <> sName)
            _ -> failCG ("Expected ADT struct for GetCtorField, got " <> sName)
        _ -> failCG ("Cannot extract constructor field '" <> ctorName <> "." <> show fieldIdx <> "' from non-ADT value.")
  where
  vecField target idx names = case Array.index names idx of
    Just axis -> pure { stmts: target.stmts, expr: EField target.expr axis, ty: TF32 }
    Nothing -> failCG ("Vector component index out of bounds: " <> show idx)

lowerUpdate :: Scope -> Maybe WgslType -> NeutralExpr -> Array (Prop NeutralExpr) -> CG LoweredExpr
lowerUpdate scope _ targetExpr props = do
  target <- lowerExpr scope Nothing targetExpr
  evaluated <- traverse
    (\(Prop k v) -> do
      r <- lowerExpr scope Nothing v
      pure (Tuple k r)
    )
    props
  let
    propStmts = Array.concatMap (\(Tuple _ r) -> r.stmts) evaluated
    updateMap = Map.fromFoldable (map (\(Tuple k r) -> Tuple k r.expr) evaluated)
  case target.ty of
    TStruct sName -> do
      reg <- gets _.registry
      case lookupStruct sName reg of
        Just { kind: RecordStruct fields } -> do
          { baseStmts, baseExpr } <- case target.expr of
            EVar _ -> pure { baseStmts: [], baseExpr: target.expr }
            _ -> do
              tmp <- freshTemp "rec"
              pure { baseStmts: [ SLet tmp (Just (TStruct sName)) target.expr ], baseExpr: EVar tmp }
          let
            args = map
              (\sf -> case Map.lookup sf.psName updateMap of
                Just newExpr -> encodeStructField sf newExpr
                Nothing -> EField baseExpr sf.wgslName
              )
              fields
          pure
            { stmts: target.stmts <> baseStmts <> propStmts
            , expr: ECall sName args
            , ty: TStruct sName
            }
        _ -> failCG ("Cannot update fields of non-record struct " <> sName)
    _ -> failCG "Cannot perform record update on non-struct value."

lowerPrimOp :: Scope -> Maybe WgslType -> BackendOperator NeutralExpr -> CG LoweredExpr
lowerPrimOp scope _ = case _ of
  Op1 op1 aExpr -> do
    a <- lowerExpr scope Nothing aExpr
    case op1 of
      OpBooleanNot -> pure { stmts: a.stmts, expr: EUnary "!" a.expr, ty: TBool }
      OpIntBitNot -> pure { stmts: a.stmts, expr: EUnary "~" a.expr, ty: TI32 }
      OpIntNegate -> pure { stmts: a.stmts, expr: EUnary "-" a.expr, ty: TI32 }
      OpNumberNegate -> pure { stmts: a.stmts, expr: EUnary "-" a.expr, ty: TF32 }
      OpArrayLength -> pure { stmts: a.stmts, expr: ECall "i32" [ ECall "arrayLength" [ ERef a.expr ] ], ty: TI32 }
      OpIsTag (Qualified _ (Ident ctorName)) -> case a.ty of
        TStruct sName -> do
          reg <- gets _.registry
          case lookupStruct sName reg of
            Just { kind: SumAdtStruct s } ->
              case Array.find (\c -> c.name == ctorName) s.constructors of
                Just c -> pure
                  { stmts: a.stmts
                  , expr: EBinOp "==" (EField a.expr "tag") (ELitU32 c.tag)
                  , ty: TBool
                  }
                Nothing -> failCG ("OpIsTag constructor '" <> ctorName <> "' not found in " <> sName)
            Just { kind: ProductAdtStruct _ } ->
              pure { stmts: a.stmts, expr: ELitBool true, ty: TBool }
            _ -> failCG ("OpIsTag on non-ADT struct " <> sName)
        TVec2 -> pure { stmts: a.stmts, expr: ELitBool true, ty: TBool }
        TVec3 -> pure { stmts: a.stmts, expr: ELitBool true, ty: TBool }
        TVec4 -> pure { stmts: a.stmts, expr: ELitBool true, ty: TBool }
        TVec2i -> pure { stmts: a.stmts, expr: ELitBool true, ty: TBool }
        TVec2u -> pure { stmts: a.stmts, expr: ELitBool true, ty: TBool }
        TVec3i -> pure { stmts: a.stmts, expr: ELitBool true, ty: TBool }
        TVec3u -> pure { stmts: a.stmts, expr: ELitBool true, ty: TBool }
        TMat3 -> pure { stmts: a.stmts, expr: ELitBool true, ty: TBool }
        TMat4 -> pure { stmts: a.stmts, expr: ELitBool true, ty: TBool }
        _ -> failCG ("OpIsTag '" <> ctorName <> "' applied to non-ADT value.")

  Op2 op2 aExpr bExpr -> do
    a <- lowerExpr scope Nothing aExpr
    b <- lowerExpr scope Nothing bExpr
    let stmts = a.stmts <> b.stmts
    case op2 of
      OpArrayIndex ->
        let
          elemTy = case a.ty of
            TArray el _ -> el
            _ -> TF32
          idxExpr = if b.ty == TI32 then ECall "u32" [ b.expr ] else b.expr
        in pure { stmts, expr: EIndex a.expr idxExpr, ty: elemTy }
      OpBooleanAnd -> pure { stmts, expr: EBinOp "&&" a.expr b.expr, ty: TBool }
      OpBooleanOr -> pure { stmts, expr: EBinOp "||" a.expr b.expr, ty: TBool }
      OpBooleanOrd ord -> pure { stmts, expr: EBinOp (ordOp ord) a.expr b.expr, ty: TBool }
      OpIntOrd ord -> pure { stmts, expr: EBinOp (ordOp ord) a.expr b.expr, ty: TBool }
      OpNumberOrd ord -> pure { stmts, expr: EBinOp (ordOp ord) a.expr b.expr, ty: TBool }
      OpIntNum num -> pure { stmts, expr: EBinOp (numOp num) a.expr b.expr, ty: TI32 }
      OpNumberNum num -> pure { stmts, expr: EBinOp (numOp num) a.expr b.expr, ty: TF32 }
      OpIntBitAnd -> pure { stmts, expr: EBinOp "&" a.expr b.expr, ty: TI32 }
      OpIntBitOr -> pure { stmts, expr: EBinOp "|" a.expr b.expr, ty: TI32 }
      OpIntBitXor -> pure { stmts, expr: EBinOp "^" a.expr b.expr, ty: TI32 }
      OpIntBitShiftLeft -> pure { stmts, expr: EBinOp "<<" a.expr (ECall "u32" [ b.expr ]), ty: TI32 }
      OpIntBitShiftRight -> pure { stmts, expr: EBinOp ">>" a.expr (ECall "u32" [ b.expr ]), ty: TI32 }
      OpIntBitZeroFillShiftRight ->
        pure
          { stmts
          , expr: ECall "bitcast<i32>" [ EBinOp ">>" (ECall "bitcast<u32>" [ a.expr ]) (ECall "u32" [ b.expr ]) ]
          , ty: TI32
          }
      OpStringAppend -> failCG "String concatenation is not supported in WGSL."
      OpStringOrd _ -> failCG "String comparison is not supported in WGSL."
      OpCharOrd _ -> failCG "Char comparison is not supported in WGSL."

numOp :: BackendOperatorNum -> String
numOp = case _ of
  OpAdd -> "+"
  OpSubtract -> "-"
  OpMultiply -> "*"
  OpDivide -> "/"
  OpMod -> "%"

ordOp :: BackendOperatorOrd -> String
ordOp = case _ of
  OpEq -> "=="
  OpNotEq -> "!="
  OpLt -> "<"
  OpLte -> "<="
  OpGt -> ">"
  OpGte -> ">="

-- | Infer the WGSL type of an expression using TAST `Typed` annotations and
-- | structural propagation.
inferExprWgslType :: Scope -> NeutralExpr -> CG WgslType
inferExprWgslType scope expr = case expr of
  NeutralExpr (Typed ty _) -> resolveTypeCG ty
  NeutralExpr (Syn.TypeApp inner _) -> inferExprWgslType scope inner
  NeutralExpr (Lit lit) -> case lit of
    LitNumber _ -> pure TF32
    LitInt _ -> pure TI32
    LitBoolean _ -> pure TBool
    _ -> failCG "Cannot infer WGSL type of unsupported literal."
  NeutralExpr (Local _ lvl) -> case Map.lookup lvl scope.locals of
    Just info -> pure info.ty
    Nothing -> failCG ("Unbound local during type inference at level " <> show (unwrap lvl))
  NeutralExpr (Let _ _ _ body) -> inferExprWgslType scope body
  NeutralExpr (Branch branches _) ->
    let Pair _ firstBody = NEA.head branches
    in inferExprWgslType scope firstBody
  NeutralExpr (LetRec _ _ body) -> inferExprWgslType scope body
  NeutralExpr (PrimOp op) -> case op of
    Op1 OpBooleanNot _ -> pure TBool
    Op1 (OpIsTag _) _ -> pure TBool
    Op1 OpIntBitNot _ -> pure TI32
    Op1 OpIntNegate _ -> pure TI32
    Op1 OpNumberNegate _ -> pure TF32
    Op1 OpArrayLength _ -> pure TI32
    Op2 (OpNumberNum _) _ _ -> pure TF32
    Op2 (OpIntNum _) _ _ -> pure TI32
    Op2 OpIntBitAnd _ _ -> pure TI32
    Op2 OpIntBitOr _ _ -> pure TI32
    Op2 OpIntBitXor _ _ -> pure TI32
    Op2 OpIntBitShiftLeft _ _ -> pure TI32
    Op2 OpIntBitShiftRight _ _ -> pure TI32
    Op2 OpIntBitZeroFillShiftRight _ _ -> pure TI32
    _ -> pure TBool
  _ -> do
    res <- lowerExpr scope Nothing expr
    pure res.ty

collectAppSpine :: NeutralExpr -> Tuple NeutralExpr (Array NeutralExpr)
collectAppSpine = go []
  where
  go acc (NeutralExpr syn) = case syn of
    Typed _ inner -> go acc inner
    Syn.TypeApp inner _ -> go acc inner
    App f args -> go (NEA.toArray args <> acc) f
    UncurriedApp f args -> go (args <> acc) f
    other -> Tuple (NeutralExpr other) acc

stripTypeExpr :: NeutralExpr -> NeutralExpr
stripTypeExpr (NeutralExpr syn) = case syn of
  Typed _ inner -> stripTypeExpr inner
  Syn.TypeApp inner _ -> stripTypeExpr inner
  other -> NeutralExpr other

qualToFqn :: Qualified Ident -> String
qualToFqn (Qualified mbMod (Ident name)) = case mbMod of
  Just (ModuleName m) -> m <> "." <> name
  Nothing -> name

unwrapQualIdent :: Qualified Ident -> Ident
unwrapQualIdent (Qualified _ i) = i

showQual :: Qualified Ident -> String
showQual = qualToFqn
