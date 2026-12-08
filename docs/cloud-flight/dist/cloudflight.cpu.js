var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// demo/cloud-flight/output/Data.EuclideanRing/foreign.js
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

// demo/cloud-flight/output/Data.Ring/foreign.js
var intSub = /* @__PURE__ */ __name(function(x) {
  return function(y) {
    return x - y | 0;
  };
}, "intSub");

// demo/cloud-flight/output/Data.Semiring/foreign.js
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

// demo/cloud-flight/output/Data.Semiring/index.js
var semiringInt = {
  add: intAdd,
  zero: 0,
  mul: intMul,
  one: 1
};

// demo/cloud-flight/output/Data.Ring/index.js
var ringInt = {
  sub: intSub,
  Semiring0: /* @__PURE__ */ __name(function() {
    return semiringInt;
  }, "Semiring0")
};

// demo/cloud-flight/output/Data.CommutativeRing/index.js
var commutativeRingInt = {
  Ring0: /* @__PURE__ */ __name(function() {
    return ringInt;
  }, "Ring0")
};

// demo/cloud-flight/output/Data.Eq/foreign.js
var refEq = /* @__PURE__ */ __name(function(r1) {
  return function(r2) {
    return r1 === r2;
  };
}, "refEq");
var eqIntImpl = refEq;

// demo/cloud-flight/output/Data.Eq/index.js
var eqInt = {
  eq: eqIntImpl
};

// demo/cloud-flight/output/Data.EuclideanRing/index.js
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

// demo/cloud-flight/output/Data.Int/foreign.js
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

// demo/cloud-flight/output/Control.Semigroupoid/index.js
var semigroupoidFn = {
  compose: /* @__PURE__ */ __name(function(f) {
    return function(g) {
      return function(x) {
        return f(g(x));
      };
    };
  }, "compose")
};

// demo/cloud-flight/output/Control.Category/index.js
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

// demo/cloud-flight/output/Data.Boolean/index.js
var otherwise = true;

// demo/cloud-flight/output/Data.Bounded/foreign.js
var topInt = 2147483647;
var bottomInt = -2147483648;
var topChar = String.fromCharCode(65535);
var bottomChar = String.fromCharCode(0);
var topNumber = Number.POSITIVE_INFINITY;
var bottomNumber = Number.NEGATIVE_INFINITY;

// demo/cloud-flight/output/Data.Ord/foreign.js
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

// demo/cloud-flight/output/Data.Ordering/index.js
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

// demo/cloud-flight/output/Data.Ord/index.js
var ordInt = /* @__PURE__ */ (function() {
  return {
    compare: ordIntImpl(LT.value)(EQ.value)(GT.value),
    Eq0: /* @__PURE__ */ __name(function() {
      return eqInt;
    }, "Eq0")
  };
})();

// demo/cloud-flight/output/Data.Bounded/index.js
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

// demo/cloud-flight/output/Data.Maybe/index.js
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

// demo/cloud-flight/output/Data.Number/foreign.js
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

// demo/cloud-flight/output/Data.Int/index.js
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

// demo/cloud-flight/output/Purwgsl.Buffer/foreign.js
var index = /* @__PURE__ */ __name((arr) => (i) => arr[i], "index");

// demo/cloud-flight/output/Purwgsl.Vec/index.js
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

// demo/cloud-flight/output/Purwgsl.Mat/index.js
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

// demo/cloud-flight/output/Purwgsl.Math/index.js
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
var abs2 = abs;

// demo/cloud-flight/output/Purwgsl.Texture/index.js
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

