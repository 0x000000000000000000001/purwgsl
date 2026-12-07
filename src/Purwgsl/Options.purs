module Purwgsl.Options
  ( CliOptions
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
  , fragment :: Maybe String
  , workgroupSize :: Int
  , outWgsl :: Maybe String
  , outLayout :: Maybe String
  , outDir :: String
  , paramsName :: String
  , itemName :: String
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
  , fragment: Nothing
  , workgroupSize: 64
  , outWgsl: Nothing
  , outLayout: Nothing
  , outDir: "dist"
  , paramsName: "Params"
  , itemName: "Item"
  , verbose: false
  , dumpAst: false
  , showHelp: false
  }

usageText :: String
usageText =
  """purwgsl — Autonomous PureScript-to-WebGPU WGSL compiler (embedded mu + PBO)

Usage:
  purwgsl --main <Module> [options]

Options:
  --main <Module>         Target PureScript module name (required)
  --kernel <name>         Exported pure step function to wrap as @compute entrypoint
  --fragment <name>       Exported pure pixel function to wrap as @vertex + @fragment shader
  --workgroup-size <int>  Compute shader workgroup size (default: 64)
  --out-dir <dir>         Output directory for .wgsl and .layout.js (default: dist)
  --out <file.wgsl>       Explicit output path for generated WGSL file
  --layout <file.js>      Explicit output path for generated host JS layout bridge
  --params-name <Name>    Struct name for kernel uniform params record (default: Params)
  --item-name <Name>      Struct name for kernel storage item record (default: Item)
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
      "--fragment" -> needArg "--fragment" rest \val rest' -> go rest' (opts { fragment = Just val })
      "--out-dir" -> needArg "--out-dir" rest \val rest' -> go rest' (opts { outDir = val })
      "--out" -> needArg "--out" rest \val rest' -> go rest' (opts { outWgsl = Just val })
      "--layout" -> needArg "--layout" rest \val rest' -> go rest' (opts { outLayout = Just val })
      "--params-name" -> needArg "--params-name" rest \val rest' -> go rest' (opts { paramsName = val })
      "--item-name" -> needArg "--item-name" rest \val rest' -> go rest' (opts { itemName = val })
      "--workgroup-size" -> needArg "--workgroup-size" rest \val rest' ->
        case Int.fromString val of
          Just n | n > 0 -> go rest' (opts { workgroupSize = n })
          _ -> Left ("Invalid --workgroup-size value: " <> val)
      other -> Left ("Unknown option: " <> other <> "\n\n" <> usageText)

  needArg flag rest cont = case Array.uncons rest of
    Nothing -> Left ("Missing value for " <> flag)
    Just { head, tail } -> cont head tail

  validate opts
    | opts.showHelp = Right opts
    | opts.mainModule == "" = Left ("Missing required option --main <Module>\n\n" <> usageText)
    | Just _ <- opts.kernel, Just _ <- opts.fragment =
        Left "Cannot combine --kernel and --fragment in the same invocation."
    | otherwise = Right opts
