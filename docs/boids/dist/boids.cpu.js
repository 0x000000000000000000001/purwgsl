var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// demo/boids/output/Data.Int/foreign.js
var toNumber = /* @__PURE__ */ __name(function(n) {
  return n;
}, "toNumber");

// demo/boids/output/Data.Bounded/foreign.js
var topChar = String.fromCharCode(65535);
var bottomChar = String.fromCharCode(0);
var topNumber = Number.POSITIVE_INFINITY;
var bottomNumber = Number.NEGATIVE_INFINITY;

// demo/boids/output/Data.Number/foreign.js
var sqrt = Math.sqrt;

// demo/boids/output/Purwgsl.Buffer/foreign.js
var length = /* @__PURE__ */ __name((arr) => arr.length, "length");
var index = /* @__PURE__ */ __name((arr) => (i) => arr[i], "index");

// demo/boids/output/Purwgsl.Math/index.js
var sqrt2 = sqrt;
var mix = /* @__PURE__ */ __name(function(a) {
  return function(b) {
    return function(t) {
      return a + (b - a) * t;
    };
  };
}, "mix");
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

// demo/boids/output/Purwgsl.Vec/index.js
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
var normalize2 = /* @__PURE__ */ __name(function(v) {
  var len = length2(v);
  var $510 = len === 0;
  if ($510) {
    return new Vec2(0, 0);
  }
  ;
  return new Vec2(v.value0 / len, v.value1 / len);
}, "normalize2");
var dot2 = /* @__PURE__ */ __name(function(v) {
  return function(v1) {
    return v.value0 * v1.value0 + v.value1 * v1.value1;
  };
}, "dot2");
var add2 = /* @__PURE__ */ __name(function(v) {
  return function(v1) {
    return new Vec2(v.value0 + v1.value0, v.value1 + v1.value1);
  };
}, "add2");

