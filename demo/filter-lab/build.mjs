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
console.log(`[filter-lab:build] Using TAST purs: ${tastPurs}`);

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

const corefnPath = path.join(demoDir, 'output/FilterLab/corefn.json');
const corefn = JSON.parse(fs.readFileSync(corefnPath, 'utf8'));
if (!Array.isArray(corefn.dataDecls) || !Array.isArray(corefn.typeTable)) {
  console.error(`[filter-lab:build] ERROR: ${corefnPath} missing TAST fields (dataDecls/typeTable).`);
  process.exit(1);
}

fs.mkdirSync(distDir, { recursive: true });
const purwgslBin = path.join(repoRoot, 'bin/purwgsl');
const outDir = path.join(demoDir, 'output');

function compileShader(label, extraArgs) {
  console.log(`[filter-lab:build] Compiling ${label}...`);
  const res = spawnSync(purwgslBin, ['--output', outDir, '--main', 'FilterLab', ...extraArgs, '--verbose'], {
    stdio: 'inherit',
  });
  if (res.status !== 0) process.exit(res.status ?? 1);
}

// 1. 2D @compute StorageTexture2D + FixedArray image filter kernel
compileShader('filter-compute.wgsl (2D @compute StorageTexture2D + FixedArray + switch)', [
  '--kernel', 'filterPixel',
  '--workgroup-size', '8,8',
  '--params-name', 'FilterParams',
  '--out', path.join(distDir, 'filter-compute.wgsl'),
  '--layout', path.join(distDir, 'filter-compute.layout.js'),
]);

// 2. Multi-Texture2D split-screen before/after comparator (@fragment)
compileShader('filter-present.wgsl (multi-Texture2D @fragment split comparator)', [
  '--fragment', 'presentSplit',
  '--params-name', 'SplitParams',
  '--out', path.join(distDir, 'filter-present.wgsl'),
  '--layout', path.join(distDir, 'filter-present.layout.js'),
]);

const cpuEntry = `
export * from './output/FilterLab/index.js';
export { Vec2, Vec3, Vec4, Vec2i, Vec3i, vec2, vec3, vec4, vec2i } from './output/Purwgsl.Vec/index.js';
export { Texture2D, StorageTexture2D, LinearRepeat, LinearClamp, sample2D, load2D } from './output/Purwgsl.Texture/index.js';
export { FixedArray, fromArray, at, length } from './output/Purwgsl.FixedArray/index.js';
`;
await esbuild({
  stdin: { contents: cpuEntry, resolveDir: demoDir, loader: 'js' },
  bundle: true,
  keepNames: true,
  format: 'esm',
  platform: 'browser',
  outfile: path.join(distDir, 'filterlab.cpu.js'),
});

fs.copyFileSync(path.join(demoDir, 'src/FilterLab.purs'), path.join(distDir, 'FilterLab.purs'));
fs.copyFileSync(path.join(demoDir, 'assets/sample-kingdom.jpg'), path.join(distDir, 'sample-kingdom.jpg'));
console.log('[filter-lab:build] Done -> demo/filter-lab/dist/');
