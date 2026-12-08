// 3D meshes & CC0 binary scene decoder for Sky Sanctuary (Floating Garden Above the Clouds):
// 1. `decodeSanctuaryScene(arrayBuffer)`:
//    - Unpacks `sanctuary-scene.bin` baked from CC0 Poly Haven photogrammetry models
//      (`island_tree_02`, `rock_moss_set_01`, `painted_wooden_bench`, `wooden_lantern_01`)
//      matched to the 1024x1024 CC0 PBR albedo atlas (`sanctuary-atlas.jpg`).
// 2. `buildSanctuaryIslandMesh()`:
//    - Procedural fallback mesh matching `IslandVertex` (with UVs) if binary assets are unavailable.
// 3. `buildSpiritMesh()`:
//    - Sculpted multi-segment 3D soaring white dove (cambered 2-segment wings, tapered chest/torso,
//      fanned tail) also smoothly reshaped per-instance for petals and golden light motes in `vsSpirit`.

export function decodeSanctuaryScene(arrayBuffer) {
  const dv = new DataView(arrayBuffer);
  const magic =
    String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3));
  if (magic !== 'PWSN') {
    throw new Error(`Invalid sanctuary-scene.bin magic: ${magic}`);
  }
  const vertCount = dv.getUint32(4, true);
  const idxCount = dv.getUint32(8, true);
  const flags = dv.getUint32(12, true);
  const minX = dv.getFloat32(16, true);
  const minY = dv.getFloat32(20, true);
  const minZ = dv.getFloat32(24, true);
  const maxX = dv.getFloat32(28, true);
  const maxY = dv.getFloat32(32, true);
  const maxZ = dv.getFloat32(36, true);
  const sx = (maxX - minX) / 65535.0;
  const sy = (maxY - minY) / 65535.0;
  const sz = (maxZ - minZ) / 65535.0;
  const invU16 = 1.0 / 65535.0;
  const invTint = 1.5 / 255.0;

  const verts = new Array(vertCount);
  let off = 40;
  for (let i = 0; i < vertCount; i++) {
    const px = minX + dv.getUint16(off, true) * sx;
    const py = minY + dv.getUint16(off + 2, true) * sy;
    const pz = minZ + dv.getUint16(off + 4, true) * sz;
    const u = dv.getUint16(off + 6, true) * invU16;
    const v = dv.getUint16(off + 8, true) * invU16;
    const nx = dv.getInt8(off + 10) / 127.0;
    const ny = dv.getInt8(off + 11) / 127.0;
    const nz = dv.getInt8(off + 12) / 127.0;
    const partId = dv.getUint8(off + 13);
    const tr = dv.getUint8(off + 14) * invTint;
    const tg = dv.getUint8(off + 15) * invTint;
    const tb = dv.getUint8(off + 16) * invTint;
    verts[i] = {
      pos: [px, py, pz],
      normal: [nx, ny, nz],
      uv: [u, v],
      tint: [tr, tg, tb],
      partId,
    };
    off += 18;
  }
  if (off % 4 !== 0) off += 4 - (off % 4);

  const indices = new Uint32Array(idxCount);
  if (flags === 0) {
    for (let i = 0; i < idxCount; i++) {
      indices[i] = dv.getUint16(off + i * 2, true);
    }
  } else {
    for (let i = 0; i < idxCount; i++) {
      indices[i] = dv.getUint32(off + i * 4, true);
    }
  }
  return { verts, indices };
}

function seededRng(seed) {
  let s = seed | 0;
  return () => {
    s = (Math.imul(s + 0x6d2b79f5, 0x27d4eb2d) ^ (s >>> 15)) | 0;
    return ((s >>> 8) & 0xffffff) / 16777216.0;
  };
}

function fbm2(x, z) {
  return (
    Math.sin(x * 0.31 + z * 0.23) * 0.50 +
    Math.cos(x * 0.57 - z * 0.49 + 1.3) * 0.28 +
    Math.sin(x * 1.13 + z * 0.91 + 2.7) * 0.14 +
    Math.cos(x * 2.1 - z * 1.7 + 0.5) * 0.08
  );
}

function vSub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function vCross(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}
function vNorm(a) {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
}
function mix3(a, b, t) {
  return [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ];
}
function clamp(x, lo, hi) { return Math.max(lo, Math.min(hi, x)); }

