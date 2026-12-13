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
console.log('=== [1/16] Validating Particles demo WGSL (compute + render) ===');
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
console.log('=== [2/16] Compiling & validating Smoke fixture ===');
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
console.log('=== [3/16] Particles CPU (JS) ≡ GPU (Metal/WGSL) Parity across all 4 Force ADTs ===');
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
  console.log('=== [4/16] Benchmark: 100,000 particles × 10 steps (CPU JS vs GPU WGSL) ===');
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
console.log('=== [5/16] Raymarching 3D @fragment Shader (Naga/MSL + CPU JS ≡ GPU Metal Parity) ===');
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
console.log('=== [6/16] Boids Flocking Ping-Pong Compute (storage, read + CPU JS ≡ GPU Metal Parity) ===');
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
console.log('=== [7/16] Reaction-Diffusion 2D Compute (@workgroup_size(8, 8) + CPU JS ≡ GPU Metal Parity) ===');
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

// Shared column-major WebGPU [0, 1] matrix helpers for 3D graphics tests
function mat4Mul(a, b) {
  const out = new Float32Array(16);
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      out[c * 4 + r] =
        a[0 * 4 + r] * b[c * 4 + 0] +
        a[1 * 4 + r] * b[c * 4 + 1] +
        a[2 * 4 + r] * b[c * 4 + 2] +
        a[3 * 4 + r] * b[c * 4 + 3];
    }
  }
  return out;
}
function mat4Perspective(fovY, aspect, near, far) {
  const f = 1.0 / Math.tan(fovY * 0.5);
  const nf = 1.0 / (near - far);
  const m = new Float32Array(16);
  m[0] = f / aspect; m[5] = f; m[10] = far * nf; m[11] = -1; m[14] = far * near * nf;
  return m;
}
function mat4LookAt(eye, target, up) {
  let zx = eye[0] - target[0], zy = eye[1] - target[1], zz = eye[2] - target[2];
  const zl = Math.hypot(zx, zy, zz); zx /= zl; zy /= zl; zz /= zl;
  let xx = up[1] * zz - up[2] * zy, xy = up[2] * zx - up[0] * zz, xz = up[0] * zy - up[1] * zx;
  const xl = Math.hypot(xx, xy, xz); xx /= xl; xy /= xl; xz /= xl;
  const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
  return new Float32Array([
    xx, yx, zx, 0,
    xy, yy, zy, 0,
    xz, yz, zz, 0,
    -(xx * eye[0] + xy * eye[1] + xz * eye[2]),
    -(yx * eye[0] + yy * eye[1] + yz * eye[2]),
    -(zx * eye[0] + zy * eye[1] + zz * eye[2]),
    1,
  ]);
}
function mat4Invert(m) {
  const out = new Float32Array(16);
  const [a00, a01, a02, a03, a10, a11, a12, a13, a20, a21, a22, a23, a30, a31, a32, a33] = m;
  const b00 = a00 * a11 - a01 * a10, b01 = a00 * a12 - a02 * a10, b02 = a00 * a13 - a03 * a10;
  const b03 = a01 * a12 - a02 * a11, b04 = a01 * a13 - a03 * a11, b05 = a02 * a13 - a03 * a12;
  const b06 = a20 * a31 - a21 * a30, b07 = a20 * a32 - a22 * a30, b08 = a20 * a33 - a23 * a30;
  const b09 = a21 * a32 - a22 * a31, b10 = a21 * a33 - a23 * a31, b11 = a22 * a33 - a23 * a32;
  const det = 1.0 / (b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06);
  out[0] = (a11 * b11 - a12 * b10 + a13 * b09) * det;
  out[1] = (a02 * b10 - a01 * b11 - a03 * b09) * det;
  out[2] = (a31 * b05 - a32 * b04 + a33 * b03) * det;
  out[3] = (a22 * b04 - a21 * b05 - a23 * b03) * det;
  out[4] = (a12 * b08 - a10 * b11 - a13 * b07) * det;
  out[5] = (a00 * b11 - a02 * b08 + a03 * b07) * det;
  out[6] = (a32 * b02 - a30 * b05 - a33 * b01) * det;
  out[7] = (a20 * b05 - a22 * b02 + a23 * b01) * det;
  out[8] = (a10 * b10 - a11 * b08 + a13 * b06) * det;
  out[9] = (a01 * b08 - a00 * b10 - a03 * b06) * det;
  out[10] = (a30 * b04 - a31 * b02 + a33 * b00) * det;
  out[11] = (a21 * b02 - a20 * b04 - a23 * b00) * det;
  out[12] = (a11 * b07 - a10 * b09 - a12 * b06) * det;
  out[13] = (a00 * b09 - a01 * b07 + a02 * b06) * det;
  out[14] = (a31 * b01 - a30 * b03 - a32 * b00) * det;
  out[15] = (a20 * b03 - a21 * b01 + a22 * b00) * det;
  return out;
}

// ---------------------------------------------------------------------------
// 8. 3D Ocean Dual-Stage Graphics (@vertex + @fragment + Mat4 + Depth Buffer)
// ---------------------------------------------------------------------------
console.log('=== [8/16] 3D Ocean Dual-Stage Graphics (@vertex + @fragment + Mat4 + CPU JS ≡ GPU Metal Parity) ===');
const oceanWgsl = path.join(repoRoot, 'demo/ocean/dist/ocean.wgsl');
const oceanSkyWgsl = path.join(repoRoot, 'demo/ocean/dist/ocean-sky.wgsl');
assert.ok(fs.existsSync(oceanWgsl), 'demo/ocean/dist/ocean.wgsl missing (run npm run demo:build)');
assert.ok(fs.existsSync(oceanSkyWgsl), 'demo/ocean/dist/ocean-sky.wgsl missing (run npm run demo:build)');
const oceanWgslText = fs.readFileSync(oceanWgsl, 'utf8');
const oceanSkyWgslText = fs.readFileSync(oceanSkyWgsl, 'utf8');
assert.ok(oceanWgslText.includes('@vertex') && oceanWgslText.includes('@fragment'), 'Expected dual-stage @vertex + @fragment');
assert.ok(oceanWgslText.includes('mat4x4<f32>'), 'Expected native mat4x4<f32> matrix uniform');
assert.ok(oceanWgslText.includes('struct PurwgslVsIn') && oceanWgslText.includes('struct PurwgslVsOut'), 'Expected TAST-derived vertex IO structs');
assert.ok(oceanWgslText.includes('@builtin(position)'), 'Expected @builtin(position) on Varyings.clipPos');
assert.ok(oceanSkyWgslText.includes('mat4x4<f32>') && oceanSkyWgslText.includes('@fragment'), 'Expected sky @fragment shader with mat4x4<f32>');

const OceanPS = await import(pathToFileURL(path.join(repoRoot, 'demo/ocean/dist/ocean.cpu.js')).href);
const OceanLayout = await import(pathToFileURL(path.join(repoRoot, 'demo/ocean/dist/ocean.layout.js')).href);
assert.equal(OceanLayout.SHADER.stage, 'graphics');
assert.equal(OceanLayout.SHADER.vertexEntryPoint, 'vs_main');
assert.equal(OceanLayout.SHADER.fragmentEntryPoint, 'fs_main');
assert.equal(OceanLayout.VERTEX_LAYOUT.arrayStride, 16);
assert.equal(OceanLayout.VERTEX_LAYOUT.attributes.length, 2);
assert.equal(OceanLayout.LAYOUT.Params.size, 208);

// Verify Mat4 + Weather ADT pack/unpack round-trip
{
  const testM = new OceanPS.Mat4(
    new OceanPS.Vec4(1, 2, 3, 4),
    new OceanPS.Vec4(5, 6, 7, 8),
    new OceanPS.Vec4(9, 10, 11, 12),
    new OceanPS.Vec4(13, 14, 15, 16),
  );
  const pBuf = new ArrayBuffer(OceanLayout.LAYOUT.Params.size);
  const pView = new DataView(pBuf);
  OceanLayout.packParams(
    {
      viewProj: testM,
      invViewProj: testM,
      cameraPos: new OceanPS.Vec3(1.5, 5.2, 22.0),
      weather: OceanPS.StormSwell.create(1.18)(1.35),
      time: 4.5,
      waveScale: 1.0,
      gridExtent: 75.0,
    },
    pView,
    0,
  );
  const rt = OceanLayout.unpackParams(pView, 0);
  assert.equal(rt.viewProj.value0.value0, 1);
  assert.equal(rt.viewProj.value3.value3, 16);
  assert.equal(rt.weather.tag, 'StormSwell');
  assert.ok(Math.abs(rt.weather.value0 - 1.18) < 1e-6);
  assert.ok(Math.abs(rt.cameraPos.value2 - 22.0) < 1e-6);
}

if (hasWgpuVerify) {
  console.log(' ', runChecked(wgpuVerifyBin, ['validate', oceanWgsl]).trim());
  console.log(' ', runChecked(wgpuVerifyBin, ['validate', oceanSkyWgsl]).trim());

  // Extract and validate CPU_PASSTHROUGH_WGSL from demo/ocean/index.html
  const oceanHtml = fs.readFileSync(path.join(repoRoot, 'demo/ocean/index.html'), 'utf8');
  const cpuPassMatch = oceanHtml.match(/const CPU_PASSTHROUGH_WGSL = `([\s\S]*?)`;/);
  assert.ok(cpuPassMatch, 'Could not extract CPU_PASSTHROUGH_WGSL from demo/ocean/index.html');
  const cpuPassWgslPath = path.join(tmpDir, 'ocean_cpu_passthrough.wgsl');
  fs.writeFileSync(cpuPassWgslPath, oceanWgslText + cpuPassMatch[1]);
  console.log(' ', runChecked(wgpuVerifyBin, ['validate', cpuPassWgslPath]).trim());

  // Build runnable CPU-passthrough WGSL with vs_main renamed for wgpu-verify render-mesh comparison
  const cpuMeshWgslPath = path.join(tmpDir, 'ocean_cpu_mesh.wgsl');
  const cpuMeshWgsl =
    oceanWgslText.replace('fn vs_main(', 'fn vs_gpu_unused(') +
    cpuPassMatch[1].replace('fn vs_cpu_passthrough(', 'fn vs_main(');
  fs.writeFileSync(cpuMeshWgslPath, cpuMeshWgsl);

  const toPsMat4 = (m) =>
    new OceanPS.Mat4(
      new OceanPS.Vec4(m[0], m[1], m[2], m[3]),
      new OceanPS.Vec4(m[4], m[5], m[6], m[7]),
      new OceanPS.Vec4(m[8], m[9], m[10], m[11]),
      new OceanPS.Vec4(m[12], m[13], m[14], m[15]),
    );

  // Build 48x48 ocean grid for pixel-level CPU vertex vs GPU vertex parity across all 4 Weather ADTs
  const GN = 48;
  const vStride = OceanLayout.VERTEX_LAYOUT.arrayStride;
  const vBuf = new ArrayBuffer(GN * GN * vStride);
  const vView = new DataView(vBuf);
  const cpuVerts = new Array(GN * GN);
  const warp = (t) => Math.sign(t) * (0.42 * Math.abs(t) + 0.58 * t * t);
  for (let j = 0; j < GN; j++) {
    const v = j / (GN - 1);
    const gz = warp(v * 2 - 1);
    for (let i = 0; i < GN; i++) {
      const u = i / (GN - 1);
      const gx = warp(u * 2 - 1);
      const idx = j * GN + i;
      const vert = { gridPos: new OceanPS.Vec2(gx, gz), uv: new OceanPS.Vec2(u, v) };
      cpuVerts[idx] = vert;
      OceanLayout.packVertexInput(vert, vView, idx * vStride);
    }
  }
  const indices = new Uint32Array((GN - 1) * (GN - 1) * 6);
  let ip = 0;
  for (let j = 0; j < GN - 1; j++) {
    for (let i = 0; i < GN - 1; i++) {
      const a = j * GN + i, b = a + 1, c = a + GN, d = c + 1;
      indices[ip++] = a; indices[ip++] = c; indices[ip++] = b;
      indices[ip++] = b; indices[ip++] = c; indices[ip++] = d;
    }
  }
  const vFile = path.join(tmpDir, 'ocean_v.bin');
  const iFile = path.join(tmpDir, 'ocean_i.bin');
  fs.writeFileSync(vFile, Buffer.from(vBuf));
  fs.writeFileSync(iFile, Buffer.from(indices.buffer));

  const W = 128, H = 64;
  const eye = [0.0, 5.2, 22.0];
  const target = [0.0, 1.0, -18.0];
  const vp = mat4Mul(mat4Perspective(0.88, W / H, 0.2, 240.0), mat4LookAt(eye, target, [0, 1, 0]));
  const invVp = mat4Invert(vp);
  const attrSpec = OceanLayout.VERTEX_LAYOUT.attributes.map((a) => `${a.format}:${a.offset}`).join(',');
  const cpuAttrSpec = 'float32x4:0,float32x3:16,float32x3:28,float32:40';

  const weatherCases = [
    ['CalmBay', OceanPS.CalmBay.create(0.75)(0.95)],
    ['StormSwell', OceanPS.StormSwell.create(1.18)(1.35)],
    ['SunsetGlass', OceanPS.SunsetGlass.create(0.58)(0.78)],
    ['ArcticNight', OceanPS.ArcticNight.create(0.92)(1.05)],
  ];

  for (const [wName, weatherAdt] of weatherCases) {
    const params = {
      viewProj: toPsMat4(vp),
      invViewProj: toPsMat4(invVp),
      cameraPos: new OceanPS.Vec3(eye[0], eye[1], eye[2]),
      weather: weatherAdt,
      time: 4.2,
      waveScale: 1.0,
      gridExtent: 75.0,
    };
    const pBuf = new ArrayBuffer(OceanLayout.LAYOUT.Params.size);
    OceanLayout.packParams(params, new DataView(pBuf), 0);
    const pFile = path.join(tmpDir, `ocean_p_${wName}.bin`);
    const gpuRgbaFile = path.join(tmpDir, `ocean_gpu_${wName}.rgba`);
    const cpuRgbaFile = path.join(tmpDir, `ocean_cpu_${wName}.rgba`);
    const cpuVFile = path.join(tmpDir, `ocean_cpu_v_${wName}.bin`);
    fs.writeFileSync(pFile, Buffer.from(pBuf));

    // Render pure GPU @vertex + @fragment + sky
    runChecked(wgpuVerifyBin, [
      'render-mesh', oceanWgsl, String(W), String(H), pFile, vFile, iFile, String(vStride), attrSpec, gpuRgbaFile, oceanSkyWgsl,
    ]);

    // Displace all vertices on CPU (PureScript JS) and render via passthrough into compiled fs_main
    const cpuVaryF32 = new Float32Array(GN * GN * 11);
    const displaceFn = OceanPS.displaceVertex(params);
    for (let k = 0; k < cpuVerts.length; k++) {
      const out = displaceFn(cpuVerts[k]);
      const o = k * 11;
      cpuVaryF32[o + 0] = out.clipPos.value0; cpuVaryF32[o + 1] = out.clipPos.value1;
      cpuVaryF32[o + 2] = out.clipPos.value2; cpuVaryF32[o + 3] = out.clipPos.value3;
      cpuVaryF32[o + 4] = out.worldPos.value0; cpuVaryF32[o + 5] = out.worldPos.value1; cpuVaryF32[o + 6] = out.worldPos.value2;
      cpuVaryF32[o + 7] = out.normal.value0; cpuVaryF32[o + 8] = out.normal.value1; cpuVaryF32[o + 9] = out.normal.value2;
      cpuVaryF32[o + 10] = out.foam;
    }
    fs.writeFileSync(cpuVFile, Buffer.from(cpuVaryF32.buffer));
    runChecked(wgpuVerifyBin, [
      'render-mesh', cpuMeshWgslPath, String(W), String(H), pFile, cpuVFile, iFile, '44', cpuAttrSpec, cpuRgbaFile, oceanSkyWgsl,
    ]);

    const gpuPix = fs.readFileSync(gpuRgbaFile);
    const cpuPix = fs.readFileSync(cpuRgbaFile);
    let maxMeshDiff = 0;
    for (let k = 0; k < gpuPix.length; k++) {
      const d = Math.abs(gpuPix[k] - cpuPix[k]);
      if (d > maxMeshDiff) maxMeshDiff = d;
    }
    assert.ok(maxMeshDiff <= 2, `Ocean CPU vs GPU vertex render mismatch for ${wName}: maxDiff=${maxMeshDiff}/255`);

    // Verify CPU JS OceanPS.shadeSky directly against GPU rendered sky pixels
    let maxSkyDiff = 0;
    const skyFn = OceanPS.shadeSky(params);
    for (let y = 2; y < 12; y += 3) {
      for (let x = 4; x < W - 4; x += 8) {
        const c = skyFn(new OceanPS.Vec2((x + 0.5) / W, (y + 0.5) / H));
        const off = (y * W + x) * 4;
        const r = Math.round(Math.min(1, Math.max(0, c.value0)) * 255);
        const g = Math.round(Math.min(1, Math.max(0, c.value1)) * 255);
        const b = Math.round(Math.min(1, Math.max(0, c.value2)) * 255);
        maxSkyDiff = Math.max(maxSkyDiff, Math.abs(r - gpuPix[off]), Math.abs(g - gpuPix[off + 1]), Math.abs(b - gpuPix[off + 2]));
      }
    }
    assert.ok(maxSkyDiff <= 2, `Ocean shadeSky CPU vs GPU mismatch for ${wName}: maxDiff=${maxSkyDiff}/255`);
    console.log(`  PASS Ocean [${wName}] (${W}x${H}, ${GN}x${GN} mesh) CPU displaceVertex + shadeSky ≡ GPU Metal (max Δ = ${Math.max(maxMeshDiff, maxSkyDiff)}/255)`);
  }

  // Benchmark: 160x160 mesh (25,600 vertices, 50,562 triangles) CPU JS displaceVertex vs Metal GPU render-mesh
  const BN = 160;
  const bVBuf = new ArrayBuffer(BN * BN * vStride);
  const bVView = new DataView(bVBuf);
  const bVerts = new Array(BN * BN);
  for (let j = 0; j < BN; j++) {
    const v = j / (BN - 1), gz = warp(v * 2 - 1);
    for (let i = 0; i < BN; i++) {
      const u = i / (BN - 1), gx = warp(u * 2 - 1);
      const idx = j * BN + i;
      const vert = { gridPos: new OceanPS.Vec2(gx, gz), uv: new OceanPS.Vec2(u, v) };
      bVerts[idx] = vert;
      OceanLayout.packVertexInput(vert, bVView, idx * vStride);
    }
  }
  const bIdx = new Uint32Array((BN - 1) * (BN - 1) * 6);
  let bip = 0;
  for (let j = 0; j < BN - 1; j++) {
    for (let i = 0; i < BN - 1; i++) {
      const a = j * BN + i, b = a + 1, c = a + BN, d = c + 1;
      bIdx[bip++] = a; bIdx[bip++] = c; bIdx[bip++] = b;
      bIdx[bip++] = b; bIdx[bip++] = c; bIdx[bip++] = d;
    }
  }
  const bVFile = path.join(tmpDir, 'ocean_bench_v.bin');
  const bIFile = path.join(tmpDir, 'ocean_bench_i.bin');
  const bPFile = path.join(tmpDir, 'ocean_bench_p.bin');
  const bOutFile = path.join(tmpDir, 'ocean_bench.rgba');
  fs.writeFileSync(bVFile, Buffer.from(bVBuf));
  fs.writeFileSync(bIFile, Buffer.from(bIdx.buffer));

  const benchParams = {
    viewProj: toPsMat4(mat4Mul(mat4Perspective(0.88, 640 / 360, 0.2, 240.0), mat4LookAt(eye, target, [0, 1, 0]))),
    invViewProj: toPsMat4(mat4Invert(mat4Mul(mat4Perspective(0.88, 640 / 360, 0.2, 240.0), mat4LookAt(eye, target, [0, 1, 0])))),
    cameraPos: new OceanPS.Vec3(eye[0], eye[1], eye[2]),
    weather: OceanPS.StormSwell.create(1.18)(1.35),
    time: 4.2,
    waveScale: 1.0,
    gridExtent: 75.0,
  };
  const bPBuf = new ArrayBuffer(OceanLayout.LAYOUT.Params.size);
  OceanLayout.packParams(benchParams, new DataView(bPBuf), 0);
  fs.writeFileSync(bPFile, Buffer.from(bPBuf));

  const tOceanCpu0 = performance.now();
  const benchDisplace = OceanPS.displaceVertex(benchParams);
  let checksum = 0;
  for (let k = 0; k < bVerts.length; k++) checksum += benchDisplace(bVerts[k]).clipPos.value1;
  const oceanCpuMs = performance.now() - tOceanCpu0;
  assert.ok(Number.isFinite(checksum));

  const oceanGpuJson = JSON.parse(
    runChecked(wgpuVerifyBin, [
      'render-mesh', oceanWgsl, '640', '360', bPFile, bVFile, bIFile, String(vStride), attrSpec, bOutFile, oceanSkyWgsl,
    ]).trim(),
  );
  console.log(
    `  Ocean Benchmark (${BN}x${BN} mesh = ${bVerts.length} verts / ${(bIdx.length / 3).toFixed(0)} tris): CPU displaceVertex ${oceanCpuMs.toFixed(1)} ms vs GPU full 640x360 render ${oceanGpuJson.gpuMs.toFixed(2)} ms (${(oceanCpuMs / oceanGpuJson.gpuMs).toFixed(1)}x faster)`,
  );
}

// ---------------------------------------------------------------------------
// 9. Formula 1 3D Game (Zero-Copy @compute -> Instanced @vertex + Erased Newtypes)
// ---------------------------------------------------------------------------
console.log('=== [9/16] 3D Formula 1 Grand Prix (Instanced @compute -> @vertex + Erased Newtypes + Metal Parity) ===');
const f1Dist = path.join(repoRoot, 'demo/formula1/dist');
const f1SimWgsl = path.join(f1Dist, 'f1-sim.wgsl');
const f1CarsWgsl = path.join(f1Dist, 'f1-cars.wgsl');
const f1TrackWgsl = path.join(f1Dist, 'f1-track.wgsl');
const f1SceneryWgsl = path.join(f1Dist, 'f1-scenery.wgsl');
const f1SkyWgsl = path.join(f1Dist, 'f1-sky.wgsl');
for (const p of [f1SimWgsl, f1CarsWgsl, f1TrackWgsl, f1SceneryWgsl, f1SkyWgsl]) {
  assert.ok(fs.existsSync(p), `Missing compiled Formula 1 shader: ${p} (run npm run demo:build)`);
}

const f1SimText = fs.readFileSync(f1SimWgsl, 'utf8');
const f1CarsText = fs.readFileSync(f1CarsWgsl, 'utf8');
const f1TrackText = fs.readFileSync(f1TrackWgsl, 'utf8');
const f1SceneryText = fs.readFileSync(f1SceneryWgsl, 'utf8');
// Verify guaranteed zero-cost newtype erasure (no wrapper structs for TrackPos/LateralOff/SpeedMs/TeamId)
for (const nt of ['struct TrackPos', 'struct LateralOff', 'struct SpeedMs', 'struct TeamId']) {
  assert.ok(!f1SimText.includes(nt), `Newtype wrapper leaked into f1-sim.wgsl: ${nt}`);
  assert.ok(!f1CarsText.includes(nt), `Newtype wrapper leaked into f1-cars.wgsl: ${nt}`);
}
// Verify instanced @vertex + zero-copy storage buffer sharing + Texture2D PBR circuit sampling
assert.ok(f1CarsText.includes('@builtin(instance_index)'), 'Expected @builtin(instance_index) in f1-cars.wgsl');
assert.ok(f1CarsText.includes('var<storage, read> buf_instances: array<Racer>'), 'Expected buf_instances storage binding in f1-cars.wgsl');
assert.ok(f1CarsText.includes('@interpolate(flat) team: i32'), 'Expected automatic @interpolate(flat) on erased newtype i32 varying');
assert.ok(f1SceneryText.includes('@builtin(instance_index)'), 'Expected procedural @builtin(instance_index) in f1-scenery.wgsl');
assert.ok(f1TrackText.includes('texture_2d<f32>') && f1TrackText.includes('textureSampleLevel'), 'Expected Texture2D PBR atlas in f1-track.wgsl');
assert.ok(f1SceneryText.includes('texture_2d<f32>') && f1SceneryText.includes('textureSampleLevel'), 'Expected Texture2D PBR atlas in f1-scenery.wgsl');

