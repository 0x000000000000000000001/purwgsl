module Purwgsl.Builtins
  ( BuiltinLowering(..)
  , builtinInlineDirectives
  , wgslForeignSemantics
  , lookupBuiltin
  , lookupBuiltinConst
  , isBuiltinQualified
  ) where

import Prelude

import Data.Array as Array
import Data.Map (Map)
import Data.Map as Map
import Data.Maybe (Maybe(..), isJust)
import Data.Tuple (Tuple(..))
import PureScript.Backend.Optimizer.CoreFn (Ident(..), ModuleName(..), Qualified(..))
import PureScript.Backend.Optimizer.Semantics (EvalRef(..), ExternSpine(..), InlineAccessor(..), InlineDirective(..), InlineDirectiveMap, evalPrimOp)
import PureScript.Backend.Optimizer.Semantics.Foreign (ForeignEval, coreForeignSemantics)
import PureScript.Backend.Optimizer.Syntax (BackendOperator(..), BackendOperator1(..), BackendOperator2(..), BackendOperatorOrd(..))
import Purwgsl.WgslAst (WgslExpr(..), WgslType(..))

data BuiltinLowering
  = BuiltinFn String Int
  | BuiltinUnary String
  | BuiltinBinOp String
  | BuiltinCmpOp String
  | BuiltinCastExactF32
  | BuiltinMatVecMul WgslType
  | BuiltinScale -- scale s v -> (v * s)
  | BuiltinField String
  | BuiltinIntField String
  | BuiltinUintFieldToInt String
  | BuiltinVec2uCtor
  | BuiltinVec3uCtor
  | BuiltinSafeNormalize Int -- vecN safe normalize (guards length == 0)
  | BuiltinCast String -- e.g. f32(x) or i32(floor(x))
  | BuiltinBitcast String -- e.g. bitcast<f32>(x) or bitcast<i32>(x)
  | BuiltinFloorToInt
  | BuiltinPack4x8Unorm
  | BuiltinSampleLevel
  | BuiltinTexLoad2D
  | BuiltinTexDims Int
  | BuiltinArrayLength
  | BuiltinArrayIndex
  | BuiltinSafeArrayIndex
  | BuiltinSafeArrayIndexImpl
  | BuiltinIntDiv
  | BuiltinIntMod
  | BuiltinFixedArrayCtor
  | BuiltinFixedArrayIndex
  | BuiltinFixedArrayLength
  | BuiltinAtomicLoad Boolean
  | BuiltinAtomicStore Boolean
  | BuiltinAtomicOp String Boolean
  | BuiltinAtomicCas Boolean Boolean
  | BuiltinSeq
  | BuiltinUIntOp String WgslType
  | BuiltinUIntFn String Int WgslType
  | BuiltinOverride WgslType
  | BuiltinHalfTo
  | BuiltinHalfFrom
  | BuiltinVec4hTo
  | BuiltinVec4hFrom
  | BuiltinVec4hCtor
  | BuiltinHalfDot

lookupBuiltin :: Qualified Ident -> Maybe BuiltinLowering
lookupBuiltin q = Map.lookup q builtinMap

lookupBuiltinConst :: Qualified Ident -> Maybe WgslExpr
lookupBuiltinConst q = Map.lookup q builtinConstMap

isBuiltinQualified :: Qualified Ident -> Boolean
isBuiltinQualified q = isJust (lookupBuiltin q) || isJust (lookupBuiltinConst q)

qIdent :: String -> String -> Qualified Ident
qIdent modName ident = Qualified (Just (ModuleName modName)) (Ident ident)

builtinConstMap :: Map (Qualified Ident) WgslExpr
builtinConstMap = Map.fromFoldable
  [ Tuple (qIdent "Purwgsl.Math" "pi") (ELitF32 3.141592653589793)
  , Tuple (qIdent "Purwgsl.Math" "tau") (ELitF32 6.283185307179586)
  , Tuple (qIdent "Data.Number" "pi") (ELitF32 3.141592653589793)
  , Tuple (qIdent "Data.Number" "tau") (ELitF32 6.283185307179586)
  , Tuple (qIdent "Data.Number" "e") (ELitF32 2.718281828459045)
  , Tuple (qIdent "Data.Float32" "zero") (ELitF32 0.0)
  , Tuple (qIdent "Data.Float32" "one") (ELitF32 1.0)
  , Tuple (qIdent "Data.Float32" "pi") (ELitF32 3.141592653589793)
  ]