// demo/cloud-flight/output/CloudFlight/index.js
var AzureCumulus = /* @__PURE__ */ (function() {
  function AzureCumulus2(value0) {
    this.value0 = value0;
  }
  __name(AzureCumulus2, "AzureCumulus");
  ;
  AzureCumulus2.create = function(value0) {
    return new AzureCumulus2(value0);
  };
  return AzureCumulus2;
})();
var GoldenAlps = /* @__PURE__ */ (function() {
  function GoldenAlps2(value0) {
    this.value0 = value0;
  }
  __name(GoldenAlps2, "GoldenAlps");
  ;
  GoldenAlps2.create = function(value0) {
    return new GoldenAlps2(value0);
  };
  return GoldenAlps2;
})();
var CrimsonSunset = /* @__PURE__ */ (function() {
  function CrimsonSunset2(value0) {
    this.value0 = value0;
  }
  __name(CrimsonSunset2, "CrimsonSunset");
  ;
  CrimsonSunset2.create = function(value0) {
    return new CrimsonSunset2(value0);
  };
  return CrimsonSunset2;
})();
var StormFront = /* @__PURE__ */ (function() {
  function StormFront2(value0) {
    this.value0 = value0;
  }
  __name(StormFront2, "StormFront");
  ;
  StormFront2.create = function(value0) {
    return new StormFront2(value0);
  };
  return StormFront2;
})();
var vsJet = /* @__PURE__ */ __name(function(params) {
  return function(fleet) {
    return function(iid) {
      return function(v) {
        var pulse = 1 + 0.14 * sin2(params.time * 42 + toNumber(iid) * 1.7);
        var nozzleZ = -4.65;
        var isFlame = v.partId === 5;
        var hingeZ = (function() {
          var $25 = v.partId === 4;
          if ($25) {
            return -4.1;
          }
          ;
          return -1.8;
        })();
        var hasDeflect = v.partId === 2 || (v.partId === 3 || v.partId === 4);
        var dz0 = v.pos.value2 - hingeZ;
        var ac = index(fleet)(iid);
        var deflect = (function() {
          var $26 = v.partId === 2;
          if ($26) {
            return ac.rollInput * 0.42;
          }
          ;
          var $27 = v.partId === 3;
          if ($27) {
            return -(ac.rollInput * 0.42);
          }
          ;
          var $28 = v.partId === 4;
          if ($28) {
            return ac.pitchInput * 0.38;
          }
          ;
          return 0;
        })();
        var cd = cos2(deflect);
        var sd = sin2(deflect);
        var ly1 = (function() {
          if (hasDeflect) {
            return v.pos.value1 * cd - dz0 * sd;
          }
          ;
          return v.pos.value1;
        })();
        var lz1 = (function() {
          if (hasDeflect) {
            return hingeZ + v.pos.value1 * sd + dz0 * cd;
          }
          ;
          return v.pos.value2;
        })();
        var ny1 = (function() {
          if (hasDeflect) {
            return v.normal.value1 * cd - v.normal.value2 * sd;
          }
          ;
          return v.normal.value1;
        })();
        var nz1 = (function() {
          if (hasDeflect) {
            return v.normal.value1 * sd + v.normal.value2 * cd;
          }
          ;
          return v.normal.value2;
        })();
        var flameScaleXY = 0.72 + ac.boost * 0.42;
        var lx2 = (function() {
          if (isFlame) {
            return v.pos.value0 * flameScaleXY;
          }
          ;
          return v.pos.value0;
        })();
        var ly2 = (function() {
          if (isFlame) {
            return ly1 * flameScaleXY;
          }
          ;
          return ly1;
        })();
        var flameScaleZ = (0.55 + ac.boost * 1.65) * pulse;
        var lz2 = (function() {
          if (isFlame) {
            return nozzleZ + (lz1 - nozzleZ) * flameScaleZ;
          }
          ;
          return lz1;
        })();
        var worldN = normalize3(add3(scale3(v.normal.value0)(ac.right))(add3(scale3(ny1)(ac.up))(scale3(nz1)(ac.fwd))));
        var worldPos = add3(ac.pos)(add3(scale3(lx2)(ac.right))(add3(scale3(ly2)(ac.up))(scale3(lz2)(ac.fwd))));
        var clipPos = mulMat4Vec4(params.viewProj)(vec4(worldPos.value0)(worldPos.value1)(worldPos.value2)(1));
        return {
          clipPos,
          worldPos,
          normal: worldN,
          partId: v.partId,
          livery: ac.livery,
          boost: ac.boost
        };
      };
    };
  };
}, "vsJet");
var toneMap = /* @__PURE__ */ __name(function(x) {
  var num = mul3(x)(add3(scale3(2.51)(x))(vec3(0.03)(0.03)(0.03)));
  var den = add3(mul3(x)(add3(scale3(2.43)(x))(vec3(0.59)(0.59)(0.59))))(vec3(0.14)(0.14)(0.14));
  var mapped = clamp3(vec3(num.value0 / den.value0)(num.value1 / den.value1)(num.value2 / den.value2))(vec3(0)(0)(0))(vec3(1)(1)(1));
  return pow3(mapped)(vec3(0.454545)(0.454545)(0.454545));
}, "toneMap");
var sunDirForMood = /* @__PURE__ */ __name(function(v) {
  if (v instanceof AzureCumulus) {
    return normalize3(vec3(0.42)(0.44)(-0.79));
  }
  ;
  if (v instanceof GoldenAlps) {
    return normalize3(vec3(0.34)(0.19)(-0.92));
  }
  ;
  if (v instanceof CrimsonSunset) {
    return normalize3(vec3(0.18)(0.09)(-0.98));
  }
  ;
  if (v instanceof StormFront) {
    return normalize3(vec3(-0.3)(0.28)(-0.91));
  }
  ;
  throw new Error("Failed pattern match at CloudFlight (line 267, column 17 - line 271, column 57): " + [v.constructor.name]);
}, "sunDirForMood");
var rotateAroundAxis = /* @__PURE__ */ __name(function(v) {
  return function(axis) {
    return function(angle) {
      var s = sin2(angle);
      var t2 = scale3(s)(cross3(axis)(v));
      var c = cos2(angle);
      var t1 = scale3(c)(v);
      var t3 = scale3(dot3(axis)(v) * (1 - c))(axis);
      return add3(add3(t1)(t2))(t3);
    };
  };
}, "rotateAroundAxis");
var stepAircraft = /* @__PURE__ */ __name(function(inp) {
  return function(ac) {
    var worldUp = vec3(0)(1)(0);
    var seaGuard = (function() {
      var $89 = ac.pos.value1 < 40 && ac.fwd.value1 < 0.1;
      if ($89) {
        return clampF((40 - ac.pos.value1) * 0.05)(0)(1.2);
      }
      ;
      return 0;
    })();
    var dt = clampF(inp.dt)(1e-3)(0.04);
    var ctl = (function() {
      var $90 = inp.autopilot > 0.5;
      if ($90) {
        var targetRoll = sin2(inp.time * 0.22) * 0.52;
        var targetAlt = 295 + sin2(inp.time * 0.28) * 95;
        var rollErr = clampF(targetRoll + ac.right.value1 * 1.45)(-0.8)(0.8);
        var boostCmd = (function() {
          var $91 = sin2(inp.time * 0.35) > 0.45;
          if ($91) {
            return 0.85;
          }
          ;
          return 0.2;
        })();
        var altErr = clampF((targetAlt - ac.pos.value1) * 0.014)(-0.55)(0.55);
        var pitchCmd = clampF((altErr - ac.fwd.value1) * 1.4)(-0.75)(0.75);
        return {
          pitch: pitchCmd,
          roll: rollErr,
          yaw: 0,
          boost: boostCmd
        };
      }
      ;
      return {
        pitch: inp.pitch,
        roll: inp.roll,
        yaw: inp.yaw,
        boost: inp.boost
      };
    })();
    var pitchRate = (ctl.pitch + seaGuard) * 1.38 * dt;
    var fwd1 = normalize3(rotateAroundAxis(ac.fwd)(ac.right)(pitchRate));
    var rollRate = ctl.roll * 2.35 * dt;
    var right2 = normalize3(rotateAroundAxis(ac.right)(fwd1)(rollRate));
    var targetSpd = 128 + ctl.boost * 115 - ac.fwd.value1 * 32;
    var spd1 = clampF(ac.speed + (targetSpd - ac.speed) * minF(1)(dt * 2.4))(82)(265);
    var bankTurnYaw = ac.right.value1 * 0.72 * dt - ctl.yaw * 0.85 * dt;
    var fwd3 = normalize3(rotateAroundAxis(fwd1)(worldUp)(bankTurnYaw));
    var posRaw = add3(ac.pos)(scale3(spd1 * dt)(fwd3));
    var py1 = clampF(posRaw.value1)(18)(820);
    var right3 = normalize3(rotateAroundAxis(right2)(worldUp)(bankTurnYaw));
    var up3 = normalize3(cross3(right3)(fwd3));
    var rightFinal = normalize3(cross3(fwd3)(up3));
    return {
      pos: vec3(posRaw.value0)(py1)(posRaw.value2),
      fwd: fwd3,
      right: rightFinal,
      up: up3,
      speed: spd1,
      rollInput: ac.rollInput + (ctl.roll - ac.rollInput) * minF(1)(dt * 9),
      pitchInput: ac.pitchInput + (ctl.pitch - ac.pitchInput) * minF(1)(dt * 9),
      boost: ac.boost + (ctl.boost - ac.boost) * minF(1)(dt * 6),
      livery: ac.livery
    };
  };
}, "stepAircraft");
var moodPalette = /* @__PURE__ */ __name(function(mood) {
  return function(time) {
    if (mood instanceof AzureCumulus) {
      return {
        skyHorizon: vec3(0.28)(0.56)(0.9),
        skyZenith: vec3(0.018)(0.11)(0.44),
        sunCol: vec3(2)(1.85)(1.55),
        cloudBright: vec3(1.48)(1.44)(1.38),
        cloudShadow: vec3(0.14)(0.24)(0.46),
        oceanDeep: vec3(8e-3)(0.052)(0.145),
        oceanShallow: vec3(0.018)(0.18)(0.3),
        fogTint: vec3(0.34)(0.58)(0.88),
        lightning: 0
      };
    }
    ;
    if (mood instanceof GoldenAlps) {
      return {
        skyHorizon: vec3(0.98)(0.5)(0.2),
        skyZenith: vec3(0.032)(0.095)(0.3),
        sunCol: vec3(2.55)(1.38)(0.62),
        cloudBright: vec3(1.65)(1.16)(0.72),
        cloudShadow: vec3(0.14)(0.16)(0.34),
        oceanDeep: vec3(0.01)(0.032)(0.082),
        oceanShallow: vec3(0.055)(0.095)(0.15),
        fogTint: vec3(0.88)(0.52)(0.28),
        lightning: 0
      };
    }
    ;
    if (mood instanceof CrimsonSunset) {
      return {
        skyHorizon: vec3(1.18)(0.22)(0.07),
        skyZenith: vec3(0.025)(0.022)(0.12),
        sunCol: vec3(2.85)(0.82)(0.3),
        cloudBright: vec3(1.75)(0.7)(0.36),
        cloudShadow: vec3(0.085)(0.055)(0.18),
        oceanDeep: vec3(0.01)(0.014)(0.045),
        oceanShallow: vec3(0.065)(0.032)(0.075),
        fogTint: vec3(0.84)(0.26)(0.16),
        lightning: 0
      };
    }
    ;
    if (mood instanceof StormFront) {
      var flash = pow4(maxF(0)(sin2(time * 3.7) * sin2(time * 9.3 + 1.1)))(14);
      return {
        skyHorizon: vec3(0.12)(0.18)(0.26),
        skyZenith: vec3(0.015)(0.028)(0.062),
        sunCol: vec3(0.42)(0.52)(0.68),
        cloudBright: vec3(0.65)(0.75)(0.88),
        cloudShadow: vec3(0.042)(0.065)(0.115),
        oceanDeep: vec3(8e-3)(0.02)(0.038),
        oceanShallow: vec3(0.018)(0.048)(0.065),
        fogTint: vec3(0.12)(0.18)(0.26),
        lightning: flash * 2.8
      };
    }
    ;
    throw new Error("Failed pattern match at CloudFlight (line 284, column 25 - line 331, column 8): " + [mood.constructor.name]);
  };
}, "moodPalette");
var skyBackdrop = /* @__PURE__ */ __name(function(mood) {
  return function(time) {
    return function(rd) {
      var sDir = sunDirForMood(mood);
      var sDot = maxF(dot3(rd)(sDir))(0);
      var upY = maxF(0)(rd.value1);
      var pal = moodPalette(mood)(time);
      var sunHalo = scale3(pow4(sDot)(14) * 0.42 + pow4(sDot)(420) * 5.2)(pal.sunCol);
      var haze = scale3(pow4(1 - upY)(7) * 0.28)(pal.fogTint);
      var grad = mix3(pal.skyHorizon)(pal.skyZenith)(pow4(upY)(0.52));
      return add3(add3(grad)(haze))(sunHalo);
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
    var denom = maxF(0.05)(1 + g2 - 2 * g * cosTheta);
    return (1 - g2) / (12.56637 * pow4(denom)(1.5));
  };
}, "hgPhase");
var hashInt1 = /* @__PURE__ */ __name(function(ix) {
  return function(iy) {
    return function(iz) {
      return function(salt) {
        var n0 = ((((ix * 374761 | 0) + (iy * 668265 | 0) | 0) + (iz * 1147483 | 0) | 0) + (salt * 492871 | 0) | 0) + 123457 | 0;
        var m1 = modPos(n0)(30011);
        var m2 = modPos(((m1 * m1 | 0) + (m1 * 173 | 0) | 0) + 31337 | 0)(30011);
        var m3 = modPos(((m2 * 4093 | 0) + (m1 * 97 | 0) | 0) + 9157 | 0)(4096);
        return toNumber(m3) / 4096;
      };
    };
  };
}, "hashInt1");
var hash33 = /* @__PURE__ */ __name(function(ix) {
  return function(iy) {
    return function(iz) {
      return vec3(hashInt1(ix)(iy)(iz)(0))(hashInt1(ix)(iy)(iz)(1))(hashInt1(ix)(iy)(iz)(2));
    };
  };
}, "hash33");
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
            var $125 = idx >= 27;
            if ($125) {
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
            var jitter = hash33(cx)(cy)(cz);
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
var hash31 = /* @__PURE__ */ __name(function(ix) {
  return function(iy) {
    return function(iz) {
      return hashInt1(ix)(iy)(iz)(0);
    };
  };
}, "hash31");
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
    var n000 = hash31(x0)(y0)(z0);
    var n001 = hash31(x0)(y0)(z1);
    var n010 = hash31(x0)(y1)(z0);
    var n011 = hash31(x0)(y1)(z1);
    var x1 = wrapI(ix + 1 | 0)(period);
    var n100 = hash31(x1)(y0)(z0);
    var n101 = hash31(x1)(y0)(z1);
    var n110 = hash31(x1)(y1)(z0);
    var n111 = hash31(x1)(y1)(z1);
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
var fsJet = /* @__PURE__ */ __name(function(params) {
  return function(v) {
    var toCam = sub3(params.cameraPos)(v.worldPos);
    var viewDir = normalize3(toCam);
    var sDir = sunDirForMood(params.mood);
    var pal = moodPalette(params.mood)(params.time);
    var n = normalize3(v.normal);
    var ndotl = maxF(dot3(n)(sDir))(0);
    var ndotv = maxF(dot3(n)(viewDir))(0);
    var isPlayer = v.livery === 0;
    var stripeCol = (function() {
      if (isPlayer) {
        return vec3(0.92)(0.14)(0.12);
      }
      ;
      return vec3(0.08)(0.56)(0.95);
    })();
    var mat = (function() {
      var $155 = v.partId === 1;
      if ($155) {
        return {
          base: vec3(0.09)(0.11)(0.14),
          specPow: 64,
          specStr: 0.65,
          reflStr: 0.35,
          em: vec3(0)(0)(0)
        };
      }
      ;
      var $156 = v.partId === 2 || (v.partId === 3 || v.partId === 4);
      if ($156) {
        return {
          base: stripeCol,
          specPow: 110,
          specStr: 1.1,
          reflStr: 0.52,
          em: vec3(0)(0)(0)
        };
      }
      ;
      var $157 = v.partId === 5;
      if ($157) {
        var core = mix3(vec3(2.1)(0.42)(0.04))(vec3(0.18)(0.72)(2.4))(clampF(v.boost)(0)(1));
        var em = scale3(0.85 + v.boost * 0.95)(core);
        return {
          base: vec3(0.15)(0.08)(0.04),
          specPow: 8,
          specStr: 0,
          reflStr: 0,
          em
        };
      }
      ;
      var $158 = v.partId === 6;
      if ($158) {
        return {
          base: vec3(0.12)(0.1)(0.06),
          specPow: 240,
          specStr: 2.2,
          reflStr: 0.92,
          em: vec3(0)(0)(0)
        };
      }
      ;
      var $159 = v.partId === 7;
      if ($159) {
        return {
          base: vec3(0.5)(0.04)(0.04),
          specPow: 32,
          specStr: 0.4,
          reflStr: 0.1,
          em: vec3(2.8)(0.12)(0.08)
        };
      }
      ;
      var $160 = v.partId === 8;
      if ($160) {
        return {
          base: vec3(0.04)(0.5)(0.12),
          specPow: 32,
          specStr: 0.4,
          reflStr: 0.1,
          em: vec3(0.08)(2.8)(0.35)
        };
      }
      ;
      var airframe = (function() {
        if (isPlayer) {
          return vec3(0.84)(0.87)(0.91);
        }
        ;
        return vec3(0.62)(0.68)(0.76);
      })();
      return {
        base: airframe,
        specPow: 128,
        specStr: 1.25,
        reflStr: 0.62,
        em: vec3(0)(0)(0)
      };
    })();
    var incDir = scale3(-1)(viewDir);
    var reflDir = reflect3(incDir)(n);
    var skyRefl = skyBackdrop(params.mood)(params.time)(reflDir);
    var halfV = normalize3(add3(sDir)(viewDir));
    var ndoth = maxF(dot3(n)(halfV))(0);
    var spec = scale3(pow4(ndoth)(mat.specPow) * mat.specStr)(pal.sunCol);
    var fresnel = 0.05 + 0.95 * pow4(1 - ndotv)(5);
    var refl = scale3(fresnel * mat.reflStr)(skyRefl);
    var amb = mix3(pal.cloudShadow)(pal.cloudBright)(0.35 + 0.45 * clampF(n.value1 * 0.5 + 0.5)(0)(1));
    var diff = mul3(mat.base)(add3(scale3(ndotl)(pal.sunCol))(scale3(0.48)(amb)));
    var lit = add3(add3(add3(diff)(spec))(refl))(mat.em);
    var col = toneMap(lit);
    return vec4(col.value0)(col.value1)(col.value2)(1);
  };
}, "fsJet");
var evalCloudDensityAt = /* @__PURE__ */ __name(function(vol) {
  return function(smp) {
    return function(p) {
      return function(time) {
        return function(coverage) {
          var h = (p.value1 - 130) / 400;
          var $186 = h <= 0 || h >= 1;
          if ($186) {
            return 0;
          }
          ;
          var windZ = time * 2.2;
          var windX = time * 4.5;
          var uvwDet = vec3((p.value0 + windX * 1.4) * 34e-4)(p.value1 * 4e-3)((p.value2 - windZ) * 34e-4);
          var uvwBase = vec3((p.value0 + windX) * 88e-5)(p.value1 * 145e-5)((p.value2 + windZ) * 88e-5);
          var threshold = mix(0.62)(0.36)(coverage);
          var heightMask = smoothstep(0)(0.18)(h) * (1 - smoothstep(0.48)(1)(h));
          var detSample = sample3D(vol)(smp)(uvwDet);
          var baseSample = sample3D(vol)(smp)(uvwBase);
          var baseField = (baseSample.value0 * 0.62 + baseSample.value1 * 0.38) * heightMask;
          var eroded = baseField - (1 - detSample.value2) * 0.18 - (1 - detSample.value3) * 0.07;
          var dens = smoothstep(threshold)(threshold + 0.24)(eroded);
          return dens * 0.088;
        };
      };
    };
  };
}, "evalCloudDensityAt");
var cloudSunLight = /* @__PURE__ */ __name(function(vol) {
  return function(smp) {
    return function(p) {
      return function(sunDir) {
        return function(time) {
          return function(coverage) {
            var d3 = evalCloudDensityAt(vol)(smp)(add3(p)(scale3(145)(sunDir)))(time)(coverage);
            var d2 = evalCloudDensityAt(vol)(smp)(add3(p)(scale3(68)(sunDir)))(time)(coverage);
            var d1 = evalCloudDensityAt(vol)(smp)(add3(p)(scale3(24)(sunDir)))(time)(coverage);
            var optDepth = d1 * 26 + d2 * 48 + d3 * 80;
            var multiScatter = exp2(-(optDepth * 0.28)) * 0.42;
            var beer = exp2(-(optDepth * 1.25));
            return maxF(beer)(multiScatter);
          };
        };
      };
    };
  };
}, "cloudSunLight");
var marchClouds = /* @__PURE__ */ __name(function(params) {
  return function(vol) {
    return function(smp) {
      return function(ro) {
        return function(rd) {
          return function(sDir) {
            return function(sunBoost) {
              return function(dither) {
                return function(marchStart) {
                  return function(stepLen) {
                    return function(numSteps) {
                      return function(marchSpan) {
                        var pal = moodPalette(params.mood)(params.time);
                        var march = /* @__PURE__ */ __name(function($copy_i) {
                          return function($copy_accum) {
                            return function($copy_trans) {
                              var $tco_var_i = $copy_i;
                              var $tco_var_accum = $copy_accum;
                              var $tco_done = false;
                              var $tco_result;
                              function $tco_loop(i, accum, trans) {
                                var $207 = i >= numSteps || (trans < 0.025 || marchSpan <= 0.1);
                                if ($207) {
                                  $tco_done = true;
                                  return {
                                    col: accum,
                                    trans
                                  };
                                }
                                ;
                                var t = marchStart + (toNumber(i) + dither) * stepLen;
                                var pos = add3(ro)(scale3(t)(rd));
                                var dens = evalCloudDensityAt(vol)(smp)(pos)(params.time)(params.cloudCoverage);
                                var $208 = dens <= 8e-4;
                                if ($208) {
                                  $tco_var_i = i + 1 | 0;
                                  $tco_var_accum = accum;
                                  $copy_trans = trans;
                                  return;
                                }
                                ;
                                var sunLit = cloudSunLight(vol)(smp)(pos)(sDir)(params.time)(params.cloudCoverage);
                                var stepTrans = exp2(-(dens * stepLen * 1.15));
                                var powder = 1 - exp2(-(dens * stepLen * 2.2)) * 0.45;
                                var hNorm = clampF((pos.value1 - 130) / 400)(0)(1);
                                var stormGlow = scale3(pal.lightning * clampF(1 - hNorm)(0.2)(1))(vec3(0.65)(0.82)(1.25));
                                var direct = scale3(sunLit * sunBoost * powder)(pal.cloudBright);
                                var ambient = mix3(pal.cloudShadow)(pal.cloudBright)(0.25 + hNorm * 0.55);
                                var sampleCol = add3(add3(scale3(0.72)(direct))(scale3(0.42)(ambient)))(stormGlow);
                                var aerial = clampF(1 - exp2(-(t * 55e-5)))(0)(0.78);
                                var hazedCol = mix3(sampleCol)(pal.fogTint)(aerial);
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
  };
}, "marchClouds");
var shadeClouds = /* @__PURE__ */ __name(function(params) {
  return function(vol) {
    return function(smp) {
      return function(uv) {
        var sDir = sunDirForMood(params.mood);
        var pal = moodPalette(params.mood)(params.time);
        var ndcY = 1 - uv.value1 * 2;
        var ndcX = uv.value0 * 2 - 1;
        var isFg = params.passMode === 1;
        var numSteps = (function() {
          if (isFg) {
            return 12;
          }
          ;
          return 48;
        })();
        var insideSlab = params.cameraPos.value1 >= 130 && params.cameraPos.value1 <= 530;
        var farH = mulMat4Vec4(params.invViewProj)(vec4(ndcX)(ndcY)(1)(1));
        var invW = 1 / farH.value3;
        var worldFar = vec3(farH.value0 * invW)(farH.value1 * invW)(farH.value2 * invW);
        var rd = normalize3(sub3(worldFar)(params.cameraPos));
        var invRdy = (function() {
          var $248 = abs2(rd.value1) < 8e-4;
          if ($248) {
            return 1250;
          }
          ;
          return 1 / rd.value1;
        })();
        var tA = (130 - params.cameraPos.value1) * invRdy;
        var tB = (530 - params.cameraPos.value1) * invRdy;
        var tSlabHi = maxF(tA)(tB);
        var tSlabLo = minF(tA)(tB);
        var rawStart = (function() {
          if (insideSlab) {
            return 0.5;
          }
          ;
          return maxF(0.5)(tSlabLo);
        })();
        var marchStart = (function() {
          if (isFg) {
            return maxF(0.8)(rawStart);
          }
          ;
          return maxF(params.splitDist)(rawStart);
        })();
        var rawEnd = (function() {
          var $251 = abs2(rd.value1) < 8e-4;
          if ($251) {
            if (insideSlab) {
              return 1550;
            }
            ;
            return 0;
          }
          ;
          return minF(1650)(tSlabHi);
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
        var phase = mix(hgPhase(cosTheta)(0.72))(hgPhase(cosTheta)(-0.22))(0.35);
        var sunBoost = 0.55 + phase * 3.6;
        var res = marchClouds(params)(vol)(smp)(params.cameraPos)(rd)(sDir)(sunBoost)(0.5)(marchStart)(stepLen)(numSteps)(marchSpan);
        if (isFg) {
          var fgCol = toneMap(res.col);
          var alpha = clampF(1 - res.trans)(0)(0.96);
          return vec4(fgCol.value0 * alpha)(fgCol.value1 * alpha)(fgCol.value2 * alpha)(alpha);
        }
        ;
        var skyCol = skyBackdrop(params.mood)(params.time)(rd);
        var bgCol = (function() {
          var $267 = rd.value1 < -6e-3 && params.cameraPos.value1 > 1;
          if ($267) {
            var tOcean = (0 - params.cameraPos.value1) / rd.value1;
            var waterBase = mix3(pal.oceanDeep)(pal.oceanShallow)(clampF(1 - tOcean * 35e-5)(0)(1));
            var seaFog = clampF(1 - exp2(-(tOcean * 42e-5)))(0)(0.96);
            var seaFade = clampF(1 - tOcean * 55e-5)(0.12)(1);
            var hitP = add3(params.cameraPos)(scale3(tOcean)(rd));
            var w1 = cos2(hitP.value0 * 0.037 + hitP.value2 * 0.019 + params.time * 1.1);
            var w2 = cos2(hitP.value0 * -0.029 + hitP.value2 * 0.051 - params.time * 1.4);
            var w3 = cos2(hitP.value0 * 0.071 - hitP.value2 * 0.043 + params.time * 1.8);
            var rx = (w1 * 0.45 - w2 * 0.35 + w3 * 0.2) * 0.026 * seaFade;
            var rz = (w1 * 0.22 + w2 * 0.45 - w3 * 0.25) * 0.026 * seaFade;
            var wNorm = normalize3(vec3(rx)(1)(rz));
            var wRefl = reflect3(rd)(wNorm);
            var spec = scale3(pow4(maxF(dot3(wRefl)(sDir))(0))(120) * 1.6)(pal.sunCol);
            var fres = 0.04 + 0.96 * pow4(1 - maxF(dot3(scale3(-1)(rd))(wNorm))(0))(5);
            var waterLit = add3(mix3(waterBase)(skyBackdrop(params.mood)(params.time)(wRefl))(fres * 0.72))(spec);
            return mix3(waterLit)(pal.fogTint)(seaFog);
          }
          ;
          return skyCol;
        })();
        var composited = add3(res.col)(scale3(res.trans)(bgCol));
        var mapped = toneMap(composited);
        return vec4(mapped.value0)(mapped.value1)(mapped.value2)(1);
      };
    };
  };
}, "shadeClouds");
var bakeCloudVoxel = /* @__PURE__ */ __name(function(coord) {
  return function(dims) {
    var w = (toNumber(coord.value2) + 0.5) / toNumber(dims.value2);
    var v = (toNumber(coord.value1) + 0.5) / toNumber(dims.value1);
    var u = (toNumber(coord.value0) + 0.5) / toNumber(dims.value0);
    var p = vec3(u)(v)(w);
    var fbm = tileValueNoise3(p)(4) * 0.52 + tileValueNoise3(p)(8) * 0.28 + tileValueNoise3(p)(16) * 0.14 + tileValueNoise3(p)(32) * 0.06;
    var wHi = tileWorley3(p)(16);
    var wLow = tileWorley3(p)(4);
    var shape = clampF(mix(fbm)(wLow)(0.48) * 1.18 - 0.06)(0)(1);
    var wMid = tileWorley3(p)(8);
    var detail = clampF(wMid * 0.65 + wHi * 0.35)(0)(1);
    var wisps = clampF(tileValueNoise3(p)(16) * 0.65 + wHi * 0.35)(0)(1);
    var billow = clampF(wLow * 0.62 + wMid * 0.28 + wHi * 0.1)(0)(1);
    return pack4x8unorm(vec4(shape)(billow)(detail)(wisps));
  };
}, "bakeCloudVoxel");
export {
  AzureCumulus,
  CrimsonSunset,
  GoldenAlps,
  LinearClamp,
  LinearRepeat,
  Mat3,
  Mat4,
  StormFront,
  Texture2D,
  Texture3D,
  Vec2,
  Vec2i,
  Vec3,
  Vec3i,
  Vec4,
  bakeCloudVoxel,
  evalCloudDensityAt,
  fsJet,
  mat3,
  mat4,
  sample2D,
  sample3D,
  shadeClouds,
  stepAircraft,
  vec2,
  vec3,
  vec3i,
  vec4,
  vsJet
};
