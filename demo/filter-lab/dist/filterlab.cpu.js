var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// demo/filter-lab/output/Data.EuclideanRing/foreign.js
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

// demo/filter-lab/output/Data.Ring/foreign.js
var intSub = /* @__PURE__ */ __name(function(x) {
  return function(y) {
    return x - y | 0;
  };
}, "intSub");

// demo/filter-lab/output/Data.Semiring/foreign.js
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

// demo/filter-lab/output/Data.Semiring/index.js
var semiringInt = {
  add: intAdd,
  zero: 0,
  mul: intMul,
  one: 1
};

// demo/filter-lab/output/Data.Ring/index.js
var ringInt = {
  sub: intSub,
  Semiring0: /* @__PURE__ */ __name(function() {
    return semiringInt;
  }, "Semiring0")
};

// demo/filter-lab/output/Data.CommutativeRing/index.js
var commutativeRingInt = {
  Ring0: /* @__PURE__ */ __name(function() {
    return ringInt;
  }, "Ring0")
};

// demo/filter-lab/output/Data.Eq/foreign.js
var refEq = /* @__PURE__ */ __name(function(r1) {
  return function(r2) {
    return r1 === r2;
  };
}, "refEq");
var eqIntImpl = refEq;

// demo/filter-lab/output/Data.Eq/index.js
var eqInt = {
  eq: eqIntImpl
};

// demo/filter-lab/output/Data.EuclideanRing/index.js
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

// demo/filter-lab/output/Data.Int/foreign.js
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

// demo/filter-lab/output/Control.Semigroupoid/index.js
var semigroupoidFn = {
  compose: /* @__PURE__ */ __name(function(f) {
    return function(g) {
      return function(x) {
        return f(g(x));
      };
    };
  }, "compose")
};

// demo/filter-lab/output/Control.Category/index.js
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

// demo/filter-lab/output/Data.Boolean/index.js
var otherwise = true;

// demo/filter-lab/output/Data.Bounded/foreign.js
var topInt = 2147483647;
var bottomInt = -2147483648;
var topChar = String.fromCharCode(65535);
var bottomChar = String.fromCharCode(0);
var topNumber = Number.POSITIVE_INFINITY;
var bottomNumber = Number.NEGATIVE_INFINITY;

// demo/filter-lab/output/Data.Ord/foreign.js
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

// demo/filter-lab/output/Data.Ordering/index.js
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

// demo/filter-lab/output/Data.Ord/index.js
var ordInt = /* @__PURE__ */ (function() {
  return {
    compare: ordIntImpl(LT.value)(EQ.value)(GT.value),
    Eq0: /* @__PURE__ */ __name(function() {
      return eqInt;
    }, "Eq0")
  };
})();

// demo/filter-lab/output/Data.Bounded/index.js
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

// demo/filter-lab/output/Data.Maybe/index.js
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

// demo/filter-lab/output/Data.Number/foreign.js
var isFiniteImpl = isFinite;
var abs = Math.abs;
var atan2 = /* @__PURE__ */ __name(function(y) {
  return function(x) {
    return Math.atan2(y, x);
  };
}, "atan2");
var cos = Math.cos;
var floor = Math.floor;
var sqrt = Math.sqrt;

// demo/filter-lab/output/Data.Int/index.js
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

// demo/filter-lab/output/Purwgsl.Buffer/foreign.js
var length = /* @__PURE__ */ __name((arr) => arr.length, "length");
var index = /* @__PURE__ */ __name((arr) => (i) => arr[i], "index");

// demo/filter-lab/output/Purwgsl.FixedArray/index.js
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

// demo/filter-lab/output/Purwgsl.Math/index.js
var sqrt2 = sqrt;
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
var floor3 = floor;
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
var abs2 = abs;

// demo/filter-lab/output/Purwgsl.Vec/index.js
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
var vec3 = /* @__PURE__ */ (function() {
  return Vec3.create;
})();
var vec2i = /* @__PURE__ */ (function() {
  return Vec2i.create;
})();
var vec2 = /* @__PURE__ */ (function() {
  return Vec2.create;
})();
var sub3 = /* @__PURE__ */ __name(function(v) {
  return function(v1) {
    return new Vec3(v.value0 - v1.value0, v.value1 - v1.value1, v.value2 - v1.value2);
  };
}, "sub3");
var scale3 = /* @__PURE__ */ __name(function(s) {
  return function(v) {
    return new Vec3(v.value0 * s, v.value1 * s, v.value2 * s);
  };
}, "scale3");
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
var dot3 = /* @__PURE__ */ __name(function(v) {
  return function(v1) {
    return v.value0 * v1.value0 + v.value1 * v1.value1 + v.value2 * v1.value2;
  };
}, "dot3");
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

