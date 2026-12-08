module Main (main) where

import Prelude

import Data.Array as Array
import Data.Either (Either(..))
import Data.Foldable (class Foldable, foldl)
import Data.List as List
import Data.Map (Map)
import Data.Map as Map
import Data.Maybe (Maybe(..), fromMaybe)
import Data.Newtype (unwrap)
import Data.Set as Set
import Data.String as String
import Data.String.Pattern (Pattern(..), Replacement(..))
import Data.Tuple (Tuple(..))
import Effect (Effect)
import Effect.Aff (Aff, runAff_, throwError)
import Effect.Class (liftEffect)
import Effect.Console as Console
import Effect.Exception (error, message)
import Effect.Ref as Ref
import Node.Encoding (Encoding(..))
import Node.FS.Aff as FS
import PureScript.Backend.Optimizer.Builder (buildModules)
import PureScript.Backend.Optimizer.Convert (BackendModule)
import PureScript.Backend.Optimizer.CoreFn (Ann(..), Bind(..), Binding(..), ExprType, Ident(..), Module(..), ModuleName(..), Qualified(..))
import PureScript.Backend.Optimizer.Directives (parseDirectiveFile)
import PureScript.Backend.Optimizer.Directives.Defaults (defaultDirectives)
import Purwgsl.BuildInputs (loadModules, selectReachableModules)
import Purwgsl.Builtins (builtinInlineDirectives, wgslForeignSemantics)
import Purwgsl.CodeGen (compileToWgsl)
import Purwgsl.Frontend.Compile (runMuFrontend)
import Purwgsl.Frontend.MuHost as MuHost
import Purwgsl.Monomorphize (monomorphizeModules)
import Purwgsl.Options (CliOptions, parseOptions, usageText)

foreign import mkdirRecursive :: String -> Effect Unit
foreign import dirnamePath :: String -> String
foreign import cliArgs :: Effect (Array String)
foreign import exitFailure :: Effect Unit

main :: Effect Unit
main = runAff_ onComplete do
  rawArgs <- liftEffect cliArgs
  let expandedArgs = Array.concatMap (String.split (Pattern " ")) rawArgs
  opts <- case parseOptions expandedArgs of
    Left msg -> throwError (error msg)
    Right parsed -> pure parsed
  if opts.showHelp then
    liftEffect (Console.log usageText)
  else
    runCompile opts
  where
  onComplete = case _ of
    Right _ -> pure unit
    Left err -> do
      Console.error ("[purwgsl] error: " <> message err)
      exitFailure

