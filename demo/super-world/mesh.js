// 3D mesh pack decoder and particle mesh builder for Super PureScript Kingdom:
// 1. `decodeWorldPack(arrayBuffer)`:
//    Unpacks all 10 high-detail meshes from `world-pack.bin` (`PWSW` magic):
//      0: world      - Static World 1-1 diorama (beveled terrain, brook, pipes, stairs, castle, 12 CC0 trees)
//      1: hero       - Sculpted articulated Switch-style plumber hero (6 articulated partIds)
//      2: goomba     - Sculpted animated mushroom enemy (cap, eyes, brows, tusks, waddling boots)
//      3: qblock     - Plump beveled `?` Question Block
//      4: usedBlock  - Plump beveled Used Bronze Block
//      5: brick      - Plump beveled Terracotta Brick Block
//      6: coin       - Gleaming sculpted Gold Star Coin
//      7: mushroom   - Sculpted Super Mushroom Power-Up
//      8: platform   - Gliding honey-oak moving platform with gold trim
//      9: flag       - End-of-level sliding crimson castle pennant flag
// 2. `buildSparkleMesh()`:
//    Sculpted 3D faceted star / dust puff / brick shard particle mesh for GPU @compute bursts.

const MESH_NAMES = [
  'world',
  'hero',
  'goomba',
  'qblock',
  'usedBlock',
  'brick',
  'coin',
  'mushroom',
  'platform',
  'flag',
];

function decodeChunk(dv, startOff) {
  const vertCount = dv.getUint32(startOff, true);
  const idxCount = dv.getUint32(startOff + 4, true);
  const flags = dv.getUint32(startOff + 8, true);
  const minX = dv.getFloat32(startOff + 12, true);
  const minY = dv.getFloat32(startOff + 16, true);
  const minZ = dv.getFloat32(startOff + 20, true);
  const maxX = dv.getFloat32(startOff + 24, true);
  const maxY = dv.getFloat32(startOff + 28, true);
  const maxZ = dv.getFloat32(startOff + 32, true);

  const sx = (maxX - minX) / 65535.0;
  const sy = (maxY - minY) / 65535.0;
  const sz = (maxZ - minZ) / 65535.0;
  const invU16 = 1.0 / 65535.0;
  const invTint = 1.5 / 255.0;

  const verts = new Array(vertCount);
  let off = startOff + 36;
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

export function decodeWorldPack(arrayBuffer) {
  const dv = new DataView(arrayBuffer);
  const magic = String.fromCharCode(
    dv.getUint8(0),
    dv.getUint8(1),
    dv.getUint8(2),
    dv.getUint8(3),
  );
  if (magic !== 'PWSW') {
    throw new Error(`Invalid world-pack.bin magic: ${magic}`);
  }
  const chunkCount = dv.getUint32(4, true);
  const sizes = new Array(chunkCount);
  for (let i = 0; i < chunkCount; i++) {
    sizes[i] = dv.getUint32(8 + i * 4, true);
  }
  const meshes = {};
  let off = 8 + chunkCount * 4;
  for (let i = 0; i < chunkCount; i++) {
    const name = MESH_NAMES[i] || `mesh_${i}`;
    meshes[name] = decodeChunk(dv, off);
    off += sizes[i];
  }
  return meshes;
}

// Decodes the 14-bone GPU-skinned PBR Hero mesh (`hero-pack.bin`, `PWHR` magic)
// with bit-packed 4x8-bit joint indices (`joints: u32`) and normalized weights (`weights: u32`).
export function decodeHeroPack(arrayBuffer) {
  const dv = new DataView(arrayBuffer);
  const magic = String.fromCharCode(
    dv.getUint8(0),
    dv.getUint8(1),
    dv.getUint8(2),
    dv.getUint8(3),
  );
  if (magic !== 'PWHR') {
    throw new Error(`Invalid hero-pack.bin magic: ${magic}`);
  }
  const vertCount = dv.getUint32(4, true);
  const idxCount = dv.getUint32(8, true);
  const boneCount = dv.getUint32(12, true);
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
    const matId = dv.getUint8(off + 13);
    const joints = dv.getUint32(off + 16, true);
    const weights = dv.getUint32(off + 20, true);
    verts[i] = {
      pos: [px, py, pz],
      normal: [nx, ny, nz],
      uv: [u, v],
      joints,
      weights,
      matId,
    };
    off += 24;
  }
  const indices = new Uint32Array(idxCount);
  for (let i = 0; i < idxCount; i++) {
    indices[i] = dv.getUint16(off + i * 2, true);
  }
  return { verts, indices, boneCount };
}

