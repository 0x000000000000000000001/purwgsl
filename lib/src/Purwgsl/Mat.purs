module Purwgsl.Mat
  ( Mat3(..)
  , Mat4(..)
  , mat3
  , mat4
  , mat3Identity
  , mat4Identity
  , mulMat3Vec3
  , mulMat4Vec4
  , mulMat3
  , mulMat4
  , transpose3
  , transpose4
  ) where

import Prelude

import Purwgsl.Vec (Vec3(..), Vec4(..), add3, add4, scale3, scale4, vec3, vec4)

-- | Column-major 3x3 float matrix. Compiles to native WGSL `mat3x3<f32>` on GPU
-- | and runs identically on CPU (JS).
data Mat3 = Mat3 Vec3 Vec3 Vec3

derive instance Eq Mat3

mat3 :: Vec3 -> Vec3 -> Vec3 -> Mat3
mat3 = Mat3

mat3Identity :: Mat3
mat3Identity =
  Mat3
    (vec3 1.0 0.0 0.0)
    (vec3 0.0 1.0 0.0)
    (vec3 0.0 0.0 1.0)

mulMat3Vec3 :: Mat3 -> Vec3 -> Vec3
mulMat3Vec3 (Mat3 c0 c1 c2) (Vec3 x y z) =
  add3 (add3 (scale3 x c0) (scale3 y c1)) (scale3 z c2)

mulMat3 :: Mat3 -> Mat3 -> Mat3
mulMat3 a (Mat3 b0 b1 b2) =
  Mat3 (mulMat3Vec3 a b0) (mulMat3Vec3 a b1) (mulMat3Vec3 a b2)

transpose3 :: Mat3 -> Mat3
transpose3 (Mat3 (Vec3 a00 a10 a20) (Vec3 a01 a11 a21) (Vec3 a02 a12 a22)) =
  Mat3
    (vec3 a00 a01 a02)
    (vec3 a10 a11 a12)
    (vec3 a20 a21 a22)

-- | Column-major 4x4 float matrix. Compiles to native WGSL `mat4x4<f32>` on GPU
-- | and runs identically on CPU (JS).
data Mat4 = Mat4 Vec4 Vec4 Vec4 Vec4

derive instance Eq Mat4

mat4 :: Vec4 -> Vec4 -> Vec4 -> Vec4 -> Mat4
mat4 = Mat4

mat4Identity :: Mat4
mat4Identity =
  Mat4
    (vec4 1.0 0.0 0.0 0.0)
    (vec4 0.0 1.0 0.0 0.0)
    (vec4 0.0 0.0 1.0 0.0)
    (vec4 0.0 0.0 0.0 1.0)

mulMat4Vec4 :: Mat4 -> Vec4 -> Vec4
mulMat4Vec4 (Mat4 c0 c1 c2 c3) (Vec4 x y z w) =
  add4 (add4 (scale4 x c0) (scale4 y c1)) (add4 (scale4 z c2) (scale4 w c3))

mulMat4 :: Mat4 -> Mat4 -> Mat4
mulMat4 a (Mat4 b0 b1 b2 b3) =
  Mat4 (mulMat4Vec4 a b0) (mulMat4Vec4 a b1) (mulMat4Vec4 a b2) (mulMat4Vec4 a b3)

transpose4 :: Mat4 -> Mat4
transpose4
  ( Mat4
      (Vec4 a00 a10 a20 a30)
      (Vec4 a01 a11 a21 a31)
      (Vec4 a02 a12 a22 a32)
      (Vec4 a03 a13 a23 a33)
  ) =
  Mat4
    (vec4 a00 a01 a02 a03)
    (vec4 a10 a11 a12 a13)
    (vec4 a20 a21 a22 a23)
    (vec4 a30 a31 a32 a33)
