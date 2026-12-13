var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// demo/motion-studio/output/Purwgsl.Buffer/foreign.js
var index = /* @__PURE__ */ __name((arr) => (i) => arr[i], "index");

// demo/motion-studio/output/Data.Int/foreign.js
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

// demo/motion-studio/output/Control.Semigroupoid/index.js
var semigroupoidFn = {
  compose: /* @__PURE__ */ __name(function(f) {
    return function(g) {
      return function(x) {
        return f(g(x));
      };
    };
  }, "compose")
};

// demo/motion-studio/output/Control.Category/index.js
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

// demo/motion-studio/output/Data.Boolean/index.js
var otherwise = true;

// demo/motion-studio/output/Data.Bounded/foreign.js
var topInt = 2147483647;
var bottomInt = -2147483648;
var topChar = String.fromCharCode(65535);
var bottomChar = String.fromCharCode(0);
var topNumber = Number.POSITIVE_INFINITY;
var bottomNumber = Number.NEGATIVE_INFINITY;

// demo/motion-studio/output/Data.Ord/foreign.js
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

// demo/motion-studio/output/Data.Eq/foreign.js
var refEq = /* @__PURE__ */ __name(function(r1) {
  return function(r2) {
    return r1 === r2;
  };
}, "refEq");
var eqIntImpl = refEq;

// demo/motion-studio/output/Data.Eq/index.js
var eqInt = {
  eq: eqIntImpl
};

// demo/motion-studio/output/Data.Ordering/index.js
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

// demo/motion-studio/output/Data.Ring/foreign.js
var intSub = /* @__PURE__ */ __name(function(x) {
  return function(y) {
    return x - y | 0;
  };
}, "intSub");

// demo/motion-studio/output/Data.Semiring/foreign.js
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

// demo/motion-studio/output/Data.Semiring/index.js
var semiringInt = {
  add: intAdd,
  zero: 0,
  mul: intMul,
  one: 1
};

// demo/motion-studio/output/Data.Ring/index.js
var ringInt = {
  sub: intSub,
  Semiring0: /* @__PURE__ */ __name(function() {
    return semiringInt;
  }, "Semiring0")
};

// demo/motion-studio/output/Data.Ord/index.js
var ordInt = /* @__PURE__ */ (function() {
  return {
    compare: ordIntImpl(LT.value)(EQ.value)(GT.value),
    Eq0: /* @__PURE__ */ __name(function() {
      return eqInt;
    }, "Eq0")
  };
})();

// demo/motion-studio/output/Data.Bounded/index.js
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

// demo/motion-studio/output/Data.Maybe/index.js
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

// demo/motion-studio/output/Data.Number/foreign.js
var isFiniteImpl = isFinite;
var abs = Math.abs;
var acos = Math.acos;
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

// demo/motion-studio/output/Data.Number/index.js
var tau = 6.283185307179586;
var pi = 3.141592653589793;

// demo/motion-studio/output/Data.Int/index.js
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

// demo/motion-studio/output/Purwgsl.Math/index.js
var tau2 = tau;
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
var pow3 = pow;
var pi2 = pi;
var modF = /* @__PURE__ */ __name(function(x) {
  return function(y) {
    return x - y * floor(x / y);
  };
}, "modF");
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
var smoothstep = /* @__PURE__ */ __name(function(edge0) {
  return function(edge1) {
    return function(x) {
      var t = clampF((x - edge0) / (edge1 - edge0))(0)(1);
      return t * t * (3 - 2 * t);
    };
  };
}, "smoothstep");
var atan22 = atan2;
var acos2 = acos;
var abs2 = abs;

// demo/motion-studio/output/Purwgsl.Vec/index.js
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
var sub2 = /* @__PURE__ */ __name(function(v) {
  return function(v1) {
    return new Vec2(v.value0 - v1.value0, v.value1 - v1.value1);
  };
}, "sub2");
var scale3 = /* @__PURE__ */ __name(function(s) {
  return function(v) {
    return new Vec3(v.value0 * s, v.value1 * s, v.value2 * s);
  };
}, "scale3");
var scale2 = /* @__PURE__ */ __name(function(s) {
  return function(v) {
    return new Vec2(v.value0 * s, v.value1 * s);
  };
}, "scale2");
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
var mix2 = /* @__PURE__ */ __name(function(v) {
  return function(v1) {
    return function(t) {
      return new Vec2(v.value0 + (v1.value0 - v.value0) * t, v.value1 + (v1.value1 - v.value1) * t);
    };
  };
}, "mix2");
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
var length2 = /* @__PURE__ */ __name(function(v) {
  return sqrt(v.value0 * v.value0 + v.value1 * v.value1);
}, "length2");
var dot2 = /* @__PURE__ */ __name(function(v) {
  return function(v1) {
    return v.value0 * v1.value0 + v.value1 * v1.value1;
  };
}, "dot2");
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
var add2 = /* @__PURE__ */ __name(function(v) {
  return function(v1) {
    return new Vec2(v.value0 + v1.value0, v.value1 + v1.value1);
  };
}, "add2");

