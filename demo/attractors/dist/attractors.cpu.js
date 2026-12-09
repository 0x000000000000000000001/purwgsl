var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// demo/attractors/output/Data.EuclideanRing/foreign.js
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

// demo/attractors/output/Data.Ring/foreign.js
var intSub = /* @__PURE__ */ __name(function(x) {
  return function(y) {
    return x - y | 0;
  };
}, "intSub");

// demo/attractors/output/Data.Semiring/foreign.js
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

// demo/attractors/output/Data.Unit/foreign.js
var unit = void 0;

// demo/attractors/output/Data.Semiring/index.js
var semiringInt = {
  add: intAdd,
  zero: 0,
  mul: intMul,
  one: 1
};

// demo/attractors/output/Data.Ring/index.js
var ringInt = {
  sub: intSub,
  Semiring0: /* @__PURE__ */ __name(function() {
    return semiringInt;
  }, "Semiring0")
};

// demo/attractors/output/Data.CommutativeRing/index.js
var commutativeRingInt = {
  Ring0: /* @__PURE__ */ __name(function() {
    return ringInt;
  }, "Ring0")
};

// demo/attractors/output/Data.Eq/foreign.js
var refEq = /* @__PURE__ */ __name(function(r1) {
  return function(r2) {
    return r1 === r2;
  };
}, "refEq");
var eqIntImpl = refEq;

// demo/attractors/output/Data.Eq/index.js
var eqInt = {
  eq: eqIntImpl
};

// demo/attractors/output/Data.EuclideanRing/index.js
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

// demo/attractors/output/Data.Int/foreign.js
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

// demo/attractors/output/Control.Semigroupoid/index.js
var semigroupoidFn = {
  compose: /* @__PURE__ */ __name(function(f) {
    return function(g) {
      return function(x) {
        return f(g(x));
      };
    };
  }, "compose")
};

// demo/attractors/output/Control.Category/index.js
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

// demo/attractors/output/Data.Boolean/index.js
var otherwise = true;

// demo/attractors/output/Data.Bounded/foreign.js
var topInt = 2147483647;
var bottomInt = -2147483648;
var topChar = String.fromCharCode(65535);
var bottomChar = String.fromCharCode(0);
var topNumber = Number.POSITIVE_INFINITY;
var bottomNumber = Number.NEGATIVE_INFINITY;

// demo/attractors/output/Data.Ord/foreign.js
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

// demo/attractors/output/Data.Ordering/index.js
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

// demo/attractors/output/Data.Ord/index.js
var ordInt = /* @__PURE__ */ (function() {
  return {
    compare: ordIntImpl(LT.value)(EQ.value)(GT.value),
    Eq0: /* @__PURE__ */ __name(function() {
      return eqInt;
    }, "Eq0")
  };
})();

// demo/attractors/output/Data.Bounded/index.js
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

// demo/attractors/output/Data.Maybe/index.js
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

// demo/attractors/output/Data.Number/foreign.js
var isFiniteImpl = isFinite;
var cos = Math.cos;
var floor = Math.floor;
var log = Math.log;
var pow = /* @__PURE__ */ __name(function(n) {
  return function(p) {
    return Math.pow(n, p);
  };
}, "pow");
var sin = Math.sin;
var sqrt = Math.sqrt;

// demo/attractors/output/Data.Int/index.js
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