function recomputeSmoothNormals(verts, indices, startVert, startIdx) {
  const acc = new Float32Array((verts.length - startVert) * 3);
  for (let i = startIdx; i < indices.length; i += 3) {
    const i0 = indices[i], i1 = indices[i + 1], i2 = indices[i + 2];
    const p0 = verts[i0].pos, p1 = verts[i1].pos, p2 = verts[i2].pos;
    const n = vCross(vSub(p1, p0), vSub(p2, p0));
    for (const vi of [i0, i1, i2]) {
      const k = (vi - startVert) * 3;
      if (k >= 0 && k + 2 < acc.length) {
        acc[k] += n[0]; acc[k + 1] += n[1]; acc[k + 2] += n[2];
      }
    }
  }
  for (let v = startVert; v < verts.length; v++) {
    const k = (v - startVert) * 3;
    const l = Math.hypot(acc[k], acc[k + 1], acc[k + 2]);
    if (l > 1e-6) verts[v].normal = [acc[k] / l, acc[k + 1] / l, acc[k + 2] / l];
  }
}

function addOrganicBlob(verts, indices, cx, cy, cz, rx, ry, rz, segU, segV, wobble, tintTop, tintBot, partId, seed) {
  const startVert = verts.length;
  const startIdx = indices.length;
  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV;
    const phi = v * Math.PI;
    const sinP = Math.sin(phi);
    const cosP = Math.cos(phi);
    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU;
      const theta = u * Math.PI * 2;
      const dx = sinP * Math.cos(theta);
      const dy = cosP;
      const dz = sinP * Math.sin(theta);
      const n1 = Math.sin(dx * 3.6 + seed) * Math.cos(dy * 3.3 + seed * 1.3) * Math.sin(dz * 3.9 - seed * 0.7);
      const n2 = Math.cos(dx * 6.4 - dz * 5.8 + seed * 2.1) * 0.48;
      const disp = 1.0 + wobble * (n1 * 0.68 + n2 * 0.32);
      const px = cx + dx * rx * disp;
      const py = cy + dy * ry * disp;
      const pz = cz + dz * rz * disp;
      const hBlend = clamp(dy * 0.55 + 0.52 + n1 * 0.16, 0, 1);
      const tint = mix3(tintBot, tintTop, hBlend);
      verts.push({ pos: [px, py, pz], normal: [dx, dy, dz], uv: [0.62, 0.62], tint, partId });
    }
  }
  const stride = segU + 1;
  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = startVert + iv * stride + iu;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }
  recomputeSmoothNormals(verts, indices, startVert, startIdx);
}