// Faceted 3D diamond/octahedron particle mesh for GPU @compute coin stars, dust puffs,
// shattered brick chunks, and victory fireworks!
export function buildSparkleMesh() {
  const verts = [];
  const indices = [];

  const dirs = [
    [0, 1, 0],
    [1, 0, 0],
    [0, 0, 1],
    [-1, 0, 0],
    [0, 0, -1],
    [0, -1, 0],
  ];
  const faces = [
    [0, 2, 1],
    [0, 3, 2],
    [0, 4, 3],
    [0, 1, 4],
    [5, 1, 2],
    [5, 2, 3],
    [5, 3, 4],
    [5, 4, 1],
  ];

  for (const [a, b, c] of faces) {
    const pa = dirs[a];
    const pb = dirs[b];
    const pc = dirs[c];
    const ux = pb[0] - pa[0], uy = pb[1] - pa[1], uz = pb[2] - pa[2];
    const vx = pc[0] - pa[0], vy = pc[1] - pa[1], vz = pc[2] - pa[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1.0;
    nx /= len; ny /= len; nz /= len;
    const base = verts.length;
    verts.push(
      { pos: pa, normal: [nx, ny, nz] },
      { pos: pb, normal: [nx, ny, nz] },
      { pos: pc, normal: [nx, ny, nz] },
    );
    indices.push(base, base + 1, base + 2);
  }
  return { verts, indices: new Uint32Array(indices) };
}

// Sculpted 3-blade tapered curved 3D meadow grass tuft (`GrassVertex`: pos, normal, bend in [0..1]).
// 15 vertices / 9 triangles per tuft -> 4,200 instanced tufts render 12,600 swaying interactive blades in 1 draw call!
export function buildGrassTuftMesh() {
  const verts = [];
  const indices = [];
  const bladeConfigs = [
    { ang: 0.0, lean: 0.14, h: 0.44, w: 0.058, ox: -0.04, oz: 0.02 },
    { ang: 2.12, lean: 0.17, h: 0.39, w: 0.052, ox: 0.05, oz: -0.03 },
    { ang: 4.22, lean: 0.12, h: 0.48, w: 0.056, ox: 0.01, oz: 0.05 },
  ];
  for (const cfg of bladeConfigs) {
    const ca = Math.cos(cfg.ang);
    const sa = Math.sin(cfg.ang);
    const rx = ca, rz = -sa;     // blade width axis
    const fx = sa, fz = ca;      // blade outward lean axis
    const base = verts.length;

    const addPt = (side, t) => {
      const w = cfg.w * (1.0 - t * 0.72);
      const y = cfg.h * t;
      const lean = cfg.lean * t * t;
      const px = cfg.ox + rx * (side * w) + fx * lean;
      const py = y;
      const pz = cfg.oz + rz * (side * w) + fz * lean;
      const nx = fx * 0.45 + rx * side * 0.25;
      const ny = 0.85;
      const nz = fz * 0.45 + rz * side * 0.25;
      const nl = Math.hypot(nx, ny, nz) || 1.0;
      verts.push({ pos: [px, py, pz], normal: [nx / nl, ny / nl, nz / nl], bend: t });
    };

    // Root (t=0), Mid (t=0.52), Pointed Tip (t=1.0)
    addPt(-1, 0.0);
    addPt(1, 0.0);
    addPt(-1, 0.52);
    addPt(1, 0.52);
    addPt(0, 1.0);

    indices.push(
      base + 0, base + 1, base + 2,
      base + 1, base + 3, base + 2,
      base + 2, base + 3, base + 4,
    );
  }
  return { verts, indices: new Uint32Array(indices) };
}

// Deterministic placement of ~4,200 GPU-instanced grass tufts across World 1-1 meadows.
// Leaves pipes, staircases, and the Castle limestone apron clean while framing the trail & boots!
export function buildGrassInstances(worldData) {
  const blades = [];
  let rng = 0x51a9c3d7 >>> 0;
  const nextRand = () => {
    rng = (Math.imul(rng, 1664525) + 1013904223) >>> 0;
    return rng / 4294967296.0;
  };

  const castleX = worldData.castleX ?? 117.5;
  const flagX = worldData.flagX ?? 110.5;
  const pipes = worldData.pipes || [];
  const stairs = worldData.stairs || [];

  for (const g of (worldData.grounds || [])) {
    const span = g.x1 - g.x0;
    const count = Math.floor(span * 36);
    for (let i = 0; i < count; i++) {
      const x = g.x0 + 0.35 + nextRand() * Math.max(0.1, span - 0.70);
      // Slight bias toward lush path borders + playful tufts along the center trail for boot bending!
      const u = nextRand();
      let z;
      if (u < 0.36) z = -3.15 + nextRand() * 2.35;      // lush back meadow border
      else if (u < 0.74) z = 0.65 + nextRand() * 2.25;  // lush foreground meadow edge
      else z = -0.80 + nextRand() * 1.45;               // right under the Hero's boots!

      // Keep Castle stone courtyard apron (`x in [111.0..124.2]`) & flagpole stone pedestal clear
      if (x > castleX - 6.6 && x < castleX + 6.6 && z > -3.4 && z < 4.4) continue;
      if (Math.abs(x - flagX) < 1.15 && Math.abs(z) < 1.15) continue;

      // Skip inside warp pipes
      let blocked = false;
      for (const p of pipes) {
        const dx = x - p.x;
        if (dx * dx + z * z < (p.r + 0.42) * (p.r + 0.42)) { blocked = true; break; }
      }
      if (blocked) continue;

      // Skip directly under ground-level stone staircase blocks
      if (Math.abs(z) < 0.85) {
        for (const st of stairs) {
          if (st.y < 1.0 && Math.abs(x - st.x) < 0.62) { blocked = true; break; }
        }
        if (blocked) continue;
      }

      // Slightly shorter soft grass right in the hero walking path so hero boots always read crisply!
      const onPath = Math.abs(z) < 0.68;
      const scale = onPath ? (0.62 + nextRand() * 0.42) : (0.78 + nextRand() * 0.68);
      blades.push({
        pos: [x, g.y - 0.02, z],
        scale,
        yaw: nextRand() * Math.PI * 2.0,
        phase: nextRand() * Math.PI * 2.0,
        kind: nextRand(),
        pad: 0.0,
      });
    }
  }
  return blades;
}
