/* Turns a chunk of voxels into one buffer geometry: only faces that touch air
   are emitted, each with the atlas tile of its native or current aged state. */
(function () {
  var FC = window.FC;
  var W = FC.WORLD;

  var DIRS = [
    { n: [1, 0, 0], shade: 0.86, verts: [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]], uvs: [[0, 0], [0, 1], [1, 1], [1, 0]], face: 'side' },
    { n: [-1, 0, 0], shade: 0.74, verts: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], uvs: [[0, 0], [1, 0], [1, 1], [0, 1]], face: 'side' },
    { n: [0, 1, 0], shade: 1.0, verts: [[0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]], uvs: [[0, 0], [0, 1], [1, 1], [1, 0]], face: 'top' },
    { n: [0, -1, 0], shade: 0.5, verts: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], uvs: [[0, 0], [1, 0], [1, 1], [0, 1]], face: 'bottom' },
    { n: [0, 0, 1], shade: 0.8, verts: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], uvs: [[0, 0], [1, 0], [1, 1], [0, 1]], face: 'side' },
    { n: [0, 0, -1], shade: 0.68, verts: [[0, 0, 0], [0, 1, 0], [1, 1, 0], [1, 0, 0]], uvs: [[0, 0], [0, 1], [1, 1], [1, 0]], face: 'side' }
  ];

  function tileUV(tile, out) {
    var cols = FC.ATLAS_COLS, rows = FC.ATLAS_ROWS;
    var col = tile % cols, row = Math.floor(tile / cols);
    out.u0 = col / cols;
    out.u1 = (col + 1) / cols;
    out.v1 = 1 - row / rows;
    out.v0 = 1 - (row + 1) / rows;
    return out;
  }

  FC.Mesher = {
    build: function (world, cx, cz) {
      var C = W.CHUNK;
      var x0 = cx * C, z0 = cz * C;
      var positions = [], normals = [], uvs = [], colors = [], indices = [];
      var uv = { u0: 0, u1: 0, v0: 0, v1: 0 };
      var col = new THREE.Color();
      var amberTint = new THREE.Color(2.25, 1.72, 0.62);
      var vcount = 0;

      for (var x = x0; x < x0 + C; x++) {
        for (var z = z0; z < z0 + C; z++) {
          for (var y = 0; y < W.SY; y++) {
            var b = world.get(x, y, z);
            if (!b) continue;
            var def = FC.BLOCKS[b.type];
            if (!def || !def.solid) continue;
            var tiles = def.tiles;
            var tintHex = b.tint === undefined ? 0xffffff : b.tint;
            for (var d = 0; d < 6; d++) {
              var dir = DIRS[d];
              var nx = x + dir.n[0], ny = y + dir.n[1], nz = z + dir.n[2];
              if (world.solidAt(nx, ny, nz)) continue;
              // natural blocks use per-face tiles; crystal follows its health;
              // player-placed blocks carry the tile of their current age stage.
              var tile;
              if (b.type === 'crystal') tile = b.tile === undefined ? tiles[dir.face] : b.tile;
              else if (b.natural) tile = tiles[dir.face];
              else tile = b.tile;

              tileUV(tile, uv);
              col.setHex(tintHex);
              // amber-coated blocks read as warm, sealed gold at any age
              if (b.frozen) col.multiply(amberTint);
              col.multiplyScalar(dir.shade);

              for (var v = 0; v < 4; v++) {
                var vp = dir.verts[v];
                positions.push(x + vp[0], y + vp[1], z + vp[2]);
                normals.push(dir.n[0], dir.n[1], dir.n[2]);
                var t = dir.uvs[v];
                uvs.push(uv.u0 + (uv.u1 - uv.u0) * t[0], uv.v0 + (uv.v1 - uv.v0) * t[1]);
                colors.push(col.r, col.g, col.b);
              }
              indices.push(vcount, vcount + 1, vcount + 2, vcount, vcount + 2, vcount + 3);
              vcount += 4;
            }
          }
        }
      }

      if (vcount === 0) return null;
      var geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      geo.setIndex(indices);
      geo.computeBoundingSphere();
      return geo;
    }
  };
})();