function addTube(verts, indices, pts, radii, sides, tintStart, tintEnd, partId) {
  const startVert = verts.length;
  const startIdx = indices.length;
  const ringCount = pts.length;
  let prevRight = [1, 0, 0];

  for (let r = 0; r < ringCount; r++) {
    const t = r / Math.max(1, ringCount - 1);
    const p = pts[r];
    const pPrev = pts[Math.max(0, r - 1)];
    const pNext = pts[Math.min(ringCount - 1, r + 1)];
    const tang = vNorm(vSub(pNext, pPrev));
    let right = vCross(tang, Math.abs(tang[1]) > 0.92 ? [1, 0, 0] : [0, 1, 0]);
    if (r > 0) {
      const dotR = right[0] * prevRight[0] + right[1] * prevRight[1] + right[2] * prevRight[2];
      if (dotR < 0) right = [-right[0], -right[1], -right[2]];
    }
    right = vNorm(right);
    prevRight = right;
    const up = vNorm(vCross(right, tang));
    const rad = radii[r];
    const tint = mix3(tintStart, tintEnd, t);

    for (let s = 0; s <= sides; s++) {
      const ang = (s / sides) * Math.PI * 2;
      const ca = Math.cos(ang), sa = Math.sin(ang);
      const nx = right[0] * ca + up[0] * sa;
      const ny = right[1] * ca + up[1] * sa;
      const nz = right[2] * ca + up[2] * sa;
      const barkRipple = 1.0 + 0.06 * Math.sin(ang * 5.0 + t * 8.0);
      verts.push({
        pos: [p[0] + nx * rad * barkRipple, p[1] + ny * rad * barkRipple, p[2] + nz * rad * barkRipple],
        normal: [nx, ny, nz],
        uv: [0.25, 0.25],
        tint,
        partId,
      });
    }
  }
  const stride = sides + 1;
  for (let r = 0; r < ringCount - 1; r++) {
    for (let s = 0; s < sides; s++) {
      const a = startVert + r * stride + s;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  recomputeSmoothNormals(verts, indices, startVert, startIdx);
}

function addStoneBox(verts, indices, cx, cy, cz, hx, hy, hz, yaw, tint, partId) {
  const cyaw = Math.cos(yaw), syaw = Math.sin(yaw);
  const xf = (x, y, z) => [cx + x * cyaw + z * syaw, cy + y, cz - x * syaw + z * cyaw];
  const nf = (x, y, z) => [x * cyaw + z * syaw, y, -x * syaw + z * cyaw];
  const faces = [
    { n: [0, 1, 0], pts: [[-hx, hy, -hz], [hx, hy, -hz], [hx, hy, hz], [-hx, hy, hz]], shade: 1.08 },
    { n: [0, -1, 0], pts: [[-hx, -hy, hz], [hx, -hy, hz], [hx, -hy, -hz], [-hx, -hy, -hz]], shade: 0.72 },
    { n: [0, 0, 1], pts: [[-hx, -hy, hz], [-hx, hy, hz], [hx, hy, hz], [hx, -hy, hz]], shade: 0.96 },
    { n: [0, 0, -1], pts: [[hx, -hy, -hz], [hx, hy, -hz], [-hx, hy, -hz], [-hx, -hy, -hz]], shade: 0.90 },
    { n: [1, 0, 0], pts: [[hx, -hy, hz], [hx, hy, hz], [hx, hy, -hz], [hx, -hy, -hz]], shade: 0.95 },
    { n: [-1, 0, 0], pts: [[-hx, -hy, -hz], [-hx, hy, -hz], [-hx, hy, hz], [-hx, -hy, hz]], shade: 0.88 },
  ];
  for (const f of faces) {
    const base = verts.length;
    const n = nf(f.n[0], f.n[1], f.n[2]);
    const c = [clamp(tint[0] * f.shade, 0, 1), clamp(tint[1] * f.shade, 0, 1), clamp(tint[2] * f.shade, 0, 1)];
    for (const p of f.pts) {
      verts.push({ pos: xf(p[0], p[1], p[2]), normal: n, uv: [0.25, 0.65], tint: c, partId });
    }
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
}

export function buildSanctuaryIslandMesh() {
  const verts = [];
  const indices = [];
  const rng = seededRng(20261208);

  function meadowHeight(x, z) {
    const r = Math.hypot(x, z);
    const dome = Math.max(0, 1.0 - (r / 15.2) ** 2);
    const hill = 2.55 * Math.pow(dome, 0.75);
    const pondDist = Math.hypot((x - 4.6) * 0.88, (z - 3.6) * 1.12);
    const pondDip = Math.exp(-(pondDist * pondDist) / 13.5) * 1.45;
    return hill - pondDip + fbm2(x * 0.65, z * 0.65) * 0.34 * dome;
  }

  // ---------------------------------------------------------------------------
  // 1. Floating Island Cliff, Ancient Laputa Stone Tiers & Hanging Roots (partId = 0)
  // ---------------------------------------------------------------------------
  {
    const segU = 48;
    const segV = 22;
    const startVert = verts.length;
    const startIdx = indices.length;
    const colMoss = [0.20, 0.42, 0.17];
    const colWarmCliff = [0.42, 0.33, 0.25];
    const colDeepStone = [0.21, 0.21, 0.27];

    for (let iv = 0; iv <= segV; iv++) {
      const v = iv / segV;
      const profileR = 14.5 * Math.pow(1.0 - v, 0.70) * (1.0 - 0.14 * Math.sin(v * Math.PI * 2.5));
      const baseY = -17.0 * Math.pow(v, 1.15);
      for (let iu = 0; iu <= segU; iu++) {
        const u = iu / segU;
        const ang = u * Math.PI * 2;
        const ca = Math.cos(ang), sa = Math.sin(ang);
        const crag =
          Math.sin(ang * 5.0 + v * 4.5) * 0.12 +
          Math.cos(ang * 9.0 - v * 8.0) * 0.075 +
          Math.sin(ang * 15.0 + v * 12.0) * 0.04;
        const r = Math.max(0.18, profileR * (1.0 + crag * (1.0 - v * 0.32)));
        const px = ca * r;
        const pz = sa * r;
        const rimY = v < 0.01 ? meadowHeight(px, pz) - 0.14 : baseY + Math.sin(ang * 7.0 + v * 6.0) * 0.65 * (1.0 - v);
        const tint = v < 0.18
          ? mix3(colMoss, colWarmCliff, v / 0.18)
          : mix3(colWarmCliff, colDeepStone, (v - 0.18) / 0.82);
        verts.push({ pos: [px, rimY, pz], normal: [ca, -0.45, sa], uv: [0.25, 0.65], tint, partId: 0 });
      }
    }
    const stride = segU + 1;
    for (let iv = 0; iv < segV; iv++) {
      for (let iu = 0; iu < segU; iu++) {
        const a = startVert + iv * stride + iu;
        const b = a + 1;
        const c = a + stride;
        const d = c + 1;
        indices.push(a, b, c, b, d, c);
      }
    }
    recomputeSmoothNormals(verts, indices, startVert, startIdx);

    // Sculpted mossy cliff rock shelves & cascading organic ivy drapes hugging the island rim
    for (let i = 0; i < 18; i++) {
      const ang = (i / 18) * Math.PI * 2 + (i % 3) * 0.06;
      const rad = 11.4 + (i % 2) * 0.9;
      const rx = 2.0 + (i % 3) * 0.55;
      const ry = 1.6 + (i % 4) * 0.50;
      const cx = Math.cos(ang) * rad;
      const cz = Math.sin(ang) * rad;
      const cy = -2.0 - (i % 3) * 1.1;
      addOrganicBlob(verts, indices, cx, cy, cz, rx, ry, rx * 0.85, 8, 6, 0.28, colWarmCliff, colDeepStone, 0, i * 3.7 + 1.1);
      // Cascading emerald moss & ivy cluster spilling over the cliff ledge
      if (i % 2 === 0) {
        const drops = 3 + (i % 3);
        for (let d = 0; d < drops; d++) {
          const df = d / drops;
          const irad = rad + 0.4 - df * 1.8;
          addOrganicBlob(
            verts, indices,
            Math.cos(ang + df * 0.06) * irad,
            -0.3 - df * 5.2,
            Math.sin(ang + df * 0.06) * irad,
            1.15 * (1.0 - df * 0.45), 0.95 * (1.0 - df * 0.35), 1.05 * (1.0 - df * 0.45),
            7, 5, 0.25, [0.28, 0.62, 0.22], [0.12, 0.36, 0.16], 1, i * 9.1 + d * 2.7
          );
        }
      }
    }

    // 4 floating companion rocklets drifting gently around the sanctuary
    const rocklets = [
      { x: -19.5, y: -3.5, z: 5.5, rx: 2.2, ry: 2.8, rz: 2.0, seed: 1.7 },
      { x: 20.2, y: -2.2, z: -6.8, rx: 2.5, ry: 3.1, rz: 2.2, seed: 3.1 },
      { x: -15.0, y: -8.8, z: -15.5, rx: 1.9, ry: 2.5, rz: 1.8, seed: 5.4 },
      { x: 14.5, y: -9.5, z: 14.0, rx: 1.7, ry: 2.4, rz: 1.6, seed: 7.2 },
    ];
    for (const rk of rocklets) {
      addOrganicBlob(verts, indices, rk.x, rk.y, rk.z, rk.rx, rk.ry, rk.rz, 12, 9, 0.26, colWarmCliff, colDeepStone, 0, rk.seed);
      addOrganicBlob(verts, indices, rk.x, rk.y + rk.ry * 0.72, rk.z, rk.rx * 0.88, rk.ry * 0.36, rk.rz * 0.88, 10, 6, 0.18, [0.34, 0.66, 0.22], [0.16, 0.42, 0.17], 1, rk.seed + 2.0);
    }
  }

  // ---------------------------------------------------------------------------
  // 2. Lush Rolling Sunlit Laputa Meadow Crown (partId = 1)
  // ---------------------------------------------------------------------------
  {
    const segR = 16;
    const segU = 48;
    const startVert = verts.length;
    const startIdx = indices.length;
    const grassDeep = [0.14, 0.42, 0.17];
    const grassLush = [0.28, 0.62, 0.21];
    const grassSun = [0.50, 0.74, 0.24];

    for (let ir = 0; ir <= segR; ir++) {
      const f = ir / segR;
      const rad = 14.65 * f;
      for (let iu = 0; iu <= segU; iu++) {
        const ang = (iu / segU) * Math.PI * 2;
        const crag = 1.0 + 0.09 * Math.sin(ang * 5.0) * f + 0.04 * Math.cos(ang * 9.0) * f;
        const px = Math.cos(ang) * rad * crag;
        const pz = Math.sin(ang) * rad * crag;
        const py = meadowHeight(px, pz);
        const patch = clamp(fbm2(px * 0.34 + 3.1, pz * 0.34 - 1.7) * 0.5 + 0.5, 0, 1);
        const tint = patch > 0.62
          ? mix3(grassLush, grassSun, (patch - 0.62) / 0.38)
          : mix3(grassDeep, grassLush, patch / 0.62);
        verts.push({ pos: [px, py, pz], normal: [0, 1, 0], uv: [0.62, 0.62], tint, partId: 1 });
      }
    }
    const stride = segU + 1;
    for (let ir = 0; ir < segR; ir++) {
      for (let iu = 0; iu < segU; iu++) {
        const a = startVert + ir * stride + iu;
        const b = a + 1;
        const c = a + stride;
        const d = c + 1;
        indices.push(a, b, c, b, d, c);
      }
    }
    recomputeSmoothNormals(verts, indices, startVert, startIdx);
  }

  // ---------------------------------------------------------------------------
  // 3. Ancient Sunlit Stone Garden Archway, Terrace & Mossy Ruins (partId = 2)
  // ---------------------------------------------------------------------------
  {
    const stoneWarm = [0.80, 0.74, 0.62];
    const stoneMoss = [0.54, 0.60, 0.45];

    // Smooth curved weathered stone balustrade along the sunlit garden overlook
    const paraPts = [];
    const paraRads = [];
    for (let k = 0; k <= 14; k++) {
      const ang = -0.35 + (k / 14) * 1.85;
      const rad = 11.4;
      const px = Math.cos(ang) * rad;
      const pz = Math.sin(ang) * rad;
      paraPts.push([px, meadowHeight(px, pz) + 0.48, pz]);
      paraRads.push(0.38);
    }
    addTube(verts, indices, paraPts, paraRads, 8, stoneWarm, stoneMoss, 2);

    // Graceful wide Laputa stone garden archway facing the sunlit horizon
    const archAng = 2.05;
    const ax = Math.cos(archAng) * 8.2;
    const az = Math.sin(archAng) * 8.2;
    const ay = meadowHeight(ax, az);
    const tx = -Math.sin(archAng), tz = Math.cos(archAng);
    const p1x = ax - tx * 2.35, p1z = az - tz * 2.35;
    const p2x = ax + tx * 2.35, p2z = az + tz * 2.35;
    addStoneBox(verts, indices, p1x, ay + 2.2, p1z, 0.52, 2.3, 0.52, -archAng, stoneWarm, 2);
    addStoneBox(verts, indices, p2x, ay + 2.2, p2z, 0.52, 2.3, 0.52, -archAng, stoneWarm, 2);
    addStoneBox(verts, indices, p1x, ay + 0.25, p1z, 0.76, 0.28, 0.76, -archAng, stoneMoss, 2);
    addStoneBox(verts, indices, p2x, ay + 0.25, p2z, 0.76, 0.28, 0.76, -archAng, stoneMoss, 2);
    const archPts = [];
    const archRads = [];
    for (let k = 0; k <= 12; k++) {
      const a = (k / 12) * Math.PI;
      const s = -Math.cos(a) * 2.38;
      const h = 4.35 + Math.sin(a) * 2.15;
      archPts.push([ax + tx * s, ay + h, az + tz * s]);
      archRads.push(0.42);
    }
    addTube(verts, indices, archPts, archRads, 8, stoneWarm, stoneMoss, 2);
    // Delicate mossy ivy sprigs trailing down the left column of the stone arch
    addOrganicBlob(verts, indices, p1x + tx * 0.3, ay + 4.4, p1z + tz * 0.3, 0.72, 0.55, 0.68, 8, 5, 0.26, [0.30, 0.64, 0.22], [0.14, 0.40, 0.16], 4, 19.3);
    addOrganicBlob(verts, indices, p1x + tx * 0.15, ay + 3.4, p1z + tz * 0.15, 0.52, 0.62, 0.55, 7, 5, 0.24, [0.26, 0.58, 0.20], [0.12, 0.38, 0.15], 4, 21.7);
    addOrganicBlob(verts, indices, p1x - tx * 0.2, ay + 0.6, p1z - tz * 0.2, 0.85, 0.45, 0.82, 7, 5, 0.22, [0.32, 0.66, 0.22], [0.14, 0.40, 0.16], 4, 23.1);

    // Stepping stones winding from the arch to the tree & mirror pond
    for (let s = 0; s < 6; s++) {
      const f = s / 5;
      const sx = ax * (1 - f) + (-0.8) * f + Math.sin(s * 1.4) * 0.45;
      const sz = az * (1 - f) + (-0.2) * f;
      const sy = meadowHeight(sx, sz) + 0.06;
      addStoneBox(verts, indices, sx, sy, sz, 0.66, 0.09, 0.50, s * 0.55, stoneWarm, 2);
    }
  }

  // ---------------------------------------------------------------------------
  // 4. Tranquil Sky-Mirror Garden Pond (partId = 5)
  // ---------------------------------------------------------------------------
  {
    const pondCx = 4.6, pondCz = 3.6, pondY = 1.44;
    const startVert = verts.length;
    const segU = 32;
    verts.push({ pos: [pondCx, pondY, pondCz], normal: [0, 1, 0], uv: [0.5, 0.5], tint: [0.18, 0.58, 0.82], partId: 5 });
    for (let i = 0; i <= segU; i++) {
      const a = (i / segU) * Math.PI * 2;
      const r = 3.75 + 0.36 * Math.sin(a * 3.0);
      verts.push({
        pos: [pondCx + Math.cos(a) * r * 1.08, pondY, pondCz + Math.sin(a) * r * 0.86],
        normal: [0, 1, 0],
        uv: [0.5, 0.5],
        tint: [0.28, 0.68, 0.88],
        partId: 5,
      });
    }
    for (let i = 1; i <= segU; i++) {
      indices.push(startVert, startVert + i, startVert + i + 1);
    }
  }

  // ---------------------------------------------------------------------------
  // 5. The Great Sanctuary Tree: Gnarled Cedar Trunk, Roots & Sweeping Boughs (partId = 3)
  // ---------------------------------------------------------------------------
  const barkDeep = [0.22, 0.13, 0.08];
  const barkWarm = [0.40, 0.25, 0.15];
  const treeBaseX = -1.6, treeBaseZ = -1.2;
  const treeBaseY = meadowHeight(treeBaseX, treeBaseZ) - 0.35;

  const trunkPts = [
    [treeBaseX, treeBaseY, treeBaseZ],
    [treeBaseX + 0.18, treeBaseY + 2.0, treeBaseZ + 0.12],
    [treeBaseX + 0.52, treeBaseY + 4.4, treeBaseZ - 0.14],
    [treeBaseX + 0.22, treeBaseY + 6.9, treeBaseZ - 0.06],
    [treeBaseX - 0.08, treeBaseY + 9.2, treeBaseZ + 0.22],
    [treeBaseX + 0.08, treeBaseY + 11.4, treeBaseZ + 0.10],
  ];
  const trunkRads = [2.25, 1.50, 1.18, 0.96, 0.72, 0.42];
  addTube(verts, indices, trunkPts, trunkRads, 14, barkDeep, barkWarm, 3);

  // 7 sweeping gnarled surface roots
  for (let i = 0; i < 7; i++) {
    const ang = (i / 7) * Math.PI * 2 + 0.35;
    const rPts = [];
    const rRads = [];
    for (let k = 0; k <= 6; k++) {
      const f = k / 6;
      const dist = 1.0 + f * 6.2;
      const rx = treeBaseX + Math.cos(ang + Math.sin(f * 3.0) * 0.18) * dist;
      const rz = treeBaseZ + Math.sin(ang + Math.sin(f * 3.0) * 0.18) * dist;
      const ry = meadowHeight(rx, rz) + (1.0 - f) * 0.65 - 0.08;
      rPts.push([rx, ry, rz]);
      rRads.push(0.76 * (1.0 - f * 0.80));
    }
    addTube(verts, indices, rPts, rRads, 8, barkDeep, barkWarm, 3);
  }

  // 9 sweeping organic boughs & sub-boughs building a wide majestic Laputa umbrella crown!
  const canopyPoints = [
    { x: treeBaseX + 0.1, y: treeBaseY + 12.6, z: treeBaseZ + 0.1, spread: 4.5 },
    { x: treeBaseX - 1.8, y: treeBaseY + 11.8, z: treeBaseZ + 1.6, spread: 3.9 },
    { x: treeBaseX + 2.2, y: treeBaseY + 11.9, z: treeBaseZ - 1.4, spread: 3.9 },
  ];

  const boughSpecs = [
    { ang: 0.10, reach: 9.8, lift: 5.0, h0: 5.6 },
    { ang: 0.78, reach: 8.6, lift: 6.2, h0: 6.4 },
    { ang: 1.48, reach: 9.6, lift: 4.8, h0: 5.4 },
    { ang: 2.18, reach: 8.4, lift: 6.4, h0: 6.8 },
    { ang: 2.88, reach: 10.0, lift: 4.6, h0: 5.2 },
    { ang: 3.58, reach: 8.5, lift: 6.0, h0: 6.5 },
    { ang: 4.28, reach: 9.4, lift: 5.1, h0: 5.9 },
    { ang: 4.98, reach: 8.2, lift: 6.3, h0: 6.9 },
    { ang: 5.65, reach: 9.0, lift: 5.2, h0: 6.1 },
  ];

  for (let i = 0; i < boughSpecs.length; i++) {
    const b = boughSpecs[i];
    const ca = Math.cos(b.ang), sa = Math.sin(b.ang);
    const pts = [];
    const rads = [];
    for (let k = 0; k <= 6; k++) {
      const f = k / 6;
      const dist = 0.55 + f * b.reach;
      const bx = treeBaseX + 0.2 + ca * dist;
      const bz = treeBaseZ + sa * dist;
      const by = treeBaseY + b.h0 + b.lift * Math.sin(f * Math.PI * 0.65) + f * 0.7;
      pts.push([bx, by, bz]);
      rads.push(0.58 * (1.0 - f * 0.76));
    }
    addTube(verts, indices, pts, rads, 8, barkDeep, barkWarm, 3);
    const tip = pts[pts.length - 1];
    const mid = pts[4];
    canopyPoints.push({ x: tip[0], y: tip[1] + 0.6, z: tip[2], spread: 3.4 });
    canopyPoints.push({ x: mid[0], y: mid[1] + 1.0, z: mid[2], spread: 3.1 });
  }

  // ---------------------------------------------------------------------------
  // 6. Intricate Layered Miyazaki Blossoming Canopy (~160 airy organic foliage & blossom tufts!)
  //    Lush sunlit emerald Laputa crown woven with delicate small sakura-cream blossom clusters!
  // ---------------------------------------------------------------------------
  const leafShadow = [0.08, 0.30, 0.16];
  const leafMid = [0.20, 0.54, 0.20];
  const leafSun = [0.46, 0.76, 0.25];
  const blossomCream = [1.00, 0.94, 0.95];
  const blossomBlush = [0.98, 0.78, 0.86];

  for (let i = 0; i < canopyPoints.length; i++) {
    const c = canopyPoints[i];
    // 5 lush overlapping emerald leaf pillows building a rich, airy Laputa oak silhouette
    for (let k = 0; k < 5; k++) {
      const a = rng() * Math.PI * 2;
      const d = c.spread * (0.12 + rng() * 0.68);
      const rx = 1.55 + rng() * 1.10;
      const ry = 0.88 + rng() * 0.60;
      const rz = 1.50 + rng() * 1.05;
      const topCol = mix3(leafMid, leafSun, 0.42 + 0.58 * rng());
      addOrganicBlob(
        verts, indices,
        c.x + Math.cos(a) * d,
        c.y + (rng() - 0.32) * 1.45,
        c.z + Math.sin(a) * d,
        rx, ry, rz,
        9, 6, 0.28,
        topCol, leafShadow, 4, i * 7.1 + k * 2.3
      );
    }
    // 3 small delicate blossom florets tucked naturally among the sunlit outer twigs
    for (let b = 0; b < 3; b++) {
      const a = rng() * Math.PI * 2;
      const d = c.spread * (0.28 + rng() * 0.66);
      const rx = 0.48 + rng() * 0.42;
      const ry = 0.34 + rng() * 0.28;
      const rz = 0.48 + rng() * 0.42;
      addOrganicBlob(
        verts, indices,
        c.x + Math.cos(a) * d,
        c.y + 0.25 + rng() * 1.10,
        c.z + Math.sin(a) * d,
        rx, ry, rz,
        7, 5, 0.25,
        blossomCream, blossomBlush, 4, i * 11.3 + b * 4.7
      );
    }
  }

  // Painted wildflower patches dotted around the sunlit meadow (partId = 4)
  const flowerColors = [
    [1.00, 0.97, 0.85], // white daisies
    [1.00, 0.84, 0.26], // golden buttercups
    [1.00, 0.68, 0.79], // sakura pink flowers
    [0.52, 0.78, 1.00], // sky forget-me-nots
  ];
  for (let f = 0; f < 56; f++) {
    const ang = rng() * Math.PI * 2;
    const rad = 2.4 + rng() * 10.2;
    const fx = Math.cos(ang) * rad;
    const fz = Math.sin(ang) * rad;
    if (Math.hypot(fx - 4.6, fz - 3.6) < 4.3) continue;
    const fy = meadowHeight(fx, fz) + 0.16;
    const col = flowerColors[f % flowerColors.length];
    addOrganicBlob(verts, indices, fx, fy, fz, 0.34, 0.20, 0.34, 6, 4, 0.18, col, [0.22, 0.54, 0.20], 4, f * 1.9);
  }

  // ---------------------------------------------------------------------------
  // 7. Gentle Glowing Laputa Levitation Crystal beneath the hanging roots (partId = 6)
  // ---------------------------------------------------------------------------
  addOrganicBlob(verts, indices, 0.0, -14.8, 0.0, 1.35, 2.45, 1.35, 8, 6, 0.08, [0.64, 0.96, 1.00], [0.14, 0.62, 0.96], 6, 11.0);

  return { verts, indices: new Uint32Array(indices) };
}

// Sculpted 3D soaring white dove (cambered 2-segment wings, slender torso, fanned tail)
// shared zero-copy by all 2,048 spirits (petals & golden motes remap cleanly via pos + uv).
export function buildSpiritMesh() {
  const verts = [
    // 0: beak tip, 1: head crown, 2: chest keel, 3: back ridge, 4: tail base
    { pos: [0.0, 0.04, 1.02], normal: [0.0, 0.35, 0.94], uv: [0.50, 1.00] },
    { pos: [0.0, 0.14, 0.68], normal: [0.0, 0.96, 0.28], uv: [0.50, 0.84] },
    { pos: [0.0, -0.14, 0.28], normal: [0.0, -0.95, 0.30], uv: [0.50, 0.62] },
    { pos: [0.0, 0.12, 0.05], normal: [0.0, 1.00, 0.00], uv: [0.50, 0.52] },
    { pos: [0.0, 0.03, -0.45], normal: [0.0, 0.96, -0.28], uv: [0.50, 0.26] },
    // 5..7: gracefully fanned dove tail feathers
    { pos: [-0.32, 0.06, -0.96], normal: [-0.15, 0.98, -0.12], uv: [0.36, 0.02] },
    { pos: [0.0, 0.08, -1.02], normal: [0.0, 0.99, -0.12], uv: [0.50, 0.00] },
    { pos: [0.32, 0.06, -0.96], normal: [0.15, 0.98, -0.12], uv: [0.64, 0.02] },
    // 8..11: left cambered 2-segment wing (shoulder lead, mid-wing cambered spar, trailing inner, swept wingtip)
    { pos: [-0.16, 0.04, 0.44], normal: [-0.25, 0.94, 0.22], uv: [0.42, 0.72] },
    { pos: [-0.72, 0.13, 0.30], normal: [-0.18, 0.97, 0.14], uv: [0.22, 0.64] },
    { pos: [-0.66, 0.02, -0.24], normal: [-0.15, 0.98, -0.12], uv: [0.24, 0.38] },
    { pos: [-1.42, 0.02, -0.18], normal: [-0.24, 0.96, -0.06], uv: [0.00, 0.44] },
    // 12..15: right cambered 2-segment wing
    { pos: [0.16, 0.04, 0.44], normal: [0.25, 0.94, 0.22], uv: [0.58, 0.72] },
    { pos: [0.72, 0.13, 0.30], normal: [0.18, 0.97, 0.14], uv: [0.78, 0.64] },
    { pos: [0.66, 0.02, -0.24], normal: [0.15, 0.98, -0.12], uv: [0.76, 0.38] },
    { pos: [1.42, 0.02, -0.18], normal: [0.24, 0.96, -0.06], uv: [1.00, 0.44] },
  ];
  const indices = new Uint32Array([
    // Sculpted upper/lower body & head
    0, 8, 1,   0, 1, 12,
    0, 2, 8,   0, 12, 2,
    1, 8, 3,   1, 3, 12,
    2, 4, 8,   2, 12, 4,
    8, 4, 3,   3, 4, 12,
    // Fanned tail
    4, 5, 6,   4, 6, 7,
    // Left cambered gull wing (inner + outer primary feathers)
    8, 9, 3,   3, 9, 10,   3, 10, 4,
    9, 11, 10,
    // Right cambered gull wing
    12, 3, 13,  3, 14, 13,  3, 4, 14,
    13, 14, 15,
  ]);
  return { verts, indices };
}
