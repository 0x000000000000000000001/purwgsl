import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const demoRoot = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(demoRoot, '..');
const docsDir = path.join(repoRoot, 'docs');

const demos = [
  {
    slug: 'particles',
    files: ['particles.wgsl', 'particles.layout.js', 'particles.cpu.js', 'Particles.purs'],
  },
  {
    slug: 'raymarching',
    files: ['raymarching.wgsl', 'raymarching.layout.js', 'raymarching.cpu.js', 'Raymarching.purs'],
  },
  {
    slug: 'boids',
    files: ['boids.wgsl', 'boids.layout.js', 'boids.cpu.js', 'Boids.purs'],
  },
  {
    slug: 'reaction-diffusion',
    files: ['reactiondiffusion.wgsl', 'reactiondiffusion.layout.js', 'reactiondiffusion.cpu.js', 'ReactionDiffusion.purs'],
  },
  {
    slug: 'ocean',
    files: ['ocean.wgsl', 'ocean.layout.js', 'ocean-sky.wgsl', 'ocean-sky.layout.js', 'ocean.cpu.js', 'Ocean.purs'],
  },
  {
    slug: 'formula1',
    files: [
      'f1-sim.wgsl', 'f1-sim.layout.js',
      'f1-cars.wgsl', 'f1-cars.layout.js',
      'f1-track.wgsl', 'f1-track.layout.js',
      'f1-scenery.wgsl', 'f1-scenery.layout.js',
      'f1-sky.wgsl', 'f1-sky.layout.js',
      'formula1.cpu.js', 'Formula1.purs', 'mesh.js',
      'f1-pack.bin', 'f1-atlas.jpg', 'CREDITS.txt',
    ],
  },
  {
    slug: 'cloud-flight',
    files: [
      'cloud-vol.wgsl', 'cloud-vol.layout.js',
      'cloud-sky.wgsl', 'cloud-sky.layout.js',
      'cloud-jet.wgsl', 'cloud-jet.layout.js',
      'cloudflight.cpu.js', 'CloudFlight.purs', 'mesh.js',
    ],
  },
  {
    slug: 'sky-sanctuary',
    files: [
      'sanctuary-vol.wgsl', 'sanctuary-vol.layout.js',
      'sanctuary-sky.wgsl', 'sanctuary-sky.layout.js',
      'sanctuary-island.wgsl', 'sanctuary-island.layout.js',
      'sanctuary-spirits.wgsl', 'sanctuary-spirits.layout.js',
      'sanctuary-particles.wgsl', 'sanctuary-particles.layout.js',
      'skysanctuary.cpu.js', 'SkySanctuary.purs', 'mesh.js',
      'sanctuary-scene.bin', 'sanctuary-atlas.jpg', 'CREDITS.txt',
    ],
  },
  {
    slug: 'super-world',
    files: [
      'sw-sky.wgsl', 'sw-sky.layout.js',
      'sw-shadow-world.wgsl', 'sw-shadow-world.layout.js',
      'sw-shadow-actor.wgsl', 'sw-shadow-actor.layout.js',
      'sw-shadow-hero.wgsl', 'sw-shadow-hero.layout.js',
      'sw-world.wgsl', 'sw-world.layout.js',
      'sw-actor.wgsl', 'sw-actor.layout.js',
      'sw-hero.wgsl', 'sw-hero.layout.js',
      'sw-sparkles-compute.wgsl', 'sw-sparkles-compute.layout.js',
      'sw-sparkles.wgsl', 'sw-sparkles.layout.js',
      'superworld.cpu.js', 'SuperWorld.purs', 'mesh.js', 'level-data.js',
      'world-pack.bin', 'world-atlas.jpg', 'hero-pack.bin', 'hero-atlas.jpg', 'CREDITS.txt',
    ],
  },
  {
    slug: 'filter-lab',
    files: [
      'filter-compute.wgsl', 'filter-compute.layout.js',
      'filter-present.wgsl', 'filter-present.layout.js',
      'filterlab.cpu.js', 'FilterLab.purs', 'sample-kingdom.jpg',
    ],
  },
  {
    slug: 'bitonic-scan',
    files: [
      'bitonic-local.wgsl', 'bitonic-local.layout.js',
      'bitonic-global.wgsl', 'bitonic-global.layout.js',
      'prefix-scan.wgsl', 'prefix-scan.layout.js',
      'scan-combine.wgsl', 'scan-combine.layout.js',
      'bitonic-vis.wgsl', 'bitonic-vis.layout.js',
      'scan-vis.wgsl', 'scan-vis.layout.js',
      'bitonicscan.cpu.js', 'BitonicScan.purs',
    ],
  },
  {
    slug: 'attractors',
    files: [
      'attractor-clear.wgsl', 'attractor-clear.layout.js',
      'attractor-splat.wgsl', 'attractor-splat.layout.js',
      'attractor-tonemap.wgsl', 'attractor-tonemap.layout.js',
      'attractors.cpu.js', 'Attractors.purs',
    ],
  },
  {
    slug: 'digit-mlp',
    files: [
      'layer1-matmul.wgsl', 'layer1-matmul.layout.js',
      'layer2-matmul.wgsl', 'layer2-matmul.layout.js',
      'softmax-classify.wgsl', 'softmax-classify.layout.js',
      'digitmlp.cpu.js', 'DigitMlp.purs',
      'mnist-mlp-int8.bin', 'mnist-samples.bin',
    ],
  },
  {
    slug: 'path-tracer',
    files: [
      'pathtrace-accum.wgsl', 'pathtrace-accum.layout.js',
      'pathtrace-present.wgsl', 'pathtrace-present.layout.js',
      'path-tracer.cpu.js', 'PathTracer.purs',
    ],
  },
  {
    slug: 'falling-sand',
    files: [
      'sand-step.wgsl', 'sand-step.layout.js',
      'sand-render.wgsl', 'sand-render.layout.js',
      'falling-sand.cpu.js', 'FallingSand.purs',
    ],
  },
  {
    slug: 'fluid-sim',
    files: [
      'fluid-sim.wgsl', 'fluid-sim.layout.js',
      'fluid-render.wgsl', 'fluid-render.layout.js',
      'fluid-sim.cpu.js', 'FluidSim.purs',
    ],
  },
  {
    slug: 'nca-fft',
    files: [
      'nca-step-f16.wgsl', 'nca-step-f16.layout.js',
      'nca-step-f32.wgsl', 'nca-step-f32.layout.js',
      'nca-render.wgsl', 'nca-render.layout.js',
      'fft-radix2.wgsl', 'fft-radix2.layout.js',
      'reduce-max.wgsl', 'reduce-max.layout.js',
      'reduce-sum.wgsl', 'reduce-sum.layout.js',
      'nca-fft.cpu.js', 'NcaFft.purs', 'nca-weights.bin',
    ],
  },
  {
    slug: 'polyhedra',
    files: [
      'polyhedra.wgsl', 'polyhedra.layout.js',
      'polyhedra.cpu.js', 'Polyhedra.purs',
    ],
  },
  {
    slug: 'motion-studio',
    files: [
      'motion-studio.wgsl', 'motion-studio.layout.js',
      'motion-studio.cpu.js', 'MotionStudio.purs', 'studio-engine.js',
    ],
  },
];

