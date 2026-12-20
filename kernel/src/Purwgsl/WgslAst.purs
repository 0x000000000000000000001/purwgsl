module Purwgsl.WgslAst
  ( WgslType(..)
  , WgslStructField
  , WgslStruct
  , WgslAddrSpace(..)
  , WgslBinding
  , WgslOverride
  , WgslExpr(..)
  , WgslStmt(..)
  , WgslParam
  , WgslFn
  , WgslModule
  , zeroExprForType
  , isStructType
  , sanitizeIdent
  ) where

import Prelude

import Data.Maybe (Maybe(..))
import Data.Set (Set)
import Data.Set as Set
import Data.String as String
import Data.String.CodeUnits as SCU
import Data.String.Pattern (Pattern(..), Replacement(..))
import Data.Tuple (Tuple)

data WgslType
  = TF32
  | TF64
  | TF16
  | TI32
  | TU32
  | TBool
  | TVoid
  | TVec2
  | TVec3
  | TVec4
  | TVec4h
  | TVec2i
  | TVec2u
  | TVec3i
  | TVec3u
  | TMat2
  | TMat3
  | TMat4
  | TTexture2D
  | TTexture3D
  | TStorageTexture2D
  | TSampler
  | TAtomicU32
  | TAtomicI32
  | TStruct String
  | TArray WgslType (Maybe Int)

derive instance Eq WgslType
derive instance Ord WgslType

type WgslStructField =
  { name :: String
  , ty :: WgslType
  , align :: Maybe Int
  , size :: Maybe Int
  , ioAttr :: Maybe String
  }

type WgslStruct =
  { name :: String
  , fields :: Array WgslStructField
  , doc :: Maybe String
  }

data WgslAddrSpace
  = Uniform
  | StorageRead
  | StorageReadWrite
  | Handle
  | Workgroup

derive instance Eq WgslAddrSpace

type WgslBinding =
  { group :: Int
  , binding :: Int
  , addrSpace :: WgslAddrSpace
  , name :: String
  , ty :: WgslType
  }

data WgslExpr
  = ELitF32 Number
  | ELitF64 Number
  | ELitI32 Int
  | ELitU32 Int
  | ELitBool Boolean
  | EVar String
  | EUnary String WgslExpr
  | EBinOp String WgslExpr WgslExpr
  | ECall String (Array WgslExpr)
  | EField WgslExpr String
  | EIndex WgslExpr WgslExpr
  | ERef WgslExpr

derive instance Eq WgslExpr

data WgslStmt
  = SLet String (Maybe WgslType) WgslExpr
  | SVar String (Maybe WgslType) (Maybe WgslExpr)
  | SAssign WgslExpr WgslExpr
  | SReturn (Maybe WgslExpr)
  | SIf WgslExpr (Array WgslStmt) (Array WgslStmt)
  | SSwitch WgslExpr (Array (Tuple (Array Int) (Array WgslStmt))) (Array WgslStmt)
  | SLoop (Array WgslStmt)
  | SBreak
  | SContinue
  | SExpr WgslExpr
  | SComment String

derive instance Eq WgslStmt

type WgslParam =
  { name :: String
  , ty :: WgslType
  , builtin :: Maybe String
  }

type WgslFn =
  { attrs :: Array String
  , name :: String
  , params :: Array WgslParam
  , ret :: WgslType
  , retAttr :: Maybe String
  , body :: Array WgslStmt
  }

type WgslOverride =
  { name :: String
  , ty :: WgslType
  , defaultExpr :: WgslExpr
  }

type WgslModule =
  { header :: Array String
  , enables :: Array String
  , overrides :: Array WgslOverride
  , structs :: Array WgslStruct
  , bindings :: Array WgslBinding
  , functions :: Array WgslFn
  }

isStructType :: WgslType -> Boolean
isStructType = case _ of
  TStruct _ -> true
  _ -> false