// demo/filter-lab/output/Purwgsl.Texture/index.js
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
var StorageTexture2D = /* @__PURE__ */ (function() {
  function StorageTexture2D2(value0, value1, value2) {
    this.value0 = value0;
    this.value1 = value1;
    this.value2 = value2;
  }
  __name(StorageTexture2D2, "StorageTexture2D");
  ;
  StorageTexture2D2.create = function(value0) {
    return function(value1) {
      return function(value2) {
        return new StorageTexture2D2(value0, value1, value2);
      };
    };
  };
  return StorageTexture2D2;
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
      var at2 = /* @__PURE__ */ __name(function(x) {
        return function(y) {
          return unpackRgba8(index(v.value2)((y * v.value0 | 0) + x | 0));
        };
      }, "at");
      var c00 = at2(ix0)(iy0);
      var c01 = at2(ix0)(iy1);
      var c10 = at2(ix1)(iy0);
      var c11 = at2(ix1)(iy1);
      return mix4(mix4(c00)(c10)(tx))(mix4(c01)(c11)(tx))(ty);
    };
  };
}, "sample2D");
var load2D = /* @__PURE__ */ __name(function(v) {
  return function(v1) {
    var cy = (function() {
      var $32 = v1.value1 < 0;
      if ($32) {
        return 0;
      }
      ;
      var $33 = v1.value1 >= v.value1;
      if ($33) {
        return v.value1 - 1 | 0;
      }
      ;
      return v1.value1;
    })();
    var cx = (function() {
      var $34 = v1.value0 < 0;
      if ($34) {
        return 0;
      }
      ;
      var $35 = v1.value0 >= v.value0;
      if ($35) {
        return v.value0 - 1 | 0;
      }
      ;
      return v1.value0;
    })();
    return unpackRgba8(index(v.value2)((cy * v.value0 | 0) + cx | 0));
  };
}, "load2D");

