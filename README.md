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
> **Experimental.** Currently compiles pure, allocation-free PureScript (records, tagged & polymorphic ADTs, monomorphized typeclasses, vectors, math, tail-recursive loops) to WGSL `@compute` and `@vertex`/`@fragment` shaders. Host I/O (`Effect`) stays on the CPU; `String`, `Char`, `ST`, runtime closures, and recursive ADTs are not supported yet.

`purwgsl` is an **autonomous native binary** embedding the [mu](https://github.com/0x000000000000000000001/mu) micro-compiler,
[`purescript-backend-optimizer`](https://github.com/aristanetworks/purescript-backend-optimizer), and WGSL codegen.
It compiles records, zero-cost erased `newtype`s, tagged & polymorphic ADTs (e.g. `Maybe`, lowered to native WGSL `switch`), monomorphized typeclasses, read-only & multiple heterogeneous storage buffers ([`Purwgsl.Buffer`](lib/src/Purwgsl/Buffer.purs)), WGSL atomic storage buffers & operations ([`Purwgsl.Atomic`](lib/src/Purwgsl/Atomic.purs)), cooperative shared workgroup memory & barriers ([`Purwgsl.Workgroup`](lib/src/Purwgsl/Workgroup.purs)), compile-time fixed-size arrays ([`Purwgsl.FixedArray`](lib/src/Purwgsl/FixedArray.purs)), 2D/3D textures, storage textures & samplers ([`Purwgsl.Texture`](lib/src/Purwgsl/Texture.purs)), deterministic bitwise PRNG ([`Purwgsl.Random`](lib/src/Purwgsl/Random.purs)), vectors ([`Purwgsl.Vec`](lib/src/Purwgsl/Vec.purs)), matrices ([`Purwgsl.Mat`](lib/src/Purwgsl/Mat.purs)), math builtins ([`Purwgsl.Math`](lib/src/Purwgsl/Math.purs)), and tail-recursive loops into flat WGSL 1D/2D/3D compute or instanced dual-stage graphics shaders plus a W3C WGSL §14.4 aligned `*.layout.js` host buffer, `BINDINGS` & `VERTEX_LAYOUT` bridge.

## Live Demos

The [live showcase mosaic](https://0x000000000000000000001.github.io/purwgsl/) grows alongside the compiler: **each tile demonstrates and extends a distinct capability of `purwgsl`**, with a live CPU (JS) ↔ GPU (WGSL) toggle, numerical parity verification, and a side-by-side PureScript ↔ WGSL inspector.

| # | Demo | Compiler capabilities unlocked | Source |
| --- | --- | --- | --- |
| **01** | [**250k Particles**](https://0x000000000000000000001.github.io/purwgsl/particles/) | 1D `@compute` (`Params -> Item -> Item`), Records, Sum ADTs (`Force`), `Vec2`, §14.4 host layout bridge | [Particles.purs](demo/particles/src/Particles.purs) → [particles.wgsl](demo/particles/dist/particles.wgsl) |
| **02** | [**3D Raymarching SDF**](https://0x000000000000000000001.github.io/purwgsl/raymarching/) | Graphics `@vertex` + `@fragment` (`--fragment`, zero hand-written WGSL), tail-recursive `loop`s, `Vec3`/`Vec4`, polymorphic `Maybe Hit`, monomorphized `class Sdf` | [Raymarching.purs](demo/raymarching/src/Raymarching.purs) → [raymarching.wgsl](demo/raymarching/dist/raymarching.wgsl) |
| **03** | [**Boids Flocking (O(N²))**](https://0x000000000000000000001.github.io/purwgsl/boids/) | Inter-thread `var<storage, read>` (`Params -> Array Item -> Int -> Item`), zero-copy ping-pong (`buf_in` → `buf_out`), portable storage-buffer specialization across helpers, `Purwgsl.Buffer` | [Boids.purs](demo/boids/src/Boids.purs) → [boids.wgsl](demo/boids/dist/boids.wgsl) |
| **04** | [**Reaction-Diffusion 2D**](https://0x000000000000000000001.github.io/purwgsl/reaction-diffusion/) | 2D compute `@workgroup_size(8, 8)` (`--workgroup-size 8,8`), `Vec2i`/`Vec2u` integer vectors, `u_grid` 2D bounds uniform, 9-point toroidal stencil, multi-substeps | [ReactionDiffusion.purs](demo/reaction-diffusion/src/ReactionDiffusion.purs) → [reactiondiffusion.wgsl](demo/reaction-diffusion/dist/reactiondiffusion.wgsl) |
| **05** | [**3D Ocean (Gerstner Waves)**](https://0x000000000000000000001.github.io/purwgsl/ocean/) | Dual-stage `@vertex` + `@fragment` (`--vertex` + `--fragment`), auto `@location`/`@builtin(position)` varyings, native `Mat3`/`Mat4`, auto `VERTEX_LAYOUT` & `packVertexInput`, depth buffer, `Weather` ADT | [Ocean.purs](demo/ocean/src/Ocean.purs) → [ocean.wgsl](demo/ocean/dist/ocean.wgsl) |
| **06** | [**3D Formula 1 Grand Prix**](https://0x000000000000000000001.github.io/purwgsl/formula1/) | Instanced `@vertex` (`@builtin(instance_index)` + `Array Instance`), zero-copy `@compute` → `@vertex` storage buffer sharing (`Racer`), guaranteed zero-cost `newtype` erasure, `Texture2D` CC0 PBR circuit atlas, 6,800-tri sculpted 2026 F1 cars + 96 instanced CC0 trees & 44 tire walls, 5 shaders from 1 module | [Formula1.purs](demo/formula1/src/Formula1.purs) → [f1-cars.wgsl](demo/formula1/dist/f1-cars.wgsl) |
| **07** | [**3D Cloud Flight Simulator**](https://0x000000000000000000001.github.io/purwgsl/cloud-flight/) | 3D `@compute @workgroup_size(4, 4, 4)` (`--workgroup-size 4,4,4`), `Texture2D`/`Texture3D`/`Sampler` (`textureSampleLevel`), `Vec3i`/`Vec3u`, `pack4x8unorm`, zero-copy 3D volume texture upload, volumetric cloud raymarching + playable 6-DOF jet squadron | [CloudFlight.purs](demo/cloud-flight/src/CloudFlight.purs) → [cloud-sky.wgsl](demo/cloud-flight/dist/cloud-sky.wgsl) |
| **08** | [**Sky Sanctuary (Tribute to a Grandmother)**](https://0x000000000000000000001.github.io/purwgsl/sky-sanctuary/) | Peaceful floating garden tribute in loving memory of a grandmother: native Sum ADT `switch (x.tag)` lowering, bitwise `Purwgsl.Random` PCG32 PRNG (`imul`, `bitcast<f32>`/`bitcast<i32>`, bit-exact CPU ≡ GPU), `Texture2D` + `Sampler` in dual-stage `--vertex` + `--fragment` shaders, 5-shader CC0 photogrammetry island above volumetric `Texture3D` clouds with 2,048 zero-copy ascending petals, golden lights & white doves + generative piano & birdsong audio | [SkySanctuary.purs](demo/sky-sanctuary/src/SkySanctuary.purs) → [sanctuary-island.wgsl](demo/sky-sanctuary/dist/sanctuary-island.wgsl) |
| **09** | [**Super PureScript Kingdom**](https://0x000000000000000000001.github.io/purwgsl/super-world/) | Playable Nintendo Switch-style 2.5D platformer: multi-`Texture2D` bindings (`tex_0` CC0 PBR atlas + `tex_1` real-time 16-bit shadow map + `smp_0`) in static & instanced dual-stage `--vertex` + `--fragment` shaders, 2-pass 5-tap PCF soft shadows, 7 shaders from 1 PureScript module, GPU-articulated character limbs, `@compute` PCG32 coin/brick/firework bursts + Web Audio music & SFX | [SuperWorld.purs](demo/super-world/src/SuperWorld.purs) → [sw-actor.wgsl](demo/super-world/dist/sw-actor.wgsl) |
| **10** | [**Live Image / Webcam Filter Lab**](https://0x000000000000000000001.github.io/purwgsl/filter-lab/) | 2D `@compute` storage-texture pipelines (`StorageTexture2D` -> `texture_storage_2d<rgba8unorm, write>`, `load2D` -> `textureLoad`, `textureStore`), compile-time fixed-size arrays (`Purwgsl.FixedArray`: `FixedArray "9"/"16"/"25"/"8"` -> `array<T, N>` with WGSL-safe `var` indexing), multi-`Texture2D` fullscreen split comparator, 7 `FilterMode` ADTs (`Sobel | GaussianBlur | ChromaticAberration | Dither | CRT | Emboss | OilPaint`), live webcam & drag-and-drop image support | [FilterLab.purs](demo/filter-lab/src/FilterLab.purs) → [filter-compute.wgsl](demo/filter-lab/dist/filter-compute.wgsl) |
| **11** | [**GPU Bitonic Sort & Parallel Prefix Scan**](https://0x000000000000000000001.github.io/purwgsl/bitonic-scan/) | Cooperative shared workgroup memory (`var<workgroup> wg_shared: array<T, W>`), uniform-control-flow `workgroupBarrier()` synchronization (`--workgroup-kernel load,step,store`), all 5 WGSL topology builtins (`local_invocation_id`, `local_invocation_index`, `workgroup_id`, `num_workgroups`, `global_invocation_id`), exact CPU JS workgroup interpreter (`Purwgsl.Workgroup.runWorkgroup`), hybrid local+global Bitonic Sort (`Ascending | Descending | WaveSplit`) & 3-level hierarchical Parallel Prefix Scan (`InclusiveSum | ExclusiveSum | PrefixMax`) up to 1,048,576 elements with zero-copy instanced GPU visualization | [BitonicScan.purs](demo/bitonic-scan/src/BitonicScan.purs) → [bitonic-local.wgsl](demo/bitonic-scan/dist/bitonic-local.wgsl) |
| **12** | [**Strange Attractors Density Heatmap**](https://0x000000000000000000001.github.io/purwgsl/attractors/) | WGSL atomics (`Purwgsl.Atomic`: `AtomicU32Buffer` / `AtomicI32Buffer` -> `array<atomic<u32/i32>>`, `atomicAdd`, `atomicMax`, `atomicMin`, `atomicStore`, `atomicLoad`, `atomicExchange`, `atomicCompareExchangeWeak`, tail-loop-preserving `doAtomic`), automatic multi-binding derivation (`@binding(0..k)` + `BINDINGS` metadata in `*.layout.js`) for arbitrary heterogeneous storage/atomic buffers in both `@compute` and `@fragment`, 3-pass pipeline (`clear` -> 4.2M pts/frame atomic `splat` -> 4-buffer logarithmic HDR `tonemap`) with 4 `AttractorKind` ADTs (`Clifford | PeterDeJong | Ikeda | Svensson`) | [Attractors.purs](demo/attractors/src/Attractors.purs) → [attractor-splat.wgsl](demo/attractors/dist/attractor-splat.wgsl) |

<sub>Planned upcoming tiles & compiler milestones: [todo.md](todo.md)</sub>

## Quick start

Build `purwgsl` from source (requires [`gopurs`](https://github.com/0x000000000000000000001/gopurs) and Go for the native binary, or Node.js for the JS host):

```bash
git clone https://github.com/0x000000000000000000001/purwgsl.git && cd purwgsl
bash tools/build-native.sh   # Builds bin/purwgsl-native (add bin/ to your PATH)
```

Compile a PureScript compute kernel or fullscreen fragment shader to `.wgsl` + `.layout.js` in an existing [Spago](https://github.com/purescript/spago) project:

```bash
# 1D in-place @compute kernel (Params -> Item -> Item)
purwgsl --main Particles --kernel stepParticle --out-dir dist

# Ping-pong inter-thread @compute kernel (Params -> Array Item -> Int -> Item)
purwgsl --main Boids --kernel stepBoid --item-name Boid --out-dir dist

# 2D grid stencil @compute kernel (Params -> Array Cell -> Vec2i -> Vec2i -> Cell)
purwgsl --main ReactionDiffusion --kernel stepCell --item-name Cell --workgroup-size 8,8 --out-dir dist

# Fullscreen @vertex + @fragment shader (Params -> Vec2 -> Vec4)
purwgsl --main Raymarching --fragment shadePixel --out-dir dist

# Dual-stage 3D mesh @vertex + @fragment pipeline (Vertex -> Varyings -> Vec4 + Mat4)
purwgsl --main Ocean --vertex displaceVertex --fragment shadeOcean --out-dir dist

# Instanced zero-copy @compute -> @vertex pipeline (Array Racer -> Int -> CarVertex -> CarVaryings)
purwgsl --main Formula1 --vertex vsCar --fragment fsCar --instance-name Racer --out-dir dist

# 3D generative @compute kernel (Vec3i -> Vec3i -> Int) + Texture3D volumetric @fragment shader
purwgsl --main CloudFlight --kernel bakeCloudVoxel --workgroup-size 4,4,4 --out-dir dist
purwgsl --main CloudFlight --fragment shadeClouds --params-name CloudParams --out-dir dist

# Cooperative var<workgroup> + workgroupBarrier() kernel (Bitonic Sort & Parallel Prefix Scan)
purwgsl --main BitonicScan --workgroup-kernel loadBitonic,stepBitonic,storeBitonic --workgroup-size 256 --params-name SortParams --item-name SortItem --out-dir dist
purwgsl --main BitonicScan --workgroup-kernel loadScan,stepScan,storeScan --workgroup-size 256 --workgroup-rounds 8 --params-name ScanParams --out-dir dist

# Multi-storage atomic scatter @compute + multi-storage @fragment (Strange Attractors)
purwgsl --main Attractors --kernel splatAttractor --workgroup-size 256 --params-name SplatParams --item-name Seed --out-dir dist
purwgsl --main Attractors --fragment tonemapAttractor --params-name TonemapParams --out-dir dist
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
<summary>Other build options or Node.js host</summary>

```bash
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
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/bench-runtime-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="docs/assets/bench-runtime-light.svg">
  <img alt="Runtime comparison: purwgsl WGSL (Metal) vs purs JS (Node) (lower is better)" src="docs/assets/bench-runtime-light.svg">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/bench-runtime-ratio-js-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="docs/assets/bench-runtime-ratio-js-light.svg">
  <img alt="Runtime comparison ratio vs purs JS: purwgsl WGSL (Metal) vs purs JS (Node) (lower is better)" src="docs/assets/bench-runtime-ratio-js-light.svg">
</picture>

<sub>Source benchmark: [Particles](demo/particles/src/Particles.purs) (100k particles × 10 steps, max CPU/GPU delta `1.2e-7`)<br>Related demos: [Live showcase mosaic](https://0x000000000000000000001.github.io/purwgsl/)</sub>

## Guides

| I want to… | Read |
| --- | --- |
| Try the live WebGPU demos mosaic | [Live mosaic](https://0x000000000000000000001.github.io/purwgsl/) · [Particles](demo/particles/src/Particles.purs) · [3D Raymarching](demo/raymarching/src/Raymarching.purs) · [Boids](demo/boids/src/Boids.purs) · [Reaction-Diffusion](demo/reaction-diffusion/src/ReactionDiffusion.purs) · [3D Ocean](demo/ocean/src/Ocean.purs) · [3D Formula 1](demo/formula1/src/Formula1.purs) · [3D Cloud Flight](demo/cloud-flight/src/CloudFlight.purs) · [Sky Sanctuary](demo/sky-sanctuary/src/SkySanctuary.purs) |
| See upcoming mosaic demos & compiler roadmap | [todo.md](todo.md) |
| Use GPU buffers, textures, PRNG, vectors, matrices & math builtins | [Purwgsl.Buffer](lib/src/Purwgsl/Buffer.purs) · [Purwgsl.Texture](lib/src/Purwgsl/Texture.purs) · [Purwgsl.Random](lib/src/Purwgsl/Random.purs) · [Purwgsl.Vec](lib/src/Purwgsl/Vec.purs) · [Purwgsl.Mat](lib/src/Purwgsl/Mat.purs) · [Purwgsl.Math](lib/src/Purwgsl/Math.purs) |
| Inspect generated WGSL & JS buffer bridge | [particles.wgsl](demo/particles/dist/particles.wgsl) · [raymarching.wgsl](demo/raymarching/dist/raymarching.wgsl) · [boids.wgsl](demo/boids/dist/boids.wgsl) · [reactiondiffusion.wgsl](demo/reaction-diffusion/dist/reactiondiffusion.wgsl) · [ocean.wgsl](demo/ocean/dist/ocean.wgsl) · [f1-cars.wgsl](demo/formula1/dist/f1-cars.wgsl) · [cloud-sky.wgsl](demo/cloud-flight/dist/cloud-sky.wgsl) · [sanctuary-spirits.wgsl](demo/sky-sanctuary/dist/sanctuary-spirits.wgsl) |
| Look up CLI flags (`--kernel`, `--vertex`, `--fragment`, `--instance-name`, …) | Run `purwgsl --help` |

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
