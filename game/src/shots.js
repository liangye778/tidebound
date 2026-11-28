/* Staged scenes for the four screenshots. The game itself is fully playable;
   these scenes only dress the vale and place the camera for a real render.
   ?shot=title | aging | build | fail */
(function () {
  var FC = window.FC;
  var W = FC.WORLD;

  function clearBox(world, x0, y0, z0, x1, y1, z1) {
    for (var x = x0; x <= x1; x++) {
      for (var y = y0; y <= y1; y++) {
        for (var z = z0; z <= z1; z++) world.clearAt(x, y, z);
      }
    }
  }

  function clearTrees(world, x0, z0, x1, z1, y0, y1) {
    for (var x = x0; x <= x1; x++) {
      for (var z = z0; z <= z1; z++) {
        for (var y = y0; y <= y1; y++) {
          var b = world.get(x, y, z);
          if (b && (b.type === 'canopy' || b.type === 'timber')) world.clearAt(x, y, z);
        }
      }
    }
  }

  function terrace(world, x0, z0, x1, z1, h) {
    for (var x = x0; x <= x1; x++) {
      for (var z = z0; z <= z1; z++) {
        for (var y = h; y < W.SY; y++) world.clearAt(x, y, z);
        for (var y2 = 0; y2 < h - 1; y2++) world.setStatic(x, y2, z, y2 < h - 3 ? 'stone' : 'loam');
        world.setStatic(x, h - 1, z, 'moss');
        world.heightMap[x + z * W.SX] = h;
      }
    }
  }

  function arch(world, ax, az, h, kind, born) {
    for (var py = 0; py < 3; py++) {
      world.place(ax, h + py, az, kind, born);
      world.place(ax + 3, h + py, az, kind, born);
    }
    for (var px = 0; px <= 3; px++) world.place(ax + px, h + 3, az, kind, born);
  }

  function coatArch(world, ax, az, h) {
    for (var py = 0; py <= 3; py++) {
      world.coat(ax, h + py, az);
      world.coat(ax + 3, h + py, az);
    }
    for (var px = 0; px <= 3; px++) world.coat(ax + px, h + 3, az);
  }

  function pillar(world, ax, az, h, kind, born, tall) {
    for (var py = 0; py < (tall || 4); py++) world.place(ax, h + py, az, kind, born);
  }

  function label(text, accent) {
    var c = document.createElement('canvas');
    c.width = 512; c.height = 128;
    var ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 512, 128);
    ctx.fillStyle = 'rgba(7, 18, 16, 0.78)';
    roundRect(ctx, 8, 20, 496, 88, 8);
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 3;
    roundRect(ctx, 8, 20, 496, 88, 8);
    ctx.stroke();
    ctx.fillStyle = accent;
    ctx.font = '700 32px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 256, 65);
    var tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    var sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: tex, transparent: true, depthWrite: false
    }));
    sprite.scale.set(3.7, 0.95, 1);
    return sprite;
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function addLabel(scene, text, accent, x, y, z) {
    var sprite = label(text, accent);
    sprite.position.set(x, y, z);
    scene.add(sprite);
    return sprite;
  }

  function placeCamera(camera, player, px, py, pz, tx, ty, tz) {
    camera.position.set(px, py, pz);
    camera.lookAt(new THREE.Vector3(tx, ty, tz));
    var dx = tx - px, dy = ty - py, dz = tz - pz;
    player.pos.set(px, py - FC.PLAYER.eye, pz);
    player.yaw = Math.atan2(-dx, -dz);
    player.pitch = Math.atan2(dy, Math.hypot(dx, dz));
  }

  function baseState(st, mode, day, elapsed, score, blocks, fossils, shards, amber, inv, crystal) {
    st.mode = mode;
    st.day = day;
    st.elapsed = elapsed;
    st.score = score;
    st.blocksPlaced = blocks;
    st.fossils = fossils;
    st.shards = shards;
    st.amber = amber;
    st.inv = inv;
    st.crystalHealth = crystal;
    st.endangered = 0;
  }

  FC.Shots = {
    names: ['title', 'aging', 'build', 'fail'],

    apply: function (name, game) {
      var world = game.world;
      var st = game.state;
      var player = game.player;
      var camera = game.camera;
      var scene = game.scene;
      var cen = 24, ch = world.heightMap[cen + cen * W.SX];
      var labels = [];
      game.freeCamera = true;

      if (name === 'title') {
        baseState(st, 'title', 2, 78, 46, 21, 3, 1, 2,
          { timber: 14, stone: 9, loam: 12, canopy: 6 }, 78);
        st.selected = 0;
        st.crystalSecondsLeft = 236;
        placeCamera(camera, player, 13, ch + 7.5, 34, 26, ch + 3.0, 24);
        world.updateAging(world.now);
        return;
      }

      if (name === 'aging') {
        baseState(st, 'play', 3, 138, 121, 44, 7, 3, 4,
          { timber: 22, stone: 15, loam: 9, canopy: 3 }, 72);
        st.selected = 4;
        st.crystalSecondsLeft = 214;
        world.now = st.elapsed;

        var H = 16;
        terrace(world, 10, 26, 44, 44, H);
        clearBox(world, 10, H, 26, 44, H + 14, 44);
        clearTrees(world, 3, 22, 46, 44, H, H + 14);

        var now = world.now;
        // one arch, three ages: fresh, well weathered, and amber-bound
        arch(world, 21, 34, H, 'timber', now - 2);
        arch(world, 28, 34, H, 'timber', now - 60);
        arch(world, 35, 34, H, 'timber', now - 16);
        coatArch(world, 35, 34, H);
        world.place(35, H, 36, 'amber', now - 30);
        world.place(36, H, 36, 'amber', now - 30);
        for (var si = 0; si < 6; si++) {
          world.place(27 + (si % 3), H, 36, 'sand', now - 40);
        }
        world.updateAging(now);

        labels.push(addLabel(scene, 'FRESH', '#ffd66f', 22.5, H + 5.2, 34));
        labels.push(addLabel(scene, 'WEATHERED 60s', '#e8a06a', 29.5, H + 5.2, 34));
        labels.push(addLabel(scene, 'AMBER-BOUND', '#ffe9a8', 36.5, H + 5.2, 34));

        placeCamera(camera, player, 29.5, H + 4.8, 44.5, 29.5, H + 2.1, 34);
        game.shotLabels = labels;
        return;
      }

      if (name === 'build') {
        baseState(st, 'play', 4, 196, 208, 96, 12, 2, 5,
          { timber: 31, stone: 26, loam: 8, canopy: 4 }, 76);
        st.selected = 1;
        st.crystalSecondsLeft = 189;
        world.now = st.elapsed;

        var H2 = 14;
        terrace(world, 6, 6, 38, 21, H2);
        terrace(world, 6, 21, 21, 28, H2);
        clearBox(world, 6, H2, 6, 38, H2 + 14, 21);
        clearBox(world, 6, H2, 21, 21, H2 + 14, 28);
        var now2 = world.now;

        // a quarry pit with bones in its near wall
        for (var qx = 11; qx <= 18; qx++) {
          for (var qz = 21; qz <= 26; qz++) {
            var depth = 4 - Math.round(Math.hypot(qx - 14.5, qz - 23.5) * 0.7);
            for (var qy = H2 - 1; qy > H2 - 1 - depth; qy--) world.clearAt(qx, qy, qz);
          }
        }
        world.setStatic(13, H2 - 2, 26, 'fossil');
        world.setStatic(14, H2 - 2, 26, 'fossil');
        world.setStatic(15, H2 - 3, 26, 'fossil');
        world.setStatic(16, H2 - 2, 25, 'fossil');

        // a timber-and-stone bridge over the works
        for (var bx = 9; bx <= 29; bx++) {
          for (var bz = 15; bz <= 16; bz++) {
            world.place(bx, H2 + 3, bz, bx % 4 === 0 ? 'stone' : 'timber', now2 - (bx % 5) * 9);
          }
        }
        for (var px2 = 9; px2 <= 29; px2 += 5) {
          pillar(world, px2, 14, H2, 'timber', now2 - 30, 3);
          world.place(px2, H2 + 3, 14, 'canopy', now2 - 10);
        }
        // steps up from the quarry floor side
        world.place(9, H2, 17, 'stone', now2 - 50);
        world.place(9, H2 + 1, 16, 'stone', now2 - 40);
        world.place(9, H2 + 2, 15, 'stone', now2 - 30);

        // amber-bound rail facing the camera
        for (var ax2 = 12; ax2 <= 27; ax2 += 5) {
          world.place(ax2, H2 + 4, 17, 'amber', now2);
          world.coat(ax2, H2 + 3, 16);
        }

        // a watchtower of stone with a fresh timber crown
        for (var tx = 31; tx <= 34; tx++) {
          for (var tz = 14; tz <= 17; tz++) {
            for (var ty = H2; ty < H2 + 8; ty++) {
              var shell = tx === 31 || tx === 34 || tz === 14 || tz === 17;
              if (!shell && ty % 3 !== 0) continue;
              world.place(tx, ty, tz, (tx + tz + ty) % 7 === 0 ? 'timber' : 'stone', now2 - (ty % 4) * 16);
            }
          }
        }
        world.place(32, H2 + 8, 15, 'amber', now2);
        world.place(33, H2 + 8, 16, 'amber', now2);
        world.place(31, H2 + 8, 17, 'canopy', now2 - 4);
        world.place(34, H2 + 8, 14, 'canopy', now2 - 4);

        // loose placed blocks at mixed ages, for the eye
        for (var di = 0; di < 7; di++) {
          world.place(24 + di, H2, 26, di % 2 ? 'timber' : 'stone', now2 - di * 16);
        }
        world.updateAging(now2);
        placeCamera(camera, player, 11, H2 + 8.2, 31.5, 27, H2 + 2.6, 17.5);
        return;
      }

      if (name === 'fail') {
        baseState(st, 'fail', 5, 287, 174, 81, 8, 2, 1,
          { timber: 6, stone: 11, loam: 4, canopy: 0 }, 0);
        st.selected = 0;
        st.crystalSecondsLeft = 0;
        world.now = st.elapsed;

        // the crystal's last stand: sand spills where it stood
        world.setCrystalHealth(0);
        for (var i = 0; i < 12; i++) {
          var ox = cen + Math.floor(Math.random() * 5) - 2;
          var oz = cen + Math.floor(Math.random() * 5) - 2;
          world.place(ox, ch, oz, 'sand', world.now - 40 - i * 3);
        }
        clearTrees(world, 16, 26, 33, 34, ch, ch + 14);
        world.updateAging(world.now);
        FC.HUD.showResult('fail', st);
        placeCamera(camera, player, cen, ch + 4.2, cen + 6.5, cen, ch + 0.8, cen);
        game.freeCamera = true;
        return;
      }
    }
  };
})();
