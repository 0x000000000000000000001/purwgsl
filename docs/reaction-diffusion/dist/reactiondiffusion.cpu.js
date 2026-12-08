var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// demo/reaction-diffusion/output/Data.Int/foreign.js
var toNumber = /* @__PURE__ */ __name(function(n) {
  return n;
}, "toNumber");

// demo/reaction-diffusion/output/Data.Bounded/foreign.js
var topChar = String.fromCharCode(65535);
var bottomChar = String.fromCharCode(0);
var topNumber = Number.POSITIVE_INFINITY;
var bottomNumber = Number.NEGATIVE_INFINITY;

// demo/reaction-diffusion/output/Data.Number/foreign.js
var sqrt = Math.sqrt;

// demo/reaction-diffusion/output/Purwgsl.Buffer/foreign.js
var index = /* @__PURE__ */ __name((arr) => (i) => arr[i], "index");

// demo/reaction-diffusion/output/Purwgsl.Math/index.js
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
var clampF = /* @__PURE__ */ __name(function(x) {
  return function(lo) {
    return function(hi) {
      return maxF(lo)(minF(hi)(x));
    };
  };
}, "clampF");

// demo/reaction-diffusion/output/Purwgsl.Vec/index.js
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
var vec2i = /* @__PURE__ */ (function() {
  return Vec2i.create;
})();
var add2i = /* @__PURE__ */ __name(function(v) {
  return function(v1) {
    return new Vec2i(v.value0 + v1.value0 | 0, v.value1 + v1.value1 | 0);
  };
}, "add2i");

