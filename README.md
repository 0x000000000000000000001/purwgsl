<h1 align="center">⚡<br>purwgsl</h1>

<p align="center">
  A super-optimized <strong>PureScript-to-WGSL</strong> compiler, leveraging <strong>WebGPU</strong> for portable compute, graphics shaders, and massive GPU parallelism.
</p>

<p align="center">
  <a href="https://0x000000000000000000001.github.io/purwgsl/"><strong>🚀 Live WebGPU Demo (100k Particles: CPU JS vs GPU WGSL)</strong></a>
</p>

---

> [!NOTE]
> **Experimental Proof of Concept.** `purwgsl` compiles a pure, statically-typed subset of PureScript directly to **WebGPU Shading Language (WGSL)** — portable across browsers (WebGPU) and native GPUs (**Metal**, **Vulkan**, **DirectX 12**).

Like [`phpurs`](https://github.com/0x000000000000000000001/phpurs) and [`gopurs`](https://github.com/0x000000000000000000001/gopurs), `purwgsl` is written in PureScript, runs on Node.js, and builds on:
- The **TAST (`tcorefn`)** [custom PureScript compiler](https://github.com/0x000000000000000000001/purescript) — preserving full expression types, `dataDecls`, `classDecls`, `TypeApp`, and exact record field layouts.
- The TAST-aware fork of [`purescript-backend-optimizer`](https://github.com/0x000000000000000000001/purescript-backend-optimizer) — providing monomorphization, dictionary elimination, inlining, constant folding, uncurrying, and decision-tree pattern matching before WGSL emission.

## Why PureScript → WGSL?

Hand-written WGSL has no modules, no generics, no algebraic data types, and requires fragile manual byte-offset synchronization between host CPU buffers and GPU structs.

With `purwgsl`, **the exact same pure PureScript code** compiles to **JavaScript (CPU)** and **WGSL (GPU)** with:
- **Algebraic Data Types (`dataDecls`) on GPU** — product types and sum types compile to flat, host-shareable tagged WGSL `struct`s with exhaustive `if / else if / else` dispatch (zero unreachable traps).
- **Shared CPU ↔ GPU memory layouts (W3C WGSL §14.4)** — `purwgsl` computes exact alignments, sizes, and uniform address-space padding (`@align(16)`, `@size(...)` for nested uniform structs) and emits a zero-dependency `*.layout.js` host bridge (`pack*` / `unpack*`) that directly serializes PureScript JS records and ADTs into WebGPU buffers.
- **Native vector & math lowering (`Purwgsl.Vec`, `Purwgsl.Math`)** — `Vec2`, `Vec3`, `Vec4` and math functions run as plain PureScript on CPU and compile 1:1 to WGSL `vec2<f32>`, `vec3<f32>`, `vec4<f32>`, `length`, `dot`, `sqrt`, `sin`, `cos`, `clamp`, etc.
- **Monomorphization & zero-overhead operators** — `Semiring`, `Ring`, `Ord`, `Eq`, and polymorphic helpers specialize to direct WGSL arithmetic and comparisons with no runtime dictionaries or closures.
- **Local tail-recursive loops** — self-tail-recursive `let go ... in go ...` (`LetRec`) lowers directly to WGSL `loop { ... continue; }`.

## Side-by-Side Example (Particles POC)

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

Compiled automatically by `purwgsl` into [`demo/particles/dist/particles.wgsl`](demo/particles/dist/particles.wgsl):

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

## Particles Demo (CPU JS vs GPU WGSL)

The included interactive demo in [`demo/particles/`](demo/particles/) runs the **exact same `Particles.stepParticle`** function on:
- **CPU** (compiled to JavaScript by `purs`), and
- **GPU** (compiled to WGSL by `purwgsl` and dispatched as a WebGPU compute shader with zero-readback GPU instanced rendering).

It includes:
- Live **CPU vs GPU** toggle (10k → 250k particles)
- Interactive selector for all 4 `Force` ADT constructors (`Vortex`, `Attractor`, `Repulsor`, `Gravity`)
- One-click **CPU ≡ GPU parity verifier** comparing live GPU readback against CPU PureScript execution
- Side-by-side **PureScript ↔ Generated WGSL** and **TAST Memory Layout** inspector

### Verified Results (Apple M4 Pro · Metal via `wgpu`/`naga`)

Measured via `npm test` (`100,000` particles × `10` simulation steps, `Particles.stepParticle` with `Vortex` ADT):

| Backend | Total (10 steps) | Per Step | CPU ≡ GPU Parity (`max \|Δ\|`) |
| --- | ---: | ---: | ---: |
| **PureScript JS** (Node.js CPU) | 263.27 ms | 26.33 ms | reference |
| **`purwgsl` WGSL** (Apple M4 Pro Metal) | **2.73 ms** | **0.27 ms** | `1.21e-7` (all 4 `Force` ADTs) |

All generated shaders pass strict **W3C WGSL validation** (`naga`) and **Apple Silicon Metal Shading Language (MSL 2.1)** lowering.

## Getting Started

### Prerequisites

- **Node.js >= 20**, **npm**, and **Spago 1.x**
- The **TAST-capable `purs` fork** (`~/.local/bin/purs` or set `PURWGSL_TAST_PURS=/path/to/purs`)
- A sibling checkout of [`purescript-backend-optimizer`](https://github.com/0x000000000000000000001/purescript-backend-optimizer) at `../purescript-backend-optimizer`
- *(Optional)* **Rust / Cargo** to build `tools/wgpu-verify` for CLI `naga` validation and native Metal/Vulkan/DX12 hardware parity tests

### Build the compiler

```bash
npm install
npm run build
```

This builds `purwgsl` with Spago and bundles a standalone executable into `bin/purwgsl.js` (wrapped by `bin/purwgsl`).

### Run the Particles Demo

```bash
# Recompile Particles.purs to BOTH JS (CPU) and WGSL + layout.js (GPU)
npm run demo:build

# Serve the interactive WebGPU demo on http://127.0.0.1:4173
npm run demo:serve
```

Open `http://127.0.0.1:4173` in any WebGPU-capable browser (Chrome, Edge, Safari, Firefox Nightly/Release with WebGPU).

### CLI Usage

```bash
./bin/purwgsl \
  --output demo/particles/output \
  --main Particles \
  --kernel stepParticle \
  --params-name Params \
  --item-name Particle \
  --workgroup-size 64 \
  --out-dir demo/particles/dist
```

Supported kernel signatures:
- `Item -> Item` (storage buffer at `@group(0) @binding(0)`)
- `Params -> Item -> Item` (uniform at `@binding(0)`, storage buffer at `@binding(1)`)
- `Params -> Int -> Item -> Item` (passes `i32(gid.x)` as the element index)

### Run Tests & Native GPU Verification

```bash
# Optional: build the native Rust naga + wgpu hardware verifier once
npm run verify:build

# Run WGSL validation, Smoke suite (ADTs, uniform 12B->16B padding, LetRec loop, polymorphism),
# Particles CPU ≡ GPU parity across all 4 Force ADTs, and the 100k-particle benchmark
npm test
```

## Current Scope & Limitations

`purwgsl` deliberately targets the **pure, statically-sized GPU fragment** of PureScript:
- **Supported**: `Number` (`f32`), `Int` (`i32`), `Boolean` (`bool` / `u32` in host-shareable structs), `Vec2`/`Vec3`/`Vec4`, closed `Record`s (with record updates), flat product & sum ADTs, exhaustive pattern matching, pure helper functions, polymorphic functions & typeclasses specialized by PBO, and self-tail-recursive local loops (`LetRec` → WGSL `loop`).
- **Not supported on GPU**: `String`, `Char`, `Effect`, heap-allocated closures, recursive ADTs (lists/trees), and general non-tail recursion (rejected explicitly at compile time).

## License

[MIT](LICENSE)
