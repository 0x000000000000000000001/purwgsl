var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// demo/bitonic-scan/output/Data.EuclideanRing/foreign.js
var intDegree = /* @__PURE__ */ __name(function(x) {
  return Math.min(Math.abs(x), 2147483647);
}, "intDegree");
var intDiv = /* @__PURE__ */ __name(function(x) {
  return function(y) {
    if (y === 0) return 0;
    return y > 0 ? Math.floor(x / y) : -Math.floor(x / -y);
  };
}, "intDiv");
var intMod = /* @__PURE__ */ __name(function(x) {
  return function(y) {
    if (y === 0) return 0;
    var yy = Math.abs(y);
    return (x % yy + yy) % yy;
  };
}, "intMod");

// demo/bitonic-scan/output/Data.Ring/foreign.js
var intSub = /* @__PURE__ */ __name(function(x) {
  return function(y) {
    return x - y | 0;
  };
}, "intSub");

// demo/bitonic-scan/output/Data.Semiring/foreign.js
var intAdd = /* @__PURE__ */ __name(function(x) {
  return function(y) {
    return x + y | 0;
  };
}, "intAdd");
var intMul = /* @__PURE__ */ __name(function(x) {
  return function(y) {
    return x * y | 0;
  };
}, "intMul");

// demo/bitonic-scan/output/Data.Unit/foreign.js
var unit = void 0;

// demo/bitonic-scan/output/Data.Semiring/index.js
var semiringInt = {
  add: intAdd,
  zero: 0,
  mul: intMul,
  one: 1
};

// demo/bitonic-scan/output/Data.Ring/index.js
var ringInt = {
  sub: intSub,
  Semiring0: /* @__PURE__ */ __name(function() {
    return semiringInt;
  }, "Semiring0")
};

// demo/bitonic-scan/output/Data.CommutativeRing/index.js
var commutativeRingInt = {
  Ring0: /* @__PURE__ */ __name(function() {
    return ringInt;
  }, "Ring0")
};

// demo/bitonic-scan/output/Data.Eq/foreign.js
var refEq = /* @__PURE__ */ __name(function(r1) {
  return function(r2) {
    return r1 === r2;
  };
}, "refEq");
var eqIntImpl = refEq;

// demo/bitonic-scan/output/Data.Eq/index.js
var eqInt = {
  eq: eqIntImpl
};

// demo/bitonic-scan/output/Data.EuclideanRing/index.js
var euclideanRingInt = {
  degree: intDegree,
  div: intDiv,
  mod: intMod,
  CommutativeRing0: /* @__PURE__ */ __name(function() {
    return commutativeRingInt;
  }, "CommutativeRing0")
};
var div = /* @__PURE__ */ __name(function(dict) {
  return dict.div;
}, "div");

// demo/bitonic-scan/output/Data.Int/foreign.js
var fromNumberImpl = /* @__PURE__ */ __name(function(just) {
  return function(nothing) {
    return function(n) {
      return (n | 0) === n ? just(n) : nothing;
    };
  };
}, "fromNumberImpl");
var toNumber = /* @__PURE__ */ __name(function(n) {
  return n;
}, "toNumber");

// demo/bitonic-scan/output/Control.Semigroupoid/index.js
var semigroupoidFn = {
  compose: /* @__PURE__ */ __name(function(f) {
    return function(g) {
      return function(x) {
        return f(g(x));
      };
    };
  }, "compose")
};

// demo/bitonic-scan/output/Control.Category/index.js
var identity = /* @__PURE__ */ __name(function(dict) {
  return dict.identity;
}, "identity");
var categoryFn = {
  identity: /* @__PURE__ */ __name(function(x) {
    return x;
  }, "identity"),
  Semigroupoid0: /* @__PURE__ */ __name(function() {
    return semigroupoidFn;
  }, "Semigroupoid0")
};

// demo/bitonic-scan/output/Data.Boolean/index.js
var otherwise = true;