// demo/reaction-diffusion/output/ReactionDiffusion/index.js
var Coral = /* @__PURE__ */ (function() {
  function Coral2(value0, value1) {
    this.value0 = value0;
    this.value1 = value1;
  }
  __name(Coral2, "Coral");
  ;
  Coral2.create = function(value0) {
    return function(value1) {
      return new Coral2(value0, value1);
    };
  };
  return Coral2;
})();
var Mitosis = /* @__PURE__ */ (function() {
  function Mitosis2(value0, value1) {
    this.value0 = value0;
    this.value1 = value1;
  }
  __name(Mitosis2, "Mitosis");
  ;
  Mitosis2.create = function(value0) {
    return function(value1) {
      return new Mitosis2(value0, value1);
    };
  };
  return Mitosis2;
})();
var Fingerprint = /* @__PURE__ */ (function() {
  function Fingerprint2(value0, value1) {
    this.value0 = value0;
    this.value1 = value1;
  }
  __name(Fingerprint2, "Fingerprint");
  ;
  Fingerprint2.create = function(value0) {
    return function(value1) {
      return new Fingerprint2(value0, value1);
    };
  };
  return Fingerprint2;
})();
var Solitons = /* @__PURE__ */ (function() {
  function Solitons2(value0, value1) {
    this.value0 = value0;
    this.value1 = value1;
  }
  __name(Solitons2, "Solitons");
  ;
  Solitons2.create = function(value0) {
    return function(value1) {
      return new Solitons2(value0, value1);
    };
  };
  return Solitons2;
})();
var NoBrush = /* @__PURE__ */ (function() {
  function NoBrush2() {
  }
  __name(NoBrush2, "NoBrush");
  ;
  NoBrush2.value = new NoBrush2();
  return NoBrush2;
})();
var SeedBrush = /* @__PURE__ */ (function() {
  function SeedBrush2(value0, value1) {
    this.value0 = value0;
    this.value1 = value1;
  }
  __name(SeedBrush2, "SeedBrush");
  ;
  SeedBrush2.create = function(value0) {
    return function(value1) {
      return new SeedBrush2(value0, value1);
    };
  };
  return SeedBrush2;
})();
var EraseBrush = /* @__PURE__ */ (function() {
  function EraseBrush2(value0, value1) {
    this.value0 = value0;
    this.value1 = value1;
  }
  __name(EraseBrush2, "EraseBrush");
  ;
  EraseBrush2.create = function(value0) {
    return function(value1) {
      return new EraseBrush2(value0, value1);
    };
  };
  return EraseBrush2;
})();
var wrapAxis = /* @__PURE__ */ __name(function(v) {
  return function(lim) {
    var $4 = v < 0;
    if ($4) {
      return v + lim | 0;
    }
    ;
    var $5 = v >= lim;
    if ($5) {
      return v - lim | 0;
    }
    ;
    return v;
  };
}, "wrapAxis");
var sampleCell = /* @__PURE__ */ __name(function(grid) {
  return function(v) {
    return function(v1) {
      var wy = wrapAxis(v.value1)(v1.value1);
      var wx = wrapAxis(v.value0)(v1.value0);
      return index(grid)((wy * v1.value0 | 0) + wx | 0);
    };
  };
}, "sampleCell");
var regimeRates = /* @__PURE__ */ __name(function(v) {
  if (v instanceof Coral) {
    return {
      feed: v.value0,
      kill: v.value1
    };
  }
  ;
  if (v instanceof Mitosis) {
    return {
      feed: v.value0,
      kill: v.value1
    };
  }
  ;
  if (v instanceof Fingerprint) {
    return {
      feed: v.value0,
      kill: v.value1
    };
  }
  ;
  if (v instanceof Solitons) {
    return {
      feed: v.value0,
      kill: v.value1
    };
  }
  ;
  throw new Error("Failed pattern match at ReactionDiffusion (line 80, column 15 - line 84, column 39): " + [v.constructor.name]);
}, "regimeRates");
var laplacian9 = /* @__PURE__ */ __name(function(grid) {
  return function(coord) {
    return function(dims) {
      var w = sampleCell(grid)(add2i(coord)(vec2i(-1 | 0)(0)))(dims);
      var sw = sampleCell(grid)(add2i(coord)(vec2i(-1 | 0)(1)))(dims);
      var se = sampleCell(grid)(add2i(coord)(vec2i(1)(1)))(dims);
      var s = sampleCell(grid)(add2i(coord)(vec2i(0)(1)))(dims);
      var nw = sampleCell(grid)(add2i(coord)(vec2i(-1 | 0)(-1 | 0)))(dims);
      var ne = sampleCell(grid)(add2i(coord)(vec2i(1)(-1 | 0)))(dims);
      var n = sampleCell(grid)(add2i(coord)(vec2i(0)(-1 | 0)))(dims);
      var e = sampleCell(grid)(add2i(coord)(vec2i(1)(0)))(dims);
      var c = sampleCell(grid)(coord)(dims);
      var lu = (n.u + s.u + e.u + w.u) * 0.2 + (ne.u + nw.u + se.u + sw.u) * 0.05 - c.u;
      var lv = (n.v + s.v + e.v + w.v) * 0.2 + (ne.v + nw.v + se.v + sw.v) * 0.05 - c.v;
      return {
        lu,
        lv
      };
    };
  };
}, "laplacian9");
var applyBrush = /* @__PURE__ */ __name(function(brush) {
  return function(v) {
    return function(cell) {
      if (brush instanceof NoBrush) {
        return cell;
      }
      ;
      if (brush instanceof SeedBrush) {
        var r2 = brush.value1 * brush.value1;
        var dy = toNumber(v.value1 - brush.value0.value1 | 0);
        var dx = toNumber(v.value0 - brush.value0.value0 | 0);
        var d2 = dx * dx + dy * dy;
        var $26 = d2 < r2;
        if ($26) {
          var falloff = 1 - sqrt2(d2) / maxF(1)(brush.value1);
          var uNew = minF(cell.u)(0.35 * (1 - falloff));
          var vNew = maxF(cell.v)(0.55 + 0.35 * falloff);
          return {
            u: uNew,
            v: vNew
          };
        }
        ;
        return cell;
      }
      ;
      if (brush instanceof EraseBrush) {
        var dy = toNumber(v.value1 - brush.value0.value1 | 0);
        var dx = toNumber(v.value0 - brush.value0.value0 | 0);
        var $31 = dx * dx + dy * dy < brush.value1 * brush.value1;
        if ($31) {
          return {
            u: 1,
            v: 0
          };
        }
        ;
        return cell;
      }
      ;
      throw new Error("Failed pattern match at ReactionDiffusion (line 87, column 37 - line 113, column 13): " + [brush.constructor.name]);
    };
  };
}, "applyBrush");
var stepCell = /* @__PURE__ */ __name(function(params) {
  return function(grid) {
    return function(coord) {
      return function(dims) {
        var rates = regimeRates(params.regime);
        var lap = laplacian9(grid)(coord)(dims);
        var cur = sampleCell(grid)(coord)(dims);
        var uvv = cur.u * cur.v * cur.v;
        var du = params.diffU * lap.lu - uvv + rates.feed * (1 - cur.u);
        var nextU = clampF(cur.u + du * params.dt)(0)(1);
        var dv = params.diffV * lap.lv + uvv - (rates.feed + rates.kill) * cur.v;
        var nextV = clampF(cur.v + dv * params.dt)(0)(1);
        return applyBrush(params.brush)(coord)({
          u: nextU,
          v: nextV
        });
      };
    };
  };
}, "stepCell");
export {
  Coral,
  EraseBrush,
  Fingerprint,
  Mitosis,
  NoBrush,
  SeedBrush,
  Solitons,
  Vec2i,
  laplacian9,
  sampleCell,
  stepCell,
  vec2i
};
