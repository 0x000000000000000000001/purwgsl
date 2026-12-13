<p align="center">
  <img src="assets/purwgsl-logo-badge.png" alt="purwgsl logo" height="80" />
</p>

<h1 align="center">⚡<br>purwgsl (WIP)</h1>

<p align="center">
  Compile PureScript to <strong>WGSL</strong> compute and graphics (<code>@vertex</code> + <code>@fragment</code>) shaders.
</p>

<p align="center">
  <strong>The exact same PureScript</strong> running on <strong>CPU (JS)</strong> and <strong>GPU (Metal, Vulkan, DX12, Browser)</strong>.
</p>

<p align="center">
  <strong>Zero Node.js · Zero <a href="https://github.com/purescript/purescript"><code>purs</code></a> · Just WebGPU</strong>
</p>

<p align="center">
  <a href="https://0x000000000000000000001.github.io/purwgsl/"><strong>Live demos mosaic (CPU JS vs GPU WGSL) →</strong></a>
</p>

---

> [!NOTE]
> **Experimental.** Under active development. Compiles pure, allocation-free PureScript to WGSL `@compute` and `@vertex`/`@fragment` shaders; host I/O (`Effect`) stays on the CPU, and `String`, `Char`, `ST`, runtime closures, and recursive ADTs are not supported yet.

