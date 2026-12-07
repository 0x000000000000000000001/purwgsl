import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const testsDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(testsDir, '..');
const fixturesDir = path.join(testsDir, 'fixtures');
const tmpDir = path.join(testsDir, '.tmp');
const purwgslBin = path.join(repoRoot, 'bin/purwgsl');
const wgpuVerifyBin = path.join(repoRoot, 'tools/wgpu-verify/target/release/wgpu-verify');

function resolveTastPurs() {
  if (process.env.PURWGSL_TAST_PURS) return process.env.PURWGSL_TAST_PURS;
  const localPurs = path.join(os.homedir(), '.local/bin/purs');
  if (fs.existsSync(localPurs)) return localPurs;
  return 'purs';
}

function runChecked(cmd, args, opts = {}) {
  const res = spawnSync(cmd, args, { encoding: 'utf8', ...opts });
  if (res.status !== 0) {
    throw new Error(
      `Command failed (${res.status}): ${cmd} ${args.join(' ')}\nSTDOUT:\n${res.stdout}\nSTDERR:\n${res.stderr}`,
    );
  }
  return res.stdout;
}

fs.mkdirSync(tmpDir, { recursive: true });

const hasWgpuVerify = fs.existsSync(wgpuVerifyBin);
if (!hasWgpuVerify) {
  console.log('[test] Note: wgpu-verify binary not built yet; skipping hardware GPU execution.');
}

// ---------------------------------------------------------------------------
// 1. Validate Particles demo WGSL (compute + render shaders) with naga + MSL
// ---------------------------------------------------------------------------
console.log('=== [1/7] Validating Particles demo WGSL (compute + render) ===');
const particlesWgsl = path.join(repoRoot, 'demo/particles/dist/particles.wgsl');
assert.ok(fs.existsSync(particlesWgsl), 'demo/particles/dist/particles.wgsl missing (run npm run demo:build)');

if (hasWgpuVerify) {
  console.log(' ', runChecked(wgpuVerifyBin, ['validate', particlesWgsl]).trim());

  // Also extract and validate the inline RENDER_SHADER from demo/particles/index.html
  const html = fs.readFileSync(path.join(repoRoot, 'demo/particles/index.html'), 'utf8');
  const match = html.match(/const RENDER_SHADER = \/\* wgsl \*\/ `([\s\S]*?)`;/);
  assert.ok(match, 'Could not extract RENDER_SHADER from index.html');
  const renderWgslPath = path.join(tmpDir, 'render.wgsl');
  fs.writeFileSync(renderWgslPath, match[1]);
  console.log(' ', runChecked(wgpuVerifyBin, ['validate', renderWgslPath]).trim());
}

// ---------------------------------------------------------------------------
// 2. Compile & validate Smoke fixture (ADT + Product + Uniform 12B->16B + LetRec loop + Polymorphism + Bool)
// ---------------------------------------------------------------------------
console.log('=== [2/7] Compiling & validating Smoke fixture ===');
const tastPurs = resolveTastPurs();
runChecked('spago', ['build'], {
  cwd: fixturesDir,
  env: { ...process.env, PATH: `${path.dirname(tastPurs)}:${process.env.PATH ?? ''}` },
});
const smokeSources = execFileSync('spago', ['sources'], { cwd: fixturesDir, encoding: 'utf8' })
  .split(/\r?\n/)
  .map((l) => l.trim())
  .filter((l) => l.length > 0 && !l.startsWith('Reading') && !l.startsWith('✓'));
runChecked(tastPurs, ['compile', '--codegen', 'js,corefn', ...smokeSources], { cwd: fixturesDir });

const smokeOutDir = path.join(tmpDir, 'smoke');
runChecked(purwgslBin, [
  '--output',
  path.join(fixturesDir, 'output'),
  '--main',
  'Smoke',
  '--kernel',
  'stepSmoke',
  '--params-name',
  'CfgParams',
  '--item-name',
  'SmokeItem',
  '--out-dir',
  smokeOutDir,
]);

const smokeWgslPath = path.join(smokeOutDir, 'smoke.wgsl');
const smokeWgsl = fs.readFileSync(smokeWgslPath, 'utf8');
assert.ok(smokeWgsl.includes('@align(16) @size(16) cfg: SmallCfg'), 'Expected @align(16) @size(16) for 12B uniform nested struct');
assert.ok(smokeWgsl.includes('loop {'), 'Expected LetRec tail loop lowered to WGSL loop');
assert.ok(smokeWgsl.includes('continue;'), 'Expected WGSL continue in tail loop');