// demo/bitonic-scan/output/Data.Bounded/foreign.js
var topInt = 2147483647;
var bottomInt = -2147483648;
var topChar = String.fromCharCode(65535);
var bottomChar = String.fromCharCode(0);
var topNumber = Number.POSITIVE_INFINITY;
var bottomNumber = Number.NEGATIVE_INFINITY;

// demo/bitonic-scan/output/Data.Ord/foreign.js
var unsafeCompareImpl = /* @__PURE__ */ __name(function(lt) {
  return function(eq2) {
    return function(gt) {
      return function(x) {
        return function(y) {
          return x < y ? lt : x === y ? eq2 : gt;
        };
      };
    };
  };
}, "unsafeCompareImpl");
var ordIntImpl = unsafeCompareImpl;

// demo/bitonic-scan/output/Data.Ordering/index.js
var LT = /* @__PURE__ */ (function() {
  function LT2() {
  }
  __name(LT2, "LT");
  ;
  LT2.value = new LT2();
  return LT2;
})();
var GT = /* @__PURE__ */ (function() {
  function GT2() {
  }
  __name(GT2, "GT");
  ;
  GT2.value = new GT2();
  return GT2;
})();
var EQ = /* @__PURE__ */ (function() {
  function EQ2() {
  }
  __name(EQ2, "EQ");
  ;
  EQ2.value = new EQ2();
  return EQ2;
})();

// demo/bitonic-scan/output/Data.Ord/index.js
var ordInt = /* @__PURE__ */ (function() {
  return {
    compare: ordIntImpl(LT.value)(EQ.value)(GT.value),
    Eq0: /* @__PURE__ */ __name(function() {
      return eqInt;
    }, "Eq0")
  };
})();

// demo/bitonic-scan/output/Data.Bounded/index.js
var top = /* @__PURE__ */ __name(function(dict) {
  return dict.top;
}, "top");
var boundedInt = {
  top: topInt,
  bottom: bottomInt,
  Ord0: /* @__PURE__ */ __name(function() {
    return ordInt;
  }, "Ord0")
};
var bottom = /* @__PURE__ */ __name(function(dict) {
  return dict.bottom;
}, "bottom");

// demo/bitonic-scan/output/Data.Maybe/index.js
var identity1 = /* @__PURE__ */ identity(categoryFn);
var Nothing = /* @__PURE__ */ (function() {
  function Nothing2() {
  }
  __name(Nothing2, "Nothing");
  ;
  Nothing2.value = new Nothing2();
  return Nothing2;
})();
var Just = /* @__PURE__ */ (function() {
  function Just2(value0) {
    this.value0 = value0;
  }
  __name(Just2, "Just");
  ;
  Just2.create = function(value0) {
    return new Just2(value0);
  };
  return Just2;
})();
var maybe = /* @__PURE__ */ __name(function(v) {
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
}, "maybe");
var fromMaybe = /* @__PURE__ */ __name(function(a) {
  return maybe(a)(identity1);
}, "fromMaybe");

// demo/bitonic-scan/output/Data.Number/foreign.js
var isFiniteImpl = isFinite;
var cos = Math.cos;
var floor = Math.floor;

// demo/bitonic-scan/output/Data.Int/index.js
var top2 = /* @__PURE__ */ top(boundedInt);
var bottom2 = /* @__PURE__ */ bottom(boundedInt);
var fromNumber = /* @__PURE__ */ (function() {
  return fromNumberImpl(Just.create)(Nothing.value);
})();
var unsafeClamp = /* @__PURE__ */ __name(function(x) {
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
}, "unsafeClamp");
var floor2 = /* @__PURE__ */ __name(function($29) {
  return unsafeClamp(floor($29));
}, "floor");

// demo/bitonic-scan/output/Purwgsl.Buffer/foreign.js
var length = /* @__PURE__ */ __name((arr) => arr.length, "length");
var index = /* @__PURE__ */ __name((arr) => (i) => arr[i], "index");