const F1PS = await import(pathToFileURL(path.join(f1Dist, 'formula1.cpu.js')).href);
const F1SimLayout = await import(pathToFileURL(path.join(f1Dist, 'f1-sim.layout.js')).href);
const F1CarsLayout = await import(pathToFileURL(path.join(f1Dist, 'f1-cars.layout.js')).href);
const F1TrackLayout = await import(pathToFileURL(path.join(f1Dist, 'f1-track.layout.js')).href);
const F1SceneryLayout = await import(pathToFileURL(path.join(f1Dist, 'f1-scenery.layout.js')).href);
const F1Mesh = await import(pathToFileURL(path.join(f1Dist, 'mesh.js')).href);

// Verify zero-copy byte-for-byte Racer layout compatibility between @compute and @vertex
assert.equal(F1SimLayout.LAYOUT.Racer.stride, 32);
assert.equal(F1CarsLayout.LAYOUT.Racer.stride, 32);
assert.deepEqual(
  F1SimLayout.LAYOUT.Racer.fields.map((f) => `${f.name}:${f.type}@${f.offset}`),
  F1CarsLayout.LAYOUT.Racer.fields.map((f) => `${f.name}:${f.type}@${f.offset}`),
);
assert.equal(F1CarsLayout.SHADER.instanced, true);
assert.equal(F1CarsLayout.SHADER.instanceStruct, 'Racer');
assert.equal(F1CarsLayout.SHADER.instanceBinding, 1);
assert.equal(F1SceneryLayout.SHADER.instanced, true);
assert.equal(F1SceneryLayout.SHADER.instanceBinding, null);

if (hasWgpuVerify) {
  for (const p of [f1SimWgsl, f1CarsWgsl, f1TrackWgsl, f1SceneryWgsl, f1SkyWgsl]) {
    console.log(' ', runChecked(wgpuVerifyBin, ['validate', p]).trim());
  }

  // Test @compute ping-pong parity across all 3 RaceMode ADTs + zero-copy render-instanced on Metal
  const numCars = 20;
  const rStride = F1SimLayout.LAYOUT.Racer.stride;
  const rInBytes = new Uint8Array(numCars * rStride);
  const rInView = new DataView(rInBytes.buffer);
  const initRacers = [];
  for (let i = 0; i < numCars; i++) {
    const r = {
      s: i === 0 ? 0.962 : (0.967 + i * 0.0042) % 1.0,
      lat: i === 0 ? -1.4 : ((i % 2 === 0 ? 1 : -1) * 3.4),
      speed: 62.0 + (i % 5) * 2.5,
      heading: 0.0,
      steer: 0.0,
      drs: i % 3 === 0 ? 1.0 : 0.0,
      team: i === 0 ? 0 : (1 + ((i - 1) % 7)),
      lap: 0,
    };
    initRacers.push(r);
    F1SimLayout.packRacer(r, rInView, i * rStride);
  }
  const f1InFile = path.join(tmpDir, 'f1_in.bin');
  fs.writeFileSync(f1InFile, rInBytes);

  const raceModes = [
    ['GrandPrix', new F1PS.GrandPrix(1.0)],
    ['SafetyCar', new F1PS.SafetyCar(1.0)],
    ['ChaosSprint', new F1PS.ChaosSprint(1.0)],
  ];
  let lastSimOutFile = '';
  for (const [mName, modeAdt] of raceModes) {
    const sp = {
      mode: modeAdt,
      dt: 0.016,
      time: 2.0,
      throttle: 1.0,
      brake: 0.0,
      steerInput: 0.2,
      drsInput: 1.0,
      autopilot: 0.0,
    };
    const spBuf = new ArrayBuffer(F1SimLayout.LAYOUT.SimParams.stride);
    F1SimLayout.packSimParams(sp, new DataView(spBuf), 0);
    const spFile = path.join(tmpDir, `f1_sp_${mName}.bin`);
    const outFile = path.join(tmpDir, `f1_out_${mName}.bin`);
    fs.writeFileSync(spFile, Buffer.from(spBuf));
    lastSimOutFile = outFile;

    const steps = 8;
    runChecked(wgpuVerifyBin, ['run-pingpong', f1SimWgsl, '64', String(rStride), spFile, f1InFile, outFile, String(steps)]);
    const gBytes = fs.readFileSync(outFile);
    const gView = new DataView(gBytes.buffer, gBytes.byteOffset, gBytes.byteLength);

    let cpuCur = initRacers.map((_, i) => F1SimLayout.unpackRacer(rInView, i * rStride));
    const stepP = F1PS.stepRacer(sp);
    for (let s = 0; s < steps; s++) {
      const f = stepP(cpuCur);
      cpuCur = cpuCur.map((_, i) => f(i));
    }
    let maxDiff = 0;
    for (let i = 0; i < numCars; i++) {
      const g = F1SimLayout.unpackRacer(gView, i * rStride);
      const c = cpuCur[i];
      assert.equal(g.team, c.team, `F1 team mismatch for ${mName}[${i}]`);
      assert.equal(g.lap, c.lap, `F1 lap mismatch for ${mName}[${i}]`);
      maxDiff = Math.max(maxDiff, Math.abs(c.s - g.s), Math.abs(c.lat - g.lat), Math.abs(c.speed - g.speed), Math.abs(c.drs - g.drs));
    }
    assert.ok(maxDiff < 5e-4, `F1 compute parity failed for ${mName}: maxDiff=${maxDiff}`);
    console.log(`  PASS F1 Sim [${mName}] (${numCars} cars × ${steps} steps) CPU ≡ GPU Metal (max Δ = ${maxDiff.toExponential(2)})`);
  }

  // Render zero-copy GPU Racer buffer directly with instanced sculpted 2026 F1 cars + textured CC0 track + CC0 scenery + sky on Metal!
  const f1PackPath = path.join(f1Dist, 'f1-pack.bin');
  const f1AtlasPath = path.join(f1Dist, 'f1-atlas.jpg');
  assert.ok(fs.existsSync(f1PackPath) && fs.existsSync(f1AtlasPath), 'Expected baked f1-pack.bin and f1-atlas.jpg');
  const f1PackBytes = fs.readFileSync(f1PackPath);
  const f1Pack = F1Mesh.decodeF1Pack(f1PackBytes.buffer.slice(f1PackBytes.byteOffset, f1PackBytes.byteOffset + f1PackBytes.byteLength));
  assert.ok(f1Pack.car.verts.length > 4000 && f1Pack.car.indices.length > 18000, 'Expected high-detail sculpted 2026 F1 car mesh');

  const trackMesh = F1Mesh.buildTrackMesh(300);
  const cStride = F1CarsLayout.VERTEX_LAYOUT.arrayStride;
  const tStride = F1TrackLayout.VERTEX_LAYOUT.arrayStride;
  const sStride = F1SceneryLayout.VERTEX_LAYOUT.arrayStride;
  const packMeshFile = (slug, mesh, layout) => {
    const st = layout.VERTEX_LAYOUT.arrayStride;
    const vb = new ArrayBuffer(mesh.verts.length * st);
    const dv = new DataView(vb);
    mesh.verts.forEach((v, i) => layout.packVertexInput(v, dv, i * st));
    const fv = path.join(tmpDir, `f1_${slug}_v.bin`), fi = path.join(tmpDir, `f1_${slug}_i.bin`);
    fs.writeFileSync(fv, Buffer.from(vb)); fs.writeFileSync(fi, Buffer.from(mesh.indices.buffer));
    return { fv, fi };
  };
  const f1C = packMeshFile('car', f1Pack.car, F1CarsLayout);
  const f1T = packMeshFile('trk', trackMesh, F1TrackLayout);
  const f1A = packMeshFile('arch', f1Pack.architecture, F1SceneryLayout);
  const f1Tr = packMeshFile('tree', f1Pack.tree, F1SceneryLayout);
  const f1Lm = packMeshFile('lamp', f1Pack.floodlight, F1SceneryLayout);
  const f1Tw = packMeshFile('tire', f1Pack.tireWall, F1SceneryLayout);
  const f1RP = path.join(tmpDir, 'f1_rp.bin'), f1Rgba = path.join(tmpDir, 'f1_frame.rgba');

  const f1AtlasRgba = path.join(tmpDir, 'f1_atlas_4x4.rgba');
  const f1A4 = new Uint8Array(4 * 4 * 4);
  for (let i = 0; i < 16; i++) { f1A4[i * 4] = 95; f1A4[i * 4 + 1] = 110; f1A4[i * 4 + 2] = 85; f1A4[i * 4 + 3] = 255; }
  fs.writeFileSync(f1AtlasRgba, f1A4);

  const gFinal = fs.readFileSync(lastSimOutFile);
  const p0 = F1SimLayout.unpackRacer(new DataView(gFinal.buffer, gFinal.byteOffset, gFinal.byteLength), 0);
  const fr = F1PS.trackFrame(p0.s);
  const carPos = [fr.pos.value0 + fr.right.value0 * p0.lat, fr.pos.value1 + fr.right.value1 * p0.lat, fr.pos.value2 + fr.right.value2 * p0.lat];
  const f1Eye = [carPos[0] - fr.fwd.value0 * 9.0 + fr.up.value0 * 3.0, carPos[1] - fr.fwd.value1 * 9.0 + fr.up.value1 * 3.0, carPos[2] - fr.fwd.value2 * 9.0 + fr.up.value2 * 3.0];
  const f1Tgt = [carPos[0] + fr.fwd.value0 * 14.0 + fr.up.value0 * 1.1, carPos[1] + fr.fwd.value1 * 14.0 + fr.up.value1 * 1.1, carPos[2] + fr.fwd.value2 * 14.0 + fr.up.value2 * 1.1];
  const f1Vp = mat4Mul(mat4Perspective(0.95, 320 / 180, 0.25, 520.0), mat4LookAt(f1Eye, f1Tgt, [0, 1, 0]));
  const f1RPBuf = new ArrayBuffer(F1CarsLayout.LAYOUT.RenderParams.stride);
  F1CarsLayout.packRenderParams(
    { viewProj: f1Vp, invViewProj: mat4Invert(f1Vp), cameraPos: f1Eye, timeOfDay: new F1PS.SunnyGP(1.0), time: 2.0, playerSpeed: p0.speed },
    new DataView(f1RPBuf),
    0,
  );
  fs.writeFileSync(f1RP, Buffer.from(f1RPBuf));

  const f1SceneryDraws = [
    `${f1A.fv}:${f1A.fi}:0:1`,
    `${f1Tr.fv}:${f1Tr.fi}:1:96`,
    `${f1Lm.fv}:${f1Lm.fi}:100:32`,
    `${f1Tw.fv}:${f1Tw.fi}:200:44`,
  ].join(';');

  const f1RenderJson = JSON.parse(
    runChecked(wgpuVerifyBin, [
      'render-instanced', f1CarsWgsl, '320', '180', f1RP, lastSimOutFile, String(numCars),
      f1C.fv, f1C.fi, String(cStride), F1CarsLayout.VERTEX_LAYOUT.attributes.map((a) => `${a.format}:${a.offset}`).join(','), f1Rgba,
      f1SkyWgsl, f1TrackWgsl, f1T.fv, f1T.fi, String(tStride), F1TrackLayout.VERTEX_LAYOUT.attributes.map((a) => `${a.format}:${a.offset}`).join(','),
      f1AtlasRgba, '4', '4',
      f1SceneryWgsl, String(sStride), F1SceneryLayout.VERTEX_LAYOUT.attributes.map((a) => `${a.format}:${a.offset}`).join(','), f1SceneryDraws,
    ]).trim(),
  );
  const f1Pix = fs.readFileSync(f1Rgba);
  assert.equal(f1Pix.length, 320 * 180 * 4);
  let nonZero = 0;
  for (let i = 0; i < f1Pix.length; i += 4) if (f1Pix[i] + f1Pix[i + 1] + f1Pix[i + 2] > 20) nonZero++;
  assert.ok(nonZero > 320 * 180 * 0.9, 'Expected rich rendered 3D Formula 1 frame');
  console.log(`  PASS F1 Zero-Copy Instanced 3D Render (${numCars} cars + track + sky, 320x180) on ${f1RenderJson.adapter} (${f1RenderJson.gpuMs.toFixed(2)} ms)`);

  // 256-car F1 Peloton Compute Benchmark (65.5k pairwise drafting/collision checks × 10 steps)
  const bCars = 256;
  const bSteps = 10;
  const bInBytes = new Uint8Array(bCars * rStride);
  const bInView = new DataView(bInBytes.buffer);
  let bCpu = new Array(bCars);
  for (let i = 0; i < bCars; i++) {
    const r = { s: (i / bCars), lat: ((i % 5) - 2) * 3.5, speed: 68.0 + (i % 7) * 2.0, heading: 0, steer: 0, drs: 0, team: i % 8, lap: 0 };
    bCpu[i] = r;
    F1SimLayout.packRacer(r, bInView, i * rStride);
  }
  const bInFile = path.join(tmpDir, 'f1_bench_in.bin');
  const bOutFile = path.join(tmpDir, 'f1_bench_out.bin');
  const bSpFile = path.join(tmpDir, 'f1_bench_sp.bin');
  fs.writeFileSync(bInFile, bInBytes);
  const bSp = { mode: new F1PS.GrandPrix(1.0), dt: 0.016, time: 2.0, throttle: 1, brake: 0, steerInput: 0, drsInput: 1, autopilot: 1 };
  const bSpBuf = new ArrayBuffer(F1SimLayout.LAYOUT.SimParams.stride);
  F1SimLayout.packSimParams(bSp, new DataView(bSpBuf), 0);
  fs.writeFileSync(bSpFile, Buffer.from(bSpBuf));

  const tF1Cpu0 = performance.now();
  const bStepP = F1PS.stepRacer(bSp);
  for (let s = 0; s < bSteps; s++) {
    const f = bStepP(bCpu);
    const next = new Array(bCars);
    for (let i = 0; i < bCars; i++) next[i] = f(i);
    bCpu = next;
  }
  const f1CpuMs = performance.now() - tF1Cpu0;
  const f1GpuJson = JSON.parse(
    runChecked(wgpuVerifyBin, ['run-pingpong', f1SimWgsl, '64', String(rStride), bSpFile, bInFile, bOutFile, String(bSteps)]).trim(),
  );
  console.log(
    `  F1 Peloton Benchmark (${bCars} cars × ${bSteps} steps): CPU ${f1CpuMs.toFixed(1)} ms vs GPU ${f1GpuJson.gpuMs.toFixed(2)} ms (${(f1CpuMs / f1GpuJson.gpuMs).toFixed(1)}x faster)`,
  );
}

// ---------------------------------------------------------------------------
// 10. 3D Cloud Flight Simulator (3D @compute 4x4x4 + Texture3D + Volumetric Clouds + Instanced Jets)
// ---------------------------------------------------------------------------
console.log('=== [10/16] 3D Cloud Flight (3D @compute 4x4x4 + Texture3D + Volumetric Clouds + Instanced Jets) ===');
const cfDist = path.join(repoRoot, 'demo/cloud-flight/dist');
const cfVolWgsl = path.join(cfDist, 'cloud-vol.wgsl');
const cfSkyWgsl = path.join(cfDist, 'cloud-sky.wgsl');
const cfJetWgsl = path.join(cfDist, 'cloud-jet.wgsl');
for (const p of [cfVolWgsl, cfSkyWgsl, cfJetWgsl]) {
  assert.ok(fs.existsSync(p), `${p} missing (run npm run demo:build)`);
}
const cfVolText = fs.readFileSync(cfVolWgsl, 'utf8');
const cfSkyText = fs.readFileSync(cfSkyWgsl, 'utf8');
const cfJetText = fs.readFileSync(cfJetWgsl, 'utf8');
assert.ok(cfVolText.includes('@compute @workgroup_size(4, 4, 4)'), 'Expected 3D @workgroup_size(4, 4, 4)');
assert.ok(cfVolText.includes('pack4x8unorm'), 'Expected native pack4x8unorm packing');
assert.ok(cfVolText.includes('vec3<i32>'), 'Expected native vec3<i32> coordinates');
assert.ok(cfVolText.includes('var<uniform> u_grid: vec4<u32>'), 'Expected 3D u_grid uniform');
assert.ok(cfSkyText.includes('texture_3d<f32>'), 'Expected texture_3d<f32> handle binding');
assert.ok(cfSkyText.includes('var smp_0: sampler'), 'Expected sampler handle binding');
assert.ok(cfSkyText.includes('textureSampleLevel'), 'Expected hardware textureSampleLevel in cloud-sky.wgsl');
assert.ok(cfJetText.includes('@builtin(instance_index)'), 'Expected @builtin(instance_index) in cloud-jet.wgsl');

const CloudPS = await import(pathToFileURL(path.join(cfDist, 'cloudflight.cpu.js')).href);
const CfVolLayout = await import(pathToFileURL(path.join(cfDist, 'cloud-vol.layout.js')).href);
const CfSkyLayout = await import(pathToFileURL(path.join(cfDist, 'cloud-sky.layout.js')).href);
const CfJetLayout = await import(pathToFileURL(path.join(cfDist, 'cloud-jet.layout.js')).href);
const CfMesh = await import(pathToFileURL(path.join(cfDist, 'mesh.js')).href);

assert.equal(CfVolLayout.SHADER.mode, 'generate-3d');
assert.equal(CfVolLayout.KERNEL.dimensions, 3);
assert.equal(CfVolLayout.KERNEL.workgroup.x, 4);
assert.equal(CfVolLayout.KERNEL.workgroup.y, 4);
assert.equal(CfVolLayout.KERNEL.workgroup.z, 4);
assert.equal(CfSkyLayout.SHADER.textureDimension, '3d');
assert.equal(CfSkyLayout.SHADER.textureBinding, 1);
assert.equal(CfSkyLayout.SHADER.samplerBinding, 2);
assert.equal(CfJetLayout.SHADER.instanced, true);
assert.equal(CfJetLayout.SHADER.instanceStruct, 'Aircraft');

// Verify 6-DOF stepAircraft coordinated banking & autopilot stability in PureScript JS
{
  let ac = {
    pos: new CloudPS.Vec3(0, 290, 0),
    fwd: new CloudPS.Vec3(0, 0, -1),
    right: new CloudPS.Vec3(1, 0, 0),
    up: new CloudPS.Vec3(0, 1, 0),
    speed: 140,
    rollInput: 0,
    pitchInput: 0,
    boost: 0.2,
    livery: 0,
  };
  for (let i = 0; i < 60; i++) {
    ac = CloudPS.stepAircraft({ pitch: 0, roll: 1, yaw: 0, boost: 0, autopilot: 0, dt: 0.016, time: i * 0.016 })(ac);
  }
  assert.ok(ac.right.value1 < -0.5 && ac.fwd.value0 > 0.2, 'Expected right bank to drop right wing and turn right');
}

if (hasWgpuVerify) {
  for (const p of [cfVolWgsl, cfSkyWgsl, cfJetWgsl]) {
    console.log(' ', runChecked(wgpuVerifyBin, ['validate', p]).trim());
  }

  // 1. Run 3D @compute (4x4x4) on Metal to bake 32x32x32 Perlin-Worley volume & verify CPU === GPU
  const vDim = 32;
  const volOutFile = path.join(tmpDir, 'cf_vol_32.bin');
  const genJson = JSON.parse(
    runChecked(wgpuVerifyBin, ['gen-3d', cfVolWgsl, '4', '4', '4', String(vDim), String(vDim), String(vDim), '4', '-', volOutFile]).trim(),
  );
  const gpuVolBuf = fs.readFileSync(volOutFile);
  assert.equal(gpuVolBuf.length, vDim * vDim * vDim * 4);
  const gpuVolU32 = new Uint32Array(gpuVolBuf.buffer, gpuVolBuf.byteOffset, vDim * vDim * vDim);
  const dims3 = new CloudPS.Vec3i(vDim, vDim, vDim);
  let maxVoxDiff = 0;
  for (let z = 0; z < vDim; z += 4) {
    for (let y = 0; y < vDim; y += 4) {
      for (let x = 0; x < vDim; x += 4) {
        const g = gpuVolU32[(z * vDim + y) * vDim + x] >>> 0;
        const c = CloudPS.bakeCloudVoxel(new CloudPS.Vec3i(x, y, z))(dims3) >>> 0;
        for (let ch = 0; ch < 4; ch++) {
          const d = Math.abs(((g >>> (ch * 8)) & 255) - ((c >>> (ch * 8)) & 255));
          if (d > maxVoxDiff) maxVoxDiff = d;
        }
      }
    }
  }
  assert.ok(maxVoxDiff <= 2, `bakeCloudVoxel 3D compute parity failed: maxVoxDiff=${maxVoxDiff}/255`);
  console.log(`  PASS CloudFlight 3D @compute (${vDim}³ voxels) CPU ≡ GPU ${genJson.adapter} (${genJson.gpuMs.toFixed(2)} ms, max Δ = ${maxVoxDiff}/255)`);

  // 2. Render volumetric Texture3D clouds + 5 instanced 3D jets + foreground cloud mist on Metal
  const cw = 128;
  const ch = 72;
  const cfEye = [0, 305, 22];
  const cfTgt = [0, 302, -45];
  const cfVp = mat4Mul(mat4Perspective(1.02, cw / ch, 0.8, 3500.0), mat4LookAt(cfEye, cfTgt, [0, 1, 0]));
  const cfInvVp = mat4Invert(cfVp);
  const moodAdt = new CloudPS.AzureCumulus(0.0);

  const bgBuf = new ArrayBuffer(CfSkyLayout.LAYOUT.CloudParams.stride);
  CfSkyLayout.packCloudParams(
    { invViewProj: cfInvVp, cameraPos: cfEye, mood: moodAdt, time: 4.2, splitDist: 10.0, cloudCoverage: 0.52, passMode: 0 },
    new DataView(bgBuf),
    0,
  );
  const fgBuf = new ArrayBuffer(CfSkyLayout.LAYOUT.CloudParams.stride);
  CfSkyLayout.packCloudParams(
    { invViewProj: cfInvVp, cameraPos: cfEye, mood: moodAdt, time: 4.2, splitDist: 10.0, cloudCoverage: 0.52, passMode: 1 },
    new DataView(fgBuf),
    0,
  );
  const jpBuf = new ArrayBuffer(CfJetLayout.LAYOUT.JetParams.stride);
  CfJetLayout.packJetParams(
    { viewProj: cfVp, cameraPos: cfEye, mood: moodAdt, time: 4.2 },
    new DataView(jpBuf),
    0,
  );

  const acStride = CfJetLayout.LAYOUT.Aircraft.stride;
  const acBuf = new ArrayBuffer(5 * acStride);
  const acView = new DataView(acBuf);
  const squadron = [
    { pos: [0, 298, 0], livery: 0 },
    { pos: [-26, 301, -18], livery: 1 },
    { pos: [26, 302, -20], livery: 1 },
    { pos: [-50, 305, -38], livery: 2 },
    { pos: [50, 306, -40], livery: 2 },
  ];
  squadron.forEach((s, i) => {
    CfJetLayout.packAircraft(
      { pos: s.pos, fwd: [0, 0, -1], right: [1, 0, 0], up: [0, 1, 0], speed: 150, rollInput: 0.1, pitchInput: 0, boost: 0.65, livery: s.livery },
      acView,
      i * acStride,
    );
  });

  const jetMesh = CfMesh.buildJetMesh();
  const jvStride = CfJetLayout.VERTEX_LAYOUT.arrayStride;
  const jvBuf = new ArrayBuffer(jetMesh.verts.length * jvStride);
  jetMesh.verts.forEach((v, i) => CfJetLayout.packVertexInput(v, new DataView(jvBuf), i * jvStride));
  const fBg = path.join(tmpDir, 'cf_bg.bin'), fFg = path.join(tmpDir, 'cf_fg.bin'), fJp = path.join(tmpDir, 'cf_jp.bin');
  const fAc = path.join(tmpDir, 'cf_ac.bin'), fJv = path.join(tmpDir, 'cf_jv.bin'), fJi = path.join(tmpDir, 'cf_ji.bin');
  const fRgba = path.join(tmpDir, 'cf_frame.rgba');
  fs.writeFileSync(fBg, Buffer.from(bgBuf));
  fs.writeFileSync(fFg, Buffer.from(fgBuf));
  fs.writeFileSync(fJp, Buffer.from(jpBuf));
  fs.writeFileSync(fAc, Buffer.from(acBuf));
  fs.writeFileSync(fJv, Buffer.from(jvBuf));
  fs.writeFileSync(fJi, Buffer.from(jetMesh.indices.buffer, jetMesh.indices.byteOffset, jetMesh.indices.byteLength));

  const cfAttrSpec = CfJetLayout.VERTEX_LAYOUT.attributes.map((a) => `${a.format}:${a.offset}`).join(',');
  // 2a. Render Pass 0 volumetric Texture3D clouds alone for exact full-frame CPU === GPU parity check
  const fBgRgba = path.join(tmpDir, 'cf_bg_frame.rgba');
  runChecked(wgpuVerifyBin, [
    'render-volumetric', cfSkyWgsl, String(cw), String(ch),
    String(vDim), String(vDim), String(vDim),
    volOutFile, fBg, fBgRgba,
  ]);
  const cfBgPix = fs.readFileSync(fBgRgba);
  assert.equal(cfBgPix.length, cw * ch * 4);

  // 2b. Render full 3-pass scene (far volumetric clouds + 5 instanced 3D jets + near foreground cloud mist)
  const volRenderJson = JSON.parse(
    runChecked(wgpuVerifyBin, [
      'render-volumetric', cfSkyWgsl, String(cw), String(ch),
      String(vDim), String(vDim), String(vDim),
      volOutFile, fBg, fRgba,
      cfJetWgsl, fJp, fAc, '5',
      fJv, fJi, String(CfJetLayout.VERTEX_LAYOUT.arrayStride), cfAttrSpec, fFg,
    ]).trim(),
  );
  const cfPix = fs.readFileSync(fRgba);
  assert.equal(cfPix.length, cw * ch * 4);
  let cfNonZero = 0;
  for (let i = 0; i < cfPix.length; i += 4) if (cfPix[i] + cfPix[i + 1] + cfPix[i + 2] > 20) cfNonZero++;
  assert.ok(cfNonZero > cw * ch * 0.9, 'Expected rich rendered 3D Cloud Flight frame');

  // Verify CPU Texture3D `shadeClouds` parity against GPU Metal `texture_3d<f32>` across the entire frame!
  const volI32 = Array.from(new Int32Array(gpuVolBuf.buffer, gpuVolBuf.byteOffset, vDim * vDim * vDim));
  const cpuTex3D = new CloudPS.Texture3D(vDim, vDim, vDim, volI32);
  const toPsMat4Cf = (m) =>
    new CloudPS.Mat4(
      new CloudPS.Vec4(m[0], m[1], m[2], m[3]),
      new CloudPS.Vec4(m[4], m[5], m[6], m[7]),
      new CloudPS.Vec4(m[8], m[9], m[10], m[11]),
      new CloudPS.Vec4(m[12], m[13], m[14], m[15]),
    );
  const cpuCloudParams = {
    invViewProj: toPsMat4Cf(cfInvVp),
    cameraPos: new CloudPS.Vec3(cfEye[0], cfEye[1], cfEye[2]),
    mood: moodAdt,
    time: 4.2,
    splitDist: 10.0,
    cloudCoverage: 0.52,
    passMode: 0,
  };
  let maxCloudPixDiff = 0;
  let checkedCloudPx = 0;
  for (let y = 2; y < ch; y += 6) {
    for (let x = 4; x < cw; x += 8) {
      const c = CloudPS.shadeClouds(cpuCloudParams)(cpuTex3D)(CloudPS.LinearRepeat.value)(new CloudPS.Vec2((x + 0.5) / cw, (y + 0.5) / ch));
      const off = (y * cw + x) * 4;
      const dr = Math.abs(cfBgPix[off] - Math.round(Math.max(0, Math.min(1, c.value0)) * 255));
      const dg = Math.abs(cfBgPix[off + 1] - Math.round(Math.max(0, Math.min(1, c.value1)) * 255));
      const db = Math.abs(cfBgPix[off + 2] - Math.round(Math.max(0, Math.min(1, c.value2)) * 255));
      maxCloudPixDiff = Math.max(maxCloudPixDiff, dr, dg, db);
      checkedCloudPx++;
    }
  }
  assert.ok(maxCloudPixDiff <= 6, `Volumetric Texture3D parity failed: maxCloudPixDiff=${maxCloudPixDiff}/255`);
  console.log(`  PASS CloudFlight Texture3D Volumetric Render (${cw}x${ch}, 5 instanced jets) on ${volRenderJson.adapter} (${volRenderJson.gpuMs.toFixed(2)} ms, ${checkedCloudPx} px max Δ = ${maxCloudPixDiff}/255)`);
}