if (hasWgpuVerify) {
  console.log(' ', runChecked(wgpuVerifyBin, ['validate', smokeWgslPath]).trim());

  const SmokePS = await import(pathToFileURL(path.join(fixturesDir, 'output/Smoke/index.js')).href);
  const VecPS = await import(pathToFileURL(path.join(fixturesDir, 'output/Purwgsl.Vec/index.js')).href);
  const SmokeLayout = await import(pathToFileURL(path.join(smokeOutDir, 'smoke.layout.js')).href);

  const ops = [
    ['Scale', new SmokePS.Scale(1.75), true],
    ['Bias', new SmokePS.Bias(0.5, 2.25), false],
    ['ZeroOp', SmokePS.ZeroOp.value, true],
  ];

  for (const [label, opAdt, active] of ops) {
    const params = {
      cfg: new SmokePS.SmallCfg(0.25, 1.5, -0.4),
      op: opAdt,
      iterations: 5,
      active,
    };
    const count = 32;
    const stride = SmokeLayout.LAYOUT.SmokeItem.stride;
    const pBytes = new Uint8Array(SmokeLayout.LAYOUT.CfgParams.stride);
    SmokeLayout.packCfgParams(params, new DataView(pBytes.buffer), 0);

    const itemsIn = new Uint8Array(count * stride);
    const inView = new DataView(itemsIn.buffer);
    for (let i = 0; i < count; i++) {
      SmokeLayout.packSmokeItem(
        { pos: new VecPS.Vec2(i * 0.1 - 1.0, 0.5 - i * 0.05), value: i * 0.3 - 2.0, count: i },
        inView,
        i * stride,
      );
    }

    const pFile = path.join(smokeOutDir, `params_${label}.bin`);
    const inFile = path.join(smokeOutDir, `items_in_${label}.bin`);
    const outFile = path.join(smokeOutDir, `items_out_${label}.bin`);
    fs.writeFileSync(pFile, pBytes);
    fs.writeFileSync(inFile, itemsIn);

    runChecked(wgpuVerifyBin, ['run', smokeWgslPath, '64', String(stride), pFile, inFile, outFile, '1']);
    const outBytes = fs.readFileSync(outFile);
    const outView = new DataView(outBytes.buffer, outBytes.byteOffset, outBytes.byteLength);

    let maxDiff = 0;
    for (let i = 0; i < count; i++) {
      const init = SmokeLayout.unpackSmokeItem(inView, i * stride);
      const cpuIn = {
        pos: new VecPS.Vec2(init.pos.value0, init.pos.value1),
        value: init.value,
        count: init.count,
      };
      const cpuOut = SmokePS.stepSmoke(params)(cpuIn);
      const gpuOut = SmokeLayout.unpackSmokeItem(outView, i * stride);
      assert.equal(gpuOut.count, cpuOut.count, `Int count mismatch for ${label}[${i}]`);
      maxDiff = Math.max(
        maxDiff,
        Math.abs(cpuOut.pos.value0 - gpuOut.pos.value0),
        Math.abs(cpuOut.pos.value1 - gpuOut.pos.value1),
        Math.abs(cpuOut.value - gpuOut.value),
      );
    }
    assert.ok(maxDiff < 1e-4, `Smoke CPU/GPU mismatch for ${label}: maxDiff=${maxDiff}`);
    console.log(`  PASS Smoke [${label}, active=${active}] CPU ≡ GPU (max Δ = ${maxDiff.toExponential(2)})`);
  }
}

// ---------------------------------------------------------------------------
// 3. Hardware GPU Parity for Particles across ALL 4 Force ADT constructors
// ---------------------------------------------------------------------------
console.log('=== [3/7] Particles CPU (JS) ≡ GPU (Metal/WGSL) Parity across all 4 Force ADTs ===');
const ParticlesPS = await import(pathToFileURL(path.join(repoRoot, 'demo/particles/dist/particles.cpu.js')).href);
const ParticlesLayout = await import(pathToFileURL(path.join(repoRoot, 'demo/particles/dist/particles.layout.js')).href);

// Verify layout round-trip even without GPU
{
  const testParams = {
    force: new ParticlesPS.Vortex(new ParticlesPS.Vec2(0.3, -0.4), 2.5, 0.7),
    dt: 0.016,
    damping: 0.992,
    bounds: new ParticlesPS.Vec2(1.6, 1.0),
    time: 3.5,
  };
  const buf = new Uint8Array(ParticlesLayout.LAYOUT.Params.stride);
  const view = new DataView(buf.buffer);
  ParticlesLayout.packParams(testParams, view, 0);
  const unpacked = ParticlesLayout.unpackParams(view, 0);
  assert.equal(unpacked.force.tag, 'Vortex');
  assert.ok(Math.abs(unpacked.dt - 0.016) < 1e-6);
  assert.ok(Math.abs(unpacked.bounds.value0 - 1.6) < 1e-6);
}