// demo/bitonic-scan/output/Purwgsl.FixedArray/index.js
var FixedArray = /* @__PURE__ */ (function() {
  function FixedArray2(value0) {
    this.value0 = value0;
  }
  __name(FixedArray2, "FixedArray");
  ;
  FixedArray2.create = function(value0) {
    return new FixedArray2(value0);
  };
  return FixedArray2;
})();
var length2 = /* @__PURE__ */ __name(function(v) {
  return length(v.value0);
}, "length");
var fromArray = /* @__PURE__ */ (function() {
  return FixedArray.create;
})();
var at = /* @__PURE__ */ __name(function(v) {
  return function(i) {
    var n = length(v.value0);
    var ci = (function() {
      var $6 = i < 0;
      if ($6) {
        return 0;
      }
      ;
      var $7 = i >= n;
      if ($7) {
        return n - 1 | 0;
      }
      ;
      return i;
    })();
    return index(v.value0)(ci);
  };
}, "at");

// demo/bitonic-scan/output/Purwgsl.Math/index.js
var minF = /* @__PURE__ */ __name(function(a) {
  return function(b) {
    var $4 = a < b;
    if ($4) {
      return a;
    }
    ;
    return b;
  };
}, "minF");
var maxF = /* @__PURE__ */ __name(function(a) {
  return function(b) {
    var $5 = a > b;
    if ($5) {
      return a;
    }
    ;
    return b;
  };
}, "maxF");
var cos2 = cos;
var clampF = /* @__PURE__ */ __name(function(x) {
  return function(lo) {
    return function(hi) {
      return maxF(lo)(minF(hi)(x));
    };
  };
}, "clampF");
var smoothstep = /* @__PURE__ */ __name(function(edge0) {
  return function(edge1) {
    return function(x) {
      var t = clampF((x - edge0) / (edge1 - edge0))(0)(1);
      return t * t * (3 - 2 * t);
    };
  };
}, "smoothstep");

// demo/bitonic-scan/output/Purwgsl.Random/foreign.js
var imul = /* @__PURE__ */ __name((a) => (b) => Math.imul(a, b), "imul");
var _buf = new ArrayBuffer(4);
var _i32 = new Int32Array(_buf);
var _f32 = new Float32Array(_buf);

