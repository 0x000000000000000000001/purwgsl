module Purwgsl.BuildInputs
  ( loadModules
  , selectReachableModules
  ) where

import Prelude

import Data.Array as Array
import Data.Either (Either(..))
import Data.Foldable (foldl)
import Data.List (List)
import Data.List as List
import Data.Map (Map)
import Data.Map as Map
import Data.Maybe (Maybe(..))
import Data.Newtype (unwrap)
import Data.Set (Set)
import Data.Set as Set
import Data.Traversable (traverse)
import Effect.Aff (Aff, attempt, throwError)
import Effect.Class (liftEffect)
import Effect.Exception (Error, error)
import Node.Buffer as Buffer
import Node.Buffer.Immutable as Bytes
import Node.Encoding (Encoding(..))
import Node.FS.Aff as FS
import Node.FS.Stats as Stats
import PureScript.Backend.Optimizer.CoreFn (Ann, Module(..), ModuleName, importName)
import PureScript.Backend.Optimizer.CoreFn.Json.Text (parseModule)
import PureScript.Backend.Optimizer.CoreFn.Sort (sortModules)

foreign import isMissingFile :: Error -> Boolean

-- | Load and topologically sort all TAST `corefn.json` modules from `outputDir`.
loadModules :: String -> Aff (List (Module Ann))
loadModules outputDir = do
  entries <- FS.readdir outputDir
  loaded <- traverse readEntry entries
  let mods = Array.catMaybes loaded
  pure (sortModules (List.fromFoldable mods))
  where
  readEntry dir = do
    let fullDir = outputDir <> "/" <> dir
    statRes <- attempt (FS.stat fullDir)
    case statRes of
      Right stat | Stats.isDirectory stat -> readCoreFn (fullDir <> "/corefn.json")
      _ -> pure Nothing

  readCoreFn file = do
    statRes <- attempt (FS.stat file)
    case statRes of
      Right stat | Stats.isFile stat -> do
        buf <- FS.readFile file
        bytes <- liftEffect (Buffer.unsafeFreeze buf)
        case parseModule (Bytes.toString UTF8 bytes) of
          Left err -> throwError (error ("Failed to decode TAST " <> file <> ": " <> err))
          Right mod -> pure (Just mod)
      Left err | isMissingFile err -> pure Nothing
      Left err -> throwError err
      Right _ -> pure Nothing

-- | Filter a topologically sorted module list down to the target module and its
-- | transitive imports, preserving topological order.
selectReachableModules :: ModuleName -> List (Module Ann) -> Either String (List (Module Ann))
selectReachableModules target modules =
  let
    modMap :: Map ModuleName (Module Ann)
    modMap = foldl (\acc m@(Module rec) -> Map.insert rec.name m acc) Map.empty modules
  in
    if not (Map.member target modMap) then
      Left ("Module not found in output directory: " <> unwrap target)
    else
      let
        reachable = collectDeps modMap Set.empty [ target ]
      in
        Right (List.filter (\(Module rec) -> Set.member rec.name reachable) modules)

collectDeps :: Map ModuleName (Module Ann) -> Set ModuleName -> Array ModuleName -> Set ModuleName
collectDeps modMap visited queue = case Array.uncons queue of
  Nothing -> visited
  Just { head: current, tail: rest } ->
    if Set.member current visited then
      collectDeps modMap visited rest
    else
      let
        visited' = Set.insert current visited
        next = case Map.lookup current modMap of
          Nothing -> []
          Just (Module rec) -> map importName rec.imports
      in
        collectDeps modMap visited' (rest <> next)
