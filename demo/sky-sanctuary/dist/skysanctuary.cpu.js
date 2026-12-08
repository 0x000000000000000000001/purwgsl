var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// demo/sky-sanctuary/output/Data.EuclideanRing/foreign.js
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

// demo/sky-sanctuary/output/Data.Ring/foreign.js
var intSub = /* @__PURE__ */ __name(function(x) {
  return function(y) {
    return x - y | 0;
  };
}, "intSub");

// demo/sky-sanctuary/output/Data.Semiring/foreign.js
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

// demo/sky-sanctuary/output/Data.Semiring/index.js
var semiringInt = {
  add: intAdd,
  zero: 0,
  mul: intMul,
  one: 1
};

// demo/sky-sanctuary/output/Data.Ring/index.js
var ringInt = {
  sub: intSub,
  Semiring0: /* @__PURE__ */ __name(function() {
    return semiringInt;
  }, "Semiring0")
};

// demo/sky-sanctuary/output/Data.CommutativeRing/index.js
var commutativeRingInt = {
  Ring0: /* @__PURE__ */ __name(function() {
    return ringInt;
  }, "Ring0")
};

// demo/sky-sanctuary/output/Data.Eq/foreign.js
var refEq = /* @__PURE__ */ __name(function(r1) {
  return function(r2) {
    return r1 === r2;
  };
}, "refEq");
var eqIntImpl = refEq;

// demo/sky-sanctuary/output/Data.Eq/index.js
var eqInt = {
  eq: eqIntImpl
};

// demo/sky-sanctuary/output/Data.EuclideanRing/index.js
var mod = /* @__PURE__ */ __name(function(dict) {
  return dict.mod;
}, "mod");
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

// demo/sky-sanctuary/output/Data.Int/foreign.js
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

// demo/sky-sanctuary/output/Control.Semigroupoid/index.js
var semigroupoidFn = {
  compose: /* @__PURE__ */ __name(function(f) {
    return function(g) {
      return function(x) {
        return f(g(x));
      };
    };
  }, "compose")
};

// demo/sky-sanctuary/output/Control.Category/index.js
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

// demo/sky-sanctuary/output/Data.Boolean/index.js
var otherwise = true;

// demo/sky-sanctuary/output/Data.Bounded/foreign.js
var topInt = 2147483647;
var bottomInt = -2147483648;
var topChar = String.fromCharCode(65535);
var bottomChar = String.fromCharCode(0);
var topNumber = Number.POSITIVE_INFINITY;
var bottomNumber = Number.NEGATIVE_INFINITY;

// demo/sky-sanctuary/output/Data.Ord/foreign.js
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

// demo/sky-sanctuary/output/Data.Ordering/index.js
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

// demo/sky-sanctuary/output/Data.Ord/index.js
var ordInt = /* @__PURE__ */ (function() {
  return {
    compare: ordIntImpl(LT.value)(EQ.value)(GT.value),
    Eq0: /* @__PURE__ */ __name(function() {
      return eqInt;
    }, "Eq0")
  };
})();

// demo/sky-sanctuary/output/Data.Bounded/index.js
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

// demo/sky-sanctuary/output/Data.Maybe/index.js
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

// demo/sky-sanctuary/output/Data.Number/foreign.js
var isFiniteImpl = isFinite;
var abs = Math.abs;
var atan2 = /* @__PURE__ */ __name(function(y) {
  return function(x) {
    return Math.atan2(y, x);
  };
}, "atan2");
var cos = Math.cos;
var exp = Math.exp;
var floor = Math.floor;
var pow = /* @__PURE__ */ __name(function(n) {
  return function(p) {
    return Math.pow(n, p);
  };
}, "pow");
var sin = Math.sin;
var sqrt = Math.sqrt;

// demo/sky-sanctuary/output/Data.Int/index.js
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

// demo/sky-sanctuary/output/Purwgsl.Buffer/foreign.js
var index = /* @__PURE__ */ __name((arr) => (i) => arr[i], "index");

// demo/sky-sanctuary/output/Purwgsl.Vec/index.js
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
var vec2 = /* @__PURE__ */ (function() {
  return Vec2.create;
})();
var sub3 = /* @__PURE__ */ __name(function(v) {
  return function(v1) {
    return new Vec3(v.value0 - v1.value0, v.value1 - v1.value1, v.value2 - v1.value2);
  };
}, "sub3");
var scale4 = /* @__PURE__ */ __name(function(s) {
  return function(v) {
    return new Vec4(v.value0 * s, v.value1 * s, v.value2 * s, v.value3 * s);
  };
}, "scale4");
var scale3 = /* @__PURE__ */ __name(function(s) {
  return function(v) {
    return new Vec3(v.value0 * s, v.value1 * s, v.value2 * s);
  };
}, "scale3");
var pow3 = /* @__PURE__ */ __name(function(v) {
  return function(v1) {
    return new Vec3(pow(v.value0)(v1.value0), pow(v.value1)(v1.value1), pow(v.value2)(v1.value2));
  };
}, "pow3");
var mul3 = /* @__PURE__ */ __name(function(v) {
  return function(v1) {
    return new Vec3(v.value0 * v1.value0, v.value1 * v1.value1, v.value2 * v1.value2);
  };
}, "mul3");
var mix4 = /* @__PURE__ */ __name(function(v) {
  return function(v1) {
    return function(t) {
      return new Vec4(v.value0 + (v1.value0 - v.value0) * t, v.value1 + (v1.value1 - v.value1) * t, v.value2 + (v1.value2 - v.value2) * t, v.value3 + (v1.value3 - v.value3) * t);
    };
  };
}, "mix4");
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
var length3 = /* @__PURE__ */ __name(function(v) {
  return sqrt(v.value0 * v.value0 + v.value1 * v.value1 + v.value2 * v.value2);
}, "length3");
var normalize3 = /* @__PURE__ */ __name(function(v) {
  var len = length3(v);
  var $502 = len === 0;
  if ($502) {
    return new Vec3(0, 0, 0);
  }
  ;
  return new Vec3(v.value0 / len, v.value1 / len, v.value2 / len);
}, "normalize3");
var dot3 = /* @__PURE__ */ __name(function(v) {
  return function(v1) {
    return v.value0 * v1.value0 + v.value1 * v1.value1 + v.value2 * v1.value2;
  };
}, "dot3");
var reflect3 = /* @__PURE__ */ __name(function(i) {
  return function(n) {
    return sub3(i)(scale3(2 * dot3(n)(i))(n));
  };
}, "reflect3");
var cross3 = /* @__PURE__ */ __name(function(v) {
  return function(v1) {
    return new Vec3(v.value1 * v1.value2 - v.value2 * v1.value1, v.value2 * v1.value0 - v.value0 * v1.value2, v.value0 * v1.value1 - v.value1 * v1.value0);
  };
}, "cross3");
var clamp3 = /* @__PURE__ */ __name(function(v) {
  return function(lo) {
    return function(hi) {
      return max3(lo)(min3(hi)(v));
    };
  };
}, "clamp3");
var add4 = /* @__PURE__ */ __name(function(v) {
  return function(v1) {
    return new Vec4(v.value0 + v1.value0, v.value1 + v1.value1, v.value2 + v1.value2, v.value3 + v1.value3);
  };
}, "add4");
var add3 = /* @__PURE__ */ __name(function(v) {
  return function(v1) {
    return new Vec3(v.value0 + v1.value0, v.value1 + v1.value1, v.value2 + v1.value2);
  };
}, "add3");

