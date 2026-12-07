module Purwgsl.Buffer
  ( length
  , index
  ) where

-- | Number of elements in a read-only GPU storage buffer (`arrayLength(&buf)`)
-- | or a plain JS Array on CPU.
foreign import length :: forall a. Array a -> Int

-- | Zero-overhead element read from a read-only GPU storage buffer (`buf[u32(i)]`)
-- | or a plain JS Array on CPU.
foreign import index :: forall a. Array a -> Int -> a
