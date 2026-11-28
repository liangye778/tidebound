/* FOSSILCRAFT textures: every tile is painted here, at load time, with seeded
   noise, grain and cracks. No image files and no network: the atlas is a canvas. */
(function () {
  var FC = window.FC;
  var T = FC.TILE;

  function mulberry(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function toRgb(hex) {
    return { r: (hex >> 16) & 255, g: (hex >> 8) & 255, b: hex & 255 };
  }
  function shade(c, d) {
    return 'rgb(' + Math.max(0, Math.min(255, c.r + d)) + ',' +
      Math.max(0, Math.min(255, c.g + d)) + ',' +
      Math.max(0, Math.min(255, c.b + d)) + ')';
  }

  function paintNoise(ctx, ox, oy, base, rand, amount, size) {
    var c = toRgb(base);
    for (var y = 0; y < size; y++) {
      for (var x = 0; x < size; x++) {
        var d = Math.round((rand() - 0.5) * 2 * amount);
        ctx.fillStyle = shade(c, d);
        ctx.fillRect(ox + x, oy + y, 1, 1);
      }
    }
  }

  function speckle(ctx, ox, oy, rand, count, color, size) {
    ctx.fillStyle = color;
    for (var i = 0; i < count; i++) {
      var x = Math.floor(rand() * size), y = Math.floor(rand() * size);
      ctx.fillRect(ox + x, oy + y, 1 + (rand() < 0.25 ? 1 : 0), 1);
    }
  }

  function grain(ctx, ox, oy, base, rand, size, alpha) {
    var c = toRgb(base);
    for (var i = 0; i < 5; i++) {
      var x = Math.floor(rand() * size);
      ctx.fillStyle = shade(c, (rand() < 0.5 ? -26 : 18));
      ctx.globalAlpha = alpha || 0.55;
      ctx.fillRect(ox + x, oy, 1, size);
    }
    ctx.globalAlpha = 1;
  }

  function crack(ctx, ox, oy, rand, size, dark, light) {
    var x = Math.floor(rand() * size * 0.7) + 2;
    var y = Math.floor(rand() * size * 0.5);
    var pts = [[x, y]];
    var steps = 3 + Math.floor(rand() * 3);
    for (var s = 0; s < steps; s++) {
      x += Math.floor(rand() * 5) - 2;
      y += Math.floor(rand() * 4) + 1;
      x = Math.max(0, Math.min(size - 1, x));
      y = Math.max(0, Math.min(size - 1, y));
      pts.push([x, y]);
    }
    ctx.fillStyle = dark;
    for (var i = 1; i < pts.length; i++) {
      line(ctx, ox, oy, pts[i - 1], pts[i], 2);
    }
    ctx.fillStyle = light;
    for (var j = 1; j < pts.length; j++) {
      line(ctx, ox, oy, [pts[j - 1][0] + 1, pts[j - 1][1] + 1], [pts[j][0] + 1, pts[j][1] + 1], 1);
    }
  }

  function line(ctx, ox, oy, a, b, w) {
    var dx = Math.abs(b[0] - a[0]), dy = Math.abs(b[1] - a[1]);
    var sx = a[0] < b[0] ? 1 : -1, sy = a[1] < b[1] ? 1 : -1;
    var err = dx - dy, x = a[0], y = a[1], guard = 0;
    while (guard++ < 64) {
      ctx.fillRect(ox + x, oy + y, w, w);
      if (x === b[0] && y === b[1]) break;
      var e2 = 2 * err;
      if (e2 > -dy) { err -= dy; x += sx; }
      if (e2 < dx) { err += dx; y += sy; }
    }
  }

  function drawTile(ctx, index, rand) {
    var cols = FC.ATLAS_COLS;
    var ox = (index % cols) * FC.TILE_PX;
    var oy = Math.floor(index / cols) * FC.TILE_PX;
    var S = FC.TILE_PX;
    ctx.save();
    ctx.beginPath();
    ctx.rect(ox, oy, S, S);
    ctx.clip();

    switch (index) {
      case T.TIMBER:
        paintNoise(ctx, ox, oy, 0x8a5a30, rand, 16, S);
        grain(ctx, ox, oy, 0x8a5a30, rand, S, 0.6);
        speckle(ctx, ox, oy, rand, 5, 'rgba(60,34,14,.5)', S);
        break;
      case T.TIMBER_CRACKED:
        paintNoise(ctx, ox, oy, 0x7d5734, rand, 14, S);
        grain(ctx, ox, oy, 0x7d5734, rand, S, 0.5);
        crack(ctx, ox, oy, rand, S, 'rgba(38,22,10,.85)', 'rgba(210,170,120,.35)');
        crack(ctx, ox, oy, rand, S, 'rgba(38,22,10,.7)', 'rgba(210,170,120,.25)');
        break;
      case T.PETRIFIED:
        paintNoise(ctx, ox, oy, 0x8f8a7c, rand, 12, S);
        grain(ctx, ox, oy, 0x8f8a7c, rand, S, 0.55);
        speckle(ctx, ox, oy, rand, 4, 'rgba(64,60,50,.55)', S);
        break;
      case T.PETRIFIED_CRACKED:
        paintNoise(ctx, ox, oy, 0x807a6c, rand, 12, S);
        grain(ctx, ox, oy, 0x807a6c, rand, S, 0.4);
        crack(ctx, ox, oy, rand, S, 'rgba(42,38,30,.9)', 'rgba(220,212,190,.3)');
        crack(ctx, ox, oy, rand, S, 'rgba(42,38,30,.7)', 'rgba(220,212,190,.2)');
        crack(ctx, ox, oy, rand, S, 'rgba(42,38,30,.6)', 'rgba(220,212,190,.15)');
        break;
      case T.STONE:
        paintNoise(ctx, ox, oy, 0x76827d, rand, 11, S);
        speckle(ctx, ox, oy, rand, 7, 'rgba(48,58,56,.45)', S);
        speckle(ctx, ox, oy, rand, 4, 'rgba(190,204,196,.35)', S);
        break;
      case T.STONE_CRACKED:
        paintNoise(ctx, ox, oy, 0x6d7772, rand, 12, S);
        crack(ctx, ox, oy, rand, S, 'rgba(28,36,34,.9)', 'rgba(196,208,200,.3)');
        crack(ctx, ox, oy, rand, S, 'rgba(28,36,34,.75)', 'rgba(196,208,200,.22)');
        speckle(ctx, ox, oy, rand, 4, 'rgba(190,204,196,.3)', S);
        break;
      case T.SAND:
        paintNoise(ctx, ox, oy, 0xd6b477, rand, 14, S);
        speckle(ctx, ox, oy, rand, 12, 'rgba(150,116,62,.5)', S);
        speckle(ctx, ox, oy, rand, 6, 'rgba(244,222,170,.55)', S);
        break;
      case T.SAND_CRACKED:
        paintNoise(ctx, ox, oy, 0xc8a66a, rand, 14, S);
        crack(ctx, ox, oy, rand, S, 'rgba(110,80,38,.8)', 'rgba(244,222,170,.4)');
        speckle(ctx, ox, oy, rand, 8, 'rgba(150,116,62,.4)', S);
        break;
      case T.LOAM:
        paintNoise(ctx, ox, oy, 0x6f4c2e, rand, 15, S);
        speckle(ctx, ox, oy, rand, 9, 'rgba(48,30,16,.5)', S);
        speckle(ctx, ox, oy, rand, 5, 'rgba(150,116,72,.5)', S);
        break;
      case T.LOAM_DRY:
        paintNoise(ctx, ox, oy, 0x8a7048, rand, 13, S);
        crack(ctx, ox, oy, rand, S, 'rgba(58,44,24,.8)', 'rgba(210,190,150,.3)');
        speckle(ctx, ox, oy, rand, 6, 'rgba(60,46,26,.4)', S);
        break;
      case T.MOSS:
        paintNoise(ctx, ox, oy, 0x4f7c3c, rand, 18, S);
        speckle(ctx, ox, oy, rand, 18, 'rgba(34,60,26,.6)', S);
        speckle(ctx, ox, oy, rand, 12, 'rgba(126,168,78,.55)', S);
        speckle(ctx, ox, oy, rand, 5, 'rgba(86,122,58,.5)', S);
        break;
      case T.CANOPY:
        paintNoise(ctx, ox, oy, 0x3f6d34, rand, 20, S);
        speckle(ctx, ox, oy, rand, 20, 'rgba(22,44,20,.65)', S);
        speckle(ctx, ox, oy, rand, 14, 'rgba(112,158,66,.6)', S);
        break;
      case T.WITHERED:
        paintNoise(ctx, ox, oy, 0x7c6536, rand, 18, S);
        speckle(ctx, ox, oy, rand, 16, 'rgba(46,34,16,.6)', S);
        speckle(ctx, ox, oy, rand, 10, 'rgba(158,132,74,.5)', S);
        break;
      case T.AMBER:
        paintNoise(ctx, ox, oy, 0xd9922c, rand, 8, S);
        speckle(ctx, ox, oy, rand, 12, 'rgba(255,226,150,.65)', S);
        speckle(ctx, ox, oy, rand, 6, 'rgba(140,72,12,.45)', S);
        line(ctx, ox, oy, [1, 12], [13, 3], 2);
        line(ctx, ox, oy, [2, 4], [10, 13], 1);
        break;
      case T.FOSSIL:
        paintNoise(ctx, ox, oy, 0x4b4c46, rand, 10, S);
        // a curled bone imprint
        ctx.fillStyle = 'rgba(226,212,178,.85)';
        ctx.fillRect(ox + 4, oy + 6, 8, 2);
        ctx.fillRect(ox + 3, oy + 5, 2, 2);
        ctx.fillRect(ox + 11, oy + 7, 2, 2);
        ctx.fillRect(ox + 6, oy + 8, 2, 4);
        ctx.fillRect(ox + 9, oy + 8, 2, 3);
        ctx.fillStyle = 'rgba(255,238,200,.7)';
        ctx.fillRect(ox + 5, oy + 6, 3, 1);
        break;
      case T.CRYSTAL:
        paintNoise(ctx, ox, oy, 0x2fbfae, rand, 16, S);
        speckle(ctx, ox, oy, rand, 10, 'rgba(190,255,244,.85)', S);
        line(ctx, ox, oy, [2, 13], [8, 2], 2);
        line(ctx, ox, oy, [8, 2], [14, 11], 1);
        break;
      case T.CRYSTAL_CRACKED:
        paintNoise(ctx, ox, oy, 0x3f9d8e, rand, 14, S);
        speckle(ctx, ox, oy, rand, 6, 'rgba(190,255,244,.6)', S);
        crack(ctx, ox, oy, rand, S, 'rgba(10,44,40,.9)', 'rgba(200,255,246,.4)');
        crack(ctx, ox, oy, rand, S, 'rgba(10,44,40,.7)', 'rgba(200,255,246,.25)');
        break;
      case T.CRYSTAL_WORN:
        paintNoise(ctx, ox, oy, 0x8f9a84, rand, 13, S);
        speckle(ctx, ox, oy, rand, 8, 'rgba(60,70,58,.55)', S);
        crack(ctx, ox, oy, rand, S, 'rgba(30,36,26,.85)', 'rgba(220,226,200,.3)');
        break;
      case T.ASH:
        paintNoise(ctx, ox, oy, 0x3a3c38, rand, 16, S);
        speckle(ctx, ox, oy, rand, 12, 'rgba(16,18,16,.7)', S);
        speckle(ctx, ox, oy, rand, 4, 'rgba(120,124,112,.4)', S);
        break;
      case T.RINGS:
        paintNoise(ctx, ox, oy, 0x9a6a3a, rand, 12, S);
        ctx.strokeStyle = 'rgba(58,34,14,.65)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(ox + 8, oy + 8, 5.5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(ox + 8, oy + 8, 2.5, 0, Math.PI * 2);
        ctx.stroke();
        break;
      case T.DEEPSTONE:
        paintNoise(ctx, ox, oy, 0x5d6662, rand, 12, S);
        speckle(ctx, ox, oy, rand, 8, 'rgba(32,40,38,.5)', S);
        break;
      default:
        paintNoise(ctx, ox, oy, 0x808080, rand, 10, S);
    }
    ctx.restore();
  }

  FC.Textures = {
    makeAtlas: function () {
      var cols = FC.ATLAS_COLS, rows = FC.ATLAS_ROWS;
      var px = FC.TILE_PX;
      var canvas = document.createElement('canvas');
      canvas.width = cols * px;
      canvas.height = rows * px;
      var ctx = canvas.getContext('2d');
      ctx.imageSmoothingEnabled = false;
      for (var i = 0; i < cols * rows; i++) {
        drawTile(ctx, i, mulberry(9137 + i * 7919));
      }
      var tex = new THREE.CanvasTexture(canvas);
      tex.magFilter = THREE.NearestFilter;
      tex.minFilter = THREE.NearestFilter;
      tex.generateMipmaps = false;
      tex.encoding = THREE.sRGBEncoding;
      tex.needsUpdate = true;
      return tex;
    }
  };
})();
