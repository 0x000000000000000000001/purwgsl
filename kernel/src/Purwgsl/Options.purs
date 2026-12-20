module Purwgsl.Options
  ( CliOptions
  , WorkgroupSize
  , WorkgroupKernelSpec
  , parseOptions
  , usageText
  ) where

import Prelude

import Data.Array as Array
import Data.Either (Either(..))
import Data.Int as Int
import Data.Maybe (Maybe(..))
import Data.String as String
import Data.String.Pattern (Pattern(..))

type WorkgroupSize =
  { x :: Int
  , y :: Int
  , z :: Int
  }

type WorkgroupKernelSpec =
  { loadFn :: String
  , stepFn :: String
  , storeFn :: String
  }

type CliOptions =
  { outputDir :: String
  , explicitOutput :: Boolean
  , projectDir :: String
  , spagoMode :: Boolean
  , spagoTest :: Boolean
  , spagoPackage :: Maybe String
  , sources :: Array String
  , fromCorefn :: Boolean
  , emitTcorefn :: Boolean
  , forceBuild :: Boolean
  , strictWarnings :: Boolean
  , jsonErrors :: Boolean
  , censorCodes :: Array String
  , mainModule :: String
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
  , outWgsl :: Maybe String
  , outLayout :: Maybe String
  , outDir :: String
  , paramsName :: String
  , itemName :: String
  , vertexName :: String
  , varyingsName :: String
  , instanceName :: String
  , verbose :: Boolean
  , dumpAst :: Boolean
  , showHelp :: Boolean
  }

defaultOptions :: CliOptions
defaultOptions =
  { outputDir: "output"
  , explicitOutput: false
  , projectDir: "."
  , spagoMode: false
  , spagoTest: false
  , spagoPackage: Nothing
  , sources: []
  , fromCorefn: false
  , emitTcorefn: false
  , forceBuild: false
  , strictWarnings: false
  , jsonErrors: false
  , censorCodes: []
  , mainModule: ""
  , kernel: Nothing
  , kernels: []
  , workgroupKernel: Nothing
  , workgroupRounds: Nothing
  , vertex: Nothing
  , fragment: Nothing
  , fragments: []
  , workgroupSize: { x: 64, y: 1, z: 1 }
  , explicitWorkgroupSize: false
  , enableF16: false
  , outWgsl: Nothing
  , outLayout: Nothing
  , outDir: "dist"
  , paramsName: "Params"
  , itemName: "Item"
  , vertexName: "Vertex"
  , varyingsName: "Varyings"
  , instanceName: "Instance"
  , verbose: false
  , dumpAst: false
  , showHelp: false
  }

