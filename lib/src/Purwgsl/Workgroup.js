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

export const runWorkgroupTiled2DImpl =
  (mkVec3i) =>
  (wgX) =>
  (wgY) =>
  (cols) =>
  (rows) =>
  (tiles) =>
  (initAcc) =>
  (loadFn) =>
  (stepFn) =>
  (storeFn) => {
    const wx = wgX < 1 ? 1 : wgX | 0;
    const wy = wgY < 1 ? 1 : wgY | 0;
    const wTotal = wx * wy;
    const nWgX = Math.ceil(cols / wx);
    const nWgY = Math.ceil(rows / wy);
    const numGroupsVec = mkVec3i(nWgX)(nWgY)(1);
    const out = new Array(cols * rows);
    const shared = new Array(wTotal);
    const accs = new Array(wTotal);
    const infos = new Array(wTotal);

    for (let gy = 0; gy < nWgY; gy++) {
      for (let gx = 0; gx < nWgX; gx++) {
        const wgVec = mkVec3i(gx)(gy)(0);
        for (let ly = 0; ly < wy; ly++) {
          for (let lx = 0; lx < wx; lx++) {
            const lidx = ly * wx + lx;
            infos[lidx] = {
              globalId: mkVec3i(gx * wx + lx)(gy * wy + ly)(0),
              localId: mkVec3i(lx)(ly)(0),
              localIndex: lidx,
              workgroupId: wgVec,
              numWorkgroups: numGroupsVec,
            };
            accs[lidx] = initAcc;
          }
        }
        for (let t = 0; t < tiles; t++) {
          // Cooperative tile load -> workgroupBarrier()
          for (let l = 0; l < wTotal; l++) {
            shared[l] = loadFn(t)(infos[l]);
          }
          // Accumulate from shared tile -> workgroupBarrier()
          for (let l = 0; l < wTotal; l++) {
            accs[l] = stepFn(t)(shared)(accs[l])(infos[l]);
          }
        }
        // Guarded 2D matrix store
        for (let ly = 0; ly < wy; ly++) {
          const row = gy * wy + ly;
          if (row >= rows) continue;
          for (let lx = 0; lx < wx; lx++) {
            const col = gx * wx + lx;
            if (col >= cols) continue;
            const lidx = ly * wx + lx;
            out[row * cols + col] = storeFn(accs[lidx])(infos[lidx]);
          }
        }
      }
    }
    return out;
  };