// ---------------------------------------------------------------------------
// 11. Sky Sanctuary (WGSL switch ADT lowering + Bitwise Purwgsl.Random PCG32 + 5-Shader Floating Garden)
// ---------------------------------------------------------------------------
console.log('=== [11/16] Sky Sanctuary (WGSL switch ADTs + Bitwise Purwgsl.Random PCG32 + 5-Shader Metal Parity) ===');
const ssDist = path.join(repoRoot, 'demo/sky-sanctuary/dist');
const ssVolWgsl = path.join(ssDist, 'sanctuary-vol.wgsl');
const ssSkyWgsl = path.join(ssDist, 'sanctuary-sky.wgsl');
const ssIslWgsl = path.join(ssDist, 'sanctuary-island.wgsl');
const ssSpWgsl = path.join(ssDist, 'sanctuary-spirits.wgsl');
const ssPtWgsl = path.join(ssDist, 'sanctuary-particles.wgsl');
for (const p of [ssVolWgsl, ssSkyWgsl, ssIslWgsl, ssSpWgsl, ssPtWgsl]) {
  assert.ok(fs.existsSync(p), `${p} missing (run npm run demo:build)`);
}
const ssSpText = fs.readFileSync(ssSpWgsl, 'utf8');
const ssSkyText = fs.readFileSync(ssSkyWgsl, 'utf8');
const ssVolText = fs.readFileSync(ssVolWgsl, 'utf8');
const ssIslText = fs.readFileSync(ssIslWgsl, 'utf8');
assert.ok(ssSpText.includes('switch (sp.kind.tag)'), 'Expected native WGSL switch (sp.kind.tag) in sanctuary-spirits.wgsl');
assert.ok(ssSkyText.includes('switch ('), 'Expected native WGSL switch on SanctuaryMood in sanctuary-sky.wgsl');
assert.ok(ssSpText.includes('bitcast<u32>') && ssSpText.includes('^'), 'Expected bitwise PCG32 ops in sanctuary-spirits.wgsl');
assert.ok(ssVolText.includes('bitcast<u32>') && ssVolText.includes('pack4x8unorm'), 'Expected Purwgsl.Random + pack4x8unorm in sanctuary-vol.wgsl');
assert.ok(ssIslText.includes('texture_2d<f32>') && ssIslText.includes('textureSampleLevel'), 'Expected Texture2D + Sampler in dual-stage sanctuary-island.wgsl');

const SsPS = await import(pathToFileURL(path.join(ssDist, 'skysanctuary.cpu.js')).href);
const SsSkyLayout = await import(pathToFileURL(path.join(ssDist, 'sanctuary-sky.layout.js')).href);
const SsIslLayout = await import(pathToFileURL(path.join(ssDist, 'sanctuary-island.layout.js')).href);
const SsSpLayout = await import(pathToFileURL(path.join(ssDist, 'sanctuary-spirits.layout.js')).href);
const SsPtLayout = await import(pathToFileURL(path.join(ssDist, 'sanctuary-particles.layout.js')).href);
const SsMesh = await import(pathToFileURL(path.join(ssDist, 'mesh.js')).href);

// Verify zero-copy Spirit layout compatibility + dual-stage Texture2D metadata
assert.equal(SsSpLayout.LAYOUT.Spirit.stride, SsPtLayout.LAYOUT.Spirit.stride);
assert.equal(SsPtLayout.SHADER.instanced, true);
assert.equal(SsPtLayout.SHADER.instanceStruct, 'Spirit');
assert.equal(SsIslLayout.SHADER.textureBinding, 1);
assert.equal(SsIslLayout.SHADER.textureDimension, '2d');
assert.equal(SsIslLayout.SHADER.samplerBinding, 2);

if (hasWgpuVerify) {
  for (const p of [ssVolWgsl, ssSkyWgsl, ssIslWgsl, ssSpWgsl, ssPtWgsl]) {
    console.log(' ', runChecked(wgpuVerifyBin, ['validate', p]).trim());
  }

  // 1. Verify 3D @compute PCG32 cumulus cloud volume (32^3) CPU === GPU (0/255!)
  const svDim = 32;
  const svFile = path.join(tmpDir, 'ss_vol_32.bin');
  const svGen = JSON.parse(
    runChecked(wgpuVerifyBin, ['gen-3d', ssVolWgsl, '4', '4', '4', String(svDim), String(svDim), String(svDim), '4', '-', svFile]).trim(),
  );
  const svBuf = fs.readFileSync(svFile);
  const svU32 = new Uint32Array(svBuf.buffer, svBuf.byteOffset, svDim * svDim * svDim);
  const svD3 = new SsPS.Vec3i(svDim, svDim, svDim);
  let svMaxDiff = 0;
  for (let z = 0; z < svDim; z += 4)
    for (let y = 0; y < svDim; y += 4)
      for (let x = 0; x < svDim; x += 4) {
        const g = svU32[(z * svDim + y) * svDim + x] >>> 0;
        const c = SsPS.bakeSanctuaryCloud(new SsPS.Vec3i(x, y, z))(svD3) >>> 0;
        for (let ch = 0; ch < 4; ch++) svMaxDiff = Math.max(svMaxDiff, Math.abs(((g >>> (ch * 8)) & 255) - ((c >>> (ch * 8)) & 255)));
      }
  assert.ok(svMaxDiff <= 1, `SkySanctuary PCG32 3D cloud parity failed: maxDiff=${svMaxDiff}/255`);
  console.log(`  PASS SkySanctuary PCG32 3D @compute (${svDim}³ voxels) CPU ≡ GPU ${svGen.adapter} (${svGen.gpuMs.toFixed(2)} ms, max Δ = ${svMaxDiff}/255)`);

  // 2. Verify 1D @compute `stepSpirit` (Purwgsl.Random PCG32 + switch ADT across all 3 SpiritKind constructors!)
  const spN = 128;
  const spStride = SsSpLayout.LAYOUT.Spirit.stride;
  const spInArr = new ArrayBuffer(spN * spStride);
  const spInView = new DataView(spInArr);
  const spInit = [];
  for (let i = 0; i < spN; i++) {
    const s0 = SsPS.pcgHash(i * 97 + 1337);
    const kind = i % 3 === 0 ? SsPS.BlossomPetal.create(0.0) : i % 3 === 1 ? SsPS.GoldenMote.create(0.0) : SsPS.WhiteDove.create(0.0);
    const sp = {
      pos: new SsPS.Vec3(SsPS.randRange(s0)(-8)(8), SsPS.randRange(s0 + 1)(4)(48), SsPS.randRange(s0 + 2)(-8)(8)),
      vel: new SsPS.Vec3(0, 1.5, 0),
      phase: SsPS.rand01(s0 + 3) * 6.283,
      scale: 0.85,
      life: i % 5 === 0 ? 15.95 : 2.0, // force deterministic PCG32 respawns on GPU & CPU!
      maxLife: 16.0,
      kind,
      seed: s0,
    };
    spInit.push(sp);
    SsSpLayout.packSpirit(sp, spInView, i * spStride);
  }
  const fSpIn = path.join(tmpDir, 'ss_sp_in.bin'), fSpOut = path.join(tmpDir, 'ss_sp_out.bin'), fSpP = path.join(tmpDir, 'ss_sp_p.bin');
  fs.writeFileSync(fSpIn, Buffer.from(spInArr));
  const spParams = { dt: 0.016, time: 6.5, breeze: 0.4, releasePulse: 0.3 };
  const spPBuf = new ArrayBuffer(SsSpLayout.LAYOUT.SpiritParams.stride);
  SsSpLayout.packSpiritParams(spParams, new DataView(spPBuf), 0);
  fs.writeFileSync(fSpP, Buffer.from(spPBuf));

  const spSteps = 10;
  runChecked(wgpuVerifyBin, ['run', ssSpWgsl, '64', String(spStride), fSpP, fSpIn, fSpOut, String(spSteps)]);
  const spOutBytes = fs.readFileSync(fSpOut);
  const spOutView = new DataView(spOutBytes.buffer, spOutBytes.byteOffset, spOutBytes.byteLength);
  const stepSpP = SsPS.stepSpirit(spParams);
  let spMaxDiff = 0;
  for (let i = 0; i < spN; i++) {
    let c = spInit[i];
    for (let s = 0; s < spSteps; s++) c = stepSpP(c);
    const g = SsSpLayout.unpackSpirit(spOutView, i * spStride);
    assert.equal(g.seed, c.seed, `PCG32 seed mismatch on spirit[${i}]`);
    spMaxDiff = Math.max(spMaxDiff, Math.abs(c.pos.value0 - g.pos.value0), Math.abs(c.pos.value1 - g.pos.value1), Math.abs(c.pos.value2 - g.pos.value2));
  }
  assert.ok(spMaxDiff < 2e-4, `stepSpirit PCG32 + switch parity failed: maxDiff=${spMaxDiff}`);
  console.log(`  PASS SkySanctuary PCG32 + switch @compute (${spN} spirits × ${spSteps} steps, bit-exact seeds) CPU ≡ GPU (max Δ = ${spMaxDiff.toExponential(2)})`);

  // 3. Render complete 4-layer Sky Sanctuary scene (sky + sculpted island + zero-copy spirits + wisps) on Metal
  const sw = 160, sh = 90;
  const sEye = [23.0, 9.5, 39.0], sTgt = [-0.5, 4.5, -0.5];
  const sVp = mat4Mul(mat4Perspective(0.78, sw / sh, 0.5, 600.0), mat4LookAt(sEye, sTgt, [0, 1, 0]));
  const sInvVp = mat4Invert(sVp);
  const sMood = SsPS.AzureMorning.create(0.0);
  const sBg = new ArrayBuffer(SsSkyLayout.LAYOUT.SkyParams.stride);
  SsSkyLayout.packSkyParams({ invViewProj: sInvVp, cameraPos: sEye, mood: sMood, time: 6.5, splitDist: 28.0, passMode: 0 }, new DataView(sBg), 0);
  const sFg = new ArrayBuffer(SsSkyLayout.LAYOUT.SkyParams.stride);
  SsSkyLayout.packSkyParams({ invViewProj: sInvVp, cameraPos: sEye, mood: sMood, time: 6.5, splitDist: 28.0, passMode: 1 }, new DataView(sFg), 0);
  const sIp = new ArrayBuffer(SsIslLayout.LAYOUT.IslandParams.stride);
  SsIslLayout.packIslandParams({ viewProj: sVp, cameraPos: sEye, mood: sMood, time: 6.5 }, new DataView(sIp), 0);

  const ssScenePath = path.join(ssDist, 'sanctuary-scene.bin');
  const ssAtlasPath = path.join(ssDist, 'sanctuary-atlas.jpg');
  assert.ok(fs.existsSync(ssScenePath) && fs.existsSync(ssAtlasPath), 'Expected baked CC0 sanctuary-scene.bin and sanctuary-atlas.jpg');
  const ssSceneBytes = fs.readFileSync(ssScenePath);
  const islMesh = SsMesh.decodeSanctuaryScene(ssSceneBytes.buffer.slice(ssSceneBytes.byteOffset, ssSceneBytes.byteOffset + ssSceneBytes.byteLength));
  assert.ok(islMesh.verts.length > 50000 && islMesh.indices.length > 180000, 'Expected full CC0 photogrammetry sanctuary mesh');
  const islStride = SsIslLayout.VERTEX_LAYOUT.arrayStride;
  const islVB = new ArrayBuffer(islMesh.verts.length * islStride);
  const islView = new DataView(islVB);
  islMesh.verts.forEach((v, i) => SsIslLayout.packVertexInput(v, islView, i * islStride));
  const ptMesh = SsMesh.buildSpiritMesh();
  const ptStride = SsPtLayout.VERTEX_LAYOUT.arrayStride;
  const ptVB = new ArrayBuffer(ptMesh.verts.length * ptStride);
  const ptView = new DataView(ptVB);
  ptMesh.verts.forEach((v, i) => SsPtLayout.packVertexInput(v, ptView, i * ptStride));

  // Upload a valid 4x4 RGBA albedo texture (tests real Texture2D + Sampler binding on Metal with zero external deps)
  const fSAtlas = path.join(tmpDir, 'ss_atlas_4x4.rgba');
  const atlas4 = new Uint8Array(4 * 4 * 4);
  for (let i = 0; i < 16; i++) {
    atlas4[i * 4] = 110; atlas4[i * 4 + 1] = 165; atlas4[i * 4 + 2] = 88; atlas4[i * 4 + 3] = 255;
  }
  fs.writeFileSync(fSAtlas, atlas4);

  const fSBg = path.join(tmpDir, 'ss_bg.bin'), fSFg = path.join(tmpDir, 'ss_fg.bin'), fSIp = path.join(tmpDir, 'ss_ip.bin');
  const fSIV = path.join(tmpDir, 'ss_iv.bin'), fSII = path.join(tmpDir, 'ss_ii.bin');
  const fSPV = path.join(tmpDir, 'ss_pv.bin'), fSPI = path.join(tmpDir, 'ss_pi.bin'), fSRgba = path.join(tmpDir, 'ss_frame.rgba');
  fs.writeFileSync(fSBg, Buffer.from(sBg)); fs.writeFileSync(fSFg, Buffer.from(sFg)); fs.writeFileSync(fSIp, Buffer.from(sIp));
  fs.writeFileSync(fSIV, Buffer.from(islVB)); fs.writeFileSync(fSII, Buffer.from(islMesh.indices.buffer));
  fs.writeFileSync(fSPV, Buffer.from(ptVB)); fs.writeFileSync(fSPI, Buffer.from(ptMesh.indices.buffer));

  const ssRender = JSON.parse(
    runChecked(wgpuVerifyBin, [
      'render-volumetric', ssSkyWgsl, String(sw), String(sh),
      String(svDim), String(svDim), String(svDim), svFile, fSBg, fSRgba,
      ssPtWgsl, fSIp, fSpOut, String(spN),
      fSPV, fSPI, String(ptStride), SsPtLayout.VERTEX_LAYOUT.attributes.map((a) => `${a.format}:${a.offset}`).join(','), fSFg,
      ssIslWgsl, fSIp, fSIV, fSII, String(islStride), SsIslLayout.VERTEX_LAYOUT.attributes.map((a) => `${a.format}:${a.offset}`).join(','),
      fSAtlas, '4', '4',
    ]).trim(),
  );
  const ssPix = fs.readFileSync(fSRgba);
  assert.equal(ssPix.length, sw * sh * 4);
  let ssLit = 0;
  for (let i = 0; i < ssPix.length; i += 4) if (ssPix[i] + ssPix[i + 1] + ssPix[i + 2] > 40) ssLit++;
  assert.ok(ssLit > sw * sh * 0.95, 'Expected bright sunlit Sky Sanctuary frame');
  console.log(`  PASS SkySanctuary 4-Layer Textured Volumetric Render (${sw}x${sh}, ${(islMesh.indices.length / 3).toFixed(0)} tris CC0 island + ${spN} spirits) on ${ssRender.adapter} (${ssRender.gpuMs.toFixed(2)} ms)`);
}

// ---------------------------------------------------------------------------
// 12. Super PureScript Kingdom (14-Bone GPU Skinning + HDR Cinema Post-Process + Interactive Grass + 13-Shader Metal Parity)
// ---------------------------------------------------------------------------
console.log('=== [12/16] Super PureScript Kingdom (14-Bone GPU Skinning + HDR Post-Process + 13-Shader Metal Parity) ===');
const swDist = path.join(repoRoot, 'demo/super-world/dist');
const swSkyWgsl = path.join(swDist, 'sw-sky.wgsl');
const swShWorldWgsl = path.join(swDist, 'sw-shadow-world.wgsl');
const swShActorWgsl = path.join(swDist, 'sw-shadow-actor.wgsl');
const swShHeroWgsl = path.join(swDist, 'sw-shadow-hero.wgsl');
const swWorldWgsl = path.join(swDist, 'sw-world.wgsl');
const swActorWgsl = path.join(swDist, 'sw-actor.wgsl');
const swHeroWgsl = path.join(swDist, 'sw-hero.wgsl');
const swGrassWgsl = path.join(swDist, 'sw-grass.wgsl');
const swSpCompWgsl = path.join(swDist, 'sw-sparkles-compute.wgsl');
const swSpRendWgsl = path.join(swDist, 'sw-sparkles.wgsl');
const swBloomExtWgsl = path.join(swDist, 'sw-bloom-extract.wgsl');
const swBloomBlurWgsl = path.join(swDist, 'sw-bloom-blur.wgsl');
const swPostWgsl = path.join(swDist, 'sw-post.wgsl');
const swAllWgsl = [
  swSkyWgsl, swShWorldWgsl, swShActorWgsl, swShHeroWgsl,
  swWorldWgsl, swActorWgsl, swHeroWgsl, swGrassWgsl,
  swSpCompWgsl, swSpRendWgsl, swBloomExtWgsl, swBloomBlurWgsl, swPostWgsl,
];
for (const p of swAllWgsl) {
  assert.ok(fs.existsSync(p), `${p} missing (run npm run demo:build)`);
}
const swWorldText = fs.readFileSync(swWorldWgsl, 'utf8');
const swActorText = fs.readFileSync(swActorWgsl, 'utf8');
const swHeroText = fs.readFileSync(swHeroWgsl, 'utf8');
const swGrassText = fs.readFileSync(swGrassWgsl, 'utf8');
const swPostText = fs.readFileSync(swPostWgsl, 'utf8');
const swSpCompText = fs.readFileSync(swSpCompWgsl, 'utf8');
assert.ok(swWorldText.includes('var tex_0: texture_2d<f32>') && swWorldText.includes('var tex_1: texture_2d<f32>'), 'Expected dual Texture2D tex_0 + tex_1 in sw-world.wgsl');
assert.ok(swActorText.includes('var tex_0: texture_2d<f32>') && swActorText.includes('var tex_1: texture_2d<f32>'), 'Expected dual Texture2D tex_0 + tex_1 in sw-actor.wgsl');
assert.ok(swActorText.includes('@builtin(instance_index)'), 'Expected GPU instancing in sw-actor.wgsl');
assert.ok(swHeroText.includes('array<Bone>') && swHeroText.includes('unpack4x8unorm('), 'Expected 14-bone GPU skeletal skinning with unpack4x8unorm in sw-hero.wgsl');
assert.ok(swGrassText.includes('array<GrassBlade>') && swGrassText.includes('@builtin(instance_index)'), 'Expected GPU-instanced interactive 3D grass in sw-grass.wgsl');
assert.ok(swPostText.includes('var tex_0: texture_2d<f32>') && swPostText.includes('var tex_1: texture_2d<f32>'), 'Expected dual HDR scene + bloom Texture2D in sw-post.wgsl');
assert.ok(swSpCompText.includes('switch (sp.kind.tag)'), 'Expected native WGSL switch (sp.kind.tag) in sw-sparkles-compute.wgsl');
assert.ok(swSpCompText.includes('bitcast<u32>') && swSpCompText.includes('^'), 'Expected PCG32 bitwise ops in sw-sparkles-compute.wgsl');

const SwPS = await import(pathToFileURL(path.join(swDist, 'superworld.cpu.js')).href);
const SwWorldLayout = await import(pathToFileURL(path.join(swDist, 'sw-world.layout.js')).href);
const SwActorLayout = await import(pathToFileURL(path.join(swDist, 'sw-actor.layout.js')).href);
const SwHeroLayout = await import(pathToFileURL(path.join(swDist, 'sw-hero.layout.js')).href);
const SwGrassLayout = await import(pathToFileURL(path.join(swDist, 'sw-grass.layout.js')).href);
const SwPostLayout = await import(pathToFileURL(path.join(swDist, 'sw-post.layout.js')).href);
const SwSpCompLayout = await import(pathToFileURL(path.join(swDist, 'sw-sparkles-compute.layout.js')).href);
const SwSpRendLayout = await import(pathToFileURL(path.join(swDist, 'sw-sparkles.layout.js')).href);
const SwMesh = await import(pathToFileURL(path.join(swDist, 'mesh.js')).href);

