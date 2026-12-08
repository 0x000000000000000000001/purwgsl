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
console.log(`[ocean:build] Using TAST purs: ${tastPurs}`);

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

const corefnPath = path.join(demoDir, 'output/Ocean/corefn.json');
const corefn = JSON.parse(fs.readFileSync(corefnPath, 'utf8'));
if (!Array.isArray(corefn.dataDecls) || !Array.isArray(corefn.typeTable)) {
  console.error(
    `[ocean:build] ERROR: ${corefnPath} does not contain TAST fields (dataDecls/typeTable).\n` +
      `Set PURWGSL_TAST_PURS=/path/to/tast-purs and retry.`,
  );
  process.exit(1);
}

// Compile dual-stage @vertex + @fragment pipeline directly from Ocean.purs!
fs.mkdirSync(distDir, { recursive: true });
const purwgslBin = path.join(repoRoot, 'bin/purwgsl');
const wgslCompile = spawnSync(
  purwgslBin,
  [
    '--output',
    path.join(demoDir, 'output'),
    '--main',
    'Ocean',
    '--vertex',
    'displaceVertex',
    '--fragment',
    'shadeOcean',
    '--params-name',
    'Params',
    '--vertex-name',
    'Vertex',
    '--varyings-name',
    'Varyings',
    '--out-dir',
    distDir,
    '--verbose',
  ],
  { stdio: 'inherit' },
);
if (wgslCompile.status !== 0) {
  process.exit(wgslCompile.status ?? 1);
}

// Compile fullscreen sky backdrop from the same Ocean.purs module (sharing Params + Weather ADT)
const skyCompile = spawnSync(
  purwgslBin,
  [
    '--output',
    path.join(demoDir, 'output'),
    '--main',
    'Ocean',
    '--fragment',
    'shadeSky',
    '--params-name',
    'Params',
    '--out',
    path.join(distDir, 'ocean-sky.wgsl'),
    '--layout',
    path.join(distDir, 'ocean-sky.layout.js'),
    '--verbose',
  ],
  { stdio: 'inherit' },
);
if (skyCompile.status !== 0) {
  process.exit(skyCompile.status ?? 1);
}

const cpuEntry = `
export * from './output/Ocean/index.js';
export { Vec2, Vec3, Vec4, vec2, vec3, vec4 } from './output/Purwgsl.Vec/index.js';
export { Mat3, Mat4, mat3, mat4 } from './output/Purwgsl.Mat/index.js';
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
  outfile: path.join(distDir, 'ocean.cpu.js'),
});

fs.copyFileSync(path.join(demoDir, 'src/Ocean.purs'), path.join(distDir, 'Ocean.purs'));

console.log('[ocean:build] Ready: demo/ocean/dist/*');
