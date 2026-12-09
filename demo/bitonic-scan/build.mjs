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
console.log(`[bitonic-scan:build] Using TAST purs: ${tastPurs}`);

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

const corefnPath = path.join(demoDir, 'output/BitonicScan/corefn.json');
const corefn = JSON.parse(fs.readFileSync(corefnPath, 'utf8'));
if (!Array.isArray(corefn.dataDecls) || !Array.isArray(corefn.typeTable)) {
  console.error(`[bitonic-scan:build] ERROR: ${corefnPath} missing TAST fields (dataDecls/typeTable).`);
  process.exit(1);
}

fs.mkdirSync(distDir, { recursive: true });
const purwgslBin = path.join(repoRoot, 'bin/purwgsl');
const outDir = path.join(demoDir, 'output');

function compileShader(label, extraArgs) {
  console.log(`[bitonic-scan:build] Compiling ${label}...`);
  const res = spawnSync(purwgslBin, ['--output', outDir, '--main', 'BitonicScan', ...extraArgs, '--verbose'], {
    stdio: 'inherit',
  });
  if (res.status !== 0) process.exit(res.status ?? 1);
}

// 1. Cooperative var<workgroup> + workgroupBarrier() Local Bitonic Sort (256-elem on-chip tiles)
compileShader('bitonic-local.wgsl (var<workgroup> + workgroupBarrier + FixedArray36)', [
  '--workgroup-kernel', 'loadBitonic,stepBitonic,storeBitonic',
  '--workgroup-size', '256',
  '--params-name', 'SortParams',
  '--item-name', 'SortItem',
  '--out', path.join(distDir, 'bitonic-local.wgsl'),
  '--layout', path.join(distDir, 'bitonic-local.layout.js'),
]);

// 2. Global Bitonic Merge Pass (for partner distances j >= 256)
compileShader('bitonic-global.wgsl (ping-pong global merge pass)', [
  '--kernel', 'stepBitonicGlobal',
  '--workgroup-size', '256',
  '--params-name', 'SortParams',
  '--item-name', 'SortItem',
  '--out', path.join(distDir, 'bitonic-global.wgsl'),
  '--layout', path.join(distDir, 'bitonic-global.layout.js'),
]);

// 3. Cooperative var<workgroup> + workgroupBarrier() Parallel Prefix Scan (256-elem tiles)
compileShader('prefix-scan.wgsl (var<workgroup> + workgroupBarrier Hillis-Steele scan)', [
  '--workgroup-kernel', 'loadScan,stepScan,storeScan',
  '--workgroup-size', '256',
  '--workgroup-rounds', '8',
  '--params-name', 'ScanParams',
  '--item-name', 'ScanVal',
  '--out', path.join(distDir, 'prefix-scan.wgsl'),
  '--layout', path.join(distDir, 'prefix-scan.layout.js'),
]);

// 4. Hierarchical Multi-Block Prefix Scan Combine (supports up to 1,048,576 elements)
compileShader('scan-combine.wgsl (hierarchical block-sum combine)', [
  '--kernel', 'stepScanCombine',
  '--workgroup-size', '256',
  '--params-name', 'ScanParams',
  '--item-name', 'ScanVal',
  '--out', path.join(distDir, 'scan-combine.wgsl'),
  '--layout', path.join(distDir, 'scan-combine.layout.js'),
]);

// 5. Zero-Copy Instanced Spectrum / 2D Tapestry Visualizer (SortItem buffer)
compileShader('bitonic-vis.wgsl (zero-copy instanced sort visualizer)', [
  '--vertex', 'vsSortVis',
  '--fragment', 'fsSortVis',
  '--params-name', 'VisParams',
  '--instance-name', 'SortItem',
  '--vertex-name', 'QuadVertex',
  '--varyings-name', 'VisVaryings',
  '--out', path.join(distDir, 'bitonic-vis.wgsl'),
  '--layout', path.join(distDir, 'bitonic-vis.layout.js'),
]);

// 6. Zero-Copy Instanced Prefix Scan Curve Visualizer (f32 buffer)
compileShader('scan-vis.wgsl (zero-copy instanced prefix scan visualizer)', [
  '--vertex', 'vsScanVis',
  '--fragment', 'fsSortVis',
  '--params-name', 'VisParams',
  '--instance-name', 'ScanVal',
  '--vertex-name', 'QuadVertex',
  '--varyings-name', 'VisVaryings',
  '--out', path.join(distDir, 'scan-vis.wgsl'),
  '--layout', path.join(distDir, 'scan-vis.layout.js'),
]);

const cpuEntry = `
export * from './output/BitonicScan/index.js';
export { Vec2, Vec3, Vec4, Vec2i, Vec3i, vec2, vec3, vec4, vec2i, vec3i } from './output/Purwgsl.Vec/index.js';
export { FixedArray, fromArray, at, length } from './output/Purwgsl.FixedArray/index.js';
export { runWorkgroup, runWorkgroupNoParams } from './output/Purwgsl.Workgroup/index.js';
export { pcgHash, rand01 } from './output/Purwgsl.Random/index.js';
`;
await esbuild({
  stdin: { contents: cpuEntry, resolveDir: demoDir, loader: 'js' },
  bundle: true,
  keepNames: true,
  format: 'esm',
  platform: 'browser',
  outfile: path.join(distDir, 'bitonicscan.cpu.js'),
});

fs.copyFileSync(path.join(demoDir, 'src/BitonicScan.purs'), path.join(distDir, 'BitonicScan.purs'));
console.log('[bitonic-scan:build] Done -> demo/bitonic-scan/dist/');
