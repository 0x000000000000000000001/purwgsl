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
console.log(`[sky-sanctuary:build] Using TAST purs: ${tastPurs}`);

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

const corefnPath = path.join(demoDir, 'output/SkySanctuary/corefn.json');
const corefn = JSON.parse(fs.readFileSync(corefnPath, 'utf8'));
if (!Array.isArray(corefn.dataDecls) || !Array.isArray(corefn.typeTable)) {
  console.error(`[sky-sanctuary:build] ERROR: ${corefnPath} missing TAST fields (dataDecls/typeTable).`);
  process.exit(1);
}

fs.mkdirSync(distDir, { recursive: true });
const purwgslBin = path.join(repoRoot, 'bin/purwgsl');
const outDir = path.join(demoDir, 'output');

function compileShader(label, extraArgs) {
  console.log(`[sky-sanctuary:build] Compiling ${label}...`);
  const res = spawnSync(purwgslBin, ['--output', outDir, '--main', 'SkySanctuary', ...extraArgs, '--verbose'], {
    stdio: 'inherit',
  });
  if (res.status !== 0) {
    process.exit(res.status ?? 1);
  }
}

// 1. 3D @compute @workgroup_size(4, 4, 4) Ghibli cumulus cloud volume baker (using Purwgsl.Random PCG32)
compileShader('sanctuary-vol.wgsl (3D @compute 4x4x4 + Purwgsl.Random)', [
  '--kernel', 'bakeSanctuaryCloud',
  '--workgroup-size', '4,4,4',
  '--out', path.join(distDir, 'sanctuary-vol.wgsl'),
  '--layout', path.join(distDir, 'sanctuary-vol.layout.js'),
]);

// 2. Painterly Ghibli sky, sunbeams & volumetric Texture3D cumulus sea (@fragment + switch ADT)
compileShader('sanctuary-sky.wgsl (volumetric @fragment + Texture3D + switch)', [
  '--fragment', 'shadeSanctuarySky',
  '--params-name', 'SkyParams',
  '--out', path.join(distDir, 'sanctuary-sky.wgsl'),
  '--layout', path.join(distDir, 'sanctuary-sky.layout.js'),
]);

// 3. Sculpted Floating Garden Island & Blossoming Tree (@vertex + @fragment)
compileShader('sanctuary-island.wgsl (dual @vertex + @fragment)', [
  '--vertex', 'vsIsland',
  '--fragment', 'fsIsland',
  '--params-name', 'IslandParams',
  '--vertex-name', 'IslandVertex',
  '--varyings-name', 'IslandVaryings',
  '--out', path.join(distDir, 'sanctuary-island.wgsl'),
  '--layout', path.join(distDir, 'sanctuary-island.layout.js'),
]);

// 4. Rising Petals, Golden Light Motes & White Doves 1D @compute (Purwgsl.Random + switch ADT)
compileShader('sanctuary-spirits.wgsl (@compute + Purwgsl.Random + switch)', [
  '--kernel', 'stepSpirit',
  '--params-name', 'SpiritParams',
  '--item-name', 'Spirit',
  '--out', path.join(distDir, 'sanctuary-spirits.wgsl'),
  '--layout', path.join(distDir, 'sanctuary-spirits.layout.js'),
]);

// 5. Zero-Copy Instanced Sky Spirits (@vertex + @fragment reading Spirit buffer directly)
compileShader('sanctuary-particles.wgsl (instanced @vertex + @fragment)', [
  '--vertex', 'vsSpirit',
  '--fragment', 'fsSpirit',
  '--params-name', 'IslandParams',
  '--instance-name', 'Spirit',
  '--vertex-name', 'SpiritVertex',
  '--varyings-name', 'SpiritVaryings',
  '--out', path.join(distDir, 'sanctuary-particles.wgsl'),
  '--layout', path.join(distDir, 'sanctuary-particles.layout.js'),
]);

const cpuEntry = `
export * from './output/SkySanctuary/index.js';
export { Vec2, Vec3, Vec4, Vec2i, Vec3i, vec2, vec3, vec4, vec3i } from './output/Purwgsl.Vec/index.js';
export { Mat3, Mat4, mat3, mat4 } from './output/Purwgsl.Mat/index.js';
export { Texture2D, Texture3D, LinearRepeat, LinearClamp, sample2D, sample3D } from './output/Purwgsl.Texture/index.js';
export { pcgHash, hash2i, hash3i, rand01, randRange, randVec3 } from './output/Purwgsl.Random/index.js';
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
  outfile: path.join(distDir, 'skysanctuary.cpu.js'),
});

fs.copyFileSync(path.join(demoDir, 'src/SkySanctuary.purs'), path.join(distDir, 'SkySanctuary.purs'));
fs.copyFileSync(path.join(demoDir, 'mesh.js'), path.join(distDir, 'mesh.js'));
for (const asset of ['sanctuary-scene.bin', 'sanctuary-atlas.jpg', 'CREDITS.txt']) {
  const srcAsset = path.join(demoDir, 'assets', asset);
  if (fs.existsSync(srcAsset)) {
    fs.copyFileSync(srcAsset, path.join(distDir, asset));
  }
}
console.log('[sky-sanctuary:build] Ready: demo/sky-sanctuary/dist/*');
