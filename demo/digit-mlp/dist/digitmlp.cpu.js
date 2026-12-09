var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// demo/digit-mlp/output/Data.EuclideanRing/foreign.js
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

// demo/digit-mlp/output/Data.Ring/foreign.js
var intSub = /* @__PURE__ */ __name(function(x) {
  return function(y) {
    return x - y | 0;
  };
}, "intSub");

// demo/digit-mlp/output/Data.Semiring/foreign.js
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

// demo/digit-mlp/output/Data.Semiring/index.js
var semiringInt = {
  add: intAdd,
  zero: 0,
  mul: intMul,
  one: 1
};

// demo/digit-mlp/output/Data.Ring/index.js
var ringInt = {
  sub: intSub,
  Semiring0: /* @__PURE__ */ __name(function() {
    return semiringInt;
  }, "Semiring0")
};

// demo/digit-mlp/output/Data.CommutativeRing/index.js
var commutativeRingInt = {
  Ring0: /* @__PURE__ */ __name(function() {
    return ringInt;
  }, "Ring0")
};

// demo/digit-mlp/output/Data.EuclideanRing/index.js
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

// demo/digit-mlp/output/Purwgsl.Buffer/foreign.js
var index = /* @__PURE__ */ __name((arr) => (i) => arr[i], "index");

// demo/digit-mlp/output/Data.Bounded/foreign.js
var topChar = String.fromCharCode(65535);
var bottomChar = String.fromCharCode(0);
var topNumber = Number.POSITIVE_INFINITY;
var bottomNumber = Number.NEGATIVE_INFINITY;

// demo/digit-mlp/output/Data.Number/foreign.js
var exp = Math.exp;
var log = Math.log;

// demo/digit-mlp/output/Purwgsl.Math/index.js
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
var log2 = log;
var exp2 = exp;

// demo/digit-mlp/output/Purwgsl.Override/index.js
var overrideNumber = /* @__PURE__ */ __name(function(v) {
  return function(def) {
    return def;
  };
}, "overrideNumber");
var overrideInt = /* @__PURE__ */ __name(function(v) {
  return function(def) {
    return def;
  };
}, "overrideInt");

// demo/digit-mlp/output/Purwgsl.UInt/foreign.js
var fromInt = /* @__PURE__ */ __name((x) => x >>> 0, "fromInt");
var toInt = /* @__PURE__ */ __name((u) => u | 0, "toInt");
function readV4(v) {
  return [v.value0, v.value1, v.value2, v.value3];
}
__name(readV4, "readV4");
var pack4x8snorm = /* @__PURE__ */ __name((v) => {
  const [x, y, z, w] = readV4(v);
  const enc = /* @__PURE__ */ __name((c) => {
    const cl = Math.max(-1, Math.min(1, c));
    return (Math.round(cl * 127) | 0) & 255;
  }, "enc");
  return (enc(x) | enc(y) << 8 | enc(z) << 16 | enc(w) << 24) >>> 0;
}, "pack4x8snorm");
var unpack4x8snormImpl = /* @__PURE__ */ __name((mkVec4) => (u) => {
  const v = u >>> 0;
  const dec = /* @__PURE__ */ __name((shift) => {
    const s = (v >>> shift & 255) << 24 >> 24;
    return Math.fround(Math.max(s / 127, -1));
  }, "dec");
  return mkVec4(dec(0))(dec(8))(dec(16))(dec(24));
}, "unpack4x8snormImpl");
var pack4x8unorm = /* @__PURE__ */ __name((v) => {
  const [x, y, z, w] = readV4(v);
  const enc = /* @__PURE__ */ __name((c) => {
    const cl = Math.max(0, Math.min(1, c));
    return (Math.round(cl * 255) | 0) & 255;
  }, "enc");
  return (enc(x) | enc(y) << 8 | enc(z) << 16 | enc(w) << 24) >>> 0;
}, "pack4x8unorm");
var unpack4x8unormImpl = /* @__PURE__ */ __name((mkVec4) => (u) => {
  const v = u >>> 0;
  const dec = /* @__PURE__ */ __name((shift) => Math.fround((v >>> shift & 255) / 255), "dec");
  return mkVec4(dec(0))(dec(8))(dec(16))(dec(24));
}, "unpack4x8unormImpl");

