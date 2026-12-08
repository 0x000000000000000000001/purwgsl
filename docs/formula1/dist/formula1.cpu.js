var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// demo/formula1/output/Data.EuclideanRing/foreign.js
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

// demo/formula1/output/Data.Ring/foreign.js
var intSub = /* @__PURE__ */ __name(function(x) {
  return function(y) {
    return x - y | 0;
  };
}, "intSub");

// demo/formula1/output/Data.Semiring/foreign.js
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

// demo/formula1/output/Data.Semiring/index.js
var semiringInt = {
  add: intAdd,
  zero: 0,
  mul: intMul,
  one: 1
};

// demo/formula1/output/Data.Ring/index.js
var ringInt = {
  sub: intSub,
  Semiring0: /* @__PURE__ */ __name(function() {
    return semiringInt;
  }, "Semiring0")
};

// demo/formula1/output/Data.CommutativeRing/index.js
var commutativeRingInt = {
  Ring0: /* @__PURE__ */ __name(function() {
    return ringInt;
  }, "Ring0")
};

// demo/formula1/output/Data.EuclideanRing/index.js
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

// demo/formula1/output/Data.Int/foreign.js
var toNumber = /* @__PURE__ */ __name(function(n) {
  return n;
}, "toNumber");

// demo/formula1/output/Data.Bounded/foreign.js
var topChar = String.fromCharCode(65535);
var bottomChar = String.fromCharCode(0);
var topNumber = Number.POSITIVE_INFINITY;
var bottomNumber = Number.NEGATIVE_INFINITY;

// demo/formula1/output/Data.Number/foreign.js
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

// demo/formula1/output/Purwgsl.Buffer/foreign.js
var length = /* @__PURE__ */ __name((arr) => arr.length, "length");
var index = /* @__PURE__ */ __name((arr) => (i) => arr[i], "index");

// demo/formula1/output/Purwgsl.Vec/index.js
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

// demo/formula1/output/Purwgsl.Mat/index.js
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

// demo/formula1/output/Purwgsl.Math/index.js
var sqrt2 = sqrt;
var sin2 = sin;
var pow4 = pow;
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
var floor3 = floor;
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

