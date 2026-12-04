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
console.log(`[demo:build] Using TAST purs: ${tastPurs}`);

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
const corefnPath = path.join(demoDir, 'output/Particles/corefn.json');
const corefn = JSON.parse(fs.readFileSync(corefnPath, 'utf8'));
if (!Array.isArray(corefn.dataDecls) || !Array.isArray(corefn.typeTable)) {
  console.error(
    `[demo:build] ERROR: ${corefnPath} does not contain TAST fields (dataDecls/typeTable).\n` +
      `Set PURWGSL_TAST_PURS=/path/to/tast-purs and retry.`,
  );
  process.exit(1);
}

// 3. Run purwgsl to emit particles.wgsl and particles.layout.js
fs.mkdirSync(distDir, { recursive: true });
const purwgslBin = path.join(repoRoot, 'bin/purwgsl');
const wgslCompile = spawnSync(
  purwgslBin,
  [
    '--output',
    path.join(demoDir, 'output'),
    '--main',
    'Particles',
    '--kernel',
    'stepParticle',
    '--params-name',
    'Params',
    '--item-name',
    'Particle',
    '--workgroup-size',
    '64',
    '--out-dir',
    distDir,
    '--verbose',
  ],
  { stdio: 'inherit' },
);
if (wgslCompile.status !== 0) {
  process.exit(wgslCompile.status ?? 1);
}

// 4. Bundle PureScript JS output (CPU path) into dist/particles.cpu.js
const cpuEntry = `
export * from './output/Particles/index.js';
export { Vec2, vec2 } from './output/Purwgsl.Vec/index.js';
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
  outfile: path.join(distDir, 'particles.cpu.js'),
});

// 5. Copy source for the in-page PureScript <-> WGSL inspector
fs.copyFileSync(path.join(demoDir, 'src/Particles.purs'), path.join(distDir, 'Particles.purs'));

// 6. Sync static bundle to docs/ for GitHub Pages (https://0x000000000000000000001.github.io/purwgsl/)
const docsDir = path.join(repoRoot, 'docs');
const docsDistDir = path.join(docsDir, 'dist');
fs.mkdirSync(docsDistDir, { recursive: true });
fs.writeFileSync(path.join(docsDir, '.nojekyll'), '');
fs.copyFileSync(path.join(demoDir, 'index.html'), path.join(docsDir, 'index.html'));
for (const file of ['particles.wgsl', 'particles.layout.js', 'particles.cpu.js', 'Particles.purs']) {
  fs.copyFileSync(path.join(distDir, file), path.join(docsDistDir, file));
}

console.log('[demo:build] Ready: demo/particles/dist/* and docs/* (GitHub Pages)');
