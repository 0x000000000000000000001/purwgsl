import fs from 'node:fs';
import { build } from 'esbuild';

const result = await build({
  entryPoints: ['output/Main/index.js'],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  write: false,
  footer: { js: '//# sourceURL=purwgsl-backend.cjs' },
});

const source = result.outputFiles[0].text;
const executable =
  '#!/usr/bin/env node\n' +
  "import { createRequire } from 'node:module';\n" +
  `const source = ${JSON.stringify(source)};\n` +
  'const compiled = { exports: {} };\n' +
  'const require = createRequire(import.meta.url);\n' +
  "new Function('require', 'module', 'exports', source)(require, compiled, compiled.exports);\n" +
  'compiled.exports.main();\n';

fs.mkdirSync('bin', { recursive: true });
fs.writeFileSync('bin/purwgsl.js.tmp', executable, { mode: 0o755 });
fs.renameSync('bin/purwgsl.js.tmp', 'bin/purwgsl.js');
console.log(`Bundled bin/purwgsl.js (${Buffer.byteLength(executable)} bytes)`);
