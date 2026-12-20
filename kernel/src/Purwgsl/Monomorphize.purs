module Purwgsl.Monomorphize
  ( monomorphizeModules
  ) where

import Prelude

import Data.Foldable (foldl)
import Data.List (List)
import Data.Map (Map)
import Data.Map as Map
import Data.Maybe (Maybe(..))
import Data.Newtype (unwrap)
import Data.Set (Set)
import Data.Set as Set
import PureScript.Backend.Optimizer.CoreFn (Ann, Bind(..), Binding(..), Ident(..), Module(..), ModuleName(..), Qualified(..))
import PureScript.Backend.Optimizer.Monomorphize as PBOMono
import PureScript.Backend.Optimizer.Semantics.Foreign (coreForeignSemantics)
import Purwgsl.Builtins (isBuiltinQualified)

type GlobalAstMap = Map String (Binding Ann)

-- | Run PBO's TAST-driven monomorphization & dictionary-passing elimination
-- | across loaded modules before optimization and WGSL codegen.
-- | Preserves PBO intrinsic foreign semantics (`Data.Ord.ordNumber`, `Data.Semiring.*`,
-- | etc.) and WGSL builtins so they lower cleanly to native `PrimOp`s / intrinsics.
monomorphizeModules :: List (Module Ann) -> List (Module Ann)
monomorphizeModules mods =
  let
    intrinsicKeys = buildIntrinsicKeys
    isEligible key = Map.member key globalAst
    globalAst = buildGlobalAstMap intrinsicKeys mods
    initialInsts = Map.filterKeys isEligible (foldl (collectMod globalAst) Map.empty mods)
    finalInsts = Map.filterKeys isEligible (PBOMono.transitiveCollect globalAst initialInsts)
  in
    map (PBOMono.monomorphize globalAst finalInsts) mods

buildIntrinsicKeys :: Set String
buildIntrinsicKeys =
  foldl
    (\acc (Qualified mbMod (Ident name)) -> case mbMod of
      Just (ModuleName m) -> Set.insert (m <> "." <> name) acc
      Nothing -> acc
    )
    Set.empty
    (Map.keys coreForeignSemantics)

buildGlobalAstMap :: Set String -> List (Module Ann) -> GlobalAstMap
buildGlobalAstMap intrinsics = foldl addModule Map.empty
  where
  addModule acc (Module m) =
    let
      modStr = unwrap m.name
      prefix = modStr <> "."
    in
      if Set.member modStr primitiveOperatorModules then acc
      else foldl (addBind m.name prefix) acc m.decls

  addBind modName prefix acc = case _ of
    NonRec b@(Binding _ ident@(Ident name) _) ->
      let key = prefix <> name
      in if Set.member key intrinsics || isBuiltinQualified (Qualified (Just modName) ident) then acc
         else Map.insert key b acc
    Rec bs ->
      foldl
        (\a b@(Binding _ ident@(Ident name) _) ->
          let key = prefix <> name
          in if Set.member key intrinsics || isBuiltinQualified (Qualified (Just modName) ident) then a
             else Map.insert key b a
        )
        acc
        bs

primitiveOperatorModules :: Set String
primitiveOperatorModules = Set.fromFoldable
  [ "Data.Eq"
  , "Data.Ord"
  , "Data.Semiring"
  , "Data.Ring"
  , "Data.CommutativeRing"
  , "Data.EuclideanRing"
  , "Data.DivisionRing"
  , "Data.HeytingAlgebra"
  , "Data.BooleanAlgebra"
  , "Data.Int.Bits"
  ]

collectMod :: GlobalAstMap -> PBOMono.InstantiationMap -> Module Ann -> PBOMono.InstantiationMap
collectMod globalAst acc mod =
  PBOMono.collectInstantiations globalAst acc mod
