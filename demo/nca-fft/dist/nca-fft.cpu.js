// demo/nca-fft/output/Data.EuclideanRing/foreign.js
var intDegree = function(x) {
  return Math.min(Math.abs(x), 2147483647);
};
var intDiv = function(x) {
  return function(y) {
    if (y === 0) return 0;
    return y > 0 ? Math.floor(x / y) : -Math.floor(x / -y);
  };
};
var intMod = function(x) {
  return function(y) {
    if (y === 0) return 0;
    var yy = Math.abs(y);
    return (x % yy + yy) % yy;
  };
};

// demo/nca-fft/output/Data.Ring/foreign.js
var intSub = function(x) {
  return function(y) {
    return x - y | 0;
  };
};

// demo/nca-fft/output/Data.Semiring/foreign.js
var intAdd = function(x) {
  return function(y) {
    return x + y | 0;
  };
};
var intMul = function(x) {
  return function(y) {
    return x * y | 0;
  };
};

// demo/nca-fft/output/Data.Unit/foreign.js
var unit = void 0;

// demo/nca-fft/output/Data.Semiring/index.js
var semiringInt = {
  add: intAdd,
  zero: 0,
  mul: intMul,
  one: 1
};

// demo/nca-fft/output/Data.Ring/index.js
var ringInt = {
  sub: intSub,
  Semiring0: function() {
    return semiringInt;
  }
};

// demo/nca-fft/output/Data.CommutativeRing/index.js
var commutativeRingInt = {
  Ring0: function() {
    return ringInt;
  }
};

// demo/nca-fft/output/Data.Eq/foreign.js
var refEq = function(r1) {
  return function(r2) {
    return r1 === r2;
  };
};
var eqIntImpl = refEq;

// demo/nca-fft/output/Data.Eq/index.js
var eqInt = {
  eq: eqIntImpl
};

// demo/nca-fft/output/Data.EuclideanRing/index.js
var euclideanRingInt = {
  degree: intDegree,
  div: intDiv,
  mod: intMod,
  CommutativeRing0: function() {
    return commutativeRingInt;
  }
};
var div = function(dict) {
  return dict.div;
};

// demo/nca-fft/output/Data.Int/foreign.js
var fromNumberImpl = function(just) {
  return function(nothing) {
    return function(n) {
      return (n | 0) === n ? just(n) : nothing;
    };
  };
};
var toNumber = function(n) {
  return n;
};

// demo/nca-fft/output/Control.Semigroupoid/index.js
var semigroupoidFn = {
  compose: function(f) {
    return function(g) {
      return function(x) {
        return f(g(x));
      };
    };
  }
};

// demo/nca-fft/output/Control.Category/index.js
var identity = function(dict) {
  return dict.identity;
};
var categoryFn = {
  identity: function(x) {
    return x;
  },
  Semigroupoid0: function() {
    return semigroupoidFn;
  }
};

// demo/nca-fft/output/Data.Boolean/index.js
var otherwise = true;

// demo/nca-fft/output/Data.Bounded/foreign.js
var topInt = 2147483647;
var bottomInt = -2147483648;
var topChar = String.fromCharCode(65535);
var bottomChar = String.fromCharCode(0);
var topNumber = Number.POSITIVE_INFINITY;
var bottomNumber = Number.NEGATIVE_INFINITY;

// demo/nca-fft/output/Data.Ord/foreign.js
var unsafeCompareImpl = function(lt) {
  return function(eq2) {
    return function(gt) {
      return function(x) {
        return function(y) {
          return x < y ? lt : x === y ? eq2 : gt;
        };
      };
    };
  };
};
var ordIntImpl = unsafeCompareImpl;

// demo/nca-fft/output/Data.Ordering/index.js
var LT = /* @__PURE__ */ (function() {
  function LT2() {
  }
  ;
  LT2.value = new LT2();
  return LT2;
})();
var GT = /* @__PURE__ */ (function() {
  function GT2() {
  }
  ;
  GT2.value = new GT2();
  return GT2;
})();
var EQ = /* @__PURE__ */ (function() {
  function EQ2() {
  }
  ;
  EQ2.value = new EQ2();
  return EQ2;
})();

// demo/nca-fft/output/Data.Ord/index.js
var ordInt = /* @__PURE__ */ (function() {
  return {
    compare: ordIntImpl(LT.value)(EQ.value)(GT.value),
    Eq0: function() {
      return eqInt;
    }
  };
})();

// demo/nca-fft/output/Data.Bounded/index.js
var top = function(dict) {
  return dict.top;
};
var boundedInt = {
  top: topInt,
  bottom: bottomInt,
  Ord0: function() {
    return ordInt;
  }
};
var bottom = function(dict) {
  return dict.bottom;
};

