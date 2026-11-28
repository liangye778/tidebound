/* Small seeded value-noise used to grow the vale's hills. */
(function () {
  var FC = window.FC;

  function hash2(x, y, seed) {
    var n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
    n = n ^ (n >>> 13);
    n = Math.imul(n, 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  }

  function smooth(t) { return t * t * (3 - 2 * t); }

  FC.makeNoise = function (seed) {
    return function (x, y) {
      var x0 = Math.floor(x), y0 = Math.floor(y);
      var fx = smooth(x - x0), fy = smooth(y - y0);
      var a = hash2(x0, y0, seed);
      var b = hash2(x0 + 1, y0, seed);
      var c = hash2(x0, y0 + 1, seed);
      var d = hash2(x0 + 1, y0 + 1, seed);
      var top = a + (b - a) * fx;
      var bot = c + (d - c) * fx;
      return top + (bot - top) * fy;
    };
  };

  FC.fbm = function (noise, x, y, octaves) {
    var total = 0, amp = 0.5, freq = 1, norm = 0;
    for (var i = 0; i < octaves; i++) {
      total += noise(x * freq, y * freq) * amp;
      norm += amp;
      amp *= 0.5;
      freq *= 2;
    }
    return total / norm;
  };

  FC.mulberry = function (seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
})();
