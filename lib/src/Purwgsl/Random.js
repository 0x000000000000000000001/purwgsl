export const imul = (a) => (b) => Math.imul(a, b);

const _buf = new ArrayBuffer(4);
const _i32 = new Int32Array(_buf);
const _f32 = new Float32Array(_buf);

export const bitcastF32 = (i) => {
  _i32[0] = i | 0;
  return _f32[0];
};

export const bitcastI32 = (f) => {
  _f32[0] = f;
  return _i32[0];
};
