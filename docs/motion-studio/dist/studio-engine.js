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
  // Each slide overlaps its neighbors by TRANSITION_DUR (0.68s):
  // [0.00..0.68s] enters smoothly during incoming transition, [0.68..dur-0.68s] solo stage,
  // [dur-0.68..dur] swept away cleanly by outgoing transition!
  return [
    {
      id: 'intro',
      name: 'Kinetic Title',
      duration: 4.3,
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
      duration: 4.5,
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
      duration: 4.3,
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
      duration: 4.3,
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
      duration: 4.1,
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
// 1. ULTRA-HD ATLAS SLOT MAP (2048x2048 -> 2 cols x 9 rows = 18 crisp 1024x224 SDF slots!)
// =============================================================================
// Slide 0 (Intro):  slots 0 (badge), 1 (headline), 2 (headline2), 3 (subtext)
// Slide 1 (KPI):    slots 4 (badge), 5 (headline), 6 (headline2), 7 (accentText)
// Slide 2 (Quote):  slots 8 (headline), 9 (headline2), 10 (subtext), 11 (accentText)
// Slide 3 (Media):  slots 12 (headline), 13 (headline2), 14 (accentText)
// Slide 4 (Outro):  slots 15 (headline + headline2), 16 (accentText CTA), 17 (subtext)
const ATLAS_W = 2048;
const ATLAS_H = 2048;
const SLOT_W = 1024;
const SLOT_H = 224;
const ATLAS_SPREAD = 12.0;

export function slotUvRect(slotIndex) {
  const col = slotIndex % 2;
  const row = Math.floor(slotIndex / 2);
  const padU = 0.002;
  const padV = 0.002;
  const rowH = SLOT_H / ATLAS_H;
  return [col * 0.5 + padU, row * rowH + padV, 0.5 - padU * 2, rowH - padV * 2];
}

export function getAtlasSlotSpecs(slides) {
  const s0 = slides[0], s1 = slides[1], s2 = slides[2], s3 = slides[3], s4 = slides[4];
  return [
    { text: s0.badge, size: 72, weight: 800, align: 'center' },
    { text: s0.headline, size: 126, weight: 900, align: 'center' },
    { text: s0.headline2, size: 126, weight: 900, align: 'center' },
    { text: s0.subtext, size: 52, weight: 600, align: 'center' },

    { text: s1.badge, size: 68, weight: 800, align: 'center' },
    { text: s1.headline, size: 142, weight: 900, align: 'center' },
    { text: s1.headline2, size: 86, weight: 800, align: 'center' },
    { text: s1.accentText, size: 68, weight: 800, align: 'center' },

    { text: s2.headline, size: 104, weight: 800, align: 'center' },
    { text: s2.headline2, size: 104, weight: 800, align: 'center' },
    { text: s2.subtext, size: 52, weight: 600, align: 'center' },
    { text: s2.accentText, size: 64, weight: 800, align: 'center' },

    { text: s3.headline, size: 98, weight: 900, align: 'left' },
    { text: s3.headline2, size: 64, weight: 700, align: 'left' },
    { text: s3.accentText, size: 64, weight: 800, align: 'center' },

    { text: `${s4.headline} ${s4.headline2}`, size: 110, weight: 900, align: 'center' },
    { text: s4.accentText, size: 76, weight: 900, align: 'center' },
    { text: s4.subtext, size: 52, weight: 600, align: 'center' },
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

// Renders Ultra-HD 2048x2048 RGB SDF/MSDF Typography Atlas decoded by `Purwgsl.Curves.msdfAlpha`.
// Uses exact subpixel TinySDF initialization so every glyph edge has unit-slope precision at 1080p+!
export function createTextAtlasBuilder() {
  const SPREAD = ATLAS_SPREAD;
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
  const alphaBuf = new Float32Array(SLOT_W * SLOT_H);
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
    const maxWidth = SLOT_W - 88;
    while (fontSize > 28) {
      sctx.font = `${spec.weight} ${fontSize}px "Inter", "SF Pro Display", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
      if (sctx.measureText(text).width <= maxWidth) break;
      fontSize -= 4;
    }
    const drawX = spec.align === 'left' ? 48 : SLOT_W * 0.5;
    sctx.fillText(text, drawX, SLOT_H * 0.52);

    const img = sctx.getImageData(0, 0, SLOT_W, SLOT_H).data;
    const n = SLOT_W * SLOT_H;
    for (let i = 0; i < n; i++) {
      const a = img[i * 4 + 3] / 255.0;
      alphaBuf[i] = a;
      if (a >= 0.999) {
        gridOut[i] = 0.0;
        gridIn[i] = INF;
      } else if (a <= 0.001) {
        gridOut[i] = INF;
        gridIn[i] = 0.0;
      } else if (a >= 0.5) {
        gridOut[i] = 0.0;
        const dd = a - 0.5;
        gridIn[i] = dd * dd;
      } else {
        gridIn[i] = 0.0;
        const dd = 0.5 - a;
        gridOut[i] = dd * dd;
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
        const a = alphaBuf[i];
        // Exact unit-slope subpixel signed distance (positive inside glyph, 0.0 on contour)
        const inD = gridIn[i] > 0 ? Math.max(0.0, gridIn[i] - (a >= 0.999 ? 0.5 : 0.0)) : 0.0;
        const outD = gridOut[i] > 0 ? Math.max(0.0, gridOut[i] - (a <= 0.001 ? 0.5 : 0.0)) : 0.0;
        const sd = inD - outD;
        const val = Math.max(0, Math.min(255, Math.round((0.5 + sd / (2.0 * SPREAD)) * 255)));
        const dst = ((oy + y) * ATLAS_W + (ox + x)) * 4;
        rgba[dst] = val;
        rgba[dst + 1] = val;
        rgba[dst + 2] = val;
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
  const W = 1024, H = 1024;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d', { willReadFrequently: true });

  if (userImage) {
    // High-quality bicubic center-crop cover fill for user dropped photo
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    const scale = Math.max(W / userImage.width, H / userImage.height);
    const dw = userImage.width * scale;
    const dh = userImage.height * scale;
    ctx.drawImage(userImage, (W - dw) * 0.5, (H - dh) * 0.5, dw, dh);
  } else if (presetIdx === 0) {
    // Preset 0: Ultra-HD 3D Chrome, Volumetric Glass & Studio Light Architecture
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, '#050817');
    g.addColorStop(0.42, '#14113d');
    g.addColorStop(0.75, '#0b2c52');
    g.addColorStop(1, '#040a1a');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    // Twin volumetric studio backlights
    const rad = ctx.createRadialGradient(W * 0.68, H * 0.30, 12, W * 0.68, H * 0.30, 520);
    rad.addColorStop(0, brand.accentHex);
    rad.addColorStop(0.38, brand.primaryHex + '99');
    rad.addColorStop(1, 'transparent');
    ctx.fillStyle = rad;
    ctx.fillRect(0, 0, W, H);
    const rad2 = ctx.createRadialGradient(W * 0.24, H * 0.64, 10, W * 0.24, H * 0.64, 380);
    rad2.addColorStop(0, brand.primaryHex + 'aa');
    rad2.addColorStop(1, 'transparent');
    ctx.fillStyle = rad2;
    ctx.fillRect(0, 0, W, H);
    // Volumetric diagonal studio god-rays
    for (let b = 0; b < 4; b++) {
      ctx.save();
      ctx.translate(W * (0.2 + b * 0.22), 0);
      ctx.rotate(0.35);
      const bg2 = ctx.createLinearGradient(-40, 0, 40, H);
      bg2.addColorStop(0, 'rgba(255,255,255,0.14)');
      bg2.addColorStop(0.6, 'rgba(255,255,255,0.03)');
      bg2.addColorStop(1, 'transparent');
      ctx.fillStyle = bg2;
      ctx.fillRect(-55, -80, 110, H * 1.4);
      ctx.restore();
    }
    // Perspective neon studio floor & luminous horizon glow
    const floorY = H * 0.68;
    const fg = ctx.createLinearGradient(0, floorY, 0, H);
    fg.addColorStop(0, 'rgba(160,230,255,0.22)');
    fg.addColorStop(0.12, 'rgba(14,22,52,0.75)');
    fg.addColorStop(1, 'rgba(4,7,20,0.98)');
    ctx.fillStyle = fg;
    ctx.fillRect(0, floorY, W, H - floorY);
    ctx.strokeStyle = 'rgba(165,243,252,0.24)';
    ctx.lineWidth = 1.6;
    for (let i = -9; i <= 9; i++) {
      ctx.beginPath(); ctx.moveTo(W * 0.5 + i * 42, floorY); ctx.lineTo(W * 0.5 + i * 175, H); ctx.stroke();
    }
    for (let j = 0; j < 8; j++) {
      const y = floorY + Math.pow(j / 7, 1.8) * (H - floorY);
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    }
    // Crisp sculpted floating architectural glass monoliths with specular edges
    for (let i = 0; i < 6; i++) {
      ctx.save();
      ctx.translate(W * (0.14 + i * 0.145), H * (0.50 - (i % 3) * 0.08));
      ctx.rotate(-0.20 + i * 0.055);
      const rg = ctx.createLinearGradient(-72, -250, 72, 250);
      rg.addColorStop(0, 'rgba(255,255,255,0.38)');
      rg.addColorStop(0.35, 'rgba(255,255,255,0.10)');
      rg.addColorStop(1, 'rgba(255,255,255,0.02)');
      ctx.fillStyle = rg;
      ctx.beginPath(); ctx.roundRect(-58, -250, 116, 500, 20); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.52)';
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.restore();
    }
    // Floating 3D studio chrome/glass centerpiece sphere + softbox reflection + glowing floor reflection
    const ox = W * 0.54, oy = H * 0.40, or = 168;
    // Mirrored reflection on studio floor
    const refl = ctx.createRadialGradient(ox, floorY + 82, 8, ox, floorY + 82, 165);
    refl.addColorStop(0, brand.accentHex + '66');
    refl.addColorStop(1, 'transparent');
    ctx.fillStyle = refl;
    ctx.fillRect(ox - 170, floorY, 340, 220);
    // Back half of Saturn orbital neon ring
    ctx.save();
    ctx.translate(ox, oy); ctx.rotate(-0.28); ctx.scale(1.0, 0.30);
    ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 10;
    ctx.beginPath(); ctx.arc(0, 0, or * 1.48, Math.PI, Math.PI * 2); ctx.stroke();
    ctx.restore();
    // Main sphere shading
    const orb = ctx.createRadialGradient(ox - 58, oy - 58, 12, ox, oy, or);
    orb.addColorStop(0, '#ffffff');
    orb.addColorStop(0.24, brand.accentHex);
    orb.addColorStop(0.70, brand.primaryHex);
    orb.addColorStop(0.95, '#0b102c');
    orb.addColorStop(1, 'rgba(9,14,36,0.0)');
    ctx.fillStyle = orb;
    ctx.beginPath(); ctx.arc(ox, oy, or, 0, Math.PI * 2); ctx.fill();
    // Studio softbox reflection patch on sphere
    ctx.save();
    ctx.translate(ox - 56, oy - 62); ctx.rotate(-0.45);
    ctx.fillStyle = 'rgba(255,255,255,0.72)';
    ctx.beginPath(); ctx.ellipse(0, 0, 38, 16, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    // Front half of glowing Saturn orbital ring wrapping cleanly over the sphere!
    ctx.save();
    ctx.translate(ox, oy); ctx.rotate(-0.28); ctx.scale(1.0, 0.30);
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 8; ctx.shadowColor = brand.accentHex; ctx.shadowBlur = 24;
    ctx.beginPath(); ctx.arc(0, 0, or * 1.48, 0.05, Math.PI - 0.05); ctx.stroke();
    ctx.restore();
    // Floating luminous bokeh stars
    const stars = [[0.18, 0.22, 16], [0.84, 0.20, 22], [0.78, 0.56, 14], [0.28, 0.36, 11], [0.88, 0.44, 18]];
    for (const [sx2, sy2, sr] of stars) {
      const sg = ctx.createRadialGradient(W * sx2, H * sy2, 1, W * sx2, H * sy2, sr);
      sg.addColorStop(0, 'rgba(255,255,255,0.92)');
      sg.addColorStop(0.4, brand.accentHex + '88');
      sg.addColorStop(1, 'transparent');
      ctx.fillStyle = sg;
      ctx.beginPath(); ctx.arc(W * sx2, H * sy2, sr, 0, Math.PI * 2); ctx.fill();
    }
  } else if (presetIdx === 1) {
    // Preset 1: High-Definition Warm Sunset Editorial Dunes & Golden Sun
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, '#3b0418');
    g.addColorStop(0.48, '#be123c');
    g.addColorStop(1, '#f59e0b');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    const sunG = ctx.createRadialGradient(W * 0.72, H * 0.28, 12, W * 0.72, H * 0.28, 220);
    sunG.addColorStop(0, '#fffbeb');
    sunG.addColorStop(0.45, 'rgba(253,224,71,0.85)');
    sunG.addColorStop(1, 'rgba(245,158,11,0)');
    ctx.fillStyle = sunG;
    ctx.beginPath(); ctx.arc(W * 0.72, H * 0.28, 220, 0, Math.PI * 2); ctx.fill();
    for (let k = 0; k < 6; k++) {
      ctx.beginPath();
      ctx.moveTo(0, H);
      for (let x = 0; x <= W; x += 16) {
        const y = H * (0.34 + k * 0.11) + Math.sin(x * 0.008 + k * 1.15) * 62 + Math.cos(x * 0.004 - k) * 26;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(W, H);
      ctx.closePath();
      const wg = ctx.createLinearGradient(0, H * (0.3 + k * 0.1), 0, H);
      wg.addColorStop(0, `rgba(255, 240, 220, ${0.14 + k * 0.025})`);
      wg.addColorStop(1, `rgba(45, 5, 22, ${0.22 + k * 0.07})`);
      ctx.fillStyle = wg;
      ctx.fill();
    }
  } else {
    // Preset 2: High-Definition Botanical Emerald Geometric Studio
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, '#02241c');
    g.addColorStop(0.55, '#065f46');
    g.addColorStop(1, '#10b981');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    const cg = ctx.createRadialGradient(W * 0.5, H * 0.5, 24, W * 0.5, H * 0.5, 420);
    cg.addColorStop(0, 'rgba(167,243,208,0.45)');
    cg.addColorStop(1, 'transparent');
    ctx.fillStyle = cg;
    ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 10; i++) {
      ctx.strokeStyle = `rgba(167, 243, 208, ${0.20 + (i % 3) * 0.12})`;
      ctx.lineWidth = 4.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(W * 0.5, H * 0.5, 76 + i * 44, i * 0.45, i * 0.45 + Math.PI * 1.38);
      ctx.stroke();
    }
  }

  const imgData = ctx.getImageData(0, 0, W, H).data;
  const rgba = new Uint8Array(imgData.buffer);

  // Encode ultra-crisp seamless tileable micro dot-grid in Alpha channel (`smp_1` LinearRepeat)!
  const tile = 64;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const fx = ((x % tile) / tile) - 0.5;
      const fy = ((y % tile) / tile) - 0.5;
      const dotDist = Math.hypot(fx, fy);
      const dot = Math.max(0, 1.0 - dotDist / 0.065);
      const cross = (Math.abs(fx) < 0.015 && Math.abs(fy) < 0.16) || (Math.abs(fy) < 0.015 && Math.abs(fx) < 0.16) ? 0.25 : 0.0;
      const pat = Math.min(1.0, dot * 0.9 + cross);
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
  // Keep layers crisp & full-alpha while fsTransition sweeps the slide out cleanly!
  const outT = 0.0;

  const white = [1.0, 1.0, 1.0, 1.0];
  const softWhite = [0.88, 0.93, 1.0, 0.92];
  const glassTint = [0.08, 0.10, 0.22, 0.52];
  const glassBorder = [1.0, 1.0, 1.0, 0.32];
  const ePop = makeEasingAdt(easingPreset, 'primary');
  const eSoft = makeEasingAdt(easingPreset, 'soft');
  // Exact 1:1 glyph proportions for 1024x224 Ultra-HD MSDF slots across 16:9 (2K), 9:16, and 1:1
  const SLOT_ASPECT = SLOT_W / SLOT_H;
  const targetCanvasW = isPortrait ? 1440 : (aspect < 1.25 ? 1920 : 2560);
  const textBox = (maxW, maxH) => {
    const a = Math.max(0.25, aspect);
    const wFromH = (maxH * SLOT_ASPECT) / a;
    if (wFromH <= maxW) return [wFromH, maxH];
    return [maxW, (maxW * a) / SLOT_ASPECT];
  };
  // Exact 1.15-screen-pixel AA pxRange derived from 2 * ATLAS_SPREAD * (screenQuadW / SLOT_W)!
  const msdfRange = (boxW) => Math.max(12.0, (2.0 * ATLAS_SPREAD * ((boxW * targetCanvasW) / SLOT_W)) / 1.15);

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
    // SLIDE 1: KEYNOTE KINETIC TITLE INTRO (Dual Counter-Rotating Rings + Luminous Orbs + Comet Bezier!)
    bg.push(mkLayer({
      pos: [0, 0], size: [1.05, 1.05], alpha0: 1.0, alpha1: 1.0, tOutStart: 0.0,
      kind: { tag: 'GradientBackdrop', value0: brand.bgA, value1: brand.bgB, value2: 0.22 },
      easing: { tag: 'EaseLinear' },
    }));
    // Vivid refraction orbs positioned behind corners of the frosted glass stage
    bg.push(mkLayer({
      pos0: [-0.72, 0.48], pos1: [-0.56, 0.36], size: [0.34 * sx, 0.34 * sx], alpha0: 0.1, alpha1: 0.85,
      tStart: 0.0, tDur: 2.2, beatReact: 0.45, colorA: brand.primary, colorB: brand.accent,
      kind: { tag: 'VectorPill', value0: 0.42, value1: 0.0 }, easing: eSoft,
    }));
    bg.push(mkLayer({
      pos0: [0.76, -0.42], pos1: [0.58, -0.28], size: [0.28 * sx, 0.28 * sx], alpha0: 0.1, alpha1: 0.80,
      tStart: 0.05, tDur: 2.4, beatReact: 0.50, colorA: brand.accent, colorB: white,
      kind: { tag: 'VectorPill', value0: 0.42, value1: 0.0 }, easing: eSoft,
    }));
    // Dual counter-rotating precision orbital rings framing the hero stage
    bg.push(mkLayer({
      pos: [0.56, 0.22], size: [0.62 * sx, 0.62 * sx], rot0: -0.45, rot1: 0.35,
      alpha0: 0.0, alpha1: 0.72, tStart: 0.08, tDur: 1.65, beatReact: 0.55,
      colorA: brand.primary, colorB: brand.accent,
      kind: { tag: 'VectorArc', value0: 0.46 * sx, value1: 0.018, value2: 0.76 },
      easing: eSoft, blend: { tag: 'BlendAdd' },
    }));
    bg.push(mkLayer({
      pos: [-0.58, -0.26], size: [0.46 * sx, 0.46 * sx], rot0: 2.1, rot1: 1.1,
      alpha0: 0.0, alpha1: 0.55, tStart: 0.18, tDur: 1.55, beatReact: 0.45,
      colorA: brand.accent, colorB: white,
      kind: { tag: 'VectorArc', value0: 0.34 * sx, value1: 0.014, value2: 0.62 },
      easing: eSoft, blend: { tag: 'BlendAdd' },
    }));
    // Frosted Glass Hero Stage Card (Prismatic chromatic Kawase glass + animated shimmer!)
    fg.push(mkLayer({
      pos0: [0.0, -0.14], pos1: [0.0, 0.0], size0: [0.79 * sx, 0.64], size1: [0.84 * sx, 0.70],
      tStart: 0.05, tDur: 0.72, colorA: [0.06, 0.08, 0.18, 0.48],
      kind: { tag: 'FrostedGlassCard', value0: 0.08, value1: 0.008, value2: [1.0, 1.0, 1.0, 0.42] },
      easing: eSoft,
    }));
    // Sleek corner kinetic accent bars framing the card top-left & bottom-right
    fg.push(mkLayer({
      pos0: [-0.66 * sx, 0.56], pos1: [-0.62 * sx, 0.56], size0: [0.01, 0.008], size1: [0.11 * sx, 0.010],
      tStart: 0.25, tDur: 0.60, colorA: brand.accent, colorB: white,
      kind: { tag: 'VectorPill', value0: 0.01, value1: 0.0 }, easing: ePop, blend: { tag: 'BlendAdd' },
    }));
    fg.push(mkLayer({
      pos0: [0.66 * sx, -0.56], pos1: [0.62 * sx, -0.56], size0: [0.01, 0.008], size1: [0.11 * sx, 0.010],
      tStart: 0.32, tDur: 0.60, colorA: brand.primary, colorB: brand.accent,
      kind: { tag: 'VectorPill', value0: 0.01, value1: 0.0 }, easing: ePop, blend: { tag: 'BlendAdd' },
    }));
    // Accent Top Badge Pill + Badge Text
    fg.push(mkLayer({
      pos0: [0.0, 0.56], pos1: [0.0, 0.46], size0: [0.14 * sx, 0.06], size1: [0.35 * sx, 0.095],
      tStart: 0.16, tDur: 0.65, beatReact: 0.65,
      colorA: brand.primary, colorB: brand.accent,
      kind: { tag: 'VectorPill', value0: 0.09, value1: 0.005 },
      easing: ePop,
    }));
    const s0Badge = textBox(0.32 * sx, 0.105);
    fg.push(mkLayer({
      pos0: [0.0, 0.56], pos1: [0.0, 0.46], size: s0Badge,
      tStart: 0.20, tDur: 0.60, colorA: white, colorB: white,
      kind: { tag: 'MsdfTextQuad', value0: slotUvRect(0), value1: msdfRange(s0Badge[0]) },
      easing: ePop,
    }));
    // Staggered Kinetic Headline Line 1 & Line 2 with Wipe Reveal!
    const s0Head = textBox(0.77 * sx, 0.25);
    fg.push(mkLayer({
      pos0: [0.0, 0.06], pos1: [0.0, 0.19], size: s0Head,
      tStart: 0.28, tDur: 0.70, colorA: white, colorB: softWhite,
      kind: { tag: 'MsdfTextQuad', value0: slotUvRect(1), value1: msdfRange(s0Head[0]) },
      easing: ePop, mask: { tag: 'RevealWipe', value0: -1.57, value1: 0.07 },
    }));
    fg.push(mkLayer({
      pos0: [0.0, -0.18], pos1: [0.0, -0.05], size: s0Head,
      tStart: 0.44, tDur: 0.72, colorA: brand.accent, colorB: white,
      kind: { tag: 'MsdfTextQuad', value0: slotUvRect(2), value1: msdfRange(s0Head[0]) },
      easing: ePop, mask: { tag: 'RevealWipe', value0: -1.57, value1: 0.07 },
    }));
    // Animated Comet-Tipped Quadratic Bezier Accent Swipe (`Purwgsl.Curves.sdQuadBezier`)!
    fg.push(mkLayer({
      pos: [0.0, -0.24], size: [0.58 * sx, 0.11],
      tStart: 0.62, tDur: 0.90, colorA: brand.primary, colorB: brand.accent,
      kind: { tag: 'VectorCurve', value0: [0.0, 0.68], value1: [0.88, -0.22], value2: 0.011 },
      easing: eSoft, blend: { tag: 'BlendAdd' },
    }));
    // Subtitle
    const s0Sub = textBox(0.74 * sx, 0.155);
    fg.push(mkLayer({
      pos0: [0.0, -0.49], pos1: [0.0, -0.41], size: s0Sub,
      tStart: 0.78, tDur: 0.65, colorA: softWhite, colorB: softWhite,
      kind: { tag: 'MsdfTextQuad', value0: slotUvRect(3), value1: msdfRange(s0Sub[0]) },
      easing: eSoft,
    }));
  } else if (slideIdx === 1) {
    // SLIDE 2: KEYNOTE KPI TELEMETRY, DUAL CONCENTRIC RINGS & 5-BAR GROWTH ANALYTICS
    bg.push(mkLayer({
      pos: [0, 0], size: [1.05, 1.05], alpha0: 1.0, alpha1: 1.0, tOutStart: 0.0,
      kind: { tag: 'GradientBackdrop', value0: brand.bgB, value1: brand.bgA, value2: 0.24 },
      easing: { tag: 'EaseLinear' },
    }));
    // Dual luminous refraction spheres behind left & right glass cards
    bg.push(mkLayer({
      pos0: [-0.58, 0.42], pos1: [-0.46, 0.28], size: [0.42 * sx, 0.42 * sx], alpha0: 0.0, alpha1: 0.72,
      tStart: 0.04, tDur: 1.2, beatReact: 0.45, colorA: brand.primary, colorB: brand.accent,
      kind: { tag: 'VectorPill', value0: 0.42, value1: 0.0 }, easing: eSoft,
    }));
    bg.push(mkLayer({
      pos0: [0.64, -0.44], pos1: [0.48, -0.26], size: [0.36 * sx, 0.36 * sx], alpha0: 0.0, alpha1: 0.68,
      tStart: 0.10, tDur: 1.3, beatReact: 0.45, colorA: brand.accent, colorB: brand.primary,
      kind: { tag: 'VectorPill', value0: 0.42, value1: 0.0 }, easing: eSoft,
    }));
    // Left Frosted Glass KPI Ring Card & Right Chart Card (with crisp center gutter!)
    const leftX = isPortrait ? 0.0 : -0.46;
    const leftY = isPortrait ? 0.35 : 0.0;
    const rightX = isPortrait ? 0.0 : 0.39;
    const rightY = isPortrait ? -0.36 : 0.0;
    fg.push(mkLayer({
      pos0: [leftX - 0.18, leftY], pos1: [leftX, leftY], size: [isPortrait ? 0.78 : 0.37, isPortrait ? 0.38 : 0.74],
      tStart: 0.06, tDur: 0.68, colorA: [0.06, 0.09, 0.18, 0.48],
      kind: { tag: 'FrostedGlassCard', value0: 0.075, value1: 0.008, value2: [1.0, 1.0, 1.0, 0.42] },
      easing: eSoft,
    }));
    // Outer delicate counter-rotating precision telemetry halo ring!
    fg.push(mkLayer({
      pos: [leftX, leftY + (isPortrait ? 0.02 : 0.08)], size: [0.44 * sx, 0.44 * sx], rot0: 1.4, rot1: -0.3,
      alpha0: 0.0, alpha1: 0.45, tStart: 0.18, tDur: 1.85,
      colorA: brand.accent, colorB: white,
      kind: { tag: 'VectorArc', value0: 0.36 * sx, value1: 0.007 * sx, value2: 0.64 },
      easing: eSoft, blend: { tag: 'BlendAdd' },
    }));
    // Main Animated Circular KPI Donut Ring with 24 precision ticks & incandescent tip!
    fg.push(mkLayer({
      pos: [leftX, leftY + (isPortrait ? 0.02 : 0.08)], size: [0.35 * sx, 0.35 * sx],
      tStart: 0.24, tDur: 1.45, beatReact: 0.45,
      colorA: brand.primary, colorB: brand.accent,
      kind: { tag: 'VectorArc', value0: 0.275 * sx, value1: 0.032 * sx, value2: 0.91 },
      easing: { tag: 'EaseCubicBezier', value0: [0.16, 1.0, 0.30, 1.0] },
    }));
    // Bold KPI Percentage Text inside Ring
    const kpiBox = textBox(0.30 * sx, 0.15);
    fg.push(mkLayer({
      pos0: [leftX, leftY - 0.04], pos1: [leftX, leftY + (isPortrait ? 0.02 : 0.08)],
      size0: [kpiBox[0] * 0.72, kpiBox[1] * 0.72], size1: kpiBox,
      tStart: 0.38, tDur: 0.72, colorA: white, colorB: brand.accent,
      kind: { tag: 'MsdfTextQuad', value0: slotUvRect(5), value1: msdfRange(kpiBox[0]) },
      easing: ePop,
    }));
    // Growth Pill Badge below ring
    fg.push(mkLayer({
      pos0: [leftX, leftY - 0.50], pos1: [leftX, leftY - (isPortrait ? 0.25 : 0.46)],
      size: [0.29 * sx, 0.088], tStart: 0.70, tDur: 0.60, beatReact: 0.65,
      colorA: brand.primary, colorB: brand.accent,
      kind: { tag: 'VectorPill', value0: 0.08, value1: 0.004 },
      easing: ePop,
    }));
    const s1Pill = textBox(0.27 * sx, 0.105);
    fg.push(mkLayer({
      pos0: [leftX, leftY - 0.50], pos1: [leftX, leftY - (isPortrait ? 0.25 : 0.46)],
      size: s1Pill, tStart: 0.74, tDur: 0.56, colorA: white, colorB: white,
      kind: { tag: 'MsdfTextQuad', value0: slotUvRect(7), value1: msdfRange(s1Pill[0]) },
      easing: ePop,
    }));
    // Right Frosted Glass Chart & Headline Card
    fg.push(mkLayer({
      pos0: [rightX + 0.18, rightY], pos1: [rightX, rightY], size: [isPortrait ? 0.78 : 0.44, isPortrait ? 0.38 : 0.74],
      tStart: 0.14, tDur: 0.70, colorA: [0.06, 0.09, 0.18, 0.48],
      kind: { tag: 'FrostedGlassCard', value0: 0.075, value1: 0.008, value2: [1.0, 1.0, 1.0, 0.42] },
      easing: eSoft,
    }));
    // Live pulsing status dot beside header
    fg.push(mkLayer({
      pos: [rightX - 0.24 * sx, rightY + (isPortrait ? 0.24 : 0.48)], size: [0.015 * sx, 0.024],
      tStart: 0.28, tDur: 0.45, beatReact: 1.5, colorA: brand.accent, colorB: white,
      kind: { tag: 'VectorPill', value0: 0.03, value1: 0.0 }, easing: ePop, blend: { tag: 'BlendAdd' },
    }));
    const s1Badge = textBox(0.38 * sx, 0.115);
    fg.push(mkLayer({
      pos: [rightX, rightY + (isPortrait ? 0.24 : 0.48)], size: s1Badge,
      tStart: 0.30, tDur: 0.55, colorA: brand.accent, colorB: brand.accent,
      kind: { tag: 'MsdfTextQuad', value0: slotUvRect(4), value1: msdfRange(s1Badge[0]) },
      easing: eSoft,
    }));
    const s1Title = textBox(0.40 * sx, 0.16);
    fg.push(mkLayer({
      pos: [rightX, rightY + (isPortrait ? 0.11 : 0.30)], size: s1Title,
      tStart: 0.42, tDur: 0.65, colorA: white, colorB: softWhite,
      kind: { tag: 'MsdfTextQuad', value0: slotUvRect(6), value1: msdfRange(s1Title[0]) },
      easing: ePop,
    }));
    // Crisp chart horizontal baseline rule
    const baseY = rightY - (isPortrait ? 0.26 : 0.49);
    fg.push(mkLayer({
      pos: [rightX, baseY - 0.012], size0: [0.04, 0.004], size1: [0.36 * sx, 0.004],
      tStart: 0.46, tDur: 0.55, colorA: [1.0, 1.0, 1.0, 0.38], colorB: brand.accent,
      kind: { tag: 'VectorPill', value0: 0.005, value1: 0.0 }, easing: eSoft,
    }));
    // 5 Staggered Rising Analytical SDF Bar Columns!
    const bars = [
      { ox: -0.26, h: 0.11, delay: 0.48, col: brand.primary },
      { ox: -0.13, h: 0.16, delay: 0.56, col: brand.primary },
      { ox: 0.00,  h: 0.21, delay: 0.64, col: brand.primary },
      { ox: 0.13,  h: 0.27, delay: 0.72, col: brand.accent },
      { ox: 0.26,  h: 0.34, delay: 0.80, col: brand.accent },
    ];
    for (const b of bars) {
      fg.push(mkLayer({
        pos0: [rightX + b.ox * sx, baseY],
        pos1: [rightX + b.ox * sx, baseY + b.h],
        size0: [0.044 * sx, 0.012],
        size1: [0.044 * sx, b.h],
        tStart: b.delay, tDur: 0.75, beatReact: 0.35,
        colorA: b.col, colorB: brand.accent,
        kind: { tag: 'VectorPill', value0: 0.022, value1: 0.003 },
        easing: ePop,
      }));
    }
    // Glowing Comet-Tipped Exponential Growth Bezier Curve soaring cleanly over all 5 bars!
    fg.push(mkLayer({
      pos: [rightX, rightY - (isPortrait ? 0.08 : 0.14)], size: [0.38 * sx, 0.29],
      tStart: 0.86, tDur: 1.05, colorA: white, colorB: brand.accent,
      kind: { tag: 'VectorCurve', value0: [0.18, -0.42], value1: [0.88, 0.82], value2: 0.011 },
      easing: eSoft, blend: { tag: 'BlendAdd' },
    }));
  } else if (slideIdx === 2) {
    // SLIDE 3: EDITORIAL PULL QUOTE GLASSMORPHISM CARD (Luxury Magazine Aesthetic!)
    bg.push(mkLayer({
      pos: [0, 0], size: [1.05, 1.05], alpha0: 1.0, alpha1: 1.0, tOutStart: 0.0,
      kind: { tag: 'GradientBackdrop', value0: brand.bgA, value1: brand.bgB, value2: 0.25 },
      easing: { tag: 'EaseLinear' },
    }));
    // Luminous accent spheres & large rotating editorial framing arc behind the frosted card
    bg.push(mkLayer({
      pos0: [-0.66, 0.44], pos1: [-0.46, 0.34], size: [0.36 * sx, 0.36 * sx], alpha0: 0.2, alpha1: 0.95,
      tStart: 0.0, tDur: 2.6, beatReact: 0.4, colorA: brand.primary, colorB: brand.accent,
      kind: { tag: 'VectorPill', value0: 0.42, value1: 0.0 }, easing: eSoft,
    }));
    bg.push(mkLayer({
      pos0: [0.66, -0.44], pos1: [0.48, -0.32], size: [0.32 * sx, 0.32 * sx], alpha0: 0.2, alpha1: 0.92,
      tStart: 0.0, tDur: 2.6, beatReact: 0.4, colorA: brand.accent, colorB: brand.primary,
      kind: { tag: 'VectorPill', value0: 0.42, value1: 0.0 }, easing: eSoft,
    }));
    bg.push(mkLayer({
      pos: [0.0, 0.0], size: [0.78 * sx, 0.78 * sx], rot0: -0.9, rot1: 0.15,
      alpha0: 0.0, alpha1: 0.52, tStart: 0.05, tDur: 2.2,
      colorA: brand.accent, colorB: brand.primary,
      kind: { tag: 'VectorArc', value0: 0.64 * sx, value1: 0.014, value2: 0.58 },
      easing: eSoft, blend: { tag: 'BlendAdd' },
    }));
    // Centerpiece Frosted Glass Pull-Quote Card (Circle Iris Reveal!)
    fg.push(mkLayer({
      pos: [0.0, 0.0], size0: [0.76 * sx, 0.58], size1: [0.82 * sx, 0.66],
      tStart: 0.08, tDur: 0.78, colorA: [0.06, 0.07, 0.16, 0.44],
      kind: { tag: 'FrostedGlassCard', value0: 0.09, value1: 0.010, value2: [1.0, 1.0, 1.0, 0.48] },
      easing: eSoft, mask: { tag: 'CircleIris', value0: 0.035 },
    }));
    // Glowing Top Editorial Accent Bar
    fg.push(mkLayer({
      pos: [0.0, 0.42], size0: [0.04, 0.014], size1: [0.18 * sx, 0.016],
      tStart: 0.22, tDur: 0.65, beatReact: 0.45, colorA: brand.primary, colorB: brand.accent,
      kind: { tag: 'VectorPill', value0: 0.02, value1: 0.0 }, easing: ePop,
    }));
    // Quote Line 1 & Line 2
    const s2Quote = textBox(0.75 * sx, 0.23);
    fg.push(mkLayer({
      pos0: [0.0, 0.07], pos1: [0.0, 0.20], size: s2Quote,
      tStart: 0.30, tDur: 0.70, colorA: white, colorB: white,
      kind: { tag: 'MsdfTextQuad', value0: slotUvRect(8), value1: msdfRange(s2Quote[0]) },
      easing: ePop, mask: { tag: 'RevealWipe', value0: 0.0, value1: 0.07 },
    }));
    fg.push(mkLayer({
      pos0: [0.0, -0.15], pos1: [0.0, -0.02], size: s2Quote,
      tStart: 0.46, tDur: 0.70, colorA: brand.accent, colorB: white,
      kind: { tag: 'MsdfTextQuad', value0: slotUvRect(9), value1: msdfRange(s2Quote[0]) },
      easing: ePop, mask: { tag: 'RevealWipe', value0: 0.0, value1: 0.07 },
    }));
    // Comet-Tipped Editorial Flourish Curve under Pull Quote
    fg.push(mkLayer({
      pos: [0.0, -0.17], size: [0.36 * sx, 0.06],
      tStart: 0.60, tDur: 0.75, colorA: brand.primary, colorB: brand.accent,
      kind: { tag: 'VectorCurve', value0: [0.0, 0.50], value1: [0.88, -0.40], value2: 0.008 },
      easing: eSoft, blend: { tag: 'BlendAdd' },
    }));
    // Subtext & Attribution Pill
    const s2Sub = textBox(0.70 * sx, 0.135);
    fg.push(mkLayer({
      pos: [0.0, -0.27], size: s2Sub,
      tStart: 0.68, tDur: 0.65, colorA: softWhite, colorB: softWhite,
      kind: { tag: 'MsdfTextQuad', value0: slotUvRect(10), value1: msdfRange(s2Sub[0]) }, easing: eSoft,
    }));
    fg.push(mkLayer({
      pos0: [0.0, -0.54], pos1: [0.0, -0.45], size: [0.33 * sx, 0.088],
      tStart: 0.78, tDur: 0.60, beatReact: 0.55,
      colorA: brand.primary, colorB: brand.accent,
      kind: { tag: 'VectorPill', value0: 0.08, value1: 0.004 }, easing: ePop,
    }));
    const s2Pill = textBox(0.30 * sx, 0.105);
    fg.push(mkLayer({
      pos0: [0.0, -0.54], pos1: [0.0, -0.45], size: s2Pill,
      tStart: 0.82, tDur: 0.56, colorA: white, colorB: white,
      kind: { tag: 'MsdfTextQuad', value0: slotUvRect(11), value1: msdfRange(s2Pill[0]) }, easing: ePop,
    }));
  } else if (slideIdx === 3) {
    // SLIDE 4: FULL-BLEED STUDIO MEDIA CARD (KEN BURNS) + BROADCAST LOWER THIRD + LIVE EQ BARS!
    bg.push(mkLayer({
      pos: [0, 0], size: [1.05, 1.05], alpha0: 1.0, alpha1: 1.0, tOutStart: 0.0,
      kind: { tag: 'GradientBackdrop', value0: brand.bgB, value1: brand.bgA, value2: 0.18 },
      easing: { tag: 'EaseLinear' },
    }));
    // Full-bleed Framed Studio MediaCard with smooth Ken Burns pan/zoom (blurred live behind Lower Third!)
    bg.push(mkLayer({
      pos0: [0.0, 0.06], pos1: [0.0, 0.04], size0: [0.85 * sx, 0.76], size1: [0.88 * sx, 0.80],
      alpha0: 0.0, alpha1: 1.0, tStart: 0.04, tDur: 0.72, colorA: white,
      kind: { tag: 'MediaCard', value0: [0.0, 0.0, 1.0, 1.0], value1: 0.075 },
      easing: eSoft, mask: { tag: 'RevealWipe', value0: 0.22, value1: 0.06 },
    }));
    // Broadcast Lower Third Frosted Glass Bar overlapping bottom-left of MediaCard!
    const ltX = isPortrait ? 0.0 : -0.18;
    const ltW = isPortrait ? 0.80 : 0.62;
    fg.push(mkLayer({
      pos0: [ltX - 0.35, -0.54], pos1: [ltX, -0.54], size: [ltW, 0.22],
      tStart: 0.26, tDur: 0.72, colorA: [0.04, 0.06, 0.15, 0.54],
      kind: { tag: 'FrostedGlassCard', value0: 0.055, value1: 0.008, value2: [1.0, 1.0, 1.0, 0.46] },
      easing: ePop,
    }));
    // Vibrant Vertical Accent Stripe on Left Edge of Lower Third
    fg.push(mkLayer({
      pos0: [ltX - ltW + 0.045, -0.70], pos1: [ltX - ltW + 0.045, -0.54],
      size0: [0.015, 0.02], size1: [0.015, 0.15],
      tStart: 0.36, tDur: 0.58, beatReact: 0.65,
      colorA: brand.primary, colorB: brand.accent,
      kind: { tag: 'VectorPill', value0: 0.014, value1: 0.0 }, easing: ePop,
    }));
    // Speaker / Product Name & Role Text (left-aligned cleanly next to accent stripe)
    const ltNameBox = textBox(ltW * 0.74, 0.16);
    const ltRoleBox = textBox(ltW * 0.74, 0.125);
    const ltTextLeft = ltX - ltW + 0.085;
    fg.push(mkLayer({
      pos0: [ltTextLeft + ltNameBox[0], -0.46], pos1: [ltTextLeft + ltNameBox[0], -0.46], size: ltNameBox,
      tStart: 0.42, tDur: 0.65, colorA: white, colorB: white,
      kind: { tag: 'MsdfTextQuad', value0: slotUvRect(12), value1: msdfRange(ltNameBox[0]) },
      easing: ePop, mask: { tag: 'RevealWipe', value0: 0.0, value1: 0.06 },
    }));
    fg.push(mkLayer({
      pos0: [ltTextLeft + ltRoleBox[0], -0.61], pos1: [ltTextLeft + ltRoleBox[0], -0.61], size: ltRoleBox,
      tStart: 0.54, tDur: 0.65, colorA: brand.accent, colorB: brand.accent,
      kind: { tag: 'MsdfTextQuad', value0: slotUvRect(13), value1: msdfRange(ltRoleBox[0]) },
      easing: eSoft, mask: { tag: 'RevealWipe', value0: 0.0, value1: 0.06 },
    }));
    // 5 Beat-Reactive Broadcast Audio EQ Bars inside right edge of Lower Third!
    if (!isPortrait) {
      const eqBars = [
        { ox: 0.41, h: 0.055, beat: 1.8, delay: 0.56 },
        { ox: 0.445, h: 0.105, beat: 2.5, delay: 0.60 },
        { ox: 0.48, h: 0.075, beat: 2.1, delay: 0.64 },
        { ox: 0.515, h: 0.120, beat: 2.8, delay: 0.68 },
        { ox: 0.55, h: 0.065, beat: 1.6, delay: 0.72 },
      ];
      for (const eq of eqBars) {
        fg.push(mkLayer({
          pos: [ltX + eq.ox, -0.54], size0: [0.011, 0.01], size1: [0.011, eq.h],
          tStart: eq.delay, tDur: 0.50, beatReact: eq.beat,
          colorA: brand.primary, colorB: brand.accent,
          kind: { tag: 'VectorPill', value0: 0.01, value1: 0.0 },
          easing: ePop, blend: { tag: 'BlendAdd' },
        }));
      }
    }
    // Live Top-Right Pill Badge + Pulsing On-Air Indicator Dot
    fg.push(mkLayer({
      pos0: [0.66 * sx, 0.74], pos1: [0.58 * sx, 0.65], size: [0.23 * sx, 0.08],
      tStart: 0.38, tDur: 0.60, beatReact: 0.75,
      colorA: brand.primary, colorB: brand.accent,
      kind: { tag: 'VectorPill', value0: 0.065, value1: 0.004 }, easing: ePop,
    }));
    fg.push(mkLayer({
      pos: [0.43 * sx, 0.65], size: [0.013 * sx, 0.022],
      tStart: 0.48, tDur: 0.40, beatReact: 1.8, colorA: white, colorB: brand.accent,
      kind: { tag: 'VectorPill', value0: 0.03, value1: 0.0 }, easing: ePop, blend: { tag: 'BlendAdd' },
    }));
    const s3Pill = textBox(0.19 * sx, 0.085);
    fg.push(mkLayer({
      pos0: [0.68 * sx, 0.74], pos1: [0.60 * sx, 0.65], size: s3Pill,
      tStart: 0.42, tDur: 0.56, colorA: white, colorB: white,
      kind: { tag: 'MsdfTextQuad', value0: slotUvRect(14), value1: msdfRange(s3Pill[0]) }, easing: ePop,
    }));
  } else {
    // SLIDE 5: EPIC BRAND OUTRO & CALL TO ACTION (Triple Concentric Orbital Rings + Twin Beziers!)
    bg.push(mkLayer({
      pos: [0, 0], size: [1.05, 1.05], alpha0: 1.0, alpha1: 1.0, tOutStart: 0.0,
      kind: { tag: 'GradientBackdrop', value0: brand.bgA, value1: brand.bgB, value2: 0.26 },
      easing: { tag: 'EaseLinear' },
    }));
    // Twin luminous spheres behind outro glass card
    bg.push(mkLayer({
      pos: [-0.52, 0.32], size: [0.34 * sx, 0.34 * sx], alpha0: 0.1, alpha1: 0.80,
      tStart: 0.0, tDur: 1.6, beatReact: 0.5, colorA: brand.primary, colorB: brand.accent,
      kind: { tag: 'VectorPill', value0: 0.42, value1: 0.0 }, easing: eSoft,
    }));
    bg.push(mkLayer({
      pos: [0.54, -0.28], size: [0.30 * sx, 0.30 * sx], alpha0: 0.1, alpha1: 0.78,
      tStart: 0.06, tDur: 1.6, beatReact: 0.5, colorA: brand.accent, colorB: white,
      kind: { tag: 'VectorPill', value0: 0.42, value1: 0.0 }, easing: eSoft,
    }));
    // Triple Concentric Counter-Rotating Orbital Brand Rings!
    bg.push(mkLayer({
      pos: [0, 0.04], size: [0.76 * sx, 0.76 * sx], rot0: -0.9, rot1: 0.45,
      tStart: 0.04, tDur: 1.8, beatReact: 0.55,
      colorA: brand.primary, colorB: brand.accent,
      kind: { tag: 'VectorArc', value0: 0.62 * sx, value1: 0.016, value2: 0.78 },
      easing: eSoft, blend: { tag: 'BlendAdd' },
    }));
    bg.push(mkLayer({
      pos: [0, 0.04], size: [0.58 * sx, 0.58 * sx], rot0: 2.3, rot1: 1.0,
      tStart: 0.12, tDur: 1.55, beatReact: 0.75,
      colorA: brand.accent, colorB: white,
      kind: { tag: 'VectorArc', value0: 0.46 * sx, value1: 0.014, value2: 0.66 },
      easing: eSoft, blend: { tag: 'BlendAdd' },
    }));
    bg.push(mkLayer({
      pos: [0, 0.04], size: [0.42 * sx, 0.42 * sx], rot0: -1.6, rot1: -0.4,
      tStart: 0.20, tDur: 1.35, beatReact: 0.85,
      colorA: white, colorB: brand.primary,
      kind: { tag: 'VectorArc', value0: 0.31 * sx, value1: 0.010, value2: 0.52 },
      easing: eSoft, blend: { tag: 'BlendAdd' },
    }));
    // Frosted Outro Centerpiece Card
    fg.push(mkLayer({
      pos: [0.0, 0.0], size0: [0.74 * sx, 0.52], size1: [0.80 * sx, 0.62],
      tStart: 0.08, tDur: 0.72, colorA: [0.06, 0.08, 0.18, 0.46],
      kind: { tag: 'FrostedGlassCard', value0: 0.09, value1: 0.009, value2: [1.0, 1.0, 1.0, 0.46] },
      easing: ePop,
    }));
    // Big Brand Closing Headline
    const s4Head = textBox(0.75 * sx, 0.23);
    fg.push(mkLayer({
      pos0: [0.0, 0.34], pos1: [0.0, 0.24], size: s4Head,
      tStart: 0.20, tDur: 0.70, colorA: white, colorB: brand.accent,
      kind: { tag: 'MsdfTextQuad', value0: slotUvRect(15), value1: msdfRange(s4Head[0]) },
      easing: ePop,
    }));
    // Comet-Tipped Luminous Bezier Signature Bar above CTA
    fg.push(mkLayer({
      pos: [0.0, 0.06], size: [0.46 * sx, 0.07],
      tStart: 0.34, tDur: 0.80, colorA: brand.primary, colorB: brand.accent,
      kind: { tag: 'VectorCurve', value0: [0.0, 0.55], value1: [0.88, -0.35], value2: 0.009 },
      easing: eSoft, blend: { tag: 'BlendAdd' },
    }));
    // Glowing Spring-Pop CTA Pill Button
    fg.push(mkLayer({
      pos0: [0.0, -0.26], pos1: [0.0, -0.15], size0: [0.22 * sx, 0.07], size1: [0.45 * sx, 0.14],
      tStart: 0.42, tDur: 0.78, beatReact: 0.90,
      colorA: brand.primary, colorB: brand.accent,
      kind: { tag: 'VectorPill', value0: 0.12, value1: 0.006 },
      easing: ePop,
    }));
    const s4Cta = textBox(0.40 * sx, 0.13);
    fg.push(mkLayer({
      pos0: [0.0, -0.26], pos1: [0.0, -0.15], size: s4Cta,
      tStart: 0.48, tDur: 0.70, colorA: white, colorB: white,
      kind: { tag: 'MsdfTextQuad', value0: slotUvRect(16), value1: msdfRange(s4Cta[0]) },
      easing: ePop,
    }));
    // Closing Subtext
    const s4Sub = textBox(0.70 * sx, 0.13);
    fg.push(mkLayer({
      pos: [0.0, -0.42], size: s4Sub,
      tStart: 0.68, tDur: 0.65, colorA: softWhite, colorB: softWhite,
      kind: { tag: 'MsdfTextQuad', value0: slotUvRect(17), value1: msdfRange(s4Sub[0]) },
      easing: eSoft,
    }));
  }

  return { layers: [...bg, ...fg], bgCount: bg.length };
}