// demo/nca-fft/output/Data.Maybe/index.js
var identity2 = /* @__PURE__ */ identity(categoryFn);
var Nothing = /* @__PURE__ */ (function() {
  function Nothing2() {
  }
  ;
  Nothing2.value = new Nothing2();
  return Nothing2;
})();
var Just = /* @__PURE__ */ (function() {
  function Just2(value0) {
    this.value0 = value0;
  }
  ;
  Just2.create = function(value0) {
    return new Just2(value0);
  };
  return Just2;
})();
var maybe = function(v) {
  return function(v1) {
    return function(v2) {
      if (v2 instanceof Nothing) {
        return v;
      }
      ;
      if (v2 instanceof Just) {
        return v1(v2.value0);
      }
      ;
      throw new Error("Failed pattern match at Data.Maybe (line 237, column 1 - line 237, column 51): " + [v.constructor.name, v1.constructor.name, v2.constructor.name]);
    };
  };
};
var fromMaybe = function(a) {
  return maybe(a)(identity2);
};

// demo/nca-fft/output/Data.Number/foreign.js
var isFiniteImpl = isFinite;
var cos = Math.cos;
var floor = Math.floor;
var log = Math.log;
var sin = Math.sin;
var sqrt = Math.sqrt;

// demo/nca-fft/output/Data.Number/index.js
var pi = 3.141592653589793;

// demo/nca-fft/output/Data.Int/index.js
var top2 = /* @__PURE__ */ top(boundedInt);
var bottom2 = /* @__PURE__ */ bottom(boundedInt);
var fromNumber = /* @__PURE__ */ (function() {
  return fromNumberImpl(Just.create)(Nothing.value);
})();
var unsafeClamp = function(x) {
  if (!isFiniteImpl(x)) {
    return 0;
  }
  ;
  if (x >= toNumber(top2)) {
    return top2;
  }
  ;
  if (x <= toNumber(bottom2)) {
    return bottom2;
  }
  ;
  if (otherwise) {
    return fromMaybe(0)(fromNumber(x));
  }
  ;
  throw new Error("Failed pattern match at Data.Int (line 72, column 1 - line 72, column 29): " + [x.constructor.name]);
};
var floor2 = function($39) {
  return unsafeClamp(floor($39));
};

// demo/nca-fft/output/Purwgsl.Buffer/foreign.js
var length = (arr) => arr.length;
var index = (arr) => (i) => arr[i];

// demo/nca-fft/output/Purwgsl.Half/foreign.js
var fround = Math.fround;
var toHalf = (x) => fround(x);
var addH = (a) => (b) => fround(a + b);
var maxH = (a) => (b) => a > b ? a : b;
var vec4h = (x) => (y) => (z) => (w) => ({
  value0: fround(x),
  value1: fround(y),
  value2: fround(z),
  value3: fround(w)
});
var toVec4h = (v) => ({
  value0: fround(v.value0),
  value1: fround(v.value1),
  value2: fround(v.value2),
  value3: fround(v.value3)
});
var fromVec4hImpl = (mkVec4) => (v) => mkVec4(fround(v.value0))(fround(v.value1))(fround(v.value2))(fround(v.value3));
var add4h = (a) => (b) => ({
  value0: fround(a.value0 + b.value0),
  value1: fround(a.value1 + b.value1),
  value2: fround(a.value2 + b.value2),
  value3: fround(a.value3 + b.value3)
});
var sub4h = (a) => (b) => ({
  value0: fround(a.value0 - b.value0),
  value1: fround(a.value1 - b.value1),
  value2: fround(a.value2 - b.value2),
  value3: fround(a.value3 - b.value3)
});
var scale4h = (s) => (v) => ({
  value0: fround(v.value0 * s),
  value1: fround(v.value1 * s),
  value2: fround(v.value2 * s),
  value3: fround(v.value3 * s)
});
var dot4h = (a) => (b) => fround(a.value0 * b.value0 + a.value1 * b.value1 + a.value2 * b.value2 + a.value3 * b.value3);
var clamp4h = (v) => (lo) => (hi) => ({
  value0: v.value0 < lo.value0 ? lo.value0 : v.value0 > hi.value0 ? hi.value0 : v.value0,
  value1: v.value1 < lo.value1 ? lo.value1 : v.value1 > hi.value1 ? hi.value1 : v.value1,
  value2: v.value2 < lo.value2 ? lo.value2 : v.value2 > hi.value2 ? hi.value2 : v.value2,
  value3: v.value3 < lo.value3 ? lo.value3 : v.value3 > hi.value3 ? hi.value3 : v.value3
});