if (hasWgpuVerify) {
  const sampleCount = 256;
  const stride = ParticlesLayout.LAYOUT.Particle.stride;
  const inBytes = new Uint8Array(sampleCount * stride);
  const inView = new DataView(inBytes.buffer);
  let seed = 42 >>> 0;
  const rand = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < sampleCount; i++) {
    ParticlesLayout.packParticle(
      {
        pos: new ParticlesPS.Vec2((rand() * 2 - 1) * 1.5, (rand() * 2 - 1) * 0.95),
        vel: new ParticlesPS.Vec2((rand() * 2 - 1) * 1.2, (rand() * 2 - 1) * 1.2),
        life: rand(),
        seed: rand() * 6.28,
      },
      inView,
      i * stride,
    );
  }
  const inFile = path.join(tmpDir, 'particles_in.bin');
  fs.writeFileSync(inFile, inBytes);

  const forces = [
    ['Vortex', new ParticlesPS.Vortex(new ParticlesPS.Vec2(0.25, -0.15), 2.8, 0.72)],
    ['Repulsor', new ParticlesPS.Repulsor(new ParticlesPS.Vec2(-0.2, 0.3), 3.6, 0.95)],
    ['Attractor', new ParticlesPS.Attractor(new ParticlesPS.Vec2(0.1, 0.1), 0.55, 0.035)],
    ['Gravity', new ParticlesPS.Gravity(0.25, -1.9)],
  ];

  for (const [name, forceAdt] of forces) {
    const params = {
      force: forceAdt,
      dt: 0.016,
      damping: 0.992,
      bounds: new ParticlesPS.Vec2(1.6, 1.0),
      time: 1.25,
    };
    const pBytes = new Uint8Array(ParticlesLayout.LAYOUT.Params.stride);
    ParticlesLayout.packParams(params, new DataView(pBytes.buffer), 0);
    const pFile = path.join(tmpDir, `p_${name}.bin`);
    const outFile = path.join(tmpDir, `out_${name}.bin`);
    fs.writeFileSync(pFile, pBytes);

    runChecked(wgpuVerifyBin, ['run', particlesWgsl, '64', String(stride), pFile, inFile, outFile, '1']);
    const outBytes = fs.readFileSync(outFile);
    const outView = new DataView(outBytes.buffer, outBytes.byteOffset, outBytes.byteLength);

    let maxDiff = 0;
    for (let i = 0; i < sampleCount; i++) {
      const init = ParticlesLayout.unpackParticle(inView, i * stride);
      const cpuIn = {
        pos: new ParticlesPS.Vec2(init.pos.value0, init.pos.value1),
        vel: new ParticlesPS.Vec2(init.vel.value0, init.vel.value1),
        life: init.life,
        seed: init.seed,
      };
      const cpuOut = ParticlesPS.stepParticle(params)(cpuIn);
      const gpuOut = ParticlesLayout.unpackParticle(outView, i * stride);
      maxDiff = Math.max(
        maxDiff,
        Math.abs(cpuOut.pos.value0 - gpuOut.pos.value0),
        Math.abs(cpuOut.pos.value1 - gpuOut.pos.value1),
        Math.abs(cpuOut.vel.value0 - gpuOut.vel.value0),
        Math.abs(cpuOut.vel.value1 - gpuOut.vel.value1),
        Math.abs(cpuOut.life - gpuOut.life),
        Math.abs(cpuOut.seed - gpuOut.seed),
      );
    }
    assert.ok(maxDiff < 1e-4, `Particles parity failed for ${name}: maxDiff=${maxDiff}`);
    console.log(`  PASS Particles [${name}] (${sampleCount} pts) CPU ≡ GPU (max Δ = ${maxDiff.toExponential(2)})`);
  }

  // ---------------------------------------------------------------------------
  // 4. Real 100,000-particle Benchmark (10 steps): Node PureScript JS vs Apple Silicon Metal GPU
  // ---------------------------------------------------------------------------
  console.log('=== [4/7] Benchmark: 100,000 particles × 10 steps (CPU JS vs GPU WGSL) ===');
  const benchCount = 100000;
  const benchSteps = 10;
  const benchParams = {
    force: new ParticlesPS.Vortex(new ParticlesPS.Vec2(0.1, -0.1), 2.8, 0.72),
    dt: 0.016,
    damping: 0.992,
    bounds: new ParticlesPS.Vec2(1.6, 1.0),
    time: 2.0,
  };
  const benchPBytes = new Uint8Array(ParticlesLayout.LAYOUT.Params.stride);
  ParticlesLayout.packParams(benchParams, new DataView(benchPBytes.buffer), 0);
  const benchPFile = path.join(tmpDir, 'bench_params.bin');
  const benchInFile = path.join(tmpDir, 'bench_in.bin');
  const benchOutFile = path.join(tmpDir, 'bench_out.bin');
  fs.writeFileSync(benchPFile, benchPBytes);

  const cpuArr = new Array(benchCount);
  const benchInBytes = new Uint8Array(benchCount * stride);
  const benchInView = new DataView(benchInBytes.buffer);
  for (let i = 0; i < benchCount; i++) {
    const p = {
      pos: new ParticlesPS.Vec2(((i % 1000) / 500 - 1) * 1.4, (Math.floor(i / 1000) / 50 - 1) * 0.9),
      vel: new ParticlesPS.Vec2(0.1, -0.1),
      life: 0.5,
      seed: (i % 360) * 0.017,
    };
    cpuArr[i] = p;
    ParticlesLayout.packParticle(p, benchInView, i * stride);
  }
  fs.writeFileSync(benchInFile, benchInBytes);

  // Warmup + measure CPU
  const stepFn = ParticlesPS.stepParticle(benchParams);
  const tCpu0 = performance.now();
  for (let s = 0; s < benchSteps; s++) {
    for (let i = 0; i < benchCount; i++) {
      cpuArr[i] = stepFn(cpuArr[i]);
    }
  }
  const cpuMs = performance.now() - tCpu0;

  // Measure real hardware GPU via wgpu
  const gpuJson = JSON.parse(
    runChecked(wgpuVerifyBin, [
      'run',
      particlesWgsl,
      '64',
      String(stride),
      benchPFile,
      benchInFile,
      benchOutFile,
      String(benchSteps),
    ]).trim(),
  );

  const speedup = cpuMs / gpuJson.gpuMs;
  console.log(`  Adapter:     ${gpuJson.adapter} (${gpuJson.backend})`);
  console.log(`  CPU (JS):    ${cpuMs.toFixed(2)} ms total (${(cpuMs / benchSteps).toFixed(2)} ms/step)`);
  console.log(`  GPU (WGSL):  ${gpuJson.gpuMs.toFixed(2)} ms total (${(gpuJson.gpuMs / benchSteps).toFixed(2)} ms/step)`);
  console.log(`  Speedup:     ${speedup.toFixed(1)}x faster on GPU`);
}

