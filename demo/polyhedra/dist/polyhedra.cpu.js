// demo/polyhedra/output/Data.Bounded/foreign.js
var topChar = String.fromCharCode(65535);
var bottomChar = String.fromCharCode(0);
var topNumber = Number.POSITIVE_INFINITY;
var bottomNumber = Number.NEGATIVE_INFINITY;

// demo/polyhedra/output/Data.Number/foreign.js
var abs = Math.abs;
var cos = Math.cos;
var sin = Math.sin;
var sqrt = Math.sqrt;

// demo/polyhedra/output/Data.Number/index.js
var tau = 6.283185307179586;
var pi = 3.141592653589793;

// demo/polyhedra/output/Purwgsl.Math/index.js
var tau2 = tau;
var sin2 = sin;
var pi2 = pi;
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
var cos2 = cos;
var clampF = function(x) {
  return function(lo) {
    return function(hi) {
      return maxF(lo)(minF(hi)(x));
    };
  };
};
var smoothstep = function(edge0) {
  return function(edge1) {
    return function(x) {
      var t = clampF((x - edge0) / (edge1 - edge0))(0)(1);
      return t * t * (3 - 2 * t);
    };
  };
};
var abs2 = abs;

// demo/polyhedra/output/Purwgsl.Vec/index.js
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
var mul3 = function(v) {
  return function(v1) {
    return new Vec3(v.value0 * v1.value0, v.value1 * v1.value1, v.value2 * v1.value2);
  };
};
var length2 = function(v) {
  return sqrt(v.value0 * v.value0 + v.value1 * v.value1);
};
var dot2 = function(v) {
  return function(v1) {
    return v.value0 * v1.value0 + v.value1 * v1.value1;
  };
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

// demo/polyhedra/output/Purwgsl.Mat/index.js
var Mat2 = /* @__PURE__ */ (function() {
  function Mat22(value0, value1) {
    this.value0 = value0;
    this.value1 = value1;
  }
  ;
  Mat22.create = function(value0) {
    return function(value1) {
      return new Mat22(value0, value1);
    };
  };
  return Mat22;
})();
var rot2 = function(a) {
  var s = sin2(a);
  var c = cos2(a);
  return new Mat2(vec2(c)(s), vec2(0 - s)(c));
};
var mulVec2Mat2 = function(v) {
  return function(v1) {
    return vec2(dot2(v)(v1.value0))(dot2(v)(v1.value1));
  };
};
var mulMat2Vec2 = function(v) {
  return function(v1) {
    return add2(scale2(v1.value0)(v.value0))(scale2(v1.value1)(v.value1));
  };
};
var mulMat2 = function(a) {
  return function(v) {
    return new Mat2(mulMat2Vec2(a)(v.value0), mulMat2Vec2(a)(v.value1));
  };
};

// demo/polyhedra/output/Polyhedra/index.js
var SplitDual = /* @__PURE__ */ (function() {
  function SplitDual2() {
  }
  ;
  SplitDual2.value = new SplitDual2();
  return SplitDual2;
})();
var LeftStellaIcosa = /* @__PURE__ */ (function() {
  function LeftStellaIcosa2() {
  }
  ;
  LeftStellaIcosa2.value = new LeftStellaIcosa2();
  return LeftStellaIcosa2;
})();
var RightStellaDodeca = /* @__PURE__ */ (function() {
  function RightStellaDodeca2() {
  }
  ;
  RightStellaDodeca2.value = new RightStellaDodeca2();
  return RightStellaDodeca2;
})();
var Perspective = /* @__PURE__ */ (function() {
  function Perspective2() {
  }
  ;
  Perspective2.value = new Perspective2();
  return Perspective2;
})();
var Orthographic = /* @__PURE__ */ (function() {
  function Orthographic2() {
  }
  ;
  Orthographic2.value = new Orthographic2();
  return Orthographic2;
})();
var ShadertoyClassic = /* @__PURE__ */ (function() {
  function ShadertoyClassic2() {
  }
  ;
  ShadertoyClassic2.value = new ShadertoyClassic2();
  return ShadertoyClassic2;
})();
var NeonPrism = /* @__PURE__ */ (function() {
  function NeonPrism2() {
  }
  ;
  NeonPrism2.value = new NeonPrism2();
  return NeonPrism2;
})();
var LaserGold = /* @__PURE__ */ (function() {
  function LaserGold2() {
  }
  ;
  LaserGold2.value = new LaserGold2();
  return LaserGold2;
})();
var IceCyan = /* @__PURE__ */ (function() {
  function IceCyan2() {
  }
  ;
  IceCyan2.value = new IceCyan2();
  return IceCyan2;
})();
var sideTint = function(theme) {
  return function(isLeft) {
    if (theme instanceof ShadertoyClassic) {
      if (isLeft) {
        return vec3(0.15)(0.1)(0.075);
      }
      ;
      return vec3(0.1)(0.075)(0.15);
    }
    ;
    if (theme instanceof NeonPrism) {
      if (isLeft) {
        return vec3(0.16)(0.055)(0.13);
      }
      ;
      return vec3(0.045)(0.14)(0.17);
    }
    ;
    if (theme instanceof LaserGold) {
      if (isLeft) {
        return vec3(0.17)(0.125)(0.04);
      }
      ;
      return vec3(0.14)(0.07)(0.16);
    }
    ;
    if (theme instanceof IceCyan) {
      if (isLeft) {
        return vec3(0.05)(0.135)(0.17);
      }
      ;
      return vec3(0.09)(0.095)(0.175);
    }
    ;
    throw new Error("Failed pattern match at Polyhedra (line 184, column 25 - line 196, column 31): " + [theme.constructor.name]);
  };
};
var segDist = function(p) {
  return function(a3) {
    return function(b3) {
      var a = vec2(vec3X(a3))(vec3Y(a3));
      var b = sub2(vec2(vec3X(b3))(vec3Y(b3)))(a);
      var pa = sub2(p)(a);
      var h = clampF(dot2(pa)(b) / maxF(1e-7)(dot2(b)(b)))(0)(1);
      return length2(sub2(pa)(scale2(h)(b))) + 0.01 * mix(vec3Z(a3))(vec3Z(b3))(h);
    };
  };
};
var projectPt = function(proj) {
  return function(v) {
    return function(h) {
      return function(pt) {
        var zy = mulVec2Mat2(vec2(vec3Z(pt))(vec3Y(pt)))(v);
        var zx = mulVec2Mat2(vec2(vec2X(zy))(vec3X(pt)))(h);
        var p1 = vec3(vec2Y(zx))(vec2Y(zy))(vec2X(zx));
        if (proj instanceof Perspective) {
          return scale3(6 / (vec3Z(p1) + 6))(p1);
        }
        ;
        if (proj instanceof Orthographic) {
          return p1;
        }
        ;
        throw new Error("Failed pattern match at Polyhedra (line 73, column 5 - line 75, column 25): " + [proj.constructor.name]);
      };
    };
  };
};
var osc = function(x) {
  return function(a) {
    return function(b) {
      return smoothstep(0)(1)(cos2(x * tau2) * 0.5 + 0.5) * (a - b) + b;
    };
  };
};
var edgeGlow = function(proj) {
  return function(v) {
    return function(h) {
      return function(u) {
        return function(p1) {
          return function(p2) {
            return 0.02 / abs2(segDist(u)(projectPt(proj)(v)(h)(p1))(projectPt(proj)(v)(h)(p2)) + 0.01);
          };
        };
      };
    };
  };
};
var stellaDodecaToIcosa = function(proj) {
  return function(v) {
    return function(h) {
      return function(u) {
        return function(p) {
          var s = function(a) {
            return function(b) {
              return edgeGlow(proj)(v)(h)(u)(a)(b);
            };
          };
          var pz = vec3Z(p);
          var py = vec3Y(p);
          var nz = 0 - pz;
          var ny = 0 - py;
          var g6 = s(vec3(nz)(0)(py))(vec3(pz)(0)(py)) + s(vec3(nz)(0)(ny))(vec3(0)(py)(pz)) + s(vec3(nz)(0)(ny))(vec3(0)(ny)(pz)) + s(vec3(pz)(0)(ny))(vec3(0)(py)(pz)) + s(vec3(pz)(0)(ny))(vec3(0)(ny)(pz));
          var g5 = s(vec3(0)(py)(nz))(vec3(nz)(0)(py)) + s(vec3(0)(ny)(nz))(vec3(0)(ny)(pz)) + s(vec3(0)(ny)(nz))(vec3(pz)(0)(py)) + s(vec3(0)(ny)(nz))(vec3(nz)(0)(py)) + s(vec3(nz)(0)(ny))(vec3(pz)(0)(ny));
          var g4 = s(vec3(py)(nz)(0))(vec3(0)(py)(pz)) + s(vec3(py)(nz)(0))(vec3(nz)(0)(ny)) + s(vec3(py)(nz)(0))(vec3(nz)(0)(py)) + s(vec3(0)(py)(nz))(vec3(0)(py)(pz)) + s(vec3(0)(py)(nz))(vec3(pz)(0)(py));
          var g3 = s(vec3(ny)(nz)(0))(vec3(0)(py)(nz)) + s(vec3(ny)(nz)(0))(vec3(0)(py)(pz)) + s(vec3(ny)(nz)(0))(vec3(pz)(0)(ny)) + s(vec3(ny)(nz)(0))(vec3(pz)(0)(py)) + s(vec3(py)(nz)(0))(vec3(0)(py)(nz));
          var g2 = s(vec3(py)(pz)(0))(vec3(0)(ny)(nz)) + s(vec3(py)(pz)(0))(vec3(0)(ny)(pz)) + s(vec3(py)(pz)(0))(vec3(nz)(0)(ny)) + s(vec3(py)(pz)(0))(vec3(nz)(0)(py)) + s(vec3(ny)(nz)(0))(vec3(ny)(pz)(0));
          var g1 = s(vec3(ny)(pz)(0))(vec3(0)(ny)(nz)) + s(vec3(ny)(pz)(0))(vec3(0)(ny)(pz)) + s(vec3(ny)(pz)(0))(vec3(pz)(0)(ny)) + s(vec3(ny)(pz)(0))(vec3(pz)(0)(py)) + s(vec3(py)(pz)(0))(vec3(py)(nz)(0));
          return g1 + g2 + g3 + g4 + g5 + g6;
        };
      };
    };
  };
};
var stellaIcosaToDodeca = function(proj) {
  return function(v) {
    return function(h) {
      return function(u) {
        return function(p) {
          var s = function(a) {
            return function(b) {
              return edgeGlow(proj)(v)(h)(u)(a)(b);
            };
          };
          var pz = vec3Z(p);
          var py = vec3Y(p);
          var px = vec3X(p);
          var nz = 0 - pz;
          var ny = 0 - py;
          var nx = 0 - px;
          var g6 = s(vec3(0)(nz)(px))(vec3(0)(nz)(nx)) + s(vec3(0)(nz)(px))(vec3(py)(py)(ny)) + s(vec3(0)(nz)(px))(vec3(ny)(py)(ny)) + s(vec3(0)(nz)(nx))(vec3(ny)(py)(py)) + s(vec3(0)(nz)(nx))(vec3(py)(py)(py));
          var g5 = s(vec3(0)(pz)(px))(vec3(0)(pz)(nx)) + s(vec3(0)(pz)(px))(vec3(py)(ny)(ny)) + s(vec3(0)(pz)(px))(vec3(ny)(ny)(ny)) + s(vec3(0)(pz)(nx))(vec3(py)(ny)(py)) + s(vec3(0)(pz)(nx))(vec3(ny)(ny)(py));
          var g4 = s(vec3(px)(0)(pz))(vec3(nx)(0)(pz)) + s(vec3(px)(0)(pz))(vec3(ny)(py)(ny)) + s(vec3(px)(0)(pz))(vec3(ny)(ny)(ny)) + s(vec3(nx)(0)(pz))(vec3(py)(py)(ny)) + s(vec3(nx)(0)(pz))(vec3(py)(ny)(ny));
          var g3 = s(vec3(px)(0)(nz))(vec3(nx)(0)(nz)) + s(vec3(px)(0)(nz))(vec3(ny)(py)(py)) + s(vec3(px)(0)(nz))(vec3(ny)(ny)(py)) + s(vec3(nx)(0)(nz))(vec3(py)(ny)(py)) + s(vec3(nx)(0)(nz))(vec3(py)(py)(py));
          var g2 = s(vec3(pz)(px)(0))(vec3(pz)(nx)(0)) + s(vec3(pz)(px)(0))(vec3(ny)(ny)(py)) + s(vec3(pz)(px)(0))(vec3(ny)(ny)(ny)) + s(vec3(pz)(nx)(0))(vec3(ny)(py)(py)) + s(vec3(pz)(nx)(0))(vec3(ny)(py)(ny));
          var g1 = s(vec3(nz)(px)(0))(vec3(nz)(nx)(0)) + s(vec3(nz)(px)(0))(vec3(py)(ny)(ny)) + s(vec3(nz)(px)(0))(vec3(py)(ny)(py)) + s(vec3(nz)(nx)(0))(vec3(py)(py)(ny)) + s(vec3(nz)(nx)(0))(vec3(py)(py)(py));
          return g1 + g2 + g3 + g4 + g5 + g6;
        };
      };
    };
  };
};
var shadePixel = function(params) {
  return function(uv) {
    var uy0 = (1 - 2 * vec2Y(uv)) * 2;
    var ux0 = (2 * vec2X(uv) - 1) * params.aspect * 2;
    var u = (function() {
      if (params.layout instanceof SplitDual) {
        var j = (function() {
          var $14 = ux0 > 0;
          if ($14) {
            return 1;
          }
          ;
          return -1;
        })();
        return vec2(ux0 - (j + j * 0.7))(uy0);
      }
      ;
      if (params.layout instanceof LeftStellaIcosa) {
        return vec2(ux0 * 0.72)(uy0 * 0.72);
      }
      ;
      if (params.layout instanceof RightStellaDodeca) {
        return vec2(ux0 * 0.72)(uy0 * 0.72);
      }
      ;
      throw new Error("Failed pattern match at Polyhedra (line 222, column 9 - line 227, column 58): " + [params.layout.constructor.name]);
    })();
    var t = params.time / 60;
    var o = (function() {
      if (params.manualMorph) {
        return params.morphFactor * 0.5;
      }
      ;
      return t * 6;
    })();
    var m = (function() {
      if (params.mouseActive) {
        return params.mouse;
      }
      ;
      return vec2(sin2(t * tau2) * 2)(sin2(t * tau2 * 2));
    })();
    var v = mulMat2(rot2(vec2Y(m) * pi2))(params.extraTilt);
    var isLeft = (function() {
      if (params.layout instanceof SplitDual) {
        return ux0 <= 0;
      }
      ;
      if (params.layout instanceof LeftStellaIcosa) {
        return true;
      }
      ;
      if (params.layout instanceof RightStellaDodeca) {
        return false;
      }
      ;
      throw new Error("Failed pattern match at Polyhedra (line 217, column 14 - line 220, column 33): " + [params.layout.constructor.name]);
    })();
    var k = scale3(params.glowScale)(sideTint(params.theme)(isLeft));
    var h = rot2(vec2X(m) * pi2);
    var glowSum = (function() {
      if (isLeft) {
        var p = vec3(osc(o)(1)(0.382))(osc(o)(0.618)(-0.618))(osc(o)(0.382)(1));
        return stellaIcosaToDodeca(params.projection)(v)(h)(u)(p);
      }
      ;
      var p = vec3(0)(osc(o)(0.618)(1))(osc(o)(1)(-0.618));
      return stellaDodecaToIcosa(params.projection)(v)(h)(u)(p);
    })();
    var c = scale3(glowSum)(k);
    var bloom = add3(c)(mul3(c)(c));
    return vec4(vec3X(bloom))(vec3Y(bloom))(vec3Z(bloom))(1);
  };
};
export {
  IceCyan,
  LaserGold,
  LeftStellaIcosa,
  NeonPrism,
  Orthographic,
  Perspective,
  RightStellaDodeca,
  ShadertoyClassic,
  SplitDual,
  shadePixel
};