// demo/sky-sanctuary/output/Purwgsl.Mat/index.js
var Mat4 = /* @__PURE__ */ (function() {
  function Mat42(value0, value1, value2, value3) {
    this.value0 = value0;
    this.value1 = value1;
    this.value2 = value2;
    this.value3 = value3;
  }
  __name(Mat42, "Mat4");
  ;
  Mat42.create = function(value0) {
    return function(value1) {
      return function(value2) {
        return function(value3) {
          return new Mat42(value0, value1, value2, value3);
        };
      };
    };
  };
  return Mat42;
})();
var Mat3 = /* @__PURE__ */ (function() {
  function Mat32(value0, value1, value2) {
    this.value0 = value0;
    this.value1 = value1;
    this.value2 = value2;
  }
  __name(Mat32, "Mat3");
  ;
  Mat32.create = function(value0) {
    return function(value1) {
      return function(value2) {
        return new Mat32(value0, value1, value2);
      };
    };
  };
  return Mat32;
})();
var mulMat4Vec4 = /* @__PURE__ */ __name(function(v) {
  return function(v1) {
    return add4(add4(scale4(v1.value0)(v.value0))(scale4(v1.value1)(v.value1)))(add4(scale4(v1.value2)(v.value2))(scale4(v1.value3)(v.value3)));
  };
}, "mulMat4Vec4");
var mat4 = /* @__PURE__ */ (function() {
  return Mat4.create;
})();
var mat3 = /* @__PURE__ */ (function() {
  return Mat3.create;
})();

// demo/sky-sanctuary/output/Purwgsl.Math/index.js
var sqrt2 = sqrt;
var sin2 = sin;
var sign2 = /* @__PURE__ */ __name(function(x) {
  var $2 = x > 0;
  if ($2) {
    return 1;
  }
  ;
  var $3 = x < 0;
  if ($3) {
    return -1;
  }
  ;
  return 0;
}, "sign");
var pow4 = pow;
var mix = /* @__PURE__ */ __name(function(a) {
  return function(b) {
    return function(t) {
      return a + (b - a) * t;
    };
  };
}, "mix");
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
var fract = /* @__PURE__ */ __name(function(x) {
  return x - floor(x);
}, "fract");
var exp2 = exp;
var cos2 = cos;
var clampF = /* @__PURE__ */ __name(function(x) {
  return function(lo) {
    return function(hi) {
      return maxF(lo)(minF(hi)(x));
    };
  };
}, "clampF");
var pack4x8unorm = /* @__PURE__ */ __name(function(v) {
  var q = /* @__PURE__ */ __name(function(x) {
    return floor2(clampF(x)(0)(1) * 255 + 0.5);
  }, "q");
  var r8 = q(v.value0) & 255;
  var g8 = q(v.value1) & 255;
  var b8 = q(v.value2) & 255;
  var a8 = q(v.value3) & 255;
  return r8 | (g8 << 8 | (b8 << 16 | a8 << 24));
}, "pack4x8unorm");
var smoothstep = /* @__PURE__ */ __name(function(edge0) {
  return function(edge1) {
    return function(x) {
      var t = clampF((x - edge0) / (edge1 - edge0))(0)(1);
      return t * t * (3 - 2 * t);
    };
  };
}, "smoothstep");
var atan22 = atan2;
var abs2 = abs;

// demo/sky-sanctuary/output/Purwgsl.Random/foreign.js
var imul = /* @__PURE__ */ __name((a) => (b) => Math.imul(a, b), "imul");
var _buf = new ArrayBuffer(4);
var _i32 = new Int32Array(_buf);
var _f32 = new Float32Array(_buf);

// demo/sky-sanctuary/output/Purwgsl.Random/index.js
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
var randRange = /* @__PURE__ */ __name(function(seed) {
  return function(lo) {
    return function(hi) {
      return lo + (hi - lo) * rand01(seed);
    };
  };
}, "randRange");
var randVec3 = /* @__PURE__ */ __name(function(seed) {
  return vec3(rand01(seed))(rand01(seed + 1013904223 | 0))(rand01(seed + 1664525 | 0));
}, "randVec3");
var hash3i = /* @__PURE__ */ __name(function(v) {
  return pcgHash(imul(v.value0)(374761393) ^ imul(v.value1)(668265263) ^ imul(v.value2)(2147483647));
}, "hash3i");
var hash2i = /* @__PURE__ */ __name(function(v) {
  return pcgHash(imul(v.value0)(374761393) ^ imul(v.value1)(668265263));
}, "hash2i");

// demo/sky-sanctuary/output/Purwgsl.Texture/index.js
var Texture3D = /* @__PURE__ */ (function() {
  function Texture3D2(value0, value1, value2, value3) {
    this.value0 = value0;
    this.value1 = value1;
    this.value2 = value2;
    this.value3 = value3;
  }
  __name(Texture3D2, "Texture3D");
  ;
  Texture3D2.create = function(value0) {
    return function(value1) {
      return function(value2) {
        return function(value3) {
          return new Texture3D2(value0, value1, value2, value3);
        };
      };
    };
  };
  return Texture3D2;
})();
var Texture2D = /* @__PURE__ */ (function() {
  function Texture2D2(value0, value1, value2) {
    this.value0 = value0;
    this.value1 = value1;
    this.value2 = value2;
  }
  __name(Texture2D2, "Texture2D");
  ;
  Texture2D2.create = function(value0) {
    return function(value1) {
      return function(value2) {
        return new Texture2D2(value0, value1, value2);
      };
    };
  };
  return Texture2D2;
})();
var LinearRepeat = /* @__PURE__ */ (function() {
  function LinearRepeat2() {
  }
  __name(LinearRepeat2, "LinearRepeat");
  ;
  LinearRepeat2.value = new LinearRepeat2();
  return LinearRepeat2;
})();
var LinearClamp = /* @__PURE__ */ (function() {
  function LinearClamp2() {
  }
  __name(LinearClamp2, "LinearClamp");
  ;
  LinearClamp2.value = new LinearClamp2();
  return LinearClamp2;
})();
var wrapIdx = /* @__PURE__ */ __name(function(smp) {
  return function(dim) {
    return function(i) {
      if (smp instanceof LinearRepeat) {
        var m = mod(euclideanRingInt)(i)(dim);
        var $9 = m < 0;
        if ($9) {
          return m + dim | 0;
        }
        ;
        return m;
      }
      ;
      if (smp instanceof LinearClamp) {
        var $10 = i < 0;
        if ($10) {
          return 0;
        }
        ;
        var $11 = i >= dim;
        if ($11) {
          return dim - 1 | 0;
        }
        ;
        return i;
      }
      ;
      throw new Error("Failed pattern match at Purwgsl.Texture (line 49, column 21 - line 54, column 57): " + [smp.constructor.name]);
    };
  };
}, "wrapIdx");
var unpackRgba8 = /* @__PURE__ */ __name(function(p) {
  var r = toNumber(p & 255) / 255;
  var g = toNumber(p >>> 8 & 255) / 255;
  var b = toNumber(p >>> 16 & 255) / 255;
  var a = toNumber(p >>> 24 & 255) / 255;
  return new Vec4(r, g, b, a);
}, "unpackRgba8");
var sample3D = /* @__PURE__ */ __name(function(v) {
  return function(smp) {
    return function(v1) {
      var fz = v1.value2 * toNumber(v.value2) - 0.5;
      var tz = fz - floor(fz);
      var z0 = floor2(fz);
      var iz0 = wrapIdx(smp)(v.value2)(z0);
      var iz1 = wrapIdx(smp)(v.value2)(z0 + 1 | 0);
      var fy = v1.value1 * toNumber(v.value1) - 0.5;
      var ty = fy - floor(fy);
      var y0 = floor2(fy);
      var iy0 = wrapIdx(smp)(v.value1)(y0);
      var iy1 = wrapIdx(smp)(v.value1)(y0 + 1 | 0);
      var fx = v1.value0 * toNumber(v.value0) - 0.5;
      var tx = fx - floor(fx);
      var x0 = floor2(fx);
      var ix0 = wrapIdx(smp)(v.value0)(x0);
      var ix1 = wrapIdx(smp)(v.value0)(x0 + 1 | 0);
      var at = /* @__PURE__ */ __name(function(x) {
        return function(y) {
          return function(z) {
            return unpackRgba8(index(v.value3)((((z * v.value1 | 0) + y | 0) * v.value0 | 0) + x | 0));
          };
        };
      }, "at");
      var c000 = at(ix0)(iy0)(iz0);
      var c001 = at(ix0)(iy0)(iz1);
      var c010 = at(ix0)(iy1)(iz0);
      var c011 = at(ix0)(iy1)(iz1);
      var c100 = at(ix1)(iy0)(iz0);
      var c101 = at(ix1)(iy0)(iz1);
      var c110 = at(ix1)(iy1)(iz0);
      var c0 = mix4(mix4(c000)(c100)(tx))(mix4(c010)(c110)(tx))(ty);
      var c111 = at(ix1)(iy1)(iz1);
      var c1 = mix4(mix4(c001)(c101)(tx))(mix4(c011)(c111)(tx))(ty);
      return mix4(c0)(c1)(tz);
    };
  };
}, "sample3D");
var sample2D = /* @__PURE__ */ __name(function(v) {
  return function(smp) {
    return function(v1) {
      var fy = v1.value1 * toNumber(v.value1) - 0.5;
      var ty = fy - floor(fy);
      var y0 = floor2(fy);
      var iy0 = wrapIdx(smp)(v.value1)(y0);
      var iy1 = wrapIdx(smp)(v.value1)(y0 + 1 | 0);
      var fx = v1.value0 * toNumber(v.value0) - 0.5;
      var tx = fx - floor(fx);
      var x0 = floor2(fx);
      var ix0 = wrapIdx(smp)(v.value0)(x0);
      var ix1 = wrapIdx(smp)(v.value0)(x0 + 1 | 0);
      var at = /* @__PURE__ */ __name(function(x) {
        return function(y) {
          return unpackRgba8(index(v.value2)((y * v.value0 | 0) + x | 0));
        };
      }, "at");
      var c00 = at(ix0)(iy0);
      var c01 = at(ix0)(iy1);
      var c10 = at(ix1)(iy0);
      var c11 = at(ix1)(iy1);
      return mix4(mix4(c00)(c10)(tx))(mix4(c01)(c11)(tx))(ty);
    };
  };
}, "sample2D");

