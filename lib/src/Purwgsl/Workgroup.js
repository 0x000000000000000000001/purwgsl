export const runWorkgroupImpl =
  (mkVec3i) =>
  (wgSize) =>
  (rounds) =>
  (loadFn) =>
  (stepFn) =>
  (storeFn) =>
  (params) =>
  (input) => {
    const n = input.length;
    const w = wgSize < 1 ? 1 : wgSize | 0;
    const numGroups = n === 0 ? 0 : Math.ceil(n / w);
    const numGroupsVec = mkVec3i(numGroups)(0)(0);
    const out = new Array(n);

    const tileA = new Array(w);
    const tileB = new Array(w);
    const infos = new Array(w);

    for (let g = 0; g < numGroups; g++) {
      const wgVec = mkVec3i(g)(0)(0);
      const base = g * w;
      for (let l = 0; l < w; l++) {
        infos[l] = {
          globalId: mkVec3i(base + l)(0)(0),
          localId: mkVec3i(l)(0)(0),
          localIndex: l,
          workgroupId: wgVec,
          numWorkgroups: numGroupsVec,
        };
      }
      // Load phase -> workgroupBarrier()
      for (let l = 0; l < w; l++) {
        tileA[l] = loadFn(params)(input)(infos[l]);
      }
      // Synchronized rounds: step -> workgroupBarrier() -> commit -> workgroupBarrier()
      let cur = tileA;
      let next = tileB;
      for (let r = 0; r < rounds; r++) {
        for (let l = 0; l < w; l++) {
          next[l] = stepFn(params)(r)(cur)(infos[l]);
        }
        const tmp = cur;
        cur = next;
        next = tmp;
      }
      // Guarded store phase
      const validCount = Math.min(w, n - base);
      for (let l = 0; l < validCount; l++) {
        out[base + l] = storeFn(params)(cur)(infos[l]);
      }
    }
    return out;
  };