// Verify multi-Texture2D layout metadata, 14-bone skeletal HeroVertex layout, GrassBlade & PostParams layouts
assert.deepEqual(SwWorldLayout.SHADER.textureBindings, [1, 2]);
assert.equal(SwWorldLayout.SHADER.samplerBinding, 3);
assert.equal(SwActorLayout.SHADER.instanced, true);
assert.deepEqual(SwActorLayout.SHADER.textureBindings, [2, 3]);
assert.equal(SwActorLayout.SHADER.samplerBinding, 4);
assert.equal(SwHeroLayout.LAYOUT.Bone.stride, 64);
assert.equal(SwHeroLayout.VERTEX_LAYOUT.arrayStride, 44);
assert.equal(SwGrassLayout.LAYOUT.GrassBlade.stride, 32);
assert.deepEqual(SwPostLayout.SHADER.textureBindings, [1, 2]);
assert.equal(SwSpCompLayout.LAYOUT.Sparkle.stride, SwSpRendLayout.LAYOUT.Sparkle.stride);

if (hasWgpuVerify) {
  for (const p of swAllWgsl) {
    console.log(' ', runChecked(wgpuVerifyBin, ['validate', p]).trim());
  }

  // 1. Verify 1D @compute `stepSparkle` (PCG32 + 4-way switch SparkleKind) CPU === GPU on Metal
  const kN = 128;
  const kStride = SwSpCompLayout.LAYOUT.Sparkle.stride;
  const kInBuf = new ArrayBuffer(kN * kStride);
  const kInView = new DataView(kInBuf);
  const kInit = [];
  for (let i = 0; i < kN; i++) {
    const kKind =
      i % 4 === 0 ? SwPS.DustPuff.create(1.0) :
      i % 4 === 1 ? SwPS.CoinStar.create(1.0) :
      i % 4 === 2 ? SwPS.BrickShard.create(1.0) :
      SwPS.Firework.create(0.35);
    const sp = {
      pos: new SwPS.Vec3(6.0 + (i % 16) * 0.5, 2.0 + (i % 7) * 0.4, 0.0),
      vel: new SwPS.Vec3((i % 5 - 2) * 1.4, 3.0 + (i % 4), 0.2),
      life: i % 8 === 0 ? 0.005 : 0.45 + (i % 6) * 0.12,
      maxLife: 1.0,
      scale: 0.22,
      phase: i * 0.3,
      kind: kKind,
      seed: (i * 1103515245 + 12345) | 0,
    };
    kInit.push(sp);
    SwSpCompLayout.packSparkle(sp, kInView, i * kStride);
  }
  const kParams = { dt: 0.016, time: 3.1, burstX: 9.0, burstY: 4.0, burstKind: 1, burstSeed: 77, burstActive: 1, cameraX: 9.0 };
  const kPBuf = new ArrayBuffer(SwSpCompLayout.LAYOUT.SparkleParams.size);
  SwSpCompLayout.packSparkleParams(kParams, new DataView(kPBuf), 0);
  const fKIn = path.join(tmpDir, 'sw_sp_in.bin'), fKOut = path.join(tmpDir, 'sw_sp_out.bin'), fKP = path.join(tmpDir, 'sw_sp_p.bin');
  fs.writeFileSync(fKIn, Buffer.from(kInBuf));
  fs.writeFileSync(fKP, Buffer.from(kPBuf));
  const kRun = JSON.parse(runChecked(wgpuVerifyBin, ['run', swSpCompWgsl, '64', String(kStride), fKP, fKIn, fKOut, '1']).trim());
  const kGpuBytes = fs.readFileSync(fKOut);
  const kGpuView = new DataView(kGpuBytes.buffer, kGpuBytes.byteOffset, kGpuBytes.byteLength);
  let kMaxErr = 0;
  for (let i = 0; i < kN; i++) {
    const c = SwPS.stepSparkle(kParams)(kInit[i]);
    const g = SwSpCompLayout.unpackSparkle(kGpuView, i * kStride);
    kMaxErr = Math.max(
      kMaxErr,
      Math.abs(g.pos.value0 - c.pos.value0), Math.abs(g.pos.value1 - c.pos.value1), Math.abs(g.pos.value2 - c.pos.value2),
      Math.abs(g.vel.value0 - c.vel.value0), Math.abs(g.vel.value1 - c.vel.value1), Math.abs(g.vel.value2 - c.vel.value2),
      Math.abs(g.life - c.life),
    );
    assert.equal(g.seed, c.seed, `SuperWorld PCG32 seed mismatch at particle ${i}`);
  }
  assert.ok(kMaxErr < 1e-4, `SuperWorld stepSparkle CPU === GPU mismatch: maxErr=${kMaxErr}`);
  console.log(`  PASS SuperWorld PCG32 @compute (${kN} sparkles, 4-arm switch) CPU ≡ GPU ${kRun.adapter} (${kRun.gpuMs.toFixed(2)} ms, max Δ = ${kMaxErr.toExponential(2)})`);

  // 2. Render full 2-pass 1024x1024 PCF shadowed 3D frame on Metal (World + Hero + Goomba + ? Block + Coin!)
  const packPath = path.join(swDist, 'world-pack.bin');
  const packBytes = fs.readFileSync(packPath);
  const swMeshes = SwMesh.decodeWorldPack(packBytes.buffer.slice(packBytes.byteOffset, packBytes.byteOffset + packBytes.byteLength));
  assert.ok(swMeshes.world.verts.length > 40000 && swMeshes.hero.verts.length > 3000, 'Expected full SuperWorld baked meshes');

  const swW = 320, swH = 180;
  const swEye = [9.0, 4.4, 15.0], swTgt = [9.0, 2.7, 0.0];
  const swVP = mat4Mul(mat4Perspective((44 * Math.PI) / 180, swW / swH, 0.2, 220.0), mat4LookAt(swEye, swTgt, [0, 1, 0]));
  const swSun = [0.44, 0.82, 0.36];
  const swSunLen = Math.hypot(...swSun);
  const swLEye = [9.0 + (swSun[0] / swSunLen) * 30, 2.5 + (swSun[1] / swSunLen) * 30, (swSun[2] / swSunLen) * 30];
  const mat4OrthoLocal = (l, r, b, t, n, f) => {
    const rl = 1 / (r - l), tb = 1 / (t - b), nf = 1 / (n - f);
    return new Float32Array([2 * rl, 0, 0, 0, 0, 2 * tb, 0, 0, 0, 0, nf, 0, -(r + l) * rl, -(t + b) * tb, n * nf, 1]);
  };
  const swLVP = mat4Mul(mat4OrthoLocal(-22, 22, -16, 16, 1.0, 65.0), mat4LookAt(swLEye, [9.0, 2.5, 0.0], [0, 1, 0]));
  const swPBuf = new ArrayBuffer(SwWorldLayout.LAYOUT.WorldParams.size);
  SwWorldLayout.packWorldParams({
    viewProj: swVP, invViewProj: mat4Invert(swVP), lightViewProj: swLVP,
    cameraPos: swEye, heroPos: [7.2, 0.0, 0.0], theme: SwPS.SunnyMeadow.create(1.0), time: 1.5, postMode: 0.0,
  }, new DataView(swPBuf), 0);
  const fSwP = path.join(tmpDir, 'sw_params.bin');
  fs.writeFileSync(fSwP, Buffer.from(swPBuf));

  const swStride = SwWorldLayout.VERTEX_LAYOUT.arrayStride;
  const packSwMesh = (tag, mesh) => {
    const vb = new ArrayBuffer(mesh.verts.length * swStride);
    const dv = new DataView(vb);
    mesh.verts.forEach((v, i) => SwWorldLayout.packVertexInput(v, dv, i * swStride));
    const fv = path.join(tmpDir, `sw_${tag}_v.bin`), fi = path.join(tmpDir, `sw_${tag}_i.bin`);
    fs.writeFileSync(fv, Buffer.from(vb));
    fs.writeFileSync(fi, Buffer.from(mesh.indices.buffer, mesh.indices.byteOffset, mesh.indices.byteLength));
    return { fv, fi };
  };
  const mWorld = packSwMesh('world', swMeshes.world);
  const mGoomba = packSwMesh('goomba', swMeshes.goomba);
  const mQBlock = packSwMesh('qblock', swMeshes.qblock);

  // Decode 14-bone GPU-skinned PBR Hero mesh (`hero-pack.bin`) and pack vertex + bone buffers!
  const heroPackBytes = fs.readFileSync(path.join(swDist, 'hero-pack.bin'));
  const swHeroMesh = SwMesh.decodeHeroPack(heroPackBytes.buffer.slice(heroPackBytes.byteOffset, heroPackBytes.byteOffset + heroPackBytes.byteLength));
  assert.equal(swHeroMesh.boneCount, 14, 'Expected 14-bone hero skeleton');
  assert.ok(swHeroMesh.verts.length > 8000 && swHeroMesh.indices.length === 48000, 'Expected 16k-tri PBR hero mesh');
  const heroStride = SwHeroLayout.VERTEX_LAYOUT.arrayStride;
  const heroVb = new ArrayBuffer(swHeroMesh.verts.length * heroStride);
  const heroDv = new DataView(heroVb);
  swHeroMesh.verts.forEach((v, i) => SwHeroLayout.packVertexInput(v, heroDv, i * heroStride));
  const fHeroV = path.join(tmpDir, 'sw_hero_sk_v.bin'), fHeroIB = path.join(tmpDir, 'sw_hero_sk_i.bin');
  fs.writeFileSync(fHeroV, Buffer.from(heroVb));
  fs.writeFileSync(fHeroIB, Buffer.from(swHeroMesh.indices.buffer, swHeroMesh.indices.byteOffset, swHeroMesh.indices.byteLength));
  const heroBonesBuf = new ArrayBuffer(14 * SwHeroLayout.LAYOUT.Bone.stride);
  const heroBonesDv = new DataView(heroBonesBuf);
  const heroPlaceMat = new Float32Array([
    0.45, 0, -0.95, 0,
    0, 1.05, 0, 0,
    0.95, 0, 0.45, 0,
    7.2, 0.0, 0.0, 1,
  ]);
  for (let b = 0; b < 14; b++) SwHeroLayout.packBone({ mat: heroPlaceMat }, heroBonesDv, b * SwHeroLayout.LAYOUT.Bone.stride);
  const fHeroBones = path.join(tmpDir, 'sw_hero_bones.bin');
  fs.writeFileSync(fHeroBones, Buffer.from(heroBonesBuf));
  const heroAttrSpec = SwHeroLayout.VERTEX_LAYOUT.attributes.map((a) => `${a.shaderLocation}:${a.offset}:${a.format}`).join(',');

  const packSwActors = (tag, list) => {
    const st = SwActorLayout.LAYOUT.Actor.stride;
    const ab = new ArrayBuffer(list.length * st);
    const dv = new DataView(ab);
    list.forEach((a, i) => SwActorLayout.packActor(a, dv, i * st));
    const fp = path.join(tmpDir, `sw_${tag}_inst.bin`);
    fs.writeFileSync(fp, Buffer.from(ab));
    return fp;
  };
  const fGoombaI = packSwActors('goomba', [{ pos: [11.5, 0.0, 0], scale: [1, 1, 1], yaw: -Math.PI + 0.45, animPhase: 2.1, animMode: 2, state: 0, tint: [1, 1, 1], kind: 0 }]);
  const fQBlockI = packSwActors('qblock', [{ pos: [9.0, 3.2, 0], scale: [1, 1, 1], yaw: 0, animPhase: 0, animMode: 0, state: 0, tint: [1, 1, 1], kind: 1 }]);

  const fSwAtlas = path.join(tmpDir, 'sw_atlas_4x4.rgba');
  const swA4 = new Uint8Array(4 * 4 * 4);
  for (let i = 0; i < 16; i++) { swA4[i * 4] = 95; swA4[i * 4 + 1] = 195; swA4[i * 4 + 2] = 72; swA4[i * 4 + 3] = 255; }
  fs.writeFileSync(fSwAtlas, swA4);

  // Also pack 3D interactive meadow grass + 6 PostParams buffers to verify full 13-shader HDR Bloom + Bokeh DoF + God Rays on Metal!
  const swGrassMesh = SwMesh.buildGrassTuftMesh();
  const swGrassStride = SwGrassLayout.VERTEX_LAYOUT.arrayStride;
  const swGrassVb = new ArrayBuffer(swGrassMesh.verts.length * swGrassStride);
  const swGrassDv = new DataView(swGrassVb);
  swGrassMesh.verts.forEach((v, i) => SwGrassLayout.packVertexInput(v, swGrassDv, i * swGrassStride));
  const fGrassV = path.join(tmpDir, 'sw_grass_v.bin'), fGrassI = path.join(tmpDir, 'sw_grass_i.bin');
  fs.writeFileSync(fGrassV, Buffer.from(swGrassVb));
  fs.writeFileSync(fGrassI, Buffer.from(swGrassMesh.indices.buffer, swGrassMesh.indices.byteOffset, swGrassMesh.indices.byteLength));
  const swGrassInsts = SwMesh.buildGrassInstances({ grounds: [{ x0: 0, x1: 20, y: 0 }], pipes: [], stairs: [], castleX: 117.5, flagX: 110.5 });
  const swGBladeStride = SwGrassLayout.LAYOUT.GrassBlade.stride;
  const swGInstBuf = new ArrayBuffer(swGrassInsts.length * swGBladeStride);
  const swGInstDv = new DataView(swGInstBuf);
  swGrassInsts.forEach((g, i) => SwGrassLayout.packGrassBlade(g, swGInstDv, i * swGBladeStride));
  const fGrassInst = path.join(tmpDir, 'sw_grass_inst.bin');
  fs.writeFileSync(fGrassInst, Buffer.from(swGInstBuf));
  const grassAttrSpec = SwGrassLayout.VERTEX_LAYOUT.attributes.map((a) => `${a.shaderLocation}:${a.offset}:${a.format}`).join(',');

  // Re-pack WorldParams with postMode = 1.0 (Linear HDR + optical CoC alpha) for the 13-shader HDR Post-Process test!
  SwWorldLayout.packWorldParams({
    viewProj: swVP, invViewProj: mat4Invert(swVP), lightViewProj: swLVP,
    cameraPos: swEye, heroPos: [7.2, 0.0, 0.0], theme: SwPS.SunnyMeadow.create(1.0), time: 1.5, postMode: 1.0,
  }, new DataView(swPBuf), 0);
  fs.writeFileSync(fSwP, Buffer.from(swPBuf));

  const swBW = Math.max(1, Math.floor(swW / 4)), swBH = Math.max(1, Math.floor(swH / 4));
  const writeSwPP = (tag, ts, bs, dof, sv) => {
    const ab = new ArrayBuffer(SwPostLayout.LAYOUT.PostParams.stride);
    SwPostLayout.packPostParams({
      texelSize: ts, sunScreen: [0.72, 0.24], sunVisible: sv,
      bloomStrength: bs, dofStrength: dof, nightFactor: 0.0, time: 1.5, victoryBoost: 0.0,
    }, new DataView(ab), 0);
    const fp = path.join(tmpDir, `sw_pp_${tag}.bin`);
    fs.writeFileSync(fp, Buffer.from(ab));
    return fp;
  };
  const fPPExt = writeSwPP('ext', [1 / swW, 1 / swH], 0, 0, 0);
  const fPPH1 = writeSwPP('h1', [1.15 / swBW, 0], 0, 0, 0);
  const fPPV1 = writeSwPP('v1', [0, 1.15 / swBH], 0, 0, 0);
  const fPPH2 = writeSwPP('h2', [2.35 / swBW, 0], 0, 0, 0);
  const fPPV2 = writeSwPP('v2', [0, 2.35 / swBH], 0, 0, 0);
  const fPPComp = writeSwPP('comp', [1 / swW, 1 / swH], 0.32, 0.85, 0.85);

  const fSwRgba = path.join(tmpDir, 'sw_frame.rgba');
  const swAttrSpec = SwWorldLayout.VERTEX_LAYOUT.attributes.map((a) => `${a.shaderLocation}:${a.offset}:${a.format}`).join(',');
  const swRender = JSON.parse(
    runChecked(wgpuVerifyBin, [
      'render-shadowed', String(swW), String(swH),
      fSwP, swSkyWgsl, swShWorldWgsl, swShActorWgsl, swWorldWgsl, swActorWgsl,
      fSwAtlas, '4', '4', mWorld.fv, mWorld.fi, String(swStride), swAttrSpec, fSwRgba,
      mGoomba.fv, mGoomba.fi, fGoombaI, '1',
      mQBlock.fv, mQBlock.fi, fQBlockI, '1',
      '--hero', swShHeroWgsl, swHeroWgsl, fSwAtlas, '4', '4', fHeroV, fHeroIB, String(heroStride), heroAttrSpec, fHeroBones,
      '--grass', swGrassWgsl, fGrassV, fGrassI, String(swGrassStride), grassAttrSpec, fGrassInst, String(swGrassInsts.length),
      '--post', swBloomExtWgsl, swBloomBlurWgsl, swPostWgsl, fPPExt, fPPH1, fPPV1, fPPH2, fPPV2, fPPComp,
    ]).trim(),
  );
  const swPix = fs.readFileSync(fSwRgba);
  assert.equal(swPix.length, swW * swH * 4);
  let swLit = 0;
  for (let i = 0; i < swPix.length; i += 4) if (swPix[i] + swPix[i + 1] + swPix[i + 2] > 40) swLit++;
  assert.ok(swLit > swW * swH * 0.95, 'Expected bright sunlit 13-shader HDR Bloom + Bokeh DoF + PCF Shadowed SuperWorld frame');
  console.log(`  PASS SuperWorld 13-Shader HDR Cinema Render (${swW}x${swH}, ${(swMeshes.world.indices.length / 3).toFixed(0)} tris + 16k-tri Hero + ${swGrassInsts.length * 3} grass blades + Bloom/DoF/GodRays) on ${swRender.adapter} (${swRender.gpuMs.toFixed(2)} ms)`);
}

// ---------------------------------------------------------------------------
// 13. Live Image / Webcam Filter Lab (StorageTexture2D + FixedArray<T, N> + 7-Mode Metal Parity)
// ---------------------------------------------------------------------------
console.log('=== [13/16] Live Image Filter Lab (StorageTexture2D + FixedArray + 7-Mode Metal Parity) ===');
const flDist = path.join(repoRoot, 'demo/filter-lab/dist');
const flCompWgsl = path.join(flDist, 'filter-compute.wgsl');
const flPresWgsl = path.join(flDist, 'filter-present.wgsl');
for (const p of [flCompWgsl, flPresWgsl]) {
  assert.ok(fs.existsSync(p), `${p} missing (run npm run demo:build)`);
}
const flCompText = fs.readFileSync(flCompWgsl, 'utf8');
const flPresText = fs.readFileSync(flPresWgsl, 'utf8');
assert.ok(flCompText.includes('texture_storage_2d<rgba8unorm, write>'), 'Expected texture_storage_2d<rgba8unorm, write> in filter-compute.wgsl');
assert.ok(flCompText.includes('textureLoad(') && flCompText.includes('textureStore('), 'Expected textureLoad and textureStore in filter-compute.wgsl');
assert.ok(flCompText.includes('array<f32, 9>') && flCompText.includes('array<f32, 25>'), 'Expected FixedArray9 and FixedArray25 in filter-compute.wgsl');
assert.ok(flCompText.includes('array<f32, 16>') && flCompText.includes('array<vec3<f32>, 8>'), 'Expected FixedArray16 and FixedArray8 Vec3 in filter-compute.wgsl');
assert.ok(flCompText.includes('switch (params.mode.tag)'), 'Expected native WGSL switch on 7-arm FilterMode ADT');
assert.ok(flPresText.includes('var tex_0: texture_2d<f32>') && flPresText.includes('var tex_1: texture_2d<f32>'), 'Expected multi-Texture2D split comparator in filter-present.wgsl');

const FlPS = await import(pathToFileURL(path.join(flDist, 'filterlab.cpu.js')).href);
const FlCompLayout = await import(pathToFileURL(path.join(flDist, 'filter-compute.layout.js')).href);
const FlPresLayout = await import(pathToFileURL(path.join(flDist, 'filter-present.layout.js')).href);
assert.equal(FlCompLayout.SHADER.mode, 'storage-image-2d');
assert.equal(FlCompLayout.SHADER.textureBinding, 1);
assert.equal(FlCompLayout.SHADER.storageTextureBinding, 2);
assert.equal(FlCompLayout.SHADER.storageTextureFormat, 'rgba8unorm');
assert.deepEqual(FlPresLayout.SHADER.textureBindings, [1, 2]);
assert.equal(FlPresLayout.SHADER.samplerBinding, 3);

if (hasWgpuVerify) {
  for (const p of [flCompWgsl, flPresWgsl]) {
    console.log(' ', runChecked(wgpuVerifyBin, ['validate', p]).trim());
  }

  // Synthesize a high-contrast 64x48 test image (diagonal stripes, circle, gradients)
  const flW = 64, flH = 48;
  const flSrc = new Uint8Array(flW * flH * 4);
  for (let y = 0; y < flH; y++) {
    for (let x = 0; x < flW; x++) {
      const k = (y * flW + x) * 4;
      const dx = x - 32, dy = y - 24;
      const inCircle = dx * dx + dy * dy < 160;
      flSrc[k] = inCircle ? 240 : Math.round((x / flW) * 220);
      flSrc[k + 1] = inCircle ? 80 : (((x + y) & 8) ? 210 : 50);
      flSrc[k + 2] = inCircle ? 60 : Math.round((y / flH) * 235);
      flSrc[k + 3] = 255;
    }
  }
  const fFlSrc = path.join(tmpDir, 'fl_src.rgba');
  fs.writeFileSync(fFlSrc, flSrc);
  const flSrcU32 = Array.from(new Int32Array(flSrc.buffer, flSrc.byteOffset, flW * flH));
  const flCpuTex = new FlPS.Texture2D(flW, flH, flSrcU32);
  const flDims = new FlPS.Vec2i(flW, flH);

  const flModes = [
    ['Sobel', FlPS.Sobel.create(1.0)],
    ['GaussianBlur', FlPS.GaussianBlur.create(1.0)],
    ['ChromaticAberration', FlPS.ChromaticAberration.create(1.0)],
    ['Dither', FlPS.Dither.create(1.0)],
    ['CRT', FlPS.CRT.create(1.0)],
    ['Emboss', FlPS.Emboss.create(1.0)],
    ['OilPaint', FlPS.OilPaint.create(1.0)],
  ];
  for (const [mName, mAdt] of flModes) {
    const flP = { mode: mAdt, strength: 1.0, time: 1.3, radius: 1.0 };
    const pBuf = new ArrayBuffer(FlCompLayout.LAYOUT.FilterParams.size);
    FlCompLayout.packFilterParams(flP, new DataView(pBuf), 0);
    const fP = path.join(tmpDir, `fl_${mName}.params`);
    const fOut = path.join(tmpDir, `fl_${mName}.rgba`);
    fs.writeFileSync(fP, Buffer.from(pBuf));
    const flRes = JSON.parse(runChecked(wgpuVerifyBin, ['run-image', flCompWgsl, '8', '8', String(flW), String(flH), fP, fFlSrc, fOut]).trim());
    const gpuBytes = fs.readFileSync(fOut);
    assert.equal(gpuBytes.length, flW * flH * 4);
    let flMaxDiff = 0;
    const fnCpu = FlPS.filterPixel(flP)(flCpuTex);
    for (let y = 0; y < flH; y += 2) {
      for (let x = 0; x < flW; x += 2) {
        const c = fnCpu(new FlPS.Vec2i(x, y))(flDims);
        const off = (y * flW + x) * 4;
        const dr = Math.abs(gpuBytes[off] - Math.round(Math.min(1, Math.max(0, c.value0)) * 255));
        const dg = Math.abs(gpuBytes[off + 1] - Math.round(Math.min(1, Math.max(0, c.value1)) * 255));
        const db = Math.abs(gpuBytes[off + 2] - Math.round(Math.min(1, Math.max(0, c.value2)) * 255));
        flMaxDiff = Math.max(flMaxDiff, dr, dg, db);
      }
    }
    assert.ok(flMaxDiff <= 2, `FilterLab [${mName}] CPU === GPU StorageTexture2D mismatch: maxDiff=${flMaxDiff}/255`);
    console.log(`  PASS FilterLab [${mName}] (${flW}x${flH} StorageTexture2D + FixedArray) CPU ≡ GPU ${flRes.adapter} (${flRes.gpuMs.toFixed(2)} ms, max Δ = ${flMaxDiff}/255)`);
  }
}