builtinMap :: Map (Qualified Ident) BuiltinLowering
builtinMap = Map.fromFoldable
  [ -- Purwgsl.Vec (Vec2)
    Tuple (qIdent "Purwgsl.Vec" "vec2") (BuiltinFn "vec2<f32>" 2)
  , Tuple (qIdent "Purwgsl.Vec" "Vec2") (BuiltinFn "vec2<f32>" 2)
  , Tuple (qIdent "Purwgsl.Vec" "vec2X") (BuiltinField "x")
  , Tuple (qIdent "Purwgsl.Vec" "vec2Y") (BuiltinField "y")
  , Tuple (qIdent "Purwgsl.Vec" "add2") (BuiltinBinOp "+")
  , Tuple (qIdent "Purwgsl.Vec" "sub2") (BuiltinBinOp "-")
  , Tuple (qIdent "Purwgsl.Vec" "mul2") (BuiltinBinOp "*")
  , Tuple (qIdent "Purwgsl.Vec" "scale2") BuiltinScale
  , Tuple (qIdent "Purwgsl.Vec" "dot2") (BuiltinFn "dot" 2)
  , Tuple (qIdent "Purwgsl.Vec" "length2") (BuiltinFn "length" 1)
  , Tuple (qIdent "Purwgsl.Vec" "normalize2") (BuiltinSafeNormalize 2)
  , Tuple (qIdent "Purwgsl.Vec" "mix2") (BuiltinFn "mix" 3)
  , Tuple (qIdent "Purwgsl.Vec" "neg2") (BuiltinUnary "-")
  , Tuple (qIdent "Purwgsl.Vec" "abs2") (BuiltinFn "abs" 1)
  , Tuple (qIdent "Purwgsl.Vec" "min2") (BuiltinFn "min" 2)
  , Tuple (qIdent "Purwgsl.Vec" "max2") (BuiltinFn "max" 2)

  -- Purwgsl.Vec (Vec3)
  , Tuple (qIdent "Purwgsl.Vec" "vec3") (BuiltinFn "vec3<f32>" 3)
  , Tuple (qIdent "Purwgsl.Vec" "Vec3") (BuiltinFn "vec3<f32>" 3)
  , Tuple (qIdent "Purwgsl.Vec" "vec3X") (BuiltinField "x")
  , Tuple (qIdent "Purwgsl.Vec" "vec3Y") (BuiltinField "y")
  , Tuple (qIdent "Purwgsl.Vec" "vec3Z") (BuiltinField "z")
  , Tuple (qIdent "Purwgsl.Vec" "add3") (BuiltinBinOp "+")
  , Tuple (qIdent "Purwgsl.Vec" "sub3") (BuiltinBinOp "-")
  , Tuple (qIdent "Purwgsl.Vec" "mul3") (BuiltinBinOp "*")
  , Tuple (qIdent "Purwgsl.Vec" "scale3") BuiltinScale
  , Tuple (qIdent "Purwgsl.Vec" "dot3") (BuiltinFn "dot" 2)
  , Tuple (qIdent "Purwgsl.Vec" "cross3") (BuiltinFn "cross" 2)
  , Tuple (qIdent "Purwgsl.Vec" "length3") (BuiltinFn "length" 1)
  , Tuple (qIdent "Purwgsl.Vec" "normalize3") (BuiltinSafeNormalize 3)
  , Tuple (qIdent "Purwgsl.Vec" "mix3") (BuiltinFn "mix" 3)
  , Tuple (qIdent "Purwgsl.Vec" "neg3") (BuiltinUnary "-")
  , Tuple (qIdent "Purwgsl.Vec" "abs3") (BuiltinFn "abs" 1)
  , Tuple (qIdent "Purwgsl.Vec" "min3") (BuiltinFn "min" 2)
  , Tuple (qIdent "Purwgsl.Vec" "max3") (BuiltinFn "max" 2)
  , Tuple (qIdent "Purwgsl.Vec" "clamp3") (BuiltinFn "clamp" 3)
  , Tuple (qIdent "Purwgsl.Vec" "reflect3") (BuiltinFn "reflect" 2)
  , Tuple (qIdent "Purwgsl.Vec" "pow3") (BuiltinFn "pow" 2)

  -- Purwgsl.Vec (Vec4)
  , Tuple (qIdent "Purwgsl.Vec" "vec4") (BuiltinFn "vec4<f32>" 4)
  , Tuple (qIdent "Purwgsl.Vec" "Vec4") (BuiltinFn "vec4<f32>" 4)
  , Tuple (qIdent "Purwgsl.Vec" "vec4X") (BuiltinField "x")
  , Tuple (qIdent "Purwgsl.Vec" "vec4Y") (BuiltinField "y")
  , Tuple (qIdent "Purwgsl.Vec" "vec4Z") (BuiltinField "z")
  , Tuple (qIdent "Purwgsl.Vec" "vec4W") (BuiltinField "w")
  , Tuple (qIdent "Purwgsl.Vec" "add4") (BuiltinBinOp "+")
  , Tuple (qIdent "Purwgsl.Vec" "sub4") (BuiltinBinOp "-")
  , Tuple (qIdent "Purwgsl.Vec" "mul4") (BuiltinBinOp "*")
  , Tuple (qIdent "Purwgsl.Vec" "scale4") BuiltinScale
  , Tuple (qIdent "Purwgsl.Vec" "dot4") (BuiltinFn "dot" 2)
  , Tuple (qIdent "Purwgsl.Vec" "length4") (BuiltinFn "length" 1)
  , Tuple (qIdent "Purwgsl.Vec" "mix4") (BuiltinFn "mix" 3)

  -- Purwgsl.Vec (Vec2i)
  , Tuple (qIdent "Purwgsl.Vec" "vec2i") (BuiltinFn "vec2<i32>" 2)
  , Tuple (qIdent "Purwgsl.Vec" "Vec2i") (BuiltinFn "vec2<i32>" 2)
  , Tuple (qIdent "Purwgsl.Vec" "vec2iX") (BuiltinIntField "x")
  , Tuple (qIdent "Purwgsl.Vec" "vec2iY") (BuiltinIntField "y")
  , Tuple (qIdent "Purwgsl.Vec" "add2i") (BuiltinBinOp "+")
  , Tuple (qIdent "Purwgsl.Vec" "sub2i") (BuiltinBinOp "-")
  , Tuple (qIdent "Purwgsl.Vec" "mul2i") (BuiltinBinOp "*")
  , Tuple (qIdent "Purwgsl.Vec" "scale2i") BuiltinScale

  -- Purwgsl.Vec (Vec2u)
  , Tuple (qIdent "Purwgsl.Vec" "vec2u") BuiltinVec2uCtor
  , Tuple (qIdent "Purwgsl.Vec" "Vec2u") BuiltinVec2uCtor
  , Tuple (qIdent "Purwgsl.Vec" "vec2uX") (BuiltinUintFieldToInt "x")
  , Tuple (qIdent "Purwgsl.Vec" "vec2uY") (BuiltinUintFieldToInt "y")
  , Tuple (qIdent "Purwgsl.Vec" "add2u") (BuiltinBinOp "+")
  , Tuple (qIdent "Purwgsl.Vec" "sub2u") (BuiltinBinOp "-")
  , Tuple (qIdent "Purwgsl.Vec" "mul2u") (BuiltinBinOp "*")

  -- Purwgsl.Vec (Vec3i)
  , Tuple (qIdent "Purwgsl.Vec" "vec3i") (BuiltinFn "vec3<i32>" 3)
  , Tuple (qIdent "Purwgsl.Vec" "Vec3i") (BuiltinFn "vec3<i32>" 3)
  , Tuple (qIdent "Purwgsl.Vec" "vec3iX") (BuiltinIntField "x")
  , Tuple (qIdent "Purwgsl.Vec" "vec3iY") (BuiltinIntField "y")
  , Tuple (qIdent "Purwgsl.Vec" "vec3iZ") (BuiltinIntField "z")
  , Tuple (qIdent "Purwgsl.Vec" "add3i") (BuiltinBinOp "+")
  , Tuple (qIdent "Purwgsl.Vec" "sub3i") (BuiltinBinOp "-")
  , Tuple (qIdent "Purwgsl.Vec" "mul3i") (BuiltinBinOp "*")
  , Tuple (qIdent "Purwgsl.Vec" "scale3i") BuiltinScale

  -- Purwgsl.Vec (Vec3u)
  , Tuple (qIdent "Purwgsl.Vec" "vec3u") BuiltinVec3uCtor
  , Tuple (qIdent "Purwgsl.Vec" "Vec3u") BuiltinVec3uCtor
  , Tuple (qIdent "Purwgsl.Vec" "vec3uX") (BuiltinUintFieldToInt "x")
  , Tuple (qIdent "Purwgsl.Vec" "vec3uY") (BuiltinUintFieldToInt "y")
  , Tuple (qIdent "Purwgsl.Vec" "vec3uZ") (BuiltinUintFieldToInt "z")
  , Tuple (qIdent "Purwgsl.Vec" "add3u") (BuiltinBinOp "+")
  , Tuple (qIdent "Purwgsl.Vec" "sub3u") (BuiltinBinOp "-")
  , Tuple (qIdent "Purwgsl.Vec" "mul3u") (BuiltinBinOp "*")

  -- Purwgsl.Math
  , Tuple (qIdent "Purwgsl.Math" "sqrt") (BuiltinFn "sqrt" 1)
  , Tuple (qIdent "Purwgsl.Math" "sin") (BuiltinFn "sin" 1)
  , Tuple (qIdent "Purwgsl.Math" "cos") (BuiltinFn "cos" 1)
  , Tuple (qIdent "Purwgsl.Math" "tan") (BuiltinFn "tan" 1)
  , Tuple (qIdent "Purwgsl.Math" "asin") (BuiltinFn "asin" 1)
  , Tuple (qIdent "Purwgsl.Math" "acos") (BuiltinFn "acos" 1)
  , Tuple (qIdent "Purwgsl.Math" "atan") (BuiltinFn "atan" 1)
  , Tuple (qIdent "Purwgsl.Math" "atan2") (BuiltinFn "atan2" 2)
  , Tuple (qIdent "Purwgsl.Math" "abs") (BuiltinFn "abs" 1)
  , Tuple (qIdent "Purwgsl.Math" "minF") (BuiltinFn "min" 2)
  , Tuple (qIdent "Purwgsl.Math" "maxF") (BuiltinFn "max" 2)
  , Tuple (qIdent "Purwgsl.Math" "clampF") (BuiltinFn "clamp" 3)
  , Tuple (qIdent "Purwgsl.Math" "floor") (BuiltinFn "floor" 1)
  , Tuple (qIdent "Purwgsl.Math" "ceil") (BuiltinFn "ceil" 1)
  , Tuple (qIdent "Purwgsl.Math" "fract") (BuiltinFn "fract" 1)
  , Tuple (qIdent "Purwgsl.Math" "pow") (BuiltinFn "pow" 2)
  , Tuple (qIdent "Purwgsl.Math" "exp") (BuiltinFn "exp" 1)
  , Tuple (qIdent "Purwgsl.Math" "log") (BuiltinFn "log" 1)
  , Tuple (qIdent "Purwgsl.Math" "mix") (BuiltinFn "mix" 3)
  , Tuple (qIdent "Purwgsl.Math" "smoothstep") (BuiltinFn "smoothstep" 3)
  , Tuple (qIdent "Purwgsl.Math" "sign") (BuiltinFn "sign" 1)
  , Tuple (qIdent "Purwgsl.Math" "step") (BuiltinFn "step" 2)
  , Tuple (qIdent "Purwgsl.Math" "saturate") (BuiltinFn "saturate" 1)
  , Tuple (qIdent "Purwgsl.Math" "pack4x8unorm") BuiltinPack4x8Unorm

  -- Data.Number direct interop
  , Tuple (qIdent "Data.Number" "sqrt") (BuiltinFn "sqrt" 1)
  , Tuple (qIdent "Data.Number" "sin") (BuiltinFn "sin" 1)
  , Tuple (qIdent "Data.Number" "cos") (BuiltinFn "cos" 1)
  , Tuple (qIdent "Data.Number" "tan") (BuiltinFn "tan" 1)
  , Tuple (qIdent "Data.Number" "asin") (BuiltinFn "asin" 1)
  , Tuple (qIdent "Data.Number" "acos") (BuiltinFn "acos" 1)
  , Tuple (qIdent "Data.Number" "atan") (BuiltinFn "atan" 1)
  , Tuple (qIdent "Data.Number" "atan2") (BuiltinFn "atan2" 2)
  , Tuple (qIdent "Data.Number" "abs") (BuiltinFn "abs" 1)
  , Tuple (qIdent "Data.Number" "floor") (BuiltinFn "floor" 1)
  , Tuple (qIdent "Data.Number" "ceil") (BuiltinFn "ceil" 1)
  , Tuple (qIdent "Data.Number" "pow") (BuiltinFn "pow" 2)
  , Tuple (qIdent "Data.Number" "exp") (BuiltinFn "exp" 1)
  , Tuple (qIdent "Data.Number" "log") (BuiltinFn "log" 1)

  -- Data.Int interop
  , Tuple (qIdent "Data.Int" "toNumber") (BuiltinCast "f32")
  , Tuple (qIdent "Data.Int" "floor") BuiltinFloorToInt

  -- Data.Float32 explicit binary32 opt-in interop
  , Tuple (qIdent "Data.Float32" "fromNumber") BuiltinCastExactF32
  , Tuple (qIdent "Data.Float32" "fromInt") BuiltinCastExactF32
  , Tuple (qIdent "Data.Float32" "toNumber") (BuiltinCast "f32")
  , Tuple (qIdent "Data.Float32" "add") (BuiltinBinOp "+")
  , Tuple (qIdent "Data.Float32" "sub") (BuiltinBinOp "-")
  , Tuple (qIdent "Data.Float32" "mul") (BuiltinBinOp "*")
  , Tuple (qIdent "Data.Float32" "div") (BuiltinBinOp "/")
  , Tuple (qIdent "Data.Float32" "negate") (BuiltinUnary "-")
  , Tuple (qIdent "Data.Float32" "eq") (BuiltinCmpOp "==")
  , Tuple (qIdent "Data.Float32" "notEq") (BuiltinCmpOp "!=")
  , Tuple (qIdent "Data.Float32" "lt") (BuiltinCmpOp "<")
  , Tuple (qIdent "Data.Float32" "lte") (BuiltinCmpOp "<=")
  , Tuple (qIdent "Data.Float32" "gt") (BuiltinCmpOp ">")
  , Tuple (qIdent "Data.Float32" "gte") (BuiltinCmpOp ">=")
  , Tuple (qIdent "Data.Float32" "sqrt") (BuiltinFn "sqrt" 1)
  , Tuple (qIdent "Data.Float32" "abs") (BuiltinFn "abs" 1)
  , Tuple (qIdent "Data.Float32" "min") (BuiltinFn "min" 2)
  , Tuple (qIdent "Data.Float32" "max") (BuiltinFn "max" 2)
  , Tuple (qIdent "Data.Float32" "clamp") (BuiltinFn "clamp" 3)
  , Tuple (qIdent "Data.Float32" "floor") (BuiltinFn "floor" 1)
  , Tuple (qIdent "Data.Float32" "ceil") (BuiltinFn "ceil" 1)
  , Tuple (qIdent "Data.Float32" "round") (BuiltinFn "round" 1)
  , Tuple (qIdent "Data.Float32" "sin") (BuiltinFn "sin" 1)
  , Tuple (qIdent "Data.Float32" "cos") (BuiltinFn "cos" 1)
  , Tuple (qIdent "Data.Float32" "floorToInt") BuiltinFloorToInt

  -- Purwgsl.Mat (Mat2, Mat3 & Mat4)
  , Tuple (qIdent "Purwgsl.Mat" "mat2") (BuiltinFn "mat2x2<f32>" 2)
  , Tuple (qIdent "Purwgsl.Mat" "Mat2") (BuiltinFn "mat2x2<f32>" 2)
  , Tuple (qIdent "Purwgsl.Mat" "mulMat2Vec2") (BuiltinMatVecMul TVec2)
  , Tuple (qIdent "Purwgsl.Mat" "mulVec2Mat2") (BuiltinMatVecMul TVec2)
  , Tuple (qIdent "Purwgsl.Mat" "mulMat2") (BuiltinBinOp "*")
  , Tuple (qIdent "Purwgsl.Mat" "transpose2") (BuiltinFn "transpose" 1)
  , Tuple (qIdent "Purwgsl.Mat" "det2") (BuiltinFn "determinant" 1)
  , Tuple (qIdent "Purwgsl.Mat" "mat3") (BuiltinFn "mat3x3<f32>" 3)
  , Tuple (qIdent "Purwgsl.Mat" "Mat3") (BuiltinFn "mat3x3<f32>" 3)
  , Tuple (qIdent "Purwgsl.Mat" "mulMat3Vec3") (BuiltinMatVecMul TVec3)
  , Tuple (qIdent "Purwgsl.Mat" "mulMat3") (BuiltinBinOp "*")
  , Tuple (qIdent "Purwgsl.Mat" "transpose3") (BuiltinFn "transpose" 1)
  , Tuple (qIdent "Purwgsl.Mat" "mat4") (BuiltinFn "mat4x4<f32>" 4)
  , Tuple (qIdent "Purwgsl.Mat" "Mat4") (BuiltinFn "mat4x4<f32>" 4)
  , Tuple (qIdent "Purwgsl.Mat" "mulMat4Vec4") (BuiltinMatVecMul TVec4)
  , Tuple (qIdent "Purwgsl.Mat" "mulMat4") (BuiltinBinOp "*")
  , Tuple (qIdent "Purwgsl.Mat" "transpose4") (BuiltinFn "transpose" 1)

  -- Purwgsl.Buffer (read-only storage buffers)
  , Tuple (qIdent "Purwgsl.Buffer" "length") BuiltinArrayLength
  , Tuple (qIdent "Purwgsl.Buffer" "index") BuiltinArrayIndex

  -- Data.Array (read-only storage buffers with exact logical bounds)
  , Tuple (qIdent "Data.Array" "length") BuiltinArrayLength
  , Tuple (qIdent "Data.Array" "index") BuiltinSafeArrayIndex
  , Tuple (qIdent "Data.Array" "indexImpl") BuiltinSafeArrayIndexImpl

  -- Data.EuclideanRing (exact Euclidean 32-bit int division & modulo)
  , Tuple (qIdent "Data.EuclideanRing" "intDiv") BuiltinIntDiv
  , Tuple (qIdent "Data.EuclideanRing" "intMod") BuiltinIntMod

  -- Purwgsl.Texture (2D & 3D hardware-sampled textures + storage image compute)
  , Tuple (qIdent "Purwgsl.Texture" "sample2D") BuiltinSampleLevel
  , Tuple (qIdent "Purwgsl.Texture" "sample3D") BuiltinSampleLevel
  , Tuple (qIdent "Purwgsl.Texture" "load2D") BuiltinTexLoad2D
  , Tuple (qIdent "Purwgsl.Texture" "dimensions2D") (BuiltinTexDims 2)
  , Tuple (qIdent "Purwgsl.Texture" "dimensions3D") (BuiltinTexDims 3)

  -- Purwgsl.FixedArray (compile-time fixed-size WGSL `array<T, N>`)
  , Tuple (qIdent "Purwgsl.FixedArray" "FixedArray") BuiltinFixedArrayCtor
  , Tuple (qIdent "Purwgsl.FixedArray" "fromArray") BuiltinFixedArrayCtor
  , Tuple (qIdent "Purwgsl.FixedArray" "at") BuiltinFixedArrayIndex
  , Tuple (qIdent "Purwgsl.FixedArray" "length") BuiltinFixedArrayLength

  -- Purwgsl.Random (deterministic 32-bit wrapping mul & IEEE-754 bitcasts)
  , Tuple (qIdent "Purwgsl.Random" "imul") (BuiltinBinOp "*")
  , Tuple (qIdent "Purwgsl.Random" "bitcastF32") (BuiltinBitcast "f32")
  , Tuple (qIdent "Purwgsl.Random" "bitcastI32") (BuiltinBitcast "i32")

  -- Purwgsl.Atomic (WGSL atomic<u32> & atomic<i32> storage operations + strict sequencing)
  , Tuple (qIdent "Purwgsl.Atomic" "lengthU32") BuiltinArrayLength
  , Tuple (qIdent "Purwgsl.Atomic" "lengthI32") BuiltinArrayLength
  , Tuple (qIdent "Purwgsl.Atomic" "loadU32") (BuiltinAtomicLoad true)
  , Tuple (qIdent "Purwgsl.Atomic" "storeU32") (BuiltinAtomicStore true)
  , Tuple (qIdent "Purwgsl.Atomic" "addU32") (BuiltinAtomicOp "atomicAdd" true)
  , Tuple (qIdent "Purwgsl.Atomic" "subU32") (BuiltinAtomicOp "atomicSub" true)
  , Tuple (qIdent "Purwgsl.Atomic" "maxU32") (BuiltinAtomicOp "atomicMax" true)
  , Tuple (qIdent "Purwgsl.Atomic" "minU32") (BuiltinAtomicOp "atomicMin" true)
  , Tuple (qIdent "Purwgsl.Atomic" "andU32") (BuiltinAtomicOp "atomicAnd" true)
  , Tuple (qIdent "Purwgsl.Atomic" "orU32") (BuiltinAtomicOp "atomicOr" true)
  , Tuple (qIdent "Purwgsl.Atomic" "xorU32") (BuiltinAtomicOp "atomicXor" true)
  , Tuple (qIdent "Purwgsl.Atomic" "exchangeU32") (BuiltinAtomicOp "atomicExchange" true)
  , Tuple (qIdent "Purwgsl.Atomic" "casOldU32") (BuiltinAtomicCas true false)
  , Tuple (qIdent "Purwgsl.Atomic" "casExchangedU32") (BuiltinAtomicCas true true)
  , Tuple (qIdent "Purwgsl.Atomic" "loadI32") (BuiltinAtomicLoad false)
  , Tuple (qIdent "Purwgsl.Atomic" "storeI32") (BuiltinAtomicStore false)
  , Tuple (qIdent "Purwgsl.Atomic" "addI32") (BuiltinAtomicOp "atomicAdd" false)
  , Tuple (qIdent "Purwgsl.Atomic" "subI32") (BuiltinAtomicOp "atomicSub" false)
  , Tuple (qIdent "Purwgsl.Atomic" "maxI32") (BuiltinAtomicOp "atomicMax" false)
  , Tuple (qIdent "Purwgsl.Atomic" "minI32") (BuiltinAtomicOp "atomicMin" false)
  , Tuple (qIdent "Purwgsl.Atomic" "andI32") (BuiltinAtomicOp "atomicAnd" false)
  , Tuple (qIdent "Purwgsl.Atomic" "orI32") (BuiltinAtomicOp "atomicOr" false)
  , Tuple (qIdent "Purwgsl.Atomic" "xorI32") (BuiltinAtomicOp "atomicXor" false)
  , Tuple (qIdent "Purwgsl.Atomic" "exchangeI32") (BuiltinAtomicOp "atomicExchange" false)
  , Tuple (qIdent "Purwgsl.Atomic" "casOldI32") (BuiltinAtomicCas false false)
  , Tuple (qIdent "Purwgsl.Atomic" "casExchangedI32") (BuiltinAtomicCas false true)
  , Tuple (qIdent "Purwgsl.Atomic" "doAtomic") BuiltinSeq

  -- Purwgsl.UInt (first-class WGSL u32 + quantized 4x8-bit packing/unpacking intrinsics)
  , Tuple (qIdent "Purwgsl.UInt" "fromInt") (BuiltinCast "u32")
  , Tuple (qIdent "Purwgsl.UInt" "toInt") (BuiltinCast "i32")
  , Tuple (qIdent "Purwgsl.UInt" "toNumber") (BuiltinCast "f32")
  , Tuple (qIdent "Purwgsl.UInt" "fromNumber") (BuiltinCast "u32")
  , Tuple (qIdent "Purwgsl.UInt" "addU") (BuiltinUIntOp "+" TU32)
  , Tuple (qIdent "Purwgsl.UInt" "subU") (BuiltinUIntOp "-" TU32)
  , Tuple (qIdent "Purwgsl.UInt" "mulU") (BuiltinUIntOp "*" TU32)
  , Tuple (qIdent "Purwgsl.UInt" "divU") (BuiltinUIntOp "/" TU32)
  , Tuple (qIdent "Purwgsl.UInt" "remU") (BuiltinUIntOp "%" TU32)
  , Tuple (qIdent "Purwgsl.UInt" "andU") (BuiltinUIntOp "&" TU32)
  , Tuple (qIdent "Purwgsl.UInt" "orU") (BuiltinUIntOp "|" TU32)
  , Tuple (qIdent "Purwgsl.UInt" "xorU") (BuiltinUIntOp "^" TU32)
  , Tuple (qIdent "Purwgsl.UInt" "shlU") (BuiltinUIntOp "<<" TU32)
  , Tuple (qIdent "Purwgsl.UInt" "shrU") (BuiltinUIntOp ">>" TU32)
  , Tuple (qIdent "Purwgsl.UInt" "minU") (BuiltinUIntFn "min" 2 TU32)
  , Tuple (qIdent "Purwgsl.UInt" "maxU") (BuiltinUIntFn "max" 2 TU32)
  , Tuple (qIdent "Purwgsl.UInt" "clampU") (BuiltinUIntFn "clamp" 3 TU32)
  , Tuple (qIdent "Purwgsl.UInt" "eqU") (BuiltinUIntOp "==" TBool)
  , Tuple (qIdent "Purwgsl.UInt" "neqU") (BuiltinUIntOp "!=" TBool)
  , Tuple (qIdent "Purwgsl.UInt" "ltU") (BuiltinUIntOp "<" TBool)
  , Tuple (qIdent "Purwgsl.UInt" "lteU") (BuiltinUIntOp "<=" TBool)
  , Tuple (qIdent "Purwgsl.UInt" "gtU") (BuiltinUIntOp ">" TBool)
  , Tuple (qIdent "Purwgsl.UInt" "gteU") (BuiltinUIntOp ">=" TBool)
  , Tuple (qIdent "Purwgsl.UInt" "pack4x8snorm") (BuiltinUIntFn "pack4x8snorm" 1 TU32)
  , Tuple (qIdent "Purwgsl.UInt" "unpack4x8snorm") (BuiltinUIntFn "unpack4x8snorm" 1 TVec4)
  , Tuple (qIdent "Purwgsl.UInt" "pack4x8unorm") (BuiltinUIntFn "pack4x8unorm" 1 TU32)
  , Tuple (qIdent "Purwgsl.UInt" "unpack4x8unorm") (BuiltinUIntFn "unpack4x8unorm" 1 TVec4)
  , Tuple (qIdent "Purwgsl.UInt" "reverseBits") (BuiltinUIntFn "reverseBits" 1 TU32)
  , Tuple (qIdent "Purwgsl.UInt" "countTrailingZeros") (BuiltinUIntFn "countTrailingZeros" 1 TU32)
  , Tuple (qIdent "Purwgsl.UInt" "firstLeadingBit") (BuiltinUIntFn "firstLeadingBit" 1 TU32)
  , Tuple (qIdent "Purwgsl.UInt" "countOneBits") (BuiltinUIntFn "countOneBits" 1 TU32)

  -- Purwgsl.Half (IEEE-754 f16 / vec4<f16> with automatic f32 fallback)
  , Tuple (qIdent "Purwgsl.Half" "toHalf") BuiltinHalfTo
  , Tuple (qIdent "Purwgsl.Half" "fromHalf") BuiltinHalfFrom
  , Tuple (qIdent "Purwgsl.Half" "addH") (BuiltinBinOp "+")
  , Tuple (qIdent "Purwgsl.Half" "subH") (BuiltinBinOp "-")
  , Tuple (qIdent "Purwgsl.Half" "mulH") (BuiltinBinOp "*")
  , Tuple (qIdent "Purwgsl.Half" "fmaH") (BuiltinFn "fma" 3)
  , Tuple (qIdent "Purwgsl.Half" "maxH") (BuiltinFn "max" 2)
  , Tuple (qIdent "Purwgsl.Half" "minH") (BuiltinFn "min" 2)
  , Tuple (qIdent "Purwgsl.Half" "clampH") (BuiltinFn "clamp" 3)
  , Tuple (qIdent "Purwgsl.Half" "tanhH") (BuiltinFn "tanh" 1)
  , Tuple (qIdent "Purwgsl.Half" "vec4h") BuiltinVec4hCtor
  , Tuple (qIdent "Purwgsl.Half" "toVec4h") BuiltinVec4hTo
  , Tuple (qIdent "Purwgsl.Half" "fromVec4h") BuiltinVec4hFrom
  , Tuple (qIdent "Purwgsl.Half" "add4h") (BuiltinBinOp "+")
  , Tuple (qIdent "Purwgsl.Half" "sub4h") (BuiltinBinOp "-")
  , Tuple (qIdent "Purwgsl.Half" "mul4h") (BuiltinBinOp "*")
  , Tuple (qIdent "Purwgsl.Half" "scale4h") BuiltinScale
  , Tuple (qIdent "Purwgsl.Half" "dot4h") BuiltinHalfDot
  , Tuple (qIdent "Purwgsl.Half" "max4h") (BuiltinFn "max" 2)
  , Tuple (qIdent "Purwgsl.Half" "min4h") (BuiltinFn "min" 2)
  , Tuple (qIdent "Purwgsl.Half" "clamp4h") (BuiltinFn "clamp" 3)

  -- Purwgsl.Override (WGSL pipeline-overridable specialization constants `override`)
  , Tuple (qIdent "Purwgsl.Override" "overrideInt") (BuiltinOverride TI32)
  , Tuple (qIdent "Purwgsl.Override" "overrideUInt") (BuiltinOverride TU32)
  , Tuple (qIdent "Purwgsl.Override" "overrideNumber") (BuiltinOverride TF32)
  , Tuple (qIdent "Purwgsl.Override" "overrideBool") (BuiltinOverride TBool)
  ]

