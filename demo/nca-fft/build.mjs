import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../..");
const dist = path.join(here, "dist");
fs.mkdirSync(dist, { recursive: true });

function run(cmd, args, cwd) {
  console.log(`$ ${cmd} ${args.join(" ")}`);
  execFileSync(cmd, args, { cwd, stdio: "inherit" });
}

const nativeBin = path.join(root, "bin/purwgsl-native");
const useNative = !process.env.PURWGSL_JS && fs.existsSync(nativeBin);
const purwgslCmd = useNative ? nativeBin : "node";
const purwgslPrefix = useNative ? [] : [path.join(root, "bin/purwgsl.js")];

// 1. Build PureScript -> JS (for CPU fallback & parity verification)
run("spago", ["build"], here);

// 2. Compile fused NCA multi-kernel with `enable f16;` (hardware half-precision)
run(
  purwgslCmd,
  [
    ...purwgslPrefix,
    "--spago",
    "--project-dir", here,
    "--main", "NcaFft",
    "--kernels", "stepNca,maskAlive",
    "--workgroup-size", "8,8",
    "--enable-f16",
    "--params-name", "NcaParams",
    "--item-name", "NcaCell",
    "--out", path.join(dist, "nca-step-f16.wgsl"),
    "--layout", path.join(dist, "nca-step-f16.layout.js"),
  ],
  root
);

// 3. Compile EXACT SAME PureScript NCA module WITHOUT `--enable-f16` (automatic f32 fallback!)
run(
  purwgslCmd,
  [
    ...purwgslPrefix,
    "--spago",
    "--project-dir", here,
    "--main", "NcaFft",
    "--kernels", "stepNca,maskAlive",
    "--workgroup-size", "8,8",
    "--params-name", "NcaParams",
    "--item-name", "NcaCell",
    "--out", path.join(dist, "nca-step-f32.wgsl"),
    "--layout", path.join(dist, "nca-step-f32.layout.js"),
  ],
  root
);

// 4. Compile NCA fullscreen @fragment visualizer
run(
  purwgslCmd,
  [
    ...purwgslPrefix,
    "--spago",
    "--project-dir", here,
    "--main", "NcaFft",
    "--fragment", "renderNca",
    "--params-name", "NcaRenderParams",
    "--out", path.join(dist, "nca-render.wgsl"),
    "--layout", path.join(dist, "nca-render.layout.js"),
  ],
  root
);

// 5. Compile 256-point GPU Cooley-Tukey Radix-2 FFT (var<workgroup> + reverseBits + barrier)
run(
  purwgslCmd,
  [
    ...purwgslPrefix,
    "--spago",
    "--project-dir", here,
    "--main", "NcaFft",
    "--workgroup-kernel", "fftLoad,fftStep,fftStore",
    "--workgroup-size", "256",
    "--workgroup-rounds", "8",
    "--params-name", "FftParams",
    "--item-name", "FftBin",
    "--out", path.join(dist, "fft-radix2.wgsl"),
    "--layout", path.join(dist, "fft-radix2.layout.js"),
  ],
  root
);

// 6. Compile parallel workgroup Max reduction (Purwgsl.Workgroup.reduceStepMax)
run(
  purwgslCmd,
  [
    ...purwgslPrefix,
    "--spago",
    "--project-dir", here,
    "--main", "NcaFft",
    "--workgroup-kernel", "redMaxLoad,redMaxStep,redMaxStore",
    "--workgroup-size", "256",
    "--workgroup-rounds", "8",
    "--out", path.join(dist, "reduce-max.wgsl"),
    "--layout", path.join(dist, "reduce-max.layout.js"),
  ],
  root
);

// 7. Compile parallel workgroup Sum reduction (Purwgsl.Workgroup.reduceStepSum)
run(
  purwgslCmd,
  [
    ...purwgslPrefix,
    "--spago",
    "--project-dir", here,
    "--main", "NcaFft",
    "--workgroup-kernel", "redSumLoad,redSumStep,redSumStore",
    "--workgroup-size", "256",
    "--workgroup-rounds", "8",
    "--out", path.join(dist, "reduce-sum.wgsl"),
    "--layout", path.join(dist, "reduce-sum.layout.js"),
  ],
  root
);

// 8. Bundle PureScript CPU module as browser ESM
run(
  "npx",
  [
    "esbuild",
    path.join(here, "output/NcaFft/index.js"),
    "--bundle",
    "--format=esm",
    `--outfile=${path.join(dist, "nca-fft.cpu.js")}`,
  ],
  root
);

fs.copyFileSync(
  path.join(here, "src/NcaFft.purs"),
  path.join(dist, "NcaFft.purs")
);

console.log("NCA + GPU Audio FFT demo build complete -> demo/nca-fft/dist/");
