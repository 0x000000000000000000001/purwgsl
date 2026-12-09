// demo/falling-sand/output/Data.EuclideanRing/foreign.js
var intDegree = function(x) {
  return Math.min(Math.abs(x), 2147483647);
};
var intDiv = function(x) {
  return function(y) {
    if (y === 0) return 0;
    return y > 0 ? Math.floor(x / y) : -Math.floor(x / -y);
  };
};
var intMod = function(x) {
  return function(y) {
    if (y === 0) return 0;
    var yy = Math.abs(y);
    return (x % yy + yy) % yy;
  };
};

// demo/falling-sand/output/Data.Ring/foreign.js
var intSub = function(x) {
  return function(y) {
    return x - y | 0;
  };
};

// demo/falling-sand/output/Data.Semiring/foreign.js
var intAdd = function(x) {
  return function(y) {
    return x + y | 0;
  };
};
var intMul = function(x) {
  return function(y) {
    return x * y | 0;
  };
};

// demo/falling-sand/output/Data.Semiring/index.js
var semiringInt = {
  add: intAdd,
  zero: 0,
  mul: intMul,
  one: 1
};

// demo/falling-sand/output/Data.Ring/index.js
var ringInt = {
  sub: intSub,
  Semiring0: function() {
    return semiringInt;
  }
};

// demo/falling-sand/output/Data.CommutativeRing/index.js
var commutativeRingInt = {
  Ring0: function() {
    return ringInt;
  }
};

// demo/falling-sand/output/Data.Eq/foreign.js
var refEq = function(r1) {
  return function(r2) {
    return r1 === r2;
  };
};
var eqIntImpl = refEq;

// demo/falling-sand/output/Data.Eq/index.js
var eqInt = {
  eq: eqIntImpl
};

// demo/falling-sand/output/Data.EuclideanRing/index.js
var euclideanRingInt = {
  degree: intDegree,
  div: intDiv,
  mod: intMod,
  CommutativeRing0: function() {
    return commutativeRingInt;
  }
};
var div = function(dict) {
  return dict.div;
};

// demo/falling-sand/output/Data.Int/foreign.js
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

// demo/falling-sand/output/Control.Semigroupoid/index.js
var semigroupoidFn = {
  compose: function(f) {
    return function(g) {
      return function(x) {
        return f(g(x));
      };
    };
  }
};

// demo/falling-sand/output/Control.Category/index.js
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

// demo/falling-sand/output/Data.Boolean/index.js
var otherwise = true;

// demo/falling-sand/output/Data.Bounded/foreign.js
var topInt = 2147483647;
var bottomInt = -2147483648;
var topChar = String.fromCharCode(65535);
var bottomChar = String.fromCharCode(0);
var topNumber = Number.POSITIVE_INFINITY;
var bottomNumber = Number.NEGATIVE_INFINITY;

// demo/falling-sand/output/Data.Ord/foreign.js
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

// demo/falling-sand/output/Data.Ordering/index.js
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

// demo/falling-sand/output/Data.Ord/index.js
var ordInt = /* @__PURE__ */ (function() {
  return {
    compare: ordIntImpl(LT.value)(EQ.value)(GT.value),
    Eq0: function() {
      return eqInt;
    }
  };
})();

// demo/falling-sand/output/Data.Bounded/index.js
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

// demo/falling-sand/output/Data.Maybe/index.js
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

// demo/falling-sand/output/Data.Number/foreign.js
var isFiniteImpl = isFinite;
var floor = Math.floor;
var sin = Math.sin;
var sqrt = Math.sqrt;

// demo/falling-sand/output/Data.Int/index.js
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

// demo/falling-sand/output/Purwgsl.Buffer/foreign.js
var index = (arr) => (i) => arr[i];

// demo/falling-sand/output/Purwgsl.Math/index.js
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
var clampF = function(x) {
  return function(lo) {
    return function(hi) {
      return maxF(lo)(minF(hi)(x));
    };
  };
};

// demo/falling-sand/output/Purwgsl.Random/foreign.js
var imul = (a) => (b) => Math.imul(a, b);
var _buf = new ArrayBuffer(4);
var _i32 = new Int32Array(_buf);
var _f32 = new Float32Array(_buf);