// ---------------------------------------------------------------------------
// 5. Raymarching 3D Fragment Shader (@vertex + @fragment): Naga/MSL + Metal GPU Parity
// ---------------------------------------------------------------------------
console.log('=== [5/7] Raymarching 3D @fragment Shader (Naga/MSL + CPU JS ≡ GPU Metal Parity) ===');
const rayWgsl = path.join(repoRoot, 'demo/raymarching/dist/raymarching.wgsl');
assert.ok(fs.existsSync(rayWgsl), 'demo/raymarching/dist/raymarching.wgsl missing (run npm run demo:build)');
const rayWgslText = fs.readFileSync(rayWgsl, 'utf8');
assert.ok(rayWgslText.includes('@vertex'), 'Expected @vertex entrypoint in raymarching.wgsl');
assert.ok(rayWgslText.includes('@fragment'), 'Expected @fragment entrypoint in raymarching.wgsl');
assert.ok(rayWgslText.includes('loop {'), 'Expected tail-recursive raymarch loop in raymarching.wgsl');
assert.ok(rayWgslText.includes('Maybe_S_Rec_dist_pos_matId'), 'Expected polymorphic Maybe Hit struct in raymarching.wgsl');

const RayPS = await import(pathToFileURL(path.join(repoRoot, 'demo/raymarching/dist/raymarching.cpu.js')).href);
const RayLayout = await import(pathToFileURL(path.join(repoRoot, 'demo/raymarching/dist/raymarching.layout.js')).href);
assert.equal(RayLayout.SHADER.stage, 'fragment');
assert.equal(RayLayout.SHADER.vertexEntryPoint, 'vs_main');
assert.equal(RayLayout.SHADER.fragmentEntryPoint, 'fs_main');

// Verify uniform layout round-trip (nested Scene & Look Sum ADTs + Vec3 alignment)
{
  const testParams = {
    scene: new RayPS.TwistedTorus(1.8, 0.9),
    look: new RayPS.CyberNeon(new RayPS.Vec3(0.1, 0.85, 1.0), new RayPS.Vec3(1.0, 0.25, 0.72)),
    resolution: new RayPS.Vec2(64, 64),
    cameraPos: new RayPS.Vec3(0.0, 1.0, 4.2),
    cameraTarget: new RayPS.Vec3(0.0, 0.05, 0.0),
    time: 1.5,
    blend: 0.42,
    reflectStrength: 0.85,
  };
  const buf = new Uint8Array(RayLayout.LAYOUT.Params.stride);
  const view = new DataView(buf.buffer);
  RayLayout.packParams(testParams, view, 0);
  const unpacked = RayLayout.unpackParams(view, 0);
  assert.equal(unpacked.scene.tag, 'TwistedTorus');
  assert.equal(unpacked.look.tag, 'CyberNeon');
  assert.ok(Math.abs(unpacked.cameraPos.value2 - 4.2) < 1e-6);
  assert.ok(Math.abs(unpacked.blend - 0.42) < 1e-6);
}

