import fs from "node:fs";
import path from "node:path";

export const mkdirRecursive = (dir) => () => {
  fs.mkdirSync(dir, { recursive: true });
};

export const dirnamePath = (p) => path.dirname(p);

export const cliArgs = () => process.argv.slice(2);

export const exitFailure = () => {
  process.exit(1);
};