runCompile :: CliOptions -> Aff Unit
runCompile opts = do
  let targetMod = ModuleName opts.mainModule
  useMu <- liftEffect (shouldUseMu opts)
  allMods <-
    if useMu then do
      let
        spagoMode = opts.spagoMode || Array.null opts.sources
        cacheOutputDir =
          if opts.explicitOutput then opts.outputDir
          else if opts.projectDir == "." then opts.outputDir
          else opts.projectDir <> "/output"
      res <- runMuFrontend
        { workspaceDir: opts.projectDir
        , spagoMode
        , spagoTest: opts.spagoTest
        , spagoPackage: opts.spagoPackage
        , sources: opts.sources
        , outputDir: cacheOutputDir
        , emitTcorefn: opts.emitTcorefn
        , forceBuild: opts.forceBuild
        , jsonErrors: opts.jsonErrors
        , censorCodes: opts.censorCodes
        , strictWarnings: opts.strictWarnings
        , mainModule: Just opts.mainModule
        , pruneToMain: true
        , quiet: not opts.verbose
        }
      pure res.modules
    else
      loadModules opts.outputDir

  reachableMods <- case selectReachableModules targetMod allMods of
    Left err -> throwError (error err)
    Right mods -> pure mods

  when opts.verbose $
    liftEffect $ Console.error $ "[purwgsl] Loaded " <> show (List.length reachableMods) <> " reachable TAST module(s) for " <> opts.mainModule

  -- Run PBO TAST monomorphization (specializes polymorphic functions & typeclasses)
  let monoMods = monomorphizeModules reachableMods
  let rawTypes = collectRawCoreFnTypes monoMods

  backendModsRef <- liftEffect (Ref.new ([] :: Array BackendModule))

  let
    baseDirectives = (parseDirectiveFile defaultDirectives).directives
    mergedDirectives = Map.union builtinInlineDirectives baseDirectives

  buildModules
    { directives: mergedDirectives
    , rewriteLimit: 100
    , analyzeCustom: \_ _ -> Nothing
    , foreignSemantics: wgslForeignSemantics
    , traceIdents: Set.empty
    , onPrepareModule: \_ m -> pure m
    , onSkipModule: \_ _ -> pure Nothing
    , onCodegenModule: \_ _ backendMod _ -> do
        liftEffect $ Ref.modify_ (\arr -> Array.snoc arr backendMod) backendModsRef
    }
    monoMods

  backendMods <- liftEffect (Ref.read backendModsRef)

  when opts.dumpAst $
    liftEffect $ Console.error $ dumpBackendSummary targetMod backendMods

  let
    cfg =
      { mainModule: targetMod
      , kernel: opts.kernel
      , vertex: opts.vertex
      , fragment: opts.fragment
      , workgroupSize: opts.workgroupSize
      , explicitWorkgroupSize: opts.explicitWorkgroupSize
      , paramsName: opts.paramsName
      , itemName: opts.itemName
      , vertexName: opts.vertexName
      , varyingsName: opts.varyingsName
      }
  compiled <- case compileToWgsl cfg rawTypes backendMods of
    Left err -> throwError (error ("WGSL codegen error: " <> err))
    Right out -> pure out

  let
    modFileStem = String.toLower (String.replaceAll (Pattern ".") (Replacement "_") opts.mainModule)
    wgslPath = fromMaybe (opts.outDir <> "/" <> modFileStem <> ".wgsl") opts.outWgsl
    layoutPath = fromMaybe (opts.outDir <> "/" <> modFileStem <> ".layout.js") opts.outLayout

  liftEffect $ mkdirRecursive (dirnamePath wgslPath)
  liftEffect $ mkdirRecursive (dirnamePath layoutPath)
  FS.writeTextFile UTF8 wgslPath compiled.wgsl
  FS.writeTextFile UTF8 layoutPath compiled.layoutJs

  liftEffect $ (if opts.jsonErrors then Console.error else Console.log) $
    "Compiled " <> opts.mainModule
      <> (case opts.kernel, opts.vertex, opts.fragment of
            Just k, _, _ -> "." <> k <> " (@compute)"
            _, Just v, Just f -> "." <> v <> "+" <> f <> " (@vertex + @fragment)"
            _, Nothing, Just f -> "." <> f <> " (@fragment)"
            _, _, _ -> "")
      <> " -> " <> wgslPath <> " & " <> layoutPath

shouldUseMu :: CliOptions -> Effect Boolean
shouldUseMu opts
  | opts.spagoMode || not (Array.null opts.sources) = pure true
  | opts.fromCorefn = pure false
  | opts.explicitOutput = do
      hasCorefn <- MuHost.hasCorefnOutput opts.outputDir
      if hasCorefn then pure false
      else MuHost.fileExists (opts.projectDir <> "/spago.yaml")
  | otherwise = do
      hasYaml <- MuHost.fileExists (opts.projectDir <> "/spago.yaml")
      if not hasYaml then pure false
      else do
        hasCorefn <- MuHost.hasCorefnOutput opts.outputDir
        pure (not hasCorefn)

collectRawCoreFnTypes :: forall f. Foldable f => f (Module Ann) -> Map (Qualified Ident) ExprType
collectRawCoreFnTypes = foldl addMod Map.empty
  where
  addMod acc (Module m) = foldl (addBind m.name) acc m.decls
  addBind modName acc = case _ of
    NonRec (Binding (Ann ann) ident _) -> case ann.type of
      Just ty -> Map.insert (Qualified (Just modName) ident) ty acc
      Nothing -> acc
    Rec bs ->
      foldl
        (\a (Binding (Ann ann) ident _) -> case ann.type of
          Just ty -> Map.insert (Qualified (Just modName) ident) ty a
          Nothing -> a
        )
        acc
        bs

dumpBackendSummary :: ModuleName -> Array BackendModule -> String
dumpBackendSummary targetMod mods =
  case Array.find (\m -> m.name == targetMod) mods of
    Nothing -> "[purwgsl] Target module not found in optimized modules"
    Just m ->
      let
        names = Array.concatMap (\g -> map (\(Tuple (Ident n) _) -> n) g.bindings) m.bindings
        decls = map _.name m.dataDecls
      in
        "[purwgsl] Module " <> unwrap m.name
          <> "\n  dataDecls: " <> String.joinWith ", " decls
          <> "\n  bindings:  " <> String.joinWith ", " names
