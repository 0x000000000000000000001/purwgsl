// 3D geometry & CC0 binary pack decoder for the Formula 1 Grand Prix WebGPU demo.
// - `decodeF1Pack(arrayBuffer)`: unpacks `f1-pack.bin` containing 5 high-detail meshes:
//     [0] Sculpted 2026 F1 race car (4,935v / 6,802t)
//     [1] Unique circuit architecture (Start/Finish bridge, Race Control, Pit Garages, 14 Grandstands, Hills)
//     [2] CC0 Poly Haven photogrammetry trackside tree (`island_tree_02`, instanced 96x)
//     [3] Sculpted FIA stadium floodlight tower (instanced 32x)
//     [4] CC0 Poly Haven photogrammetry FIA tire-barrier stack (`old_tyre`, instanced 44x)
// - `buildTrackMesh(segments)`: high-resolution 3D circuit ribbon with beveled raised FIA kerbs.
// - `buildF1CarMesh()` / `buildSceneryBoxMesh()`: procedural fallbacks matching TAST layouts.

export function decodeF1Pack(arrayBuffer) {
  const dv = new DataView(arrayBuffer);
  const magic = String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3));
  if (magic !== 'PWF1') throw new Error(`Invalid f1-pack.bin magic: ${magic}`);
  const meshCount = dv.getUint32(4, true);
  const lengths = [];
  for (let m = 0; m < meshCount; m++) lengths.push(dv.getUint32(8 + m * 4, true));
  let offset = 8 + meshCount * 4;
  const meshes = [];
  const invU16 = 1.0 / 65535.0;
  const invTint = 1.5 / 255.0;

  for (let m = 0; m < meshCount; m++) {
    let o = offset;
    const vc = dv.getUint32(o, true);
    const ic = dv.getUint32(o + 4, true);
    const flags = dv.getUint32(o + 8, true);
    const minX = dv.getFloat32(o + 12, true);
    const minY = dv.getFloat32(o + 16, true);
    const minZ = dv.getFloat32(o + 20, true);
    const maxX = dv.getFloat32(o + 24, true);
    const maxY = dv.getFloat32(o + 28, true);
    const maxZ = dv.getFloat32(o + 32, true);
    const sx = (maxX - minX) / 65535.0;
    const sy = (maxY - minY) / 65535.0;
    const sz = (maxZ - minZ) / 65535.0;
    o += 36;

    const verts = new Array(vc);
    for (let i = 0; i < vc; i++) {
      const px = minX + dv.getUint16(o, true) * sx;
      const py = minY + dv.getUint16(o + 2, true) * sy;
      const pz = minZ + dv.getUint16(o + 4, true) * sz;
      const u = dv.getUint16(o + 6, true) * invU16;
      const v = dv.getUint16(o + 8, true) * invU16;
      const nx = dv.getInt8(o + 10) / 127.0;
      const ny = dv.getInt8(o + 11) / 127.0;
      const nz = dv.getInt8(o + 12) / 127.0;
      const partId = dv.getUint8(o + 13);
      const tr = dv.getUint8(o + 14) * invTint;
      const tg = dv.getUint8(o + 15) * invTint;
      const tb = dv.getUint8(o + 16) * invTint;
      verts[i] = { pos: [px, py, pz], normal: [nx, ny, nz], uv: [u, v], tint: [tr, tg, tb], partId };
      o += 18;
    }
    if (o % 4 !== 0) o += 4 - (o % 4);
    const indices = new Uint32Array(ic);
    if (flags === 0) {
      for (let i = 0; i < ic; i++) indices[i] = dv.getUint16(o + i * 2, true);
    } else {
      for (let i = 0; i < ic; i++) indices[i] = dv.getUint32(o + i * 4, true);
    }
    meshes.push({ verts, indices });
    offset += lengths[m];
  }
  return {
    car: meshes[0],
    architecture: meshes[1],
    tree: meshes[2],
    floodlight: meshes[3],
    tireWall: meshes[4],
  };
}

