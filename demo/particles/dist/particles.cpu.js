var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// demo/particles/output/Data.Bounded/foreign.js
var topChar = String.fromCharCode(65535);
var bottomChar = String.fromCharCode(0);
var topNumber = Number.POSITIVE_INFINITY;
var bottomNumber = Number.NEGATIVE_INFINITY;

// demo/particles/output/Data.Number/foreign.js
var abs = Math.abs;
var cos = Math.cos;
var sin = Math.sin;
var sqrt = Math.sqrt;

// demo/particles/output/Purwgsl.Math/index.js
var sqrt2 = sqrt;
var sin2 = sin;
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
var cos2 = cos;
var clampF = /* @__PURE__ */ __name(function(x) {
  return function(lo) {
    return function(hi) {
      return maxF(lo)(minF(hi)(x));
    };
  };
}, "clampF");
var abs2 = abs;

// demo/particles/output/Purwgsl.Vec/index.js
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
var vec2 = /* @__PURE__ */ (function() {
  return Vec2.create;
})();
var sub2 = /* @__PURE__ */ __name(function(v) {
  return function(v1) {
    return new Vec2(v.value0 - v1.value0, v.value1 - v1.value1);
  };
}, "sub2");
var scale2 = /* @__PURE__ */ __name(function(s) {
  return function(v) {
    return new Vec2(v.value0 * s, v.value1 * s);
  };
}, "scale2");
var length2 = /* @__PURE__ */ __name(function(v) {
  return sqrt(v.value0 * v.value0 + v.value1 * v.value1);
}, "length2");
var add2 = /* @__PURE__ */ __name(function(v) {
  return function(v1) {
    return new Vec2(v.value0 + v1.value0, v.value1 + v1.value1);
  };
}, "add2");

// demo/particles/output/Particles/index.js
var Vortex = /* @__PURE__ */ (function() {
  function Vortex2(value0, value1, value2) {
    this.value0 = value0;
    this.value1 = value1;
    this.value2 = value2;
  }
  __name(Vortex2, "Vortex");
  ;
  Vortex2.create = function(value0) {
    return function(value1) {
      return function(value2) {
        return new Vortex2(value0, value1, value2);
      };
    };
  };
  return Vortex2;
})();
var Repulsor = /* @__PURE__ */ (function() {
  function Repulsor2(value0, value1, value2) {
    this.value0 = value0;
    this.value1 = value1;
    this.value2 = value2;
  }
  __name(Repulsor2, "Repulsor");
  ;
  Repulsor2.create = function(value0) {
    return function(value1) {
      return function(value2) {
        return new Repulsor2(value0, value1, value2);
      };
    };
  };
  return Repulsor2;
})();
var Attractor = /* @__PURE__ */ (function() {
  function Attractor2(value0, value1, value2) {
    this.value0 = value0;
    this.value1 = value1;
    this.value2 = value2;
  }
  __name(Attractor2, "Attractor");
  ;
  Attractor2.create = function(value0) {
    return function(value1) {
      return function(value2) {
        return new Attractor2(value0, value1, value2);
      };
    };
  };
  return Attractor2;
})();
var Gravity = /* @__PURE__ */ (function() {
  function Gravity2(value0, value1) {
    this.value0 = value0;
    this.value1 = value1;
  }
  __name(Gravity2, "Gravity");
  ;
  Gravity2.create = function(value0) {
    return function(value1) {
      return new Gravity2(value0, value1);
    };
  };
  return Gravity2;
})();
var dotSelf = /* @__PURE__ */ __name(function(v) {
  return v.value0 * v.value0 + v.value1 * v.value1;
}, "dotSelf");
var clampSpeed = /* @__PURE__ */ __name(function(maxSpeed) {
  return function(v) {
    var speed = length2(v);
    var $5 = speed > maxSpeed;
    if ($5) {
      return scale2(maxSpeed / speed)(v);
    }
    ;
    return v;
  };
}, "clampSpeed");
var bounceAxis = /* @__PURE__ */ __name(function(limit) {
  return function(p) {
    return function(v) {
      var $6 = p > limit;
      if ($6) {
        return {
          p: limit,
          v: -abs2(v) * 0.82
        };
      }
      ;
      var $7 = p < -limit;
      if ($7) {
        return {
          p: -limit,
          v: abs2(v) * 0.82
        };
      }
      ;
      return {
        p,
        v
      };
    };
  };
}, "bounceAxis");
var applyForce = /* @__PURE__ */ __name(function(force) {
  return function(pos) {
    if (force instanceof Vortex) {
      var delta = sub2(force.value0)(pos);
      var distSq = dotSelf(delta) + 0.015;
      var falloff = 1 / (1 + distSq * 1.8);
      var invDist = 1 / sqrt2(distSq);
      var tangent = vec2(-delta.value1 * invDist)(delta.value0 * invDist);
      var radial = scale2(invDist * force.value2)(delta);
      return add2(scale2(force.value1 * falloff)(tangent))(scale2(falloff)(radial));
    }
    ;
    if (force instanceof Repulsor) {
      var delta = sub2(pos)(force.value0);
      var dist = length2(delta) + 1e-3;
      var factor = maxF(0)(1 - dist / force.value2);
      var push = force.value1 * factor * factor / dist;
      return scale2(push)(delta);
    }
    ;
    if (force instanceof Attractor) {
      var delta = sub2(force.value0)(pos);
      var distSq = dotSelf(delta) + force.value2;
      var invDist3 = 1 / (distSq * sqrt2(distSq));
      return scale2(force.value1 * invDist3)(delta);
    }
    ;
    if (force instanceof Gravity) {
      return vec2(force.value0)(force.value1);
    }
    ;
    throw new Error("Failed pattern match at Particles (line 42, column 24 - line 74, column 15): " + [force.constructor.name]);
  };
}, "applyForce");
var stepParticle = /* @__PURE__ */ __name(function(params) {
  return function(p) {
    var turbulence = vec2(sin2(p.pos.value1 * 4 + params.time * 1.1 + p.seed) * 0.12)(cos2(p.pos.value0 * 4 - params.time * 0.9 + p.seed) * 0.12);
    var acc = applyForce(params.force)(p.pos);
    var totalAcc = add2(acc)(turbulence);
    var vel0 = scale2(params.damping)(add2(p.vel)(scale2(params.dt)(totalAcc)));
    var vel1 = clampSpeed(2.8)(vel0);
    var pos0 = add2(p.pos)(scale2(params.dt)(vel1));
    var rx = bounceAxis(params.bounds.value0)(pos0.value0)(vel1.value0);
    var ry = bounceAxis(params.bounds.value1)(pos0.value1)(vel1.value1);
    var finalPos = vec2(rx.p)(ry.p);
    var finalVel = vec2(rx.v)(ry.v);
    var speed = length2(finalVel);
    var newLife = clampF(speed * 0.55)(0.05)(1);
    return {
      seed: p.seed,
      pos: finalPos,
      vel: finalVel,
      life: newLife
    };
  };
}, "stepParticle");
export {
  Attractor,
  Gravity,
  Repulsor,
  Vec2,
  Vortex,
  applyForce,
  bounceAxis,
  stepParticle,
  vec2
};
