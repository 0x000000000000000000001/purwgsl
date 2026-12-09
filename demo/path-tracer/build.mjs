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

// 1. Build PureScript -> JS (for live CPU fallback & parity verification)
run("spago", ["build"], here);

// 2. Compile progressive Monte Carlo 2D @compute kernel (static HOF specialization)
run(
  purwgslCmd,
  [
    ...purwgslPrefix,
    "--spago",
    "--project-dir", here,
    "--main", "PathTracer",
    "--kernel", "tracePixel",
    "--workgroup-size", "8,8",
    "--params-name", "TraceParams",
    "--item-name", "AccumPixel",
    "--out", path.join(dist, "pathtrace-accum.wgsl"),
    "--layout", path.join(dist, "pathtrace-accum.layout.js"),
  ],
  root
);

// 3. Compile fullscreen @fragment ACES filmic presenter reading Array Vec4 storage buffer
run(
  purwgslCmd,
  [
    ...purwgslPrefix,
    "--spago",
    "--project-dir", here,
    "--main", "PathTracer",
    "--fragment", "presentPathTrace",
    "--params-name", "PresentParams",
    "--out", path.join(dist, "pathtrace-present.wgsl"),
    "--layout", path.join(dist, "pathtrace-present.layout.js"),
  ],
  root
);

// 4. Bundle PureScript CPU module as browser ESM
run(
  "npx",
  [
    "esbuild",
    path.join(here, "output/PathTracer/index.js"),
    "--bundle",
    "--format=esm",
    `--outfile=${path.join(dist, "path-tracer.cpu.js")}`,
  ],
  root
);

// Copy PureScript source for side-by-side inspector
fs.copyFileSync(
  path.join(here, "src/PathTracer.purs"),
  path.join(dist, "PathTracer.purs")
);

console.log("Path Tracer demo build complete -> demo/path-tracer/dist/");