// demo/bitonic-scan/output/Purwgsl.Vec/index.js
var Vec4 = /* @__PURE__ */ (function() {
  function Vec42(value0, value1, value2, value3) {
    this.value0 = value0;
    this.value1 = value1;
    this.value2 = value2;
    this.value3 = value3;
  }
  __name(Vec42, "Vec4");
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
  __name(Vec3i2, "Vec3i");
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
  __name(Vec32, "Vec3");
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
var Vec2i = /* @__PURE__ */ (function() {
  function Vec2i2(value0, value1) {
    this.value0 = value0;
    this.value1 = value1;
  }
  __name(Vec2i2, "Vec2i");
  ;
  Vec2i2.create = function(value0) {
    return function(value1) {
      return new Vec2i2(value0, value1);
    };
  };
  return Vec2i2;
})();
var Vec2 = /* @__PURE__ */ (function() {
  function Vec22(value0, value1) {
    this.value0 = value0;
    this.value1 = value1;
  }
  __name(Vec22, "Vec2");
  ;
  Vec22.create = function(value0) {
    return function(value1) {
      return new Vec22(value0, value1);
    };
  };
  return Vec22;
})();
var vec4 = /* @__PURE__ */ (function() {
  return Vec4.create;
})();
var vec3i = /* @__PURE__ */ (function() {
  return Vec3i.create;
})();
var vec3 = /* @__PURE__ */ (function() {
  return Vec3.create;
})();
var vec2i = /* @__PURE__ */ (function() {
  return Vec2i.create;
})();
var vec2 = /* @__PURE__ */ (function() {
  return Vec2.create;
})();
var scale3 = /* @__PURE__ */ __name(function(s) {
  return function(v) {
    return new Vec3(v.value0 * s, v.value1 * s, v.value2 * s);
  };
}, "scale3");
var mix3 = /* @__PURE__ */ __name(function(v) {
  return function(v1) {
    return function(t) {
      return new Vec3(v.value0 + (v1.value0 - v.value0) * t, v.value1 + (v1.value1 - v.value1) * t, v.value2 + (v1.value2 - v.value2) * t);
    };
  };
}, "mix3");
var min3 = /* @__PURE__ */ __name(function(v) {
  return function(v1) {
    return new Vec3((function() {
      var $456 = v.value0 < v1.value0;
      if ($456) {
        return v.value0;
      }
      ;
      return v1.value0;
    })(), (function() {
      var $457 = v.value1 < v1.value1;
      if ($457) {
        return v.value1;
      }
      ;
      return v1.value1;
    })(), (function() {
      var $458 = v.value2 < v1.value2;
      if ($458) {
        return v.value2;
      }
      ;
      return v1.value2;
    })());
  };
}, "min3");
var max3 = /* @__PURE__ */ __name(function(v) {
  return function(v1) {
    return new Vec3((function() {
      var $475 = v.value0 > v1.value0;
      if ($475) {
        return v.value0;
      }
      ;
      return v1.value0;
    })(), (function() {
      var $476 = v.value1 > v1.value1;
      if ($476) {
        return v.value1;
      }
      ;
      return v1.value1;
    })(), (function() {
      var $477 = v.value2 > v1.value2;
      if ($477) {
        return v.value2;
      }
      ;
      return v1.value2;
    })());
  };
}, "max3");
var clamp3 = /* @__PURE__ */ __name(function(v) {
  return function(lo) {
    return function(hi) {
      return max3(lo)(min3(hi)(v));
    };
  };
}, "clamp3");
var add3 = /* @__PURE__ */ __name(function(v) {
  return function(v1) {
    return new Vec3(v.value0 + v1.value0, v.value1 + v1.value1, v.value2 + v1.value2);
  };
}, "add3");

// demo/bitonic-scan/output/Purwgsl.Random/index.js
var pcgHash = /* @__PURE__ */ __name(function(x) {
  var h0 = imul(x + 123456789 | 0)(747796405) + (-1403630843 | 0) | 0;
  var h1 = h0 ^ h0 >>> 16;
  var h2 = imul(h1)(-2048144789 | 0);
  var h3 = h2 ^ h2 >>> 13;
  var h4 = imul(h3)(-1028477387 | 0);
  return h4 ^ h4 >>> 16;
}, "pcgHash");
var rand01 = /* @__PURE__ */ __name(function(seed) {
  var h = pcgHash(seed);
  var mant = h >>> 8;
  return toNumber(mant) / 16777216;
}, "rand01");

// demo/bitonic-scan/output/Purwgsl.Workgroup/foreign.js
var runWorkgroupImpl = /* @__PURE__ */ __name((mkVec3i) => (wgSize) => (rounds) => (loadFn) => (stepFn) => (storeFn) => (params) => (input) => {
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
}, "runWorkgroupImpl");

// demo/bitonic-scan/output/Purwgsl.Workgroup/index.js
var runWorkgroup = /* @__PURE__ */ runWorkgroupImpl(vec3i);
var runWorkgroupNoParams = /* @__PURE__ */ __name(function(wgSize) {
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
}, "runWorkgroupNoParams");

// demo/bitonic-scan/output/BitonicScan/index.js
var Ascending = /* @__PURE__ */ (function() {
  function Ascending2(value0) {
    this.value0 = value0;
  }
  __name(Ascending2, "Ascending");
  ;
  Ascending2.create = function(value0) {
    return new Ascending2(value0);
  };
  return Ascending2;
})();
var Descending = /* @__PURE__ */ (function() {
  function Descending2(value0) {
    this.value0 = value0;
  }
  __name(Descending2, "Descending");
  ;
  Descending2.create = function(value0) {
    return new Descending2(value0);
  };
  return Descending2;
})();
var WaveSplit = /* @__PURE__ */ (function() {
  function WaveSplit2(value0) {
    this.value0 = value0;
  }
  __name(WaveSplit2, "WaveSplit");
  ;
  WaveSplit2.create = function(value0) {
    return new WaveSplit2(value0);
  };
  return WaveSplit2;
})();
var InclusiveSum = /* @__PURE__ */ (function() {
  function InclusiveSum2(value0) {
    this.value0 = value0;
  }
  __name(InclusiveSum2, "InclusiveSum");
  ;
  InclusiveSum2.create = function(value0) {
    return new InclusiveSum2(value0);
  };
  return InclusiveSum2;
})();
var ExclusiveSum = /* @__PURE__ */ (function() {
  function ExclusiveSum2(value0) {
    this.value0 = value0;
  }
  __name(ExclusiveSum2, "ExclusiveSum");
  ;
  ExclusiveSum2.create = function(value0) {
    return new ExclusiveSum2(value0);
  };
  return ExclusiveSum2;
})();
var PrefixMax = /* @__PURE__ */ (function() {
  function PrefixMax2(value0) {
    this.value0 = value0;
  }
  __name(PrefixMax2, "PrefixMax");
  ;
  PrefixMax2.create = function(value0) {
    return new PrefixMax2(value0);
  };
  return PrefixMax2;
})();
var wantAscending = /* @__PURE__ */ __name(function(order) {
  return function(gIdx) {
    return function(k) {
      var bitK = (gIdx & k) !== 0;
      if (order instanceof Ascending) {
        return !bitK;
      }
      ;
      if (order instanceof Descending) {
        return bitK;
      }
      ;
      if (order instanceof WaveSplit) {
        return !bitK;
      }
      ;
      throw new Error("Failed pattern match at BitonicScan (line 133, column 5 - line 136, column 30): " + [order.constructor.name]);
    };
  };
}, "wantAscending");
var vsScanVis = /* @__PURE__ */ __name(function(params) {
  return function(vals) {
    return function(iid) {
      return function(v) {
        var totalBuf = length(vals);
        var n = maxF(1)(toNumber(params.count));
        var sampleIdx = floor2(toNumber(iid) / n * toNumber(totalBuf));
        var clampedIdx = (function() {
          var $13 = sampleIdx >= totalBuf;
          if ($13) {
            return totalBuf - 1 | 0;
          }
          ;
          var $14 = sampleIdx < 0;
          if ($14) {
            return 0;
          }
          ;
          return sampleIdx;
        })();
        var rawVal = index(vals)(clampedIdx);
        var normVal = clampF(rawVal / maxF(1e-4)(params.maxVal))(0)(1);
        var h = 0.03 + normVal * 1.58;
        var py = -0.82 + v.pos.value1 * h;
        var cLo = (function() {
          var $15 = params.visMode === 1;
          if ($15) {
            return vec3(0.14)(0.18)(0.36);
          }
          ;
          return vec3(0.06)(0.32)(0.78);
        })();
        var cHi = (function() {
          var $16 = params.visMode === 1;
          if ($16) {
            return vec3(0.48)(0.64)(0.98);
          }
          ;
          return vec3(0.24)(0.98)(0.86);
        })();
        var c = mix3(cLo)(cHi)(clampF(v.pos.value1 * 0.8 + normVal * 0.3)(0)(1));
        var barW = 1.92 / n;
        var x0 = -0.96 + toNumber(iid) * barW;
        var px = x0 + v.pos.value0 * barW * 1.12;
        return {
          clipPos: vec4(px)(py)(0)(1),
          color: c,
          uv: v.pos
        };
      };
    };
  };
}, "vsScanVis");
var storeScan = /* @__PURE__ */ __name(function(params) {
  return function(shared) {
    return function(info) {
      if (params.op instanceof ExclusiveSum) {
        var $18 = params.mode === 0;
        if ($18) {
          var $19 = info.localIndex === 0;
          if ($19) {
            return 0;
          }
          ;
          return index(shared)(info.localIndex - 1 | 0);
        }
        ;
        return index(shared)(info.localIndex);
      }
      ;
      return index(shared)(info.localIndex);
    };
  };
}, "storeScan");
var storeBitonic = /* @__PURE__ */ __name(function(v) {
  return function(shared) {
    return function(info) {
      return index(shared)(info.localIndex);
    };
  };
}, "storeBitonic");
var spectrumColor = /* @__PURE__ */ __name(function(tRaw) {
  var t = clampF(tRaw)(0)(1);
  var r = 0.52 + 0.48 * cos2(6.283185 * (t * 0.85 + 0.02));
  var g = 0.52 + 0.48 * cos2(6.283185 * (t * 0.85 + 0.34));
  var b = 0.54 + 0.46 * cos2(6.283185 * (t * 0.85 + 0.67));
  return clamp3(vec3(r)(g)(b))(vec3(0)(0)(0))(vec3(1)(1)(1));
}, "spectrumColor");
var vsSortVis = /* @__PURE__ */ __name(function(params) {
  return function(items) {
    return function(iid) {
      return function(v) {
        var totalBuf = length(items);
        var n = maxF(1)(toNumber(params.count));
        var sampleIdx = floor2(toNumber(iid) / n * toNumber(totalBuf));
        var clampedIdx = (function() {
          var $27 = sampleIdx >= totalBuf;
          if ($27) {
            return totalBuf - 1 | 0;
          }
          ;
          var $28 = sampleIdx < 0;
          if ($28) {
            return 0;
          }
          ;
          return sampleIdx;
        })();
        var item = index(items)(clampedIdx);
        var normKey = clampF(item.key / maxF(1e-4)(params.maxVal))(0)(1);
        var geom = (function() {
          var $29 = params.visMode === 1;
          if ($29) {
            var row = div(euclideanRingInt)(iid)(64);
            var col = iid - (row * 64 | 0) | 0;
            var cellW = 1.88 / toNumber(64);
            var cx = -0.94 + (toNumber(col) + 0.5) * cellW;
            var px = cx + (v.pos.value0 - 0.5) * cellW * 0.92;
            var cellH = 1.62 / toNumber(64);
            var cy = 0.8 - (toNumber(row) + 0.5) * cellH;
            var py = cy + (v.pos.value1 - 0.5) * cellH * 0.92;
            return {
              x: px,
              y: py,
              col: spectrumColor(normKey)
            };
          }
          ;
          var $30 = params.visMode === 2;
          if ($30) {
            var h = 0.04 + normKey * 1.54;
            var py = -0.82 + v.pos.value1 * h;
            var cLo = vec3(0.08)(0.36)(0.84);
            var cHi = vec3(0.3)(0.96)(0.88);
            var c = mix3(cLo)(cHi)(clampF(v.pos.value1 * 0.85 + normKey * 0.25)(0)(1));
            var barW = 1.9 / n;
            var x0 = -0.95 + toNumber(iid) * barW;
            var px = x0 + v.pos.value0 * barW * 1.15;
            return {
              x: px,
              y: py,
              col: c
            };
          }
          ;
          var h = 0.06 + normKey * 1.56;
          var py = -0.82 + v.pos.value1 * h;
          var baseCol = spectrumColor(normKey);
          var c = mix3(scale3(0.55)(baseCol))(add3(scale3(0.88)(baseCol))(vec3(0.16)(0.16)(0.2)))(v.pos.value1);
          var barW = 1.92 / n;
          var x0 = -0.96 + toNumber(iid) * barW;
          var px = x0 + v.pos.value0 * barW * 0.88;
          return {
            x: px,
            y: py,
            col: c
          };
        })();
        return {
          clipPos: vec4(geom.x)(geom.y)(0)(1),
          color: geom.col,
          uv: v.pos
        };
      };
    };
  };
}, "vsSortVis");
var scanIdentity = /* @__PURE__ */ __name(function(op) {
  if (op instanceof InclusiveSum) {
    return 0;
  }
  ;
  if (op instanceof ExclusiveSum) {
    return 0;
  }
  ;
  if (op instanceof PrefixMax) {
    return -1e20;
  }
  ;
  throw new Error("Failed pattern match at BitonicScan (line 224, column 19 - line 227, column 25): " + [op.constructor.name]);
}, "scanIdentity");
var scanCombineOp = /* @__PURE__ */ __name(function(op) {
  return function(a) {
    return function(b) {
      if (op instanceof InclusiveSum) {
        return a + b;
      }
      ;
      if (op instanceof ExclusiveSum) {
        return a + b;
      }
      ;
      if (op instanceof PrefixMax) {
        return maxF(a)(b);
      }
      ;
      throw new Error("Failed pattern match at BitonicScan (line 230, column 24 - line 233, column 31): " + [op.constructor.name]);
    };
  };
}, "scanCombineOp");
var stepScan = /* @__PURE__ */ __name(function(params) {
  return function(round2) {
    return function(shared) {
      return function(info) {
        var stride = 1 << round2;
        var cur = index(shared)(info.localIndex);
        var $39 = info.localIndex >= stride;
        if ($39) {
          var prev = index(shared)(info.localIndex - stride | 0);
          return scanCombineOp(params.op)(prev)(cur);
        }
        ;
        return cur;
      };
    };
  };
}, "stepScan");
var stepScanCombine = /* @__PURE__ */ __name(function(params) {
  return function(bufIn) {
    return function(idx) {
      var cur = index(bufIn)(idx);
      var bs = (function() {
        var $40 = params.blockSize < 1;
        if ($40) {
          return 256;
        }
        ;
        return params.blockSize;
      })();
      var $41 = params.mode === 1;
      if ($41) {
        var numBlocks = div(euclideanRingInt)(params.dataLen)(bs);
        var blockIdx = idx - params.totalsOffset | 0;
        var $42 = blockIdx >= 0 && blockIdx < numBlocks;
        if ($42) {
          var lastElemIdx = ((blockIdx + 1 | 0) * bs | 0) - 1 | 0;
          return index(bufIn)(lastElemIdx);
        }
        ;
        return cur;
      }
      ;
      var $43 = idx < params.dataLen;
      if ($43) {
        if (params.op instanceof ExclusiveSum) {
          var $45 = idx === 0;
          if ($45) {
            return 0;
          }
          ;
          var prevIdx = idx - 1 | 0;
          var prevVal = index(bufIn)(prevIdx);
          var prevBlock = div(euclideanRingInt)(prevIdx)(bs);
          var $46 = prevBlock > 0;
          if ($46) {
            return index(bufIn)((params.totalsOffset + prevBlock | 0) - 1 | 0) + prevVal;
          }
          ;
          return prevVal;
        }
        ;
        var blockIdx = div(euclideanRingInt)(idx)(bs);
        var $48 = blockIdx > 0;
        if ($48) {
          var blockOffset = index(bufIn)((params.totalsOffset + blockIdx | 0) - 1 | 0);
          return scanCombineOp(params.op)(blockOffset)(cur);
        }
        ;
        return cur;
      }
      ;
      return cur;
    };
  };
}, "stepScanCombine");
var pickItem = /* @__PURE__ */ __name(function(a) {
  return function(b) {
    return function(isLeft) {
      return function(asc) {
        var takeMin = isLeft && asc || !isLeft && !asc;
        var aLess = (function() {
          var $49 = a.key === b.key;
          if ($49) {
            return a.value < b.value;
          }
          ;
          return a.key < b.key;
        })();
        if (takeMin) {
          if (aLess) {
            return a;
          }
          ;
          return b;
        }
        ;
        if (aLess) {
          return b;
        }
        ;
        return a;
      };
    };
  };
}, "pickItem");
var loadScan = /* @__PURE__ */ __name(function(params) {
  return function(bufIn) {
    return function(info) {
      var n = length(bufIn);
      var $57 = info.globalId.value0 < params.dataLen && info.globalId.value0 < n;
      if ($57) {
        return index(bufIn)(info.globalId.value0);
      }
      ;
      return scanIdentity(params.op);
    };
  };
}, "loadScan");
var loadBitonic = /* @__PURE__ */ __name(function(v) {
  return function(bufIn) {
    return function(info) {
      var n = length(bufIn);
      var $62 = info.globalId.value0 < n;
      if ($62) {
        return index(bufIn)(info.globalId.value0);
      }
      ;
      return {
        key: 1e20,
        value: 2147483647
      };
    };
  };
}, "loadBitonic");
var isWaveSplit = /* @__PURE__ */ __name(function(order) {
  if (order instanceof WaveSplit) {
    return true;
  }
  ;
  return false;
}, "isWaveSplit");
var stepBitonicGlobal = /* @__PURE__ */ __name(function(params) {
  return function(bufIn) {
    return function(idx) {
      var n = length(bufIn);
      var me = index(bufIn)(idx);
      var partner = idx ^ params.globalStride;
      var $65 = isWaveSplit(params.order) && params.globalBlock >= params.totalCount;
      if ($65) {
        return me;
      }
      ;
      var $66 = partner >= 0 && partner < n;
      if ($66) {
        var other = index(bufIn)(partner);
        var asc = wantAscending(params.order)(idx)(params.globalBlock);
        return pickItem(me)(other)(idx < partner)(asc);
      }
      ;
      return me;
    };
  };
}, "stepBitonicGlobal");
var fsSortVis = /* @__PURE__ */ __name(function(v) {
  return function(v1) {
    var tipGlow = smoothstep(0.88)(1)(v1.uv.value1) * 0.28;
    var c = clamp3(add3(v1.color)(vec3(tipGlow)(tipGlow)(tipGlow)))(vec3(0)(0)(0))(vec3(1)(1)(1));
    return vec4(c.value0)(c.value1)(c.value2)(1);
  };
}, "fsSortVis");
var bitonicLocalK = /* @__PURE__ */ fromArray([2, 4, 4, 8, 8, 8, 16, 16, 16, 16, 32, 32, 32, 32, 32, 64, 64, 64, 64, 64, 64, 128, 128, 128, 128, 128, 128, 128, 256, 256, 256, 256, 256, 256, 256, 256]);
var bitonicLocalJ = /* @__PURE__ */ fromArray([1, 2, 1, 4, 2, 1, 8, 4, 2, 1, 16, 8, 4, 2, 1, 32, 16, 8, 4, 2, 1, 64, 32, 16, 8, 4, 2, 1, 128, 64, 32, 16, 8, 4, 2, 1]);
var stepBitonic = /* @__PURE__ */ __name(function(params) {
  return function(round2) {
    return function(shared) {
      return function(info) {
        var rIdx = params.roundOffset + round2 | 0;
        var me = index(shared)(info.localIndex);
        var kLocal = at(bitonicLocalK)(rIdx);
        var kEff = (function() {
          var $82 = params.globalBlock > 0;
          if ($82) {
            return params.globalBlock;
          }
          ;
          return kLocal;
        })();
        var j = at(bitonicLocalJ)(rIdx);
        var partner = info.localIndex ^ j;
        var other = index(shared)(partner);
        var asc = wantAscending(params.order)(info.globalId.value0)(kEff);
        var $87 = isWaveSplit(params.order) && kEff >= params.totalCount;
        if ($87) {
          return me;
        }
        ;
        return pickItem(me)(other)(info.localIndex < partner)(asc);
      };
    };
  };
}, "stepBitonic");
export {
  Ascending,
  Descending,
  ExclusiveSum,
  FixedArray,
  InclusiveSum,
  PrefixMax,
  Vec2,
  Vec2i,
  Vec3,
  Vec3i,
  Vec4,
  WaveSplit,
  at,
  fromArray,
  fsSortVis,
  length2 as length,
  loadBitonic,
  loadScan,
  pcgHash,
  rand01,
  runWorkgroup,
  runWorkgroupNoParams,
  stepBitonic,
  stepBitonicGlobal,
  stepScan,
  stepScanCombine,
  storeBitonic,
  storeScan,
  vec2,
  vec2i,
  vec3,
  vec3i,
  vec4,
  vsScanVis,
  vsSortVis
};
