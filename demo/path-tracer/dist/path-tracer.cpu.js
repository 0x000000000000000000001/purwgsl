// demo/path-tracer/output/Data.Int/foreign.js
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

// demo/path-tracer/output/Control.Semigroupoid/index.js
var semigroupoidFn = {
  compose: function(f) {
    return function(g) {
      return function(x) {
        return f(g(x));
      };
    };
  }
};

// demo/path-tracer/output/Control.Category/index.js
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

// demo/path-tracer/output/Data.Boolean/index.js
var otherwise = true;

// demo/path-tracer/output/Data.Bounded/foreign.js
var topInt = 2147483647;
var bottomInt = -2147483648;
var topChar = String.fromCharCode(65535);
var bottomChar = String.fromCharCode(0);
var topNumber = Number.POSITIVE_INFINITY;
var bottomNumber = Number.NEGATIVE_INFINITY;

// demo/path-tracer/output/Data.Ord/foreign.js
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

// demo/path-tracer/output/Data.Eq/foreign.js
var refEq = function(r1) {
  return function(r2) {
    return r1 === r2;
  };
};
var eqIntImpl = refEq;

// demo/path-tracer/output/Data.Eq/index.js
var eqInt = {
  eq: eqIntImpl
};

// demo/path-tracer/output/Data.Ordering/index.js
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

// demo/path-tracer/output/Data.Ord/index.js
var ordInt = /* @__PURE__ */ (function() {
  return {
    compare: ordIntImpl(LT.value)(EQ.value)(GT.value),
    Eq0: function() {
      return eqInt;
    }
  };
})();

// demo/path-tracer/output/Data.Bounded/index.js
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

// demo/path-tracer/output/Data.Maybe/index.js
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

// demo/path-tracer/output/Data.Number/foreign.js
var isFiniteImpl = isFinite;
var abs = Math.abs;
var cos = Math.cos;
var floor = Math.floor;
var pow = function(n) {
  return function(p) {
    return Math.pow(n, p);
  };
};
var sin = Math.sin;
var sqrt = Math.sqrt;

// demo/path-tracer/output/Data.Number/index.js
var pi = 3.141592653589793;

// demo/path-tracer/output/Data.Int/index.js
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

// demo/path-tracer/output/Purwgsl.Buffer/foreign.js
var index = (arr) => (i) => arr[i];

// demo/path-tracer/output/Purwgsl.Math/index.js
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
var floor3 = floor;
var cos2 = cos;
var clampF = function(x) {
  return function(lo) {
    return function(hi) {
      return maxF(lo)(minF(hi)(x));
    };
  };
};
var abs2 = abs;

// demo/path-tracer/output/Purwgsl.Vec/index.js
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
var sub3 = function(v) {
  return function(v1) {
    return new Vec3(v.value0 - v1.value0, v.value1 - v1.value1, v.value2 - v1.value2);
  };
};
var scale3 = function(s) {
  return function(v) {
    return new Vec3(v.value0 * s, v.value1 * s, v.value2 * s);
  };
};
var pow3 = function(v) {
  return function(v1) {
    return new Vec3(pow(v.value0)(v1.value0), pow(v.value1)(v1.value1), pow(v.value2)(v1.value2));
  };
};
var neg3 = function(v) {
  return new Vec3(-v.value0, -v.value1, -v.value2);
};
var mul3 = function(v) {
  return function(v1) {
    return new Vec3(v.value0 * v1.value0, v.value1 * v1.value1, v.value2 * v1.value2);
  };
};
var mix3 = function(v) {
  return function(v1) {
    return function(t) {
      return new Vec3(v.value0 + (v1.value0 - v.value0) * t, v.value1 + (v1.value1 - v.value1) * t, v.value2 + (v1.value2 - v.value2) * t);
    };
  };
};
var min3 = function(v) {
  return function(v1) {
    return new Vec3((function() {
      var $469 = v.value0 < v1.value0;
      if ($469) {
        return v.value0;
      }
      ;
      return v1.value0;
    })(), (function() {
      var $470 = v.value1 < v1.value1;
      if ($470) {
        return v.value1;
      }
      ;
      return v1.value1;
    })(), (function() {
      var $471 = v.value2 < v1.value2;
      if ($471) {
        return v.value2;
      }
      ;
      return v1.value2;
    })());
  };
};
var max3 = function(v) {
  return function(v1) {
    return new Vec3((function() {
      var $488 = v.value0 > v1.value0;
      if ($488) {
        return v.value0;
      }
      ;
      return v1.value0;
    })(), (function() {
      var $489 = v.value1 > v1.value1;
      if ($489) {
        return v.value1;
      }
      ;
      return v1.value1;
    })(), (function() {
      var $490 = v.value2 > v1.value2;
      if ($490) {
        return v.value2;
      }
      ;
      return v1.value2;
    })());
  };
};
var length3 = function(v) {
  return sqrt(v.value0 * v.value0 + v.value1 * v.value1 + v.value2 * v.value2);
};
var normalize3 = function(v) {
  var len = length3(v);
  var $515 = len === 0;
  if ($515) {
    return new Vec3(0, 0, 0);
  }
  ;
  return new Vec3(v.value0 / len, v.value1 / len, v.value2 / len);
};
var dot3 = function(v) {
  return function(v1) {
    return v.value0 * v1.value0 + v.value1 * v1.value1 + v.value2 * v1.value2;
  };
};
var reflect3 = function(i) {
  return function(n) {
    return sub3(i)(scale3(2 * dot3(n)(i))(n));
  };
};
var cross3 = function(v) {
  return function(v1) {
    return new Vec3(v.value1 * v1.value2 - v.value2 * v1.value1, v.value2 * v1.value0 - v.value0 * v1.value2, v.value0 * v1.value1 - v.value1 * v1.value0);
  };
};
var add3 = function(v) {
  return function(v1) {
    return new Vec3(v.value0 + v1.value0, v.value1 + v1.value1, v.value2 + v1.value2);
  };
};

