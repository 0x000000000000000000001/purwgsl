<p align="center">
  <img src="assets/purwgsl-logo-badge.png" alt="purwgsl logo" height="80" />
</p>

<h1 align="center">⚡<br>purwgsl</h1>

<p align="center">
  Compile PureScript to <strong>WGSL</strong> and <strong>WebGPU compute shaders</strong>.
</p>

<p align="center">
  <strong>The exact same PureScript</strong> running on <strong>CPU (JS)</strong> and <strong>GPU (Metal, Vulkan, DX12, Browser)</strong>.
</p>

<p align="center">
  <strong>Zero Node.js · Zero <a href="https://github.com/purescript/purescript"><code>purs</code></a> · Just WebGPU</strong>
</p>

<p align="center">
  <a href="https://0x000000000000000000001.github.io/purwgsl/"><strong>Live demo (250k particles, CPU JS vs GPU WGSL) →</strong></a>
</p>

---

> [!NOTE]
> **Experimental (WIP).** Targets the static, allocation-free GPU subset of PureScript (`String`, `Char`, `Effect`, runtime closures, recursive ADTs, and non-tail recursion are rejected at compile time).

`purwgsl` is an **autonomous native binary** embedding the [mu](https://github.com/0x000000000000000000001/mu) micro-compiler,
[`purescript-backend-optimizer`](https://github.com/aristanetworks/purescript-backend-optimizer), and WGSL codegen.
It compiles records, tagged ADTs, vectors ([`Purwgsl.Vec`](lib/src/Purwgsl/Vec.purs)), math builtins ([`Purwgsl.Math`](lib/src/Purwgsl/Math.purs)), and tail-recursive loops into flat WGSL compute shaders plus a W3C WGSL §14.4 aligned `*.layout.js` host buffer bridge.
Graphics (vertex/fragment) shaders and prebuilt release binaries: **(WIP)**.

## Quick start

Prebuilt releases / one-line installer: **(WIP)** — build from source under [Development](#development) first.

Project scaffolding (`purwgsl init`) and `--watch` dev loop: **(WIP)**.

Compile a PureScript compute kernel to `.wgsl` + `.layout.js` in an existing [Spago](https://github.com/purescript/spago) project:

```bash
purwgsl --main Particles --kernel stepParticle --out-dir dist
```

Or run the included 250k-particle WebGPU demo locally:

```bash
npm run demo:build && npm run demo:serve   # http://127.0.0.1:4173
```

Upstream `purs`/`iris` stays untouched for IDE/LSP ([`purescript-language-server`](https://github.com/nwolverson/purescript-language-server)).

<details>
<summary>See generated PureScript → WGSL output, or other build modes</summary>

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

- **Autonomous native binary (built with `gopurs`):** `bash tools/build-native.sh` (outputs `bin/purwgsl-native`, zero Node.js at runtime).
- **Pre-generated TAST CoreFn:** `purwgsl --from-corefn --output output --main Particles --kernel stepParticle`.
- **Optional Node.js host:** `npm ci && npm run build`, then `PURWGSL_JS=1 ./bin/purwgsl --help`.
- **Nix:** (WIP).
- **Full CLI flags:** run `purwgsl --help`.

</details>

## Performance

Lower is better. Measured on Apple M4 Pro (macOS arm64, Metal via `wgpu`/`naga`, Node 24 / V8, 100k particles × 10 steps in `npm test`) · Quality record: **(WIP)**.

### Runtime (WIP)

**~107× faster than `purs` JS** on the particles kernel *(early WIP — single kernel measured so far; full GPU benchmark suite WIP)* (~2.7 ms GPU WGSL vs ~288 ms CPU JS, max CPU/GPU delta `1.2e-7` across all 4 `Force` ADT constructors).

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/bench-runtime-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="docs/assets/bench-runtime-light.svg">
  <img alt="Particles runtime (100k particles x 10 steps): purwgsl WGSL (Metal) vs purs JS (Node) (lower is better)" src="docs/assets/bench-runtime-light.svg">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/bench-runtime-ratio-js-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="docs/assets/bench-runtime-ratio-js-light.svg">
  <img alt="Particles runtime ratio vs purs JS (100k particles x 10 steps) (lower is better)" src="docs/assets/bench-runtime-ratio-js-light.svg">
</picture>

<sub>Live interactive demo: [250k particles CPU JS vs GPU WGSL](https://0x000000000000000000001.github.io/purwgsl/) · Source: [Particles.purs](demo/particles/src/Particles.purs) → [particles.wgsl](demo/particles/dist/particles.wgsl) · Full GPU benchmark suite (WIP)</sub>

### Compilation (WIP)

**(WIP)** — compilation benchmarks are not yet published.

## Guides

| I want to… | Read |
| --- | --- |
| Try the live WebGPU demo (250k particles) | [Live demo](https://0x000000000000000000001.github.io/purwgsl/) · [Particles source](demo/particles/src/Particles.purs) |
| Build my first compute shader | (WIP) |
| Use GPU vectors & math builtins | [Purwgsl.Vec](lib/src/Purwgsl/Vec.purs) · [Purwgsl.Math](lib/src/Purwgsl/Math.purs) |
| Inspect generated WGSL & JS buffer bridge | [particles.wgsl](demo/particles/dist/particles.wgsl) · [particles.layout.js](demo/particles/dist/particles.layout.js) |
| Look up CLI flags (`--kernel`, `--workgroup-size`, …) | Run `purwgsl --help` *(CLI guide WIP)* |
| Check limitations or troubleshoot | (WIP) |
| Understand the compiler internals | (WIP) |

## Development

```bash
git clone https://github.com/0x000000000000000000001/purwgsl.git && cd purwgsl
bash tools/build-native.sh        # Autonomous native binary (mu + PBO + purwgsl via gopurs)
npm ci && npm run build           # Or build the JS host (bin/purwgsl.js)
npm run verify:build && npm test  # Optional wgpu/naga GPU verifier + test suite
```

Contributor & testing guides: **(WIP)**.

## Credits and license

Built on [mu](https://github.com/0x000000000000000000001/mu) and [Arista's purescript-backend-optimizer](https://github.com/aristanetworks/purescript-backend-optimizer), compiled natively with [gopurs](https://github.com/0x000000000000000000001/gopurs), inspired by [purescript-native](https://github.com/andyarvanitis/purescript-native).

[MIT license](LICENSE)