// demo/sky-sanctuary/output/SkySanctuary/index.js
var BlossomPetal = /* @__PURE__ */ (function() {
  function BlossomPetal2(value0) {
    this.value0 = value0;
  }
  __name(BlossomPetal2, "BlossomPetal");
  ;
  BlossomPetal2.create = function(value0) {
    return new BlossomPetal2(value0);
  };
  return BlossomPetal2;
})();
var GoldenMote = /* @__PURE__ */ (function() {
  function GoldenMote2(value0) {
    this.value0 = value0;
  }
  __name(GoldenMote2, "GoldenMote");
  ;
  GoldenMote2.create = function(value0) {
    return new GoldenMote2(value0);
  };
  return GoldenMote2;
})();
var WhiteDove = /* @__PURE__ */ (function() {
  function WhiteDove2(value0) {
    this.value0 = value0;
  }
  __name(WhiteDove2, "WhiteDove");
  ;
  WhiteDove2.create = function(value0) {
    return new WhiteDove2(value0);
  };
  return WhiteDove2;
})();
var AzureMorning = /* @__PURE__ */ (function() {
  function AzureMorning2(value0) {
    this.value0 = value0;
  }
  __name(AzureMorning2, "AzureMorning");
  ;
  AzureMorning2.create = function(value0) {
    return new AzureMorning2(value0);
  };
  return AzureMorning2;
})();
var GoldenGrace = /* @__PURE__ */ (function() {
  function GoldenGrace2(value0) {
    this.value0 = value0;
  }
  __name(GoldenGrace2, "GoldenGrace");
  ;
  GoldenGrace2.create = function(value0) {
    return new GoldenGrace2(value0);
  };
  return GoldenGrace2;
})();
var RoseBlossom = /* @__PURE__ */ (function() {
  function RoseBlossom2(value0) {
    this.value0 = value0;
  }
  __name(RoseBlossom2, "RoseBlossom");
  ;
  RoseBlossom2.create = function(value0) {
    return new RoseBlossom2(value0);
  };
  return RoseBlossom2;
})();
var StarlitHeaven = /* @__PURE__ */ (function() {
  function StarlitHeaven2(value0) {
    this.value0 = value0;
  }
  __name(StarlitHeaven2, "StarlitHeaven");
  ;
  StarlitHeaven2.create = function(value0) {
    return new StarlitHeaven2(value0);
  };
  return StarlitHeaven2;
})();
var vsSpirit = /* @__PURE__ */ __name(function(params) {
  return function(spirits) {
    return function(iid) {
      return function(v) {
        var sp = index(spirits)(iid);
        var lifeFrac = clampF(sp.life / maxF(0.1)(sp.maxLife))(0)(1);
        var fade = smoothstep(0)(0.12)(lifeFrac) * (1 - smoothstep(0.8)(1)(lifeFrac));
        var out = (function() {
          if (sp.kind instanceof BlossomPetal) {
            var tTilt = params.time * 1.6 + sp.phase * 1.7;
            var tSpin = params.time * 2.1 + sp.phase;
            var st = sin2(tTilt);
            var ss = sin2(tSpin);
            var sc = sp.scale * 0.17;
            var pz = v.pos.value2 * sc * 0.88;
            var py = (v.pos.value1 + v.pos.value0 * v.pos.value0 * 0.18) * sc;
            var px = v.pos.value0 * sc * 0.62;
            var ct = cos2(tTilt);
            var cs = cos2(tSpin);
            var rx1 = px * cs - pz * ss;
            var rz1 = px * ss + pz * cs;
            var ry2 = py * ct - rz1 * st;
            var rz2 = py * st + rz1 * ct;
            var wPos = add3(sp.pos)(vec3(rx1)(ry2)(rz2));
            var wNorm = normalize3(vec3(ss * st)(ct)(cs * st));
            return {
              wPos,
              wNorm,
              tag: 0,
              glow: 0.35,
              alpha: fade * 0.92
            };
          }
          ;
          if (sp.kind instanceof GoldenMote) {
            var toCam = normalize3(sub3(params.cameraPos)(sp.pos));
            var shimmer = 0.8 + 0.3 * sin2(params.time * 3.2 + sp.phase * 2.5);
            var sc = sp.scale * 0.24 * shimmer;
            var camRight = normalize3(cross3(vec3(0)(1)(0))(toCam));
            var camUp = normalize3(cross3(toCam)(camRight));
            var wPos = add3(sp.pos)(add3(scale3(v.pos.value0 * sc * 0.8)(camRight))(scale3(v.pos.value2 * sc * 0.98)(camUp)));
            return {
              wPos,
              wNorm: toCam,
              tag: 1,
              glow: shimmer * 1.65,
              alpha: fade * 0.96
            };
          }
          ;
          if (sp.kind instanceof WhiteDove) {
            var sc = sp.scale * 0.62;
            var glideCycle = sin2(params.time * 0.75 + sp.phase);
            var fwd = normalize3(sp.vel);
            var right0 = normalize3(cross3(fwd)(vec3(0)(1)(0)));
            var up0 = normalize3(cross3(right0)(fwd));
            var flapAmp = (function() {
              var $22 = glideCycle > -0.15;
              if ($22) {
                return 0.52;
              }
              ;
              return 0.12;
            })();
            var wingBeat = sin2(params.time * 6.8 + sp.phase * 3) * flapAmp;
            var wingLift = abs2(v.pos.value0) * wingBeat + abs2(v.pos.value0) * 0.14;
            var cb = cos2(0.24);
            var sb = sin2(0.24);
            var right = add3(scale3(cb)(right0))(scale3(sb)(up0));
            var up = sub3(scale3(cb)(up0))(scale3(sb)(right0));
            var wNorm = normalize3(add3(scale3(-sign2(v.pos.value0) * wingBeat * 0.4)(right))(up));
            var wPos = add3(sp.pos)(add3(scale3(v.pos.value0 * sc)(right))(add3(scale3((v.pos.value1 + wingLift) * sc)(up))(scale3(v.pos.value2 * sc)(fwd))));
            return {
              wPos,
              wNorm,
              tag: 2,
              glow: 0.2,
              alpha: 1
            };
          }
          ;
          throw new Error("Failed pattern match at SkySanctuary (line 898, column 11 - line 955, column 57): " + [sp.kind.constructor.name]);
        })();
        var clipPos = mulMat4Vec4(params.viewProj)(vec4(out.wPos.value0)(out.wPos.value1)(out.wPos.value2)(1));
        return {
          clipPos,
          worldPos: out.wPos,
          normal: out.wNorm,
          uv: v.uv,
          kindTag: out.tag,
          glow: out.glow,
          alpha: out.alpha
        };
      };
    };
  };
}, "vsSpirit");
var vsIsland = /* @__PURE__ */ __name(function(params) {
  return function(v) {
    var isFoliage = v.partId === 4 || v.partId === 7;
    var swayAmp = (function() {
      if (isFoliage) {
        return clampF((v.pos.value1 - 1.5) * 0.018)(0.015)(0.22);
      }
      ;
      return 0;
    })();
    var swayX = sin2(params.time * 1.35 + v.pos.value0 * 0.42 + v.pos.value1 * 0.28) * swayAmp;
    var wx = v.pos.value0 + swayX;
    var swayY = sin2(params.time * 1.75 + v.pos.value0 * 0.5 + v.pos.value2 * 0.5) * swayAmp * 0.25;
    var swayZ = cos2(params.time * 1.1 + v.pos.value2 * 0.38 - v.pos.value1 * 0.22) * swayAmp * 0.8;
    var wz = v.pos.value2 + swayZ;
    var bobY = sin2(params.time * 0.52) * 0.34;
    var wy = v.pos.value1 + bobY + swayY;
    var clipPos = mulMat4Vec4(params.viewProj)(vec4(wx)(wy)(wz)(1));
    var worldPos = vec3(wx)(wy)(wz);
    return {
      clipPos,
      worldPos,
      normal: v.normal,
      uv: v.uv,
      tint: v.tint,
      partId: v.partId
    };
  };
}, "vsIsland");
var sunDirForMood = /* @__PURE__ */ __name(function(v) {
  if (v instanceof AzureMorning) {
    return normalize3(vec3(0.52)(0.44)(-0.73));
  }
  ;
  if (v instanceof GoldenGrace) {
    return normalize3(vec3(0.46)(0.24)(-0.85));
  }
  ;
  if (v instanceof RoseBlossom) {
    return normalize3(vec3(0.36)(0.28)(-0.89));
  }
  ;
  if (v instanceof StarlitHeaven) {
    return normalize3(vec3(0.22)(0.52)(-0.82));
  }
  ;
  throw new Error("Failed pattern match at SkySanctuary (line 276, column 17 - line 280, column 57): " + [v.constructor.name]);
}, "sunDirForMood");
var stepSpirit = /* @__PURE__ */ __name(function(params) {
  return function(sp) {
    var nextSeed = pcgHash(sp.seed + 17 | 0);
    var dt = clampF(params.dt)(1e-3)(0.04);
    var nextLife = sp.life + dt;
    if (sp.kind instanceof BlossomPetal) {
      var $67 = nextLife >= sp.maxLife || sp.pos.value1 > 46;
      if ($67) {
        var r2 = rand01(nextSeed + 211 | 0);
        var r1 = rand01(nextSeed + 101 | 0);
        var rad = 2 + sqrt2(r1) * 10.5;
        var r0 = rand01(nextSeed);
        var ny = 9.8 + r2 * 6.2;
        var ang = r0 * 6.2831853;
        var nx = -1.5 + cos2(ang) * rad;
        var nz = -1.2 + sin2(ang) * rad;
        return {
          phase: sp.phase,
          scale: sp.scale,
          maxLife: sp.maxLife,
          kind: sp.kind,
          pos: vec3(nx)(ny)(nz),
          vel: vec3(cos2(ang + 1.2) * 0.8)(1.2 + r1 * 0.9)(sin2(ang + 1.2) * 0.8),
          life: 0,
          seed: nextSeed
        };
      }
      ;
      var swirlAng = params.time * 0.55 + sp.phase + sp.pos.value1 * 0.09;
      var vx = cos2(swirlAng) * (1.35 + params.breeze * 0.9);
      var vz = sin2(swirlAng) * (1.35 + params.breeze * 0.9);
      var lift = 1.45 + params.breeze * 0.75 + params.releasePulse * 3.8 + 0.35 * sin2(params.time * 1.6 + sp.phase);
      var nPos = add3(sp.pos)(scale3(dt)(vec3(vx)(lift)(vz)));
      return {
        phase: sp.phase,
        scale: sp.scale,
        maxLife: sp.maxLife,
        kind: sp.kind,
        seed: sp.seed,
        pos: nPos,
        vel: vec3(vx)(lift)(vz),
        life: nextLife
      };
    }
    ;
    if (sp.kind instanceof GoldenMote) {
      var $69 = nextLife >= sp.maxLife || sp.pos.value1 > 58;
      if ($69) {
        var r2 = rand01(nextSeed + 419 | 0);
        var r1 = rand01(nextSeed + 307 | 0);
        var rad = 1.4 + sqrt2(r1) * 9.5;
        var r0 = rand01(nextSeed);
        var ny = 2.4 + r2 * 11.5;
        var ang = r0 * 6.2831853;
        var nx = -1.4 + cos2(ang) * rad;
        var nz = -1 + sin2(ang) * rad;
        return {
          phase: sp.phase,
          scale: sp.scale,
          maxLife: sp.maxLife,
          kind: sp.kind,
          pos: vec3(nx)(ny)(nz),
          vel: vec3(0)(1.8 + r2 * 1.4)(0),
          life: 0,
          seed: nextSeed
        };
      }
      ;
      var vy = 2.05 + params.releasePulse * 4.5 + 0.45 * sin2(params.time * 1.3 + sp.phase);
      var pullIn = clampF((sp.pos.value1 - 12) * 0.015)(0)(0.45);
      var dz = sp.pos.value2 - -1;
      var dx = sp.pos.value0 - -1.4;
      var rad = maxF(0.4)(sqrt2(dx * dx + dz * dz));
      var tangX = -(dz / rad);
      var tangZ = dx / rad;
      var vz = tangZ * 1.65 - dz / rad * pullIn + cos2(params.time * 0.8 + sp.phase) * 0.35;
      var vx = tangX * 1.65 - dx / rad * pullIn + sin2(params.time * 0.9 + sp.phase) * 0.35;
      var nPos = add3(sp.pos)(scale3(dt)(vec3(vx)(vy)(vz)));
      return {
        phase: sp.phase,
        scale: sp.scale,
        maxLife: sp.maxLife,
        kind: sp.kind,
        seed: sp.seed,
        pos: nPos,
        vel: vec3(vx)(vy)(vz),
        life: nextLife
      };
    }
    ;
    if (sp.kind instanceof WhiteDove) {
      var vy = 2.2 * 0.4 * cos2(params.time * 0.4 + sp.phase * 1.3);
      var orbitSpeed = 0.18 + 0.04 * sin2(sp.phase);
      var orbitR = 20 + 7.5 * sin2(sp.phase * 2.3) + 2.2 * sin2(params.time * 0.3 + sp.phase);
      var ang = sp.phase + params.time * orbitSpeed;
      var nx = -1.2 + cos2(ang) * orbitR;
      var nz = -1 + sin2(ang) * orbitR;
      var vx = -sin2(ang) * orbitR * orbitSpeed;
      var vz = cos2(ang) * orbitR * orbitSpeed;
      var alt2 = 19.5 + 6 * cos2(sp.phase * 1.7) + 2.2 * sin2(params.time * 0.4 + sp.phase * 1.3);
      return {
        phase: sp.phase,
        scale: sp.scale,
        maxLife: sp.maxLife,
        kind: sp.kind,
        seed: sp.seed,
        pos: vec3(nx)(alt2)(nz),
        vel: vec3(vx)(vy)(vz),
        life: nextLife
      };
    }
    ;
    throw new Error("Failed pattern match at SkySanctuary (line 801, column 5 - line 885, column 14): " + [sp.kind.constructor.name]);
  };
}, "stepSpirit");
var softToneMap = /* @__PURE__ */ __name(function(x) {
  var num = mul3(x)(add3(scale3(2.51)(x))(vec3(0.03)(0.03)(0.03)));
  var den = add3(mul3(x)(add3(scale3(2.43)(x))(vec3(0.59)(0.59)(0.59))))(vec3(0.14)(0.14)(0.14));
  var mapped = clamp3(vec3(num.value0 / den.value0)(num.value1 / den.value1)(num.value2 / den.value2))(vec3(0)(0)(0))(vec3(1)(1)(1));
  return pow3(mapped)(vec3(0.454545)(0.454545)(0.454545));
}, "softToneMap");
var moodPalette = /* @__PURE__ */ __name(function(v) {
  if (v instanceof AzureMorning) {
    return {
      skyZenith: vec3(0.014)(0.145)(0.58),
      skyMid: vec3(0.075)(0.36)(0.82),
      skyHorizon: vec3(0.42)(0.74)(0.96),
      sunCol: vec3(2.1)(1.92)(1.56),
      cloudBright: vec3(1.48)(1.45)(1.38),
      cloudShadow: vec3(0.22)(0.38)(0.72),
      rayCol: vec3(1.42)(1.32)(1.05),
      foliageSun: vec3(1.32)(1.24)(1.04),
      skyBounce: vec3(0.28)(0.52)(0.88),
      starVis: 0
    };
  }
  ;
  if (v instanceof GoldenGrace) {
    return {
      skyZenith: vec3(0.032)(0.135)(0.44),
      skyMid: vec3(0.22)(0.39)(0.68),
      skyHorizon: vec3(1.06)(0.56)(0.26),
      sunCol: vec3(2.4)(1.45)(0.68),
      cloudBright: vec3(1.64)(1.18)(0.76),
      cloudShadow: vec3(0.22)(0.22)(0.48),
      rayCol: vec3(1.65)(1.08)(0.54),
      foliageSun: vec3(1.42)(1.04)(0.68),
      skyBounce: vec3(0.34)(0.38)(0.68),
      starVis: 0
    };
  }
  ;
  if (v instanceof RoseBlossom) {
    return {
      skyZenith: vec3(0.045)(0.145)(0.5),
      skyMid: vec3(0.28)(0.4)(0.76),
      skyHorizon: vec3(1.02)(0.56)(0.68),
      sunCol: vec3(2.15)(1.48)(1.42),
      cloudBright: vec3(1.54)(1.28)(1.34),
      cloudShadow: vec3(0.28)(0.3)(0.62),
      rayCol: vec3(1.48)(1.12)(1.2),
      foliageSun: vec3(1.32)(1.08)(1.1),
      skyBounce: vec3(0.4)(0.42)(0.76),
      starVis: 0.12
    };
  }
  ;
  if (v instanceof StarlitHeaven) {
    return {
      skyZenith: vec3(3e-3)(8e-3)(0.048),
      skyMid: vec3(0.012)(0.034)(0.135),
      skyHorizon: vec3(0.055)(0.105)(0.265),
      sunCol: vec3(1.45)(1.26)(0.92),
      cloudBright: vec3(0.26)(0.35)(0.56),
      cloudShadow: vec3(0.025)(0.042)(0.115),
      rayCol: vec3(1.32)(1.1)(0.62),
      foliageSun: vec3(0.34)(0.44)(0.7),
      skyBounce: vec3(0.08)(0.16)(0.38),
      starVis: 1
    };
  }
  ;
  throw new Error("Failed pattern match at SkySanctuary (line 294, column 15 - line 346, column 6): " + [v.constructor.name]);
}, "moodPalette");
var skyBackdrop = /* @__PURE__ */ __name(function(mood) {
  return function(time) {
    return function(rd) {
      var sDir = sunDirForMood(mood);
      var sDot = maxF(dot3(rd)(sDir))(0);
      var upY = maxF(0)(rd.value1);
      var rayAng = atan22(rd.value1 - sDir.value1)(rd.value0 - sDir.value0);
      var shafts = (0.5 + 0.5 * sin2(rayAng * 6 + time * 0.08)) * (0.55 + 0.45 * cos2(rayAng * 11 - time * 0.06));
      var pal = moodPalette(mood);
      var stars = (function() {
        var $121 = pal.starVis <= 0.01 || rd.value1 <= 0.02;
        if ($121) {
          return vec3(0)(0)(0);
        }
        ;
        var sz = rd.value2 * 95;
        var sy = rd.value1 * 95;
        var sx = rd.value0 * 95;
        var fz = fract(sz) - 0.5;
        var fy = fract(sy) - 0.5;
        var fx = fract(sx) - 0.5;
        var d2 = fx * fx + fy * fy + fz * fz;
        var cell = vec3i(floor2(sx))(floor2(sy))(floor2(sz));
        var h = hash3i(cell);
        var prob = rand01(h);
        var twinkle = 0.62 + 0.38 * sin2(time * 2.2 + rand01(h + 17 | 0) * 6.28);
        var spark = (function() {
          var $122 = prob > 0.968;
          if ($122) {
            return smoothstep(0.08)(0)(d2) * twinkle * pal.starVis * smoothstep(0.02)(0.24)(rd.value1);
          }
          ;
          return 0;
        })();
        return scale3(spark * 2.4)(vec3(1)(0.96)(0.86));
      })();
      var sunHalo = scale3(pow4(sDot)(10) * 0.36 + pow4(sDot)(180) * 1.9)(pal.sunCol);
      var lowerSky = mix3(pal.skyHorizon)(pal.skyMid)(smoothstep(0)(0.3)(upY));
      var upperSky = mix3(lowerSky)(pal.skyZenith)(smoothstep(0.22)(0.88)(upY));
      var godRays = scale3(pow4(sDot)(3.2) * shafts * 0.22 * smoothstep(-0.15)(0.35)(rd.value1))(pal.rayCol);
      var belowGlow = mix3(pal.skyHorizon)(pal.cloudShadow)(clampF(-rd.value1 * 2.2)(0)(1));
      var baseSky = (function() {
        var $123 = rd.value1 >= 0;
        if ($123) {
          return upperSky;
        }
        ;
        return mix3(pal.skyHorizon)(belowGlow)(0.55);
      })();
      return add3(add3(add3(baseSky)(sunHalo))(godRays))(stars);
    };
  };
}, "skyBackdrop");
var modPos = /* @__PURE__ */ __name(function(a) {
  return function(b) {
    return a - (div(euclideanRingInt)(a)(b) * b | 0) | 0;
  };
}, "modPos");
var wrapI = /* @__PURE__ */ __name(function(v) {
  return function(period) {
    return modPos(v + (period * 4 | 0) | 0)(period);
  };
}, "wrapI");
var hgPhase = /* @__PURE__ */ __name(function(cosTheta) {
  return function(g) {
    var g2 = g * g;
    var denom = maxF(0.06)(1 + g2 - 2 * g * cosTheta);
    return (1 - g2) / (12.56637 * pow4(denom)(1.5));
  };
}, "hgPhase");
var hashCell3 = /* @__PURE__ */ __name(function(ix) {
  return function(iy) {
    return function(iz) {
      return randVec3(hash3i(vec3i(ix)(iy)(iz)));
    };
  };
}, "hashCell3");
var tileWorley3 = /* @__PURE__ */ __name(function(p) {
  return function(cells) {
    var cf = toNumber(cells);
    var sx = p.value0 * cf;
    var ix = floor2(sx);
    var fx = sx - toNumber(ix);
    var sy = p.value1 * cf;
    var iy = floor2(sy);
    var fy = sy - toNumber(iy);
    var sz = p.value2 * cf;
    var iz = floor2(sz);
    var fz = sz - toNumber(iz);
    var minD2 = (function() {
      var go = /* @__PURE__ */ __name(function($copy_idx) {
        return function($copy_minD) {
          var $tco_var_idx = $copy_idx;
          var $tco_done = false;
          var $tco_result;
          function $tco_loop(idx, minD) {
            var $136 = idx >= 27;
            if ($136) {
              $tco_done = true;
              return minD;
            }
            ;
            var izOff = div(euclideanRingInt)(idx)(9);
            var ozI = izOff - 1 | 0;
            var rem2 = idx - (izOff * 9 | 0) | 0;
            var iyOff = div(euclideanRingInt)(rem2)(3);
            var oyI = iyOff - 1 | 0;
            var ixOff = rem2 - (iyOff * 3 | 0) | 0;
            var oxI = ixOff - 1 | 0;
            var cz = wrapI(iz + ozI | 0)(cells);
            var cy = wrapI(iy + oyI | 0)(cells);
            var cx = wrapI(ix + oxI | 0)(cells);
            var jitter = hashCell3(cx)(cy)(cz);
            var vx = toNumber(oxI) + jitter.value0 - fx;
            var vy = toNumber(oyI) + jitter.value1 - fy;
            var vz = toNumber(ozI) + jitter.value2 - fz;
            var d2 = vx * vx + vy * vy + vz * vz;
            $tco_var_idx = idx + 1 | 0;
            $copy_minD = minF(minD)(d2);
            return;
          }
          __name($tco_loop, "$tco_loop");
          ;
          while (!$tco_done) {
            $tco_result = $tco_loop($tco_var_idx, $copy_minD);
          }
          ;
          return $tco_result;
        };
      }, "go");
      return go(0)(4);
    })();
    var closest = sqrt2(minD2);
    return clampF(1 - closest)(0)(1);
  };
}, "tileWorley3");
var hashCell1 = /* @__PURE__ */ __name(function(ix) {
  return function(iy) {
    return function(iz) {
      return rand01(hash3i(vec3i(ix)(iy)(iz)));
    };
  };
}, "hashCell1");
var tileValueNoise3 = /* @__PURE__ */ __name(function(p) {
  return function(period) {
    var pf = toNumber(period);
    var sx = p.value0 * pf;
    var sy = p.value1 * pf;
    var sz = p.value2 * pf;
    var iz = floor2(sz);
    var z0 = wrapI(iz)(period);
    var z1 = wrapI(iz + 1 | 0)(period);
    var iy = floor2(sy);
    var y0 = wrapI(iy)(period);
    var y1 = wrapI(iy + 1 | 0)(period);
    var ix = floor2(sx);
    var x0 = wrapI(ix)(period);
    var n000 = hashCell1(x0)(y0)(z0);
    var n001 = hashCell1(x0)(y0)(z1);
    var n010 = hashCell1(x0)(y1)(z0);
    var n011 = hashCell1(x0)(y1)(z1);
    var x1 = wrapI(ix + 1 | 0)(period);
    var n100 = hashCell1(x1)(y0)(z0);
    var n101 = hashCell1(x1)(y0)(z1);
    var n110 = hashCell1(x1)(y1)(z0);
    var n111 = hashCell1(x1)(y1)(z1);
    var fz = sz - toNumber(iz);
    var uz = fz * fz * (3 - 2 * fz);
    var fy = sy - toNumber(iy);
    var uy = fy * fy * (3 - 2 * fy);
    var fx = sx - toNumber(ix);
    var ux = fx * fx * (3 - 2 * fx);
    var nx00 = mix(n000)(n100)(ux);
    var nx01 = mix(n001)(n101)(ux);
    var nx10 = mix(n010)(n110)(ux);
    var nxy0 = mix(nx00)(nx10)(uy);
    var nx11 = mix(n011)(n111)(ux);
    var nxy1 = mix(nx01)(nx11)(uy);
    return mix(nxy0)(nxy1)(uz);
  };
}, "tileValueNoise3");
var fsSpirit = /* @__PURE__ */ __name(function(params) {
  return function(v) {
    var sDir = sunDirForMood(params.mood);
    var pal = moodPalette(params.mood);
    var n = normalize3(v.normal);
    var ndotl = abs2(dot3(n)(sDir)) * 0.65 + 0.35;
    var res = (function() {
      var $167 = v.kindTag === 1;
      if ($167) {
        var dy = (v.uv.value1 - 0.5) * 2;
        var dx = (v.uv.value0 - 0.5) * 2;
        var r2 = dx * dx + dy * dy;
        var halo = exp2(-(r2 * 4.5));
        var core = exp2(-(r2 * 16));
        var goldCol = add3(scale3(halo * 1.45 * v.glow)(vec3(1)(0.84)(0.42)))(scale3(core * 2.4 * v.glow)(vec3(1)(0.98)(0.88)));
        return {
          col: goldCol,
          alpha: clampF(halo * v.alpha)(0)(1)
        };
      }
      ;
      var $168 = v.kindTag === 2;
      if ($168) {
        var featherLit = add3(scale3(ndotl * 1.15)(pal.cloudBright))(scale3(0.32)(pal.skyBounce));
        return {
          col: featherLit,
          alpha: 1
        };
      }
      ;
      var petalBase = mix3(vec3(1)(0.72)(0.82))(vec3(1)(0.95)(0.96))(v.uv.value1);
      var petalLit = mul3(petalBase)(add3(scale3(ndotl * 1.15)(pal.foliageSun))(scale3(0.42)(pal.cloudBright)));
      var dy = (v.uv.value1 - 0.5) * 1.85;
      var dx = (v.uv.value0 - 0.5) * 2.2;
      var r2 = dx * dx + dy * dy;
      var petalMask = smoothstep(0.92)(0.22)(r2);
      return {
        col: petalLit,
        alpha: v.alpha * petalMask
      };
    })();
    var mapped = softToneMap(res.col);
    return vec4(mapped.value0)(mapped.value1)(mapped.value2)(res.alpha);
  };
}, "fsSpirit");
var fsIsland = /* @__PURE__ */ __name(function(params) {
  return function(atlas) {
    return function(smp) {
      return function(v) {
        var viewDir = normalize3(sub3(params.cameraPos)(v.worldPos));
        var texS = sample2D(atlas)(smp)(v.uv);
        var texLin = pow3(clamp3(vec3(texS.value0)(texS.value1)(texS.value2))(vec3(0)(0)(0))(vec3(1)(1)(1)))(vec3(2.2)(2.2)(2.2));
        var sDir = sunDirForMood(params.mood);
        var rawN = normalize3(v.normal);
        var twoSidedN = (function() {
          var $208 = dot3(rawN)(viewDir) < 0;
          if ($208) {
            return scale3(-1)(rawN);
          }
          ;
          return rawN;
        })();
        var pal = moodPalette(params.mood);
        var n = (function() {
          if (v.partId === 5) {
            var rz = v.worldPos.value2 - 3.6;
            var rx = v.worldPos.value0 - 4.6;
            var rDist = sqrt2(rx * rx + rz * rz);
            var rip = cos2(rDist * 4.5 - params.time * 1.8) * 0.035 + sin2(v.worldPos.value0 * 2.3 + params.time * 1.2) * 0.015;
            return normalize3(vec3(rip * 0.9)(1)(rip * 0.7));
          }
          ;
          if (v.partId === 4) {
            return twoSidedN;
          }
          ;
          if (v.partId === 7) {
            return twoSidedN;
          }
          ;
          return rawN;
        })();
        var ndotl = dot3(n)(sDir);
        var ndotv = maxF(dot3(n)(viewDir))(0);
        var lanPos = vec3(3.55)(2.45 + sin2(params.time * 0.52) * 0.34)(7.15);
        var toLan = sub3(lanPos)(v.worldPos);
        var lanFlicker = 0.9 + 0.1 * sin2(params.time * 5.3) * cos2(params.time * 3.1);
        var lanDist2 = dot3(toLan)(toLan);
        var lanStrength = (0.38 + pal.starVis * 1.15) * lanFlicker / (1 + lanDist2 * 0.16);
        var lanLight = scale3(lanStrength)(vec3(1.45)(0.78)(0.24));
        var fresnel = pow4(1 - ndotv)(3.5);
        var lit = (function() {
          if (v.partId === 5) {
            var waterBase = mul3(v.tint)(add3(scale3(0.55)(pal.foliageSun))(scale3(0.45)(pal.skyBounce)));
            var reflDir = reflect3(scale3(-1)(viewDir))(n);
            var skyRefl = skyBackdrop(params.mood)(params.time)(reflDir);
            var halfV = normalize3(add3(sDir)(viewDir));
            var spec = scale3(pow4(maxF(dot3(n)(halfV))(0))(140) * 1.4)(pal.sunCol);
            return add3(add3(mix3(waterBase)(skyRefl)(0.45 + 0.48 * fresnel))(spec))(scale3(0.25)(lanLight));
          }
          ;
          if (v.partId === 6) {
            var pulse = 0.88 + 0.16 * sin2(params.time * 2.6 + v.worldPos.value0);
            var nightBoost = 0.92 + pal.starVis * 0.58;
            var glow = scale3(pulse * nightBoost * (1.1 + fresnel * 0.95))(v.tint);
            return add3(glow)(scale3(0.14)(pal.skyBounce));
          }
          ;
          if (v.partId === 4) {
            var sunStep = smoothstep(-0.3)(0.78)(ndotl);
            var rim = scale3(fresnel * (0.2 + 0.22 * maxF(0)(ndotl)))(pal.cloudBright);
            var leafAlbedo = mul3(texLin)(v.tint);
            var hemi = mix3(pal.cloudShadow)(pal.skyBounce)(clampF(n.value1 * 0.5 + 0.5)(0)(1));
            var direct = scale3(sunStep * 1.35 + 0.22)(pal.foliageSun);
            var backlit = pow4(maxF(dot3(viewDir)(scale3(-1)(sDir)))(0))(2.5);
            var translucency = scale3(backlit * 0.62)(pal.sunCol);
            var ambient = scale3(0.52)(hemi);
            return add3(mul3(leafAlbedo)(add3(add3(add3(direct)(ambient))(translucency))(scale3(0.45)(lanLight))))(rim);
          }
          ;
          if (v.partId === 7) {
            var sunStep = smoothstep(-0.25)(0.74)(ndotl);
            var rim = scale3(fresnel * 0.22)(pal.cloudBright);
            var petalLin = pow3(clamp3(v.tint)(vec3(0)(0)(0))(vec3(1.5)(1.5)(1.5)))(vec3(1.8)(1.8)(1.8));
            var hemi = mix3(pal.cloudShadow)(pal.skyBounce)(clampF(n.value1 * 0.5 + 0.5)(0)(1));
            var direct = scale3(sunStep * 1.15 + 0.18)(pal.foliageSun);
            var backlit = pow4(maxF(dot3(viewDir)(scale3(-1)(sDir)))(0))(2.6);
            var translucency = scale3(backlit * 0.48)(pal.sunCol);
            var ambient = scale3(0.46)(hemi);
            return add3(mul3(petalLin)(add3(add3(add3(direct)(ambient))(translucency))(scale3(0.6)(lanLight))))(rim);
          }
          ;
          if (v.partId === 8) {
            var sunStep = smoothstep(-0.18)(0.8)(ndotl);
            var rim = scale3(fresnel * 0.14 * maxF(0)(n.value1 * 0.5 + 0.5))(pal.cloudBright);
            var luma = dot3(texLin)(vec3(0.3)(0.58)(0.12));
            var stoneTex = mix3(vec3(luma)(luma)(luma))(texLin)(0.22);
            var stoneGrain = add3(scale3(0.72)(stoneTex))(vec3(0.24)(0.23)(0.2));
            var hemi = mix3(pal.cloudShadow)(pal.skyBounce)(clampF(n.value1 * 0.5 + 0.5)(0)(1));
            var direct = scale3(sunStep * 1.15 + 0.14)(pal.foliageSun);
            var ambient = scale3(0.44)(hemi);
            var albedo = mul3(stoneGrain)(v.tint);
            return add3(mul3(albedo)(add3(add3(direct)(ambient))(lanLight)))(rim);
          }
          ;
          var sunStep = smoothstep(-0.18)(0.8)(ndotl);
          var rim = scale3(fresnel * 0.14 * maxF(0)(n.value1 * 0.5 + 0.5))(pal.cloudBright);
          var hemi = mix3(pal.cloudShadow)(pal.skyBounce)(clampF(n.value1 * 0.5 + 0.5)(0)(1));
          var direct = scale3(sunStep * 1.28 + 0.14)(pal.foliageSun);
          var cliffAo = (function() {
            if (v.partId === 0) {
              return smoothstep(-18.5)(1.5)(v.worldPos.value1) * 0.52 + 0.48;
            }
            ;
            return 1;
          })();
          var ambient = scale3(0.48 * cliffAo)(hemi);
          var albedo = mul3(texLin)(v.tint);
          return add3(mul3(albedo)(add3(add3(direct)(ambient))(lanLight)))(rim);
        })();
        var camDist = length3(sub3(v.worldPos)(params.cameraPos));
        var haze = clampF(1 - exp2(-(maxF(0)(camDist - 42) * 35e-4)))(0)(0.18);
        var finalHdr = mix3(lit)(pal.skyHorizon)(haze);
        var col = softToneMap(finalHdr);
        return vec4(col.value0)(col.value1)(col.value2)(1);
      };
    };
  };
}, "fsIsland");
var evalSanctuaryCloud = /* @__PURE__ */ __name(function(vol) {
  return function(smp) {
    return function(p) {
      return function(time) {
        var $240 = p.value1 < -68 || p.value1 > 28;
        if ($240) {
          return 0;
        }
        ;
        var rHoriz = sqrt2(p.value0 * p.value0 + p.value2 * p.value2);
        var wispMask = smoothstep(-24)(-17)(p.value1) * (1 - smoothstep(-14)(-10)(p.value1)) * (1 - smoothstep(10)(28)(rHoriz)) * 0.26;
        var hSea = (p.value1 - -64) / 48;
        var seaMask = (function() {
          var $241 = hSea <= 0 || hSea >= 1;
          if ($241) {
            return 0;
          }
          ;
          return smoothstep(0)(0.25)(hSea) * (1 - smoothstep(0.52)(1)(hSea));
        })();
        var hCastle = (p.value1 - -26) / 52;
        var castleY = (function() {
          var $242 = hCastle <= 0 || hCastle >= 1;
          if ($242) {
            return 0;
          }
          ;
          return smoothstep(0)(0.22)(hCastle) * (1 - smoothstep(0.45)(1)(hCastle));
        })();
        var castleRing = smoothstep(54)(95)(rHoriz);
        var heightMask = maxF(maxF(seaMask * 0.88)(castleY * castleRing * 0.95))(wispMask);
        var $243 = heightMask <= 5e-3;
        if ($243) {
          return 0;
        }
        ;
        var driftZ = time * 0.55;
        var driftX = time * 1.15;
        var uvwBase = vec3((p.value0 + driftX) * 36e-4)(p.value1 * 52e-4)((p.value2 + driftZ) * 36e-4);
        var uvwDet = vec3((p.value0 + driftX * 1.35) * 0.0135)(p.value1 * 0.0145)((p.value2 - driftZ) * 0.0135);
        var detS = sample3D(vol)(smp)(uvwDet);
        var baseS = sample3D(vol)(smp)(uvwBase);
        var field = (baseS.value0 * 0.58 + baseS.value1 * 0.42) * heightMask;
        var eroded = field - (1 - detS.value2) * 0.16 - (1 - detS.value3) * 0.06;
        var dens = smoothstep(0.4)(0.64)(eroded);
        return dens * 0.145;
      };
    };
  };
}, "evalSanctuaryCloud");
var cloudSunSample = /* @__PURE__ */ __name(function(vol) {
  return function(smp) {
    return function(p) {
      return function(sDir) {
        return function(time) {
          var d3 = evalSanctuaryCloud(vol)(smp)(add3(p)(scale3(38)(sDir)))(time);
          var d2 = evalSanctuaryCloud(vol)(smp)(add3(p)(scale3(18)(sDir)))(time);
          var d1 = evalSanctuaryCloud(vol)(smp)(add3(p)(scale3(6.5)(sDir)))(time);
          var opt = d1 * 7.5 + d2 * 14 + d3 * 22;
          var softScatter = exp2(-(opt * 0.24)) * 0.58;
          var beer = exp2(-(opt * 0.95));
          return maxF(beer)(softScatter);
        };
      };
    };
  };
}, "cloudSunSample");
var marchSanctuaryClouds = /* @__PURE__ */ __name(function(params) {
  return function(vol) {
    return function(smp) {
      return function(ro) {
        return function(rd) {
          return function(sDir) {
            return function(sunBoost) {
              return function(marchStart) {
                return function(stepLen) {
                  return function(numSteps) {
                    return function(marchSpan) {
                      var pal = moodPalette(params.mood);
                      var march = /* @__PURE__ */ __name(function($copy_i) {
                        return function($copy_accum) {
                          return function($copy_trans) {
                            var $tco_var_i = $copy_i;
                            var $tco_var_accum = $copy_accum;
                            var $tco_done = false;
                            var $tco_result;
                            function $tco_loop(i, accum, trans) {
                              var $264 = i >= numSteps || (trans < 0.03 || marchSpan <= 0.1);
                              if ($264) {
                                $tco_done = true;
                                return {
                                  col: accum,
                                  trans
                                };
                              }
                              ;
                              var t = marchStart + (toNumber(i) + 0.5) * stepLen;
                              var pos = add3(ro)(scale3(t)(rd));
                              var dens = evalSanctuaryCloud(vol)(smp)(pos)(params.time);
                              var $265 = dens <= 1e-3;
                              if ($265) {
                                $tco_var_i = i + 1 | 0;
                                $tco_var_accum = accum;
                                $copy_trans = trans;
                                return;
                              }
                              ;
                              var sunLit = cloudSunSample(vol)(smp)(pos)(sDir)(params.time);
                              var stepTrans = exp2(-(dens * stepLen * 1.1));
                              var powder = 1 - exp2(-(dens * stepLen * 2)) * 0.32;
                              var silver = scale3(sunLit * sunBoost * powder * 0.32)(pal.sunCol);
                              var hNorm = clampF((pos.value1 + 58) / 100)(0)(1);
                              var litCol = mix3(pal.cloudShadow)(pal.cloudBright)(clampF(sunLit * 0.82 + hNorm * 0.32)(0)(1));
                              var sampleCol = add3(litCol)(silver);
                              var aerial = clampF(1 - exp2(-(t * 22e-4)))(0)(0.72);
                              var hazedCol = mix3(sampleCol)(pal.skyHorizon)(aerial);
                              var contrib = scale3(trans * (1 - stepTrans))(hazedCol);
                              $tco_var_i = i + 1 | 0;
                              $tco_var_accum = add3(accum)(contrib);
                              $copy_trans = trans * stepTrans;
                              return;
                            }
                            __name($tco_loop, "$tco_loop");
                            ;
                            while (!$tco_done) {
                              $tco_result = $tco_loop($tco_var_i, $tco_var_accum, $copy_trans);
                            }
                            ;
                            return $tco_result;
                          };
                        };
                      }, "march");
                      return march(0)(vec3(0)(0)(0))(1);
                    };
                  };
                };
              };
            };
          };
        };
      };
    };
  };
}, "marchSanctuaryClouds");
var shadeSanctuarySky = /* @__PURE__ */ __name(function(params) {
  return function(vol) {
    return function(smp) {
      return function(uv) {
        var slabLo = -68;
        var sDir = sunDirForMood(params.mood);
        var ndcY = 1 - uv.value1 * 2;
        var ndcX = uv.value0 * 2 - 1;
        var isFg = params.passMode === 1;
        var numSteps = (function() {
          if (isFg) {
            return 10;
          }
          ;
          return 44;
        })();
        var inside = params.cameraPos.value1 >= slabLo && params.cameraPos.value1 <= 28;
        var farH = mulMat4Vec4(params.invViewProj)(vec4(ndcX)(ndcY)(1)(1));
        var invW = 1 / farH.value3;
        var rd = normalize3(sub3(vec3(farH.value0 * invW)(farH.value1 * invW)(farH.value2 * invW))(params.cameraPos));
        var invRdy = (function() {
          var $305 = abs2(rd.value1) < 1e-3;
          if ($305) {
            return 1e3;
          }
          ;
          return 1 / rd.value1;
        })();
        var tA = (slabLo - params.cameraPos.value1) * invRdy;
        var tB = (28 - params.cameraPos.value1) * invRdy;
        var tMax = maxF(tA)(tB);
        var tMin = minF(tA)(tB);
        var rawStart = (function() {
          if (inside) {
            return 1;
          }
          ;
          return maxF(1)(tMin);
        })();
        var marchStart = (function() {
          if (isFg) {
            return maxF(1)(rawStart);
          }
          ;
          return maxF(params.splitDist)(rawStart);
        })();
        var rawEnd = (function() {
          var $308 = abs2(rd.value1) < 1e-3;
          if ($308) {
            if (inside) {
              return 360;
            }
            ;
            return 0;
          }
          ;
          return minF(380)(tMax);
        })();
        var marchEnd = (function() {
          if (isFg) {
            return minF(params.splitDist)(rawEnd);
          }
          ;
          return rawEnd;
        })();
        var marchSpan = maxF(0)(marchEnd - marchStart);
        var stepLen = marchSpan / toNumber(numSteps);
        var cosTheta = dot3(rd)(sDir);
        var phase = mix(hgPhase(cosTheta)(0.68))(hgPhase(cosTheta)(-0.18))(0.35);
        var sunBoost = 0.55 + phase * 3;
        var res = marchSanctuaryClouds(params)(vol)(smp)(params.cameraPos)(rd)(sDir)(sunBoost)(marchStart)(stepLen)(numSteps)(marchSpan);
        if (isFg) {
          var mapped = softToneMap(res.col);
          var alpha = clampF(1 - res.trans)(0)(0.72);
          var b = mapped.value2 * alpha;
          var g = mapped.value1 * alpha;
          var r = mapped.value0 * alpha;
          return vec4(r)(g)(b)(alpha);
        }
        ;
        var pal = moodPalette(params.mood);
        var hd2 = maxF(1e-4)(rd.value0 * rd.value0 + rd.value2 * rd.value2);
        var tAxis = maxF(0)(((-1.5 - params.cameraPos.value0) * rd.value0 + (-1.2 - params.cameraPos.value2) * rd.value2) / hd2);
        var bg = skyBackdrop(params.mood)(params.time)(rd);
        var az = params.cameraPos.value2 + rd.value2 * tAxis - -1.2;
        var ay = params.cameraPos.value1 + rd.value1 * tAxis;
        var ax = params.cameraPos.value0 + rd.value0 * tAxis - -1.5;
        var axisDist = sqrt2(ax * ax + az * az);
        var beamStrength = exp2(-(axisDist * axisDist * 0.016)) * smoothstep(6)(34)(ay) * (0.14 + pal.starVis * 0.34);
        var beam = scale3(beamStrength)(pal.rayCol);
        var composed = add3(add3(res.col)(scale3(res.trans)(bg)))(scale3(0.45 + 0.55 * res.trans)(beam));
        var col = softToneMap(composed);
        return vec4(col.value0)(col.value1)(col.value2)(1);
      };
    };
  };
}, "shadeSanctuarySky");
var bakeSanctuaryCloud = /* @__PURE__ */ __name(function(coord) {
  return function(dims) {
    var p = vec3((toNumber(coord.value0) + 0.5) / toNumber(dims.value0))((toNumber(coord.value1) + 0.5) / toNumber(dims.value1))((toNumber(coord.value2) + 0.5) / toNumber(dims.value2));
    var fbm = tileValueNoise3(p)(4) * 0.54 + tileValueNoise3(p)(8) * 0.28 + tileValueNoise3(p)(16) * 0.13 + tileValueNoise3(p)(32) * 0.05;
    var wHi = tileWorley3(p)(16);
    var wLow = tileWorley3(p)(4);
    var shape = clampF(mix(fbm)(wLow)(0.52) * 1.18 - 0.05)(0)(1);
    var wMid = tileWorley3(p)(8);
    var detail = clampF(wMid * 0.65 + wHi * 0.35)(0)(1);
    var wisps = clampF(tileValueNoise3(p)(16) * 0.65 + wHi * 0.35)(0)(1);
    var billow = clampF(wLow * 0.64 + wMid * 0.26 + wHi * 0.1)(0)(1);
    return pack4x8unorm(vec4(shape)(billow)(detail)(wisps));
  };
}, "bakeSanctuaryCloud");
export {
  AzureMorning,
  BlossomPetal,
  GoldenGrace,
  GoldenMote,
  LinearClamp,
  LinearRepeat,
  Mat3,
  Mat4,
  RoseBlossom,
  StarlitHeaven,
  Texture2D,
  Texture3D,
  Vec2,
  Vec2i,
  Vec3,
  Vec3i,
  Vec4,
  WhiteDove,
  bakeSanctuaryCloud,
  fsIsland,
  fsSpirit,
  hash2i,
  hash3i,
  mat3,
  mat4,
  pcgHash,
  rand01,
  randRange,
  randVec3,
  sample2D,
  sample3D,
  shadeSanctuarySky,
  stepSpirit,
  vec2,
  vec3,
  vec3i,
  vec4,
  vsIsland,
  vsSpirit
};
