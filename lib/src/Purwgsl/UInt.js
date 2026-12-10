export const fromInt = (x) => x >>> 0;
export const toInt = (u) => u | 0;
export const toNumber = (u) => u >>> 0;
export const fromNumber = (x) => (x < 0 ? 0 : Math.trunc(x)) >>> 0;

export const addU = (a) => (b) => ((a >>> 0) + (b >>> 0)) >>> 0;
export const subU = (a) => (b) => ((a >>> 0) - (b >>> 0)) >>> 0;
export const mulU = (a) => (b) => Math.imul(a >>> 0, b >>> 0) >>> 0;
export const divU = (a) => (b) => ((b >>> 0) === 0 ? 0 : Math.floor((a >>> 0) / (b >>> 0))) >>> 0;
export const remU = (a) => (b) => ((b >>> 0) === 0 ? 0 : ((a >>> 0) % (b >>> 0))) >>> 0;

export const andU = (a) => (b) => ((a >>> 0) & (b >>> 0)) >>> 0;
export const orU = (a) => (b) => ((a >>> 0) | (b >>> 0)) >>> 0;
export const xorU = (a) => (b) => ((a >>> 0) ^ (b >>> 0)) >>> 0;
export const shlU = (a) => (b) => ((a >>> 0) << (b & 31)) >>> 0;
export const shrU = (a) => (b) => ((a >>> 0) >>> (b & 31)) >>> 0;

export const minU = (a) => (b) => ((a >>> 0) < (b >>> 0) ? (a >>> 0) : (b >>> 0));
export const maxU = (a) => (b) => ((a >>> 0) > (b >>> 0) ? (a >>> 0) : (b >>> 0));
export const clampU = (x) => (lo) => (hi) => {
  const ux = x >>> 0;
  const ulo = lo >>> 0;
  const uhi = hi >>> 0;
  return ux < ulo ? ulo : ux > uhi ? uhi : ux;
};

export const eqU = (a) => (b) => (a >>> 0) === (b >>> 0);
export const neqU = (a) => (b) => (a >>> 0) !== (b >>> 0);
export const ltU = (a) => (b) => (a >>> 0) < (b >>> 0);
export const lteU = (a) => (b) => (a >>> 0) <= (b >>> 0);
export const gtU = (a) => (b) => (a >>> 0) > (b >>> 0);
export const gteU = (a) => (b) => (a >>> 0) >= (b >>> 0);

// Exact W3C WGSL 17.8 pack4x8snorm / unpack4x8snorm / pack4x8unorm / unpack4x8unorm
function readV4(v) {
  return [v.value0, v.value1, v.value2, v.value3];
}

export const pack4x8snorm = (v) => {
  const [x, y, z, w] = readV4(v);
  const enc = (c) => {
    const cl = Math.max(-1.0, Math.min(1.0, c));
    return (Math.round(cl * 127.0) | 0) & 0xff;
  };
  return (enc(x) | (enc(y) << 8) | (enc(z) << 16) | (enc(w) << 24)) >>> 0;
};

export const unpack4x8snormImpl = (mkVec4) => (u) => {
  const v = u >>> 0;
  const dec = (shift) => {
    const s = ((v >>> shift) & 0xff) << 24 >> 24;
    return Math.fround(Math.max(s / 127.0, -1.0));
  };
  return mkVec4(dec(0))(dec(8))(dec(16))(dec(24));
};

export const pack4x8unorm = (v) => {
  const [x, y, z, w] = readV4(v);
  const enc = (c) => {
    const cl = Math.max(0.0, Math.min(1.0, c));
    return (Math.round(cl * 255.0) | 0) & 0xff;
  };
  return (enc(x) | (enc(y) << 8) | (enc(z) << 16) | (enc(w) << 24)) >>> 0;
};

export const unpack4x8unormImpl = (mkVec4) => (u) => {
  const v = u >>> 0;
  const dec = (shift) => Math.fround(((v >>> shift) & 0xff) / 255.0);
  return mkVec4(dec(0))(dec(8))(dec(16))(dec(24));
};

// Exact W3C WGSL 17.6 bit-level intrinsics for FFT permutation, log2, and popcount
export const reverseBits = (u) => {
  let x = u >>> 0;
  x = (((x & 0x55555555) << 1) | ((x >>> 1) & 0x55555555)) >>> 0;
  x = (((x & 0x33333333) << 2) | ((x >>> 2) & 0x33333333)) >>> 0;
  x = (((x & 0x0f0f0f0f) << 4) | ((x >>> 4) & 0x0f0f0f0f)) >>> 0;
  x = (((x & 0x00ff00ff) << 8) | ((x >>> 8) & 0x00ff00ff)) >>> 0;
  return (((x << 16) | (x >>> 16)) >>> 0);
};

export const countTrailingZeros = (u) => {
  const x = u >>> 0;
  if (x === 0) return 32;
  return (31 - Math.clz32(x & -x)) >>> 0;
};

export const firstLeadingBit = (u) => {
  const x = u >>> 0;
  if (x === 0) return 0xffffffff >>> 0;
  return (31 - Math.clz32(x)) >>> 0;
};

export const countOneBits = (u) => {
  let x = u >>> 0;
  x = x - ((x >>> 1) & 0x55555555);
  x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
  return (Math.imul(((x + (x >>> 4)) & 0x0f0f0f0f), 0x01010101) >>> 24) >>> 0;
};
