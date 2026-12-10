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

// 2. Compile ALL 6 Navier-Stokes compute kernels into ONE single shared WGSL module!
run(
  purwgslCmd,
  [
    ...purwgslPrefix,
    "--spago",
    "--project-dir", here,
    "--main", "FluidSim",
    "--kernels", "splat,vorticity,advect,divergence,jacobi,project",
    "--workgroup-size", "8,8",
    "--params-name", "FluidParams",
    "--item-name", "FluidCell",
    "--out", path.join(dist, "fluid-sim.wgsl"),
    "--layout", path.join(dist, "fluid-sim.layout.js"),
  ],
  root
);

// 3. Compile fullscreen @fragment visualizer reading Array FluidCell zero-copy
run(
  purwgslCmd,
  [
    ...purwgslPrefix,
    "--spago",
    "--project-dir", here,
    "--main", "FluidSim",
    "--fragment", "renderFluid",
    "--params-name", "RenderParams",
    "--out", path.join(dist, "fluid-render.wgsl"),
    "--layout", path.join(dist, "fluid-render.layout.js"),
  ],
  root
);

// 4. Bundle PureScript CPU module as browser ESM
run(
  "npx",
  [
    "esbuild",
    path.join(here, "output/FluidSim/index.js"),
    "--bundle",
    "--format=esm",
    `--outfile=${path.join(dist, "fluid-sim.cpu.js")}`,
  ],
  root
);

fs.copyFileSync(
  path.join(here, "src/FluidSim.purs"),
  path.join(dist, "FluidSim.purs")
);

console.log("Fluid Simulation demo build complete -> demo/fluid-sim/dist/");