-- | WGSL zero-value constructor for any type (e.g. `f32()`, `vec2<f32>()`, `MyStruct()`).
zeroExprForType :: WgslType -> WgslExpr
zeroExprForType = case _ of
  TF32 -> ELitF32 0.0
  TF64 -> ELitF64 0.0
  TF16 -> ECall "f16" [ ELitF32 0.0 ]
  TI32 -> ELitI32 0
  TU32 -> ELitU32 0
  TBool -> ELitBool false
  TVoid -> ELitU32 0
  TVec2 -> ECall "vec2<f32>" [ ELitF32 0.0, ELitF32 0.0 ]
  TVec3 -> ECall "vec3<f32>" [ ELitF32 0.0, ELitF32 0.0, ELitF32 0.0 ]
  TVec4 -> ECall "vec4<f32>" [ ELitF32 0.0, ELitF32 0.0, ELitF32 0.0, ELitF32 0.0 ]
  TVec4h -> ECall "vec4<f16>" [ ECall "f16" [ ELitF32 0.0 ], ECall "f16" [ ELitF32 0.0 ], ECall "f16" [ ELitF32 0.0 ], ECall "f16" [ ELitF32 0.0 ] ]
  TVec2i -> ECall "vec2<i32>" [ ELitI32 0, ELitI32 0 ]
  TVec2u -> ECall "vec2<u32>" [ ELitU32 0, ELitU32 0 ]
  TVec3i -> ECall "vec3<i32>" [ ELitI32 0, ELitI32 0, ELitI32 0 ]
  TVec3u -> ECall "vec3<u32>" [ ELitU32 0, ELitU32 0, ELitU32 0 ]
  TMat2 -> ECall "mat2x2<f32>" []
  TMat3 -> ECall "mat3x3<f32>" []
  TMat4 -> ECall "mat4x4<f32>" []
  TTexture2D -> EVar "tex_0"
  TTexture3D -> EVar "tex_0"
  TStorageTexture2D -> EVar "tex_out"
  TSampler -> EVar "smp_0"
  TAtomicU32 -> ELitU32 0
  TAtomicI32 -> ELitI32 0
  TStruct name -> ECall name []
  TArray _ _ -> ECall "array" []

-- | Sanitize PureScript identifiers into valid, non-reserved WGSL identifiers.
sanitizeIdent :: String -> String
sanitizeIdent raw =
  let
    cleaned =
      String.replaceAll (Pattern ".") (Replacement "_")
        $ String.replaceAll (Pattern "$") (Replacement "_d_")
        $ String.replaceAll (Pattern "'") (Replacement "_p")
        $ String.replaceAll (Pattern "-") (Replacement "_")
        $ raw
    noLeadingDouble =
      if String.take 2 cleaned == "__" then "v" <> cleaned
      else if cleaned == "" || cleaned == "_" then "v_unused"
      else if startsWithDigit cleaned then "v_" <> cleaned
      else cleaned
  in
    if Set.member noLeadingDouble reservedWords then "ps_" <> noLeadingDouble
    else noLeadingDouble

startsWithDigit :: String -> Boolean
startsWithDigit s = case SCU.charAt 0 s of
  Just c -> c >= '0' && c <= '9'
  Nothing -> false

reservedWords :: Set String
reservedWords = Set.fromFoldable
  [ "alias", "break", "case", "const", "const_assert", "continue", "continuing"
  , "default", "diagnostic", "discard", "else", "enable", "false", "fn", "for"
  , "if", "let", "loop", "override", "requires", "return", "struct", "switch"
  , "true", "var", "while", "target", "type", "in", "out", "ref", "mod"
  , "self", "super", "abstract", "active", "alignas", "alignof", "as", "asm"
  , "auto", "await", "become", "cast", "catch", "class", "co_await", "co_return"
  , "co_yield", "coherent", "column_major", "common", "compile", "compile_fragment"
  , "concept", "const_cast", "consteval", "constexpr", "constinit", "crate"
  , "debugger", "decltype", "delete", "demote", "demote_to_helper", "do"
  , "dynamic_cast", "enum", "explicit", "export", "extends", "extern", "external"
  , "fallthrough", "filter", "final", "finally", "friend", "from", "fxgroup"
  , "get", "goto", "groupshared", "highp", "impl", "implements", "import"
  , "inline", "instanceof", "interface", "layout", "lowp", "macro", "macro_rules"
  , "match", "mediump", "meta", "module", "move", "mut", "mutable", "namespace"
  , "new", "nil", "noexcept", "noinline", "nointerpolation", "non_coherent"
  , "noncoherent", "noperspective", "null", "nullptr", "of", "operator", "package"
  , "packoffset", "partition", "pass", "patch", "pixelfragment", "precise"
  , "precision", "premerge", "priv", "protected", "pub", "public", "readonly"
  , "rel", "restrict", "set", "shared", "sizeof", "smooth", "snorm", "static"
  , "static_assert", "static_cast", "std", "subroutine", "template", "this"
  , "thread_local", "throw", "trait", "try", "typedef", "typeid", "typename"
  , "typeof", "union", "unless", "unorm", "unsafe", "unsized", "use", "using"
  , "varying", "virtual", "volatile", "wgsl", "where", "with", "writeonly", "yield"
  , "f32", "i32", "u32", "bool", "vec2", "vec3", "vec4", "array", "main"
  ]