// demo/boids/output/Boids/index.js
var Predator = /* @__PURE__ */ (function() {
  function Predator2(value0, value1, value2) {
    this.value0 = value0;
    this.value1 = value1;
    this.value2 = value2;
  }
  __name(Predator2, "Predator");
  ;
  Predator2.create = function(value0) {
    return function(value1) {
      return function(value2) {
        return new Predator2(value0, value1, value2);
      };
    };
  };
  return Predator2;
})();
var Beacon = /* @__PURE__ */ (function() {
  function Beacon2(value0, value1, value2) {
    this.value0 = value0;
    this.value1 = value1;
    this.value2 = value2;
  }
  __name(Beacon2, "Beacon");
  ;
  Beacon2.create = function(value0) {
    return function(value1) {
      return function(value2) {
        return new Beacon2(value0, value1, value2);
      };
    };
  };
  return Beacon2;
})();
var VortexCue = /* @__PURE__ */ (function() {
  function VortexCue2(value0, value1, value2) {
    this.value0 = value0;
    this.value1 = value1;
    this.value2 = value2;
  }
  __name(VortexCue2, "VortexCue");
  ;
  VortexCue2.create = function(value0) {
    return function(value1) {
      return function(value2) {
        return new VortexCue2(value0, value1, value2);
      };
    };
  };
  return VortexCue2;
})();
var FreeFlock = /* @__PURE__ */ (function() {
  function FreeFlock2() {
  }
  __name(FreeFlock2, "FreeFlock");
  ;
  FreeFlock2.value = new FreeFlock2();
  return FreeFlock2;
})();
var softBounds = /* @__PURE__ */ __name(function(v) {
  return function(v1) {
    var fy = (function() {
      var $4 = v1.value1 > v.value1 - 0.22;
      if ($4) {
        return -3.8 * ((v1.value1 - (v.value1 - 0.22)) / 0.22);
      }
      ;
      var $5 = v1.value1 < -v.value1 + 0.22;
      if ($5) {
        return 3.8 * ((-v.value1 + 0.22 - v1.value1) / 0.22);
      }
      ;
      return 0;
    })();
    var fx = (function() {
      var $6 = v1.value0 > v.value0 - 0.22;
      if ($6) {
        return -3.8 * ((v1.value0 - (v.value0 - 0.22)) / 0.22);
      }
      ;
      var $7 = v1.value0 < -v.value0 + 0.22;
      if ($7) {
        return 3.8 * ((-v.value0 + 0.22 - v1.value0) / 0.22);
      }
      ;
      return 0;
    })();
    return vec2(fx)(fy);
  };
}, "softBounds");
var clampVelocity = /* @__PURE__ */ __name(function(minSp) {
  return function(maxSp) {
    return function(v) {
      var speed = length2(v);
      var $12 = speed > maxSp;
      if ($12) {
        return scale2(maxSp / speed)(v);
      }
      ;
      var $13 = speed < minSp;
      if ($13) {
        var $14 = speed < 1e-4;
        if ($14) {
          return vec2(minSp)(0);
        }
        ;
        return scale2(minSp / speed)(v);
      }
      ;
      return v;
    };
  };
}, "clampVelocity");
var applyCue = /* @__PURE__ */ __name(function(cue) {
  return function(pos) {
    if (cue instanceof Predator) {
      var delta = sub2(pos)(cue.value0);
      var dist = length2(delta) + 2e-3;
      var $16 = dist < cue.value1;
      if ($16) {
        var factor = 1 - dist / cue.value1;
        return scale2(cue.value2 * factor * factor / dist)(delta);
      }
      ;
      return vec2(0)(0);
    }
    ;
    if (cue instanceof Beacon) {
      var delta = sub2(cue.value0)(pos);
      var dist = length2(delta) + 0.01;
      var $20 = dist < cue.value1;
      if ($20) {
        var pull = scale2(cue.value2 * 0.65 / dist)(delta);
        var tang = vec2(-delta.value1 / dist)(delta.value0 / dist);
        var orbit = scale2(cue.value2 * 0.55)(tang);
        return add2(pull)(orbit);
      }
      ;
      return vec2(0)(0);
    }
    ;
    if (cue instanceof VortexCue) {
      var delta = sub2(cue.value0)(pos);
      var distSq = dot2(delta)(delta) + 0.03;
      var falloff = 1 / (1 + distSq * 1.4);
      var invDist = 1 / sqrt2(distSq);
      var tangent = vec2(-delta.value1 * invDist)(delta.value0 * invDist);
      var radial = scale2(invDist * cue.value2)(delta);
      return add2(scale2(cue.value1 * falloff)(tangent))(scale2(falloff)(radial));
    }
    ;
    if (cue instanceof FreeFlock) {
      return vec2(0)(0);
    }
    ;
    throw new Error("Failed pattern match at Boids (line 97, column 20 - line 140, column 17): " + [cue.constructor.name]);
  };
}, "applyCue");
var accumulateFlock = /* @__PURE__ */ __name(function(params) {
  return function(boids) {
    return function(selfIdx) {
      return function(self) {
        var viewR2 = params.viewRadius * params.viewRadius;
        var sepR2 = params.sepRadius * params.sepRadius;
        var n = length(boids);
        var go = /* @__PURE__ */ __name(function($copy_j) {
          return function($copy_sep) {
            return function($copy_align) {
              return function($copy_coh) {
                return function($copy_sameCount) {
                  return function($copy_nearCount) {
                    var $tco_var_j = $copy_j;
                    var $tco_var_sep = $copy_sep;
                    var $tco_var_align = $copy_align;
                    var $tco_var_coh = $copy_coh;
                    var $tco_var_sameCount = $copy_sameCount;
                    var $tco_done = false;
                    var $tco_result;
                    function $tco_loop(j, sep, align, coh, sameCount, nearCount) {
                      var $39 = j >= n;
                      if ($39) {
                        $tco_done = true;
                        return {
                          sep,
                          align,
                          coh,
                          sameCount,
                          nearCount
                        };
                      }
                      ;
                      var $40 = j === selfIdx;
                      if ($40) {
                        $tco_var_j = j + 1 | 0;
                        $tco_var_sep = sep;
                        $tco_var_align = align;
                        $tco_var_coh = coh;
                        $tco_var_sameCount = sameCount;
                        $copy_nearCount = nearCount;
                        return;
                      }
                      ;
                      var other = index(boids)(j);
                      var diff = sub2(self.pos)(other.pos);
                      var d2 = dot2(diff)(diff);
                      var $41 = d2 < viewR2 && d2 > 1e-6;
                      if ($41) {
                        var same = other.species === self.species;
                        var sameCount$prime = (function() {
                          if (same) {
                            return sameCount + 1 | 0;
                          }
                          ;
                          return sameCount;
                        })();
                        var sep$prime = (function() {
                          var $43 = d2 < sepR2;
                          if ($43) {
                            var invD = 1 / (sqrt2(d2) + 5e-3);
                            return add2(sep)(scale2(invD * invD * params.sepRadius)(diff));
                          }
                          ;
                          var $44 = !same && d2 < sepR2 * 2.2;
                          if ($44) {
                            var invD = 1 / (sqrt2(d2) + 0.01);
                            return add2(sep)(scale2(invD * 0.45)(diff));
                          }
                          ;
                          return sep;
                        })();
                        var coh$prime = (function() {
                          if (same) {
                            return add2(coh)(other.pos);
                          }
                          ;
                          return coh;
                        })();
                        var align$prime = (function() {
                          if (same) {
                            return add2(align)(other.vel);
                          }
                          ;
                          return align;
                        })();
                        $tco_var_j = j + 1 | 0;
                        $tco_var_sep = sep$prime;
                        $tco_var_align = align$prime;
                        $tco_var_coh = coh$prime;
                        $tco_var_sameCount = sameCount$prime;
                        $copy_nearCount = nearCount + 1 | 0;
                        return;
                      }
                      ;
                      $tco_var_j = j + 1 | 0;
                      $tco_var_sep = sep;
                      $tco_var_align = align;
                      $tco_var_coh = coh;
                      $tco_var_sameCount = sameCount;
                      $copy_nearCount = nearCount;
                      return;
                    }
                    __name($tco_loop, "$tco_loop");
                    ;
                    while (!$tco_done) {
                      $tco_result = $tco_loop($tco_var_j, $tco_var_sep, $tco_var_align, $tco_var_coh, $tco_var_sameCount, $copy_nearCount);
                    }
                    ;
                    return $tco_result;
                  };
                };
              };
            };
          };
        }, "go");
        return go(0)(vec2(0)(0))(vec2(0)(0))(vec2(0)(0))(0)(0);
      };
    };
  };
}, "accumulateFlock");
var stepBoid = /* @__PURE__ */ __name(function(params) {
  return function(boids) {
    return function(idx) {
      var self = index(boids)(idx);
      var wallForce = softBounds(params.bounds)(self.pos);
      var cueForce = applyCue(params.cue)(self.pos);
      var acc = accumulateFlock(params)(boids)(idx)(self);
      var alignAndCoh = (function() {
        var $53 = acc.sameCount > 0;
        if ($53) {
          var invN = 1 / toNumber(acc.sameCount);
          var avgVel = scale2(invN)(acc.align);
          var avgPos = scale2(invN)(acc.coh);
          var cohDir = sub2(avgPos)(self.pos);
          var cohSteer = scale2(params.cohWeight)(cohDir);
          var alignSteer = scale2(params.alignWeight)(sub2(scale2(params.maxSpeed)(normalize2(avgVel)))(self.vel));
          return add2(alignSteer)(cohSteer);
        }
        ;
        return vec2(0)(0);
      })();
      var density = clampF(toNumber(acc.nearCount) / 22)(0)(1);
      var sepForce = scale2(params.sepWeight)(acc.sep);
      var totalForce = add2(add2(sepForce)(alignAndCoh))(add2(cueForce)(wallForce));
      var vel1 = clampVelocity(params.minSpeed)(params.maxSpeed)(add2(self.vel)(scale2(params.dt)(totalForce)));
      var posRaw = add2(self.pos)(scale2(params.dt)(vel1));
      var px = clampF(posRaw.value0)(-params.bounds.value0)(params.bounds.value0);
      var py = clampF(posRaw.value1)(-params.bounds.value1)(params.bounds.value1);
      var speedNorm = clampF((length2(vel1) - params.minSpeed) / maxF(0.05)(params.maxSpeed - params.minSpeed))(0)(1);
      var targetEnergy = clampF(density * 0.65 + speedNorm * 0.45)(0.12)(1);
      var newEnergy = mix(self.energy)(targetEnergy)(0.14);
      return {
        pos: vec2(px)(py),
        vel: vel1,
        species: self.species,
        energy: newEnergy
      };
    };
  };
}, "stepBoid");
export {
  Beacon,
  FreeFlock,
  Predator,
  Vec2,
  VortexCue,
  accumulateFlock,
  applyCue,
  stepBoid,
  vec2
};
