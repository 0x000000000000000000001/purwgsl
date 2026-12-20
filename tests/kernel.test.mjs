import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const testsDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(testsDir, '..');
const fixturesDir = path.join(testsDir, 'fixtures');
const tmpDir = path.join(testsDir, '.tmp/kernel');
const wgpuVerifyBin = path.join(repoRoot, 'tools/wgpu-verify/target/release/wgpu-verify');

fs.mkdirSync(tmpDir, { recursive: true });

function resolveTastPurs() {
  if (process.env.PURWGSL_TAST_PURS) return process.env.PURWGSL_TAST_PURS;
  const localPurs = path.join(os.homedir(), '.local/bin/purs');
  if (fs.existsSync(localPurs)) return localPurs;
  return 'purs';
}

function runChecked(cmd, args, opts = {}) {
  const res = spawnSync(cmd, args, { encoding: 'utf8', ...opts });
  if (res.status !== 0) {
    throw new Error(
      `Command failed (${res.status}): ${cmd} ${args.join(' ')}\nSTDOUT:\n${res.stdout}\nSTDERR:\n${res.stderr}`,
    );
  }
  return res.stdout;
}

// 1) Compile fixtures (including KernelCases.purs) to TAST CoreFn + JS
console.log('=== [Kernel API] Compiling KernelCases fixture to TAST CoreFn + JS ===');
const tastPurs = resolveTastPurs();
runChecked('spago', ['build'], {
  cwd: fixturesDir,
  env: { ...process.env, PATH: `${path.dirname(tastPurs)}:${process.env.PATH ?? ''}` },
});
const sources = execFileSync('spago', ['sources'], { cwd: fixturesDir, encoding: 'utf8' })
  .split(/\r?\n/)
  .map((l) => l.trim())
  .filter((l) => l.length > 0 && !l.startsWith('Reading') && !l.startsWith('✓'));
runChecked(tastPurs, ['compile', '--codegen', 'js,corefn', ...sources], { cwd: fixturesDir });

// 2) Import Purwgsl.Kernel and PBO pipeline directly in memory (zero CLI subprocess)
const Kernel = await import(pathToFileURL(path.join(repoRoot, 'output/Purwgsl.Kernel/index.js')).href);
const BuildInputs = await import(pathToFileURL(path.join(repoRoot, 'output/Purwgsl.BuildInputs/index.js')).href);
const Monomorphize = await import(pathToFileURL(path.join(repoRoot, 'output/Purwgsl.Monomorphize/index.js')).href);
const Builtins = await import(pathToFileURL(path.join(repoRoot, 'output/Purwgsl.Builtins/index.js')).href);
const Builder = await import(pathToFileURL(path.join(repoRoot, 'output/PureScript.Backend.Optimizer.Builder/index.js')).href);
const Directives = await import(pathToFileURL(path.join(repoRoot, 'output/PureScript.Backend.Optimizer.Directives/index.js')).href);
const DirectivesDef = await import(pathToFileURL(path.join(repoRoot, 'output/PureScript.Backend.Optimizer.Directives.Defaults/index.js')).href);
const CoreFn = await import(pathToFileURL(path.join(repoRoot, 'output/PureScript.Backend.Optimizer.CoreFn/index.js')).href);
const DataEither = await import(pathToFileURL(path.join(repoRoot, 'output/Data.Either/index.js')).href);
const DataMaybe = await import(pathToFileURL(path.join(repoRoot, 'output/Data.Maybe/index.js')).href);
const DataMap = await import(pathToFileURL(path.join(repoRoot, 'output/Data.Map.Internal/index.js')).href);
const DataSet = await import(pathToFileURL(path.join(repoRoot, 'output/Data.Set/index.js')).href);
const DataList = await import(pathToFileURL(path.join(repoRoot, 'output/Data.List.Types/index.js')).href);
const EffectAff = await import(pathToFileURL(path.join(repoRoot, 'output/Effect.Aff/index.js')).href);
const KernelCasesPS = await import(pathToFileURL(path.join(fixturesDir, 'output/KernelCases/index.js')).href);

function runAff(aff) {
  return new Promise((resolve, reject) => {
    EffectAff.runAff_((either) => () => {
      if (either instanceof DataEither.Right) resolve(either.value0);
      else reject(either.value0);
    })(aff)();
  });
}

function listToArray(xs) {
  const out = [];
  let cur = xs;
  while (cur instanceof DataList.Cons) {
    out.push(cur.value0);
    cur = cur.value1;
  }
  return out;
}

// Replicate Main.purs rawTypes & newtype collection in JS over loaded CoreFn modules
function collectRawTypesAndNewtypes(modsList) {
  let rawTypes = DataMap.empty;
  let newtypeTypes = DataSet.empty;
  let newtypeCtors = DataSet.empty;

  const mods = listToArray(modsList);
  for (const mod of mods) {
    const m = mod; // CoreFn.Module newtype is erased to record in JS
    const modName = m.name;
    const ctorsInMod = new Set();

    const registerBind = (b) => {
      const ann = b.value0;
      const ident = b.value1;
      const expr = b.value2;
      if (ann.type instanceof DataMaybe.Just) {
        const q = CoreFn.Qualified.create(DataMaybe.Just.create(modName))(ident);
        rawTypes = DataMap.insert(CoreFn.ordQualified(CoreFn.ordIdent))(q)(ann.type.value0)(rawTypes);
      }
      const exprMeta = expr?.value0?.meta;
      const isNt =
        (ann.meta instanceof DataMaybe.Just && ann.meta.value0 instanceof CoreFn.IsNewtype) ||
        (exprMeta instanceof DataMaybe.Just && exprMeta.value0 instanceof CoreFn.IsNewtype);
      if (isNt) {
        const fqn = `${modName}.${ident}`;
        ctorsInMod.add(fqn);
        newtypeCtors = DataSet.insert({ compare: (a) => (b) => (a < b ? 1 : a > b ? 2 : 0) })(fqn)(newtypeCtors);
      }
    };

    for (const d of m.decls) {
      if (d instanceof CoreFn.NonRec) registerBind(d.value0);
      else if (d instanceof CoreFn.Rec) {
        for (const b of d.value0) registerBind(b);
      }
    }
    for (const dd of m.dataDecls) {
      if (dd.constructors.length === 1 && dd.constructors[0].fields.length === 1) {
        const ctorFqn = `${modName}.${dd.constructors[0].name}`;
        if (ctorsInMod.has(ctorFqn)) {
          const typeFqn = `${modName}.${dd.name}`;
          newtypeTypes = DataSet.insert({ compare: (a) => (b) => (a < b ? 1 : a > b ? 2 : 0) })(typeFqn)(newtypeTypes);
        }
      }
    }
  }
  return { rawTypes, newtypes: { newtypeTypes, newtypeCtors } };
}

// Proper Ord String from Data.Ord
const DataOrd = await import(pathToFileURL(path.join(repoRoot, 'output/Data.Ord/index.js')).href);
function collectMeta(modsList) {
  let rawTypes = DataMap.empty;
  let newtypeTypes = DataSet.empty;
  let newtypeCtors = DataSet.empty;
  const ordQ = CoreFn.ordQualified(CoreFn.ordIdent);

  for (const m of listToArray(modsList)) {
    const modName = m.name;
    const ctorsInMod = new Set();
    const registerBind = (b) => {
      const ann = b.value0;
      const ident = b.value1;
      const expr = b.value2;
      if (ann.type instanceof DataMaybe.Just) {
        const q = CoreFn.Qualified.create(DataMaybe.Just.create(modName))(ident);
        rawTypes = DataMap.insert(ordQ)(q)(ann.type.value0)(rawTypes);
      }
      const exprMeta = expr?.value0?.meta;
      const isNt =
        (ann.meta instanceof DataMaybe.Just && ann.meta.value0 instanceof CoreFn.IsNewtype) ||
        (exprMeta instanceof DataMaybe.Just && exprMeta.value0 instanceof CoreFn.IsNewtype);
      if (isNt) {
        const fqn = `${modName}.${ident}`;
        ctorsInMod.add(fqn);
        newtypeCtors = DataSet.insert(DataOrd.ordString)(fqn)(newtypeCtors);
      }
    };
    for (const d of m.decls) {
      if (d instanceof CoreFn.NonRec) registerBind(d.value0);
      else if (d instanceof CoreFn.Rec) {
        for (const b of d.value0) registerBind(b);
      }
    }
    for (const dd of m.dataDecls) {
      if (dd.constructors.length === 1 && dd.constructors[0].fields.length === 1) {
        const ctorFqn = `${modName}.${dd.constructors[0].name}`;
        if (ctorsInMod.has(ctorFqn)) {
          newtypeTypes = DataSet.insert(DataOrd.ordString)(`${modName}.${dd.name}`)(newtypeTypes);
        }
      }
    }
  }
  return { rawTypes, newtypes: { newtypeTypes, newtypeCtors } };
}

const allMods = await runAff(BuildInputs.loadModules(path.join(fixturesDir, 'output')));
const reachableRes = BuildInputs.selectReachableModules('KernelCases')(allMods);
assert.ok(reachableRes instanceof DataEither.Right, 'selectReachableModules failed');
const monoMods = Monomorphize.monomorphizeModules(reachableRes.value0);
const { rawTypes, newtypes } = collectMeta(monoMods);

const backendMods = [];
const baseDirectives = Directives.parseDirectiveFile(DirectivesDef.defaultDirectives).directives;
const mergedDirectives = DataMap.union(
  (await import(pathToFileURL(path.join(repoRoot, 'output/PureScript.Backend.Optimizer.Semantics/index.js')).href)).ordEvalRef,
)(Builtins.builtinInlineDirectives)(baseDirectives);

const ControlApplicative = await import(pathToFileURL(path.join(repoRoot, 'output/Control.Applicative/index.js')).href);
const EffectClass = await import(pathToFileURL(path.join(repoRoot, 'output/Effect.Class/index.js')).href);
const pureAff = ControlApplicative.pure(EffectAff.applicativeAff);
const liftAff = EffectClass.liftEffect(EffectAff.monadEffectAff);

