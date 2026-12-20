module Purwgsl.Printer
  ( printModule
  , printType
  , printExpr
  ) where

import Prelude

import Data.Array as Array
import Data.Int.Bits as Bits
import Data.Maybe (Maybe(..))
import Data.Number as Number
import Data.String as String
import Data.String.Pattern (Pattern(..))
import Data.Tuple (Tuple(..))
import Purwgsl.WgslAst (WgslAddrSpace(..), WgslBinding, WgslExpr(..), WgslFn, WgslModule, WgslOverride, WgslParam, WgslStmt(..), WgslStruct, WgslStructField, WgslType(..))

printModule :: WgslModule -> String
printModule mod =
  let
    sections = Array.filter (\s -> s /= "")
      [ String.joinWith "\n" (map (\h -> "// " <> h) mod.header)
      , String.joinWith "\n" (map (\e -> "enable " <> e <> ";") mod.enables)
      , String.joinWith "\n" (map printOverride mod.overrides)
      , String.joinWith "\n\n" (map printStruct mod.structs)
      , String.joinWith "\n" (map printBinding mod.bindings)
      , String.joinWith "\n\n" (map printFn mod.functions)
      ]
  in
    String.joinWith "\n\n" sections <> "\n"

printOverride :: WgslOverride -> String
printOverride o =
  "override " <> o.name <> ": " <> printType o.ty <> " = " <> printTopExpr o.defaultExpr <> ";"

printStruct :: WgslStruct -> String
printStruct s =
  let
    docLine = case s.doc of
      Nothing -> ""
      Just d -> "// " <> d <> "\n"
    fieldsStr = String.joinWith "\n" (map printField s.fields)
  in
    docLine <> "struct " <> s.name <> " {\n" <> fieldsStr <> "\n}"

printField :: WgslStructField -> String
printField f =
  let
    ioPrefix = case f.ioAttr of
      Nothing -> ""
      Just a -> a <> " "
    alignAttr = case f.align of
      Nothing -> ""
      Just a -> "@align(" <> show a <> ") "
    sizeAttr = case f.size of
      Nothing -> ""
      Just sz -> "@size(" <> show sz <> ") "
  in
    "  " <> ioPrefix <> alignAttr <> sizeAttr <> f.name <> ": " <> printType f.ty <> ","

printBinding :: WgslBinding -> String
printBinding b = case b.addrSpace of
  Handle ->
    "@group(" <> show b.group <> ") @binding(" <> show b.binding <> ") var " <> b.name <> ": " <> printType b.ty <> ";"
  Workgroup ->
    "var<workgroup> " <> b.name <> ": " <> printType b.ty <> ";"
  other ->
    let
      addr = case other of
        Uniform -> "uniform"
        StorageRead -> "storage, read"
        StorageReadWrite -> "storage, read_write"
        Handle -> ""
        Workgroup -> "workgroup"
    in
      "@group(" <> show b.group <> ") @binding(" <> show b.binding <> ") var<" <> addr <> "> " <> b.name <> ": " <> printType b.ty <> ";"

printFn :: WgslFn -> String
printFn fn =
  let
    attrPrefix =
      if Array.null fn.attrs then ""
      else String.joinWith " " fn.attrs <> "\n"
    paramsStr = String.joinWith ", " (map printParam fn.params)
    retStr = case fn.ret of
      TVoid -> ""
      other ->
        let
          rAttr = case fn.retAttr of
            Nothing -> ""
            Just a -> a <> " "
        in
          " -> " <> rAttr <> printType other
    bodyStr = String.joinWith "\n" (map (printStmt 1) fn.body)
  in
    attrPrefix <> "fn " <> fn.name <> "(" <> paramsStr <> ")" <> retStr <> " {\n" <> bodyStr <> "\n}"

printParam :: WgslParam -> String
printParam p =
  let
    attr = case p.builtin of
      Nothing -> ""
      Just b -> "@builtin(" <> b <> ") "
  in
    attr <> p.name <> ": " <> printType p.ty

printType :: WgslType -> String
printType = case _ of
  TF32 -> "f32"
  TF64 -> "f64"
  TF16 -> "f16"
  TI32 -> "i32"
  TU32 -> "u32"
  TBool -> "bool"
  TVoid -> "void"
  TVec2 -> "vec2<f32>"
  TVec3 -> "vec3<f32>"
  TVec4 -> "vec4<f32>"
  TVec4h -> "vec4<f16>"
  TVec2i -> "vec2<i32>"
  TVec2u -> "vec2<u32>"
  TVec3i -> "vec3<i32>"
  TVec3u -> "vec3<u32>"
  TMat2 -> "mat2x2<f32>"
  TMat3 -> "mat3x3<f32>"
  TMat4 -> "mat4x4<f32>"
  TTexture2D -> "texture_2d<f32>"
  TTexture3D -> "texture_3d<f32>"
  TStorageTexture2D -> "texture_storage_2d<rgba8unorm, write>"
  TSampler -> "sampler"
  TAtomicU32 -> "atomic<u32>"
  TAtomicI32 -> "atomic<i32>"
  TStruct name -> name
  TArray elem Nothing -> "array<" <> printType elem <> ">"
  TArray elem (Just n) -> "array<" <> printType elem <> ", " <> show n <> ">"

indent :: Int -> String
indent n = String.joinWith "" (Array.replicate n "  ")

