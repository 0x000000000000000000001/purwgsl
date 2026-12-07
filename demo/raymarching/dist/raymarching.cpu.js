var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// demo/raymarching/output/Data.Int/foreign.js
var toNumber = /* @__PURE__ */ __name(function(n) {
  return n;
}, "toNumber");

// demo/raymarching/output/Data.Bounded/foreign.js
var topChar = String.fromCharCode(65535);
var bottomChar = String.fromCharCode(0);
var topNumber = Number.POSITIVE_INFINITY;
var bottomNumber = Number.NEGATIVE_INFINITY;

// demo/raymarching/output/Data.Maybe/index.js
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

// demo/raymarching/output/Data.Number/foreign.js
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

// demo/raymarching/output/Purwgsl.Math/index.js
var sin2 = sin;
var pow3 = pow;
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
    var $3 = a < b;
    if ($3) {
      return a;
    }
    ;
    return b;
  };
}, "minF");
var maxF = /* @__PURE__ */ __name(function(a) {
  return function(b) {
    var $4 = a > b;
    if ($4) {
      return a;
    }
    ;
    return b;
  };
}, "maxF");
var fract = /* @__PURE__ */ __name(function(x) {
  return x - floor(x);
}, "fract");
var floor2 = floor;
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

// demo/raymarching/output/Purwgsl.Vec/index.js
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
      var $259 = v.value0 < v1.value0;
      if ($259) {
        return v.value0;
      }
      ;
      return v1.value0;
    })(), (function() {
      var $260 = v.value1 < v1.value1;
      if ($260) {
        return v.value1;
      }
      ;
      return v1.value1;
    })(), (function() {
      var $261 = v.value2 < v1.value2;
      if ($261) {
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
      var $278 = v.value0 > v1.value0;
      if ($278) {
        return v.value0;
      }
      ;
      return v1.value0;
    })(), (function() {
      var $279 = v.value1 > v1.value1;
      if ($279) {
        return v.value1;
      }
      ;
      return v1.value1;
    })(), (function() {
      var $280 = v.value2 > v1.value2;
      if ($280) {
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
  var $305 = len === 0;
  if ($305) {
    return new Vec3(0, 0, 0);
  }
  ;
  return new Vec3(v.value0 / len, v.value1 / len, v.value2 / len);
}, "normalize3");
var length2 = /* @__PURE__ */ __name(function(v) {
  return sqrt(v.value0 * v.value0 + v.value1 * v.value1);
}, "length2");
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
var add3 = /* @__PURE__ */ __name(function(v) {
  return function(v1) {
    return new Vec3(v.value0 + v1.value0, v.value1 + v1.value1, v.value2 + v1.value2);
  };
}, "add3");
var abs3 = /* @__PURE__ */ __name(function(v) {
  return new Vec3(abs(v.value0), abs(v.value1), abs(v.value2));
}, "abs3");

// demo/raymarching/output/Raymarching/index.js
var Torus = /* @__PURE__ */ (function() {
  function Torus2(value0, value1, value2) {
    this.value0 = value0;
    this.value1 = value1;
    this.value2 = value2;
  }
  __name(Torus2, "Torus");
  ;
  Torus2.create = function(value0) {
    return function(value1) {
      return function(value2) {
        return new Torus2(value0, value1, value2);
      };
    };
  };
  return Torus2;
})();
var Sphere = /* @__PURE__ */ (function() {
  function Sphere2(value0, value1) {
    this.value0 = value0;
    this.value1 = value1;
  }
  __name(Sphere2, "Sphere");
  ;
  Sphere2.create = function(value0) {
    return function(value1) {
      return new Sphere2(value0, value1);
    };
  };
  return Sphere2;
})();
var OrbitalMorph = /* @__PURE__ */ (function() {
  function OrbitalMorph2(value0) {
    this.value0 = value0;
  }
  __name(OrbitalMorph2, "OrbitalMorph");
  ;
  OrbitalMorph2.create = function(value0) {
    return new OrbitalMorph2(value0);
  };
  return OrbitalMorph2;
})();
var TwistedTorus = /* @__PURE__ */ (function() {
  function TwistedTorus2(value0, value1) {
    this.value0 = value0;
    this.value1 = value1;
  }
  __name(TwistedTorus2, "TwistedTorus");
  ;
  TwistedTorus2.create = function(value0) {
    return function(value1) {
      return new TwistedTorus2(value0, value1);
    };
  };
  return TwistedTorus2;
})();
var CarvedMonolith = /* @__PURE__ */ (function() {
  function CarvedMonolith2(value0) {
    this.value0 = value0;
  }
  __name(CarvedMonolith2, "CarvedMonolith");
  ;
  CarvedMonolith2.create = function(value0) {
    return new CarvedMonolith2(value0);
  };
  return CarvedMonolith2;
})();
var SolarAtom = /* @__PURE__ */ (function() {
  function SolarAtom2(value0) {
    this.value0 = value0;
  }
  __name(SolarAtom2, "SolarAtom");
  ;
  SolarAtom2.create = function(value0) {
    return new SolarAtom2(value0);
  };
  return SolarAtom2;
})();
var RoundBox = /* @__PURE__ */ (function() {
  function RoundBox2(value0, value1, value2) {
    this.value0 = value0;
    this.value1 = value1;
    this.value2 = value2;
  }
  __name(RoundBox2, "RoundBox");
  ;
  RoundBox2.create = function(value0) {
    return function(value1) {
      return function(value2) {
        return new RoundBox2(value0, value1, value2);
      };
    };
  };
  return RoundBox2;
})();
var LiquidChrome = /* @__PURE__ */ (function() {
  function LiquidChrome2(value0, value1) {
    this.value0 = value0;
    this.value1 = value1;
  }
  __name(LiquidChrome2, "LiquidChrome");
  ;
  LiquidChrome2.create = function(value0) {
    return function(value1) {
      return new LiquidChrome2(value0, value1);
    };
  };
  return LiquidChrome2;
})();
var Iridescent = /* @__PURE__ */ (function() {
  function Iridescent2(value0) {
    this.value0 = value0;
  }
  __name(Iridescent2, "Iridescent");
  ;
  Iridescent2.create = function(value0) {
    return new Iridescent2(value0);
  };
  return Iridescent2;
})();
var StudioCeramic = /* @__PURE__ */ (function() {
  function StudioCeramic2(value0) {
    this.value0 = value0;
  }
  __name(StudioCeramic2, "StudioCeramic");
  ;
  StudioCeramic2.create = function(value0) {
    return new StudioCeramic2(value0);
  };
  return StudioCeramic2;
})();
var CyberNeon = /* @__PURE__ */ (function() {
  function CyberNeon2(value0, value1) {
    this.value0 = value0;
    this.value1 = value1;
  }
  __name(CyberNeon2, "CyberNeon");
  ;
  CyberNeon2.create = function(value0) {
    return function(value1) {
      return new CyberNeon2(value0, value1);
    };
  };
  return CyberNeon2;
})();
var sdfTorus = {
  evalSdf: /* @__PURE__ */ __name(function(v) {
    return function(p) {
      var q = sub3(p)(v.value0);
      var ring = length2(vec2(q.value0)(q.value2)) - v.value1;
      return length2(vec2(ring)(q.value1)) - v.value2;
    };
  }, "evalSdf")
};
var sdfSphere = {
  evalSdf: /* @__PURE__ */ __name(function(v) {
    return function(p) {
      return length3(sub3(p)(v.value0)) - v.value1;
    };
  }, "evalSdf")
};
var sdfRoundBox = {
  evalSdf: /* @__PURE__ */ __name(function(v) {
    return function(p) {
      var q = sub3(abs3(sub3(p)(v.value0)))(v.value1);
      var outside = length3(max3(q)(vec3(0)(0)(0)));
      var inside = minF(maxF(q.value0)(maxF(q.value1)(q.value2)))(0);
      return outside + inside - v.value2;
    };
  }, "evalSdf")
};
var toneMap = /* @__PURE__ */ __name(function(x) {
  var den = add3(mul3(x)(add3(scale3(2.43)(x))(vec3(0.59)(0.59)(0.59))))(vec3(0.14)(0.14)(0.14));
  var num = mul3(x)(add3(scale3(2.51)(x))(vec3(0.03)(0.03)(0.03)));
  var mapped = clamp3(vec3(num.value0 / den.value0)(num.value1 / den.value1)(num.value2 / den.value2))(vec3(0)(0)(0))(vec3(1)(1)(1));
  return pow32(mapped)(vec3(0.454545)(0.454545)(0.454545));
}, "toneMap");
var smin = /* @__PURE__ */ __name(function(a) {
  return function(b) {
    return function(k) {
      var h = clampF(0.5 + 0.5 * (b - a) / k)(0)(1);
      return mix(b)(a)(h) - k * h * (1 - h);
    };
  };
}, "smin");
var smax = /* @__PURE__ */ __name(function(a) {
  return function(b) {
    return function(k) {
      return -smin(-a)(-b)(k);
    };
  };
}, "smax");
var skyColor = /* @__PURE__ */ __name(function(params) {
  return function(rd) {
    var t = clampF(rd.value1 * 0.5 + 0.5)(0)(1);
    var lightDir = normalize3(vec3(0.55)(0.72)(0.42));
    var sunAmt = maxF(dot3(rd)(lightDir))(0);
    var sunGlow = scale3(pow3(sunAmt)(24) * 0.65 + pow3(sunAmt)(160) * 1.8)(vec3(1)(0.93)(0.84));
    var horizonGlow = pow3(1 - abs2(rd.value1))(5);
    var baseSky = (function() {
      if (params.look instanceof LiquidChrome) {
        return add3(mix3(vec3(6e-3)(0.012)(0.028))(vec3(0.032)(0.085)(0.19))(pow3(t)(0.85)))(scale3(horizonGlow * 0.16)(vec3(0.18)(0.55)(0.95)));
      }
      ;
      if (params.look instanceof Iridescent) {
        return add3(mix3(vec3(0.01)(6e-3)(0.026))(vec3(0.055)(0.035)(0.16))(pow3(t)(0.85)))(scale3(horizonGlow * 0.18)(vec3(0.55)(0.25)(0.9)));
      }
      ;
      if (params.look instanceof StudioCeramic) {
        return mix3(vec3(0.035)(0.042)(0.062))(vec3(0.16)(0.2)(0.27))(pow3(t)(0.75));
      }
      ;
      if (params.look instanceof CyberNeon) {
        return add3(mix3(vec3(5e-3)(4e-3)(0.016))(scale3(0.09)(params.look.value1))(pow3(t)(0.9)))(scale3(horizonGlow * 0.22)(mix3(params.look.value1)(params.look.value0)(0.35)));
      }
      ;
      throw new Error("Failed pattern match at Raymarching (line 313, column 15 - line 327, column 67): " + [params.look.constructor.name]);
    })();
    return add3(baseSky)(sunGlow);
  };
}, "skyColor");
var rotZ = /* @__PURE__ */ __name(function(a) {
  return function(v) {
    var s = sin2(a);
    var c = cos2(a);
    return vec3(c * v.value0 - s * v.value1)(s * v.value0 + c * v.value1)(v.value2);
  };
}, "rotZ");
var rotY = /* @__PURE__ */ __name(function(a) {
  return function(v) {
    var s = sin2(a);
    var c = cos2(a);
    return vec3(c * v.value0 + s * v.value2)(v.value1)(-s * v.value0 + c * v.value2);
  };
}, "rotY");
var rotX = /* @__PURE__ */ __name(function(a) {
  return function(v) {
    var s = sin2(a);
    var c = cos2(a);
    return vec3(v.value0)(c * v.value1 - s * v.value2)(s * v.value1 + c * v.value2);
  };
}, "rotX");
var pickClosest = /* @__PURE__ */ __name(function(a) {
  return function(b) {
    var $101 = a.d < b.d;
    if ($101) {
      return a;
    }
    ;
    return b;
  };
}, "pickClosest");
var iridescentColor = /* @__PURE__ */ __name(function(phase) {
  return vec3(0.52 + 0.46 * cos2(6.28318 * (phase + 0)))(0.52 + 0.46 * cos2(6.28318 * (phase + 0.33)))(0.52 + 0.46 * cos2(6.28318 * (phase + 0.67)));
}, "iridescentColor");
var floorAlbedo = /* @__PURE__ */ __name(function(params) {
  return function(p) {
    var gz = abs2(fract(p.value2 * 1.25 + 0.5) - 0.5);
    var gx = abs2(fract(p.value0 * 1.25 + 0.5) - 0.5);
    var gridLine = 1 - smoothstep(0)(0.045)(minF(gx)(gz));
    var fz = floor2(p.value2 * 1.25);
    var fx = floor2(p.value0 * 1.25);
    var checker = modF(fx + fz)(2);
    if (params.look instanceof CyberNeon) {
      return add3(mix3(vec3(0.025)(0.03)(0.06))(vec3(0.05)(0.06)(0.11))(checker))(scale3(gridLine * 0.55)(params.look.value1));
    }
    ;
    if (params.look instanceof StudioCeramic) {
      return mix3(vec3(0.16)(0.18)(0.22))(vec3(0.25)(0.27)(0.32))(checker);
    }
    ;
    return add3(mix3(vec3(0.015)(0.022)(0.042))(vec3(0.045)(0.062)(0.105))(checker))(scale3(gridLine * 0.14)(vec3(0.22)(0.76)(1)));
  };
}, "floorAlbedo");
var evalSdf = /* @__PURE__ */ __name(function(dict) {
  return dict.evalSdf;
}, "evalSdf");
var smoothUnionSdf = /* @__PURE__ */ __name(function(dictSdf) {
  return function(dictSdf1) {
    return function(k) {
      return function(a) {
        return function(b) {
          return function(p) {
            return smin(evalSdf(dictSdf)(a)(p))(evalSdf(dictSdf1)(b)(p))(k);
          };
        };
      };
    };
  };
}, "smoothUnionSdf");
var mapScene = /* @__PURE__ */ __name(function(params) {
  return function(p) {
    var k = maxF(0.02)(params.blend);
    var heroSample = (function() {
      if (params.scene instanceof OrbitalMorph) {
        var ring = new Torus(vec3(0)(0)(0), 1.12, 0.11);
        var phase = params.time * params.scene.value0;
        var qRing = rotX(0.45 + sin2(phase * 0.6) * 0.25)(rotY(phase * 0.5)(sub3(p)(vec3(0)(0.15)(0))));
        var sat1 = new Sphere(vec3(cos2(phase) * 0.95)(0.2 + sin2(phase * 1.4) * 0.35)(sin2(phase) * 0.95), 0.34);
        var sat2 = new Sphere(vec3(cos2(phase * 0.7 + 2.1) * 1.05)(0.05 + cos2(phase * 1.1) * 0.3)(sin2(phase * 0.7 + 2.1) * 1.05), 0.28);
        var dRing = evalSdf(sdfTorus)(ring)(qRing);
        var core = new Sphere(vec3(0)(0.15 + sin2(phase) * 0.14)(0), 0.62);
        var dBlob = smin(smoothUnionSdf(sdfSphere)(sdfSphere)(k)(core)(sat1)(p))(evalSdf(sdfSphere)(sat2)(p))(k);
        return pickClosest({
          d: dBlob,
          matId: 1
        })({
          d: dRing,
          matId: 2
        });
      }
      ;
      if (params.scene instanceof TwistedTorus) {
        var torus2 = new Torus(vec3(0)(0)(0), 0.88, 0.14);
        var torus1 = new Torus(vec3(0)(0)(0), 0.88, 0.24);
        var phase = params.time * params.scene.value1;
        var q0 = rotY(phase * 0.55)(rotX(phase * 0.35)(sub3(p)(vec3(0)(0.12)(0))));
        var qTwisted = rotY(q0.value1 * params.scene.value0 + phase * 0.4)(q0);
        var dMain = evalSdf(sdfTorus)(torus1)(qTwisted);
        var dCross = evalSdf(sdfTorus)(torus2)(rotZ(1.5707963)(qTwisted));
        var dCore = evalSdf(sdfSphere)(new Sphere(vec3(0)(0.12)(0), 0.34 + 0.05 * sin2(phase * 2)))(p);
        var dCombined = smin(dMain)(dCross)(k);
        return pickClosest({
          d: dCombined,
          matId: 1
        })({
          d: dCore,
          matId: 2
        });
      }
      ;
      if (params.scene instanceof CarvedMonolith) {
        var phase = params.time * params.scene.value0;
        var q = rotY(phase * 0.45)(sub3(p)(vec3(0)(0.08)(0)));
        var innerOrb = new Sphere(vec3(0)(0.08 + sin2(phase * 1.8) * 0.12)(0), 0.36);
        var dOrb = evalSdf(sdfSphere)(innerOrb)(p);
        var cutSphere = new Sphere(vec3(0)(0)(0), 0.86 + 0.08 * sin2(phase * 1.3));
        var box = new RoundBox(vec3(0)(0)(0), vec3(0.68)(0.68)(0.68), 0.12);
        var dShell = smax(evalSdf(sdfRoundBox)(box)(q))(-evalSdf(sdfSphere)(cutSphere)(q))(k * 0.45);
        return pickClosest({
          d: dShell,
          matId: 1
        })({
          d: dOrb,
          matId: 2
        });
      }
      ;
      if (params.scene instanceof SolarAtom) {
        var phase = params.time * params.scene.value0;
        var pRel = sub3(p)(vec3(0)(0.15)(0));
        var r1 = evalSdf(sdfTorus)(new Torus(vec3(0)(0)(0), 1.05, 0.055))(rotX(0.95)(rotY(phase)(pRel)));
        var r2 = evalSdf(sdfTorus)(new Torus(vec3(0)(0)(0), 1.05, 0.055))(rotZ(0.95)(rotY(phase * 0.8 + 2.094)(pRel)));
        var r3 = evalSdf(sdfTorus)(new Torus(vec3(0)(0)(0), 1.05, 0.055))(rotX(-0.95)(rotZ(phase * 0.7 + 4.188)(pRel)));
        var nucleus = new Sphere(vec3(0)(0.15)(0), 0.42 + 0.04 * sin2(phase * 2.4));
        var dRings = minF(r1)(minF(r2)(r3));
        var dNuc = evalSdf(sdfSphere)(nucleus)(p);
        return pickClosest({
          d: dNuc,
          matId: 2
        })({
          d: dRings,
          matId: 1
        });
      }
      ;
      throw new Error("Failed pattern match at Raymarching (line 172, column 18 - line 224, column 68): " + [params.scene.constructor.name]);
    })();
    var floorSample = {
      d: p.value1 + 1.15,
      matId: 0
    };
    return pickClosest(floorSample)(heroSample);
  };
}, "mapScene");
var mapDist = /* @__PURE__ */ __name(function(params) {
  return function(p) {
    return mapScene(params)(p).d;
  };
}, "mapDist");
var raymarch = /* @__PURE__ */ __name(function(params) {
  return function(ro) {
    return function(rd) {
      return function(maxSteps) {
        return function(maxDist) {
          var go = /* @__PURE__ */ __name(function($copy_i) {
            return function($copy_t) {
              var $tco_var_i = $copy_i;
              var $tco_done = false;
              var $tco_result;
              function $tco_loop(i, t) {
                var $129 = i >= maxSteps || t > maxDist;
                if ($129) {
                  $tco_done = true;
                  return Nothing.value;
                }
                ;
                var p = add3(ro)(scale3(t)(rd));
                var s = mapScene(params)(p);
                var eps = 12e-4 * maxF(1)(t);
                var $130 = s.d < eps;
                if ($130) {
                  $tco_done = true;
                  return new Just({
                    dist: t,
                    pos: p,
                    matId: s.matId
                  });
                }
                ;
                $tco_var_i = i + 1 | 0;
                $copy_t = t + s.d * 0.92;
                return;
              }
              __name($tco_loop, "$tco_loop");
              ;
              while (!$tco_done) {
                $tco_result = $tco_loop($tco_var_i, $copy_t);
              }
              ;
              return $tco_result;
            };
          }, "go");
          return go(0)(0.02);
        };
      };
    };
  };
}, "raymarch");
var calcSoftShadow = /* @__PURE__ */ __name(function(params) {
  return function(ro) {
    return function(rd) {
      return function(maxDist) {
        return function(hardness) {
          var go = /* @__PURE__ */ __name(function($copy_i) {
            return function($copy_t) {
              return function($copy_res) {
                var $tco_var_i = $copy_i;
                var $tco_var_t = $copy_t;
                var $tco_done = false;
                var $tco_result;
                function $tco_loop(i, t, res) {
                  var $131 = i >= 28 || t >= maxDist;
                  if ($131) {
                    $tco_done = true;
                    return clampF(res)(0)(1);
                  }
                  ;
                  var h = mapDist(params)(add3(ro)(scale3(t)(rd)));
                  var $132 = h < 1e-3;
                  if ($132) {
                    $tco_done = true;
                    return 0;
                  }
                  ;
                  var stepLen = clampF(h)(0.02)(0.35);
                  var res$prime = minF(res)(hardness * h / t);
                  $tco_var_i = i + 1 | 0;
                  $tco_var_t = t + stepLen;
                  $copy_res = res$prime;
                  return;
                }
                __name($tco_loop, "$tco_loop");
                ;
                while (!$tco_done) {
                  $tco_result = $tco_loop($tco_var_i, $tco_var_t, $copy_res);
                }
                ;
                return $tco_result;
              };
            };
          }, "go");
          return go(0)(0.03)(1);
        };
      };
    };
  };
}, "calcSoftShadow");
var calcNormal = /* @__PURE__ */ __name(function(params) {
  return function(p) {
    var k4 = vec3(1)(1)(1);
    var k3 = vec3(-1)(1)(-1);
    var k2 = vec3(-1)(-1)(1);
    var k1 = vec3(1)(-1)(-1);
    var s1 = scale3(mapDist(params)(add3(p)(scale3(15e-4)(k1))))(k1);
    var s2 = scale3(mapDist(params)(add3(p)(scale3(15e-4)(k2))))(k2);
    var s3 = scale3(mapDist(params)(add3(p)(scale3(15e-4)(k3))))(k3);
    var s4 = scale3(mapDist(params)(add3(p)(scale3(15e-4)(k4))))(k4);
    return normalize3(add3(add3(s1)(s2))(add3(s3)(s4)));
  };
}, "calcNormal");
var shadeBounce = /* @__PURE__ */ __name(function(params) {
  return function(rd) {
    return function(hit) {
      var n = calcNormal(params)(hit.pos);
      var lightDir = normalize3(vec3(0.55)(0.72)(0.42));
      var ndotl = maxF(dot3(n)(lightDir))(0);
      var fog = 1 - exp2(-(hit.dist * hit.dist * 0.014));
      var albedo = (function() {
        var $133 = hit.matId === 0;
        if ($133) {
          return floorAlbedo(params)(hit.pos);
        }
        ;
        if (params.look instanceof LiquidChrome) {
          var $135 = hit.matId === 2;
          if ($135) {
            return vec3(0.95)(0.65)(0.35);
          }
          ;
          return params.look.value0;
        }
        ;
        if (params.look instanceof Iridescent) {
          return iridescentColor(0.4 + params.look.value0 + params.time * 0.12);
        }
        ;
        if (params.look instanceof StudioCeramic) {
          var $139 = hit.matId === 2;
          if ($139) {
            return vec3(0.96)(0.46)(0.32);
          }
          ;
          return params.look.value0;
        }
        ;
        if (params.look instanceof CyberNeon) {
          var $141 = hit.matId === 2;
          if ($141) {
            return params.look.value1;
          }
          ;
          return params.look.value0;
        }
        ;
        throw new Error("Failed pattern match at Raymarching (line 424, column 12 - line 428, column 79): " + [params.look.constructor.name]);
      })();
      var lit = add3(scale3(0.25 + ndotl * 0.95)(albedo))(scale3(0.15)(skyColor(params)(n)));
      return mix3(lit)(skyColor(params)(rd))(clampF(fog)(0)(1));
    };
  };
}, "shadeBounce");
var calcAO = /* @__PURE__ */ __name(function(params) {
  return function(p) {
    return function(n) {
      var go = /* @__PURE__ */ __name(function($copy_i) {
        return function($copy_occ) {
          return function($copy_sca) {
            var $tco_var_i = $copy_i;
            var $tco_var_occ = $copy_occ;
            var $tco_done = false;
            var $tco_result;
            function $tco_loop(i, occ, sca) {
              var $144 = i >= 4;
              if ($144) {
                $tco_done = true;
                return clampF(1 - 2.6 * occ)(0.12)(1);
              }
              ;
              var h = 0.04 + 0.14 * toNumber(i);
              var d = mapDist(params)(add3(p)(scale3(h)(n)));
              $tco_var_i = i + 1 | 0;
              $tco_var_occ = occ + (h - d) * sca;
              $copy_sca = sca * 0.72;
              return;
            }
            __name($tco_loop, "$tco_loop");
            ;
            while (!$tco_done) {
              $tco_result = $tco_loop($tco_var_i, $tco_var_occ, $copy_sca);
            }
            ;
            return $tco_result;
          };
        };
      }, "go");
      return go(0)(0)(1);
    };
  };
}, "calcAO");
var shadeSurface = /* @__PURE__ */ __name(function(params) {
  return function(rd) {
    return function(hit) {
      var viewDir = scale3(-1)(rd);
      var rimDir = normalize3(vec3(-0.65)(0.35)(-0.65));
      var n = calcNormal(params)(hit.pos);
      var ndotv = maxF(dot3(n)(viewDir))(0);
      var lightDir = normalize3(vec3(0.55)(0.72)(0.42));
      var ndotl = maxF(dot3(n)(lightDir))(0);
      var shadow = calcSoftShadow(params)(add3(hit.pos)(scale3(0.012)(n)))(lightDir)(8)(14);
      var halfVec = normalize3(add3(lightDir)(viewDir));
      var fresnel = pow3(1 - ndotv)(4);
      var rim = scale3(maxF(dot3(n)(rimDir))(0) * fresnel * 0.65)(vec3(0.38)(0.78)(1));
      var fog = 1 - exp2(-(hit.dist * hit.dist * 85e-4));
      var ao = calcAO(params)(hit.pos)(n);
      var albedoAndSpec = (function() {
        var $145 = hit.matId === 0;
        if ($145) {
          return {
            albedo: floorAlbedo(params)(hit.pos),
            specPow: 32,
            specStr: 0.35,
            refl: 0.24,
            emissive: vec3(0)(0)(0)
          };
        }
        ;
        if (params.look instanceof LiquidChrome) {
          var sp = mix(180)(28)(params.look.value1);
          var base = (function() {
            var $147 = hit.matId === 2;
            if ($147) {
              return vec3(0.92)(0.58)(0.22);
            }
            ;
            return scale3(0.48)(params.look.value0);
          })();
          return {
            albedo: base,
            specPow: sp,
            specStr: 1.65,
            refl: mix(0.9)(0.3)(params.look.value1),
            emissive: vec3(0)(0)(0)
          };
        }
        ;
        if (params.look instanceof Iridescent) {
          var phase = ndotv * 0.85 + params.look.value0 + params.time * 0.12 + (function() {
            var $150 = hit.matId === 2;
            if ($150) {
              return 0.35;
            }
            ;
            return 0;
          })();
          return {
            albedo: iridescentColor(phase),
            specPow: 96,
            specStr: 1.1,
            refl: 0.65,
            emissive: scale3(fresnel * 0.22)(iridescentColor(phase + 0.25))
          };
        }
        ;
        if (params.look instanceof StudioCeramic) {
          var col = (function() {
            var $152 = hit.matId === 2;
            if ($152) {
              return vec3(0.96)(0.46)(0.32);
            }
            ;
            return params.look.value0;
          })();
          return {
            albedo: col,
            specPow: 48,
            specStr: 0.55,
            refl: 0.18,
            emissive: vec3(0)(0)(0)
          };
        }
        ;
        if (params.look instanceof CyberNeon) {
          var col = (function() {
            var $154 = hit.matId === 2;
            if ($154) {
              return params.look.value1;
            }
            ;
            return params.look.value0;
          })();
          var em = scale3(0.18 + fresnel * 0.75)(col);
          return {
            albedo: scale3(0.35)(col),
            specPow: 110,
            specStr: 1.2,
            refl: 0.58,
            emissive: em
          };
        }
        ;
        throw new Error("Failed pattern match at Raymarching (line 380, column 9 - line 402, column 98): " + [params.look.constructor.name]);
      })();
      var diffuse = scale3(ndotl * shadow * 1.15)(albedoAndSpec.albedo);
      var hemi = scale3(0.28 * ao)(mul3(albedoAndSpec.albedo)(vec3(0.55)(0.72)(1)));
      var reflAmount = clampF(albedoAndSpec.refl * (0.35 + 0.65 * fresnel) * params.reflectStrength)(0)(0.92);
      var spec = pow3(maxF(dot3(n)(halfVec))(0))(albedoAndSpec.specPow) * albedoAndSpec.specStr * shadow;
      var direct = add3(add3(add3(diffuse)(hemi))(scale3(spec)(vec3(1)(0.97)(0.92))))(add3(rim)(albedoAndSpec.emissive));
      var fogged = mix3(direct)(skyColor(params)(rd))(clampF(fog)(0)(1));
      return {
        color: fogged,
        reflectivity: reflAmount,
        normal: n
      };
    };
  };
}, "shadeSurface");
var shadePixel = /* @__PURE__ */ __name(function(params) {
  return function(uv) {
    var py = 1 - uv.value1 * 2;
    var fwd = normalize3(sub3(params.cameraTarget)(params.cameraPos));
    var right = normalize3(cross3(fwd)(vec3(0)(1)(0)));
    var up = cross3(right)(fwd);
    var dy = uv.value1 - 0.5;
    var dx = uv.value0 - 0.5;
    var vig = 1 - (dx * dx + dy * dy) * 0.42;
    var aspect = params.resolution.value0 / maxF(1)(params.resolution.value1);
    var px = (uv.value0 * 2 - 1) * aspect;
    var rd = normalize3(add3(add3(scale3(px)(right))(scale3(py)(up)))(scale3(1.65)(fwd)));
    var rawColor = (function() {
      var v1 = raymarch(params)(params.cameraPos)(rd)(72)(22);
      if (v1 instanceof Nothing) {
        return skyColor(params)(rd);
      }
      ;
      if (v1 instanceof Just) {
        var shaded = shadeSurface(params)(rd)(v1.value0);
        var $170 = shaded.reflectivity > 0.02;
        if ($170) {
          var reflOrigin = add3(v1.value0.pos)(scale3(0.015)(shaded.normal));
          var reflDir = reflect3(rd)(shaded.normal);
          var reflCol = (function() {
            var v2 = raymarch(params)(reflOrigin)(reflDir)(36)(14);
            if (v2 instanceof Nothing) {
              return skyColor(params)(reflDir);
            }
            ;
            if (v2 instanceof Just) {
              return shadeBounce(params)(reflDir)(v2.value0);
            }
            ;
            throw new Error("Failed pattern match at Raymarching (line 483, column 25 - line 485, column 61): " + [v2.constructor.name]);
          })();
          return mix3(shaded.color)(reflCol)(shaded.reflectivity);
        }
        ;
        return shaded.color;
      }
      ;
      throw new Error("Failed pattern match at Raymarching (line 472, column 16 - line 489, column 25): " + [v1.constructor.name]);
    })();
    var finalCol = toneMap(scale3(clampF(vig)(0.65)(1))(rawColor));
    return vec4(finalCol.value0)(finalCol.value1)(finalCol.value2)(1);
  };
}, "shadePixel");
export {
  CarvedMonolith,
  CyberNeon,
  Iridescent,
  LiquidChrome,
  OrbitalMorph,
  RoundBox,
  SolarAtom,
  Sphere,
  StudioCeramic,
  Torus,
  TwistedTorus,
  Vec2,
  Vec3,
  Vec4,
  evalSdf,
  mapScene,
  raymarch,
  sdfRoundBox,
  sdfSphere,
  sdfTorus,
  shadePixel,
  vec2,
  vec3,
  vec4
};