if (hasWgpuVerify) {
  console.log(' ', runChecked(wgpuVerifyBin, ['validate', rayWgsl]).trim());

  const W = 64;
  const H = 64;
  const cases = [
    ['OrbitalMorph / LiquidChrome', new RayPS.OrbitalMorph(1.0), new RayPS.LiquidChrome(new RayPS.Vec3(0.78, 0.88, 0.98), 0.18)],
    ['TwistedTorus / Iridescent', new RayPS.TwistedTorus(1.6, 0.85), new RayPS.Iridescent(0.25)],
    ['CarvedMonolith / StudioCeramic', new RayPS.CarvedMonolith(0.75), new RayPS.StudioCeramic(new RayPS.Vec3(0.86, 0.89, 0.94))],
    ['SolarAtom / CyberNeon', new RayPS.SolarAtom(0.95), new RayPS.CyberNeon(new RayPS.Vec3(0.15, 0.88, 1.0), new RayPS.Vec3(1.0, 0.24, 0.72))],
  ];

  for (const [label, sceneAdt, lookAdt] of cases) {
    const params = {
      scene: sceneAdt,
      look: lookAdt,
      resolution: new RayPS.Vec2(W, H),
      cameraPos: new RayPS.Vec3(1.6, 1.15, 3.8),
      cameraTarget: new RayPS.Vec3(0.0, 0.05, 0.0),
      time: 1.75,
      blend: 0.42,
      reflectStrength: 0.85,
    };
    const pBytes = new Uint8Array(RayLayout.LAYOUT.Params.stride);
    RayLayout.packParams(params, new DataView(pBytes.buffer), 0);
    const slug = label.replace(/[^a-zA-Z0-9]+/g, '_');
    const pFile = path.join(tmpDir, `ray_p_${slug}.bin`);
    const rgbaFile = path.join(tmpDir, `ray_rgba_${slug}.bin`);
    fs.writeFileSync(pFile, pBytes);

    const gpuInfo = JSON.parse(
      runChecked(wgpuVerifyBin, ['render', rayWgsl, String(W), String(H), pFile, rgbaFile]).trim(),
    );
    const gpuRgba = fs.readFileSync(rgbaFile);
    assert.equal(gpuRgba.length, W * H * 4);

    const shadeFn = RayPS.shadePixel(params);
    const tCpu0 = performance.now();
    let totalAbsErr = 0;
    let closePixels = 0;
    let nonBlackPixels = 0;
    const totalPixels = W * H;

    for (let y = 0; y < H; y++) {
      const v = (y + 0.5) / H;
      for (let x = 0; x < W; x++) {
        const u = (x + 0.5) / W;
        const c = shadeFn(new RayPS.Vec2(u, v));
        const cr = Math.round(Math.min(1, Math.max(0, c.value0)) * 255);
        const cg = Math.round(Math.min(1, Math.max(0, c.value1)) * 255);
        const cb = Math.round(Math.min(1, Math.max(0, c.value2)) * 255);
        const off = (y * W + x) * 4;
        const gr = gpuRgba[off];
        const gg = gpuRgba[off + 1];
        const gb = gpuRgba[off + 2];
        if (gr + gg + gb > 30) nonBlackPixels++;
        const dr = Math.abs(cr - gr);
        const dg = Math.abs(cg - gg);
        const db = Math.abs(cb - gb);
        const pErr = Math.max(dr, dg, db);
        totalAbsErr += (dr + dg + db) / 3;
        if (pErr <= 2) closePixels++;
      }
    }
    const cpuMs = performance.now() - tCpu0;
    const meanErr = totalAbsErr / totalPixels;
    const matchPct = (closePixels / totalPixels) * 100;
    assert.ok(nonBlackPixels > totalPixels * 0.5, `Expected non-black rendered frame for ${label}`);
    assert.ok(meanErr < 0.5, `Raymarching CPU/GPU mean error too high for ${label}: ${meanErr}`);
    assert.ok(matchPct > 99.0, `Raymarching CPU/GPU match rate too low for ${label}: ${matchPct.toFixed(2)}%`);
    console.log(
      `  PASS Raymarching [${label}] (${W}x${H}) CPU ≡ GPU: ${matchPct.toFixed(2)}% within ±2/255, mean Δ = ${meanErr.toFixed(3)}/255 (CPU ${cpuMs.toFixed(1)} ms vs GPU ${gpuInfo.gpuMs.toFixed(2)} ms)`,
    );
  }
}

// ---------------------------------------------------------------------------
// 6. Boids Flocking Ping-Pong Compute (storage, read + buf_in/buf_out): Parity & O(N^2) Benchmark
// ---------------------------------------------------------------------------
console.log('=== [6/7] Boids Flocking Ping-Pong Compute (storage, read + CPU JS ≡ GPU Metal Parity) ===');
const boidsWgsl = path.join(repoRoot, 'demo/boids/dist/boids.wgsl');
assert.ok(fs.existsSync(boidsWgsl), 'demo/boids/dist/boids.wgsl missing (run npm run demo:build)');
const boidsWgslText = fs.readFileSync(boidsWgsl, 'utf8');
assert.ok(boidsWgslText.includes('var<storage, read> buf_in: array<Boid>'), 'Expected read-only storage buffer buf_in');
assert.ok(boidsWgslText.includes('var<storage, read_write> buf_out: array<Boid>'), 'Expected ping-pong output buffer buf_out');
assert.ok(boidsWgslText.includes('arrayLength(&buf_in)'), 'Expected Buffer.length lowered to arrayLength(&buf_in)');
assert.ok(boidsWgslText.includes('buf_in[u32('), 'Expected Buffer.index lowered to buf_in[u32(...)]');

const BoidsPS = await import(pathToFileURL(path.join(repoRoot, 'demo/boids/dist/boids.cpu.js')).href);
const BoidsLayout = await import(pathToFileURL(path.join(repoRoot, 'demo/boids/dist/boids.layout.js')).href);
assert.equal(BoidsLayout.KERNEL.pingPong, true);
assert.equal(BoidsLayout.SHADER.mode, 'ping-pong');
assert.equal(BoidsLayout.KERNEL.inItemStruct, 'Boid');
assert.equal(BoidsLayout.KERNEL.itemStruct, 'Boid');