// demo/nca-fft/output/Purwgsl.Vec/index.js
var Vec4 = /* @__PURE__ */ (function() {
  function Vec42(value0, value1, value2, value3) {
    this.value0 = value0;
    this.value1 = value1;
    this.value2 = value2;
    this.value3 = value3;
  }
  ;
  Vec42.create = function(value0) {
    return function(value1) {
      return function(value2) {
        return function(value3) {
          return new Vec42(value0, value1, value2, value3);
        };
      };
    };
  };
  return Vec42;
})();
var Vec3i = /* @__PURE__ */ (function() {
  function Vec3i2(value0, value1, value2) {
    this.value0 = value0;
    this.value1 = value1;
    this.value2 = value2;
  }
  ;
  Vec3i2.create = function(value0) {
    return function(value1) {
      return function(value2) {
        return new Vec3i2(value0, value1, value2);
      };
    };
  };
  return Vec3i2;
})();
var Vec3 = /* @__PURE__ */ (function() {
  function Vec32(value0, value1, value2) {
    this.value0 = value0;
    this.value1 = value1;
    this.value2 = value2;
  }
  ;
  Vec32.create = function(value0) {
    return function(value1) {
      return function(value2) {
        return new Vec32(value0, value1, value2);
      };
    };
  };
  return Vec32;
})();
var vec4Z = function(v) {
  return v.value2;
};
var vec4Y = function(v) {
  return v.value1;
};
var vec4X = function(v) {
  return v.value0;
};
var vec4W = function(v) {
  return v.value3;
};
var vec4 = /* @__PURE__ */ (function() {
  return Vec4.create;
})();
var vec3i = /* @__PURE__ */ (function() {
  return Vec3i.create;
})();
var vec3Z = function(v) {
  return v.value2;
};
var vec3Y = function(v) {
  return v.value1;
};
var vec3X = function(v) {
  return v.value0;
};
var vec3 = /* @__PURE__ */ (function() {
  return Vec3.create;
})();
var vec2Y = function(v) {
  return v.value1;
};
var vec2X = function(v) {
  return v.value0;
};
var scale3 = function(s) {
  return function(v) {
    return new Vec3(v.value0 * s, v.value1 * s, v.value2 * s);
  };
};
var mix4 = function(v) {
  return function(v1) {
    return function(t) {
      return new Vec4(v.value0 + (v1.value0 - v.value0) * t, v.value1 + (v1.value1 - v.value1) * t, v.value2 + (v1.value2 - v.value2) * t, v.value3 + (v1.value3 - v.value3) * t);
    };
  };
};
var mix3 = function(v) {
  return function(v1) {
    return function(t) {
      return new Vec3(v.value0 + (v1.value0 - v.value0) * t, v.value1 + (v1.value1 - v.value1) * t, v.value2 + (v1.value2 - v.value2) * t);
    };
  };
};
var add3 = function(v) {
  return function(v1) {
    return new Vec3(v.value0 + v1.value0, v.value1 + v1.value1, v.value2 + v1.value2);
  };
};

// demo/nca-fft/output/Purwgsl.Half/index.js
var fromVec4h = /* @__PURE__ */ fromVec4hImpl(vec4);

// demo/nca-fft/output/Purwgsl.Math/index.js
var sqrt2 = sqrt;
var sin2 = sin;
var pi2 = pi;
var minF = function(a) {
  return function(b) {
    var $11 = a < b;
    if ($11) {
      return a;
    }
    ;
    return b;
  };
};
var maxF = function(a) {
  return function(b) {
    var $12 = a > b;
    if ($12) {
      return a;
    }
    ;
    return b;
  };
};
var log2 = log;
var cos2 = cos;
var clampF = function(x) {
  return function(lo) {
    return function(hi) {
      return maxF(lo)(minF(hi)(x));
    };
  };
};

// demo/nca-fft/output/Purwgsl.UInt/foreign.js
var fromInt = (x) => x >>> 0;
var toInt = (u) => u | 0;
var subU = (a) => (b) => (a >>> 0) - (b >>> 0) >>> 0;
var andU = (a) => (b) => (a >>> 0 & b >>> 0) >>> 0;
var shrU = (a) => (b) => a >>> 0 >>> (b & 31) >>> 0;
var reverseBits = (u) => {
  let x = u >>> 0;
  x = ((x & 1431655765) << 1 | x >>> 1 & 1431655765) >>> 0;
  x = ((x & 858993459) << 2 | x >>> 2 & 858993459) >>> 0;
  x = ((x & 252645135) << 4 | x >>> 4 & 252645135) >>> 0;
  x = ((x & 16711935) << 8 | x >>> 8 & 16711935) >>> 0;
  return (x << 16 | x >>> 16) >>> 0;
};
var countTrailingZeros = (u) => {
  const x = u >>> 0;
  if (x === 0) return 32;
  return 31 - Math.clz32(x & -x) >>> 0;
};
var firstLeadingBit = (u) => {
  const x = u >>> 0;
  if (x === 0) return 4294967295 >>> 0;
  return 31 - Math.clz32(x) >>> 0;
};
var countOneBits = (u) => {
  let x = u >>> 0;
  x = x - (x >>> 1 & 1431655765);
  x = (x & 858993459) + (x >>> 2 & 858993459);
  return Math.imul(x + (x >>> 4) & 252645135, 16843009) >>> 24 >>> 0;
};