function pushQuad(verts, indices, p0, p1, p2, p3, n, partId) {
  const base = verts.length;
  verts.push(
    { pos: p0, normal: n, uv: [0.5, 0.5], partId },
    { pos: p1, normal: n, uv: [0.5, 0.5], partId },
    { pos: p2, normal: n, uv: [0.5, 0.5], partId },
    { pos: p3, normal: n, uv: [0.5, 0.5], partId },
  );
  indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
}

function norm3(x, y, z) {
  const l = Math.hypot(x, y, z) || 1;
  return [x / l, y / l, z / l];
}

function addTaperedBox(verts, indices, z0, z1, x0, x1, y0b, y0t, y1b, y1t, partId, cx0 = 0, cx1 = 0) {
  const a = [cx0 - x0, y0b, z0], b = [cx0 + x0, y0b, z0], c = [cx0 + x0, y0t, z0], d = [cx0 - x0, y0t, z0];
  const e = [cx1 - x1, y1b, z1], f = [cx1 + x1, y1b, z1], g = [cx1 + x1, y1t, z1], h = [cx1 - x1, y1t, z1];
  const topN = norm3(0, z1 - z0, -(y1t - y0t));
  const botN = norm3(0, -(z1 - z0), y1b - y0b);
  const rightN = norm3(z1 - z0, 0, -(x1 - x0));
  const leftN = norm3(-(z1 - z0), 0, -(x1 - x0));
  pushQuad(verts, indices, d, c, g, h, topN, partId);
  pushQuad(verts, indices, a, e, f, b, botN, partId);
  pushQuad(verts, indices, b, f, g, c, rightN, partId);
  pushQuad(verts, indices, e, a, d, h, leftN, partId);
  pushQuad(verts, indices, e, f, g, h, [0, 0, 1], partId);
  pushQuad(verts, indices, b, a, d, c, [0, 0, -1], partId);
}

function addBox(verts, indices, cx, cy, cz, sx, sy, sz, partId) {
  const hx = sx * 0.5, hy = sy * 0.5, hz = sz * 0.5;
  addTaperedBox(verts, indices, cz - hz, cz + hz, hx, hx, cy - hy, cy + hy, cy - hy, cy + hy, partId, cx, cx);
}

function addWheelCylinder(verts, indices, cx, cy, cz, radius, width, segs, partId) {
  const hx = width * 0.5;
  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * Math.PI * 2;
    const a1 = ((i + 1) / segs) * Math.PI * 2;
    const y0 = cy + Math.cos(a0) * radius;
    const z0 = cz + Math.sin(a0) * radius;
    const y1 = cy + Math.cos(a1) * radius;
    const z1 = cz + Math.sin(a1) * radius;
    const am = (a0 + a1) * 0.5;
    const n = [0, Math.cos(am), Math.sin(am)];
    pushQuad(verts, indices, [cx - hx, y0, z0], [cx + hx, y0, z0], [cx + hx, y1, z1], [cx - hx, y1, z1], n, partId);

    // Outer & inner sidewalls
    const bOut = verts.length;
    verts.push(
      { pos: [cx + hx, cy, cz], normal: [1, 0, 0], uv: [0.0, 0.5], partId },
      { pos: [cx + hx, y0, z0], normal: [1, 0, 0], uv: [0.9, 0.5], partId },
      { pos: [cx + hx, y1, z1], normal: [1, 0, 0], uv: [0.9, 0.5], partId },
    );
    indices.push(bOut, bOut + 1, bOut + 2);

    const bIn = verts.length;
    verts.push(
      { pos: [cx - hx, cy, cz], normal: [-1, 0, 0], uv: [0.0, 0.5], partId },
      { pos: [cx - hx, y1, z1], normal: [-1, 0, 0], uv: [0.9, 0.5], partId },
      { pos: [cx - hx, y0, z0], normal: [-1, 0, 0], uv: [0.9, 0.5], partId },
    );
    indices.push(bIn, bIn + 1, bIn + 2);
  }
}

