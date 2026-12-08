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
console.log(`[cloud-flight:build] Using TAST purs: ${tastPurs}`);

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

const corefnPath = path.join(demoDir, 'output/CloudFlight/corefn.json');
const corefn = JSON.parse(fs.readFileSync(corefnPath, 'utf8'));
if (!Array.isArray(corefn.dataDecls) || !Array.isArray(corefn.typeTable)) {
  console.error(`[cloud-flight:build] ERROR: ${corefnPath} missing TAST fields (dataDecls/typeTable).`);
  process.exit(1);
}

fs.mkdirSync(distDir, { recursive: true });
const purwgslBin = path.join(repoRoot, 'bin/purwgsl');
const outDir = path.join(demoDir, 'output');

function compileShader(label, extraArgs) {
  console.log(`[cloud-flight:build] Compiling ${label}...`);
  const res = spawnSync(purwgslBin, ['--output', outDir, '--main', 'CloudFlight', ...extraArgs, '--verbose'], {
    stdio: 'inherit',
  });
  if (res.status !== 0) {
    process.exit(res.status ?? 1);
  }
}

// 1. 3D @compute @workgroup_size(4, 4, 4) Perlin-Worley cloud noise baker
compileShader('cloud-vol.wgsl (3D @compute 4x4x4)', [
  '--kernel', 'bakeCloudVoxel',
  '--workgroup-size', '4,4,4',
  '--out', path.join(distDir, 'cloud-vol.wgsl'),
  '--layout', path.join(distDir, 'cloud-vol.layout.js'),
]);

// 2. Volumetric 3D cloud raymarcher (@fragment + Texture3D + Sampler)
compileShader('cloud-sky.wgsl (volumetric @fragment + texture_3d)', [
  '--fragment', 'shadeClouds',
  '--params-name', 'CloudParams',
  '--out', path.join(distDir, 'cloud-sky.wgsl'),
  '--layout', path.join(distDir, 'cloud-sky.layout.js'),
]);

// 3. Instanced 3D supersonic jet squadron (@vertex + @fragment)
compileShader('cloud-jet.wgsl (instanced @vertex + @fragment)', [
  '--vertex', 'vsJet',
  '--fragment', 'fsJet',
  '--params-name', 'JetParams',
  '--instance-name', 'Aircraft',
  '--vertex-name', 'JetVertex',
  '--varyings-name', 'JetVaryings',
  '--out', path.join(distDir, 'cloud-jet.wgsl'),
  '--layout', path.join(distDir, 'cloud-jet.layout.js'),
]);

const cpuEntry = `
export * from './output/CloudFlight/index.js';
export { Vec2, Vec3, Vec4, Vec2i, Vec3i, vec2, vec3, vec4, vec3i } from './output/Purwgsl.Vec/index.js';
export { Mat3, Mat4, mat3, mat4 } from './output/Purwgsl.Mat/index.js';
export { Texture2D, Texture3D, LinearRepeat, LinearClamp, sample2D, sample3D } from './output/Purwgsl.Texture/index.js';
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
  outfile: path.join(distDir, 'cloudflight.cpu.js'),
});

fs.copyFileSync(path.join(demoDir, 'src/CloudFlight.purs'), path.join(distDir, 'CloudFlight.purs'));
fs.copyFileSync(path.join(demoDir, 'mesh.js'), path.join(distDir, 'mesh.js'));
console.log('[cloud-flight:build] Ready: demo/cloud-flight/dist/*');
