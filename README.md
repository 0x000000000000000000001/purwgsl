# ⚡ purwgsl

PureScript-to-WGSL compiler (WebGPU compute shaders).

**Live demo (250k particles, CPU JS vs GPU WGSL):** https://0x000000000000000000001.github.io/purwgsl/

---

> Early proof of concept. Written in PureScript on top of the [TAST `purs` fork](https://github.com/0x000000000000000000001/purescript) and [`purescript-backend-optimizer`](https://github.com/0x000000000000000000001/purescript-backend-optimizer) (same architecture as [`phpurs`](https://github.com/0x000000000000000000001/phpurs) and [`gopurs`](https://github.com/0x000000000000000000001/gopurs)).

## What it does

`purwgsl` compiles a pure, first-order subset of PureScript to **WGSL** (WebGPU Shading Language) so the **exact same PureScript code** can run on CPU (via standard JS codegen) and on GPU (via WebGPU — browser, Metal, Vulkan, DX12).

Because the TAST fork preserves expression types, `dataDecls`, `classDecls`, and `TypeApp`, the backend does not have to guess layouts:

- **Records & ADTs** (`dataDecls`) compile to flat, host-shareable WGSL `struct`s (both product types and tagged sum types with exhaustive `if / else if / else` dispatch).
- **Host buffer bridge**: computes W3C WGSL §14.4 alignments/sizes (including `@align(16)` / `@size(...)` for nested `uniform` structs) and emits a `*.layout.js` file with `pack*` / `unpack*` functions that read PureScript JS records and ADT constructors directly.
- **Vectors & math** ([`Purwgsl.Vec`](lib/src/Purwgsl/Vec.purs), [`Purwgsl.Math`](lib/src/Purwgsl/Math.purs)): plain PureScript on CPU, native `vec2<f32>` / `vec3<f32>` / `vec4<f32>` and WGSL math builtins on GPU.
- **Typeclasses & loops**: standard numeric/comparison operators and polymorphic helpers are specialized by PBO; local self-tail-recursive loops (`let go ... in go ...`) lower to WGSL `loop { ... continue; }`.

## Example

From [`demo/particles/src/Particles.purs`](demo/particles/src/Particles.purs):

```purescript
type Particle = { pos :: Vec2, vel :: Vec2, life :: Number, seed :: Number }

data Force
  = Vortex Vec2 Number Number
  | Repulsor Vec2 Number Number
  | Attractor Vec2 Number Number
  | Gravity Number Number

type Params =
  { force :: Force, dt :: Number, damping :: Number, bounds :: Vec2, time :: Number }

stepParticle :: Params -> Particle -> Particle
stepParticle params p = ...
```

Running `purwgsl --main Particles --kernel stepParticle` produces [`particles.wgsl`](demo/particles/dist/particles.wgsl):

```wgsl
struct Force {
  tag: u32,
  c0_0: vec2<f32>, c0_1: f32, c0_2: f32,
  c1_0: vec2<f32>, c1_1: f32, c1_2: f32,
  c2_0: vec2<f32>, c2_1: f32, c2_2: f32,
  c3_0: f32,       c3_1: f32,
}

struct Params {
  @align(16) force: Force,
  dt: f32,
  damping: f32,
  bounds: vec2<f32>,
  time: f32,
}

struct Particle {
  pos: vec2<f32>,
  vel: vec2<f32>,
  life: f32,
  seed: f32,
}

@group(0) @binding(0) var<uniform> u_params: Params;
@group(0) @binding(1) var<storage, read_write> buf_items: array<Particle>;

@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
  if (gid.x >= arrayLength(&buf_items)) {
    return;
  }
  let idx: u32 = gid.x;
  buf_items[idx] = stepParticle(u_params, buf_items[idx]);
}
```

And a matching [`particles.layout.js`](demo/particles/dist/particles.layout.js) so the JS host can write a PureScript `Params` record (containing a `Force` ADT value) straight into a WebGPU uniform buffer without hand-computing offsets.

## Particles demo & parity check

The [demo](https://0x000000000000000000001.github.io/purwgsl/) runs `Particles.stepParticle` on **250,000 particles** with a live **CPU (JS) / GPU (WGSL)** switch, all 4 `Force` ADT modes, a live CPU ≡ GPU readback check, and a side-by-side PureScript / WGSL inspector.

On an Apple M4 Pro (Metal via `wgpu`/`naga`, 100k particles × 10 steps in `npm test`):
- PureScript JS (Node): ~288 ms (~28.8 ms/step)
- `purwgsl` WGSL (Metal): ~2.7 ms (~0.27 ms/step)
- CPU vs GPU max delta across all 4 `Force` constructors: `1.2e-7`

## Building & running locally

Needs Node.js >= 20, Spago 1.x, the TAST `purs` binary (`~/.local/bin/purs` or `PURWGSL_TAST_PURS`), and a sibling checkout of `purescript-backend-optimizer` at `../purescript-backend-optimizer`.

```bash
# Build the compiler (outputs bin/purwgsl.js)
npm install
npm run build

# Compile Particles.purs to both JS and WGSL + layout bridge
npm run demo:build

# Serve the demo locally at http://127.0.0.1:4173
npm run demo:serve
```

To run the test suite (including `naga` WGSL/MSL validation and native GPU execution if Rust is installed):

```bash
npm run verify:build   # optional, builds tools/wgpu-verify once
npm test
```

## Current limits

This targets the static, allocation-free GPU subset of PureScript. `String`, `Char`, `Effect`, runtime closures, recursive ADTs (lists/trees), and non-tail recursion are rejected at compile time.

## License

[MIT](LICENSE)
