// Motion Design Studio: Storyboard Compiler, Fast EDT MSDF Text Atlas & Editorial Media Builder
// Shared by WebGPU live preview, CPU JS fallback, and headless Metal visual tests.

export const BRAND_KITS = [
  {
    id: 'indigo',
    name: 'Electric Indigo',
    primary: [0.35, 0.32, 0.98, 1.0],
    accent: [0.14, 0.85, 0.96, 1.0],
    dark: [0.05, 0.06, 0.14, 1.0],
    bgA: [0.05, 0.07, 0.18, 1.0],
    bgB: [0.17, 0.12, 0.42, 1.0],
    primaryHex: '#5952fa',
    accentHex: '#24d9f5',
  },
  {
    id: 'coral',
    name: 'Editorial Coral',
    primary: [0.96, 0.34, 0.38, 1.0],
    accent: [1.00, 0.76, 0.24, 1.0],
    dark: [0.11, 0.05, 0.10, 1.0],
    bgA: [0.14, 0.05, 0.12, 1.0],
    bgB: [0.42, 0.12, 0.24, 1.0],
    primaryHex: '#f55761',
    accentHex: '#ffc23d',
  },
  {
    id: 'emerald',
    name: 'Emerald Fintech',
    primary: [0.07, 0.74, 0.52, 1.0],
    accent: [0.48, 0.96, 0.42, 1.0],
    dark: [0.03, 0.10, 0.09, 1.0],
    bgA: [0.03, 0.11, 0.10, 1.0],
    bgB: [0.07, 0.28, 0.24, 1.0],
    primaryHex: '#12bd85',
    accentHex: '#7af56b',
  },
  {
    id: 'obsidian',
    name: 'Obsidian Gold',
    primary: [0.92, 0.70, 0.22, 1.0],
    accent: [1.00, 0.88, 0.52, 1.0],
    dark: [0.05, 0.05, 0.06, 1.0],
    bgA: [0.06, 0.06, 0.08, 1.0],
    bgB: [0.20, 0.16, 0.10, 1.0],
    primaryHex: '#ebb338',
    accentHex: '#ffe085',
  },
];

export const TRANSITION_OPTIONS = [
  { id: 'wipe', label: 'Diagonal Wipe' },
  { id: 'zoom', label: 'Kinetic Zoom' },
  { id: 'split', label: 'Shutter Split' },
  { id: 'iris', label: 'Circle Iris' },
  { id: 'dissolve', label: 'Cross Dissolve' },
];

export const EASING_PRESETS = [
  { id: 'spring', label: 'Spring Pop' },
  { id: 'cubic', label: 'Cubic Editorial' },
  { id: 'back', label: 'Overshoot Back' },
  { id: 'bounce', label: 'Playful Bounce' },
];

export function createDefaultStoryboard() {
  return [
    {
      id: 'intro',
      name: 'Kinetic Title',
      duration: 3.6,
      transition: 'wipe',
      badge: 'GPU MOTION ENGINE',
      headline: 'SHIP STUNNING',
      headline2: 'MOTION VIDEOS',
      subtext: '100% PureScript -> Mixed-Stage WGSL',
      accentText: '60 FPS WEBGPU',
    },
    {
      id: 'kpi',
      name: 'KPI & Chart',
      duration: 3.8,
      transition: 'zoom',
      badge: 'LIVE TELEMETRY',
      headline: '98.4%',
      headline2: 'GPU EFFICIENCY',
      subtext: 'Zero-copy @compute keyframes -> instanced vector SDFs',
      accentText: '+142% GROWTH',
    },
    {
      id: 'quote',
      name: 'Pull Quote',
      duration: 3.6,
      transition: 'split',
      badge: 'DESIGN SYSTEM',
      headline: '"Crisp typography,',
      headline2: 'silky frosted glass."',
      subtext: 'Live multi-pass Kawase blur + MSDF curves on GPU',
      accentText: 'CREATIVE STUDIO',
    },
    {
      id: 'media',
      name: 'Media + Lower 3rd',
      duration: 3.6,
      transition: 'iris',
      badge: 'FEATURED SHOWCASE',
      headline: 'ALEX RIVERA',
      headline2: 'HEAD OF MOTION',
      subtext: 'Drop any image here for instant Ken Burns framing',
      accentText: 'LIVE PREVIEW',
    },
    {
      id: 'outro',
      name: 'Brand Outro',
      duration: 3.4,
      transition: 'dissolve',
      badge: 'READY TO EXPORT',
      headline: 'CREATE IN',
      headline2: 'REAL TIME',
      subtext: 'Export 60fps WebM directly from your browser GPU',
      accentText: 'LAUNCH STUDIO ->',
    },
  ];
}

export function hexToRgba(hex, a = 1.0) {
  const h = hex.replace('#', '');
  const r = parseInt(h.slice(0, 2), 16) / 255;
  const g = parseInt(h.slice(2, 4), 16) / 255;
  const b = parseInt(h.slice(4, 6), 16) / 255;
  return [Number.isFinite(r) ? r : 0.4, Number.isFinite(g) ? g : 0.4, Number.isFinite(b) ? b : 0.9, a];
}

export function makeTransitionAdt(id) {
  switch (id) {
    case 'wipe': return { tag: 'TransWipe', value0: 0.32, value1: 0.85 };
    case 'zoom': return { tag: 'TransZoomBlur', value0: 1.15 };
    case 'split': return { tag: 'TransSplitReveal', value0: 0.92 };
    case 'iris': return { tag: 'TransIris' };
    default: return { tag: 'TransCrossDissolve' };
  }
}

