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
console.log(`[motion-studio:build] Using TAST purs: ${tastPurs}`);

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

const corefnPath = path.join(demoDir, 'output/MotionStudio/corefn.json');
const corefn = JSON.parse(fs.readFileSync(corefnPath, 'utf8'));
if (!Array.isArray(corefn.dataDecls) || !Array.isArray(corefn.typeTable)) {
  console.error(`[motion-studio:build] ERROR: ${corefnPath} missing TAST fields (dataDecls/typeTable).`);
  process.exit(1);
}

fs.mkdirSync(distDir, { recursive: true });
const purwgslBin = path.join(repoRoot, 'bin/purwgsl');
const purwgslJs = path.join(repoRoot, 'bin/purwgsl.js');
const useJsCli = fs.existsSync(purwgslJs) && (!fs.existsSync(purwgslBin) || fs.statSync(purwgslJs).mtimeMs > fs.statSync(purwgslBin).mtimeMs);
const outDir = path.join(demoDir, 'output');

// Compile ALL 4 stages (@compute evalTimeline + @vertex/@fragment vsLayer/fsLayer + @fragment fsKawaseBlur,fsTransition)
// into ONE single unified mixed-stage WGSL module sharing all nested Sum ADTs & Purwgsl.Curves helpers!
const wgslOut = path.join(distDir, 'motion-studio.wgsl');
const layoutOut = path.join(distDir, 'motion-studio.layout.js');
console.log('[motion-studio:build] Compiling unified mixed-stage motion-studio.wgsl (compute + graphics + 2x fragment)...');
const cmd = useJsCli ? process.execPath : purwgslBin;
const cliArgs = [
  '--output', outDir,
  '--main', 'MotionStudio',
  '--kernels', 'evalTimeline',
  '--vertex', 'vsLayer',
  '--fragment', 'fsLayer',
  '--fragments', 'fsKawaseBlur,fsTransition',
  '--params-name', 'StudioParams',
  '--item-name', 'Layer',
  '--instance-name', 'ResolvedLayer',
  '--vertex-name', 'QuadVertex',
  '--varyings-name', 'LayerVaryings',
  '--out', wgslOut,
  '--layout', layoutOut,
  '--verbose',
];
const res = spawnSync(cmd, useJsCli ? ['--stack-size=4096', purwgslJs, ...cliArgs] : cliArgs, {
  stdio: 'inherit',
});
if (res.status !== 0) {
  process.exit(res.status ?? 1);
}

const cpuEntry = `
export * from './output/MotionStudio/index.js';
export { Vec2, Vec3, Vec4, vec2, vec3, vec4 } from './output/Purwgsl.Vec/index.js';
export { Mat2, mat2, rot2, mulMat2Vec2 } from './output/Purwgsl.Mat/index.js';
export { Texture2D, LinearClamp, LinearRepeat, sample2D } from './output/Purwgsl.Texture/index.js';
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
  outfile: path.join(distDir, 'motion-studio.cpu.js'),
});

fs.copyFileSync(path.join(demoDir, 'src/MotionStudio.purs'), path.join(distDir, 'MotionStudio.purs'));
fs.copyFileSync(path.join(demoDir, 'studio-engine.js'), path.join(distDir, 'studio-engine.js'));
console.log('[motion-studio:build] Done -> demo/motion-studio/dist/');