`purwgsl` is an **autonomous native binary** embedding the [mu](https://github.com/0x000000000000000000001/mu) micro-compiler,
[`purescript-backend-optimizer`](https://github.com/aristanetworks/purescript-backend-optimizer), and WGSL codegen.
It compiles pure PureScript (records, ADTs, monomorphized typeclasses, vectors, matrices, textures, atomics, shared workgroup memory, and tail-recursive loops) to flat WGSL compute and graphics shaders alongside a W3C-aligned `*.layout.js` host buffer bridge.

## Quick start

Build `purwgsl` from source (requires [`gopurs`](https://github.com/0x000000000000000000001/gopurs) and Go for the native binary, or Node.js for the JS host):

```bash
git clone https://github.com/0x000000000000000000001/purwgsl.git && cd purwgsl
bash tools/build-native.sh   # Builds bin/purwgsl-native (add bin/ to your PATH)
```

Compile a PureScript compute kernel or graphics shader to `.wgsl` + `.layout.js` in an existing [Spago](https://github.com/purescript/spago) project:

```bash
# 1D @compute kernel
purwgsl --main Particles --kernel stepParticle --out-dir dist

# Fullscreen @vertex + @fragment shader
purwgsl --main Raymarching --fragment shadePixel --out-dir dist

# Dual-stage 3D mesh @vertex + @fragment pipeline
purwgsl --main Ocean --vertex displaceVertex --fragment shadeOcean --out-dir dist
```

Or run the live showcase mosaic locally:

```bash
npm run demo:serve           # Serves http://127.0.0.1:4173 (run npm run demo:build to rebuild)
```

Keep your existing PureScript IDE/LSP setup (see [Editor and LSP](#editor-and-lsp)).

<details>
<summary>See generated PureScript → WGSL output</summary>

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
```

Emits [`particles.wgsl`](demo/particles/dist/particles.wgsl) (plus [`particles.layout.js`](demo/particles/dist/particles.layout.js) with `pack*`/`unpack*` for PureScript JS records & ADTs):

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

@group(0) @binding(0) var<uniform> u_params: Params;
@group(0) @binding(1) var<storage, read_write> buf_items: array<Particle>;

@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
  if (gid.x >= arrayLength(&buf_items)) { return; }
  let idx: u32 = gid.x;
  buf_items[idx] = stepParticle(u_params, buf_items[idx]);
}
```

</details>

<details>
<summary>More shader pipelines, build options, or Node.js host</summary>

```bash
# Ping-pong inter-thread @compute kernel
purwgsl --main Boids --kernel stepBoid --item-name Boid --out-dir dist

# 2D / 3D @compute workgroups
purwgsl --main ReactionDiffusion --kernel stepCell --item-name Cell --workgroup-size 8,8 --out-dir dist
purwgsl --main CloudFlight --kernel bakeCloudVoxel --workgroup-size 4,4,4 --out-dir dist

# Instanced zero-copy @compute -> @vertex pipeline
purwgsl --main Formula1 --vertex vsCar --fragment fsCar --instance-name Racer --out-dir dist

# Cooperative var<workgroup> + workgroupBarrier() kernel
purwgsl --main BitonicScan --workgroup-kernel loadBitonic,stepBitonic,storeBitonic --workgroup-size 256 --params-name SortParams --item-name SortItem --out-dir dist

# Multi-storage atomic scatter @compute + @fragment
purwgsl --main Attractors --kernel splatAttractor --workgroup-size 256 --params-name SplatParams --item-name Seed --out-dir dist
purwgsl --main Attractors --fragment tonemapAttractor --params-name TonemapParams --out-dir dist

# 2D 16x16 var<workgroup> Tiled MatMul with override constants & UInt pack4x8snorm
purwgsl --main DigitMlp --workgroup-kernel loadL1,accumL1,storeL1 --workgroup-size 16,16 --workgroup-rounds 13 --params-name LayerParams --out-dir dist

# Mixed-stage single-module pipeline (@compute + instanced @vertex/@fragment + fullscreen @fragment passes)
purwgsl --main MotionStudio --kernels evalTimeline --vertex vsLayer --fragment fsLayer --fragments fsKawaseBlur,fsTransition --params-name StudioParams --item-name Layer --instance-name ResolvedLayer --out-dir dist

# Customize cache/output directories (defaults: --output output, --out-dir dist)
purwgsl --output build --out-dir shaders --main Particles --kernel stepParticle

# Compile from pre-generated TAST CoreFn instead of embedded mu
purwgsl --from-corefn --output output --main Particles --kernel stepParticle

# Optional Node.js host instead of the native binary
npm ci && npm run build && PURWGSL_JS=1 ./bin/purwgsl --help
```

- **All CLI flags:** run `purwgsl --help`.

</details>

## Performance

Lower is better. Measured on Apple M4 Pro (macOS arm64, Metal via `wgpu`/`naga`, Node 24 / V8).

### Runtime

**~107× faster than `purs` JS on the GPU particles kernel.**

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/bench-runtime-dark.svg?v=03957261">
  <source media="(prefers-color-scheme: light)" srcset="docs/assets/bench-runtime-light.svg?v=345ce7f5">
  <img alt="Runtime comparison: purwgsl WGSL (Metal) vs purs JS (Node) (lower is better)" src="docs/assets/bench-runtime-light.svg?v=345ce7f5">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/bench-runtime-ratio-js-dark.svg?v=e68dd682">
  <source media="(prefers-color-scheme: light)" srcset="docs/assets/bench-runtime-ratio-js-light.svg?v=d9a3588b">
  <img alt="Runtime comparison ratio vs purs JS: purwgsl WGSL (Metal) vs purs JS (Node) (lower is better)" src="docs/assets/bench-runtime-ratio-js-light.svg?v=d9a3588b">
</picture>

<sub>Source benchmark: [Particles](demo/particles/src/Particles.purs) · Related demos: [Live showcase mosaic](https://0x000000000000000000001.github.io/purwgsl/)</sub>

## Why purwgsl?

Writing GPU shaders usually means maintaining a second codebase in WGSL or GLSL, duplicating data structures and manually keeping host buffer layouts in sync. `purwgsl` compiles pure PureScript directly to WebGPU shaders so the same typed code runs on both CPU and GPU:

- **Massive GPU speedup**: `~107×` faster than `purs` JS on parallel compute workloads.
- **Single codebase for CPU and GPU**: run the exact same PureScript on CPU (JS) for testing and parity checks, and on GPU (Metal, Vulkan, DX12, Browser) via WebGPU.
- **Real PureScript on the GPU**: supports records, zero-cost `newtype`s, tagged and polymorphic ADTs, monomorphized typeclasses, and tail-recursive loops.
- **Full compute and graphics pipelines**: compiles 1D/2D/3D `@compute` kernels (with storage buffers, atomics, and shared workgroup memory) and instanced `@vertex` + `@fragment` shaders with textures and samplers.
- **Zero manual buffer layout**: emits a W3C-aligned `*.layout.js` host bridge (`pack`/`unpack`, `BINDINGS`, `VERTEX_LAYOUT`) automatically from your PureScript types.
- **Zero Node.js, zero npm, zero `purs`**: just `purwgsl` and WebGPU.

## Live Demos

The [live showcase mosaic](https://0x000000000000000000001.github.io/purwgsl/) grows alongside the compiler: each tile unlocks a distinct capability, with a live CPU (JS) ↔ GPU (WGSL) toggle, numerical parity check, and PureScript ↔ WGSL inspector.

| # | Demo | Compiler capabilities unlocked | Source |
| --- | --- | --- | --- |
| **01** | [**250k Particles**](https://0x000000000000000000001.github.io/purwgsl/particles/) | 1D `@compute`, records, sum ADTs (`Force`), `Vec2`, host layout bridge | [Particles.purs](demo/particles/src/Particles.purs) → [particles.wgsl](demo/particles/dist/particles.wgsl) |
| **02** | [**3D Raymarching SDF**](https://0x000000000000000000001.github.io/purwgsl/raymarching/) | Fullscreen `@vertex` + `@fragment`, tail-recursive loops, `Vec3`/`Vec4`, polymorphic `Maybe`, monomorphized typeclasses | [Raymarching.purs](demo/raymarching/src/Raymarching.purs) → [raymarching.wgsl](demo/raymarching/dist/raymarching.wgsl) |
| **03** | [**Boids Flocking**](https://0x000000000000000000001.github.io/purwgsl/boids/) | Read-only storage buffers (`Purwgsl.Buffer`), zero-copy ping-pong, cross-helper buffer specialization | [Boids.purs](demo/boids/src/Boids.purs) → [boids.wgsl](demo/boids/dist/boids.wgsl) |
| **04** | [**Reaction-Diffusion 2D**](https://0x000000000000000000001.github.io/purwgsl/reaction-diffusion/) | 2D `@compute` workgroups, integer vectors (`Vec2i`/`Vec2u`), 2D grid uniform, stencil substeps | [ReactionDiffusion.purs](demo/reaction-diffusion/src/ReactionDiffusion.purs) → [reactiondiffusion.wgsl](demo/reaction-diffusion/dist/reactiondiffusion.wgsl) |
| **05** | [**3D Ocean (Gerstner Waves)**](https://0x000000000000000000001.github.io/purwgsl/ocean/) | Dual-stage `@vertex` + `@fragment`, auto varyings & `VERTEX_LAYOUT`, `Mat3`/`Mat4`, depth buffer | [Ocean.purs](demo/ocean/src/Ocean.purs) → [ocean.wgsl](demo/ocean/dist/ocean.wgsl) |
| **06** | [**3D Formula 1 Grand Prix**](https://0x000000000000000000001.github.io/purwgsl/formula1/) | Instanced `@vertex`, zero-copy `@compute` → `@vertex` storage sharing, zero-cost `newtype` erasure, `Texture2D` PBR atlas | [Formula1.purs](demo/formula1/src/Formula1.purs) → [f1-cars.wgsl](demo/formula1/dist/f1-cars.wgsl) |
| **07** | [**3D Cloud Flight Simulator**](https://0x000000000000000000001.github.io/purwgsl/cloud-flight/) | 3D `@compute` workgroups, `Texture3D` & `Sampler`, `Vec3i`/`Vec3u`, `pack4x8unorm`, volumetric raymarching | [CloudFlight.purs](demo/cloud-flight/src/CloudFlight.purs) → [cloud-sky.wgsl](demo/cloud-flight/dist/cloud-sky.wgsl) |
| **08** | [**Sky Sanctuary**](https://0x000000000000000000001.github.io/purwgsl/sky-sanctuary/) | Native sum ADT `switch` lowering, bit-exact CPU ≡ GPU PCG32 PRNG (`Purwgsl.Random`), dual-stage textured shaders | [SkySanctuary.purs](demo/sky-sanctuary/src/SkySanctuary.purs) → [sanctuary-island.wgsl](demo/sky-sanctuary/dist/sanctuary-island.wgsl) |
| **09** | [**Super PureScript Kingdom**](https://0x000000000000000000001.github.io/purwgsl/super-world/) | Multi-`Texture2D` bindings (PBR atlas + real-time shadow map) across static & instanced shaders, multi-shader module | [SuperWorld.purs](demo/super-world/src/SuperWorld.purs) → [sw-actor.wgsl](demo/super-world/dist/sw-actor.wgsl) |
| **10** | [**Live Image / Webcam Filter Lab**](https://0x000000000000000000001.github.io/purwgsl/filter-lab/) | `StorageTexture2D` compute pipelines, fixed-size arrays (`Purwgsl.FixedArray`), multi-texture split view | [FilterLab.purs](demo/filter-lab/src/FilterLab.purs) → [filter-compute.wgsl](demo/filter-lab/dist/filter-compute.wgsl) |
| **11** | [**GPU Bitonic Sort & Prefix Scan**](https://0x000000000000000000001.github.io/purwgsl/bitonic-scan/) | Shared `var<workgroup>` memory & `workgroupBarrier()` (`Purwgsl.Workgroup`), topology builtins, CPU workgroup interpreter | [BitonicScan.purs](demo/bitonic-scan/src/BitonicScan.purs) → [bitonic-local.wgsl](demo/bitonic-scan/dist/bitonic-local.wgsl) |
| **12** | [**Strange Attractors Heatmap**](https://0x000000000000000000001.github.io/purwgsl/attractors/) | WGSL atomics (`Purwgsl.Atomic`), automatic multi-binding derivation (`BINDINGS`) in `@compute` and `@fragment` | [Attractors.purs](demo/attractors/src/Attractors.purs) → [attractor-splat.wgsl](demo/attractors/dist/attractor-splat.wgsl) |
| **13** | [**Digit Recognizer (Mini-MLP)**](https://0x000000000000000000001.github.io/purwgsl/digit-mlp/) | 2D `16x16` `var<workgroup>` tiled MatMul (`workgroup-tiled-2d`), `override` specialization constants (`Purwgsl.Override`), `UInt` (`u32`) & `pack4x8snorm` / `unpack4x8unorm` | [DigitMlp.purs](demo/digit-mlp/src/DigitMlp.purs) → [layer1-matmul.wgsl](demo/digit-mlp/dist/layer1-matmul.wgsl) |
| **14** | [**3D Monte Carlo Path Tracer**](https://0x000000000000000000001.github.io/purwgsl/path-tracer/) | Static HOF defunctionalization/specialization (`Purwgsl.Hof`: `foldRange`, `iterateN`, `foldRangeWhile`, `sampleHemisphere`), floated `LetRec` loops, progressive `vec4<f32>` HDR accumulation | [PathTracer.purs](demo/path-tracer/src/PathTracer.purs) → [pathtrace-accum.wgsl](demo/path-tracer/dist/pathtrace-accum.wgsl) |
| **15** | [**Falling Sand Sandbox**](https://0x000000000000000000001.github.io/purwgsl/falling-sand/) | ADT compaction (payload-free Sum ADTs lowered directly to bare `u32` with zero struct wrapper), bit-packed 4-byte cells, race-free 2x2 Margolus cellular automata | [FallingSand.purs](demo/falling-sand/src/FallingSand.purs) → [sand-step.wgsl](demo/falling-sand/dist/sand-step.wgsl) |
| **16** | [**2D Fluid Simulation (Navier-Stokes)**](https://0x000000000000000000001.github.io/purwgsl/fluid-sim/) | Multi-kernel single-module compilation (`--kernels splat,vorticity,advect,divergence,jacobi,project`), unified bindings & shared helpers, declarative `ENTRYPOINTS` pass graph | [FluidSim.purs](demo/fluid-sim/src/FluidSim.purs) → [fluid-sim.wgsl](demo/fluid-sim/dist/fluid-sim.wgsl) |
| **17** | [**Neural Cellular Automata & GPU Audio FFT**](https://0x000000000000000000001.github.io/purwgsl/nca-fft/) | WGSL `enable f16;` (`Purwgsl.Half` with automatic `f32` fallback), static kernel fusion, bit-level FFT intrinsics (`reverseBits`, `firstLeadingBit`, `countTrailingZeros`, `countOneBits`), reusable `var<workgroup>` reductions & async readback | [NcaFft.purs](demo/nca-fft/src/NcaFft.purs) → [nca-step-f16.wgsl](demo/nca-fft/dist/nca-step-f16.wgsl) |
| **18** | [**Morphing Polyhedra Wireframe**](https://0x000000000000000000001.github.io/purwgsl/polyhedra/) | First-class `Mat2` (`mat2x2<f32>`, `rot2`, `mulVec2Mat2`, `det2`, §14.4 host layout), PBO `Let`-hoisted lambda & `Let`-wrapped HOF unwrapping, 1-for-1 Shadertoy McsXz8 `@fragment` port | [Polyhedra.purs](demo/polyhedra/src/Polyhedra.purs) → [polyhedra.wgsl](demo/polyhedra/dist/polyhedra.wgsl) |
| **19** | [**Motion Design Studio**](https://0x000000000000000000001.github.io/purwgsl/motion-studio/) | Mixed-stage single-module compilation (`@compute` + instanced `@vertex`/`@fragment` + multi-pass `@fragment` sharing ADTs & `STAGES`), nested multi-payload Sum ADTs in storage arrays, multi-`Sampler` (`smp_0`/`smp_1`), `Purwgsl.Curves` (CSS cubic-bezier, springs, 2D SDFs & MSDF) | [MotionStudio.purs](demo/motion-studio/src/MotionStudio.purs) → [motion-studio.wgsl](demo/motion-studio/dist/motion-studio.wgsl) |

<sub>Planned upcoming tiles & compiler milestones: [todo.md](todo.md)</sub>

## Guides

| I want to… | Read |
| --- | --- |
| Try the live WebGPU demos and inspect generated WGSL | [Live mosaic](https://0x000000000000000000001.github.io/purwgsl/) · [Live demos table](#live-demos) |
| Use GPU buffers, atomics, shared workgroup memory, overrides, HOFs, f16 & arrays | [Buffer](lib/src/Purwgsl/Buffer.purs) · [Atomic](lib/src/Purwgsl/Atomic.purs) · [Workgroup](lib/src/Purwgsl/Workgroup.purs) · [Override](lib/src/Purwgsl/Override.purs) · [Hof](lib/src/Purwgsl/Hof.purs) · [Half](lib/src/Purwgsl/Half.purs) · [UInt](lib/src/Purwgsl/UInt.purs) · [FixedArray](lib/src/Purwgsl/FixedArray.purs) |
| Use textures, curves, PRNG, vectors, matrices & math builtins | [Texture](lib/src/Purwgsl/Texture.purs) · [Curves](lib/src/Purwgsl/Curves.purs) · [Random](lib/src/Purwgsl/Random.purs) · [Vec](lib/src/Purwgsl/Vec.purs) · [Mat](lib/src/Purwgsl/Mat.purs) · [Math](lib/src/Purwgsl/Math.purs) |
| Look up CLI flags (`--kernel`, `--vertex`, `--fragment`, …) | Run `purwgsl --help` |
| See upcoming mosaic demos & compiler roadmap | [todo.md](todo.md) |

## Editor and LSP

`purwgsl` does not replace your editor's LSP. Keep using [`purescript-language-server`](https://github.com/nwolverson/purescript-language-server) (`purs ide`) or `purescript-analyzer` (`iris`) in VS Code, Cursor, Neovim, Emacs, Helix, or Zed.

- **Projects without `.js` FFI files:** set `"purescript.codegenTargets": ["corefn"]` in your editor's LSP settings (for example `.vscode/settings.json`). This stops `purs ide` from requiring `.js` FFI modules; `purwgsl` ignores upstream non-TAST `corefn.json` files automatically so both tools coexist cleanly in `output/` (or pass `--output <dir>` to isolate generated files and caches).
- **Build from your editor:** wire `purwgsl` directly as your LSP build command (`purwgsl` emits `purs`-compatible `--json-errors` diagnostics):

```json
{
  "purescript.codegenTargets": ["corefn"],
  "purescript.buildCommand": "purwgsl --json-errors --main Particles --kernel stepParticle --out-dir dist"
}
```

## Development

```bash
bash tools/build-native.sh        # Rebuild the native binary (mu + PBO + purwgsl via gopurs)
npm ci && npm run build           # Or build the JS host (bin/purwgsl.js)
npm run verify:build && npm test  # Optional wgpu/naga GPU verifier + test suite
```

Contributions are very welcome (**AI-assisted contributions accepted**).

## Credits and license

Built on [mu](https://github.com/0x000000000000000000001/mu) and [Arista's purescript-backend-optimizer](https://github.com/aristanetworks/purescript-backend-optimizer), compiled natively with [gopurs](https://github.com/0x000000000000000000001/gopurs), inspired by [purescript-native](https://github.com/andyarvanitis/purescript-native).

[MIT license](LICENSE)
