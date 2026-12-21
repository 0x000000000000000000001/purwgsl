module Purwgsl.CodeGen
  ( CompileConfig
  , CompileOutput
  , HelperCompileConfig
  , CompiledHelperFn
  , compileToWgsl
  , compileHelperFunction
  , desugarTopSelfTailRec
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
import Data.Maybe (Maybe(..), fromMaybe, isJust, isNothing, maybe)
import Data.Newtype (unwrap)
import Data.Set (Set)
import Data.Set as Set
import Data.String as String
import Data.String.Pattern (Pattern(..))
import Data.Traversable (traverse)
import Data.Tuple (Tuple(..))
import PureScript.Backend.Optimizer.Convert (BackendModule)
import PureScript.Backend.Optimizer.CoreFn (ConstructorType(..), ExprType(..), Ident(..), Literal(..), ModuleName(..), Prop(..), ProperName(..), Qualified(..))
import PureScript.Backend.Optimizer.Semantics (NeutralExpr(..))
import PureScript.Backend.Optimizer.Substitute (substituteExprType)
import PureScript.Backend.Optimizer.Syntax (BackendAccessor(..), BackendOperator(..), BackendOperator1(..), BackendOperator2(..), BackendOperatorNum(..), BackendOperatorOrd(..), BackendSyntax(Abs, Accessor, App, Branch, CtorDef, CtorSaturated, EffectBind, EffectDefer, EffectPure, Fail, Let, LetRec, Lit, Local, PrimEffect, PrimOp, PrimUndefined, Typed, UncurriedAbs, UncurriedApp, UncurriedEffectAbs, UncurriedEffectApp, Update, Var), Level(..), Pair(..))
import PureScript.Backend.Optimizer.Syntax as Syn
import Purwgsl.Builtins (BuiltinLowering(..), lookupBuiltin, lookupBuiltinConst)
import Purwgsl.Layout (LayoutBundle, MixedStageEntryMeta, MultiKernelEntryMeta, ShaderMeta(..), VertexAttrMeta, computeLayouts, emitLayoutJs)
import Purwgsl.Options (WorkgroupKernelSpec, WorkgroupSize)
import Purwgsl.Printer (printModule, printType)
import Purwgsl.Types (NewtypeInfo, StructFieldInfo, StructInfo, StructKind(..), TypeRegistry, emptyRegistry, extractFuncSignature, lookupCompactEnumCtor, lookupProductCtor, lookupRecordByFields, lookupStruct, lookupSumCtor, registerDataDecls, registerNamedRecord, registerNewtypes, resolveExprType, seedStandardDataDecls, setRegistryEmitNativeF64, setRegistryEnableF16, stripTypeWrappers)
import Purwgsl.WgslAst (WgslAddrSpace(..), WgslBinding, WgslExpr(..), WgslFn, WgslModule, WgslOverride, WgslStmt(..), WgslStruct, WgslType(..), sanitizeIdent, zeroExprForType)

type CompileConfig =
  { mainModule :: ModuleName
  , kernel :: Maybe String
  , kernels :: Array String
  , workgroupKernel :: Maybe WorkgroupKernelSpec
  , workgroupRounds :: Maybe Int
  , vertex :: Maybe String
  , fragment :: Maybe String
  , fragments :: Array String
  , workgroupSize :: WorkgroupSize
  , explicitWorkgroupSize :: Boolean
  , enableF16 :: Boolean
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

type HelperCompileConfig =
  { mainModule :: ModuleName
  , targetFn :: Qualified Ident
  , hasParams :: Boolean
  , withIndex :: Boolean
  , storageBindings :: Array (Tuple Int String)
  , capLenExprs :: Map String WgslExpr
  , enableF16 :: Boolean
  , emitNativeF64 :: Boolean
  , strictEuclideanInt :: Boolean
  , workgroupSize :: Int
  , paramsName :: String
  , itemName :: String
  , outItemName :: String
  }

type CompiledHelperFn =
  { wgslName :: String
  , params :: Array WgslType
  , ret :: WgslType
  , helpers :: Array WgslFn
  , emittedFns :: Array WgslFn
  , overrides :: Array WgslOverride
  , registry :: TypeRegistry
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
  , strictEuclideanInt :: Boolean
  , needIntDiv :: Boolean
  , needIntMod :: Boolean
  , workgroupTotal :: Int
  , overrides :: Array WgslOverride
  , overrideSet :: Set String
  , mainMod :: ModuleName
  , capLenExprs :: Map String WgslExpr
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

data HofArg
  = HofArgStorage LocalInfo
  | HofArgVal LocalInfo
  | HofArgHof HofValue

data HofHead
  = HofHeadGlobal (Qualified Ident)
  | HofHeadBuiltin (Qualified Ident) BuiltinLowering
  | HofHeadCtor (Qualified Ident)

data HofValue
  = HofLambda
      { params :: Array (Tuple (Maybe Ident) Level)
      , body :: NeutralExpr
      , capturedLocals :: Map Level LocalInfo
      , capturedHofs :: Map Level HofValue
      , capturedTypeSubst :: Map String ExprType
      }
  | HofPartial
      { head :: HofHead
      , args :: Array HofArg
      , typeArgs :: Array ExprType
      }
  | HofLoop
      { baseLvl :: Level
      , fnExpr :: NeutralExpr
      , capturedLocals :: Map Level LocalInfo
      , capturedHofs :: Map Level HofValue
      , capturedTypeSubst :: Map String ExprType
      }

type Scope =
  { locals :: Map Level LocalInfo
  , constInts :: Map Level Int
  , hofLocals :: Map Level HofValue
  , typeSubst :: Map String ExprType
  , hofDepth :: Int
  , usedNames :: Set String
  , tailLoop :: Maybe TailLoopTarget
  }

emptyScope :: Scope
emptyScope =
  { locals: Map.empty
  , constInts: Map.empty
  , hofLocals: Map.empty
  , typeSubst: Map.empty
  , hofDepth: 0
  , usedNames: Set.empty
  , tailLoop: Nothing
  }

applyTypeSubst :: Scope -> ExprType -> ExprType
applyTypeSubst scope ty =
  if Map.isEmpty scope.typeSubst then ty
  else substituteExprType scope.typeSubst ty

hasUnresolvedOrFunc :: ExprType -> Boolean
hasUnresolvedOrFunc = case _ of
  ForAll _ inner -> hasUnresolvedOrFunc inner
  ConstrainedType _ inner -> hasUnresolvedOrFunc inner
  Func _ _ -> true
  TypeVar _ -> true
  Array el -> hasUnresolvedOrFunc el
  ADT _ _ args -> Array.any hasUnresolvedOrFunc args
  Record (Row fs _) -> Array.any (\(Tuple _ t) -> hasUnresolvedOrFunc t) fs
  _ -> false

tryResolveTypeCG :: Scope -> ExprType -> CG (Maybe WgslType)
tryResolveTypeCG scope rawTy =
  let subst = applyTypeSubst scope rawTy
  in if hasUnresolvedOrFunc subst then pure Nothing
     else Just <$> resolveTypeCG subst

isFuncExprType :: ExprType -> Boolean
isFuncExprType ty = case stripTypeWrappers ty of
  Func _ _ -> true
  _ -> false

collectForAllVars :: ExprType -> Array String
collectForAllVars = case _ of
  ForAll vs inner -> vs <> collectForAllVars inner
  ConstrainedType _ inner -> collectForAllVars inner
  _ -> []

unifyExprTypes :: ExprType -> ExprType -> Map String ExprType
unifyExprTypes pat concrete = case stripTypeWrappers pat, stripTypeWrappers concrete of
  TypeVar v, c | not (hasUnresolvedOrFunc c) -> Map.singleton v c
  ADT f1 _ a1, ADT f2 _ a2 | f1 == f2 ->
    foldl (\m (Tuple x y) -> Map.union m (unifyExprTypes x y)) Map.empty (Array.zip a1 a2)
  Array a1, Array a2 -> unifyExprTypes a1 a2
  Func p1 r1, Func p2 r2 ->
    let mArgs = foldl (\m (Tuple x y) -> Map.union m (unifyExprTypes x y)) Map.empty (Array.zip p1 p2)
    in Map.union mArgs (unifyExprTypes r1 r2)
  Record (Row fs1 _), Record (Row fs2 _) ->
    let m2 = Map.fromFoldable fs2
    in foldl (\m (Tuple k t1) -> case Map.lookup k m2 of
         Just t2 -> Map.union m (unifyExprTypes t1 t2)
         Nothing -> m
       ) Map.empty fs1
  _, _ -> Map.empty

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
    initReg = setRegistryEnableF16 cfg.enableF16
      (registerNewtypes newtypes (foldl (\r m -> registerDataDecls m.name m.dataDecls r) (seedStandardDataDecls emptyRegistry) modules))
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
      , usedFnNames: Set.fromFoldable ([ "main", "vs_main", "fs_main" ] <> map sanitizeIdent cfg.kernels)
      , fnUsedNames: Set.empty
      , nextTemp: 0
      , needSafeNorm2: false
      , needSafeNorm3: false
      , strictEuclideanInt: false
      , needIntDiv: false
      , needIntMod: false
      , workgroupTotal: cfg.workgroupSize.x * cfg.workgroupSize.y * cfg.workgroupSize.z
      , overrides: []
      , overrideSet: Set.empty
      , mainMod: cfg.mainModule
      , capLenExprs: Map.empty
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
      , enables: if cfg.enableF16 then [ "f16" ] else []
      , overrides: finalState.overrides
      , structs: layoutBundle.wgslStructs <> result.extraStructs
      , bindings: result.bindings
      , functions: helpers <> finalState.emittedFns <> result.entrypoints
      }
    wgsl = printModule wgslModule
    layoutJs = emitLayoutJs (unwrap cfg.mainModule) result.shaderMeta result.bindings finalState.overrides layoutBundle finalState.registry
  Right { wgsl, layoutJs, layoutBundle, wgslModule }

-- | Compile a single pure helper function and its transitive callees without
-- | generating a top-level entrypoint or JS layout bridge. Used by `Purwgsl.Kernel`
-- | so host backends can embed WGSL compute kernels directly from in-memory PBO IR.
compileHelperFunction
  :: HelperCompileConfig
  -> Map (Qualified Ident) ExprType
  -> NewtypeInfo
  -> Array BackendModule
  -> Either String CompiledHelperFn
compileHelperFunction cfg rawTypes newtypes modules = do
  let
    initReg = setRegistryEmitNativeF64 cfg.emitNativeF64
      (setRegistryEnableF16 cfg.enableF16
        (registerNewtypes newtypes (foldl (\r m -> registerDataDecls m.name m.dataDecls r) (seedStandardDataDecls emptyRegistry) modules)))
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
      , usedFnNames: Set.fromFoldable [ "main", "vs_main", "fs_main", "purwgsl_int_div", "purwgsl_int_mod" ]
      , fnUsedNames: Set.empty
      , nextTemp: 0
      , needSafeNorm2: false
      , needSafeNorm3: false
      , strictEuclideanInt: cfg.strictEuclideanInt
      , needIntDiv: false
      , needIntMod: false
      , workgroupTotal: cfg.workgroupSize
      , overrides: []
      , overrideSet: Set.empty
      , mainMod: cfg.mainModule
      , capLenExprs: cfg.capLenExprs
      }
  Tuple fnSig finalState <- runStateT (compileHelperAction cfg) initState
  Right
    { wgslName: fnSig.wgslName
    , params: fnSig.params
    , ret: fnSig.ret
    , helpers: buildBuiltinHelpers finalState
    , emittedFns: finalState.emittedFns
    , overrides: finalState.overrides
    , registry: finalState.registry
    }
  where
  compileHelperAction c = do
    st0 <- get
    case Map.lookup c.targetFn st0.globalTypes of
      Just rawSig -> do
        let
          sig = extractFuncSignature rawSig
          storageSet = Set.fromFoldable (map (\(Tuple idx _) -> idx) c.storageBindings)
          nonStorageArgs = Array.mapMaybe
            (\(Tuple idx t) -> if Set.member idx storageSet then Nothing else Just t)
            (Array.mapWithIndex Tuple sig.args)
        case c.hasParams, c.withIndex, nonStorageArgs of
          true, true, [ paramsTy, _idxTy, itemTy ] -> do
            void (registerNamedRecordCG c.paramsName paramsTy)
            void (registerNamedRecordCG c.itemName itemTy)
            void (registerNamedRecordCG c.outItemName sig.ret)
          true, false, [ paramsTy, itemTy ] -> do
            void (registerNamedRecordCG c.paramsName paramsTy)
            void (registerNamedRecordCG c.itemName itemTy)
            void (registerNamedRecordCG c.outItemName sig.ret)
          true, false, [ paramsTy, _itemATy, _itemBTy ] -> do
            void (registerNamedRecordCG c.paramsName paramsTy)
            void (registerNamedRecordCG c.outItemName sig.ret)
          false, true, [ _idxTy, itemTy ] -> do
            void (registerNamedRecordCG c.itemName itemTy)
            void (registerNamedRecordCG c.outItemName sig.ret)
          false, false, [ itemTy ] -> do
            void (registerNamedRecordCG c.itemName itemTy)
            void (registerNamedRecordCG c.outItemName sig.ret)
          false, false, [ _itemATy, _itemBTy ] -> do
            void (registerNamedRecordCG c.outItemName sig.ret)
          _, _, _ -> pure unit
      Nothing -> pure unit
    ensureFunctionSpec c.targetFn c.storageBindings

-- | Convert a top-level self-tail-recursive function `f p1..pn = body` into a
-- | local tail-recursive `LetRec` (`\a1..an -> let rec __wgsl_self p1..pn = body[f -> __wgsl_self] in __wgsl_self a1..an`),
-- | unifying top-level and local tail recursion for WGSL `loop` lowering.
desugarTopSelfTailRec :: Qualified Ident -> NeutralExpr -> NeutralExpr
desugarTopSelfTailRec qFn expr =
  let
    peeled = peelLambdas expr
    arity = Array.length peeled.params
  in
    if arity == 0 then expr
    else
      let
        isSelfVar (NeutralExpr syn) = case syn of
          Typed _ inner -> isSelfVar inner
          Syn.TypeApp inner _ -> isSelfVar inner
          Var q -> q == qFn
          _ -> false
        peelAppChain e = case e of
          NeutralExpr (Typed _ inner) -> peelAppChain inner
          NeutralExpr (Syn.TypeApp inner _) -> peelAppChain inner
          NeutralExpr (App f as) ->
            let r = peelAppChain f
            in { head: r.head, args: r.args <> NEA.toArray as }
          NeutralExpr (UncurriedApp f as) -> { head: f, args: as }
          _ -> { head: e, args: [] }
        hasAnySelf (NeutralExpr syn) = case syn of
          Var q -> q == qFn
          Typed _ i -> hasAnySelf i
          Syn.TypeApp i _ -> hasAnySelf i
          App f as -> hasAnySelf f || Array.any hasAnySelf (NEA.toArray as)
          UncurriedApp f as -> hasAnySelf f || Array.any hasAnySelf as
          Abs _ b -> hasAnySelf b
          UncurriedAbs _ b -> hasAnySelf b
          Let _ _ v b -> hasAnySelf v || hasAnySelf b
          LetRec _ bs b -> Array.any (\(Tuple _ r) -> hasAnySelf r) (NEA.toArray bs) || hasAnySelf b
          Branch bs d -> Array.any (\(Pair c b) -> hasAnySelf c || hasAnySelf b) (NEA.toArray bs) || hasAnySelf d
          PrimOp (Op1 _ a) -> hasAnySelf a
          PrimOp (Op2 _ a b) -> hasAnySelf a || hasAnySelf b
          Accessor b _ -> hasAnySelf b
          Update b ps -> hasAnySelf b || Array.any (\(Prop _ v) -> hasAnySelf v) ps
          Lit (LitArray xs) -> Array.any hasAnySelf xs
          Lit (LitRecord ps) -> Array.any (\(Prop _ v) -> hasAnySelf v) ps
          CtorSaturated _ _ _ _ fs -> Array.any (\(Tuple _ v) -> hasAnySelf v) fs
          _ -> false
        selfId = Ident "__wgsl_self"
        selfLvl = Level (-9499)
        selfRef = NeutralExpr (Local (Just selfId) selfLvl)
        rewriteTail e@(NeutralExpr syn) = case syn of
          Typed ty inner -> map (\i' -> NeutralExpr (Typed ty i')) (rewriteTail inner)
          Syn.TypeApp inner ty -> map (\i' -> NeutralExpr (Syn.TypeApp i' ty)) (rewriteTail inner)
          Let mbId lvl val inner ->
            if hasAnySelf val then Nothing
            else map (\i' -> NeutralExpr (Let mbId lvl val i')) (rewriteTail inner)
          LetRec lvl bs inner ->
            if Array.any (\(Tuple _ r) -> hasAnySelf r) (NEA.toArray bs) then Nothing
            else map (\i' -> NeutralExpr (LetRec lvl bs i')) (rewriteTail inner)
          Branch bs def ->
            if Array.any (\(Pair c _) -> hasAnySelf c) (NEA.toArray bs) then Nothing
            else do
              bs' <- traverse (\(Pair c b) -> map (Pair c) (rewriteTail b)) bs
              def' <- rewriteTail def
              pure (NeutralExpr (Branch bs' def'))
          _ ->
            let ch = peelAppChain e
            in if isSelfVar ch.head && Array.length ch.args == arity && not (Array.any hasAnySelf ch.args) then
                 NEA.fromArray ch.args <#> \argsNe -> NeutralExpr (App selfRef argsNe)
               else if hasAnySelf e then Nothing
               else Just e
      in
        if not (hasAnySelf peeled.body) then expr
        else case rewriteTail peeled.body, NEA.fromArray peeled.params of
          Just rwBody, Just innerPsNe ->
            let
              outerPs = Array.mapWithIndex (\i (Tuple mbId _) -> Tuple mbId (Level (-9500 - i))) peeled.params
              outerRefs = map (\(Tuple mbId lvl) -> NeutralExpr (Local mbId lvl)) outerPs
            in case NEA.fromArray outerPs, NEA.fromArray outerRefs of
              Just outerPsNe, Just outerRefsNe ->
                let
                  innerAbs = NeutralExpr (Abs innerPsNe rwBody)
                  letRecE = NeutralExpr (LetRec selfLvl (NEA.singleton (Tuple selfId innerAbs)) (NeutralExpr (App selfRef outerRefsNe)))
                  fullAbs = NeutralExpr (Abs outerPsNe letRecE)
                in case peeled.outerType of
                  Just ty -> NeutralExpr (Typed ty fullAbs)
                  Nothing -> fullAbs
              _, _ -> expr
          _, _ -> expr