if (hasWgpuVerify) {
  console.log(' ', runChecked(wgpuVerifyBin, ['validate', boidsWgsl]).trim());

  const boidsHtml = fs.readFileSync(path.join(repoRoot, 'demo/boids/index.html'), 'utf8');
  const boidRenderMatch = boidsHtml.match(/const RENDER_SHADER = \/\* wgsl \*\/ `([\s\S]*?)`;/);
  assert.ok(boidRenderMatch, 'Could not extract RENDER_SHADER from demo/boids/index.html');
  const boidRenderPath = path.join(tmpDir, 'boids_render.wgsl');
  fs.writeFileSync(boidRenderPath, boidRenderMatch[1]);
  console.log(' ', runChecked(wgpuVerifyBin, ['validate', boidRenderPath]).trim());

  const count = 128;
  const stride = BoidsLayout.LAYOUT.Boid.stride;
  const inBytes = new Uint8Array(count * stride);
  const inView = new DataView(inBytes.buffer);
  let seed = 9001 >>> 0;
  const rand = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < count; i++) {
    const a = rand() * Math.PI * 2;
    const sp = 0.4 + rand() * 0.5;
    BoidsLayout.packBoid(
      {
        pos: new BoidsPS.Vec2((rand() * 2 - 1) * 1.35, (rand() * 2 - 1) * 0.85),
        vel: new BoidsPS.Vec2(Math.cos(a) * sp, Math.sin(a) * sp),
        species: i % 3,
        energy: 0.35 + rand() * 0.4,
      },
      inView,
      i * stride,
    );
  }
  const boidInFile = path.join(tmpDir, 'boids_in.bin');
  fs.writeFileSync(boidInFile, inBytes);

  const cues = [
    ['Predator', new BoidsPS.Predator(new BoidsPS.Vec2(0.15, -0.1), 0.55, 4.2)],
    ['Beacon', new BoidsPS.Beacon(new BoidsPS.Vec2(-0.2, 0.2), 0.9, 2.6)],
    ['VortexCue', new BoidsPS.VortexCue(new BoidsPS.Vec2(0.0, 0.0), 2.4, 0.7)],
    ['FreeFlock', BoidsPS.FreeFlock.value],
  ];

  for (const [name, cueAdt] of cues) {
    const params = {
      cue: cueAdt,
      bounds: new BoidsPS.Vec2(1.6, 1.0),
      dt: 0.016,
      viewRadius: 0.22,
      sepRadius: 0.065,
      sepWeight: 1.85,
      alignWeight: 1.4,
      cohWeight: 1.25,
      maxSpeed: 1.05,
      minSpeed: 0.32,
    };
    const pBytes = new Uint8Array(BoidsLayout.LAYOUT.Params.stride);
    BoidsLayout.packParams(params, new DataView(pBytes.buffer), 0);
    const pFile = path.join(tmpDir, `boids_p_${name}.bin`);
    const outFile = path.join(tmpDir, `boids_out_${name}.bin`);
    fs.writeFileSync(pFile, pBytes);

    // Run 3 true ping-pong steps on Metal GPU (A -> B -> A -> B)
    const steps = 3;
    runChecked(wgpuVerifyBin, ['run-pingpong', boidsWgsl, '64', String(stride), pFile, boidInFile, outFile, String(steps)]);
    const outBytes = fs.readFileSync(outFile);
    const outView = new DataView(outBytes.buffer, outBytes.byteOffset, outBytes.byteLength);

    // Run 3 identical ping-pong steps on CPU (PureScript JS) from f32-rounded initial state
    let cpuCur = new Array(count);
    for (let i = 0; i < count; i++) {
      const u = BoidsLayout.unpackBoid(inView, i * stride);
      cpuCur[i] = {
        pos: new BoidsPS.Vec2(u.pos.value0, u.pos.value1),
        vel: new BoidsPS.Vec2(u.vel.value0, u.vel.value1),
        species: u.species,
        energy: u.energy,
      };
    }
    const stepWithParams = BoidsPS.stepBoid(params);
    for (let s = 0; s < steps; s++) {
      const stepFrame = stepWithParams(cpuCur);
      const cpuNext = new Array(count);
      for (let i = 0; i < count; i++) cpuNext[i] = stepFrame(i);
      cpuCur = cpuNext;
    }

    let maxDiff = 0;
    for (let i = 0; i < count; i++) {
      const g = BoidsLayout.unpackBoid(outView, i * stride);
      const c = cpuCur[i];
      assert.equal(g.species, c.species, `Boids species mismatch for ${name}[${i}]`);
      maxDiff = Math.max(
        maxDiff,
        Math.abs(c.pos.value0 - g.pos.value0),
        Math.abs(c.pos.value1 - g.pos.value1),
        Math.abs(c.vel.value0 - g.vel.value0),
        Math.abs(c.vel.value1 - g.vel.value1),
        Math.abs(c.energy - g.energy),
      );
    }
    assert.ok(maxDiff < 5e-4, `Boids ping-pong parity failed for ${name}: maxDiff=${maxDiff}`);
    console.log(`  PASS Boids [${name}] (${count} boids × ${steps} ping-pong steps) CPU ≡ GPU (max Δ = ${maxDiff.toExponential(2)})`);
  }

  // O(N^2) benchmark: 4,096 boids × 3 steps (50.3M pairwise interactions)
  const bCount = 4096;
  const bSteps = 3;
  const bParams = {
    cue: new BoidsPS.VortexCue(new BoidsPS.Vec2(0.0, 0.0), 2.2, 0.65),
    bounds: new BoidsPS.Vec2(1.6, 1.0),
    dt: 0.016,
    viewRadius: 0.18,
    sepRadius: 0.055,
    sepWeight: 1.85,
    alignWeight: 1.4,
    cohWeight: 1.25,
    maxSpeed: 1.05,
    minSpeed: 0.32,
  };
  const bPBytes = new Uint8Array(BoidsLayout.LAYOUT.Params.stride);
  BoidsLayout.packParams(bParams, new DataView(bPBytes.buffer), 0);
  const bPFile = path.join(tmpDir, 'boids_bench_p.bin');
  const bInFile = path.join(tmpDir, 'boids_bench_in.bin');
  const bOutFile = path.join(tmpDir, 'boids_bench_out.bin');
  fs.writeFileSync(bPFile, bPBytes);

  const bInBytes = new Uint8Array(bCount * stride);
  const bInView = new DataView(bInBytes.buffer);
  let bCpu = new Array(bCount);
  for (let i = 0; i < bCount; i++) {
    const a = (i * 2.39996) % (Math.PI * 2);
    const b = {
      pos: new BoidsPS.Vec2(((i % 64) / 32 - 1) * 1.4, (Math.floor(i / 64) / 32 - 1) * 0.9),
      vel: new BoidsPS.Vec2(Math.cos(a) * 0.6, Math.sin(a) * 0.6),
      species: i % 3,
      energy: 0.4,
    };
    bCpu[i] = b;
    BoidsLayout.packBoid(b, bInView, i * stride);
  }
  fs.writeFileSync(bInFile, bInBytes);

  const tBoidCpu0 = performance.now();
  const bStepFn = BoidsPS.stepBoid(bParams);
  for (let s = 0; s < bSteps; s++) {
    const f = bStepFn(bCpu);
    const next = new Array(bCount);
    for (let i = 0; i < bCount; i++) next[i] = f(i);
    bCpu = next;
  }
  const boidCpuMs = performance.now() - tBoidCpu0;

  const boidGpuJson = JSON.parse(
    runChecked(wgpuVerifyBin, ['run-pingpong', boidsWgsl, '64', String(stride), bPFile, bInFile, bOutFile, String(bSteps)]).trim(),
  );
  console.log(
    `  Boids Benchmark (${bCount} boids × ${bSteps} steps = ${((bCount * bCount * bSteps) / 1e6).toFixed(1)}M pairs): CPU ${boidCpuMs.toFixed(1)} ms vs GPU ${boidGpuJson.gpuMs.toFixed(2)} ms (${(boidCpuMs / boidGpuJson.gpuMs).toFixed(1)}x faster)`,
  );
}