export function buildF1CarMesh() {
  const verts = [];
  const indices = [];

  // Part 0: Glossy sculpted F1 bodywork (nose cone, cockpit tub, sidepods, engine cover, shark fin, rear wing beam)
  addTaperedBox(verts, indices, 0.72, 2.58, 0.30, 0.11, 0.18, 0.58, 0.14, 0.24, 0); // Sloped nose cone
  addTaperedBox(verts, indices, -0.42, 0.74, 0.34, 0.31, 0.14, 0.60, 0.16, 0.58, 0); // Cockpit monocoque
  addTaperedBox(verts, indices, -1.72, -0.40, 0.22, 0.34, 0.16, 0.58, 0.15, 0.88, 0); // Engine cover & airbox
  addTaperedBox(verts, indices, -1.85, -0.25, 0.04, 0.13, 0.62, 0.78, 0.84, 1.04, 0); // Dorsal airbox + shark fin
  // Sculpted left & right sidepods (coke-bottle taper toward rear)
  addTaperedBox(verts, indices, -1.35, 0.66, 0.16, 0.28, 0.15, 0.44, 0.15, 0.55, 0, 0.48, 0.56);
  addTaperedBox(verts, indices, -1.35, 0.66, 0.16, 0.28, 0.15, 0.44, 0.15, 0.55, 0, -0.48, -0.56);
  // Rear wing endplates & lower beam
  addBox(verts, indices, 0.0, 0.72, -2.18, 1.24, 0.06, 0.34, 0);
  addBox(verts, indices, 0.63, 0.70, -2.18, 0.05, 0.56, 0.54, 0);
  addBox(verts, indices, -0.63, 0.70, -2.18, 0.05, 0.56, 0.54, 0);

  // Part 1: Woven carbon fiber ground-effect floor, diffuser, front wing, suspension wishbones & Halo
  addBox(verts, indices, 0.0, 0.10, -0.28, 1.56, 0.07, 2.85, 1); // Underfloor
  addBox(verts, indices, 0.0, 0.20, -1.94, 1.18, 0.22, 0.46, 1); // Rear diffuser
  addBox(verts, indices, 0.0, 0.14, 2.38, 2.02, 0.06, 0.48, 1); // Wide front wing main plane
  addBox(verts, indices, 0.0, 0.22, 2.24, 1.94, 0.05, 0.24, 1); // Front wing upper cascade
  addBox(verts, indices, 1.00, 0.25, 2.34, 0.05, 0.30, 0.54, 1); // Front wing right endplate
  addBox(verts, indices, -1.00, 0.25, 2.34, 0.05, 0.30, 0.54, 1); // Front wing left endplate
  // Front & rear suspension wishbones
  addBox(verts, indices, 0.0, 0.34, 1.62, 1.55, 0.05, 0.14, 1);
  addBox(verts, indices, 0.0, 0.36, -1.58, 1.55, 0.06, 0.16, 1);
  // Rear wing swan-neck central pillar
  addBox(verts, indices, 0.0, 0.54, -2.06, 0.08, 0.42, 0.22, 1);
  // Halo cockpit protection structure
  addBox(verts, indices, 0.0, 0.74, 0.58, 0.06, 0.28, 0.08, 1);
  addTaperedBox(verts, indices, -0.15, 0.58, 0.04, 0.04, 0.78, 0.84, 0.84, 0.90, 1, 0.26, 0.04);
  addTaperedBox(verts, indices, -0.15, 0.58, 0.04, 0.04, 0.78, 0.84, 0.84, 0.90, 1, -0.26, -0.04);

  // Part 2: Front steering Pirelli slick tires
  addWheelCylinder(verts, indices, 0.86, 0.35, 1.62, 0.35, 0.36, 14, 2);
  addWheelCylinder(verts, indices, -0.86, 0.35, 1.62, 0.35, 0.36, 14, 2);

  // Part 3: Wide rear Pirelli slick tires
  addWheelCylinder(verts, indices, 0.88, 0.37, -1.58, 0.37, 0.46, 14, 3);
  addWheelCylinder(verts, indices, -0.88, 0.37, -1.58, 0.37, 0.46, 14, 3);

  // Part 4: Animated DRS top rear wing flap (tilts open in @vertex when racer.drs > 0.5)
  addBox(verts, indices, 0.0, 0.89, -2.26, 1.20, 0.11, 0.28, 4);

  // Part 5: Glowing FIA red rear ERS / rain LED light
  addBox(verts, indices, 0.0, 0.35, -2.22, 0.14, 0.22, 0.10, 5);

  // Part 6: Driver metallic helmet inside cockpit
  addBox(verts, indices, 0.0, 0.71, 0.04, 0.28, 0.26, 0.32, 6);
  addBox(verts, indices, 0.0, 0.78, 0.02, 0.24, 0.12, 0.26, 6);

  // Part 7: Grounded under-car contact shadow plate just above tarmac
  pushQuad(
    verts,
    indices,
    [-1.12, 0.04, -2.42],
    [1.12, 0.04, -2.42],
    [1.12, 0.04, 2.66],
    [-1.12, 0.04, 2.66],
    [0, 1, 0],
    7,
  );

  return { verts, indices: new Uint32Array(indices) };
}