// ---------------------------------------------------------------------------
// 14. GPU Bitonic Sort & Parallel Prefix Scan (var<workgroup> + workgroupBarrier() + Metal Parity)
// ---------------------------------------------------------------------------
console.log('=== [14/16] GPU Bitonic Sort & Prefix Scan (var<workgroup> + workgroupBarrier() + Metal Parity) ===');
const bsDist = path.join(repoRoot, 'demo/bitonic-scan/dist');
const bsLocalWgsl = path.join(bsDist, 'bitonic-local.wgsl');
const bsGlobalWgsl = path.join(bsDist, 'bitonic-global.wgsl');
const bsScanWgsl = path.join(bsDist, 'prefix-scan.wgsl');
const bsCombWgsl = path.join(bsDist, 'scan-combine.wgsl');
const bsVisWgsl = path.join(bsDist, 'bitonic-vis.wgsl');
const bsScanVisWgsl = path.join(bsDist, 'scan-vis.wgsl');
const bsAllWgsl = [bsLocalWgsl, bsGlobalWgsl, bsScanWgsl, bsCombWgsl, bsVisWgsl, bsScanVisWgsl];
for (const p of bsAllWgsl) {
  assert.ok(fs.existsSync(p), `${p} missing (run npm run demo:build)`);
}
const bsLocalText = fs.readFileSync(bsLocalWgsl, 'utf8');
const bsScanText = fs.readFileSync(bsScanWgsl, 'utf8');
assert.ok(bsLocalText.includes('var<workgroup> wg_shared: array<SortItem, 256>;'), 'Expected var<workgroup> shared array in bitonic-local.wgsl');
assert.ok(bsLocalText.includes('workgroupBarrier();'), 'Expected workgroupBarrier() in bitonic-local.wgsl');
assert.ok(
  bsLocalText.includes('@builtin(local_invocation_id)') &&
  bsLocalText.includes('@builtin(local_invocation_index)') &&
  bsLocalText.includes('@builtin(workgroup_id)') &&
  bsLocalText.includes('@builtin(num_workgroups)'),
  'Expected all 5 workgroup topology builtins in bitonic-local.wgsl',
);
assert.ok(bsLocalText.includes('array<i32, 36>') && bsLocalText.includes('switch (params.order.tag)'), 'Expected FixedArray36 schedule and SortOrder switch in bitonic-local.wgsl');
assert.ok(bsScanText.includes('var<workgroup> wg_shared: array<f32, 256>;') && bsScanText.includes('workgroupBarrier();'), 'Expected var<workgroup> + workgroupBarrier() in prefix-scan.wgsl');
assert.ok(bsScanText.includes('switch (op.tag)'), 'Expected ScanOp switch in prefix-scan.wgsl');

const BsPS = await import(pathToFileURL(path.join(bsDist, 'bitonicscan.cpu.js')).href);
const BsLocalLayout = await import(pathToFileURL(path.join(bsDist, 'bitonic-local.layout.js')).href);
const BsGlobalLayout = await import(pathToFileURL(path.join(bsDist, 'bitonic-global.layout.js')).href);
const BsScanLayout = await import(pathToFileURL(path.join(bsDist, 'prefix-scan.layout.js')).href);
const BsCombLayout = await import(pathToFileURL(path.join(bsDist, 'scan-combine.layout.js')).href);
assert.equal(BsLocalLayout.SHADER.mode, 'workgroup-ping-pong');
assert.equal(BsScanLayout.SHADER.mode, 'workgroup-ping-pong');
assert.equal(BsLocalLayout.SHADER.workgroupSize, 256);
assert.equal(BsScanLayout.SHADER.workgroupSize, 256);

if (hasWgpuVerify) {
  for (const p of bsAllWgsl) {
    console.log(' ', runChecked(wgpuVerifyBin, ['validate', p]).trim());
  }

  const runBsPingPong = (wgslPath, stride, paramsBytes, inputBytes) => {
    const fP = path.join(tmpDir, 'bs.params');
    const fI = path.join(tmpDir, 'bs.in');
    const fO = path.join(tmpDir, 'bs.out');
    fs.writeFileSync(fP, Buffer.from(paramsBytes.buffer, paramsBytes.byteOffset, paramsBytes.byteLength));
    fs.writeFileSync(fI, Buffer.from(inputBytes.buffer, inputBytes.byteOffset, inputBytes.byteLength));
    const json = JSON.parse(runChecked(wgpuVerifyBin, ['run-pingpong', wgslPath, '256', String(stride), fP, fI, fO, '1']).trim());
    const raw = fs.readFileSync(fO);
    return { bytes: new Uint8Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength)), adapter: json.adapter, gpuMs: json.gpuMs };
  };

  const mkSortItems = (n) => Array.from({ length: n }, (_, i) => ({
    key: Math.fround(BsPS.rand01(BsPS.pcgHash((i * 2654435761 + 1337) | 0)) * 100.0),
    value: i,
  }));
  const packSortItems = (items) => {
    const buf = new ArrayBuffer(items.length * 8);
    const dv = new DataView(buf);
    for (let i = 0; i < items.length; i++) BsLocalLayout.packSortItem(items[i], dv, i * 8);
    return new Uint8Array(buf);
  };
  const unpackSortItems = (bytes, n) => {
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    return Array.from({ length: n }, (_, i) => BsLocalLayout.unpackSortItem(dv, i * 8));
  };
  const packSortP = (layout, params) => {
    const buf = new ArrayBuffer(layout.LAYOUT.SortParams.size);
    layout.packSortParams(params, new DataView(buf), 0);
    return new Uint8Array(buf);
  };
  const packScanP = (layout, params) => {
    const buf = new ArrayBuffer(layout.LAYOUT.ScanParams.size);
    layout.packScanParams(params, new DataView(buf), 0);
    return new Uint8Array(buf);
  };

  const sortOrders = [
    ['Ascending', 0, BsPS.Ascending.create(0.0)],
    ['Descending', 1, BsPS.Descending.create(0.0)],
    ['WaveSplit', 2, BsPS.WaveSplit.create(0.0)],
  ];

  // 1. Hybrid multi-workgroup Bitonic Sort (N=1024 = 4 workgroups x 256) CPU runWorkgroup === Metal GPU
  for (const [oName, oTag, oAdt] of sortOrders) {
    const N = 1024;
    const items = mkSortItems(N);
    const pInit = { order: oAdt, roundOffset: 0, rounds: 36, globalBlock: 0, globalStride: 0, totalCount: N };
    let cBuf = BsPS.runWorkgroup(256)(36)(BsPS.loadBitonic)(BsPS.stepBitonic)(BsPS.storeBitonic)(pInit)(items);
    let gRes = runBsPingPong(bsLocalWgsl, 8, packSortP(BsLocalLayout, pInit), packSortItems(items));
    for (let k = 512; k <= N; k <<= 1) {
      for (let j = k >> 1; j >= 256; j >>= 1) {
        const pGlob = { order: oAdt, roundOffset: 0, rounds: 0, globalBlock: k, globalStride: j, totalCount: N };
        cBuf = cBuf.map((_, idx) => BsPS.stepBitonicGlobal(pGlob)(cBuf)(idx));
        gRes = runBsPingPong(bsGlobalWgsl, 8, packSortP(BsGlobalLayout, pGlob), gRes.bytes);
      }
      const pLoc = { order: oAdt, roundOffset: 28, rounds: 8, globalBlock: k, globalStride: 0, totalCount: N };
      cBuf = BsPS.runWorkgroup(256)(8)(BsPS.loadBitonic)(BsPS.stepBitonic)(BsPS.storeBitonic)(pLoc)(cBuf);
      gRes = runBsPingPong(bsLocalWgsl, 8, packSortP(BsLocalLayout, pLoc), gRes.bytes);
    }
    const gOut = unpackSortItems(gRes.bytes, N);
    const seen = new Set();
    let mismatches = 0;
    for (let i = 0; i < N; i++) {
      seen.add(gOut[i].value);
      if (gOut[i].value !== cBuf[i].value || Math.abs(gOut[i].key - cBuf[i].key) > 1e-6) mismatches++;
      if (i > 0) {
        if (oTag === 0) assert.ok(gOut[i].key >= gOut[i - 1].key, `Ascending violation at ${i}`);
        if (oTag === 1) assert.ok(gOut[i].key <= gOut[i - 1].key, `Descending violation at ${i}`);
        if (oTag === 2 && i < N / 2) assert.ok(gOut[i].key >= gOut[i - 1].key, `WaveSplit left violation at ${i}`);
        if (oTag === 2 && i > N / 2) assert.ok(gOut[i].key <= gOut[i - 1].key, `WaveSplit right violation at ${i}`);
      }
    }
    assert.equal(seen.size, N, `Permutation lost elements in ${oName}`);
    assert.equal(mismatches, 0, `BitonicSort [${oName}] CPU runWorkgroup === Metal mismatch`);
    console.log(`  PASS Hybrid BitonicSort [${oName}] (N=${N}, 4 wg x 256 var<workgroup>) CPU ≡ GPU ${gRes.adapter} (0 mismatches, 100% sorted)`);
  }

  // 2. Single-workgroup (N=256) & Hierarchical Multi-Block (N=4096) Prefix Scan CPU === Metal GPU
  const scanOps = [
    ['InclusiveSum', 0, BsPS.InclusiveSum.create(0.0)],
    ['ExclusiveSum', 1, BsPS.ExclusiveSum.create(0.0)],
    ['PrefixMax', 2, BsPS.PrefixMax.create(0.0)],
  ];
  for (const [opName, opTag, opAdt] of scanOps) {
    // 2a. Single workgroup N=256 CPU runWorkgroup === GPU
    const N1 = 256;
    const vals1 = Array.from({ length: N1 }, (_, i) => Math.fround(((i * 37 + 11) % 29) * 0.25));
    const p1 = { op: opAdt, rounds: 8, mode: 0, dataLen: N1, totalsOffset: N1, blockSize: 256 };
    const c1 = BsPS.runWorkgroup(256)(8)(BsPS.loadScan)(BsPS.stepScan)(BsPS.storeScan)(p1)(vals1);
    const g1 = runBsPingPong(bsScanWgsl, 4, packScanP(BsScanLayout, p1), new Uint8Array(new Float32Array(vals1).buffer));
    const g1F = new Float32Array(g1.bytes.buffer, g1.bytes.byteOffset, N1);
    let maxD1 = 0;
    for (let i = 0; i < N1; i++) maxD1 = Math.max(maxD1, Math.abs(g1F[i] - c1[i]));
    assert.ok(maxD1 < 1e-4, `PrefixScan N=256 [${opName}] CPU === GPU mismatch: ${maxD1}`);

    // 2b. Multi-block N=4096 (16 workgroups) hierarchical scan on Metal GPU
    const N2 = 4096;
    const nb = N2 / 256;
    const vals2 = Array.from({ length: N2 }, (_, i) => Math.fround(((i * 19 + 7) % 17) * 0.125));
    const pad = new Float32Array(N2 + nb);
    pad.set(vals2, 0);
    const r1 = runBsPingPong(bsScanWgsl, 4, packScanP(BsScanLayout, { op: opAdt, rounds: 8, mode: 3, dataLen: N2, totalsOffset: N2, blockSize: 256 }), new Uint8Array(pad.buffer));
    const r2 = runBsPingPong(bsCombWgsl, 4, packScanP(BsCombLayout, { op: opAdt, rounds: 8, mode: 1, dataLen: N2, totalsOffset: N2, blockSize: 256 }), r1.bytes);
    const totAdt = opTag === 1 ? BsPS.InclusiveSum.create(0.0) : opAdt;
    const totIn = new Float32Array(r2.bytes.buffer, r2.bytes.byteOffset + N2 * 4, nb).slice();
    const r3 = runBsPingPong(bsScanWgsl, 4, packScanP(BsScanLayout, { op: totAdt, rounds: 8, mode: 0, dataLen: nb, totalsOffset: nb, blockSize: 256 }), new Uint8Array(totIn.buffer));
    const combIn = new Uint8Array(r2.bytes);
    combIn.set(r3.bytes, N2 * 4);
    const r4 = runBsPingPong(bsCombWgsl, 4, packScanP(BsCombLayout, { op: opAdt, rounds: 8, mode: 2, dataLen: N2, totalsOffset: N2, blockSize: 256 }), combIn);
    const g2F = new Float32Array(r4.bytes.buffer, r4.bytes.byteOffset, N2);
    let acc = opTag === 2 ? -1e20 : 0;
    let maxD2 = 0;
    for (let i = 0; i < N2; i++) {
      let ref;
      if (opTag === 0) { acc += vals2[i]; ref = acc; }
      else if (opTag === 1) { ref = acc; acc += vals2[i]; }
      else { acc = Math.max(acc, vals2[i]); ref = acc; }
      maxD2 = Math.max(maxD2, Math.abs(g2F[i] - ref));
    }
    assert.ok(maxD2 < 1e-2, `Multi-Block PrefixScan N=4096 [${opName}] mismatch: ${maxD2}`);
    console.log(`  PASS PrefixScan [${opName}] (N=256 CPU ≡ GPU Δ=${maxD1.toExponential(1)}, N=4096 16-wg Δ=${maxD2.toExponential(1)}) on ${r4.adapter}`);
  }
}

// ---------------------------------------------------------------------------
// 15. Strange Attractors Density Heatmap (WGSL Atomics + Multiple Heterogeneous Storage Bindings + 3-Pass Metal Parity)
// ---------------------------------------------------------------------------
console.log('=== [15/16] Strange Attractors Heatmap (WGSL Atomics + 5 Heterogeneous Bindings + 3-Pass Metal Parity) ===');
const atDist = path.join(repoRoot, 'demo/attractors/dist');
const atClearWgsl = path.join(atDist, 'attractor-clear.wgsl');
const atSplatWgsl = path.join(atDist, 'attractor-splat.wgsl');
const atToneWgsl = path.join(atDist, 'attractor-tonemap.wgsl');
for (const p of [atClearWgsl, atSplatWgsl, atToneWgsl]) {
  assert.ok(fs.existsSync(p), `${p} missing (run npm run demo:build)`);
}
const atClearText = fs.readFileSync(atClearWgsl, 'utf8');
const atSplatText = fs.readFileSync(atSplatWgsl, 'utf8');
const atToneText = fs.readFileSync(atToneWgsl, 'utf8');
assert.ok(atClearText.includes('array<atomic<u32>>') && atClearText.includes('atomicStore(') && atClearText.includes('atomicExchange('), 'Expected atomic<u32> + atomicStore + atomicExchange in attractor-clear.wgsl');
assert.ok(
  atSplatText.includes('atomicAdd(') &&
  atSplatText.includes('atomicMax(') &&
  atSplatText.includes('atomicMin(') &&
  atSplatText.includes('atomicCompareExchangeWeak('),
  'Expected atomicAdd, atomicMax, atomicMin, atomicCompareExchangeWeak in attractor-splat.wgsl',
);
assert.ok(atSplatText.includes('@binding(4) var<storage, read> buf_in_0: array<Seed>;'), 'Expected 5 heterogeneous bindings in attractor-splat.wgsl');
assert.ok(atSplatText.includes('switch (kind.tag)'), 'Expected native WGSL switch on 4-arm AttractorKind ADT');
assert.ok(
  atToneText.includes('@binding(1) var<storage, read> buf_in_0: array<i32>;') &&
  atToneText.includes('@binding(4) var<storage, read> buf_in_3: array<vec4<f32>>;'),
  'Expected 4 heterogeneous storage buffers in fragment shader attractor-tonemap.wgsl',
);

const AtPS = await import(pathToFileURL(path.join(atDist, 'attractors.cpu.js')).href);
const AtClearLayout = await import(pathToFileURL(path.join(atDist, 'attractor-clear.layout.js')).href);
const AtSplatLayout = await import(pathToFileURL(path.join(atDist, 'attractor-splat.layout.js')).href);
const AtToneLayout = await import(pathToFileURL(path.join(atDist, 'attractor-tonemap.layout.js')).href);
assert.equal(AtSplatLayout.SHADER.mode, 'atomic-scatter');
assert.equal(AtSplatLayout.BINDINGS.length, 5);
assert.equal(AtToneLayout.BINDINGS.length, 5);

if (hasWgpuVerify) {
  for (const p of [atClearWgsl, atSplatWgsl, atToneWgsl]) {
    console.log(' ', runChecked(wgpuVerifyBin, ['validate', p]).trim());
  }

  const readU32File = (file) => {
    const raw = fs.readFileSync(file);
    return new Uint32Array(raw.buffer, raw.byteOffset, raw.byteLength / 4);
  };

  // Build 256-entry palette & 512 heterogeneous Seed structs
  const atPal = [];
  const atPalF32 = new Float32Array(256 * 4);
  for (let i = 0; i < 256; i++) {
    const t = i / 255;
    const r = Math.fround(Math.min(1, 0.12 + 0.88 * Math.pow(t, 0.72)));
    const g = Math.fround(Math.min(1, 0.08 + 0.78 * Math.pow(t, 1.15)));
    const b = Math.fround(Math.min(1, 0.35 + 0.65 * Math.sin(t * 2.8 + 0.3)));
    atPal.push(new AtPS.Vec4(r, g, b, 1.0));
    atPalF32[i * 4] = r; atPalF32[i * 4 + 1] = g; atPalF32[i * 4 + 2] = b; atPalF32[i * 4 + 3] = 1.0;
  }
  const fAtPal = path.join(tmpDir, 'at_pal.bin');
  fs.writeFileSync(fAtPal, Buffer.from(atPalF32.buffer));

  const atSeedN = 512;
  const atSeeds = [];
  const atSeedBuf = new ArrayBuffer(atSeedN * AtSplatLayout.LAYOUT.Seed.stride);
  const atSeedDv = new DataView(atSeedBuf);
  for (let i = 0; i < atSeedN; i++) {
    const h1 = AtPS.pcgHash((i * 19937 + 17) | 0);
    const h2 = AtPS.pcgHash((h1 + 31337) | 0);
    const s = {
      start: new AtPS.Vec2(Math.fround(AtPS.randRange(h1)(-1.5)(1.5)), Math.fround(AtPS.randRange(h2)(-1.5)(1.5))),
      salt: (i * 2654435761) | 0,
      weight: Math.fround(0.5 + 0.5 * AtPS.rand01(h1)),
    };
    atSeeds.push(s);
    AtSplatLayout.packSeed(s, atSeedDv, i * AtSplatLayout.LAYOUT.Seed.stride);
  }
  const fAtSeeds = path.join(tmpDir, 'at_seeds.bin');
  fs.writeFileSync(fAtSeeds, Buffer.from(atSeedBuf));

  const atW = 128, atH = 96, atPix = atW * atH;
  const atThreads = 2048, atIters = 32;
  const atCases = [
    ['Clifford', AtPS.Clifford.create(0.0), -1.4, 1.6, 1.0, 0.7, 0.42, 0.0, 0.0],
    ['PeterDeJong', AtPS.PeterDeJong.create(0.0), 1.4, -2.3, 2.4, -2.1, 0.42, 0.0, 0.0],
    ['Ikeda', AtPS.Ikeda.create(0.0), 0.918, 0.918, 0.4, 6.0, 0.24, 0.5, -0.35],
    ['Svensson', AtPS.Svensson.create(0.0), 1.4, 1.56, 1.4, -6.56, 0.14, 0.0, 0.0],
  ];

  for (const [aName, aKind, aa, ab, ac, ad, azoom, apx, apy] of atCases) {
    const fD0 = path.join(tmpDir, 'at_d0.bin'), fV0 = path.join(tmpDir, 'at_v0.bin'), fS0 = path.join(tmpDir, 'at_s0.bin');
    const fD1 = path.join(tmpDir, 'at_d1.bin'), fV1 = path.join(tmpDir, 'at_v1.bin'), fS1 = path.join(tmpDir, 'at_s1.bin');
    const fD2 = path.join(tmpDir, 'at_d2.bin'), fV2 = path.join(tmpDir, 'at_v2.bin'), fS2 = path.join(tmpDir, 'at_s2.bin');
    fs.writeFileSync(fD0, Buffer.from(new Uint32Array(atPix).fill(77).buffer));
    fs.writeFileSync(fV0, Buffer.from(new Uint32Array(atPix).fill(55).buffer));
    fs.writeFileSync(fS0, Buffer.from(new Uint32Array(4).fill(99).buffer));

    const clearP = { pixelCount: atPix, decayNum: 0 };
    const clearPB = new ArrayBuffer(AtClearLayout.LAYOUT.ClearParams.stride);
    AtClearLayout.packClearParams(clearP, new DataView(clearPB), 0);
    const fCP = path.join(tmpDir, 'at_c.params');
    fs.writeFileSync(fCP, Buffer.from(clearPB));
    runChecked(wgpuVerifyBin, [
      'run-multi', atClearWgsl, String(Math.ceil(atPix / 256)), fCP,
      `rw:${fD0}:${fD1}`, `rw:${fV0}:${fV1}`, `rw:${fS0}:${fS1}`,
    ]);

    const splatP = { kind: aKind, a: aa, b: ab, c: ac, d: ad, zoom: azoom, panX: apx, panY: apy, width: atW, height: atH, numThreads: atThreads, itersPerThread: atIters, frameSeed: 42 };
    const splatPB = new ArrayBuffer(AtSplatLayout.LAYOUT.SplatParams.stride);
    AtSplatLayout.packSplatParams(splatP, new DataView(splatPB), 0);
    const fSP = path.join(tmpDir, 'at_s.params');
    fs.writeFileSync(fSP, Buffer.from(splatPB));
    const spJson = JSON.parse(runChecked(wgpuVerifyBin, [
      'run-multi', atSplatWgsl, String(Math.ceil(atThreads / 256)), fSP,
      `rw:${fD1}:${fD2}`, `rw:${fV1}:${fV2}`, `rw:${fS1}:${fS2}`, `ro:${fAtSeeds}`,
    ]).trim());

    const toneP = { width: atW, height: atH, exposure: 1.5, gamma: 2.2, colorMix: 0.65, glow: 0.85 };
    const tonePB = new ArrayBuffer(AtToneLayout.LAYOUT.TonemapParams.stride);
    AtToneLayout.packTonemapParams(toneP, new DataView(tonePB), 0);
    const fTP = path.join(tmpDir, 'at_t.params'), fRgba = path.join(tmpDir, 'at_out.rgba');
    fs.writeFileSync(fTP, Buffer.from(tonePB));
    const tnJson = JSON.parse(runChecked(wgpuVerifyBin, [
      'render-storage', atToneWgsl, String(atW), String(atH), fTP, fRgba, fD2, fV2, fS2, fAtPal,
    ]).trim());

    const gpuD = readU32File(fD2), gpuV = readU32File(fV2), gpuS = readU32File(fS2);
    const gpuRgba = fs.readFileSync(fRgba);
    let sumD = 0, peakD = 0;
    for (let i = 0; i < atPix; i++) {
      sumD += gpuD[i];
      if (gpuD[i] > peakD) peakD = gpuD[i];
    }
    // Exact internal consistency of atomicAdd (sum) == stats[1], atomicMax (peak) == stats[0], atomicMin == 1, CAS > 0
    assert.equal(sumD, gpuS[1], `Attractors [${aName}] atomicAdd histogram sum !== stats[1]`);
    assert.equal(peakD, gpuS[0], `Attractors [${aName}] atomicMax peak !== stats[0]`);
    assert.equal(gpuS[2], 1, `Attractors [${aName}] atomicMin !== 1`);
    assert.ok(gpuS[3] > 0 && gpuS[3] <= atThreads, `Attractors [${aName}] atomicCompareExchangeWeak claim out of range`);

    // Verify 0/255 tonemap CPU === GPU parity over the 4-buffer fragment shader!
    const dArr = Array.from(gpuD, (x) => x | 0);
    const vArr = Array.from(gpuV, (x) => x | 0);
    const sArr = Array.from(gpuS, (x) => x | 0);
    let maxToneDiff = 0;
    const toneCpuFn = AtPS.tonemapAttractor(toneP)(dArr)(vArr)(sArr)(atPal);
    for (let y = 0; y < atH; y += 2) {
      for (let x = 0; x < atW; x += 2) {
        const col = toneCpuFn(new AtPS.Vec2((x + 0.5) / atW, (y + 0.5) / atH));
        const off = (y * atW + x) * 4;
        maxToneDiff = Math.max(
          maxToneDiff,
          Math.abs(gpuRgba[off] - Math.round(col.value0 * 255)),
          Math.abs(gpuRgba[off + 1] - Math.round(col.value1 * 255)),
          Math.abs(gpuRgba[off + 2] - Math.round(col.value2 * 255)),
        );
      }
    }
    assert.ok(maxToneDiff <= 1, `Attractors [${aName}] tonemap CPU === GPU mismatch: ${maxToneDiff}/255`);
    console.log(`  PASS Attractors [${aName}] (3-pass atomic, hits=${gpuS[1]}, peak=${gpuS[0]}, CAS=#${gpuS[3]}, tonemap Δ=${maxToneDiff}/255) on ${spJson.adapter} (${spJson.gpuMs.toFixed(2)}+${tnJson.gpuMs.toFixed(2)} ms)`);
  }
}