// demo/path-tracer/output/Purwgsl.Hof/index.js
var sampleHemisphere = function(n) {
  return function(u1) {
    return function(u2) {
      return function(k) {
        var r = sqrt2((function() {
          var $9 = u2 < 0;
          if ($9) {
            return 0;
          }
          ;
          return u2;
        })());
        var phi = 2 * pi2 * u1;
        var nz = vec3Z(n);
        var sgn = (function() {
          var $10 = nz < 0;
          if ($10) {
            return -1;
          }
          ;
          return 1;
        })();
        var ny = vec3Y(n);
        var nx = vec3X(n);
        var lz2 = 1 - u2;
        var lz = sqrt2((function() {
          var $11 = lz2 > 0;
          if ($11) {
            return lz2;
          }
          ;
          return 0;
        })());
        var pdf = lz / pi2;
        var ly = r * sin2(phi);
        var lx = r * cos2(phi);
        var a = -1 / (sgn + nz);
        var b = nx * ny * a;
        var bitangent = vec3(b)(sgn + ny * ny * a)(-ny);
        var tangent = vec3(1 + sgn * nx * nx * a)(sgn * b)(-(sgn * nx));
        var worldDir = normalize3(add3(add3(scale3(lx)(tangent))(scale3(ly)(bitangent)))(scale3(lz)(n)));
        return k(worldDir)(pdf);
      };
    };
  };
};
var foldRangeWhile = function(start) {
  return function(end) {
    return function(init) {
      return function(keepGoing) {
        return function(step) {
          var go = function($copy_i) {
            return function($copy_acc) {
              var $tco_var_i = $copy_i;
              var $tco_done = false;
              var $tco_result;
              function $tco_loop(i, acc) {
                var $12 = i >= end;
                if ($12) {
                  $tco_done = true;
                  return acc;
                }
                ;
                var $13 = keepGoing(acc);
                if ($13) {
                  $tco_var_i = i + 1 | 0;
                  $copy_acc = step(i)(acc);
                  return;
                }
                ;
                $tco_done = true;
                return acc;
              }
              ;
              while (!$tco_done) {
                $tco_result = $tco_loop($tco_var_i, $copy_acc);
              }
              ;
              return $tco_result;
            };
          };
          return go(start)(init);
        };
      };
    };
  };
};
var foldRange = function(start) {
  return function(end) {
    return function(init) {
      return function(step) {
        var go = function($copy_i) {
          return function($copy_acc) {
            var $tco_var_i = $copy_i;
            var $tco_done = false;
            var $tco_result;
            function $tco_loop(i, acc) {
              var $14 = i >= end;
              if ($14) {
                $tco_done = true;
                return acc;
              }
              ;
              $tco_var_i = i + 1 | 0;
              $copy_acc = step(i)(acc);
              return;
            }
            ;
            while (!$tco_done) {
              $tco_result = $tco_loop($tco_var_i, $copy_acc);
            }
            ;
            return $tco_result;
          };
        };
        return go(start)(init);
      };
    };
  };
};
var iterateN = function(n) {
  return function(init) {
    return function(step) {
      return foldRange(0)(n)(init)(step);
    };
  };
};

// demo/path-tracer/output/Purwgsl.Random/foreign.js
var imul = (a) => (b) => Math.imul(a, b);
var _buf = new ArrayBuffer(4);
var _i32 = new Int32Array(_buf);
var _f32 = new Float32Array(_buf);

// demo/path-tracer/output/Purwgsl.Random/index.js
var pcgHash = function(x) {
  var h0 = imul(x + 123456789 | 0)(747796405) + (-1403630843 | 0) | 0;
  var h1 = h0 ^ h0 >>> 16;
  var h2 = imul(h1)(-2048144789 | 0);
  var h3 = h2 ^ h2 >>> 13;
  var h4 = imul(h3)(-1028477387 | 0);
  return h4 ^ h4 >>> 16;
};
var rand01 = function(seed) {
  var h = pcgHash(seed);
  var mant = h >>> 8;
  return toNumber(mant) / 16777216;
};

