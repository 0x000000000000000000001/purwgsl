var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// demo/ocean/output/Data.Number/foreign.js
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

// demo/ocean/output/Data.Bounded/foreign.js
var topChar = String.fromCharCode(65535);
var bottomChar = String.fromCharCode(0);
var topNumber = Number.POSITIVE_INFINITY;
var bottomNumber = Number.NEGATIVE_INFINITY;

// demo/ocean/output/Purwgsl.Vec/index.js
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
var scale2 = /* @__PURE__ */ __name(function(s) {
  return function(v) {
    return new Vec2(v.value0 * s, v.value1 * s);
  };
}, "scale2");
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
      var $342 = v.value0 < v1.value0;
      if ($342) {
        return v.value0;
      }
      ;
      return v1.value0;
    })(), (function() {
      var $343 = v.value1 < v1.value1;
      if ($343) {
        return v.value1;
      }
      ;
      return v1.value1;
    })(), (function() {
      var $344 = v.value2 < v1.value2;
      if ($344) {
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
      var $361 = v.value0 > v1.value0;
      if ($361) {
        return v.value0;
      }
      ;
      return v1.value0;
    })(), (function() {
      var $362 = v.value1 > v1.value1;
      if ($362) {
        return v.value1;
      }
      ;
      return v1.value1;
    })(), (function() {
      var $363 = v.value2 > v1.value2;
      if ($363) {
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
  var $388 = len === 0;
  if ($388) {
    return new Vec3(0, 0, 0);
  }
  ;
  return new Vec3(v.value0 / len, v.value1 / len, v.value2 / len);
}, "normalize3");
var length2 = /* @__PURE__ */ __name(function(v) {
  return sqrt(v.value0 * v.value0 + v.value1 * v.value1);
}, "length2");
var normalize2 = /* @__PURE__ */ __name(function(v) {
  var len = length2(v);
  var $396 = len === 0;
  if ($396) {
    return new Vec2(0, 0);
  }
  ;
  return new Vec2(v.value0 / len, v.value1 / len);
}, "normalize2");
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
var dot2 = /* @__PURE__ */ __name(function(v) {
  return function(v1) {
    return v.value0 * v1.value0 + v.value1 * v1.value1;
  };
}, "dot2");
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
var add2 = /* @__PURE__ */ __name(function(v) {
  return function(v1) {
    return new Vec2(v.value0 + v1.value0, v.value1 + v1.value1);
  };
}, "add2");

// demo/ocean/output/Purwgsl.Mat/index.js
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

// demo/ocean/output/Purwgsl.Math/index.js
var sqrt2 = sqrt;
var sin2 = sin;
var pow2 = pow;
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

// demo/ocean/output/Ocean/index.js
var CalmBay = /* @__PURE__ */ (function() {
  function CalmBay2(value0, value1) {
    this.value0 = value0;
    this.value1 = value1;
  }
  __name(CalmBay2, "CalmBay");
  ;
  CalmBay2.create = function(value0) {
    return function(value1) {
      return new CalmBay2(value0, value1);
    };
  };
  return CalmBay2;
})();
var StormSwell = /* @__PURE__ */ (function() {
  function StormSwell2(value0, value1) {
    this.value0 = value0;
    this.value1 = value1;
  }
  __name(StormSwell2, "StormSwell");
  ;
  StormSwell2.create = function(value0) {
    return function(value1) {
      return new StormSwell2(value0, value1);
    };
  };
  return StormSwell2;
})();
var SunsetGlass = /* @__PURE__ */ (function() {
  function SunsetGlass2(value0, value1) {
    this.value0 = value0;
    this.value1 = value1;
  }
  __name(SunsetGlass2, "SunsetGlass");
  ;
  SunsetGlass2.create = function(value0) {
    return function(value1) {
      return new SunsetGlass2(value0, value1);
    };
  };
  return SunsetGlass2;
})();
var ArcticNight = /* @__PURE__ */ (function() {
  function ArcticNight2(value0, value1) {
    this.value0 = value0;
    this.value1 = value1;
  }
  __name(ArcticNight2, "ArcticNight");
  ;
  ArcticNight2.create = function(value0) {
    return function(value1) {
      return new ArcticNight2(value0, value1);
    };
  };
  return ArcticNight2;
})();
var weatherWaveScale = /* @__PURE__ */ __name(function(v) {
  if (v instanceof CalmBay) {
    return {
      steep: v.value0,
      speed: v.value1
    };
  }
  ;
  if (v instanceof StormSwell) {
    return {
      steep: v.value0,
      speed: v.value1
    };
  }
  ;
  if (v instanceof SunsetGlass) {
    return {
      steep: v.value0,
      speed: v.value1
    };
  }
  ;
  if (v instanceof ArcticNight) {
    return {
      steep: v.value0,
      speed: v.value1
    };
  }
  ;
  throw new Error("Failed pattern match at Ocean (line 177, column 20 - line 181, column 49): " + [v.constructor.name]);
}, "weatherWaveScale");
var toneMap = /* @__PURE__ */ __name(function(x) {
  var num = mul3(x)(add3(scale3(2.51)(x))(vec3(0.03)(0.03)(0.03)));
  var den = add3(mul3(x)(add3(scale3(2.43)(x))(vec3(0.59)(0.59)(0.59))))(vec3(0.14)(0.14)(0.14));
  var mapped = clamp3(vec3(num.value0 / den.value0)(num.value1 / den.value1)(num.value2 / den.value2))(vec3(0)(0)(0))(vec3(1)(1)(1));
  return pow3(mapped)(vec3(0.454545)(0.454545)(0.454545));
}, "toneMap");
var sunDirection = /* @__PURE__ */ __name(function(v) {
  if (v instanceof CalmBay) {
    return normalize3(vec3(0.38)(0.42)(-0.82));
  }
  ;
  if (v instanceof StormSwell) {
    return normalize3(vec3(-0.3)(0.26)(-0.92));
  }
  ;
  if (v instanceof SunsetGlass) {
    return normalize3(vec3(0.04)(0.13)(-0.99));
  }
  ;
  if (v instanceof ArcticNight) {
    return normalize3(vec3(-0.18)(0.34)(-0.92));
  }
  ;
  throw new Error("Failed pattern match at Ocean (line 232, column 16 - line 236, column 60): " + [v.constructor.name]);
}, "sunDirection");
var rotNoise = /* @__PURE__ */ __name(function(p) {
  return vec2(0.8 * p.value0 - 0.6 * p.value1)(0.6 * p.value0 + 0.8 * p.value1);
}, "rotNoise");
var microRippleNormal = /* @__PURE__ */ __name(function(worldPos) {
  return function(time) {
    return function(camDist) {
      return function(baseN) {
        var p4 = worldPos.value0 * -3.6 - worldPos.value2 * 5.2 - time * 3.9;
        var p3 = worldPos.value0 * 4.8 - worldPos.value2 * 3.1 + time * 3.3;
        var p2 = worldPos.value0 * -1.9 + worldPos.value2 * 3.4 - time * 2.7;
        var p1 = worldPos.value0 * 2.7 + worldPos.value2 * 1.3 + time * 2.2;
        var fade = clampF(1 - camDist * 0.016)(0.08)(1);
        var px = (cos2(p1) * 0.42 - cos2(p2) * 0.32 + cos2(p3) * 0.18 - cos2(p4) * 0.12) * 0.068 * fade;
        var pz = (cos2(p1) * 0.2 + cos2(p2) * 0.42 - cos2(p3) * 0.14 - cos2(p4) * 0.18) * 0.068 * fade;
        return normalize3(add3(baseN)(vec3(px)(0)(pz)));
      };
    };
  };
}, "microRippleNormal");
var hash2 = /* @__PURE__ */ __name(function(p) {
  var p3z = fract(p.value0 * 0.1031);
  var p3y = fract(p.value1 * 0.1031);
  var p3x = fract(p.value0 * 0.1031);
  var d = p3x * (p3y + 33.33) + p3y * (p3z + 33.33) + p3z * (p3x + 33.33);
  var q1 = p3x + d;
  var q2 = p3y + d;
  var q3 = p3z + d;
  return fract((q1 + q2) * q3);
}, "hash2");
var valueNoise2 = /* @__PURE__ */ __name(function(p) {
  var iy = floor2(p.value1);
  var ix = floor2(p.value0);
  var fy = p.value1 - iy;
  var uy = fy * fy * (3 - 2 * fy);
  var fx = p.value0 - ix;
  var ux = fx * fx * (3 - 2 * fx);
  var d = hash2(vec2(ix + 1)(iy + 1));
  var c = hash2(vec2(ix)(iy + 1));
  var cd = mix(c)(d)(ux);
  var b = hash2(vec2(ix + 1)(iy));
  var a = hash2(vec2(ix)(iy));
  var ab = mix(a)(b)(ux);
  return mix(ab)(cd)(uy);
}, "valueNoise2");
var fbm3 = /* @__PURE__ */ __name(function(p0) {
  var p1 = add2(scale2(2.03)(rotNoise(p0)))(vec2(17.3)(9.1));
  var p2 = add2(scale2(2.07)(rotNoise(p1)))(vec2(-11.4)(23.7));
  var n2 = valueNoise2(p2);
  var n1 = valueNoise2(p1);
  var n0 = valueNoise2(p0);
  return n0 * 0.56 + n1 * 0.29 + n2 * 0.15;
}, "fbm3");
var skyGradient = /* @__PURE__ */ __name(function(weather) {
  return function(time) {
    return function(rd) {
      var sunDir = sunDirection(weather);
      var sunDot = maxF(dot3(rd)(sunDir))(0);
      var upY = maxF(0)(rd.value1);
      var t = clampF(upY)(0)(1);
      var horizon = pow2(1 - t)(4.5);
      var cloudPlane = scale2(1 / (upY + 0.14))(vec2(rd.value0)(rd.value2));
      var cloudUv = add2(scale2(0.24)(cloudPlane))(vec2(time * 0.018)(time * 8e-3));
      var cloudVal = fbm3(cloudUv);
      var cloudFade = smoothstep(0.02)(0.22)(upY);
      if (weather instanceof CalmBay) {
        var sunGlow = scale3(pow2(sunDot)(16) * 0.32 + pow2(sunDot)(380) * 3.8)(vec3(1)(0.94)(0.8));
        var haze = scale3(horizon * 0.22)(vec3(0.52)(0.7)(0.85));
        var cloudMask = smoothstep(0.48)(0.82)(cloudVal) * cloudFade * 0.55;
        var base = mix3(vec3(0.26)(0.46)(0.68))(vec3(0.025)(0.11)(0.34))(pow2(t)(0.55));
        var withClouds = mix3(add3(base)(haze))(vec3(0.92)(0.95)(1))(cloudMask);
        return add3(withClouds)(sunGlow);
      }
      ;
      if (weather instanceof StormSwell) {
        var stormClouds = smoothstep(0.34)(0.78)(fbm3(scale2(1.45)(cloudUv))) * cloudFade;
        var cloudCol = mix3(vec3(0.035)(0.05)(0.072))(vec3(0.18)(0.23)(0.28))(pow2(sunDot)(4) * 0.65 + 0.25);
        var breakGlow = scale3(pow2(sunDot)(12) * 0.26 + horizon * 0.08)(vec3(0.42)(0.52)(0.62));
        var base = mix3(vec3(0.09)(0.13)(0.18))(vec3(0.015)(0.028)(0.052))(pow2(t)(0.58));
        var withClouds = mix3(base)(cloudCol)(stormClouds * 0.78);
        return add3(withClouds)(breakGlow);
      }
      ;
      if (weather instanceof SunsetGlass) {
        var sun = scale3(pow2(sunDot)(20) * 0.75 + pow2(sunDot)(480) * 6.5)(vec3(1)(0.78)(0.38));
        var cloudTint = mix3(vec3(0.16)(0.06)(0.14))(vec3(1.35)(0.46)(0.14))(pow2(sunDot)(3) * 0.8 + 0.2);
        var cloudMask = smoothstep(0.44)(0.78)(cloudVal) * cloudFade * 0.65;
        var base = mix3(vec3(0.92)(0.24)(0.06))(vec3(0.025)(0.032)(0.135))(pow2(t)(0.45));
        var band = scale3(pow2(1 - t)(7) * 0.72)(vec3(1.25)(0.52)(0.14));
        var withClouds = mix3(add3(base)(band))(cloudTint)(cloudMask);
        return add3(withClouds)(sun);
      }
      ;
      if (weather instanceof ArcticNight) {
        var starGridY = upY * 52;
        var starIy = floor2(starGridY);
        var starFy = starGridY - starIy - 0.5;
        var skyX = rd.value0 / (upY + 0.25);
        var starGridX = skyX * 52;
        var starIx = floor2(starGridX);
        var starFx = starGridX - starIx - 0.5;
        var starRad = sqrt2(starFx * starFx + starFy * starFy);
        var starSpark = smoothstep(0.988)(1)(hash2(vec2(starIx)(starIy))) * (1 - smoothstep(0.04)(0.22)(starRad)) * smoothstep(0.1)(0.32)(upY) * 0.9;
        var stars = scale3(starSpark)(vec3(0.85)(0.92)(1));
        var wave1 = 0.24 + 0.08 * sin2(skyX * 1.3 + time * 0.22) + 0.05 * cos2(skyX * 2.7 - time * 0.16);
        var wave2 = 0.34 + 0.06 * cos2(skyX * 1.9 - time * 0.18 + 1.4);
        var moon = scale3(pow2(sunDot)(32) * 0.22 + pow2(sunDot)(640) * 4.2)(vec3(0.84)(0.94)(1));
        var dist2 = abs2(upY - wave2);
        var dist1 = abs2(upY - wave1);
        var curtain2 = exp2(-(dist2 * 14)) * smoothstep(0.28)(0.8)(fbm3(vec2(skyX * 5.2 - time * 0.1)(upY * 3 + time * 0.06)));
        var curtain1 = exp2(-(dist1 * 11)) * smoothstep(0.22)(0.78)(fbm3(vec2(skyX * 3.8 + time * 0.12)(upY * 2.4 - time * 0.08)));
        var base = mix3(vec3(0.015)(0.042)(0.088))(vec3(2e-3)(5e-3)(0.018))(pow2(t)(0.55));
        var aurFade = smoothstep(0.03)(0.16)(upY) * (1 - smoothstep(0.45)(0.85)(upY));
        var aurCol2 = scale3(curtain2 * aurFade * 0.75)(vec3(0.14)(0.48)(1));
        var aurCol1 = scale3(curtain1 * aurFade * 0.95)(vec3(0.04)(0.95)(0.58));
        return add3(add3(add3(base)(add3(aurCol1)(aurCol2)))(stars))(moon);
      }
      ;
      throw new Error("Failed pattern match at Ocean (line 256, column 5 - line 309, column 68): " + [weather.constructor.name]);
    };
  };
}, "skyGradient");
var shadeOcean = /* @__PURE__ */ __name(function(params) {
  return function(v) {
    var toCam = sub3(params.cameraPos)(v.worldPos);
    var viewDir = normalize3(toCam);
    var sunDir = sunDirection(params.weather);
    var palette = (function() {
      if (params.weather instanceof CalmBay) {
        return {
          deep: vec3(4e-3)(0.035)(0.095),
          shallow: vec3(0.012)(0.165)(0.245),
          sss: vec3(0.035)(0.56)(0.52),
          sunCol: vec3(1)(0.94)(0.8),
          foamCol: vec3(0.86)(0.94)(0.98),
          specBoost: 3.4,
          foamBias: 0.02
        };
      }
      ;
      if (params.weather instanceof StormSwell) {
        return {
          deep: vec3(6e-3)(0.018)(0.03),
          shallow: vec3(0.022)(0.068)(0.082),
          sss: vec3(0.04)(0.26)(0.27),
          sunCol: vec3(0.62)(0.74)(0.84),
          foamCol: vec3(0.72)(0.8)(0.86),
          specBoost: 1.8,
          foamBias: 0.14
        };
      }
      ;
      if (params.weather instanceof SunsetGlass) {
        return {
          deep: vec3(8e-3)(0.012)(0.045),
          shallow: vec3(0.045)(0.048)(0.105),
          sss: vec3(0.82)(0.26)(0.08),
          sunCol: vec3(1)(0.66)(0.26),
          foamCol: vec3(0.98)(0.76)(0.58),
          specBoost: 5.2,
          foamBias: -0.04
        };
      }
      ;
      if (params.weather instanceof ArcticNight) {
        return {
          deep: vec3(3e-3)(0.01)(0.032),
          shallow: vec3(8e-3)(0.052)(0.112),
          sss: vec3(0.04)(0.68)(0.76),
          sunCol: vec3(0.76)(0.9)(1),
          foamCol: vec3(0.28)(0.86)(0.88),
          specBoost: 3.6,
          foamBias: 0.04
        };
      }
      ;
      throw new Error("Failed pattern match at Ocean (line 372, column 15 - line 408, column 10): " + [params.weather.constructor.name]);
    })();
    var incDir = scale3(-1)(viewDir);
    var horizonSky = skyGradient(params.weather)(params.time)(normalize3(vec3(incDir.value0)(0)(incDir.value2)));
    var halfVec = normalize3(add3(sunDir)(viewDir));
    var foamUv = vec2(v.worldPos.value0 * 0.55 + params.time * 0.16)(v.worldPos.value2 * 0.55 - params.time * 0.12);
    var fLarge = fbm3(foamUv);
    var fFine = fbm3(add2(scale2(3.1)(foamUv))(vec2(fLarge * 1.8)(-(fLarge * 1.4))));
    var foamSignal = v.foam + palette.foamBias + (fFine - 0.52) * 0.42 + (fLarge - 0.5) * 0.22;
    var foamMask = smoothstep(0.46)(0.84)(foamSignal) * smoothstep(0.28)(0.72)(fFine);
    var crestHeight = clampF(v.worldPos.value1 * 0.45 + 0.28)(0)(1);
    var camDist = length3(toCam);
    var fogDist = maxF(0)(camDist - 18);
    var fogFactor = clampF(1 - exp2(-(fogDist * fogDist * 14e-4)))(0)(1);
    var n = microRippleNormal(v.worldPos)(params.time)(camDist)(normalize3(v.normal));
    var ndoth = maxF(dot3(n)(halfVec))(0);
    var specBroad = pow2(ndoth)(56) * 0.42;
    var specSharp = pow2(ndoth)(420) * palette.specBoost;
    var specular = scale3(specBroad + specSharp)(palette.sunCol);
    var ndotl = maxF(dot3(n)(sunDir))(0);
    var waterBase = mix3(palette.deep)(palette.shallow)(clampF(ndotl * 0.55 + crestHeight * 0.45)(0)(1));
    var ndotv = maxF(dot3(n)(viewDir))(0);
    var fresnel = 0.03 + 0.97 * pow2(1 - ndotv)(5);
    var reflDir = reflect3(incDir)(n);
    var safeRefl = normalize3(vec3(reflDir.value0)(maxF(0.02)(reflDir.value1))(reflDir.value2));
    var skyRefl = skyGradient(params.weather)(params.time)(safeRefl);
    var backLight = pow2(maxF(dot3(viewDir)(scale3(-1)(add3(sunDir)(scale3(0.42)(n)))))(0))(3.2);
    var sssAmt = (backLight * 0.85 + ndotl * 0.22) * crestHeight;
    var sssLight = scale3(sssAmt * 0.68)(palette.sss);
    var waterLit = add3(mix3(add3(waterBase)(sssLight))(skyRefl)(fresnel))(specular);
    var withFoam = mix3(waterLit)(palette.foamCol)(foamMask * 0.82);
    var fogged = mix3(withFoam)(horizonSky)(fogFactor);
    var finalCol = toneMap(fogged);
    return vec4(finalCol.value0)(finalCol.value1)(finalCol.value2)(1);
  };
}, "shadeOcean");
var shadeSky = /* @__PURE__ */ __name(function(params) {
  return function(uv) {
    var ndcY = 1 - uv.value1 * 2;
    var ndcX = uv.value0 * 2 - 1;
    var farH = mulMat4Vec4(params.invViewProj)(vec4(ndcX)(ndcY)(1)(1));
    var invW = 1 / farH.value3;
    var worldFar = vec3(farH.value0 * invW)(farH.value1 * invW)(farH.value2 * invW);
    var rd = normalize3(sub3(worldFar)(params.cameraPos));
    var skyDir = normalize3(vec3(rd.value0)(maxF(0)(rd.value1))(rd.value2));
    var col = toneMap(skyGradient(params.weather)(params.time)(skyDir));
    return vec4(col.value0)(col.value1)(col.value2)(1);
  };
}, "shadeSky");
var addGerstnerWave = /* @__PURE__ */ __name(function(rawDir) {
  return function(steepness) {
    return function(wavelength) {
      return function(speed) {
        return function(time) {
          return function(p) {
            return function(acc) {
              var k = 6.2831853 / wavelength;
              var d = normalize2(rawDir);
              var c = sqrt2(9.8 / k) * speed;
              var f = k * (dot2(d)(p) - c * time);
              var cf = cos2(f);
              var sf = sin2(f);
              var crest = maxF(0)(sf - 0.55) * steepness * 2.1;
              var tDelta = vec3(-(d.value0 * d.value0 * steepness * sf))(d.value0 * steepness * cf)(-(d.value0 * d.value1 * steepness * sf));
              var bDelta = vec3(-(d.value0 * d.value1 * steepness * sf))(d.value1 * steepness * cf)(-(d.value1 * d.value1 * steepness * sf));
              var a = steepness / k;
              var disp = add3(acc.disp)(vec3(d.value0 * a * cf)(a * sf)(d.value1 * a * cf));
              return {
                disp,
                tangent: add3(acc.tangent)(tDelta),
                binormal: add3(acc.binormal)(bDelta),
                foam: acc.foam + crest
              };
            };
          };
        };
      };
    };
  };
}, "addGerstnerWave");
var evalOceanSurface = /* @__PURE__ */ __name(function(params) {
  return function(p) {
    var ws = weatherWaveScale(params.weather);
    var s = ws.steep * params.waveScale;
    var acc0 = {
      disp: vec3(p.value0)(0)(p.value1),
      tangent: vec3(1)(0)(0),
      binormal: vec3(0)(0)(1),
      foam: 0
    };
    var acc1 = addGerstnerWave(vec2(1)(0.34))(0.24 * s)(17.5)(1 * ws.speed)(params.time)(p)(acc0);
    var acc2 = addGerstnerWave(vec2(0.72)(-0.68))(0.2 * s)(11.2)(1.08 * ws.speed)(params.time)(p)(acc1);
    var acc3 = addGerstnerWave(vec2(-0.44)(0.9))(0.16 * s)(6.6)(1.16 * ws.speed)(params.time)(p)(acc2);
    var acc4 = addGerstnerWave(vec2(0.28)(0.96))(0.12 * s)(3.9)(1.26 * ws.speed)(params.time)(p)(acc3);
    var acc5 = addGerstnerWave(vec2(-0.88)(-0.48))(0.1 * s)(2.3)(1.35 * ws.speed)(params.time)(p)(acc4);
    var acc6 = addGerstnerWave(vec2(0.94)(-0.28))(0.08 * s)(1.45)(1.42 * ws.speed)(params.time)(p)(acc5);
    var n = normalize3(cross3(acc6.binormal)(acc6.tangent));
    var foam = clampF(acc6.foam + maxF(0)(acc6.disp.value1 * 0.26 - 0.24))(0)(1);
    return {
      worldPos: acc6.disp,
      normal: n,
      foam
    };
  };
}, "evalOceanSurface");
var displaceVertex = /* @__PURE__ */ __name(function(params) {
  return function(v) {
    var worldXZ = vec2(v.gridPos.value0 * params.gridExtent)(v.gridPos.value1 * params.gridExtent);
    var surf = evalOceanSurface(params)(worldXZ);
    var clipPos = mulMat4Vec4(params.viewProj)(vec4(surf.worldPos.value0)(surf.worldPos.value1)(surf.worldPos.value2)(1));
    return {
      clipPos,
      worldPos: surf.worldPos,
      normal: surf.normal,
      foam: surf.foam
    };
  };
}, "displaceVertex");
export {
  ArcticNight,
  CalmBay,
  Mat3,
  Mat4,
  StormSwell,
  SunsetGlass,
  Vec2,
  Vec3,
  Vec4,
  displaceVertex,
  evalOceanSurface,
  mat3,
  mat4,
  shadeOcean,
  shadeSky,
  vec2,
  vec3,
  vec4
};