// demo/motion-studio/output/Purwgsl.Curves/index.js
var sdRoundedBox = /* @__PURE__ */ __name(function(p) {
  return function(b) {
    return function(r) {
      var py = abs2(p.value1);
      var px = abs2(p.value0);
      var rr = minF(r)(minF(b.value0)(b.value1));
      var qx = px - b.value0 + rr;
      var ox = maxF(qx)(0);
      var qy = py - b.value1 + rr;
      var inside = minF(maxF(qx)(qy))(0);
      var oy = maxF(qy)(0);
      var outside = sqrt2(ox * ox + oy * oy);
      return outside + inside - rr;
    };
  };
}, "sdRoundedBox");
var sdRing = /* @__PURE__ */ __name(function(p) {
  return function(r) {
    return function(halfThick) {
      return abs2(length2(p) - r) - halfThick;
    };
  };
}, "sdRing");
var sdCircle = /* @__PURE__ */ __name(function(p) {
  return function(r) {
    return length2(p) - r;
  };
}, "sdCircle");
var sdCapsule = /* @__PURE__ */ __name(function(p) {
  return function(a) {
    return function(b) {
      return function(r) {
        var pa = sub2(p)(a);
        var ba = sub2(b)(a);
        var denom = maxF(1e-5)(dot2(ba)(ba));
        var h = clampF(dot2(pa)(ba) / denom)(0)(1);
        var dx = pa.value0 - ba.value0 * h;
        var dy = pa.value1 - ba.value1 * h;
        return sqrt2(dx * dx + dy * dy) - r;
      };
    };
  };
}, "sdCapsule");
var sdQuadBezier = /* @__PURE__ */ __name(function(pos) {
  return function(p0) {
    return function(p1) {
      return function(p2) {
        var dy = p0.value1 - pos.value1;
        var dx = p0.value0 - pos.value0;
        var by = p0.value1 - 2 * p1.value1 + p2.value1;
        var bx = p0.value0 - 2 * p1.value0 + p2.value0;
        var bb = bx * bx + by * by;
        var kk = 1 / maxF(1e-5)(bb);
        var ay = p1.value1 - p0.value1;
        var cy = ay * 2;
        var ax = p1.value0 - p0.value0;
        var cx = ax * 2;
        var evalDist = /* @__PURE__ */ __name(function(tRaw) {
          var t = clampF(tRaw)(0)(1);
          var qy = dy + (cy + by * t) * t;
          var qx = dx + (cx + bx * t) * t;
          return qx * qx + qy * qy;
        }, "evalDist");
        var kx = kk * (ax * bx + ay * by);
        var ky = kk * (2 * (ax * ax + ay * ay) + (dx * bx + dy * by)) / 3;
        var p = ky - kx * kx;
        var p3 = p * p * p;
        var kz = kk * (dx * ax + dy * ay);
        var q = kx * (2 * kx * kx - 3 * ky) + kz;
        var h = q * q + 4 * p3;
        var res2 = (function() {
          var $66 = bb < 2e-3;
          if ($66) {
            var dSeg = sdCapsule(pos)(p0)(p2)(0);
            return dSeg * dSeg;
          }
          ;
          var $67 = h >= 0;
          if ($67) {
            var sh = sqrt2(h);
            var u1 = (sh - q) * 0.5;
            var v1 = (-sh - q) * 0.5;
            var cv = sign2(v1) * pow3(abs2(v1))(1 / 3);
            var cu = sign2(u1) * pow3(abs2(u1))(1 / 3);
            return evalDist(cu + cv - kx);
          }
          ;
          var z = sqrt2(-p);
          var v = acos2(clampF(q / maxF(1e-5)(p * z * 2))(-1)(1)) / 3;
          var n = sin2(v) * 1.732050808;
          var m = cos2(v);
          var t0 = (m + m) * z - kx;
          var t1 = (-n - m) * z - kx;
          var t2 = (n - m) * z - kx;
          return minF(evalDist(t0))(minF(evalDist(t1))(evalDist(t2)));
        })();
        return sqrt2(maxF(0)(res2));
      };
    };
  };
}, "sdQuadBezier");
var median3 = /* @__PURE__ */ __name(function(r) {
  return function(g) {
    return function(b) {
      return maxF(minF(r)(g))(minF(maxF(r)(g))(b));
    };
  };
}, "median3");
var msdfAlpha = /* @__PURE__ */ __name(function(rgb) {
  return function(pxRange) {
    var sd = median3(rgb.value0)(rgb.value1)(rgb.value2) - 0.5;
    var screenDist = sd * maxF(0.5)(pxRange);
    return clampF(screenDist + 0.5)(0)(1);
  };
}, "msdfAlpha");
var evalSpring = /* @__PURE__ */ __name(function(omega) {
  return function(zeta) {
    return function(t) {
      var $80 = t <= 0;
      if ($80) {
        return 0;
      }
      ;
      var z = clampF(zeta)(0.12)(1.2);
      var w = maxF(1)(omega);
      var env = exp2(-z * w * t);
      var $81 = z < 0.995;
      if ($81) {
        var wd = w * sqrt2(1 - z * z);
        var ratio = z * w / maxF(1e-3)(wd);
        return 1 - env * (cos2(wd * t) + ratio * sin2(wd * t));
      }
      ;
      return 1 - env * (1 + w * t);
    };
  };
}, "evalSpring");
var easeOutBounce = /* @__PURE__ */ __name(function(t) {
  var x = clampF(t)(0)(1);
  var $83 = x < 1 / 2.75;
  if ($83) {
    return 7.5625 * x * x;
  }
  ;
  var $84 = x < 2 / 2.75;
  if ($84) {
    var u = x - 1.5 / 2.75;
    return 7.5625 * u * u + 0.75;
  }
  ;
  var $85 = x < 2.5 / 2.75;
  if ($85) {
    var u = x - 2.25 / 2.75;
    return 7.5625 * u * u + 0.9375;
  }
  ;
  var u = x - 2.625 / 2.75;
  return 7.5625 * u * u + 0.984375;
}, "easeOutBounce");
var easeOutBack = /* @__PURE__ */ __name(function(overshoot) {
  return function(t) {
    var u = clampF(t)(0)(1) - 1;
    var c1 = maxF(0)(overshoot);
    var c3 = c1 + 1;
    return 1 + c3 * u * u * u + c1 * u * u;
  };
}, "easeOutBack");
var easeLinear = /* @__PURE__ */ __name(function(t) {
  return clampF(t)(0)(1);
}, "easeLinear");
var cubicBezierSample = /* @__PURE__ */ __name(function(p1) {
  return function(p2) {
    return function(s) {
      var c = 3 * p1;
      var b = 3 * p2 - 6 * p1;
      var a = 3 * p1 - 3 * p2 + 1;
      return ((a * s + b) * s + c) * s;
    };
  };
}, "cubicBezierSample");
var cubicBezierDeriv = /* @__PURE__ */ __name(function(p1) {
  return function(p2) {
    return function(s) {
      var c = 3 * p1;
      var b = 3 * p2 - 6 * p1;
      var a = 3 * p1 - 3 * p2 + 1;
      return (3 * a * s + 2 * b) * s + c;
    };
  };
}, "cubicBezierDeriv");
var cubicBezier1D = /* @__PURE__ */ __name(function(x1) {
  return function(y1) {
    return function(x2) {
      return function(y2) {
        return function(t) {
          var x = clampF(t)(0)(1);
          var step = /* @__PURE__ */ __name(function(s) {
            var err = cubicBezierSample(x1)(x2)(s) - x;
            var d = cubicBezierDeriv(x1)(x2)(s);
            var $88 = abs2(d) > 1e-4;
            if ($88) {
              return clampF(s - err / d)(0)(1);
            }
            ;
            return s;
          }, "step");
          var s1 = step(x);
          var s2 = step(s1);
          var s3 = step(s2);
          var s4 = step(s3);
          return cubicBezierSample(y1)(y2)(s4);
        };
      };
    };
  };
}, "cubicBezier1D");
var aaFill = /* @__PURE__ */ __name(function(d) {
  return function(aaWidth) {
    var w = maxF(2e-4)(aaWidth);
    return 1 - smoothstep(-w)(w)(d);
  };
}, "aaFill");
var aaStroke = /* @__PURE__ */ __name(function(d) {
  return function(halfW) {
    return function(aaWidth) {
      return aaFill(abs2(d) - halfW)(aaWidth);
    };
  };
}, "aaStroke");

// demo/motion-studio/output/Purwgsl.Mat/index.js
var Mat2 = /* @__PURE__ */ (function() {
  function Mat22(value0, value1) {
    this.value0 = value0;
    this.value1 = value1;
  }
  __name(Mat22, "Mat2");
  ;
  Mat22.create = function(value0) {
    return function(value1) {
      return new Mat22(value0, value1);
    };
  };
  return Mat22;
})();
var rot2 = /* @__PURE__ */ __name(function(a) {
  var s = sin2(a);
  var c = cos2(a);
  return new Mat2(vec2(c)(s), vec2(0 - s)(c));
}, "rot2");
var mulMat2Vec2 = /* @__PURE__ */ __name(function(v) {
  return function(v1) {
    return add2(scale2(v1.value0)(v.value0))(scale2(v1.value1)(v.value1));
  };
}, "mulMat2Vec2");
var mat2 = /* @__PURE__ */ (function() {
  return Mat2.create;
})();

// demo/motion-studio/output/Data.EuclideanRing/foreign.js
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

// demo/motion-studio/output/Data.CommutativeRing/index.js
var commutativeRingInt = {
  Ring0: /* @__PURE__ */ __name(function() {
    return ringInt;
  }, "Ring0")
};

// demo/motion-studio/output/Data.EuclideanRing/index.js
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

// demo/motion-studio/output/Purwgsl.Texture/index.js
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