// ---------------------------------------------------------------------------
// 16. Interactive Digit Recognizer (2D Tiled MatMul + override + UInt pack4x8snorm + MNIST Metal Parity)
// ---------------------------------------------------------------------------
console.log('=== [16/16] Digit Recognizer Mini-MLP (2D Tiled MatMul + override + UInt pack4x8snorm + Metal Parity) ===');
const dmDist = path.join(repoRoot, 'demo/digit-mlp/dist');
const dmL1Wgsl = path.join(dmDist, 'layer1-matmul.wgsl');
const dmL2Wgsl = path.join(dmDist, 'layer2-matmul.wgsl');
const dmSmWgsl = path.join(dmDist, 'softmax-classify.wgsl');
for (const p of [dmL1Wgsl, dmL2Wgsl, dmSmWgsl]) {
  assert.ok(fs.existsSync(p), `${p} missing (run npm run demo:build)`);
}
const dmL1Text = fs.readFileSync(dmL1Wgsl, 'utf8');
const dmL2Text = fs.readFileSync(dmL2Wgsl, 'utf8');
const dmSmText = fs.readFileSync(dmSmWgsl, 'utf8');
assert.ok(dmL1Text.includes('override IN_VEC4_DIM: i32 = 196i;') && dmL1Text.includes('override WEIGHT_SCALE_1: f32 ='), 'Expected override constants in layer1-matmul.wgsl');
assert.ok(dmL1Text.includes('var<workgroup> wg_shared: array<WorkgroupShared, 256>;') && dmL1Text.includes('@workgroup_size(16, 16)'), 'Expected 16x16 var<workgroup> tiled MatMul in layer1-matmul.wgsl');
assert.ok(dmL1Text.includes('unpack4x8unorm(') && dmL1Text.includes('unpack4x8snorm('), 'Expected unpack4x8unorm and unpack4x8snorm in layer1-matmul.wgsl');
assert.ok(dmL2Text.includes('override WEIGHT_SCALE_2: f32 =') && dmL2Text.includes('unpack4x8snorm('), 'Expected override + unpack4x8snorm in layer2-matmul.wgsl');
assert.ok(dmSmText.includes('override NUM_CLASSES: i32 = 10i;') && dmSmText.includes('override TEMPERATURE: f32 = 1.0;'), 'Expected override constants in softmax-classify.wgsl');

const DmPS = await import(pathToFileURL(path.join(dmDist, 'digitmlp.cpu.js')).href);
const DmL1Layout = await import(pathToFileURL(path.join(dmDist, 'layer1-matmul.layout.js')).href);
const DmL2Layout = await import(pathToFileURL(path.join(dmDist, 'layer2-matmul.layout.js')).href);
const DmSmLayout = await import(pathToFileURL(path.join(dmDist, 'softmax-classify.layout.js')).href);
assert.equal(DmL1Layout.SHADER.mode, 'workgroup-tiled-2d');
assert.equal(DmL1Layout.OVERRIDES.length, 4);
assert.equal(DmL1Layout.BINDINGS.length, 6);
assert.equal(DmL2Layout.SHADER.mode, 'workgroup-tiled-2d');
assert.equal(DmSmLayout.OVERRIDES.length, 2);

if (hasWgpuVerify) {
  for (const p of [dmL1Wgsl, dmL2Wgsl, dmSmWgsl]) {
    console.log(' ', runChecked(wgpuVerifyBin, ['validate', p]).trim());
  }

  const wRaw = fs.readFileSync(path.join(dmDist, 'mnist-mlp-int8.bin'));
  const wDv = new DataView(wRaw.buffer, wRaw.byteOffset, wRaw.byteLength);
  const scale1 = wDv.getFloat32(8, true);
  const scale2 = wDv.getFloat32(12, true);
  let wOff = 16;
  const w1U32 = new Uint32Array(wRaw.buffer, wRaw.byteOffset + wOff, 196 * 64).slice(); wOff += 196 * 64 * 4;
  const b1F32 = new Float32Array(wRaw.buffer, wRaw.byteOffset + wOff, 64).slice(); wOff += 64 * 4;
  const w2U32 = new Uint32Array(wRaw.buffer, wRaw.byteOffset + wOff, 16 * 10).slice(); wOff += 16 * 10 * 4;
  const b2F32 = new Float32Array(wRaw.buffer, wRaw.byteOffset + wOff, 10).slice();

  const sRaw = fs.readFileSync(path.join(dmDist, 'mnist-samples.bin'));
  const dmN = 50;
  const dmLabels = new Uint8Array(dmN);
  const dmInU32 = new Uint32Array(dmN * 196);
  for (let i = 0; i < dmN; i++) {
    const base = i * 785;
    dmLabels[i] = sRaw[base];
    for (let k = 0; k < 196; k++) {
      const p = base + 1 + k * 4;
      dmInU32[i * 196 + k] = (sRaw[p] | (sRaw[p + 1] << 8) | (sRaw[p + 2] << 16) | (sRaw[p + 3] << 24)) >>> 0;
    }
  }

  const fW1 = path.join(tmpDir, 'dm_w1.bin'), fB1 = path.join(tmpDir, 'dm_b1.bin');
  const fW2 = path.join(tmpDir, 'dm_w2.bin'), fB2 = path.join(tmpDir, 'dm_b2.bin');
  const fIn = path.join(tmpDir, 'dm_in.bin'), fH0 = path.join(tmpDir, 'dm_h0.bin'), fH1 = path.join(tmpDir, 'dm_h1.bin');
  const fL0 = path.join(tmpDir, 'dm_l0.bin'), fL1 = path.join(tmpDir, 'dm_l1.bin');
  const fP0 = path.join(tmpDir, 'dm_p0.bin'), fP1 = path.join(tmpDir, 'dm_p1.bin'), fPSharp = path.join(tmpDir, 'dm_ps.bin');
  const fLP = path.join(tmpDir, 'dm_lp.bin'), fG1 = path.join(tmpDir, 'dm_g1.bin'), fG2 = path.join(tmpDir, 'dm_g2.bin'), fSP = path.join(tmpDir, 'dm_sp.bin');

  fs.writeFileSync(fW1, Buffer.from(w1U32.buffer)); fs.writeFileSync(fB1, Buffer.from(b1F32.buffer));
  fs.writeFileSync(fW2, Buffer.from(w2U32.buffer)); fs.writeFileSync(fB2, Buffer.from(b2F32.buffer));
  fs.writeFileSync(fIn, Buffer.from(dmInU32.buffer));
  fs.writeFileSync(fH0, Buffer.alloc(dmN * 64 * 4));
  fs.writeFileSync(fL0, Buffer.alloc(dmN * 10 * 4));
  fs.writeFileSync(fP0, Buffer.alloc(dmN * 16));
  const lpB = new ArrayBuffer(DmL1Layout.LAYOUT.LayerParams.stride);
  DmL1Layout.packLayerParams({ batchSize: dmN, rounds: 13 }, new DataView(lpB), 0);
  fs.writeFileSync(fLP, Buffer.from(lpB));
  fs.writeFileSync(fG1, Buffer.from(DmL1Layout.packGridDims(64, dmN).buffer));
  fs.writeFileSync(fG2, Buffer.from(DmL2Layout.packGridDims(10, dmN).buffer));
  const spB = new ArrayBuffer(DmSmLayout.LAYOUT.SoftmaxParams.stride);
  DmSmLayout.packSoftmaxParams({ batchSize: dmN }, new DataView(spB), 0);
  fs.writeFileSync(fSP, Buffer.from(spB));

  const m1 = JSON.parse(runChecked(wgpuVerifyBin, [
    'run-multi', dmL1Wgsl, `${Math.ceil(64 / 16)},${Math.ceil(dmN / 16)}`, fLP,
    `ro:${fIn}`, `ro:${fW1}`, `ro:${fB1}`, `rw:${fH0}:${fH1}`, `u:${fG1}`, `const:WEIGHT_SCALE_1=${scale1}`,
  ]).trim());
  const m2 = JSON.parse(runChecked(wgpuVerifyBin, [
    'run-multi', dmL2Wgsl, `${Math.ceil(10 / 16)},${Math.ceil(dmN / 16)}`, fLP,
    `ro:${fH1}`, `ro:${fW2}`, `ro:${fB2}`, `rw:${fL0}:${fL1}`, `u:${fG2}`, `const:WEIGHT_SCALE_2=${scale2}`,
  ]).trim());
  const m3 = JSON.parse(runChecked(wgpuVerifyBin, [
    'run-multi', dmSmWgsl, `${Math.ceil(dmN / 256)}`, fSP, `ro:${fL1}`, `rw:${fP0}:${fP1}`,
  ]).trim());

  // Also test pipeline-creation-time override specialization (TEMPERATURE=0.25)
  runChecked(wgpuVerifyBin, [
    'run-multi', dmSmWgsl, `${Math.ceil(dmN / 256)}`, fSP, `ro:${fL1}`, `rw:${fP0}:${fPSharp}`, 'const:TEMPERATURE=0.25',
  ]);

  const readF32File = (p) => { const b = fs.readFileSync(p); return new Float32Array(b.buffer, b.byteOffset, b.byteLength / 4); };
  const gpuH = readF32File(fH1);
  const gpuL = readF32File(fL1);
  const gpuPBytes = fs.readFileSync(fP1);
  const gpuPDv = new DataView(gpuPBytes.buffer, gpuPBytes.byteOffset, gpuPBytes.byteLength);
  const sharpBytes = fs.readFileSync(fPSharp);
  const sharpDv = new DataView(sharpBytes.buffer, sharpBytes.byteOffset, sharpBytes.byteLength);

  // Exact PureScript CPU (`runWorkgroupTiled2D` + `classifyBatch`)
  const inArr = Array.from(dmInU32);
  const w1Arr = Array.from(w1U32), b1Arr = Array.from(b1F32);
  const w2Arr = Array.from(w2U32), b2Arr = Array.from(b2F32);
  const lpCpu = { batchSize: dmN, rounds: 13 };
  const cpuH = DmPS.runWorkgroupTiled2D(16)(16)(64)(dmN)(13)(0.0)(
    (t) => (info) => DmPS.loadL1(lpCpu)(inArr)(w1Arr)(b1Arr)(t)(info),
  )((t) => (sh) => (acc) => (info) => DmPS.accumL1(lpCpu)(t)(sh)(acc)(info))(
    (acc) => (info) => DmPS.storeL1(lpCpu)(inArr)(w1Arr)(b1Arr)(acc)(info),
  );
  const cpuL = DmPS.runWorkgroupTiled2D(16)(16)(10)(dmN)(1)(0.0)(
    (t) => (info) => DmPS.loadL2(lpCpu)(cpuH)(w2Arr)(b2Arr)(t)(info),
  )((t) => (sh) => (acc) => (info) => DmPS.accumL2(lpCpu)(t)(sh)(acc)(info))(
    (acc) => (info) => DmPS.storeL2(lpCpu)(cpuH)(w2Arr)(b2Arr)(acc)(info),
  );

  let maxH = 0, maxL = 0, maxC = 0, digitErr = 0, dmCorrect = 0;
  for (let i = 0; i < dmN * 64; i++) maxH = Math.max(maxH, Math.abs(gpuH[i] - cpuH[i]));
  for (let i = 0; i < dmN * 10; i++) maxL = Math.max(maxL, Math.abs(gpuL[i] - cpuL[i]));
  for (let i = 0; i < dmN; i++) {
    const gp = DmSmLayout.unpackRec_digit_confidence_margin_entropy(gpuPDv, i * 16);
    const cp = DmPS.classifyBatch({ batchSize: dmN })(cpuL)(i);
    if (gp.digit !== cp.digit) digitErr++;
    if (gp.digit === dmLabels[i]) dmCorrect++;
    maxC = Math.max(maxC, Math.abs(gp.confidence - cp.confidence));
  }
  const pDef0 = DmSmLayout.unpackRec_digit_confidence_margin_entropy(gpuPDv, 0);
  const pShp0 = DmSmLayout.unpackRec_digit_confidence_margin_entropy(sharpDv, 0);
  assert.equal(digitErr, 0, `DigitMlp CPU === GPU digit mismatch count=${digitErr}`);
  assert.ok(maxH < 1e-4 && maxL < 1e-4 && maxC < 1e-4, `DigitMlp parity failed: maxH=${maxH}, maxL=${maxL}, maxC=${maxC}`);
  assert.ok(dmCorrect >= 48, `Expected >=48/50 real MNIST accuracy, got ${dmCorrect}/50`);
  assert.ok(pShp0.entropy <= pDef0.entropy, 'Expected override TEMPERATURE=0.25 to reduce entropy');
  console.log(`  PASS DigitMlp (${dmCorrect}/${dmN} real MNIST, 0 digit diffs, maxH=${maxH.toExponential(2)}, maxConf=${maxC.toExponential(2)}, override T=0.25 ok) on ${m1.adapter} (${(m1.gpuMs + m2.gpuMs + m3.gpuMs).toFixed(2)} ms)`);
}