// demo/path-tracer/output/PathTracer/index.js
var ClassicCornell = /* @__PURE__ */ (function() {
  function ClassicCornell2() {
  }
  ;
  ClassicCornell2.value = new ClassicCornell2();
  return ClassicCornell2;
})();
var PrismGallery = /* @__PURE__ */ (function() {
  function PrismGallery2() {
  }
  ;
  PrismGallery2.value = new PrismGallery2();
  return PrismGallery2;
})();
var TwilightLantern = /* @__PURE__ */ (function() {
  function TwilightLantern2() {
  }
  ;
  TwilightLantern2.value = new TwilightLantern2();
  return TwilightLantern2;
})();
var Lambertian = /* @__PURE__ */ (function() {
  function Lambertian2(value0) {
    this.value0 = value0;
  }
  ;
  Lambertian2.create = function(value0) {
    return new Lambertian2(value0);
  };
  return Lambertian2;
})();
var Metal = /* @__PURE__ */ (function() {
  function Metal2(value0, value1) {
    this.value0 = value0;
    this.value1 = value1;
  }
  ;
  Metal2.create = function(value0) {
    return function(value1) {
      return new Metal2(value0, value1);
    };
  };
  return Metal2;
})();
var Dielectric = /* @__PURE__ */ (function() {
  function Dielectric2(value0, value1) {
    this.value0 = value0;
    this.value1 = value1;
  }
  ;
  Dielectric2.create = function(value0) {
    return function(value1) {
      return new Dielectric2(value0, value1);
    };
  };
  return Dielectric2;
})();
var Emissive = /* @__PURE__ */ (function() {
  function Emissive2(value0) {
    this.value0 = value0;
  }
  ;
  Emissive2.create = function(value0) {
    return new Emissive2(value0);
  };
  return Emissive2;
})();
var schlick = function(cosine) {
  return function(refIdx) {
    var r0a = (1 - refIdx) / (1 + refIdx);
    var r0 = r0a * r0a;
    var om = clampF(1 - cosine)(0)(1);
    var om2 = om * om;
    return r0 + (1 - r0) * om2 * om2 * om;
  };
};
var pickCloser = function(current) {
  return function(cand) {
    if (cand instanceof Nothing) {
      return current;
    }
    ;
    if (cand instanceof Just) {
      if (current instanceof Nothing) {
        return new Just(cand.value0);
      }
      ;
      if (current instanceof Just) {
        var $36 = cand.value0.t < current.value0.t;
        if ($36) {
          return new Just(cand.value0);
        }
        ;
        return new Just(current.value0);
      }
      ;
      throw new Error("Failed pattern match at PathTracer (line 94, column 16 - line 96, column 66): " + [current.constructor.name]);
    }
    ;
    throw new Error("Failed pattern match at PathTracer (line 92, column 27 - line 96, column 66): " + [cand.constructor.name]);
  };
};
var withClosestHit = function(count) {
  return function(probe) {
    return function(onHit) {
      return function(onMiss) {
        var best = foldRange(0)(count)(Nothing.value)(function(i) {
          return function(acc) {
            return pickCloser(acc)(probe(i));
          };
        });
        if (best instanceof Just) {
          return onHit(best.value0);
        }
        ;
        if (best instanceof Nothing) {
          return onMiss;
        }
        ;
        throw new Error("Failed pattern match at PathTracer (line 87, column 5 - line 89, column 24): " + [best.constructor.name]);
      };
    };
  };
};
var nextRng = function(s) {
  return imul(s)(747796405) + 1013904223 | 0;
};
var randomUnitVec = function(s) {
  var z = 2 * rand01(s) - 1;
  var r = sqrt2(maxF(0)(1 - z * z));
  var a = 6.2831853 * rand01(nextRng(s));
  return vec3(r * cos2(a))(r * sin2(a))(z);
};
var makeCameraRay = function(params) {
  return function(v) {
    return function(v1) {
      return function(rng) {
        var jy = rand01(nextRng(rng));
        var jx = rand01(rng);
        var fw = maxF(1)(toNumber(v1.value0));
        var ndcX = (toNumber(v.value0) + jx) / fw * 2 - 1;
        var forward = normalize3(sub3(params.camTarget)(params.camPos));
        var right = normalize3(cross3(forward)(vec3(0)(1)(0)));
        var up = cross3(right)(forward);
        var fh = maxF(1)(toNumber(v1.value1));
        var ndcY = 1 - (toNumber(v.value1) + jy) / fh * 2;
        var aspect = fw / fh;
        var dir = normalize3(add3(add3(scale3(ndcX * aspect * params.fovScale)(right))(scale3(ndcY * params.fovScale)(up)))(forward));
        return {
          origin: params.camPos,
          dir
        };
      };
    };
  };
};
var hitWallZ = function(zPlane) {
  return function(nz) {
    return function(x0) {
      return function(x1) {
        return function(y0) {
          return function(y1) {
            return function(mat) {
              return function(ray) {
                var dz = vec3Z(ray.dir);
                var $49 = abs2(dz) < 1e-5;
                if ($49) {
                  return Nothing.value;
                }
                ;
                var t = (zPlane - vec3Z(ray.origin)) / dz;
                var $50 = t <= 12e-4;
                if ($50) {
                  return Nothing.value;
                }
                ;
                var pos = add3(ray.origin)(scale3(t)(ray.dir));
                var px = vec3X(pos);
                var py = vec3Y(pos);
                var $51 = px >= x0 && (px <= x1 && (py >= y0 && py <= y1));
                if ($51) {
                  var outN = vec3(0)(0)(nz);
                  var front = dot3(ray.dir)(outN) < 0;
                  var n = (function() {
                    if (front) {
                      return outN;
                    }
                    ;
                    return neg3(outN);
                  })();
                  return new Just({
                    t,
                    pos,
                    normal: n,
                    frontFace: front,
                    mat,
                    isCeilingLight: false
                  });
                }
                ;
                return Nothing.value;
              };
            };
          };
        };
      };
    };
  };
};
var hitWallY = function(yPlane) {
  return function(ny) {
    return function(x0) {
      return function(x1) {
        return function(z0) {
          return function(z1) {
            return function(isLight) {
              return function(mat) {
                return function(ray) {
                  var dy = vec3Y(ray.dir);
                  var $53 = abs2(dy) < 1e-5;
                  if ($53) {
                    return Nothing.value;
                  }
                  ;
                  var t = (yPlane - vec3Y(ray.origin)) / dy;
                  var $54 = t <= 12e-4;
                  if ($54) {
                    return Nothing.value;
                  }
                  ;
                  var pos = add3(ray.origin)(scale3(t)(ray.dir));
                  var px = vec3X(pos);
                  var pz = vec3Z(pos);
                  var $55 = px >= x0 && (px <= x1 && (pz >= z0 && pz <= z1));
                  if ($55) {
                    var outN = vec3(0)(ny)(0);
                    var front = dot3(ray.dir)(outN) < 0;
                    var n = (function() {
                      if (front) {
                        return outN;
                      }
                      ;
                      return neg3(outN);
                    })();
                    return new Just({
                      t,
                      pos,
                      normal: n,
                      frontFace: front,
                      mat,
                      isCeilingLight: isLight
                    });
                  }
                  ;
                  return Nothing.value;
                };
              };
            };
          };
        };
      };
    };
  };
};
var hitWallX = function(xPlane) {
  return function(nx) {
    return function(y0) {
      return function(y1) {
        return function(z0) {
          return function(z1) {
            return function(mat) {
              return function(ray) {
                var dx = vec3X(ray.dir);
                var $57 = abs2(dx) < 1e-5;
                if ($57) {
                  return Nothing.value;
                }
                ;
                var t = (xPlane - vec3X(ray.origin)) / dx;
                var $58 = t <= 12e-4;
                if ($58) {
                  return Nothing.value;
                }
                ;
                var pos = add3(ray.origin)(scale3(t)(ray.dir));
                var py = vec3Y(pos);
                var pz = vec3Z(pos);
                var $59 = py >= y0 && (py <= y1 && (pz >= z0 && pz <= z1));
                if ($59) {
                  var outN = vec3(nx)(0)(0);
                  var front = dot3(ray.dir)(outN) < 0;
                  var n = (function() {
                    if (front) {
                      return outN;
                    }
                    ;
                    return neg3(outN);
                  })();
                  return new Just({
                    t,
                    pos,
                    normal: n,
                    frontFace: front,
                    mat,
                    isCeilingLight: false
                  });
                }
                ;
                return Nothing.value;
              };
            };
          };
        };
      };
    };
  };
};
var hitSphere = function(center) {
  return function(radius) {
    return function(mat) {
      return function(ray) {
        return function(maxT) {
          var oc = sub3(ray.origin)(center);
          var c = dot3(oc)(oc) - radius * radius;
          var b = dot3(oc)(ray.dir);
          var disc = b * b - c;
          var $61 = disc < 0;
          if ($61) {
            return Nothing.value;
          }
          ;
          var sq = sqrt2(disc);
          var t0 = -b - sq;
          var t1 = -b + sq;
          var t = (function() {
            var $62 = t0 > 12e-4 && t0 < maxT;
            if ($62) {
              return t0;
            }
            ;
            var $63 = t1 > 12e-4 && t1 < maxT;
            if ($63) {
              return t1;
            }
            ;
            return -1;
          })();
          var $64 = t < 0;
          if ($64) {
            return Nothing.value;
          }
          ;
          var pos = add3(ray.origin)(scale3(t)(ray.dir));
          var outward = scale3(1 / radius)(sub3(pos)(center));
          var front = dot3(ray.dir)(outward) < 0;
          var n = (function() {
            if (front) {
              return outward;
            }
            ;
            return neg3(outward);
          })();
          return new Just({
            t,
            pos,
            normal: n,
            frontFace: front,
            mat,
            isCeilingLight: false
          });
        };
      };
    };
  };
};
var floorColorAt = function(preset) {
  return function(p) {
    var cz = floor3((vec3Z(p) + 4) * 2);
    var cx = floor3((vec3X(p) + 4) * 2);
    var parity = abs2(cx + cz - 2 * floor3((cx + cz) * 0.5));
    var isAlt = parity > 0.5;
    if (preset instanceof ClassicCornell) {
      if (isAlt) {
        return vec3(0.74)(0.72)(0.69);
      }
      ;
      return vec3(0.62)(0.6)(0.58);
    }
    ;
    if (preset instanceof PrismGallery) {
      if (isAlt) {
        return vec3(0.24)(0.26)(0.32);
      }
      ;
      return vec3(0.16)(0.18)(0.23);
    }
    ;
    if (preset instanceof TwilightLantern) {
      if (isAlt) {
        return vec3(0.36)(0.32)(0.3);
      }
      ;
      return vec3(0.24)(0.22)(0.22);
    }
    ;
    throw new Error("Failed pattern match at PathTracer (line 219, column 5 - line 225, column 67): " + [preset.constructor.name]);
  };
};
var ceilingLightRadiance = function(params) {
  if (params.preset instanceof ClassicCornell) {
    return scale3(params.lightPower)(vec3(12.5)(11.4)(9.6));
  }
  ;
  if (params.preset instanceof PrismGallery) {
    return scale3(params.lightPower)(vec3(10.5)(11.8)(14));
  }
  ;
  if (params.preset instanceof TwilightLantern) {
    return scale3(params.lightPower)(vec3(4.8)(5.2)(7.2));
  }
  ;
  throw new Error("Failed pattern match at PathTracer (line 232, column 5 - line 235, column 55): " + [params.preset.constructor.name]);
};
var probePrimitive = function(params) {
  return function(ray) {
    return function(idx) {
      var rightColor = (function() {
        if (params.preset instanceof ClassicCornell) {
          return vec3(0.12)(0.64)(0.3);
        }
        ;
        if (params.preset instanceof PrismGallery) {
          return vec3(0.85)(0.32)(0.52);
        }
        ;
        if (params.preset instanceof TwilightLantern) {
          return vec3(0.14)(0.52)(0.58);
        }
        ;
        throw new Error("Failed pattern match at PathTracer (line 246, column 18 - line 249, column 45): " + [params.preset.constructor.name]);
      })();
      var orbEmission = (function() {
        if (params.preset instanceof ClassicCornell) {
          return scale3(params.lightPower)(vec3(7.5)(4.2)(1.4));
        }
        ;
        if (params.preset instanceof PrismGallery) {
          return scale3(params.lightPower)(vec3(2.6)(8.5)(9.8));
        }
        ;
        if (params.preset instanceof TwilightLantern) {
          return scale3(params.lightPower)(vec3(14.5)(7.4)(2.2));
        }
        ;
        throw new Error("Failed pattern match at PathTracer (line 254, column 19 - line 257, column 70): " + [params.preset.constructor.name]);
      })();
      var leftColor = (function() {
        if (params.preset instanceof ClassicCornell) {
          return vec3(0.78)(0.13)(0.11);
        }
        ;
        if (params.preset instanceof PrismGallery) {
          return vec3(0.14)(0.42)(0.82);
        }
        ;
        if (params.preset instanceof TwilightLantern) {
          return vec3(0.62)(0.18)(0.36);
        }
        ;
        throw new Error("Failed pattern match at PathTracer (line 242, column 17 - line 245, column 45): " + [params.preset.constructor.name]);
      })();
      var backColor = (function() {
        if (params.preset instanceof ClassicCornell) {
          return vec3(0.76)(0.75)(0.74);
        }
        ;
        if (params.preset instanceof PrismGallery) {
          return vec3(0.28)(0.3)(0.36);
        }
        ;
        if (params.preset instanceof TwilightLantern) {
          return vec3(0.26)(0.27)(0.35);
        }
        ;
        throw new Error("Failed pattern match at PathTracer (line 250, column 17 - line 253, column 45): " + [params.preset.constructor.name]);
      })();
      var $75 = idx === 0;
      if ($75) {
        var v = hitWallY(0)(1)(-1.5)(1.5)(-1.5)(1.5)(false)(new Lambertian(vec3(0.7)(0.7)(0.7)))(ray);
        if (v instanceof Nothing) {
          return Nothing.value;
        }
        ;
        if (v instanceof Just) {
          return new Just({
            frontFace: v.value0.frontFace,
            isCeilingLight: v.value0.isCeilingLight,
            normal: v.value0.normal,
            pos: v.value0.pos,
            t: v.value0.t,
            mat: new Lambertian(floorColorAt(params.preset)(v.value0.pos))
          });
        }
        ;
        throw new Error("Failed pattern match at PathTracer (line 261, column 7 - line 263, column 83): " + [v.constructor.name]);
      }
      ;
      var $78 = idx === 1;
      if ($78) {
        var v = hitWallY(2.6)(-1)(-1.5)(1.5)(-1.5)(1.5)(false)(new Lambertian(backColor))(ray);
        if (v instanceof Nothing) {
          return Nothing.value;
        }
        ;
        if (v instanceof Just) {
          var pz = vec3Z(v.value0.pos);
          var px = vec3X(v.value0.pos);
          var inLamp = px >= -0.62 && (px <= 0.62 && (pz >= -0.52 && pz <= 0.52));
          if (inLamp) {
            return new Just({
              frontFace: v.value0.frontFace,
              normal: v.value0.normal,
              pos: v.value0.pos,
              t: v.value0.t,
              mat: new Emissive(ceilingLightRadiance(params)),
              isCeilingLight: true
            });
          }
          ;
          return new Just(v.value0);
        }
        ;
        throw new Error("Failed pattern match at PathTracer (line 266, column 7 - line 277, column 21): " + [v.constructor.name]);
      }
      ;
      var $82 = idx === 2;
      if ($82) {
        return hitWallX(-1.5)(1)(0)(2.6)(-1.5)(1.5)(new Lambertian(leftColor))(ray);
      }
      ;
      var $83 = idx === 3;
      if ($83) {
        return hitWallX(1.5)(-1)(0)(2.6)(-1.5)(1.5)(new Lambertian(rightColor))(ray);
      }
      ;
      var $84 = idx === 4;
      if ($84) {
        return hitWallZ(-1.5)(1)(-1.5)(1.5)(0)(2.6)(new Lambertian(backColor))(ray);
      }
      ;
      var $85 = idx === 5;
      if ($85) {
        return hitSphere(vec3(-0.54)(0.54)(0.24))(0.54)(new Dielectric(params.glassIor, vec3(0.96)(0.99)(1)))(ray)(100);
      }
      ;
      var $86 = idx === 6;
      if ($86) {
        return hitSphere(vec3(0.58)(0.62)(-0.34))(0.62)(new Metal(vec3(0.95)(0.81)(0.48), params.metalRoughness))(ray)(100);
      }
      ;
      var $87 = idx === 7;
      if ($87) {
        return hitSphere(vec3(-0.64)(0.42)(-0.62))(0.42)(new Lambertian(vec3(0.22)(0.44)(0.86)))(ray)(100);
      }
      ;
      var $88 = idx === 8;
      if ($88) {
        return hitSphere(vec3(0.72)(0.26)(0.54))(0.26)(new Emissive(orbEmission))(ray)(100);
      }
      ;
      return hitSphere(vec3(0.1)(0.24)(0.74))(0.24)(new Metal(vec3(0.92)(0.95)(0.99), 0.02))(ray)(100);
    };
  };
};
var isVisible = function(params) {
  return function(origin) {
    return function(dir) {
      return function(dist) {
        var ray = {
          origin,
          dir
        };
        var blocked = foldRange(0)(10)(false)(function(i) {
          return function(hitYet) {
            if (hitYet) {
              return true;
            }
            ;
            var v = probePrimitive(params)(ray)(i);
            if (v instanceof Nothing) {
              return false;
            }
            ;
            if (v instanceof Just) {
              return !v.value0.isCeilingLight && v.value0.t < dist - 0.01;
            }
            ;
            throw new Error("Failed pattern match at PathTracer (line 310, column 12 - line 312, column 64): " + [v.constructor.name]);
          };
        });
        return !blocked;
      };
    };
  };
};
var sampleCeilingLight = function(params) {
  return function(hitPos) {
    return function(hitNormal) {
      return function(albedo) {
        return function(rng) {
          var u2 = rand01(nextRng(rng));
          var u1 = rand01(rng);
          var lz = -0.52 + 1.04 * u2;
          var lx = -0.62 + 1.24 * u1;
          var lightPos = vec3(lx)(2.596)(lz);
          var toLight = sub3(lightPos)(hitPos);
          var dist2 = maxF(0.04)(dot3(toLight)(toLight));
          var dist = sqrt2(dist2);
          var lightDir = scale3(1 / dist)(toLight);
          var cosSurf = dot3(hitNormal)(lightDir);
          var cosLight = -vec3Y(lightDir);
          var $92 = cosSurf <= 1e-3 || cosLight <= 1e-3;
          if ($92) {
            return vec3(0)(0)(0);
          }
          ;
          var $93 = isVisible(params)(add3(hitPos)(scale3(2e-3)(hitNormal)))(lightDir)(dist);
          if ($93) {
            var lightArea = 1.24 * 1.04;
            var geom = cosSurf * cosLight * lightArea / (3.14159265 * dist2);
            var direct = mul3(albedo)(scale3(geom)(ceilingLightRadiance(params)));
            return min3(direct)(vec3(14)(14)(14));
          }
          ;
          return vec3(0)(0)(0);
        };
      };
    };
  };
};
var stepPathBounce = function(params) {
  return function(bounceIdx) {
    return function(st) {
      return withClosestHit(10)(probePrimitive(params)(st.ray))(function(hit) {
        var r1 = nextRng(st.rng);
        var r2 = nextRng(r1);
        var r3 = nextRng(r2);
        if (hit.mat instanceof Emissive) {
          var contrib = (function() {
            var $95 = hit.isCeilingLight && !st.specularBounce;
            if ($95) {
              return vec3(0)(0)(0);
            }
            ;
            return mul3(st.throughput)(hit.mat.value0);
          })();
          return {
            ray: st.ray,
            specularBounce: st.specularBounce,
            throughput: st.throughput,
            radiance: add3(st.radiance)(contrib),
            active: false,
            rng: r1
          };
        }
        ;
        if (hit.mat instanceof Lambertian) {
          var u2 = rand01(r3);
          var u1 = rand01(r2);
          var origin = add3(hit.pos)(scale3(2e-3)(hit.normal));
          var direct = mul3(st.throughput)(sampleCeilingLight(params)(hit.pos)(hit.normal)(hit.mat.value0)(r1));
          return sampleHemisphere(hit.normal)(u1)(u2)(function(bounceDir) {
            return function(_pdf) {
              var r4 = nextRng(r3);
              var nextThroughput2 = mul3(st.throughput)(hit.mat.value0);
              var pSurvive = clampF(maxF(vec3X(nextThroughput2))(maxF(vec3Y(nextThroughput2))(vec3Z(nextThroughput2))))(0.15)(0.95);
              var survives = bounceIdx < 2 || rand01(r4) < pSurvive;
              var scaledThroughput = (function() {
                var $97 = bounceIdx < 2;
                if ($97) {
                  return nextThroughput2;
                }
                ;
                return scale3(1 / pSurvive)(nextThroughput2);
              })();
              return {
                ray: {
                  origin,
                  dir: bounceDir
                },
                throughput: scaledThroughput,
                radiance: add3(st.radiance)(direct),
                rng: nextRng(r4),
                active: survives,
                specularBounce: false
              };
            };
          });
        }
        ;
        if (hit.mat instanceof Metal) {
          var reflected = reflect3(st.ray.dir)(hit.normal);
          var origin = add3(hit.pos)(scale3(2e-3)(hit.normal));
          var fuzz = clampF(hit.mat.value1)(0)(0.85);
          var jitter = scale3(fuzz)(randomUnitVec(r1));
          var scatterDir = normalize3(add3(reflected)(jitter));
          var valid = dot3(scatterDir)(hit.normal) > 0;
          return {
            radiance: st.radiance,
            ray: {
              origin,
              dir: scatterDir
            },
            throughput: mul3(st.throughput)(hit.mat.value0),
            rng: r3,
            active: valid,
            specularBounce: true
          };
        }
        ;
        if (hit.mat instanceof Dielectric) {
          var nextThroughput = (function() {
            if (hit.frontFace) {
              return st.throughput;
            }
            ;
            return mul3(st.throughput)(hit.mat.value1);
          })();
          var eta = (function() {
            if (hit.frontFace) {
              return 1 / hit.mat.value0;
            }
            ;
            return hit.mat.value0;
          })();
          var cosTheta = minF(dot3(neg3(st.ray.dir))(hit.normal))(1);
          var reflectProb = schlick(cosTheta)(eta);
          var sinTheta = sqrt2(maxF(0)(1 - cosTheta * cosTheta));
          var cannotRefract = eta * sinTheta > 1;
          var doReflect = cannotRefract || rand01(r1) < reflectProb;
          var offsetSign = (function() {
            if (doReflect) {
              return 2e-3;
            }
            ;
            return -2e-3;
          })();
          var origin = add3(hit.pos)(scale3(offsetSign)(hit.normal));
          var outDir = (function() {
            if (doReflect) {
              return normalize3(reflect3(st.ray.dir)(hit.normal));
            }
            ;
            var rOutPerp = scale3(eta)(add3(st.ray.dir)(scale3(cosTheta)(hit.normal)));
            var rOutPar = scale3(-sqrt2(maxF(0)(1 - dot3(rOutPerp)(rOutPerp))))(hit.normal);
            return normalize3(add3(rOutPerp)(rOutPar));
          })();
          return {
            radiance: st.radiance,
            ray: {
              origin,
              dir: outDir
            },
            throughput: nextThroughput,
            rng: r2,
            active: true,
            specularBounce: true
          };
        }
        ;
        throw new Error("Failed pattern match at PathTracer (line 380, column 9 - line 466, column 18): " + [hit.mat.constructor.name]);
      })((function() {
        var tSky = clampF(0.5 * (vec3Y(st.ray.dir) + 1))(0)(1);
        var skyCol = (function() {
          if (params.preset instanceof ClassicCornell) {
            return mix3(vec3(0.02)(0.025)(0.035))(vec3(0.06)(0.08)(0.12))(tSky);
          }
          ;
          if (params.preset instanceof PrismGallery) {
            return mix3(vec3(0.03)(0.04)(0.08))(vec3(0.1)(0.14)(0.24))(tSky);
          }
          ;
          if (params.preset instanceof TwilightLantern) {
            return mix3(vec3(0.015)(0.02)(0.04))(vec3(0.05)(0.07)(0.16))(tSky);
          }
          ;
          throw new Error("Failed pattern match at PathTracer (line 471, column 16 - line 474, column 82): " + [params.preset.constructor.name]);
        })();
        return {
          rng: st.rng,
          ray: st.ray,
          specularBounce: st.specularBounce,
          throughput: st.throughput,
          radiance: add3(st.radiance)(mul3(st.throughput)(skyCol)),
          active: false
        };
      })());
    };
  };
};
var traceSingleSample = function(params) {
  return function(coord) {
    return function(dims) {
      return function(seed) {
        var ray = makeCameraRay(params)(coord)(dims)(seed);
        var initState = {
          ray,
          throughput: vec3(1)(1)(1),
          radiance: vec3(0)(0)(0),
          rng: nextRng(nextRng(seed)),
          active: true,
          specularBounce: true
        };
        var finalState = foldRangeWhile(0)(params.maxBounces)(initState)(function(st) {
          return st.active;
        })(stepPathBounce(params));
        return min3(max3(finalState.radiance)(vec3(0)(0)(0)))(vec3(16)(16)(16));
      };
    };
  };
};
var tracePixel = function(params) {
  return function(prevAccum) {
    return function(v) {
      return function(v1) {
        var spp = (function() {
          var $112 = params.spp < 1;
          if ($112) {
            return 1;
          }
          ;
          var $113 = params.spp > 8;
          if ($113) {
            return 8;
          }
          ;
          return params.spp;
        })();
        var idx = (v.value1 * v1.value0 | 0) + v.value0 | 0;
        var frameCount = toNumber(spp);
        var baseSeed = (imul(v.value0 + 1 | 0)(1973) + imul(v.value1 + 1 | 0)(9277) | 0) + imul(params.frameIndex + 1 | 0)(26699) | 0;
        var sampleSum = iterateN(spp)(vec3(0)(0)(0))(function(s) {
          return function(acc) {
            var sSeed = baseSeed + imul(s + 1 | 0)(7919) | 0;
            return add3(acc)(traceSingleSample(params)(v)(v1)(sSeed));
          };
        });
        var $114 = params.frameIndex <= 0;
        if ($114) {
          return vec4(vec3X(sampleSum))(vec3Y(sampleSum))(vec3Z(sampleSum))(frameCount);
        }
        ;
        var prev = index(prevAccum)(idx);
        return vec4(vec4X(prev) + vec3X(sampleSum))(vec4Y(prev) + vec3Y(sampleSum))(vec4Z(prev) + vec3Z(sampleSum))(vec4W(prev) + frameCount);
      };
    };
  };
};
var acesFilmic = function(x) {
  var den = add3(mul3(x)(add3(scale3(2.43)(x))(vec3(0.59)(0.59)(0.59))))(vec3(0.14)(0.14)(0.14));
  var num = mul3(x)(add3(scale3(2.51)(x))(vec3(0.03)(0.03)(0.03)));
  var rx = clampF(vec3X(num) / maxF(1e-4)(vec3X(den)))(0)(1);
  var ry = clampF(vec3Y(num) / maxF(1e-4)(vec3Y(den)))(0)(1);
  var rz = clampF(vec3Z(num) / maxF(1e-4)(vec3Z(den)))(0)(1);
  return vec3(rx)(ry)(rz);
};
var presentPathTrace = function(params) {
  return function(accumBuf) {
    return function(uv) {
      var v = clampF(vec2Y(uv))(0)(0.9999);
      var u = clampF(vec2X(uv))(0)(0.9999);
      var iy = floor2(v * toNumber(params.height));
      var ix = floor2(u * toNumber(params.width));
      var cy = (function() {
        var $119 = iy < 0;
        if ($119) {
          return 0;
        }
        ;
        var $120 = iy >= params.height;
        if ($120) {
          return params.height - 1 | 0;
        }
        ;
        return iy;
      })();
      var cx = (function() {
        var $121 = ix < 0;
        if ($121) {
          return 0;
        }
        ;
        var $122 = ix >= params.width;
        if ($122) {
          return params.width - 1 | 0;
        }
        ;
        return ix;
      })();
      var raw = index(accumBuf)((cy * params.width | 0) + cx | 0);
      var samples = maxF(1)(vec4W(raw));
      var hdr = scale3(params.exposure / samples)(vec3(vec4X(raw))(vec4Y(raw))(vec4Z(raw)));
      var mapped = acesFilmic(hdr);
      var gamma = pow3(mapped)(vec3(0.454545)(0.454545)(0.454545));
      return vec4(vec3X(gamma))(vec3Y(gamma))(vec3Z(gamma))(1);
    };
  };
};
export {
  ClassicCornell,
  Dielectric,
  Emissive,
  Lambertian,
  Metal,
  PrismGallery,
  TwilightLantern,
  presentPathTrace,
  tracePixel
};