// demo/motion-studio/output/MotionStudio/index.js
var TransCrossDissolve = /* @__PURE__ */ (function() {
  function TransCrossDissolve2() {
  }
  __name(TransCrossDissolve2, "TransCrossDissolve");
  ;
  TransCrossDissolve2.value = new TransCrossDissolve2();
  return TransCrossDissolve2;
})();
var TransWipe = /* @__PURE__ */ (function() {
  function TransWipe2(value0, value1) {
    this.value0 = value0;
    this.value1 = value1;
  }
  __name(TransWipe2, "TransWipe");
  ;
  TransWipe2.create = function(value0) {
    return function(value1) {
      return new TransWipe2(value0, value1);
    };
  };
  return TransWipe2;
})();
var TransZoomBlur = /* @__PURE__ */ (function() {
  function TransZoomBlur2(value0) {
    this.value0 = value0;
  }
  __name(TransZoomBlur2, "TransZoomBlur");
  ;
  TransZoomBlur2.create = function(value0) {
    return new TransZoomBlur2(value0);
  };
  return TransZoomBlur2;
})();
var TransSplitReveal = /* @__PURE__ */ (function() {
  function TransSplitReveal2(value0) {
    this.value0 = value0;
  }
  __name(TransSplitReveal2, "TransSplitReveal");
  ;
  TransSplitReveal2.create = function(value0) {
    return new TransSplitReveal2(value0);
  };
  return TransSplitReveal2;
})();
var TransIris = /* @__PURE__ */ (function() {
  function TransIris2() {
  }
  __name(TransIris2, "TransIris");
  ;
  TransIris2.value = new TransIris2();
  return TransIris2;
})();
var NoMask = /* @__PURE__ */ (function() {
  function NoMask2() {
  }
  __name(NoMask2, "NoMask");
  ;
  NoMask2.value = new NoMask2();
  return NoMask2;
})();
var RevealWipe = /* @__PURE__ */ (function() {
  function RevealWipe2(value0, value1) {
    this.value0 = value0;
    this.value1 = value1;
  }
  __name(RevealWipe2, "RevealWipe");
  ;
  RevealWipe2.create = function(value0) {
    return function(value1) {
      return new RevealWipe2(value0, value1);
    };
  };
  return RevealWipe2;
})();
var CircleIris = /* @__PURE__ */ (function() {
  function CircleIris2(value0) {
    this.value0 = value0;
  }
  __name(CircleIris2, "CircleIris");
  ;
  CircleIris2.create = function(value0) {
    return new CircleIris2(value0);
  };
  return CircleIris2;
})();
var RoundedFrame = /* @__PURE__ */ (function() {
  function RoundedFrame2(value0) {
    this.value0 = value0;
  }
  __name(RoundedFrame2, "RoundedFrame");
  ;
  RoundedFrame2.create = function(value0) {
    return new RoundedFrame2(value0);
  };
  return RoundedFrame2;
})();
var GradientBackdrop = /* @__PURE__ */ (function() {
  function GradientBackdrop2(value0, value1, value2) {
    this.value0 = value0;
    this.value1 = value1;
    this.value2 = value2;
  }
  __name(GradientBackdrop2, "GradientBackdrop");
  ;
  GradientBackdrop2.create = function(value0) {
    return function(value1) {
      return function(value2) {
        return new GradientBackdrop2(value0, value1, value2);
      };
    };
  };
  return GradientBackdrop2;
})();
var FrostedGlassCard = /* @__PURE__ */ (function() {
  function FrostedGlassCard2(value0, value1, value2) {
    this.value0 = value0;
    this.value1 = value1;
    this.value2 = value2;
  }
  __name(FrostedGlassCard2, "FrostedGlassCard");
  ;
  FrostedGlassCard2.create = function(value0) {
    return function(value1) {
      return function(value2) {
        return new FrostedGlassCard2(value0, value1, value2);
      };
    };
  };
  return FrostedGlassCard2;
})();
var VectorPill = /* @__PURE__ */ (function() {
  function VectorPill2(value0, value1) {
    this.value0 = value0;
    this.value1 = value1;
  }
  __name(VectorPill2, "VectorPill");
  ;
  VectorPill2.create = function(value0) {
    return function(value1) {
      return new VectorPill2(value0, value1);
    };
  };
  return VectorPill2;
})();
var VectorArc = /* @__PURE__ */ (function() {
  function VectorArc2(value0, value1, value2) {
    this.value0 = value0;
    this.value1 = value1;
    this.value2 = value2;
  }
  __name(VectorArc2, "VectorArc");
  ;
  VectorArc2.create = function(value0) {
    return function(value1) {
      return function(value2) {
        return new VectorArc2(value0, value1, value2);
      };
    };
  };
  return VectorArc2;
})();
var VectorCurve = /* @__PURE__ */ (function() {
  function VectorCurve2(value0, value1, value2) {
    this.value0 = value0;
    this.value1 = value1;
    this.value2 = value2;
  }
  __name(VectorCurve2, "VectorCurve");
  ;
  VectorCurve2.create = function(value0) {
    return function(value1) {
      return function(value2) {
        return new VectorCurve2(value0, value1, value2);
      };
    };
  };
  return VectorCurve2;
})();
var MsdfTextQuad = /* @__PURE__ */ (function() {
  function MsdfTextQuad2(value0, value1) {
    this.value0 = value0;
    this.value1 = value1;
  }
  __name(MsdfTextQuad2, "MsdfTextQuad");
  ;
  MsdfTextQuad2.create = function(value0) {
    return function(value1) {
      return new MsdfTextQuad2(value0, value1);
    };
  };
  return MsdfTextQuad2;
})();
var MediaCard = /* @__PURE__ */ (function() {
  function MediaCard2(value0, value1) {
    this.value0 = value0;
    this.value1 = value1;
  }
  __name(MediaCard2, "MediaCard");
  ;
  MediaCard2.create = function(value0) {
    return function(value1) {
      return new MediaCard2(value0, value1);
    };
  };
  return MediaCard2;
})();
var EaseLinear = /* @__PURE__ */ (function() {
  function EaseLinear2() {
  }
  __name(EaseLinear2, "EaseLinear");
  ;
  EaseLinear2.value = new EaseLinear2();
  return EaseLinear2;
})();
var EaseCubicBezier = /* @__PURE__ */ (function() {
  function EaseCubicBezier2(value0) {
    this.value0 = value0;
  }
  __name(EaseCubicBezier2, "EaseCubicBezier");
  ;
  EaseCubicBezier2.create = function(value0) {
    return new EaseCubicBezier2(value0);
  };
  return EaseCubicBezier2;
})();
var EaseSpring = /* @__PURE__ */ (function() {
  function EaseSpring2(value0, value1) {
    this.value0 = value0;
    this.value1 = value1;
  }
  __name(EaseSpring2, "EaseSpring");
  ;
  EaseSpring2.create = function(value0) {
    return function(value1) {
      return new EaseSpring2(value0, value1);
    };
  };
  return EaseSpring2;
})();
var EaseBack = /* @__PURE__ */ (function() {
  function EaseBack2(value0) {
    this.value0 = value0;
  }
  __name(EaseBack2, "EaseBack");
  ;
  EaseBack2.create = function(value0) {
    return new EaseBack2(value0);
  };
  return EaseBack2;
})();
var EaseBounce = /* @__PURE__ */ (function() {
  function EaseBounce2() {
  }
  __name(EaseBounce2, "EaseBounce");
  ;
  EaseBounce2.value = new EaseBounce2();
  return EaseBounce2;
})();
var BlendNormal = /* @__PURE__ */ (function() {
  function BlendNormal2() {
  }
  __name(BlendNormal2, "BlendNormal");
  ;
  BlendNormal2.value = new BlendNormal2();
  return BlendNormal2;
})();
var BlendAdd = /* @__PURE__ */ (function() {
  function BlendAdd2() {
  }
  __name(BlendAdd2, "BlendAdd");
  ;
  BlendAdd2.value = new BlendAdd2();
  return BlendAdd2;
})();
var BlendScreen = /* @__PURE__ */ (function() {
  function BlendScreen2() {
  }
  __name(BlendScreen2, "BlendScreen");
  ;
  BlendScreen2.value = new BlendScreen2();
  return BlendScreen2;
})();
var BlendMultiply = /* @__PURE__ */ (function() {
  function BlendMultiply2() {
  }
  __name(BlendMultiply2, "BlendMultiply");
  ;
  BlendMultiply2.value = new BlendMultiply2();
  return BlendMultiply2;
})();
var vsLayer = /* @__PURE__ */ __name(function(params) {
  return function(layers) {
    return function(iid) {
      return function(v) {
        var l = index(layers)(iid);
        var vis = (function() {
          var $18 = l.alpha <= 2e-3;
          if ($18) {
            return 0;
          }
          ;
          return 1;
        })();
        var halfW = l.size.value0 * params.aspect;
        var localM = vec2(v.pos.value0 * 2 * halfW)(v.pos.value1 * 2 * l.size.value1);
        var rotM = mulMat2Vec2(rot2(l.rot))(localM);
        var ndcX = l.pos.value0 + rotM.value0 / maxF(0.1)(params.aspect) * vis;
        var screenU = ndcX * 0.5 + 0.5;
        var ndcY = l.pos.value1 + rotM.value1 * vis;
        var screenV = 0.5 - ndcY * 0.5;
        return {
          clipPos: vec4(ndcX)(ndcY)(0)(1),
          localUv: v.uv,
          screenUv: vec2(screenU)(screenV),
          localMetric: localM,
          halfMetric: vec2(halfW)(l.size.value1),
          layerIdx: iid,
          alpha: l.alpha,
          animU: l.animU,
          maskU: l.maskU
        };
      };
    };
  };
}, "vsLayer");
var shadeVectorCurve = /* @__PURE__ */ __name(function(localUv) {
  return function(localM) {
    return function(halfM) {
      return function(colA) {
        return function(colB) {
          return function(ctrlOff) {
            return function(endOff) {
              return function(thick) {
                return function(animU) {
                  var quadFade = smoothstep(0)(0.14)(minF(minF(localUv.value0)(1 - localUv.value0))(minF(localUv.value1)(1 - localUv.value1)));
                  var prog = clampF(animU)(0)(1);
                  var reveal = 1 - smoothstep(prog - 0.015)(prog + 0.012)(localUv.value0);
                  var sparkVis = smoothstep(0.02)(0.1)(prog);
                  var omp = 1 - prog;
                  var p0 = vec2(-halfM.value0 * 0.88)(-halfM.value1 * 0.55);
                  var p1 = vec2(ctrlOff.value0 * halfM.value0)(ctrlOff.value1 * halfM.value1);
                  var p2 = vec2(endOff.value0 * halfM.value0)(endOff.value1 * halfM.value1);
                  var tipX = omp * omp * p0.value0 + 2 * omp * prog * p1.value0 + prog * prog * p2.value0;
                  var tipY = omp * omp * p0.value1 + 2 * omp * prog * p1.value1 + prog * prog * p2.value1;
                  var tipD = length2(sub2(localM)(vec2(tipX)(tipY)));
                  var sparkCore = exp2(-tipD * 52) * 0.95 * sparkVis;
                  var sparkHalo = exp2(-tipD * 18) * 0.5 * sparkVis * quadFade;
                  var d = sdQuadBezier(localM)(p0)(p1)(p2);
                  var glowA = exp2(-maxF(0)(d) * 32) * 0.42 * reveal * quadFade;
                  var strokeA = aaFill(d - thick)(14e-4) * reveal;
                  var outA = clampF(maxF(maxF(strokeA)(glowA))(maxF(sparkCore)(sparkHalo * 0.7)))(0)(1);
                  var coreA = aaFill(d - thick * 0.36)(2e-3) * reveal;
                  var cB = vec3(colB.value0)(colB.value1)(colB.value2);
                  var cA = vec3(colA.value0)(colA.value1)(colA.value2);
                  var rgb = add3(add3(mix3(cA)(cB)(localUv.value0))(scale3(coreA * 0.42 + sparkCore)(vec3(1)(1)(1))))(scale3(sparkHalo)(cB));
                  return vec4(rgb.value0)(rgb.value1)(rgb.value2)(outA);
                };
              };
            };
          };
        };
      };
    };
  };
}, "shadeVectorCurve");
var shadeVectorArc = /* @__PURE__ */ __name(function(localM) {
  return function(colA) {
    return function(colB) {
      return function(radius) {
        return function(thick) {
          return function(sweepFrac) {
            return function(animU) {
              var pStart = vec2(0)(radius);
              var maxAng = clampF(sweepFrac * clampF(animU)(0)(1))(1e-3)(0.999) * tau2;
              var pEnd = vec2(sin2(maxAng) * radius)(cos2(maxAng) * radius);
              var tipD = length2(sub2(localM)(pEnd));
              var tipCore = exp2(-tipD * 58) * 0.85 * (function() {
                var $115 = animU > 0.05;
                if ($115) {
                  return 1;
                }
                ;
                return 0;
              })();
              var tipHalo = exp2(-tipD * 16) * 0.5 * (function() {
                var $116 = animU > 0.05;
                if ($116) {
                  return 1;
                }
                ;
                return 0;
              })();
              var distR = length2(localM);
              var tickBand = aaFill(abs2(distR - (radius + thick * 1.45)) - 4e-3)(14e-4);
              var dTrack = sdRing(localM)(radius)(thick);
              var trackA = aaFill(dTrack)(14e-4) * 0.22;
              var capStart = aaFill(sdCircle(sub2(localM)(pStart))(thick))(14e-4);
              var capEnd = aaFill(sdCircle(sub2(localM)(pEnd))(thick))(14e-4);
              var cB = vec3(colB.value0)(colB.value1)(colB.value2);
              var cA = vec3(colA.value0)(colA.value1)(colA.value2);
              var ang = modF(atan22(localM.value0)(localM.value1) + tau2)(tau2);
              var gradCol = mix3(cA)(cB)(clampF(ang / maxF(0.01)(maxAng))(0)(1));
              var inArc = (function() {
                var $147 = ang <= maxAng;
                if ($147) {
                  return 1;
                }
                ;
                return 0;
              })();
              var arcA = maxF(aaFill(dTrack)(14e-4) * inArc)(maxF(capStart)(capEnd));
              var coreRidge = aaFill(sdRing(localM)(radius)(thick * 0.32))(4e-3) * inArc * 0.28;
              var arcCol = add3(gradCol)(scale3(coreRidge)(vec3(1)(1)(1)));
              var baseRgb = mix3(vec3(0.88)(0.94)(1))(arcCol)(clampF(arcA * 1.25)(0)(1));
              var rgb = add3(add3(baseRgb)(scale3(tipHalo)(cB)))(scale3(tipCore)(vec3(1)(1)(1)));
              var tickWave = smoothstep(0.86)(0.98)(cos2(ang * 24));
              var tickA = tickWave * tickBand * 0.38;
              var outA = maxF(maxF(trackA)(tickA))(maxF(arcA)(maxF(tipHalo * 0.65)(tipCore)));
              return vec4(rgb.value0)(rgb.value1)(rgb.value2)(outA);
            };
          };
        };
      };
    };
  };
}, "shadeVectorArc");
var shadeMsdfText = /* @__PURE__ */ __name(function(atlasTex) {
  return function(clampSmp) {
    return function(localUv) {
      return function(colA) {
        return function(colB) {
          return function(uvRect) {
            return function(pxRange) {
              var cB = vec3(colB.value0)(colB.value1)(colB.value2);
              var cA = vec3(colA.value0)(colA.value1)(colA.value2);
              var baseFill = mix3(cA)(cB)(localUv.value0);
              var fillCol = mix3(baseFill)(vec3(1)(1)(1))(smoothstep(0.7)(0.05)(localUv.value1) * 0.14);
              var av = uvRect.value1 + localUv.value1 * uvRect.value3;
              var au = uvRect.value0 + localUv.value0 * uvRect.value2;
              var s = sample2D(atlasTex)(clampSmp)(vec2(au)(av));
              var msdfRgb = vec3(s.value0)(s.value1)(s.value2);
              var textA = msdfAlpha(msdfRgb)(pxRange);
              var sSh = sample2D(atlasTex)(clampSmp)(vec2(au - uvRect.value2 * 18e-4)(av - uvRect.value3 * 0.011));
              var shRgb = vec3(sSh.value0)(sSh.value1)(sSh.value2);
              var shA = msdfAlpha(shRgb)(pxRange * 0.32) * 0.34;
              var outA = textA + shA * (1 - textA);
              var fgW = textA / maxF(1e-3)(outA);
              var rgb = mix3(vec3(0.015)(0.02)(0.06))(fillCol)(fgW);
              return vec4(rgb.value0)(rgb.value1)(rgb.value2)(outA);
            };
          };
        };
      };
    };
  };
}, "shadeMsdfText");
var shadeMediaCard = /* @__PURE__ */ __name(function(params) {
  return function(mediaTex) {
    return function(clampSmp) {
      return function(localUv) {
        return function(localM) {
          return function(halfM) {
            return function(tintCol) {
              return function(uvRect) {
                return function(cornerR) {
                  var tRgb = vec3(tintCol.value0)(tintCol.value1)(tintCol.value2);
                  var vign = 1 - smoothstep(0.55)(1)(localUv.value1) * 0.28;
                  var kbT = clampF(params.slideTime / maxF(0.5)(params.slideDuration))(0)(1);
                  var zoom = 1 - kbT * 0.11;
                  var hw = maxF(0.01)(halfM.value0);
                  var hh = maxF(0.01)(halfM.value1);
                  var d = sdRoundedBox(localM)(halfM)(cornerR);
                  var maskA = aaFill(d)(18e-4);
                  var cardAspect = hw / hh;
                  var scaleU = (function() {
                    var $305 = cardAspect < 1;
                    if ($305) {
                      return cardAspect;
                    }
                    ;
                    return 1;
                  })();
                  var ku = uvRect.value0 + ((localUv.value0 - 0.5) * zoom * scaleU + 0.5 + (kbT - 0.5) * 0.04) * uvRect.value2;
                  var scaleV = (function() {
                    var $306 = cardAspect > 1;
                    if ($306) {
                      return 1 / cardAspect;
                    }
                    ;
                    return 1;
                  })();
                  var kv = uvRect.value1 + ((localUv.value1 - 0.5) * zoom * scaleV + 0.5) * uvRect.value3;
                  var s = sample2D(mediaTex)(clampSmp)(vec2(clampF(ku)(2e-3)(0.998))(clampF(kv)(2e-3)(0.998)));
                  var mRgb = vec3(s.value0)(s.value1)(s.value2);
                  var border = aaStroke(d + 22e-4)(22e-4)(15e-4) * 0.42;
                  var rgb = add3(scale3(vign)(mix3(mRgb)(vec3(mRgb.value0 * tRgb.value0)(mRgb.value1 * tRgb.value1)(mRgb.value2 * tRgb.value2))(0.18)))(scale3(border)(vec3(1)(1)(1)));
                  return vec4(rgb.value0)(rgb.value1)(rgb.value2)(maskA);
                };
              };
            };
          };
        };
      };
    };
  };
}, "shadeMediaCard");
var shadeGlassCard = /* @__PURE__ */ __name(function(params) {
  return function(blurTex) {
    return function(clampSmp) {
      return function(screenUv) {
        return function(localM) {
          return function(halfM) {
            return function(tintCol) {
              return function(cornerR) {
                return function(borderW) {
                  return function(borderCol) {
                    var tRgb = vec3(tintCol.value0)(tintCol.value1)(tintCol.value2);
                    var sweepPos = modF(params.slideTime * 0.42 + 0.35)(2.4) - 1.2;
                    var ry = clampF(screenUv.value1 + localM.value1 * 55e-4)(2e-3)(0.998);
                    var rx = clampF(screenUv.value0 + localM.value0 * 55e-4)(2e-3)(0.998);
                    var sR = sample2D(blurTex)(clampSmp)(vec2(rx)(ry));
                    var hw = maxF(0.05)(halfM.value0);
                    var nx = localM.value0 / hw;
                    var hh = maxF(0.05)(halfM.value1);
                    var ny = localM.value1 / hh;
                    var rimCatch = smoothstep(-0.25)(1)(ny * 0.72 - nx * 0.32);
                    var topSheen = smoothstep(0.1)(1)(ny) * 0.17;
                    var gy = clampF(screenUv.value1 + localM.value1 * 4e-3)(2e-3)(0.998);
                    var gx = clampF(screenUv.value0 + localM.value0 * 4e-3)(2e-3)(0.998);
                    var sG = sample2D(blurTex)(clampSmp)(vec2(gx)(gy));
                    var edgeFade = smoothstep(0)(0.12)(minF(1 - abs2(nx))(1 - abs2(ny)));
                    var diag = nx * 0.65 - ny * 0.35;
                    var shimmer = exp2(-(diag - sweepPos) * (diag - sweepPos) * 18) * 0.11;
                    var d = sdRoundedBox(localM)(halfM)(cornerR);
                    var dd = maxF(0)(d);
                    var fillA = aaFill(d)(14e-4);
                    var shadowA = (1 - smoothstep(0)(0.045)(dd)) * 0.28 * edgeFade * (1 - fillA);
                    var outA = fillA + shadowA * (1 - fillA);
                    var fgW = fillA / maxF(1e-3)(outA);
                    var innerGlow = exp2(-maxF(0)(-d) * 22) * 0.1;
                    var by = clampF(screenUv.value1 + localM.value1 * 25e-4)(2e-3)(0.998);
                    var bx = clampF(screenUv.value0 + localM.value0 * 25e-4)(2e-3)(0.998);
                    var sB = sample2D(blurTex)(clampSmp)(vec2(bx)(by));
                    var bw = maxF(18e-4)(borderW * 0.48);
                    var borderMask = aaStroke(d + bw * 0.5)(bw * 0.5)(12e-4);
                    var bgRgb = vec3(sR.value0)(sG.value1)(sB.value2);
                    var frostedBase = mix3(bgRgb)(tRgb)(tintCol.value3);
                    var bRgb = vec3(borderCol.value0)(borderCol.value1)(borderCol.value2);
                    var rimBoost = clampF(borderCol.value3 * (0.72 + rimCatch * 0.95))(0)(1);
                    var accRgb = vec3(params.brandAccent.value0)(params.brandAccent.value1)(params.brandAccent.value2);
                    var frosted = add3(add3(frostedBase)(scale3(topSheen + shimmer)(vec3(1)(1)(1))))(scale3(innerGlow)(accRgb));
                    var rimCol = mix3(bRgb)(mix3(vec3(1)(1)(1))(accRgb)(0.35))(rimCatch);
                    var rgb = mix3(frosted)(rimCol)(borderMask * rimBoost);
                    var outRgb = mix3(vec3(0.015)(0.02)(0.06))(rgb)(fgW);
                    return vec4(outRgb.value0)(outRgb.value1)(outRgb.value2)(outA);
                  };
                };
              };
            };
          };
        };
      };
    };
  };
}, "shadeGlassCard");
var shadeBackdrop = /* @__PURE__ */ __name(function(params) {
  return function(patTex) {
    return function(repSmp) {
      return function(screenUv) {
        return function(colA) {
          return function(colB) {
            return function(waveAmp) {
              var w1 = sin2(screenUv.value0 * 3.2 + params.globalTime * 0.58) * cos2(screenUv.value1 * 2.5 - params.globalTime * 0.44) * waveAmp;
              var w2 = cos2((screenUv.value0 - screenUv.value1) * 3.9 + params.globalTime * 0.48) * waveAmp * 0.68;
              var w3 = sin2((screenUv.value0 + screenUv.value1) * 2.2 - params.globalTime * 0.35) * waveAmp * 0.45;
              var pri = vec3(params.brandPrimary.value0)(params.brandPrimary.value1)(params.brandPrimary.value2);
              var patUv = vec2(screenUv.value0 * 9 * params.aspect + params.globalTime * 0.04)(screenUv.value1 * 9 - params.globalTime * 0.028);
              var patS = sample2D(patTex)(repSmp)(patUv);
              var patLuma = patS.value3 * 0.085;
              var o3y = 0.48 + cos2(params.globalTime * 0.31 + 0.8) * 0.16;
              var o3x = 0.5 + sin2(params.globalTime * 0.28 + 1.4) * 0.26;
              var o2y = 0.78 + sin2(params.globalTime * 0.4) * 0.11;
              var o2x = 0.22 + cos2(params.globalTime * 0.34) * 0.14;
              var o1y = 0.24 + cos2(params.globalTime * 0.36) * 0.11;
              var o1x = 0.76 + sin2(params.globalTime * 0.42) * 0.14;
              var gradT = clampF(screenUv.value0 * 0.52 + screenUv.value1 * 0.48 + w1 + w2 + w3)(0)(1);
              var d3 = length2(vec2((screenUv.value0 - o3x) * params.aspect)(screenUv.value1 - o3y));
              var g3 = exp2(-d3 * d3 * 4.5) * 0.18;
              var d2 = length2(vec2((screenUv.value0 - o2x) * params.aspect)(screenUv.value1 - o2y));
              var g2 = exp2(-d2 * d2 * 2.6) * (0.38 + params.beatPulse * 0.12);
              var d1 = length2(vec2((screenUv.value0 - o1x) * params.aspect)(screenUv.value1 - o1y));
              var g1 = exp2(-d1 * d1 * 2.9) * (0.42 + params.beatPulse * 0.16);
              var cB = vec3(colB.value0)(colB.value1)(colB.value2);
              var cA = vec3(colA.value0)(colA.value1)(colA.value2);
              var beamPos = modF(params.globalTime * 0.14)(1.8) - 0.4;
              var beamDist = abs2(screenUv.value0 * 0.72 + screenUv.value1 * 0.28 - beamPos);
              var beam = exp2(-beamDist * beamDist * 26) * 0.11;
              var base = mix3(cA)(cB)(gradT);
              var b2y = modF(0.62 - params.globalTime * 0.035 + 10)(1);
              var b2x = modF(0.82 - params.globalTime * 0.018 + 10)(1);
              var b2d = abs2(length2(vec2((screenUv.value0 - b2x) * params.aspect)(screenUv.value1 - b2y)) - 0.022);
              var b2g = exp2(-b2d * 110) * 0.14;
              var b1y = modF(0.85 - params.globalTime * 0.042 + 10)(1);
              var b1x = modF(0.18 + params.globalTime * 0.025)(1);
              var b1d = abs2(length2(vec2((screenUv.value0 - b1x) * params.aspect)(screenUv.value1 - b1y)) - 0.032);
              var b1g = exp2(-b1d * 95) * 0.16;
              var acc = vec3(params.brandAccent.value0)(params.brandAccent.value1)(params.brandAccent.value2);
              var orbs = add3(add3(scale3(g1)(acc))(scale3(g2)(pri)))(scale3(g3 + beam + b1g + b2g)(mix3(acc)(vec3(1)(1)(1))(0.55)));
              var rgb = add3(add3(base)(orbs))(scale3(patLuma)(vec3(1)(1)(1)));
              return vec4(rgb.value0)(rgb.value1)(rgb.value2)(1);
            };
          };
        };
      };
    };
  };
}, "shadeBackdrop");
var sampleRgb = /* @__PURE__ */ __name(function(tex) {
  return function(smp) {
    return function(u) {
      return function(v) {
        var s = sample2D(tex)(smp)(vec2(clampF(u)(2e-3)(0.998))(clampF(v)(2e-3)(0.998)));
        return vec3(s.value0)(s.value1)(s.value2);
      };
    };
  };
}, "sampleRgb");
var fsTransition = /* @__PURE__ */ __name(function(params) {
  return function(texA) {
    return function(texB) {
      return function(smp) {
        return function(uv) {
          var vy = uv.value1 * 2 - 1;
          var vx = uv.value0 * 2 - 1;
          var vign = 1 - (vx * vx * 0.35 + vy * vy * 0.48) * 0.1;
          var p = clampF(params.progress)(0)(1);
          var dither = (fract(sin2(uv.value0 * 1298.98 + uv.value1 * 7823.3) * 43758.5453) - 0.5) / 255;
          var ditherV = vec3(dither)(dither)(dither);
          var colB = sampleRgb(texB)(smp)(uv.value0)(uv.value1);
          var colA = sampleRgb(texA)(smp)(uv.value0)(uv.value1);
          var acc = vec3(params.accentColor.value0)(params.accentColor.value1)(params.accentColor.value2);
          var blended = (function() {
            var $577 = p <= 1e-3;
            if ($577) {
              return colA;
            }
            ;
            var $578 = p >= 0.999;
            if ($578) {
              return colB;
            }
            ;
            if (params.transition instanceof TransCrossDissolve) {
              return mix3(colA)(colB)(smoothstep(0)(1)(p));
            }
            ;
            if (params.transition instanceof TransWipe) {
              var proj = (uv.value0 - 0.5) * cos2(params.transition.value0) + (uv.value1 - 0.5) * sin2(params.transition.value0) + 0.5;
              var pe = cubicBezier1D(0.65)(0)(0.35)(1)(p);
              var env = sin2(p * pi2);
              var edge = pe * 1.35 - 0.175;
              var m = 1 - smoothstep(edge - 0.032)(edge + 0.032)(proj);
              var streak = exp2(-abs2(proj - edge) * 22) * params.transition.value1 * env;
              var core = exp2(-abs2(proj - edge) * 85) * 0.65 * env;
              return add3(add3(mix3(colA)(colB)(m))(scale3(streak)(acc)))(scale3(core)(vec3(1)(1)(1)));
            }
            ;
            if (params.transition instanceof TransZoomBlur) {
              var pe = cubicBezier1D(0.72)(0)(0.28)(1)(p);
              var env = sin2(p * pi2);
              var flash = pow3(env)(3) * 0.16;
              var blurAmt = env * params.transition.value0 * 0.048;
              var du = (uv.value0 - 0.5) * blurAmt;
              var dv = (uv.value1 - 0.5) * blurAmt;
              var b2 = sampleRgb(texB)(smp)(uv.value0 + du * 2.1)(uv.value1 + dv * 2.1);
              var b1 = sampleRgb(texB)(smp)(uv.value0 + du * 0.7)(uv.value1 + dv * 0.7);
              var b0 = sampleRgb(texB)(smp)(uv.value0 + du * 1.3)(uv.value1 + dv * 1.3);
              var zB = vec3(b2.value0)(b0.value1)(b1.value2);
              var a2 = sampleRgb(texA)(smp)(uv.value0 - du * 2.1)(uv.value1 - dv * 2.1);
              var a1 = sampleRgb(texA)(smp)(uv.value0 - du * 0.7)(uv.value1 - dv * 0.7);
              var a0 = sampleRgb(texA)(smp)(uv.value0 - du * 1.3)(uv.value1 - dv * 1.3);
              var zA = vec3(a2.value0)(a0.value1)(a1.value2);
              return add3(mix3(zA)(zB)(pe))(scale3(flash)(acc));
            }
            ;
            if (params.transition instanceof TransSplitReveal) {
              var pe = cubicBezier1D(0.76)(0)(0.24)(1)(p);
              var door = pe * 0.56;
              var shiftV = (function() {
                var $607 = uv.value1 < 0.5;
                if ($607) {
                  return uv.value1 + door * 0.35;
                }
                ;
                return uv.value1 - door * 0.35;
              })();
              var slideA = sampleRgb(texA)(smp)(uv.value0)(shiftV);
              var distY = abs2(uv.value1 - 0.5);
              var inB = 1 - smoothstep(door - 0.012)(door + 0.012)(distY);
              var rim = exp2(-abs2(distY - door) * 42) * params.transition.value0 * sin2(p * pi2);
              return add3(mix3(slideA)(colB)(inB))(scale3(rim)(acc));
            }
            ;
            if (params.transition instanceof TransIris) {
              var pe = cubicBezier1D(0.68)(0)(0.32)(1)(p);
              var maxR = sqrt2(0.25 * params.aspect * params.aspect + 0.25) + 0.05;
              var dy = uv.value1 - 0.5;
              var dx = (uv.value0 - 0.5) * params.aspect;
              var r = sqrt2(dx * dx + dy * dy);
              var curR = pe * maxR;
              var inB = 1 - smoothstep(curR - 0.018)(curR + 0.018)(r);
              var ring = exp2(-abs2(r - curR) * 34) * 0.65 * sin2(p * pi2);
              return add3(mix3(colA)(colB)(inB))(scale3(ring)(acc));
            }
            ;
            throw new Error("Failed pattern match at MotionStudio (line 693, column 9 - line 753, column 58): " + [params.transition.constructor.name]);
          })();
          var vCol = scale3(vign)(blended);
          var luma = vCol.value0 * 0.299 + vCol.value1 * 0.587 + vCol.value2 * 0.114;
          var punch = 1 + smoothstep(0.45)(1)(luma) * 0.08;
          var graded = clamp3(add3(scale3(punch)(vCol))(ditherV))(vec3(0)(0)(0))(vec3(1)(1)(1));
          return vec4(graded.value0)(graded.value1)(graded.value2)(1);
        };
      };
    };
  };
}, "fsTransition");
var fsKawaseBlur = /* @__PURE__ */ __name(function(params) {
  return function(srcTex) {
    return function(smp) {
      return function(uv) {
        var dy = params.texelSize.value1 * (params.offset + 0.5);
        var dx = params.texelSize.value0 * (params.offset + 0.5);
        var c4 = sampleRgb(srcTex)(smp)(uv.value0 + dx)(uv.value1 + dy);
        var c3 = sampleRgb(srcTex)(smp)(uv.value0 - dx)(uv.value1 + dy);
        var c2 = sampleRgb(srcTex)(smp)(uv.value0 + dx)(uv.value1 - dy);
        var c1 = sampleRgb(srcTex)(smp)(uv.value0 - dx)(uv.value1 - dy);
        var c0 = sampleRgb(srcTex)(smp)(uv.value0)(uv.value1);
        var avg = add3(scale3(0.2)(c0))(scale3(0.2)(add3(add3(c1)(c2))(add3(c3)(c4))));
        return vec4(avg.value0)(avg.value1)(avg.value2)(1);
      };
    };
  };
}, "fsKawaseBlur");
var evalLayerMask = /* @__PURE__ */ __name(function(mask) {
  return function(localUv) {
    return function(localM) {
      return function(halfM) {
        return function(maskU) {
          if (mask instanceof NoMask) {
            return 1;
          }
          ;
          if (mask instanceof RevealWipe) {
            var v = localUv.value1 - 0.5;
            var u = localUv.value0 - 0.5;
            var proj = u * cos2(mask.value0) + v * sin2(mask.value0) + 0.5;
            var f = maxF(8e-3)(mask.value1);
            var edge = maskU * 1.15 - 0.06;
            return 1 - smoothstep(edge - f)(edge + f)(proj);
          }
          ;
          if (mask instanceof CircleIris) {
            var maxR = sqrt2(halfM.value0 * halfM.value0 + halfM.value1 * halfM.value1) + 0.05;
            var curR = maskU * maxR;
            var d = sdCircle(localM)(curR);
            return aaFill(d)(maxF(8e-3)(mask.value0));
          }
          ;
          if (mask instanceof RoundedFrame) {
            var d = sdRoundedBox(localM)(halfM)(mask.value0);
            return aaFill(d)(2e-3);
          }
          ;
          throw new Error("Failed pattern match at MotionStudio (line 288, column 49 - line 312, column 22): " + [mask.constructor.name]);
        };
      };
    };
  };
}, "evalLayerMask");
var fsLayer = /* @__PURE__ */ __name(function(params) {
  return function(layers) {
    return function(msdfTex) {
      return function(mediaTex) {
        return function(blurTex) {
          return function(clampSmp) {
            return function(repeatSmp) {
              return function(v) {
                var l = index(layers)(v.layerIdx);
                var maskCov = evalLayerMask(l.mask)(v.localUv)(v.localMetric)(v.halfMetric)(v.maskU);
                var raw = (function() {
                  if (l.kind instanceof GradientBackdrop) {
                    return shadeBackdrop(params)(mediaTex)(repeatSmp)(v.screenUv)(l.kind.value0)(l.kind.value1)(l.kind.value2);
                  }
                  ;
                  if (l.kind instanceof FrostedGlassCard) {
                    return shadeGlassCard(params)(blurTex)(clampSmp)(v.screenUv)(v.localMetric)(v.halfMetric)(l.colorA)(l.kind.value0)(l.kind.value1)(l.kind.value2);
                  }
                  ;
                  if (l.kind instanceof VectorPill) {
                    var sheen = smoothstep(0.55)(0)(v.localUv.value1) * 0.2;
                    var d = sdRoundedBox(v.localMetric)(v.halfMetric)(l.kind.value0);
                    var fillA = aaFill(d)(14e-4);
                    var glowA = exp2(-maxF(0)(d) * 34) * 0.22 * (1 - fillA);
                    var outA = fillA + glowA * (1 - fillA);
                    var fgW = fillA / maxF(1e-3)(outA);
                    var cB = vec3(l.colorB.value0)(l.colorB.value1)(l.colorB.value2);
                    var cA = vec3(l.colorA.value0)(l.colorA.value1)(l.colorA.value2);
                    var grad = mix3(cA)(cB)(v.localUv.value0 * 0.65 + (1 - v.localUv.value1) * 0.35);
                    var borderM = (function() {
                      var $717 = l.kind.value1 > 8e-4;
                      if ($717) {
                        return aaStroke(d + l.kind.value1 * 0.32)(l.kind.value1 * 0.32)(12e-4);
                      }
                      ;
                      return 0;
                    })();
                    var pillCol = mix3(add3(grad)(scale3(sheen)(vec3(1)(1)(1))))(vec3(1)(1)(1))(borderM * 0.58);
                    var rgb = mix3(grad)(pillCol)(fgW);
                    return vec4(rgb.value0)(rgb.value1)(rgb.value2)(outA);
                  }
                  ;
                  if (l.kind instanceof VectorArc) {
                    return shadeVectorArc(v.localMetric)(l.colorA)(l.colorB)(l.kind.value0)(l.kind.value1)(l.kind.value2)(v.animU);
                  }
                  ;
                  if (l.kind instanceof VectorCurve) {
                    return shadeVectorCurve(v.localUv)(v.localMetric)(v.halfMetric)(l.colorA)(l.colorB)(l.kind.value0)(l.kind.value1)(l.kind.value2)(v.animU);
                  }
                  ;
                  if (l.kind instanceof MsdfTextQuad) {
                    return shadeMsdfText(msdfTex)(clampSmp)(v.localUv)(l.colorA)(l.colorB)(l.kind.value0)(l.kind.value1);
                  }
                  ;
                  if (l.kind instanceof MediaCard) {
                    return shadeMediaCard(params)(mediaTex)(clampSmp)(v.localUv)(v.localMetric)(v.halfMetric)(l.colorA)(l.kind.value0)(l.kind.value1);
                  }
                  ;
                  throw new Error("Failed pattern match at MotionStudio (line 583, column 11 - line 621, column 109): " + [l.kind.constructor.name]);
                })();
                var finalA = clampF(raw.value3 * v.alpha * maskCov)(0)(1);
                var boosted = (function() {
                  if (l.blend instanceof BlendNormal) {
                    return vec3(raw.value0)(raw.value1)(raw.value2);
                  }
                  ;
                  if (l.blend instanceof BlendAdd) {
                    return scale3(1.35)(vec3(raw.value0)(raw.value1)(raw.value2));
                  }
                  ;
                  if (l.blend instanceof BlendScreen) {
                    return vec3(1 - (1 - raw.value0) * 0.72)(1 - (1 - raw.value1) * 0.72)(1 - (1 - raw.value2) * 0.72);
                  }
                  ;
                  if (l.blend instanceof BlendMultiply) {
                    return scale3(0.78)(vec3(raw.value0)(raw.value1)(raw.value2));
                  }
                  ;
                  throw new Error("Failed pattern match at MotionStudio (line 628, column 15 - line 632, column 51): " + [l.blend.constructor.name]);
                })();
                return vec4(boosted.value0)(boosted.value1)(boosted.value2)(finalA);
              };
            };
          };
        };
      };
    };
  };
}, "fsLayer");
var evalEasing = /* @__PURE__ */ __name(function(easing) {
  return function(normT) {
    return function(rawElapsed) {
      if (easing instanceof EaseLinear) {
        return easeLinear(normT);
      }
      ;
      if (easing instanceof EaseCubicBezier) {
        return cubicBezier1D(easing.value0.value0)(easing.value0.value1)(easing.value0.value2)(easing.value0.value3)(normT);
      }
      ;
      if (easing instanceof EaseSpring) {
        return evalSpring(easing.value0)(easing.value1)(rawElapsed);
      }
      ;
      if (easing instanceof EaseBack) {
        return easeOutBack(easing.value0)(normT);
      }
      ;
      if (easing instanceof EaseBounce) {
        return easeOutBounce(normT);
      }
      ;
      throw new Error("Failed pattern match at MotionStudio (line 187, column 38 - line 202, column 24): " + [easing.constructor.name]);
    };
  };
}, "evalEasing");
var evalTimeline = /* @__PURE__ */ __name(function(params) {
  return function(layers) {
    return function(idx) {
      var l = index(layers)(idx);
      var outFade = (function() {
        var $800 = l.tOutStart > 0.01 && params.slideTime > l.tOutStart;
        if ($800) {
          return 1 - smoothstep(l.tOutStart)(l.tOutStart + 0.32)(params.slideTime);
        }
        ;
        return 1;
      })();
      var elapsed = params.slideTime - l.tStart;
      var dur = maxF(1e-3)(l.tDur);
      var normIn = clampF(elapsed / dur)(0)(1);
      var uIn = (function() {
        var $801 = elapsed <= 0;
        if ($801) {
          return 0;
        }
        ;
        return evalEasing(l.easing)(normIn)(elapsed);
      })();
      var rawSize = mix2(l.size0)(l.size1)(uIn);
      var curRot = mix(l.rot0)(l.rot1)(uIn);
      var curPos = mix2(l.pos0)(l.pos1)(uIn);
      var beatScale = 1 + params.beatPulse * l.beatReact * 0.06;
      var curSize = scale2(beatScale)(rawSize);
      var alphaFade = mix(l.alpha0)(l.alpha1)(clampF(normIn * 1.45)(0)(1));
      var curAlpha = clampF(alphaFade * outFade)(0)(1);
      var visAlpha = (function() {
        var $802 = elapsed < 0;
        if ($802) {
          return 0;
        }
        ;
        return curAlpha;
      })();
      return {
        pos: curPos,
        size: curSize,
        rot: curRot,
        alpha: visAlpha,
        animU: clampF(uIn)(0)(1.35),
        maskU: clampF(normIn)(0)(1),
        colorA: l.colorA,
        colorB: l.colorB,
        kind: l.kind,
        mask: l.mask,
        blend: l.blend
      };
    };
  };
}, "evalTimeline");
export {
  BlendAdd,
  BlendMultiply,
  BlendNormal,
  BlendScreen,
  CircleIris,
  EaseBack,
  EaseBounce,
  EaseCubicBezier,
  EaseLinear,
  EaseSpring,
  FrostedGlassCard,
  GradientBackdrop,
  LinearClamp,
  LinearRepeat,
  Mat2,
  MediaCard,
  MsdfTextQuad,
  NoMask,
  RevealWipe,
  RoundedFrame,
  Texture2D,
  TransCrossDissolve,
  TransIris,
  TransSplitReveal,
  TransWipe,
  TransZoomBlur,
  Vec2,
  Vec3,
  Vec4,
  VectorArc,
  VectorCurve,
  VectorPill,
  aaFill,
  aaStroke,
  cubicBezier1D,
  easeLinear,
  easeOutBack,
  easeOutBounce,
  evalEasing,
  evalSpring,
  evalTimeline,
  fsKawaseBlur,
  fsLayer,
  fsTransition,
  mat2,
  msdfAlpha,
  mulMat2Vec2,
  rot2,
  sample2D,
  sdCapsule,
  sdCircle,
  sdQuadBezier,
  sdRing,
  sdRoundedBox,
  vec2,
  vec3,
  vec4,
  vsLayer
};