printStmt :: Int -> WgslStmt -> String
printStmt lvl = case _ of
  SLet name mbTy expr ->
    let tyAnn = case mbTy of
          Nothing -> ""
          Just t -> ": " <> printType t
    in indent lvl <> "let " <> name <> tyAnn <> " = " <> printTopExpr expr <> ";"
  SVar name mbTy mbExpr ->
    let
      tyAnn = case mbTy of
        Nothing -> ""
        Just t -> ": " <> printType t
      initAnn = case mbExpr of
        Nothing -> ""
        Just e -> " = " <> printTopExpr e
    in
      indent lvl <> "var " <> name <> tyAnn <> initAnn <> ";"
  SAssign lhs rhs ->
    indent lvl <> printExpr lhs <> " = " <> printTopExpr rhs <> ";"
  SReturn Nothing ->
    indent lvl <> "return;"
  SReturn (Just expr) ->
    indent lvl <> "return " <> printTopExpr expr <> ";"
  SIf cond thenStmts elseStmts ->
    let
      headLine = indent lvl <> "if (" <> printTopExpr cond <> ") {\n"
      thenBody = String.joinWith "\n" (map (printStmt (lvl + 1)) thenStmts)
    in
      case elseStmts of
        [] -> headLine <> thenBody <> "\n" <> indent lvl <> "}"
        [ SIf cond2 then2 else2 ] ->
          headLine <> thenBody <> "\n" <> indent lvl <> "} else " <> String.trim (printStmt lvl (SIf cond2 then2 else2))
        _ ->
          let elseBody = String.joinWith "\n" (map (printStmt (lvl + 1)) elseStmts)
          in headLine <> thenBody <> "\n" <> indent lvl <> "} else {\n" <> elseBody <> "\n" <> indent lvl <> "}"
  SSwitch scrut cases defaultStmts ->
    let
      printCase (Tuple tags body) =
        let
          selectors = String.joinWith ", " (map (\t -> show t <> "u") tags)
          bodyStr = String.joinWith "\n" (map (printStmt (lvl + 2)) body)
        in
          indent (lvl + 1) <> "case " <> selectors <> ": {\n" <> bodyStr <> "\n" <> indent (lvl + 1) <> "}"
      casesStr = String.joinWith "\n" (map printCase cases)
      defBody = String.joinWith "\n" (map (printStmt (lvl + 2)) defaultStmts)
      defStr = indent (lvl + 1) <> "default: {\n" <> defBody <> "\n" <> indent (lvl + 1) <> "}"
    in
      indent lvl <> "switch (" <> printTopExpr scrut <> ") {\n" <> casesStr <> "\n" <> defStr <> "\n" <> indent lvl <> "}"
  SLoop body ->
    indent lvl <> "loop {\n" <> String.joinWith "\n" (map (printStmt (lvl + 1)) body) <> "\n" <> indent lvl <> "}"
  SBreak -> indent lvl <> "break;"
  SContinue -> indent lvl <> "continue;"
  SExpr expr -> indent lvl <> printTopExpr expr <> ";"
  SComment c -> indent lvl <> "// " <> c

printTopExpr :: WgslExpr -> String
printTopExpr = case _ of
  EBinOp op a b -> printExpr a <> " " <> op <> " " <> printExpr b
  EUnary op e -> op <> printExpr e
  other -> printExpr other

printExpr :: WgslExpr -> String
printExpr = case _ of
  ELitF32 n -> formatFloat n
  ELitF64 n -> formatFloat64 n
  ELitI32 i ->
    let i32 = Bits.or i 0
    in if i32 == -2147483648 then "bitcast<i32>(1u << 31u)" else show i32 <> "i"
  ELitU32 u -> show u <> "u"
  ELitBool b -> if b then "true" else "false"
  EVar v -> v
  EUnary op e -> "(" <> op <> printExpr e <> ")"
  EBinOp op a b -> "(" <> printExpr a <> " " <> op <> " " <> printExpr b <> ")"
  ECall fn args -> fn <> "(" <> String.joinWith ", " (map printTopExpr args) <> ")"
  EField e field -> printAtom e <> "." <> field
  EIndex arr idx -> printAtom arr <> "[" <> printTopExpr idx <> "]"
  ERef e -> "&" <> printAtom e

printAtom :: WgslExpr -> String
printAtom e = case e of
  EVar _ -> printExpr e
  EField _ _ -> printExpr e
  EIndex _ _ -> printExpr e
  ECall _ _ -> printExpr e
  _ -> "(" <> printExpr e <> ")"

formatFloat :: Number -> String
formatFloat n
  | Number.isNaN n = "0.0"
  | not (Number.isFinite n) = if n > 0.0 then "3.4028234e38" else "-3.4028234e38"
  | otherwise =
      let
        s = show n
        hasDotOrExp = String.contains (Pattern ".") s || String.contains (Pattern "e") s || String.contains (Pattern "E") s
      in
        if hasDotOrExp then s else s <> ".0"

formatFloat64 :: Number -> String
formatFloat64 n
  | Number.isNaN n = "0.0lf"
  | not (Number.isFinite n) = if n > 0.0 then "1.7976931348623157e308lf" else "-1.7976931348623157e308lf"
  | otherwise =
      let
        s = show n
        hasDotOrExp = String.contains (Pattern ".") s || String.contains (Pattern "e") s || String.contains (Pattern "E") s
      in
        (if hasDotOrExp then s else s <> ".0") <> "lf"
