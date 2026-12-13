var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// ../purwgsl/demo/super-world/output/Purwgsl.Buffer/foreign.js
var index = /* @__PURE__ */ __name((arr) => (i) => arr[i], "index");

// ../purwgsl/demo/super-world/output/Data.Eq/foreign.js
var refEq = /* @__PURE__ */ __name(function(r1) {
  return function(r2) {
    return r1 === r2;
  };
}, "refEq");
var eqIntImpl = refEq;

// ../purwgsl/demo/super-world/output/Data.Eq/index.js
var eqInt = {
  eq: eqIntImpl
};

// ../purwgsl/demo/super-world/output/Data.Int/foreign.js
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

// ../purwgsl/demo/super-world/output/Control.Semigroupoid/index.js
var semigroupoidFn = {
  compose: /* @__PURE__ */ __name(function(f) {
    return function(g) {
      return function(x) {
        return f(g(x));
      };
    };
  }, "compose")
};

// ../purwgsl/demo/super-world/output/Control.Category/index.js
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

// ../purwgsl/demo/super-world/output/Data.Boolean/index.js
var otherwise = true;

// ../purwgsl/demo/super-world/output/Data.Bounded/foreign.js
var topInt = 2147483647;
var bottomInt = -2147483648;
var topChar = String.fromCharCode(65535);
var bottomChar = String.fromCharCode(0);
var topNumber = Number.POSITIVE_INFINITY;
var bottomNumber = Number.NEGATIVE_INFINITY;

// ../purwgsl/demo/super-world/output/Data.Ord/foreign.js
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

// ../purwgsl/demo/super-world/output/Data.Ordering/index.js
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

// ../purwgsl/demo/super-world/output/Data.Ring/foreign.js
var intSub = /* @__PURE__ */ __name(function(x) {
  return function(y) {
    return x - y | 0;
  };
}, "intSub");

// ../purwgsl/demo/super-world/output/Data.Semiring/foreign.js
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

// ../purwgsl/demo/super-world/output/Data.Semiring/index.js
var semiringInt = {
  add: intAdd,
  zero: 0,
  mul: intMul,
  one: 1
};

// ../purwgsl/demo/super-world/output/Data.Ring/index.js
var ringInt = {
  sub: intSub,
  Semiring0: /* @__PURE__ */ __name(function() {
    return semiringInt;
  }, "Semiring0")
};

// ../purwgsl/demo/super-world/output/Data.Ord/index.js
var ordInt = /* @__PURE__ */ (function() {
  return {
    compare: ordIntImpl(LT.value)(EQ.value)(GT.value),
    Eq0: /* @__PURE__ */ __name(function() {
      return eqInt;
    }, "Eq0")
  };
})();

// ../purwgsl/demo/super-world/output/Data.Bounded/index.js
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

// ../purwgsl/demo/super-world/output/Data.Maybe/index.js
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

// ../purwgsl/demo/super-world/output/Data.Number/foreign.js
var isFiniteImpl = isFinite;
var abs = Math.abs;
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

// ../purwgsl/demo/super-world/output/Data.Int/index.js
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

// ../purwgsl/demo/super-world/output/Purwgsl.Math/index.js
var sqrt2 = sqrt;
var sin2 = sin;
var pow3 = pow;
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
var floor3 = floor;
var exp2 = exp;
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
var abs2 = abs;

