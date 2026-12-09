import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build as esbuild } from 'esbuild';

const demoDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(demoDir, '../..');
const distDir = path.join(demoDir, 'dist');

function resolveTastPurs() {
  if (process.env.PURWGSL_TAST_PURS) return process.env.PURWGSL_TAST_PURS;
  const localPurs = path.join(os.homedir(), '.local/bin/purs');
  if (fs.existsSync(localPurs)) return localPurs;
  return 'purs';
}

const tastPurs = resolveTastPurs();
console.log(`[attractors:build] Using TAST purs: ${tastPurs}`);

const spagoBuild = spawnSync('spago', ['build'], {
  cwd: demoDir,
  stdio: 'inherit',
  env: {
    ...process.env,
    PATH: `${path.dirname(tastPurs)}:${process.env.PATH ?? ''}`,
  },
});
if (spagoBuild.status !== 0) process.exit(spagoBuild.status ?? 1);

const sourcesRaw = execFileSync('spago', ['sources'], { cwd: demoDir, encoding: 'utf8' });
const sourceGlobs = sourcesRaw
  .split(/\r?\n/)
  .map((line) => line.trim())
  .filter((line) => line.length > 0 && !line.startsWith('Reading') && !line.startsWith('✓'));

const pursCompile = spawnSync(tastPurs, ['compile', '--codegen', 'js,corefn', ...sourceGlobs], {
  cwd: demoDir,
  stdio: 'inherit',
});
if (pursCompile.status !== 0) process.exit(pursCompile.status ?? 1);

const corefnPath = path.join(demoDir, 'output/Attractors/corefn.json');
const corefn = JSON.parse(fs.readFileSync(corefnPath, 'utf8'));
if (!Array.isArray(corefn.dataDecls) || !Array.isArray(corefn.typeTable)) {
  console.error(`[attractors:build] ERROR: ${corefnPath} missing TAST fields (dataDecls/typeTable).`);
  process.exit(1);
}

fs.mkdirSync(distDir, { recursive: true });
const purwgslBin = path.join(repoRoot, 'bin/purwgsl');
const outDir = path.join(demoDir, 'output');

function compileShader(label, extraArgs) {
  console.log(`[attractors:build] Compiling ${label}...`);
  const res = spawnSync(purwgslBin, ['--output', outDir, '--main', 'Attractors', ...extraArgs, '--verbose'], {
    stdio: 'inherit',
  });
  if (res.status !== 0) process.exit(res.status ?? 1);
}

// 1. Pass 1: Atomic histogram clear & trail decay (3 atomic<u32> storage bindings)
compileShader('attractor-clear.wgsl (3 atomic<u32> bindings, atomicStore/atomicExchange)', [
  '--kernel', 'clearBuffers',
  '--workgroup-size', '256',
  '--params-name', 'ClearParams',
  '--out', path.join(distDir, 'attractor-clear.wgsl'),
  '--layout', path.join(distDir, 'attractor-clear.layout.js'),
]);

// 2. Pass 2: Atomic strange attractor splat (3 atomic<u32> + 1 heterogeneous Array Seed = 5 bindings!)
compileShader('attractor-splat.wgsl (atomicAdd/Max/Min/CAS + heterogeneous Seed buffer)', [
  '--kernel', 'splatAttractor',
  '--workgroup-size', '256',
  '--params-name', 'SplatParams',
  '--item-name', 'Seed',
  '--out', path.join(distDir, 'attractor-splat.wgsl'),
  '--layout', path.join(distDir, 'attractor-splat.layout.js'),
]);

// 3. Pass 3: Logarithmic HDR density veil tonemap (--fragment with 4 heterogeneous read-only storage buffers!)
compileShader('attractor-tonemap.wgsl (--fragment with 4 heterogeneous storage buffers)', [
  '--fragment', 'tonemapAttractor',
  '--params-name', 'TonemapParams',
  '--out', path.join(distDir, 'attractor-tonemap.wgsl'),
  '--layout', path.join(distDir, 'attractor-tonemap.layout.js'),
]);

const cpuEntry = `
export * from './output/Attractors/index.js';
export { Vec2, Vec3, Vec4, vec2, vec3, vec4 } from './output/Purwgsl.Vec/index.js';
export { newAtomicU32Buffer, newAtomicI32Buffer, fromIntArrayU32, toIntArrayU32, clearU32 } from './output/Purwgsl.Atomic/index.js';
export { pcgHash, rand01, randRange } from './output/Purwgsl.Random/index.js';
`;
await esbuild({
  stdin: { contents: cpuEntry, resolveDir: demoDir, loader: 'js' },
  bundle: true,
  keepNames: true,
  format: 'esm',
  platform: 'browser',
  outfile: path.join(distDir, 'attractors.cpu.js'),
});

fs.copyFileSync(path.join(demoDir, 'src/Attractors.purs'), path.join(distDir, 'Attractors.purs'));
console.log('[attractors:build] Done -> demo/attractors/dist/');