await runAff(
  Builder.buildModules(EffectAff.monadEffectAff)({
    directives: mergedDirectives,
    rewriteLimit: 100,
    analyzeCustom: () => () => DataMaybe.Nothing.value,
    foreignSemantics: Builtins.wgslForeignSemantics,
    traceIdents: DataSet.empty,
    onPrepareModule: () => (m) => pureAff(m),
    onSkipModule: () => () => pureAff(DataMaybe.Nothing.value),
    onCodegenModule: () => () => (bm) => () => liftAff(() => {
      backendMods.push(bm);
    }),
  })(monoMods),
);

const qKernel = (name) => CoreFn.Qualified.create(DataMaybe.Just.create('KernelCases'))(name);
const optsDefault = Kernel.defaultKernelOptions;
const optsF32 = { ...optsDefault, allowF32: true };
const hasWgpuVerify = fs.existsSync(wgpuVerifyBin);

function expectRight(res, label) {
  if (!(res instanceof DataEither.Right)) {
    throw new Error(`Expected Right for ${label}, got Left(${Kernel.showIneligibleReason(res.value0)})`);
  }
  return res.value0;
}

function expectLeftCtor(res, ctor, label) {
  if (!(res instanceof DataEither.Left)) {
    throw new Error(`Expected Left for ${label}, got Right(wgsl len=${res.value0.wgsl.length})`);
  }
  assert.ok(
    res.value0 instanceof ctor,
    `Expected ${ctor.name} for ${label}, got: ${Kernel.showIneligibleReason(res.value0)}`,
  );
  console.log(`  PASS reject [${label}] -> ${Kernel.showIneligibleReason(res.value0)}`);
}

function writeAndValidate(name, artifact) {
  const wgslPath = path.join(tmpDir, `${name}.wgsl`);
  fs.writeFileSync(wgslPath, artifact.wgsl, 'utf8');
  if (hasWgpuVerify) {
    const out = runChecked(wgpuVerifyBin, ['validate', wgslPath]).trim();
    console.log(`  ${out} (ops=${artifact.cost.estimatedOps}, hasLoop=${artifact.cost.hasLoop}, loops=${artifact.cost.loopCount})`);
  }
  return wgslPath;
}

// ---------------------------------------------------------------------------
// 3) Negative tests: conservative rejection without crash or silent precision loss
// ---------------------------------------------------------------------------
console.log('=== [Kernel API] Testing conservative rejections ===');
expectLeftCtor(
  Kernel.tryCompileMapKernel(optsDefault)({ mainModule: 'KernelCases', targetFn: qKernel('floatKernel'), withIndex: false, hasParams: false })(rawTypes)(newtypes)(backendMods),
  Kernel.UsesFloat64Number,
  'floatKernel (allowF32=false)',
);
expectLeftCtor(
  Kernel.tryCompileMapKernel(optsDefault)({ mainModule: 'KernelCases', targetFn: qKernel('stringKernel'), withIndex: false, hasParams: false })(rawTypes)(newtypes)(backendMods),
  Kernel.UsesUnsupportedType,
  'stringKernel',
);
expectLeftCtor(
  Kernel.tryCompileMapKernel(optsDefault)({ mainModule: 'KernelCases', targetFn: qKernel('listKernel'), withIndex: false, hasParams: false })(rawTypes)(newtypes)(backendMods),
  Kernel.UsesRecursiveAdt,
  'listKernel (recursive ADT)',
);
expectLeftCtor(
  Kernel.tryCompileMapKernel(optsDefault)({ mainModule: 'KernelCases', targetFn: qKernel('partialKernel'), withIndex: false, hasParams: false })(rawTypes)(newtypes)(backendMods),
  Kernel.UsesTrappingOrUnsafeOp,
  'partialKernel (Partial => trap)',
);
expectLeftCtor(
  Kernel.tryCompileMapKernel(optsDefault)({ mainModule: 'KernelCases', targetFn: qKernel('closureKernel'), withIndex: false, hasParams: true })(rawTypes)(newtypes)(backendMods),
  Kernel.UsesDynamicClosure,
  'closureKernel',
);
expectLeftCtor(
  Kernel.tryCompileMapKernel(optsDefault)({ mainModule: 'KernelCases', targetFn: qKernel('topLevelRecKernel'), withIndex: false, hasParams: false })(rawTypes)(newtypes)(backendMods),
  Kernel.UsesUnsupportedBuiltin,
  'topLevelRecKernel (non-LetRec top-level recursion)',
);
// Invalid workgroupSize (non power of 2)
expectLeftCtor(
  Kernel.tryCompileMapKernel({ ...optsDefault, workgroupSize: 100 })({ mainModule: 'KernelCases', targetFn: qKernel('simpleAdd1'), withIndex: false, hasParams: false })(rawTypes)(newtypes)(backendMods),
  Kernel.UnsupportedSignature,
  'invalid workgroupSize=100',
);

// Opt-in allowF32=true MUST accept floatKernel
const floatArt = expectRight(
  Kernel.tryCompileMapKernel(optsF32)({ mainModule: 'KernelCases', targetFn: qKernel('floatKernel'), withIndex: false, hasParams: false })(rawTypes)(newtypes)(backendMods),
  'floatKernel (allowF32=true)',
);
writeAndValidate('float_optin', floatArt);

// ---------------------------------------------------------------------------
// 4) Positive multi-type tests + hardware Apple M4 Pro Metal bit-exact parity!
// ---------------------------------------------------------------------------
console.log('=== [Kernel API] Testing multi-type map kernels + Metal bit-exact parity ===');

// 4a) Cost contrast: simpleAdd1 vs bitmix64
const artSimple = expectRight(
  Kernel.tryCompileMapKernel(optsDefault)({ mainModule: 'KernelCases', targetFn: qKernel('simpleAdd1'), withIndex: false, hasParams: false })(rawTypes)(newtypes)(backendMods),
  'simpleAdd1',
);
assert.equal(artSimple.cost.hasLoop, false, 'simpleAdd1 should not report a loop');
writeAndValidate('simple_add1', artSimple);

const artBitmix = expectRight(
  Kernel.tryCompileMapKernel(optsDefault)({ mainModule: 'KernelCases', targetFn: qKernel('bitmix64'), withIndex: false, hasParams: false })(rawTypes)(newtypes)(backendMods),
  'bitmix64',
);
assert.equal(artBitmix.cost.hasLoop, true, 'bitmix64 should report hasLoop=true');
assert.ok(artBitmix.cost.estimatedOps > artSimple.cost.estimatedOps * 20, 'bitmix64 estimatedOps should greatly exceed simpleAdd1');
const bitmixWgsl = writeAndValidate('bitmix64', artBitmix);

// 4b) Euclidean signed div/mod edge cases
const artEuclid = expectRight(
  Kernel.tryCompileMapKernel(optsDefault)({ mainModule: 'KernelCases', targetFn: qKernel('euclidSigned'), withIndex: false, hasParams: false })(rawTypes)(newtypes)(backendMods),
  'euclidSigned',
);
assert.ok(artEuclid.wgsl.includes('purwgsl_int_div'), 'euclidSigned must emit exact purwgsl_int_div helper');
assert.ok(artEuclid.wgsl.includes('purwgsl_int_mod'), 'euclidSigned must emit exact purwgsl_int_mod helper');
const euclidWgsl = writeAndValidate('euclid_signed', artEuclid);

// 4c) mapWithIndex Mandelbrot Q12
const artMandel = expectRight(
  Kernel.tryCompileMapKernel(optsDefault)({ mainModule: 'KernelCases', targetFn: qKernel('mandelbrotQ12'), withIndex: true, hasParams: false })(rawTypes)(newtypes)(backendMods),
  'mandelbrotQ12',
);
assert.equal(artMandel.cost.hasLoop, true, 'mandelbrotQ12 should report hasLoop=true');
const mandelWgsl = writeAndValidate('mandelbrot_q12', artMandel);

// 4d) Int -> Boolean & Boolean -> Int
const artIsEven = expectRight(
  Kernel.tryCompileMapKernel(optsDefault)({ mainModule: 'KernelCases', targetFn: qKernel('isEven'), withIndex: false, hasParams: false })(rawTypes)(newtypes)(backendMods),
  'isEven',
);
assert.equal(artIsEven.outIsBoolAsU32, true, 'isEven must encode output Bool as u32');
const isEvenWgsl = writeAndValidate('is_even', artIsEven);

const artBoolScore = expectRight(
  Kernel.tryCompileMapKernel(optsDefault)({ mainModule: 'KernelCases', targetFn: qKernel('boolToScore'), withIndex: false, hasParams: false })(rawTypes)(newtypes)(backendMods),
  'boolToScore',
);
assert.equal(artBoolScore.inIsBoolAsU32, true, 'boolToScore must decode input Bool from u32');
const boolScoreWgsl = writeAndValidate('bool_to_score', artBoolScore);

// 4e) Record + newtype + compact enum + Boolean + uniform captures
const artCell = expectRight(
  Kernel.tryCompileMapKernel(optsDefault)({ mainModule: 'KernelCases', targetFn: qKernel('stepCell'), withIndex: false, hasParams: true })(rawTypes)(newtypes)(backendMods),
  'stepCell',
);
assert.equal(artCell.hasParams, true, 'stepCell must report hasParams=true');
const stepCellWgsl = writeAndValidate('step_cell', artCell);

// 4f) Sum ADT with Int payloads -> Int
const artEvalOp = expectRight(
  Kernel.tryCompileMapKernel(optsDefault)({ mainModule: 'KernelCases', targetFn: qKernel('evalOp'), withIndex: false, hasParams: false })(rawTypes)(newtypes)(backendMods),
  'evalOp',
);
const evalOpWgsl = writeAndValidate('eval_op', artEvalOp);

// 4g) Direct associative i32 folds + fused map-fold
console.log('=== [Kernel API] Testing direct and fused workgroup tree-reduction folds ===');
const artFoldAdd = expectRight(
  Kernel.tryCompileFoldKernel(optsDefault)({ mainModule: 'KernelCases', assocOp: Kernel.FoldAddI32.value, mapFn: DataMaybe.Nothing.value, withIndex: false, hasParams: false })(rawTypes)(newtypes)(backendMods),
  'foldAdd',
);
const foldAddWgsl = writeAndValidate('fold_add', artFoldAdd);

const artFoldMax = expectRight(
  Kernel.tryCompileFoldKernel(optsDefault)({ mainModule: 'KernelCases', assocOp: Kernel.FoldMaxI32.value, mapFn: DataMaybe.Nothing.value, withIndex: false, hasParams: false })(rawTypes)(newtypes)(backendMods),
  'foldMax',
);
const foldMaxWgsl = writeAndValidate('fold_max', artFoldMax);