usageText :: String
usageText =
  """purwgsl: Autonomous PureScript-to-WebGPU WGSL compiler (embedded mu + PBO)

Usage:
  purwgsl --main <Module> [options]

Options:
  --main <Module>         Target PureScript module name (required)
  --kernel <name>         Exported pure step function to wrap as @compute entrypoint
  --kernels <k1,k2,...>   Compile multiple @compute kernels into one shared WGSL module
  --workgroup-kernel <load,step,store>  Cooperative var<workgroup> + workgroupBarrier() kernel
  --workgroup-rounds <N>  Fixed round count for workgroup barrier loop (default: u_params.rounds)
  --vertex <name>         Exported pure vertex function (paired with --fragment)
  --fragment <name>       Exported pure fragment function (fullscreen or paired with --vertex)
  --fragments <f1,f2,...> Multiple fullscreen @fragment entrypoints in one unified WGSL module (combinable with --kernels & --vertex/--fragment)
  --workgroup-size <x[,y[,z]]>  Compute workgroup size (default: 64 for 1D, 8,8 for 2D)
  --enable-f16            Emit WGSL `enable f16;` and lower Purwgsl.Half to native f16/vec4<f16>
  --out-dir <dir>         Output directory for .wgsl and .layout.js (default: dist)
  --out <file.wgsl>       Explicit output path for generated WGSL file
  --layout <file.js>      Explicit output path for generated host JS layout bridge
  --params-name <Name>    Struct name for uniform params record (default: Params)
  --item-name <Name>      Struct name for compute storage item record (default: Item)
  --vertex-name <Name>    Struct name for vertex input record (default: Vertex)
  --varyings-name <Name>  Struct name for vertex-to-fragment varyings record (default: Varyings)
  --instance-name <Name>  Struct name for instanced storage buffer record (default: Instance)
  --spago                 Compile Spago project directly from .purs via embedded mu
  --spago-test            Include test/**/*.purs when compiling a Spago project
  --spago-package <name>  Select a workspace package from spago.lock
  --project-dir <dir>     Spago project directory containing spago.yaml (default: .)
  --sources <glob>        Compile explicit .purs file(s)/glob via embedded mu (repeatable)
  --from-corefn           Read pre-generated TAST corefn.json files from --output
  --output <dir>          Output/cache directory (default: output)
  --emit-tcorefn          Also emit corefn.json files when compiling via mu
  --force                 Bypass .mu-cache and recompile all modules
  --strict                Fail on compiler warnings
  --censor-codes <csv>    Comma-separated warning codes to silence
  --json-errors           Emit diagnostics as JSON
  --verbose               Print compilation and memory layout diagnostics
  --dump-ast              Print optimized PBO bindings before WGSL emission
  -h, --help              Show this help message"""