// demo/attractors/output/Purwgsl.Atomic/foreign.js
var newAtomicU32Buffer = /* @__PURE__ */ __name((len) => new Uint32Array(Math.max(0, len | 0)), "newAtomicU32Buffer");
var newAtomicI32Buffer = /* @__PURE__ */ __name((len) => new Int32Array(Math.max(0, len | 0)), "newAtomicI32Buffer");
var fromIntArrayU32 = /* @__PURE__ */ __name((arr) => {
  const out = new Uint32Array(arr.length);
  for (let i = 0; i < arr.length; i++) out[i] = arr[i] >>> 0;
  return out;
}, "fromIntArrayU32");
var toIntArrayU32 = /* @__PURE__ */ __name((buf) => {
  const out = new Array(buf.length);
  for (let i = 0; i < buf.length; i++) out[i] = buf[i] | 0;
  return out;
}, "toIntArrayU32");
var clearU32 = /* @__PURE__ */ __name((buf) => {
  buf.fill(0);
}, "clearU32");
var lengthU32 = /* @__PURE__ */ __name((buf) => buf.length | 0, "lengthU32");
var loadU32 = /* @__PURE__ */ __name((buf) => (idx) => buf[idx >>> 0] | 0, "loadU32");
var storeU32 = /* @__PURE__ */ __name((buf) => (idx) => (val) => {
  buf[idx >>> 0] = val >>> 0;
}, "storeU32");
var addU32 = /* @__PURE__ */ __name((buf) => (idx) => (delta) => {
  const i = idx >>> 0;
  const old = buf[i];
  buf[i] = old + (delta >>> 0) >>> 0;
  return old | 0;
}, "addU32");
var maxU32 = /* @__PURE__ */ __name((buf) => (idx) => (val) => {
  const i = idx >>> 0;
  const old = buf[i];
  const v = val >>> 0;
  if (v > old) buf[i] = v;
  return old | 0;
}, "maxU32");
var minU32 = /* @__PURE__ */ __name((buf) => (idx) => (val) => {
  const i = idx >>> 0;
  const old = buf[i];
  const v = val >>> 0;
  if (v < old) buf[i] = v;
  return old | 0;
}, "minU32");
var exchangeU32 = /* @__PURE__ */ __name((buf) => (idx) => (val) => {
  const i = idx >>> 0;
  const old = buf[i];
  buf[i] = val >>> 0;
  return old | 0;
}, "exchangeU32");
var casExchangedU32 = /* @__PURE__ */ __name((buf) => (idx) => (cmp) => (val) => {
  const i = idx >>> 0;
  const old = buf[i];
  if (old === cmp >>> 0) {
    buf[i] = val >>> 0;
    return true;
  }
  return false;
}, "casExchangedU32");
var doAtomic = /* @__PURE__ */ __name((_eff) => (next) => next, "doAtomic");

// demo/attractors/output/Purwgsl.Buffer/foreign.js
var length = /* @__PURE__ */ __name((arr) => arr.length, "length");
var index = /* @__PURE__ */ __name((arr) => (i) => arr[i], "index");

// demo/attractors/output/Purwgsl.Math/index.js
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
var log2 = log;
var cos2 = cos;
var clampF = /* @__PURE__ */ __name(function(x) {
  return function(lo) {
    return function(hi) {
      return maxF(lo)(minF(hi)(x));
    };
  };
}, "clampF");

// demo/attractors/output/Purwgsl.Random/foreign.js
var imul = /* @__PURE__ */ __name((a) => (b) => Math.imul(a, b), "imul");
var _buf = new ArrayBuffer(4);
var _i32 = new Int32Array(_buf);
var _f32 = new Float32Array(_buf);

// demo/attractors/output/Purwgsl.Vec/index.js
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

// demo/attractors/output/Purwgsl.Random/index.js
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

