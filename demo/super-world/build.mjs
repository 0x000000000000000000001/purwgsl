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
console.log(`[super-world:build] Using TAST purs: ${tastPurs}`);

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

const corefnPath = path.join(demoDir, 'output/SuperWorld/corefn.json');
const corefn = JSON.parse(fs.readFileSync(corefnPath, 'utf8'));
if (!Array.isArray(corefn.dataDecls) || !Array.isArray(corefn.typeTable)) {
  console.error(`[super-world:build] ERROR: ${corefnPath} missing TAST fields (dataDecls/typeTable).`);
  process.exit(1);
}

fs.mkdirSync(distDir, { recursive: true });
const purwgslBin = path.join(repoRoot, 'bin/purwgsl');
const purwgslJs = path.join(repoRoot, 'bin/purwgsl.js');
const useJsCli = fs.existsSync(purwgslJs) && (!fs.existsSync(purwgslBin) || fs.statSync(purwgslJs).mtimeMs > fs.statSync(purwgslBin).mtimeMs);
const outDir = path.join(demoDir, 'output');

function compileShader(label, extraArgs) {
  console.log(`[super-world:build] Compiling ${label}...`);
  const cmd = useJsCli ? process.execPath : purwgslBin;
  const args = useJsCli
    ? ['--stack-size=4096', purwgslJs, '--output', outDir, '--main', 'SuperWorld', ...extraArgs, '--verbose']
    : ['--output', outDir, '--main', 'SuperWorld', ...extraArgs, '--verbose'];
  const res = spawnSync(cmd, args, {
    stdio: 'inherit',
  });
  if (res.status !== 0) {
    process.exit(res.status ?? 1);
  }
}

// 1. Nintendo Switch-style procedural sky, sunlit cumulus clouds, distant peaks & rainbow/stars (@fragment + switch ADT)
compileShader('sw-sky.wgsl (@fragment + WorldTheme ADT switch)', [
  '--fragment', 'shadeWorldSky',
  '--params-name', 'WorldParams',
  '--out', path.join(distDir, 'sw-sky.wgsl'),
  '--layout', path.join(distDir, 'sw-sky.layout.js'),
]);

// 2. Real-time Shadow Map Pass 1a: Static World depth baker (@vertex + @fragment 16-bit RG depth)
compileShader('sw-shadow-world.wgsl (shadow map static world)', [
  '--vertex', 'vsWorldShadow',
  '--fragment', 'fsShadow',
  '--params-name', 'WorldParams',
  '--vertex-name', 'WorldVertex',
  '--varyings-name', 'ShadowVaryings',
  '--out', path.join(distDir, 'sw-shadow-world.wgsl'),
  '--layout', path.join(distDir, 'sw-shadow-world.layout.js'),
]);

// 3. Real-time Shadow Map Pass 1b: Articulated Instanced Actors depth baker (@vertex + @fragment)
compileShader('sw-shadow-actor.wgsl (shadow map articulated actors)', [
  '--vertex', 'vsActorShadow',
  '--fragment', 'fsShadow',
  '--params-name', 'WorldParams',
  '--instance-name', 'Actor',
  '--vertex-name', 'WorldVertex',
  '--varyings-name', 'ShadowVaryings',
  '--out', path.join(distDir, 'sw-shadow-actor.wgsl'),
  '--layout', path.join(distDir, 'sw-shadow-actor.layout.js'),
]);

// 4. Main Pass 2a: Static World 1-1 Diorama (multi-Texture2D: PBR atlas tex_0 + 16-bit shadow map tex_1 + 5-tap PCF)
compileShader('sw-world.wgsl (dual Texture2D PBR + 5-tap PCF shadows)', [
  '--vertex', 'vsWorld',
  '--fragment', 'fsWorld',
  '--params-name', 'WorldParams',
  '--vertex-name', 'WorldVertex',
  '--varyings-name', 'WorldVaryings',
  '--out', path.join(distDir, 'sw-world.wgsl'),
  '--layout', path.join(distDir, 'sw-world.layout.js'),
]);

// 5. Main Pass 2b: Articulated Instanced Actors (Hero, Goombas, Blocks, Coins, Mushrooms, Platforms, Flag)
compileShader('sw-actor.wgsl (instanced articulated PBR + dual Texture2D PCF shadows)', [
  '--vertex', 'vsActor',
  '--fragment', 'fsActor',
  '--params-name', 'WorldParams',
  '--instance-name', 'Actor',
  '--vertex-name', 'WorldVertex',
  '--varyings-name', 'ActorVaryings',
  '--out', path.join(distDir, 'sw-actor.wgsl'),
  '--layout', path.join(distDir, 'sw-actor.layout.js'),
]);

// 6. GPU @compute Particle Bursts (dust puffs, coin stars, brick shards, castle fireworks via Purwgsl.Random PCG32 + switch)
compileShader('sw-sparkles-compute.wgsl (@compute + Purwgsl.Random + SparkleKind ADT)', [
  '--kernel', 'stepSparkle',
  '--params-name', 'SparkleParams',
  '--item-name', 'Sparkle',
  '--out', path.join(distDir, 'sw-sparkles-compute.wgsl'),
  '--layout', path.join(distDir, 'sw-sparkles-compute.layout.js'),
]);

// 7. Zero-copy Instanced 3D Sparkles & Debris Renderer (@vertex + @fragment)
compileShader('sw-sparkles.wgsl (zero-copy instanced 3D sparkles)', [
  '--vertex', 'vsSparkle',
  '--fragment', 'fsSparkle',
  '--params-name', 'WorldParams',
  '--instance-name', 'Sparkle',
  '--vertex-name', 'SparkleVertex',
  '--varyings-name', 'SparkleVaryings',
  '--out', path.join(distDir, 'sw-sparkles.wgsl'),
  '--layout', path.join(distDir, 'sw-sparkles.layout.js'),
]);