// ---------------------------------------------------------------------------
// 7. Reaction-Diffusion 2D Compute (@workgroup_size(8, 8) + Vec2i + 9-pt Stencil)
// ---------------------------------------------------------------------------
console.log('=== [7/7] Reaction-Diffusion 2D Compute (@workgroup_size(8, 8) + CPU JS ≡ GPU Metal Parity) ===');
const rdWgsl = path.join(repoRoot, 'demo/reaction-diffusion/dist/reactiondiffusion.wgsl');
assert.ok(fs.existsSync(rdWgsl), 'demo/reaction-diffusion/dist/reactiondiffusion.wgsl missing (run npm run demo:build)');
const rdWgslText = fs.readFileSync(rdWgsl, 'utf8');
assert.ok(rdWgslText.includes('@compute @workgroup_size(8, 8)'), 'Expected 2D @workgroup_size(8, 8)');
assert.ok(rdWgslText.includes('var<uniform> u_grid: vec4<u32>'), 'Expected 2D u_grid uniform');
assert.ok(rdWgslText.includes('vec2<i32>'), 'Expected native vec2<i32> coordinates');

const RdPS = await import(pathToFileURL(path.join(repoRoot, 'demo/reaction-diffusion/dist/reactiondiffusion.cpu.js')).href);
const RdLayout = await import(pathToFileURL(path.join(repoRoot, 'demo/reaction-diffusion/dist/reactiondiffusion.layout.js')).href);
assert.equal(RdLayout.SHADER.mode, 'ping-pong-2d');
assert.equal(RdLayout.KERNEL.dimensions, 2);
assert.equal(RdLayout.KERNEL.workgroup.x, 8);
assert.equal(RdLayout.KERNEL.workgroup.y, 8);
assert.equal(RdLayout.KERNEL.gridBinding, 3);