collectModuleExprs :: Map (Qualified Ident) NeutralExpr -> BackendModule -> Map (Qualified Ident) NeutralExpr
collectModuleExprs acc mod =
  foldl
    (\m group ->
      foldl (\m' (Tuple ident expr) ->
        let q = Qualified (Just mod.name) ident
        in Map.insert q (desugarTopSelfTailRec q expr) m'
      ) m group.bindings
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
    <> (if st.needIntDiv then [ euclideanIntDivFn ] else [])
    <> (if st.needIntMod then [ euclideanIntModFn ] else [])
  where
  minI32Expr = ECall "bitcast<i32>" [ EBinOp "<<" (ELitU32 1) (ELitU32 31) ]
  euclideanIntDivFn =
    { attrs: []
    , name: "purwgsl_int_div"
    , params:
        [ { name: "a", ty: TI32, builtin: Nothing }
        , { name: "b", ty: TI32, builtin: Nothing }
        ]
    , ret: TI32
    , retAttr: Nothing
    , body:
        [ SIf (EBinOp "==" (EVar "b") (ELitI32 0)) [ SReturn (Just (ELitI32 0)) ] []
        , SIf (EBinOp "&&" (EBinOp "==" (EVar "a") minI32Expr) (EBinOp "==" (EVar "b") (ELitI32 (-1))))
            [ SReturn (Just minI32Expr) ]
            []
        , SLet "q" (Just TI32) (EBinOp "/" (EVar "a") (EVar "b"))
        , SLet "r" (Just TI32) (EBinOp "%" (EVar "a") (EVar "b"))
        , SIf (EBinOp "<" (EVar "r") (ELitI32 0))
            [ SIf (EBinOp ">" (EVar "b") (ELitI32 0))
                [ SReturn (Just (EBinOp "-" (EVar "q") (ELitI32 1))) ]
                [ SReturn (Just (EBinOp "+" (EVar "q") (ELitI32 1))) ]
            ]
            []
        , SReturn (Just (EVar "q"))
        ]
    }
  euclideanIntModFn =
    { attrs: []
    , name: "purwgsl_int_mod"
    , params:
        [ { name: "a", ty: TI32, builtin: Nothing }
        , { name: "b", ty: TI32, builtin: Nothing }
        ]
    , ret: TI32
    , retAttr: Nothing
    , body:
        [ SIf (EBinOp "==" (EVar "b") (ELitI32 0)) [ SReturn (Just (ELitI32 0)) ] []
        , SIf (EBinOp "&&" (EBinOp "==" (EVar "a") minI32Expr) (EBinOp "==" (EVar "b") (ELitI32 (-1))))
            [ SReturn (Just (ELitI32 0)) ]
            []
        , SLet "r" (Just TI32) (EBinOp "%" (EVar "a") (EVar "b"))
        , SIf (EBinOp "<" (EVar "r") (ELitI32 0))
            [ SIf (EBinOp ">" (EVar "b") (ELitI32 0))
                [ SReturn (Just (EBinOp "+" (EVar "r") (EVar "b"))) ]
                [ SReturn (Just (EBinOp "-" (EVar "r") (EVar "b"))) ]
            ]
            []
        , SReturn (Just (EVar "r"))
        ]
    }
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

compileSingleKernel :: CompileConfig -> String -> CG ProgramResult
compileSingleKernel cfg kernelName = do
  let qKernel = Qualified (Just cfg.mainModule) (Ident kernelName)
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
          when (cfg.instanceName /= "Instance" && cfg.instanceName /= cfg.itemName) $
            void (registerNamedRecordCG cfg.instanceName sig.ret)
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

-- | Compile multiple `@compute` kernels from a single PureScript module into
-- | ONE shared WGSL shader module: structs, helpers, overrides, and compatible
-- | `@group(0) @binding(k)` buffers are emitted once and shared across all entrypoints.
compileMultiKernelProgram :: CompileConfig -> Array String -> CG ProgramResult
compileMultiKernelProgram cfg kernelNames = do
  acc <- foldl
    (\accM kName -> do
      st <- accM
      res <- compileSingleKernel cfg kName
      let
        epName = sanitizeIdent kName
        -- Unify this kernel's bindings with the module's shared binding table.
        -- Identical (name, addrSpace, ty) bindings reuse the exact same @binding(k);
        -- colliding names with a different type get a fresh slot and are renamed in the entrypoint.
        unified = foldl
          (\u b ->
            case Array.find (\ex -> ex.name == b.name && ex.addrSpace == b.addrSpace && ex.ty == b.ty && ex.group == b.group) u.bindings of
              Just ex ->
                u { usedSlots = Array.snoc u.usedSlots ex.binding }
              Nothing ->
                let
                  slotCollision = Array.any (\ex -> ex.group == b.group && ex.binding == b.binding) u.bindings
                  nameCollision = Array.any (\ex -> ex.name == b.name) u.bindings
                in
                  if not slotCollision && not nameCollision then
                    u
                      { bindings = Array.snoc u.bindings b
                      , usedSlots = Array.snoc u.usedSlots b.binding
                      , nextSlot = max u.nextSlot (b.binding + 1)
                      }
                  else
                    let
                      slot = u.nextSlot
                      freshName = if nameCollision then b.name <> "_" <> show slot else b.name
                      nb = b { binding = slot, name = freshName }
                    in
                      u
                        { bindings = Array.snoc u.bindings nb
                        , usedSlots = Array.snoc u.usedSlots slot
                        , nextSlot = slot + 1
                        , renames = if freshName /= b.name then Map.insert b.name freshName u.renames else u.renames
                        }
          )
          { bindings: st.bindings, usedSlots: [], nextSlot: st.nextSlot, renames: Map.empty }
          res.bindings
        renamedEntries = map (\fn -> renameVarsInFn unified.renames (fn { name = epName })) res.entrypoints
        entryMeta :: MultiKernelEntryMeta
        entryMeta = case res.shaderMeta of
          Just (ComputeShaderMeta m) ->
            { name: epName
            , mode: m.mode
            , workgroup: m.workgroup
            , dimensions: m.dimensions
            , paramsStruct: m.paramsStruct
            , itemStruct: m.itemStruct
            , bindings: unified.usedSlots
            }
          _ ->
            { name: epName
            , mode: "compute"
            , workgroup: cfg.workgroupSize
            , dimensions: if cfg.workgroupSize.z > 1 then 3 else if cfg.workgroupSize.y > 1 then 2 else 1
            , paramsStruct: Nothing
            , itemStruct: Nothing
            , bindings: unified.usedSlots
            }
      pure
        { extraStructs: st.extraStructs <> res.extraStructs
        , bindings: unified.bindings
        , entrypoints: st.entrypoints <> renamedEntries
        , uniformStructs: Set.union st.uniformStructs res.uniformStructs
        , entryMetas: Array.snoc st.entryMetas entryMeta
        , maxDims: max st.maxDims entryMeta.dimensions
        , nextSlot: unified.nextSlot
        }
    )
    (pure { extraStructs: [], bindings: [], entrypoints: [], uniformStructs: Set.empty, entryMetas: [], maxDims: 1, nextSlot: 0 })
    kernelNames
  pure
    { extraStructs: acc.extraStructs
    , bindings: acc.bindings
    , entrypoints: acc.entrypoints
    , uniformStructs: acc.uniformStructs
    , shaderMeta: Just (MultiComputeShaderMeta { entries: acc.entryMetas, maxDimensions: acc.maxDims })
    }

renameVarsInFn :: Map String String -> WgslFn -> WgslFn
renameVarsInFn renames fn =
  if Map.isEmpty renames then fn
  else fn { body = map (renameStmt renames) fn.body }
  where
  renameStmt m = case _ of
    SLet n t e -> SLet n t (renameExpr m e)
    SVar n t mbE -> SVar n t (map (renameExpr m) mbE)
    SAssign lhs rhs -> SAssign (renameExpr m lhs) (renameExpr m rhs)
    SIf c t e -> SIf (renameExpr m c) (map (renameStmt m) t) (map (renameStmt m) e)
    SSwitch s arms def -> SSwitch (renameExpr m s) (map (\(Tuple ts bs) -> Tuple ts (map (renameStmt m) bs)) arms) (map (renameStmt m) def)
    SLoop bs -> SLoop (map (renameStmt m) bs)
    SBreak -> SBreak
    SContinue -> SContinue
    SReturn mbE -> SReturn (map (renameExpr m) mbE)
    SExpr e -> SExpr (renameExpr m e)
    SComment s -> SComment s
  renameExpr m = case _ of
    EVar n -> EVar (fromMaybe n (Map.lookup n m))
    EUnary op a -> EUnary op (renameExpr m a)
    EBinOp op a b -> EBinOp op (renameExpr m a) (renameExpr m b)
    ECall fnN args -> ECall fnN (map (renameExpr m) args)
    EField a f -> EField (renameExpr m a) f
    EIndex a i -> EIndex (renameExpr m a) (renameExpr m i)
    ERef a -> ERef (renameExpr m a)
    other -> other

-- | Unify a single stage's module-scope bindings into an accumulated binding table.
-- | Identical `(group, name, addrSpace, ty)` bindings share the exact same `@binding(k)`;
-- | colliding names with different types/address-spaces get a fresh slot and rename map.
unifyStageBindings
  :: { bindings :: Array WgslBinding, nextSlot :: Int }
  -> Array WgslBinding
  -> { bindings :: Array WgslBinding, usedSlots :: Array Int, nextSlot :: Int, renames :: Map String String }
unifyStageBindings st stageBindings =
  foldl
    (\u b ->
      case Array.find (\ex -> ex.name == b.name && ex.addrSpace == b.addrSpace && ex.ty == b.ty && ex.group == b.group) u.bindings of
        Just ex ->
          u { usedSlots = Array.snoc u.usedSlots ex.binding }
        Nothing ->
          let
            slotCollision = Array.any (\ex -> ex.group == b.group && ex.binding == b.binding) u.bindings
            nameCollision = Array.any (\ex -> ex.name == b.name) u.bindings
          in
            if not slotCollision && not nameCollision then
              u
                { bindings = Array.snoc u.bindings b
                , usedSlots = Array.snoc u.usedSlots b.binding
                , nextSlot = max u.nextSlot (b.binding + 1)
                }
            else
              let
                slot = u.nextSlot
                freshName = if nameCollision then b.name <> "_" <> show slot else b.name
                nb = b { binding = slot, name = freshName }
              in
                u
                  { bindings = Array.snoc u.bindings nb
                  , usedSlots = Array.snoc u.usedSlots slot
                  , nextSlot = slot + 1
                  , renames = if freshName /= b.name then Map.insert b.name freshName u.renames else u.renames
                  }
    )
    { bindings: st.bindings, usedSlots: [], nextSlot: st.nextSlot, renames: Map.empty }
    stageBindings

-- | Deduplicate extra structs (e.g. `PurwgslFullscreenVsOut`) by struct name.
mergeExtraStructs :: Array WgslStruct -> Array WgslStruct -> Array WgslStruct
mergeExtraStructs existing incoming =
  foldl
    (\acc s -> if Array.any (\x -> x.name == s.name) acc then acc else Array.snoc acc s)
    existing
    incoming

-- | Compile a mixed-stage single WGSL module uniting `@compute` kernels,
-- | paired `@vertex` + `@fragment` graphics stages, and fullscreen `@fragment` passes
-- | sharing all PureScript ADTs, structs, helpers, overrides, and deduplicated bindings.
compileMixedStageProgram :: CompileConfig -> CG ProgramResult
compileMixedStageProgram cfg = do
  let
    computeNames =
      if not (Array.null cfg.kernels) then cfg.kernels
      else Array.fromFoldable cfg.kernel
    graphicsPair = case cfg.vertex, cfg.fragment of
      Just vs, Just fs -> Just { vs, fs }
      _, _ -> Nothing
    fullscreenFrags =
      cfg.fragments
        <> (case cfg.vertex, cfg.fragment of
          Nothing, Just fs -> [ fs ]
          _, _ -> [])

  -- 1. Compile all @compute stages
  acc1 <- foldl
    (\accM kName -> do
      st <- accM
      res <- compileSingleKernel cfg kName
      let
        epName = sanitizeIdent kName
        unified = unifyStageBindings { bindings: st.bindings, nextSlot: st.nextSlot } res.bindings
        renamedEntries = map (\fn -> renameVarsInFn unified.renames (fn { name = epName })) res.entrypoints
        stageMeta :: MixedStageEntryMeta
        stageMeta = case res.shaderMeta of
          Just (ComputeShaderMeta m) ->
            { kind: "compute"
            , name: epName
            , entryPoint: Just epName
            , vertexEntryPoint: Nothing
            , fragmentEntryPoint: Nothing
            , paramsStruct: m.paramsStruct
            , itemStruct: m.itemStruct
            , workgroup: Just m.workgroup
            , dimensions: m.dimensions
            , bindings: unified.usedSlots
            }
          _ ->
            { kind: "compute"
            , name: epName
            , entryPoint: Just epName
            , vertexEntryPoint: Nothing
            , fragmentEntryPoint: Nothing
            , paramsStruct: Nothing
            , itemStruct: Nothing
            , workgroup: Just cfg.workgroupSize
            , dimensions: if cfg.workgroupSize.z > 1 then 3 else if cfg.workgroupSize.y > 1 then 2 else 1
            , bindings: unified.usedSlots
            }
      pure
        { extraStructs: mergeExtraStructs st.extraStructs res.extraStructs
        , bindings: unified.bindings
        , entrypoints: st.entrypoints <> renamedEntries
        , uniformStructs: Set.union st.uniformStructs res.uniformStructs
        , stages: Array.snoc st.stages stageMeta
        , maxDims: max st.maxDims stageMeta.dimensions
        , vertexStride: st.vertexStride
        , vertexAttrs: st.vertexAttrs
        , hasFullscreenVs: st.hasFullscreenVs
        , nextSlot: unified.nextSlot
        }
    )
    (pure
      { extraStructs: []
      , bindings: []
      , entrypoints: []
      , uniformStructs: Set.empty
      , stages: []
      , maxDims: 1
      , vertexStride: Nothing
      , vertexAttrs: []
      , hasFullscreenVs: false
      , nextSlot: 0
      }
    )
    computeNames

  -- 2. Compile optional paired @vertex + @fragment graphics stage
  acc2 <- case graphicsPair of
    Nothing -> pure acc1
    Just { vs, fs } -> do
      res <- compileSingleGraphics cfg vs fs
      let
        vsEp = sanitizeIdent vs <> "_vs"
        fsEp = sanitizeIdent fs <> "_fs"
        stageKey = sanitizeIdent fs
        unified = unifyStageBindings { bindings: acc1.bindings, nextSlot: acc1.nextSlot } res.bindings
        renamedEntries = map
          (\fn ->
            let
              fnName =
                if Array.elem "@vertex" fn.attrs then vsEp
                else if Array.elem "@fragment" fn.attrs then fsEp
                else fn.name
            in
              renameVarsInFn unified.renames (fn { name = fnName })
          )
          res.entrypoints
        { pStruct, vStride, vAttrs } = case res.shaderMeta of
          Just (GraphicsShaderMeta g) -> { pStruct: g.paramsStruct, vStride: Just g.vertexStride, vAttrs: g.vertexAttrs }
          _ -> { pStruct: Nothing, vStride: Nothing, vAttrs: [] }
        stageMeta :: MixedStageEntryMeta
        stageMeta =
          { kind: "graphics"
          , name: stageKey
          , entryPoint: Nothing
          , vertexEntryPoint: Just vsEp
          , fragmentEntryPoint: Just fsEp
          , paramsStruct: pStruct
          , itemStruct: Nothing
          , workgroup: Nothing
          , dimensions: 2
          , bindings: unified.usedSlots
          }
      pure
        { extraStructs: mergeExtraStructs acc1.extraStructs res.extraStructs
        , bindings: unified.bindings
        , entrypoints: acc1.entrypoints <> renamedEntries
        , uniformStructs: Set.union acc1.uniformStructs res.uniformStructs
        , stages: Array.snoc acc1.stages stageMeta
        , maxDims: acc1.maxDims
        , vertexStride: vStride
        , vertexAttrs: vAttrs
        , hasFullscreenVs: acc1.hasFullscreenVs
        , nextSlot: unified.nextSlot
        }

  -- 3. Compile all fullscreen @fragment passes (sharing ONE `@vertex fn vs_fullscreen`)
  acc3 <- foldl
    (\accM fragName -> do
      st <- accM
      let pName = sanitizeIdent fragName <> "Params"
      res <- compileSingleFragment cfg fragName pName true
      let
        fsEp = sanitizeIdent fragName <> "_fs"
        stageKey = sanitizeIdent fragName
        unified = unifyStageBindings { bindings: st.bindings, nextSlot: st.nextSlot } res.bindings
        filteredEntries = Array.concatMap
          (\fn ->
            if Array.elem "@vertex" fn.attrs then
              if st.hasFullscreenVs then [] else [ fn ]
            else if Array.elem "@fragment" fn.attrs then
              [ renameVarsInFn unified.renames (fn { name = fsEp }) ]
            else
              [ renameVarsInFn unified.renames fn ]
          )
          res.entrypoints
        pStruct = case res.shaderMeta of
          Just (FragmentShaderMeta f) -> f.paramsStruct
          _ -> Nothing
        stageMeta :: MixedStageEntryMeta
        stageMeta =
          { kind: "fragment"
          , name: stageKey
          , entryPoint: Nothing
          , vertexEntryPoint: Just "vs_fullscreen"
          , fragmentEntryPoint: Just fsEp
          , paramsStruct: pStruct
          , itemStruct: Nothing
          , workgroup: Nothing
          , dimensions: 2
          , bindings: unified.usedSlots
          }
      pure
        { extraStructs: mergeExtraStructs st.extraStructs res.extraStructs
        , bindings: unified.bindings
        , entrypoints: st.entrypoints <> filteredEntries
        , uniformStructs: Set.union st.uniformStructs res.uniformStructs
        , stages: Array.snoc st.stages stageMeta
        , maxDims: st.maxDims
        , vertexStride: st.vertexStride
        , vertexAttrs: st.vertexAttrs
        , hasFullscreenVs: true
        , nextSlot: unified.nextSlot
        }
    )
    (pure acc2)
    fullscreenFrags

  pure
    { extraStructs: acc3.extraStructs
    , bindings: acc3.bindings
    , entrypoints: acc3.entrypoints
    , uniformStructs: acc3.uniformStructs
    , shaderMeta: Just $ MixedStageShaderMeta
        { stages: acc3.stages
        , maxDimensions: acc3.maxDims
        , vertexStride: acc3.vertexStride
        , vertexAttrs: acc3.vertexAttrs
        }
    }

compileProgram :: CompileConfig -> Array BackendModule -> CG ProgramResult
compileProgram cfg modules =
  let
    hasCompute = not (Array.null cfg.kernels) || isJust cfg.kernel
    hasGraphics = isJust cfg.vertex && isJust cfg.fragment
    hasFrag = isJust cfg.fragment || not (Array.null cfg.fragments)
    isMixed =
      not (Array.null cfg.fragments)
        || (hasCompute && (hasGraphics || hasFrag))
  in
    if isMixed then
      compileMixedStageProgram cfg
    else if not (Array.null cfg.kernels) then
      compileMultiKernelProgram cfg cfg.kernels
    else
      compileProgramSingle cfg modules

-- | General resource-argument classifier for fragment shaders (both fullscreen & paired graphics):
-- | Recognizes `(Params ->)? (Texture2D | Texture3D | Sampler | Array T)* -> (Vec2 | Varyings) -> Vec4`.
classifyFragExprResources
  :: String
  -> Array ExprType
  -> { mbParams :: Maybe ExprType, storageBindings :: Array (Tuple Int String), mbLastArg :: Maybe ExprType }
classifyFragExprResources bufPrefix args =
  let
    n = Array.length args
    mbLast = Array.index args (n - 1)
    prefix = if n >= 1 then Array.take (n - 1) args else []
    isRes t = isTextureExprType t || isSamplerExprType t || (isStorageBufExprType t && not (isAtomicExprType t))
    splitParams = case Array.uncons prefix of
      Nothing -> { mbParams: Nothing, resIdxStart: 0, resArgs: [] }
      Just { head: h, tail: t } ->
        if isRes h then { mbParams: Nothing, resIdxStart: 0, resArgs: prefix }
        else { mbParams: Just h, resIdxStart: 1, resArgs: t }
    valid = Array.all isRes splitParams.resArgs
    assigned =
      if not valid then []
      else
        (foldl
          (\acc (Tuple i ty) ->
            let argIdx = splitParams.resIdxStart + i
            in
              if isTextureExprType ty then
                acc { out = Array.snoc acc.out (Tuple argIdx ("tex_" <> show acc.tIdx)), tIdx = acc.tIdx + 1 }
              else if isSamplerExprType ty then
                acc { out = Array.snoc acc.out (Tuple argIdx ("smp_" <> show acc.sIdx)), sIdx = acc.sIdx + 1 }
              else
                acc { out = Array.snoc acc.out (Tuple argIdx (bufPrefix <> show acc.bIdx)), bIdx = acc.bIdx + 1 }
          )
          { out: [], tIdx: 0, sIdx: 0, bIdx: 0 }
          (Array.mapWithIndex Tuple splitParams.resArgs)
        ).out
  in
    { mbParams: if valid then splitParams.mbParams else Nothing
    , storageBindings: assigned
    , mbLastArg: mbLast
    }

compileSingleGraphics :: CompileConfig -> String -> String -> CG ProgramResult
compileSingleGraphics cfg vsName fsName = do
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
      let
        sig = extractFuncSignature rawFs
        cls = classifyFragExprResources "buf_fs_" sig.args
      case cls.mbParams of
        Just pTy -> void (registerNamedRecordCG cfg.paramsName pTy)
        Nothing -> pure unit
      case cls.mbLastArg of
        Just vTy -> void (registerNamedRecordCG cfg.varyingsName vTy)
        Nothing -> pure unit
      pure cls.storageBindings
    Nothing -> pure []

  vsSig <- ensureFunctionSpec qVs initVsStorageBindings
  fsSig <- ensureFunctionSpec qFs initFsBindings
  buildGraphicsEntrypoints vsSig fsSig

compileSingleFragment :: CompileConfig -> String -> String -> Boolean -> CG ProgramResult
compileSingleFragment cfg fragName preferredParamsName useFullscreenName = do
  let qFrag = Qualified (Just cfg.mainModule) (Ident fragName)
  st0 <- get
  initFragBindings <- case Map.lookup qFrag st0.globalTypes of
    Just rawSig -> do
      let
        sig = extractFuncSignature rawSig
        cls = classifyFragExprResources "buf_" sig.args
      case cls.mbParams of
        Just pTy -> void (registerNamedRecordCG preferredParamsName pTy)
        Nothing -> pure unit
      pure cls.storageBindings
    Nothing -> pure []
  fnSig <- ensureFunctionSpec qFrag initFragBindings
  buildFragmentEntrypoints useFullscreenName fnSig

compileProgramSingle :: CompileConfig -> Array BackendModule -> CG ProgramResult
compileProgramSingle cfg modules = case cfg.workgroupKernel, cfg.kernel, cfg.vertex, cfg.fragment of
  Just wgSpec, _, _, _ ->
    compileWorkgroupProgram cfg wgSpec

  Nothing, Just kernelName, _, _ ->
    compileSingleKernel cfg kernelName

  Nothing, Nothing, Just vsName, Just fsName ->
    compileSingleGraphics cfg vsName fsName

  Nothing, Nothing, Nothing, Just fragName ->
    compileSingleFragment cfg fragName cfg.paramsName false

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
-- | Generalized fragment resource-argument classifier on resolved `WgslType`s:
-- | Accepts `(Params ->)? (Texture2D | Texture3D | Sampler | Array T)* -> LastTy -> Vec4`
-- | with arbitrary numbers of textures (`tex_0..`), samplers (`smp_0..`), and read-only storage arrays (`buf_0..`).
classifyFragWgslResources
  :: String
  -> Int
  -> Array WgslType
  -> Maybe
       { mbParamsTy :: Maybe WgslType
       , lastTy :: WgslType
       , resBindings :: Array WgslBinding
       , texBindings :: Array Int
       , texDimensions :: Array String
       , smpBindings :: Array Int
       }
classifyFragWgslResources bufPrefix startSlot params =
  let
    n = Array.length params
  in
    case Array.index params (n - 1) of
      Nothing -> Nothing
      Just lastTy ->
        let
          prefix = Array.take (n - 1) params
          isRes t = t == TTexture2D || t == TTexture3D || t == TSampler || (isStorageBufWgslType t && not (isAtomicWgslType t))
          split = case Array.uncons prefix of
            Nothing -> { mbParamsTy: Nothing, resTys: [] }
            Just { head: h, tail: t } ->
              if isRes h then { mbParamsTy: Nothing, resTys: prefix }
              else { mbParamsTy: Just h, resTys: t }
        in
          if not (Array.all isRes split.resTys) then
            Nothing
          else
            let
              built = foldl
                (\acc ty ->
                  let slot = acc.slot
                  in case ty of
                    TTexture2D ->
                      acc
                        { slot = slot + 1
                        , resBindings = Array.snoc acc.resBindings { group: 0, binding: slot, addrSpace: Handle, name: "tex_" <> show acc.tIdx, ty }
                        , texBindings = Array.snoc acc.texBindings slot
                        , texDimensions = Array.snoc acc.texDimensions "2d"
                        , tIdx = acc.tIdx + 1
                        }
                    TTexture3D ->
                      acc
                        { slot = slot + 1
                        , resBindings = Array.snoc acc.resBindings { group: 0, binding: slot, addrSpace: Handle, name: "tex_" <> show acc.tIdx, ty }
                        , texBindings = Array.snoc acc.texBindings slot
                        , texDimensions = Array.snoc acc.texDimensions "3d"
                        , tIdx = acc.tIdx + 1
                        }
                    TSampler ->
                      acc
                        { slot = slot + 1
                        , resBindings = Array.snoc acc.resBindings { group: 0, binding: slot, addrSpace: Handle, name: "smp_" <> show acc.sIdx, ty }
                        , smpBindings = Array.snoc acc.smpBindings slot
                        , sIdx = acc.sIdx + 1
                        }
                    _ ->
                      acc
                        { slot = slot + 1
                        , resBindings = Array.snoc acc.resBindings { group: 0, binding: slot, addrSpace: StorageRead, name: bufPrefix <> show acc.bIdx, ty }
                        , bIdx = acc.bIdx + 1
                        }
                )
                { slot: startSlot, resBindings: [], texBindings: [], texDimensions: [], smpBindings: [], tIdx: 0, sIdx: 0, bIdx: 0 }
                split.resTys
            in
              Just
                { mbParamsTy: split.mbParamsTy
                , lastTy
                , resBindings: built.resBindings
                , texBindings: built.texBindings
                , texDimensions: built.texDimensions
                , smpBindings: built.smpBindings
                }

buildFragmentEntrypoints :: Boolean -> FnSig -> CG ProgramResult
buildFragmentEntrypoints useFullscreenName sig =
  let
    outStructName = if useFullscreenName then "PurwgslFullscreenVsOut" else "PurwgslVsOut"
    vsEpName = if useFullscreenName then "vs_fullscreen" else "vs_main"
    vsOutStruct :: WgslStruct
    vsOutStruct =
      { name: outStructName
      , doc: Just "Fullscreen triangle vertex-to-fragment interpolants"
      , fields:
          [ { name: "pos", ty: TVec4, align: Nothing, size: Nothing, ioAttr: Just "@builtin(position)" }
          , { name: "uv", ty: TVec2, align: Nothing, size: Nothing, ioAttr: Just "@location(0)" }
          ]
      }
    vsFn :: WgslFn
    vsFn =
      { attrs: [ "@vertex" ]
      , name: vsEpName
      , params: [ { name: "vid", ty: TU32, builtin: Just "vertex_index" } ]
      , ret: TStruct outStructName
      , retAttr: Nothing
      , body:
          [ SLet "x" (Just TF32)
              (EBinOp "-" (ECall "f32" [ EBinOp "<<" (EBinOp "&" (EVar "vid") (ELitU32 1)) (ELitU32 2) ]) (ELitF32 1.0))
          , SLet "y" (Just TF32)
              (EBinOp "-" (ECall "f32" [ EBinOp "<<" (EBinOp "&" (EVar "vid") (ELitU32 2)) (ELitU32 1) ]) (ELitF32 1.0))
          , SReturn $ Just $ ECall outStructName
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
      , params: [ { name: "vs_in", ty: TStruct outStructName, builtin: Nothing } ]
      , ret: TVec4
      , retAttr: Just "@location(0)"
      , body: [ SReturn (Just callExpr) ]
      }
  in
    if sig.ret /= TVec4 then
      failCG ("Fragment shader '" <> sig.wgslName <> "' must return `Vec4` (RGBA color).")
    else
      let
        hasParamPrefix = case Array.head sig.params of
          Just h -> not (h == TTexture2D || h == TTexture3D || h == TSampler || h == TVec2 || (isStorageBufWgslType h && not (isAtomicWgslType h)))
          Nothing -> false
        startSlot = if hasParamPrefix then 1 else 0
      in
        case classifyFragWgslResources "buf_" startSlot sig.params of
          Just cls | cls.lastTy == TVec2 -> do
            let
              uniformNames = case cls.mbParamsTy of
                Just (TStruct n) -> Set.singleton n
                _ -> Set.empty
              uBinds = case cls.mbParamsTy of
                Just pTy -> [ { group: 0, binding: 0, addrSpace: Uniform, name: "u_params", ty: pTy } ]
                Nothing -> []
              bindings = uBinds <> cls.resBindings
              callArgs = (if isJust cls.mbParamsTy then [ EVar "u_params" ] else []) <> [ EField (EVar "vs_in") "uv" ]
              fsFn = mkFsFn (ECall sig.wgslName callArgs)
              shaderMeta = Just $ FragmentShaderMeta
                { paramsStruct: cls.mbParamsTy >>= structNameOf
                , vertexEntryPoint: vsEpName
                , fragmentEntryPoint: "fs_main"
                , textureBinding: Array.head cls.texBindings
                , textureDimension: Array.head cls.texDimensions
                , textureBindings: cls.texBindings
                , textureDimensions: cls.texDimensions
                , samplerBinding: Array.head cls.smpBindings
                , samplerBindings: cls.smpBindings
                }
            pure { extraStructs: [ vsOutStruct ], bindings, entrypoints: [ vsFn, fsFn ], uniformStructs: uniformNames, shaderMeta }
          _ ->
            failCG
              ( "Fragment shader '" <> sig.wgslName
                  <> "' must have signature `(Params ->)? (Texture2D/3D | Sampler | Array T ->)* Vec2 -> Vec4`."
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
  -- Temporarily classify fragment resources starting at slot 0; slots will be shifted by `nextBindSlot` once params/instance are resolved.
  fsCls0 <- case classifyFragWgslResources "buf_fs_" 0 fsSig.params of
    Just c -> pure c
    Nothing -> failCG ("Fragment shader '" <> fsSig.wgslName <> "' must have signature `(Params ->)? (Texture2D/3D | Sampler | Array T ->)* Varyings -> Vec4`.")
  let
    mbFsParams = fsCls0.mbParamsTy
    fsInTy = fsCls0.lastTy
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
    fsCls = fromMaybe fsCls0 (classifyFragWgslResources "buf_fs_" nextBindSlot fsSig.params)
    texBindSlots = fsCls.texBindings
    texDimStrs = fsCls.texDimensions
    texBindSlot = Array.head texBindSlots
    texDimStr = Array.head texDimStrs
    smpBindSlots = fsCls.smpBindings
    smpBindSlot = Array.head smpBindSlots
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
      <> fsCls.resBindings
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
      , samplerBindings: smpBindSlots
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
  TMat2 -> "mat2x2<f32>"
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
        (pure { scope: emptyScope, params: [], preStmts: [] })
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
peelLambdas = go [] [] Nothing
  where
  -- Re-wrap any floated `Let` bindings that PBO placed between curried lambda layers
  -- (e.g. `\a b -> let x = f a b in \c -> body` -> params `[a, b, c]`, body `let x = f a b in body`).
  rewrapLets lets inner =
    Array.foldr (\l acc -> NeutralExpr (Let l.mbIdent l.lvl l.val acc)) inner lets

  hasLeadingLambda (NeutralExpr syn) = case syn of
    Typed _ inner -> hasLeadingLambda inner
    Abs _ _ -> true
    UncurriedAbs _ _ -> true
    Let _ _ _ inner -> hasLeadingLambda inner
    _ -> false

  go acc lets firstTy (NeutralExpr syn) = case syn of
    Typed ty inner ->
      let nextTy = case firstTy of
            Nothing -> Just ty
            Just _ -> firstTy
      in go acc lets nextTy inner
    Abs ps inner -> go (acc <> NEA.toArray ps) lets firstTy inner
    UncurriedAbs ps inner -> go (acc <> ps) lets firstTy inner
    Let mbIdent lvl val inner | hasLeadingLambda inner ->
      go acc (Array.snoc lets { mbIdent, lvl, val }) firstTy inner
    _ -> { params: acc, body: rewrapLets lets (NeutralExpr syn), outerType: firstTy }

-- | Lower an expression in tail (return) position.
pickExpected :: Maybe WgslType -> Maybe WgslType -> Maybe WgslType
pickExpected (Just w) _ = Just w
pickExpected Nothing fallback = fallback

identBase :: String -> Maybe Ident -> String
identBase _ (Just (Ident n)) = sanitizeIdent n
identBase def Nothing = def

isHofArg :: HofArg -> Boolean
isHofArg (HofArgHof _) = true
isHofArg _ = false

lowerReturn :: Scope -> Maybe WgslType -> NeutralExpr -> CG (Array WgslStmt)
lowerReturn scope expectedTy expr = case expr of
  NeutralExpr (Typed ty inner) -> do
    mbTy <- tryResolveTypeCG scope ty
    lowerReturn scope (pickExpected mbTy expectedTy) inner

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
        ELitF64 _ -> pure stmts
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
    mbTy <- tryResolveTypeCG scope ty
    lowerAssign scope (pickExpected mbTy expectedTy) targetVar inner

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
lowerLet scope mbIdent lvl valExpr cont = do
  Tuple letStmts scope' <- bindLetLocal scope mbIdent lvl valExpr
  restStmts <- cont scope'
  pure (letStmts <> restStmts)

bindLetLocal :: Scope -> Maybe Ident -> Level -> NeutralExpr -> CG (Tuple (Array WgslStmt) Scope)
bindLetLocal scope mbIdent lvl valExpr =
  case lookupStorageBinding scope valExpr of
    Just storageInfo ->
      -- Alias a storage buffer binding without emitting an unconstructible `let arr: array<T>`
      pure (Tuple [] (scope { locals = Map.insert lvl storageInfo scope.locals }))
    Nothing -> do
      mbHof <- tryLowerHofValue scope valExpr
      case mbHof of
        Just (Tuple hofStmts hofVal) ->
          pure (Tuple hofStmts (scope { hofLocals = Map.insert lvl hofVal scope.hofLocals }))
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
            pure (Tuple ([ SVar varName (Just valTy) Nothing ] <> assignStmts) scope')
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
            pure (Tuple (preStmts <> [ declStmt ]) scope')

lowerLetExpr :: Scope -> Maybe WgslType -> Maybe Ident -> Level -> NeutralExpr -> NeutralExpr -> CG LoweredExpr
lowerLetExpr scope expectedTy mbIdent lvl valExpr bodyExpr = do
  Tuple letStmts scope' <- bindLetLocal scope mbIdent lvl valExpr
  res <- lowerExpr scope' expectedTy bodyExpr
  pure (res { stmts = letStmts <> res.stmts })

needsStatements :: NeutralExpr -> Boolean
needsStatements (NeutralExpr syn) = case syn of
  Typed _ inner -> needsStatements inner
  Syn.TypeApp inner _ -> needsStatements inner
  Branch _ _ -> true
  Let _ _ _ _ -> true
  LetRec _ _ _ -> true
  _ -> false

-- | Fold a `Branch` at compile time when all leading arm conditions evaluate
-- | statically under `constInts` (e.g., inside an unrolled constant-bounded loop).
tryFoldConstBranch
  :: Map Level Int
  -> NEA.NonEmptyArray (Pair NeutralExpr)
  -> NeutralExpr
  -> Maybe NeutralExpr
tryFoldConstBranch constInts branches fallback =
  if Map.isEmpty constInts then Nothing
  else go 0 (NEA.toArray branches)
  where
  go idx arr = case Array.index arr idx of
    Nothing -> Just fallback
    Just (Pair cond arm) -> case evalConstCondInMap constInts cond of
      Just true -> Just arm
      Just false -> go (idx + 1) arr
      Nothing -> Nothing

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
  case tryFoldConstBranch scope.constInts branches fallback of
    Just folded -> lowerBody scope expectedTy folded
    Nothing ->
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

data LoopInitArg
  = LoopInitStorage LocalInfo
  | LoopInitHof (Array WgslStmt) HofValue
  | LoopInitVal LoweredExpr

lowerLoopInitArg :: Scope -> NeutralExpr -> CG LoopInitArg
lowerLoopInitArg scope a = case lookupStorageBinding scope a of
  Just info -> pure (LoopInitStorage info)
  Nothing -> do
    mbHof <- tryLowerHofValue scope a
    case mbHof of
      Just (Tuple stmts hv) -> pure (LoopInitHof stmts hv)
      Nothing -> LoopInitVal <$> lowerExpr scope Nothing a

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
lowerLetRec scope expectedTy mbTargetVar baseLvl bindings bodyExpr = do
  { stmts, expr: resExpr } <- lowerLetRecCore scope expectedTy mbTargetVar baseLvl bindings bodyExpr
  case mbTargetVar of
    Nothing -> pure (Array.snoc stmts (SReturn (Just resExpr)))
    Just _ -> pure stmts

lowerLetRecExpr
  :: Scope
  -> Maybe WgslType
  -> Level
  -> NEA.NonEmptyArray (Tuple Ident NeutralExpr)
  -> NeutralExpr
  -> CG LoweredExpr
lowerLetRecExpr scope expectedTy baseLvl bindings bodyExpr =
  lowerLetRecCore scope expectedTy Nothing baseLvl bindings bodyExpr

lowerLetRecCore
  :: Scope
  -> Maybe WgslType
  -> Maybe String
  -> Level
  -> NEA.NonEmptyArray (Tuple Ident NeutralExpr)
  -> NeutralExpr
  -> CG LoweredExpr
lowerLetRecCore scope expectedTy mbTargetVar baseLvl bindings bodyExpr =
  case NEA.toArray bindings of
    [ Tuple _ fnExpr ] -> do
      case unwrapAppToLevel baseLvl bodyExpr of
        Nothing -> do
          -- PBO often floats `LetRec` above an outer `Let`, `PrimOp`, or `Branch`
          -- (e.g. `let rec go = ... in not (go 0 false)`). Register `go` as a
          -- `HofLoop` so every call site `go initArgs...` lowers into a native WGSL `loop`.
          let
            loopHof = HofLoop
              { baseLvl
              , fnExpr
              , capturedLocals: scope.locals
              , capturedHofs: scope.hofLocals
              , capturedTypeSubst: scope.typeSubst
              }
            bodyScope = scope { hofLocals = Map.insert baseLvl loopHof scope.hofLocals }
          case mbTargetVar of
            Nothing -> lowerExpr bodyScope expectedTy bodyExpr
            Just tv -> do
              resTy <- case expectedTy of
                Just t -> pure t
                Nothing -> inferExprWgslType bodyScope bodyExpr
              stmts <- lowerAssign bodyScope (Just resTy) tv bodyExpr
              pure { stmts, expr: EVar tv, ty: resTy }
        Just initArgExprs ->
          lowerDirectTailLoop scope scope expectedTy mbTargetVar baseLvl fnExpr initArgExprs
    _ ->
      failCG "Mutually recursive LetRec blocks are not supported in WGSL."

lowerDirectTailLoop
  :: Scope
  -> Scope
  -> Maybe WgslType
  -> Maybe String
  -> Level
  -> NeutralExpr
  -> Array NeutralExpr
  -> CG LoweredExpr
lowerDirectTailLoop argScope bodyBaseScope expectedTy mbTargetVar baseLvl fnExpr initArgExprs = do
  let peeled = peelLambdas fnExpr
  when (Array.length initArgExprs /= Array.length peeled.params) $
    failCG "Loop argument count mismatch in LetRec."
  initLowered <- traverse (lowerLoopInitArg argScope) initArgExprs
  case planUnrollTailLoop baseLvl peeled.params initLowered peeled.body of
    Just unrollPlan ->
      lowerUnrolledTailLoop bodyBaseScope expectedTy mbTargetVar peeled.params initLowered unrollPlan
    Nothing -> do
      let
        preStmts = Array.concatMap
          (case _ of
            LoopInitStorage _ -> []
            LoopInitHof stmts _ -> stmts
            LoopInitVal l -> l.stmts
          )
          initLowered
      setup <- foldl
        (\accM (Tuple (Tuple mbIdent lvl) initArg) -> do
          acc <- accM
          case initArg of
            LoopInitStorage storageInfo ->
              let
                scope' = acc.scope
                  { locals = Map.insert lvl storageInfo acc.scope.locals }
              in
                pure { scope: scope', vars: Array.snoc acc.vars Nothing, decls: acc.decls }
            LoopInitHof _ hv ->
              let
                scope' = acc.scope
                  { hofLocals = Map.insert lvl hv acc.scope.hofLocals }
              in
                pure { scope: scope', vars: Array.snoc acc.vars Nothing, decls: acc.decls }
            LoopInitVal lowered -> do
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
        (pure { scope: bodyBaseScope, vars: [], decls: [] })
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
            { stmts: preStmts <> setup.decls <> [ SVar resVar (Just resTy) Nothing, SLoop (appendBreakToLeaves stmts) ]
            , expr: EVar resVar
            , ty: resTy
            }
        Just tv -> do
          resTy <- case expectedTy of
            Just t -> pure t
            Nothing -> inferExprWgslType loopScope peeled.body
          stmts <- lowerAssign loopScope (Just resTy) tv peeled.body
          pure
            { stmts: preStmts <> setup.decls <> [ SLoop (appendBreakToLeaves stmts) ]
            , expr: EVar tv
            , ty: resTy
            }

appendBreakToLeaves :: Array WgslStmt -> Array WgslStmt
appendBreakToLeaves stmts = case Array.unsnoc stmts of
  Nothing -> [ SBreak ]
  Just { init, last } -> case last of
    SContinue -> stmts
    SReturn _ -> stmts
    SBreak -> stmts
    SIf c t e -> Array.snoc init (SIf c (appendBreakToLeaves t) (appendBreakToLeaves e))
    _ -> Array.snoc stmts SBreak

type UnrollPlan =
  { indLevels :: Set Level
  , iterMaps :: Array (Map Level Int)
  , finalMap :: Map Level Int
  , lets :: Array { mbIdent :: Maybe Ident, lvl :: Level, val :: NeutralExpr }
  , nextArgs :: Array NeutralExpr
  , exitBody :: NeutralExpr
  }

evalIntOrdOp :: BackendOperatorOrd -> Int -> Int -> Boolean
evalIntOrdOp op a b = case op of
  OpEq -> a == b
  OpNotEq -> a /= b
  OpLt -> a < b
  OpLte -> a <= b
  OpGt -> a > b
  OpGte -> a >= b

evalSimpleConstInt :: Scope -> NeutralExpr -> Maybe Int
evalSimpleConstInt scope expr = case stripTypeExpr expr of
  NeutralExpr (Lit (LitInt k)) -> Just k
  NeutralExpr (Local _ lvl) -> Map.lookup lvl scope.constInts
  _ -> Nothing

evalConstIntInMap :: Map Level Int -> NeutralExpr -> Maybe Int
evalConstIntInMap env expr = case stripTypeExpr expr of
  NeutralExpr (Lit (LitInt k)) -> Just k
  NeutralExpr (Local _ lvl) -> Map.lookup lvl env
  _ -> Nothing

evalConstCondInMap :: Map Level Int -> NeutralExpr -> Maybe Boolean
evalConstCondInMap env expr = case stripTypeExpr expr of
  NeutralExpr (PrimOp (Op2 (OpIntOrd op) a b)) ->
    evalIntOrdOp op <$> evalConstIntInMap env a <*> evalConstIntInMap env b
  NeutralExpr (PrimOp (Op1 OpBooleanNot a)) ->
    not <$> evalConstCondInMap env a
  NeutralExpr (PrimOp (Op2 OpBooleanAnd a b)) ->
    (&&) <$> evalConstCondInMap env a <*> evalConstCondInMap env b
  NeutralExpr (PrimOp (Op2 OpBooleanOr a b)) ->
    (||) <$> evalConstCondInMap env a <*> evalConstCondInMap env b
  _ -> Nothing

-- | Evaluate a pure 1-argument constant-dispatch `Int -> Int` helper at compile time
-- | (e.g., `case idx of 0 -> c0; 1 -> c1; ...; _ -> def`) when called with a known literal.
tryEvalConstIntFn :: Map (Qualified Ident) NeutralExpr -> Qualified Ident -> Int -> Maybe Int
tryEvalConstIntFn globalExprs qIdent argVal = do
  fnExpr <- Map.lookup qIdent globalExprs
  let peeled = peelLambdas fnExpr
  case peeled.params of
    [ Tuple _ paramLvl ] ->
      evalBody (Map.singleton paramLvl argVal) peeled.body
    _ -> Nothing
  where
  evalBody env expr = case stripTypeExpr expr of
    NeutralExpr (Lit (LitInt k)) -> Just k
    NeutralExpr (Local _ lvl) -> Map.lookup lvl env
    NeutralExpr (Branch branches fallback) ->
      let
        goBranch idx = case Array.index (NEA.toArray branches) idx of
          Nothing -> evalBody env fallback
          Just (Pair cond arm) -> do
            taken <- evalConstCondInMap env cond
            if taken then evalBody env arm else goBranch (idx + 1)
      in goBranch 0
    _ -> Nothing

-- | Count AST nodes and verify absence of nested `LetRec` loops or references to `forbiddenLvl`.
checkUnrollBodySafe :: Maybe Level -> Int -> NeutralExpr -> Maybe Int
checkUnrollBodySafe forbiddenLvl budget expr
  | budget <= 0 = Nothing
  | otherwise = case stripTypeExpr expr of
      NeutralExpr (Local _ lvl) ->
        if forbiddenLvl == Just lvl then Nothing else Just (budget - 1)
      NeutralExpr (Lit lit) -> case lit of
        LitArray es -> foldBudget (budget - 1) es
        LitRecord ps -> foldBudget (budget - 1) (map (\(Prop _ e) -> e) ps)
        _ -> Just (budget - 1)
      NeutralExpr (Var _) -> Just (budget - 1)
      NeutralExpr (PrimOp (Op1 _ a)) -> checkUnrollBodySafe forbiddenLvl (budget - 1) a
      NeutralExpr (PrimOp (Op2 _ a b)) -> do
        b1 <- checkUnrollBodySafe forbiddenLvl (budget - 1) a
        checkUnrollBodySafe forbiddenLvl b1 b
      NeutralExpr (App f args) -> do
        b1 <- checkUnrollBodySafe forbiddenLvl (budget - 1) f
        foldBudget b1 (NEA.toArray args)
      NeutralExpr (UncurriedApp f args) -> do
        b1 <- checkUnrollBodySafe forbiddenLvl (budget - 1) f
        foldBudget b1 args
      NeutralExpr (Accessor t _) -> checkUnrollBodySafe forbiddenLvl (budget - 1) t
      NeutralExpr (Update t ps) -> do
        b1 <- checkUnrollBodySafe forbiddenLvl (budget - 1) t
        foldBudget b1 (map (\(Prop _ e) -> e) ps)
      NeutralExpr (CtorSaturated _ _ _ _ fs) -> foldBudget (budget - 1) (map (\(Tuple _ e) -> e) fs)
      NeutralExpr (Let _ _ v b) -> do
        b1 <- checkUnrollBodySafe forbiddenLvl (budget - 1) v
        checkUnrollBodySafe forbiddenLvl b1 b
      NeutralExpr (Branch bs fb) -> do
        b1 <- foldl (\accM (Pair c a) -> accM >>= \b -> checkUnrollBodySafe forbiddenLvl b c >>= \b' -> checkUnrollBodySafe forbiddenLvl b' a) (Just (budget - 1)) (NEA.toArray bs)
        checkUnrollBodySafe forbiddenLvl b1 fb
      NeutralExpr (LetRec _ _ _) -> Nothing
      NeutralExpr PrimUndefined -> Just (budget - 1)
      NeutralExpr (Fail _) -> Just (budget - 1)
      _ -> Nothing
  where
  foldBudget b0 es = foldl (\accM e -> accM >>= \b -> checkUnrollBodySafe forbiddenLvl b e) (Just b0) es

peelContTailCall
  :: Level
  -> NeutralExpr
  -> Maybe { lets :: Array { mbIdent :: Maybe Ident, lvl :: Level, val :: NeutralExpr }, nextArgs :: Array NeutralExpr }
peelContTailCall baseLvl = go []
  where
  go acc expr = case stripTypeExpr expr of
    NeutralExpr (Let mbIdent lvl val rest) -> do
      _ <- checkUnrollBodySafe (Just baseLvl) 200 val
      go (Array.snoc acc { mbIdent, lvl, val }) rest
    other -> do
      args <- unwrapAppToLevel baseLvl other
      _ <- foldl (\accM a -> accM >>= \b -> checkUnrollBodySafe (Just baseLvl) b a) (Just 200) args
      Just { lets: acc, nextArgs: args }

matchAffineStep :: Level -> NeutralExpr -> Maybe Int
matchAffineStep targetLvl expr = case stripTypeExpr expr of
  NeutralExpr (Local _ l) | l == targetLvl -> Just 0
  NeutralExpr (PrimOp (Op2 (OpIntNum OpAdd) a b)) ->
    case stripTypeExpr a, stripTypeExpr b of
      NeutralExpr (Local _ l), NeutralExpr (Lit (LitInt c)) | l == targetLvl -> Just c
      NeutralExpr (Lit (LitInt c)), NeutralExpr (Local _ l) | l == targetLvl -> Just c
      _, _ -> Nothing
  NeutralExpr (PrimOp (Op2 (OpIntNum OpSubtract) a b)) ->
    case stripTypeExpr a, stripTypeExpr b of
      NeutralExpr (Local _ l), NeutralExpr (Lit (LitInt c)) | l == targetLvl -> Just (-c)
      _, _ -> Nothing
  _ -> Nothing

-- | Plan exact compile-time unrolling for small constant-bounded `LetRec` tail loops
-- | (`0 <= tripCount <= 32`, no nested `LetRec`, small body <= 80 nodes).
planUnrollTailLoop
  :: Level
  -> Array (Tuple (Maybe Ident) Level)
  -> Array LoopInitArg
  -> NeutralExpr
  -> Maybe UnrollPlan
planUnrollTailLoop baseLvl params initLowered body = do
  _ <- checkUnrollBodySafe Nothing 240 body
  { exitCond, exitBody, contBody, invertExit } <- case stripTypeExpr body of
    NeutralExpr (Branch branches fallback)
      | NEA.length branches == 1 ->
          let Pair cond arm = NEA.head branches
          in case checkUnrollBodySafe (Just baseLvl) 80 arm, peelContTailCall baseLvl fallback of
            Just _, Just _ -> Just { exitCond: cond, exitBody: arm, contBody: fallback, invertExit: false }
            _, _ -> case checkUnrollBodySafe (Just baseLvl) 80 fallback, peelContTailCall baseLvl arm of
              Just _, Just _ -> Just { exitCond: cond, exitBody: fallback, contBody: arm, invertExit: true }
              _, _ -> Nothing
    _ -> Nothing
  { lets, nextArgs } <- peelContTailCall baseLvl contBody
  if Array.length nextArgs /= Array.length params then Nothing
  else do
    let
      indVars = Array.mapMaybe
        (\(Tuple (Tuple _ lvl) (Tuple initArg nextArg)) -> case initArg of
          LoopInitVal { stmts: [], expr: ELitI32 initVal, ty: TI32 } ->
            map (\step -> { lvl, initVal, step }) (matchAffineStep lvl nextArg)
          _ -> Nothing
        )
        (Array.zip params (Array.zip initLowered nextArgs))
    if Array.null indVars then Nothing
    else do
      let
        initMap = Map.fromFoldable (map (\iv -> Tuple iv.lvl iv.initVal) indVars)
        simStep iter curMap accMaps
          | iter > 32 = Nothing
          | otherwise = do
              condVal <- evalConstCondInMap curMap exitCond
              let isExit = if invertExit then not condVal else condVal
              if isExit then Just { iterMaps: accMaps, finalMap: curMap }
              else do
                let
                  advOne iv =
                    let cur = fromMaybe iv.initVal (Map.lookup iv.lvl curMap)
                        nxt = cur + iv.step
                    in if cur > 1000000000 || cur < (-1000000000) || iv.step > 1000000 || iv.step < (-1000000)
                       then Nothing
                       else Just (Tuple iv.lvl nxt)
                nextPairs <- traverse advOne indVars
                simStep (iter + 1) (Map.fromFoldable nextPairs) (Array.snoc accMaps curMap)
      { iterMaps, finalMap } <- simStep 0 initMap []
      Just
        { indLevels: Set.fromFoldable (map _.lvl indVars)
        , iterMaps
        , finalMap
        , lets
        , nextArgs
        , exitBody
        }

lowerUnrolledTailLoop
  :: Scope
  -> Maybe WgslType
  -> Maybe String
  -> Array (Tuple (Maybe Ident) Level)
  -> Array LoopInitArg
  -> UnrollPlan
  -> CG LoweredExpr
lowerUnrolledTailLoop bodyBaseScope expectedTy mbTargetVar params initLowered plan = do
  let
    preStmts = Array.concatMap
      (case _ of
        LoopInitStorage _ -> []
        LoopInitHof stmts _ -> stmts
        LoopInitVal l -> l.stmts
      )
      initLowered
  setup <- foldl
    (\accM (Tuple (Tuple mbIdent lvl) initArg) -> do
      acc <- accM
      if Set.member lvl plan.indLevels then
        pure { scope: acc.scope, vars: Array.snoc acc.vars Nothing, decls: acc.decls }
      else case initArg of
        LoopInitStorage storageInfo ->
          pure
            { scope: acc.scope { locals = Map.insert lvl storageInfo acc.scope.locals }
            , vars: Array.snoc acc.vars Nothing
            , decls: acc.decls
            }
        LoopInitHof _ hv ->
          pure
            { scope: acc.scope { hofLocals = Map.insert lvl hv acc.scope.hofLocals }
            , vars: Array.snoc acc.vars Nothing
            , decls: acc.decls
            }
        LoopInitVal lowered -> do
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
          pure
            { scope: scope'
            , vars: Array.snoc acc.vars (Just vName)
            , decls: Array.snoc acc.decls (SVar vName (Just lowered.ty) (Just lowered.expr))
            }
    )
    (pure { scope: bodyBaseScope, vars: [], decls: [] })
    (Array.zip params initLowered)
  let
    runtimeNextPairs = Array.mapMaybe
      (\(Tuple mbVar nextArg) -> map (\v -> Tuple v nextArg) mbVar)
      (Array.zip setup.vars plan.nextArgs)
  iterStmts <- foldl
    (\accM iterMap -> do
      acc <- accM
      let startScope = setup.scope { constInts = Map.union iterMap setup.scope.constInts, tailLoop = Nothing }
      Tuple letStmts bodyScope <- foldl
        (\lAccM lItem -> do
          Tuple prevStmts curScope <- lAccM
          Tuple s scope' <- bindLetLocal curScope lItem.mbIdent lItem.lvl lItem.val
          pure (Tuple (prevStmts <> s) scope')
        )
        (pure (Tuple [] startScope))
        plan.lets
      lowered <- traverse (\(Tuple v a) -> Tuple v <$> lowerExpr bodyScope Nothing a) runtimeNextPairs
      let argPre = Array.concatMap (\(Tuple _ l) -> l.stmts) lowered
      updateStmts <- case lowered of
        [ Tuple v l ] ->
          pure [ SAssign (EVar v) l.expr ]
        _ -> do
          temps <- traverse
            (\(Tuple v l) -> do
              t <- freshTemp "u"
              pure { varName: v, name: t, ty: l.ty, expr: l.expr }
            )
            lowered
          pure
            (map (\t -> SLet t.name (Just t.ty) t.expr) temps
              <> map (\t -> SAssign (EVar t.varName) (EVar t.name)) temps)
      pure (acc <> letStmts <> argPre <> updateStmts)
    )
    (pure [])
    plan.iterMaps
  let
    exitScope = setup.scope { constInts = Map.union plan.finalMap setup.scope.constInts, tailLoop = Nothing }
  case mbTargetVar of
    Nothing -> do
      res <- lowerExpr exitScope expectedTy plan.exitBody
      pure { stmts: preStmts <> setup.decls <> iterStmts <> res.stmts, expr: res.expr, ty: res.ty }
    Just tv -> do
      resTy <- case expectedTy of
        Just t -> pure t
        Nothing -> inferExprWgslType exitScope plan.exitBody
      exitStmts <- lowerAssign exitScope (Just resTy) tv plan.exitBody
      pure { stmts: preStmts <> setup.decls <> iterStmts <> exitStmts, expr: EVar tv, ty: resTy }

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
    mbTy <- tryResolveTypeCG scope ty
    lowerExpr scope (pickExpected mbTy expectedTy) inner

  NeutralExpr (Syn.TypeApp inner _) ->
    lowerExpr scope expectedTy inner

  NeutralExpr (Lit lit) -> lowerLit scope expectedTy lit

  NeutralExpr (Local _ lvl) ->
    case Map.lookup lvl scope.constInts of
      Just k -> pure { stmts: [], expr: ELitI32 k, ty: TI32 }
      Nothing -> case Map.lookup lvl scope.locals of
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

  -- Statement-producing expressions lowered directly or hoisted into a fresh temporary
  NeutralExpr (Let mbIdent lvl valExpr bodyExpr) ->
    lowerLetExpr scope expectedTy mbIdent lvl valExpr bodyExpr
  NeutralExpr (Branch branches fallback) ->
    case tryFoldConstBranch scope.constInts branches fallback of
      Just folded -> lowerExpr scope expectedTy folded
      Nothing -> hoistToTemp scope expectedTy expr
  NeutralExpr (LetRec baseLvl bindings bodyExpr) ->
    lowerLetRecExpr scope expectedTy baseLvl bindings bodyExpr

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
  LitNumber n -> do
    reg <- gets _.registry
    if reg.emitNativeF64 then pure { stmts: [], expr: ELitF64 n, ty: TF64 }
    else pure { stmts: [], expr: ELitF32 n, ty: TF32 }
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
  TMat2 -> ADT "Purwgsl.Mat.Mat2" [ "Purwgsl", "Mat", "Mat2" ] []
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
    Just constExpr -> do
      reg <- gets _.registry
      case reg.emitNativeF64, constExpr of
        true, ELitF32 n -> pure { stmts: [], expr: ELitF64 n, ty: TF64 }
        _, _ -> pure { stmts: [], expr: constExpr, ty: TF32 }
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
    case lookupCompactEnumCtor ctorFqn reg of
      Just { tag } ->
        pure { stmts: [], expr: ELitU32 tag, ty: TU32 }
      Nothing ->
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
  let { headExpr, argExprs, typeArgs } = collectAppSpineWithTypes expr
  case stripTypeExpr headExpr of
    NeutralExpr (Local _ lvl) ->
      case Map.lookup lvl scope.hofLocals of
        Just hv -> applyHofValue scope expectedTy hv argExprs typeArgs
        Nothing -> failCG ("Unsupported indirect/closure function call in WGSL (local at level " <> show (unwrap lvl) <> " is not a static function).")
    NeutralExpr (Abs _ _) ->
      let peeled = peelLambdas headExpr
          hv = HofLambda
            { params: peeled.params
            , body: peeled.body
            , capturedLocals: scope.locals
            , capturedHofs: scope.hofLocals
            , capturedTypeSubst: scope.typeSubst
            }
      in applyHofValue scope expectedTy hv argExprs typeArgs
    NeutralExpr (UncurriedAbs _ _) ->
      let peeled = peelLambdas headExpr
          hv = HofLambda
            { params: peeled.params
            , body: peeled.body
            , capturedLocals: scope.locals
            , capturedHofs: scope.hofLocals
            , capturedTypeSubst: scope.typeSubst
            }
      in applyHofValue scope expectedTy hv argExprs typeArgs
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
        Just BuiltinSafeArrayIndex -> case argExprs of
          [ arrArg, idxArg ] -> lowerSafeArrayIndex scope expectedTy arrArg idxArg
          _ -> failCG "Data.Array.index expected 2 arguments (array, index)."
        Just BuiltinSafeArrayIndexImpl -> case argExprs of
          [ jArg, nArg, arrArg, idxArg ]
            | isMaybeJustExpr jArg && isMaybeNothingExpr nArg ->
                lowerSafeArrayIndex scope expectedTy arrArg idxArg
            | otherwise ->
                failCG "Data.Array.indexImpl with custom callbacks is not supported in WGSL."
          _ -> failCG "Data.Array.indexImpl expected 4 arguments."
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
          let
            ctorFieldsFor info = case info.kind of
              SumAdtStruct s -> maybe [] _.fields (Array.find (\c -> c.name == ctorName) s.constructors)
              ProductAdtStruct p -> p.fields
              RecordStruct _ -> []
            lowerCtorArgs fs =
              traverse
                (\(Tuple idx aExpr) ->
                  lowerExpr scope (map _.ty (Array.index fs idx)) aExpr
                )
                (Array.mapWithIndex Tuple argExprs)
          case matchedByExpected of
            Just info -> do
              loweredArgs <- lowerCtorArgs (ctorFieldsFor info)
              let preStmts = Array.concatMap _.stmts loweredArgs
              constructAdtFromInfo preStmts info ctorName (map _.expr loweredArgs)
            Nothing -> case lookupSumCtor ctorFqn reg of
              Just { structInfo, ctorIndex } -> do
                loweredArgs <- lowerCtorArgs (ctorFieldsFor structInfo)
                let preStmts = Array.concatMap _.stmts loweredArgs
                res <- constructSumCtor structInfo ctorIndex (map _.expr loweredArgs)
                pure (res { stmts = preStmts <> res.stmts })
              Nothing -> case lookupProductCtor ctorFqn reg of
                Just info -> do
                  loweredArgs <- lowerCtorArgs (ctorFieldsFor info)
                  let preStmts = Array.concatMap _.stmts loweredArgs
                  constructAdtFromInfo preStmts info ctorName (map _.expr loweredArgs)
                Nothing -> do
                  mbConstFold <- case argExprs of
                    [ singleArg ] -> case evalSimpleConstInt scope singleArg of
                      Just k -> do
                        gExprs <- gets _.globalExprs
                        pure (tryEvalConstIntFn gExprs qIdent k)
                      Nothing -> pure Nothing
                    _ -> pure Nothing
                  case mbConstFold of
                    Just outVal -> pure { stmts: [], expr: ELitI32 outVal, ty: TI32 }
                    Nothing -> do
                      shouldSpec <- shouldSpecializeGlobal scope qIdent argExprs
                      if shouldSpec then
                        inlineGlobalHof scope expectedTy qIdent argExprs typeArgs
                      else do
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

-- | Static HOF Defunctionalization / Specialization helpers.
-- | Detects function-typed expressions (lambdas, local HOF variables, top-level functions,
-- | partial applications) and beta-reduces / specializes them inline with zero WGSL closures.
builtinExpectedArity :: BuiltinLowering -> Int
builtinExpectedArity = case _ of
  BuiltinFn _ n -> n
  BuiltinUnary _ -> 1
  BuiltinBinOp _ -> 2
  BuiltinCmpOp _ -> 2
  BuiltinCastExactF32 -> 1
  BuiltinMatVecMul _ -> 2
  BuiltinScale -> 2
  BuiltinField _ -> 1
  BuiltinIntField _ -> 1
  BuiltinUintFieldToInt _ -> 1
  BuiltinVec2uCtor -> 2
  BuiltinVec3uCtor -> 3
  BuiltinPack4x8Unorm -> 1
  BuiltinSampleLevel -> 3
  BuiltinTexLoad2D -> 2
  BuiltinTexDims _ -> 1
  BuiltinFixedArrayCtor -> 1
  BuiltinFixedArrayIndex -> 2
  BuiltinFixedArrayLength -> 1
  BuiltinSafeNormalize _ -> 1
  BuiltinCast _ -> 1
  BuiltinBitcast _ -> 1
  BuiltinFloorToInt -> 1
  BuiltinArrayLength -> 1
  BuiltinArrayIndex -> 2
  BuiltinSafeArrayIndex -> 2
  BuiltinSafeArrayIndexImpl -> 4
  BuiltinIntDiv -> 2
  BuiltinIntMod -> 2
  BuiltinAtomicLoad _ -> 2
  BuiltinAtomicStore _ -> 3
  BuiltinAtomicOp _ _ -> 3
  BuiltinAtomicCas _ _ -> 4
  BuiltinSeq -> 2
  BuiltinUIntOp _ _ -> 2
  BuiltinUIntFn _ n _ -> n
  BuiltinOverride _ -> 2
  BuiltinHalfTo -> 1
  BuiltinHalfFrom -> 1
  BuiltinVec4hTo -> 1
  BuiltinVec4hFrom -> 1
  BuiltinVec4hCtor -> 4
  BuiltinHalfDot -> 2

globalExpectedArity :: Qualified Ident -> CG (Maybe Int)
globalExpectedArity qIdent = do
  st <- get
  case Map.lookup qIdent st.globalExprs of
    Just e ->
      let n = Array.length (peelLambdas e).params
      in if n > 0 then pure (Just n) else pure Nothing
    Nothing -> case Map.lookup qIdent st.globalTypes of
      Just t ->
        let n = Array.length (extractFuncSignature t).args
        in if n > 0 then pure (Just n) else pure Nothing
      Nothing -> pure Nothing

ctorExpectedArity :: Qualified Ident -> CG (Maybe Int)
ctorExpectedArity qIdent = do
  reg <- gets _.registry
  let
    ctorFqn = qualToFqn qIdent
    Ident ctorName = unwrapQualIdent qIdent
  case lookupSumCtor ctorFqn reg of
    Just { structInfo: { kind: SumAdtStruct s }, ctorIndex } ->
      case Array.find (\c -> c.tag == ctorIndex) s.constructors of
        Just c | Array.length c.fields > 0 -> pure (Just (Array.length c.fields))
        _ -> pure Nothing
    _ -> case lookupProductCtor ctorFqn reg of
      Just { kind: ProductAdtStruct p } | p.ctorName == ctorName && Array.length p.fields > 0 ->
        pure (Just (Array.length p.fields))
      _ -> pure Nothing

isFunctionalExpr :: Scope -> NeutralExpr -> CG Boolean
isFunctionalExpr scope expr = do
  let mbOuterTy = extractOuterType expr
  case mbOuterTy of
    Just ty | isFuncExprType (applyTypeSubst scope ty) -> pure true
    _ -> case stripTypeExpr expr of
      NeutralExpr (Abs _ _) -> pure true
      NeutralExpr (UncurriedAbs _ _) -> pure true
      NeutralExpr (Let _ _ _ body) | isLetWrappedHof body -> pure true
      NeutralExpr (Local _ lvl) -> pure (Map.member lvl scope.hofLocals)
      NeutralExpr (Var qIdent) ->
        if qualToFqn qIdent == "Data.Unit.unit" || isJust (lookupBuiltinConst qIdent) then
          pure false
        else case lookupBuiltin qIdent of
          Just l -> pure (builtinExpectedArity l > 0)
          Nothing -> do
            mbCtor <- ctorExpectedArity qIdent
            case mbCtor of
              Just _ -> pure true
              Nothing -> isJust <$> globalExpectedArity qIdent
      NeutralExpr (App _ _) -> isPartialAppExpr scope expr
      NeutralExpr (UncurriedApp _ _) -> isPartialAppExpr scope expr
      _ -> pure false

isPartialAppExpr :: Scope -> NeutralExpr -> CG Boolean
isPartialAppExpr scope expr = do
  let { headExpr, argExprs } = collectAppSpineWithTypes expr
  case stripTypeExpr headExpr of
    NeutralExpr (Local _ lvl) -> case Map.lookup lvl scope.hofLocals of
      Just (HofLambda lam) -> pure (Array.length argExprs < Array.length lam.params)
      Just (HofPartial p) -> do
        mbArity <- hofHeadArity p.head
        pure (maybe false (\n -> Array.length p.args + Array.length argExprs < n) mbArity)
      Just (HofLoop lp) ->
        pure (Array.length argExprs < Array.length (peelLambdas lp.fnExpr).params)
      Nothing -> pure false
    NeutralExpr (Abs _ _) ->
      pure (Array.length argExprs < Array.length (peelLambdas headExpr).params)
    NeutralExpr (UncurriedAbs _ _) ->
      pure (Array.length argExprs < Array.length (peelLambdas headExpr).params)
    NeutralExpr (Var qIdent) -> case lookupBuiltin qIdent of
      Just l -> pure (Array.length argExprs < builtinExpectedArity l)
      Nothing -> do
        mbCtor <- ctorExpectedArity qIdent
        case mbCtor of
          Just n -> pure (Array.length argExprs < n)
          Nothing -> do
            mbGlob <- globalExpectedArity qIdent
            pure (maybe false (\n -> Array.length argExprs < n) mbGlob)
    _ -> pure false

hofHeadArity :: HofHead -> CG (Maybe Int)
hofHeadArity = case _ of
  HofHeadBuiltin _ l -> pure (Just (builtinExpectedArity l))
  HofHeadCtor q -> ctorExpectedArity q
  HofHeadGlobal q -> globalExpectedArity q

shouldSpecializeGlobal :: Scope -> Qualified Ident -> Array NeutralExpr -> CG Boolean
shouldSpecializeGlobal scope qIdent argExprs = do
  st <- get
  let
    sigNeedsSpec = case Map.lookup qIdent st.globalTypes of
      Just rawTy ->
        let sig = extractFuncSignature rawTy
        in Array.any hasUnresolvedOrFunc sig.args || hasUnresolvedOrFunc sig.ret
      Nothing -> false
  if sigNeedsSpec then pure true
  else do
    argFlags <- traverse (isFunctionalExpr scope) argExprs
    pure (Array.any identity argFlags)

bindArgToLocal :: String -> LoweredExpr -> CG (Tuple (Array WgslStmt) LocalInfo)
bindArgToLocal rawBase lowered = do
  varName <- allocLocalName rawBase
  let
    isFixedArr = case lowered.ty of
      TArray _ (Just _) -> true
      _ -> false
    declStmt =
      if isFixedArr then SVar varName (Just lowered.ty) (Just lowered.expr)
      else SLet varName (Just lowered.ty) lowered.expr
    info = { name: varName, ty: lowered.ty, isStorageBinding: false, isVar: isFixedArr }
  pure (Tuple (Array.snoc lowered.stmts declStmt) info)

lowerHofArg :: Scope -> String -> NeutralExpr -> CG (Tuple (Array WgslStmt) HofArg)
lowerHofArg scope rawBase argExpr =
  case lookupStorageBinding scope argExpr of
    Just info -> pure (Tuple [] (HofArgStorage info))
    Nothing -> do
      mbHof <- tryLowerHofValue scope argExpr
      case mbHof of
        Just (Tuple stmts hv) -> pure (Tuple stmts (HofArgHof hv))
        Nothing -> do
          lowered <- lowerExpr scope Nothing argExpr
          Tuple stmts info <- bindArgToLocal rawBase lowered
          pure (Tuple stmts (HofArgVal info))

isLetWrappedHof :: NeutralExpr -> Boolean
isLetWrappedHof (NeutralExpr syn) = case syn of
  Typed _ inner -> isLetWrappedHof inner
  Syn.TypeApp inner _ -> isLetWrappedHof inner
  Abs _ _ -> true
  UncurriedAbs _ _ -> true
  Let _ _ _ inner -> isLetWrappedHof inner
  _ -> false

tryLowerHofValue :: Scope -> NeutralExpr -> CG (Maybe (Tuple (Array WgslStmt) HofValue))
tryLowerHofValue scope expr = do
  let { headExpr, argExprs, typeArgs } = collectAppSpineWithTypes expr
  if Array.null argExprs then
    case stripTypeExpr headExpr of
      NeutralExpr (Abs _ _) ->
        let peeled = peelLambdas headExpr
        in pure (Just (Tuple [] (HofLambda
            { params: peeled.params
            , body: peeled.body
            , capturedLocals: scope.locals
            , capturedHofs: scope.hofLocals
            , capturedTypeSubst: scope.typeSubst
            })))
      NeutralExpr (UncurriedAbs _ _) ->
        let peeled = peelLambdas headExpr
        in pure (Just (Tuple [] (HofLambda
            { params: peeled.params
            , body: peeled.body
            , capturedLocals: scope.locals
            , capturedHofs: scope.hofLocals
            , capturedTypeSubst: scope.typeSubst
            })))
      NeutralExpr (Let mbIdent lvl val body) | isLetWrappedHof body -> do
        Tuple stmts1 scope' <- bindLetLocal scope mbIdent lvl val
        mbBody <- tryLowerHofValue scope' body
        pure ((\(Tuple stmts2 hv) -> Tuple (stmts1 <> stmts2) hv) <$> mbBody)
      NeutralExpr (Local _ lvl) ->
        pure (Tuple [] <$> Map.lookup lvl scope.hofLocals)
      NeutralExpr (Var qIdent) ->
        if qualToFqn qIdent == "Data.Unit.unit" || isJust (lookupBuiltinConst qIdent) then
          pure Nothing
        else case lookupBuiltin qIdent of
          Just l | builtinExpectedArity l > 0 ->
            pure (Just (Tuple [] (HofPartial { head: HofHeadBuiltin qIdent l, args: [], typeArgs })))
          _ -> do
            mbCtor <- ctorExpectedArity qIdent
            case mbCtor of
              Just _ -> pure (Just (Tuple [] (HofPartial { head: HofHeadCtor qIdent, args: [], typeArgs })))
              Nothing -> do
                mbGlob <- globalExpectedArity qIdent
                case mbGlob of
                  Just _ -> pure (Just (Tuple [] (HofPartial { head: HofHeadGlobal qIdent, args: [], typeArgs })))
                  Nothing -> pure Nothing
      _ -> pure Nothing
  else do
    isPart <- isPartialAppExpr scope expr
    if not isPart then pure Nothing
    else case stripTypeExpr headExpr of
      NeutralExpr (Local _ lvl) -> case Map.lookup lvl scope.hofLocals of
        Just hv -> Just <$> partialApplyHofValue scope hv argExprs typeArgs
        Nothing -> pure Nothing
      NeutralExpr (Abs _ _) ->
        let peeled = peelLambdas headExpr
            hv = HofLambda
              { params: peeled.params
              , body: peeled.body
              , capturedLocals: scope.locals
              , capturedHofs: scope.hofLocals
              , capturedTypeSubst: scope.typeSubst
              }
        in Just <$> partialApplyHofValue scope hv argExprs typeArgs
      NeutralExpr (UncurriedAbs _ _) ->
        let peeled = peelLambdas headExpr
            hv = HofLambda
              { params: peeled.params
              , body: peeled.body
              , capturedLocals: scope.locals
              , capturedHofs: scope.hofLocals
              , capturedTypeSubst: scope.typeSubst
              }
        in Just <$> partialApplyHofValue scope hv argExprs typeArgs
      NeutralExpr (Var qIdent) -> do
        mbHead <- case lookupBuiltin qIdent of
          Just l -> pure (Just (HofHeadBuiltin qIdent l))
          Nothing -> do
            mbCtor <- ctorExpectedArity qIdent
            case mbCtor of
              Just _ -> pure (Just (HofHeadCtor qIdent))
              Nothing -> do
                mbGlob <- globalExpectedArity qIdent
                pure (const (HofHeadGlobal qIdent) <$> mbGlob)
        case mbHead of
          Nothing -> pure Nothing
          Just h -> do
            pairs <- traverse (\a -> lowerHofArg scope "parg" a) argExprs
            let
              stmts = Array.concatMap (\(Tuple s _) -> s) pairs
              hArgs = map (\(Tuple _ a) -> a) pairs
            pure (Just (Tuple stmts (HofPartial { head: h, args: hArgs, typeArgs })))
      _ -> pure Nothing

partialApplyHofValue
  :: Scope
  -> HofValue
  -> Array NeutralExpr
  -> Array ExprType
  -> CG (Tuple (Array WgslStmt) HofValue)
partialApplyHofValue scope hv argExprs typeArgs = case hv of
  HofLambda lam -> do
    let
      nArgs = Array.length argExprs
      boundParams = Array.take nArgs lam.params
      remParams = Array.drop nArgs lam.params
    bound <- foldl
      (\accM (Tuple (Tuple mbIdent lvl) argExpr) -> do
        acc <- accM
        let rawBase = identBase "harg" mbIdent
        Tuple s hArg <- lowerHofArg scope rawBase argExpr
        let
          nextLocals = case hArg of
            HofArgStorage info -> Map.insert lvl info acc.locals
            HofArgVal info -> Map.insert lvl info acc.locals
            HofArgHof _ -> acc.locals
          nextHofs = case hArg of
            HofArgHof childHv -> Map.insert lvl childHv acc.hofs
            _ -> acc.hofs
        pure { stmts: acc.stmts <> s, locals: nextLocals, hofs: nextHofs }
      )
      (pure { stmts: [], locals: lam.capturedLocals, hofs: lam.capturedHofs })
      (Array.zip boundParams argExprs)
    pure (Tuple bound.stmts (HofLambda (lam { params = remParams, capturedLocals = bound.locals, capturedHofs = bound.hofs })))
  HofPartial p -> do
    pairs <- traverse (\a -> lowerHofArg scope "parg" a) argExprs
    let
      stmts = Array.concatMap (\(Tuple s _) -> s) pairs
      hArgs = map (\(Tuple _ a) -> a) pairs
    pure (Tuple stmts (HofPartial (p { args = p.args <> hArgs, typeArgs = p.typeArgs <> typeArgs })))
  HofLoop _ ->
    failCG "Partial application of a local tail-recursive loop is not supported in WGSL."

applyHofValue
  :: Scope
  -> Maybe WgslType
  -> HofValue
  -> Array NeutralExpr
  -> Array ExprType
  -> CG LoweredExpr
applyHofValue scope expectedTy hv argExprs typeArgs = do
  when (scope.hofDepth >= 16) $
    failCG "Exceeded maximum static HOF specialization depth (16) in WGSL codegen."
  case hv of
    HofLambda lam -> do
      let
        nParams = Array.length lam.params
        nArgs = Array.length argExprs
      when (nArgs < nParams) $
        failCG ("Partial application of closure (expected " <> show nParams <> " args, got " <> show nArgs <> ") cannot be materialized as a runtime WGSL value.")
      let
        takenArgs = Array.take nParams argExprs
        extraArgs = Array.drop nParams argExprs
      bound <- foldl
        (\accM (Tuple (Tuple mbIdent lvl) argExpr) -> do
          acc <- accM
          let rawBase = identBase "harg" mbIdent
          Tuple s hArg <- lowerHofArg scope rawBase argExpr
          let
            nextLocals = case hArg of
              HofArgStorage info -> Map.insert lvl info acc.locals
              HofArgVal info -> Map.insert lvl info acc.locals
              HofArgHof _ -> acc.locals
            nextHofs = case hArg of
              HofArgHof childHv -> Map.insert lvl childHv acc.hofs
              _ -> acc.hofs
          pure { stmts: acc.stmts <> s, locals: nextLocals, hofs: nextHofs }
        )
        (pure { stmts: [], locals: lam.capturedLocals, hofs: lam.capturedHofs })
        (Array.zip lam.params takenArgs)
      let
        bodyScope =
          { locals: bound.locals
          , constInts: Map.empty
          , hofLocals: bound.hofs
          , typeSubst: Map.union lam.capturedTypeSubst scope.typeSubst
          , hofDepth: scope.hofDepth + 1
          , usedNames: scope.usedNames
          , tailLoop: Nothing
          }
      if Array.null extraArgs then do
        res <- lowerExpr bodyScope expectedTy lam.body
        pure (res { stmts = bound.stmts <> res.stmts })
      else do
        mbNext <- tryLowerHofValue bodyScope lam.body
        case mbNext of
          Just (Tuple s2 nextHv) -> do
            res <- applyHofValue bodyScope expectedTy nextHv extraArgs []
            pure (res { stmts = bound.stmts <> s2 <> res.stmts })
          Nothing ->
            failCG "Over-applied closure did not evaluate to a static function in WGSL."

    HofPartial p -> do
      pairs <- traverse (\a -> lowerHofArg scope "parg" a) argExprs
      let
        argStmts = Array.concatMap (\(Tuple s _) -> s) pairs
        allArgs = p.args <> map (\(Tuple _ a) -> a) pairs
        allTypeArgs = p.typeArgs <> typeArgs
      res <- applyHofHead scope expectedTy p.head allArgs allTypeArgs (map extractOuterType argExprs)
      pure (res { stmts = argStmts <> res.stmts })

    HofLoop lp ->
      let
        bodyBaseScope =
          { locals: lp.capturedLocals
          , constInts: Map.empty
          , hofLocals: lp.capturedHofs
          , typeSubst: Map.union lp.capturedTypeSubst scope.typeSubst
          , hofDepth: scope.hofDepth + 1
          , usedNames: scope.usedNames
          , tailLoop: Nothing
          }
      in
        lowerDirectTailLoop scope bodyBaseScope expectedTy Nothing lp.baseLvl lp.fnExpr argExprs

applyHofHead
  :: Scope
  -> Maybe WgslType
  -> HofHead
  -> Array HofArg
  -> Array ExprType
  -> Array (Maybe ExprType)
  -> CG LoweredExpr
applyHofHead scope expectedTy head hArgs typeArgs argExprTypes = case head of
  HofHeadBuiltin _ lowering -> do
    loweredArgs <- traverse hofArgToLowered hArgs
    let
      synthScope = emptyScope
      synthExprs = map (\_ -> NeutralExpr (Lit (LitInt 0))) loweredArgs
    lowerBuiltinCallFromLowered synthScope lowering synthExprs loweredArgs

  HofHeadCtor qIdent -> do
    loweredArgs <- traverse hofArgToLowered hArgs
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
      Just info -> constructAdtFromInfo [] info ctorName (map _.expr loweredArgs)
      Nothing -> case lookupSumCtor ctorFqn reg of
        Just { structInfo, ctorIndex } -> constructSumCtor structInfo ctorIndex (map _.expr loweredArgs)
        Nothing -> case lookupProductCtor ctorFqn reg of
          Just info -> constructAdtFromInfo [] info ctorName (map _.expr loweredArgs)
          Nothing -> failCG ("Unknown ADT constructor in HOF specialization: " <> ctorFqn)

  HofHeadGlobal qIdent -> do
    let hasHofArg = Array.any isHofArg hArgs
    st <- get
    let
      sigNeedsSpec = case Map.lookup qIdent st.globalTypes of
        Just rawTy ->
          let sig = extractFuncSignature rawTy
          in Array.any hasUnresolvedOrFunc sig.args || hasUnresolvedOrFunc sig.ret
        Nothing -> false
    if hasHofArg || sigNeedsSpec then
      inlineGlobalWithHofArgs scope expectedTy qIdent hArgs typeArgs argExprTypes
    else do
      let
        indexed = Array.mapWithIndex Tuple hArgs
        storageBindings = Array.mapMaybe
          (\(Tuple idx a) -> case a of
            HofArgStorage info -> Just (Tuple idx info.name)
            _ -> Nothing
          )
          indexed
      sig <- ensureFunctionSpec qIdent storageBindings
      when (Array.length hArgs /= Array.length sig.params) $
        failCG ("Partial application of '" <> showQual qIdent <> "' (expected " <> show (Array.length sig.params) <> " args, got " <> show (Array.length hArgs) <> ") is not supported in WGSL.")
      let
        runtimeArgs = Array.mapMaybe
          (case _ of
            HofArgVal info -> Just (EVar info.name)
            _ -> Nothing
          )
          hArgs
      pure { stmts: [], expr: ECall sig.wgslName runtimeArgs, ty: sig.ret }

hofArgToLowered :: HofArg -> CG LoweredExpr
hofArgToLowered = case _ of
  HofArgVal info -> pure { stmts: [], expr: EVar info.name, ty: info.ty }
  HofArgStorage info -> pure { stmts: [], expr: EVar info.name, ty: info.ty }
  HofArgHof _ -> failCG "Higher-order function passed to first-order WGSL builtin or constructor."

inlineGlobalHof
  :: Scope
  -> Maybe WgslType
  -> Qualified Ident
  -> Array NeutralExpr
  -> Array ExprType
  -> CG LoweredExpr
inlineGlobalHof scope expectedTy qIdent argExprs typeArgs = do
  when (scope.hofDepth >= 16) $
    failCG ("Exceeded maximum static HOF specialization depth (16) while specializing " <> showQual qIdent)
  st <- get
  fnExpr <- case Map.lookup qIdent st.globalExprs of
    Just e -> pure e
    Nothing -> failCG ("Unresolved PureScript HOF binding in WGSL codegen: " <> showQual qIdent)
  let
    peeled = peelLambdas fnExpr
    paramCount = Array.length peeled.params
  when (Array.length argExprs < paramCount) $
    failCG ("Partial application of '" <> showQual qIdent <> "' (expected " <> show paramCount <> " args, got " <> show (Array.length argExprs) <> ") cannot be materialized in WGSL.")
  let
    takenArgs = Array.take paramCount argExprs
    extraArgs = Array.drop paramCount argExprs
  pairs <- traverse
    (\(Tuple (Tuple mbIdent _) argExpr) ->
      let rawBase = identBase "harg" mbIdent
      in lowerHofArg scope rawBase argExpr
    )
    (Array.zip peeled.params takenArgs)
  let
    argStmts = Array.concatMap (\(Tuple s _) -> s) pairs
    hArgs = map (\(Tuple _ a) -> a) pairs
    argTypes = map extractOuterType takenArgs
  if Array.null extraArgs then do
    res <- inlineGlobalWithHofArgs scope expectedTy qIdent hArgs typeArgs argTypes
    pure (res { stmts = argStmts <> res.stmts })
  else do
    bodyScope <- buildInlinedGlobalScope scope qIdent peeled hArgs typeArgs argTypes
    mbNext <- tryLowerHofValue bodyScope peeled.body
    case mbNext of
      Just (Tuple s2 nextHv) -> do
        res <- applyHofValue bodyScope expectedTy nextHv extraArgs []
        pure (res { stmts = argStmts <> s2 <> res.stmts })
      Nothing ->
        failCG ("Over-applied function '" <> showQual qIdent <> "' did not evaluate to a static function in WGSL.")

buildInlinedGlobalScope
  :: Scope
  -> Qualified Ident
  -> { params :: Array (Tuple (Maybe Ident) Level), body :: NeutralExpr, outerType :: Maybe ExprType }
  -> Array HofArg
  -> Array ExprType
  -> Array (Maybe ExprType)
  -> CG Scope
buildInlinedGlobalScope scope qIdent peeled hArgs typeArgs argOuterTypes = do
  st <- get
  let
    rawType = case Map.lookup qIdent st.globalTypes of
      Just t -> Just t
      Nothing -> peeled.outerType
    fromTypeApps = case rawType of
      Just rt ->
        let
          tvs = collectForAllVars rt
          substTypeArgs = map (applyTypeSubst scope) typeArgs
        in Map.fromFoldable (Array.zip tvs substTypeArgs)
      Nothing -> Map.empty
    fromArgUnify = case rawType of
      Just rt ->
        let sig = extractFuncSignature rt
        in foldl
            (\m (Tuple patTy mbConc) -> case mbConc of
              Just cTy -> Map.union m (unifyExprTypes patTy (applyTypeSubst scope cTy))
              Nothing -> m
            )
            Map.empty
            (Array.zip sig.args argOuterTypes)
      Nothing -> Map.empty
    fnTypeSubst = Map.union fromTypeApps fromArgUnify
    bound = foldl
      (\acc (Tuple (Tuple _ lvl) hArg) -> case hArg of
        HofArgStorage info -> acc { locals = Map.insert lvl info acc.locals }
        HofArgVal info -> acc { locals = Map.insert lvl info acc.locals }
        HofArgHof hv -> acc { hofs = Map.insert lvl hv acc.hofs }
      )
      { locals: Map.empty, hofs: Map.empty }
      (Array.zip peeled.params hArgs)
  pure
    { locals: bound.locals
    , constInts: Map.empty
    , hofLocals: bound.hofs
    , typeSubst: fnTypeSubst
    , hofDepth: scope.hofDepth + 1
    , usedNames: scope.usedNames
    , tailLoop: Nothing
    }

inlineGlobalWithHofArgs
  :: Scope
  -> Maybe WgslType
  -> Qualified Ident
  -> Array HofArg
  -> Array ExprType
  -> Array (Maybe ExprType)
  -> CG LoweredExpr
inlineGlobalWithHofArgs scope expectedTy qIdent hArgs typeArgs argOuterTypes = do
  when (scope.hofDepth >= 16) $
    failCG ("Exceeded maximum static HOF specialization depth (16) while specializing " <> showQual qIdent)
  st <- get
  fnExpr <- case Map.lookup qIdent st.globalExprs of
    Just e -> pure e
    Nothing -> failCG ("Unresolved PureScript HOF binding in WGSL codegen: " <> showQual qIdent)
  let peeled = peelLambdas fnExpr
  when (Array.length hArgs /= Array.length peeled.params) $
    failCG ("Arity mismatch while specializing '" <> showQual qIdent <> "' (expected " <> show (Array.length peeled.params) <> ", got " <> show (Array.length hArgs) <> ").")
  bodyScope <- buildInlinedGlobalScope scope qIdent peeled hArgs typeArgs argOuterTypes
  lowerExpr bodyScope expectedTy peeled.body

lowerBuiltinCall :: Scope -> BuiltinLowering -> Array NeutralExpr -> CG LoweredExpr
lowerBuiltinCall scope lowering argExprs = do
  lowered <- traverse (lowerExpr scope Nothing) argExprs
  lowerBuiltinCallFromLowered scope lowering argExprs lowered

lowerBuiltinCallFromLowered :: Scope -> BuiltinLowering -> Array NeutralExpr -> Array LoweredExpr -> CG LoweredExpr
lowerBuiltinCallFromLowered scope lowering argExprs lowered = do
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
          "mat2x2<f32>" -> TMat2
          "mat3x3<f32>" -> TMat3
          "mat4x4<f32>" -> TMat4
          "determinant" -> TF32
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

    BuiltinCmpOp op -> case es of
      [ a, b ] -> pure { stmts: preStmts, expr: EBinOp op a b, ty: TBool }
      _ -> failCG ("WGSL comparison op '" <> op <> "' expected 2 arguments.")

    BuiltinCastExactF32 -> case es, ts of
      [ ELitF32 n ], _ -> pure { stmts: preStmts, expr: ELitF32 n, ty: TF32 }
      [ ELitF64 n ], _ -> pure { stmts: preStmts, expr: ELitF32 n, ty: TF32 }
      [ x ], [ TF32 ] -> pure { stmts: preStmts, expr: x, ty: TF32 }
      [ x ], _ -> pure { stmts: preStmts, expr: ECall "f32" [ x ], ty: TF32 }
      _, _ -> failCG "WGSL Float32 cast expected 1 argument."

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
      [ x ] -> do
        reg <- gets _.registry
        let
          actualTarget = if target == "f32" && reg.emitNativeF64 then "f64" else target
          retTy = if actualTarget == "f64" then TF64 else if actualTarget == "f32" then TF32 else if actualTarget == "i32" then TI32 else TU32
        pure { stmts: preStmts, expr: ECall actualTarget [ x ], ty: retTy }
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
      [ arr ], _ -> do
        lenE <- arrayLengthExprCG arr
        pure { stmts: preStmts, expr: lenE, ty: TI32 }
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

    BuiltinSafeArrayIndex -> failCG "Data.Array.index must be called directly (cannot be lowered via generic builtin call)."
    BuiltinSafeArrayIndexImpl -> failCG "Data.Array.indexImpl must be called directly (cannot be lowered via generic builtin call)."

    BuiltinIntDiv -> case es of
      [ a, b ] -> do
        strict <- gets _.strictEuclideanInt
        if strict then do
          modify_ (\s -> s { needIntDiv = true })
          pure { stmts: preStmts, expr: ECall "purwgsl_int_div" [ a, b ], ty: TI32 }
        else
          pure { stmts: preStmts, expr: EBinOp "/" a b, ty: TI32 }
      _ -> failCG "WGSL Data.EuclideanRing.intDiv expected 2 arguments."

    BuiltinIntMod -> case es of
      [ a, b ] -> do
        strict <- gets _.strictEuclideanInt
        if strict then do
          modify_ (\s -> s { needIntMod = true })
          pure { stmts: preStmts, expr: ECall "purwgsl_int_mod" [ a, b ], ty: TI32 }
        else
          pure { stmts: preStmts, expr: EBinOp "%" a b, ty: TI32 }
      _ -> failCG "WGSL Data.EuclideanRing.intMod expected 2 arguments."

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

    BuiltinHalfTo -> case es of
      [ x ] -> do
        f16 <- gets (_.enableF16 <<< _.registry)
        if f16 then pure { stmts: preStmts, expr: ECall "f16" [ x ], ty: TF16 }
        else pure { stmts: preStmts, expr: x, ty: TF32 }
      _ -> failCG "Purwgsl.Half.toHalf expected 1 argument."

    BuiltinHalfFrom -> case es of
      [ x ] -> do
        f16 <- gets (_.enableF16 <<< _.registry)
        if f16 then pure { stmts: preStmts, expr: ECall "f32" [ x ], ty: TF32 }
        else pure { stmts: preStmts, expr: x, ty: TF32 }
      _ -> failCG "Purwgsl.Half.fromHalf expected 1 argument."

    BuiltinVec4hTo -> case es of
      [ v ] -> do
        f16 <- gets (_.enableF16 <<< _.registry)
        if f16 then pure { stmts: preStmts, expr: ECall "vec4<f16>" [ v ], ty: TVec4h }
        else pure { stmts: preStmts, expr: v, ty: TVec4 }
      _ -> failCG "Purwgsl.Half.toVec4h expected 1 Vec4 argument."

    BuiltinVec4hFrom -> case es of
      [ v ] -> do
        f16 <- gets (_.enableF16 <<< _.registry)
        if f16 then pure { stmts: preStmts, expr: ECall "vec4<f32>" [ v ], ty: TVec4 }
        else pure { stmts: preStmts, expr: v, ty: TVec4 }
      _ -> failCG "Purwgsl.Half.fromVec4h expected 1 Vec4h argument."

    BuiltinVec4hCtor -> case es of
      [ a, b, c, d ] -> do
        f16 <- gets (_.enableF16 <<< _.registry)
        if f16 then pure { stmts: preStmts, expr: ECall "vec4<f16>" [ a, b, c, d ], ty: TVec4h }
        else pure { stmts: preStmts, expr: ECall "vec4<f32>" [ a, b, c, d ], ty: TVec4 }
      _ -> failCG "Purwgsl.Half.vec4h expected 4 Half arguments."

    BuiltinHalfDot -> case es of
      [ a, b ] -> do
        f16 <- gets (_.enableF16 <<< _.registry)
        pure { stmts: preStmts, expr: ECall "dot" [ a, b ], ty: if f16 then TF16 else TF32 }
      _ -> failCG "Purwgsl.Half.dot4h expected 2 Vec4h arguments."

arrayLengthExprCG :: WgslExpr -> CG WgslExpr
arrayLengthExprCG arrExpr = case arrExpr of
  EVar nm -> do
    lens <- gets _.capLenExprs
    case Map.lookup nm lens of
      Just lenE -> pure lenE
      Nothing -> pure (ECall "i32" [ ECall "arrayLength" [ ERef arrExpr ] ])
  _ -> pure (ECall "i32" [ ECall "arrayLength" [ ERef arrExpr ] ])

isMaybeJustExpr :: NeutralExpr -> Boolean
isMaybeJustExpr expr = case stripTypeExpr expr of
  NeutralExpr (CtorDef _ (ProperName "Maybe") (Ident "Just") _) -> true
  NeutralExpr (Var (Qualified (Just (ModuleName "Data.Maybe")) (Ident "Just"))) -> true
  NeutralExpr (Abs binders body)
    | NEA.length binders == 1 ->
        let Tuple _ lvl = NEA.head binders
        in case stripTypeExpr body of
          NeutralExpr (CtorSaturated (Qualified (Just (ModuleName "Data.Maybe")) (Ident "Just")) _ _ _ [ Tuple _ arg ]) ->
            case stripTypeExpr arg of
              NeutralExpr (Local _ argLvl) -> argLvl == lvl
              _ -> false
          _ -> false
  _ -> false

isMaybeNothingExpr :: NeutralExpr -> Boolean
isMaybeNothingExpr expr = case stripTypeExpr expr of
  NeutralExpr (CtorSaturated (Qualified (Just (ModuleName "Data.Maybe")) (Ident "Nothing")) _ _ _ []) -> true
  NeutralExpr (Var (Qualified (Just (ModuleName "Data.Maybe")) (Ident "Nothing"))) -> true
  _ -> false

lowerSafeArrayIndex :: Scope -> Maybe WgslType -> NeutralExpr -> NeutralExpr -> CG LoweredExpr
lowerSafeArrayIndex scope expectedTy arrExpr idxExpr = do
  arr <- lowerExpr scope Nothing arrExpr
  elemTy <- case arr.ty of
    TArray el _ -> pure el
    _ -> failCG "Data.Array.index expected an Array storage argument."
  idx <- lowerExpr scope (Just TI32) idxExpr
  when (idx.ty /= TI32) $
    failCG "Data.Array.index expected an Int index argument."
  lenExpr <- case arr.ty of
    TArray _ (Just n) -> pure (ELitI32 n)
    _ -> arrayLengthExprCG arr.expr
  maybeStructTy <- case expectedTy of
    Just t@(TStruct sName) -> do
      reg <- gets _.registry
      case lookupStruct sName reg of
        Just { kind: SumAdtStruct s } | s.fqn == "Data.Maybe.Maybe" -> pure t
        _ -> resolveTypeCG (ADT "Data.Maybe.Maybe" [ "Data", "Maybe", "Maybe" ] [ wgslToApproxExprType elemTy ])
    _ ->
      resolveTypeCG (ADT "Data.Maybe.Maybe" [ "Data", "Maybe", "Maybe" ] [ wgslToApproxExprType elemTy ])
  structName <- case maybeStructTy of
    TStruct sn -> pure sn
    _ -> failCG "Failed to resolve WGSL struct for Data.Maybe.Maybe."
  reg <- gets _.registry
  structInfo <- case lookupStruct structName reg of
    Just info -> pure info
    Nothing -> failCG ("Missing Data.Maybe.Maybe struct in registry: " <> structName)
  { nothingTag, justTag } <- case structInfo.kind of
    SumAdtStruct s ->
      case Array.find (\c -> c.name == "Nothing") s.constructors, Array.find (\c -> c.name == "Just") s.constructors of
        Just nc, Just jc -> pure { nothingTag: nc.tag, justTag: jc.tag }
        _, _ -> failCG ("Missing Nothing/Just constructors in " <> structName)
    _ -> failCG ("Expected SumAdtStruct for Data.Maybe.Maybe, got " <> structName)
  idxTmp <- freshTemp "aidx"
  resTmp <- freshTemp "ares"
  nothingLowered <- constructSumCtor structInfo nothingTag []
  justLowered <- constructSumCtor structInfo justTag [ EIndex arr.expr (ECall "u32" [ EVar idxTmp ]) ]
  let
    cond = EBinOp "&&"
      (EBinOp ">=" (EVar idxTmp) (ELitI32 0))
      (EBinOp "<" (EVar idxTmp) lenExpr)
    stmts =
      arr.stmts
        <> idx.stmts
        <> nothingLowered.stmts
        <> [ SLet idxTmp (Just TI32) idx.expr
           , SVar resTmp (Just maybeStructTy) (Just nothingLowered.expr)
           , SIf cond (justLowered.stmts <> [ SAssign (EVar resTmp) justLowered.expr ]) []
           ]
  pure { stmts, expr: EVar resTmp, ty: maybeStructTy }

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
    "Purwgsl.Mat.Mat2" -> pure { stmts: preStmts, expr: ECall "mat2x2<f32>" argExprs, ty: TMat2 }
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
      else case lookupCompactEnumCtor fqn reg of
        Just { tag } ->
          pure { stmts: preStmts, expr: ELitU32 tag, ty: TU32 }
        Nothing -> case expectedTy of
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
      OpNumberNegate -> pure { stmts: a.stmts, expr: EUnary "-" a.expr, ty: a.ty }
      OpArrayLength -> do
        lenE <- arrayLengthExprCG a.expr
        pure { stmts: a.stmts, expr: lenE, ty: TI32 }
      OpIsTag qCtor@(Qualified _ (Ident ctorName)) -> case a.ty of
        TU32 -> do
          reg <- gets _.registry
          case lookupCompactEnumCtor (qualToFqn qCtor) reg of
            Just { tag } -> pure
              { stmts: a.stmts
              , expr: EBinOp "==" a.expr (ELitU32 tag)
              , ty: TBool
              }
            Nothing -> failCG ("OpIsTag '" <> ctorName <> "' applied to non-enum u32 value.")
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
        TMat2 -> pure { stmts: a.stmts, expr: ELitBool true, ty: TBool }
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
      OpIntNum num -> do
        strict <- gets _.strictEuclideanInt
        if strict then
          case num of
            OpDivide -> do
              modify_ (\s -> s { needIntDiv = true })
              pure { stmts, expr: ECall "purwgsl_int_div" [ a.expr, b.expr ], ty: TI32 }
            OpMod -> do
              modify_ (\s -> s { needIntMod = true })
              pure { stmts, expr: ECall "purwgsl_int_mod" [ a.expr, b.expr ], ty: TI32 }
            _ ->
              pure { stmts, expr: EBinOp (numOp num) a.expr b.expr, ty: TI32 }
        else
          pure { stmts, expr: EBinOp (numOp num) a.expr b.expr, ty: TI32 }
      OpNumberNum num -> pure { stmts, expr: EBinOp (numOp num) a.expr b.expr, ty: a.ty }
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
  NeutralExpr (Typed ty inner) -> do
    mbTy <- tryResolveTypeCG scope ty
    case mbTy of
      Just w -> pure w
      Nothing -> inferExprWgslType scope inner
  NeutralExpr (Syn.TypeApp inner _) -> inferExprWgslType scope inner
  NeutralExpr (Lit lit) -> case lit of
    LitNumber _ -> do
      reg <- gets _.registry
      pure (if reg.emitNativeF64 then TF64 else TF32)
    LitInt _ -> pure TI32
    LitBoolean _ -> pure TBool
    _ -> failCG "Cannot infer WGSL type of unsupported literal."
  NeutralExpr (Local _ lvl) ->
    case Map.lookup lvl scope.constInts of
      Just _ -> pure TI32
      Nothing -> case Map.lookup lvl scope.locals of
        Just info -> pure info.ty
        Nothing -> failCG ("Unbound local during type inference at level " <> show (unwrap lvl))
  NeutralExpr (Let mbIdent lvl valExpr body) -> do
    Tuple _ scope' <- bindLetLocal scope mbIdent lvl valExpr
    inferExprWgslType scope' body
  NeutralExpr (Branch branches fallback) ->
    let
      candidates = Array.snoc (map (\(Pair _ b) -> b) (NEA.toArray branches)) fallback
      nonTail = Array.find (\b -> not (isUnreachableExpr b) && not (isTailLoopExpr scope b)) candidates
    in case nonTail of
      Just b -> inferExprWgslType scope b
      Nothing ->
        let Pair _ firstBody = NEA.head branches
        in inferExprWgslType scope firstBody
  NeutralExpr (LetRec _ _ body) -> inferExprWgslType scope body
  NeutralExpr (PrimOp op) -> case op of
    Op1 OpBooleanNot _ -> pure TBool
    Op1 (OpIsTag _) _ -> pure TBool
    Op1 OpIntBitNot _ -> pure TI32
    Op1 OpIntNegate _ -> pure TI32
    Op1 OpNumberNegate _ -> do
      reg <- gets _.registry
      pure (if reg.emitNativeF64 then TF64 else TF32)
    Op1 OpArrayLength _ -> pure TI32
    Op2 (OpNumberNum _) _ _ -> do
      reg <- gets _.registry
      pure (if reg.emitNativeF64 then TF64 else TF32)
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

isTailLoopExpr :: Scope -> NeutralExpr -> Boolean
isTailLoopExpr scope expr = case stripTypeExpr expr of
  NeutralExpr (App fn args) -> case checkTailLoopCall scope fn (NEA.toArray args) of
    Just _ -> true
    Nothing -> false
  NeutralExpr (UncurriedApp fn args) -> case checkTailLoopCall scope fn args of
    Just _ -> true
    Nothing -> false
  NeutralExpr (Let _ _ _ body) -> isTailLoopExpr scope body
  _ -> false

collectAppSpineWithTypes :: NeutralExpr -> { headExpr :: NeutralExpr, argExprs :: Array NeutralExpr, typeArgs :: Array ExprType }
collectAppSpineWithTypes = go [] []
  where
  go accArgs accTypes (NeutralExpr syn) = case syn of
    Typed _ inner -> go accArgs accTypes inner
    Syn.TypeApp inner ty -> go accArgs (Array.cons ty accTypes) inner
    App f args -> go (NEA.toArray args <> accArgs) accTypes f
    UncurriedApp f args -> go (args <> accArgs) accTypes f
    other -> { headExpr: NeutralExpr other, argExprs: accArgs, typeArgs: accTypes }

collectAppSpine :: NeutralExpr -> Tuple NeutralExpr (Array NeutralExpr)
collectAppSpine expr =
  let { headExpr, argExprs } = collectAppSpineWithTypes expr
  in Tuple headExpr argExprs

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