for (const demo of demos) {
  const buildScript = path.join(demoRoot, demo.slug, 'build.mjs');
  console.log(`\n=== Building demo: ${demo.slug} ===`);
  const res = spawnSync(process.execPath, [buildScript], { stdio: 'inherit' });
  if (res.status !== 0) {
    process.exit(res.status ?? 1);
  }
}

// Sync mosaic hub and all demo bundles to docs/ for GitHub Pages
fs.mkdirSync(docsDir, { recursive: true });
fs.writeFileSync(path.join(docsDir, '.nojekyll'), '');
fs.copyFileSync(path.join(demoRoot, 'index.html'), path.join(docsDir, 'index.html'));

// Remove legacy root docs/dist/ from single-demo layout if present
const legacyDocsDist = path.join(docsDir, 'dist');
if (fs.existsSync(legacyDocsDist)) {
  fs.rmSync(legacyDocsDist, { recursive: true, force: true });
}

for (const demo of demos) {
  const srcDemoDir = path.join(demoRoot, demo.slug);
  const dstDemoDir = path.join(docsDir, demo.slug);
  const dstDistDir = path.join(dstDemoDir, 'dist');
  fs.mkdirSync(dstDistDir, { recursive: true });
  fs.copyFileSync(path.join(srcDemoDir, 'index.html'), path.join(dstDemoDir, 'index.html'));
  for (const file of demo.files) {
    fs.copyFileSync(path.join(srcDemoDir, 'dist', file), path.join(dstDistDir, file));
  }
}

console.log('\n[demo:build] Synced mosaic + all demos to docs/ (GitHub Pages ready)');