-- | Prevent PBO from expanding Purwgsl vector/math wrappers so they map 1:1 to
-- | native WGSL vector ops and math intrinsics.
builtinInlineDirectives :: InlineDirectiveMap
builtinInlineDirectives =
  let
    allKeys = Array.fromFoldable (Map.keys builtinMap) <> Array.fromFoldable (Map.keys builtinConstMap)
  in
    Map.fromFoldable (map (\k -> Tuple (EvalExtern k) (Map.singleton InlineRef InlineNever)) allKeys)

-- | Extend PBO's `coreForeignSemantics` with `ordNumberImpl` and `ordBooleanImpl`
-- | so all `<`, `<=`, `>`, `>=` comparisons lower directly to native WGSL `PrimOp`s.
wgslForeignSemantics :: Map (Qualified Ident) ForeignEval
wgslForeignSemantics =
  Map.union
    (Map.fromFoldable
      [ Tuple (qIdent "Data.Ord" "ordNumberImpl") (primOrdImpl OpNumberOrd)
      , Tuple (qIdent "Data.Ord" "ordBooleanImpl") (primOrdImpl OpBooleanOrd)
      ]
    )
    coreForeignSemantics
  where
  primOrdImpl op env _ = case _ of
    [ ExternApp [ _, _, _, a, b ], ExternPrimOp (OpIsTag (Qualified (Just (ModuleName "Data.Ordering")) (Ident tag))) ] ->
      case tag of
        "LT" -> Just $ evalPrimOp env $ Op2 (op OpLt) a b
        "GT" -> Just $ evalPrimOp env $ Op2 (op OpGt) a b
        "EQ" -> Just $ evalPrimOp env $ Op2 (op OpEq) a b
        _ -> Nothing
    _ -> Nothing