// ../purwgsl/demo/super-world/output/Purwgsl.Vec/index.js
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
var pow32 = /* @__PURE__ */ __name(function(v) {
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

// ../purwgsl/demo/super-world/output/Purwgsl.Mat/index.js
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

// ../purwgsl/demo/super-world/output/Purwgsl.Random/foreign.js
var imul = /* @__PURE__ */ __name((a) => (b) => Math.imul(a, b), "imul");
var _buf = new ArrayBuffer(4);
var _i32 = new Int32Array(_buf);
var _f32 = new Float32Array(_buf);

// ../purwgsl/demo/super-world/output/Purwgsl.Random/index.js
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

// ../purwgsl/demo/super-world/output/Data.EuclideanRing/foreign.js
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

// ../purwgsl/demo/super-world/output/Data.CommutativeRing/index.js
var commutativeRingInt = {
  Ring0: /* @__PURE__ */ __name(function() {
    return ringInt;
  }, "Ring0")
};

// ../purwgsl/demo/super-world/output/Data.EuclideanRing/index.js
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

// ../purwgsl/demo/super-world/output/Purwgsl.Texture/index.js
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

// ../purwgsl/demo/super-world/output/Purwgsl.UInt/foreign.js
var fromInt = /* @__PURE__ */ __name((x) => x >>> 0, "fromInt");
var toInt = /* @__PURE__ */ __name((u) => u | 0, "toInt");
var andU = /* @__PURE__ */ __name((a) => (b) => (a >>> 0 & b >>> 0) >>> 0, "andU");
var shrU = /* @__PURE__ */ __name((a) => (b) => a >>> 0 >>> (b & 31) >>> 0, "shrU");
var unpack4x8unormImpl = /* @__PURE__ */ __name((mkVec4) => (u) => {
  const v = u >>> 0;
  const dec = /* @__PURE__ */ __name((shift) => Math.fround((v >>> shift & 255) / 255), "dec");
  return mkVec4(dec(0))(dec(8))(dec(16))(dec(24));
}, "unpack4x8unormImpl");

// ../purwgsl/demo/super-world/output/Purwgsl.UInt/index.js
var unpack4x8unorm = /* @__PURE__ */ unpack4x8unormImpl(vec4);

// ../purwgsl/demo/super-world/output/SuperWorld/index.js
var SunnyMeadow = /* @__PURE__ */ (function() {
  function SunnyMeadow2(value0) {
    this.value0 = value0;
  }
  __name(SunnyMeadow2, "SunnyMeadow");
  ;
  SunnyMeadow2.create = function(value0) {
    return new SunnyMeadow2(value0);
  };
  return SunnyMeadow2;
})();
var SunsetHills = /* @__PURE__ */ (function() {
  function SunsetHills2(value0) {
    this.value0 = value0;
  }
  __name(SunsetHills2, "SunsetHills");
  ;
  SunsetHills2.create = function(value0) {
    return new SunsetHills2(value0);
  };
  return SunsetHills2;
})();
var StarlightNight = /* @__PURE__ */ (function() {
  function StarlightNight2(value0) {
    this.value0 = value0;
  }
  __name(StarlightNight2, "StarlightNight");
  ;
  StarlightNight2.create = function(value0) {
    return new StarlightNight2(value0);
  };
  return StarlightNight2;
})();
var DustPuff = /* @__PURE__ */ (function() {
  function DustPuff2(value0) {
    this.value0 = value0;
  }
  __name(DustPuff2, "DustPuff");
  ;
  DustPuff2.create = function(value0) {
    return new DustPuff2(value0);
  };
  return DustPuff2;
})();
var CoinStar = /* @__PURE__ */ (function() {
  function CoinStar2(value0) {
    this.value0 = value0;
  }
  __name(CoinStar2, "CoinStar");
  ;
  CoinStar2.create = function(value0) {
    return new CoinStar2(value0);
  };
  return CoinStar2;
})();
var BrickShard = /* @__PURE__ */ (function() {
  function BrickShard2(value0) {
    this.value0 = value0;
  }
  __name(BrickShard2, "BrickShard");
  ;
  BrickShard2.create = function(value0) {
    return new BrickShard2(value0);
  };
  return BrickShard2;
})();
var Firework = /* @__PURE__ */ (function() {
  function Firework2(value0) {
    this.value0 = value0;
  }
  __name(Firework2, "Firework");
  ;
  Firework2.create = function(value0) {
    return new Firework2(value0);
  };
  return Firework2;
})();
var vsSparkle = /* @__PURE__ */ __name(function(params) {
  return function(sparkles) {
    return function(iid) {
      return function(v) {
        var sp = index(sparkles)(iid);
        var styled = (function() {
          if (sp.kind instanceof DustPuff) {
            var $3 = sp.kind.value0 > 0.5;
            if ($3) {
              return {
                color: vec3(1.15)(1.12)(1.04),
                glow: 0.25
              };
            }
            ;
            return {
              color: vec3(1.25)(1.18)(0.72),
              glow: 0.95
            };
          }
          ;
          if (sp.kind instanceof CoinStar) {
            return {
              color: vec3(1.45)(1.15)(0.18),
              glow: 1.35
            };
          }
          ;
          if (sp.kind instanceof BrickShard) {
            return {
              color: vec3(0.92)(0.36)(0.18),
              glow: 0.08
            };
          }
          ;
          if (sp.kind instanceof Firework) {
            var r = 0.65 + 0.55 * cos2(6.283 * (sp.kind.value0 + 0));
            var g = 0.65 + 0.55 * cos2(6.283 * (sp.kind.value0 + 0.33));
            var b = 0.65 + 0.55 * cos2(6.283 * (sp.kind.value0 + 0.67));
            return {
              color: vec3(r * 1.4)(g * 1.4)(b * 1.4),
              glow: 1.85
            };
          }
          ;
          throw new Error("Failed pattern match at SuperWorld (line 1279, column 14 - line 1293, column 68): " + [sp.kind.constructor.name]);
        })();
        var tLife = clampF(sp.life / maxF(0.05)(sp.maxLife))(0)(1);
        var s = sin2(sp.phase);
        var env = smoothstep(0)(0.14)(tLife) * smoothstep(0)(0.25)(1 - tLife + 0.12);
        var sc = sp.scale * env;
        var c = cos2(sp.phase);
        var rx = v.pos.value0 * c - v.pos.value2 * s;
        var rz = v.pos.value0 * s + v.pos.value2 * c;
        var wPos = add3(sp.pos)(scale3(sc)(vec3(rx)(v.pos.value1)(rz)));
        var clipPos = mulMat4Vec4(params.viewProj)(vec4(wPos.value0)(wPos.value1)(wPos.value2)(1));
        var wNorm = normalize3(vec3(v.normal.value0 * c - v.normal.value2 * s)(v.normal.value1)(v.normal.value0 * s + v.normal.value2 * c));
        return {
          clipPos,
          worldPos: wPos,
          normal: wNorm,
          color: styled.color,
          glow: styled.glow
        };
      };
    };
  };
}, "vsSparkle");
var vsGrass = /* @__PURE__ */ __name(function(params) {
  return function(blades) {
    return function(iid) {
      return function(v) {
        var g = index(blades)(iid);
        var lx = v.pos.value0 * g.scale;
        var ly = v.pos.value1 * g.scale;
        var lz = v.pos.value2 * g.scale;
        var sy = sin2(g.yaw);
        var cy = cos2(g.yaw);
        var rnx = v.normal.value0 * cy + v.normal.value2 * sy;
        var rnz = -v.normal.value0 * sy + v.normal.value2 * cy;
        var rx = lx * cy + lz * sy;
        var rz = -lx * sy + lz * cy;
        var dz = g.pos.value2 - params.heroPos.value2;
        var dy = g.pos.value1 - params.heroPos.value1;
        var dx = g.pos.value0 - params.heroPos.value0;
        var d3 = sqrt2(dx * dx + dz * dz + dy * dy * 1.35);
        var push = clampF(1 - d3 / 1.85)(0)(1);
        var push2 = push * push * v.bend;
        var pushY = -push2 * 0.25 * g.scale;
        var wy = g.pos.value1 + ly + pushY;
        var invHoriz = 1 / maxF(0.14)(sqrt2(dx * dx + dz * dz));
        var pushZ = dz * invHoriz * push2 * 0.62;
        var pushX = dx * invHoriz * push2 * 0.62;
        var gust1 = sin2(params.time * 2.3 + g.pos.value0 * 0.42 + g.pos.value2 * 0.35 + g.phase) * 0.17;
        var gust2 = sin2(params.time * 4.8 + g.pos.value0 * 1.15 - g.pos.value2 * 0.85) * 0.055;
        var bend2 = v.bend * v.bend;
        var windX = (gust1 + gust2) * bend2 * g.scale;
        var wx = g.pos.value0 + rx + windX + pushX;
        var windZ = cos2(params.time * 1.9 + g.pos.value0 * 0.36 + g.phase) * 0.08 * bend2 * g.scale;
        var wz = g.pos.value2 + rz + windZ + pushZ;
        var clipPos = mulMat4Vec4(params.viewProj)(vec4(wx)(wy)(wz)(1));
        return {
          clipPos,
          worldPos: vec3(wx)(wy)(wz),
          normal: normalize3(vec3(rnx + windX * 0.5 + pushX * 0.8)(v.normal.value1 + 0.65)(rnz + windZ * 0.5 + pushZ * 0.8)),
          bend: v.bend,
          kind: g.kind
        };
      };
    };
  };
}, "vsGrass");
var themeLight = /* @__PURE__ */ __name(function(theme) {
  if (theme instanceof SunnyMeadow) {
    return {
      sunDir: normalize3(vec3(0.44)(0.82)(0.36)),
      skyOrbDir: normalize3(vec3(0.4)(0.36)(-0.84)),
      sunCol: vec3(1.42)(1.32)(1.12),
      skyZenith: vec3(0.04)(0.34)(0.92),
      skyMid: vec3(0.18)(0.58)(0.98),
      skyHorizon: vec3(0.68)(0.88)(1),
      cloudLight: vec3(1.06)(1.05)(1.02),
      cloudShadow: vec3(0.58)(0.74)(0.94),
      ambientSky: vec3(0.32)(0.5)(0.78),
      ambientGround: vec3(0.24)(0.3)(0.16),
      fogCol: vec3(0.56)(0.82)(0.98),
      nightFactor: 0,
      lanternGlow: 0.08
    };
  }
  ;
  if (theme instanceof SunsetHills) {
    return {
      sunDir: normalize3(vec3(-0.5)(0.52)(0.69)),
      skyOrbDir: normalize3(vec3(-0.44)(0.2)(-0.88)),
      sunCol: vec3(1.62)(0.82)(0.38),
      skyZenith: vec3(0.12)(0.12)(0.44),
      skyMid: vec3(0.86)(0.34)(0.28),
      skyHorizon: vec3(1.14)(0.64)(0.26),
      cloudLight: vec3(1.16)(0.78)(0.44),
      cloudShadow: vec3(0.42)(0.24)(0.44),
      ambientSky: vec3(0.36)(0.24)(0.44),
      ambientGround: vec3(0.24)(0.16)(0.12),
      fogCol: vec3(0.94)(0.52)(0.32),
      nightFactor: 0,
      lanternGlow: 0.42
    };
  }
  ;
  if (theme instanceof StarlightNight) {
    return {
      sunDir: normalize3(vec3(0.36)(0.8)(0.48)),
      skyOrbDir: normalize3(vec3(0.34)(0.38)(-0.86)),
      sunCol: vec3(0.38)(0.52)(0.88),
      skyZenith: vec3(8e-3)(0.015)(0.065),
      skyMid: vec3(0.022)(0.055)(0.17),
      skyHorizon: vec3(0.06)(0.12)(0.28),
      cloudLight: vec3(0.18)(0.26)(0.44),
      cloudShadow: vec3(0.04)(0.07)(0.15),
      ambientSky: vec3(0.08)(0.13)(0.28),
      ambientGround: vec3(0.04)(0.06)(0.12),
      fogCol: vec3(0.05)(0.09)(0.2),
      nightFactor: 1,
      lanternGlow: 0.78
    };
  }
  ;
  throw new Error("Failed pattern match at SuperWorld (line 260, column 20 - line 305, column 6): " + [theme.constructor.name]);
}, "themeLight");
var stepSparkle = /* @__PURE__ */ __name(function(params) {
  return function(sp) {
    var nextLife = sp.life - params.dt;
    var $104 = nextLife <= 0;
    if ($104) {
      var $105 = params.burstActive > 0;
      if ($105) {
        var h0 = pcgHash((sp.seed + (params.burstSeed * 37 | 0) | 0) + 101 | 0);
        var h1 = pcgHash(h0 + 17 | 0);
        var h2 = pcgHash(h1 + 31 | 0);
        var h3 = pcgHash(h2 + 53 | 0);
        var rLife = 0.48 + rand01(pcgHash(h3 + 19 | 0)) * 0.42;
        var rScale = 0.75 + rand01(pcgHash(h3 + 7 | 0)) * 0.65;
        var vz = (rand01(h3) - 0.5) * 3.4;
        var spd = 2.4 + rand01(h2) * 5.2;
        var elev = rand01(h1) * 1.15 - 0.15;
        var ang = rand01(h0) * 6.283185;
        if (params.burstKind === 0) {
          return {
            pos: vec3(params.burstX + cos2(ang) * 0.22)(params.burstY + 0.12)(sin2(ang) * 0.25),
            vel: vec3(cos2(ang) * (1.2 + rand01(h2) * 1.6))(0.8 + rand01(h1) * 1.5)(vz * 0.4),
            life: rLife * 0.75,
            maxLife: rLife * 0.75,
            scale: 0.22 * rScale,
            phase: ang,
            kind: new DustPuff(1),
            seed: h3
          };
        }
        ;
        if (params.burstKind === 1) {
          return {
            pos: vec3(params.burstX)(params.burstY)(0.15),
            vel: vec3(cos2(ang) * spd * 0.78)(sin2(ang) * spd * 0.62 + 3.2)(vz),
            life: rLife,
            maxLife: rLife,
            scale: 0.24 * rScale,
            phase: ang,
            kind: new CoinStar(1),
            seed: h3
          };
        }
        ;
        if (params.burstKind === 2) {
          return {
            pos: vec3(params.burstX + cos2(ang) * 0.28)(params.burstY + sin2(ang) * 0.28)(0.1),
            vel: vec3(cos2(ang) * (2.5 + rand01(h2) * 3.2))(4.8 + rand01(h1) * 4.4)(vz * 0.9),
            life: rLife * 1.35,
            maxLife: rLife * 1.35,
            scale: 0.26 * rScale,
            phase: ang,
            kind: new BrickShard(1),
            seed: h3
          };
        }
        ;
        var cEl = cos2(elev);
        return {
          pos: vec3(params.burstX)(params.burstY)(-0.5),
          vel: vec3(cos2(ang) * cEl * (spd + 2.2))(sin2(elev) * (spd + 2.2) + 2.5)(sin2(ang) * cEl * 3),
          life: rLife * 1.45,
          maxLife: rLife * 1.45,
          scale: 0.3 * rScale,
          phase: rand01(h0) * 6.28,
          kind: new Firework(rand01(h2)),
          seed: h3
        };
      }
      ;
      var h0 = pcgHash(sp.seed + 911 | 0);
      var h1 = pcgHash(h0 + 29 | 0);
      var h2 = pcgHash(h1 + 47 | 0);
      var rLife = 2.4 + rand01(pcgHash(h2 + 13 | 0)) * 2.6;
      var rz = (rand01(h2) - 0.5) * 6 - 0.8;
      var ry = 0.6 + rand01(h1) * 7.8;
      var rx = params.cameraX + (rand01(h0) - 0.5) * 26;
      return {
        pos: vec3(rx)(ry)(rz),
        vel: vec3((rand01(h1) - 0.5) * 0.45)(0.28 + rand01(h0) * 0.32)((rand01(h2) - 0.5) * 0.25),
        life: rLife,
        maxLife: rLife,
        scale: 0.08 + rand01(h0) * 0.06,
        phase: rand01(h1) * 6.283,
        kind: new DustPuff(0),
        seed: h2
      };
    }
    ;
    var nextVel = (function() {
      if (sp.kind instanceof DustPuff) {
        var $120 = sp.kind.value0 > 0.5;
        if ($120) {
          return vec3(sp.vel.value0 * 0.94)(sp.vel.value1 * 0.94 + 0.6 * params.dt)(sp.vel.value2 * 0.94);
        }
        ;
        return vec3(sp.vel.value0 + sin2(params.time * 1.5 + sp.phase) * 0.12 * params.dt)(sp.vel.value1)(sp.vel.value2);
      }
      ;
      if (sp.kind instanceof CoinStar) {
        return vec3(sp.vel.value0 * 0.96)(sp.vel.value1 - 10.5 * params.dt)(sp.vel.value2 * 0.96);
      }
      ;
      if (sp.kind instanceof BrickShard) {
        return vec3(sp.vel.value0 * 0.99)(sp.vel.value1 - 18.5 * params.dt)(sp.vel.value2 * 0.99);
      }
      ;
      if (sp.kind instanceof Firework) {
        return vec3(sp.vel.value0 * 0.95)(sp.vel.value1 - 5.2 * params.dt)(sp.vel.value2 * 0.95);
      }
      ;
      throw new Error("Failed pattern match at SuperWorld (line 1234, column 19 - line 1245, column 64): " + [sp.kind.constructor.name]);
    })();
    var nextPos = add3(sp.pos)(scale3(params.dt)(nextVel));
    return {
      pos: nextPos,
      vel: nextVel,
      life: nextLife,
      maxLife: sp.maxLife,
      scale: sp.scale,
      phase: sp.phase + params.dt * 7.5,
      kind: sp.kind,
      seed: sp.seed
    };
  };
}, "stepSparkle");
var shadowTap = /* @__PURE__ */ __name(function(shadowTex) {
  return function(smp) {
    return function(u) {
      return function(v) {
        return function(compareZ) {
          var tv = (floor3(v * 1024) + 0.5) / 1024;
          var tu = (floor3(u * 1024) + 0.5) / 1024;
          var enc = sample2D(shadowTex)(smp)(vec2(tu)(tv));
          var zMap = enc.value0 + enc.value1 / 255;
          var $135 = compareZ <= zMap;
          if ($135) {
            return 1;
          }
          ;
          return 0;
        };
      };
    };
  };
}, "shadowTap");
var shadeRollingHill = /* @__PURE__ */ __name(function(lt) {
  return function(worldPos) {
    return function(amb) {
      return function(tint) {
        return function(wrapDiff) {
          return function(rim) {
            var heightGrad = clampF((worldPos.value1 + 2) / 14)(0)(1);
            var diag2 = cos2((worldPos.value0 - worldPos.value1 * 0.72) * 0.92);
            var diag1 = sin2((worldPos.value0 + worldPos.value1 * 0.72) * 0.92);
            var hillPat = 0.86 + 0.15 * (diag1 * diag2);
            var hillBase = scale3(hillPat)(mul3(mix3(vec3(0.05)(0.3)(0.12))(vec3(0.2)(0.6)(0.16))(heightGrad))(tint));
            return add3(mul3(hillBase)(add3(scale3(1.04)(amb))(scale3(wrapDiff * 0.92)(lt.sunCol))))(scale3(rim * 0.36)(mix3(lt.sunCol)(vec3(0.75)(1.02)(0.48))(0.45)));
          };
        };
      };
    };
  };
}, "shadeRollingHill");
var shadeMeadowRiver = /* @__PURE__ */ __name(function(lt) {
  return function(t) {
    return function(worldPos) {
      return function(viewDir) {
        return function(rawShadow) {
          var wHalf = normalize3(add3(lt.sunDir)(viewDir));
          var w4 = cos2(worldPos.value0 * 4.6 + worldPos.value2 * 4.2 - t * 3.7);
          var w3 = sin2(worldPos.value0 * 2.7 - worldPos.value2 * 3.1 + t * 3);
          var w2 = cos2(worldPos.value2 * 2.4 - worldPos.value0 * 1.1 - t * 1.8);
          var w1 = sin2(worldPos.value0 * 1.9 + worldPos.value2 * 0.8 + t * 2.2);
          var wn = normalize3(vec3((w1 * 0.5 + w3 * 0.35 + w4 * 0.2) * 0.11)(1)((w2 * 0.5 - w3 * 0.35 + w4 * 0.2) * 0.11));
          var wfres = pow3(1 - maxF(0)(dot3(wn)(viewDir)))(2.6);
          var whDot = maxF(0)(dot3(wn)(wHalf));
          var sparkle = pow3(whDot)(160) * 2.6 * rawShadow + pow3(whDot)(28) * 0.22 * rawShadow;
          var skyBounce = mix3(lt.skyHorizon)(lt.skyZenith)(0.42);
          var foamWave = 0.65 + 0.25 * sin2(worldPos.value2 * 2.8 + t * 2.8) + 0.15 * w3;
          var depthT = clampF((-worldPos.value2 + 2.5) / 14)(0)(1);
          var dBank2 = minF(abs2(worldPos.value0 - 74))(abs2(worldPos.value0 - 83));
          var dBank1 = minF(abs2(worldPos.value0 - 36))(abs2(worldPos.value0 - 39.5));
          var dBank = minF(dBank1)(dBank2);
          var foam = (1 - smoothstep(0.18)(0.72 * foamWave)(dBank)) * smoothstep(-4.5)(-1.5)(worldPos.value2);
          var cWeb = abs2(sin2(worldPos.value0 * 1.7 + w2 * 0.9 + t * 1.2) + cos2(worldPos.value2 * 1.9 + w1 * 0.9 - t * 1));
          var caustic = 0.84 + (1 - smoothstep(0)(0.45)(cWeb)) * 0.26;
          var waterBase = scale3(caustic)(mix3(vec3(0.03)(0.46)(0.68))(vec3(0.01)(0.2)(0.56))(depthT));
          var wCol = mix3(waterBase)(skyBounce)(0.16 + wfres * 0.48);
          var withFoam = mix3(wCol)(scale3(1.06)(lt.cloudLight))(foam * 0.72);
          return add3(withFoam)(scale3(sparkle)(lt.sunCol));
        };
      };
    };
  };
}, "shadeMeadowRiver");
var shadeCastleEnamel = /* @__PURE__ */ __name(function(lt) {
  return function(n) {
    return function(viewDir) {
      return function(halfDir) {
        return function(tintLin) {
          return function(wy) {
            return function(ndotl) {
              return function(shadowVis) {
                return function(fres) {
                  return function(rawShadow) {
                    var wrapDiff = clampF((ndotl + 0.18) / 1.18)(0)(1);
                    var rim = fres * (0.35 + 0.65 * maxF(0)(ndotl + 0.3));
                    var refl = reflect3(scale3(-1)(viewDir))(n);
                    var skyRefl = mix3(vec3(0.95)(0.66)(0.12))(lt.skyHorizon)(clampF(refl.value1 * 0.5 + 0.5)(0)(1));
                    var ndoth = maxF(0)(dot3(n)(halfDir));
                    var isRoof = tintLin.value0 > 0.4 && (tintLin.value1 < 0.08 && wy > 6.5);
                    var shingle = (function() {
                      if (isRoof) {
                        return 0.88 + 0.14 * sin2(wy * 11.5);
                      }
                      ;
                      return 1;
                    })();
                    var isGold = tintLin.value0 > 0.72 && (tintLin.value1 > 0.38 && tintLin.value2 < 0.12);
                    var goldK2 = (function() {
                      if (isGold) {
                        return 1.65;
                      }
                      ;
                      return 0.72;
                    })();
                    var spec2 = pow3(ndoth)(140) * goldK2 * rawShadow;
                    var goldK1 = (function() {
                      if (isGold) {
                        return 1.15;
                      }
                      ;
                      return 0.52;
                    })();
                    var spec1 = pow3(ndoth)(36) * goldK1 * shadowVis;
                    var envBounce = (function() {
                      if (isGold) {
                        return scale3(0.22 + fres * 0.36)(skyRefl);
                      }
                      ;
                      return scale3(rim * 0.26)(lt.sunCol);
                    })();
                    var base = scale3(shingle)(tintLin);
                    var specTint = (function() {
                      if (isGold) {
                        return vec3(1.32)(1.08)(0.48);
                      }
                      ;
                      return add3(scale3(0.35)(base))(vec3(0.65)(0.65)(0.65));
                    })();
                    var amb = mix3(lt.ambientGround)(lt.ambientSky)(clampF(n.value1 * 0.5 + 0.5)(0)(1));
                    return add3(mul3(base)(add3(scale3(0.84)(amb))(scale3(wrapDiff * shadowVis)(lt.sunCol))))(add3(scale3(spec1 + spec2)(specTint))(envBounce));
                  };
                };
              };
            };
          };
        };
      };
    };
  };
}, "shadeCastleEnamel");
var sampleHdrRgb = /* @__PURE__ */ __name(function(tex) {
  return function(smp) {
    return function(u) {
      return function(v) {
        var s = sample2D(tex)(smp)(vec2(clampF(u)(1e-3)(0.999))(clampF(v)(1e-3)(0.999)));
        return vec3(s.value0)(s.value1)(s.value2);
      };
    };
  };
}, "sampleHdrRgb");
var rotZ = /* @__PURE__ */ __name(function(x) {
  return function(y) {
    return function(px) {
      return function(py) {
        return function(ang) {
          var s = sin2(ang);
          var dy = y - py;
          var dx = x - px;
          var c = cos2(ang);
          return {
            x: px + dx * c - dy * s,
            y: py + dx * s + dy * c
          };
        };
      };
    };
  };
}, "rotZ");
var rotNormZ = /* @__PURE__ */ __name(function(nx) {
  return function(ny) {
    return function(ang) {
      var s = sin2(ang);
      var c = cos2(ang);
      return {
        x: nx * c - ny * s,
        y: nx * s + ny * c
      };
    };
  };
}, "rotNormZ");
var pointLight = /* @__PURE__ */ __name(function(worldPos) {
  return function(normal) {
    return function(lightPos) {
      return function(lightCol) {
        return function(radius) {
          return function(intensity) {
            var toL = sub3(lightPos)(worldPos);
            var invR2 = 1 / (radius * radius);
            var d2 = dot3(toL)(toL);
            var fall = maxF(0)(1 - d2 * invR2);
            var invD = 1 / maxF(0.06)(sqrt2(d2));
            var lDir = scale3(invD)(toL);
            var ndotl = clampF((dot3(normal)(lDir) + 0.35) / 1.35)(0)(1);
            var atten = fall * fall * intensity;
            return scale3(atten * ndotl)(lightCol);
          };
        };
      };
    };
  };
}, "pointLight");
var gatherGodRays = /* @__PURE__ */ __name(function(bloomTex) {
  return function(smp) {
    return function(uv) {
      return function(sunScreen) {
        return function(sunVisible) {
          return function(nightFactor) {
            var $192 = sunVisible < 0.01;
            if ($192) {
              return vec3(0)(0)(0);
            }
            ;
            var rayTint = (function() {
              var $205 = nightFactor > 0.5;
              if ($205) {
                return vec3(0.72)(0.86)(1.18);
              }
              ;
              return vec3(1.16)(1.02)(0.76);
            })();
            var dv = (sunScreen.value1 - uv.value1) * 0.13;
            var du = (sunScreen.value0 - uv.value0) * 0.13;
            var r1 = scale3(0.3)(sampleHdrRgb(bloomTex)(smp)(uv.value0 + du)(uv.value1 + dv));
            var r2 = scale3(0.24)(sampleHdrRgb(bloomTex)(smp)(uv.value0 + du * 2)(uv.value1 + dv * 2));
            var r3 = scale3(0.18)(sampleHdrRgb(bloomTex)(smp)(uv.value0 + du * 3)(uv.value1 + dv * 3));
            var r4 = scale3(0.13)(sampleHdrRgb(bloomTex)(smp)(uv.value0 + du * 4)(uv.value1 + dv * 4));
            var r5 = scale3(0.09)(sampleHdrRgb(bloomTex)(smp)(uv.value0 + du * 5)(uv.value1 + dv * 5));
            var r6 = scale3(0.06)(sampleHdrRgb(bloomTex)(smp)(uv.value0 + du * 6)(uv.value1 + dv * 6));
            var rays = add3(add3(add3(r1)(r2))(add3(r3)(r4)))(add3(r5)(r6));
            var dist = sqrt2((sunScreen.value0 - uv.value0) * (sunScreen.value0 - uv.value0) + (sunScreen.value1 - uv.value1) * (sunScreen.value1 - uv.value1));
            var prox = clampF(1 - dist * 0.85)(0)(1);
            var strength = sunVisible * prox * (0.26 - 0.1 * nightFactor);
            return scale3(strength)(mul3(rays)(rayTint));
          };
        };
      };
    };
  };
}, "gatherGodRays");
var fsShadow = /* @__PURE__ */ __name(function(v) {
  return function(sv) {
    var z = clampF(sv.depth)(0)(1);
    var scaled = z * 255;
    var hi = floor3(scaled);
    var lo = scaled - hi;
    return vec4(hi / 255)(lo)(0)(1);
  };
}, "fsShadow");
var fsBloomExtract = /* @__PURE__ */ __name(function(params) {
  return function(sceneTex) {
    return function(smp) {
      return function(uv) {
        var thresh = 1.24 - 0.1 * params.nightFactor;
        var dy = params.texelSize.value1 * 0.5;
        var dx = params.texelSize.value0 * 0.5;
        var c3 = sampleHdrRgb(sceneTex)(smp)(uv.value0 + dx)(uv.value1 + dy);
        var c2 = sampleHdrRgb(sceneTex)(smp)(uv.value0 - dx)(uv.value1 + dy);
        var c1 = sampleHdrRgb(sceneTex)(smp)(uv.value0 + dx)(uv.value1 - dy);
        var c0 = sampleHdrRgb(sceneTex)(smp)(uv.value0 - dx)(uv.value1 - dy);
        var avg = scale3(0.25)(add3(add3(c0)(c1))(add3(c2)(c3)));
        var luma = maxF(avg.value0)(maxF(avg.value1)(avg.value2));
        var soft = clampF(luma - thresh + 0.38)(0)(2 * 0.38);
        var softContrib = soft * soft / (4 * 0.38 + 1e-4);
        var contrib = maxF(softContrib)(luma - thresh) / maxF(1e-4)(luma);
        var bloomRgb = clamp3(scale3(contrib)(avg))(vec3(0)(0)(0))(vec3(3.5)(3.5)(3.5));
        return vec4(bloomRgb.value0)(bloomRgb.value1)(bloomRgb.value2)(1);
      };
    };
  };
}, "fsBloomExtract");
var fsBloomBlur = /* @__PURE__ */ __name(function(params) {
  return function(srcTex) {
    return function(smp) {
      return function(uv) {
        var c4 = scale3(0.016216)(add3(sampleHdrRgb(srcTex)(smp)(uv.value0 + params.texelSize.value0 * 4)(uv.value1 + params.texelSize.value1 * 4))(sampleHdrRgb(srcTex)(smp)(uv.value0 - params.texelSize.value0 * 4)(uv.value1 - params.texelSize.value1 * 4)));
        var c3 = scale3(0.054054)(add3(sampleHdrRgb(srcTex)(smp)(uv.value0 + params.texelSize.value0 * 3)(uv.value1 + params.texelSize.value1 * 3))(sampleHdrRgb(srcTex)(smp)(uv.value0 - params.texelSize.value0 * 3)(uv.value1 - params.texelSize.value1 * 3)));
        var c2 = scale3(0.121622)(add3(sampleHdrRgb(srcTex)(smp)(uv.value0 + params.texelSize.value0 * 2)(uv.value1 + params.texelSize.value1 * 2))(sampleHdrRgb(srcTex)(smp)(uv.value0 - params.texelSize.value0 * 2)(uv.value1 - params.texelSize.value1 * 2)));
        var c1 = scale3(0.194595)(add3(sampleHdrRgb(srcTex)(smp)(uv.value0 + params.texelSize.value0)(uv.value1 + params.texelSize.value1))(sampleHdrRgb(srcTex)(smp)(uv.value0 - params.texelSize.value0)(uv.value1 - params.texelSize.value1)));
        var c0 = scale3(0.227027)(sampleHdrRgb(srcTex)(smp)(uv.value0)(uv.value1));
        var acc = add3(add3(add3(c0)(c1))(add3(c2)(c3)))(c4);
        return vec4(acc.value0)(acc.value1)(acc.value2)(1);
      };
    };
  };
}, "fsBloomBlur");
var focusCoc = /* @__PURE__ */ __name(function(camPos) {
  return function(heroPos) {
    return function(worldPos) {
      var pVec = sub3(worldPos)(camPos);
      var pDist = sqrt2(dot3(pVec)(pVec));
      var fVec = sub3(heroPos)(camPos);
      var fDist = sqrt2(dot3(fVec)(fVec));
      var delta = abs2(pDist - fDist);
      return clampF((delta - 6.5) / 14)(0)(1);
    };
  };
}, "focusCoc");
var evalWorldWind = /* @__PURE__ */ __name(function(t) {
  return function(postMode) {
    return function(v) {
      var $290 = v.partId === 4;
      if ($290) {
        var swZ = cos2(t * 1.7 + v.pos.value0 * 0.38 - v.pos.value1 * 0.25) * 0.055;
        var swX = sin2(t * 2 + v.pos.value0 * 0.45 + v.pos.value1 * 0.35) * 0.095 + sin2(t * 4.3 + v.pos.value2 * 0.9) * 0.025;
        return vec3(v.pos.value0 + swX)(v.pos.value1)(v.pos.value2 + swZ);
      }
      ;
      var $291 = v.partId === 3 && v.pos.value0 > 110;
      if ($291) {
        var $292 = v.pos.value1 > 11.9 && (abs2(v.normal.value1) < 0.05 && (abs2(v.normal.value2) > 0.95 && v.tint.value1 > 0.5));
        if ($292) {
          var flapZ = sin2(t * 7.2 + v.pos.value0 * 0.9 + v.pos.value1 * 0.4) * 0.24;
          var flapY = cos2(t * 5.4 + v.pos.value0 * 0.7) * 0.06;
          return vec3(v.pos.value0)(v.pos.value1 + flapY)(v.pos.value2 + flapZ);
        }
        ;
        var $293 = v.pos.value0 > 114.3 && (v.pos.value0 < 120.7 && (v.pos.value1 > 2.25 && (v.pos.value1 < 4.72 && v.pos.value2 > 2.42)));
        if ($293) {
          var hang = clampF((4.72 - v.pos.value1) / 2.45)(0)(1);
          var wave = hang * hang * 0.13 * sin2(t * 3.8 + v.pos.value0 * 1.4 - v.pos.value1 * 2.2);
          return vec3(v.pos.value0)(v.pos.value1)(v.pos.value2 + wave);
        }
        ;
        var $294 = v.pos.value0 > 116.7 && (v.pos.value0 < 118.3 && (v.pos.value1 > 10.9 && (v.pos.value1 < 12.35 && (v.pos.value2 > -1.3 && v.pos.value2 < 0.2))));
        if ($294) {
          var dy = v.pos.value1 - 12.35;
          var dx = v.pos.value0 - 117.5;
          var bellFreq = (function() {
            var $295 = postMode > 1.5;
            if ($295) {
              return 6.8;
            }
            ;
            return 2.2;
          })();
          var bellAmp = (function() {
            var $296 = postMode > 1.5;
            if ($296) {
              return 0.38;
            }
            ;
            return 0.065;
          })();
          var ang = sin2(t * bellFreq) * bellAmp;
          var ca = cos2(ang);
          var sa = sin2(ang);
          return vec3(117.5 + dx * ca - dy * sa)(12.35 + dx * sa + dy * ca)(v.pos.value2);
        }
        ;
        return v.pos;
      }
      ;
      return v.pos;
    };
  };
}, "evalWorldWind");
var vsWorld = /* @__PURE__ */ __name(function(params) {
  return function(v) {
    var wPos = evalWorldWind(params.time)(params.postMode)(v);
    var clipPos = mulMat4Vec4(params.viewProj)(vec4(wPos.value0)(wPos.value1)(wPos.value2)(1));
    return {
      clipPos,
      worldPos: wPos,
      normal: normalize3(v.normal),
      uv: v.uv,
      tint: v.tint,
      partId: v.partId
    };
  };
}, "vsWorld");
var vsWorldShadow = /* @__PURE__ */ __name(function(params) {
  return function(v) {
    var wPos = evalWorldWind(params.time)(params.postMode)(v);
    var clipPos = mulMat4Vec4(params.lightViewProj)(vec4(wPos.value0)(wPos.value1)(wPos.value2)(1));
    return {
      clipPos,
      depth: clipPos.value2 / maxF(1e-4)(clipPos.value3)
    };
  };
}, "vsWorldShadow");
var dofTap = /* @__PURE__ */ __name(function(sceneTex) {
  return function(smp) {
    return function(u) {
      return function(v) {
        return function(ox) {
          return function(oy) {
            var s = sample2D(sceneTex)(smp)(vec2(clampF(u + ox)(1e-3)(0.999))(clampF(v + oy)(1e-3)(0.999)));
            var w = smoothstep(0)(0.22)(s.value3 + 0.06);
            var col = vec3(s.value0)(s.value1)(s.value2);
            return {
              rgb: scale3(w)(col),
              w
            };
          };
        };
      };
    };
  };
}, "dofTap");
var gatherDioramaDof = /* @__PURE__ */ __name(function(sceneTex) {
  return function(smp) {
    return function(uv) {
      return function(texelSize) {
        return function(dofStrength) {
          return function(centerS) {
            var edgeTilt = smoothstep(0.37)(0.5)(abs2(uv.value1 - 0.5)) * 0.22;
            var cRgb = vec3(centerS.value0)(centerS.value1)(centerS.value2);
            var coc = clampF(maxF(centerS.value3)(edgeTilt) * dofStrength)(0)(1);
            var $377 = coc < 0.025;
            if ($377) {
              return cRgb;
            }
            ;
            var radY = texelSize.value1 * coc * 3.8;
            var t2 = dofTap(sceneTex)(smp)(uv.value0)(uv.value1)(0)(radY);
            var t3 = dofTap(sceneTex)(smp)(uv.value0)(uv.value1)(0)(-radY);
            var radX = texelSize.value0 * coc * 3.8;
            var t0 = dofTap(sceneTex)(smp)(uv.value0)(uv.value1)(radX)(0);
            var t1 = dofTap(sceneTex)(smp)(uv.value0)(uv.value1)(-radX)(0);
            var dY = radY * 0.7071;
            var dX = radX * 0.7071;
            var t4 = dofTap(sceneTex)(smp)(uv.value0)(uv.value1)(dX)(dY);
            var t5 = dofTap(sceneTex)(smp)(uv.value0)(uv.value1)(-dX)(dY);
            var t6 = dofTap(sceneTex)(smp)(uv.value0)(uv.value1)(dX)(-dY);
            var t7 = dofTap(sceneTex)(smp)(uv.value0)(uv.value1)(-dX)(-dY);
            var sumRgb = add3(add3(add3(t0.rgb)(t1.rgb))(add3(t2.rgb)(t3.rgb)))(add3(add3(t4.rgb)(t5.rgb))(add3(t6.rgb)(t7.rgb)));
            var sumW = t0.w + t1.w + t2.w + t3.w + t4.w + t5.w + t6.w + t7.w;
            var blurCol = scale3(1 / (1 + sumW))(add3(cRgb)(sumRgb));
            return mix3(cRgb)(blurCol)(smoothstep(0.025)(0.35)(coc));
          };
        };
      };
    };
  };
}, "gatherDioramaDof");
var deformActorVertex = /* @__PURE__ */ __name(function(params) {
  return function(a) {
    return function(v) {
      var spinYaw = (function() {
        var $396 = a.animMode === 3;
        if ($396) {
          return a.yaw + a.animPhase;
        }
        ;
        return a.yaw;
      })();
      var syaw = sin2(spinYaw);
      var localAnim = (function() {
        if (a.animMode === 1) {
          var runBlend = (function() {
            var $422 = a.state < 1.5;
            if ($422) {
              return clampF(a.state)(0)(1);
            }
            ;
            return 0;
          })();
          var swing = sin2(a.animPhase) * 0.92 * runBlend;
          var isWin = a.state >= 3.5;
          var isAir = a.state >= 1.5 && a.state < 3.5;
          var idleBreath = sin2(params.time * 3.2) * 0.015 * (1 - runBlend);
          var bob = abs2(sin2(a.animPhase)) * 0.075 * runBlend;
          if (v.partId === 2) {
            var ang = (function() {
              if (isWin) {
                return 2.45 + 0.18 * sin2(params.time * 8);
              }
              ;
              if (isAir) {
                return -0.88;
              }
              ;
              return -swing * 1.05;
            })();
            var n = rotNormZ(v.normal.value0)(v.normal.value1)(ang);
            var p = rotZ(v.pos.value0)(v.pos.value1)(0)(0.94)(ang);
            return {
              x: p.x,
              y: p.y + bob + idleBreath,
              z: v.pos.value2,
              nx: n.x,
              ny: n.y,
              nz: v.normal.value2
            };
          }
          ;
          if (v.partId === 3) {
            var ang = (function() {
              if (isWin) {
                return 2.45 - 0.18 * sin2(params.time * 8);
              }
              ;
              if (isAir) {
                return 2.48;
              }
              ;
              return swing * 1.05;
            })();
            var n = rotNormZ(v.normal.value0)(v.normal.value1)(ang);
            var p = rotZ(v.pos.value0)(v.pos.value1)(0)(0.94)(ang);
            return {
              x: p.x,
              y: p.y + bob + idleBreath,
              z: v.pos.value2,
              nx: n.x,
              ny: n.y,
              nz: v.normal.value2
            };
          }
          ;
          if (v.partId === 4) {
            var ang = (function() {
              if (isAir) {
                return 0.72;
              }
              ;
              if (isWin) {
                return 0.08;
              }
              ;
              return swing;
            })();
            var n = rotNormZ(v.normal.value0)(v.normal.value1)(ang);
            var p = rotZ(v.pos.value0)(v.pos.value1)(0)(0.44)(ang);
            return {
              x: p.x,
              y: p.y + bob * 0.5,
              z: v.pos.value2,
              nx: n.x,
              ny: n.y,
              nz: v.normal.value2
            };
          }
          ;
          if (v.partId === 5) {
            var ang = (function() {
              if (isAir) {
                return -0.62;
              }
              ;
              if (isWin) {
                return -0.08;
              }
              ;
              return -swing;
            })();
            var n = rotNormZ(v.normal.value0)(v.normal.value1)(ang);
            var p = rotZ(v.pos.value0)(v.pos.value1)(0)(0.44)(ang);
            return {
              x: p.x,
              y: p.y + bob * 0.5,
              z: v.pos.value2,
              nx: n.x,
              ny: n.y,
              nz: v.normal.value2
            };
          }
          ;
          var lean = (function() {
            if (isAir) {
              return -0.06;
            }
            ;
            return -0.14 * runBlend;
          })();
          var n = rotNormZ(v.normal.value0)(v.normal.value1)(lean);
          var p = rotZ(v.pos.value0)(v.pos.value1)(0)(0.65)(lean);
          return {
            x: p.x,
            y: p.y + bob + idleBreath,
            z: v.pos.value2,
            nx: n.x,
            ny: n.y,
            nz: v.normal.value2
          };
        }
        ;
        if (a.animMode === 2) {
          var squish = clampF(a.state)(0)(1);
          var waddle = sin2(a.animPhase) * (1 - squish);
          var sqY = 1 - 0.76 * squish;
          var sqXZ = 1 + 0.36 * squish;
          if (v.partId === 4) {
            return {
              x: (v.pos.value0 + waddle * 0.14) * sqXZ,
              y: (v.pos.value1 + maxF(0)(waddle) * 0.07) * sqY,
              z: v.pos.value2 * sqXZ,
              nx: v.normal.value0,
              ny: v.normal.value1,
              nz: v.normal.value2
            };
          }
          ;
          if (v.partId === 5) {
            return {
              x: (v.pos.value0 - waddle * 0.14) * sqXZ,
              y: (v.pos.value1 + maxF(0)(-waddle) * 0.07) * sqY,
              z: v.pos.value2 * sqXZ,
              nx: v.normal.value0,
              ny: v.normal.value1,
              nz: v.normal.value2
            };
          }
          ;
          var tilt = waddle * 0.15;
          var st = sin2(tilt);
          var dy = v.pos.value1 - 0.45;
          var ct = cos2(tilt);
          var ry = 0.45 + dy * ct - v.pos.value2 * st + abs2(waddle) * 0.05;
          var rz = dy * st + v.pos.value2 * ct;
          return {
            x: v.pos.value0 * sqXZ,
            y: ry * sqY,
            z: rz * sqXZ,
            nx: v.normal.value0,
            ny: v.normal.value1 * ct - v.normal.value2 * st,
            nz: v.normal.value1 * st + v.normal.value2 * ct
          };
        }
        ;
        if (a.animMode === 3) {
          var bob = sin2(a.animPhase * 0.55) * 0.08;
          return {
            x: v.pos.value0,
            y: v.pos.value1 + bob,
            z: v.pos.value2,
            nx: v.normal.value0,
            ny: v.normal.value1,
            nz: v.normal.value2
          };
        }
        ;
        if (a.animMode === 4) {
          var wave = sin2(params.time * 5.6 + v.pos.value0 * 3.8) * 0.12 * maxF(0)(-v.pos.value0);
          return {
            x: v.pos.value0,
            y: v.pos.value1,
            z: v.pos.value2 + wave,
            nx: v.normal.value0,
            ny: v.normal.value1,
            nz: v.normal.value2
          };
        }
        ;
        return {
          x: v.pos.value0,
          y: v.pos.value1,
          z: v.pos.value2,
          nx: v.normal.value0,
          ny: v.normal.value1,
          nz: v.normal.value2
        };
      })();
      var px = localAnim.x * a.scale.value0;
      var py = localAnim.y * a.scale.value1;
      var wy = a.pos.value1 + py;
      var pz = localAnim.z * a.scale.value2;
      var cy = cos2(spinYaw);
      var rn = normalize3(vec3(localAnim.nx / maxF(0.15)(a.scale.value0) * cy + localAnim.nz / maxF(0.15)(a.scale.value2) * syaw)(localAnim.ny / maxF(0.15)(a.scale.value1))(-(localAnim.nx / maxF(0.15)(a.scale.value0)) * syaw + localAnim.nz / maxF(0.15)(a.scale.value2) * cy));
      var wx = a.pos.value0 + px * cy + pz * syaw;
      var wz = a.pos.value2 - px * syaw + pz * cy;
      return {
        worldPos: vec3(wx)(wy)(wz),
        worldNorm: rn
      };
    };
  };
}, "deformActorVertex");
var vsActor = /* @__PURE__ */ __name(function(params) {
  return function(actors) {
    return function(iid) {
      return function(v) {
        var a = index(actors)(iid);
        var combTint = mul3(v.tint)(a.tint);
        var def = deformActorVertex(params)(a)(v);
        var clipPos = mulMat4Vec4(params.viewProj)(vec4(def.worldPos.value0)(def.worldPos.value1)(def.worldPos.value2)(1));
        var glow = (function() {
          var $458 = a.kind === 1;
          if ($458) {
            return 0.22 + 0.14 * sin2(params.time * 4.2 + def.worldPos.value0 * 0.8);
          }
          ;
          var $459 = a.kind === 2;
          if ($459) {
            return 0.25;
          }
          ;
          return 0;
        })();
        return {
          clipPos,
          worldPos: def.worldPos,
          normal: def.worldNorm,
          uv: v.uv,
          tint: combTint,
          partId: v.partId,
          glow
        };
      };
    };
  };
}, "vsActor");
var vsActorShadow = /* @__PURE__ */ __name(function(params) {
  return function(actors) {
    return function(iid) {
      return function(v) {
        var a = index(actors)(iid);
        var def = deformActorVertex(params)(a)(v);
        var clipPos = mulMat4Vec4(params.lightViewProj)(vec4(def.worldPos.value0)(def.worldPos.value1)(def.worldPos.value2)(1));
        return {
          clipPos,
          depth: clipPos.value2 / maxF(1e-4)(clipPos.value3)
        };
      };
    };
  };
}, "vsActorShadow");
var computeSoftShadow = /* @__PURE__ */ __name(function(lightVP) {
  return function(shadowTex) {
    return function(smp) {
      return function(worldPos) {
        return function(n) {
          return function(sunDir) {
            var stepUV = 1.35 / 1024;
            var ndotl = maxF(0)(dot3(n)(sunDir));
            var lp = mulMat4Vec4(lightVP)(vec4(worldPos.value0 + n.value0 * 0.06)(worldPos.value1 + n.value1 * 0.06)(worldPos.value2 + n.value2 * 0.06)(1));
            var invW = 1 / maxF(1e-4)(lp.value3);
            var su = lp.value0 * invW * 0.5 + 0.5;
            var sv = 0.5 - lp.value1 * invW * 0.5;
            var sz = lp.value2 * invW;
            var bias = 24e-4 + 38e-4 * (1 - ndotl);
            var cmp = sz - bias;
            var $526 = su > 0.01 && (su < 0.99 && (sv > 0.01 && (sv < 0.99 && (sz > 0 && sz < 0.998))));
            if ($526) {
              var s4 = shadowTap(shadowTex)(smp)(su + stepUV)(sv + stepUV)(cmp);
              var s3 = shadowTap(shadowTex)(smp)(su - stepUV)(sv + stepUV)(cmp);
              var s2 = shadowTap(shadowTex)(smp)(su + stepUV)(sv - stepUV)(cmp);
              var s1 = shadowTap(shadowTex)(smp)(su - stepUV)(sv - stepUV)(cmp);
              var s0 = shadowTap(shadowTex)(smp)(su)(sv)(cmp);
              return s0 * 0.32 + (s1 + s2 + s3 + s4) * 0.17;
            }
            ;
            return 1;
          };
        };
      };
    };
  };
}, "computeSoftShadow");
var computeCastleLights = /* @__PURE__ */ __name(function(lt) {
  return function(t) {
    return function(postMode) {
      return function(worldPos) {
        return function(normal) {
          var roseCol = vec3(1.15)(0.38)(0.88);
          var kVic = (function() {
            var $527 = postMode > 1.5;
            if ($527) {
              return 1.18;
            }
            ;
            return 1;
          })();
          var kL = lt.lanternGlow * kVic;
          var l5 = pointLight(worldPos)(normal)(vec3(117.5)(7.8)(2.15))(roseCol)(4.8)(0.46 * kL);
          var f2 = (0.92 + 0.08 * sin2(t * 5.8 + 2.3)) * kL;
          var f1 = (0.92 + 0.08 * sin2(t * 6.4 + 0.5)) * kL;
          var amber = vec3(1.42)(0.62)(0.14);
          var l1 = pointLight(worldPos)(normal)(vec3(115.68)(3)(2.68))(amber)(4.2)(0.68 * f1);
          var l2 = pointLight(worldPos)(normal)(vec3(119.32)(3)(2.68))(amber)(4.2)(0.68 * f2);
          var l3 = pointLight(worldPos)(normal)(vec3(114.35)(1.42)(3.35))(amber)(3.8)(0.58 * f2);
          var l4 = pointLight(worldPos)(normal)(vec3(120.65)(1.42)(3.35))(amber)(3.8)(0.58 * f1);
          return add3(add3(l1)(l2))(add3(add3(l3)(l4))(l5));
        };
      };
    };
  };
}, "computeCastleLights");
var computeLocalLights = /* @__PURE__ */ __name(function(lt) {
  return function(t) {
    return function(postMode) {
      return function(heroPos) {
        return function(worldPos) {
          return function(normal) {
            var lampPos = (function() {
              var $532 = worldPos.value0 < 18;
              if ($532) {
                return vec3(1.44)(1.98)(-2.05);
              }
              ;
              var $533 = worldPos.value0 < 38;
              if ($533) {
                return vec3(35.64)(1.98)(-2.05);
              }
              ;
              var $534 = worldPos.value0 < 52;
              if ($534) {
                return vec3(40.94)(1.98)(-2.05);
              }
              ;
              var $535 = worldPos.value0 < 68.5;
              if ($535) {
                return vec3(63.24)(3.48)(-2.05);
              }
              ;
              var $536 = worldPos.value0 < 79;
              if ($536) {
                return vec3(73.64)(3.48)(-2.05);
              }
              ;
              var $537 = worldPos.value0 < 96;
              if ($537) {
                return vec3(84.24)(1.98)(-2.05);
              }
              ;
              return vec3(108.04)(1.98)(-2.05);
            })();
            var heroLightPos = add3(heroPos)(vec3(0)(1.05)(0.55));
            var heroBounce = pointLight(worldPos)(normal)(heroLightPos)(vec3(1.05)(0.88)(0.68))(4.2)(0.26 * lt.nightFactor);
            var flicker = (0.93 + 0.07 * sin2(t * 5.9 + worldPos.value0 * 0.4)) * lt.lanternGlow;
            var castleGlow = (function() {
              var $538 = worldPos.value0 > 109;
              if ($538) {
                return computeCastleLights(lt)(t)(postMode)(worldPos)(normal);
              }
              ;
              return vec3(0)(0)(0);
            })();
            var amber = vec3(1.42)(0.66)(0.16);
            var trailLight = pointLight(worldPos)(normal)(lampPos)(amber)(5.6)(0.78 * flicker);
            return add3(add3(trailLight)(heroBounce))(castleGlow);
          };
        };
      };
    };
  };
}, "computeLocalLights");
var cloudPuff = /* @__PURE__ */ __name(function(x) {
  return function(y) {
    return function(cx) {
      return function(cy) {
        return function(rx) {
          return function(ry) {
            var dy = (y - cy) / ry;
            var dx = (x - cx) / rx;
            var d = sqrt2(dx * dx + dy * dy);
            return 1 - smoothstep(0.72)(1)(d);
          };
        };
      };
    };
  };
}, "cloudPuff");
var blendSkinnedVertex = /* @__PURE__ */ __name(function(b0) {
  return function(b1) {
    return function(b2) {
      return function(b3) {
        return function(wVec) {
          return function(pos) {
            return function(normal) {
              var p4 = vec4(pos.value0)(pos.value1)(pos.value2)(1);
              var sp0 = mulMat4Vec4(b0.mat)(p4);
              var sp1 = mulMat4Vec4(b1.mat)(p4);
              var sp2 = mulMat4Vec4(b2.mat)(p4);
              var sp3 = mulMat4Vec4(b3.mat)(p4);
              var wx = sp0.value0 * wVec.value0 + sp1.value0 * wVec.value1 + sp2.value0 * wVec.value2 + sp3.value0 * wVec.value3;
              var wy = sp0.value1 * wVec.value0 + sp1.value1 * wVec.value1 + sp2.value1 * wVec.value2 + sp3.value1 * wVec.value3;
              var wz = sp0.value2 * wVec.value0 + sp1.value2 * wVec.value1 + sp2.value2 * wVec.value2 + sp3.value2 * wVec.value3;
              var n4 = vec4(normal.value0)(normal.value1)(normal.value2)(0);
              var sn0 = mulMat4Vec4(b0.mat)(n4);
              var sn1 = mulMat4Vec4(b1.mat)(n4);
              var sn2 = mulMat4Vec4(b2.mat)(n4);
              var sn3 = mulMat4Vec4(b3.mat)(n4);
              var wnx = sn0.value0 * wVec.value0 + sn1.value0 * wVec.value1 + sn2.value0 * wVec.value2 + sn3.value0 * wVec.value3;
              var wny = sn0.value1 * wVec.value0 + sn1.value1 * wVec.value1 + sn2.value1 * wVec.value2 + sn3.value1 * wVec.value3;
              var wnz = sn0.value2 * wVec.value0 + sn1.value2 * wVec.value1 + sn2.value2 * wVec.value2 + sn3.value2 * wVec.value3;
              return {
                worldPos: vec3(wx)(wy)(wz),
                worldNorm: normalize3(vec3(wnx)(wny)(wnz))
              };
            };
          };
        };
      };
    };
  };
}, "blendSkinnedVertex");
var vsHero = /* @__PURE__ */ __name(function(params) {
  return function(bones) {
    return function(iid) {
      return function(v) {
        var mask = fromInt(255);
        var j3 = toInt(andU(shrU(v.joints)(fromInt(24)))(mask));
        var j2 = toInt(andU(shrU(v.joints)(fromInt(16)))(mask));
        var j1 = toInt(andU(shrU(v.joints)(fromInt(8)))(mask));
        var j0 = toInt(andU(v.joints)(mask));
        var base = iid * 14 | 0;
        var b3 = index(bones)(base + j3 | 0);
        var b2 = index(bones)(base + j2 | 0);
        var b1 = index(bones)(base + j1 | 0);
        var b0 = index(bones)(base + j0 | 0);
        var sk = blendSkinnedVertex(b0)(b1)(b2)(b3)(unpack4x8unorm(v.weights))(v.pos)(v.normal);
        var clipPos = mulMat4Vec4(params.viewProj)(vec4(sk.worldPos.value0)(sk.worldPos.value1)(sk.worldPos.value2)(1));
        return {
          clipPos,
          worldPos: sk.worldPos,
          normal: sk.worldNorm,
          uv: v.uv,
          matId: v.matId
        };
      };
    };
  };
}, "vsHero");
var vsHeroShadow = /* @__PURE__ */ __name(function(params) {
  return function(bones) {
    return function(iid) {
      return function(v) {
        var mask = fromInt(255);
        var j3 = toInt(andU(shrU(v.joints)(fromInt(24)))(mask));
        var j2 = toInt(andU(shrU(v.joints)(fromInt(16)))(mask));
        var j1 = toInt(andU(shrU(v.joints)(fromInt(8)))(mask));
        var j0 = toInt(andU(v.joints)(mask));
        var base = iid * 14 | 0;
        var b3 = index(bones)(base + j3 | 0);
        var b2 = index(bones)(base + j2 | 0);
        var b1 = index(bones)(base + j1 | 0);
        var b0 = index(bones)(base + j0 | 0);
        var sk = blendSkinnedVertex(b0)(b1)(b2)(b3)(unpack4x8unorm(v.weights))(v.pos)(v.normal);
        var clipPos = mulMat4Vec4(params.lightViewProj)(vec4(sk.worldPos.value0)(sk.worldPos.value1)(sk.worldPos.value2)(1));
        return {
          clipPos,
          depth: clipPos.value2 / maxF(1e-4)(clipPos.value3)
        };
      };
    };
  };
}, "vsHeroShadow");
var acesTonemap = /* @__PURE__ */ __name(function(col) {
  var tm = /* @__PURE__ */ __name(function(v) {
    return clampF(v * (2.51 * v + 0.03) / (v * (2.43 * v + 0.59) + 0.14))(0)(1);
  }, "tm");
  return vec3(tm(col.value0))(tm(col.value1))(tm(col.value2));
}, "acesTonemap");
var finishColor = /* @__PURE__ */ __name(function(postMode) {
  return function(linearRgb) {
    return function(coc) {
      var $749 = postMode > 0.5;
      if ($749) {
        return vec4(linearRgb.value0)(linearRgb.value1)(linearRgb.value2)(coc);
      }
      ;
      var mapped = acesTonemap(linearRgb);
      var outRgb = pow32(clamp3(mapped)(vec3(0)(0)(0))(vec3(1)(1)(1)))(vec3(1 / 2.2)(1 / 2.2)(1 / 2.2));
      return vec4(outRgb.value0)(outRgb.value1)(outRgb.value2)(1);
    };
  };
}, "finishColor");
var fsActor = /* @__PURE__ */ __name(function(params) {
  return function(atlasTex) {
    return function(shadowTex) {
      return function(smp) {
        return function(v) {
          var viewDir = normalize3(sub3(params.cameraPos)(v.worldPos));
          var tintLin = pow32(clamp3(v.tint)(vec3(0)(0)(0))(vec3(1.5)(1.5)(1.5)))(vec3(2.2)(2.2)(2.2));
          var n = normalize3(v.normal);
          var lt = themeLight(params.theme);
          var ndotl = dot3(n)(lt.sunDir);
          var wrapDiff = clampF((ndotl + 0.28) / 1.28)(0)(1);
          var rawShadow = computeSoftShadow(params.lightViewProj)(shadowTex)(smp)(v.worldPos)(n)(lt.sunDir);
          var shadowVis = 0.28 + 0.72 * rawShadow;
          var localLight = scale3(0.65)(mul3(tintLin)(computeLocalLights(lt)(params.time)(params.postMode)(params.heroPos)(v.worldPos)(n)));
          var hemi = clampF(n.value1 * 0.5 + 0.5)(0)(1);
          var halfDir = normalize3(add3(lt.sunDir)(viewDir));
          var fres = pow3(1 - maxF(0)(dot3(n)(viewDir)))(2.8);
          var rim = fres * (0.4 + 0.6 * maxF(0)(ndotl + 0.4));
          var amb = mix3(lt.ambientGround)(lt.ambientSky)(hemi);
          var shaded = (function() {
            if (v.partId === 6) {
              var texS = sample2D(atlasTex)(smp)(v.uv);
              var texLin = pow32(vec3(texS.value0)(texS.value1)(texS.value2))(vec3(2.15)(2.15)(2.15));
              var spec = pow3(maxF(0)(dot3(n)(halfDir)))(36) * 0.38 * shadowVis;
              var base = mul3(texLin)(v.tint);
              var warmPulse = scale3(v.glow * (0.65 + 1.15 * lt.nightFactor))(mul3(base)(vec3(1.15)(0.9)(0.35)));
              var lit = add3(mul3(base)(add3(scale3(1.05)(amb))(scale3(wrapDiff * shadowVis)(lt.sunCol))))(add3(scale3(spec + rim * 0.18)(lt.sunCol))(warmPulse));
              return lit;
            }
            ;
            if (v.partId === 7) {
              var spec2 = pow3(maxF(0)(dot3(n)(halfDir)))(160) * 2.2;
              var spec1 = pow3(maxF(0)(dot3(n)(halfDir)))(34) * 1.45;
              var refl = reflect3(scale3(-1)(viewDir))(n);
              var reflY = clampF(refl.value1 * 0.5 + 0.5)(0)(1);
              var envCol = mix3(vec3(0.62)(0.34)(0.02))(vec3(1.25)(1.08)(0.55))(reflY);
              var base = mul3(tintLin)(vec3(0.94)(0.72)(0.18));
              var lit = add3(mul3(base)(add3(scale3(0.55)(amb))(scale3(wrapDiff * shadowVis * 1.12)(lt.sunCol))))(add3(scale3(spec1 * 0.65 + spec2 * 0.58)(vec3(1.38)(1.16)(0.52)))(scale3(0.18 + fres * 0.42)(envCol)));
              return lit;
            }
            ;
            var specSoft = pow3(maxF(0)(dot3(n)(halfDir)))(24) * 0.32 * shadowVis;
            var specGloss = pow3(maxF(0)(dot3(n)(halfDir)))(96) * 0.42 * rawShadow;
            var lit = add3(mul3(tintLin)(add3(scale3(1.08)(amb))(scale3(wrapDiff * shadowVis)(lt.sunCol))))(add3(scale3(specSoft + specGloss)(lt.sunCol))(scale3(rim * 0.36)(add3(scale3(0.45)(lt.sunCol))(vec3(0.55)(0.55)(0.55)))));
            return lit;
          })();
          var litActor = add3(shaded)(localLight);
          return finishColor(params.postMode)(litActor)(focusCoc(params.cameraPos)(params.heroPos)(v.worldPos));
        };
      };
    };
  };
}, "fsActor");
var fsGrass = /* @__PURE__ */ __name(function(params) {
  return function(shadowTex) {
    return function(smp) {
      return function(v) {
        var viewDir = normalize3(sub3(params.cameraPos)(v.worldPos));
        var tipGreen = vec3(0.18)(0.58)(0.08);
        var tipClover = vec3(0.92)(0.84)(0.2);
        var tipCol = (function() {
          var $798 = v.kind > 0.88;
          if ($798) {
            return mix3(tipGreen)(tipClover)(smoothstep(0.58)(1)(v.bend));
          }
          ;
          return tipGreen;
        })();
        var rootCol = vec3(0.025)(0.16)(0.035);
        var n = normalize3(v.normal);
        var lt = themeLight(params.theme);
        var ndotl = clampF((dot3(n)(lt.sunDir) + 0.38) / 1.38)(0)(1);
        var rawShadow = computeSoftShadow(params.lightViewProj)(shadowTex)(smp)(v.worldPos)(n)(lt.sunDir);
        var shadowVis = 0.3 + 0.7 * rawShadow;
        var baseCol = mix3(rootCol)(tipCol)(smoothstep(0)(0.95)(v.bend));
        var localLight = scale3(0.6)(mul3(baseCol)(computeLocalLights(lt)(params.time)(params.postMode)(params.heroPos)(v.worldPos)(n)));
        var backLit = pow3(maxF(0)(dot3(scale3(-1)(viewDir))(lt.sunDir)))(3) * v.bend * 0.42 * rawShadow;
        var sss = scale3(backLit)(mul3(vec3(0.58)(0.92)(0.22))(lt.sunCol));
        var amb = mix3(lt.ambientGround)(lt.ambientSky)(0.35 + 0.55 * v.bend);
        var lit = add3(mul3(baseCol)(add3(scale3(0.85 + 0.35 * v.bend)(amb))(scale3(ndotl * shadowVis)(lt.sunCol))))(add3(sss)(localLight));
        return finishColor(params.postMode)(lit)(focusCoc(params.cameraPos)(params.heroPos)(v.worldPos));
      };
    };
  };
}, "fsGrass");
var fsHero = /* @__PURE__ */ __name(function(params) {
  return function(heroTex) {
    return function(shadowTex) {
      return function(smp) {
        return function(v) {
          var viewDir = normalize3(sub3(params.cameraPos)(v.worldPos));
          var texS = sample2D(heroTex)(smp)(v.uv);
          var n = normalize3(v.normal);
          var ndotv = maxF(0)(dot3(n)(viewDir));
          var lt = themeLight(params.theme);
          var ndotl = dot3(n)(lt.sunDir);
          var rawShadow = computeSoftShadow(params.lightViewProj)(shadowTex)(smp)(v.worldPos)(n)(lt.sunDir);
          var shadowVis = 0.42 + 0.58 * rawShadow;
          var hemi = clampF(n.value1 * 0.5 + 0.5)(0)(1);
          var halfDir = normalize3(add3(lt.sunDir)(viewDir));
          var ndoth = maxF(0)(dot3(n)(halfDir));
          var fres = pow3(1 - ndotv)(2.9);
          var rim = fres * (0.45 + 0.55 * maxF(0)(ndotl + 0.35));
          var amb = scale3(1.25)(mix3(lt.ambientGround)(lt.ambientSky)(hemi));
          var alb = pow32(vec3(texS.value0)(texS.value1)(texS.value2))(vec3(2.15)(2.15)(2.15));
          var localLight = scale3(0.55)(mul3(alb)(computeLocalLights(lt)(params.time)(params.postMode)(params.heroPos)(v.worldPos)(n)));
          var shaded = (function() {
            if (v.matId === 0) {
              var wrapSkin = clampF((ndotl + 0.42) / 1.42)(0)(1);
              var sssCol = mul3(alb)(vec3(1.22)(0.72)(0.52));
              var sssBand = clampF(1 - abs2(ndotl) * 1.4)(0)(1) * 0.14;
              var spec = pow3(ndoth)(24) * 0.14 * shadowVis;
              var lit = add3(mul3(alb)(add3(scale3(1.15)(amb))(scale3(wrapSkin * shadowVis)(lt.sunCol))))(add3(scale3(sssBand)(sssCol))(scale3(spec + rim * 0.24)(lt.sunCol)));
              return lit;
            }
            ;
            if (v.matId === 1) {
              var wrapEye = clampF((ndotl + 0.48) / 1.48)(0)(1);
              var catchlight = pow3(ndoth)(140) * 1.55 + pow3(ndoth)(28) * 0.28;
              var lit = add3(mul3(alb)(add3(scale3(1.28)(amb))(scale3(wrapEye * shadowVis)(lt.sunCol))))(scale3(catchlight)(vec3(1.05)(1.05)(1.08)));
              return lit;
            }
            ;
            if (v.matId === 2) {
              var wrapCloth = clampF((ndotl + 0.32) / 1.32)(0)(1);
              var spec = pow3(ndoth)(18) * 0.12 * shadowVis;
              var sheen = pow3(1 - ndotv)(2.2) * 0.22 * (0.4 + 0.6 * wrapCloth);
              var lit = add3(mul3(alb)(add3(scale3(1.12)(amb))(scale3(wrapCloth * shadowVis)(lt.sunCol))))(add3(scale3(sheen)(add3(scale3(0.55)(alb))(vec3(0.45)(0.35)(0.35))))(scale3(spec + rim * 0.22)(lt.sunCol)));
              return lit;
            }
            ;
            if (v.matId === 3) {
              var wrapDenim = clampF((ndotl + 0.28) / 1.28)(0)(1);
              var fuzz = pow3(1 - ndotv)(2.5) * 0.28;
              var lit = add3(mul3(alb)(add3(scale3(1.1)(amb))(scale3(wrapDenim * shadowVis)(lt.sunCol))))(scale3(fuzz)(mix3(alb)(vec3(0.55)(0.72)(0.96))(0.45)));
              return lit;
            }
            ;
            if (v.matId === 4) {
              var wrapMet = clampF((ndotl + 0.25) / 1.25)(0)(1);
              var spec2 = pow3(ndoth)(150) * 1.35;
              var spec1 = pow3(ndoth)(48) * 1.15;
              var lit = add3(mul3(alb)(add3(scale3(0.9)(amb))(scale3(wrapMet * shadowVis)(lt.sunCol))))(scale3(spec1 * 0.6 + spec2 * 0.5)(vec3(1.28)(1.02)(0.44)));
              return lit;
            }
            ;
            if (v.matId === 5) {
              var wrapGlove = clampF((ndotl + 0.4) / 1.4)(0)(1);
              var spec = pow3(ndoth)(28) * 0.22 * shadowVis;
              var lit = add3(mul3(alb)(add3(scale3(1.22)(amb))(scale3(wrapGlove * shadowVis)(lt.sunCol))))(scale3(spec + rim * 0.28)(vec3(1)(1)(1.04)));
              return lit;
            }
            ;
            var wrapL = clampF((ndotl + 0.3) / 1.3)(0)(1);
            var specSoft = pow3(ndoth)(32) * 0.34 * shadowVis;
            var specSharp = pow3(ndoth)(96) * 0.26 * rawShadow;
            var lit = add3(mul3(alb)(add3(scale3(1.12)(amb))(scale3(wrapL * shadowVis)(lt.sunCol))))(scale3(specSoft + specSharp + rim * 0.24)(lt.sunCol));
            return lit;
          })();
          var litHero = scale3(1.18)(add3(shaded)(localLight));
          return finishColor(params.postMode)(litHero)(focusCoc(params.cameraPos)(params.heroPos)(v.worldPos));
        };
      };
    };
  };
}, "fsHero");
var fsSparkle = /* @__PURE__ */ __name(function(params) {
  return function(v) {
    var n = normalize3(v.normal);
    var lt = themeLight(params.theme);
    var ndotl = maxF(0)(dot3(n)(lt.sunDir));
    var glowBoost = v.glow * (1.15 + 0.95 * lt.lanternGlow);
    var lit = add3(scale3(0.55 + 0.55 * ndotl)(v.color))(scale3(glowBoost)(v.color));
    return finishColor(params.postMode)(lit)(focusCoc(params.cameraPos)(params.heroPos)(v.worldPos));
  };
}, "fsSparkle");
var fsWorld = /* @__PURE__ */ __name(function(params) {
  return function(atlasTex) {
    return function(shadowTex) {
      return function(smp) {
        return function(v) {
          var viewDir = normalize3(sub3(params.cameraPos)(v.worldPos));
          var tintLin = pow32(clamp3(v.tint)(vec3(0)(0)(0))(vec3(1.5)(1.5)(1.5)))(vec3(2.2)(2.2)(2.2));
          var texS = sample2D(atlasTex)(smp)(v.uv);
          var texLin = pow32(vec3(texS.value0)(texS.value1)(texS.value2))(vec3(2.15)(2.15)(2.15));
          var n = normalize3(v.normal);
          var ndotv = maxF(0)(dot3(n)(viewDir));
          var lt = themeLight(params.theme);
          var ndotl = dot3(n)(lt.sunDir);
          var wrapDiff = clampF((ndotl + 0.18) / 1.18)(0)(1);
          var rawShadow = computeSoftShadow(params.lightViewProj)(shadowTex)(smp)(v.worldPos)(n)(lt.sunDir);
          var shadowVis = 0.22 + 0.78 * rawShadow;
          var localLight = (function() {
            var $850 = v.partId === 6 || v.partId === 7;
            if ($850) {
              return vec3(0)(0)(0);
            }
            ;
            return scale3(0.72)(mul3(mix3(texLin)(tintLin)(0.45))(computeLocalLights(lt)(params.time)(params.postMode)(params.heroPos)(v.worldPos)(n)));
          })();
          var hemi = clampF(n.value1 * 0.5 + 0.5)(0)(1);
          var halfDir = normalize3(add3(lt.sunDir)(viewDir));
          var ndoth = maxF(0)(dot3(n)(halfDir));
          var fres = pow3(1 - ndotv)(3);
          var rim = fres * (0.35 + 0.65 * maxF(0)(ndotl + 0.3));
          var depthDist = maxF(0)(-v.worldPos.value2 - 5.5);
          var fogAmt = clampF(1 - exp2(-depthDist * 0.02))(0)(0.56);
          var amb = mix3(lt.ambientGround)(lt.ambientSky)(hemi);
          var shaded = (function() {
            if (v.partId === 0) {
              var velvet = pow3(1 - ndotv)(2.2) * 0.18 * (0.4 + 0.6 * wrapDiff);
              var spec = pow3(ndoth)(20) * 0.12 * rawShadow;
              var dapple = 0.88 + 0.14 * sin2(v.worldPos.value0 * 0.44 + v.worldPos.value2 * 0.36) * cos2(v.worldPos.value0 * 0.19 - v.worldPos.value2 * 0.42);
              var base = scale3(dapple)(mul3(mul3(texLin)(vec3(0.86)(0.94)(0.76)))(v.tint));
              return add3(mul3(base)(add3(amb)(scale3(wrapDiff * shadowVis)(lt.sunCol))))(add3(scale3(spec + rim * 0.18)(lt.sunCol))(scale3(velvet)(vec3(0.28)(0.58)(0.16))));
            }
            ;
            if (v.partId === 1) {
              var topsoilAO = smoothstep(-1.25)(-0.28)(v.worldPos.value1);
              var strata = 0.88 + 0.16 * sin2(v.worldPos.value1 * 3.4 + sin2(v.worldPos.value0 * 0.52) * 0.85);
              var spec = pow3(ndoth)(28) * 0.16 * rawShadow;
              var cliffMod = (function() {
                var $852 = v.worldPos.value1 < -0.15;
                if ($852) {
                  return strata * (1 - topsoilAO * 0.32);
                }
                ;
                return 0.96 + 0.05 * sin2(v.worldPos.value0 * 0.9 + v.worldPos.value1 * 0.7);
              })();
              var base = scale3(cliffMod)(mul3(texLin)(v.tint));
              return add3(mul3(base)(add3(amb)(scale3(wrapDiff * shadowVis)(lt.sunCol))))(scale3(spec + rim * 0.12)(lt.sunCol));
            }
            ;
            if (v.partId === 2) {
              var specSharp = pow3(ndoth)(140) * 1.45 * rawShadow;
              var specBroad = pow3(ndoth)(24) * 0.62 * shadowVis;
              var refl = reflect3(scale3(-1)(viewDir))(n);
              var skyRefl = mix3(lt.skyHorizon)(lt.skyZenith)(clampF(refl.value1 * 0.5 + 0.5)(0)(1));
              var base = mul3(tintLin)(vec3(0.88)(0.96)(0.88));
              return add3(mul3(base)(add3(scale3(0.88)(amb))(scale3(wrapDiff * shadowVis)(lt.sunCol))))(add3(scale3(specBroad + specSharp)(vec3(1.02)(1.04)(1.02)))(scale3(fres * 0.28)(skyRefl)));
            }
            ;
            if (v.partId === 3) {
              return shadeCastleEnamel(lt)(n)(viewDir)(halfDir)(tintLin)(v.worldPos.value1)(ndotl)(shadowVis)(fres)(rawShadow);
            }
            ;
            if (v.partId === 4) {
              var base = mul3(texLin)(v.tint);
              var backlit = pow3(maxF(0)(dot3(scale3(-1)(viewDir))(lt.sunDir)))(3) * 0.44 * rawShadow;
              var sss = scale3(backlit + maxF(0)(0.35 - ndotl) * 0.18)(mul3(base)(vec3(1.18)(1.26)(0.62)));
              return add3(mul3(base)(add3(scale3(1.08)(amb))(scale3(wrapDiff * shadowVis)(lt.sunCol))))(sss);
            }
            ;
            if (v.partId === 5) {
              return shadeMeadowRiver(lt)(params.time)(v.worldPos)(viewDir)(rawShadow);
            }
            ;
            if (v.partId === 6) {
              var vicPulse = (function() {
                var $857 = params.postMode > 1.5;
                if ($857) {
                  return 1.18 + 0.12 * sin2(params.time * 6.5 + v.worldPos.value1 * 0.8);
                }
                ;
                return 1;
              })();
              var glassCol = mul3(tintLin)(vec3(1.12)(1.06)(1.02));
              var flicker = 0.94 + 0.08 * sin2(params.time * 3.8 + v.worldPos.value0 * 1.7 + v.worldPos.value1 * 0.9);
              var boost = (1.15 + 1.05 * lt.lanternGlow) * flicker * vicPulse;
              return add3(scale3(boost)(glassCol))(scale3(rim * 0.22)(lt.sunCol));
            }
            ;
            return shadeRollingHill(lt)(v.worldPos)(amb)(v.tint)(wrapDiff)(rim);
          })();
          var litWorld = add3(shaded)(localLight);
          var hazeCol = mix3(litWorld)(lt.fogCol)(fogAmt);
          return finishColor(params.postMode)(hazeCol)(focusCoc(params.cameraPos)(params.heroPos)(v.worldPos));
        };
      };
    };
  };
}, "fsWorld");
var shadeWorldSky = /* @__PURE__ */ __name(function(params) {
  return function(v) {
    var starV = floor3(v.value1 * 82);
    var starCellV = fract(v.value1 * 82) - 0.5;
    var rbY = 1 - v.value1 - 0.1;
    var ndcY = 1 - v.value1 * 2;
    var ndcX = v.value0 * 2 - 1;
    var lt = themeLight(params.theme);
    var mSlope = mix3(scale3(0.66)(lt.fogCol))(lt.skyMid)(0.36);
    var orbTint = (function() {
      var $860 = lt.nightFactor > 0.5;
      if ($860) {
        return vec3(0.88)(0.96)(1.25);
      }
      ;
      return vec3(1.38)(1.22)(0.88);
    })();
    var cy1 = 1 - v.value1;
    var cloudTopShade = smoothstep(0.54)(0.83)(cy1);
    var cloudColor = mix3(lt.cloudShadow)(lt.cloudLight)(0.28 + 0.72 * cloudTopShade);
    var clipFar = mulMat4Vec4(params.invViewProj)(vec4(ndcX)(ndcY)(1)(1));
    var invW = 1 / maxF(1e-4)(abs2(clipFar.value3));
    var fx = clipFar.value0 * invW;
    var fy = clipFar.value1 * invW;
    var fz = clipFar.value2 * invW;
    var rayDir = normalize3(sub3(vec3(fx)(fy)(fz))(params.cameraPos));
    var upT = clampF(rayDir.value1 * 1.45 + 0.18)(0)(1);
    var skyLo = mix3(lt.skyHorizon)(lt.skyMid)(smoothstep(0)(0.48)(upT));
    var skyBase = mix3(skyLo)(lt.skyZenith)(smoothstep(0.34)(0.96)(upT));
    var sunDot = maxF(0)(dot3(rayDir)(lt.skyOrbDir));
    var sunDisc = smoothstep(0.9962)(0.9986)(sunDot);
    var sunHalo = pow3(sunDot)(12) * 0.42 + pow3(sunDot)(84) * 0.68;
    var sunCol = add3(scale3(sunHalo)(lt.sunCol))(scale3(sunDisc * 2.8)(orbTint));
    var mX = rayDir.value0 * 2.6 + params.cameraPos.value0 * 0.022;
    var mRidge = 0.045 + 0.082 * sin2(mX * 1.15 + 0.6) + 0.046 * cos2(mX * 2.45 - 0.8) + 0.022 * sin2(mX * 4.3 + 1.2);
    var mMask = 1 - smoothstep(mRidge - 6e-3)(mRidge + 6e-3)(rayDir.value1);
    var snowBand = smoothstep(mRidge - 0.042)(mRidge - 0.01)(rayDir.value1) * smoothstep(0.085)(0.135)(mRidge);
    var mCol = mix3(mSlope)(scale3(1.08)(lt.cloudLight))(snowBand * 0.72);
    var rbX = v.value0 - 0.72 + sin2(params.cameraPos.value0 * 6e-3) * 0.08;
    var rbR = sqrt2(rbX * rbX + rbY * rbY);
    var rbBand = (1 - smoothstep(0)(0.065)(abs2(rbR - 0.44))) * (1 - lt.nightFactor) * smoothstep(0)(0.16)(rayDir.value1);
    var rbPhase = clampF((rbR - 0.38) / 0.12)(0)(1);
    var rbCol = vec3(0.5 + 0.5 * cos2(6.283 * (rbPhase + 0)))(0.5 + 0.5 * cos2(6.283 * (rbPhase + 0.33)))(0.5 + 0.5 * cos2(6.283 * (rbPhase + 0.67)));
    var scrollFar = params.cameraPos.value0 * 7e-3 + params.time * 5e-3;
    var cx1 = fract(v.value0 * 1.9 + scrollFar);
    var p1a = maxF(cloudPuff(cx1)(cy1)(0.28)(0.74)(0.14)(0.058))(cloudPuff(cx1)(cy1)(0.4)(0.79)(0.14)(0.084));
    var p1b = maxF(cloudPuff(cx1)(cy1)(0.53)(0.77)(0.15)(0.076))(cloudPuff(cx1)(cy1)(0.66)(0.73)(0.13)(0.054));
    var p1 = maxF(p1a)(p1b);
    var scrollNear = params.cameraPos.value0 * 0.013 + params.time * 9e-3;
    var cx2 = fract(v.value0 * 1.35 + scrollNear + 0.41);
    var p2a = maxF(cloudPuff(cx2)(cy1)(0.24)(0.61)(0.13)(0.048))(cloudPuff(cx2)(cy1)(0.37)(0.66)(0.13)(0.07));
    var p2b = maxF(cloudPuff(cx2)(cy1)(0.5)(0.63)(0.14)(0.062))(cloudPuff(cx2)(cy1)(0.61)(0.59)(0.12)(0.046));
    var p2 = maxF(p2a)(p2b);
    var cloudAlpha = clampF(maxF(p1)(p2))(0)(1);
    var starCellU = fract((v.value0 + params.cameraPos.value0 * 2e-3) * 140) - 0.5;
    var starDist = sqrt2(starCellU * starCellU + starCellV * starCellV);
    var starU = floor3((v.value0 + params.cameraPos.value0 * 2e-3) * 140);
    var starHash = fract(sin2(starU * 127.1 + starV * 311.7) * 43758.5453);
    var twinkle = 0.65 + 0.35 * sin2(params.time * 3.4 + starHash * 28);
    var starMask = (function() {
      var $893 = starHash > 0.972 && rayDir.value1 > 0.02;
      if ($893) {
        return (1 - smoothstep(0.04)(0.24)(starDist)) * twinkle * lt.nightFactor;
      }
      ;
      return 0;
    })();
    var c0 = add3(skyBase)(sunCol);
    var c1 = add3(c0)(scale3(starMask * 1.4)(vec3(0.94)(0.96)(1.08)));
    var c2 = add3(c1)(scale3(rbBand * 0.18)(rbCol));
    var c3 = mix3(c2)(cloudColor)(cloudAlpha * 0.94);
    var c4 = mix3(c3)(mCol)(mMask * 0.78);
    return finishColor(params.postMode)(c4)(0.7);
  };
}, "shadeWorldSky");
var fsPost = /* @__PURE__ */ __name(function(params) {
  return function(sceneTex) {
    return function(bloomTex) {
      return function(smp) {
        return function(uv) {
          var vy = uv.value1 * 2 - 1;
          var vx = uv.value0 * 2 - 1;
          var vign = 1 - (vx * vx * 0.58 + vy * vy * 0.82) * 0.14;
          var godRays = gatherGodRays(bloomTex)(smp)(uv)(params.sunScreen)(params.sunVisible)(params.nightFactor);
          var centerS = sample2D(sceneTex)(smp)(uv);
          var dofRgb = gatherDioramaDof(sceneTex)(smp)(uv)(params.texelSize)(params.dofStrength)(centerS);
          var bloomScale = params.bloomStrength * (1 + 0.18 * params.victoryBoost);
          var bloomRgb = sampleHdrRgb(bloomTex)(smp)(uv.value0)(uv.value1);
          var hdr = add3(dofRgb)(add3(scale3(bloomScale)(bloomRgb))(godRays));
          var mapped = acesTonemap(hdr);
          var luma = dot3(mapped)(vec3(0.2126)(0.7152)(0.0722));
          var vivid = clamp3(mix3(vec3(luma)(luma)(luma))(mapped)(1.09))(vec3(0)(0)(0))(vec3(1)(1)(1));
          var finalLin = scale3(vign)(vivid);
          var outRgb = pow32(clamp3(finalLin)(vec3(0)(0)(0))(vec3(1)(1)(1)))(vec3(1 / 2.2)(1 / 2.2)(1 / 2.2));
          return vec4(outRgb.value0)(outRgb.value1)(outRgb.value2)(1);
        };
      };
    };
  };
}, "fsPost");
export {
  BrickShard,
  CoinStar,
  DustPuff,
  Firework,
  LinearClamp,
  LinearRepeat,
  Mat3,
  Mat4,
  StarlightNight,
  SunnyMeadow,
  SunsetHills,
  Texture2D,
  Texture3D,
  Vec2,
  Vec2i,
  Vec3,
  Vec3i,
  Vec4,
  andU,
  fromInt,
  fsActor,
  fsBloomBlur,
  fsBloomExtract,
  fsGrass,
  fsHero,
  fsPost,
  fsShadow,
  fsSparkle,
  fsWorld,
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
  shadeWorldSky,
  shrU,
  stepSparkle,
  toInt,
  unpack4x8unorm,
  vec2,
  vec3,
  vec3i,
  vec4,
  vsActor,
  vsActorShadow,
  vsGrass,
  vsHero,
  vsHeroShadow,
  vsSparkle,
  vsWorld,
  vsWorldShadow
};
