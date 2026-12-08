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
console.log(`[formula1:build] Using TAST purs: ${tastPurs}`);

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

const corefnPath = path.join(demoDir, 'output/Formula1/corefn.json');
const corefn = JSON.parse(fs.readFileSync(corefnPath, 'utf8'));
if (!Array.isArray(corefn.dataDecls) || !Array.isArray(corefn.typeTable)) {
  console.error(`[formula1:build] ERROR: ${corefnPath} missing TAST fields (dataDecls/typeTable).`);
  process.exit(1);
}

fs.mkdirSync(distDir, { recursive: true });
const purwgslBin = path.join(repoRoot, 'bin/purwgsl');
const outDir = path.join(demoDir, 'output');

function compileShader(label, extraArgs) {
  console.log(`[formula1:build] Compiling ${label}...`);
  const res = spawnSync(purwgslBin, ['--output', outDir, '--main', 'Formula1', ...extraArgs, '--verbose'], {
    stdio: 'inherit',
  });
  if (res.status !== 0) {
    process.exit(res.status ?? 1);
  }
}

// 1. @compute ping-pong AI & player physics kernel (zero-copy producer for buf_instances)
compileShader('f1-sim.wgsl (@compute)', [
  '--kernel', 'stepRacer',
  '--params-name', 'SimParams',
  '--item-name', 'Racer',
  '--workgroup-size', '64',
  '--out', path.join(distDir, 'f1-sim.wgsl'),
  '--layout', path.join(distDir, 'f1-sim.layout.js'),
]);

// 2. Instanced @vertex + @fragment F1 cars (reads buf_instances: array<Racer> zero-copy!)
compileShader('f1-cars.wgsl (instanced @vertex + @fragment)', [
  '--vertex', 'vsCar',
  '--fragment', 'fsCar',
  '--params-name', 'RenderParams',
  '--instance-name', 'Racer',
  '--vertex-name', 'CarVertex',
  '--varyings-name', 'CarVaryings',
  '--out', path.join(distDir, 'f1-cars.wgsl'),
  '--layout', path.join(distDir, 'f1-cars.layout.js'),
]);

// 3. Dual-stage @vertex + @fragment 3D circuit ribbon
compileShader('f1-track.wgsl (@vertex + @fragment)', [
  '--vertex', 'vsTrack',
  '--fragment', 'fsTrack',
  '--params-name', 'RenderParams',
  '--vertex-name', 'TrackVertex',
  '--varyings-name', 'TrackVaryings',
  '--out', path.join(distDir, 'f1-track.wgsl'),
  '--layout', path.join(distDir, 'f1-track.layout.js'),
]);

// 4. Procedurally instanced trackside gantries & grandstands (@builtin(instance_index))
compileShader('f1-scenery.wgsl (procedural instanced @vertex + @fragment)', [
  '--vertex', 'vsScenery',
  '--fragment', 'fsScenery',
  '--params-name', 'RenderParams',
  '--vertex-name', 'SceneryVertex',
  '--varyings-name', 'SceneryVaryings',
  '--out', path.join(distDir, 'f1-scenery.wgsl'),
  '--layout', path.join(distDir, 'f1-scenery.layout.js'),
]);

// 5. Fullscreen @fragment Grand Prix sky dome
compileShader('f1-sky.wgsl (@fragment)', [
  '--fragment', 'shadeSky',
  '--params-name', 'RenderParams',
  '--out', path.join(distDir, 'f1-sky.wgsl'),
  '--layout', path.join(distDir, 'f1-sky.layout.js'),
]);

const cpuEntry = `
export * from './output/Formula1/index.js';
export { Vec2, Vec3, Vec4, vec2, vec3, vec4 } from './output/Purwgsl.Vec/index.js';
export { Mat3, Mat4, mat3, mat4 } from './output/Purwgsl.Mat/index.js';
export { Texture2D, LinearRepeat, LinearClamp, sample2D } from './output/Purwgsl.Texture/index.js';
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
  outfile: path.join(distDir, 'formula1.cpu.js'),
});

fs.copyFileSync(path.join(demoDir, 'src/Formula1.purs'), path.join(distDir, 'Formula1.purs'));
fs.copyFileSync(path.join(demoDir, 'mesh.js'), path.join(distDir, 'mesh.js'));
for (const asset of ['f1-pack.bin', 'f1-atlas.jpg', 'CREDITS.txt']) {
  const srcAsset = path.join(demoDir, 'assets', asset);
  if (fs.existsSync(srcAsset)) {
    fs.copyFileSync(srcAsset, path.join(distDir, asset));
  }
}
console.log('[formula1:build] Ready: demo/formula1/dist/*');