export function buildTrackMesh(segments = 600) {
  const verts = [];
  const indices = [];

  function addStrip(latSamples, kind) {
    const cols = latSamples.length;
    const base = verts.length;
    for (let i = 0; i <= segments; i++) {
      const s = i / segments;
      for (let j = 0; j < cols; j++) {
        verts.push({ s, lat: latSamples[j], kind });
      }
    }
    for (let i = 0; i < segments; i++) {
      for (let j = 0; j < cols - 1; j++) {
        const a = base + i * cols + j;
        const b = a + 1;
        const c = a + cols;
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }
  }

  // Main textured motorsport tarmac surface (kind 0)
  addStrip([-10.85, -7.2, -3.6, 0.0, 3.6, 7.2, 10.85], 0);
  // 3D raised beveled red/white FIA apex kerbs along both track borders (kind 5)
  addStrip([-12.40, -12.10, -11.20, -10.84], 5);
  addStrip([10.84, 11.20, 12.10, 12.40], 5);
  // Left & right gravel traps + sloping grass embankment into valley plain (kind 1)
  addStrip([-21.5, -18.6, -15.8, -12.38], 1);
  addStrip([12.38, 15.8, 18.6, 21.5], 1);

  // Expansive flat valley plain underneath the entire circuit (kind 4)
  const gBase = verts.length;
  verts.push(
    { s: -1.0, lat: -1.0, kind: 4 },
    { s: 1.0, lat: -1.0, kind: 4 },
    { s: 1.0, lat: 1.0, kind: 4 },
    { s: -1.0, lat: 1.0, kind: 4 },
  );
  indices.push(gBase, gBase + 1, gBase + 2, gBase, gBase + 2, gBase + 3);

  // Left & right raised corrugated Armco safety barriers (bottom kind 3 @ y=0 -> top kind 2 @ y=1.42)
  function addBarrier(lat) {
    const base = verts.length;
    for (let i = 0; i <= segments; i++) {
      const s = i / segments;
      verts.push({ s, lat, kind: 3 });
      verts.push({ s, lat, kind: 2 });
    }
    for (let i = 0; i < segments; i++) {
      const a = base + i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  addBarrier(-15.8);
  addBarrier(15.8);

  return { verts, indices: new Uint32Array(indices) };
}

export function buildSceneryBoxMesh() {
  const verts = [];
  const indices = [];
  addBox(verts, indices, 0, 0, 0, 1, 1, 1, 1);
  return {
    verts: verts.map((v) => ({ pos: v.pos, normal: v.normal, uv: [0.62, 0.62], tint: [1, 1, 1], partId: 1 })),
    indices: new Uint32Array(indices),
  };
}