// demo/digit-mlp/output/Purwgsl.Vec/index.js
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
var Vec3i = /* @__PURE__ */ (function() {
  function Vec3i2(value0, value1, value2) {
    this.value0 = value0;
    this.value1 = value1;
    this.value2 = value2;
  }
  __name(Vec3i2, "Vec3i");
  ;
  Vec3i2.create = function(value0) {
    return function(value1) {
      return function(value2) {
        return new Vec3i2(value0, value1, value2);
      };
    };
  };
  return Vec3i2;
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
var vec3i = /* @__PURE__ */ (function() {
  return Vec3i.create;
})();
var vec3 = /* @__PURE__ */ (function() {
  return Vec3.create;
})();
var vec2i = /* @__PURE__ */ (function() {
  return Vec2i.create;
})();
var vec2 = /* @__PURE__ */ (function() {
  return Vec2.create;
})();
var dot4 = /* @__PURE__ */ __name(function(v) {
  return function(v1) {
    return v.value0 * v1.value0 + v.value1 * v1.value1 + v.value2 * v1.value2 + v.value3 * v1.value3;
  };
}, "dot4");

// demo/digit-mlp/output/Purwgsl.UInt/index.js
var unpack4x8unorm = /* @__PURE__ */ unpack4x8unormImpl(vec4);
var unpack4x8snorm = /* @__PURE__ */ unpack4x8snormImpl(vec4);

// demo/digit-mlp/output/Purwgsl.Workgroup/foreign.js
var runWorkgroupTiled2DImpl = /* @__PURE__ */ __name((mkVec3i) => (wgX) => (wgY) => (cols) => (rows) => (tiles) => (initAcc) => (loadFn) => (stepFn) => (storeFn) => {
  const wx = wgX < 1 ? 1 : wgX | 0;
  const wy = wgY < 1 ? 1 : wgY | 0;
  const wTotal = wx * wy;
  const nWgX = Math.ceil(cols / wx);
  const nWgY = Math.ceil(rows / wy);
  const numGroupsVec = mkVec3i(nWgX)(nWgY)(1);
  const out = new Array(cols * rows);
  const shared = new Array(wTotal);
  const accs = new Array(wTotal);
  const infos = new Array(wTotal);
  for (let gy = 0; gy < nWgY; gy++) {
    for (let gx = 0; gx < nWgX; gx++) {
      const wgVec = mkVec3i(gx)(gy)(0);
      for (let ly = 0; ly < wy; ly++) {
        for (let lx = 0; lx < wx; lx++) {
          const lidx = ly * wx + lx;
          infos[lidx] = {
            globalId: mkVec3i(gx * wx + lx)(gy * wy + ly)(0),
            localId: mkVec3i(lx)(ly)(0),
            localIndex: lidx,
            workgroupId: wgVec,
            numWorkgroups: numGroupsVec
          };
          accs[lidx] = initAcc;
        }
      }
      for (let t = 0; t < tiles; t++) {
        for (let l = 0; l < wTotal; l++) {
          shared[l] = loadFn(t)(infos[l]);
        }
        for (let l = 0; l < wTotal; l++) {
          accs[l] = stepFn(t)(shared)(accs[l])(infos[l]);
        }
      }
      for (let ly = 0; ly < wy; ly++) {
        const row = gy * wy + ly;
        if (row >= rows) continue;
        for (let lx = 0; lx < wx; lx++) {
          const col = gx * wx + lx;
          if (col >= cols) continue;
          const lidx = ly * wx + lx;
          out[row * cols + col] = storeFn(accs[lidx])(infos[lidx]);
        }
      }
    }
  }
  return out;
}, "runWorkgroupTiled2DImpl");

// demo/digit-mlp/output/Purwgsl.Workgroup/index.js
var runWorkgroupTiled2D = /* @__PURE__ */ runWorkgroupTiled2DImpl(vec3i);

// demo/digit-mlp/output/DigitMlp/index.js
var sumExpLogits = /* @__PURE__ */ __name(function(logits) {
  return function(base) {
    return function(numClasses) {
      return function(invTemp) {
        return function(maxL) {
          var go = /* @__PURE__ */ __name(function($copy_k) {
            return function($copy_acc) {
              var $tco_var_k = $copy_k;
              var $tco_done = false;
              var $tco_result;
              function $tco_loop(k, acc) {
                var $12 = k >= numClasses;
                if ($12) {
                  $tco_done = true;
                  return acc;
                }
                ;
                $tco_var_k = k + 1 | 0;
                $copy_acc = acc + exp2(index(logits)(base + k | 0) * invTemp - maxL);
                return;
              }
              __name($tco_loop, "$tco_loop");
              ;
              while (!$tco_done) {
                $tco_result = $tco_loop($tco_var_k, $copy_acc);
              }
              ;
              return $tco_result;
            };
          }, "go");
          return go(0)(0);
        };
      };
    };
  };
}, "sumExpLogits");
var storeL2 = /* @__PURE__ */ __name(function(v) {
  return function(v1) {
    return function(v2) {
      return function(biases) {
        return function(acc) {
          return function(info) {
            var weightScale2 = overrideNumber("WEIGHT_SCALE_2")(1.248027);
            var bias = index(biases)(info.globalId.value0);
            return acc * weightScale2 + bias;
          };
        };
      };
    };
  };
}, "storeL2");
var storeL1 = /* @__PURE__ */ __name(function(v) {
  return function(v1) {
    return function(v2) {
      return function(biases) {
        return function(acc) {
          return function(info) {
            var weightScale1 = overrideNumber("WEIGHT_SCALE_1")(0.848889);
            var leakySlope = overrideNumber("LEAKY_SLOPE")(0);
            var bias = index(biases)(info.globalId.value0);
            var pre = acc * weightScale1 + bias;
            var $21 = pre > 0;
            if ($21) {
              return pre;
            }
            ;
            return pre * leakySlope;
          };
        };
      };
    };
  };
}, "storeL1");
var loadL2 = /* @__PURE__ */ __name(function(params) {
  return function(hidden) {
    return function(weights) {
      return function(v) {
        return function(tile) {
          return function(info) {
            var numClasses = overrideInt("NUM_CLASSES")(10);
            var hiddenDim = overrideInt("HIDDEN_DIM")(64);
            var hiddenVec4 = div(euclideanRingInt)(hiddenDim)(4);
            var bRow = (tile * 16 | 0) + info.localId.value1 | 0;
            var bVec = (function() {
              var $38 = bRow < hiddenVec4 && info.globalId.value0 < numClasses;
              if ($38) {
                return unpack4x8snorm(index(weights)((bRow * numClasses | 0) + info.globalId.value0 | 0));
              }
              ;
              return vec4(0)(0)(0)(0);
            })();
            var aCol = (tile * 16 | 0) + info.localId.value0 | 0;
            var aVec = (function() {
              var $39 = info.globalId.value1 < params.batchSize && aCol < hiddenVec4;
              if ($39) {
                var base = (info.globalId.value1 * hiddenDim | 0) + (aCol * 4 | 0) | 0;
                return vec4(index(hidden)(base))(index(hidden)(base + 1 | 0))(index(hidden)(base + 2 | 0))(index(hidden)(base + 3 | 0));
              }
              ;
              return vec4(0)(0)(0)(0);
            })();
            return {
              a: aVec,
              b: bVec
            };
          };
        };
      };
    };
  };
}, "loadL2");
var loadL1 = /* @__PURE__ */ __name(function(params) {
  return function(inputs) {
    return function(weights) {
      return function(v) {
        return function(tile) {
          return function(info) {
            var inVec4Dim = overrideInt("IN_VEC4_DIM")(196);
            var hiddenDim = overrideInt("HIDDEN_DIM")(64);
            var bRow = (tile * 16 | 0) + info.localId.value1 | 0;
            var bVec = (function() {
              var $56 = bRow < inVec4Dim && info.globalId.value0 < hiddenDim;
              if ($56) {
                return unpack4x8snorm(index(weights)((bRow * hiddenDim | 0) + info.globalId.value0 | 0));
              }
              ;
              return vec4(0)(0)(0)(0);
            })();
            var aCol = (tile * 16 | 0) + info.localId.value0 | 0;
            var aVec = (function() {
              var $57 = info.globalId.value1 < params.batchSize && aCol < inVec4Dim;
              if ($57) {
                return unpack4x8unorm(index(inputs)((info.globalId.value1 * inVec4Dim | 0) + aCol | 0));
              }
              ;
              return vec4(0)(0)(0)(0);
            })();
            return {
              a: aVec,
              b: bVec
            };
          };
        };
      };
    };
  };
}, "loadL1");
var findTopTwo = /* @__PURE__ */ __name(function(logits) {
  return function(base) {
    return function(numClasses) {
      return function(invTemp) {
        var go = /* @__PURE__ */ __name(function($copy_k) {
          return function($copy_bestIdx) {
            return function($copy_maxL) {
              return function($copy_secondL) {
                var $tco_var_k = $copy_k;
                var $tco_var_bestIdx = $copy_bestIdx;
                var $tco_var_maxL = $copy_maxL;
                var $tco_done = false;
                var $tco_result;
                function $tco_loop(k, bestIdx, maxL, secondL) {
                  var $58 = k >= numClasses;
                  if ($58) {
                    $tco_done = true;
                    return {
                      bestIdx,
                      maxL,
                      secondL
                    };
                  }
                  ;
                  var v = index(logits)(base + k | 0) * invTemp;
                  var $59 = v > maxL;
                  if ($59) {
                    $tco_var_k = k + 1 | 0;
                    $tco_var_bestIdx = k;
                    $tco_var_maxL = v;
                    $copy_secondL = maxL;
                    return;
                  }
                  ;
                  var $60 = v > secondL;
                  if ($60) {
                    $tco_var_k = k + 1 | 0;
                    $tco_var_bestIdx = bestIdx;
                    $tco_var_maxL = maxL;
                    $copy_secondL = v;
                    return;
                  }
                  ;
                  $tco_var_k = k + 1 | 0;
                  $tco_var_bestIdx = bestIdx;
                  $tco_var_maxL = maxL;
                  $copy_secondL = secondL;
                  return;
                }
                __name($tco_loop, "$tco_loop");
                ;
                while (!$tco_done) {
                  $tco_result = $tco_loop($tco_var_k, $tco_var_bestIdx, $tco_var_maxL, $copy_secondL);
                }
                ;
                return $tco_result;
              };
            };
          };
        }, "go");
        return go(0)(0)(-1e20)(-1e20);
      };
    };
  };
}, "findTopTwo");
var computeEntropy = /* @__PURE__ */ __name(function(logits) {
  return function(base) {
    return function(numClasses) {
      return function(invTemp) {
        return function(maxL) {
          return function(sumE) {
            var go = /* @__PURE__ */ __name(function($copy_k) {
              return function($copy_acc) {
                var $tco_var_k = $copy_k;
                var $tco_done = false;
                var $tco_result;
                function $tco_loop(k, acc) {
                  var $61 = k >= numClasses;
                  if ($61) {
                    $tco_done = true;
                    return acc;
                  }
                  ;
                  var p = exp2(index(logits)(base + k | 0) * invTemp - maxL) / maxF(1e-12)(sumE);
                  var term = (function() {
                    var $62 = p > 1e-7;
                    if ($62) {
                      return -p * log2(p);
                    }
                    ;
                    return 0;
                  })();
                  $tco_var_k = k + 1 | 0;
                  $copy_acc = acc + term;
                  return;
                }
                __name($tco_loop, "$tco_loop");
                ;
                while (!$tco_done) {
                  $tco_result = $tco_loop($tco_var_k, $copy_acc);
                }
                ;
                return $tco_result;
              };
            }, "go");
            return go(0)(0);
          };
        };
      };
    };
  };
}, "computeEntropy");
var classifyBatch = /* @__PURE__ */ __name(function(params) {
  return function(logits) {
    return function(idx) {
      var temp = overrideNumber("TEMPERATURE")(1);
      var numClasses = overrideInt("NUM_CLASSES")(10);
      var invTemp = 1 / maxF(0.05)(temp);
      var $63 = idx >= params.batchSize;
      if ($63) {
        return {
          digit: 0,
          confidence: 0,
          margin: 0,
          entropy: 0
        };
      }
      ;
      var base = idx * numClasses | 0;
      var top2 = findTopTwo(logits)(base)(numClasses)(invTemp);
      var sumE = sumExpLogits(logits)(base)(numClasses)(invTemp)(top2.maxL);
      var ent = computeEntropy(logits)(base)(numClasses)(invTemp)(top2.maxL)(sumE);
      var pBest = 1 / maxF(1e-12)(sumE);
      var pSecond = exp2(top2.secondL - top2.maxL) / maxF(1e-12)(sumE);
      return {
        digit: top2.bestIdx,
        confidence: pBest,
        margin: pBest - pSecond,
        entropy: ent
      };
    };
  };
}, "classifyBatch");
var accumL2 = /* @__PURE__ */ __name(function(v) {
  return function(v1) {
    return function(shared) {
      return function(acc0) {
        return function(info) {
          var rowBase = info.localId.value1 * 16 | 0;
          var go = /* @__PURE__ */ __name(function($copy_k) {
            return function($copy_acc) {
              var $tco_var_k = $copy_k;
              var $tco_done = false;
              var $tco_result;
              function $tco_loop(k, acc) {
                var $72 = k >= 16;
                if ($72) {
                  $tco_done = true;
                  return acc;
                }
                ;
                var bItem = index(shared)((k * 16 | 0) + info.localId.value0 | 0);
                var aItem = index(shared)(rowBase + k | 0);
                $tco_var_k = k + 1 | 0;
                $copy_acc = acc + dot4(aItem.a)(bItem.b);
                return;
              }
              __name($tco_loop, "$tco_loop");
              ;
              while (!$tco_done) {
                $tco_result = $tco_loop($tco_var_k, $copy_acc);
              }
              ;
              return $tco_result;
            };
          }, "go");
          return go(0)(acc0);
        };
      };
    };
  };
}, "accumL2");
var accumL1 = /* @__PURE__ */ __name(function(v) {
  return function(v1) {
    return function(shared) {
      return function(acc0) {
        return function(info) {
          var rowBase = info.localId.value1 * 16 | 0;
          var go = /* @__PURE__ */ __name(function($copy_k) {
            return function($copy_acc) {
              var $tco_var_k = $copy_k;
              var $tco_done = false;
              var $tco_result;
              function $tco_loop(k, acc) {
                var $81 = k >= 16;
                if ($81) {
                  $tco_done = true;
                  return acc;
                }
                ;
                var bItem = index(shared)((k * 16 | 0) + info.localId.value0 | 0);
                var aItem = index(shared)(rowBase + k | 0);
                $tco_var_k = k + 1 | 0;
                $copy_acc = acc + dot4(aItem.a)(bItem.b);
                return;
              }
              __name($tco_loop, "$tco_loop");
              ;
              while (!$tco_done) {
                $tco_result = $tco_loop($tco_var_k, $copy_acc);
              }
              ;
              return $tco_result;
            };
          }, "go");
          return go(0)(acc0);
        };
      };
    };
  };
}, "accumL1");
export {
  Vec2,
  Vec2i,
  Vec3,
  Vec3i,
  Vec4,
  accumL1,
  accumL2,
  classifyBatch,
  fromInt,
  loadL1,
  loadL2,
  overrideInt,
  overrideNumber,
  pack4x8snorm,
  pack4x8unorm,
  runWorkgroupTiled2D,
  storeL1,
  storeL2,
  toInt,
  unpack4x8snorm,
  unpack4x8unorm,
  vec2,
  vec2i,
  vec3,
  vec3i,
  vec4
};
