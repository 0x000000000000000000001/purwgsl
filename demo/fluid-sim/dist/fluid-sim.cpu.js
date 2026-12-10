// demo/fluid-sim/output/Data.Int/foreign.js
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

// demo/fluid-sim/output/Control.Semigroupoid/index.js
var semigroupoidFn = {
  compose: function(f) {
    return function(g) {
      return function(x) {
        return f(g(x));
      };
    };
  }
};

// demo/fluid-sim/output/Control.Category/index.js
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

// demo/fluid-sim/output/Data.Boolean/index.js
var otherwise = true;

// demo/fluid-sim/output/Data.Bounded/foreign.js
var topInt = 2147483647;
var bottomInt = -2147483648;
var topChar = String.fromCharCode(65535);
var bottomChar = String.fromCharCode(0);
var topNumber = Number.POSITIVE_INFINITY;
var bottomNumber = Number.NEGATIVE_INFINITY;

// demo/fluid-sim/output/Data.Ord/foreign.js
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

// demo/fluid-sim/output/Data.Eq/foreign.js
var refEq = function(r1) {
  return function(r2) {
    return r1 === r2;
  };
};
var eqIntImpl = refEq;

// demo/fluid-sim/output/Data.Eq/index.js
var eqInt = {
  eq: eqIntImpl
};

// demo/fluid-sim/output/Data.Ordering/index.js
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

// demo/fluid-sim/output/Data.Ord/index.js
var ordInt = /* @__PURE__ */ (function() {
  return {
    compare: ordIntImpl(LT.value)(EQ.value)(GT.value),
    Eq0: function() {
      return eqInt;
    }
  };
})();

// demo/fluid-sim/output/Data.Bounded/index.js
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

// demo/fluid-sim/output/Data.Maybe/index.js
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

// demo/fluid-sim/output/Data.Number/foreign.js
var isFiniteImpl = isFinite;
var abs = Math.abs;
var cos = Math.cos;
var exp = Math.exp;
var floor = Math.floor;
var pow = function(n) {
  return function(p) {
    return Math.pow(n, p);
  };
};
var sin = Math.sin;
var sqrt = Math.sqrt;

// demo/fluid-sim/output/Data.Int/index.js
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

// demo/fluid-sim/output/Purwgsl.Buffer/foreign.js
var index = (arr) => (i) => arr[i];

// demo/fluid-sim/output/Purwgsl.Math/index.js
var sqrt2 = sqrt;
var sin2 = sin;
var mix = function(a) {
  return function(b) {
    return function(t) {
      return a + (b - a) * t;
    };
  };
};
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
var exp2 = exp;
var cos2 = cos;
var clampF = function(x) {
  return function(lo) {
    return function(hi) {
      return maxF(lo)(minF(hi)(x));
    };
  };
};
var abs2 = abs;

