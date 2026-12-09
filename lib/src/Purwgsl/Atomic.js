export const newAtomicU32Buffer = (len) => new Uint32Array(Math.max(0, len | 0));
export const newAtomicI32Buffer = (len) => new Int32Array(Math.max(0, len | 0));

export const fromIntArrayU32 = (arr) => {
  const out = new Uint32Array(arr.length);
  for (let i = 0; i < arr.length; i++) out[i] = arr[i] >>> 0;
  return out;
};

export const fromIntArrayI32 = (arr) => {
  const out = new Int32Array(arr.length);
  for (let i = 0; i < arr.length; i++) out[i] = arr[i] | 0;
  return out;
};

export const toIntArrayU32 = (buf) => {
  const out = new Array(buf.length);
  for (let i = 0; i < buf.length; i++) out[i] = buf[i] | 0;
  return out;
};

export const toIntArrayI32 = (buf) => {
  const out = new Array(buf.length);
  for (let i = 0; i < buf.length; i++) out[i] = buf[i] | 0;
  return out;
};

export const clearU32 = (buf) => {
  buf.fill(0);
};

export const clearI32 = (buf) => {
  buf.fill(0);
};

export const lengthU32 = (buf) => buf.length | 0;
export const lengthI32 = (buf) => buf.length | 0;

export const loadU32 = (buf) => (idx) => buf[idx >>> 0] | 0;
export const storeU32 = (buf) => (idx) => (val) => {
  buf[idx >>> 0] = val >>> 0;
};
export const addU32 = (buf) => (idx) => (delta) => {
  const i = idx >>> 0;
  const old = buf[i];
  buf[i] = (old + (delta >>> 0)) >>> 0;
  return old | 0;
};
export const subU32 = (buf) => (idx) => (delta) => {
  const i = idx >>> 0;
  const old = buf[i];
  buf[i] = (old - (delta >>> 0)) >>> 0;
  return old | 0;
};
export const maxU32 = (buf) => (idx) => (val) => {
  const i = idx >>> 0;
  const old = buf[i];
  const v = val >>> 0;
  if (v > old) buf[i] = v;
  return old | 0;
};
export const minU32 = (buf) => (idx) => (val) => {
  const i = idx >>> 0;
  const old = buf[i];
  const v = val >>> 0;
  if (v < old) buf[i] = v;
  return old | 0;
};
export const andU32 = (buf) => (idx) => (val) => {
  const i = idx >>> 0;
  const old = buf[i];
  buf[i] = (old & (val >>> 0)) >>> 0;
  return old | 0;
};
export const orU32 = (buf) => (idx) => (val) => {
  const i = idx >>> 0;
  const old = buf[i];
  buf[i] = (old | (val >>> 0)) >>> 0;
  return old | 0;
};
export const xorU32 = (buf) => (idx) => (val) => {
  const i = idx >>> 0;
  const old = buf[i];
  buf[i] = (old ^ (val >>> 0)) >>> 0;
  return old | 0;
};
export const exchangeU32 = (buf) => (idx) => (val) => {
  const i = idx >>> 0;
  const old = buf[i];
  buf[i] = val >>> 0;
  return old | 0;
};
export const casOldU32 = (buf) => (idx) => (cmp) => (val) => {
  const i = idx >>> 0;
  const old = buf[i];
  if (old === (cmp >>> 0)) buf[i] = val >>> 0;
  return old | 0;
};
export const casExchangedU32 = (buf) => (idx) => (cmp) => (val) => {
  const i = idx >>> 0;
  const old = buf[i];
  if (old === (cmp >>> 0)) {
    buf[i] = val >>> 0;
    return true;
  }
  return false;
};

export const loadI32 = (buf) => (idx) => buf[idx >>> 0] | 0;
export const storeI32 = (buf) => (idx) => (val) => {
  buf[idx >>> 0] = val | 0;
};
export const addI32 = (buf) => (idx) => (delta) => {
  const i = idx >>> 0;
  const old = buf[i];
  buf[i] = (old + (delta | 0)) | 0;
  return old | 0;
};
export const subI32 = (buf) => (idx) => (delta) => {
  const i = idx >>> 0;
  const old = buf[i];
  buf[i] = (old - (delta | 0)) | 0;
  return old | 0;
};
export const maxI32 = (buf) => (idx) => (val) => {
  const i = idx >>> 0;
  const old = buf[i];
  const v = val | 0;
  if (v > old) buf[i] = v;
  return old | 0;
};
export const minI32 = (buf) => (idx) => (val) => {
  const i = idx >>> 0;
  const old = buf[i];
  const v = val | 0;
  if (v < old) buf[i] = v;
  return old | 0;
};
export const andI32 = (buf) => (idx) => (val) => {
  const i = idx >>> 0;
  const old = buf[i];
  buf[i] = (old & (val | 0)) | 0;
  return old | 0;
};
export const orI32 = (buf) => (idx) => (val) => {
  const i = idx >>> 0;
  const old = buf[i];
  buf[i] = (old | (val | 0)) | 0;
  return old | 0;
};
export const xorI32 = (buf) => (idx) => (val) => {
  const i = idx >>> 0;
  const old = buf[i];
  buf[i] = (old ^ (val | 0)) | 0;
  return old | 0;
};
export const exchangeI32 = (buf) => (idx) => (val) => {
  const i = idx >>> 0;
  const old = buf[i];
  buf[i] = val | 0;
  return old | 0;
};
export const casOldI32 = (buf) => (idx) => (cmp) => (val) => {
  const i = idx >>> 0;
  const old = buf[i];
  if (old === (cmp | 0)) buf[i] = val | 0;
  return old | 0;
};
export const casExchangedI32 = (buf) => (idx) => (cmp) => (val) => {
  const i = idx >>> 0;
  const old = buf[i];
  if (old === (cmp | 0)) {
    buf[i] = val | 0;
    return true;
  }
  return false;
};

export const doAtomic = (_eff) => (next) => next;
