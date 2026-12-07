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
console.log(`[raymarching:build] Using TAST purs: ${tastPurs}`);

// 1. Ensure Spago dependencies are downloaded & up to date
const spagoBuild = spawnSync('spago', ['build'], {
  cwd: demoDir,
  stdio: 'inherit',
  env: {
    ...process.env,
    PATH: `${path.dirname(tastPurs)}:${process.env.PATH ?? ''}`,
  },
});
if (spagoBuild.status !== 0) {
  process.exit(spagoBuild.status ?? 1);
}

// 2. Collect Spago sources and compile BOTH JS (CPU) and TAST corefn.json (GPU) in one pass
const sourcesRaw = execFileSync('spago', ['sources'], {
  cwd: demoDir,
  encoding: 'utf8',
});
const sourceGlobs = sourcesRaw
  .split(/\r?\n/)
  .map((line) => line.trim())
  .filter((line) => line.length > 0 && !line.startsWith('Reading') && !line.startsWith('✓'));

const pursCompile = spawnSync(tastPurs, ['compile', '--codegen', 'js,corefn', ...sourceGlobs], {
  cwd: demoDir,
  stdio: 'inherit',
});
if (pursCompile.status !== 0) {
  process.exit(pursCompile.status ?? 1);
}

// Verify TAST payload is present
const corefnPath = path.join(demoDir, 'output/Raymarching/corefn.json');
const corefn = JSON.parse(fs.readFileSync(corefnPath, 'utf8'));
if (!Array.isArray(corefn.dataDecls) || !Array.isArray(corefn.typeTable)) {
  console.error(
    `[raymarching:build] ERROR: ${corefnPath} does not contain TAST fields (dataDecls/typeTable).\n` +
      `Set PURWGSL_TAST_PURS=/path/to/tast-purs and retry.`,
  );
  process.exit(1);
}

// 3. Run purwgsl in --fragment mode to emit raymarching.wgsl and raymarching.layout.js
fs.mkdirSync(distDir, { recursive: true });
const purwgslBin = path.join(repoRoot, 'bin/purwgsl');
const wgslCompile = spawnSync(
  purwgslBin,
  [
    '--output',
    path.join(demoDir, 'output'),
    '--main',
    'Raymarching',
    '--fragment',
    'shadePixel',
    '--params-name',
    'Params',
    '--out-dir',
    distDir,
    '--verbose',
  ],
  { stdio: 'inherit' },
);
if (wgslCompile.status !== 0) {
  process.exit(wgslCompile.status ?? 1);
}

// 4. Bundle PureScript JS output (CPU path) into dist/raymarching.cpu.js
const cpuEntry = `
export * from './output/Raymarching/index.js';
export { Vec2, Vec3, Vec4, vec2, vec3, vec4 } from './output/Purwgsl.Vec/index.js';
`;
await esbuild({
  stdin: {
    contents: cpuEntry,
    resolveDir: demoDir,
    loader: 'js',
  },
  bundle: true,
  keepNames: true,
  format: 'esm',
  platform: 'browser',
  outfile: path.join(distDir, 'raymarching.cpu.js'),
});

// 5. Copy source for the in-page PureScript <-> WGSL inspector
fs.copyFileSync(path.join(demoDir, 'src/Raymarching.purs'), path.join(distDir, 'Raymarching.purs'));

console.log('[raymarching:build] Ready: demo/raymarching/dist/*');