parseOptions :: Array String -> Either String CliOptions
parseOptions args =
  go args defaultOptions >>= validate
  where
  go remaining opts = case Array.uncons remaining of
    Nothing -> Right opts
    Just { head: flag, tail: rest } -> case flag of
      "-h" -> Right (opts { showHelp = true })
      "--help" -> Right (opts { showHelp = true })
      "--verbose" -> go rest (opts { verbose = true })
      "--dump-ast" -> go rest (opts { dumpAst = true })
      "--spago" -> go rest (opts { spagoMode = true })
      "--spago-test" -> go rest (opts { spagoMode = true, spagoTest = true })
      "--from-corefn" -> go rest (opts { fromCorefn = true })
      "--emit-tcorefn" -> go rest (opts { emitTcorefn = true })
      "--force" -> go rest (opts { forceBuild = true })
      "--strict" -> go rest (opts { strictWarnings = true })
      "--json-errors" -> go rest (opts { jsonErrors = true })
      "--enable-f16" -> go rest (opts { enableF16 = true })
      "--output" -> needArg "--output" rest \val rest' -> go rest' (opts { outputDir = val, explicitOutput = true })
      "--project-dir" -> needArg "--project-dir" rest \val rest' -> go rest' (opts { projectDir = val })
      "--spago-package" -> needArg "--spago-package" rest \val rest' -> go rest' (opts { spagoPackage = Just val })
      "--sources" -> needArg "--sources" rest \val rest' -> go rest' (opts { sources = Array.snoc opts.sources val })
      "--censor-codes" -> needArg "--censor-codes" rest \val rest' ->
        let
          codes = Array.filter (_ /= "") (map String.trim (String.split (Pattern ",") val))
        in
          go rest' (opts { censorCodes = opts.censorCodes <> codes })
      "--main" -> needArg "--main" rest \val rest' -> go rest' (opts { mainModule = val })
      "--kernel" -> needArg "--kernel" rest \val rest' -> go rest' (opts { kernel = Just val })
      "--kernels" -> needArg "--kernels" rest \val rest' ->
        let
          ks = Array.filter (_ /= "") (map String.trim (String.split (Pattern ",") val))
        in
          if Array.null ks then Left ("Invalid --kernels value '" <> val <> "'. Expected comma-separated kernel names.")
          else go rest' (opts { kernels = opts.kernels <> ks })
      "--workgroup-kernel" -> needArg "--workgroup-kernel" rest \val rest' ->
        case map String.trim (String.split (Pattern ",") val) of
          [ loadFn, stepFn, storeFn ] | loadFn /= "" && stepFn /= "" && storeFn /= "" ->
            go rest' (opts { workgroupKernel = Just { loadFn, stepFn, storeFn } })
          _ ->
            Left ("Invalid --workgroup-kernel value '" <> val <> "'. Expected 'loadFn,stepFn,storeFn'.")
      "--workgroup-rounds" -> needArg "--workgroup-rounds" rest \val rest' ->
        case Int.fromString val of
          Just n | n >= 0 -> go rest' (opts { workgroupRounds = Just n })
          _ -> Left ("Invalid --workgroup-rounds value '" <> val <> "'. Expected non-negative integer.")
      "--vertex" -> needArg "--vertex" rest \val rest' -> go rest' (opts { vertex = Just val })
      "--fragment" -> needArg "--fragment" rest \val rest' -> go rest' (opts { fragment = Just val })
      "--fragments" -> needArg "--fragments" rest \val rest' ->
        let
          fs = Array.filter (_ /= "") (map String.trim (String.split (Pattern ",") val))
        in
          if Array.null fs then Left ("Invalid --fragments value '" <> val <> "'. Expected comma-separated fragment names.")
          else go rest' (opts { fragments = opts.fragments <> fs })
      "--out-dir" -> needArg "--out-dir" rest \val rest' -> go rest' (opts { outDir = val })
      "--out" -> needArg "--out" rest \val rest' -> go rest' (opts { outWgsl = Just val })
      "--layout" -> needArg "--layout" rest \val rest' -> go rest' (opts { outLayout = Just val })
      "--params-name" -> needArg "--params-name" rest \val rest' -> go rest' (opts { paramsName = val })
      "--item-name" -> needArg "--item-name" rest \val rest' -> go rest' (opts { itemName = val })
      "--vertex-name" -> needArg "--vertex-name" rest \val rest' -> go rest' (opts { vertexName = val })
      "--varyings-name" -> needArg "--varyings-name" rest \val rest' -> go rest' (opts { varyingsName = val })
      "--instance-name" -> needArg "--instance-name" rest \val rest' -> go rest' (opts { instanceName = val })
      "--workgroup-size" -> needArg "--workgroup-size" rest \val rest' ->
        case parseWorkgroupSize val of
          Right wg -> go rest' (opts { workgroupSize = wg, explicitWorkgroupSize = true })
          Left err -> Left err
      other -> Left ("Unknown option: " <> other <> "\n\n" <> usageText)

  parseWorkgroupSize raw =
    let
      parts = map String.trim (String.split (Pattern ",") raw)
      parsePos s = case Int.fromString s of
        Just n | n > 0 -> Right n
        _ -> Left ("Invalid --workgroup-size component: " <> s)
    in
      case parts of
        [ sx ] -> do
          x <- parsePos sx
          Right { x, y: 1, z: 1 }
        [ sx, sy ] -> do
          x <- parsePos sx
          y <- parsePos sy
          Right { x, y, z: 1 }
        [ sx, sy, sz ] -> do
          x <- parsePos sx
          y <- parsePos sy
          z <- parsePos sz
          Right { x, y, z }
        _ -> Left ("Invalid --workgroup-size value (expected X, X,Y, or X,Y,Z): " <> raw)

  needArg flag rest cont = case Array.uncons rest of
    Nothing -> Left ("Missing value for " <> flag)
    Just { head, tail } -> cont head tail

  validate opts
    | opts.showHelp = Right opts
    | opts.mainModule == "" = Left ("Missing required option --main <Module>\n\n" <> usageText)
    | Just _ <- opts.kernel, not (Array.null opts.kernels) =
        Left "Cannot combine --kernel and --kernels in the same invocation."
    | Just _ <- opts.vertex, Nothing <- opts.fragment =
        Left "--vertex requires --fragment to emit a complete graphics pipeline."
    | otherwise = Right opts
