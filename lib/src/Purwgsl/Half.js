const fround = Math.fround;

export const toHalf = (x) => fround(x);
export const fromHalf = (x) => fround(x);

export const addH = (a) => (b) => fround(a + b);
export const subH = (a) => (b) => fround(a - b);
export const mulH = (a) => (b) => fround(a * b);
export const fmaH = (a) => (b) => (c) => fround(a * b + c);
export const maxH = (a) => (b) => (a > b ? a : b);
export const minH = (a) => (b) => (a < b ? a : b);
export const clampH = (x) => (lo) => (hi) => (x < lo ? lo : x > hi ? hi : x);
export const tanhH = (x) => fround(Math.tanh(x));

export const vec4h = (x) => (y) => (z) => (w) => ({
  value0: fround(x),
  value1: fround(y),
  value2: fround(z),
  value3: fround(w),
});

export const toVec4h = (v) => ({
  value0: fround(v.value0),
  value1: fround(v.value1),
  value2: fround(v.value2),
  value3: fround(v.value3),
});

export const fromVec4hImpl = (mkVec4) => (v) =>
  mkVec4(fround(v.value0))(fround(v.value1))(fround(v.value2))(fround(v.value3));

export const add4h = (a) => (b) => ({
  value0: fround(a.value0 + b.value0),
  value1: fround(a.value1 + b.value1),
  value2: fround(a.value2 + b.value2),
  value3: fround(a.value3 + b.value3),
});

export const sub4h = (a) => (b) => ({
  value0: fround(a.value0 - b.value0),
  value1: fround(a.value1 - b.value1),
  value2: fround(a.value2 - b.value2),
  value3: fround(a.value3 - b.value3),
});

export const mul4h = (a) => (b) => ({
  value0: fround(a.value0 * b.value0),
  value1: fround(a.value1 * b.value1),
  value2: fround(a.value2 * b.value2),
  value3: fround(a.value3 * b.value3),
});

export const scale4h = (s) => (v) => ({
  value0: fround(v.value0 * s),
  value1: fround(v.value1 * s),
  value2: fround(v.value2 * s),
  value3: fround(v.value3 * s),
});

export const dot4h = (a) => (b) =>
  fround(a.value0 * b.value0 + a.value1 * b.value1 + a.value2 * b.value2 + a.value3 * b.value3);

export const max4h = (a) => (b) => ({
  value0: a.value0 > b.value0 ? a.value0 : b.value0,
  value1: a.value1 > b.value1 ? a.value1 : b.value1,
  value2: a.value2 > b.value2 ? a.value2 : b.value2,
  value3: a.value3 > b.value3 ? a.value3 : b.value3,
});

export const min4h = (a) => (b) => ({
  value0: a.value0 < b.value0 ? a.value0 : b.value0,
  value1: a.value1 < b.value1 ? a.value1 : b.value1,
  value2: a.value2 < b.value2 ? a.value2 : b.value2,
  value3: a.value3 < b.value3 ? a.value3 : b.value3,
});

export const clamp4h = (v) => (lo) => (hi) => ({
  value0: v.value0 < lo.value0 ? lo.value0 : v.value0 > hi.value0 ? hi.value0 : v.value0,
  value1: v.value1 < lo.value1 ? lo.value1 : v.value1 > hi.value1 ? hi.value1 : v.value1,
  value2: v.value2 < lo.value2 ? lo.value2 : v.value2 > hi.value2 ? hi.value2 : v.value2,
  value3: v.value3 < lo.value3 ? lo.value3 : v.value3 > hi.value3 ? hi.value3 : v.value3,
});