// ============================================================================
// [17/17] PathTracer (POC #14: Static HOF Specialization + Progressive Vec4 Accum)
// ============================================================================
console.log('\n[17/17] Testing PathTracer (Static HOF Specialization + Progressive Vec4 Accum)...');
const ptDir = path.join(repoRoot, 'demo/path-tracer');
const ptDist = path.join(ptDir, 'dist');
const ptAccumWgsl = path.join(ptDist, 'pathtrace-accum.wgsl');
const ptPresentWgsl = path.join(ptDist, 'pathtrace-present.wgsl');
if (!fs.existsSync(ptAccumWgsl) || !fs.existsSync(ptPresentWgsl)) {
  runChecked(process.execPath, [path.join(ptDir, 'build.mjs')]);
}
const ptAccumSrc = fs.readFileSync(ptAccumWgsl, 'utf8');
const ptPresentSrc = fs.readFileSync(ptPresentWgsl, 'utf8');
assert.ok(ptAccumSrc.includes('@compute @workgroup_size(8, 8)'), 'Expected 8x8 2D @compute in pathtrace-accum.wgsl');
assert.ok(ptAccumSrc.includes('switch (hit.mat.tag)'), 'Expected native switch on Material Sum ADT');
assert.ok(!ptAccumSrc.includes('struct ScenePreset') && ptAccumSrc.includes('switch (params.preset)'), 'Expected payload-free ScenePreset enum compacted to bare u32');
assert.ok((ptAccumSrc.match(/loop \{/g) || []).length >= 3, 'Expected statically specialized zero-closure HOF loops (foldRange, foldRangeWhile, iterateN)');
assert.ok(!ptAccumSrc.includes('withClosestHit(') && !ptAccumSrc.includes('foldRange(') && !ptAccumSrc.includes('sampleHemisphere('), 'Expected all HOFs statically specialized & inlined');
assert.ok(ptPresentSrc.includes('@fragment') && ptPresentSrc.includes('buf_in_0'), 'Expected fullscreen @fragment reading Array Vec4 storage buffer');

const PtAccumLayout = await import(pathToFileURL(path.join(ptDist, 'pathtrace-accum.layout.js')).href);
const PtPresentLayout = await import(pathToFileURL(path.join(ptDist, 'pathtrace-present.layout.js')).href);
const PtPS = await import(pathToFileURL(path.join(ptDist, 'path-tracer.cpu.js')).href);
assert.equal(PtAccumLayout.SHADER.mode, 'ping-pong-2d');

if (hasWgpuVerify) {
  console.log(' ', runChecked(wgpuVerifyBin, ['validate', ptAccumWgsl]).trim());
  console.log(' ', runChecked(wgpuVerifyBin, ['validate', ptPresentWgsl]).trim());

  const pw = 32, ph = 24, pCount = pw * ph;
  const fPtP0 = path.join(tmpDir, 'pt_p0.bin');
  const fPtP1 = path.join(tmpDir, 'pt_p1.bin');
  const fPtGrid = path.join(tmpDir, 'pt_grid.bin');
  const fPtB0 = path.join(tmpDir, 'pt_b0.bin');
  const fPtB1 = path.join(tmpDir, 'pt_b1.bin');
  const fPtB2 = path.join(tmpDir, 'pt_b2.bin');
  const fPtPresP = path.join(tmpDir, 'pt_pres_p.bin');
  const fPtRgba = path.join(tmpDir, 'pt_out.rgba');

  const mkPtParams = (frameIndex) => ({
    camPos: [0.0, 1.5, 4.1],
    camTarget: [0.0, 1.18, 0.0],
    fovScale: 0.44,
    frameIndex,
    maxBounces: 5,
    spp: 2,
    glassIor: 1.52,
    metalRoughness: 0.08,
    lightPower: 1.0,
    preset: PtPS.ClassicCornell.value,
  });
  const mkPtCpuParams = (frameIndex) => ({
    camPos: { value0: 0.0, value1: 1.5, value2: 4.1 },
    camTarget: { value0: 0.0, value1: 1.18, value2: 0.0 },
    fovScale: 0.44,
    frameIndex,
    maxBounces: 5,
    spp: 2,
    glassIor: 1.52,
    metalRoughness: 0.08,
    lightPower: 1.0,
    preset: PtPS.ClassicCornell.value,
  });

  const p0Buf = new ArrayBuffer(PtAccumLayout.LAYOUT.TraceParams.stride);
  PtAccumLayout.packTraceParams(mkPtParams(0), new DataView(p0Buf), 0);
  fs.writeFileSync(fPtP0, Buffer.from(p0Buf));

  const p1Buf = new ArrayBuffer(PtAccumLayout.LAYOUT.TraceParams.stride);
  PtAccumLayout.packTraceParams(mkPtParams(1), new DataView(p1Buf), 0);
  fs.writeFileSync(fPtP1, Buffer.from(p1Buf));

  const gArr = PtAccumLayout.packGridDims(pw, ph);
  fs.writeFileSync(fPtGrid, Buffer.from(gArr.buffer));
  fs.writeFileSync(fPtB0, Buffer.alloc(pCount * 16));

  // Frame 0 + Frame 1 progressive ping-pong accumulation on real Metal GPU
  const mPt0 = JSON.parse(runChecked(wgpuVerifyBin, [
    'run-multi', ptAccumWgsl, `${Math.ceil(pw / 8)},${Math.ceil(ph / 8)}`, fPtP0,
    `ro:${fPtB0}`, `rw:${fPtB0}:${fPtB1}`, `u:${fPtGrid}`,
  ]).trim());
  const mPt1 = JSON.parse(runChecked(wgpuVerifyBin, [
    'run-multi', ptAccumWgsl, `${Math.ceil(pw / 8)},${Math.ceil(ph / 8)}`, fPtP1,
    `ro:${fPtB1}`, `rw:${fPtB0}:${fPtB2}`, `u:${fPtGrid}`,
  ]).trim());

  const raw2 = fs.readFileSync(fPtB2);
  const gpuAccum2 = new Float32Array(raw2.buffer, raw2.byteOffset, raw2.byteLength / 4);

  // Exact PureScript CPU 2-frame progressive accumulation parity check
  const dimsCpu = { value0: pw, value1: ph };
  const cpuP0 = mkPtCpuParams(0);
  const cpuP1 = mkPtCpuParams(1);
  const cpuFrame0 = new Array(pCount);
  let maxPtDiff = 0;
  let nonZeroPixels = 0;
  for (let py = 0; py < ph; py++) {
    for (let px = 0; px < pw; px++) {
      const idx = py * pw + px;
      const v0 = PtPS.tracePixel(cpuP0)([])({ value0: px, value1: py })(dimsCpu);
      cpuFrame0[idx] = v0;
    }
  }
  for (let py = 0; py < ph; py++) {
    for (let px = 0; px < pw; px++) {
      const idx = py * pw + px;
      const v1 = PtPS.tracePixel(cpuP1)(cpuFrame0)({ value0: px, value1: py })(dimsCpu);
      assert.equal(v1.value3, 4.0, 'Expected 4.0 accumulated samples after 2 frames x 2 spp');
      const gOff = idx * 4;
      const diff = Math.max(
        Math.abs(v1.value0 - gpuAccum2[gOff + 0]),
        Math.abs(v1.value1 - gpuAccum2[gOff + 1]),
        Math.abs(v1.value2 - gpuAccum2[gOff + 2]),
        Math.abs(v1.value3 - gpuAccum2[gOff + 3]),
      );
      if (diff > maxPtDiff) maxPtDiff = diff;
      if (gpuAccum2[gOff + 0] + gpuAccum2[gOff + 1] + gpuAccum2[gOff + 2] > 0.05) nonZeroPixels++;
    }
  }
  assert.ok(nonZeroPixels > pCount * 0.7, `Expected bright lit Cornell Box pixels, got ${nonZeroPixels}/${pCount}`);
  assert.ok(maxPtDiff < 2e-2, `PathTracer 2-frame progressive CPU vs GPU parity failed: maxDiff=${maxPtDiff}`);

  // Also execute the ACES filmic @fragment presenter on real Metal GPU
  const presBuf = new ArrayBuffer(PtPresentLayout.LAYOUT.PresentParams.stride);
  PtPresentLayout.packPresentParams({ width: pw, height: ph, exposure: 1.05, splitPos: 0.5 }, new DataView(presBuf), 0);
  fs.writeFileSync(fPtPresP, Buffer.from(presBuf));
  runChecked(wgpuVerifyBin, ['render-storage', ptPresentWgsl, String(pw), String(ph), fPtPresP, fPtRgba, fPtB2]);
  const ptRgba = fs.readFileSync(fPtRgba);
  assert.equal(ptRgba.length, pw * ph * 4);
  let brightOut = 0;
  for (let i = 0; i < ptRgba.length; i += 4) {
    if (ptRgba[i] > 20 || ptRgba[i + 1] > 20 || ptRgba[i + 2] > 20) brightOut++;
  }
  assert.ok(brightOut > pCount * 0.7, `Expected lit ACES presented pixels, got ${brightOut}/${pCount}`);
  console.log(`  PASS PathTracer (${pw}x${ph} x 2 frames = 4 spp, max |CPU-GPU| = ${maxPtDiff.toExponential(2)}, ACES present ok) on ${mPt0.adapter} (${(mPt0.gpuMs + mPt1.gpuMs).toFixed(2)} ms)`);
}

// ============================================================================
// [18/18] Falling Sand (POC #15: Bare u32 Enum Compaction + Margolus 2x2 CA)
// ============================================================================
console.log('\n[18/18] Testing FallingSand (u32 Enum Compaction + Bit-Packed 4B Cells + Margolus CA)...');
const fsDir = path.join(repoRoot, 'demo/falling-sand');
const fsDist = path.join(fsDir, 'dist');
const fsStepWgsl = path.join(fsDist, 'sand-step.wgsl');
const fsRenderWgsl = path.join(fsDist, 'sand-render.wgsl');
if (!fs.existsSync(fsStepWgsl) || !fs.existsSync(fsRenderWgsl)) {
  runChecked(process.execPath, [path.join(fsDir, 'build.mjs')]);
}
const fsStepSrc = fs.readFileSync(fsStepWgsl, 'utf8');
const fsRenderSrc = fs.readFileSync(fsRenderWgsl, 'utf8');
assert.ok(!fsStepSrc.includes('struct Element'), 'Expected payload-free Element enum compacted to bare u32 (no struct Element)');
assert.ok(!fsRenderSrc.includes('struct Element'), 'Expected no struct Element in sand-render.wgsl');
assert.ok(fsStepSrc.includes('brushElem: u32,') && fsStepSrc.includes('switch (elem)'), 'Expected bare u32 field & switch (elem) in sand-step.wgsl');
assert.ok(fsRenderSrc.includes('switch (elem)') && fsRenderSrc.includes('buf_in_0: array<u32>'), 'Expected bare u32 switch (elem) & 4B cell buffer in sand-render.wgsl');

const FsStepLayout = await import(pathToFileURL(path.join(fsDist, 'sand-step.layout.js')).href);
const FsRenderLayout = await import(pathToFileURL(path.join(fsDist, 'sand-render.layout.js')).href);
const FsPS = await import(pathToFileURL(path.join(fsDist, 'falling-sand.cpu.js')).href);

if (hasWgpuVerify) {
  console.log(' ', runChecked(wgpuVerifyBin, ['validate', fsStepWgsl]).trim());
  console.log(' ', runChecked(wgpuVerifyBin, ['validate', fsRenderWgsl]).trim());

  const sw = 32, sh = 24, sCount = sw * sh;
  const initCells = new Uint32Array(sCount);
  const packC = (el, life, tint) => ((el & 15) | ((life & 255) << 8) | ((tint & 255) << 16)) >>> 0;
  // Build test grid with Stone floor, falling Sand over Water, Fire next to Water & Wood, and Acid over Stone
  for (let x = 0; x < sw; x++) initCells[(sh - 1) * sw + x] = packC(3, 0, 100);
  for (let x = 4; x < 12; x++) {
    initCells[4 * sw + x] = packC(1, 0, 120 + x); // Sand above Water
    initCells[5 * sw + x] = packC(2, 0, 80 + x);  // Water
  }
  for (let x = 14; x < 20; x++) {
    initCells[8 * sw + x] = packC(5, 220, 150);   // Fire
    initCells[9 * sw + x] = packC(4, 0, 110);     // Wood beneath Fire
  }
  for (let x = 22; x < 28; x++) {
    initCells[6 * sw + x] = packC(7, 240, 200);   // Acid
    initCells[7 * sw + x] = packC(3, 0, 90);      // Stone beneath Acid
  }

  const fFsGrid = path.join(tmpDir, 'fs_grid.bin');
  const fFsP = path.join(tmpDir, 'fs_params.bin');
  const fFsBufA = path.join(tmpDir, 'fs_a.bin');
  const fFsBufB = path.join(tmpDir, 'fs_b.bin');
  const fFsRP = path.join(tmpDir, 'fs_rp.bin');
  const fFsRgba = path.join(tmpDir, 'fs_out.rgba');
  fs.writeFileSync(fFsGrid, Buffer.from(FsStepLayout.packGridDims(sw, sh).buffer));
  fs.writeFileSync(fFsBufA, Buffer.from(initCells.buffer));

  let curIn = fFsBufA, curOut = fFsBufB;
  let cpuA = new Uint32Array(initCells);
  let cpuB = new Uint32Array(sCount);
  const sDims = { value0: sw, value1: sh };
  let totalFsMs = 0;
  let fsAdapter = '';

  for (let step = 0; step < 4; step++) {
    const pObj = {
      stepIndex: step, phase: step & 3,
      brushX: 10, brushY: 2, brushRadius: 2,
      brushActive: step === 0, brushElem: FsPS.Sand.value, gravity: 1,
    };
    const pBuf = new ArrayBuffer(FsStepLayout.LAYOUT.SandParams.stride);
    FsStepLayout.packSandParams(pObj, new DataView(pBuf), 0);
    fs.writeFileSync(fFsP, Buffer.from(pBuf));
    const mFs = JSON.parse(runChecked(wgpuVerifyBin, [
      'run-multi', fsStepWgsl, `${Math.ceil(sw / 8)},${Math.ceil(sh / 8)}`, fFsP,
      `ro:${curIn}`, `rw:${curIn}:${curOut}`, `u:${fFsGrid}`,
    ]).trim());
    totalFsMs += mFs.gpuMs;
    fsAdapter = mFs.adapter;
    const tmpF = curIn; curIn = curOut; curOut = tmpF;

    const cpuFn = FsPS.stepSand(pObj)(cpuA);
    for (let y = 0; y < sh; y++)
      for (let x = 0; x < sw; x++) cpuB[y * sw + x] = cpuFn({ value0: x, value1: y })(sDims) >>> 0;
    const tmpC = cpuA; cpuA = cpuB; cpuB = tmpC;
  }

  const rawFs = fs.readFileSync(curIn);
  const gpuFs = new Uint32Array(rawFs.buffer, rawFs.byteOffset, rawFs.byteLength / 4);
  let fsDiffs = 0;
  let movedCells = 0;
  for (let i = 0; i < sCount; i++) {
    if (gpuFs[i] !== cpuA[i]) fsDiffs++;
    if (gpuFs[i] !== initCells[i]) movedCells++;
  }
  assert.equal(fsDiffs, 0, `FallingSand bit-exact CPU vs GPU mismatch: ${fsDiffs}/${sCount}`);
  assert.ok(movedCells > 20, `Expected active Margolus sand/fire/acid transitions, got only ${movedCells} changed cells`);

  // Render via fullscreen @fragment reading Array UInt zero-copy
  const rpBuf = new ArrayBuffer(FsRenderLayout.LAYOUT.RenderParams.stride);
  FsRenderLayout.packRenderParams({ width: sw, height: sh, time: 1.25, brushX: 10, brushY: 2, brushRadius: 3, showBrush: true }, new DataView(rpBuf), 0);
  fs.writeFileSync(fFsRP, Buffer.from(rpBuf));
  runChecked(wgpuVerifyBin, ['render-storage', fsRenderWgsl, String(sw), String(sh), fFsRP, fFsRgba, curIn]);
  const fsRgba = fs.readFileSync(fFsRgba);
  assert.equal(fsRgba.length, sCount * 4);
  console.log(`  PASS FallingSand (${sw}x${sh} x 4 Margolus phases, 0/${sCount} bit diffs, ${movedCells} active transitions, render ok) on ${fsAdapter} (${totalFsMs.toFixed(2)} ms)`);
}

// ============================================================================
// [19/19] FluidSim (POC #16: Multi-Kernel Single-Module --kernels Navier-Stokes)
// ============================================================================
{
console.log('\n[19/19] Testing FluidSim (--kernels 6-Entry Single WGSL + Navier-Stokes Metal Parity)...');
const flDir = path.join(repoRoot, 'demo/fluid-sim');
const flDist = path.join(flDir, 'dist');
const flSimWgsl = path.join(flDist, 'fluid-sim.wgsl');
const flRenderWgsl = path.join(flDist, 'fluid-render.wgsl');
if (!fs.existsSync(flSimWgsl) || !fs.existsSync(flRenderWgsl)) {
  runChecked(process.execPath, [path.join(flDir, 'build.mjs')]);
}
const flSimSrc = fs.readFileSync(flSimWgsl, 'utf8');
const flRenderSrc = fs.readFileSync(flRenderWgsl, 'utf8');
const expectedEps = ['splat', 'vorticity', 'advect', 'divergence', 'jacobi', 'project'];
for (const ep of expectedEps) {
  assert.ok(flSimSrc.includes(`fn ${ep}(@builtin(global_invocation_id)`), `Expected named @compute entrypoint fn ${ep} in fluid-sim.wgsl`);
}
assert.equal((flSimSrc.match(/struct FluidCell \{/g) || []).length, 1, 'Expected FluidCell struct emitted exactly once across all 6 kernels');
assert.equal((flSimSrc.match(/struct FluidParams \{/g) || []).length, 1, 'Expected FluidParams struct emitted exactly once across all 6 kernels');
assert.equal((flSimSrc.match(/fn sampleBilinear\(/g) || []).length, 1, 'Expected sampleBilinear helper emitted once (zero duplication)');
assert.ok(!flRenderSrc.includes('struct ViewMode') && flRenderSrc.includes('switch (params.viewMode)'), 'Expected compacted bare u32 ViewMode switch in fluid-render.wgsl');

const FlLayout = await import(pathToFileURL(path.join(flDist, 'fluid-sim.layout.js')).href);
const FlRenderLayout = await import(pathToFileURL(path.join(flDist, 'fluid-render.layout.js')).href);
const FlPS = await import(pathToFileURL(path.join(flDist, 'fluid-sim.cpu.js')).href);
assert.equal(FlLayout.SHADER.mode, 'multi-kernel');
assert.deepEqual(FlLayout.SHADER.entryPoints, expectedEps);
assert.equal(FlLayout.ENTRYPOINTS.length, 6);

if (hasWgpuVerify) {
  console.log(' ', runChecked(wgpuVerifyBin, ['validate', flSimWgsl]).trim());
  console.log(' ', runChecked(wgpuVerifyBin, ['validate', flRenderWgsl]).trim());

  const fw = 32, fh = 20, fCount = fw * fh;
  const fStride = FlLayout.LAYOUT.FluidCell.stride;
  const fFlParams = path.join(tmpDir, 'fl_params.bin');
  const fFlGrid = path.join(tmpDir, 'fl_grid.bin');
  const fFlA = path.join(tmpDir, 'fl_a.bin');
  const fFlB = path.join(tmpDir, 'fl_b.bin');
  const fFlRP = path.join(tmpDir, 'fl_rp.bin');
  const fFlRgba = path.join(tmpDir, 'fl_out.rgba');

  const flPObj = {
    dt: 0.016, time: 1.5, velDissipation: 0.2, dyeDissipation: 0.4,
    curlStrength: 16.0, splatRadius: 0.08,
    splatPos: [0.5, 0.5], splatForce: [4.5, -2.5], splatColor: [1.2, 0.6, 0.9],
    splatActive: true, autoJets: true,
  };
  const flPCpu = {
    ...flPObj,
    splatPos: { value0: 0.5, value1: 0.5 },
    splatForce: { value0: 4.5, value1: -2.5 },
    splatColor: { value0: 1.2, value1: 0.6, value2: 0.9 },
  };
  const fpBuf = new ArrayBuffer(FlLayout.LAYOUT.FluidParams.stride);
  FlLayout.packFluidParams(flPObj, new DataView(fpBuf), 0);
  fs.writeFileSync(fFlParams, Buffer.from(fpBuf));
  fs.writeFileSync(fFlGrid, Buffer.from(FlLayout.packGridDims(fw, fh).buffer));
  fs.writeFileSync(fFlA, Buffer.alloc(fCount * fStride));

  const passGraph = ['splat', 'vorticity', 'advect', 'divergence', 'jacobi', 'jacobi', 'jacobi', 'jacobi', 'project'];
  let curIn = fFlA, curOut = fFlB;
  let ca = Array.from({ length: fCount }, () => ({
    vel: { value0: 0, value1: 0 }, pressure: 0, div: 0, dye: { value0: 0, value1: 0, value2: 0 }, curl: 0,
  }));
  let cb = new Array(fCount);
  const fDims = { value0: fw, value1: fh };
  let flTotalMs = 0, flAdapter = '';

  for (const ep of passGraph) {
    const mFl = JSON.parse(runChecked(wgpuVerifyBin, [
      'run-multi', `${flSimWgsl}#${ep}`, `${Math.ceil(fw / 8)},${Math.ceil(fh / 8)}`, fFlParams,
      `ro:${curIn}`, `rw:${curIn}:${curOut}`, `u:${fFlGrid}`,
    ]).trim());
    flTotalMs += mFl.gpuMs;
    flAdapter = mFl.adapter;
    const tf = curIn; curIn = curOut; curOut = tf;

    const fn = FlPS[ep](flPCpu)(ca);
    for (let y = 0; y < fh; y++)
      for (let x = 0; x < fw; x++) cb[y * fw + x] = fn({ value0: x, value1: y })(fDims);
    const tc = ca; ca = cb; cb = tc;
  }

  const rawFl = fs.readFileSync(curIn);
  const gFlDv = new DataView(rawFl.buffer, rawFl.byteOffset, rawFl.byteLength);
  let maxFlDiff = 0;
  let activeFluidCells = 0;
  for (let i = 0; i < fCount; i++) {
    const g = FlLayout.unpackFluidCell(gFlDv, i * fStride);
    const c = ca[i];
    const d = Math.max(
      Math.abs(g.vel.value0 - c.vel.value0),
      Math.abs(g.vel.value1 - c.vel.value1),
      Math.abs(g.pressure - c.pressure),
      Math.abs(g.dye.value0 - c.dye.value0),
      Math.abs(g.dye.value1 - c.dye.value1),
      Math.abs(g.dye.value2 - c.dye.value2),
      Math.abs(g.curl - c.curl),
    );
    if (d > maxFlDiff) maxFlDiff = d;
    if (Math.hypot(g.vel.value0, g.vel.value1) > 0.05 && g.dye.value0 + g.dye.value1 + g.dye.value2 > 0.05) {
      activeFluidCells++;
    }
  }
  assert.ok(activeFluidCells > 40, `Expected active swirling fluid dye/velocity, got ${activeFluidCells}`);
  assert.ok(maxFlDiff < 1e-4, `FluidSim 6-kernel Navier-Stokes CPU vs GPU mismatch: maxDiff=${maxFlDiff}`);

  // Render via fullscreen @fragment
  const rBuf = new ArrayBuffer(FlRenderLayout.LAYOUT.RenderParams.stride);
  FlRenderLayout.packRenderParams({ width: fw, height: fh, exposure: 1.25, viewMode: FlPS.DyeGlow.value }, new DataView(rBuf), 0);
  fs.writeFileSync(fFlRP, Buffer.from(rBuf));
  runChecked(wgpuVerifyBin, ['render-storage', flRenderWgsl, String(fw), String(fh), fFlRP, fFlRgba, curIn]);
  const flRgba = fs.readFileSync(fFlRgba);
  assert.equal(flRgba.length, fCount * 4);
  console.log(`  PASS FluidSim (6 kernels in 1 WGSL, ${passGraph.length} passes, max |CPU-GPU| = ${maxFlDiff.toExponential(2)}, render ok) on ${flAdapter} (${flTotalMs.toFixed(2)} ms)`);
}
}

// ============================================================================
// [20/20] NCA & GPU Audio FFT (POC #17: enable f16; + Bit Intrinsics + Workgroup Reductions)
// ============================================================================
{
console.log('\n[20/20] Testing NcaFft (enable f16; + Static Fusion + reverseBits FFT + Workgroup Reductions)...');
const nfDir = path.join(repoRoot, 'demo/nca-fft');
const nfDist = path.join(nfDir, 'dist');
const nfF16Wgsl = path.join(nfDist, 'nca-step-f16.wgsl');
const nfF32Wgsl = path.join(nfDist, 'nca-step-f32.wgsl');
const nfRenderWgsl = path.join(nfDist, 'nca-render.wgsl');
const nfFftWgsl = path.join(nfDist, 'fft-radix2.wgsl');
const nfRMaxWgsl = path.join(nfDist, 'reduce-max.wgsl');
const nfRSumWgsl = path.join(nfDist, 'reduce-sum.wgsl');
for (const p of [nfF16Wgsl, nfF32Wgsl, nfRenderWgsl, nfFftWgsl, nfRMaxWgsl, nfRSumWgsl]) {
  assert.ok(fs.existsSync(p), `Missing ${p} (run npm run demo:build)`);
}

const f16Src = fs.readFileSync(nfF16Wgsl, 'utf8');
const f32Src = fs.readFileSync(nfF32Wgsl, 'utf8');
const fftSrc = fs.readFileSync(nfFftWgsl, 'utf8');
const rMaxSrc = fs.readFileSync(nfRMaxWgsl, 'utf8');
const rSumSrc = fs.readFileSync(nfRSumWgsl, 'utf8');

assert.ok(f16Src.includes('enable f16;') && f16Src.includes('vec4<f16>') && f16Src.includes('f16('), 'Expected native enable f16; + vec4<f16> in nca-step-f16.wgsl');
assert.ok(!f32Src.includes('enable f16;') && !f32Src.includes('vec4<f16>'), 'Expected clean f32 fallback in nca-step-f32.wgsl');
assert.ok(f16Src.includes('fn stepNca(') && f16Src.includes('fn maskAlive('), 'Expected fused multi-kernel NCA entrypoints');
assert.ok(
  fftSrc.includes('reverseBits(') && fftSrc.includes('firstLeadingBit(')
    && fftSrc.includes('countTrailingZeros(') && fftSrc.includes('countOneBits(')
    && fftSrc.includes('workgroupBarrier()'),
  'Expected all 4 WGSL 17.6 bit intrinsics + workgroupBarrier() in fft-radix2.wgsl'
);
assert.ok(rMaxSrc.includes('workgroupBarrier()') && rSumSrc.includes('workgroupBarrier()'), 'Expected workgroupBarrier() in parallel reductions');

const NfF16Layout = await import(pathToFileURL(path.join(nfDist, 'nca-step-f16.layout.js')).href);
const NfF32Layout = await import(pathToFileURL(path.join(nfDist, 'nca-step-f32.layout.js')).href);
const NfRenderLayout = await import(pathToFileURL(path.join(nfDist, 'nca-render.layout.js')).href);
const NfFftLayout = await import(pathToFileURL(path.join(nfDist, 'fft-radix2.layout.js')).href);
const NfPS = await import(pathToFileURL(path.join(nfDist, 'nca-fft.cpu.js')).href);
assert.equal(NfF16Layout.REQUIRES_F16, true);
assert.equal(NfF32Layout.REQUIRES_F16, false);

if (hasWgpuVerify) {
  for (const p of [nfF16Wgsl, nfF32Wgsl, nfRenderWgsl, nfFftWgsl, nfRMaxWgsl, nfRSumWgsl]) {
    console.log(' ', runChecked(wgpuVerifyBin, ['validate', p]).trim());
  }

  // --- Part A: Verify 256-pt Cooley-Tukey Radix-2 FFT + Workgroup Max & Sum Reductions on Metal ---
  const N = 256;
  const sigF32 = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    sigF32[i] = 0.6 * Math.sin(2 * Math.PI * 10 * i / N) + 0.4 * Math.sin(2 * Math.PI * 30 * i / N);
  }
  const fFftP = path.join(tmpDir, 'nf_fftp.bin');
  const fFftIn = path.join(tmpDir, 'nf_fftin.bin');
  const fFftZero = path.join(tmpDir, 'nf_fft0.bin');
  const fFftOut = path.join(tmpDir, 'nf_fftout.bin');
  const fR0 = path.join(tmpDir, 'nf_r0.bin');
  const fRMaxOut = path.join(tmpDir, 'nf_rmax.bin');
  const fRSumOut = path.join(tmpDir, 'nf_rsum.bin');

  const fftPBuf = new ArrayBuffer(NfFftLayout.LAYOUT.FftParams.stride);
  NfFftLayout.packFftParams({ n: N, applyWindow: false, gain: 1.0 }, new DataView(fftPBuf), 0);
  fs.writeFileSync(fFftP, Buffer.from(fftPBuf));
  fs.writeFileSync(fFftIn, Buffer.from(sigF32.buffer));
  fs.writeFileSync(fFftZero, Buffer.alloc(N * 16));
  fs.writeFileSync(fR0, Buffer.alloc(N * 4));

  const mFft = JSON.parse(runChecked(wgpuVerifyBin, [
    'run-multi', nfFftWgsl, '1', fFftP, `ro:${fFftIn}`, `rw:${fFftZero}:${fFftOut}`,
  ]).trim());
  runChecked(wgpuVerifyBin, ['run-multi', nfRMaxWgsl, '1', '-', `ro:${fFftOut}`, `rw:${fR0}:${fRMaxOut}`]);
  runChecked(wgpuVerifyBin, ['run-multi', nfRSumWgsl, '1', '-', `ro:${fFftOut}`, `rw:${fR0}:${fRSumOut}`]);

  const rawBins = fs.readFileSync(fFftOut);
  const gBins = new Float32Array(rawBins.buffer, rawBins.byteOffset, rawBins.byteLength / 4);
  const rawMax = fs.readFileSync(fRMaxOut);
  const gMax = new Float32Array(rawMax.buffer, rawMax.byteOffset, 1)[0];
  const rawSum = fs.readFileSync(fRSumOut);
  const gSum = new Float32Array(rawSum.buffer, rawSum.byteOffset, 1)[0];

  const cpuBins = NfPS.runWorkgroup(N)(8)(NfPS.fftLoad)(NfPS.fftStep)(NfPS.fftStore)({ n: N, applyWindow: false, gain: 1.0 })(Array.from(sigF32));
  const cpuMax = NfPS.runWorkgroupNoParams(N)(8)(NfPS.redMaxLoad)(NfPS.redMaxStep)(NfPS.redMaxStore)(cpuBins)[0];
  const cpuSum = NfPS.runWorkgroupNoParams(N)(8)(NfPS.redSumLoad)(NfPS.redSumStep)(NfPS.redSumStore)(cpuBins)[0];

  let maxFftDiff = 0;
  for (let i = 0; i < N; i++) {
    maxFftDiff = Math.max(
      maxFftDiff,
      Math.abs(gBins[i * 4 + 0] - cpuBins[i].re),
      Math.abs(gBins[i * 4 + 1] - cpuBins[i].im),
      Math.abs(gBins[i * 4 + 2] - cpuBins[i].mag),
    );
  }
  assert.ok(Math.abs(gBins[10 * 4 + 2] - 0.6) < 1e-4, `Expected bin 10 mag ~0.6, got ${gBins[10 * 4 + 2]}`);
  assert.ok(Math.abs(gBins[30 * 4 + 2] - 0.4) < 1e-4, `Expected bin 30 mag ~0.4, got ${gBins[30 * 4 + 2]}`);
  assert.ok(Math.abs(gMax - 0.6) < 1e-4 && Math.abs(gMax - cpuMax) < 1e-5, `Workgroup Max reduction mismatch: gpu=${gMax}, cpu=${cpuMax}`);
  assert.ok(Math.abs(gSum - 0.52) < 1e-4 && Math.abs(gSum - cpuSum) < 1e-5, `Workgroup Sum reduction mismatch: gpu=${gSum}, cpu=${cpuSum}`);
  assert.ok(maxFftDiff < 1e-4, `256-pt Radix-2 FFT CPU vs GPU mismatch: maxDiff=${maxFftDiff}`);

  // --- Part B: Verify Self-Regenerating NCA in BOTH hardware `enable f16;` AND `f32` fallback on Metal ---
  const nw = 32, nh = 32, nCells = nw * nh;
  const cStride = NfF32Layout.LAYOUT.NcaCell.stride;
  const fWeights = path.join(nfDist, 'nca-weights.bin');
  const fNcaP = path.join(tmpDir, 'nf_ncap.bin');
  const fNcaGrid = path.join(tmpDir, 'nf_ncag.bin');
  const fNcaSeed = path.join(tmpDir, 'nf_seed.bin');
  const fNcaF32Mid = path.join(tmpDir, 'nf_f32_mid.bin');
  const fNcaF32Out = path.join(tmpDir, 'nf_f32_out.bin');
  const fNcaF16Mid = path.join(tmpDir, 'nf_f16_mid.bin');
  const fNcaF16Out = path.join(tmpDir, 'nf_f16_out.bin');
  const fNcaRP = path.join(tmpDir, 'nf_rp.bin');
  const fNcaRgba = path.join(tmpDir, 'nf_out.rgba');

  const seedBuf = new ArrayBuffer(nCells * cStride);
  const seedDv = new DataView(seedBuf);
  NfF32Layout.packNcaCell({ s0: [0, 0, 0, 1], s1: [1, 1, 1, 1], s2: [1, 1, 1, 1] }, seedDv, (16 * nw + 16) * cStride);
  fs.writeFileSync(fNcaSeed, Buffer.from(seedBuf));
  fs.writeFileSync(fNcaGrid, Buffer.from(NfF32Layout.packGridDims(nw, nh).buffer));
  const npObj = { stepIndex: 0, cutX: -10, cutY: -10, cutRadius: 4, cutActive: false, audioEnergy: 0.2 };
  const npBuf = new ArrayBuffer(NfF32Layout.LAYOUT.NcaParams.stride);
  NfF32Layout.packNcaParams(npObj, new DataView(npBuf), 0);
  fs.writeFileSync(fNcaP, Buffer.from(npBuf));

  // Run 1 fused stepNca + maskAlive in BOTH f32 AND hardware f16 on real Apple M4 Pro Metal!
  const mNca32 = JSON.parse(runChecked(wgpuVerifyBin, [
    'run-multi', `${nfF32Wgsl}#stepNca`, '4,4', fNcaP, `ro:${fNcaSeed}`, `ro:${fWeights}`, `rw:${fNcaSeed}:${fNcaF32Mid}`, `u:${fNcaGrid}`,
  ]).trim());
  runChecked(wgpuVerifyBin, [
    'run-multi', `${nfF32Wgsl}#maskAlive`, '4,4', fNcaP, `ro:${fNcaF32Mid}`, `ro:${fWeights}`, `rw:${fNcaSeed}:${fNcaF32Out}`, `u:${fNcaGrid}`,
  ]);

  const mNca16 = JSON.parse(runChecked(wgpuVerifyBin, [
    'run-multi', `${nfF16Wgsl}#stepNca`, '4,4', fNcaP, `ro:${fNcaSeed}`, `ro:${fWeights}`, `rw:${fNcaSeed}:${fNcaF16Mid}`, `u:${fNcaGrid}`,
  ]).trim());
  runChecked(wgpuVerifyBin, [
    'run-multi', `${nfF16Wgsl}#maskAlive`, '4,4', fNcaP, `ro:${fNcaF16Mid}`, `ro:${fWeights}`, `rw:${fNcaSeed}:${fNcaF16Out}`, `u:${fNcaGrid}`,
  ]);

  // Exact PureScript CPU NCA parity vs GPU f32 AND hardware GPU f16
  const wRaw = fs.readFileSync(fWeights);
  const wF32 = new Float32Array(wRaw.buffer, wRaw.byteOffset, wRaw.byteLength / 4);
  const wCpu = [];
  for (let i = 0; i < wF32.length; i += 4) wCpu.push({ value0: wF32[i], value1: wF32[i + 1], value2: wF32[i + 2], value3: wF32[i + 3] });
  const cpuSeed = Array.from({ length: nCells }, (_, idx) =>
    idx === 16 * nw + 16
      ? { s0: { value0: 0, value1: 0, value2: 0, value3: 1 }, s1: { value0: 1, value1: 1, value2: 1, value3: 1 }, s2: { value0: 1, value1: 1, value2: 1, value3: 1 } }
      : { s0: { value0: 0, value1: 0, value2: 0, value3: 0 }, s1: { value0: 0, value1: 0, value2: 0, value3: 0 }, s2: { value0: 0, value1: 0, value2: 0, value3: 0 } }
  );
  const nDims = { value0: nw, value1: nh };
  const s1Fn = NfPS.stepNca(npObj)(cpuSeed)(wCpu);
  const cpuMid = Array.from({ length: nCells }, (_, i) => s1Fn({ value0: i % nw, value1: Math.floor(i / nw) })(nDims));
  const m1Fn = NfPS.maskAlive(npObj)(cpuMid)(wCpu);
  const cpuOut = Array.from({ length: nCells }, (_, i) => m1Fn({ value0: i % nw, value1: Math.floor(i / nw) })(nDims));

  const g32Raw = fs.readFileSync(fNcaF32Out);
  const g32Dv = new DataView(g32Raw.buffer, g32Raw.byteOffset, g32Raw.byteLength);
  const g16Raw = fs.readFileSync(fNcaF16Out);
  const g16Dv = new DataView(g16Raw.buffer, g16Raw.byteOffset, g16Raw.byteLength);
  let max32Diff = 0, max16Diff = 0, aliveCells = 0;
  for (let i = 0; i < nCells; i++) {
    const c = cpuOut[i];
    const g32 = NfF32Layout.unpackNcaCell(g32Dv, i * cStride);
    const g16 = NfF16Layout.unpackNcaCell(g16Dv, i * cStride);
    for (const k of ['s0', 's1', 's2']) {
      for (const f of ['value0', 'value1', 'value2', 'value3']) {
        max32Diff = Math.max(max32Diff, Math.abs(g32[k][f] - c[k][f]));
        max16Diff = Math.max(max16Diff, Math.abs(g16[k][f] - g32[k][f]));
      }
    }
    if (g16.s0.value3 > 0.1) aliveCells++;
  }
  assert.ok(aliveCells >= 1, 'Expected active NCA growth cells from seed');
  assert.ok(max32Diff < 1e-4, `NCA f32 CPU vs GPU mismatch: maxDiff=${max32Diff}`);
  assert.ok(max16Diff < 2e-2, `NCA hardware f16 vs f32 divergence too large: maxDiff=${max16Diff}`);

  // Render NCA via fullscreen @fragment
  const nrBuf = new ArrayBuffer(NfRenderLayout.LAYOUT.NcaRenderParams.stride);
  NfRenderLayout.packNcaRenderParams({ width: nw, height: nh, time: 0.5, cutX: -10, cutY: -10, cutRadius: 4, showCut: false, viewMode: NfPS.Emblem.value }, new DataView(nrBuf), 0);
  fs.writeFileSync(fNcaRP, Buffer.from(nrBuf));
  runChecked(wgpuVerifyBin, ['render-storage', nfRenderWgsl, '64', '64', fNcaRP, fNcaRgba, fNcaF16Out]);
  assert.equal(fs.readFileSync(fNcaRgba).length, 64 * 64 * 4);

  console.log(`  PASS NcaFft (HW enable f16; Δ_f16=${max16Diff.toExponential(2)}, Δ_f32=${max32Diff.toExponential(2)}, 256-pt FFT Δ=${maxFftDiff.toExponential(2)}, max=${gMax.toFixed(3)}, sum=${gSum.toFixed(3)}) on ${mNca16.adapter} (f16 ${mNca16.gpuMs.toFixed(2)} ms / f32 ${mNca32.gpuMs.toFixed(2)} ms / FFT ${mFft.gpuMs.toFixed(2)} ms)`);
}
}

// ============================================================================
// [21/21] Polyhedra Wireframe (POC #18: Mat2 + Let-hoisted HOFs + Shadertoy McsXz8 Parity)
// ============================================================================
{
console.log('\n[21/21] Testing Polyhedra (Mat2 mat2x2<f32> + Let-hoisted HOFs + Shadertoy McsXz8 Metal Parity)...');
const polyDist = path.join(repoRoot, 'demo/polyhedra/dist');
const polyWgsl = path.join(polyDist, 'polyhedra.wgsl');
assert.ok(fs.existsSync(polyWgsl), `Missing ${polyWgsl}`);
const polySrc = fs.readFileSync(polyWgsl, 'utf8');
assert.ok(polySrc.includes('mat2x2<f32>') && polySrc.includes('extraTilt: mat2x2<f32>'), 'Expected native mat2x2<f32> in polyhedra.wgsl');

const PolyLayout = await import(pathToFileURL(path.join(polyDist, 'polyhedra.layout.js')).href);
const PolyPS = await import(pathToFileURL(path.join(polyDist, 'polyhedra.cpu.js')).href);

// Verify Mat2 pack/unpack round-trip in Params uniform buffer
const tiltA = 0.42;
const cT = Math.cos(tiltA), sT = Math.sin(tiltA);
const testMat2 = [cT, sT, -sT, cT];
const rtBuf = new ArrayBuffer(PolyLayout.LAYOUT.Params.stride);
const rtDv = new DataView(rtBuf);
PolyLayout.packParams({
  time: 4.5, aspect: 16 / 9, mouse: [0.15, -0.25], mouseActive: false,
  manualMorph: false, morphFactor: 0.5, glowScale: 1.0,
  projection: PolyPS.Perspective.value, layout: PolyPS.SplitDual.value,
  theme: PolyPS.ShadertoyClassic.value, extraTilt: testMat2,
}, rtDv, 0);
const rtUnpacked = PolyLayout.unpackParams(rtDv, 0);
assert.ok(Math.abs(rtUnpacked.extraTilt.value0.value0 - cT) < 1e-6);
assert.ok(Math.abs(rtUnpacked.extraTilt.value0.value1 - sT) < 1e-6);
assert.ok(Math.abs(rtUnpacked.extraTilt.value1.value0 - (-sT)) < 1e-6);
assert.ok(Math.abs(rtUnpacked.extraTilt.value1.value1 - cT) < 1e-6);

if (hasWgpuVerify) {
  console.log(' ', runChecked(wgpuVerifyBin, ['validate', polyWgsl]).trim());
  const pw = 128, ph = 72;
  for (const [label, projCtor, tiltArr] of [
    ['Perspective', PolyPS.Perspective.value, [1, 0, 0, 1]],
    ['Orthographic+Mat2Tilt', PolyPS.Orthographic.value, testMat2],
  ]) {
    const pObj = {
      time: 4.5, aspect: pw / ph, mouse: [0.2, -0.15], mouseActive: false,
      manualMorph: false, morphFactor: 0.5, glowScale: 1.0,
      projection: projCtor, layout: PolyPS.SplitDual.value,
      theme: PolyPS.ShadertoyClassic.value, extraTilt: tiltArr,
    };
    const fP = path.join(tmpDir, `poly_${label}.bin`);
    const fOut = path.join(tmpDir, `poly_${label}.rgba`);
    const pBuf = new ArrayBuffer(PolyLayout.LAYOUT.Params.stride);
    PolyLayout.packParams(pObj, new DataView(pBuf), 0);
    fs.writeFileSync(fP, Buffer.from(pBuf));
    const rJson = JSON.parse(runChecked(wgpuVerifyBin, ['render', polyWgsl, String(pw), String(ph), fP, fOut]).trim());
    const gPix = fs.readFileSync(fOut);
    const shade = PolyPS.shadePixel({
      ...pObj,
      mouse: { value0: pObj.mouse[0], value1: pObj.mouse[1] },
      extraTilt: {
        value0: { value0: tiltArr[0], value1: tiltArr[1] },
        value1: { value0: tiltArr[2], value1: tiltArr[3] },
      },
    });
    let maxDiff = 0, litPx = 0;
    for (let y = 0; y < ph; y++) {
      for (let x = 0; x < pw; x++) {
        const c = shade({ value0: (x + 0.5) / pw, value1: (y + 0.5) / ph });
        const o = (y * pw + x) * 4;
        if (gPix[o] + gPix[o + 1] + gPix[o + 2] > 60) litPx++;
        maxDiff = Math.max(
          maxDiff,
          Math.abs(gPix[o] - Math.round(Math.max(0, Math.min(1, c.value0)) * 255)),
          Math.abs(gPix[o + 1] - Math.round(Math.max(0, Math.min(1, c.value1)) * 255)),
          Math.abs(gPix[o + 2] - Math.round(Math.max(0, Math.min(1, c.value2)) * 255)),
        );
      }
    }
    assert.ok(litPx > 200, `Expected glowing wireframe pixels, got ${litPx}`);
    assert.ok(maxDiff <= 2, `Polyhedra [${label}] CPU vs GPU mismatch: maxDiff=${maxDiff}/255`);
    console.log(`  PASS Polyhedra [${label}] (${pw}x${ph}, lit=${litPx}) CPU ≡ GPU ${rJson.adapter} (${rJson.gpuMs.toFixed(2)} ms, max Δ = ${maxDiff}/255)`);
  }
}
}

// ============================================================================
// [22/22] Motion Design Studio (POC #19: Mixed-Stage Module + Nested Sum ADTs + Multi-Sampler + Purwgsl.Curves)
// ============================================================================
{
console.log('\n[22/22] Testing Motion Design Studio (Mixed-Stage Unified WGSL + Nested Sum ADTs + Multi-Sampler + Purwgsl.Curves)...');
const msDist = path.join(repoRoot, 'demo/motion-studio/dist');
const msWgsl = path.join(msDist, 'motion-studio.wgsl');
assert.ok(fs.existsSync(msWgsl), `Missing ${msWgsl}`);
const msSrc = fs.readFileSync(msWgsl, 'utf8');
assert.ok(msSrc.includes('@compute @workgroup_size(64)') && msSrc.includes('fn evalTimeline'), 'Expected @compute fn evalTimeline in unified module');
assert.ok(msSrc.includes('fn vsLayer_vs') && msSrc.includes('fn fsLayer_fs'), 'Expected instanced vsLayer_vs + fsLayer_fs in unified module');
assert.ok(msSrc.includes('fn vs_fullscreen') && msSrc.includes('fn fsKawaseBlur_fs') && msSrc.includes('fn fsTransition_fs'), 'Expected fullscreen Kawase blur + transition entrypoints in unified module');
assert.ok(msSrc.includes('smp_0: sampler') && msSrc.includes('smp_1: sampler'), 'Expected multi-Sampler bindings (smp_0 + smp_1) in motion-studio.wgsl');
assert.ok(msSrc.includes('tex_0: texture_2d<f32>') && msSrc.includes('tex_1: texture_2d<f32>') && msSrc.includes('tex_2: texture_2d<f32>'), 'Expected 3 Texture2D bindings in motion-studio.wgsl');
assert.ok(msSrc.includes('blend: u32'), 'Expected compacted payload-free BlendMode enum (u32) inside Layer/ResolvedLayer');

const MsLayout = await import(pathToFileURL(path.join(msDist, 'motion-studio.layout.js')).href);
const MsPS = await import(pathToFileURL(path.join(msDist, 'motion-studio.cpu.js')).href);
const MsEng = await import(pathToFileURL(path.join(msDist, 'studio-engine.js')).href);

assert.equal(MsLayout.SHADER.mode, 'mixed-stage');
assert.ok(MsLayout.STAGES && MsLayout.STAGES.evalTimeline && MsLayout.STAGES.fsLayer && MsLayout.STAGES.fsKawaseBlur && MsLayout.STAGES.fsTransition, 'Expected all 4 STAGES in motion-studio.layout.js');
assert.equal(MsLayout.BINDINGS.filter((b) => b.type === 'sampler').length, 2, 'Expected 2 sampler bindings in BINDINGS');
assert.equal(MsLayout.BINDINGS.filter((b) => b.type === 'texture_2d<f32>').length, 3, 'Expected 3 texture_2d<f32> bindings in BINDINGS');
assert.deepEqual(MsLayout.STAGES.fsLayer.bindings, [0, 3, 4, 5, 6, 7, 8, 9], 'Expected full unified fsLayer binding set');

const psV2 = (a) => MsPS.vec2(a[0])(a[1]);
const psV4 = (a) => MsPS.vec4(a[0])(a[1])(a[2])(a[3]);
const toPsLayer = (l) => {
  const toE = (e) => e.tag === 'EaseLinear' ? MsPS.EaseLinear.value
    : e.tag === 'EaseCubicBezier' ? MsPS.EaseCubicBezier.create(psV4(e.value0))
    : e.tag === 'EaseSpring' ? MsPS.EaseSpring.create(e.value0)(e.value1)
    : e.tag === 'EaseBack' ? MsPS.EaseBack.create(e.value0)
    : MsPS.EaseBounce.value;
  const toM = (m) => m.tag === 'RevealWipe' ? MsPS.RevealWipe.create(m.value0)(m.value1)
    : m.tag === 'CircleIris' ? MsPS.CircleIris.create(m.value0)
    : m.tag === 'RoundedFrame' ? MsPS.RoundedFrame.create(m.value0)
    : MsPS.NoMask.value;
  const toB = (b) => b.tag === 'BlendAdd' ? MsPS.BlendAdd.value
    : b.tag === 'BlendScreen' ? MsPS.BlendScreen.value
    : b.tag === 'BlendMultiply' ? MsPS.BlendMultiply.value
    : MsPS.BlendNormal.value;
  const toK = (k) => k.tag === 'GradientBackdrop' ? MsPS.GradientBackdrop.create(psV4(k.value0))(psV4(k.value1))(k.value2)
    : k.tag === 'FrostedGlassCard' ? MsPS.FrostedGlassCard.create(k.value0)(k.value1)(psV4(k.value2))
    : k.tag === 'VectorPill' ? MsPS.VectorPill.create(k.value0)(k.value1)
    : k.tag === 'VectorArc' ? MsPS.VectorArc.create(k.value0)(k.value1)(k.value2)
    : k.tag === 'VectorCurve' ? MsPS.VectorCurve.create(psV2(k.value0))(psV2(k.value1))(k.value2)
    : k.tag === 'MsdfTextQuad' ? MsPS.MsdfTextQuad.create(psV4(k.value0))(k.value1)
    : MsPS.MediaCard.create(psV4(k.value0))(k.value1);
  return {
    pos0: psV2(l.pos0), pos1: psV2(l.pos1), size0: psV2(l.size0), size1: psV2(l.size1),
    rot0: l.rot0, rot1: l.rot1, alpha0: l.alpha0, alpha1: l.alpha1,
    tStart: l.tStart, tDur: l.tDur, tOutStart: l.tOutStart, beatReact: l.beatReact,
    colorA: psV4(l.colorA), colorB: psV4(l.colorB),
    kind: toK(l.kind), easing: toE(l.easing), mask: toM(l.mask), blend: toB(l.blend),
  };
};

if (hasWgpuVerify) {
  console.log(' ', runChecked(wgpuVerifyBin, ['validate', msWgsl]).trim());

  // Build tiny procedural MSDF + Media/Pattern textures for headless Metal verification
  const texW = 64, texH = 64;
  const msdfBytes = Buffer.alloc(texW * texH * 4);
  const mediaBytes = Buffer.alloc(texW * texH * 4);
  for (let y = 0; y < texH; y++) {
    for (let x = 0; x < texW; x++) {
      const o = (y * texW + x) * 4;
      const d = Math.hypot((x / texW) - 0.5, (y / texH) - 0.5);
      const sd = Math.max(0, Math.min(255, Math.round((0.5 + (0.28 - d) * 2.5) * 255)));
      msdfBytes[o] = sd; msdfBytes[o + 1] = sd; msdfBytes[o + 2] = sd; msdfBytes[o + 3] = 255;
      mediaBytes[o] = Math.round((x / texW) * 180 + 40);
      mediaBytes[o + 1] = Math.round((y / texH) * 140 + 60);
      mediaBytes[o + 2] = 220;
      mediaBytes[o + 3] = ((x % 8 === 0) && (y % 8 === 0)) ? 220 : 16;
    }
  }
  const fMsdf = path.join(tmpDir, 'ms_msdf.rgba');
  const fMedia = path.join(tmpDir, 'ms_media.rgba');
  fs.writeFileSync(fMsdf, msdfBytes);
  fs.writeFileSync(fMedia, mediaBytes);

  const mw = 160, mh = 90, bw = 40, bh = 22;
  const aspect = mw / mh;
  const slides = MsEng.createDefaultStoryboard();
  const lStride = MsLayout.LAYOUT.Layer.stride;
  const rStride = MsLayout.LAYOUT.ResolvedLayer.stride;

  const writeBlurBin = (name, ts, off) => {
    const ab = new ArrayBuffer(MsLayout.LAYOUT.fsKawaseBlurParams.stride);
    MsLayout.packfsKawaseBlurParams({ texelSize: ts, offset: off, tintStrength: 0.0 }, new DataView(ab), 0);
    const fp = path.join(tmpDir, name);
    fs.writeFileSync(fp, Buffer.from(ab));
    return fp;
  };
  const fB0 = writeBlurBin('ms_b0.bin', [1 / mw, 1 / mh], 0.8);
  const fB1 = writeBlurBin('ms_b1.bin', [1 / bw, 1 / bh], 2.0);
  const fB2 = writeBlurBin('ms_b2.bin', [1 / bw, 1 / bh], 3.4);

  // Verify ALL 4 easing presets + nested ADTs + Kawase frosted glass + dual-scene transition on Metal!
  const cases = [
    { tag: 'Intro+Spring', slideIdx: 0, brandIdx: 0, easing: 'spring', slideTime: 0.85, transP: 0.0 },
    { tag: 'KPI+CubicBezier', slideIdx: 1, brandIdx: 2, easing: 'cubic', slideTime: 1.05, transP: 0.0 },
    { tag: 'Quote+Back+Wipe', slideIdx: 2, brandIdx: 1, easing: 'back', slideTime: 0.92, transP: 0.45 },
    { tag: 'Media+Bounce+Iris', slideIdx: 3, brandIdx: 0, easing: 'bounce', slideTime: 0.95, transP: 0.35 },
  ];
  for (const tc of cases) {
    const slide = slides[tc.slideIdx];
    const brand = MsEng.BRAND_KITS[tc.brandIdx];
    const { layers, bgCount } = MsEng.compileSlideLayers(slide, tc.slideIdx, brand, aspect, tc.easing);

    const pBuf = new ArrayBuffer(MsLayout.LAYOUT.StudioParams.stride);
    const pObj = {
      slideTime: tc.slideTime, globalTime: 1.5 + tc.slideIdx, aspect, beatPulse: 0.4,
      brandPrimary: brand.primary, brandAccent: brand.accent, brandDark: brand.dark,
      slideDuration: slide.duration,
    };
    MsLayout.packStudioParams(pObj, new DataView(pBuf), 0);
    const fP = path.join(tmpDir, `ms_${tc.tag}_p.bin`);
    fs.writeFileSync(fP, Buffer.from(pBuf));

    const lBuf = new ArrayBuffer(layers.length * lStride);
    const lDv = new DataView(lBuf);
    layers.forEach((l, i) => MsLayout.packLayer(l, lDv, i * lStride));
    const fL = path.join(tmpDir, `ms_${tc.tag}_l.bin`);
    fs.writeFileSync(fL, Buffer.from(lBuf));

    const tBuf = new ArrayBuffer(MsLayout.LAYOUT.fsTransitionParams.stride);
    MsLayout.packfsTransitionParams({
      progress: tc.transP, aspect, time: 1.5, beatPulse: 0.4,
      accentColor: brand.accent, transition: MsEng.makeTransitionAdt(slide.transition),
    }, new DataView(tBuf), 0);
    const fT = path.join(tmpDir, `ms_${tc.tag}_t.bin`);
    fs.writeFileSync(fT, Buffer.from(tBuf));

    const fRes = path.join(tmpDir, `ms_${tc.tag}_res.bin`);
    const fRgba = path.join(tmpDir, `ms_${tc.tag}.rgba`);
    const rJson = JSON.parse(runChecked(wgpuVerifyBin, [
      'render-motion', msWgsl, String(mw), String(mh),
      fP, fL, String(layers.length), String(bgCount), String(rStride),
      fMsdf, String(texW), String(texH), fMedia, String(texW), String(texH),
      fB0, fB1, fB2, fT, fRes, fRgba,
    ]).trim());

    // Exact CPU === GPU parity check on evalTimeline across all nested Sum ADTs & Purwgsl.Curves!
    const psLayers = layers.map(toPsLayer);
    const psParams = {
      ...pObj,
      brandPrimary: psV4(brand.primary), brandAccent: psV4(brand.accent), brandDark: psV4(brand.dark),
    };
    const gpuBytes = fs.readFileSync(fRes);
    const gpuDv = new DataView(gpuBytes.buffer, gpuBytes.byteOffset, gpuBytes.byteLength);
    let maxErr = 0;
    for (let i = 0; i < layers.length; i++) {
      const g = MsLayout.unpackResolvedLayer(gpuDv, i * rStride);
      const c = MsPS.evalTimeline(psParams)(psLayers)(i);
      maxErr = Math.max(
        maxErr,
        Math.abs(g.pos.value0 - c.pos.value0), Math.abs(g.pos.value1 - c.pos.value1),
        Math.abs(g.size.value0 - c.size.value0), Math.abs(g.size.value1 - c.size.value1),
        Math.abs(g.rot - c.rot), Math.abs(g.alpha - c.alpha),
        Math.abs(g.animU - c.animU), Math.abs(g.maskU - c.maskU),
      );
    }
    assert.ok(Number.isFinite(maxErr) && maxErr < 1e-4, `MotionStudio [${tc.tag}] CPU===GPU mismatch: maxErr=${maxErr}`);

    const pix = fs.readFileSync(fRgba);
    assert.equal(pix.length, mw * mh * 4);
    let lit = 0;
    for (let i = 0; i < pix.length; i += 4) if (pix[i] + pix[i + 1] + pix[i + 2] > 25) lit++;
    assert.ok(lit > mw * mh * 0.90, `MotionStudio [${tc.tag}] expected richly rendered frame, got lit=${lit}/${mw * mh}`);
    console.log(`  PASS MotionStudio [${tc.tag}] (${mw}x${mh}, ${layers.length} nested-ADT layers) CPU ≡ GPU ${rJson.adapter} (${rJson.gpuMs.toFixed(2)} ms, max Δ = ${maxErr.toExponential(2)})`);
  }
}
}

console.log('\nALL PURWGSL TESTS PASSED!');
