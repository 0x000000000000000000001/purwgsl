var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// demo/formula1/output/Data.EuclideanRing/foreign.js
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

// demo/formula1/output/Data.Ring/foreign.js
var intSub = /* @__PURE__ */ __name(function(x) {
  return function(y) {
    return x - y | 0;
  };
}, "intSub");

// demo/formula1/output/Data.Semiring/foreign.js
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

// demo/formula1/output/Data.Semiring/index.js
var semiringInt = {
  add: intAdd,
  zero: 0,
  mul: intMul,
  one: 1
};

// demo/formula1/output/Data.Ring/index.js
var ringInt = {
  sub: intSub,
  Semiring0: /* @__PURE__ */ __name(function() {
    return semiringInt;
  }, "Semiring0")
};

// demo/formula1/output/Data.CommutativeRing/index.js
var commutativeRingInt = {
  Ring0: /* @__PURE__ */ __name(function() {
    return ringInt;
  }, "Ring0")
};

// demo/formula1/output/Data.Eq/foreign.js
var refEq = /* @__PURE__ */ __name(function(r1) {
  return function(r2) {
    return r1 === r2;
  };
}, "refEq");
var eqIntImpl = refEq;

// demo/formula1/output/Data.Eq/index.js
var eqInt = {
  eq: eqIntImpl
};

// demo/formula1/output/Data.EuclideanRing/index.js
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

// demo/formula1/output/Data.Int/foreign.js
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

// demo/formula1/output/Control.Semigroupoid/index.js
var semigroupoidFn = {
  compose: /* @__PURE__ */ __name(function(f) {
    return function(g) {
      return function(x) {
        return f(g(x));
      };
    };
  }, "compose")
};

// demo/formula1/output/Control.Category/index.js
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

// demo/formula1/output/Data.Boolean/index.js
var otherwise = true;

// demo/formula1/output/Data.Bounded/foreign.js
var topInt = 2147483647;
var bottomInt = -2147483648;
var topChar = String.fromCharCode(65535);
var bottomChar = String.fromCharCode(0);
var topNumber = Number.POSITIVE_INFINITY;
var bottomNumber = Number.NEGATIVE_INFINITY;

// demo/formula1/output/Data.Ord/foreign.js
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

// demo/formula1/output/Data.Ordering/index.js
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

// demo/formula1/output/Data.Ord/index.js
var ordInt = /* @__PURE__ */ (function() {
  return {
    compare: ordIntImpl(LT.value)(EQ.value)(GT.value),
    Eq0: /* @__PURE__ */ __name(function() {
      return eqInt;
    }, "Eq0")
  };
})();

// demo/formula1/output/Data.Bounded/index.js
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

// demo/formula1/output/Data.Maybe/index.js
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

// demo/formula1/output/Data.Number/foreign.js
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

// demo/formula1/output/Data.Int/index.js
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

// demo/formula1/output/Purwgsl.Buffer/foreign.js
var length = /* @__PURE__ */ __name((arr) => arr.length, "length");
var index = /* @__PURE__ */ __name((arr) => (i) => arr[i], "index");

// demo/formula1/output/Purwgsl.Vec/index.js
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

// demo/formula1/output/Purwgsl.Mat/index.js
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

// demo/formula1/output/Purwgsl.Math/index.js
var sqrt2 = sqrt;
var sin2 = sin;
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

// demo/formula1/output/Purwgsl.Texture/index.js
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