// 8. Real-time Shadow Map Pass 1c: 14-Bone GPU-Skinned Hero depth baker (@vertex + @fragment)
compileShader('sw-shadow-hero.wgsl (14-bone GPU skeletal skinning shadow pass)', [
  '--vertex', 'vsHeroShadow',
  '--fragment', 'fsShadow',
  '--params-name', 'WorldParams',
  '--instance-name', 'Bone',
  '--vertex-name', 'HeroVertex',
  '--varyings-name', 'ShadowVaryings',
  '--out', path.join(distDir, 'sw-shadow-hero.wgsl'),
  '--layout', path.join(distDir, 'sw-shadow-hero.layout.js'),
]);

// 9. Main Pass 2c: 14-Bone GPU-Skinned PBR Hero (1024px multi-view atlas + 5-tap PCF soft shadows)
compileShader('sw-hero.wgsl (14-bone GPU skeletal skinning + Switch PBR hero)', [
  '--vertex', 'vsHero',
  '--fragment', 'fsHero',
  '--params-name', 'WorldParams',
  '--instance-name', 'Bone',
  '--vertex-name', 'HeroVertex',
  '--varyings-name', 'HeroVaryings',
  '--out', path.join(distDir, 'sw-hero.wgsl'),
  '--layout', path.join(distDir, 'sw-hero.layout.js'),
]);

// 10. Main Pass 2d: GPU-Instanced Interactive 3D Meadow Grass (wind waves + Hero footstep bending + PCF shadows)
compileShader('sw-grass.wgsl (instanced interactive 3D grass + PCF shadows)', [
  '--vertex', 'vsGrass',
  '--fragment', 'fsGrass',
  '--params-name', 'WorldParams',
  '--instance-name', 'GrassBlade',
  '--vertex-name', 'GrassVertex',
  '--varyings-name', 'GrassVaryings',
  '--out', path.join(distDir, 'sw-grass.wgsl'),
  '--layout', path.join(distDir, 'sw-grass.layout.js'),
]);

// 11. Switch Cinema Post-Process Pass 3a: 4-tap Soft-Knee HDR Bloom Bright-Pass Extractor (@fragment)
compileShader('sw-bloom-extract.wgsl (HDR soft-knee bloom extractor)', [
  '--fragment', 'fsBloomExtract',
  '--params-name', 'PostParams',
  '--out', path.join(distDir, 'sw-bloom-extract.wgsl'),
  '--layout', path.join(distDir, 'sw-bloom-extract.layout.js'),
]);

// 12. Switch Cinema Post-Process Pass 3b: Separable 9-tap Gaussian Bloom Blur (@fragment)
compileShader('sw-bloom-blur.wgsl (separable 9-tap Gaussian bloom blur)', [
  '--fragment', 'fsBloomBlur',
  '--params-name', 'PostParams',
  '--out', path.join(distDir, 'sw-bloom-blur.wgsl'),
  '--layout', path.join(distDir, 'sw-bloom-blur.layout.js'),
]);

// 13. Switch Cinema Post-Process Pass 3c: CoC-Aware Bokeh DoF + Volumetric God Rays + HDR Bloom + ACES Composite (@fragment)
compileShader('sw-post.wgsl (Bokeh DoF + God Rays + HDR Bloom + ACES composite)', [
  '--fragment', 'fsPost',
  '--params-name', 'PostParams',
  '--out', path.join(distDir, 'sw-post.wgsl'),
  '--layout', path.join(distDir, 'sw-post.layout.js'),
]);

const cpuEntry = `
export * from './output/SuperWorld/index.js';
export { Vec2, Vec3, Vec4, Vec2i, Vec3i, vec2, vec3, vec4, vec3i } from './output/Purwgsl.Vec/index.js';
export { Mat3, Mat4, mat3, mat4 } from './output/Purwgsl.Mat/index.js';
export { Texture2D, Texture3D, LinearRepeat, LinearClamp, sample2D, sample3D } from './output/Purwgsl.Texture/index.js';
export { pcgHash, hash2i, hash3i, rand01, randRange, randVec3 } from './output/Purwgsl.Random/index.js';
export { fromInt, toInt, andU, shrU, unpack4x8unorm } from './output/Purwgsl.UInt/index.js';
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
  outfile: path.join(distDir, 'superworld.cpu.js'),
});

fs.copyFileSync(path.join(demoDir, 'src/SuperWorld.purs'), path.join(distDir, 'SuperWorld.purs'));
fs.copyFileSync(path.join(demoDir, 'mesh.js'), path.join(distDir, 'mesh.js'));
fs.copyFileSync(path.join(demoDir, 'level-data.js'), path.join(distDir, 'level-data.js'));
fs.copyFileSync(path.join(demoDir, 'assets/world-pack.bin'), path.join(distDir, 'world-pack.bin'));
fs.copyFileSync(path.join(demoDir, 'assets/world-atlas.jpg'), path.join(distDir, 'world-atlas.jpg'));
fs.copyFileSync(path.join(demoDir, 'assets/hero-pack.bin'), path.join(distDir, 'hero-pack.bin'));
fs.copyFileSync(path.join(demoDir, 'assets/hero-atlas.jpg'), path.join(distDir, 'hero-atlas.jpg'));
fs.copyFileSync(path.join(demoDir, 'assets/CREDITS.txt'), path.join(distDir, 'CREDITS.txt'));

console.log('[super-world:build] Done -> demo/super-world/dist/');