function makeEasingAdt(preset, kind = 'primary') {
  if (preset === 'cubic') {
    return kind === 'soft'
      ? { tag: 'EaseCubicBezier', value0: [0.22, 1.0, 0.36, 1.0] }
      : { tag: 'EaseCubicBezier', value0: [0.16, 1.0, 0.30, 1.0] };
  }
  if (preset === 'back') {
    return { tag: 'EaseBack', value0: kind === 'soft' ? 1.1 : 1.75 };
  }
  if (preset === 'bounce') {
    return { tag: 'EaseBounce' };
  }
  // Default: Spring Pop (analytical damped harmonic spring!)
  return kind === 'soft'
    ? { tag: 'EaseSpring', value0: 11.5, value1: 0.78 }
    : { tag: 'EaseSpring', value0: 15.0, value1: 0.56 };
}

// =============================================================================
// 1. ATLAS SLOT MAP (1024x1024 -> 2 cols x 9 rows = 18 crisp 512x112 SDF slots!)
// =============================================================================
// Slide 0 (Intro):  slots 0 (badge), 1 (headline), 2 (headline2), 3 (subtext)
// Slide 1 (KPI):    slots 4 (badge), 5 (headline), 6 (headline2), 7 (accentText)
// Slide 2 (Quote):  slots 8 (headline), 9 (headline2), 10 (subtext), 11 (accentText)
// Slide 3 (Media):  slots 12 (headline), 13 (headline2), 14 (accentText)
// Slide 4 (Outro):  slots 15 (headline + headline2), 16 (accentText CTA), 17 (subtext)
const ATLAS_W = 1024;
const ATLAS_H = 1024;
const SLOT_W = 512;
const SLOT_H = 112;

export function slotUvRect(slotIndex) {
  const col = slotIndex % 2;
  const row = Math.floor(slotIndex / 2);
  const padU = 0.004;
  const padV = 0.003;
  const rowH = SLOT_H / ATLAS_H;
  return [col * 0.5 + padU, row * rowH + padV, 0.5 - padU * 2, rowH - padV * 2];
}

export function getAtlasSlotSpecs(slides) {
  const s0 = slides[0], s1 = slides[1], s2 = slides[2], s3 = slides[3], s4 = slides[4];
  return [
    { text: s0.badge, size: 36, weight: 800, align: 'center' },
    { text: s0.headline, size: 62, weight: 900, align: 'center' },
    { text: s0.headline2, size: 62, weight: 900, align: 'center' },
    { text: s0.subtext, size: 26, weight: 600, align: 'center' },

    { text: s1.badge, size: 34, weight: 800, align: 'center' },
    { text: s1.headline, size: 70, weight: 900, align: 'center' },
    { text: s1.headline2, size: 42, weight: 800, align: 'center' },
    { text: s1.accentText, size: 34, weight: 800, align: 'center' },

    { text: s2.headline, size: 50, weight: 800, align: 'center' },
    { text: s2.headline2, size: 50, weight: 800, align: 'center' },
    { text: s2.subtext, size: 26, weight: 600, align: 'center' },
    { text: s2.accentText, size: 32, weight: 800, align: 'center' },

    { text: s3.headline, size: 48, weight: 900, align: 'left' },
    { text: s3.headline2, size: 32, weight: 700, align: 'left' },
    { text: s3.accentText, size: 32, weight: 800, align: 'center' },

    { text: `${s4.headline} ${s4.headline2}`, size: 54, weight: 900, align: 'center' },
    { text: s4.accentText, size: 38, weight: 900, align: 'center' },
    { text: s4.subtext, size: 26, weight: 600, align: 'center' },
  ];
}

// Fast exact linear-time 1D Felzenszwalb-Huttenlocher squared Euclidean distance transform
function edt1d(f, d, v, z, n) {
  let k = 0;
  v[0] = 0;
  z[0] = -1e20;
  z[1] = 1e20;
  for (let q = 1; q < n; q++) {
    let s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    while (s <= z[k]) {
      k--;
      s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    }
    k++;
    v[k] = q;
    z[k] = s;
    z[k + 1] = 1e20;
  }
  k = 0;
  for (let q = 0; q < n; q++) {
    while (z[k + 1] < q) k++;
    const dx = q - v[k];
    d[q] = dx * dx + f[v[k]];
  }
}

function edt2d(grid, w, h, f, d, v, z) {
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) f[y] = grid[y * w + x];
    edt1d(f, d, v, z, h);
    for (let y = 0; y < h; y++) grid[y * w + x] = d[y];
  }
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) f[x] = grid[row + x];
    edt1d(f, d, v, z, w);
    for (let x = 0; x < w; x++) grid[row + x] = Math.sqrt(d[x]);
  }
}

