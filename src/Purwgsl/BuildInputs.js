export const isMissingFile = (err) => Boolean(err && (err.code === "ENOENT" || err.code === "ENOTDIR"));