// demo/nca-fft/output/Purwgsl.Workgroup/foreign.js
var runWorkgroupImpl = (mkVec3i) => (wgSize) => (rounds) => (loadFn) => (stepFn) => (storeFn) => (params) => (input) => {
  const n = input.length;
  const w = wgSize < 1 ? 1 : wgSize | 0;
  const numGroups = n === 0 ? 0 : Math.ceil(n / w);
  const numGroupsVec = mkVec3i(numGroups)(0)(0);
  const out = new Array(n);
  const tileA = new Array(w);
  const tileB = new Array(w);
  const infos = new Array(w);
  for (let g = 0; g < numGroups; g++) {
    const wgVec = mkVec3i(g)(0)(0);
    const base = g * w;
    for (let l = 0; l < w; l++) {
      infos[l] = {
        globalId: mkVec3i(base + l)(0)(0),
        localId: mkVec3i(l)(0)(0),
        localIndex: l,
        workgroupId: wgVec,
        numWorkgroups: numGroupsVec
      };
    }
    for (let l = 0; l < w; l++) {
      tileA[l] = loadFn(params)(input)(infos[l]);
    }
    let cur = tileA;
    let next = tileB;
    for (let r = 0; r < rounds; r++) {
      for (let l = 0; l < w; l++) {
        next[l] = stepFn(params)(r)(cur)(infos[l]);
      }
      const tmp = cur;
      cur = next;
      next = tmp;
    }
    const validCount = Math.min(w, n - base);
    for (let l = 0; l < validCount; l++) {
      out[base + l] = storeFn(params)(cur)(infos[l]);
    }
  }
  return out;
};

// demo/nca-fft/output/Purwgsl.Workgroup/index.js
var runWorkgroup = /* @__PURE__ */ runWorkgroupImpl(vec3i);
var runWorkgroupNoParams = function(wgSize) {
  return function(rounds) {
    return function(loadFn) {
      return function(stepFn) {
        return function(storeFn) {
          return function(input) {
            return runWorkgroup(wgSize)(rounds)(function(v) {
              return function(arr) {
                return function(info) {
                  return loadFn(arr)(info);
                };
              };
            })(function(v) {
              return function(r) {
                return function(sh) {
                  return function(info) {
                    return stepFn(r)(sh)(info);
                  };
                };
              };
            })(function(v) {
              return function(sh) {
                return function(info) {
                  return storeFn(sh)(info);
                };
              };
            })(unit)(input);
          };
        };
      };
    };
  };
};
var reduceStepSum = function(round2) {
  return function(shared) {
    return function(info) {
      var n = length(shared);
      var stride = n >>> (round2 + 1 | 0);
      var cur = index(shared)(info.localIndex);
      var $9 = stride > 0 && info.localIndex < stride;
      if ($9) {
        return cur + index(shared)(info.localIndex + stride | 0);
      }
      ;
      return cur;
    };
  };
};
var reduceStepMax = function(round2) {
  return function(shared) {
    return function(info) {
      var n = length(shared);
      var stride = n >>> (round2 + 1 | 0);
      var cur = index(shared)(info.localIndex);
      var $10 = stride > 0 && info.localIndex < stride;
      if ($10) {
        var other = index(shared)(info.localIndex + stride | 0);
        var $11 = other > cur;
        if ($11) {
          return other;
        }
        ;
        return cur;
      }
      ;
      return cur;
    };
  };
};

