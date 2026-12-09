import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build as esbuild } from 'esbuild';

const demoDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(demoDir, '../..');
const distDir = path.join(demoDir, 'dist');
const assetsDir = path.join(demoDir, 'assets');

function resolveTastPurs() {
  if (process.env.PURWGSL_TAST_PURS) return process.env.PURWGSL_TAST_PURS;
  const localPurs = path.join(os.homedir(), '.local/bin/purs');
  if (fs.existsSync(localPurs)) return localPurs;
  return 'purs';
}

const tastPurs = resolveTastPurs();
console.log(`[digit-mlp:build] Using TAST purs: ${tastPurs}`);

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

const corefnPath = path.join(demoDir, 'output/DigitMlp/corefn.json');
const corefn = JSON.parse(fs.readFileSync(corefnPath, 'utf8'));
if (!Array.isArray(corefn.dataDecls) || !Array.isArray(corefn.typeTable)) {
  console.error(`[digit-mlp:build] ERROR: ${corefnPath} missing TAST fields (dataDecls/typeTable).`);
  process.exit(1);
}

fs.mkdirSync(distDir, { recursive: true });
const purwgslBin = path.join(repoRoot, 'bin/purwgsl');
const outDir = path.join(demoDir, 'output');

function compileShader(label, extraArgs) {
  console.log(`[digit-mlp:build] Compiling ${label}...`);
  const res = spawnSync(purwgslBin, ['--output', outDir, '--main', 'DigitMlp', ...extraArgs, '--verbose'], {
    stdio: 'inherit',
  });
  if (res.status !== 0) process.exit(res.status ?? 1);
}

// 1. Layer 1: 2D 16x16 var<workgroup> Tiled MatMul (784 -> 64, 4x8unorm inputs x 4x8snorm weights)
compileShader('layer1-matmul.wgsl (2D 16x16 var<workgroup> tiled MatMul + UInt packing + override)', [
  '--workgroup-kernel', 'loadL1,accumL1,storeL1',
  '--workgroup-size', '16,16',
  '--workgroup-rounds', '13',
  '--params-name', 'LayerParams',
  '--out', path.join(distDir, 'layer1-matmul.wgsl'),
  '--layout', path.join(distDir, 'layer1-matmul.layout.js'),
]);

// 2. Layer 2: 2D 16x16 var<workgroup> Tiled MatMul (64 -> 10, f32 hidden x 4x8snorm weights)
compileShader('layer2-matmul.wgsl (2D 16x16 var<workgroup> tiled MatMul + override)', [
  '--workgroup-kernel', 'loadL2,accumL2,storeL2',
  '--workgroup-size', '16,16',
  '--workgroup-rounds', '1',
  '--params-name', 'LayerParams',
  '--out', path.join(distDir, 'layer2-matmul.wgsl'),
  '--layout', path.join(distDir, 'layer2-matmul.layout.js'),
]);

// 3. Layer 3: Softmax & Batch Classification
compileShader('softmax-classify.wgsl (batch softmax classifier + override)', [
  '--kernel', 'classifyBatch',
  '--workgroup-size', '256',
  '--params-name', 'SoftmaxParams',
  '--item-name', 'Prediction',
  '--out', path.join(distDir, 'softmax-classify.wgsl'),
  '--layout', path.join(distDir, 'softmax-classify.layout.js'),
]);

const cpuEntry = `
export * from './output/DigitMlp/index.js';
export { Vec2, Vec3, Vec4, Vec2i, Vec3i, vec2, vec3, vec4, vec2i, vec3i } from './output/Purwgsl.Vec/index.js';
export { fromInt, toInt, pack4x8snorm, unpack4x8snorm, pack4x8unorm, unpack4x8unorm } from './output/Purwgsl.UInt/index.js';
export { runWorkgroupTiled2D } from './output/Purwgsl.Workgroup/index.js';
`;
await esbuild({
  stdin: { contents: cpuEntry, resolveDir: demoDir, loader: 'js' },
  bundle: true,
  keepNames: true,
  format: 'esm',
  platform: 'browser',
  outfile: path.join(distDir, 'digitmlp.cpu.js'),
});

fs.copyFileSync(path.join(demoDir, 'src/DigitMlp.purs'), path.join(distDir, 'DigitMlp.purs'));
fs.copyFileSync(path.join(assetsDir, 'mnist-mlp-int8.bin'), path.join(distDir, 'mnist-mlp-int8.bin'));
fs.copyFileSync(path.join(assetsDir, 'mnist-samples.bin'), path.join(distDir, 'mnist-samples.bin'));
console.log('[digit-mlp:build] Done -> demo/digit-mlp/dist/');