// Renders crisp 1024x1024 RGB SDF/MSDF Typography Atlas decoded by `Purwgsl.Curves.msdfAlpha`.
// Encodes exact signed distance with subtle subpixel directional offsets in R/G/B so `median3` stays crisp!
export function createTextAtlasBuilder() {
  const SPREAD = 7.0;
  const INF = 1e12;

  const slotCanvas = document.createElement('canvas');
  slotCanvas.width = SLOT_W;
  slotCanvas.height = SLOT_H;
  const sctx = slotCanvas.getContext('2d', { willReadFrequently: true });

  const rgba = new Uint8Array(ATLAS_W * ATLAS_H * 4);
  const maxDim = Math.max(SLOT_W, SLOT_H);
  const f = new Float32Array(maxDim);
  const d = new Float32Array(maxDim);
  const v = new Int32Array(maxDim);
  const z = new Float32Array(maxDim + 1);
  const gridOut = new Float32Array(SLOT_W * SLOT_H);
  const gridIn = new Float32Array(SLOT_W * SLOT_H);
  const prevTexts = new Array(18).fill(null);

  function renderSlot(slotIdx, spec) {
    const key = `${spec.text}|${spec.size}|${spec.weight}|${spec.align}`;
    if (prevTexts[slotIdx] === key) return false;
    prevTexts[slotIdx] = key;

    sctx.clearRect(0, 0, SLOT_W, SLOT_H);
    sctx.fillStyle = '#ffffff';
    sctx.textBaseline = 'middle';
    sctx.textAlign = spec.align || 'center';

    // Auto-fit font size cleanly if user enters a long string
    let fontSize = spec.size;
    const text = (spec.text || ' ').trim() || ' ';
    const maxWidth = SLOT_W - 44;
    while (fontSize > 16) {
      sctx.font = `${spec.weight} ${fontSize}px "Inter", "SF Pro Display", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
      if (sctx.measureText(text).width <= maxWidth) break;
      fontSize -= 2;
    }
    const drawX = spec.align === 'left' ? 24 : SLOT_W * 0.5;
    sctx.fillText(text, drawX, SLOT_H * 0.52);

    const img = sctx.getImageData(0, 0, SLOT_W, SLOT_H).data;
    const n = SLOT_W * SLOT_H;
    for (let i = 0; i < n; i++) {
      const a = img[i * 4 + 3] / 255.0;
      if (a >= 0.5) {
        gridOut[i] = 0.0;
        const frac = (a - 0.5) * 2.0;
        gridIn[i] = frac > 0.99 ? INF : (1.0 - frac) * (1.0 - frac);
      } else {
        gridIn[i] = 0.0;
        const frac = (0.5 - a) * 2.0;
        gridOut[i] = frac > 0.99 ? INF : frac * frac;
      }
    }
    edt2d(gridOut, SLOT_W, SLOT_H, f, d, v, z);
    edt2d(gridIn, SLOT_W, SLOT_H, f, d, v, z);

    const col = slotIdx % 2;
    const row = Math.floor(slotIdx / 2);
    const ox = col * SLOT_W;
    const oy = row * SLOT_H;

    for (let y = 0; y < SLOT_H; y++) {
      for (let x = 0; x < SLOT_W; x++) {
        const i = y * SLOT_W + x;
        // Positive inside glyph, negative outside -> 0.5 on contour
        const sd = gridIn[i] - gridOut[i];
        // Slight directional R/B channel support for MSDF median3 corner crispness
        const xr = Math.min(SLOT_W - 1, x + 1);
        const xl = Math.max(0, x - 1);
        const sdR = sd * 0.88 + (gridIn[y * SLOT_W + xr] - gridOut[y * SLOT_W + xr]) * 0.12;
        const sdB = sd * 0.88 + (gridIn[y * SLOT_W + xl] - gridOut[y * SLOT_W + xl]) * 0.12;
        const enc = (val) => Math.max(0, Math.min(255, Math.round((0.5 + val / (2.0 * SPREAD)) * 255)));
        const dst = ((oy + y) * ATLAS_W + (ox + x)) * 4;
        rgba[dst] = enc(sdR);
        rgba[dst + 1] = enc(sd);
        rgba[dst + 2] = enc(sdB);
        rgba[dst + 3] = 255;
      }
    }
    return true;
  }

  function update(slides) {
    const specs = getAtlasSlotSpecs(slides);
    let dirty = false;
    for (let i = 0; i < specs.length; i++) {
      if (renderSlot(i, specs[i])) dirty = true;
    }
    return { rgba, width: ATLAS_W, height: ATLAS_H, dirty };
  }

  return { update, width: ATLAS_W, height: ATLAS_H };
}

// =============================================================================
// 2. CURATED STUDIO MEDIA TEXTURE + SEAMLESS REPEATING PATTERN IN ALPHA (`tex_1`)
// =============================================================================
// RGB: Rich editorial photography / studio 3D visual (or user-dropped image!) -> sampled with `smp_0` (LinearClamp)
// A:   Seamless repeating geometric editorial dot-grid pattern -> sampled with `smp_1` (LinearRepeat)
export function buildMediaAndPatternRgba(presetIdx, brand, userImage = null) {
  const W = 512, H = 512;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d', { willReadFrequently: true });

  if (userImage) {
    // Center-crop cover fill for user dropped photo
    const scale = Math.max(W / userImage.width, H / userImage.height);
    const dw = userImage.width * scale;
    const dh = userImage.height * scale;
    ctx.drawImage(userImage, (W - dw) * 0.5, (H - dh) * 0.5, dw, dh);
  } else if (presetIdx === 0) {
    // Preset 0: Modern Glass & Neon Studio Architecture visual
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, '#0f172a');
    g.addColorStop(0.5, '#1e1b4b');
    g.addColorStop(1, '#0c4a6e');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    // Glowing studio horizon & sculpted translucent glass rings
    const rad = ctx.createRadialGradient(W * 0.65, H * 0.34, 10, W * 0.65, H * 0.34, 240);
    rad.addColorStop(0, brand.accentHex);
    rad.addColorStop(0.45, brand.primaryHex + '88');
    rad.addColorStop(1, 'transparent');
    ctx.fillStyle = rad;
    ctx.fillRect(0, 0, W, H);
    // Crisp architectural light beams & floating 3D spheres
    for (let i = 0; i < 6; i++) {
      ctx.save();
      ctx.translate(W * (0.18 + i * 0.14), H * (0.72 - (i % 3) * 0.14));
      ctx.rotate(-0.28 + i * 0.08);
      const rg = ctx.createLinearGradient(-40, -120, 40, 120);
      rg.addColorStop(0, 'rgba(255,255,255,0.28)');
      rg.addColorStop(1, 'rgba(255,255,255,0.03)');
      ctx.fillStyle = rg;
      ctx.fillRect(-34, -140, 68, 280);
      ctx.strokeStyle = 'rgba(255,255,255,0.34)';
      ctx.lineWidth = 2;
      ctx.strokeRect(-34, -140, 68, 280);
      ctx.restore();
    }
    const orb = ctx.createRadialGradient(W * 0.35, H * 0.40, 8, W * 0.38, H * 0.44, 92);
    orb.addColorStop(0, '#ffffff');
    orb.addColorStop(0.35, brand.accentHex);
    orb.addColorStop(0.8, brand.primaryHex);
    orb.addColorStop(1, 'rgba(15,23,42,0.0)');
    ctx.fillStyle = orb;
    ctx.beginPath(); ctx.arc(W * 0.38, H * 0.44, 92, 0, Math.PI * 2); ctx.fill();
  } else if (presetIdx === 1) {
    // Preset 1: Warm Sunset Editorial Studio Waves
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, '#4c0519');
    g.addColorStop(0.5, '#be123c');
    g.addColorStop(1, '#f59e0b');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    for (let k = 0; k < 5; k++) {
      ctx.beginPath();
      ctx.moveTo(0, H);
      for (let x = 0; x <= W; x += 16) {
        const y = H * (0.28 + k * 0.13) + Math.sin(x * 0.015 + k * 1.1) * 34;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(W, H);
      ctx.closePath();
      ctx.fillStyle = `rgba(255, 255, 255, ${0.07 + k * 0.03})`;
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,244,214,0.88)';
    ctx.beginPath(); ctx.arc(W * 0.72, H * 0.28, 56, 0, Math.PI * 2); ctx.fill();
  } else {
    // Preset 2: Deep Botanical Emerald Geometric Studio
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, '#022c22');
    g.addColorStop(0.55, '#065f46');
    g.addColorStop(1, '#10b981');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 8; i++) {
      ctx.strokeStyle = `rgba(167, 243, 208, ${0.18 + (i % 3) * 0.10})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(W * 0.5, H * 0.52, 42 + i * 28, i * 0.4, i * 0.4 + Math.PI * 1.35);
      ctx.stroke();
    }
  }

  const imgData = ctx.getImageData(0, 0, W, H).data;
  const rgba = new Uint8Array(imgData.buffer);

  // Encode seamless tileable micro dot-grid + diagonal editorial pattern in Alpha channel!
  const tile = 32;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const fx = ((x % tile) / tile) - 0.5;
      const fy = ((y % tile) / tile) - 0.5;
      const dotDist = Math.hypot(fx, fy);
      const dot = Math.max(0, 1.0 - dotDist / 0.11);
      const diag = Math.abs(((x + y) % 64) - 32) < 1.5 ? 0.35 : 0.0;
      const pat = Math.min(1.0, dot * 0.85 + diag);
      rgba[(y * W + x) * 4 + 3] = Math.round(pat * 255);
    }
  }
  return { rgba, width: W, height: H };
}

