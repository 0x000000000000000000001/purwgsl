module Purwgsl.Workgroup
  ( WorkgroupInfo
  , runWorkgroup
  , runWorkgroupNoParams
  , runWorkgroupTiled2D
  ) where

import Prelude

import Purwgsl.Vec (Vec3i, vec3i)

-- | Hardware workgroup topology builtins exposed identically on GPU (WGSL) and CPU (JS):
-- | - `globalId`: `@builtin(global_invocation_id)`
-- | - `localId`: `@builtin(local_invocation_id)`
-- | - `localIndex`: `@builtin(local_invocation_index)`
-- | - `workgroupId`: `@builtin(workgroup_id)`
-- | - `numWorkgroups`: `@builtin(num_workgroups)`
type WorkgroupInfo =
  { globalId :: Vec3i
  , localId :: Vec3i
  , localIndex :: Int
  , workgroupId :: Vec3i
  , numWorkgroups :: Vec3i
  }

foreign import runWorkgroupImpl
  :: forall p inp sh out
   . (Int -> Int -> Int -> Vec3i)
  -> Int
  -> Int
  -> (p -> Array inp -> WorkgroupInfo -> sh)
  -> (p -> Int -> Array sh -> WorkgroupInfo -> sh)
  -> (p -> Array sh -> WorkgroupInfo -> out)
  -> p
  -> Array inp
  -> Array out

-- | Exact CPU (JS) reference interpreter for a `var<workgroup>` + `workgroupBarrier()`
-- | cooperative compute shader compiled with `--workgroup-kernel load,step,store`.
-- | Executes workgroup-by-workgroup with synchronous barrier snapshots between rounds
-- | so CPU JS and GPU WGSL produce bit-identical results.
runWorkgroup
  :: forall p inp sh out
   . Int
  -> Int
  -> (p -> Array inp -> WorkgroupInfo -> sh)
  -> (p -> Int -> Array sh -> WorkgroupInfo -> sh)
  -> (p -> Array sh -> WorkgroupInfo -> out)
  -> p
  -> Array inp
  -> Array out
runWorkgroup = runWorkgroupImpl vec3i

-- | Parameterless variant of `runWorkgroup` (for kernels without `Params`).
runWorkgroupNoParams
  :: forall inp sh out
   . Int
  -> Int
  -> (Array inp -> WorkgroupInfo -> sh)
  -> (Int -> Array sh -> WorkgroupInfo -> sh)
  -> (Array sh -> WorkgroupInfo -> out)
  -> Array inp
  -> Array out
runWorkgroupNoParams wgSize rounds loadFn stepFn storeFn input =
  runWorkgroup wgSize rounds (\_ arr info -> loadFn arr info) (\_ r sh info -> stepFn r sh info) (\_ sh info -> storeFn sh info) unit input

foreign import runWorkgroupTiled2DImpl
  :: forall sh acc out
   . (Int -> Int -> Int -> Vec3i)
  -> Int
  -> Int
  -> Int
  -> Int
  -> Int
  -> acc
  -> (Int -> WorkgroupInfo -> sh)
  -> (Int -> Array sh -> acc -> WorkgroupInfo -> acc)
  -> (acc -> WorkgroupInfo -> out)
  -> Array out

-- | Exact CPU (JS) reference interpreter for a 2D tiled `var<workgroup>` + `workgroupBarrier()`
-- | accumulation kernel (e.g. tiled MatMul) matching WGSL `@workgroup_size(wgX, wgY)`.
runWorkgroupTiled2D
  :: forall sh acc out
   . Int
  -> Int
  -> Int
  -> Int
  -> Int
  -> acc
  -> (Int -> WorkgroupInfo -> sh)
  -> (Int -> Array sh -> acc -> WorkgroupInfo -> acc)
  -> (acc -> WorkgroupInfo -> out)
  -> Array out
runWorkgroupTiled2D = runWorkgroupTiled2DImpl vec3i