// demo/fluid-sim/output/Purwgsl.Vec/index.js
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
var Vec2 = /* @__PURE__ */ (function() {
  function Vec22(value0, value1) {
    this.value0 = value0;
    this.value1 = value1;
  }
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
var vec2 = /* @__PURE__ */ (function() {
  return Vec2.create;
})();
var sub2 = function(v) {
  return function(v1) {
    return new Vec2(v.value0 - v1.value0, v.value1 - v1.value1);
  };
};
var scale3 = function(s) {
  return function(v) {
    return new Vec3(v.value0 * s, v.value1 * s, v.value2 * s);
  };
};
var scale2 = function(s) {
  return function(v) {
    return new Vec2(v.value0 * s, v.value1 * s);
  };
};
var pow3 = function(v) {
  return function(v1) {
    return new Vec3(pow(v.value0)(v1.value0), pow(v.value1)(v1.value1), pow(v.value2)(v1.value2));
  };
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
var mix2 = function(v) {
  return function(v1) {
    return function(t) {
      return new Vec2(v.value0 + (v1.value0 - v.value0) * t, v.value1 + (v1.value1 - v.value1) * t);
    };
  };
};
var length2 = function(v) {
  return sqrt(v.value0 * v.value0 + v.value1 * v.value1);
};
var add3 = function(v) {
  return function(v1) {
    return new Vec3(v.value0 + v1.value0, v.value1 + v1.value1, v.value2 + v1.value2);
  };
};
var add2 = function(v) {
  return function(v1) {
    return new Vec2(v.value0 + v1.value0, v.value1 + v1.value1);
  };
};

// demo/fluid-sim/output/FluidSim/index.js
var DyeGlow = /* @__PURE__ */ (function() {
  function DyeGlow2() {
  }
  ;
  DyeGlow2.value = new DyeGlow2();
  return DyeGlow2;
})();
var Vorticity = /* @__PURE__ */ (function() {
  function Vorticity2() {
  }
  ;
  Vorticity2.value = new Vorticity2();
  return Vorticity2;
})();
var VelocityField = /* @__PURE__ */ (function() {
  function VelocityField2() {
  }
  ;
  VelocityField2.value = new VelocityField2();
  return VelocityField2;
})();
var PressureMap = /* @__PURE__ */ (function() {
  function PressureMap2() {
  }
  ;
  PressureMap2.value = new PressureMap2();
  return PressureMap2;
})();
var clampCoord = function(i) {
  return function(n) {
    var $31 = i < 0;
    if ($31) {
      return 0;
    }
    ;
    var $32 = i >= n;
    if ($32) {
      return n - 1 | 0;
    }
    ;
    return i;
  };
};
var readCell = function(grid) {
  return function(w) {
    return function(h) {
      return function(x) {
        return function(y) {
          var cy = clampCoord(y)(h);
          var cx = clampCoord(x)(w);
          return index(grid)((cy * w | 0) + cx | 0);
        };
      };
    };
  };
};
var divergence = function(_params) {
  return function(grid) {
    return function(v) {
      return function(v1) {
        var c = readCell(grid)(v1.value0)(v1.value1)(v.value0)(v.value1);
        var vD = (function() {
          var $37 = v.value1 <= 0;
          if ($37) {
            return -vec2Y(c.vel);
          }
          ;
          return vec2Y(readCell(grid)(v1.value0)(v1.value1)(v.value0)(v.value1 - 1 | 0).vel);
        })();
        var vL = (function() {
          var $38 = v.value0 <= 0;
          if ($38) {
            return -vec2X(c.vel);
          }
          ;
          return vec2X(readCell(grid)(v1.value0)(v1.value1)(v.value0 - 1 | 0)(v.value1).vel);
        })();
        var vR = (function() {
          var $39 = v.value0 >= (v1.value0 - 1 | 0);
          if ($39) {
            return -vec2X(c.vel);
          }
          ;
          return vec2X(readCell(grid)(v1.value0)(v1.value1)(v.value0 + 1 | 0)(v.value1).vel);
        })();
        var vU = (function() {
          var $40 = v.value1 >= (v1.value1 - 1 | 0);
          if ($40) {
            return -vec2Y(c.vel);
          }
          ;
          return vec2Y(readCell(grid)(v1.value0)(v1.value1)(v.value0)(v.value1 + 1 | 0).vel);
        })();
        var divVal = 0.5 * (vR - vL + (vU - vD));
        return {
          vel: c.vel,
          dye: c.dye,
          curl: c.curl,
          div: divVal,
          pressure: c.pressure * 0.78
        };
      };
    };
  };
};
var jacobi = function(_params) {
  return function(grid) {
    return function(v) {
      return function(v1) {
        var pU = readCell(grid)(v1.value0)(v1.value1)(v.value0)(v.value1 + 1 | 0).pressure;
        var pR = readCell(grid)(v1.value0)(v1.value1)(v.value0 + 1 | 0)(v.value1).pressure;
        var pL = readCell(grid)(v1.value0)(v1.value1)(v.value0 - 1 | 0)(v.value1).pressure;
        var pD = readCell(grid)(v1.value0)(v1.value1)(v.value0)(v.value1 - 1 | 0).pressure;
        var c = readCell(grid)(v1.value0)(v1.value1)(v.value0)(v.value1);
        var pNew = (pL + pR + pD + pU - c.div) * 0.25;
        return {
          vel: c.vel,
          div: c.div,
          dye: c.dye,
          curl: c.curl,
          pressure: pNew
        };
      };
    };
  };
};
var project = function(_params) {
  return function(grid) {
    return function(v) {
      return function(v1) {
        var pU = readCell(grid)(v1.value0)(v1.value1)(v.value0)(v.value1 + 1 | 0).pressure;
        var pR = readCell(grid)(v1.value0)(v1.value1)(v.value0 + 1 | 0)(v.value1).pressure;
        var pL = readCell(grid)(v1.value0)(v1.value1)(v.value0 - 1 | 0)(v.value1).pressure;
        var pD = readCell(grid)(v1.value0)(v1.value1)(v.value0)(v.value1 - 1 | 0).pressure;
        var isBorder = v.value0 <= 0 || (v.value0 >= (v1.value0 - 1 | 0) || (v.value1 <= 0 || v.value1 >= (v1.value1 - 1 | 0)));
        var gradP = vec2(0.5 * (pR - pL))(0.5 * (pU - pD));
        var c = readCell(grid)(v1.value0)(v1.value1)(v.value0)(v.value1);
        var nextVel = (function() {
          if (isBorder) {
            return vec2(0)(0);
          }
          ;
          return sub2(c.vel)(gradP);
        })();
        return {
          pressure: c.pressure,
          div: c.div,
          dye: c.dye,
          curl: c.curl,
          vel: nextVel
        };
      };
    };
  };
};
var splat = function(params) {
  return function(grid) {
    return function(v) {
      return function(v1) {
        var v2 = (toNumber(v.value1) + 0.5) / toNumber(v1.value1);
        var u = (toNumber(v.value0) + 0.5) / toNumber(v1.value0);
        var r2 = maxF(15e-5)(params.splatRadius * params.splatRadius);
        var isBorder = v.value0 <= 0 || (v.value0 >= (v1.value0 - 1 | 0) || (v.value1 <= 0 || v.value1 >= (v1.value1 - 1 | 0)));
        var e2y = 0.5 - 0.14 * sin2(params.time * 1.15);
        var e2x = 0.78 - 0.04 * sin2(params.time * 0.85);
        var e1y = 0.5 + 0.14 * sin2(params.time * 1.15);
        var e1x = 0.22 + 0.04 * sin2(params.time * 0.9);
        var dv = v2 - vec2Y(params.splatPos);
        var d2v = v2 - e2y;
        var d1v = v2 - e1y;
        var col2 = vec3(0.4)(0.14 + 0.14 * (0.5 + 0.5 * sin2(params.time * 1.1)))(0.09 + 0.18 * (0.5 + 0.5 * cos2(params.time * 0.8)));
        var col1 = vec3(0.08 + 0.18 * (0.5 + 0.5 * sin2(params.time * 0.7)))(0.22 + 0.14 * (0.5 + 0.5 * cos2(params.time * 0.9)))(0.38);
        var c = readCell(grid)(v1.value0)(v1.value1)(v.value0)(v.value1);
        var aspect = toNumber(v1.value0) / maxF(1)(toNumber(v1.value1));
        var d1u = (u - e1x) * aspect;
        var g1 = (function() {
          if (params.autoJets) {
            return exp2(-(d1u * d1u + d1v * d1v) / 14e-4);
          }
          ;
          return 0;
        })();
        var d2u = (u - e2x) * aspect;
        var g2 = (function() {
          if (params.autoJets) {
            return exp2(-(d2u * d2u + d2v * d2v) / 14e-4);
          }
          ;
          return 0;
        })();
        var du = (u - vec2X(params.splatPos)) * aspect;
        var gPtr = (function() {
          if (params.splatActive) {
            return exp2(-(du * du + dv * dv) / r2);
          }
          ;
          return 0;
        })();
        var dye1 = add3(c.dye)(scale3(gPtr)(params.splatColor));
        var dye2 = add3(add3(dye1)(scale3(g1)(col1)))(scale3(g2)(col2));
        var vel1 = add2(c.vel)(scale2(gPtr)(params.splatForce));
        var ang2 = 3.14159265 - 0.38 * sin2(params.time * 1.35);
        var f2 = scale2(1.35)(vec2(cos2(ang2))(sin2(ang2)));
        var ang1 = 0.38 * sin2(params.time * 1.4);
        var f1 = scale2(1.35)(vec2(cos2(ang1))(sin2(ang1)));
        var vel2 = add2(add2(vel1)(scale2(g1)(f1)))(scale2(g2)(f2));
        if (isBorder) {
          return {
            pressure: c.pressure,
            div: c.div,
            curl: c.curl,
            vel: vec2(0)(0),
            dye: scale3(0.92)(dye2)
          };
        }
        ;
        return {
          pressure: c.pressure,
          div: c.div,
          curl: c.curl,
          vel: vel2,
          dye: dye2
        };
      };
    };
  };
};
var vorticity = function(params) {
  return function(grid) {
    return function(v) {
      return function(v1) {
        var isBorder = v.value0 <= 0 || (v.value0 >= (v1.value0 - 1 | 0) || (v.value1 <= 0 || v.value1 >= (v1.value1 - 1 | 0)));
        var curlAt = function(cx) {
          return function(cy) {
            var u = readCell(grid)(v1.value0)(v1.value1)(cx)(cy + 1 | 0);
            var r = readCell(grid)(v1.value0)(v1.value1)(cx + 1 | 0)(cy);
            var l = readCell(grid)(v1.value0)(v1.value1)(cx - 1 | 0)(cy);
            var d = readCell(grid)(v1.value0)(v1.value1)(cx)(cy - 1 | 0);
            return 0.5 * (vec2Y(r.vel) - vec2Y(l.vel) - (vec2X(u.vel) - vec2X(d.vel)));
          };
        };
        var wD = abs2(curlAt(v.value0)(v.value1 - 1 | 0));
        var wL = abs2(curlAt(v.value0 - 1 | 0)(v.value1));
        var wR = abs2(curlAt(v.value0 + 1 | 0)(v.value1));
        var gx = 0.5 * (wR - wL);
        var wU = abs2(curlAt(v.value0)(v.value1 + 1 | 0));
        var gy = 0.5 * (wU - wD);
        var gLen = sqrt2(gx * gx + gy * gy) + 1e-4;
        var nx = gx / gLen;
        var ny = gy / gLen;
        var cU = readCell(grid)(v1.value0)(v1.value1)(v.value0)(v.value1 + 1 | 0);
        var cR = readCell(grid)(v1.value0)(v1.value1)(v.value0 + 1 | 0)(v.value1);
        var cL = readCell(grid)(v1.value0)(v1.value1)(v.value0 - 1 | 0)(v.value1);
        var cD = readCell(grid)(v1.value0)(v1.value1)(v.value0)(v.value1 - 1 | 0);
        var wC = 0.5 * (vec2Y(cR.vel) - vec2Y(cL.vel) - (vec2X(cU.vel) - vec2X(cD.vel)));
        var force = scale2(params.curlStrength * params.dt)(vec2(ny * wC)(-(nx * wC)));
        var c = readCell(grid)(v1.value0)(v1.value1)(v.value0)(v.value1);
        var nextVel = (function() {
          if (isBorder) {
            return vec2(0)(0);
          }
          ;
          return add2(c.vel)(force);
        })();
        return {
          pressure: c.pressure,
          div: c.div,
          dye: c.dye,
          vel: nextVel,
          curl: wC
        };
      };
    };
  };
};
var sampleBilinear = function(grid) {
  return function(w) {
    return function(h) {
      return function(fx) {
        return function(fy) {
          var maxY = toNumber(h - 1 | 0) - 1e-3;
          var maxX = toNumber(w - 1 | 0) - 1e-3;
          var cy = clampF(fy)(0)(maxY);
          var y0 = floor2(cy);
          var ty = cy - toNumber(y0);
          var y1 = clampCoord(y0 + 1 | 0)(h);
          var cx = clampF(fx)(0)(maxX);
          var x0 = floor2(cx);
          var tx = cx - toNumber(x0);
          var x1 = clampCoord(x0 + 1 | 0)(w);
          var c11 = readCell(grid)(w)(h)(x1)(y1);
          var c10 = readCell(grid)(w)(h)(x1)(y0);
          var c01 = readCell(grid)(w)(h)(x0)(y1);
          var curl1 = mix(c01.curl)(c11.curl)(tx);
          var dye1 = mix3(c01.dye)(c11.dye)(tx);
          var p1 = mix(c01.pressure)(c11.pressure)(tx);
          var vel1 = mix2(c01.vel)(c11.vel)(tx);
          var c00 = readCell(grid)(w)(h)(x0)(y0);
          var curl0 = mix(c00.curl)(c10.curl)(tx);
          var dye0 = mix3(c00.dye)(c10.dye)(tx);
          var p0 = mix(c00.pressure)(c10.pressure)(tx);
          var vel0 = mix2(c00.vel)(c10.vel)(tx);
          return {
            vel: mix2(vel0)(vel1)(ty),
            pressure: mix(p0)(p1)(ty),
            div: c00.div,
            dye: mix3(dye0)(dye1)(ty),
            curl: mix(curl0)(curl1)(ty)
          };
        };
      };
    };
  };
};
var advect = function(params) {
  return function(grid) {
    return function(v) {
      return function(v1) {
        var vDecay = 1 / (1 + params.velDissipation * params.dt);
        var isBorder = v.value0 <= 0 || (v.value0 >= (v1.value0 - 1 | 0) || (v.value1 <= 0 || v.value1 >= (v1.value1 - 1 | 0)));
        var dDecay = 1 / (1 + params.dyeDissipation * params.dt);
        var c = readCell(grid)(v1.value0)(v1.value1)(v.value0)(v.value1);
        var backY = toNumber(v.value1) - params.dt * vec2Y(c.vel) * toNumber(v1.value1) * 0.25;
        var backX = toNumber(v.value0) - params.dt * vec2X(c.vel) * toNumber(v1.value0) * 0.25;
        var sampled = sampleBilinear(grid)(v1.value0)(v1.value1)(backX)(backY);
        return {
          vel: (function() {
            if (isBorder) {
              return vec2(0)(0);
            }
            ;
            return scale2(vDecay)(sampled.vel);
          })(),
          pressure: sampled.pressure,
          div: c.div,
          dye: scale3(dDecay)(sampled.dye),
          curl: sampled.curl
        };
      };
    };
  };
};
var acesTone = function(x) {
  var num = mul3(x)(add3(scale3(2.51)(x))(vec3(0.03)(0.03)(0.03)));
  var den = add3(mul3(x)(add3(scale3(2.43)(x))(vec3(0.59)(0.59)(0.59))))(vec3(0.14)(0.14)(0.14));
  var rx = clampF(vec3X(num) / maxF(1e-4)(vec3X(den)))(0)(1);
  var ry = clampF(vec3Y(num) / maxF(1e-4)(vec3Y(den)))(0)(1);
  var rz = clampF(vec3Z(num) / maxF(1e-4)(vec3Z(den)))(0)(1);
  return pow3(vec3(rx)(ry)(rz))(vec3(0.454545)(0.454545)(0.454545));
};
var renderFluid = function(params) {
  return function(grid) {
    return function(uv) {
      var v = clampF(vec2Y(uv))(0)(1);
      var u = clampF(vec2X(uv))(0)(1);
      var fy = v * toNumber(params.height - 1 | 0);
      var fx = u * toNumber(params.width - 1 | 0);
      var c = sampleBilinear(grid)(params.width)(params.height)(fx)(fy);
      var bg = mix3(vec3(0.015)(0.022)(0.042))(vec3(0.032)(0.04)(0.072))(v);
      var col = (function() {
        if (params.viewMode instanceof DyeGlow) {
          var vortHighlight = clampF(abs2(c.curl) * 0.28)(0)(0.45);
          var sheen = scale3(vortHighlight)(vec3(0.25)(0.48)(0.72));
          var hdr = add3(bg)(scale3(params.exposure)(add3(c.dye)(sheen)));
          return acesTone(hdr);
        }
        ;
        if (params.viewMode instanceof Vorticity) {
          var w = clampF(c.curl * 0.55)(-1)(1);
          var $93 = w >= 0;
          if ($93) {
            return mix3(vec3(0.03)(0.04)(0.08))(vec3(0.15)(0.85)(1))(w);
          }
          ;
          return mix3(vec3(0.03)(0.04)(0.08))(vec3(1)(0.34)(0.18))(-w);
        }
        ;
        if (params.viewMode instanceof VelocityField) {
          var vy = clampF(0.5 + 0.5 * vec2Y(c.vel))(0)(1);
          var vx = clampF(0.5 + 0.5 * vec2X(c.vel))(0)(1);
          var spd = clampF(length2(c.vel) * 0.42)(0)(1);
          var hueCol = vec3(vx)(0.35 + 0.65 * vy)(1 - 0.5 * vx);
          return mix3(vec3(0.02)(0.03)(0.06))(hueCol)(spd);
        }
        ;
        if (params.viewMode instanceof PressureMap) {
          var p = clampF(c.pressure * 2.2)(-1)(1);
          var $94 = p >= 0;
          if ($94) {
            return mix3(vec3(0.05)(0.06)(0.1))(vec3(0.98)(0.78)(0.2))(p);
          }
          ;
          return mix3(vec3(0.05)(0.06)(0.1))(vec3(0.38)(0.24)(0.96))(-p);
        }
        ;
        throw new Error("Failed pattern match at FluidSim (line 275, column 11 - line 309, column 66): " + [params.viewMode.constructor.name]);
      })();
      return vec4(vec3X(col))(vec3Y(col))(vec3Z(col))(1);
    };
  };
};
export {
  DyeGlow,
  PressureMap,
  VelocityField,
  Vorticity,
  advect,
  divergence,
  jacobi,
  project,
  renderFluid,
  splat,
  vorticity
};
