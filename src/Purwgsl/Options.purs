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

type CliOptions =
  { outputDir :: String
  , mainModule :: String
  , kernel :: Maybe String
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
  , mainModule: ""
  , kernel: Nothing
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
  """purwgsl — PureScript (TAST) to WebGPU WGSL compiler

Usage:
  purwgsl --main <Module> [options]

Options:
  --output <dir>          PureScript output directory containing corefn.json (default: output)
  --main <Module>         Target PureScript module name (required)
  --kernel <name>         Exported pure step function to wrap as @compute entrypoint
  --workgroup-size <int>  Compute shader workgroup size (default: 64)
  --out-dir <dir>         Output directory for .wgsl and .layout.js (default: dist)
  --out <file.wgsl>       Explicit output path for generated WGSL file
  --layout <file.js>      Explicit output path for generated host JS layout bridge
  --params-name <Name>    Struct name for kernel uniform params record (default: Params)
  --item-name <Name>      Struct name for kernel storage item record (default: Item)
  --verbose               Print compilation and memory layout diagnostics
  --dump-ast              Print optimized PBO bindings before WGSL emission
  -h, --help              Show this help message"""

parseOptions :: Array String -> Either String CliOptions
parseOptions rawArgs =
  let
    -- Drop node executable & script path from Process.argv
    args = Array.drop 2 rawArgs
  in
    go args defaultOptions >>= validate
  where
  go remaining opts = case Array.uncons remaining of
    Nothing -> Right opts
    Just { head: flag, tail: rest } -> case flag of
      "-h" -> Right (opts { showHelp = true })
      "--help" -> Right (opts { showHelp = true })
      "--verbose" -> go rest (opts { verbose = true })
      "--dump-ast" -> go rest (opts { dumpAst = true })
      "--output" -> needArg "--output" rest \val rest' -> go rest' (opts { outputDir = val })
      "--main" -> needArg "--main" rest \val rest' -> go rest' (opts { mainModule = val })
      "--kernel" -> needArg "--kernel" rest \val rest' -> go rest' (opts { kernel = Just val })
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
    | otherwise = Right opts