// demo/falling-sand/output/Purwgsl.Vec/index.js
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
var mix3 = function(v) {
  return function(v1) {
    return function(t) {
      return new Vec3(v.value0 + (v1.value0 - v.value0) * t, v.value1 + (v1.value1 - v.value1) * t, v.value2 + (v1.value2 - v.value2) * t);
    };
  };
};

// demo/falling-sand/output/Purwgsl.Random/index.js
var pcgHash = function(x) {
  var h0 = imul(x + 123456789 | 0)(747796405) + (-1403630843 | 0) | 0;
  var h1 = h0 ^ h0 >>> 16;
  var h2 = imul(h1)(-2048144789 | 0);
  var h3 = h2 ^ h2 >>> 13;
  var h4 = imul(h3)(-1028477387 | 0);
  return h4 ^ h4 >>> 16;
};
var hash2i = function(v) {
  return pcgHash(imul(v.value0)(374761393) ^ imul(v.value1)(668265263));
};

// demo/falling-sand/output/Purwgsl.UInt/foreign.js
var fromInt = (x) => x >>> 0;
var toInt = (u) => u | 0;
var andU = (a) => (b) => (a >>> 0 & b >>> 0) >>> 0;
var orU = (a) => (b) => (a >>> 0 | b >>> 0) >>> 0;
var shlU = (a) => (b) => a >>> 0 << (b & 31) >>> 0;
var shrU = (a) => (b) => a >>> 0 >>> (b & 31) >>> 0;