if (hasWgpuVerify) {
  console.log(' ', runChecked(wgpuVerifyBin, ['validate', rdWgsl]).trim());

  const rdHtml = fs.readFileSync(path.join(repoRoot, 'demo/reaction-diffusion/index.html'), 'utf8');
  const rdRenderMatch = rdHtml.match(/const RENDER_SHADER = \/\* wgsl \*\/ `([\s\S]*?)`;/);
  assert.ok(rdRenderMatch, 'Could not extract RENDER_SHADER from demo/reaction-diffusion/index.html');
  const rdRenderPath = path.join(tmpDir, 'rd_render.wgsl');
  fs.writeFileSync(rdRenderPath, rdRenderMatch[1]);
  console.log(' ', runChecked(wgpuVerifyBin, ['validate', rdRenderPath]).trim());

  const N = 32;
  const total = N * N;
  const stride = RdLayout.LAYOUT.Cell.stride;
  const inBytes = new Uint8Array(total * stride);
  const inView = new DataView(inBytes.buffer);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const dx = x - 16;
      const dy = y - 16;
      const seed = dx * dx + dy * dy < 36;
      RdLayout.packCell({ u: seed ? 0.5 : 1.0, v: seed ? 0.25 : 0.0 }, inView, (y * N + x) * stride);
    }
  }
  const rdInFile = path.join(tmpDir, 'rd_in.bin');
  fs.writeFileSync(rdInFile, inBytes);

  const rdCases = [
    ['Coral+Seed', new RdPS.Coral(0.0545, 0.062), new RdPS.SeedBrush(new RdPS.Vec2i(10, 14), 5.0)],
    ['Mitosis', new RdPS.Mitosis(0.0367, 0.0649), RdPS.NoBrush.value],
    ['Fingerprint+Erase', new RdPS.Fingerprint(0.029, 0.057), new RdPS.EraseBrush(new RdPS.Vec2i(16, 16), 4.0)],
    ['Solitons', new RdPS.Solitons(0.030, 0.062), RdPS.NoBrush.value],
  ];

  for (const [label, regimeAdt, brushAdt] of rdCases) {
    const params = { regime: regimeAdt, brush: brushAdt, diffU: 1.0, diffV: 0.5, dt: 1.0 };
    const pBytes = new Uint8Array(RdLayout.LAYOUT.Params.stride);
    RdLayout.packParams(params, new DataView(pBytes.buffer), 0);
    const slug = label.replace(/[^a-zA-Z0-9]+/g, '_');
    const pFile = path.join(tmpDir, `rd_p_${slug}.bin`);
    const outFile = path.join(tmpDir, `rd_out_${slug}.bin`);
    fs.writeFileSync(pFile, pBytes);

    const steps = 4;
    runChecked(wgpuVerifyBin, ['run-pingpong-2d', rdWgsl, '8', '8', String(N), String(N), String(stride), pFile, rdInFile, outFile, String(steps)]);
    const outBytes = fs.readFileSync(outFile);
    const outView = new DataView(outBytes.buffer, outBytes.byteOffset, outBytes.byteLength);

    let cpuCur = new Array(total);
    for (let i = 0; i < total; i++) cpuCur[i] = RdLayout.unpackCell(inView, i * stride);
    const dims = new RdPS.Vec2i(N, N);
    const stepP = RdPS.stepCell(params);
    for (let s = 0; s < steps; s++) {
      const f = stepP(cpuCur);
      const next = new Array(total);
      for (let y = 0; y < N; y++) {
        for (let x = 0; x < N; x++) next[y * N + x] = f(new RdPS.Vec2i(x, y))(dims);
      }
      cpuCur = next;
    }

    let maxDiff = 0;
    for (let i = 0; i < total; i++) {
      const g = RdLayout.unpackCell(outView, i * stride);
      const c = cpuCur[i];
      maxDiff = Math.max(maxDiff, Math.abs(c.u - g.u), Math.abs(c.v - g.v));
    }
    assert.ok(maxDiff < 1e-4, `Reaction-Diffusion 2D parity failed for ${label}: maxDiff=${maxDiff}`);
    console.log(`  PASS Reaction-Diffusion [${label}] (${N}x${N} × ${steps} steps) CPU ≡ GPU (max Δ = ${maxDiff.toExponential(2)})`);
  }

  // 2D Stencil Benchmark: 256x256 × 12 substeps (786k 9-point stencils) CPU vs Metal GPU
  const B = 256;
  const bTotal = B * B;
  const bSteps = 12;
  const bParams = { regime: new RdPS.Coral(0.0545, 0.062), brush: RdPS.NoBrush.value, diffU: 1.0, diffV: 0.5, dt: 1.0 };
  const bPBytes = new Uint8Array(RdLayout.LAYOUT.Params.stride);
  RdLayout.packParams(bParams, new DataView(bPBytes.buffer), 0);
  const bPFile = path.join(tmpDir, 'rd_bench_p.bin');
  const bInFile = path.join(tmpDir, 'rd_bench_in.bin');
  const bOutFile = path.join(tmpDir, 'rd_bench_out.bin');
  fs.writeFileSync(bPFile, bPBytes);

  const bInBytes = new Uint8Array(bTotal * stride);
  const bInView = new DataView(bInBytes.buffer);
  let bCpu = new Array(bTotal);
  for (let y = 0; y < B; y++) {
    for (let x = 0; x < B; x++) {
      const seed = Math.abs(x - 128) < 12 && Math.abs(y - 128) < 12;
      const cell = { u: seed ? 0.5 : 1.0, v: seed ? 0.25 : 0.0 };
      bCpu[y * B + x] = cell;
      RdLayout.packCell(cell, bInView, (y * B + x) * stride);
    }
  }
  fs.writeFileSync(bInFile, bInBytes);

  const tRdCpu0 = performance.now();
  const dimsB = new RdPS.Vec2i(B, B);
  const rdStepP = RdPS.stepCell(bParams);
  for (let s = 0; s < bSteps; s++) {
    const f = rdStepP(bCpu);
    const next = new Array(bTotal);
    for (let y = 0; y < B; y++) {
      for (let x = 0; x < B; x++) next[y * B + x] = f(new RdPS.Vec2i(x, y))(dimsB);
    }
    bCpu = next;
  }
  const rdCpuMs = performance.now() - tRdCpu0;

  const rdGpuJson = JSON.parse(
    runChecked(wgpuVerifyBin, ['run-pingpong-2d', rdWgsl, '8', '8', String(B), String(B), String(stride), bPFile, bInFile, bOutFile, String(bSteps)]).trim(),
  );
  console.log(
    `  Reaction-Diffusion Benchmark (${B}x${B} × ${bSteps} substeps = ${((bTotal * bSteps) / 1e3).toFixed(0)}k stencils): CPU ${rdCpuMs.toFixed(1)} ms vs GPU ${rdGpuJson.gpuMs.toFixed(2)} ms (${(rdCpuMs / rdGpuJson.gpuMs).toFixed(1)}x faster)`,
  );
}

console.log('\nALL PURWGSL TESTS PASSED!');
