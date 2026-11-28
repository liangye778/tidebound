/* The vale: a 48x48x32 voxel world, grown from seed, that remembers which
   blocks were placed by hand and how long ago. Placed blocks weather on the
   clock; natural stone and ancient fossils are already settled and hold still. */
(function () {
  var FC = window.FC;
  var W = FC.WORLD;

  var FACE_SOLID = {};

  function World(seed) {
    this.seed = seed >>> 0;
    this.blocks = new Map();
    this.placed = [];
    this.dirty = new Set();
    this.fossilCells = [];
    this.crystalBlocks = [];
    this.crystalHealth = FC.CRYSTAL.max;
    this.now = 0;
    this.onCrumble = null;
    this.onTransform = null;
    this.heightMap = new Int16Array(W.SX * W.SZ);
  }

  World.prototype.key = function (x, y, z) {
    return x + z * W.SX + y * W.SX * W.SZ;
  };

  World.prototype.inside = function (x, y, z) {
    return x >= 0 && x < W.SX && y >= 0 && y < W.SY && z >= 0 && z < W.SZ;
  };

  World.prototype.get = function (x, y, z) {
    if (!this.inside(x, y, z)) return null;
    return this.blocks.get(this.key(x, y, z)) || null;
  };

  World.prototype.solidAt = function (x, y, z) {
    if (x < 0 || x >= W.SX || z < 0 || z >= W.SZ) return true;
    if (y < 0) return true;
    if (y >= W.SY) return false;
    var b = this.blocks.get(this.key(x, y, z));
    return !!(b && FC.BLOCKS[b.type].solid);
  };

  World.prototype.markDirty = function (x, z) {
    var C = W.CHUNK;
    var cx = Math.floor(x / C), cz = Math.floor(z / C);
    this.dirty.add(cx + ',' + cz);
    var lx = x - cx * C, lz = z - cz * C;
    if (lx === 0) this.dirty.add((cx - 1) + ',' + cz);
    if (lx === C - 1) this.dirty.add((cx + 1) + ',' + cz);
    if (lz === 0) this.dirty.add(cx + ',' + (cz - 1));
    if (lz === C - 1) this.dirty.add(cx + ',' + (cz + 1));
  };

  World.prototype.makeStatic = function (type) {
    return { type: type, kind: null, natural: true, born: 0, frozen: false, stage: 0, tile: 0, tint: 0xffffff };
  };

  World.prototype.setStatic = function (x, y, z, type) {
    if (!this.inside(x, y, z)) return;
    this.blocks.set(this.key(x, y, z), this.makeStatic(type));
  };

  World.prototype.clearAt = function (x, y, z) {
    var k = this.key(x, y, z);
    if (this.blocks.delete(k)) this.markDirty(x, z);
  };

  World.prototype.place = function (x, y, z, kind, born) {
    if (!this.inside(x, y, z) || this.solidAt(x, y, z)) return false;
    var chain = FC.AGING[kind];
    var info = chain ? chain[0] : null;
    var block = {
      type: kind,
      kind: kind,
      natural: false,
      born: born === undefined ? this.now : born,
      frozen: false,
      stage: 0,
      tile: info ? info.tile : FC.BLOCKS[kind].tiles.side,
      tint: info ? info.tint : 0xffffff,
      bx: x, by: y, bz: z
    };
    this.blocks.set(this.key(x, y, z), block);
    // amber wards never age, but they are kept on the placed list so they can
    // slow the crystal and be counted in the HUD.
    if (FC.AGING[kind] || kind === 'amber') this.placed.push(block);
    this.markDirty(x, z);
    if (kind === 'amber') this.freezeAround(x, y, z);
    return true;
  };

  World.prototype.freezeAround = function (x, y, z) {
    var r = 2;
    for (var i = 0; i < this.placed.length; i++) {
      var b = this.placed[i];
      if (b.frozen) continue;
      if (Math.abs(b.bx - x) <= r && Math.abs(b.by - y) <= r && Math.abs(b.bz - z) <= r) {
        b.frozen = true;
        this.markDirty(b.bx, b.bz);
      }
    }
  };

  World.prototype.coat = function (x, y, z) {
    var b = this.get(x, y, z);
    if (!b || b.natural || !FC.AGING[b.type]) return false;
    b.frozen = true;
    this.markDirty(x, z);
    return true;
  };

  World.prototype.crumble = function (b) {
    this.blocks.delete(this.key(b.bx, b.by, b.bz));
    this.markDirty(b.bx, b.bz);
    if (this.onCrumble) this.onCrumble(b.bx, b.by, b.bz, b.type);
  };

  /* Break a block. Returns the block type that was there (or null). */
  World.prototype.breakBlock = function (x, y, z) {
    var b = this.get(x, y, z);
    if (!b) return null;
    var def = FC.BLOCKS[b.type];
    if (!def.breakable) return null;
    this.blocks.delete(this.key(x, y, z));
    this.markDirty(x, z);
    if (this.onCrumble) this.onCrumble(x, y, z, b.type);
    return b.type;
  };

  World.prototype.endangered = function () {
    var n = 0;
    for (var i = 0; i < this.placed.length; i++) {
      var b = this.placed[i];
      if (!b.frozen && b.stage >= 2) n++;
    }
    return n;
  };

  World.prototype.wardCount = function () {
    var cx = 24, cz = 24, y = this.crystalY || 10, n = 0;
    for (var i = 0; i < this.placed.length; i++) {
      var b = this.placed[i];
      if (b.type !== 'amber') continue;
      var dx = b.bx - cx, dz = b.bz - cz, dy = b.by - y;
      if (dx * dx + dz * dz + dy * dy <= FC.CRYSTAL.wardRadius * FC.CRYSTAL.wardRadius) n++;
    }
    return n;
  };

  World.prototype.nearestFossil = function (px, py, pz) {
    var best = null, bestD = Infinity;
    for (var i = 0; i < this.fossilCells.length; i++) {
      var f = this.fossilCells[i];
      var b = this.blocks.get(this.key(f.x, f.y, f.z));
      if (!b || b.type !== 'fossil') continue;
      var dx = f.x + 0.5 - px, dy = f.y + 0.5 - py, dz = f.z + 0.5 - pz;
      var d = dx * dx + dy * dy + dz * dz;
      if (d < bestD) { bestD = d; best = { x: f.x, y: f.y, z: f.z, dx: dx, dz: dz, dist: Math.sqrt(d) }; }
    }
    return best;
  };

  World.prototype.surfaceHeight = function (x, z) {
    for (var y = W.SY - 1; y >= 0; y--) {
      if (this.solidAt(x, y, z)) return y + 1;
    }
    return 1;
  };

  /* -------- generation -------- */

  World.prototype.generate = function () {
    var rng = FC.mulberry(this.seed);
    var noise = FC.makeNoise(this.seed & 0x7fffffff);
    var noise2 = FC.makeNoise((this.seed ^ 0x9e3779b9) & 0x7fffffff);
    var self = this;
    var x, y, z;

    this.blocks.clear();
    this.placed.length = 0;
    this.fossilCells.length = 0;
    this.crystalBlocks.length = 0;
    this.dirty.clear();

    var centerX = 24, centerZ = 24;
    var baseH = 11;

    for (x = 0; x < W.SX; x++) {
      for (z = 0; z < W.SZ; z++) {
        var n = FC.fbm(noise, x * 0.055, z * 0.055, 4);
        var ridge = FC.fbm(noise2, x * 0.11 + 40, z * 0.11 + 40, 2);
        var h = Math.round(baseH + (n - 0.5) * 18 + (ridge - 0.5) * 4);
        if (h < 5) h = 5;
        if (h > 20) h = 20;
        // a shallow bowl around the crystal so it is visible from the vale
        var dc = Math.hypot(x - centerX, z - centerZ);
        if (dc < 7) h = Math.round(h * 0.4 + baseH * 0.6);
        self.heightMap[x + z * W.SX] = h;
        for (y = 0; y < h; y++) {
          var t = 'loam';
          if (y === 0) t = 'bedrock';
          else if (y < h - 4) t = 'stone';
          else if (y === h - 1) t = dc < 5 ? 'moss' : 'moss';
          self.setStatic(x, y, z, t);
        }
      }
    }

    // A crystal clearing: level the ground at the centre.
    var ch = self.heightMap[centerX + centerZ * W.SX];
    for (x = centerX - 4; x <= centerX + 4; x++) {
      for (z = centerZ - 4; z <= centerZ + 4; z++) {
        if (Math.hypot(x - centerX, z - centerZ) > 4.4) continue;
        for (y = ch; y < W.SY; y++) self.clearAt(x, y, z);
        for (y = self.surfaceHeight(x, z); y < ch; y++) self.setStatic(x, y, z, y < ch - 2 ? 'stone' : 'loam');
        self.setStatic(x, ch - 1, z, 'moss');
        self.heightMap[x + z * W.SX] = ch;
      }
    }

    // Pedestal ring
    for (x = centerX - 1; x <= centerX + 1; x++) {
      for (z = centerZ - 1; z <= centerZ + 1; z++) {
        if (x === centerX && z === centerZ) continue;
        self.setStatic(x, ch, z, 'stone');
      }
    }

    // Crystal cluster
    var crystalSpots = [
      [centerX, ch + 1, centerZ],
      [centerX, ch + 2, centerZ],
      [centerX, ch + 3, centerZ],
      [centerX + 1, ch + 1, centerZ],
      [centerX - 1, ch + 1, centerZ],
      [centerX, ch + 1, centerZ + 1],
      [centerX, ch + 1, centerZ - 1]
    ];
    for (var ci = 0; ci < crystalSpots.length; ci++) {
      var s = crystalSpots[ci];
      var cb = self.makeStatic('crystal');
      cb.tile = FC.crystalTile(self.crystalHealth, FC.CRYSTAL.max);
      self.blocks.set(self.key(s[0], s[1], s[2]), cb);
      self.crystalBlocks.push({ x: s[0], y: s[1], z: s[2], block: cb });
    }
    self.crystalY = ch + 2;

    // Trees
    var trees = 0, tries = 0;
    while (trees < 18 && tries < 260) {
      tries++;
      var tx = 3 + Math.floor(rng() * (W.SX - 6));
      var tz = 3 + Math.floor(rng() * (W.SZ - 6));
      if (Math.hypot(tx - centerX, tz - centerZ) < 8) continue;
      var th = self.heightMap[tx + tz * W.SX];
      if (th < 7 || self.get(tx, th, tz)) continue;
      var trunk = 4 + Math.floor(rng() * 3);
      var top = th + trunk - 1;
      for (y = th; y <= top; y++) self.setStatic(tx, y, tz, 'timber');
      for (var dx = -2; dx <= 2; dx++) {
        for (var dz = -2; dz <= 2; dz++) {
          for (var dy = -2; dy <= 1; dy++) {
            if (Math.abs(dx) + Math.abs(dz) + Math.abs(dy) > 3) continue;
            if (dx === 0 && dz === 0 && dy < 1) continue;
            var lx = tx + dx, lz = tz + dz, ly = top + dy;
            if (!self.inside(lx, ly, lz) || self.get(lx, ly, lz)) continue;
            self.setStatic(lx, ly, lz, 'canopy');
          }
        }
      }
      trees++;
    }

    // Boulders for silhouette and stone to mine
    for (var bi = 0; bi < 10; bi++) {
      var bx = 4 + Math.floor(rng() * (W.SX - 8));
      var bz = 4 + Math.floor(rng() * (W.SZ - 8));
      if (Math.hypot(bx - centerX, bz - centerZ) < 7) continue;
      var bh = self.heightMap[bx + bz * W.SX];
      var r = 1 + Math.floor(rng() * 2);
      for (var ox = -r; ox <= r; ox++) {
        for (var oz = -r; oz <= r; oz++) {
          for (var oy = 0; oy <= r; oy++) {
            if (Math.abs(ox) + Math.abs(oz) + oy > r + 1) continue;
            if (self.inside(bx + ox, bh + oy, bz + oz) && !self.get(bx + ox, bh + oy, bz + oz)) {
              self.setStatic(bx + ox, bh + oy, bz + oz, 'stone');
            }
          }
        }
      }
    }

    // Buried fossils: the bones of the old vale, in loose clusters
    var clusters = 24, made = 0, ftries = 0;
    while (made < clusters && ftries < 900) {
      ftries++;
      var fx = 3 + Math.floor(rng() * (W.SX - 6));
      var fz = 3 + Math.floor(rng() * (W.SZ - 6));
      if (Math.hypot(fx - centerX, fz - centerZ) < 8) continue;
      var surface = self.heightMap[fx + fz * W.SX];
      var fy = 2 + Math.floor(rng() * Math.max(1, surface - 6));
      var count = 3 + Math.floor(rng() * 3);
      var placedAny = false;
      for (var fi = 0; fi < count; fi++) {
        var gx = fx + Math.floor(rng() * 3) - 1;
        var gy = fy + Math.floor(rng() * 2);
        var gz = fz + Math.floor(rng() * 3) - 1;
        if (!self.inside(gx, gy, gz)) continue;
        var cur = self.get(gx, gy, gz);
        if (cur && cur.type === 'stone') {
          self.setStatic(gx, gy, gz, 'fossil');
          self.fossilCells.push({ x: gx, y: gy, z: gz });
          placedAny = true;
        }
      }
      if (placedAny) made++;
    }

    // A few bones break the surface, so the trace has something to point at.
    for (var si = 0; si < 4; si++) {
      var sx2 = 5 + Math.floor(rng() * (W.SX - 10));
      var sz2 = 5 + Math.floor(rng() * (W.SZ - 10));
      if (Math.hypot(sx2 - centerX, sz2 - centerZ) < 9) continue;
      var sh = self.heightMap[sx2 + sz2 * W.SX];
      self.setStatic(sx2, sh - 1, sz2, 'fossil');
      self.fossilCells.push({ x: sx2, y: sh - 1, z: sz2 });
    }

    this.markAllDirty();
    return this;
  };

  World.prototype.markAllDirty = function () {
    var C = W.CHUNK;
    for (var cx = 0; cx < W.SX / C; cx++) {
      for (var cz = 0; cz < W.SZ / C; cz++) this.dirty.add(cx + ',' + cz);
    }
  };

  World.prototype.setCrystalHealth = function (hp) {
    this.crystalHealth = hp;
    if (hp < 0) this.crystalHealth = 0;
    var tile = FC.crystalTile(this.crystalHealth, FC.CRYSTAL.max);
    for (var i = 0; i < this.crystalBlocks.length; i++) {
      var c = this.crystalBlocks[i];
      var b = this.blocks.get(this.key(c.x, c.y, c.z));
      if (!b) continue;
      if (b.tile !== tile) {
        b.tile = tile;
        this.markDirty(c.x, c.z);
      }
    }
  };

  World.prototype.updateAging = function (now) {
    this.now = now;
    var alive = [];
    for (var i = 0; i < this.placed.length; i++) {
      var b = this.placed[i];
      if (!this.blocks.has(this.key(b.bx, b.by, b.bz))) continue;
      if (b.frozen) { alive.push(b); continue; }
      var chain = FC.AGING[b.kind];
      if (!chain) { alive.push(b); continue; }
      var age = now - b.born;
      var last = chain[chain.length - 1];
      if (last.becomes !== undefined && age >= last.at) {
        // this stage has run out
        if (last.becomes === null) {
          this.crumble(b);
          continue;
        }
        var nextKind = last.becomes;
        var nextChain = FC.AGING[nextKind];
        b.type = nextKind;
        b.kind = nextKind;
        b.born = now;
        b.stage = 0;
        b.tile = nextChain[0].tile;
        b.tint = nextChain[0].tint;
        this.markDirty(b.bx, b.bz);
        if (this.onTransform) this.onTransform(b.bx, b.by, b.bz, nextKind);
        alive.push(b);
        continue;
      }
      var info = FC.ageInfo(b.kind, age);
      if (info && info.stage !== b.stage) {
        b.stage = info.stage;
        b.tile = info.tile;
        b.tint = info.tint;
        this.markDirty(b.bx, b.bz);
      }
      alive.push(b);
    }
    if (alive.length !== this.placed.length) this.placed = alive;
  };

  FC.World = World;
})();
