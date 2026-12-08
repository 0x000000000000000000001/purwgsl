// Procedural 3D supersonic jet aircraft mesh for the Cloud Flight WebGPU demo.
// Local frame: +Z = pointed nose forward, +Y = dorsal up, +X = right wingtip.

function pushQuad(verts, indices, p0, p1, p2, p3, n, partId) {
  const base = verts.length;
  verts.push(
    { pos: p0, normal: n, partId },
    { pos: p1, normal: n, partId },
    { pos: p2, normal: n, partId },
    { pos: p3, normal: n, partId },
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

function addSweptWing(verts, indices, side, rootZ0, rootZ1, tipZ0, tipZ1, rootX, tipX, thick, partId) {
  const s = side;
  const rx = s * rootX, tx = s * tipX;
  const ht = thick * 0.5;
  const rb0 = [rx, -ht, rootZ0], rb1 = [rx, -ht, rootZ1], rt0 = [rx, ht, rootZ0], rt1 = [rx, ht, rootZ1];
  const tb0 = [tx, -ht * 0.45, tipZ0], tb1 = [tx, -ht * 0.45, tipZ1], tt0 = [tx, ht * 0.45, tipZ0], tt1 = [tx, ht * 0.45, tipZ1];
  pushQuad(verts, indices, rt0, rt1, tt1, tt0, [0, 1, 0], partId);
  pushQuad(verts, indices, rb1, rb0, tb0, tb1, [0, -1, 0], partId);
  pushQuad(verts, indices, rb1, rt1, tt1, tb1, norm3(s * 0.35, 0, 1), partId);
  pushQuad(verts, indices, rt0, rb0, tb0, tt0, norm3(s * 0.15, 0, -1), partId);
  pushQuad(verts, indices, tb0, tb1, tt1, tt0, [s, 0, 0], partId);
}

function addVerticalFin(verts, indices, side, baseX, topX, z0, z1, topZ0, topZ1, y0, y1, thick, partId) {
  const ht = thick * 0.5;
  const b0L = [baseX - ht, y0, z0], b1L = [baseX - ht, y0, z1], b0R = [baseX + ht, y0, z0], b1R = [baseX + ht, y0, z1];
  const t0L = [topX - ht * 0.5, y1, topZ0], t1L = [topX - ht * 0.5, y1, topZ1], t0R = [topX + ht * 0.5, y1, topZ0], t1R = [topX + ht * 0.5, y1, topZ1];
  const nL = norm3(-1, (topX - baseX) / (y1 - y0), 0);
  const nR = norm3(1, -(topX - baseX) / (y1 - y0), 0);
  pushQuad(verts, indices, b0R, b1R, t1R, t0R, nR, partId);
  pushQuad(verts, indices, b1L, b0L, t0L, t1L, nL, partId);
  pushQuad(verts, indices, b1L, b1R, t1R, t1L, [0, 0.3, 1], partId);
  pushQuad(verts, indices, b0R, b0L, t0L, t0R, [0, 0, -1], partId);
  pushQuad(verts, indices, t0L, t1L, t1R, t0R, [0, 1, 0], partId);
}

function addAfterburnerCone(verts, indices, cx, cy, zStart, zTip, radius, segs, partId) {
  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * Math.PI * 2;
    const a1 = ((i + 1) / segs) * Math.PI * 2;
    const x0 = cx + Math.cos(a0) * radius, y0 = cy + Math.sin(a0) * radius;
    const x1 = cx + Math.cos(a1) * radius, y1 = cy + Math.sin(a1) * radius;
    const am = (a0 + a1) * 0.5;
    const n = norm3(Math.cos(am), Math.sin(am), -0.35);
    const base = verts.length;
    verts.push(
      { pos: [x0, y0, zStart], normal: n, partId },
      { pos: [x1, y1, zStart], normal: n, partId },
      { pos: [cx, cy, zTip], normal: [0, 0, -1], partId },
    );
    indices.push(base, base + 1, base + 2);
  }
}

export function buildJetMesh() {
  const verts = [];
  const indices = [];

  // Part 0: Sleek supersonic pearl-white/titanium fuselage & swept main delta wings
  addTaperedBox(verts, indices, 3.2, 5.4, 0.42, 0.04, -0.26, 0.28, -0.05, 0.05, 0); // Pointed radome nose
  addTaperedBox(verts, indices, 0.4, 3.2, 0.72, 0.42, -0.36, 0.44, -0.26, 0.28, 0); // Forward cockpit fuselage
  addTaperedBox(verts, indices, -3.9, 0.4, 0.86, 0.72, -0.38, 0.48, -0.36, 0.44, 0); // Mid twin-engine spine
  addTaperedBox(verts, indices, -4.65, -3.9, 0.68, 0.86, -0.32, 0.36, -0.38, 0.48, 0); // Rear engine fairing
  // Swept delta main wings (left & right)
  addSweptWing(verts, indices, 1, -1.75, 1.35, -2.15, -0.65, 0.72, 4.95, 0.16, 0);
  addSweptWing(verts, indices, -1, -1.75, 1.35, -2.15, -0.65, 0.72, 4.95, 0.16, 0);
  // Forward stealth strakes (LERX)
  addSweptWing(verts, indices, 1, 1.15, 2.95, 1.15, 1.95, 0.46, 1.35, 0.10, 0);
  addSweptWing(verts, indices, -1, 1.15, 2.95, 1.15, 1.95, 0.46, 1.35, 0.10, 0);

  // Part 1: Dark stealth side air intakes & twin exhaust jet nozzles
  addTaperedBox(verts, indices, -3.8, 1.4, 0.26, 0.34, -0.34, 0.24, -0.30, 0.20, 1, 0.86, 0.78);
  addTaperedBox(verts, indices, -3.8, 1.4, 0.26, 0.34, -0.34, 0.24, -0.30, 0.20, 1, -0.86, -0.78);
  addTaperedBox(verts, indices, -4.75, -4.05, 0.28, 0.32, -0.24, 0.26, -0.28, 0.30, 1, 0.40, 0.42);
  addTaperedBox(verts, indices, -4.75, -4.05, 0.28, 0.32, -0.24, 0.26, -0.28, 0.30, 1, -0.40, -0.42);

  // Part 2 & 3: Squadron-colored animated ailerons (right = 2, left = 3)
  addSweptWing(verts, indices, 1, -2.35, -1.72, -2.62, -2.12, 1.45, 4.65, 0.11, 2);
  addSweptWing(verts, indices, -1, -2.35, -1.72, -2.62, -2.12, 1.45, 4.65, 0.11, 3);

  // Part 4: Squadron-colored animated rear horizontal tailplanes & twin canted vertical stabilizers
  addSweptWing(verts, indices, 1, -4.55, -3.45, -4.85, -4.05, 0.65, 2.65, 0.10, 4);
  addSweptWing(verts, indices, -1, -4.55, -3.45, -4.85, -4.05, 0.65, 2.65, 0.10, 4);
  addVerticalFin(verts, indices, 1, 0.72, 1.28, -4.45, -2.55, -4.75, -3.65, 0.26, 1.85, 0.11, 4);
  addVerticalFin(verts, indices, -1, -0.72, -1.28, -4.45, -2.55, -4.75, -3.65, 0.26, 1.85, 0.11, 4);

  // Part 5: Twin incandescent pulsing afterburner exhaust cones (animated length in @vertex!)
  addAfterburnerCone(verts, indices, 0.40, 0.01, -4.65, -7.25, 0.24, 12, 5);
  addAfterburnerCone(verts, indices, -0.40, 0.01, -4.65, -7.25, 0.24, 12, 5);

  // Part 6: Glossy gold-tinted supersonic bubble canopy
  addTaperedBox(verts, indices, 1.15, 2.95, 0.36, 0.16, 0.34, 0.88, 0.24, 0.42, 6);
  addTaperedBox(verts, indices, 0.10, 1.15, 0.30, 0.36, 0.36, 0.72, 0.34, 0.88, 6);

  // Part 7 (left red) & Part 8 (right green): Wingtip navigation strobe pods
  addTaperedBox(verts, indices, -2.18, -0.85, 0.08, 0.06, -0.08, 0.10, -0.06, 0.08, 7, -5.02, -5.02);
  addTaperedBox(verts, indices, -2.18, -0.85, 0.08, 0.06, -0.08, 0.10, -0.06, 0.08, 8, 5.02, 5.02);

  return { verts, indices: new Uint32Array(indices) };
}