// demo/falling-sand/output/FallingSand/index.js
var div1 = /* @__PURE__ */ div(euclideanRingInt);
var Empty = /* @__PURE__ */ (function() {
  function Empty2() {
  }
  ;
  Empty2.value = new Empty2();
  return Empty2;
})();
var Sand = /* @__PURE__ */ (function() {
  function Sand2() {
  }
  ;
  Sand2.value = new Sand2();
  return Sand2;
})();
var Water = /* @__PURE__ */ (function() {
  function Water2() {
  }
  ;
  Water2.value = new Water2();
  return Water2;
})();
var Stone = /* @__PURE__ */ (function() {
  function Stone2() {
  }
  ;
  Stone2.value = new Stone2();
  return Stone2;
})();
var Wood = /* @__PURE__ */ (function() {
  function Wood2() {
  }
  ;
  Wood2.value = new Wood2();
  return Wood2;
})();
var Fire = /* @__PURE__ */ (function() {
  function Fire2() {
  }
  ;
  Fire2.value = new Fire2();
  return Fire2;
})();
var Steam = /* @__PURE__ */ (function() {
  function Steam2() {
  }
  ;
  Steam2.value = new Steam2();
  return Steam2;
})();
var Acid = /* @__PURE__ */ (function() {
  function Acid2() {
  }
  ;
  Acid2.value = new Acid2();
  return Acid2;
})();
var randBits = function(rnd) {
  return function(mask) {
    return toInt(andU(fromInt(rnd))(fromInt(mask)));
  };
};
var isWood = function(e) {
  if (e instanceof Wood) {
    return true;
  }
  ;
  return false;
};
var isWater = function(e) {
  if (e instanceof Water) {
    return true;
  }
  ;
  return false;
};
var isSteam = function(e) {
  if (e instanceof Steam) {
    return true;
  }
  ;
  return false;
};
var isSand = function(e) {
  if (e instanceof Sand) {
    return true;
  }
  ;
  return false;
};
var isLiquid = function(e) {
  if (e instanceof Water) {
    return true;
  }
  ;
  if (e instanceof Acid) {
    return true;
  }
  ;
  return false;
};
var isFire = function(e) {
  if (e instanceof Fire) {
    return true;
  }
  ;
  return false;
};
var isEmpty = function(e) {
  if (e instanceof Empty) {
    return true;
  }
  ;
  return false;
};
var isDissolvable = function(e) {
  if (e instanceof Sand) {
    return true;
  }
  ;
  if (e instanceof Stone) {
    return true;
  }
  ;
  if (e instanceof Wood) {
    return true;
  }
  ;
  return false;
};
var isAcid = function(e) {
  if (e instanceof Acid) {
    return true;
  }
  ;
  return false;
};
var intToElem = function(n) {
  var $31 = n === 1;
  if ($31) {
    return Sand.value;
  }
  ;
  var $32 = n === 2;
  if ($32) {
    return Water.value;
  }
  ;
  var $33 = n === 3;
  if ($33) {
    return Stone.value;
  }
  ;
  var $34 = n === 4;
  if ($34) {
    return Wood.value;
  }
  ;
  var $35 = n === 5;
  if ($35) {
    return Fire.value;
  }
  ;
  var $36 = n === 6;
  if ($36) {
    return Steam.value;
  }
  ;
  var $37 = n === 7;
  if ($37) {
    return Acid.value;
  }
  ;
  return Empty.value;
};
var elemToInt = function(e) {
  if (e instanceof Empty) {
    return 0;
  }
  ;
  if (e instanceof Sand) {
    return 1;
  }
  ;
  if (e instanceof Water) {
    return 2;
  }
  ;
  if (e instanceof Stone) {
    return 3;
  }
  ;
  if (e instanceof Wood) {
    return 4;
  }
  ;
  if (e instanceof Fire) {
    return 5;
  }
  ;
  if (e instanceof Steam) {
    return 6;
  }
  ;
  if (e instanceof Acid) {
    return 7;
  }
  ;
  throw new Error("Failed pattern match at FallingSand (line 65, column 15 - line 73, column 12): " + [e.constructor.name]);
};
var packCell = function(elem) {
  return function(life) {
    return function(tint) {
      var tClamped = (function() {
        var $39 = tint < 0;
        if ($39) {
          return 0;
        }
        ;
        var $40 = tint > 255;
        if ($40) {
          return 255;
        }
        ;
        return tint;
      })();
      var tBits = shlU(fromInt(tClamped))(fromInt(16));
      var lClamped = (function() {
        var $41 = life < 0;
        if ($41) {
          return 0;
        }
        ;
        var $42 = life > 255;
        if ($42) {
          return 255;
        }
        ;
        return life;
      })();
      var lBits = shlU(fromInt(lClamped))(fromInt(8));
      var eBits = andU(fromInt(elemToInt(elem)))(fromInt(15));
      return orU(eBits)(orU(lBits)(tBits));
    };
  };
};
var emptyCell = /* @__PURE__ */ (function() {
  return packCell(Empty.value)(0)(0);
})();
var readCell = function(grid) {
  return function(w) {
    return function(h) {
      return function(x) {
        return function(y) {
          var $43 = x < 0 || (x >= w || (y < 0 || y >= h));
          if ($43) {
            return packCell(Stone.value)(0)(90);
          }
          ;
          return index(grid)((y * w | 0) + x | 0);
        };
      };
    };
  };
};
var cellTint = function(cell) {
  return toInt(andU(shrU(cell)(fromInt(16)))(fromInt(255)));
};
var cellLife = function(cell) {
  return toInt(andU(shrU(cell)(fromInt(8)))(fromInt(255)));
};
var cellElement = function(cell) {
  return intToElem(toInt(andU(cell)(fromInt(15))));
};
var reactPair = function(a) {
  return function(b) {
    return function(rnd) {
      var tb = cellTint(b);
      var ta = cellTint(a);
      var roll = randBits(rnd)(15);
      var lb = cellLife(b);
      var la = cellLife(a);
      var eb = cellElement(b);
      var ea = cellElement(a);
      var $44 = isFire(ea) && isWater(eb);
      if ($44) {
        return {
          a: packCell(Steam.value)(160)(ta),
          b: emptyCell
        };
      }
      ;
      var $45 = isWater(ea) && isFire(eb);
      if ($45) {
        return {
          a: emptyCell,
          b: packCell(Steam.value)(160)(tb)
        };
      }
      ;
      var $46 = isFire(ea) && (isWood(eb) && roll < 5);
      if ($46) {
        return {
          a,
          b: packCell(Fire.value)(210)(tb)
        };
      }
      ;
      var $47 = isWood(ea) && (isFire(eb) && roll < 5);
      if ($47) {
        return {
          a: packCell(Fire.value)(210)(ta),
          b
        };
      }
      ;
      var $48 = isAcid(ea) && (isDissolvable(eb) && roll < 4);
      if ($48) {
        var nextAcid = (function() {
          var $49 = la <= 65;
          if ($49) {
            return emptyCell;
          }
          ;
          return packCell(Acid.value)(la - 65 | 0)(ta);
        })();
        return {
          a: nextAcid,
          b: emptyCell
        };
      }
      ;
      var $50 = isDissolvable(ea) && (isAcid(eb) && roll < 4);
      if ($50) {
        var nextAcid = (function() {
          var $51 = lb <= 65;
          if ($51) {
            return emptyCell;
          }
          ;
          return packCell(Acid.value)(lb - 65 | 0)(tb);
        })();
        return {
          a: emptyCell,
          b: nextAcid
        };
      }
      ;
      return {
        a,
        b
      };
    };
  };
};
var renderSand = function(params) {
  return function(grid) {
    return function(uv) {
      var v = clampF(vec2Y(uv))(0)(0.9999);
      var u = clampF(vec2X(uv))(0)(0.9999);
      var py = floor2(v * toNumber(params.height));
      var px = floor2(u * toNumber(params.width));
      var cy = (function() {
        var $52 = py < 0;
        if ($52) {
          return 0;
        }
        ;
        var $53 = py >= params.height;
        if ($53) {
          return params.height - 1 | 0;
        }
        ;
        return py;
      })();
      var cx = (function() {
        var $54 = px < 0;
        if ($54) {
          return 0;
        }
        ;
        var $55 = px >= params.width;
        if ($55) {
          return params.width - 1 | 0;
        }
        ;
        return px;
      })();
      var cell = index(grid)((cy * params.width | 0) + cx | 0);
      var elem = cellElement(cell);
      var life = toNumber(cellLife(cell)) / 255;
      var tint = toNumber(cellTint(cell)) / 255;
      var bdy = toNumber(cy - params.brushY | 0);
      var bdx = toNumber(cx - params.brushX | 0);
      var baseCol = (function() {
        if (elem instanceof Empty) {
          return mix3(vec3(0.035)(0.045)(0.075))(vec3(0.07)(0.08)(0.125))(v);
        }
        ;
        if (elem instanceof Sand) {
          return mix3(vec3(0.76)(0.58)(0.28))(vec3(0.96)(0.81)(0.46))(tint);
        }
        ;
        if (elem instanceof Water) {
          var wave = 0.5 + 0.5 * sin2(params.time * 4.2 + toNumber(cx) * 0.18 + toNumber(cy) * 0.25);
          var shimmer = clampF(tint * 0.45 + wave * 0.55)(0)(1);
          return mix3(vec3(0.08)(0.36)(0.72))(vec3(0.24)(0.7)(0.96))(shimmer);
        }
        ;
        if (elem instanceof Stone) {
          var strata = 0.5 + 0.5 * sin2(toNumber(cy) * 0.35 + tint * 2);
          return mix3(vec3(0.24)(0.26)(0.31))(vec3(0.46)(0.48)(0.54))(mix(tint)(strata)(0.45));
        }
        ;
        if (elem instanceof Wood) {
          var grain = 0.5 + 0.5 * sin2(toNumber(cy) * 0.65 + toNumber(cx) * 0.06 + tint * 3);
          return mix3(vec3(0.36)(0.21)(0.11))(vec3(0.58)(0.36)(0.19))(mix(tint)(grain)(0.6));
        }
        ;
        if (elem instanceof Fire) {
          var flicker = clampF(life * 0.85 + 0.15 * sin2(params.time * 18 + tint * 12))(0)(1);
          var $57 = flicker > 0.62;
          if ($57) {
            return mix3(vec3(1)(0.55)(0.08))(vec3(1)(0.96)(0.68))((flicker - 0.62) / 0.38);
          }
          ;
          return mix3(vec3(0.55)(0.07)(0.02))(vec3(1)(0.48)(0.06))(flicker / 0.62);
        }
        ;
        if (elem instanceof Steam) {
          var bg = mix3(vec3(0.035)(0.045)(0.075))(vec3(0.07)(0.08)(0.125))(v);
          var alpha = clampF(0.25 + life * 0.65)(0)(1);
          return mix3(bg)(vec3(0.74 + tint * 0.18)(0.8 + tint * 0.15)(0.88 + tint * 0.1))(alpha);
        }
        ;
        if (elem instanceof Acid) {
          var pulse = 0.5 + 0.5 * sin2(params.time * 6.5 + toNumber(cx) * 0.28 - toNumber(cy) * 0.15 + tint * 6);
          return mix3(vec3(0.22)(0.78)(0.08))(vec3(0.68)(1)(0.24))(pulse);
        }
        ;
        throw new Error("Failed pattern match at FallingSand (line 397, column 15 - line 437, column 64): " + [elem.constructor.name]);
      })();
      var bRad = toNumber(params.brushRadius);
      var bDist = sqrt2(bdx * bdx + bdy * bdy);
      var onRing = params.showBrush && (bDist >= bRad - 0.9 && bDist <= bRad + 0.9);
      var finalCol = (function() {
        if (onRing) {
          return mix3(baseCol)(vec3(1)(1)(1))(0.75);
        }
        ;
        return baseCol;
      })();
      return vec4(vec3X(finalCol))(vec3Y(finalCol))(vec3Z(finalCol))(1);
    };
  };
};
var ageCell = function(cell) {
  return function(y) {
    return function(rnd) {
      var tint = cellTint(cell);
      var life = cellLife(cell);
      var e = cellElement(cell);
      if (e instanceof Fire) {
        var decay = 5 + randBits(rnd)(7) | 0;
        var nextLife = life - decay | 0;
        var $60 = nextLife <= 0;
        if ($60) {
          var $61 = randBits(rnd)(3) === 0;
          if ($61) {
            return packCell(Steam.value)(70)(tint);
          }
          ;
          return emptyCell;
        }
        ;
        return packCell(Fire.value)(nextLife)(tint);
      }
      ;
      if (e instanceof Steam) {
        var decay = (function() {
          var $62 = y < 6;
          if ($62) {
            return 8;
          }
          ;
          return 2;
        })();
        var nextLife = life - decay | 0;
        var $63 = nextLife <= 0;
        if ($63) {
          var $64 = randBits(rnd)(3) === 0;
          if ($64) {
            return packCell(Water.value)(0)(tint);
          }
          ;
          return emptyCell;
        }
        ;
        return packCell(Steam.value)(nextLife)(tint);
      }
      ;
      return cell;
    };
  };
};
var stepBlock = function(blk) {
  return function(by) {
    return function(rnd0) {
      var tr0 = ageCell(blk.tr)(by)(pcgHash(rnd0 + 23 | 0));
      var tl0 = ageCell(blk.tl)(by)(pcgHash(rnd0 + 11 | 0));
      var risesInto = function(botE) {
        return function(topE) {
          return (isFire(botE) || isSteam(botE)) && isEmpty(topE) || isSteam(botE) && isLiquid(topE);
        };
      };
      var flipLR = randBits(pcgHash(rnd0 + 173 | 0))(1) === 0;
      var fallsInto = function(topE) {
        return function(botE) {
          return isSand(topE) && (isEmpty(botE) || isLiquid(botE)) || isLiquid(topE) && isEmpty(botE);
        };
      };
      var br0 = ageCell(blk.br)(by + 1 | 0)(pcgHash(rnd0 + 53 | 0));
      var vR = reactPair(tr0)(br0)(pcgHash(rnd0 + 89 | 0));
      var bl0 = ageCell(blk.bl)(by + 1 | 0)(pcgHash(rnd0 + 37 | 0));
      var vL = reactPair(tl0)(bl0)(pcgHash(rnd0 + 71 | 0));
      var hB = reactPair(vL.b)(vR.b)(pcgHash(rnd0 + 131 | 0));
      var ebr = cellElement(hB.b);
      var hT = reactPair(vL.a)(vR.a)(pcgHash(rnd0 + 107 | 0));
      var etl = cellElement(hT.a);
      var etr = cellElement(hT.b);
      var colRSwap = fallsInto(etr)(ebr) || risesInto(ebr)(etr);
      var ebl = cellElement(hB.a);
      var colLSwap = fallsInto(etl)(ebl) || risesInto(ebl)(etl);
      var $65 = colLSwap || colRSwap;
      if ($65) {
        return {
          tl: (function() {
            if (colLSwap) {
              return hB.a;
            }
            ;
            return hT.a;
          })(),
          tr: (function() {
            if (colRSwap) {
              return hB.b;
            }
            ;
            return hT.b;
          })(),
          bl: (function() {
            if (colLSwap) {
              return hT.a;
            }
            ;
            return hB.a;
          })(),
          br: (function() {
            if (colRSwap) {
              return hT.b;
            }
            ;
            return hB.b;
          })()
        };
      }
      ;
      var gasRL = risesInto(ebr)(etl);
      var gasLR = risesInto(ebl)(etr);
      var diagRL = fallsInto(etr)(ebl);
      var diagLR = fallsInto(etl)(ebr);
      var $70 = diagLR && diagRL;
      if ($70) {
        if (flipLR) {
          return {
            tl: hB.b,
            tr: hT.b,
            bl: hB.a,
            br: hT.a
          };
        }
        ;
        return {
          tl: hT.a,
          tr: hB.a,
          bl: hT.b,
          br: hB.b
        };
      }
      ;
      if (diagLR) {
        return {
          tl: hB.b,
          tr: hT.b,
          bl: hB.a,
          br: hT.a
        };
      }
      ;
      if (diagRL) {
        return {
          tl: hT.a,
          tr: hB.a,
          bl: hT.b,
          br: hB.b
        };
      }
      ;
      var $74 = gasLR && gasRL;
      if ($74) {
        if (flipLR) {
          return {
            tl: hT.a,
            tr: hB.a,
            bl: hT.b,
            br: hB.b
          };
        }
        ;
        return {
          tl: hB.b,
          tr: hT.b,
          bl: hB.a,
          br: hT.a
        };
      }
      ;
      if (gasLR) {
        return {
          tl: hT.a,
          tr: hB.a,
          bl: hT.b,
          br: hB.b
        };
      }
      ;
      if (gasRL) {
        return {
          tl: hB.b,
          tr: hT.b,
          bl: hB.a,
          br: hT.a
        };
      }
      ;
      var flowTop = isLiquid(etl) && isEmpty(etr) || (isEmpty(etl) && isLiquid(etr) || ((isSteam(etl) || isFire(etl)) && isEmpty(etr) || isEmpty(etl) && (isSteam(etr) || isFire(etr))));
      var flowBot = isLiquid(ebl) && isEmpty(ebr) || isEmpty(ebl) && isLiquid(ebr);
      return {
        tl: (function() {
          if (flowTop) {
            return hT.b;
          }
          ;
          return hT.a;
        })(),
        tr: (function() {
          if (flowTop) {
            return hT.a;
          }
          ;
          return hT.b;
        })(),
        bl: (function() {
          if (flowBot) {
            return hB.b;
          }
          ;
          return hB.a;
        })(),
        br: (function() {
          if (flowBot) {
            return hB.a;
          }
          ;
          return hB.b;
        })()
      };
    };
  };
};
var stepSand = function(params) {
  return function(grid) {
    return function(v) {
      return function(v1) {
        var dy = v.value1 - params.brushY | 0;
        var dx = v.value0 - params.brushX | 0;
        var inBrush = params.brushActive && ((dx * dx | 0) + (dy * dy | 0) | 0) <= (params.brushRadius * params.brushRadius | 0);
        if (inBrush) {
          var hVal = pcgHash(hash2i(v) + imul(params.stepIndex)(374761) | 0);
          var scatter = randBits(pcgHash(hVal + 19 | 0))(3) !== 0;
          var tint = randBits(hVal)(255);
          var paintCell = (function() {
            if (params.brushElem instanceof Empty) {
              return emptyCell;
            }
            ;
            if (params.brushElem instanceof Stone) {
              return packCell(Stone.value)(0)(tint);
            }
            ;
            if (params.brushElem instanceof Wood) {
              return packCell(Wood.value)(0)(tint);
            }
            ;
            if (params.brushElem instanceof Sand) {
              if (scatter) {
                return packCell(Sand.value)(0)(tint);
              }
              ;
              return readCell(grid)(v1.value0)(v1.value1)(v.value0)(v.value1);
            }
            ;
            if (params.brushElem instanceof Water) {
              if (scatter) {
                return packCell(Water.value)(0)(tint);
              }
              ;
              return readCell(grid)(v1.value0)(v1.value1)(v.value0)(v.value1);
            }
            ;
            if (params.brushElem instanceof Fire) {
              if (scatter) {
                return packCell(Fire.value)(190 + div1(tint)(4) | 0)(tint);
              }
              ;
              return readCell(grid)(v1.value0)(v1.value1)(v.value0)(v.value1);
            }
            ;
            if (params.brushElem instanceof Steam) {
              if (scatter) {
                return packCell(Steam.value)(180 + div1(tint)(4) | 0)(tint);
              }
              ;
              return readCell(grid)(v1.value0)(v1.value1)(v.value0)(v.value1);
            }
            ;
            if (params.brushElem instanceof Acid) {
              if (scatter) {
                return packCell(Acid.value)(240)(tint);
              }
              ;
              return readCell(grid)(v1.value0)(v1.value1)(v.value0)(v.value1);
            }
            ;
            throw new Error("Failed pattern match at FallingSand (line 334, column 21 - line 342, column 84): " + [params.brushElem.constructor.name]);
          })();
          return paintCell;
        }
        ;
        var ph = params.phase - (div1(params.phase)(4) * 4 | 0) | 0;
        var oy = (function() {
          var $93 = ph === 1 || ph === 3;
          if ($93) {
            return 1;
          }
          ;
          return 0;
        })();
        var sy = v.value1 - oy | 0;
        var ox = (function() {
          var $94 = ph === 1 || ph === 2;
          if ($94) {
            return 1;
          }
          ;
          return 0;
        })();
        var sx = v.value0 - ox | 0;
        var by = (function() {
          var $95 = sy < 0;
          if ($95) {
            return -2 | 0;
          }
          ;
          return div1(sy)(2) * 2 | 0;
        })() + oy | 0;
        var ly = v.value1 - by | 0;
        var bx = (function() {
          var $96 = sx < 0;
          if ($96) {
            return -2 | 0;
          }
          ;
          return div1(sx)(2) * 2 | 0;
        })() + ox | 0;
        var lx = v.value0 - bx | 0;
        var $97 = bx < 0 || (by < 0 || ((bx + 1 | 0) >= v1.value0 || (by + 1 | 0) >= v1.value1));
        if ($97) {
          return readCell(grid)(v1.value0)(v1.value1)(v.value0)(v.value1);
        }
        ;
        var rnd = pcgHash((imul(bx)(73856093) + imul(by)(19349663) | 0) + imul(params.stepIndex)(83492791) | 0);
        var blk = {
          tl: readCell(grid)(v1.value0)(v1.value1)(bx)(by),
          tr: readCell(grid)(v1.value0)(v1.value1)(bx + 1 | 0)(by),
          bl: readCell(grid)(v1.value0)(v1.value1)(bx)(by + 1 | 0),
          br: readCell(grid)(v1.value0)(v1.value1)(bx + 1 | 0)(by + 1 | 0)
        };
        var out = stepBlock(blk)(by)(rnd);
        var $98 = lx === 0 && ly === 0;
        if ($98) {
          return out.tl;
        }
        ;
        var $99 = lx === 1 && ly === 0;
        if ($99) {
          return out.tr;
        }
        ;
        var $100 = lx === 0 && ly === 1;
        if ($100) {
          return out.bl;
        }
        ;
        return out.br;
      };
    };
  };
};
export {
  Acid,
  Empty,
  Fire,
  Sand,
  Steam,
  Stone,
  Water,
  Wood,
  cellElement,
  cellLife,
  cellTint,
  packCell,
  renderSand,
  stepSand
};