// demo/formula1/output/Formula1/index.js
var TrackPos = /* @__PURE__ */ __name(function(x) {
  return x;
}, "TrackPos");
var SunnyGP = /* @__PURE__ */ (function() {
  function SunnyGP2(value0) {
    this.value0 = value0;
  }
  __name(SunnyGP2, "SunnyGP");
  ;
  SunnyGP2.create = function(value0) {
    return new SunnyGP2(value0);
  };
  return SunnyGP2;
})();
var SunsetGP = /* @__PURE__ */ (function() {
  function SunsetGP2(value0) {
    this.value0 = value0;
  }
  __name(SunsetGP2, "SunsetGP");
  ;
  SunsetGP2.create = function(value0) {
    return new SunsetGP2(value0);
  };
  return SunsetGP2;
})();
var NightGP = /* @__PURE__ */ (function() {
  function NightGP2(value0) {
    this.value0 = value0;
  }
  __name(NightGP2, "NightGP");
  ;
  NightGP2.create = function(value0) {
    return new NightGP2(value0);
  };
  return NightGP2;
})();
var TeamId = /* @__PURE__ */ __name(function(x) {
  return x;
}, "TeamId");
var SpeedMs = /* @__PURE__ */ __name(function(x) {
  return x;
}, "SpeedMs");
var GrandPrix = /* @__PURE__ */ (function() {
  function GrandPrix2(value0) {
    this.value0 = value0;
  }
  __name(GrandPrix2, "GrandPrix");
  ;
  GrandPrix2.create = function(value0) {
    return new GrandPrix2(value0);
  };
  return GrandPrix2;
})();
var SafetyCar = /* @__PURE__ */ (function() {
  function SafetyCar2(value0) {
    this.value0 = value0;
  }
  __name(SafetyCar2, "SafetyCar");
  ;
  SafetyCar2.create = function(value0) {
    return new SafetyCar2(value0);
  };
  return SafetyCar2;
})();
var ChaosSprint = /* @__PURE__ */ (function() {
  function ChaosSprint2(value0) {
    this.value0 = value0;
  }
  __name(ChaosSprint2, "ChaosSprint");
  ;
  ChaosSprint2.create = function(value0) {
    return new ChaosSprint2(value0);
  };
  return ChaosSprint2;
})();
var LateralOff = /* @__PURE__ */ __name(function(x) {
  return x;
}, "LateralOff");
var wrapDeltaS = /* @__PURE__ */ __name(function(d) {
  var $4 = d > 0.5;
  if ($4) {
    return d - 1;
  }
  ;
  var $5 = d < -0.5;
  if ($5) {
    return d + 1;
  }
  ;
  return d;
}, "wrapDeltaS");
var trackPosRaw = /* @__PURE__ */ __name(function(th) {
  var z = 160 * sin2(th) - 42 * sin2(2 * th + 0.22) + 20 * cos2(3 * th);
  var y = 5.2 * sin2(2 * th + 0.55) + 2.4 * cos2(3 * th - 0.4) + 5;
  var x = 225 * cos2(th) + 54 * cos2(2 * th - 0.35) + 24 * sin2(3 * th);
  return vec3(x)(y)(z);
}, "trackPosRaw");
var trackDerivRaw = /* @__PURE__ */ __name(function(th) {
  var dz = 160 * cos2(th) - 84 * cos2(2 * th + 0.22) - 60 * sin2(3 * th);
  var dy = 10.4 * cos2(2 * th + 0.55) - 7.2 * sin2(3 * th - 0.4);
  var dx = -225 * sin2(th) - 108 * sin2(2 * th - 0.35) + 72 * cos2(3 * th);
  return vec3(dx)(dy)(dz);
}, "trackDerivRaw");
var trackDeriv2Raw = /* @__PURE__ */ __name(function(th) {
  var ddz = -160 * sin2(th) + 168 * sin2(2 * th + 0.22) - 180 * cos2(3 * th);
  var ddy = -20.8 * sin2(2 * th + 0.55) - 21.6 * cos2(3 * th - 0.4);
  var ddx = -225 * cos2(th) - 216 * cos2(2 * th - 0.35) - 216 * sin2(3 * th);
  return vec3(ddx)(ddy)(ddz);
}, "trackDeriv2Raw");
var trackFrame = /* @__PURE__ */ __name(function(sRaw) {
  var worldUp = vec3(0)(1)(0);
  var s = fract(sRaw);
  var th = s * 6.2831853;
  var pos = trackPosRaw(th);
  var d2 = trackDeriv2Raw(th);
  var d1 = trackDerivRaw(th);
  var d1Len = maxF(1)(length3(d1));
  var horizSpeed = maxF(1)(sqrt2(d1.value0 * d1.value0 + d1.value2 * d1.value2));
  var fwd = scale3(1 / d1Len)(d1);
  var right = normalize3(cross3(fwd)(worldUp));
  var up = normalize3(cross3(right)(fwd));
  var curvature = (d1.value0 * d2.value2 - d1.value2 * d2.value0) / (horizSpeed * horizSpeed * horizSpeed);
  return {
    pos,
    fwd,
    right,
    up,
    arcLen: d1Len * 6.2831853,
    curvature
  };
}, "trackFrame");
var vsCar = /* @__PURE__ */ __name(function(params) {
  return function(racers) {
    return function(iid) {
      return function(v) {
        var racer = index(racers)(iid);
        var sh = sin2(racer.heading);
        var pivZ = -2.28;
        var wheelSign = (function() {
          var $48 = v.pos.value0 >= 0;
          if ($48) {
            return 1;
          }
          ;
          return -1;
        })();
        var isFrontWheel = (function() {
          if (v.partId === 2) {
            return true;
          }
          ;
          if (v.partId === 9) {
            return true;
          }
          ;
          if (v.partId === 11) {
            return true;
          }
          ;
          if (v.partId === 13) {
            return true;
          }
          ;
          return false;
        })();
        var stAng = (function() {
          if (isFrontWheel) {
            return racer.steer;
          }
          ;
          return 0;
        })();
        var ss = sin2(stAng);
        var isDrsFlap = v.partId === 4;
        var hubX = wheelSign * 0.86;
        var wx0 = v.pos.value0 - hubX;
        var frame = trackFrame(racer.s);
        var dz0 = v.pos.value2 - pivZ;
        var dy0 = v.pos.value1 - 0.86;
        var drsAngle = (function() {
          if (isDrsFlap) {
            return racer.drs * 0.42;
          }
          ;
          return 0;
        })();
        var sd = sin2(drsAngle);
        var cs = cos2(stAng);
        var ch = cos2(racer.heading);
        var cd = cos2(drsAngle);
        var ly1 = (function() {
          if (isDrsFlap) {
            return 0.86 + dy0 * cd - dz0 * sd;
          }
          ;
          return v.pos.value1;
        })();
        var lz1 = (function() {
          if (isDrsFlap) {
            return pivZ + dy0 * sd + dz0 * cd;
          }
          ;
          return v.pos.value2;
        })();
        var wz0 = lz1 - 1.62;
        var lx2 = (function() {
          if (isFrontWheel) {
            return hubX + wx0 * cs + wz0 * ss;
          }
          ;
          return v.pos.value0;
        })();
        var lz2 = (function() {
          if (isFrontWheel) {
            return 1.62 - wx0 * ss + wz0 * cs;
          }
          ;
          return lz1;
        })();
        var rx = lx2 * ch + lz2 * sh;
        var rz = -lx2 * sh + lz2 * ch;
        var ny1 = (function() {
          if (isDrsFlap) {
            return v.normal.value1 * cd - v.normal.value2 * sd;
          }
          ;
          return v.normal.value1;
        })();
        var nz1 = (function() {
          if (isDrsFlap) {
            return v.normal.value1 * sd + v.normal.value2 * cd;
          }
          ;
          return v.normal.value2;
        })();
        var nx2 = (function() {
          if (isFrontWheel) {
            return v.normal.value0 * cs + nz1 * ss;
          }
          ;
          return v.normal.value0;
        })();
        var nz2 = (function() {
          if (isFrontWheel) {
            return -v.normal.value0 * ss + nz1 * cs;
          }
          ;
          return nz1;
        })();
        var rnx = nx2 * ch + nz2 * sh;
        var rnz = -nx2 * sh + nz2 * ch;
        var worldN = normalize3(add3(scale3(rnx)(frame.right))(add3(scale3(ny1)(frame.up))(scale3(rnz)(frame.fwd))));
        var braking = (function() {
          var $61 = racer.speed < 60 && racer.drs < 0.1;
          if ($61) {
            return clampF((60 - racer.speed) / 22)(0.25)(1);
          }
          ;
          return 0;
        })();
        var basePos = add3(frame.pos)(scale3(racer.lat)(frame.right));
        var worldPos = add3(basePos)(add3(scale3(rx)(frame.right))(add3(scale3(ly1)(frame.up))(scale3(rz)(frame.fwd))));
        var clipPos = mulMat4Vec4(params.viewProj)(vec4(worldPos.value0)(worldPos.value1)(worldPos.value2)(1));
        return {
          clipPos,
          worldPos,
          normal: worldN,
          uv: v.uv,
          team: racer.team,
          partId: v.partId,
          drs: racer.drs,
          braking
        };
      };
    };
  };
}, "vsCar");
var vsTrack = /* @__PURE__ */ __name(function(params) {
  return function(v) {
    var wallSign = (function() {
      var $74 = v.lat >= 0;
      if ($74) {
        return -1;
      }
      ;
      return 1;
    })();
    var wallH = (function() {
      if (v.kind === 2) {
        return 1.42;
      }
      ;
      if (v.kind === 5) {
        var $76 = abs2(v.lat) > 11.15 && abs2(v.lat) < 12.15;
        if ($76) {
          return 0.085;
        }
        ;
        return 0.01;
      }
      ;
      return 0;
    })();
    var hillLift = (function() {
      if (v.kind === 1) {
        var excess = maxF(0)(abs2(v.lat) - 16);
        return -0.06 - clampF(excess * 0.22)(0)(2.6);
      }
      ;
      if (v.kind === 4) {
        return -4.5;
      }
      ;
      return 0;
    })();
    var frame = trackFrame(v.s);
    var normal = (function() {
      if (v.kind === 2) {
        return scale3(wallSign)(frame.right);
      }
      ;
      if (v.kind === 3) {
        return scale3(wallSign)(frame.right);
      }
      ;
      if (v.kind === 4) {
        return vec3(0)(1)(0);
      }
      ;
      if (v.kind === 5) {
        var kerbSlope = (function() {
          var $79 = abs2(v.lat) < 11.4;
          if ($79) {
            return -wallSign * 0.24;
          }
          ;
          return wallSign * 0.14;
        })();
        return normalize3(add3(frame.up)(scale3(kerbSlope)(frame.right)));
      }
      ;
      return frame.up;
    })();
    var basePos = (function() {
      if (v.kind === 4) {
        return vec3(v.s * 820)(-1.8)(v.lat * 820);
      }
      ;
      return add3(frame.pos)(add3(scale3(v.lat)(frame.right))(scale3(wallH + hillLift)(frame.up)));
    })();
    var clipPos = mulMat4Vec4(params.viewProj)(vec4(basePos.value0)(basePos.value1)(basePos.value2)(1));
    return {
      clipPos,
      worldPos: basePos,
      normal,
      s: v.s,
      lat: v.lat,
      curv: frame.curvature,
      kind: v.kind
    };
  };
}, "vsTrack");
var toneMap = /* @__PURE__ */ __name(function(x) {
  var num = mul3(x)(add3(scale3(2.51)(x))(vec3(0.03)(0.03)(0.03)));
  var den = add3(mul3(x)(add3(scale3(2.43)(x))(vec3(0.59)(0.59)(0.59))))(vec3(0.14)(0.14)(0.14));
  var mapped = clamp3(vec3(num.value0 / den.value0)(num.value1 / den.value1)(num.value2 / den.value2))(vec3(0)(0)(0))(vec3(1)(1)(1));
  return pow3(mapped)(vec3(0.454545)(0.454545)(0.454545));
}, "toneMap");
var teamPalette = /* @__PURE__ */ __name(function(v) {
  var m = v - (div(euclideanRingInt)(v)(8) * 8 | 0) | 0;
  var $118 = m === 0;
  if ($118) {
    return {
      primary: vec3(0.86)(0.04)(0.05),
      accent: vec3(0.98)(0.82)(0.08),
      stripe: vec3(0.96)(0.96)(0.98)
    };
  }
  ;
  var $119 = m === 1;
  if ($119) {
    return {
      primary: vec3(0.98)(0.34)(0.02),
      accent: vec3(0.06)(0.56)(0.92),
      stripe: vec3(0.98)(0.98)(0.98)
    };
  }
  ;
  var $120 = m === 2;
  if ($120) {
    return {
      primary: vec3(0.62)(0.68)(0.74),
      accent: vec3(0.02)(0.82)(0.72),
      stripe: vec3(0.92)(0.96)(1)
    };
  }
  ;
  var $121 = m === 3;
  if ($121) {
    return {
      primary: vec3(0.04)(0.08)(0.28),
      accent: vec3(0.95)(0.1)(0.14),
      stripe: vec3(0.98)(0.78)(0.05)
    };
  }
  ;
  var $122 = m === 4;
  if ($122) {
    return {
      primary: vec3(0.01)(0.28)(0.2),
      accent: vec3(0.72)(0.98)(0.12),
      stripe: vec3(0.94)(0.98)(0.96)
    };
  }
  ;
  var $123 = m === 5;
  if ($123) {
    return {
      primary: vec3(0.05)(0.32)(0.88),
      accent: vec3(0.96)(0.24)(0.64),
      stripe: vec3(0.94)(0.96)(1)
    };
  }
  ;
  var $124 = m === 6;
  if ($124) {
    return {
      primary: vec3(0.16)(0.88)(0.12),
      accent: vec3(0.04)(0.05)(0.06),
      stripe: vec3(0.92)(1)(0.9)
    };
  }
  ;
  return {
    primary: vec3(0.88)(0.9)(0.94),
    accent: vec3(0.82)(0.05)(0.1),
    stripe: vec3(0.1)(0.14)(0.22)
  };
}, "teamPalette");
var sunDirForTime = /* @__PURE__ */ __name(function(v) {
  if (v instanceof SunnyGP) {
    return normalize3(vec3(0.45)(0.62)(-0.64));
  }
  ;
  if (v instanceof SunsetGP) {
    return normalize3(vec3(0.25)(0.16)(-0.95));
  }
  ;
  if (v instanceof NightGP) {
    return normalize3(vec3(-0.22)(0.48)(-0.85));
  }
  ;
  throw new Error("Failed pattern match at Formula1 (line 418, column 17 - line 421, column 54): " + [v.constructor.name]);
}, "sunDirForTime");
var sunColorForTime = /* @__PURE__ */ __name(function(v) {
  if (v instanceof SunnyGP) {
    return vec3(1.45)(1.38)(1.24);
  }
  ;
  if (v instanceof SunsetGP) {
    return vec3(1.85)(0.92)(0.42);
  }
  ;
  if (v instanceof NightGP) {
    return vec3(0.55)(0.72)(1.05);
  }
  ;
  throw new Error("Failed pattern match at Formula1 (line 424, column 19 - line 427, column 35): " + [v.constructor.name]);
}, "sunColorForTime");
var skyColorForDir = /* @__PURE__ */ __name(function(tod) {
  return function(time) {
    return function(rd) {
      var sDir = sunDirForTime(tod);
      var sDot = maxF(dot3(rd)(sDir))(0);
      var upY = maxF(0)(rd.value1);
      var t = clampF(upY)(0)(1);
      var cloudWave = 0.5 + 0.5 * sin2(rd.value0 * 4.5 / (upY + 0.22) + time * 0.06) * cos2(rd.value2 * 3.8 / (upY + 0.22) - time * 0.04);
      var cloudFade = smoothstep(0.05)(0.28)(upY);
      if (tod instanceof SunnyGP) {
        var sun = scale3(pow4(sDot)(18) * 0.35 + pow4(sDot)(420) * 4)(vec3(1)(0.95)(0.82));
        var base = mix3(vec3(0.32)(0.54)(0.78))(vec3(0.04)(0.15)(0.42))(pow4(t)(0.55));
        var clouds = mix3(base)(vec3(0.92)(0.96)(1))(smoothstep(0.62)(0.94)(cloudWave) * cloudFade * 0.35);
        return add3(clouds)(sun);
      }
      ;
      if (tod instanceof SunsetGP) {
        var sun = scale3(pow4(sDot)(20) * 0.85 + pow4(sDot)(460) * 6)(vec3(1)(0.76)(0.36));
        var haze = scale3(pow4(1 - t)(6) * 0.65)(vec3(1.25)(0.55)(0.18));
        var base = mix3(vec3(0.95)(0.3)(0.09))(vec3(0.04)(0.05)(0.18))(pow4(t)(0.46));
        return add3(add3(base)(haze))(sun);
      }
      ;
      if (tod instanceof NightGP) {
        var moon = scale3(pow4(sDot)(36) * 0.25 + pow4(sDot)(540) * 3.2)(vec3(0.82)(0.92)(1));
        var cityGlow = scale3(pow4(1 - t)(8) * 0.35)(vec3(0.14)(0.38)(0.62));
        var base = mix3(vec3(0.025)(0.055)(0.115))(vec3(4e-3)(8e-3)(0.024))(pow4(t)(0.55));
        return add3(add3(base)(cityGlow))(moon);
      }
      ;
      throw new Error("Failed pattern match at Formula1 (line 448, column 5 - line 469, column 41): " + [tod.constructor.name]);
    };
  };
}, "skyColorForDir");
var shadeSky = /* @__PURE__ */ __name(function(params) {
  return function(uv) {
    var ndcY = 1 - uv.value1 * 2;
    var ndcX = uv.value0 * 2 - 1;
    var farH = mulMat4Vec4(params.invViewProj)(vec4(ndcX)(ndcY)(1)(1));
    var invW = 1 / farH.value3;
    var worldFar = vec3(farH.value0 * invW)(farH.value1 * invW)(farH.value2 * invW);
    var rd = normalize3(sub3(worldFar)(params.cameraPos));
    var col = toneMap(skyColorForDir(params.timeOfDay)(params.time)(rd));
    return vec4(col.value0)(col.value1)(col.value2)(1);
  };
}, "shadeSky");
var scanTraffic = /* @__PURE__ */ __name(function(racers) {
  return function(selfIdx) {
    return function(myS) {
      return function(myLat) {
        return function(mySpeed) {
          var n = length(racers);
          var go = /* @__PURE__ */ __name(function($copy_i) {
            return function($copy_draft) {
              return function($copy_steerAv) {
                return function($copy_brakeAv) {
                  return function($copy_push) {
                    var $tco_var_i = $copy_i;
                    var $tco_var_draft = $copy_draft;
                    var $tco_var_steerAv = $copy_steerAv;
                    var $tco_var_brakeAv = $copy_brakeAv;
                    var $tco_done = false;
                    var $tco_result;
                    function $tco_loop(i, draft, steerAv, brakeAv, push) {
                      var $187 = i >= n;
                      if ($187) {
                        $tco_done = true;
                        return {
                          draft: clampF(draft)(0)(1),
                          steerAvoid: clampF(steerAv)(-1)(1),
                          brakeAvoid: clampF(brakeAv)(0)(1),
                          pushLat: clampF(push)(-6.5)(6.5)
                        };
                      }
                      ;
                      var $188 = i === selfIdx;
                      if ($188) {
                        $tco_var_i = i + 1 | 0;
                        $tco_var_draft = draft;
                        $tco_var_steerAv = steerAv;
                        $tco_var_brakeAv = brakeAv;
                        $copy_push = push;
                        return;
                      }
                      ;
                      var tieDir = (function() {
                        var $189 = selfIdx < i;
                        if ($189) {
                          return -1;
                        }
                        ;
                        return 1;
                      })();
                      var other = index(racers)(i);
                      var roomDir = (function() {
                        var $193 = other.lat >= 0;
                        if ($193) {
                          return -1;
                        }
                        ;
                        return 1;
                      })();
                      var ds = wrapDeltaS(other.s - myS);
                      var longMeters = ds * 1520;
                      var dLat = other.lat - myLat;
                      var offsetDir = -clampF(dLat / 1.4)(-1)(1);
                      var closingW = smoothstep(-3.5)(5)(mySpeed - other.speed);
                      var brakeLongW = (function() {
                        var $194 = longMeters > 0.5 && longMeters < 9.5;
                        if ($194) {
                          return 1 - smoothstep(3.8)(9.5)(longMeters);
                        }
                        ;
                        return 0;
                      })();
                      var awayDir = -clampF(dLat / 0.85)(-1)(1);
                      var aheadLongW = (function() {
                        var $195 = longMeters > 1.5 && longMeters < 24;
                        if ($195) {
                          return smoothstep(1.5)(4.5)(longMeters) * (1 - smoothstep(8)(24)(longMeters));
                        }
                        ;
                        return 0;
                      })();
                      var absLong = abs2(longMeters);
                      var longContactW = 1 - smoothstep(3)(5.8)(absLong);
                      var absLat = abs2(dLat);
                      var aheadLatW = 1 - smoothstep(0.8)(3.6)(absLat);
                      var avoidDir = mix(roomDir)(offsetDir)(smoothstep(0.4)(1.8)(absLat));
                      var avoidAdd = avoidDir * aheadLongW * aheadLatW * closingW * 0.92;
                      var brakeLatW = 1 - smoothstep(0.9)(2.35)(absLat);
                      var brakeAdd = brakeLongW * brakeLatW * smoothstep(-1.5)(6)(mySpeed - other.speed) * 0.78;
                      var inDraft = longMeters > 4 && (longMeters < 28 && absLat < 2.4);
                      var draftAdd = (function() {
                        if (inDraft) {
                          return (1 - (longMeters - 4) / 24) * (1 - absLat / 2.4) * 0.65;
                        }
                        ;
                        return 0;
                      })();
                      var sepDir = mix(tieDir)(awayDir)(smoothstep(0.05)(0.65)(absLat));
                      var sidePen = 1 - smoothstep(0)(2.75)(absLat);
                      var pushAdd = sepDir * sidePen * sidePen * longContactW * 7.2;
                      $tco_var_i = i + 1 | 0;
                      $tco_var_draft = draft + draftAdd;
                      $tco_var_steerAv = steerAv + avoidAdd;
                      $tco_var_brakeAv = brakeAv + brakeAdd;
                      $copy_push = push + pushAdd;
                      return;
                    }
                    __name($tco_loop, "$tco_loop");
                    ;
                    while (!$tco_done) {
                      $tco_result = $tco_loop($tco_var_i, $tco_var_draft, $tco_var_steerAv, $tco_var_brakeAv, $copy_push);
                    }
                    ;
                    return $tco_result;
                  };
                };
              };
            };
          }, "go");
          return go(0)(0)(0)(0)(0);
        };
      };
    };
  };
}, "scanTraffic");
var sampleAtlasTile = /* @__PURE__ */ __name(function(atlas) {
  return function(smp) {
    return function(uRep) {
      return function(vRep) {
        return function(u0) {
          return function(v0) {
            return function(u1) {
              return function(v1) {
                var fv = 1 - abs2(fract(vRep * 0.5) * 2 - 1);
                var fu = 1 - abs2(fract(uRep * 0.5) * 2 - 1);
                var av = v0 + 48e-4 + fv * (v1 - v0 - 48e-4 * 2);
                var au = u0 + 48e-4 + fu * (u1 - u0 - 48e-4 * 2);
                var s = sample2D(atlas)(smp)(vec2(au)(av));
                return pow3(clamp3(vec3(s.value0)(s.value1)(s.value2))(vec3(0)(0)(0))(vec3(1)(1)(1)))(vec3(2.2)(2.2)(2.2));
              };
            };
          };
        };
      };
    };
  };
}, "sampleAtlasTile");
var driverHash = /* @__PURE__ */ __name(function(x) {
  var p = fract(x * 0.1031);
  var q = p * (p + 33.33);
  return fract(q * (p + 0.1731));
}, "driverHash");
var stepRacer = /* @__PURE__ */ __name(function(params) {
  return function(racers) {
    return function(idx) {
      var modeCfg = (function() {
        if (params.mode instanceof GrandPrix) {
          return {
            paceScale: params.mode.value0,
            aggr: 1,
            limitSpd: 96
          };
        }
        ;
        if (params.mode instanceof SafetyCar) {
          return {
            paceScale: params.mode.value0 * 0.56,
            aggr: 0.45,
            limitSpd: 58
          };
        }
        ;
        if (params.mode instanceof ChaosSprint) {
          return {
            paceScale: params.mode.value0 * 1.12,
            aggr: 1.65,
            limitSpd: 102
          };
        }
        ;
        throw new Error("Failed pattern match at Formula1 (line 338, column 15 - line 341, column 82): " + [params.mode.constructor.name]);
      })();
      var me = index(racers)(idx);
      var traffic = scanTraffic(racers)(idx)(me.s)(me.lat)(me.speed);
      var isHuman = idx === 0 && params.autopilot < 0.5;
      var frame = trackFrame(me.s);
      var dt = clampF(params.dt)(1e-3)(0.04);
      var absCurv = abs2(frame.curvature);
      var res = (function() {
        if (isHuman) {
          var steerNorm = clampF(params.steerInput)(-1)(1);
          var steer1 = mix(me.steer)(steerNorm * 0.38)(minF(1)(dt * 14));
          var onGravel = abs2(me.lat) > 11.4;
          var rollDrag = 2.6 + (function() {
            if (onGravel) {
              return 10;
            }
            ;
            return 0;
          })();
          var drsOpen = (function() {
            var $221 = params.drsInput > 0.5 && (params.brake < 0.1 && !onGravel);
            if ($221) {
              return 1;
            }
            ;
            return 0;
          })();
          var topSpeed = (function() {
            if (onGravel) {
              return 44;
            }
            ;
            return 86;
          })() + drsOpen * 12.5 + traffic.draft * 8.5;
          var braking = params.brake * 48;
          var aeroDrag = me.speed * me.speed * (function() {
            if (onGravel) {
              return 55e-4;
            }
            ;
            return 165e-5;
          })();
          var accel = params.throttle * (function() {
            if (onGravel) {
              return 14;
            }
            ;
            return 28 + drsOpen * 6.5;
          })();
          var spd1 = clampF(me.speed + (accel - braking - aeroDrag - rollDrag) * dt)(0)(topSpeed);
          var latScale = maxF(26)(spd1 * 0.72);
          var steerEff = steerNorm * (0.65 + 0.35 * clampF(spd1 / 38)(0)(1));
          var desiredLatVel = steerEff * minF(22)(spd1 * 0.36) + traffic.pushLat * 0.85;
          var targetHead = clampF(desiredLatVel / latScale)(-0.24)(0.24);
          var heading1 = mix(me.heading)(targetHead)(minF(1)(dt * 12.5));
          var latRaw = me.lat + heading1 * latScale * dt;
          var hitWall = abs2(latRaw) > 14.2;
          var spdFinal = (function() {
            if (hitWall) {
              return spd1 * 0.84;
            }
            ;
            return spd1;
          })();
          var lat1 = clampF(latRaw)(-14.2)(14.2);
          return {
            speed: spdFinal,
            lat: lat1,
            heading: (function() {
              if (hitWall) {
                return heading1 * 0.3;
              }
              ;
              return heading1;
            })(),
            steer: steer1,
            drs: drsOpen
          };
        }
        ;
        var fi = toNumber(idx);
        var prefLane = (driverHash(fi * 3.11 + 5) * 2 - 1) * 7.8;
        var skill = 0.86 + driverHash(fi * 1.37) * 0.24;
        var weave = sin2(params.time * (0.45 + driverHash(fi * 2.1) * 0.4) + fi) * 1.2 * modeCfg.aggr;
        var cornerTarget = clampF(95 - absCurv * 5200)(44)(95);
        var apexLine = clampF(frame.curvature * -1250)(-8.2)(8.2);
        var targetLat = clampF(prefLane * 0.42 + apexLine * 0.58 + weave + traffic.steerAvoid * 4.8)(-9.6)(9.6);
        var latErr = targetLat - me.lat;
        var desiredLatVel = clampF(latErr * (1.55 * modeCfg.aggr) + traffic.pushLat)(-9.5)(9.5);
        var aiDrs = (function() {
          var $227 = absCurv < 22e-4 && (traffic.brakeAvoid < 0.1 && modeCfg.limitSpd > 70);
          if ($227) {
            return 1;
          }
          ;
          return 0;
        })();
        var baseTarget = minF(modeCfg.limitSpd)(cornerTarget * skill * modeCfg.paceScale + traffic.draft * 9 + aiDrs * 6.5);
        var desiredSpd = baseTarget * (1 - traffic.brakeAvoid * 0.36);
        var spdErr = desiredSpd - me.speed;
        var accelLim = (function() {
          var $228 = spdErr >= 0;
          if ($228) {
            return 22;
          }
          ;
          return 42;
        })();
        var spd1 = clampF(me.speed + clampF(spdErr * 2.8)(-accelLim)(accelLim) * dt)(18)(105);
        var latScale = maxF(32)(spd1 * 0.68);
        var targetHead = clampF(desiredLatVel / latScale)(-0.19)(0.19);
        var heading1 = mix(me.heading)(targetHead)(minF(1)(dt * 5.8));
        var latRaw = me.lat + heading1 * latScale * dt;
        var lat1 = clampF(latRaw)(-13.4)(13.4);
        var steerTarget = clampF(heading1 * 1.9)(-0.34)(0.34);
        var steer1 = mix(me.steer)(steerTarget)(minF(1)(dt * 8));
        return {
          speed: spd1,
          lat: lat1,
          heading: heading1,
          steer: steer1,
          drs: aiDrs
        };
      })();
      var ds = res.speed * dt / frame.arcLen;
      var sUnwrapped = me.s + ds;
      var crossedLine = sUnwrapped >= 1;
      var lap1 = (function() {
        if (crossedLine) {
          return me.lap + 1 | 0;
        }
        ;
        return me.lap;
      })();
      var s1 = fract(sUnwrapped);
      return {
        s: s1,
        lat: res.lat,
        speed: res.speed,
        heading: res.heading,
        steer: res.steer,
        drs: res.drs,
        team: me.team,
        lap: lap1
      };
    };
  };
}, "stepRacer");
var vsScenery = /* @__PURE__ */ __name(function(params) {
  return function(iid) {
    return function(v) {
      var placed = (function() {
        var $254 = iid === 0;
        if ($254) {
          return {
            wPos: v.pos,
            wNorm: v.normal
          };
        }
        ;
        var $255 = iid < 100;
        if ($255) {
          var ty = -2.35;
          var ti = toNumber(iid - 1 | 0);
          var yaw = driverHash(ti * 11.3 + 4) * 6.2831853;
          var sy = sin2(yaw);
          var sway = (function() {
            var $256 = v.partId === 9;
            if ($256) {
              return sin2(params.time * 1.6 + ti + v.pos.value1) * 0.05;
            }
            ;
            return 0;
          })();
          var sc = 4.2 + driverHash(ti * 7.13 + 1) * 3;
          var s = 0.04 + ti / 96 * 0.86 + driverHash(ti * 1.91) * 5e-3;
          var ry = v.pos.value1 * sc;
          var frame = trackFrame(s);
          var outSide = (function() {
            var $257 = frame.curvature >= 0;
            if ($257) {
              return -1;
            }
            ;
            return 1;
          })();
          var dist = 38 + driverHash(ti * 5.43 + 7) * 44;
          var tx = frame.pos.value0 + frame.right.value0 * (outSide * dist);
          var tz = frame.pos.value2 + frame.right.value2 * (outSide * dist);
          var cy = cos2(yaw);
          var rnx = v.normal.value0 * cy + v.normal.value2 * sy;
          var rnz = -v.normal.value0 * sy + v.normal.value2 * cy;
          var rx = (v.pos.value0 * cy + v.pos.value2 * sy + sway) * sc;
          var rz = (-v.pos.value0 * sy + v.pos.value2 * cy) * sc;
          return {
            wPos: vec3(tx + rx)(ty + ry)(tz + rz),
            wNorm: normalize3(vec3(rnx)(v.normal.value1)(rnz))
          };
        }
        ;
        var $274 = iid < 200;
        if ($274) {
          var li = toNumber(iid - 100 | 0);
          var s = fract((li + 0.5) / 32);
          var frame = trackFrame(s);
          var outSide = (function() {
            var $275 = frame.curvature >= 0;
            if ($275) {
              return -1;
            }
            ;
            return 1;
          })();
          var px = outSide * 16.8 + v.pos.value0 * outSide;
          var wNorm = normalize3(add3(scale3(v.normal.value0 * outSide)(frame.right))(add3(scale3(v.normal.value1)(frame.up))(scale3(v.normal.value2)(frame.fwd))));
          var wPos = add3(frame.pos)(add3(scale3(px)(frame.right))(add3(scale3(v.pos.value1)(frame.up))(scale3(v.pos.value2)(frame.fwd))));
          return {
            wPos,
            wNorm
          };
        }
        ;
        var wi = toNumber(iid - 200 | 0);
        var s = fract(wi / 44 + 0.011);
        var frame = trackFrame(s);
        var outSide = (function() {
          var $276 = frame.curvature >= 0;
          if ($276) {
            return -1;
          }
          ;
          return 1;
        })();
        var px = outSide * 15 + v.pos.value0 * outSide;
        var wNorm = normalize3(add3(scale3(v.normal.value0 * outSide)(frame.right))(add3(scale3(v.normal.value1)(frame.up))(scale3(v.normal.value2)(frame.fwd))));
        var wPos = add3(frame.pos)(add3(scale3(px)(frame.right))(add3(scale3(v.pos.value1)(frame.up))(scale3(v.pos.value2)(frame.fwd))));
        return {
          wPos,
          wNorm
        };
      })();
      var clipPos = mulMat4Vec4(params.viewProj)(vec4(placed.wPos.value0)(placed.wPos.value1)(placed.wPos.value2)(1));
      return {
        clipPos,
        worldPos: placed.wPos,
        normal: placed.wNorm,
        uv: v.uv,
        tint: v.tint,
        partId: v.partId
      };
    };
  };
}, "vsScenery");
var applyFog = /* @__PURE__ */ __name(function(params) {
  return function(worldPos) {
    return function(lit) {
      var toCam = sub3(params.cameraPos)(worldPos);
      var viewRay = normalize3(scale3(-1)(toCam));
      var hzDir = normalize3(vec3(viewRay.value0)(0.03)(viewRay.value2));
      var fogCol = skyColorForDir(params.timeOfDay)(params.time)(hzDir);
      var dist = length3(toCam);
      var fogAmt = clampF(1 - exp2(-(maxF(0)(dist - 120) * 22e-4)))(0)(0.92);
      return mix3(lit)(fogCol)(fogAmt);
    };
  };
}, "applyFog");
var ambientForTime = /* @__PURE__ */ __name(function(v) {
  if (v instanceof SunnyGP) {
    return vec3(0.24)(0.34)(0.48);
  }
  ;
  if (v instanceof SunsetGP) {
    return vec3(0.28)(0.18)(0.24);
  }
  ;
  if (v instanceof NightGP) {
    return vec3(0.08)(0.12)(0.2);
  }
  ;
  throw new Error("Failed pattern match at Formula1 (line 430, column 18 - line 433, column 35): " + [v.constructor.name]);
}, "ambientForTime");
var fsCar = /* @__PURE__ */ __name(function(params) {
  return function(v) {
    var toCam = sub3(params.cameraPos)(v.worldPos);
    var viewDir = normalize3(toCam);
    var sDir = sunDirForTime(params.timeOfDay);
    var sCol = sunColorForTime(params.timeOfDay);
    var pal = teamPalette(v.team);
    var nightSpot = (function() {
      if (params.timeOfDay instanceof NightGP) {
        return scale3(0.35 + 0.45 * pow4(0.5 + 0.5 * sin2(v.worldPos.value0 * 0.06 + v.worldPos.value2 * 0.05))(4))(vec3(0.88)(0.94)(1));
      }
      ;
      return vec3(0)(0)(0);
    })();
    var n = normalize3(v.normal);
    var ndotl = maxF(dot3(n)(sDir))(0);
    var ndotv = maxF(dot3(n)(viewDir))(0);
    var lightCol = add3(sCol)(nightSpot);
    var incDir = scale3(-1)(viewDir);
    var reflDir = reflect3(incDir)(n);
    var skyRefl = skyColorForDir(params.timeOfDay)(params.time)(reflDir);
    var hemiAo = 0.56 + 0.44 * clampF(n.value1 * 0.5 + 0.5)(0)(1);
    var halfV = normalize3(add3(sDir)(viewDir));
    var ndoth = maxF(dot3(n)(halfV))(0);
    var fresnel = 0.04 + 0.96 * pow4(1 - ndotv)(4.5);
    var compMod = v.team - (div(euclideanRingInt)(v.team)(3) * 3 | 0) | 0;
    var pirelliRing = (function() {
      if (compMod === 0) {
        return vec3(0.96)(0.08)(0.08);
      }
      ;
      if (compMod === 1) {
        return vec3(0.98)(0.8)(0.06);
      }
      ;
      return vec3(0.94)(0.96)(0.98);
    })();
    var mat = (function() {
      if (v.partId === 1) {
        var weave = 0.5 + 0.5 * sin2((v.uv.value0 * 80 + v.uv.value1 * 80) * 6.283) * sin2((v.uv.value0 * 80 - v.uv.value1 * 80) * 6.283);
        var cBase = mix3(vec3(0.028)(0.032)(0.038))(vec3(0.082)(0.088)(0.098))(weave);
        return {
          base: cBase,
          specPow: 52,
          specStr: 0.58,
          coatStr: 0.22,
          reflStr: 0.2,
          emissive: vec3(0)(0)(0)
        };
      }
      ;
      if (v.partId === 13) {
        return {
          base: vec3(0.038)(0.042)(0.048),
          specPow: 48,
          specStr: 0.52,
          coatStr: 0.18,
          reflStr: 0.18,
          emissive: vec3(0)(0)(0)
        };
      }
      ;
      if (v.partId === 2) {
        var isRing = v.uv.value0 > 0.38 && v.uv.value0 < 0.56;
        var tCol = (function() {
          if (isRing) {
            return pirelliRing;
          }
          ;
          return vec3(0.025)(0.027)(0.031);
        })();
        return {
          base: tCol,
          specPow: 18,
          specStr: 0.18,
          coatStr: 0,
          reflStr: 0.06,
          emissive: vec3(0)(0)(0)
        };
      }
      ;
      if (v.partId === 3) {
        var isRing = v.uv.value0 > 0.38 && v.uv.value0 < 0.56;
        var tCol = (function() {
          if (isRing) {
            return pirelliRing;
          }
          ;
          return vec3(0.025)(0.027)(0.031);
        })();
        return {
          base: tCol,
          specPow: 18,
          specStr: 0.18,
          coatStr: 0,
          reflStr: 0.06,
          emissive: vec3(0)(0)(0)
        };
      }
      ;
      if (v.partId === 4) {
        var drsGlow = scale3(v.drs * 0.42)(vec3(0.05)(0.95)(0.52));
        return {
          base: pal.accent,
          specPow: 86,
          specStr: 0.85,
          coatStr: 0.55,
          reflStr: 0.32,
          emissive: drsGlow
        };
      }
      ;
      if (v.partId === 5) {
        var pulse = 0.55 + 0.45 * sin2(params.time * 14);
        var em = scale3(1.6 + v.braking * 2.4 + pulse * 0.9)(vec3(1)(0.05)(0.03));
        return {
          base: vec3(0.45)(0.02)(0.02),
          specPow: 64,
          specStr: 0.6,
          coatStr: 0.3,
          reflStr: 0.15,
          emissive: em
        };
      }
      ;
      if (v.partId === 6) {
        var helmBand = abs2(v.uv.value1 - 0.5) < 0.08;
        var hCol = (function() {
          if (helmBand) {
            return pal.accent;
          }
          ;
          return pal.stripe;
        })();
        return {
          base: hCol,
          specPow: 160,
          specStr: 1.2,
          coatStr: 0.85,
          reflStr: 0.42,
          emissive: vec3(0)(0)(0)
        };
      }
      ;
      if (v.partId === 7) {
        return {
          base: vec3(8e-3)(0.01)(0.013),
          specPow: 4,
          specStr: 0,
          coatStr: 0,
          reflStr: 0,
          emissive: vec3(0)(0)(0)
        };
      }
      ;
      if (v.partId === 8) {
        return {
          base: vec3(0.02)(0.05)(0.11),
          specPow: 240,
          specStr: 1.8,
          coatStr: 1.1,
          reflStr: 0.85,
          emissive: vec3(0)(0)(0)
        };
      }
      ;
      if (v.partId === 9) {
        return {
          base: vec3(0.44)(0.47)(0.52),
          specPow: 120,
          specStr: 1.45,
          coatStr: 0.5,
          reflStr: 0.48,
          emissive: vec3(0)(0)(0)
        };
      }
      ;
      if (v.partId === 10) {
        return {
          base: vec3(0.46)(0.49)(0.54),
          specPow: 120,
          specStr: 1.45,
          coatStr: 0.5,
          reflStr: 0.48,
          emissive: vec3(0)(0)(0)
        };
      }
      ;
      if (v.partId === 11) {
        var heat = scale3(v.braking * 2.4)(vec3(1)(0.24)(0.03));
        return {
          base: vec3(0.16)(0.17)(0.19),
          specPow: 64,
          specStr: 0.75,
          coatStr: 0,
          reflStr: 0.18,
          emissive: heat
        };
      }
      ;
      if (v.partId === 12) {
        var heat = scale3(v.braking * 2)(vec3(1)(0.22)(0.03));
        return {
          base: vec3(0.16)(0.17)(0.19),
          specPow: 64,
          specStr: 0.75,
          coatStr: 0,
          reflStr: 0.18,
          emissive: heat
        };
      }
      ;
      var sideAccentL = abs2(v.uv.value1 - 0.26) < 0.042 && (v.uv.value0 > 0.28 && v.uv.value0 < 0.68);
      var sideAccent = abs2(v.uv.value1 - 0.74) < 0.042 && (v.uv.value0 > 0.28 && v.uv.value0 < 0.68);
      var centerPin = abs2(v.uv.value1 - 0.5) < 0.025 && (v.uv.value0 > 0.46 && v.uv.value0 < 0.9);
      var bodyCol = (function() {
        if (centerPin) {
          return pal.stripe;
        }
        ;
        var $328 = sideAccent || sideAccentL;
        if ($328) {
          return pal.accent;
        }
        ;
        return pal.primary;
      })();
      return {
        base: bodyCol,
        specPow: 46,
        specStr: 0.65,
        coatStr: 1.15,
        reflStr: 0.3,
        emissive: vec3(0)(0)(0)
      };
    })();
    var refl = scale3(fresnel * mat.reflStr)(skyRefl);
    var specBroad = scale3(pow4(ndoth)(mat.specPow) * mat.specStr)(lightCol);
    var specCoat = scale3(pow4(ndoth)(210) * mat.coatStr)(lightCol);
    var ambCol = ambientForTime(params.timeOfDay);
    var diff = mul3(mat.base)(add3(scale3(ndotl)(lightCol))(scale3(hemiAo)(add3(ambCol)(scale3(0.45)(nightSpot)))));
    var lit = add3(add3(add3(add3(diff)(specBroad))(specCoat))(refl))(mat.emissive);
    var col = toneMap(applyFog(params)(v.worldPos)(lit));
    return vec4(col.value0)(col.value1)(col.value2)(1);
  };
}, "fsCar");
var fsScenery = /* @__PURE__ */ __name(function(params) {
  return function(atlas) {
    return function(smp) {
      return function(v) {
        var viewDir = normalize3(sub3(params.cameraPos)(v.worldPos));
        var texS = sample2D(atlas)(smp)(v.uv);
        var texLin = pow3(clamp3(vec3(texS.value0)(texS.value1)(texS.value2))(vec3(0)(0)(0))(vec3(1)(1)(1)))(vec3(2.2)(2.2)(2.2));
        var sDir = sunDirForTime(params.timeOfDay);
        var sCol = sunColorForTime(params.timeOfDay);
        var rawN = normalize3(v.normal);
        var n = (function() {
          if (v.partId === 9) {
            var $369 = dot3(rawN)(viewDir) < 0;
            if ($369) {
              return scale3(-1)(rawN);
            }
            ;
            return rawN;
          }
          ;
          return rawN;
        })();
        var ndotl = maxF(dot3(n)(sDir))(0);
        var ndotv = maxF(dot3(n)(viewDir))(0);
        var isNight = (function() {
          if (params.timeOfDay instanceof NightGP) {
            return 1;
          }
          ;
          return 0;
        })();
        var fresnel = pow4(1 - ndotv)(3.5);
        var ambCol = ambientForTime(params.timeOfDay);
        var lit = (function() {
          if (v.partId === 5) {
            var boost = 1.25 + isNight * 2.2;
            return scale3(boost)(v.tint);
          }
          ;
          if (v.partId === 6) {
            var reflDir = reflect3(scale3(-1)(viewDir))(n);
            var skyRefl = skyColorForDir(params.timeOfDay)(params.time)(reflDir);
            var interiorGlow = scale3(isNight * 0.55)(vec3(1)(0.85)(0.58));
            return add3(add3(mul3(scale3(0.25)(v.tint))(add3(scale3(ndotl)(sCol))(ambCol)))(scale3(0.35 + 0.6 * fresnel)(skyRefl)))(interiorGlow);
          }
          ;
          if (v.partId === 4) {
            var standLight = add3(scale3(ndotl * 0.9 + 0.18)(sCol))(add3(ambCol)(scale3(isNight * 0.38)(vec3(0.9)(0.94)(1))));
            var seatHash = fract(sin2(floor3(v.worldPos.value0 * 1.45) * 12.989 + floor3(v.worldPos.value2 * 1.45) * 78.233 + floor3(v.worldPos.value1 * 1.2) * 37.719) * 43758.54);
            var crowdCol = (function() {
              var $373 = seatHash < 0.2;
              if ($373) {
                return vec3(0.82)(0.08)(0.1);
              }
              ;
              var $374 = seatHash < 0.38;
              if ($374) {
                return vec3(0.96)(0.4)(0.04);
              }
              ;
              var $375 = seatHash < 0.56;
              if ($375) {
                return vec3(0.1)(0.38)(0.84);
              }
              ;
              var $376 = seatHash < 0.72;
              if ($376) {
                return vec3(0.92)(0.86)(0.18);
              }
              ;
              var $377 = seatHash < 0.86;
              if ($377) {
                return vec3(0.86)(0.88)(0.92);
              }
              ;
              return vec3(0.14)(0.16)(0.2);
            })();
            return mul3(crowdCol)(standLight);
          }
          ;
          if (v.partId === 9) {
            var sunStep = smoothstep(-0.28)(0.78)(dot3(n)(sDir));
            var direct = scale3(sunStep * 1.25 + 0.18)(sCol);
            var backlit = pow4(maxF(dot3(viewDir)(scale3(-1)(sDir)))(0))(2.5);
            var translucency = scale3(backlit * 0.45)(sCol);
            var albedo = mul3(texLin)(v.tint);
            return mul3(albedo)(add3(add3(direct)(scale3(1.15)(ambCol)))(translucency));
          }
          ;
          if (v.partId === 10) {
            var halfV = normalize3(add3(sDir)(viewDir));
            var spec = scale3(pow4(maxF(dot3(n)(halfV))(0))(24) * 0.25)(sCol);
            var albedo = mul3(add3(scale3(0.75)(texLin))(vec3(0.12)(0.12)(0.13)))(v.tint);
            return add3(mul3(albedo)(add3(scale3(ndotl)(sCol))(add3(ambCol)(scale3(isNight * 0.32)(vec3(0.9)(0.95)(1))))))(spec);
          }
          ;
          var specStr = (function() {
            if (v.partId === 2) {
              return 0.55;
            }
            ;
            if (v.partId === 3) {
              return 0.45;
            }
            ;
            return 0.08;
          })();
          var specPow = (function() {
            if (v.partId === 2) {
              return 42;
            }
            ;
            if (v.partId === 3) {
              return 56;
            }
            ;
            return 18;
          })();
          var isDistantNature = (function() {
            if (v.partId === 7) {
              return true;
            }
            ;
            if (v.partId === 8) {
              return true;
            }
            ;
            return false;
          })();
          var nightFill = (function() {
            if (isDistantNature) {
              return vec3(0)(0)(0);
            }
            ;
            return scale3(isNight * 0.24)(vec3(0.88)(0.93)(1));
          })();
          var hillDim = (function() {
            var $382 = v.partId === 7;
            if ($382) {
              return 1 - isNight * 0.65;
            }
            ;
            return 1;
          })();
          var halfV = normalize3(add3(sDir)(viewDir));
          var spec = scale3(pow4(maxF(dot3(n)(halfV))(0))(specPow) * specStr)(sCol);
          var albedo = mul3(texLin)(v.tint);
          return add3(mul3(scale3(hillDim)(albedo))(add3(scale3(ndotl)(sCol))(add3(ambCol)(nightFill))))(spec);
        })();
        var col = toneMap(applyFog(params)(v.worldPos)(lit));
        return vec4(col.value0)(col.value1)(col.value2)(1);
      };
    };
  };
}, "fsScenery");
var fsTrack = /* @__PURE__ */ __name(function(params) {
  return function(atlas) {
    return function(smp) {
      return function(v) {
        var toCam = sub3(params.cameraPos)(v.worldPos);
        var viewDir = normalize3(toCam);
        var slotFrac = fract((0.99 - v.s) * 142);
        var sStartDist = (function() {
          var $407 = v.s > 0.5;
          if ($407) {
            return (1 - v.s) * 1520;
          }
          ;
          return v.s * 1520;
        })();
        var sNearStart = v.s < 38e-4 || v.s > 0.9962;
        var sMeters = v.s * 1520;
        var wallTex = sampleAtlasTile(atlas)(smp)(sMeters * 0.2)(v.worldPos.value1 * 0.45)(0.75)(0.5)(1)(0.75);
        var sDir = sunDirForTime(params.timeOfDay);
        var sCol = sunColorForTime(params.timeOfDay);
        var n = normalize3(v.normal);
        var ndotl = maxF(dot3(n)(sDir))(0);
        var ndotv = maxF(dot3(n)(viewDir))(0);
        var lampPool = pow4(0.5 + 0.5 * cos2(v.s * 6.2831853 * 32))(5);
        var nightBoost = (function() {
          if (params.timeOfDay instanceof NightGP) {
            return scale3(lampPool * 0.95 + 0.14)(vec3(0.9)(0.95)(1.02));
          }
          ;
          return vec3(0)(0)(0);
        })();
        var lightCol = add3(sCol)(nightBoost);
        var kerbStripe = fract(floor3(sMeters * 0.28) * 0.5) > 0.25;
        var halfV = normalize3(add3(sDir)(viewDir));
        var ndoth = maxF(dot3(n)(halfV))(0);
        var gridSlot = floor3((0.99 - v.s) * 142);
        var slotSide = (function() {
          var $410 = fract(gridSlot * 0.5) > 0.25;
          if ($410) {
            return 3.2;
          }
          ;
          return -3.2;
        })();
        var gravelTex = sampleAtlasTile(atlas)(smp)(sMeters * 0.25)(v.lat * 0.25)(0.5)(0)(1)(0.5);
        var grassTex = sampleAtlasTile(atlas)(smp)(v.worldPos.value0 * 0.065)(v.worldPos.value2 * 0.065)(0)(0.5)(0.5)(1);
        var fresnel = pow4(1 - ndotv)(4);
        var dBoxX = abs2(v.lat - slotSide);
        var chkV = floor3((v.lat + 12) * 1.15);
        var chkU = floor3(sStartDist * 1.15);
        var chkParity = fract((chkU + chkV) * 0.5);
        var asphaltTex = sampleAtlasTile(atlas)(smp)(sMeters * 0.22)(v.lat * 0.22)(0)(0)(0.5)(0.5);
        var ambCol = ambientForTime(params.timeOfDay);
        var absLat = abs2(v.lat);
        var inGridZone = v.s > 0.92 && (v.s < 0.99 && absLat < 7.2);
        var isGridFront = inGridZone && (slotFrac < 0.075 && dBoxX < 1.35);
        var isGridSide = inGridZone && (slotFrac < 0.42 && abs2(dBoxX - 1.35) < 0.14);
        var isGridMark = isGridFront || isGridSide;
        var isCheckered = sNearStart && absLat < 10.45;
        var isDrsLine = (abs2(v.s - 0.065) < 5e-4 || abs2(v.s - 0.52) < 5e-4) && absLat < 10.35;
        var isWhiteLine = absLat >= 10.32 && absLat < 10.82;
        var surf = (function() {
          if (v.kind === 4) {
            var patch = 0.85 + 0.25 * sin2(v.worldPos.value0 * 0.018) * cos2(v.worldPos.value2 * 0.018);
            return {
              albedo: scale3(patch * 0.85)(grassTex),
              spec: 0.03,
              specPow: 12
            };
          }
          ;
          if (v.kind === 2) {
            var panel = fract(floor3(sMeters * 0.14) * 0.3333);
            var pTint = (function() {
              var $412 = panel < 0.33;
              if ($412) {
                return vec3(0.98)(0.12)(0.14);
              }
              ;
              var $413 = panel < 0.66;
              if ($413) {
                return vec3(1.05)(1.07)(1.1);
              }
              ;
              return vec3(0.12)(0.34)(0.82);
            })();
            return {
              albedo: mul3(wallTex)(pTint),
              spec: 0.42,
              specPow: 36
            };
          }
          ;
          if (v.kind === 3) {
            var panel = fract(floor3(sMeters * 0.14) * 0.3333);
            var pTint = (function() {
              var $414 = panel < 0.33;
              if ($414) {
                return vec3(0.98)(0.12)(0.14);
              }
              ;
              var $415 = panel < 0.66;
              if ($415) {
                return vec3(1.05)(1.07)(1.1);
              }
              ;
              return vec3(0.12)(0.34)(0.82);
            })();
            return {
              albedo: mul3(wallTex)(pTint),
              spec: 0.42,
              specPow: 36
            };
          }
          ;
          if (v.kind === 5) {
            var kGrain = add3(scale3(0.35)(asphaltTex))(vec3(0.72)(0.72)(0.72));
            var kCol = (function() {
              if (kerbStripe) {
                return vec3(0.88)(0.05)(0.06);
              }
              ;
              return vec3(0.95)(0.96)(0.98);
            })();
            return {
              albedo: mul3(kCol)(kGrain),
              spec: 0.26,
              specPow: 24
            };
          }
          ;
          if (v.kind === 1) {
            var $417 = absLat < 18.6;
            if ($417) {
              var rake = 0.9 + 0.12 * sin2(absLat * 6.5);
              return {
                albedo: scale3(rake)(gravelTex),
                spec: 0.06,
                specPow: 14
              };
            }
            ;
            var mow = 0.84 + 0.24 * sin2(sMeters * 0.38);
            return {
              albedo: scale3(mow)(grassTex),
              spec: 0.05,
              specPow: 16
            };
          }
          ;
          if (isCheckered) {
            var c = (function() {
              var $419 = chkParity > 0.25;
              if ($419) {
                return vec3(0.95)(0.96)(0.98);
              }
              ;
              return vec3(0.025)(0.028)(0.032);
            })();
            return {
              albedo: c,
              spec: 0.32,
              specPow: 32
            };
          }
          ;
          var $420 = isWhiteLine || (isGridMark || isDrsLine);
          if ($420) {
            var paint = add3(scale3(0.3)(asphaltTex))(vec3(0.82)(0.84)(0.86));
            return {
              albedo: paint,
              spec: 0.34,
              specPow: 34
            };
          }
          ;
          var apexLat = clampF(v.curv * -1250)(-7.4)(7.4);
          var dLine = abs2(v.lat - apexLat);
          var rubber = exp2(-(dLine * dLine * 0.16)) * 0.52;
          var specAmt = 0.28 + rubber * 0.62 + fresnel * 0.26;
          var tarmac = scale3(1.68 - rubber)(asphaltTex);
          return {
            albedo: tarmac,
            spec: specAmt,
            specPow: 38 + rubber * 40
          };
        })();
        var diff = mul3(surf.albedo)(add3(scale3(ndotl)(lightCol))(add3(ambCol)(scale3(0.55)(nightBoost))));
        var spec = scale3(pow4(ndoth)(surf.specPow) * surf.spec)(lightCol);
        var lit = add3(diff)(spec);
        var col = toneMap(applyFog(params)(v.worldPos)(lit));
        return vec4(col.value0)(col.value1)(col.value2)(1);
      };
    };
  };
}, "fsTrack");
export {
  ChaosSprint,
  GrandPrix,
  LateralOff,
  LinearClamp,
  LinearRepeat,
  Mat3,
  Mat4,
  NightGP,
  SafetyCar,
  SpeedMs,
  SunnyGP,
  SunsetGP,
  TeamId,
  Texture2D,
  TrackPos,
  Vec2,
  Vec3,
  Vec4,
  fsCar,
  fsScenery,
  fsTrack,
  mat3,
  mat4,
  sample2D,
  shadeSky,
  stepRacer,
  trackFrame,
  vec2,
  vec3,
  vec4,
  vsCar,
  vsScenery,
  vsTrack
};