const artFusedXor = expectRight(
  Kernel.tryCompileFoldKernel(optsDefault)({ mainModule: 'KernelCases', assocOp: Kernel.FoldBitXorI32.value, mapFn: DataMaybe.Just.create(qKernel('bitmix64')), withIndex: false, hasParams: false })(rawTypes)(newtypes)(backendMods),
  'fusedMapFoldXor',
);
assert.equal(artFusedXor.cost.hasLoop, true, 'fusedMapFoldXor inherits loop cost from bitmix64');
const fusedXorWgsl = writeAndValidate('fused_bitmix_xor', artFusedXor);

// ---------------------------------------------------------------------------
// 5) Real Hardware GPU Execution Parity (CPU PureScript JS === Apple Metal)
// ---------------------------------------------------------------------------
if (hasWgpuVerify) {
  console.log('=== [Kernel API] Hardware Metal Bit-Exact Parity Checks ===');

  function runMapI32(wgslPath, inputs) {
    const n = inputs.length;
    const wg = Math.ceil(n / 256);
    const inPath = path.join(tmpDir, 'in.bin');
    const zeroPath = path.join(tmpDir, 'zero.bin');
    const outPath = path.join(tmpDir, 'out.bin');
    const inBuf = new Int32Array(inputs);
    fs.writeFileSync(inPath, Buffer.from(inBuf.buffer));
    fs.writeFileSync(zeroPath, Buffer.alloc(n * 4));
    runChecked(wgpuVerifyBin, ['run-multi', wgslPath, String(wg), '-', `ro:${inPath}`, `rw:${zeroPath}:${outPath}`]);
    const raw = fs.readFileSync(outPath);
    return new Int32Array(raw.buffer, raw.byteOffset, n);
  }

  // bitmix64 parity across 1000 values (including negative & boundary ints)
  const bitmixIn = Array.from({ length: 1000 }, (_, i) => ((i * 2654435761) | 0) - 500);
  bitmixIn[0] = 0;
  bitmixIn[1] = -1;
  bitmixIn[2] = -2147483648;
  bitmixIn[3] = 2147483647;
  const bitmixGpu = runMapI32(bitmixWgsl, bitmixIn);
  for (let i = 0; i < bitmixIn.length; i++) {
    const cpu = KernelCasesPS.bitmix64(bitmixIn[i]) | 0;
    assert.equal(bitmixGpu[i], cpu, `bitmix64 mismatch at ${i} (in=${bitmixIn[i]}): gpu=${bitmixGpu[i]} cpu=${cpu}`);
  }
  console.log('  PASS bitmix64 (1000 items, 0 bit diffs) CPU === GPU Metal');

  // euclidSigned parity across negative, zero, INT_MIN, positive
  const euclidIn = [-2147483648, -100, -7, -6, -5, -1, 0, 1, 5, 6, 7, 100, 2147483647];
  const euclidGpu = runMapI32(euclidWgsl, euclidIn);
  for (let i = 0; i < euclidIn.length; i++) {
    const cpu = KernelCasesPS.euclidSigned(euclidIn[i]) | 0;
    assert.equal(euclidGpu[i], cpu, `euclidSigned mismatch at ${i} (in=${euclidIn[i]}): gpu=${euclidGpu[i]} cpu=${cpu}`);
  }
  console.log('  PASS euclidSigned (negative/zero/INT_MIN, 0 bit diffs) CPU === GPU Metal');

  // mandelbrotQ12 (32x32 = 1024 pixels, mapWithIndex)
  const mandelIn = new Array(1024).fill(0);
  const mandelGpu = runMapI32(mandelWgsl, mandelIn);
  for (let i = 0; i < 1024; i++) {
    const cpu = KernelCasesPS.mandelbrotQ12(i)(0) | 0;
    assert.equal(mandelGpu[i], cpu, `mandelbrotQ12 mismatch at ${i}: gpu=${mandelGpu[i]} cpu=${cpu}`);
  }
  console.log('  PASS mandelbrotQ12 (32x32 mapWithIndex, 0 bit diffs) CPU === GPU Metal');

  // isEven (Int -> Bool as u32) and boolToScore (Bool as u32 -> Int)
  const evenIn = [-10, -3, -2, -1, 0, 1, 2, 3, 42, 999];
  const evenGpu = runMapI32(isEvenWgsl, evenIn);
  for (let i = 0; i < evenIn.length; i++) {
    const cpu = KernelCasesPS.isEven(evenIn[i]) ? 1 : 0;
    assert.equal(evenGpu[i], cpu, `isEven mismatch at ${i}`);
  }
  const scoreGpu = runMapI32(boolScoreWgsl, Array.from(evenGpu));
  for (let i = 0; i < evenIn.length; i++) {
    const cpu = KernelCasesPS.boolToScore(evenGpu[i] !== 0) | 0;
    assert.equal(scoreGpu[i], cpu, `boolToScore mismatch at ${i}`);
  }
  console.log('  PASS isEven + boolToScore (Bool <-> u32 host storage, 0 diffs) CPU === GPU Metal');

  // Direct foldAdd + foldMax on non-multiple-of-256 length (N = 777 -> 4 workgroups)
  const foldN = 777;
  const foldIn = Array.from({ length: foldN }, (_, i) => ((i * 37) - 10000) | 0);
  const wgCount = Math.ceil(foldN / 256);
  const foldInPath = path.join(tmpDir, 'fold_in.bin');
  const foldZeroPath = path.join(tmpDir, 'fold_zero.bin');
  const foldOutPath = path.join(tmpDir, 'fold_out.bin');
  fs.writeFileSync(foldInPath, Buffer.from(new Int32Array(foldIn).buffer));
  fs.writeFileSync(foldZeroPath, Buffer.alloc(wgCount * 4));

  const readI32Out = (p, count) => {
    const b = fs.readFileSync(p);
    return new Int32Array(b.buffer, b.byteOffset, count);
  };
  runChecked(wgpuVerifyBin, ['run-multi', foldAddWgsl, String(wgCount), '-', `ro:${foldInPath}`, `rw:${foldZeroPath}:${foldOutPath}`]);
  const partialsAdd = readI32Out(foldOutPath, wgCount);
  let gpuSum = 0;
  for (const p of partialsAdd) gpuSum = (gpuSum + p) | 0;
  let cpuSum = 0;
  for (const v of foldIn) cpuSum = (cpuSum + v) | 0;
  assert.equal(gpuSum, cpuSum, `foldAdd mismatch: gpu=${gpuSum} cpu=${cpuSum}`);

  runChecked(wgpuVerifyBin, ['run-multi', foldMaxWgsl, String(wgCount), '-', `ro:${foldInPath}`, `rw:${foldZeroPath}:${foldOutPath}`]);
  const partialsMax = readI32Out(foldOutPath, wgCount);
  let gpuMax = -2147483648;
  for (const p of partialsMax) if (p > gpuMax) gpuMax = p;
  let cpuMax = -2147483648;
  for (const v of foldIn) if (v > cpuMax) cpuMax = v;
  assert.equal(gpuMax, cpuMax, `foldMax mismatch: gpu=${gpuMax} cpu=${cpuMax}`);

  // Fused map(bitmix64) >>> foldl(xor) on N = 777
  runChecked(wgpuVerifyBin, ['run-multi', fusedXorWgsl, String(wgCount), '-', `ro:${foldInPath}`, `rw:${foldZeroPath}:${foldOutPath}`]);
  const partialsXor = readI32Out(foldOutPath, wgCount);
  let gpuXor = 0;
  for (const p of partialsXor) gpuXor = (gpuXor ^ p) | 0;
  let cpuXor = 0;
  for (const v of foldIn) cpuXor = (cpuXor ^ KernelCasesPS.bitmix64(v)) | 0;
  assert.equal(gpuXor, cpuXor, `fusedMapFoldXor mismatch: gpu=${gpuXor} cpu=${cpuXor}`);

  console.log(`  PASS foldAdd (${gpuSum}), foldMax (${gpuMax}), fused bitmix64+xor (${gpuXor}) on N=777 (non-multiple of 256) CPU === GPU Metal`);

  // stepCell (Record + newtype Score + compact enum Mode + Boolean + uniform captures)
  const lookupLayout = (bundle, name) => {
    const res = DataMap.lookup(DataOrd.ordString)(name)(bundle.layouts);
    assert.ok(res instanceof DataMaybe.Just, `Missing layout ${name} in layoutBundle`);
    return res.value0;
  };
  const paramsLay = lookupLayout(artCell.layoutBundle, 'KernelParams');
  const itemLay = lookupLayout(artCell.layoutBundle, 'KernelItem');
  assert.equal(paramsLay.stride, 16, 'KernelParams stride should be 16B');
  assert.equal(itemLay.stride, 12, 'KernelItem stride should be 12B');

  const modes = [
    ['ModeAdd', KernelCasesPS.ModeAdd.value, 0, false],
    ['ModeXor', KernelCasesPS.ModeXor.value, 1, true],
    ['ModeClamp', KernelCasesPS.ModeClamp.value, 2, false],
  ];
  for (const [mLabel, psMode, tagMode, invert] of modes) {
    const pBuf = Buffer.alloc(paramsLay.stride);
    const pView = new DataView(pBuf.buffer);
    pView.setInt32(0, 3, true);
    pView.setInt32(4, 17, true);
    pView.setUint32(8, tagMode, true);
    pView.setUint32(12, invert ? 1 : 0, true);
    const pPath = path.join(tmpDir, 'cell_params.bin');
    fs.writeFileSync(pPath, pBuf);

    const cells = Array.from({ length: 64 }, (_, i) => ({
      val: ((i - 32) * 5) | 0,
      score: (i * 11) | 0,
      active: i % 2 === 0,
    }));
    const inBuf = Buffer.alloc(cells.length * itemLay.stride);
    const inView = new DataView(inBuf.buffer);
    for (let i = 0; i < cells.length; i++) {
      const off = i * itemLay.stride;
      inView.setInt32(off + 0, cells[i].val, true);
      inView.setInt32(off + 4, cells[i].score, true);
      inView.setUint32(off + 8, cells[i].active ? 1 : 0, true);
    }
    const inPath = path.join(tmpDir, 'cell_in.bin');
    const zeroPath = path.join(tmpDir, 'cell_zero.bin');
    const outPath = path.join(tmpDir, 'cell_out.bin');
    fs.writeFileSync(inPath, inBuf);
    fs.writeFileSync(zeroPath, Buffer.alloc(inBuf.length));
    runChecked(wgpuVerifyBin, ['run-multi', stepCellWgsl, '1', pPath, `ro:${inPath}`, `rw:${zeroPath}:${outPath}`]);

    const outRaw = fs.readFileSync(outPath);
    const outView = new DataView(outRaw.buffer, outRaw.byteOffset, outRaw.byteLength);
    const psParams = { factor: 3, bias: 17, mode: psMode, invert };
    for (let i = 0; i < cells.length; i++) {
      const off = i * itemLay.stride;
      const gVal = outView.getInt32(off + 0, true);
      const gScore = outView.getInt32(off + 4, true);
      const gActive = outView.getUint32(off + 8, true) !== 0;
      const cpu = KernelCasesPS.stepCell(psParams)(cells[i]);
      assert.equal(gVal, cpu.val | 0, `stepCell [${mLabel}] val mismatch at ${i}`);
      assert.equal(gScore, cpu.score | 0, `stepCell [${mLabel}] score mismatch at ${i}`);
      assert.equal(gActive, cpu.active, `stepCell [${mLabel}] active mismatch at ${i}`);
    }
  }
  console.log('  PASS stepCell (Record + newtype + compactEnum + Bool + uniform, 3 modes x 64 items) CPU === GPU Metal');

  // evalOp (Sum ADT with payloads: AddI | MulI | ZeroI)
  const opLay = lookupLayout(artEvalOp.layoutBundle, 'IntOp');
  assert.equal(opLay.stride, 20, 'IntOp stride should be 20B');
  const opItems = [
    { tag: 0, a: 10, b: -3, ps: new KernelCasesPS.AddI(10, -3) },
    { tag: 1, a: 12345, b: -6789, ps: new KernelCasesPS.MulI(12345, -6789) },
    { tag: 2, a: 0, b: 0, ps: KernelCasesPS.ZeroI.value },
    { tag: 1, a: 0x1234567, b: 0x7654321, ps: new KernelCasesPS.MulI(0x1234567, 0x7654321) },
  ];
  const opIn = Buffer.alloc(opItems.length * opLay.stride);
  const opView = new DataView(opIn.buffer);
  for (let i = 0; i < opItems.length; i++) {
    const off = i * opLay.stride;
    opView.setUint32(off + 0, opItems[i].tag, true);
    if (opItems[i].tag === 0) {
      opView.setInt32(off + 4, opItems[i].a, true);
      opView.setInt32(off + 8, opItems[i].b, true);
    } else if (opItems[i].tag === 1) {
      opView.setInt32(off + 12, opItems[i].a, true);
      opView.setInt32(off + 16, opItems[i].b, true);
    }
  }
  const opInPath = path.join(tmpDir, 'op_in.bin');
  const opZeroPath = path.join(tmpDir, 'op_zero.bin');
  const opOutPath = path.join(tmpDir, 'op_out.bin');
  fs.writeFileSync(opInPath, opIn);
  fs.writeFileSync(opZeroPath, Buffer.alloc(opItems.length * 4));
  runChecked(wgpuVerifyBin, ['run-multi', evalOpWgsl, '1', '-', `ro:${opInPath}`, `rw:${opZeroPath}:${opOutPath}`]);
  const opOut = new Int32Array(fs.readFileSync(opOutPath).buffer, fs.readFileSync(opOutPath).byteOffset, opItems.length);
  for (let i = 0; i < opItems.length; i++) {
    const cpu = KernelCasesPS.evalOp(opItems[i].ps) | 0;
    assert.equal(opOut[i], cpu, `evalOp mismatch at ${i}: gpu=${opOut[i]} cpu=${cpu}`);
  }
  console.log('  PASS evalOp (Sum ADT AddI/MulI/ZeroI with 32-bit imul wrapping, 0 bit diffs) CPU === GPU Metal');

  // Record range fold: non-alphabetical 4-field flat Int record with mixed ops (add, xor, min, max)
  expectLeftCtor(
    Kernel.tryCompileRecordRangeFoldKernel(optsDefault)({
      mainModule: 'KernelCases',
      fieldOps: [{ psName: 'x', assocOp: Kernel.FoldAddI32.value }, { psName: 'y', assocOp: Kernel.FoldAddI32.value }],
      mapFn: qKernel('mixedFloatRec'),
      hasParams: false,
    })(rawTypes)(newtypes)(backendMods),
    Kernel.UnsupportedSignature,
    'mixedFloatRec (record range fold with Number field)',
  );
  expectLeftCtor(
    Kernel.tryCompileRecordRangeFoldKernel(optsDefault)({
      mainModule: 'KernelCases',
      fieldOps: [],
      mapFn: qKernel('statsRangeItem'),
      hasParams: false,
    })(rawTypes)(newtypes)(backendMods),
    Kernel.UnsupportedSignature,
    'statsRangeItem (empty fieldOps)',
  );

  const recFoldOps = [
    { psName: 'z', assocOp: Kernel.FoldAddI32.value },
    { psName: 'a', assocOp: Kernel.FoldBitXorI32.value },
    { psName: 'm', assocOp: Kernel.FoldMinI32.value },
    { psName: 'b', assocOp: Kernel.FoldMaxI32.value },
  ];
  const artRecFold = expectRight(
    Kernel.tryCompileRecordRangeFoldKernel(optsDefault)({
      mainModule: 'KernelCases',
      fieldOps: recFoldOps,
      mapFn: qKernel('statsRangeItem'),
      hasParams: false,
    })(rawTypes)(newtypes)(backendMods),
    'statsRangeItem record range fold',
  );
  const recFoldWgsl = writeAndValidate('stats_range_fold', artRecFold);
  const artRecFoldParam = expectRight(
    Kernel.tryCompileRecordRangeFoldKernel(optsDefault)({
      mainModule: 'KernelCases',
      fieldOps: recFoldOps,
      mapFn: qKernel('statsRangeItemWithParam'),
      hasParams: true,
    })(rawTypes)(newtypes)(backendMods),
    'statsRangeItemWithParam record range fold',
  );
  writeAndValidate('stats_range_fold_param', artRecFoldParam);

  for (const [label, lo, step, len] of [['forward N=777', -100, 1, 777], ['reverse N=513', 700, -1, 513]]) {
    const wgN = Math.ceil(len / 256);
    const rangeBuf = Buffer.alloc(16);
    const rv = new DataView(rangeBuf.buffer);
    rv.setInt32(0, lo, true);
    rv.setInt32(4, step, true);
    rv.setInt32(8, len, true);
    rv.setInt32(12, 0, true);
    const rPath = path.join(tmpDir, 'rec_range.bin');
    const rzPath = path.join(tmpDir, 'rec_zero.bin');
    const roPath = path.join(tmpDir, 'rec_out.bin');
    fs.writeFileSync(rPath, rangeBuf);
    fs.writeFileSync(rzPath, Buffer.alloc(wgN * 4 * 4));
    runChecked(wgpuVerifyBin, ['run-multi', recFoldWgsl, String(wgN), rPath, `rw:${rzPath}:${roPath}`]);
    const outW = readI32Out(roPath, wgN * 4);
    let gz = 0, ga = 0, gm = 2147483647, gb = -2147483648;
    for (let g = 0; g < wgN; g++) {
      gz = (gz + outW[g * 4 + 0]) | 0;
      ga = (ga ^ outW[g * 4 + 1]) | 0;
      if (outW[g * 4 + 2] < gm) gm = outW[g * 4 + 2];
      if (outW[g * 4 + 3] > gb) gb = outW[g * 4 + 3];
    }
    let cz = 0, ca = 0, cm = 2147483647, cb = -2147483648;
    for (let i = 0; i < len; i++) {
      const s = KernelCasesPS.statsRangeItem((lo + i * step) | 0);
      cz = (cz + s.z) | 0;
      ca = (ca ^ s.a) | 0;
      if (s.m < cm) cm = s.m;
      if (s.b > cb) cb = s.b;
    }
    assert.equal(gz, cz, `recFold [${label}] z(add) mismatch: gpu=${gz} cpu=${cz}`);
    assert.equal(ga, ca, `recFold [${label}] a(xor) mismatch: gpu=${ga} cpu=${ca}`);
    assert.equal(gm, cm, `recFold [${label}] m(min) mismatch: gpu=${gm} cpu=${cm}`);
    assert.equal(gb, cb, `recFold [${label}] b(max) mismatch: gpu=${gb} cpu=${cb}`);
  }
  console.log('  PASS statsRangeItem record range fold (4 mixed ops add/xor/min/max, forward+reverse, 0 bit diffs) CPU === GPU Metal');

  // =========================================================================
  // Phase 6: Zero-upload range map + read-only Array Int captures (0..4)
  // =========================================================================
  console.log('=== [Kernel API] Testing Phase 6 range map & read-only Array Int captures ===');
  expectLeftCtor(
    Kernel.tryCompileRangeMapKernel(optsDefault)({
      mainModule: 'KernelCases',
      targetFn: qKernel('badNumArrCap'),
      withIndex: false,
      hasParams: false,
      arrayCapCount: 1,
    })(rawTypes)(newtypes)(backendMods),
    Kernel.UsesUnsupportedType,
    'badNumArrCap (captured Array Number)',
  );
  expectLeftCtor(
    Kernel.tryCompileRangeMapKernel(optsDefault)({
      mainModule: 'KernelCases',
      targetFn: qKernel('badStrArrCap'),
      withIndex: false,
      hasParams: false,
      arrayCapCount: 1,
    })(rawTypes)(newtypes)(backendMods),
    Kernel.UsesUnsupportedType,
    'badStrArrCap (captured Array String)',
  );
  expectLeftCtor(
    Kernel.tryCompileRangeMapKernel(optsDefault)({
      mainModule: 'KernelCases',
      targetFn: qKernel('tooManyArrCaps'),
      withIndex: false,
      hasParams: false,
      arrayCapCount: 5,
    })(rawTypes)(newtypes)(backendMods),
    Kernel.UnsupportedSignature,
    'tooManyArrCaps (arrayCapCount=5 > 4)',
  );

  const writeI32File = (name, arr) => {
    const p = path.join(tmpDir, name);
    fs.writeFileSync(p, Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength));
    return p;
  };
  const readI32File = (p, count) => {
    const b = fs.readFileSync(p);
    return new Int32Array(b.buffer, b.byteOffset, count);
  };
  const writeVec4I32 = (name, a, b, c, d) => writeI32File(name, new Int32Array([a, b, c, d]));

  // 1) Zero-upload range map (ascending, descending, 1-element, withIndex + uniform param)
  const artRangeIdx = expectRight(
    Kernel.tryCompileRangeMapKernel(optsDefault)({
      mainModule: 'KernelCases',
      targetFn: qKernel('rangeWithIdx'),
      withIndex: true,
      hasParams: true,
      arrayCapCount: 0,
    })(rawTypes)(newtypes)(backendMods),
    'rangeWithIdx range map',
  );
  const rangeIdxWgsl = writeAndValidate('range_with_idx', artRangeIdx);
  for (const [label, lo, step, len, salt] of [
    ['asc N=300', -50, 1, 300, 1337],
    ['desc N=260', 400, -1, 260, -77],
    ['single N=1', 42, 1, 1, 99],
  ]) {
    const rPath = writeVec4I32('p6_range.bin', lo, step, len, 0);
    const pPath = writeI32File('p6_salt.bin', new Int32Array([salt]));
    const zPath = writeI32File('p6_zero.bin', new Int32Array(len));
    const oPath = path.join(tmpDir, 'p6_out.bin');
    runChecked(wgpuVerifyBin, ['run-multi', rangeIdxWgsl, String(Math.ceil(len / 256)), rPath, `u:${pPath}`, `rw:${zPath}:${oPath}`]);
    const out = readI32File(oPath, len);
    for (let i = 0; i < len; i++) {
      const cpu = KernelCasesPS.rangeWithIdx(salt)(i)((lo + i * step) | 0) | 0;
      assert.equal(out[i], cpu, `rangeWithIdx [${label}] mismatch at ${i}: gpu=${out[i]} cpu=${cpu}`);
    }
  }
  console.log('  PASS rangeWithIdx zero-upload range map (asc/desc/1-elem + withIndex + param, 0 bit diffs) CPU === GPU Metal');

  // 2) 1D stencil via range map + captured Array Int (tests OOB negative -1 and >= len + Array.length)
  const artStencil1D = expectRight(
    Kernel.tryCompileRangeMapKernel(optsDefault)({
      mainModule: 'KernelCases',
      targetFn: qKernel('stencil1D'),
      withIndex: false,
      hasParams: false,
      arrayCapCount: 1,
    })(rawTypes)(newtypes)(backendMods),
    'stencil1D range map',
  );
  const stencil1DWgsl = writeAndValidate('stencil_1d', artStencil1D);
  {
    const src = Int32Array.from({ length: 129 }, (_, i) => ((i * 37 - 1000) | 0));
    const srcArr = Array.from(src);
    const rPath = writeVec4I32('p6_s1_range.bin', 0, 1, src.length, 0);
    const lPath = writeVec4I32('p6_s1_lens.bin', src.length, 0, 0, 0);
    const cPath = writeI32File('p6_s1_cap0.bin', src);
    const zPath = writeI32File('p6_s1_zero.bin', new Int32Array(src.length));
    const oPath = path.join(tmpDir, 'p6_s1_out.bin');
    runChecked(wgpuVerifyBin, ['run-multi', stencil1DWgsl, '1', rPath, `u:${lPath}`, `ro:${cPath}`, `rw:${zPath}:${oPath}`]);
    const out = readI32File(oPath, src.length);
    for (let i = 0; i < src.length; i++) {
      const cpu = KernelCasesPS.stencil1D(srcArr)(i) | 0;
      assert.equal(out[i], cpu, `stencil1D mismatch at ${i}: gpu=${out[i]} cpu=${cpu}`);
    }
  }
  console.log('  PASS stencil1D (OOB -1 & >=len + Array.length, N=129, 0 bit diffs) CPU === GPU Metal');

  // 3) 2D stencil via range map + uniform width + captured Array Int
  const artStencil2D = expectRight(
    Kernel.tryCompileRangeMapKernel(optsDefault)({
      mainModule: 'KernelCases',
      targetFn: qKernel('stencil2D'),
      withIndex: false,
      hasParams: true,
      arrayCapCount: 1,
    })(rawTypes)(newtypes)(backendMods),
    'stencil2D range map',
  );
  const stencil2DWgsl = writeAndValidate('stencil_2d', artStencil2D);
  {
    const w = 17, h = 15, n = w * h;
    const grid = Int32Array.from({ length: n }, (_, i) => (((i * 19 + 7) % 97) - 48) | 0);
    const gridArr = Array.from(grid);
    const rPath = writeVec4I32('p6_s2_range.bin', 0, 1, n, 0);
    const pPath = writeI32File('p6_s2_w.bin', new Int32Array([w]));
    const lPath = writeVec4I32('p6_s2_lens.bin', n, 0, 0, 0);
    const cPath = writeI32File('p6_s2_cap0.bin', grid);
    const zPath = writeI32File('p6_s2_zero.bin', new Int32Array(n));
    const oPath = path.join(tmpDir, 'p6_s2_out.bin');
    runChecked(wgpuVerifyBin, ['run-multi', stencil2DWgsl, '1', rPath, `u:${pPath}`, `u:${lPath}`, `ro:${cPath}`, `rw:${zPath}:${oPath}`]);
    const out = readI32File(oPath, n);
    for (let i = 0; i < n; i++) {
      const cpu = KernelCasesPS.stencil2D(w)(gridArr)(i) | 0;
      assert.equal(out[i], cpu, `stencil2D mismatch at ${i}: gpu=${out[i]} cpu=${cpu}`);
    }
  }
  console.log('  PASS stencil2D (17x15 grid + uniform w + OOB edges, 0 bit diffs) CPU === GPU Metal');

  // 4) LUT lookup via tryCompileMapWithCapsKernel (including EMPTY LUT len == 0 with dummy 4B buffer!)
  const artLut = expectRight(
    Kernel.tryCompileMapWithCapsKernel(optsDefault)({
      mainModule: 'KernelCases',
      targetFn: qKernel('lutLookup'),
      withIndex: false,
      hasParams: false,
      arrayCapCount: 1,
    })(rawTypes)(newtypes)(backendMods),
    'lutLookup map with cap',
  );
  const lutWgsl = writeAndValidate('lut_lookup', artLut);
  {
    const xs = new Int32Array([-5, -1, 0, 1, 2, 3, 4, 5, 100]);
    for (const [label, lutArr] of [['non-empty LUT', [10, 20, 30, 40]], ['empty LUT len=0', []]]) {
      const lPath = writeVec4I32('p6_lut_lens.bin', lutArr.length, 0, 0, 0);
      const inPath = writeI32File('p6_lut_in.bin', xs);
      // Dummy 4-byte buffer when lutArr is empty; u_cap_lens.x = 0 enforces OOB!
      const capPath = writeI32File('p6_lut_cap.bin', new Int32Array(lutArr.length > 0 ? lutArr : [99999]));
      const zPath = writeI32File('p6_lut_zero.bin', new Int32Array(xs.length));
      const oPath = path.join(tmpDir, 'p6_lut_out.bin');
      runChecked(wgpuVerifyBin, ['run-multi', lutWgsl, '1', lPath, `ro:${inPath}`, `ro:${capPath}`, `rw:${zPath}:${oPath}`]);
      const out = readI32File(oPath, xs.length);
      for (let i = 0; i < xs.length; i++) {
        const cpu = KernelCasesPS.lutLookup(lutArr)(xs[i]) | 0;
        assert.equal(out[i], cpu, `lutLookup [${label}] mismatch at ${i}: gpu=${out[i]} cpu=${cpu}`);
      }
    }
  }
  console.log('  PASS lutLookup (valid + negative + >=len + empty LUT len=0 dummy buffer, 0 bit diffs) CPU === GPU Metal');

  // 5) Small integer MatMul (2 captured Array Int buffers + uniform N + local tail loop + aliasing A===B!)
  const artMatMul = expectRight(
    Kernel.tryCompileRangeMapKernel(optsDefault)({
      mainModule: 'KernelCases',
      targetFn: qKernel('matMulCell'),
      withIndex: false,
      hasParams: true,
      arrayCapCount: 2,
    })(rawTypes)(newtypes)(backendMods),
    'matMulCell range map (2 caps)',
  );
  const matMulWgsl = writeAndValidate('matmul_i32', artMatMul);
  {
    const n = 16, total = n * n;
    const matA = Int32Array.from({ length: total }, (_, i) => ((i * 7 - 50) | 0));
    const matB = Int32Array.from({ length: total }, (_, i) => ((i * 13 + 9) | 0));
    for (const [label, a, b] of [['A * B', matA, matB], ['A * A (aliased cap_0 == cap_1)', matA, matA]]) {
      const rPath = writeVec4I32('p6_mm_range.bin', 0, 1, total, 0);
      const pPath = writeI32File('p6_mm_n.bin', new Int32Array([n]));
      const lPath = writeVec4I32('p6_mm_lens.bin', total, total, 0, 0);
      const aPath = writeI32File('p6_mm_a.bin', a);
      const bPath = writeI32File('p6_mm_b.bin', b);
      const zPath = writeI32File('p6_mm_zero.bin', new Int32Array(total));
      const oPath = path.join(tmpDir, 'p6_mm_out.bin');
      runChecked(wgpuVerifyBin, ['run-multi', matMulWgsl, '1', rPath, `u:${pPath}`, `u:${lPath}`, `ro:${aPath}`, `ro:${bPath}`, `rw:${zPath}:${oPath}`]);
      const out = readI32File(oPath, total);
      const aArr = Array.from(a), bArr = Array.from(b);
      for (let i = 0; i < total; i++) {
        const cpu = KernelCasesPS.matMulCell(n)(aArr)(bArr)(i) | 0;
        assert.equal(out[i], cpu, `matMul [${label}] mismatch at ${i}: gpu=${out[i]} cpu=${cpu}`);
      }
    }
  }
  console.log('  PASS matMulCell (16x16 integer MatMul + 2 caps + aliasing, 0 bit diffs) CPU === GPU Metal');

  // 6) Tree level audit via mapWithIndex + read-only Array Int capture (including buf_in === cap_0 aliasing)
  const artTree = expectRight(
    Kernel.tryCompileMapWithCapsKernel(optsDefault)({
      mainModule: 'KernelCases',
      targetFn: qKernel('treeAuditElem'),
      withIndex: true,
      hasParams: false,
      arrayCapCount: 1,
    })(rawTypes)(newtypes)(backendMods),
    'treeAuditElem mapWithIndex with cap',
  );
  const treeWgsl = writeAndValidate('tree_audit_elem', artTree);
  {
    const prev = Int32Array.from({ length: 256 }, (_, i) => ((i * 2654435761) | 0));
    const stored = Int32Array.from({ length: 128 }, (_, i) => ((i * 1013904223 + 17) | 0));
    for (const [label, sBuf, pBuf] of [['prev + stored', stored, prev], ['aliased buf_in === cap_0', prev, prev]]) {
      const lPath = writeVec4I32('p6_tr_lens.bin', pBuf.length, 0, 0, 0);
      const inPath = writeI32File('p6_tr_in.bin', sBuf);
      const capPath = writeI32File('p6_tr_cap.bin', pBuf);
      const zPath = writeI32File('p6_tr_zero.bin', new Int32Array(sBuf.length));
      const oPath = path.join(tmpDir, 'p6_tr_out.bin');
      runChecked(wgpuVerifyBin, ['run-multi', treeWgsl, '1', lPath, `ro:${inPath}`, `ro:${capPath}`, `rw:${zPath}:${oPath}`]);
      const out = readI32File(oPath, sBuf.length);
      const pArr = Array.from(pBuf);
      for (let i = 0; i < sBuf.length; i++) {
        const cpu = KernelCasesPS.treeAuditElem(pArr)(i)(sBuf[i]) | 0;
        assert.equal(out[i], cpu, `treeAuditElem [${label}] mismatch at ${i}: gpu=${out[i]} cpu=${cpu}`);
      }
    }
  }
  console.log('  PASS treeAuditElem (mapWithIndex + read-only capture + buf_in===cap_0 aliasing, 0 bit diffs) CPU === GPU Metal');

  // 7) Constant-bounded LetRec unrolling + constant LUT fold + simultaneous multi-var swap
  const artUnroll = expectRight(
    Kernel.tryCompileMapKernel(optsDefault)({
      mainModule: 'KernelCases',
      targetFn: qKernel('unrollLutSwap'),
      withIndex: false,
      hasParams: false,
    })(rawTypes)(newtypes)(backendMods),
    'unrollLutSwap',
  );
  const unrollWgsl = writeAndValidate('unroll_lut_swap', artUnroll);
  assert.equal(artUnroll.wgsl.includes('loop {'), false, 'unrollLutSwap 8-trip loop must be unrolled with zero WGSL loop');
  assert.equal(artUnroll.wgsl.split('@compute')[0].includes('if ('), false, 'unrollLutSwap constant LUT branches must fold completely');
  {
    const xs = Array.from({ length: 512 }, (_, i) => ((i * 2654435761 - 1234567) | 0));
    const out = runMapI32(unrollWgsl, xs);
    for (let i = 0; i < xs.length; i++) {
      const cpu = KernelCasesPS.unrollLutSwap(xs[i]) | 0;
      assert.equal(out[i], cpu, `unrollLutSwap mismatch at ${i}: gpu=${out[i]} cpu=${cpu}`);
    }
  }
  console.log('  PASS unrollLutSwap (8-trip unrolled LetRec + const LUT fold + multi-var swap, 0 bit diffs) CPU === GPU Metal');

  // =========================================================================
  // Phase 9.1: zipWith & fused foldl (zipWith f a b)
  // =========================================================================
  console.log('=== [Kernel API] Testing Phase 9.1 zipWith & zipFold kernels ===');
  expectLeftCtor(
    Kernel.tryCompileZipWithKernel(optsDefault)({
      mainModule: 'KernelCases',
      targetFn: qKernel('zipFloatReject'),
      hasParams: false,
    })(rawTypes)(newtypes)(backendMods),
    Kernel.UsesFloat64Number,
    'zipFloatReject (Number -> Number -> Number)',
  );

  const artZipMix = expectRight(
    Kernel.tryCompileZipWithKernel(optsDefault)({
      mainModule: 'KernelCases',
      targetFn: qKernel('zipMix'),
      hasParams: false,
    })(rawTypes)(newtypes)(backendMods),
    'zipMix',
  );
  const zipMixWgsl = writeAndValidate('zip_mix', artZipMix);
  {
    const a = Int32Array.from({ length: 300 }, (_, i) => ((i * 2654435761 - 12345) | 0));
    const b = Int32Array.from({ length: 211 }, (_, i) => ((i * 1013904223 + 77) | 0));
    for (const [label, va, vb] of [['unequal len 300 vs 211', a, b], ['aliased a === a', a, a]]) {
      const n = Math.min(va.length, vb.length);
      const aPath = writeI32File('p9_zm_a.bin', va);
      const bPath = writeI32File('p9_zm_b.bin', vb);
      const zPath = writeI32File('p9_zm_z.bin', new Int32Array(n));
      const oPath = path.join(tmpDir, 'p9_zm_o.bin');
      runChecked(wgpuVerifyBin, ['run-multi', zipMixWgsl, String(Math.ceil(n / 256)), '-', `ro:${aPath}`, `ro:${bPath}`, `rw:${zPath}:${oPath}`]);
      const out = readI32File(oPath, n);
      for (let i = 0; i < n; i++) {
        const cpu = KernelCasesPS.zipMix(va[i])(vb[i]) | 0;
        assert.equal(out[i], cpu, `zipMix [${label}] mismatch at ${i}: gpu=${out[i]} cpu=${cpu}`);
      }
    }
  }
  console.log('  PASS zipMix (unequal lengths + aliasing a===a, 0 bit diffs) CPU === GPU Metal');

  const artZipParam = expectRight(
    Kernel.tryCompileZipWithKernel(optsDefault)({
      mainModule: 'KernelCases',
      targetFn: qKernel('zipWithParam'),
      hasParams: true,
    })(rawTypes)(newtypes)(backendMods),
    'zipWithParam',
  );
  const zipParamWgsl = writeAndValidate('zip_with_param', artZipParam);
  {
    const a = Int32Array.from({ length: 263 }, (_, i) => ((i * 31 - 500) | 0));
    const b = Int32Array.from({ length: 263 }, (_, i) => ((i * 17 + 19) | 0));
    const k = -13;
    const pPath = writeI32File('p9_zp_p.bin', new Int32Array([k]));
    const aPath = writeI32File('p9_zp_a.bin', a);
    const bPath = writeI32File('p9_zp_b.bin', b);
    const zPath = writeI32File('p9_zp_z.bin', new Int32Array(a.length));
    const oPath = path.join(tmpDir, 'p9_zp_o.bin');
    runChecked(wgpuVerifyBin, ['run-multi', zipParamWgsl, String(Math.ceil(a.length / 256)), pPath, `ro:${aPath}`, `ro:${bPath}`, `rw:${zPath}:${oPath}`]);
    const out = readI32File(oPath, a.length);
    for (let i = 0; i < a.length; i++) {
      const cpu = KernelCasesPS.zipWithParam(k)(a[i])(b[i]) | 0;
      assert.equal(out[i], cpu, `zipWithParam mismatch at ${i}: gpu=${out[i]} cpu=${cpu}`);
    }
  }
  console.log('  PASS zipWithParam (uniform param, 0 bit diffs) CPU === GPU Metal');

  const artZipLt = expectRight(
    Kernel.tryCompileZipWithKernel(optsDefault)({
      mainModule: 'KernelCases',
      targetFn: qKernel('zipLt'),
      hasParams: false,
    })(rawTypes)(newtypes)(backendMods),
    'zipLt',
  );
  const zipLtWgsl = writeAndValidate('zip_lt', artZipLt);
  {
    const a = Int32Array.from({ length: 129 }, (_, i) => ((i * 7 - 400) | 0));
    const b = Int32Array.from({ length: 129 }, (_, i) => ((i * 11 - 600) | 0));
    const aPath = writeI32File('p9_zl_a.bin', a);
    const bPath = writeI32File('p9_zl_b.bin', b);
    const zPath = writeI32File('p9_zl_z.bin', new Int32Array(a.length));
    const oPath = path.join(tmpDir, 'p9_zl_o.bin');
    runChecked(wgpuVerifyBin, ['run-multi', zipLtWgsl, String(Math.ceil(a.length / 256)), '-', `ro:${aPath}`, `ro:${bPath}`, `rw:${zPath}:${oPath}`]);
    const out = readI32File(oPath, a.length);
    for (let i = 0; i < a.length; i++) {
      const cpu = KernelCasesPS.zipLt(a[i])(b[i]) ? 1 : 0;
      assert.equal(out[i], cpu, `zipLt mismatch at ${i}: gpu=${out[i]} cpu=${cpu}`);
    }
  }
  console.log('  PASS zipLt (Boolean output as u32 0/1, 0 bit diffs) CPU === GPU Metal');

  const artZipFold = expectRight(
    Kernel.tryCompileZipFoldKernel(optsDefault)({
      mainModule: 'KernelCases',
      assocOp: Kernel.FoldAddI32.value,
      mapFn: qKernel('zipWithParam'),
      hasParams: true,
    })(rawTypes)(newtypes)(backendMods),
    'zipWithParam zipFold',
  );
  const zipFoldWgsl = writeAndValidate('zip_fold_param', artZipFold);
  {
    const a = Int32Array.from({ length: 777 }, (_, i) => ((i * 19 - 300) | 0));
    const b = Int32Array.from({ length: 615 }, (_, i) => ((i * 23 + 11) | 0));
    const n = Math.min(a.length, b.length);
    const wgN = Math.ceil(n / 256);
    const k = 7;
    const pPath = writeI32File('p9_zf_p.bin', new Int32Array([k]));
    const aPath = writeI32File('p9_zf_a.bin', a);
    const bPath = writeI32File('p9_zf_b.bin', b);
    const zPath = writeI32File('p9_zf_z.bin', new Int32Array(wgN));
    const oPath = path.join(tmpDir, 'p9_zf_o.bin');
    runChecked(wgpuVerifyBin, ['run-multi', zipFoldWgsl, String(wgN), pPath, `ro:${aPath}`, `ro:${bPath}`, `rw:${zPath}:${oPath}`]);
    const partials = readI32File(oPath, wgN);
    let gpuAcc = 0;
    for (let g = 0; g < wgN; g++) gpuAcc = (gpuAcc + partials[g]) | 0;
    let cpuAcc = 0;
    for (let i = 0; i < n; i++) cpuAcc = (cpuAcc + (KernelCasesPS.zipWithParam(k)(a[i])(b[i]) | 0)) | 0;
    assert.equal(gpuAcc, cpuAcc, `zipFold mismatch: gpu=${gpuAcc} cpu=${cpuAcc}`);
  }
  console.log('  PASS zipFold (fused foldl (+) (zipWith) unequal len 777 vs 615 + uniform param, 0 bit diffs) CPU === GPU Metal');

  // =========================================================================
  // Phase 9.2: 2-pass order-preserving stream compaction (filter & mapMaybe)
  // =========================================================================
  console.log('=== [Kernel API] Testing Phase 9.2 filter & mapMaybe compaction kernels ===');
  const scatterWgslPath = path.join(tmpDir, 'compact_scatter.wgsl');
  fs.writeFileSync(scatterWgslPath, `@group(0) @binding(0) var<storage, read> buf_src: array<i32>;
@group(0) @binding(1) var<storage, read> buf_meta: array<u32>;
@group(0) @binding(2) var<storage, read> buf_block_offsets: array<u32>;
@group(0) @binding(3) var<storage, read_write> buf_out: array<i32>;

@compute @workgroup_size(256)
fn main(@builtin(global_invocation_id) gid: vec3<u32>, @builtin(workgroup_id) wid: vec3<u32>) {
  let i: u32 = gid.x;
  if (i >= arrayLength(&buf_meta)) { return; }
  let m: u32 = buf_meta[i];
  if ((m & 1u) != 0u) {
    let dst: u32 = buf_block_offsets[wid.x] + (m >> 1u);
    buf_out[dst] = buf_src[i];
  }
}
`, 'utf8');
  runChecked(wgpuVerifyBin, ['validate', scatterWgslPath]);

  const artFilter = expectRight(
    Kernel.tryCompileFilterKernel(optsDefault)({
      mainModule: 'KernelCases',
      predFn: qKernel('filterPredParam'),
      hasParams: true,
    })(rawTypes)(newtypes)(backendMods),
    'filterPredParam',
  );
  const filterWgsl = writeAndValidate('filter_pred_param', artFilter);

  for (const [label, xs, thresh] of [
    ['0% kept (N=300)', Int32Array.from({ length: 300 }, (_, i) => i), 2147483647],
    ['100% kept (N=300)', Int32Array.from({ length: 300 }, (_, i) => i), -2147483648],
    ['1-elem kept', new Int32Array([42]), -2147483648],
    ['1-elem dropped', new Int32Array([42]), 2147483647],
    ['mixed N=777 (non-multiple of 256)', Int32Array.from({ length: 777 }, (_, i) => ((i * 37 - 500) | 0)), 0],
  ]) {
    const n = xs.length;
    const wgN = Math.ceil(n / 256);
    const pPath = writeI32File('p92_f_p.bin', new Int32Array([thresh]));
    const inPath = writeI32File('p92_f_in.bin', xs);
    const mzPath = writeI32File('p92_f_mz.bin', new Int32Array(n));
    const moPath = path.join(tmpDir, 'p92_f_mo.bin');
    const bzPath = writeI32File('p92_f_bz.bin', new Int32Array(wgN));
    const boPath = path.join(tmpDir, 'p92_f_bo.bin');
    runChecked(wgpuVerifyBin, ['run-multi', filterWgsl, String(wgN), pPath, `ro:${inPath}`, `rw:${mzPath}:${moPath}`, `rw:${bzPath}:${boPath}`]);
    const blockSums = new Uint32Array(fs.readFileSync(boPath).buffer, fs.readFileSync(boPath).byteOffset, wgN);
    const blockOffsets = new Uint32Array(wgN);
    let total = 0;
    for (let g = 0; g < wgN; g++) {
      blockOffsets[g] = total;
      total += blockSums[g];
    }
    const cpuKept = Array.from(xs).filter(x => KernelCasesPS.filterPredParam(thresh)(x));
    assert.equal(total, cpuKept.length, `filter [${label}] count mismatch: gpu=${total} cpu=${cpuKept.length}`);
    if (total > 0) {
      const offPath = writeI32File('p92_f_off.bin', new Int32Array(blockOffsets.buffer));
      const ozPath = writeI32File('p92_f_oz.bin', new Int32Array(total));
      const ooPath = path.join(tmpDir, 'p92_f_oo.bin');
      runChecked(wgpuVerifyBin, ['run-multi', scatterWgslPath, String(wgN), '-', `ro:${inPath}`, `ro:${moPath}`, `ro:${offPath}`, `rw:${ozPath}:${ooPath}`]);
      const gpuOut = readI32File(ooPath, total);
      for (let i = 0; i < total; i++) {
        assert.equal(gpuOut[i], cpuKept[i], `filter [${label}] mismatch at ${i}: gpu=${gpuOut[i]} cpu=${cpuKept[i]}`);
      }
    }
  }
  console.log('  PASS filterPredParam (0%, 100%, 1-elem, N=777 strict order parity, 0 bit diffs) CPU === GPU Metal');

  const artMapMaybe = expectRight(
    Kernel.tryCompileMapMaybeKernel(optsDefault)({
      mainModule: 'KernelCases',
      mapFn: qKernel('mapMaybeParam'),
      hasParams: true,
    })(rawTypes)(newtypes)(backendMods),
    'mapMaybeParam',
  );
  const mapMaybeWgsl = writeAndValidate('map_maybe_param', artMapMaybe);
  for (const [label, xs, thresh] of [
    ['0% kept', Int32Array.from({ length: 260 }, (_, i) => i), 2147483647],
    ['100% kept', Int32Array.from({ length: 260 }, (_, i) => i), -2147483648],
    ['mixed N=777', Int32Array.from({ length: 777 }, (_, i) => ((i * 29 - 900) | 0)), 100000000],
  ]) {
    const n = xs.length;
    const wgN = Math.ceil(n / 256);
    const pPath = writeI32File('p92_m_p.bin', new Int32Array([thresh]));
    const inPath = writeI32File('p92_m_in.bin', xs);
    const vzPath = writeI32File('p92_m_vz.bin', new Int32Array(n));
    const voPath = path.join(tmpDir, 'p92_m_vo.bin');
    const mzPath = writeI32File('p92_m_mz.bin', new Int32Array(n));
    const moPath = path.join(tmpDir, 'p92_m_mo.bin');
    const bzPath = writeI32File('p92_m_bz.bin', new Int32Array(wgN));
    const boPath = path.join(tmpDir, 'p92_m_bo.bin');
    runChecked(wgpuVerifyBin, ['run-multi', mapMaybeWgsl, String(wgN), pPath, `ro:${inPath}`, `rw:${vzPath}:${voPath}`, `rw:${mzPath}:${moPath}`, `rw:${bzPath}:${boPath}`]);
    const blockSums = new Uint32Array(fs.readFileSync(boPath).buffer, fs.readFileSync(boPath).byteOffset, wgN);
    const blockOffsets = new Uint32Array(wgN);
    let total = 0;
    for (let g = 0; g < wgN; g++) {
      blockOffsets[g] = total;
      total += blockSums[g];
    }
    const cpuOut = [];
    for (const x of xs) {
      const mb = KernelCasesPS.mapMaybeParam(thresh)(x);
      if (mb && mb.constructor && mb.constructor.name === 'Just') cpuOut.push(mb.value0 | 0);
    }
    assert.equal(total, cpuOut.length, `mapMaybe [${label}] count mismatch: gpu=${total} cpu=${cpuOut.length}`);
    if (total > 0) {
      const offPath = writeI32File('p92_m_off.bin', new Int32Array(blockOffsets.buffer));
      const ozPath = writeI32File('p92_m_oz.bin', new Int32Array(total));
      const ooPath = path.join(tmpDir, 'p92_m_oo.bin');
      runChecked(wgpuVerifyBin, ['run-multi', scatterWgslPath, String(wgN), '-', `ro:${voPath}`, `ro:${moPath}`, `ro:${offPath}`, `rw:${ozPath}:${ooPath}`]);
      const gpuOut = readI32File(ooPath, total);
      for (let i = 0; i < total; i++) {
        assert.equal(gpuOut[i], cpuOut[i], `mapMaybe [${label}] mismatch at ${i}: gpu=${gpuOut[i]} cpu=${cpuOut[i]}`);
      }
    }
  }
  console.log('  PASS mapMaybeParam (0%, 100%, N=777 strict order parity, 0 bit diffs) CPU === GPU Metal');

  // =========================================================================
  // Phase 9.3: Blelloch inclusive prefix scan (Data.Array.scanl, 6 assoc ops)
  // =========================================================================
  console.log('=== [Kernel API] Testing Phase 9.3 Blelloch scanl kernels (6 assoc ops) ===');
  expectLeftCtor(
    Kernel.tryCompileScanKernel(optsDefault)({ assocOp: Kernel.FoldMulI32.value }),
    Kernel.UnsupportedSignature,
    'scanl FoldMulI32 rejected',
  );
  const scanOps = [
    ['add', Kernel.FoldAddI32.value, (a, b) => (a + b) | 0, 12345],
    ['xor', Kernel.FoldBitXorI32.value, (a, b) => (a ^ b) | 0, 0x5A5A5A5A | 0],
    ['and', Kernel.FoldBitAndI32.value, (a, b) => (a & b) | 0, 0x7FFF00FF | 0],
    ['or',  Kernel.FoldBitOrI32.value, (a, b) => (a | b) | 0, 0x00110022 | 0],
    ['min', Kernel.FoldMinI32.value, (a, b) => (a < b ? a : b), 500],
    ['max', Kernel.FoldMaxI32.value, (a, b) => (a > b ? a : b), -500],
  ];
  for (const [label, opCtor, jsOp, initVal] of scanOps) {
    const art = expectRight(
      Kernel.tryCompileScanKernel(optsDefault)({ assocOp: opCtor }),
      `scanl ${label}`,
    );
    const p1Path = path.join(tmpDir, `scan_${label}_p1.wgsl`);
    const p2Path = path.join(tmpDir, `scan_${label}_p2.wgsl`);
    fs.writeFileSync(p1Path, art.blockScanWgsl, 'utf8');
    fs.writeFileSync(p2Path, art.applyPrefixWgsl, 'utf8');
    runChecked(wgpuVerifyBin, ['validate', p1Path]);
    runChecked(wgpuVerifyBin, ['validate', p2Path]);
    for (const n of [1, 256, 777]) {
      const xs = Int32Array.from({ length: n }, (_, i) => ((i * 73 - 900) | 0));
      const wgN = Math.ceil(n / 256);
      const inPath = writeI32File(`p93_${label}_in.bin`, xs);
      const ozPath = writeI32File(`p93_${label}_oz.bin`, new Int32Array(n));
      const o1Path = path.join(tmpDir, `p93_${label}_o1.bin`);
      const tzPath = writeI32File(`p93_${label}_tz.bin`, new Int32Array(wgN));
      const toPath = path.join(tmpDir, `p93_${label}_to.bin`);
      runChecked(wgpuVerifyBin, ['run-multi', p1Path, String(wgN), '-', `ro:${inPath}`, `rw:${ozPath}:${o1Path}`, `rw:${tzPath}:${toPath}`]);
      const totals = readI32File(toPath, wgN);
      const prefixes = new Int32Array(wgN);
      let acc = initVal | 0;
      for (let g = 0; g < wgN; g++) {
        prefixes[g] = acc;
        acc = jsOp(acc, totals[g]);
      }
      const prefPath = writeI32File(`p93_${label}_pref.bin`, prefixes);
      const o2Path = path.join(tmpDir, `p93_${label}_o2.bin`);
      runChecked(wgpuVerifyBin, ['run-multi', p2Path, String(wgN), '-', `ro:${prefPath}`, `rw:${o1Path}:${o2Path}`]);
      const gpuOut = readI32File(o2Path, n);
      let cAcc = initVal | 0;
      for (let i = 0; i < n; i++) {
        cAcc = jsOp(cAcc, xs[i]);
        assert.equal(gpuOut[i], cAcc, `scanl [${label} n=${n}] mismatch at ${i}: gpu=${gpuOut[i]} cpu=${cAcc}`);
      }
    }
  }
  console.log('  PASS Blelloch scanl (all 6 ops: add/xor/and/or/min/max x N={1,256,777} + non-id init, 0 bit diffs) CPU === GPU Metal');

  // =========================================================================
  console.log('=== [Kernel API] Testing Phase 9.6 64x64 tiled MatMul & shared-memory atomic histograms ===');
  for (const transposeB of [false, true]) {
    const mmArt = Kernel.tryCompileTiledMatMulKernel({ transposeB });
    const mmPath = path.join(tmpDir, `tiled_matmul_tb_${transposeB}.wgsl`);
    fs.writeFileSync(mmPath, mmArt.wgsl, 'utf8');
    runChecked(wgpuVerifyBin, ['validate', mmPath]);
  }
  console.log('  PASS tiledMatMul 64x64 (transposeB=false & transposeB=true) validated WGSL + MSL');

  const histArt = expectRight(
    Kernel.tryCompileHistogramKernel(optsDefault)({
      mainModule: 'KernelCases',
      bucketFn: qKernel('histBucket'),
      hasParams: false,
      maxBuckets: 256,
    })(rawTypes)(newtypes)(backendMods),
    'histBucket',
  );
  const histPath = writeAndValidate('hist_bucket.wgsl', histArt);
  {
    const n = 777;
    const nb = 64;
    const xs = Int32Array.from({ length: n }, (_, i) => ((i * 73 - 333) | 0));
    const uHist = writeI32File('p96_hist_u.bin', new Int32Array([nb, 0, 0, 0]));
    const inPath = writeI32File('p96_hist_in.bin', xs);
    const outZero = writeI32File('p96_hist_oz.bin', new Int32Array(nb));
    const outPath = path.join(tmpDir, 'p96_hist_out.bin');
    runChecked(wgpuVerifyBin, ['run-multi', histPath, String(Math.ceil(n / 256)), uHist, `ro:${inPath}`, `rw:${outZero}:${outPath}`]);
    const gpuBins = readI32File(outPath, nb);
    const cpuBins = new Int32Array(nb);
    for (let i = 0; i < n; i++) {
      const b = KernelCasesPS.histBucket(xs[i]) | 0;
      if (b >= 0 && b < nb) cpuBins[b] = (cpuBins[b] + 1) | 0;
    }
    for (let b = 0; b < nb; b++) {
      assert.equal(gpuBins[b], cpuBins[b], `histBucket mismatch at bin ${b}: gpu=${gpuBins[b]} cpu=${cpuBins[b]}`);
    }
  }
  const histWArt = expectRight(
    Kernel.tryCompileHistogramKernel(optsDefault)({
      mainModule: 'KernelCases',
      bucketFn: qKernel('histWeighted'),
      hasParams: false,
      maxBuckets: 256,
    })(rawTypes)(newtypes)(backendMods),
    'histWeighted',
  );
  const histWPath = writeAndValidate('hist_weighted.wgsl', histWArt);
  {
    const n = 777;
    const nb = 32;
    const xs = Int32Array.from({ length: n }, (_, i) => ((i * 97 - 500) | 0));
    const uHist = writeI32File('p96_histw_u.bin', new Int32Array([nb, 0, 0, 0]));
    const inPath = writeI32File('p96_histw_in.bin', xs);
    const outZero = writeI32File('p96_histw_oz.bin', new Int32Array(nb));
    const outPath = path.join(tmpDir, 'p96_histw_out.bin');
    runChecked(wgpuVerifyBin, ['run-multi', histWPath, String(Math.ceil(n / 256)), uHist, `ro:${inPath}`, `rw:${outZero}:${outPath}`]);
    const gpuBins = readI32File(outPath, nb);
    const cpuBins = new Int32Array(nb);
    for (let i = 0; i < n; i++) {
      const tup = KernelCasesPS.histWeighted(xs[i]);
      const b = tup.value0 | 0;
      const w = tup.value1 | 0;
      if (b >= 0 && b < nb) cpuBins[b] = (cpuBins[b] + w) | 0;
    }
    for (let b = 0; b < nb; b++) {
      assert.equal(gpuBins[b], cpuBins[b], `histWeighted mismatch at bin ${b}: gpu=${gpuBins[b]} cpu=${cpuBins[b]}`);
    }
  }
  console.log('  PASS shared-memory atomic histograms (histBucket w/ OOB + histWeighted w/ negative weights, 0 bit diffs) CPU === GPU Metal');

  // =========================================================================
  // Phase 11.1: Native SHADER_F64 mode (WGSL f64 + SPIR-V OpCapability Float64)
  // =========================================================================
  console.log('=== [Kernel API] Testing Phase 11.1 native SHADER_F64 mode ===');
  const optsF64 = { ...optsDefault, emitNativeF64: true };
  // Default mode (emitNativeF64=false) must STILL reject f64Poly
  expectLeftCtor(
    Kernel.tryCompileMapKernel(optsDefault)({
      mainModule: 'KernelCases',
      targetFn: qKernel('f64Poly'),
      withIndex: false,
      hasParams: false,
    })(rawTypes)(newtypes)(backendMods),
    Kernel.UsesFloat64Number,
    'f64Poly (emitNativeF64=false)',
  );
  // emitNativeF64=true must STILL reject 32-bit-only transcendentals (sin)
  expectLeftCtor(
    Kernel.tryCompileMapKernel(optsF64)({
      mainModule: 'KernelCases',
      targetFn: qKernel('f64SinReject'),
      withIndex: false,
      hasParams: false,
    })(rawTypes)(newtypes)(backendMods),
    Kernel.UsesFloat64Number,
    'f64SinReject (sin rejected in emitNativeF64)',
  );
  // emitNativeF64=true must STILL reject non-associative float folds (f64Poly returning Number)
  expectLeftCtor(
    Kernel.tryCompileFoldKernel(optsF64)({
      mainModule: 'KernelCases',
      op: Kernel.FoldAddI32.value,
      mapFn: DataMaybe.Just.create(qKernel('f64Poly')),
      withIndex: false,
      hasParams: false,
    })(rawTypes)(newtypes)(backendMods),
    Kernel.UnsupportedSignature,
    'f64Poly fold rejected (Number accumulator forbidden)',
  );
  // Valid native f64 element-wise map, zipWith, and Number->Int range map -> validate WGSL f64 + SPIR-V!
  const validateF64 = (name, art) => {
    const p = path.join(tmpDir, name);
    fs.writeFileSync(p, art.wgsl);
    assert.match(art.wgsl, /\bf64\b/, `${name} must emit native f64`);
    assert.match(art.wgsl, /lf\b/, `${name} must emit f64 lf literals`);
    const out = runChecked(wgpuVerifyBin, ['validate-f64', p]).trim();
    console.log(`  ${out}: ${name}`);
  };
  validateF64('f64_poly.wgsl', expectRight(
    Kernel.tryCompileMapKernel(optsF64)({
      mainModule: 'KernelCases',
      targetFn: qKernel('f64Poly'),
      withIndex: false,
      hasParams: false,
    })(rawTypes)(newtypes)(backendMods),
    'f64Poly (emitNativeF64=true)',
  ));
  validateF64('f64_zip.wgsl', expectRight(
    Kernel.tryCompileZipWithKernel(optsF64)({
      mainModule: 'KernelCases',
      targetFn: qKernel('zipFloatReject'),
      hasParams: false,
    })(rawTypes)(newtypes)(backendMods),
    'zipFloatReject (emitNativeF64=true)',
  ));
  validateF64('f64_range_to_int.wgsl', expectRight(
    Kernel.tryCompileRangeMapKernel(optsF64)({
      mainModule: 'KernelCases',
      targetFn: qKernel('f64RangeToInt'),
      withIndex: false,
      hasParams: false,
      arrayCapCount: 0,
    })(rawTypes)(newtypes)(backendMods),
    'f64RangeToInt (emitNativeF64=true)',
  ));
}

console.log('ALL PURWGSL KERNEL API TESTS PASSED!');