// demo/nca-fft/output/NcaFft/index.js
var div2 = /* @__PURE__ */ div(euclideanRingInt);
var Emblem = /* @__PURE__ */ (function() {
  function Emblem2() {
  }
  ;
  Emblem2.value = new Emblem2();
  return Emblem2;
})();
var Morphogens = /* @__PURE__ */ (function() {
  function Morphogens2() {
  }
  ;
  Morphogens2.value = new Morphogens2();
  return Morphogens2;
})();
var AliveMask = /* @__PURE__ */ (function() {
  function AliveMask2() {
  }
  ;
  AliveMask2.value = new AliveMask2();
  return AliveMask2;
})();
var zeroCell = {
  s0: /* @__PURE__ */ vec4(0)(0)(0)(0),
  s1: /* @__PURE__ */ vec4(0)(0)(0)(0),
  s2: /* @__PURE__ */ vec4(0)(0)(0)(0)
};
var weightScalar = function(weights) {
  return function(flatIdx) {
    var v = index(weights)(div2(flatIdx)(4));
    var lane = flatIdx - (div2(flatIdx)(4) * 4 | 0) | 0;
    return toHalf((function() {
      var $24 = lane === 0;
      if ($24) {
        return vec4X(v);
      }
      ;
      var $25 = lane === 1;
      if ($25) {
        return vec4Y(v);
      }
      ;
      var $26 = lane === 2;
      if ($26) {
        return vec4Z(v);
      }
      ;
      return vec4W(v);
    })());
  };
};
var redSumStore = function(shared) {
  return function(info) {
    return index(shared)(info.localIndex);
  };
};
var redSumStep = function(round2) {
  return function(shared) {
    return function(info) {
      return reduceStepSum(round2)(shared)(info);
    };
  };
};
var redSumLoad = function(bins) {
  return function(info) {
    var $27 = info.localIndex < 128;
    if ($27) {
      var m = index(bins)(info.localIndex).mag;
      return m * m;
    }
    ;
    return 0;
  };
};
var redMaxStore = function(shared) {
  return function(info) {
    return index(shared)(info.localIndex);
  };
};
var redMaxStep = function(round2) {
  return function(shared) {
    return function(info) {
      return reduceStepMax(round2)(shared)(info);
    };
  };
};
var redMaxLoad = function(bins) {
  return function(info) {
    var $28 = info.localIndex > 0 && info.localIndex < 128;
    if ($28) {
      return index(bins)(info.localIndex).mag;
    }
    ;
    return 0;
  };
};
var readCell = function(grid) {
  return function(w) {
    return function(h) {
      return function(x) {
        return function(y) {
          var $29 = x < 0 || (x >= w || (y < 0 || y >= h));
          if ($29) {
            return zeroCell;
          }
          ;
          return index(grid)((y * w | 0) + x | 0);
        };
      };
    };
  };
};
var renderNca = function(params) {
  return function(grid) {
    return function(uv) {
      var v = clampF(vec2Y(uv))(0)(1);
      var u = clampF(vec2X(uv))(0)(1);
      var fy = v * toNumber(params.height) - 0.5;
      var y0 = floor2(fy);
      var gy = fy - toNumber(y0);
      var ty = clampF(fy - toNumber(y0))(0)(1);
      var fx = u * toNumber(params.width) - 0.5;
      var x0 = floor2(fx);
      var gx = fx - toNumber(x0);
      var gridLine = (function() {
        var $30 = gx < 0.05 || gy < 0.05;
        if ($30) {
          return 0.035;
        }
        ;
        return 0;
      })();
      var tx = clampF(fx - toNumber(x0))(0)(1);
      var cdy = v * toNumber(params.height) - params.cutY;
      var cdx = u * toNumber(params.width) - params.cutX;
      var cDist = sqrt2(cdx * cdx + cdy * cdy);
      var onCutRing = params.showCut && (cDist >= params.cutRadius - 0.35 && cDist <= params.cutRadius + 0.35);
      var c11 = readCell(grid)(params.width)(params.height)(x0 + 1 | 0)(y0 + 1 | 0);
      var c10 = readCell(grid)(params.width)(params.height)(x0 + 1 | 0)(y0);
      var c01 = readCell(grid)(params.width)(params.height)(x0)(y0 + 1 | 0);
      var c00 = readCell(grid)(params.width)(params.height)(x0)(y0);
      var s0 = mix4(mix4(c00.s0)(c10.s0)(tx))(mix4(c01.s0)(c11.s0)(tx))(ty);
      var s1 = mix4(mix4(c00.s1)(c10.s1)(tx))(mix4(c01.s1)(c11.s1)(tx))(ty);
      var bg = mix3(vec3(0.025)(0.035)(0.068))(vec3(0.045)(0.058)(0.105))(v);
      var bgGrid = add3(bg)(vec3(gridLine)(gridLine * 1.4)(gridLine * 2));
      var col = (function() {
        if (params.viewMode instanceof Emblem) {
          var r = clampF(vec4X(s0))(0)(1);
          var g = clampF(vec4Y(s0))(0)(1);
          var b = clampF(vec4Z(s0))(0)(1);
          var a = clampF(vec4W(s0))(0)(1);
          var comp = add3(vec3(r)(g)(b))(scale3(1 - a)(bgGrid));
          return comp;
        }
        ;
        if (params.viewMode instanceof Morphogens) {
          var mR = clampF(0.5 + 0.5 * vec4X(s1))(0)(1);
          var mG = clampF(0.5 + 0.5 * vec4Y(s1))(0)(1);
          var mB = clampF(0.5 + 0.5 * vec4Z(s1))(0)(1);
          var a = clampF(vec4W(s0))(0)(1);
          return mix3(bgGrid)(vec3(mR)(mG)(mB))(maxF(0.15)(a));
        }
        ;
        if (params.viewMode instanceof AliveMask) {
          var pulse = 0.85 + 0.15 * sin2(params.time * 4);
          var a = clampF(vec4W(s0))(0)(1);
          return mix3(bgGrid)(scale3(pulse)(vec3(0.18)(0.92)(0.68)))(a);
        }
        ;
        throw new Error("Failed pattern match at NcaFft (line 254, column 11 - line 280, column 61): " + [params.viewMode.constructor.name]);
      })();
      var finalCol = (function() {
        if (onCutRing) {
          return mix3(col)(vec3(1)(0.35)(0.35))(0.85);
        }
        ;
        return col;
      })();
      return vec4(vec3X(finalCol))(vec3Y(finalCol))(vec3Z(finalCol))(1);
    };
  };
};
var maxNeighborAlpha = function(grid) {
  return function(w) {
    return function(h) {
      return function(x) {
        return function(y) {
          var a22 = vec4W(readCell(grid)(w)(h)(x + 1 | 0)(y + 1 | 0).s0);
          var a21 = vec4W(readCell(grid)(w)(h)(x + 1 | 0)(y).s0);
          var a20 = vec4W(readCell(grid)(w)(h)(x + 1 | 0)(y - 1 | 0).s0);
          var a12 = vec4W(readCell(grid)(w)(h)(x)(y + 1 | 0).s0);
          var a11 = vec4W(readCell(grid)(w)(h)(x)(y).s0);
          var a10 = vec4W(readCell(grid)(w)(h)(x)(y - 1 | 0).s0);
          var a02 = vec4W(readCell(grid)(w)(h)(x - 1 | 0)(y + 1 | 0).s0);
          var m2 = maxF(a02)(maxF(a12)(a22));
          var a01 = vec4W(readCell(grid)(w)(h)(x - 1 | 0)(y).s0);
          var m1 = maxF(a01)(maxF(a11)(a21));
          var a00 = vec4W(readCell(grid)(w)(h)(x - 1 | 0)(y - 1 | 0).s0);
          var m0 = maxF(a00)(maxF(a10)(a20));
          return maxF(m0)(maxF(m1)(m2));
        };
      };
    };
  };
};
var stepNca = function(params) {
  return function(grid) {
    return function(weights) {
      return function(v) {
        return function(v1) {
          var dy = toNumber(v.value1) - params.cutY;
          var dx = toNumber(v.value0) - params.cutX;
          var inCut = params.cutActive && dx * dx + dy * dy <= params.cutRadius * params.cutRadius;
          if (inCut) {
            return zeroCell;
          }
          ;
          var $39 = maxNeighborAlpha(grid)(v1.value0)(v1.value1)(v.value0)(v.value1) <= 0.1;
          if ($39) {
            return zeroCell;
          }
          ;
          var zeroH = toHalf(0);
          var twoH = toHalf(2);
          var tr = readCell(grid)(v1.value0)(v1.value1)(v.value0 + 1 | 0)(v.value1 - 1 | 0);
          var tl = readCell(grid)(v1.value0)(v1.value1)(v.value0 - 1 | 0)(v.value1 - 1 | 0);
          var tc = readCell(grid)(v1.value0)(v1.value1)(v.value0)(v.value1 - 1 | 0);
          var s8 = toHalf(0.125);
          var sobelX = function(a0) {
            return function(b0) {
              return function(c0) {
                return function(d0) {
                  return function(e0) {
                    return function(f0) {
                      return scale4h(s8)(sub4h(add4h(add4h(toVec4h(d0))(scale4h(twoH)(toVec4h(e0))))(toVec4h(f0)))(add4h(add4h(toVec4h(a0))(scale4h(twoH)(toVec4h(b0))))(toVec4h(c0))));
                    };
                  };
                };
              };
            };
          };
          var sobelY = function(a0) {
            return function(b0) {
              return function(c0) {
                return function(d0) {
                  return function(e0) {
                    return function(f0) {
                      return scale4h(s8)(sub4h(add4h(add4h(toVec4h(d0))(scale4h(twoH)(toVec4h(e0))))(toVec4h(f0)))(add4h(add4h(toVec4h(a0))(scale4h(twoH)(toVec4h(b0))))(toVec4h(c0))));
                    };
                  };
                };
              };
            };
          };
          var mr = readCell(grid)(v1.value0)(v1.value1)(v.value0 + 1 | 0)(v.value1);
          var ml = readCell(grid)(v1.value0)(v1.value1)(v.value0 - 1 | 0)(v.value1);
          var mc = readCell(grid)(v1.value0)(v1.value1)(v.value0)(v.value1);
          var p0 = toVec4h(mc.s0);
          var p1 = toVec4h(mc.s1);
          var p2 = toVec4h(mc.s2);
          var lo4 = toVec4h(vec4(-2)(-2)(-2)(-2));
          var hi4 = toVec4h(vec4(2)(2)(2)(2));
          var br = readCell(grid)(v1.value0)(v1.value1)(v.value0 + 1 | 0)(v.value1 + 1 | 0);
          var bl = readCell(grid)(v1.value0)(v1.value1)(v.value0 - 1 | 0)(v.value1 + 1 | 0);
          var p3 = sobelX(tl.s0)(ml.s0)(bl.s0)(tr.s0)(mr.s0)(br.s0);
          var p4 = sobelX(tl.s1)(ml.s1)(bl.s1)(tr.s1)(mr.s1)(br.s1);
          var p5 = sobelX(tl.s2)(ml.s2)(bl.s2)(tr.s2)(mr.s2)(br.s2);
          var bc = readCell(grid)(v1.value0)(v1.value1)(v.value0)(v.value1 + 1 | 0);
          var p6 = sobelY(tl.s0)(tc.s0)(tr.s0)(bl.s0)(bc.s0)(br.s0);
          var p7 = sobelY(tl.s1)(tc.s1)(tr.s1)(bl.s1)(bc.s1)(br.s1);
          var p8 = sobelY(tl.s2)(tc.s2)(tr.s2)(bl.s2)(bc.s2)(br.s2);
          var evalHidden = function(j) {
            var row = j * 9 | 0;
            var d4 = dot4h(p8)(toVec4h(index(weights)(row + 8 | 0)));
            var d3 = addH(dot4h(p6)(toVec4h(index(weights)(row + 6 | 0))))(dot4h(p7)(toVec4h(index(weights)(row + 7 | 0))));
            var d2 = addH(dot4h(p4)(toVec4h(index(weights)(row + 4 | 0))))(dot4h(p5)(toVec4h(index(weights)(row + 5 | 0))));
            var d1 = addH(dot4h(p2)(toVec4h(index(weights)(row + 2 | 0))))(dot4h(p3)(toVec4h(index(weights)(row + 3 | 0))));
            var d0 = addH(dot4h(p0)(toVec4h(index(weights)(row + 0 | 0))))(dot4h(p1)(toVec4h(index(weights)(row + 1 | 0))));
            var acc0 = weightScalar(weights)((288 * 4 | 0) + j | 0);
            var pre = addH(acc0)(addH(addH(d0)(d1))(addH(addH(d2)(d3))(d4)));
            return maxH(zeroH)(pre);
          };
          var h0 = vec4h(evalHidden(0))(evalHidden(1))(evalHidden(2))(evalHidden(3));
          var h1 = vec4h(evalHidden(4))(evalHidden(5))(evalHidden(6))(evalHidden(7));
          var h2 = vec4h(evalHidden(8))(evalHidden(9))(evalHidden(10))(evalHidden(11));
          var h3 = vec4h(evalHidden(12))(evalHidden(13))(evalHidden(14))(evalHidden(15));
          var h4 = vec4h(evalHidden(16))(evalHidden(17))(evalHidden(18))(evalHidden(19));
          var h5 = vec4h(evalHidden(20))(evalHidden(21))(evalHidden(22))(evalHidden(23));
          var h6 = vec4h(evalHidden(24))(evalHidden(25))(evalHidden(26))(evalHidden(27));
          var h7 = vec4h(evalHidden(28))(evalHidden(29))(evalHidden(30))(evalHidden(31));
          var evalOut = function(o) {
            var row = 296 + (o * 8 | 0) | 0;
            var bVal = weightScalar(weights)((392 * 4 | 0) + o | 0);
            var a3 = addH(dot4h(h6)(toVec4h(index(weights)(row + 6 | 0))))(dot4h(h7)(toVec4h(index(weights)(row + 7 | 0))));
            var a2 = addH(dot4h(h4)(toVec4h(index(weights)(row + 4 | 0))))(dot4h(h5)(toVec4h(index(weights)(row + 5 | 0))));
            var a1 = addH(dot4h(h2)(toVec4h(index(weights)(row + 2 | 0))))(dot4h(h3)(toVec4h(index(weights)(row + 3 | 0))));
            var a0 = addH(dot4h(h0)(toVec4h(index(weights)(row + 0 | 0))))(dot4h(h1)(toVec4h(index(weights)(row + 1 | 0))));
            return addH(bVal)(addH(addH(a0)(a1))(addH(a2)(a3)));
          };
          var dS0 = vec4h(evalOut(0))(evalOut(1))(evalOut(2))(evalOut(3));
          var nS0 = fromVec4h(clamp4h(add4h(p0)(dS0))(lo4)(hi4));
          var dS1 = vec4h(evalOut(4))(evalOut(5))(evalOut(6))(evalOut(7));
          var nS1 = fromVec4h(clamp4h(add4h(p1)(dS1))(lo4)(hi4));
          var dS2 = vec4h(evalOut(8))(evalOut(9))(evalOut(10))(evalOut(11));
          var nS2 = fromVec4h(clamp4h(add4h(p2)(dS2))(lo4)(hi4));
          return {
            s0: nS0,
            s1: nS1,
            s2: nS2
          };
        };
      };
    };
  };
};
var maskAlive = function(_params) {
  return function(grid) {
    return function(_weights) {
      return function(v) {
        return function(v1) {
          var $49 = maxNeighborAlpha(grid)(v1.value0)(v1.value1)(v.value0)(v.value1) > 0.1;
          if ($49) {
            return readCell(grid)(v1.value0)(v1.value1)(v.value0)(v.value1);
          }
          ;
          return zeroCell;
        };
      };
    };
  };
};
var fftStore = function(_params) {
  return function(shared) {
    return function(info) {
      var c = index(shared)(info.localIndex);
      var mag = sqrt2(c.re * c.re + c.im * c.im) / 128;
      var db = 20 * (log2(maxF(1e-4)(mag)) / 2.3025851);
      return {
        re: c.re,
        im: c.im,
        mag,
        db
      };
    };
  };
};
var fftStep = function(_params) {
  return function(round2) {
    return function(shared) {
      return function(info) {
        var halfSize = 1 << round2;
        var isUpper = (info.localIndex & halfSize) !== 0;
        var k = info.localIndex & (halfSize - 1 | 0);
        var loIdx = (function() {
          if (isUpper) {
            return info.localIndex - halfSize | 0;
          }
          ;
          return info.localIndex;
        })();
        var hiIdx = loIdx + halfSize | 0;
        var fullSize = 2 << round2;
        var b = index(shared)(hiIdx);
        var angle = -2 * pi2 * toNumber(k) / toNumber(fullSize);
        var wi = sin2(angle);
        var wr = cos2(angle);
        var ti = wr * b.im + wi * b.re;
        var tr = wr * b.re - wi * b.im;
        var a = index(shared)(loIdx);
        if (isUpper) {
          return {
            re: a.re - tr,
            im: a.im - ti
          };
        }
        ;
        return {
          re: a.re + tr,
          im: a.im + ti
        };
      };
    };
  };
};
var fftLoad = function(params) {
  return function(samples) {
    return function(info) {
      var nU = fromInt(256);
      var onesCheck = toInt(countOneBits(nU));
      var scale = (function() {
        var $56 = onesCheck === 1;
        if ($56) {
          return params.gain;
        }
        ;
        return params.gain;
      })();
      var tz = countTrailingZeros(nU);
      var logN = firstLeadingBit(nU);
      var shiftAmt = subU(fromInt(32))((function() {
        var $57 = toInt(tz) === toInt(logN);
        if ($57) {
          return logN;
        }
        ;
        return tz;
      })());
      var revIdx = toInt(andU(shrU(reverseBits(fromInt(info.localIndex)))(shiftAmt))(fromInt(255)));
      var rawSample = index(samples)(revIdx);
      var w = (function() {
        if (params.applyWindow) {
          return 0.5 * (1 - cos2(2 * pi2 * toNumber(revIdx) / 255));
        }
        ;
        return 1;
      })();
      return {
        re: rawSample * w * scale,
        im: 0
      };
    };
  };
};
export {
  AliveMask,
  Emblem,
  Morphogens,
  fftLoad,
  fftStep,
  fftStore,
  maskAlive,
  redMaxLoad,
  redMaxStep,
  redMaxStore,
  redSumLoad,
  redSumStep,
  redSumStore,
  reduceStepMax,
  reduceStepSum,
  renderNca,
  runWorkgroup,
  runWorkgroupNoParams,
  stepNca
};