// demo/filter-lab/output/FilterLab/index.js
var Sobel = /* @__PURE__ */ (function() {
  function Sobel2(value0) {
    this.value0 = value0;
  }
  __name(Sobel2, "Sobel");
  ;
  Sobel2.create = function(value0) {
    return new Sobel2(value0);
  };
  return Sobel2;
})();
var GaussianBlur = /* @__PURE__ */ (function() {
  function GaussianBlur2(value0) {
    this.value0 = value0;
  }
  __name(GaussianBlur2, "GaussianBlur");
  ;
  GaussianBlur2.create = function(value0) {
    return new GaussianBlur2(value0);
  };
  return GaussianBlur2;
})();
var ChromaticAberration = /* @__PURE__ */ (function() {
  function ChromaticAberration2(value0) {
    this.value0 = value0;
  }
  __name(ChromaticAberration2, "ChromaticAberration");
  ;
  ChromaticAberration2.create = function(value0) {
    return new ChromaticAberration2(value0);
  };
  return ChromaticAberration2;
})();
var Dither = /* @__PURE__ */ (function() {
  function Dither2(value0) {
    this.value0 = value0;
  }
  __name(Dither2, "Dither");
  ;
  Dither2.create = function(value0) {
    return new Dither2(value0);
  };
  return Dither2;
})();
var CRT = /* @__PURE__ */ (function() {
  function CRT2(value0) {
    this.value0 = value0;
  }
  __name(CRT2, "CRT");
  ;
  CRT2.create = function(value0) {
    return new CRT2(value0);
  };
  return CRT2;
})();
var Emboss = /* @__PURE__ */ (function() {
  function Emboss2(value0) {
    this.value0 = value0;
  }
  __name(Emboss2, "Emboss");
  ;
  Emboss2.create = function(value0) {
    return new Emboss2(value0);
  };
  return Emboss2;
})();
var OilPaint = /* @__PURE__ */ (function() {
  function OilPaint2(value0) {
    this.value0 = value0;
  }
  __name(OilPaint2, "OilPaint");
  ;
  OilPaint2.create = function(value0) {
    return new OilPaint2(value0);
  };
  return OilPaint2;
})();
var sobelYKernel = /* @__PURE__ */ (function() {
  return fromArray([-1, -2, -1, 0, 0, 0, 1, 2, 1]);
})();
var sobelXKernel = /* @__PURE__ */ (function() {
  return fromArray([-1, 0, 1, -2, 0, 2, -1, 0, 1]);
})();
var retroPalette = /* @__PURE__ */ fromArray([/* @__PURE__ */ vec3(0.05)(0.06)(0.14), /* @__PURE__ */ vec3(0.17)(0.14)(0.38), /* @__PURE__ */ vec3(0.84)(0.18)(0.46), /* @__PURE__ */ vec3(0.98)(0.49)(0.22), /* @__PURE__ */ vec3(0.99)(0.86)(0.34), /* @__PURE__ */ vec3(0.16)(0.78)(0.58), /* @__PURE__ */ vec3(0.22)(0.64)(0.96), /* @__PURE__ */ vec3(0.96)(0.97)(0.99)]);
var presentSplit = /* @__PURE__ */ __name(function(params) {
  return function(origTex) {
    return function(filtTex) {
      return function(smp) {
        return function(v) {
          var z = maxF(1)(params.zoom);
          var sv = (v.value1 - 0.5) / z + 0.5 + params.panY;
          var su = (v.value0 - 0.5) / z + 0.5 + params.panX;
          var uvSample = vec2(clampF(su)(0)(1))(clampF(sv)(0)(1));
          var orig = sample2D(origTex)(smp)(uvSample);
          var inBounds = su >= 0 && (su <= 1 && (sv >= 0 && sv <= 1));
          var filt = sample2D(filtTex)(smp)(uvSample);
          var distSplit = abs2(v.value0 - params.splitX);
          var glowAlpha = (function() {
            var $11 = params.showDivider > 0;
            if ($11) {
              return (1 - smoothstep(2e-3)(0.012)(distSplit)) * 0.28;
            }
            ;
            return 0;
          })();
          var lineAlpha = (function() {
            var $12 = params.showDivider > 0;
            if ($12) {
              return (1 - smoothstep(12e-4)(28e-4)(distSplit)) * 0.95;
            }
            ;
            return 0;
          })();
          var chosen = (function() {
            var $13 = v.value0 < params.splitX;
            if ($13) {
              return orig;
            }
            ;
            return filt;
          })();
          var rgb = (function() {
            if (inBounds) {
              return vec3(chosen.value0)(chosen.value1)(chosen.value2);
            }
            ;
            return vec3(0.04)(0.06)(0.11);
          })();
          var outC = clamp3(add3(mix3(rgb)(vec3(0.98)(0.99)(1))(lineAlpha))(scale3(glowAlpha)(vec3(0.22)(0.74)(0.98))))(vec3(0)(0)(0))(vec3(1)(1)(1));
          return vec4(outC.value0)(outC.value1)(outC.value2)(1);
        };
      };
    };
  };
}, "presentSplit");
var nearestPaletteColor = /* @__PURE__ */ __name(function(pal) {
  return function(col) {
    var go = /* @__PURE__ */ __name(function($copy_i) {
      return function($copy_bestDist) {
        return function($copy_bestCol) {
          var $tco_var_i = $copy_i;
          var $tco_var_bestDist = $copy_bestDist;
          var $tco_done = false;
          var $tco_result;
          function $tco_loop(i, bestDist, bestCol) {
            var $44 = i >= 8;
            if ($44) {
              $tco_done = true;
              return bestCol;
            }
            ;
            var cand = at(pal)(i);
            var diff = sub3(col)(cand);
            var dist = dot3(diff)(diff);
            var $45 = dist < bestDist;
            if ($45) {
              $tco_var_i = i + 1 | 0;
              $tco_var_bestDist = dist;
              $copy_bestCol = cand;
              return;
            }
            ;
            $tco_var_i = i + 1 | 0;
            $tco_var_bestDist = bestDist;
            $copy_bestCol = bestCol;
            return;
          }
          __name($tco_loop, "$tco_loop");
          ;
          while (!$tco_done) {
            $tco_result = $tco_loop($tco_var_i, $tco_var_bestDist, $copy_bestCol);
          }
          ;
          return $tco_result;
        };
      };
    }, "go");
    return go(0)(999)(at(pal)(0));
  };
}, "nearestPaletteColor");
var luma = /* @__PURE__ */ __name(function(c) {
  return dot3(c)(vec3(0.299)(0.587)(0.114));
}, "luma");
var gaussian5x5Kernel = /* @__PURE__ */ fromArray([390625e-8, 0.015625, 0.0234375, 0.015625, 390625e-8, 0.015625, 0.0625, 0.09375, 0.0625, 0.015625, 0.0234375, 0.09375, 0.140625, 0.09375, 0.0234375, 0.015625, 0.0625, 0.09375, 0.0625, 0.015625, 390625e-8, 0.015625, 0.0234375, 0.015625, 390625e-8]);
var fetchRgb = /* @__PURE__ */ __name(function(tex) {
  return function(x) {
    return function(y) {
      var v = load2D(tex)(vec2i(x)(y));
      return vec3(v.value0)(v.value1)(v.value2);
    };
  };
}, "fetchRgb");
var quadrantStats = /* @__PURE__ */ __name(function(tex) {
  return function(cx) {
    return function(cy) {
      return function(dx0) {
        return function(dy0) {
          var go = /* @__PURE__ */ __name(function($copy_idx) {
            return function($copy_sumC) {
              return function($copy_sumSq) {
                var $tco_var_idx = $copy_idx;
                var $tco_var_sumC = $copy_sumC;
                var $tco_done = false;
                var $tco_result;
                function $tco_loop(idx, sumC, sumSq) {
                  var $51 = idx >= 9;
                  if ($51) {
                    var m = scale3(1 / 9)(sumC);
                    var v3 = sub3(scale3(1 / 9)(sumSq))(mul3(m)(m));
                    var v = maxF(0)(v3.value0 + v3.value1 + v3.value2);
                    $tco_done = true;
                    return {
                      mean: m,
                      "var": v
                    };
                  }
                  ;
                  var qy = div(euclideanRingInt)(idx)(3);
                  var qx = idx - (qy * 3 | 0) | 0;
                  var c = fetchRgb(tex)((cx + dx0 | 0) + qx | 0)((cy + dy0 | 0) + qy | 0);
                  $tco_var_idx = idx + 1 | 0;
                  $tco_var_sumC = add3(sumC)(c);
                  $copy_sumSq = add3(sumSq)(mul3(c)(c));
                  return;
                }
                __name($tco_loop, "$tco_loop");
                ;
                while (!$tco_done) {
                  $tco_result = $tco_loop($tco_var_idx, $tco_var_sumC, $copy_sumSq);
                }
                ;
                return $tco_result;
              };
            };
          }, "go");
          return go(0)(vec3(0)(0)(0))(vec3(0)(0)(0));
        };
      };
    };
  };
}, "quadrantStats");
var embossKernel = /* @__PURE__ */ (function() {
  return fromArray([-2, -1, 0, -1, 0, 1, 0, 1, 2]);
})();
var convolve5x5 = /* @__PURE__ */ __name(function(tex) {
  return function(v) {
    return function(stepPx) {
      return function(kernel) {
        var go = /* @__PURE__ */ __name(function($copy_idx) {
          return function($copy_acc) {
            var $tco_var_idx = $copy_idx;
            var $tco_done = false;
            var $tco_result;
            function $tco_loop(idx, acc) {
              var $60 = idx >= 25;
              if ($60) {
                $tco_done = true;
                return acc;
              }
              ;
              var w = at(kernel)(idx);
              var ky = div(euclideanRingInt)(idx)(5);
              var oy = (ky - 2 | 0) * stepPx | 0;
              var kx = idx - (ky * 5 | 0) | 0;
              var ox = (kx - 2 | 0) * stepPx | 0;
              var c = fetchRgb(tex)(v.value0 + ox | 0)(v.value1 + oy | 0);
              $tco_var_idx = idx + 1 | 0;
              $copy_acc = add3(acc)(scale3(w)(c));
              return;
            }
            __name($tco_loop, "$tco_loop");
            ;
            while (!$tco_done) {
              $tco_result = $tco_loop($tco_var_idx, $copy_acc);
            }
            ;
            return $tco_result;
          };
        }, "go");
        return go(0)(vec3(0)(0)(0));
      };
    };
  };
}, "convolve5x5");
var convolve3x3 = /* @__PURE__ */ __name(function(tex) {
  return function(v) {
    return function(stepPx) {
      return function(kernel) {
        var go = /* @__PURE__ */ __name(function($copy_idx) {
          return function($copy_acc) {
            var $tco_var_idx = $copy_idx;
            var $tco_done = false;
            var $tco_result;
            function $tco_loop(idx, acc) {
              var $67 = idx >= 9;
              if ($67) {
                $tco_done = true;
                return acc;
              }
              ;
              var w = at(kernel)(idx);
              var ky = div(euclideanRingInt)(idx)(3);
              var oy = (ky - 1 | 0) * stepPx | 0;
              var kx = idx - (ky * 3 | 0) | 0;
              var ox = (kx - 1 | 0) * stepPx | 0;
              var c = fetchRgb(tex)(v.value0 + ox | 0)(v.value1 + oy | 0);
              $tco_var_idx = idx + 1 | 0;
              $copy_acc = add3(acc)(scale3(w)(c));
              return;
            }
            __name($tco_loop, "$tco_loop");
            ;
            while (!$tco_done) {
              $tco_result = $tco_loop($tco_var_idx, $copy_acc);
            }
            ;
            return $tco_result;
          };
        }, "go");
        return go(0)(vec3(0)(0)(0));
      };
    };
  };
}, "convolve3x3");
var bayer4x4 = /* @__PURE__ */ fromArray([0.03125, 0.53125, 0.15625, 0.65625, 0.78125, 0.28125, 0.90625, 0.40625, 0.21875, 0.71875, 0.09375, 0.59375, 0.96875, 0.46875, 0.84375, 0.34375]);
var filterPixel = /* @__PURE__ */ __name(function(params) {
  return function(srcTex) {
    return function(v) {
      return function(v1) {
        var wf = maxF(1)(toNumber(v1.value0));
        var u = (toNumber(v.value0) + 0.5) / wf;
        var strength = clampF(params.strength)(0)(1);
        var stepPx = maxF(1)(floor3(params.radius + 0.5));
        var stepI = floor2(stepPx);
        var src = fetchRgb(srcTex)(v.value0)(v.value1);
        var hf = maxF(1)(toNumber(v1.value1));
        var v2 = (toNumber(v.value1) + 0.5) / hf;
        var filtered = (function() {
          if (params.mode instanceof Sobel) {
            var gy = convolve3x3(srcTex)(v)(stepI)(sobelYKernel);
            var gx = convolve3x3(srcTex)(v)(stepI)(sobelXKernel);
            var edge = clampF(sqrt2(dot3(gx)(gx) + dot3(gy)(gy)) * (0.95 + params.mode.value0 * 0.85))(0)(1.4);
            var darkBase = scale3(0.14)(src);
            var angle = atan22(luma(gy))(luma(gx));
            var neon = vec3(0.45 + 0.55 * cos2(angle + params.time * 0.8))(0.45 + 0.55 * cos2(angle + params.time * 0.8 + 2.094))(0.55 + 0.45 * cos2(angle + params.time * 0.8 + 4.188));
            return add3(darkBase)(scale3(edge)(neon));
          }
          ;
          if (params.mode instanceof GaussianBlur) {
            return convolve5x5(srcTex)(v)(stepI)(gaussian5x5Kernel);
          }
          ;
          if (params.mode instanceof ChromaticAberration) {
            var dy = v2 - 0.5;
            var dx = u - 0.5;
            var dist = sqrt2(dx * dx + dy * dy);
            var shiftPx = floor2(dist * (6 + params.radius * 7.5) * params.mode.value0 + 0.5);
            var sx = (function() {
              var $77 = dx >= 0;
              if ($77) {
                return shiftPx;
              }
              ;
              return -shiftPx | 0;
            })();
            var sy = (function() {
              var $78 = dy >= 0;
              if ($78) {
                return div(euclideanRingInt)(shiftPx)(2);
              }
              ;
              return -div(euclideanRingInt)(shiftPx)(2) | 0;
            })();
            var rCol = fetchRgb(srcTex)(v.value0 + sx | 0)(v.value1 + sy | 0);
            var vig = 1 - smoothstep(0.42)(0.92)(dist) * 0.34;
            var bCol = fetchRgb(srcTex)(v.value0 - sx | 0)(v.value1 - sy | 0);
            return scale3(vig)(vec3(rCol.value0)(src.value1)(bCol.value2));
          }
          ;
          if (params.mode instanceof Dither) {
            var by = v.value1 - (div(euclideanRingInt)(v.value1)(4) * 4 | 0) | 0;
            var bx = v.value0 - (div(euclideanRingInt)(v.value0)(4) * 4 | 0) | 0;
            var bayerIdx = (by * 4 | 0) + bx | 0;
            var threshold = at(bayer4x4)(bayerIdx) - 0.5;
            var amp = 0.22 + params.mode.value0 * 0.16 + params.radius * 0.04;
            var dithered = clamp3(add3(src)(vec3(threshold * amp)(threshold * amp)(threshold * amp)))(vec3(0)(0)(0))(vec3(1)(1)(1));
            return nearestPaletteColor(retroPalette)(dithered);
          }
          ;
          if (params.mode instanceof CRT) {
            var cy = v2 * 2 - 1;
            var cx = u * 2 - 1;
            var r2 = cx * cx + cy * cy;
            var warp = 1 + r2 * (0.08 + params.radius * 0.03);
            var wv = cy * warp * 0.5 + 0.5;
            var wu = cx * warp * 0.5 + 0.5;
            var inside = wu >= 0 && (wu <= 1 && (wv >= 0 && wv <= 1));
            if (inside) {
              var wy = floor2(wv * hf);
              var wx = floor2(wu * wf);
              var vig = 1 - r2 * 0.22;
              var triad = v.value0 - (div(euclideanRingInt)(v.value0)(3) * 3 | 0) | 0;
              var scan = 1 - (0.28 + params.mode.value0 * 0.18) * (0.5 - 0.5 * cos2(wv * hf * 3.1415926));
              var mask = (function() {
                var $94 = triad === 0;
                if ($94) {
                  return vec3(1.18)(0.88)(0.88);
                }
                ;
                var $95 = triad === 1;
                if ($95) {
                  return vec3(0.88)(1.18)(0.88);
                }
                ;
                return vec3(0.88)(0.88)(1.18);
              })();
              var cR = fetchRgb(srcTex)(wx + 1 | 0)(wy);
              var cG = fetchRgb(srcTex)(wx)(wy);
              var cB = fetchRgb(srcTex)(wx - 1 | 0)(wy);
              var rgb = vec3(cR.value0)(cG.value1)(cB.value2);
              return scale3(scan * vig * 1.08)(mul3(rgb)(mask));
            }
            ;
            return vec3(0.02)(0.02)(0.03);
          }
          ;
          if (params.mode instanceof Emboss) {
            var emb = convolve3x3(srcTex)(v)(stepI)(embossKernel);
            var gray = clampF(luma(emb) * (0.75 + params.mode.value0 * 0.45) + 0.5)(0)(1);
            var metallic = scale3(gray)(vec3(0.94)(0.96)(1.04));
            var tinted = mix3(metallic)(scale3(gray)(mul3(src)(vec3(1.55)(1.52)(1.48))))(0.38);
            return tinted;
          }
          ;
          if (params.mode instanceof OilPaint) {
            var q3 = quadrantStats(srcTex)(v.value0)(v.value1)(0)(0);
            var q2 = quadrantStats(srcTex)(v.value0)(v.value1)(-2 | 0)(0);
            var q1 = quadrantStats(srcTex)(v.value0)(v.value1)(0)(-2 | 0);
            var q0 = quadrantStats(srcTex)(v.value0)(v.value1)(-2 | 0)(-2 | 0);
            var b23 = (function() {
              var $110 = q3["var"] + 5e-4 < q2["var"];
              if ($110) {
                return q3;
              }
              ;
              return q2;
            })();
            var b01 = (function() {
              var $111 = q1["var"] + 5e-4 < q0["var"];
              if ($111) {
                return q1;
              }
              ;
              return q0;
            })();
            var best = (function() {
              var $112 = b23["var"] + 5e-4 < b01["var"];
              if ($112) {
                return b23.mean;
              }
              ;
              return b01.mean;
            })();
            var lum = luma(best);
            return mix3(vec3(lum)(lum)(lum))(best)(1.22);
          }
          ;
          throw new Error("Failed pattern match at FilterLab (line 233, column 16 - line 337, column 44): " + [params.mode.constructor.name]);
        })();
        var blended = clamp3(mix3(src)(filtered)(strength))(vec3(0)(0)(0))(vec3(1)(1)(1));
        return vec4(blended.value0)(blended.value1)(blended.value2)(1);
      };
    };
  };
}, "filterPixel");
export {
  CRT,
  ChromaticAberration,
  Dither,
  Emboss,
  FixedArray,
  GaussianBlur,
  LinearClamp,
  LinearRepeat,
  OilPaint,
  Sobel,
  StorageTexture2D,
  Texture2D,
  Vec2,
  Vec2i,
  Vec3,
  Vec3i,
  Vec4,
  at,
  filterPixel,
  fromArray,
  length2 as length,
  load2D,
  presentSplit,
  sample2D,
  vec2,
  vec2i,
  vec3,
  vec4
};