// demo/attractors/output/Attractors/index.js
var Clifford = /* @__PURE__ */ (function() {
  function Clifford2(value0) {
    this.value0 = value0;
  }
  __name(Clifford2, "Clifford");
  ;
  Clifford2.create = function(value0) {
    return new Clifford2(value0);
  };
  return Clifford2;
})();
var PeterDeJong = /* @__PURE__ */ (function() {
  function PeterDeJong2(value0) {
    this.value0 = value0;
  }
  __name(PeterDeJong2, "PeterDeJong");
  ;
  PeterDeJong2.create = function(value0) {
    return new PeterDeJong2(value0);
  };
  return PeterDeJong2;
})();
var Ikeda = /* @__PURE__ */ (function() {
  function Ikeda2(value0) {
    this.value0 = value0;
  }
  __name(Ikeda2, "Ikeda");
  ;
  Ikeda2.create = function(value0) {
    return new Ikeda2(value0);
  };
  return Ikeda2;
})();
var Svensson = /* @__PURE__ */ (function() {
  function Svensson2(value0) {
    this.value0 = value0;
  }
  __name(Svensson2, "Svensson");
  ;
  Svensson2.create = function(value0) {
    return new Svensson2(value0);
  };
  return Svensson2;
})();
var stepAttractor = /* @__PURE__ */ __name(function(kind) {
  return function(a) {
    return function(b) {
      return function(c) {
        return function(d) {
          return function(x) {
            return function(y) {
              if (kind instanceof Clifford) {
                return vec2(sin2(a * y) + c * cos2(a * x))(sin2(b * x) + d * cos2(b * y));
              }
              ;
              if (kind instanceof PeterDeJong) {
                return vec2(sin2(a * y) - cos2(b * x))(sin2(c * x) - cos2(d * y));
              }
              ;
              if (kind instanceof Ikeda) {
                var r2 = x * x + y * y;
                var t = c - d / (1 + r2);
                var st = sin2(t);
                var ct = cos2(t);
                return vec2(1 + a * (x * ct - y * st))(b * (x * st + y * ct));
              }
              ;
              if (kind instanceof Svensson) {
                return vec2(d * sin2(a * x) - sin2(b * y))(c * cos2(a * x) + cos2(b * y));
              }
              ;
              throw new Error("Failed pattern match at Attractors (line 77, column 34 - line 99, column 48): " + [kind.constructor.name]);
            };
          };
        };
      };
    };
  };
}, "stepAttractor");
var samplePalette = /* @__PURE__ */ __name(function(palette) {
  return function(tRaw) {
    var t = clampF(tRaw)(0)(1);
    var n = length(palette);
    var pos = t * toNumber((function() {
      var $5 = n > 1;
      if ($5) {
        return n - 1 | 0;
      }
      ;
      return 1;
    })());
    var i0 = floor2(pos);
    var i1 = (function() {
      var $6 = (i0 + 1 | 0) < n;
      if ($6) {
        return i0 + 1 | 0;
      }
      ;
      return n - 1 | 0;
    })();
    var f = pos - toNumber(i0);
    var c1 = index(palette)((function() {
      var $7 = i1 < 0;
      if ($7) {
        return 0;
      }
      ;
      return i1;
    })());
    var v1 = vec3(c1.value0)(c1.value1)(c1.value2);
    var c0 = index(palette)((function() {
      var $13 = i0 < 0;
      if ($13) {
        return 0;
      }
      ;
      var $14 = i0 >= n;
      if ($14) {
        return n - 1 | 0;
      }
      ;
      return i0;
    })());
    var v0 = vec3(c0.value0)(c0.value1)(c0.value2);
    return mix3(v0)(v1)(f);
  };
}, "samplePalette");
var runBurnIn = /* @__PURE__ */ __name(function(kind) {
  return function(a) {
    return function(b) {
      return function(c) {
        return function(d) {
          return function(x0) {
            return function(y0) {
              var go = /* @__PURE__ */ __name(function($copy_step) {
                return function($copy_x) {
                  return function($copy_y) {
                    var $tco_var_step = $copy_step;
                    var $tco_var_x = $copy_x;
                    var $tco_done = false;
                    var $tco_result;
                    function $tco_loop(step, x, y) {
                      var $20 = step >= 16;
                      if ($20) {
                        $tco_done = true;
                        return vec2(x)(y);
                      }
                      ;
                      var p = stepAttractor(kind)(a)(b)(c)(d)(x)(y);
                      $tco_var_step = step + 1 | 0;
                      $tco_var_x = p.value0;
                      $copy_y = p.value1;
                      return;
                    }
                    __name($tco_loop, "$tco_loop");
                    ;
                    while (!$tco_done) {
                      $tco_result = $tco_loop($tco_var_step, $tco_var_x, $copy_y);
                    }
                    ;
                    return $tco_result;
                  };
                };
              }, "go");
              return go(0)(x0)(y0);
            };
          };
        };
      };
    };
  };
}, "runBurnIn");
var splatAttractor = /* @__PURE__ */ __name(function(params) {
  return function(histDensity) {
    return function(histVelocity) {
      return function(stats) {
        return function(seeds) {
          return function(tid) {
            var $24 = tid >= params.numThreads;
            if ($24) {
              return unit;
            }
            ;
            var wF = toNumber(params.width);
            var seedCount = length(seeds);
            var seedIdx = (function() {
              var $25 = seedCount > 0;
              if ($25) {
                return tid - (div(euclideanRingInt)(tid)(seedCount) * seedCount | 0) | 0;
              }
              ;
              return 0;
            })();
            var seed = index(seeds)(seedIdx);
            var histLen = lengthU32(histDensity);
            var halfW = wF * 0.5;
            var h1 = pcgHash((seed.salt + (tid * 7919 | 0) | 0) + (params.frameSeed * 104729 | 0) | 0);
            var h2 = pcgHash(h1 + 1337 | 0);
            var yInit = seed.start.value1 + randRange(h2)(-0.35)(0.35) * seed.weight;
            var xInit = seed.start.value0 + randRange(h1)(-0.35)(0.35) * seed.weight;
            var settled = runBurnIn(params.kind)(params.a)(params.b)(params.c)(params.d)(xInit)(yInit);
            var hF = toNumber(params.height);
            var halfH = hF * 0.5;
            var scaleY = halfH * params.zoom;
            var aspect = wF / maxF(1)(hF);
            var scaleX = scaleY / maxF(1e-4)((function() {
              var $38 = aspect < 1;
              if ($38) {
                return aspect;
              }
              ;
              return 1;
            })());
            var go = /* @__PURE__ */ __name(function(iter) {
              return function(x) {
                return function(y) {
                  return function(localMax) {
                    return function(localMin) {
                      return function(localHits) {
                        var $39 = iter >= params.itersPerThread;
                        if ($39) {
                          var $40 = localHits > 0;
                          if ($40) {
                            return doAtomic(maxU32(stats)(0)(localMax))(doAtomic(addU32(stats)(1)(localHits))(doAtomic(minU32(stats)(2)(localMin))(doAtomic(casExchangedU32(stats)(3)(0)(tid + 1 | 0))(unit))));
                          }
                          ;
                          return unit;
                        }
                        ;
                        var nxt = stepAttractor(params.kind)(params.a)(params.b)(params.c)(params.d)(x)(y);
                        var py = floor2(halfH - (nxt.value1 - params.panY) * scaleY);
                        var px = floor2(halfW + (nxt.value0 - params.panX) * scaleX);
                        var dy = nxt.value1 - y;
                        var dx = nxt.value0 - x;
                        var speed = sqrt2(dx * dx + dy * dy);
                        var velBin = floor2(clampF(speed * 16)(1)(64));
                        var $47 = px >= 0 && (px < params.width && (py >= 0 && py < params.height));
                        if ($47) {
                          var pixIdx = (py * params.width | 0) + px | 0;
                          var $48 = pixIdx >= 0 && pixIdx < histLen;
                          if ($48) {
                            var oldCount = addU32(histDensity)(pixIdx)(1);
                            var newCount = oldCount + 1 | 0;
                            var nextMax = (function() {
                              var $49 = newCount > localMax;
                              if ($49) {
                                return newCount;
                              }
                              ;
                              return localMax;
                            })();
                            var nextMin = (function() {
                              var $50 = newCount < localMin;
                              if ($50) {
                                return newCount;
                              }
                              ;
                              return localMin;
                            })();
                            return doAtomic(addU32(histVelocity)(pixIdx)(velBin))(go(iter + 1 | 0)(nxt.value0)(nxt.value1)(nextMax)(nextMin)(localHits + 1 | 0));
                          }
                          ;
                          return go(iter + 1 | 0)(nxt.value0)(nxt.value1)(localMax)(localMin)(localHits);
                        }
                        ;
                        return go(iter + 1 | 0)(nxt.value0)(nxt.value1)(localMax)(localMin)(localHits);
                      };
                    };
                  };
                };
              };
            }, "go");
            return go(0)(settled.value0)(settled.value1)(0)(2147483647)(0);
          };
        };
      };
    };
  };
}, "splatAttractor");
var readBin = /* @__PURE__ */ __name(function(buf) {
  return function(w) {
    return function(h) {
      return function(x) {
        return function(y) {
          var cy = (function() {
            var $51 = y < 0;
            if ($51) {
              return 0;
            }
            ;
            var $52 = y >= h;
            if ($52) {
              return h - 1 | 0;
            }
            ;
            return y;
          })();
          var cx = (function() {
            var $53 = x < 0;
            if ($53) {
              return 0;
            }
            ;
            var $54 = x >= w;
            if ($54) {
              return w - 1 | 0;
            }
            ;
            return x;
          })();
          var idx = (cy * w | 0) + cx | 0;
          return toNumber(index(buf)(idx));
        };
      };
    };
  };
}, "readBin");
var tonemapAttractor = /* @__PURE__ */ __name(function(params) {
  return function(histDensity) {
    return function(histVelocity) {
      return function(stats) {
        return function(palette) {
          return function(uv) {
            var px = floor2(clampF(uv.value0)(0)(0.999999) * toNumber(params.width));
            var maxPeak = maxF(4)(toNumber(index(stats)(0)));
            var py = floor2(clampF(uv.value1)(0)(0.999999) * toNumber(params.height));
            var idx = (py * params.width | 0) + px | 0;
            var rawCount = toNumber(index(histDensity)(idx));
            var rawVel = toNumber(index(histVelocity)(idx));
            var meanSpeed = (function() {
              var $61 = rawCount > 0.5;
              if ($61) {
                return rawVel / rawCount / 48;
              }
              ;
              return 0.35;
            })();
            var nD = readBin(histDensity)(params.width)(params.height)(px)(py + 1 | 0);
            var nL = readBin(histDensity)(params.width)(params.height)(px - 1 | 0)(py);
            var nR = readBin(histDensity)(params.width)(params.height)(px + 1 | 0)(py);
            var nU = readBin(histDensity)(params.width)(params.height)(px)(py - 1 | 0);
            var haloCount = (nL + nR + nU + nD) * 0.25;
            var dy = uv.value1 - 0.5;
            var dx = uv.value0 - 0.5;
            var vig = clampF(1 - (dx * dx + dy * dy) * 1.15)(0.25)(1);
            var denom = log2(1 + maxPeak * 0.85);
            var haloLog = log2(1 + haloCount * params.exposure * 0.7) / maxF(1e-3)(denom);
            var coreLog = log2(1 + rawCount * params.exposure) / maxF(1e-3)(denom);
            var density = clampF(coreLog + haloLog * params.glow * 0.42)(0)(1.45);
            var intensity = pow3(clampF(density)(0)(1))(1 / maxF(0.25)(params.gamma));
            var palT = clampF(density * (1 - params.colorMix * 0.45) + meanSpeed * params.colorMix * 0.65)(0)(1);
            var palCol = samplePalette(palette)(palT);
            var hotCore = pow3(clampF(coreLog * 1.08)(0)(1))(3.2) * 0.55;
            var veil = add3(scale3(intensity * 1.18)(palCol))(vec3(hotCore)(hotCore * 0.96)(hotCore * 1.04));
            var bgCol = scale3(vig)(vec3(0.018)(0.026)(0.056));
            var rgb = clamp3(add3(bgCol)(veil))(vec3(0)(0)(0))(vec3(1)(1)(1));
            return vec4(rgb.value0)(rgb.value1)(rgb.value2)(1);
          };
        };
      };
    };
  };
}, "tonemapAttractor");
var clearBuffers = /* @__PURE__ */ __name(function(params) {
  return function(histDensity) {
    return function(histVelocity) {
      return function(stats) {
        return function(idx) {
          var clearStats = (function() {
            var $66 = idx === 0 && lengthU32(stats) >= 4;
            if ($66) {
              return doAtomic(storeU32(stats)(0)(0))(doAtomic(storeU32(stats)(1)(0))(doAtomic(storeU32(stats)(2)(2147483647))(storeU32(stats)(3)(0))));
            }
            ;
            return unit;
          })();
          var clearPixel = (function() {
            var $67 = idx < params.pixelCount && idx < lengthU32(histDensity);
            if ($67) {
              var $68 = params.decayNum <= 0;
              if ($68) {
                return doAtomic(storeU32(histDensity)(idx)(0))(storeU32(histVelocity)(idx)(0));
              }
              ;
              var oldV = loadU32(histVelocity)(idx);
              var oldD = loadU32(histDensity)(idx);
              var newV = div(euclideanRingInt)(oldV * params.decayNum | 0)(100);
              var newD = div(euclideanRingInt)(oldD * params.decayNum | 0)(100);
              return doAtomic(exchangeU32(histDensity)(idx)(newD))(doAtomic(exchangeU32(histVelocity)(idx)(newV))(unit));
            }
            ;
            return unit;
          })();
          return doAtomic(clearStats)(clearPixel);
        };
      };
    };
  };
}, "clearBuffers");
export {
  Clifford,
  Ikeda,
  PeterDeJong,
  Svensson,
  Vec2,
  Vec3,
  Vec4,
  clearBuffers,
  clearU32,
  fromIntArrayU32,
  newAtomicI32Buffer,
  newAtomicU32Buffer,
  pcgHash,
  rand01,
  randRange,
  splatAttractor,
  stepAttractor,
  toIntArrayU32,
  tonemapAttractor,
  vec2,
  vec3,
  vec4
};
