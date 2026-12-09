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

// 1. Build PureScript -> JS (for CPU fallback & parity tests)
run("spago", ["build"], here);

// 2. Compile Margolus 2x2 Falling Sand 2D @compute kernel (compact u32 enum + bit-packed UInt cells)
run(
  purwgslCmd,
  [
    ...purwgslPrefix,
    "--spago",
    "--project-dir", here,
    "--main", "FallingSand",
    "--kernel", "stepSand",
    "--workgroup-size", "8,8",
    "--params-name", "SandParams",
    "--item-name", "Cell",
    "--out", path.join(dist, "sand-step.wgsl"),
    "--layout", path.join(dist, "sand-step.layout.js"),
  ],
  root
);

// 3. Compile fullscreen @fragment shader reading Array UInt zero-copy
run(
  purwgslCmd,
  [
    ...purwgslPrefix,
    "--spago",
    "--project-dir", here,
    "--main", "FallingSand",
    "--fragment", "renderSand",
    "--params-name", "RenderParams",
    "--out", path.join(dist, "sand-render.wgsl"),
    "--layout", path.join(dist, "sand-render.layout.js"),
  ],
  root
);

// 4. Bundle PureScript CPU module as browser ESM
run(
  "npx",
  [
    "esbuild",
    path.join(here, "output/FallingSand/index.js"),
    "--bundle",
    "--format=esm",
    `--outfile=${path.join(dist, "falling-sand.cpu.js")}`,
  ],
  root
);

fs.copyFileSync(
  path.join(here, "src/FallingSand.purs"),
  path.join(dist, "FallingSand.purs")
);

console.log("Falling Sand demo build complete -> demo/falling-sand/dist/");