// =============================================================================
// 3. DECLARATIVE SLIDE -> PURESCRIPT `Layer` ARRAY COMPILER
// =============================================================================
// Returns `{ layers: Layer[], bgCount: number }` cleanly split into:
//   [0 .. bgCount-1]: Background + Media layers (rendered BEFORE multi-pass Kawase Frosted Glass Blur!)
//   [bgCount .. N-1]: Frosted Glass Cards + Vector Charts + Kinetic MSDF Typography!
export function compileSlideLayers(slide, slideIdx, brand, aspect, easingPreset) {
  const isPortrait = aspect < 0.85;
  const sx = isPortrait ? 0.82 : 1.0;
  const dur = slide.duration;
  const outT = dur - 0.38;

  const white = [1.0, 1.0, 1.0, 1.0];
  const softWhite = [0.88, 0.93, 1.0, 0.92];
  const glassTint = [0.08, 0.10, 0.22, 0.52];
  const glassBorder = [1.0, 1.0, 1.0, 0.32];
  const ePop = makeEasingAdt(easingPreset, 'primary');
  const eSoft = makeEasingAdt(easingPreset, 'soft');
  // Exact 1:1 glyph proportions for 512x112 MSDF atlas slots across 16:9, 9:16, and 1:1
  const SLOT_ASPECT = 512 / 112;
  const textBox = (maxW, maxH) => {
    const a = Math.max(0.25, aspect);
    const wFromH = (maxH * SLOT_ASPECT) / a;
    if (wFromH <= maxW) return [wFromH, maxH];
    return [maxW, (maxW * a) / SLOT_ASPECT];
  };

  const mkLayer = (o) => ({
    pos0: o.pos0 ?? o.pos ?? [0, 0],
    pos1: o.pos1 ?? o.pos ?? [0, 0],
    size0: o.size0 ?? o.size ?? [0.5, 0.2],
    size1: o.size1 ?? o.size ?? [0.5, 0.2],
    rot0: o.rot0 ?? 0.0,
    rot1: o.rot1 ?? 0.0,
    alpha0: o.alpha0 ?? 0.0,
    alpha1: o.alpha1 ?? 1.0,
    tStart: o.tStart ?? 0.0,
    tDur: o.tDur ?? 0.65,
    tOutStart: o.tOutStart ?? outT,
    beatReact: o.beatReact ?? 0.0,
    colorA: o.colorA ?? white,
    colorB: o.colorB ?? brand.accent,
    kind: o.kind,
    easing: o.easing ?? ePop,
    mask: o.mask ?? { tag: 'NoMask' },
    blend: o.blend ?? { tag: 'BlendNormal' },
  });

  // Every slide begins with a vibrant flowing GradientBackdrop (`bg` band!)
  const bg = [];
  const fg = [];

  if (slideIdx === 0) {
    // SLIDE 1: KINETIC TITLE INTRO
    bg.push(mkLayer({
      pos: [0, 0], size: [1.05, 1.05], alpha0: 1.0, alpha1: 1.0, tOutStart: 0.0,
      kind: { tag: 'GradientBackdrop', value0: brand.bgA, value1: brand.bgB, value2: 0.18 },
      easing: { tag: 'EaseLinear' },
    }));
    // Decorative large subtle glowing orbital accent arc in background
    bg.push(mkLayer({
      pos: [0.54, 0.16], size: [0.58 * sx, 0.58 * sx], alpha0: 0.0, alpha1: 0.58, tStart: 0.10, tDur: 1.25, beatReact: 0.55,
      colorA: brand.primary, colorB: brand.accent,
      kind: { tag: 'VectorArc', value0: 0.44 * sx, value1: 0.022, value2: 0.72 },
      easing: eSoft, blend: { tag: 'BlendAdd' },
    }));
    // Frosted Glass Hero Stage Card
    fg.push(mkLayer({
      pos0: [0.0, -0.14], pos1: [0.0, 0.0], size0: [0.78 * sx, 0.62], size1: [0.82 * sx, 0.68],
      tStart: 0.05, tDur: 0.72, colorA: glassTint,
      kind: { tag: 'FrostedGlassCard', value0: 0.075, value1: 0.008, value2: glassBorder },
      easing: eSoft,
    }));
    // Accent Top Badge Pill + Badge Text
    fg.push(mkLayer({
      pos0: [0.0, 0.54], pos1: [0.0, 0.44], size0: [0.14 * sx, 0.06], size1: [0.34 * sx, 0.095],
      tStart: 0.18, tDur: 0.65, beatReact: 0.65,
      colorA: brand.primary, colorB: brand.accent,
      kind: { tag: 'VectorPill', value0: 0.09, value1: 0.005 },
      easing: ePop,
    }));
    fg.push(mkLayer({
      pos0: [0.0, 0.54], pos1: [0.0, 0.44], size: textBox(0.32 * sx, 0.105),
      tStart: 0.22, tDur: 0.60, colorA: white, colorB: white,
      kind: { tag: 'MsdfTextQuad', value0: slotUvRect(0), value1: 5.5 },
      easing: ePop,
    }));
    // Staggered Kinetic Headline Line 1 & Line 2 with Wipe Reveal!
    fg.push(mkLayer({
      pos0: [0.0, 0.06], pos1: [0.0, 0.18], size: textBox(0.75 * sx, 0.24),
      tStart: 0.30, tDur: 0.70, colorA: white, colorB: softWhite,
      kind: { tag: 'MsdfTextQuad', value0: slotUvRect(1), value1: 7.5 },
      easing: ePop, mask: { tag: 'RevealWipe', value0: -1.57, value1: 0.08 },
    }));
    fg.push(mkLayer({
      pos0: [0.0, -0.18], pos1: [0.0, -0.05], size: textBox(0.75 * sx, 0.24),
      tStart: 0.48, tDur: 0.72, colorA: brand.accent, colorB: white,
      kind: { tag: 'MsdfTextQuad', value0: slotUvRect(2), value1: 7.5 },
      easing: ePop, mask: { tag: 'RevealWipe', value0: -1.57, value1: 0.08 },
    }));
    // Animated Quadratic Bezier Accent Swipe Underline (`Purwgsl.Curves.sdQuadBezier`)!
    fg.push(mkLayer({
      pos: [0.0, -0.23], size: [0.54 * sx, 0.10],
      tStart: 0.68, tDur: 0.85, colorA: brand.primary, colorB: brand.accent,
      kind: { tag: 'VectorCurve', value0: [0.0, 0.65], value1: [0.88, -0.25], value2: 0.012 },
      easing: eSoft, blend: { tag: 'BlendAdd' },
    }));
    // Subtitle
    fg.push(mkLayer({
      pos0: [0.0, -0.48], pos1: [0.0, -0.39], size: textBox(0.74 * sx, 0.16),
      tStart: 0.82, tDur: 0.65, colorA: softWhite, colorB: softWhite,
      kind: { tag: 'MsdfTextQuad', value0: slotUvRect(3), value1: 4.5 },
      easing: eSoft,
    }));
  } else if (slideIdx === 1) {
    // SLIDE 2: ANIMATED KPI COUNTER, DONUT RING & GROWTH CHART
    bg.push(mkLayer({
      pos: [0, 0], size: [1.05, 1.05], alpha0: 1.0, alpha1: 1.0, tOutStart: 0.0,
      kind: { tag: 'GradientBackdrop', value0: brand.bgB, value1: brand.bgA, value2: 0.22 },
      easing: { tag: 'EaseLinear' },
    }));
    // Decorative accent pill glow in backdrop for rich Kawase refraction
    bg.push(mkLayer({
      pos: [-0.46, 0.30], size: [0.46 * sx, 0.42], alpha0: 0.0, alpha1: 0.65, tStart: 0.05, tDur: 0.8,
      colorA: brand.primary, colorB: brand.accent,
      kind: { tag: 'VectorPill', value0: 0.35, value1: 0.0 },
      easing: eSoft,
    }));
    // Left Frosted Glass KPI Ring Card & Right Chart Card (with crisp center gutter!)
    const leftX = isPortrait ? 0.0 : -0.46;
    const leftY = isPortrait ? 0.35 : 0.0;
    const rightX = isPortrait ? 0.0 : 0.39;
    const rightY = isPortrait ? -0.36 : 0.0;
    fg.push(mkLayer({
      pos0: [leftX - 0.18, leftY], pos1: [leftX, leftY], size: [isPortrait ? 0.78 : 0.37, isPortrait ? 0.38 : 0.72],
      tStart: 0.08, tDur: 0.68, colorA: glassTint,
      kind: { tag: 'FrostedGlassCard', value0: 0.07, value1: 0.008, value2: glassBorder },
      easing: eSoft,
    }));
    // Animated Circular KPI Donut Ring (sweeps smoothly to 98.4%!)
    fg.push(mkLayer({
      pos: [leftX, leftY + (isPortrait ? 0.02 : 0.06)], size: [0.34 * sx, 0.34 * sx],
      tStart: 0.25, tDur: 1.45, beatReact: 0.45,
      colorA: brand.primary, colorB: brand.accent,
      kind: { tag: 'VectorArc', value0: 0.27 * sx, value1: 0.032 * sx, value2: 0.91 },
      easing: { tag: 'EaseCubicBezier', value0: [0.16, 1.0, 0.30, 1.0] },
    }));
    // Bold KPI Percentage Text inside Ring
    const kpiBox = textBox(0.30 * sx, 0.15);
    fg.push(mkLayer({
      pos0: [leftX, leftY - 0.04], pos1: [leftX, leftY + (isPortrait ? 0.02 : 0.06)],
      size0: [kpiBox[0] * 0.72, kpiBox[1] * 0.72], size1: kpiBox,
      tStart: 0.40, tDur: 0.72, colorA: white, colorB: brand.accent,
      kind: { tag: 'MsdfTextQuad', value0: slotUvRect(5), value1: 7.5 },
      easing: ePop,
    }));
    // Growth Pill Badge below ring
    fg.push(mkLayer({
      pos0: [leftX, leftY - 0.48], pos1: [leftX, leftY - (isPortrait ? 0.25 : 0.45)],
      size: [0.29 * sx, 0.088], tStart: 0.72, tDur: 0.60, beatReact: 0.6,
      colorA: brand.primary, colorB: brand.accent,
      kind: { tag: 'VectorPill', value0: 0.08, value1: 0.004 },
      easing: ePop,
    }));
    fg.push(mkLayer({
      pos0: [leftX, leftY - 0.48], pos1: [leftX, leftY - (isPortrait ? 0.25 : 0.45)],
      size: textBox(0.27 * sx, 0.105), tStart: 0.76, tDur: 0.56, colorA: white, colorB: white,
      kind: { tag: 'MsdfTextQuad', value0: slotUvRect(7), value1: 5.5 },
      easing: ePop,
    }));
    // Right Frosted Glass Chart & Headline Card
    fg.push(mkLayer({
      pos0: [rightX + 0.18, rightY], pos1: [rightX, rightY], size: [isPortrait ? 0.78 : 0.44, isPortrait ? 0.38 : 0.72],
      tStart: 0.16, tDur: 0.70, colorA: glassTint,
      kind: { tag: 'FrostedGlassCard', value0: 0.07, value1: 0.008, value2: glassBorder },
      easing: eSoft,
    }));
    fg.push(mkLayer({
      pos: [rightX, rightY + (isPortrait ? 0.24 : 0.47)], size: textBox(0.38 * sx, 0.115),
      tStart: 0.32, tDur: 0.55, colorA: brand.accent, colorB: brand.accent,
      kind: { tag: 'MsdfTextQuad', value0: slotUvRect(4), value1: 5.5 },
      easing: eSoft,
    }));
    fg.push(mkLayer({
      pos: [rightX, rightY + (isPortrait ? 0.11 : 0.28)], size: textBox(0.40 * sx, 0.16),
      tStart: 0.44, tDur: 0.65, colorA: white, colorB: softWhite,
      kind: { tag: 'MsdfTextQuad', value0: slotUvRect(6), value1: 6.5 },
      easing: ePop,
    }));
    // 3 Rising Animated SDF Bar Chart Columns!
    const bars = [
      { ox: -0.20, h: 0.14, delay: 0.52, col: brand.primary },
      { ox: 0.0, h: 0.22, delay: 0.64, col: brand.primary },
      { ox: 0.20, h: 0.31, delay: 0.76, col: brand.accent },
    ];
    for (const b of bars) {
      const baseY = rightY - (isPortrait ? 0.26 : 0.48);
      fg.push(mkLayer({
        pos0: [rightX + b.ox * sx, baseY],
        pos1: [rightX + b.ox * sx, baseY + b.h],
        size0: [0.062 * sx, 0.015],
        size1: [0.062 * sx, b.h],
        tStart: b.delay, tDur: 0.75, beatReact: 0.35,
        colorA: b.col, colorB: brand.accent,
        kind: { tag: 'VectorPill', value0: 0.025, value1: 0.003 },
        easing: ePop,
      }));
    }
    // Glowing Quadratic Bezier Trend Line soaring over the bar chart!
    fg.push(mkLayer({
      pos: [rightX, rightY - (isPortrait ? 0.10 : 0.18)], size: [0.36 * sx, 0.26],
      tStart: 0.85, tDur: 0.95, colorA: white, colorB: brand.accent,
      kind: { tag: 'VectorCurve', value0: [-0.08, 0.25], value1: [0.85, 0.72], value2: 0.014 },
      easing: eSoft, blend: { tag: 'BlendAdd' },
    }));
  } else if (slideIdx === 2) {
    // SLIDE 3: EDITORIAL PULL QUOTE GLASSMORPHISM CARD
    bg.push(mkLayer({
      pos: [0, 0], size: [1.05, 1.05], alpha0: 1.0, alpha1: 1.0, tOutStart: 0.0,
      kind: { tag: 'GradientBackdrop', value0: brand.bgA, value1: brand.bgB, value2: 0.24 },
      easing: { tag: 'EaseLinear' },
    }));
    // Luminous accent circles behind the frosted card so Kawase glassmorphism shines vividly!
    bg.push(mkLayer({
      pos0: [-0.62, 0.42], pos1: [-0.46, 0.34], size: [0.34 * sx, 0.34 * sx], alpha0: 0.2, alpha1: 0.95,
      tStart: 0.0, tDur: 2.6, colorA: brand.primary, colorB: brand.accent,
      kind: { tag: 'VectorPill', value0: 0.40, value1: 0.0 }, easing: eSoft,
    }));
    bg.push(mkLayer({
      pos0: [0.62, -0.42], pos1: [0.48, -0.30], size: [0.30 * sx, 0.30 * sx], alpha0: 0.2, alpha1: 0.90,
      tStart: 0.0, tDur: 2.6, colorA: brand.accent, colorB: brand.primary,
      kind: { tag: 'VectorPill', value0: 0.40, value1: 0.0 }, easing: eSoft,
    }));
    // Centerpiece Frosted Glass Pull-Quote Card (Circle Iris Reveal!)
    fg.push(mkLayer({
      pos: [0.0, 0.0], size0: [0.76 * sx, 0.56], size1: [0.80 * sx, 0.62],
      tStart: 0.08, tDur: 0.78, colorA: [0.07, 0.08, 0.18, 0.46],
      kind: { tag: 'FrostedGlassCard', value0: 0.09, value1: 0.010, value2: [1.0, 1.0, 1.0, 0.42] },
      easing: eSoft, mask: { tag: 'CircleIris', value0: 0.04 },
    }));
    // Accent Vertical Editorial Stripe Bar
    fg.push(mkLayer({
      pos: [0.0, 0.38], size0: [0.04, 0.014], size1: [0.16 * sx, 0.018],
      tStart: 0.22, tDur: 0.65, colorA: brand.primary, colorB: brand.accent,
      kind: { tag: 'VectorPill', value0: 0.02, value1: 0.0 }, easing: ePop,
    }));
    // Quote Line 1 & Line 2
    fg.push(mkLayer({
      pos0: [0.0, 0.06], pos1: [0.0, 0.18], size: textBox(0.74 * sx, 0.22),
      tStart: 0.30, tDur: 0.70, colorA: white, colorB: white,
      kind: { tag: 'MsdfTextQuad', value0: slotUvRect(8), value1: 7.0 },
      easing: ePop, mask: { tag: 'RevealWipe', value0: 0.0, value1: 0.08 },
    }));
    fg.push(mkLayer({
      pos0: [0.0, -0.15], pos1: [0.0, -0.03], size: textBox(0.74 * sx, 0.22),
      tStart: 0.48, tDur: 0.70, colorA: brand.accent, colorB: white,
      kind: { tag: 'MsdfTextQuad', value0: slotUvRect(9), value1: 7.0 },
      easing: ePop, mask: { tag: 'RevealWipe', value0: 0.0, value1: 0.08 },
    }));
    // Subtext & Attribution Pill
    fg.push(mkLayer({
      pos: [0.0, -0.23], size: textBox(0.70 * sx, 0.14),
      tStart: 0.68, tDur: 0.65, colorA: softWhite, colorB: softWhite,
      kind: { tag: 'MsdfTextQuad', value0: slotUvRect(10), value1: 4.5 }, easing: eSoft,
    }));
    fg.push(mkLayer({
      pos0: [0.0, -0.50], pos1: [0.0, -0.41], size: [0.32 * sx, 0.088],
      tStart: 0.80, tDur: 0.60, beatReact: 0.5,
      colorA: brand.primary, colorB: brand.accent,
      kind: { tag: 'VectorPill', value0: 0.08, value1: 0.004 }, easing: ePop,
    }));
    fg.push(mkLayer({
      pos0: [0.0, -0.50], pos1: [0.0, -0.41], size: textBox(0.30 * sx, 0.105),
      tStart: 0.84, tDur: 0.56, colorA: white, colorB: white,
      kind: { tag: 'MsdfTextQuad', value0: slotUvRect(11), value1: 5.5 }, easing: ePop,
    }));
  } else if (slideIdx === 3) {
    // SLIDE 4: SPLIT MEDIA CARD (KEN BURNS) + BROADCAST LOWER THIRD!
    bg.push(mkLayer({
      pos: [0, 0], size: [1.05, 1.05], alpha0: 1.0, alpha1: 1.0, tOutStart: 0.0,
      kind: { tag: 'GradientBackdrop', value0: brand.bgB, value1: brand.bgA, value2: 0.16 },
      easing: { tag: 'EaseLinear' },
    }));
    // Full-bleed Framed Studio MediaCard with smooth Ken Burns pan/zoom (rendered in bg band so Lower Third blurs it!)
    bg.push(mkLayer({
      pos0: [0.0, 0.08], pos1: [0.0, 0.06], size0: [0.84 * sx, 0.72], size1: [0.86 * sx, 0.76],
      alpha0: 0.0, alpha1: 1.0, tStart: 0.04, tDur: 0.72, colorA: white,
      kind: { tag: 'MediaCard', value0: [0.0, 0.0, 1.0, 1.0], value1: 0.075 },
      easing: eSoft, mask: { tag: 'RevealWipe', value0: 0.25, value1: 0.07 },
    }));
    // Broadcast Lower Third Frosted Glass Bar overlapping bottom-left of MediaCard!
    const ltX = isPortrait ? 0.0 : -0.22;
    const ltW = isPortrait ? 0.78 : 0.56;
    fg.push(mkLayer({
      pos0: [ltX - 0.35, -0.52], pos1: [ltX, -0.52], size: [ltW, 0.22],
      tStart: 0.28, tDur: 0.72, colorA: [0.05, 0.07, 0.16, 0.56],
      kind: { tag: 'FrostedGlassCard', value0: 0.05, value1: 0.008, value2: glassBorder },
      easing: ePop,
    }));
    // Vibrant Vertical Accent Stripe on Left Edge of Lower Third
    fg.push(mkLayer({
      pos0: [ltX - ltW + 0.045, -0.68], pos1: [ltX - ltW + 0.045, -0.52],
      size0: [0.016, 0.02], size1: [0.016, 0.15],
      tStart: 0.38, tDur: 0.58, beatReact: 0.5,
      colorA: brand.primary, colorB: brand.accent,
      kind: { tag: 'VectorPill', value0: 0.014, value1: 0.0 }, easing: ePop,
    }));
    // Speaker / Product Name & Role Text (left-aligned cleanly next to accent stripe)
    const ltNameBox = textBox(ltW * 0.86, 0.16);
    const ltRoleBox = textBox(ltW * 0.86, 0.13);
    const ltTextLeft = ltX - ltW + 0.085;
    fg.push(mkLayer({
      pos0: [ltTextLeft + ltNameBox[0], -0.44], pos1: [ltTextLeft + ltNameBox[0], -0.44], size: ltNameBox,
      tStart: 0.44, tDur: 0.65, colorA: white, colorB: white,
      kind: { tag: 'MsdfTextQuad', value0: slotUvRect(12), value1: 6.5 },
      easing: ePop, mask: { tag: 'RevealWipe', value0: 0.0, value1: 0.06 },
    }));
    fg.push(mkLayer({
      pos0: [ltTextLeft + ltRoleBox[0], -0.59], pos1: [ltTextLeft + ltRoleBox[0], -0.59], size: ltRoleBox,
      tStart: 0.58, tDur: 0.65, colorA: brand.accent, colorB: brand.accent,
      kind: { tag: 'MsdfTextQuad', value0: slotUvRect(13), value1: 5.5 },
      easing: eSoft, mask: { tag: 'RevealWipe', value0: 0.0, value1: 0.06 },
    }));
    // Live Top-Right Pill Badge
    fg.push(mkLayer({
      pos0: [0.64 * sx, 0.72], pos1: [0.56 * sx, 0.62], size: [0.22 * sx, 0.08],
      tStart: 0.40, tDur: 0.60, beatReact: 0.75,
      colorA: brand.primary, colorB: brand.accent,
      kind: { tag: 'VectorPill', value0: 0.06, value1: 0.004 }, easing: ePop,
    }));
    fg.push(mkLayer({
      pos0: [0.64 * sx, 0.72], pos1: [0.56 * sx, 0.62], size: textBox(0.20 * sx, 0.09),
      tStart: 0.44, tDur: 0.56, colorA: white, colorB: white,
      kind: { tag: 'MsdfTextQuad', value0: slotUvRect(14), value1: 5.0 }, easing: ePop,
    }));
  } else {
    // SLIDE 5: BRAND OUTRO & CALL TO ACTION
    bg.push(mkLayer({
      pos: [0, 0], size: [1.05, 1.05], alpha0: 1.0, alpha1: 1.0, tOutStart: 0.0,
      kind: { tag: 'GradientBackdrop', value0: brand.bgA, value1: brand.bgB, value2: 0.25 },
      easing: { tag: 'EaseLinear' },
    }));
    // Double Concentric Animated Orbital Brand Rings!
    bg.push(mkLayer({
      pos: [0, 0.16], size: [0.58 * sx, 0.58 * sx], rot0: -0.6, rot1: 0.4,
      tStart: 0.05, tDur: 1.6, beatReact: 0.6,
      colorA: brand.primary, colorB: brand.accent,
      kind: { tag: 'VectorArc', value0: 0.46 * sx, value1: 0.018, value2: 0.82 },
      easing: eSoft, blend: { tag: 'BlendAdd' },
    }));
    bg.push(mkLayer({
      pos: [0, 0.16], size: [0.46 * sx, 0.46 * sx], rot0: 2.2, rot1: 1.2,
      tStart: 0.14, tDur: 1.4, beatReact: 0.8,
      colorA: brand.accent, colorB: white,
      kind: { tag: 'VectorArc', value0: 0.34 * sx, value1: 0.014, value2: 0.68 },
      easing: eSoft, blend: { tag: 'BlendAdd' },
    }));
    // Frosted Outro Centerpiece Card
    fg.push(mkLayer({
      pos: [0.0, 0.0], size0: [0.72 * sx, 0.48], size1: [0.78 * sx, 0.56],
      tStart: 0.08, tDur: 0.72, colorA: glassTint,
      kind: { tag: 'FrostedGlassCard', value0: 0.085, value1: 0.009, value2: glassBorder },
      easing: ePop,
    }));
    // Big Brand Closing Headline
    fg.push(mkLayer({
      pos0: [0.0, 0.30], pos1: [0.0, 0.21], size: textBox(0.75 * sx, 0.22),
      tStart: 0.20, tDur: 0.70, colorA: white, colorB: brand.accent,
      kind: { tag: 'MsdfTextQuad', value0: slotUvRect(15), value1: 7.5 },
      easing: ePop,
    }));
    // Glowing Spring-Pop CTA Pill Button
    fg.push(mkLayer({
      pos0: [0.0, -0.24], pos1: [0.0, -0.14], size0: [0.22 * sx, 0.07], size1: [0.44 * sx, 0.135],
      tStart: 0.42, tDur: 0.78, beatReact: 0.85,
      colorA: brand.primary, colorB: brand.accent,
      kind: { tag: 'VectorPill', value0: 0.12, value1: 0.006 },
      easing: ePop,
    }));
    fg.push(mkLayer({
      pos0: [0.0, -0.24], pos1: [0.0, -0.14], size: textBox(0.40 * sx, 0.13),
      tStart: 0.48, tDur: 0.70, colorA: white, colorB: white,
      kind: { tag: 'MsdfTextQuad', value0: slotUvRect(16), value1: 6.5 },
      easing: ePop,
    }));
    // Closing Subtext
    fg.push(mkLayer({
      pos: [0.0, -0.39], size: textBox(0.70 * sx, 0.13),
      tStart: 0.68, tDur: 0.65, colorA: softWhite, colorB: softWhite,
      kind: { tag: 'MsdfTextQuad', value0: slotUvRect(17), value1: 4.5 },
      easing: eSoft,
    }));
  }

  return { layers: [...bg, ...fg], bgCount: bg.length };
}
