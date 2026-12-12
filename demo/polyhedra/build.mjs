import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const demoDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(demoDir, '../..');
const distDir = path.join(demoDir, 'dist');
const nativeBin = path.join(repoRoot, 'bin/purwgsl-native');
const jsBin = path.join(repoRoot, 'bin/purwgsl.js');
const useNative =
  fs.existsSync(nativeBin) &&
  (!fs.existsSync(jsBin) || fs.statSync(nativeBin).mtimeMs >= fs.statSync(jsBin).mtimeMs);

function run(cmd, args, cwd = demoDir) {
  console.log('$', cmd, args.join(' '));
  const res = spawnSync(cmd, args, { cwd, stdio: 'inherit' });
  if (res.status !== 0) process.exit(res.status ?? 1);
}

fs.mkdirSync(distDir, { recursive: true });

// 1. Build JS output via spago
run('spago', ['build']);

// 2. Compile Polyhedra.shadePixel -> fullscreen @vertex + @fragment WGSL (with native Mat2)
const wgslArgs = [
  '--spago',
  '--project-dir', demoDir,
  '--main', 'Polyhedra',
  '--fragment', 'shadePixel',
  '--params-name', 'Params',
  '--out', path.join(distDir, 'polyhedra.wgsl'),
  '--layout', path.join(distDir, 'polyhedra.layout.js'),
];
if (useNative) {
  run(nativeBin, wgslArgs);
} else {
  run('node', ['--stack-size=4096', jsBin, ...wgslArgs]);
}

// 3. Bundle PureScript CPU JS fallback
run('npx', [
  'esbuild',
  path.join(demoDir, 'output/Polyhedra/index.js'),
  '--bundle',
  '--format=esm',
  `--outfile=${path.join(distDir, 'polyhedra.cpu.js')}`,
], repoRoot);

// 4. Copy PureScript source for side-by-side inspector
fs.copyFileSync(path.join(demoDir, 'src/Polyhedra.purs'), path.join(distDir, 'Polyhedra.purs'));

console.log('Polyhedra Wireframe demo build complete -> demo/polyhedra/dist/');
