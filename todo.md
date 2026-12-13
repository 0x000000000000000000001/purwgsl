# `purwgsl`: Demo Mosaic & Compiler Roadmap

> **Guiding principle:** each tile in the [live showcase](https://0x000000000000000000001.github.io/purwgsl/) is an interactive **CPU (PureScript JS) vs GPU (WebGPU WGSL)** proof of concept designed to **unlock and prove a new general capability of the `purwgsl` compiler**.
>
> No demo-specific hacks: every new tile corresponds to a real, reusable pass or feature in the compiler, the `*.layout.js` host bridge, or the `Purwgsl.*` standard library, documented as we go in [README.md](README.md).

---

## Prerequisites: Showcase Mosaic & README Infrastructure

- [x] Turn `docs/index.html` into a **responsive mosaic** (card grid, dark WebGPU theme matching `Particles`):
  - Each card shows its number, title, live animated preview, short tagline, **compiler capability badges**, and direct launch link.
  - Existing links to `https://0x000000000000000000001.github.io/purwgsl/` land on the mosaic with `#01 Particles` as the first tile.
- [x] Organize each demo in its own subfolder: `demo/<slug>/` synced to `docs/<slug>/`, with a `← Demos` back button in each HUD.
- [x] Add a root `demo/build-all.mjs` script (`npm run demo:build`) that compiles all demos and syncs `docs/`.
- [x] Update `README.md` with a **Live Demos** section explaining the principle (*1 tile = 1 compiler capability*) and a summary table (`Demo · Compiler capabilities · Source`).

---

## Overview (19/25 completed)

| # | POC | Domain | `purwgsl` capabilities unlocked / proven | Status |
| --- | --- | --- | --- | --- |
| **01** | **Particles (250k)** | 2D Physics | 1D `@compute` (`Params -> Item -> Item`), Records, Sum ADTs, `Vec2`, §14.4 layout | ✅ Done |
| **02** | **3D Raymarching SDF** | 3D Rendering | `@vertex` + `@fragment` (0 hand-written WGSL), `loop`s, `Vec3`/`Vec4`, polymorphic `Maybe`, typeclasses | ✅ Done |
| **03** | **Boids Flocking (O(N²))** | Multi-Agent | `var<storage, read>` (`Array Item`), ping-pong, portable storage-buffer specialization across helpers | ✅ Done |
| **04** | **Reaction-Diffusion 2D** | PDE / Turing | 2D `@compute @workgroup_size(8, 8)`, `Vec2i`/`Vec2u`, `u_grid`, 9-point stencils, multi-substeps | ✅ Done |
| **05** | **Procedural 3D Ocean (Gerstner Waves)** | 3D Graphics | Dual-stage `@vertex` + `@fragment`, `@location` varyings, `Mat3`/`Mat4`, vertex buffer layouts, depth buffer | ✅ Done |
| **06** | **Playable 3D Formula 1 Racing** | 3D Game | GPU instancing (`instance_index`), zero-copy `@compute` -> `@vertex` AI grid, erased `newtype`s, playable 3D racing | ✅ Done |
| **07** | **Playable 3D Cloud Flight Simulator** | Volumetric / 3D Game | 3D `@compute @workgroup_size(4, 4, 4)`, `Texture2D`/`Texture3D`/`Sampler`, `Vec3i`/`Vec3u`, `pack4x8unorm`, volumetric clouds + 6-DOF flight | ✅ Done |
| **08** | **Sky Sanctuary (Garden Above the Clouds)** | 3D Art / Tribute | Native Sum ADT `switch (x.tag)` lowering, bitwise `Purwgsl.Random` PCG32 PRNG (`imul`, `bitcast<f32>`/`bitcast<i32>`), 5-shader volumetric sanctuary | ✅ Done |
| **09** | **Super PureScript Kingdom (2.5D Platformer)** | 2.5D Game | Multi-`Texture2D` bindings (`tex_0` + `tex_1` + `smp_0`) in static & instanced dual-stage shaders, 2-pass 16-bit 5-tap PCF soft shadow mapping, 7-shader Switch-style World 1-1 | ✅ Done |
| **10** | **Live Image / Webcam Filter Lab** | Image Processing | `texture_storage_2d`, `textureLoad`/`textureStore`, `FixedArray n a` (`array<T, N>`), multi-`Texture2D` split comparator | ✅ Done |
| **11** | **Bitonic Sort & Prefix Scan** | Parallel Algos | Shared `var<workgroup>` memory, `workgroupBarrier()`, topology builtins (`local_invocation_id`/`index`, `workgroup_id`, `num_workgroups`), `Purwgsl.Workgroup` CPU parity | ✅ Done |
| **12** | **Strange Attractors Heatmap** | Fractals / Data | Atomics (`Purwgsl.Atomic`: `atomic<u32/i32>`, `atomicAdd`/`Max`/`Min`/`Exchange`/`CAS`), multiple heterogeneous storage bindings (`@binding(0..k)` + `BINDINGS`), 3-pass HDR veil | ✅ Done |
| **13** | **Digit Recognizer (Mini-MLP)** | AI / ML | 2D `16x16` `var<workgroup>` Tiled MatMul, `override` specialization constants, `Purwgsl.UInt` (`u32`), `pack4x8snorm`/`unpack4x8unorm`, 98.0% MNIST 50 KB int8 MLP | ✅ Done |
| **14** | **3D Monte Carlo Path Tracer** | PBR Rendering | Static HOF defunctionalization/specialization (`Purwgsl.Hof`), floated `LetRec` loops, progressive multi-frame `vec4<f32>` HDR accumulation | ✅ Done |
| **15** | **Falling Sand (Noita-style)** | Cellular Automata | ADT compaction (payload-free enums lowered to bare `u32`), bit-packed 4-byte cell states, race-free 2x2 Margolus neighborhoods | ✅ Done |
| **16** | **2D Fluid Simulation (Navier-Stokes)** | Fluids / VFX | Multi-kernel single-module compilation (`--kernels`), unified bindings & shared structs/helpers, `ENTRYPOINTS` pass graph | ✅ Done |
| **17** | **Neural Cellular Automata & GPU Audio FFT** | Generative AI / DSP | `enable f16;` (`Purwgsl.Half` with `f32` fallback), static kernel fusion, bit-level FFT intrinsics (`reverseBits`/`ctz`/`flb`/`popcnt`), workgroup reductions & async readback | ✅ Done |
| **18** | **Morphing Polyhedra Wireframe (Shadertoy McsXz8)** | Shader Art / 3D Math | First-class `Mat2` (`mat2x2<f32>`, `rot2`, `mulMat2Vec2`, `mulVec2Mat2`, `det2`, §14.4 layout), PBO `Let`-hoisted lambda & `Let`-wrapped HOF unwrapping, 1-for-1 Shadertoy `@fragment` port | ✅ Done |
| **19** | **Motion Design Studio (Video Compositor)** | Motion Graphics / Video | Mixed-stage single-module compilation (`@compute` + `@vertex` + `@fragment` sharing ADTs), nested Sum ADTs in storage arrays, multi-`Sampler` bindings, `Purwgsl.Curves` (MSDF, Bezier SDFs, easing/springs) | ✅ Done |
| **20** | **BVH 3D Triangle-Mesh Ray Tracer** | PBR Ray Tracing | Mutable stack-allocated local arrays (`var stack: array<T, N>`, `ptr<function, ...>` / `Purwgsl.MutFixedArray`), iterative BVH traversal over real triangle meshes | ⬜ Planned |
| **21** | **1M-Blade Wind Meadow (GPU-Driven)** | GPU-Driven 3D | Indirect draw & dispatch (`drawIndirect` / `dispatchWorkgroupsIndirect`), atomic frustum culling + LOD compaction, `@builtin(vertex_index)` procedural geometry, multi-`@group(0..N)` | ⬜ Planned |
| **22** | **Deferred PBR Cyberpunk City (128+ Lights)** | Deferred Rendering | Multiple Render Targets (MRT `@location(0..N)` record outputs), screen-space derivatives (`dpdx`/`dpdy`/`fwidth`), `discard`, `@builtin(front_facing)`, `@builtin(frag_depth)` | ⬜ Planned |
| **23** | **Real-Time 3D Gaussian Splatting** | Neural Rendering | WGSL `enable subgroups;` (`Purwgsl.Subgroup`: `subgroupAdd`/`ExclusiveAdd`/`Shuffle`/`Ballot` + workgroup fallback), GPU Radix Sort, `pack2x16float`/`unpack2x16float` | ⬜ Planned |
| **24** | **Nano-Transformer / Mini-GPT on WebGPU** | Generative LLM | Packed int8 dot products (`dot4I8Packed`/`dot4U8Packed`), `unpack2x16float` weights, fused `RMSNorm`/`RoPE`/`Causal Softmax` workgroup kernels, persistent KV-cache | ⬜ Planned |
| **25** | **3D MLS-MPM Fluid, Jelly & Snow + IBL** | 3D Continuum Physics | `StorageTexture3D` (`texture_storage_3d`), `TextureCube` / `Texture2DArray` / `TextureDepth2D` + `sampler_comparison` (`textureSampleCompare`), CAS `atomicAddF32` P2G/G2P scatter | ⬜ Planned |

---

## Detailed Plan by Tier

### Tier 1: Graphics & Compute Foundations

#### [x] #01 · Particles (250k)
- **Live:** [`docs/particles/`](https://0x000000000000000000001.github.io/purwgsl/particles/) (`demo/particles/`).
- **Capabilities proven:**
  - Embarrassingly parallel 1D compute (`Params -> Particle -> Particle`, `var<storage, read_write>`).
  - Nested records, Sum ADT (`Force`), `Vec2`, math builtins (`Purwgsl.Math`), and W3C WGSL §14.4 aligned `*.layout.js` host bridge.

#### [x] #02 · 3D Raymarching SDF
- **Live:** [`docs/raymarching/`](https://0x000000000000000000001.github.io/purwgsl/raymarching/) (`demo/raymarching/`).
- **New `purwgsl` capabilities:**
  - **Fragment shader mode** (`--fragment <fn>`, e.g. `Params -> Vec2 -> Vec4`): automatically emits a branchless fullscreen triangle `@vertex` + `@fragment` pipeline with zero hand-written WGSL.
  - Real-world showcase of **tail-recursive loops** (`LetRec` -> `loop { ... continue; }`), **`Vec3` / `Vec4`**, **polymorphic ADTs** (`Data.Maybe.Maybe Hit`), and **PBO typeclass monomorphization** (`class Sdf a`).
  - Expanded `Purwgsl.Vec` / `Purwgsl.Math` builtins (`reflect3`, `pow3`, `abs3`, `clamp3`, `sign`, `step`, `saturate`, `modF`).
- **Demo highlights:** 4 morphing 3D SDF scenes, 4 material/lighting `Look` ADTs, soft shadows, ambient occlusion, 1-bounce Fresnel reflections, orbit camera, and live CPU `ImageData` vs GPU `@fragment` toggle.

#### [x] #03 · Boids Flocking (O(N²))
- **Live:** [`docs/boids/`](https://0x000000000000000000001.github.io/purwgsl/boids/) (`demo/boids/`).
- **Why:** breaks the single-item map boundary and unlocks inter-thread GPU algorithms.
- **New `purwgsl` capabilities:**
  - **Read-only storage buffer parameters (`var<storage, read>`)**: `stepBoid :: Params -> Array Boid -> Int -> Boid` (and `Array In -> Int -> Out`).
  - **Native double-buffered ping-pong** (`buf_in` read-only -> `buf_out` read-write) with `pingPong` / `inItemStruct` metadata in `*.layout.js`.
  - **Portable WGSL 1.0 storage-buffer specialization** of `Array T` parameters to module-scope bindings (`buf_in`) across helper function chains, plus `Purwgsl.Buffer` (`length`, `index`).
- **Demo highlights:** 4,096 to 8,192 multi-species boids (16.8M+ pairwise interactions per frame) steered by interactive `Cue` ADTs (`Predator | Beacon | VortexCue | FreeFlock`).

#### [x] #04 · Reaction-Diffusion 2D (Gray-Scott)
- **Live:** [`docs/reaction-diffusion/`](https://0x000000000000000000001.github.io/purwgsl/reaction-diffusion/) (`demo/reaction-diffusion/`).
- **Why:** introduces 2D grid/image compute and neighborhood stencils (foundation for PDEs, fluids, and convolutions).
- **New `purwgsl` capabilities:**
  - **2D compute workgroups** (`--workgroup-size 8,8`, `gid.xy`, `u_grid: vec4<u32>` 2D bounds guard, `packGridDims` in `*.layout.js`).
  - **Integer vectors** (`Vec2i` -> `vec2<i32>`, `Vec2u` -> `vec2<u32>`) with toroidal coordinate wrapping.
  - **Multi-substep ping-pong execution** (e.g. 12 GPU substeps per rendered frame = 3.1M 9-point stencils/frame).
- **Demo highlights:** organic Turing patterns on a 512×512 grid with interactive `SeedBrush`/`EraseBrush` painting, embossed 3D relief shading, and 4 `Regime` ADTs (`Coral | Mitosis | Fingerprint | Solitons`).

---

### Tier 2: Full 3D Graphics Pipeline, Game Engine & GPU Memory

#### [x] #05 · Procedural 3D Ocean (Gerstner Waves)
- **Live:** [`docs/ocean/`](https://0x000000000000000000001.github.io/purwgsl/ocean/) (`demo/ocean/`).
- **New `purwgsl` capabilities:**
  - **Dual-stage graphics pipeline (`@vertex` + `@fragment`)** compiled from a single PureScript module (`--vertex` + `--fragment`): fields of the `Varyings` record returned by the vertex shader automatically become `@builtin(position)` and `@location(0..N)` outputs/inputs (with automatic `@interpolate(flat)` for integer varyings).
  - **Native matrices** (`Purwgsl.Mat`: `Mat3` -> `mat3x3<f32>`, `Mat4` -> `mat4x4<f32>`, matrix-vector and matrix-matrix products, transpose, column-major §14.4 layout).
  - Automatic `VERTEX_LAYOUT` (`GPUVertexBufferLayout`) and `packVertexInput` generation in `*.layout.js` from the PureScript `Vertex` record.
- **Demo highlights:** animated 3D ocean mesh (multi-wave Gerstner displacement, analytical normals, crest foam, Fresnel sky reflections, subsurface scattering, 4 `Weather` ADTs: `CalmBay | StormSwell | SunsetGlass | ArcticNight`) with 3D orbit camera and live CPU vertex displacement vs GPU `@vertex` toggle.

#### [x] #06 · Playable 3D Formula 1 Racing (Instanced Grand Prix)
- **Live:** [`docs/formula1/`](https://0x000000000000000000001.github.io/purwgsl/formula1/) (`demo/formula1/`).
- **Why:** brings together a complete playable 3D game engine compiled from PureScript to WebGPU, uniting graphics shaders, GPU instancing, and zero-copy compute simulation.
- **New `purwgsl` capabilities:**
  - **GPU instancing (`@builtin(instance_index)`)** in `@vertex` shaders so hundreds of AI race cars, trackside pylons, and grandstands render in a single draw call.
  - **Zero-copy `@compute` -> `@vertex` interop**: the exact same PureScript `Racer` record updated by the `@compute` AI/physics kernel is read directly by `@vertex` without CPU round-trips.
  - Guaranteed **zero-cost `newtype`** erasure in WGSL.
- **Demo highlights:** playable 6,800-tri sculpted 2026 Formula 1 cars (woven 2x2 twill carbon wings, rounded Pirelli compound tires, 10-spoke alloy rims, glowing hot brake discs, double-wishbone suspension, Titanium Halo, mirror helmet visor & animated DRS) racing on a CC0 Poly Haven PBR textured circuit (`asphalt_track`, `gravel_stones`, `leafy_grass`, `corrugated_iron`, `old_tyre` tire stacks, 96 instanced `island_tree_02` trees, FIA start lights bridge, pit garages, race control tower & 14 covered grandstands), Chase / T-Cam / TV Heli cameras, keyboard & touch controls, and up to 256 GPU-simulated rivals with live CPU vs GPU toggle.

#### [x] #07 · Playable 3D Cloud Flight Simulator (Volumetric Clouds)
- **Live:** [`docs/cloud-flight/`](https://0x000000000000000000001.github.io/purwgsl/cloud-flight/) (`demo/cloud-flight/`).
- **Why:** unlocks 3D compute workgroups and hardware-filtered 2D/3D texture sampling (`texture_2d<f32>`, `texture_3d<f32>`, `sampler`) with an exact CPU JS trilinear fallback, showcased in a playable 6-DOF flight simulator.
- **New `purwgsl` capabilities:**
  - **3D compute workgroups** (`--workgroup-size 4,4,4`, `gid.xyz`, `u_grid: vec4<u32>` 3D bounds guard, generative `Vec3i -> Vec3i -> Out` & 3D ping-pong compute modes).
  - **Hardware textures & samplers (`Purwgsl.Texture`)**: `Texture2D`, `Texture3D`, `Sampler` (`LinearRepeat | LinearClamp`), `sample2D`, `sample3D` (`textureSampleLevel`), `dimensions2D`, `dimensions3D`, with `Handle` address space bindings and `textureBinding`/`textureDimension`/`samplerBinding` metadata in `*.layout.js`.
  - **3D integer vectors & RGBA8 packing**: `Vec3i` (`vec3<i32>`), `Vec3u` (`vec3<u32>`), and `pack4x8unorm` (`bitcast<i32>(pack4x8unorm(v))`) enabling zero-copy `copyBufferToTexture` from `@compute` straight into a `64x64x64` `rgba8unorm` 3D texture.
- **Demo highlights:** fly a supersonic twin-tail jet + 4 wingmen with full 6-DOF flight controls (zero gimbal lock) through backlit Perlin-Worley cumulus clouds with silver linings, 4 `SkyMood` ADTs (`AzureCumulus | GoldenAlps | CrimsonSunset | StormFront`), fighter avionics HUD, foreground cloud mist wrapping around the wings, and live CPU ≡ GPU parity verification.

#### [x] #08 · Sky Sanctuary (Tribute to a Grandmother)
- **Live:** [`docs/sky-sanctuary/`](https://0x000000000000000000001.github.io/purwgsl/sky-sanctuary/) (`demo/sky-sanctuary/`).
- **New `purwgsl` capabilities:**
  - **Native Sum ADT `switch (x.tag)` lowering** (`SSwitch` AST node & printer): multi-arm ADT matches outside loops emit idiomatic WGSL `switch` statements with `case 0u: ... default: ...` across all demos.
  - **Deterministic bitwise PRNG (`Purwgsl.Random`)**: `imul` (32-bit wrapping `Math.imul` on JS / `i32 * i32` on WGSL), `bitcastF32` / `bitcastI32` (`bitcast<f32>` / `bitcast<i32>`), explicit `bitcast<u32>` logical right shifts (`Data.Int.Bits.zshr`), and `pcgHash` / `hash2i` / `hash3i` / `rand01` / `randRange` / `randVec3` with bit-exact CPU JS ≡ GPU WGSL parity.
  - **`Texture2D` / `Texture3D` + `Sampler` in dual-stage `--vertex` + `--fragment` graphics shaders**: fragment entrypoints (`Params -> Texture2D -> Sampler -> Varyings -> Vec4`) bind hardware `texture_2d<f32>` / `sampler` handles and emit `textureBinding` / `textureDimension` / `samplerBinding` in `*.layout.js`.
- **Demo highlights:** peaceful floating garden tribute created in loving memory of a grandmother, featuring CC0 Poly Haven photogrammetry 3D models (`island_tree_02` gnarled coastal tree with 4,860 individual 3D botanical leaves, `rock_moss_set_01` boulders, `painted_wooden_bench`, `wooden_lantern_01` with warm candlelight pool, and `leafy_grass` 1024x1024 PBR albedo atlas) suspended above a sunlit sea of volumetric `Texture3D` clouds, 4 `SanctuaryMood` ADTs (`AzureMorning | GoldenGrace | RoseBlossom | StarlitHeaven`), 2,048 zero-copy `@compute` -> `@vertex` ascending sakura petals, golden light motes, and sculpted flapping white doves, peaceful generative felt-piano + birdsong Web Audio soundscape (`M`), 1-click Zen mode (`H`), and optional `?for=Name` dedication whisper.

#### [x] #09 · Super PureScript Kingdom (2.5D Switch-Style Platformer)
- **Live:** [`docs/super-world/`](https://0x000000000000000000001.github.io/purwgsl/super-world/) (`demo/super-world/`).
- **New `purwgsl` capabilities:**
  - **Multi-`Texture2D` / `Texture3D` bindings (`tex_0`, `tex_1`, ..., `smp_0`) in static and instanced dual-stage `--vertex` + `--fragment` shaders**: fragment entrypoints (`Params -> Texture2D -> Texture2D -> Sampler -> Varyings -> Vec4`) trace each texture parameter through helper calls to its exact binding (`tex_0` PBR albedo atlas, `tex_1` real-time shadow map) and emit `textureBindings` / `textureDimensions` arrays in `*.layout.js`.
  - **2-pass real-time 16-bit RG 5-tap PCF soft shadow mapping** with shared articulated vertex deformation between shadow pass (`vsActorShadow`) and main PBR pass (`vsActor`).
- **Demo highlights:** full playable World 1-1 2.5D platformer with sculpted articulated plumber hero, expressive grumpy Goombas, bouncy `?` blocks, Super Mushroom power-up, brick shattering, gleaming spinning coins, glossy emerald warp pipes, gliding honey-oak platforms over a shimmering animated brook, 12 CC0 Poly Haven `island_tree_02` trees, fairytale Kingdom Castle & flagpole fireworks finale, 3 `WorldTheme` ADTs (`SunnyMeadow | SunsetHills | StarlightNight`), Auto-Play Demo AI, joyful Web Audio music/SFX, and live CPU ≡ GPU PCG32 parity verification.

#### [x] #10 · Live Image / Webcam Filter Lab
- **Live:** [`docs/filter-lab/`](https://0x000000000000000000001.github.io/purwgsl/filter-lab/) (`demo/filter-lab/`).
- **New `purwgsl` capabilities:**
  - **Storage textures (`StorageTexture2D` -> `texture_storage_2d<rgba8unorm, write>`)** + `load2D` (`textureLoad` with clamped bounds) + `textureStore` in 2D `@compute` shaders (`mode: "storage-image-2d"`).
  - **Fixed-size arrays (`Purwgsl.FixedArray`: `FixedArray (n :: Symbol) a` -> `array<T, N>`)** supporting stack/register literals, function parameters copied once to `var` for WGSL-safe dynamic indexing, and compile-time length constants (`FixedArray9`, `FixedArray16`, `FixedArray25`, `FixedArray8 Vec3`).
  - **Multi-`Texture2D` fullscreen `--fragment` shaders** (`tex_0` + `tex_1` + `smp_0`) for interactive split-screen comparison.
- **Demo highlights:** 7 real-time `FilterMode` ADTs (`Sobel | GaussianBlur | ChromaticAberration | Dither | CRT | Emboss | OilPaint`) on a live animated synth studio scene, 3D sample render, live webcam (`getUserMedia`), or drag-and-drop photos, with draggable before/after divider, zoom wheel, CPU JS `ImageData` fallback, and live `Verify CPU ≡ GPU` parity checker.

#### [x] #11 · GPU Bitonic Sort & Parallel Prefix Sum (Scan)
- **Live:** [`docs/bitonic-scan/`](https://0x000000000000000000001.github.io/purwgsl/bitonic-scan/) (`demo/bitonic-scan/`).
- **New `purwgsl` capabilities:**
  - **Workgroup shared memory (`var<workgroup> wg_shared: array<T, W>`)** and **`workgroupBarrier()`** synchronization compiled via `--workgroup-kernel load,step,store` (with optional `--workgroup-rounds <N>` or runtime uniform `params.rounds`) inside strict uniform control flow.
  - **All 5 WGSL workgroup topology builtins** (`global_invocation_id`, `local_invocation_id`, `local_invocation_index`, `workgroup_id`, `num_workgroups`) exposed via `Purwgsl.Workgroup.WorkgroupInfo`.
  - **Exact CPU JS workgroup simulator (`Purwgsl.Workgroup.runWorkgroup`)** executing workgroup-by-workgroup with barrier snapshots for bit-exact CPU ≡ GPU parity and live engine switching.
- **Demo highlights:** 6 PureScript WGSL shaders powering a live animated & turbo hybrid Bitonic Sort (`Ascending | Descending | WaveSplit`, Rainbow Spectrum Bars + 64x64 2D Color Tapestry) and 3-level hierarchical Parallel Prefix Scan (`InclusiveSum | ExclusiveSum | PrefixMax`) scaling from 1K up to 1,048,576 elements with zero-copy instanced GPU visualization and live `Verify CPU = GPU` parity testing.

---

### Tier 3: Atomics, PureScript Expressiveness & Multi-Pass Architectures

#### [x] #12 · Strange Attractors Density Heatmap
- **Live:** [`docs/attractors/`](https://0x000000000000000000001.github.io/purwgsl/attractors/) (`demo/attractors/`).
- **New `purwgsl` capabilities:**
  - **WGSL atomics (`Purwgsl.Atomic`)**: `AtomicU32Buffer` (`array<atomic<u32>>`), `AtomicI32Buffer` (`array<atomic<i32>>`), `load`/`store`, `add`/`sub`/`max`/`min`/`and`/`or`/`xor`/`exchange`, `casOld`/`casExchanged` (`atomicCompareExchangeWeak`), and strict tail-loop-preserving `doAtomic` sequencing (protected from PBO dead-code elimination).
  - **Multiple heterogeneous storage bindings**: automatic sequential `@binding(0..k)` derivation from PureScript function parameters for arbitrary combinations of `AtomicU32Buffer`, `AtomicI32Buffer`, and `Array T` across both `@compute` (including `Unit`-returning scatter kernels) and fullscreen `@fragment` shaders, exported as `BINDINGS` in `*.layout.js`.
  - **3-pass atomic density pipeline**: `clearBuffers` (clear or silky trail decay via `atomicStore`/`atomicExchange`) -> `splatAttractor` (5 bindings: `SplatParams`, density histogram, velocity histogram, stats `[max, hits, min, cas]`, heterogeneous `Array Seed`) -> `tonemapAttractor` (`--fragment` reading 4 zero-copy storage buffers including a 256-entry `Array Vec4` HDR palette LUT).
- **Demo highlights:** 4.2M+ points/frame (798M pts/sec on Apple M4 Pro Metal) of Clifford, Peter de Jong, Ikeda, and Svensson strange attractors (Sum ADT `switch`) with infinite accumulation or live Auto Morph silk trails, pan/zoom, 5 instant HDR palettes, PureScript CPU fallback, and live `Verify CPU = GPU` parity check.

#### [x] #13 · Interactive Digit Recognizer (Mini-MLP & Tiled MatMul)
- **Live:** [`docs/digit-mlp/`](https://0x000000000000000000001.github.io/purwgsl/digit-mlp/) (`demo/digit-mlp/`).
- **New `purwgsl` capabilities:**
  - **2D Tiled Matrix Multiplication (`workgroup-tiled-2d`)**: multi-storage `--workgroup-kernel load,accum,store` over `@workgroup_size(16, 16)` combining `var<workgroup> wg_shared` + multiple heterogeneous `storage, read` input/weight/bias buffers + thread-private accumulator + automatic `u_grid` bounds, with exact CPU JS simulator `Purwgsl.Workgroup.runWorkgroupTiled2D`.
  - **Pipeline-overridable specialization constants (`Purwgsl.Override`)**: `overrideInt`, `overrideUInt`, `overrideNumber`, `overrideBool` emitting module-scope WGSL `override NAME: T = default;` declarations + `OVERRIDES` metadata in `*.layout.js`, configurable at WebGPU `createComputePipeline({ compute: { constants } })` time.
  - **First-class `Purwgsl.UInt` (`u32`) + quantized 4x8-bit packing intrinsics**: `UInt` arithmetic/bitwise/comparison ops + W3C WGSL §17.8 `pack4x8snorm`, `unpack4x8snorm`, `pack4x8unorm`, `unpack4x8unorm` with exact CPU JS parity.
- **Demo highlights:** real 98.00% MNIST test accuracy 784->64->10 int8 quantized MLP (50 KB weights), interactive drawing pad with LeCun center-of-mass preprocessing, live 64-neuron activation grid & unpacked int8 receptive field viewer, live `override TEMPERATURE` / `LEAKY_SLOPE` pipeline switching, 10,000-digit batch GPU vs CPU benchmark (745k+ digits/sec on Apple M4 Pro Metal), and live `Verify CPU = GPU` parity checker.

#### [x] #14 · 3D Monte Carlo Path Tracer
- **Live:** [`docs/path-tracer/`](https://0x000000000000000000001.github.io/purwgsl/path-tracer/) (`demo/path-tracer/`).
- **New `purwgsl` capabilities:**
  - **Static HOF defunctionalization / specialization (`Purwgsl.Hof`)**: write idiomatic PureScript combinators (`foldRange`, `iterateN`, `foldRangeWhile`, `sampleHemisphere`, `withClosestHit`) passing lambdas, local functions, top-level functions, and partial applications, fully beta-reduced & monomorphized into zero-closure WGSL `loop`s before emission.
  - **Floated `LetRec` lowering (`HofLoop`)**: handles PBO-floated tail-recursive loops inside `Let`, `PrimOp`, or `Branch` expressions cleanly across nested HOF scopes.
  - **Progressive multi-frame `vec4<f32>` HDR accumulation** (2D ping-pong `@compute` + zero-copy ACES filmic `@fragment` presenter reading `Array Vec4`).
- **Demo highlights:** interactive Cornell Box with glass refraction (Schlick Fresnel + Snell's law + TIR), brushed gold/mirror metal spheres, area-light NEE, 3 `ScenePreset` ADTs (`ClassicCornell | PrismGallery | TwilightLantern`), 3D orbit camera, live CPU JS vs GPU toggle, and `Verify CPU = GPU` parity check.

#### [x] #15 · Falling Sand (Cellular Automata Rich Physics)
- **Live:** [`docs/falling-sand/`](https://0x000000000000000000001.github.io/purwgsl/falling-sand/) (`demo/falling-sand/`).
- **New `purwgsl` capabilities:**
  - **ADT compaction (payload-free enum lowering to bare `u32`)**: multi-constructor sum ADTs with zero payload fields automatically lower to bare `u32` across uniforms, storage arrays, function parameters, and native `switch (x)` dispatch (zero `struct { tag: u32 }` wrapper, cutting uniform padding and storage bandwidth across all demos).
  - **Bit-packed 4-byte cell states** (`Element` + 8-bit `life` + 8-bit `tint` inside one `UInt`) with race-free 2x2 Margolus neighborhood physics.
- **Demo highlights:** interactive 64,000-cell Noita-style sandbox with 8 compacted element ADTs (`Empty | Sand | Water | Stone | Wood | Fire | Steam | Acid`), density displacement, fire/wood ignition, water/steam condensation, acid corrosion, 4 scenes, PureScript CPU fallback, and bit-exact `0`-diff CPU ≡ GPU parity.

---

### Tier 4: Multi-Kernel Solvers, Audio & AI

#### [x] #16 · 2D Fluid Simulation (Navier-Stokes, Smoke & Dye)
- **Live:** [`docs/fluid-sim/`](https://0x000000000000000000001.github.io/purwgsl/fluid-sim/) (`demo/fluid-sim/`).
- **New `purwgsl` capabilities:**
  - **Multi-kernel single-module compilation (`--kernels splat,vorticity,advect,divergence,jacobi,project`)**: compiles an arbitrary list of PureScript `@compute` kernels into ONE shared `.wgsl` shader module with deduplicated structs, shared helpers (`sampleBilinear`, `readCell`, `clampCoord`), unified `@group(0) @binding(k)` slots, and named `@compute fn <name>` entrypoints.
  - **Declarative multi-pass host metadata**: exports `ENTRYPOINTS` and `SHADER.mode = "multi-kernel"` in `*.layout.js` for clean single-`GPUShaderModule` pipeline orchestration.
- **Demo highlights:** interactive 256x160 incompressible Navier-Stokes smoke & dye simulation running 23 compute passes/frame from ONE `.wgsl` file (splat, vorticity confinement, semi-Lagrangian bilinear advection, divergence, 18x Jacobi Poisson pressure solver, Helmholtz-Hodge projection), 4 live visualization modes (`DyeGlow | Vorticity | VelocityField | PressureMap`), PureScript CPU fallback, and full 6-kernel CPU ≡ GPU parity verification.

#### [x] #17 · Neural Cellular Automata & GPU Audio FFT
- **Live:** [`docs/nca-fft/`](https://0x000000000000000000001.github.io/purwgsl/nca-fft/) (`demo/nca-fft/`).
- **New `purwgsl` capabilities:**
  - **WGSL `enable f16;` extension (`--enable-f16` + `Purwgsl.Half`)**: first-class `Half` (`f16`) and `Vec4h` (`vec4<f16>`) math ops (`dot4h`, `add4h`, `scale4h`, `clamp4h`, `maxH`) with **automatic `f32` / `vec4<f32>` fallback** when compiled without `--enable-f16`, plus `REQUIRES_F16` metadata in `*.layout.js`.
  - **Static kernel fusion**: fused single-pass NCA (`stepNca`) computing 3x3 Sobel X + Sobel Y + identity perception (`36` ch) -> `64`-neuron fused-loop hidden ReLU layer -> `12`-channel residual update in hardware `vec4<f16>` registers with zero intermediate buffers.
  - **Bit-level FFT intrinsics (`Purwgsl.UInt`)**: exact W3C WGSL §17.6 `reverseBits`, `countTrailingZeros`, `firstLeadingBit`, and `countOneBits` with bit-exact CPU JS parity.
  - **Reusable parallel `var<workgroup>` reductions (`Purwgsl.Workgroup`)**: `reduceStepSum` and `reduceStepMax` tree reductions + typed async GPU -> CPU `mapAsync` readback.
- **Demo highlights:** trained 12-channel self-regenerating neural organism that grows and heals the glowing `purwgsl` lightning bolt emblem from a single center seed cell even after slicing chunks out with your mouse or finger, paired with a live 256-point GPU Cooley-Tukey Radix-2 Audio & Synth FFT spectrum analyzer with live workgroup peak/RMS readback and CPU ≡ GPU parity verification.

---

### Tier 5: Shadertoy Ergonomics, Motion Design, GPU-Driven Engines, Modern WGSL & Real-World AI / Physics

#### [x] #18 · Morphing Polyhedra Wireframe (Shadertoy McsXz8)
- **Live:** [`docs/polyhedra/`](https://0x000000000000000000001.github.io/purwgsl/polyhedra/) (`demo/polyhedra/`).
- **Why:** proves `purwgsl` can port classic Shadertoy GLSL fragment shaders 1-for-1 in idiomatic PureScript with zero visual compromise and `0/255` CPU ≡ GPU parity.
- **New `purwgsl` capabilities:**
  - **First-class `Mat2` (`Purwgsl.Mat.Mat2` -> `mat2x2<f32>`)**: `mat2`, `mat2Identity`, `rot2`, `mulMat2Vec2`, `mulVec2Mat2` (exact GLSL `v *= m` row-vector product), `mulMat2`, `transpose2`, `det2` (`determinant`), and W3C WGSL §14.4 `align: 8, size: 16` host `pack`/`unpack` codecs in `*.layout.js`.
  - **PBO `Let`-hoisted lambda & `Let`-wrapped HOF unwrapping (`peelLambdas` + `isLetWrappedHof` in `CodeGen.purs`)**: cleanly handles multi-argument functions where PBO floats `let` bindings between curried lambda layers or wraps local closures in `let` bindings, with zero runtime closures in WGSL.
- **Demo highlights:** 1-for-1 port of Shadertoy `McsXz8` (with FabriceNeyret2's 3D wireframe distance function), split-screen dual morphing (Stellated Icosahedron <-> Dodecahedron and Stellated Dodecahedron <-> Icosahedron, 60 glowing edges), figure-8 auto-orbit & mouse drag orbit, `P` key Perspective/Orthographic toggle, 4 compacted-enum `ColorTheme` palettes, PureScript ↔ WGSL ↔ Original GLSL inspector, and `0/255` CPU ≡ GPU parity.

#### [x] #19 · Motion Design Studio (Template Video Compositor)
- **Live:** [`docs/motion-studio/`](https://0x000000000000000000001.github.io/purwgsl/motion-studio/) (`demo/motion-studio/`).
- **Why:** proves `purwgsl` can drive a full real-time 2D/2.5D motion-graphics & template video compositor where declarative PureScript scene timelines, typography, vector graphics, frosted-glass blur, and transitions compile into ONE unified GPU pipeline with deterministic frame-accurate video export.
- **New `purwgsl` capabilities:**
  - **Mixed-stage single-module compilation (`--kernels` + `--vertex`/`--fragment` + `--fragments`)**: compiles `@compute` (`evalTimeline`), instanced `@vertex` + `@fragment` (`vsLayer`/`fsLayer`), and multiple fullscreen `@fragment` passes (`fsKawaseBlur`, `fsTransition`) into ONE unified `.wgsl` module sharing all PureScript ADTs, structs, helpers, and sequential `@group(0) @binding(k)` slots, exporting `STAGES` and `SHADER.mode = "mixed-stage"` in `*.layout.js`.
  - **Deeply nested multi-payload Sum ADTs in storage arrays**: cleanly packs, evaluates, and `switch`-dispatches composite scene-graph records (`Layer` embedding `LayerKind`, `Easing`, `MaskKind`, and compacted `BlendMode` ADTs) with verified §14.4 host packing and `5e-8` CPU ≡ GPU parity.
  - **Multi-`Sampler` bindings (`smp_0` LinearClamp + `smp_1` LinearRepeat)** and generalized fragment resource binding (`classifyFragExprResources` / `samplerBindings` metadata) alongside **`Purwgsl.Curves`** (analytical cubic-bezier Newton-Raphson solver, closed-form damped harmonic spring, easing curves, 2D rounded-rect/capsule/ring/quadratic-bezier SDFs, and MSDF `median3` decoding) and `asin`/`acos`/`atan` in `Purwgsl.Math`.
- **Demo highlights:** full interactive motion design studio featuring a 5-slide draggable storyboard timeline (`Kinetic Title`, `KPI & Chart`, `Pull Quote`, `Media + Lower 3rd`, `Brand Outro`), live text & Brand Kit editor (4 palettes + custom pickers), aspect-ratio switcher (`16:9 Landscape | 9:16 Vertical | 1:1 Square`), easing/spring presets, real 3-pass Kawase frosted-glass cards, 5 dual-scene `Transition` ADTs (`Wipe | ZoomBlur | SplitReveal | Iris | CrossDissolve`), drag-and-drop photo Ken Burns framing, beat-synced Web Audio synth, 1-click GPU-rendered 60fps WebM video export, PureScript CPU fallback, and live CPU ≡ GPU parity verification.

#### [ ] #20 · BVH 3D Triangle-Mesh Ray Tracer
- **Target:** `demo/bvh-raytracer/` -> `docs/bvh-raytracer/`.
- **Why:** breaks past analytical SDF primitives to ray-trace arbitrary 3D triangle meshes in real time on GPU, unlocking stack-based iterative algorithms in PureScript WGSL.
- **New `purwgsl` capabilities:**
  - **Mutable stack-allocated local arrays (`var arr: array<T, N>` + `ptr<function, ...>`)**: `Purwgsl.MutFixedArray` (or linearity-checked in-place `FixedArray` mutation) compiled to stack `var` arrays with indexed writes (`stack[sp] = node;`), paired with exact CPU JS semantics.
  - **Iterative BVH / tree traversal**: AABB slab tests + Moller-Trumbore triangle intersections stored in flat `Array BvhNode` / `Array Tri` storage buffers.
- **Demo highlights:** real-time ray-traced 3D triangle mesh (e.g. sculpted statue / Stanford Bunny in glass, brushed gold, and marble) with reflections, refractions, soft shadows, interactive camera orbit, BVH heatmap debug view, and live CPU ≡ GPU parity verification.

#### [ ] #21 · 1M-Blade Wind Meadow (GPU-Driven Rendering)
- **Target:** `demo/wind-meadow/` -> `docs/wind-meadow/`.
- **Why:** brings true GPU-driven rendering to `purwgsl`, where `@compute` decides what gets drawn and how many instances/workgroups launch with zero CPU readback.
- **New `purwgsl` capabilities:**
  - **Indirect draw & compute dispatch (`drawIndirect` / `drawIndexedIndirect` / `dispatchWorkgroupsIndirect`)**: typed indirect command records written atomically from `@compute` (`atomicAdd` on `instanceCount` + stream compaction of visible instance indices).
  - **`@builtin(vertex_index)` in `@vertex` shaders**: generate curved grass blades, ribbons, and LOD meshes 100% procedurally from `vertex_index` with zero vertex buffer allocation.
  - **Multiple bind groups (`@group(0)`, `@group(1)`, ...)**: cleanly separate per-frame scene uniforms from per-pass / per-material bindings in generated WGSL and `*.layout.js`.
- **Demo highlights:** up to 1,000,000 interactive wind-swept grass blades (or dense asteroid field) with GPU frustum culling, distance LOD selection, live culled vs visible instance counter, and CPU ≡ GPU culling parity verification.

#### [ ] #22 · Deferred PBR Cyberpunk City (128+ Dynamic Lights + SSAO)
- **Target:** `demo/deferred-pbr/` -> `docs/deferred-pbr/`.
- **Why:** completes the modern 3D rasterization feature set in `@fragment` shaders for multi-pass G-Buffer and post-processing pipelines.
- **New `purwgsl` capabilities:**
  - **Multiple Render Targets (MRT)**: `@fragment` entrypoints returning a record of `Vec4` outputs (`{ albedo :: Vec4, normal :: Vec4, material :: Vec4 }`) automatically emit `struct FragOut { @location(0) ..., @location(1) ..., @location(2) ... }` + MRT metadata in `*.layout.js`.
  - **Fragment screen-space derivatives (`dpdx`, `dpdy`, `fwidth`)**: analytical anti-aliasing and tangent-free normal-map TBN reconstruction directly in PureScript.
  - **Fragment control builtins**: `discard` (alpha-cutout foliage/grates), `@builtin(front_facing)` (two-sided materials), and `@builtin(frag_depth)`.
- **Demo highlights:** neon-lit procedural city rendered into a 3-target G-Buffer, lit by 128+ moving point lights with real-time SSAO, wet street reflections, G-Buffer channel inspector (`Albedo | Normal | Depth | SSAO | Final`), and CPU ≡ GPU shading parity.

#### [ ] #23 · Real-Time 3D Gaussian Splatting Viewer (Subgroups & GPU Radix Sort)
- **Target:** `demo/gaussian-splatting/` -> `docs/gaussian-splatting/`.
- **Why:** unlocks modern warp/wave-level WGSL programming (`enable subgroups;`) and high-throughput GPU Radix Sort for sorting 100k+ 3D primitives every frame.
- **New `purwgsl` capabilities:**
  - **WGSL `enable subgroups;` extension (`--enable-subgroups` + `Purwgsl.Subgroup`)**: warp-level intrinsics (`subgroupAdd`, `subgroupMax`, `subgroupExclusiveAdd`, `subgroupBroadcast`, `subgroupShuffle`, `subgroupBallot`, `subgroup_invocation_id`, `subgroup_size`) with automatic `var<workgroup>` fallback when unsupported.
  - **Half-float packing (`pack2x16float` / `unpack2x16float`)** + float-to-sortable-`u32` `bitcast` helpers for multi-pass GPU Radix Sort.
- **Demo highlights:** interactive 3D Gaussian Splatting scene (50k to 100k+ splats) projected, frustum-culled, radix-sorted back-to-front every frame on GPU, and alpha-rasterized in pure PureScript with live Subgroup vs Workgroup fallback toggle and CPU ≡ GPU sort parity.

#### [ ] #24 · Nano-Transformer / Mini-GPT 100% PureScript on WebGPU
- **Target:** `demo/nano-gpt/` -> `docs/nano-gpt/`.
- **Why:** proves `purwgsl` can compile a complete, end-to-end modern LLM inference engine (not just an MNIST MLP) running natively on WebGPU.
- **New `purwgsl` capabilities:**
  - **Packed 4x8-bit integer dot products (`dot4I8Packed` / `dot4U8Packed`)** and **`unpack2x16float`** quantized matrix weights usable across all WebGPU devices (even without `shader-f16`).
  - **Reusable fused Transformer primitives in `Purwgsl.Workgroup`**: parallel `RMSNorm`, `RoPE` (Rotary Position Embeddings), `SwiGLU`, and numerically stable causal `Softmax` over a persistent multi-layer **KV-cache**.
- **Demo highlights:** real quantized micro-GPT (~1M to 3M params) generating tokens live in the browser from a user prompt, featuring a live multi-head attention heatmap, token probability bar chart, tokens/sec GPU vs CPU benchmark, and bit-verified CPU ≡ GPU logit parity.

#### [ ] #25 · 3D MLS-MPM Fluid, Jelly & Snow Sandbox + IBL PBR
- **Target:** `demo/mls-mpm-3d/` -> `docs/mls-mpm-3d/`.
- **Why:** completes the texture handle family (`StorageTexture3D`, `TextureCube`, `Texture2DArray`, `TextureDepth2D` + `sampler_comparison`) and floating-point atomic scatter for 3D continuum physics.
- **New `purwgsl` capabilities:**
  - **3D storage textures (`StorageTexture3D` -> `texture_storage_3d<..., write>`)**: write directly into 3D volumes from `@compute` without `copyBufferToTexture` staging buffers.
  - **Cubemaps, texture arrays, and hardware shadow samplers**: `TextureCube` (`texture_cube<f32>` for HDR IBL reflections), `Texture2DArray` (`texture_2d_array<f32>`), and `TextureDepth2D` + `ComparisonSampler` (`textureSampleCompare` for single-instruction hardware PCF shadows).
  - **Floating-point atomic accumulation (`atomicAddF32`)**: reusable CAS-loop helper in `Purwgsl.Atomic` for P2G/G2P continuum physics scatter.
- **Demo highlights:** interactive 3D Material Point Method sandbox switching live between water, elastic jelly, and snow (`Material` ADT), illuminated by a prefiltered `TextureCube` IBL sky and hardware-PCF shadows, with CPU ≡ GPU P2G/G2P parity verification.