// demo/formula1/output/Formula1/index.js
var TrackPos = /* @__PURE__ */ __name(function(x) {
  return x;
}, "TrackPos");
var SunnyGP = /* @__PURE__ */ (function() {
  function SunnyGP2(value0) {
    this.value0 = value0;
  }
  __name(SunnyGP2, "SunnyGP");
  ;
  SunnyGP2.create = function(value0) {
    return new SunnyGP2(value0);
  };
  return SunnyGP2;
})();
var SunsetGP = /* @__PURE__ */ (function() {
  function SunsetGP2(value0) {
    this.value0 = value0;
  }
  __name(SunsetGP2, "SunsetGP");
  ;
  SunsetGP2.create = function(value0) {
    return new SunsetGP2(value0);
  };
  return SunsetGP2;
})();
var NightGP = /* @__PURE__ */ (function() {
  function NightGP2(value0) {
    this.value0 = value0;
  }
  __name(NightGP2, "NightGP");
  ;
  NightGP2.create = function(value0) {
    return new NightGP2(value0);
  };
  return NightGP2;
})();
var TeamId = /* @__PURE__ */ __name(function(x) {
  return x;
}, "TeamId");
var SpeedMs = /* @__PURE__ */ __name(function(x) {
  return x;
}, "SpeedMs");
var GrandPrix = /* @__PURE__ */ (function() {
  function GrandPrix2(value0) {
    this.value0 = value0;
  }
  __name(GrandPrix2, "GrandPrix");
  ;
  GrandPrix2.create = function(value0) {
    return new GrandPrix2(value0);
  };
  return GrandPrix2;
})();
var SafetyCar = /* @__PURE__ */ (function() {
  function SafetyCar2(value0) {
    this.value0 = value0;
  }
  __name(SafetyCar2, "SafetyCar");
  ;
  SafetyCar2.create = function(value0) {
    return new SafetyCar2(value0);
  };
  return SafetyCar2;
})();
var ChaosSprint = /* @__PURE__ */ (function() {
  function ChaosSprint2(value0) {
    this.value0 = value0;
  }
  __name(ChaosSprint2, "ChaosSprint");
  ;
  ChaosSprint2.create = function(value0) {
    return new ChaosSprint2(value0);
  };
  return ChaosSprint2;
})();
var LateralOff = /* @__PURE__ */ __name(function(x) {
  return x;
}, "LateralOff");
var wrapDeltaS = /* @__PURE__ */ __name(function(d) {
  var $4 = d > 0.5;
  if ($4) {
    return d - 1;
  }
  ;
  var $5 = d < -0.5;
  if ($5) {
    return d + 1;
  }
  ;
  return d;
}, "wrapDeltaS");
var trackPosRaw = /* @__PURE__ */ __name(function(th) {
  var z = 160 * sin2(th) - 42 * sin2(2 * th + 0.22) + 20 * cos2(3 * th);
  var y = 5.2 * sin2(2 * th + 0.55) + 2.4 * cos2(3 * th - 0.4) + 5;
  var x = 225 * cos2(th) + 54 * cos2(2 * th - 0.35) + 24 * sin2(3 * th);
  return vec3(x)(y)(z);
}, "trackPosRaw");
var trackDerivRaw = /* @__PURE__ */ __name(function(th) {
  var dz = 160 * cos2(th) - 84 * cos2(2 * th + 0.22) - 60 * sin2(3 * th);
  var dy = 10.4 * cos2(2 * th + 0.55) - 7.2 * sin2(3 * th - 0.4);
  var dx = -225 * sin2(th) - 108 * sin2(2 * th - 0.35) + 72 * cos2(3 * th);
  return vec3(dx)(dy)(dz);
}, "trackDerivRaw");
var trackDeriv2Raw = /* @__PURE__ */ __name(function(th) {
  var ddz = -160 * sin2(th) + 168 * sin2(2 * th + 0.22) - 180 * cos2(3 * th);
  var ddy = -20.8 * sin2(2 * th + 0.55) - 21.6 * cos2(3 * th - 0.4);
  var ddx = -225 * cos2(th) - 216 * cos2(2 * th - 0.35) - 216 * sin2(3 * th);
  return vec3(ddx)(ddy)(ddz);
}, "trackDeriv2Raw");
var trackFrame = /* @__PURE__ */ __name(function(sRaw) {
  var worldUp = vec3(0)(1)(0);
  var s = fract(sRaw);
  var th = s * 6.2831853;
  var pos = trackPosRaw(th);
  var d2 = trackDeriv2Raw(th);
  var d1 = trackDerivRaw(th);
  var d1Len = maxF(1)(length3(d1));
  var horizSpeed = maxF(1)(sqrt2(d1.value0 * d1.value0 + d1.value2 * d1.value2));
  var fwd = scale3(1 / d1Len)(d1);
  var right = normalize3(cross3(fwd)(worldUp));
  var up = normalize3(cross3(right)(fwd));
  var curvature = (d1.value0 * d2.value2 - d1.value2 * d2.value0) / (horizSpeed * horizSpeed * horizSpeed);
  return {
    pos,
    fwd,
    right,
    up,
    arcLen: d1Len * 6.2831853,
    curvature
  };
}, "trackFrame");
var vsCar = /* @__PURE__ */ __name(function(params) {
  return function(racers) {
    return function(iid) {
      return function(v) {
        var racer = index(racers)(iid);
        var sh = sin2(racer.heading);
        var pivZ = -2.28;
        var wheelSign = (function() {
          var $48 = v.pos.value0 >= 0;
          if ($48) {
            return 1;
          }
          ;
          return -1;
        })();
        var isFrontWheel = v.partId === 2;
        var stAng = (function() {
          if (isFrontWheel) {
            return racer.steer;
          }
          ;
          return 0;
        })();
        var ss = sin2(stAng);
        var isDrsFlap = v.partId === 4;
        var hubX = wheelSign * 0.86;
        var wx0 = v.pos.value0 - hubX;
        var frame = trackFrame(racer.s);
        var dz0 = v.pos.value2 - pivZ;
        var dy0 = v.pos.value1 - 0.86;
        var drsAngle = (function() {
          if (isDrsFlap) {
            return racer.drs * 0.42;
          }
          ;
          return 0;
        })();
        var sd = sin2(drsAngle);
        var cs = cos2(stAng);
        var ch = cos2(racer.heading);
        var cd = cos2(drsAngle);
        var ly1 = (function() {
          if (isDrsFlap) {
            return 0.86 + dy0 * cd - dz0 * sd;
          }
          ;
          return v.pos.value1;
        })();
        var lz1 = (function() {
          if (isDrsFlap) {
            return pivZ + dy0 * sd + dz0 * cd;
          }
          ;
          return v.pos.value2;
        })();
        var wz0 = lz1 - 1.62;
        var lx2 = (function() {
          if (isFrontWheel) {
            return hubX + wx0 * cs + wz0 * ss;
          }
          ;
          return v.pos.value0;
        })();
        var lz2 = (function() {
          if (isFrontWheel) {
            return 1.62 - wx0 * ss + wz0 * cs;
          }
          ;
          return lz1;
        })();
        var rx = lx2 * ch + lz2 * sh;
        var rz = -lx2 * sh + lz2 * ch;
        var ny1 = (function() {
          if (isDrsFlap) {
            return v.normal.value1 * cd - v.normal.value2 * sd;
          }
          ;
          return v.normal.value1;
        })();
        var nz1 = (function() {
          if (isDrsFlap) {
            return v.normal.value1 * sd + v.normal.value2 * cd;
          }
          ;
          return v.normal.value2;
        })();
        var nx2 = (function() {
          if (isFrontWheel) {
            return v.normal.value0 * cs + nz1 * ss;
          }
          ;
          return v.normal.value0;
        })();
        var nz2 = (function() {
          if (isFrontWheel) {
            return -v.normal.value0 * ss + nz1 * cs;
          }
          ;
          return nz1;
        })();
        var rnx = nx2 * ch + nz2 * sh;
        var rnz = -nx2 * sh + nz2 * ch;
        var worldN = normalize3(add3(scale3(rnx)(frame.right))(add3(scale3(ny1)(frame.up))(scale3(rnz)(frame.fwd))));
        var braking = (function() {
          var $60 = racer.speed < 52 && racer.drs < 0.1;
          if ($60) {
            return 1;
          }
          ;
          return 0;
        })();
        var basePos = add3(frame.pos)(scale3(racer.lat)(frame.right));
        var worldPos = add3(basePos)(add3(scale3(rx)(frame.right))(add3(scale3(ly1)(frame.up))(scale3(rz)(frame.fwd))));
        var clipPos = mulMat4Vec4(params.viewProj)(vec4(worldPos.value0)(worldPos.value1)(worldPos.value2)(1));
        return {
          clipPos,
          worldPos,
          normal: worldN,
          team: racer.team,
          partId: v.partId,
          drs: racer.drs,
          braking
        };
      };
    };
  };
}, "vsCar");
var vsScenery = /* @__PURE__ */ __name(function(params) {
  return function(iid) {
    return function(v) {
      var isGantry = iid < 48;
      var gIdx = div(euclideanRingInt)(iid)(3);
      var gPart = iid - (gIdx * 3 | 0) | 0;
      var isStartGantry = gIdx === 0;
      var s = (function() {
        if (isGantry) {
          return toNumber(gIdx) / 16;
        }
        ;
        return fract(toNumber(iid - 48 | 0) / 32 + 0.015);
      })();
      var frame = trackFrame(s);
      var outSide = (function() {
        var $98 = frame.curvature >= 0;
        if ($98) {
          return -1;
        }
        ;
        return 1;
      })();
      var placed = (function() {
        if (isGantry) {
          var $100 = gPart === 0;
          if ($100) {
            var style = (function() {
              if (isStartGantry) {
                return 0;
              }
              ;
              return 1;
            })();
            var beamH = (function() {
              if (isStartGantry) {
                return 1.9;
              }
              ;
              return 0.85;
            })();
            var beamD = (function() {
              if (isStartGantry) {
                return 1.4;
              }
              ;
              return 0.75;
            })();
            return {
              px: v.pos.value0 * 32.2,
              py: 8.2 + v.pos.value1 * beamH,
              pz: v.pos.value2 * beamD,
              style
            };
          }
          ;
          var legW = (function() {
            if (isStartGantry) {
              return 0.95;
            }
            ;
            return 0.65;
          })();
          var legSide = (function() {
            var $105 = gPart === 1;
            if ($105) {
              return -15.9;
            }
            ;
            return 15.9;
          })();
          return {
            px: legSide + v.pos.value0 * legW,
            py: 4.2 + v.pos.value1 * 8.6,
            pz: v.pos.value2 * legW,
            style: 3
          };
        }
        ;
        var pz = v.pos.value2 * 16;
        var py = 3 + v.pos.value1 * 6;
        var latBase = outSide * 24;
        var px = latBase + v.pos.value0 * 8;
        return {
          px,
          py,
          pz,
          style: 2
        };
      })();
      var worldN = normalize3(add3(scale3(v.normal.value0)(frame.right))(add3(scale3(v.normal.value1)(frame.up))(scale3(v.normal.value2)(frame.fwd))));
      var worldPos = add3(frame.pos)(add3(scale3(placed.px)(frame.right))(add3(scale3(placed.py)(frame.up))(scale3(placed.pz)(frame.fwd))));
      var clipPos = mulMat4Vec4(params.viewProj)(vec4(worldPos.value0)(worldPos.value1)(worldPos.value2)(1));
      return {
        clipPos,
        worldPos,
        normal: worldN,
        style: placed.style,
        s
      };
    };
  };
}, "vsScenery");
var vsTrack = /* @__PURE__ */ __name(function(params) {
  return function(v) {
    var wallSign = (function() {
      var $118 = v.lat >= 0;
      if ($118) {
        return -1;
      }
      ;
      return 1;
    })();
    var wallH = (function() {
      var $119 = v.kind === 2;
      if ($119) {
        return 1.35;
      }
      ;
      return 0;
    })();
    var hillLift = (function() {
      var $120 = v.kind === 1;
      if ($120) {
        var excess = maxF(0)(abs2(v.lat) - 16);
        return clampF(excess * 0.06)(0)(0.75) - 0.06;
      }
      ;
      var $121 = v.kind === 4;
      if ($121) {
        return -4.5;
      }
      ;
      return 0;
    })();
    var frame = trackFrame(v.s);
    var normal = (function() {
      var $122 = v.kind === 2 || v.kind === 3;
      if ($122) {
        return scale3(wallSign)(frame.right);
      }
      ;
      var $123 = v.kind === 4;
      if ($123) {
        return vec3(0)(1)(0);
      }
      ;
      return frame.up;
    })();
    var basePos = (function() {
      var $124 = v.kind === 4;
      if ($124) {
        return vec3(v.s * 760)(-1.8)(v.lat * 760);
      }
      ;
      return add3(frame.pos)(add3(scale3(v.lat)(frame.right))(scale3(wallH + hillLift)(frame.up)));
    })();
    var clipPos = mulMat4Vec4(params.viewProj)(vec4(basePos.value0)(basePos.value1)(basePos.value2)(1));
    return {
      clipPos,
      worldPos: basePos,
      normal,
      s: v.s,
      lat: v.lat,
      kind: v.kind
    };
  };
}, "vsTrack");
var toneMap = /* @__PURE__ */ __name(function(x) {
  var num = mul3(x)(add3(scale3(2.51)(x))(vec3(0.03)(0.03)(0.03)));
  var den = add3(mul3(x)(add3(scale3(2.43)(x))(vec3(0.59)(0.59)(0.59))))(vec3(0.14)(0.14)(0.14));
  var mapped = clamp3(vec3(num.value0 / den.value0)(num.value1 / den.value1)(num.value2 / den.value2))(vec3(0)(0)(0))(vec3(1)(1)(1));
  return pow3(mapped)(vec3(0.454545)(0.454545)(0.454545));
}, "toneMap");
var teamPalette = /* @__PURE__ */ __name(function(v) {
  var m = v - (div(euclideanRingInt)(v)(8) * 8 | 0) | 0;
  var $162 = m === 0;
  if ($162) {
    return {
      primary: vec3(0.86)(0.04)(0.05),
      accent: vec3(0.98)(0.82)(0.08),
      stripe: vec3(0.96)(0.96)(0.98)
    };
  }
  ;
  var $163 = m === 1;
  if ($163) {
    return {
      primary: vec3(0.98)(0.34)(0.02),
      accent: vec3(0.06)(0.56)(0.92),
      stripe: vec3(0.98)(0.98)(0.98)
    };
  }
  ;
  var $164 = m === 2;
  if ($164) {
    return {
      primary: vec3(0.62)(0.68)(0.74),
      accent: vec3(0.02)(0.82)(0.72),
      stripe: vec3(0.92)(0.96)(1)
    };
  }
  ;
  var $165 = m === 3;
  if ($165) {
    return {
      primary: vec3(0.04)(0.08)(0.28),
      accent: vec3(0.95)(0.1)(0.14),
      stripe: vec3(0.98)(0.78)(0.05)
    };
  }
  ;
  var $166 = m === 4;
  if ($166) {
    return {
      primary: vec3(0.01)(0.28)(0.2),
      accent: vec3(0.72)(0.98)(0.12),
      stripe: vec3(0.94)(0.98)(0.96)
    };
  }
  ;
  var $167 = m === 5;
  if ($167) {
    return {
      primary: vec3(0.05)(0.32)(0.88),
      accent: vec3(0.96)(0.24)(0.64),
      stripe: vec3(0.94)(0.96)(1)
    };
  }
  ;
  var $168 = m === 6;
  if ($168) {
    return {
      primary: vec3(0.16)(0.88)(0.12),
      accent: vec3(0.04)(0.05)(0.06),
      stripe: vec3(0.92)(1)(0.9)
    };
  }
  ;
  return {
    primary: vec3(0.88)(0.9)(0.94),
    accent: vec3(0.82)(0.05)(0.1),
    stripe: vec3(0.1)(0.14)(0.22)
  };
}, "teamPalette");
var sunDirForTime = /* @__PURE__ */ __name(function(v) {
  if (v instanceof SunnyGP) {
    return normalize3(vec3(0.45)(0.62)(-0.64));
  }
  ;
  if (v instanceof SunsetGP) {
    return normalize3(vec3(0.25)(0.16)(-0.95));
  }
  ;
  if (v instanceof NightGP) {
    return normalize3(vec3(-0.22)(0.48)(-0.85));
  }
  ;
  throw new Error("Failed pattern match at Formula1 (line 377, column 17 - line 380, column 54): " + [v.constructor.name]);
}, "sunDirForTime");
var sunColorForTime = /* @__PURE__ */ __name(function(v) {
  if (v instanceof SunnyGP) {
    return vec3(1.45)(1.38)(1.24);
  }
  ;
  if (v instanceof SunsetGP) {
    return vec3(1.85)(0.92)(0.42);
  }
  ;
  if (v instanceof NightGP) {
    return vec3(0.55)(0.72)(1.05);
  }
  ;
  throw new Error("Failed pattern match at Formula1 (line 383, column 19 - line 386, column 35): " + [v.constructor.name]);
}, "sunColorForTime");
var skyColorForDir = /* @__PURE__ */ __name(function(tod) {
  return function(time) {
    return function(rd) {
      var sDir = sunDirForTime(tod);
      var sDot = maxF(dot3(rd)(sDir))(0);
      var upY = maxF(0)(rd.value1);
      var t = clampF(upY)(0)(1);
      var cloudWave = 0.5 + 0.5 * sin2(rd.value0 * 4.5 / (upY + 0.22) + time * 0.06) * cos2(rd.value2 * 3.8 / (upY + 0.22) - time * 0.04);
      var cloudFade = smoothstep(0.05)(0.28)(upY);
      if (tod instanceof SunnyGP) {
        var sun = scale3(pow4(sDot)(18) * 0.35 + pow4(sDot)(420) * 4)(vec3(1)(0.95)(0.82));
        var base = mix3(vec3(0.32)(0.54)(0.78))(vec3(0.04)(0.15)(0.42))(pow4(t)(0.55));
        var clouds = mix3(base)(vec3(0.92)(0.96)(1))(smoothstep(0.62)(0.94)(cloudWave) * cloudFade * 0.35);
        return add3(clouds)(sun);
      }
      ;
      if (tod instanceof SunsetGP) {
        var sun = scale3(pow4(sDot)(20) * 0.85 + pow4(sDot)(460) * 6)(vec3(1)(0.76)(0.36));
        var haze = scale3(pow4(1 - t)(6) * 0.65)(vec3(1.25)(0.55)(0.18));
        var base = mix3(vec3(0.95)(0.3)(0.09))(vec3(0.04)(0.05)(0.18))(pow4(t)(0.46));
        return add3(add3(base)(haze))(sun);
      }
      ;
      if (tod instanceof NightGP) {
        var moon = scale3(pow4(sDot)(36) * 0.25 + pow4(sDot)(540) * 3.2)(vec3(0.82)(0.92)(1));
        var cityGlow = scale3(pow4(1 - t)(8) * 0.35)(vec3(0.14)(0.38)(0.62));
        var base = mix3(vec3(0.025)(0.055)(0.115))(vec3(4e-3)(8e-3)(0.024))(pow4(t)(0.55));
        return add3(add3(base)(cityGlow))(moon);
      }
      ;
      throw new Error("Failed pattern match at Formula1 (line 407, column 5 - line 428, column 41): " + [tod.constructor.name]);
    };
  };
}, "skyColorForDir");
var shadeSky = /* @__PURE__ */ __name(function(params) {
  return function(uv) {
    var ndcY = 1 - uv.value1 * 2;
    var ndcX = uv.value0 * 2 - 1;
    var farH = mulMat4Vec4(params.invViewProj)(vec4(ndcX)(ndcY)(1)(1));
    var invW = 1 / farH.value3;
    var worldFar = vec3(farH.value0 * invW)(farH.value1 * invW)(farH.value2 * invW);
    var rd = normalize3(sub3(worldFar)(params.cameraPos));
    var col = toneMap(skyColorForDir(params.timeOfDay)(params.time)(rd));
    return vec4(col.value0)(col.value1)(col.value2)(1);
  };
}, "shadeSky");
var scanTraffic = /* @__PURE__ */ __name(function(racers) {
  return function(selfIdx) {
    return function(myS) {
      return function(myLat) {
        return function(mySpeed) {
          var n = length(racers);
          var go = /* @__PURE__ */ __name(function($copy_i) {
            return function($copy_draft) {
              return function($copy_steerAv) {
                return function($copy_brakeAv) {
                  return function($copy_push) {
                    var $tco_var_i = $copy_i;
                    var $tco_var_draft = $copy_draft;
                    var $tco_var_steerAv = $copy_steerAv;
                    var $tco_var_brakeAv = $copy_brakeAv;
                    var $tco_done = false;
                    var $tco_result;
                    function $tco_loop(i, draft, steerAv, brakeAv, push) {
                      var $231 = i >= n;
                      if ($231) {
                        $tco_done = true;
                        return {
                          draft: clampF(draft)(0)(1),
                          steerAvoid: clampF(steerAv)(-1)(1),
                          brakeAvoid: clampF(brakeAv)(0)(1),
                          pushLat: clampF(push)(-12)(12)
                        };
                      }
                      ;
                      var $232 = i === selfIdx;
                      if ($232) {
                        $tco_var_i = i + 1 | 0;
                        $tco_var_draft = draft;
                        $tco_var_steerAv = steerAv;
                        $tco_var_brakeAv = brakeAv;
                        $copy_push = push;
                        return;
                      }
                      ;
                      var other = index(racers)(i);
                      var ds = wrapDeltaS(other.s - myS);
                      var longMeters = ds * 1520;
                      var dLat = other.lat - myLat;
                      var pushDir = (function() {
                        var $236 = dLat >= 0;
                        if ($236) {
                          return -1;
                        }
                        ;
                        return 1;
                      })();
                      var closeLong = abs2(longMeters) < 4.6;
                      var avoidDir = (function() {
                        var $237 = dLat >= 0;
                        if ($237) {
                          return -1;
                        }
                        ;
                        return 1;
                      })();
                      var absLat = abs2(dLat);
                      var brakeAdd = (function() {
                        var $238 = longMeters > 2 && (longMeters < 7.5 && (absLat < 1.9 && mySpeed > other.speed));
                        if ($238) {
                          return 0.65;
                        }
                        ;
                        return 0;
                      })();
                      var closeSide = absLat < 2.15;
                      var closing = longMeters > 2 && (longMeters < 20 && (absLat < 3.4 && mySpeed > other.speed - 2));
                      var avoidW = (function() {
                        if (closing) {
                          return (1 - longMeters / 20) * 0.95;
                        }
                        ;
                        return 0;
                      })();
                      var inDraft = longMeters > 4 && (longMeters < 28 && absLat < 2.4);
                      var draftAdd = (function() {
                        if (inDraft) {
                          return (1 - (longMeters - 4) / 24) * 0.65;
                        }
                        ;
                        return 0;
                      })();
                      var pushAdd = (function() {
                        var $241 = closeLong && closeSide;
                        if ($241) {
                          return pushDir * (2.15 - absLat) * 9;
                        }
                        ;
                        return 0;
                      })();
                      $tco_var_i = i + 1 | 0;
                      $tco_var_draft = draft + draftAdd;
                      $tco_var_steerAv = steerAv + avoidDir * avoidW;
                      $tco_var_brakeAv = brakeAv + brakeAdd;
                      $copy_push = push + pushAdd;
                      return;
                    }
                    __name($tco_loop, "$tco_loop");
                    ;
                    while (!$tco_done) {
                      $tco_result = $tco_loop($tco_var_i, $tco_var_draft, $tco_var_steerAv, $tco_var_brakeAv, $copy_push);
                    }
                    ;
                    return $tco_result;
                  };
                };
              };
            };
          }, "go");
          return go(0)(0)(0)(0)(0);
        };
      };
    };
  };
}, "scanTraffic");
var driverHash = /* @__PURE__ */ __name(function(x) {
  var p = fract(x * 0.1031);
  var q = p * (p + 33.33);
  return fract(q * (p + 0.1731));
}, "driverHash");
var stepRacer = /* @__PURE__ */ __name(function(params) {
  return function(racers) {
    return function(idx) {
      var modeCfg = (function() {
        if (params.mode instanceof GrandPrix) {
          return {
            paceScale: params.mode.value0,
            aggr: 1,
            limitSpd: 96
          };
        }
        ;
        if (params.mode instanceof SafetyCar) {
          return {
            paceScale: params.mode.value0 * 0.56,
            aggr: 0.45,
            limitSpd: 58
          };
        }
        ;
        if (params.mode instanceof ChaosSprint) {
          return {
            paceScale: params.mode.value0 * 1.12,
            aggr: 1.65,
            limitSpd: 102
          };
        }
        ;
        throw new Error("Failed pattern match at Formula1 (line 304, column 15 - line 307, column 82): " + [params.mode.constructor.name]);
      })();
      var me = index(racers)(idx);
      var traffic = scanTraffic(racers)(idx)(me.s)(me.lat)(me.speed);
      var isHuman = idx === 0 && params.autopilot < 0.5;
      var frame = trackFrame(me.s);
      var dt = clampF(params.dt)(1e-3)(0.04);
      var absCurv = abs2(frame.curvature);
      var res = (function() {
        if (isHuman) {
          var steerNorm = clampF(params.steerInput)(-1)(1);
          var steerVis = steerNorm * 0.38;
          var onGravel = abs2(me.lat) > 11.4;
          var rollDrag = 2.6 + (function() {
            if (onGravel) {
              return 10;
            }
            ;
            return 0;
          })();
          var headingVis = clampF(steerNorm * 0.16)(-0.28)(0.28);
          var drsOpen = (function() {
            var $251 = params.drsInput > 0.5 && (params.brake < 0.1 && !onGravel);
            if ($251) {
              return 1;
            }
            ;
            return 0;
          })();
          var topSpeed = (function() {
            if (onGravel) {
              return 44;
            }
            ;
            return 86;
          })() + drsOpen * 12.5 + traffic.draft * 8.5;
          var braking = params.brake * 48;
          var aeroDrag = me.speed * me.speed * (function() {
            if (onGravel) {
              return 55e-4;
            }
            ;
            return 165e-5;
          })();
          var accel = params.throttle * (function() {
            if (onGravel) {
              return 14;
            }
            ;
            return 28 + drsOpen * 6.5;
          })();
          var spd1 = clampF(me.speed + (accel - braking - aeroDrag - rollDrag) * dt)(0)(topSpeed);
          var steerEff = steerNorm * (0.65 + 0.35 * clampF(spd1 / 38)(0)(1));
          var latVel = steerEff * minF(23)(spd1 * 0.36) + traffic.pushLat;
          var latRaw = me.lat + latVel * dt;
          var hitWall = abs2(latRaw) > 14.2;
          var spdFinal = (function() {
            if (hitWall) {
              return spd1 * 0.84;
            }
            ;
            return spd1;
          })();
          var lat1 = clampF(latRaw)(-14.2)(14.2);
          return {
            speed: spdFinal,
            lat: lat1,
            heading: headingVis,
            steer: steerVis,
            drs: drsOpen
          };
        }
        ;
        var fi = toNumber(idx);
        var prefLane = (driverHash(fi * 3.11 + 5) * 2 - 1) * 7.8;
        var skill = 0.86 + driverHash(fi * 1.37) * 0.24;
        var weave = sin2(params.time * (0.45 + driverHash(fi * 2.1) * 0.4) + fi) * 1.4 * modeCfg.aggr;
        var cornerTarget = clampF(95 - absCurv * 5200)(44)(95);
        var apexLine = clampF(frame.curvature * -1250)(-8.2)(8.2);
        var targetLat = clampF(prefLane * 0.42 + apexLine * 0.58 + weave + traffic.steerAvoid * 5.8)(-9.6)(9.6);
        var latErr = targetLat - me.lat;
        var latStep = clampF(latErr * (2.2 * modeCfg.aggr) + traffic.pushLat)(-15)(15);
        var headingVis = clampF(latStep * 0.014)(-0.22)(0.22);
        var lat1 = clampF(me.lat + latStep * dt)(-13.6)(13.6);
        var steerVis = clampF(latStep * 0.035)(-0.36)(0.36);
        var aiDrs = (function() {
          var $256 = absCurv < 22e-4 && (traffic.brakeAvoid < 0.1 && modeCfg.limitSpd > 70);
          if ($256) {
            return 1;
          }
          ;
          return 0;
        })();
        var baseTarget = minF(modeCfg.limitSpd)(cornerTarget * skill * modeCfg.paceScale + traffic.draft * 9 + aiDrs * 6.5);
        var desiredSpd = baseTarget * (1 - traffic.brakeAvoid * 0.32);
        var spdErr = desiredSpd - me.speed;
        var accelLim = (function() {
          var $257 = spdErr >= 0;
          if ($257) {
            return 22;
          }
          ;
          return 42;
        })();
        var spd1 = clampF(me.speed + clampF(spdErr * 2.8)(-accelLim)(accelLim) * dt)(18)(105);
        return {
          speed: spd1,
          lat: lat1,
          heading: headingVis,
          steer: steerVis,
          drs: aiDrs
        };
      })();
      var ds = res.speed * dt / frame.arcLen;
      var sUnwrapped = me.s + ds;
      var crossedLine = sUnwrapped >= 1;
      var lap1 = (function() {
        if (crossedLine) {
          return me.lap + 1 | 0;
        }
        ;
        return me.lap;
      })();
      var s1 = fract(sUnwrapped);
      return {
        s: s1,
        lat: res.lat,
        speed: res.speed,
        heading: res.heading,
        steer: res.steer,
        drs: res.drs,
        team: me.team,
        lap: lap1
      };
    };
  };
}, "stepRacer");
var applyFog = /* @__PURE__ */ __name(function(params) {
  return function(worldPos) {
    return function(lit) {
      var toCam = sub3(params.cameraPos)(worldPos);
      var viewRay = normalize3(scale3(-1)(toCam));
      var hzDir = normalize3(vec3(viewRay.value0)(0.03)(viewRay.value2));
      var fogCol = skyColorForDir(params.timeOfDay)(params.time)(hzDir);
      var dist = length3(toCam);
      var fogAmt = clampF(1 - exp2(-(maxF(0)(dist - 120) * 22e-4)))(0)(0.92);
      return mix3(lit)(fogCol)(fogAmt);
    };
  };
}, "applyFog");
var ambientForTime = /* @__PURE__ */ __name(function(v) {
  if (v instanceof SunnyGP) {
    return vec3(0.24)(0.34)(0.48);
  }
  ;
  if (v instanceof SunsetGP) {
    return vec3(0.28)(0.18)(0.24);
  }
  ;
  if (v instanceof NightGP) {
    return vec3(0.08)(0.12)(0.2);
  }
  ;
  throw new Error("Failed pattern match at Formula1 (line 389, column 18 - line 392, column 35): " + [v.constructor.name]);
}, "ambientForTime");
var fsCar = /* @__PURE__ */ __name(function(params) {
  return function(v) {
    var toCam = sub3(params.cameraPos)(v.worldPos);
    var viewDir = normalize3(toCam);
    var sDir = sunDirForTime(params.timeOfDay);
    var sCol = sunColorForTime(params.timeOfDay);
    var pal = teamPalette(v.team);
    var n = normalize3(v.normal);
    var ndotl = maxF(dot3(n)(sDir))(0);
    var ndotv = maxF(dot3(n)(viewDir))(0);
    var mat = (function() {
      var $275 = v.partId === 1;
      if ($275) {
        return {
          base: vec3(0.055)(0.06)(0.07),
          specPow: 38,
          specStr: 0.45,
          reflStr: 0.25,
          emissive: vec3(0)(0)(0)
        };
      }
      ;
      var $276 = v.partId === 2 || v.partId === 3;
      if ($276) {
        return {
          base: vec3(0.032)(0.034)(0.038),
          specPow: 16,
          specStr: 0.16,
          reflStr: 0.08,
          emissive: vec3(0)(0)(0)
        };
      }
      ;
      var $277 = v.partId === 4;
      if ($277) {
        var drsGlow = scale3(v.drs * 0.55)(vec3(0.05)(0.95)(0.52));
        return {
          base: pal.accent,
          specPow: 96,
          specStr: 0.95,
          reflStr: 0.55,
          emissive: drsGlow
        };
      }
      ;
      var $278 = v.partId === 5;
      if ($278) {
        var pulse = 0.55 + 0.45 * sin2(params.time * 14);
        var em = scale3(1.6 + v.braking * 2.2 + pulse * 0.8)(vec3(1)(0.06)(0.04));
        return {
          base: vec3(0.45)(0.02)(0.02),
          specPow: 64,
          specStr: 0.6,
          reflStr: 0.2,
          emissive: em
        };
      }
      ;
      var $279 = v.partId === 6;
      if ($279) {
        return {
          base: pal.stripe,
          specPow: 160,
          specStr: 1.4,
          reflStr: 0.72,
          emissive: vec3(0)(0)(0)
        };
      }
      ;
      var $280 = v.partId === 7;
      if ($280) {
        return {
          base: vec3(0.012)(0.014)(0.018),
          specPow: 4,
          specStr: 0,
          reflStr: 0,
          emissive: vec3(0)(0)(0)
        };
      }
      ;
      return {
        base: pal.primary,
        specPow: 140,
        specStr: 1.35,
        reflStr: 0.65,
        emissive: vec3(0)(0)(0)
      };
    })();
    var incDir = scale3(-1)(viewDir);
    var reflDir = reflect3(incDir)(n);
    var skyRefl = skyColorForDir(params.timeOfDay)(params.time)(reflDir);
    var hemiAo = 0.62 + 0.38 * clampF(n.value1 * 0.5 + 0.5)(0)(1);
    var halfV = normalize3(add3(sDir)(viewDir));
    var ndoth = maxF(dot3(n)(halfV))(0);
    var spec = scale3(pow4(ndoth)(mat.specPow) * mat.specStr)(sCol);
    var fresnel = 0.04 + 0.96 * pow4(1 - ndotv)(5);
    var refl = scale3(fresnel * mat.reflStr)(skyRefl);
    var ambCol = ambientForTime(params.timeOfDay);
    var diff = mul3(mat.base)(add3(scale3(ndotl)(sCol))(scale3(hemiAo)(ambCol)));
    var lit = add3(add3(add3(diff)(spec))(refl))(mat.emissive);
    var col = toneMap(applyFog(params)(v.worldPos)(lit));
    return vec4(col.value0)(col.value1)(col.value2)(1);
  };
}, "fsCar");
var fsScenery = /* @__PURE__ */ __name(function(params) {
  return function(v) {
    var sDir = sunDirForTime(params.timeOfDay);
    var sCol = sunColorForTime(params.timeOfDay);
    var n = normalize3(v.normal);
    var ndotl = maxF(dot3(n)(sDir))(0);
    var isNight = (function() {
      if (params.timeOfDay instanceof NightGP) {
        return 1;
      }
      ;
      return 0;
    })();
    var ambCol = ambientForTime(params.timeOfDay);
    var lit = (function() {
      var $307 = v.style === 0;
      if ($307) {
        var base = vec3(0.06)(0.08)(0.12);
        var band = fract((v.worldPos.value0 + v.worldPos.value2) * 0.22);
        var isPod = band > 0.35 && band < 0.65;
        var podCol = (function() {
          if (isPod) {
            return scale3(1.1 + isNight * 1.4)(vec3(0.05)(0.95)(0.42));
          }
          ;
          return vec3(0.04)(0.06)(0.1);
        })();
        return add3(mul3(base)(add3(scale3(ndotl)(sCol))(ambCol)))(podCol);
      }
      ;
      var $309 = v.style === 1;
      if ($309) {
        var lampGlow = scale3(0.18 + isNight * 1.85)(vec3(0.9)(0.96)(1));
        var base = vec3(0.1)(0.14)(0.22);
        return add3(mul3(base)(add3(scale3(ndotl)(sCol))(ambCol)))(lampGlow);
      }
      ;
      var $310 = v.style === 3;
      if ($310) {
        return mul3(vec3(0.2)(0.24)(0.3))(add3(scale3(ndotl)(sCol))(ambCol));
      }
      ;
      var tier = fract(v.worldPos.value1 * 0.85);
      var seat = fract(v.worldPos.value0 * 0.85 + v.worldPos.value2 * 0.65);
      var crowd = (function() {
        var $311 = seat < 0.25;
        if ($311) {
          return vec3(0.52)(0.12)(0.14);
        }
        ;
        var $312 = seat < 0.5;
        if ($312) {
          return vec3(0.14)(0.34)(0.56);
        }
        ;
        var $313 = seat < 0.75;
        if ($313) {
          return vec3(0.58)(0.48)(0.16);
        }
        ;
        return vec3(0.44)(0.48)(0.54);
      })();
      var albedo = (function() {
        var $314 = tier > 0.42;
        if ($314) {
          return crowd;
        }
        ;
        return vec3(0.16)(0.18)(0.22);
      })();
      return mul3(albedo)(add3(scale3(ndotl)(sCol))(ambCol));
    })();
    var col = toneMap(applyFog(params)(v.worldPos)(lit));
    return vec4(col.value0)(col.value1)(col.value2)(1);
  };
}, "fsScenery");
var fsTrack = /* @__PURE__ */ __name(function(params) {
  return function(v) {
    var toCam = sub3(params.cameraPos)(v.worldPos);
    var viewDir = normalize3(toCam);
    var sStartDist = (function() {
      var $335 = v.s > 0.5;
      if ($335) {
        return (1 - v.s) * 1520;
      }
      ;
      return v.s * 1520;
    })();
    var sNearStart = v.s < 45e-4 || v.s > 0.9955;
    var sDir = sunDirForTime(params.timeOfDay);
    var sCol = sunColorForTime(params.timeOfDay);
    var n = normalize3(v.normal);
    var ndotl = maxF(dot3(n)(sDir))(0);
    var lampPool = pow4(0.5 + 0.5 * cos2(v.s * 6.2831853 * 32))(6);
    var nightBoost = (function() {
      if (params.timeOfDay instanceof NightGP) {
        return scale3(lampPool * 0.65)(vec3(0.88)(0.94)(1));
      }
      ;
      return vec3(0)(0)(0);
    })();
    var kerbStripe = fract(floor3(v.s * 340) * 0.5) > 0.25;
    var halfV = normalize3(add3(sDir)(viewDir));
    var ndoth = maxF(dot3(n)(halfV))(0);
    var g2 = fract(v.worldPos.value0 * 0.739 - v.worldPos.value2 * 0.293);
    var g1 = fract(v.worldPos.value0 * 0.371 + v.worldPos.value2 * 0.523);
    var grain = fract((g1 + g2) * (g1 * 17.3 + g2 * 13.7 + 1));
    var chkV = floor3((v.lat + 12) * 0.95);
    var chkU = floor3(sStartDist * 0.95);
    var chkParity = fract((chkU + chkV) * 0.5);
    var ambCol = ambientForTime(params.timeOfDay);
    var absLat = abs2(v.lat);
    var isCenterDash = absLat < 0.14 && fract(v.s * 110) < 0.42;
    var isCheckered = sNearStart && absLat < 10.6;
    var isKerb = absLat >= 10.85 && absLat <= 12.35;
    var isWhiteLine = absLat >= 10.35 && absLat < 10.85;
    var surf = (function() {
      var $338 = v.kind === 4;
      if ($338) {
        var patch = 0.5 + 0.5 * sin2(v.worldPos.value0 * 0.025) * cos2(v.worldPos.value2 * 0.025);
        return {
          albedo: mix3(vec3(0.032)(0.115)(0.032))(vec3(0.055)(0.155)(0.042))(patch),
          spec: 0.02
        };
      }
      ;
      var $339 = v.kind === 2 || v.kind === 3;
      if ($339) {
        var panel = fract(floor3(v.s * 180) * 0.3333);
        var pCol = (function() {
          var $340 = panel < 0.33;
          if ($340) {
            return vec3(0.82)(0.08)(0.1);
          }
          ;
          var $341 = panel < 0.66;
          if ($341) {
            return vec3(0.86)(0.88)(0.92);
          }
          ;
          return vec3(0.08)(0.26)(0.62);
        })();
        return {
          albedo: pCol,
          spec: 0.35
        };
      }
      ;
      var $342 = v.kind === 1;
      if ($342) {
        var $343 = absLat < 18.5;
        if ($343) {
          return {
            albedo: mix3(vec3(0.44)(0.41)(0.36))(vec3(0.32)(0.3)(0.26))(grain),
            spec: 0.05
          };
        }
        ;
        var mow = 0.5 + 0.5 * sin2(v.s * 6.2831853 * 90);
        return {
          albedo: mix3(vec3(0.055)(0.165)(0.045))(vec3(0.085)(0.225)(0.062))(mow * 0.6 + grain * 0.4),
          spec: 0.04
        };
      }
      ;
      if (isCheckered) {
        var c = (function() {
          var $345 = chkParity > 0.25;
          if ($345) {
            return vec3(0.94)(0.95)(0.98);
          }
          ;
          return vec3(0.04)(0.04)(0.05);
        })();
        return {
          albedo: c,
          spec: 0.25
        };
      }
      ;
      if (isKerb) {
        var c = (function() {
          if (kerbStripe) {
            return vec3(0.88)(0.07)(0.07);
          }
          ;
          return vec3(0.94)(0.95)(0.97);
        })();
        return {
          albedo: c,
          spec: 0.22
        };
      }
      ;
      if (isWhiteLine) {
        return {
          albedo: vec3(0.92)(0.94)(0.96),
          spec: 0.24
        };
      }
      ;
      var groove = exp2(-(abs2(absLat - 3.6) * 0.65)) * 0.22;
      var baseAsphalt = vec3(0.085 - groove * 0.12 + grain * 0.018)(0.09 - groove * 0.12 + grain * 0.018)(0.1 - groove * 0.12 + grain * 0.02);
      var marked = (function() {
        if (isCenterDash) {
          return mix3(baseAsphalt)(vec3(0.45)(0.48)(0.52))(0.45);
        }
        ;
        return baseAsphalt;
      })();
      return {
        albedo: marked,
        spec: 0.38
      };
    })();
    var diff = mul3(surf.albedo)(add3(scale3(ndotl)(sCol))(add3(ambCol)(nightBoost)));
    var spec = scale3(pow4(ndoth)(28) * surf.spec)(add3(sCol)(nightBoost));
    var lit = add3(diff)(spec);
    var col = toneMap(applyFog(params)(v.worldPos)(lit));
    return vec4(col.value0)(col.value1)(col.value2)(1);
  };
}, "fsTrack");
export {
  ChaosSprint,
  GrandPrix,
  LateralOff,
  Mat3,
  Mat4,
  NightGP,
  SafetyCar,
  SpeedMs,
  SunnyGP,
  SunsetGP,
  TeamId,
  TrackPos,
  Vec2,
  Vec3,
  Vec4,
  fsCar,
  fsScenery,
  fsTrack,
  mat3,
  mat4,
  shadeSky,
  stepRacer,
  trackFrame,
  vec2,
  vec3,
  vec4,
  vsCar,
  vsScenery,
  vsTrack
};
