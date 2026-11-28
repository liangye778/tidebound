/* FOSSILCRAFT — bootstrap, render loop, interaction and the crystal's fall. */
(function () {
  var FC = window.FC;
  var W = FC.WORLD;

  var game = {
    state: null,
    world: null,
    player: null,
    camera: null,
    scene: null,
    renderer: null,
    atlas: null,
    material: null,
    chunks: new Map(),
    particles: [],
    particleMats: {},
    freeCamera: false,
    shotMode: null,
    pick: null,
    nearest: null,
    keys: {},
    crystalGlow: null,
    frame: 0,
    readyFrames: 0
  };
  FC.game = game;

  var state = game.state = {
    mode: 'title',
    elapsed: 0,
    day: 1,
    crystalHealth: FC.CRYSTAL.max,
    crystalSecondsLeft: 0,
    blocksPlaced: 0,
    fossils: 0,
    shards: 0,
    amber: 0,
    inv: { timber: 0, stone: 0, loam: 0, canopy: 0 },
    selected: 0,
    score: 0,
    endangered: 0
  };

  var tmpV = new THREE.Vector3();
  var tmpDir = new THREE.Vector3();
  var eye = new THREE.Vector3();
  var clock = new THREE.Clock();
  var agingClock = 0;
  var hudClock = 0;
  var rebuildClock = 0;
  var warnClock = 0;
  var shotParam = null;

  function urlParam(name) {
    var m = new RegExp('[?&]' + name + '=([^&]+)').exec(window.location.search);
    return m ? decodeURIComponent(m[1]) : null;
  }

  function makeSeed() {
    var s = urlParam('seed');
    if (s) return parseInt(s, 10) >>> 0;
    return (Math.floor(Math.random() * 0xffffffff)) >>> 0;
  }

  function initThree() {
    var renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.setClearColor(0x000000, 0);
    document.getElementById('viewport').appendChild(renderer.domElement);
    game.renderer = renderer;

    var scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0xc3d6c6, 38, 92);
    game.scene = scene;

    var camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.08, 180);
    camera.position.set(24, 24, 40);
    game.camera = camera;

    var atlas = FC.Textures.makeAtlas();
    game.atlas = atlas;
    game.material = new THREE.MeshBasicMaterial({ map: atlas, vertexColors: true, fog: true });

    var glowTex = makeGlowTexture();
    var glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTex, color: 0x6ff5e0, transparent: true, opacity: 0.55,
      blending: THREE.AdditiveBlending, depthWrite: false
    }));
    glow.scale.set(5, 5, 1);
    scene.add(glow);
    game.crystalGlow = glow;

    // a landmark beam so the crystal can be found from across the vale
    var beam = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTex, color: 0x9dffe9, transparent: true, opacity: 0.26,
      blending: THREE.AdditiveBlending, depthWrite: false
    }));
    beam.scale.set(3.4, 34, 1);
    scene.add(beam);
    game.crystalBeam = beam;

    window.addEventListener('resize', function () {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    });
  }

  function makeGlowTexture() {
    var c = document.createElement('canvas');
    c.width = c.height = 128;
    var ctx = c.getContext('2d');
    var g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.25, 'rgba(255,255,255,.55)');
    g.addColorStop(0.6, 'rgba(255,255,255,.13)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    var tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    return tex;
  }

  function makeParticleMats() {
    var colors = { timber: 0x9c6a3a, stone: 0x8a9691, loam: 0x7a5a3a, sand: 0xd6b477, fossil: 0xd8c9a6, crystal: 0x6ff5e0, canopy: 0x54893c, amber: 0xffc75f };
    var geo = new THREE.BoxGeometry(0.13, 0.13, 0.13);
    game.particleGeo = geo;
    for (var k in colors) {
      game.particleMats[k] = new THREE.MeshBasicMaterial({ color: colors[k] });
    }
  }

  function spawnParticles(x, y, z, type, count) {
    if (!game.scene) return;
    var mat = game.particleMats[type] || game.particleMats.stone;
    count = count || 9;
    for (var i = 0; i < count; i++) {
      var mesh = new THREE.Mesh(game.particleGeo, mat);
      mesh.position.set(x + 0.5, y + 0.5, z + 0.5);
      mesh.userData.vx = (Math.random() - 0.5) * 4;
      mesh.userData.vy = 1.5 + Math.random() * 3.5;
      mesh.userData.vz = (Math.random() - 0.5) * 4;
      mesh.userData.life = 0.55 + Math.random() * 0.4;
      mesh.userData.max = mesh.userData.life;
      game.scene.add(mesh);
      game.particles.push(mesh);
    }
    if (game.particles.length > 120) {
      for (var j = 0; j < game.particles.length - 120; j++) {
        game.scene.remove(game.particles[j]);
      }
      game.particles.splice(0, game.particles.length - 120);
    }
  }

  function updateParticles(dt) {
    for (var i = game.particles.length - 1; i >= 0; i--) {
      var p = game.particles[i];
      p.userData.life -= dt;
      if (p.userData.life <= 0) {
        game.scene.remove(p);
        game.particles.splice(i, 1);
        continue;
      }
      p.userData.vy -= 9.8 * dt;
      p.position.x += p.userData.vx * dt;
      p.position.y += p.userData.vy * dt;
      p.position.z += p.userData.vz * dt;
      var s = Math.max(0.15, p.userData.life / p.userData.max);
      p.scale.setScalar(s);
      p.rotation.x += dt * 4;
      p.rotation.y += dt * 3;
    }
  }

  function resetState() {
    state.mode = 'title';
    state.elapsed = 0;
    state.day = 1;
    state.crystalHealth = FC.CRYSTAL.max;
    state.crystalSecondsLeft = 0;
    state.blocksPlaced = 0;
    state.fossils = 0;
    state.shards = 0;
    state.amber = 0;
    state.inv = { timber: 0, stone: 0, loam: 0, canopy: 0 };
    state.selected = 0;
    state.score = 0;
    state.endangered = 0;
  }

  function clearChunks() {
    game.chunks.forEach(function (mesh) {
      game.scene.remove(mesh);
      mesh.geometry.dispose();
    });
    game.chunks.clear();
  }

  function resetWorld(seed) {
    stopLocked();
    clearChunks();
    if (game.shotLabels) {
      game.shotLabels.forEach(function (s) { game.scene.remove(s); });
      game.shotLabels = null;
    }
    if (game.world) {
      game.world.placed = [];
    }
    var world = new FC.World(seed);
    world.onCrumble = function (x, y, z, type) {
      spawnParticles(x, y, z, type, 8);
      FC.Audio.play(type === 'stone' || type === 'sand' ? 'crack' : 'break');
    };
    world.onTransform = function (x, y, z, kind) {
      spawnParticles(x, y, z, kind === 'sand' ? 'sand' : 'stone', 5);
    };
    world.generate();
    game.world = world;
    world.now = state.elapsed;

    var spawnX = 24.5, spawnZ = 37.5;
    var ground = world.surfaceHeight(Math.floor(spawnX), Math.floor(spawnZ));
    game.player = new FC.Player(spawnX, ground + 0.15, spawnZ);
    var guard = 0;
    while (game.player.collides(world, spawnX, game.player.pos.y, spawnZ) && guard++ < 24) {
      game.player.pos.y += 1;
    }
    game.player.yaw = 0;
    game.player.pitch = -0.06;

    rebuildAllChunks();
    if (game.crystalGlow) {
      game.crystalGlow.position.set(24.5, (world.crystalY || 12) + 0.6, 24.5);
    }
    if (game.crystalBeam) {
      game.crystalBeam.position.set(24.5, (world.crystalY || 12) + 16, 24.5);
    }
    updateCrystalTiles();
  }

  function rebuildAllChunks() {
    var n = W.SX / W.CHUNK;
    for (var cx = 0; cx < n; cx++) {
      for (var cz = 0; cz < W.SZ / W.CHUNK; cz++) {
        game.world.dirty.add(cx + ',' + cz);
      }
    }
    rebuildDirty(true);
  }

  function rebuildDirty(force) {
    var dirty = game.world ? game.world.dirty : null;
    if (!dirty || dirty.size === 0) return;
    dirty.forEach(function (key) {
      var parts = key.split(',');
      var cx = parseInt(parts[0], 10), cz = parseInt(parts[1], 10);
      if (cx < 0 || cz < 0 || cx >= W.SX / W.CHUNK || cz >= W.SZ / W.CHUNK) return;
      var geo = FC.Mesher.build(game.world, cx, cz);
      var old = game.chunks.get(key);
      if (old) { game.scene.remove(old); old.geometry.dispose(); game.chunks.delete(key); }
      if (geo) {
        var mesh = new THREE.Mesh(geo, game.material);
        mesh.frustumCulled = true;
        game.scene.add(mesh);
        game.chunks.set(key, mesh);
      }
    });
    dirty.clear();
  }

  function updateCrystalTiles() {
    if (!game.world) return;
    game.world.setCrystalHealth(state.crystalHealth);
    if (game.crystalGlow) {
      var f = Math.max(0.06, state.crystalHealth / FC.CRYSTAL.max);
      var col = f > 0.5 ? 0x6ff5e0 : f > 0.25 ? 0xffc75f : 0xff7a4d;
      game.crystalGlow.material.opacity = 0.16 + 0.36 * f;
      game.crystalGlow.material.color.setHex(col);
      if (game.crystalBeam) {
        game.crystalBeam.material.color.setHex(col);
        game.crystalBeam.material.opacity = state.crystalHealth > 0 ? 0.1 + 0.2 * f : 0;
      }
    }
  }

  function crystalDecayRate() {
    var wards = game.world.wardCount();
    var cut = Math.min(FC.CRYSTAL.maxCut, wards * FC.CRYSTAL.wardCut);
    return FC.CRYSTAL.decay * (1 - cut);
  }

  function addScore() {
    state.score = state.blocksPlaced + state.fossils * 5 + Math.max(0, state.day - 1) * 10;
  }

  function nearestFossil() {
    if (!game.world || !game.player) return null;
    return game.world.nearestFossil(game.player.pos.x, game.player.pos.y, game.player.pos.z);
  }

  /* ---------- interaction ---------- */

  function toast(t) { FC.HUD.toast(t); }

  function breakBlock() {
    var p = game.pick;
    if (!p) return;
    if (p.type === 'crystal') { toast('The Core Crystal will not yield to a pick.'); FC.Audio.play('empty'); return; }
    var def = FC.BLOCKS[p.type];
    if (!def.breakable) { FC.Audio.play('empty'); return; }
    var type = game.world.breakBlock(p.x, p.y, p.z);
    if (!type) return;
    if (type === 'fossil') {
      state.fossils++;
      state.shards++;
      addScore();
      FC.Audio.play('fossil');
      toast('Fossil recovered. Shards: ' + state.shards + (state.shards >= 2 ? ' — press F to craft amber.' : ''));
    } else if (type === 'timber' || type === 'stone' || type === 'loam' || type === 'canopy') {
      state.inv[type] = (state.inv[type] || 0) + 1;
      FC.Audio.play('break');
    } else if (type === 'amber') {
      state.amber++;
      FC.Audio.play('coat');
    } else {
      FC.Audio.play('break');
    }
    game.world.dirty.add(Math.floor(p.x / W.CHUNK) + ',' + Math.floor(p.z / W.CHUNK));
  }

  function playerOccupiesCell(x, y, z) {
    var P = FC.PLAYER;
    var pl = game.player;
    return (pl.pos.x + P.halfWidth > x && pl.pos.x - P.halfWidth < x + 1 &&
      pl.pos.y + P.height > y && pl.pos.y < y + 1 &&
      pl.pos.z + P.halfWidth > z && pl.pos.z - P.halfWidth < z + 1);
  }

  function placeBlock() {
    var p = game.pick;
    if (!p) { toast('Aim at a block face to build.'); return; }
    var selectedKind = FC.HOTBAR[state.selected];

    if (selectedKind === 'amber') {
      if (state.amber <= 0) { toast('No amber. Craft it from 2 fossil shards (F).'); FC.Audio.play('empty'); return; }
      if (p.type === 'crystal') {
        state.amber--;
        state.crystalHealth = Math.min(FC.CRYSTAL.max, state.crystalHealth + FC.CRYSTAL.coatHeal);
        updateCrystalTiles();
        FC.Audio.play('coat');
        toast('Amber poured into the Core Crystal. +' + FC.CRYSTAL.coatHeal + ' integrity.');
        return;
      }
      if (p.block && !p.block.natural && FC.AGING[p.block.type]) {
        if (game.world.coat(p.x, p.y, p.z)) {
          state.amber--;
          FC.Audio.play('coat');
          toast('Amber binds the block. It will not age.');
        }
        return;
      }
      var ax = p.x + p.nx, ay = p.y + p.ny, az = p.z + p.nz;
      if (game.world.solidAt(ax, ay, az) || playerOccupiesCell(ax, ay, az)) return;
      if (game.world.place(ax, ay, az, 'amber')) {
        state.amber--;
        state.blocksPlaced++;
        addScore();
        FC.Audio.play('place');
        toast('Amber ward set. Nearby placed blocks are frozen.');
      }
      return;
    }

    var kind = selectedKind;
    if ((state.inv[kind] || 0) <= 0) {
      toast('No ' + FC.HOTBAR_LABEL[kind].toLowerCase() + ' in the pack. Mine some first.');
      FC.Audio.play('empty');
      return;
    }
    var bx = p.x + p.nx, by = p.y + p.ny, bz = p.z + p.nz;
    if (game.world.solidAt(bx, by, bz) || playerOccupiesCell(bx, by, bz)) return;
    if (game.world.place(bx, by, bz, kind)) {
      state.inv[kind]--;
      state.blocksPlaced++;
      addScore();
      FC.Audio.play('place');
    }
  }

  function craftAmber() {
    if (state.shards < 2) {
      toast('Amber needs 2 fossil shards. You hold ' + state.shards + '.');
      FC.Audio.play('empty');
      return;
    }
    state.shards -= 2;
    state.amber++;
    FC.Audio.play('craft');
    toast('Amber crafted. Right-click a placed block to freeze its age.');
  }

  /* ---------- simulation ---------- */

  function fail() {
    if (state.mode !== 'play') return;
    state.mode = 'fail';
    FC.HUD.showResult('fail', state);
    FC.HUD.setMode('fail');
    FC.Audio.play('fail');
    stopLocked();
  }

  function win() {
    if (state.mode !== 'play') return;
    state.mode = 'win';
    FC.HUD.showResult('win', state);
    FC.HUD.setMode('win');
    FC.Audio.play('win');
    stopLocked();
  }

  function updateSim(dt) {
    state.elapsed += dt;
    var day = 1 + Math.floor(state.elapsed / FC.DAY_SECONDS);
    if (day !== state.day) {
      state.day = day;
      addScore();
      FC.Audio.play('day');
      if (state.day <= FC.SURVIVE_DAYS + 1) {
        toast('Dawn of day ' + state.day + '. The vale holds.');
      }
    }

    if (state.elapsed > FC.CRYSTAL.grace) {
      var rate = crystalDecayRate();
      state.crystalHealth -= rate * dt;
      state.crystalSecondsLeft = state.crystalHealth / rate;
      if (state.crystalHealth <= 0) {
        state.crystalHealth = 0;
        updateCrystalTiles();
        fail();
      } else {
        updateCrystalTiles();
        if (state.crystalHealth < 40) FC.Audio.play('pulse');
      }
    } else {
      state.crystalSecondsLeft = (FC.CRYSTAL.max - 0) / FC.CRYSTAL.decay +
        (FC.CRYSTAL.grace - state.elapsed);
    }

    if (state.elapsed >= FC.SURVIVE_DAYS * FC.DAY_SECONDS && state.mode === 'play') {
      addScore();
      win();
      return;
    }

    game.world.updateAging(state.elapsed);
    state.endangered = game.world.endangered();
  }

  function updateCamera() {
    var cam = game.camera;
    if (game.freeCamera) return;
    var pl = game.player;
    cam.position.set(pl.pos.x, pl.pos.y + FC.PLAYER.eye, pl.pos.z);
    cam.rotation.set(pl.pitch, pl.yaw, 0, 'YXZ');
  }

  function updateInteraction() {
    if (!game.player || !game.world) return;
    game.player.eyePosition(eye);
    game.player.lookDir(tmpDir);
    game.pick = FC.pick(game.world, eye, tmpDir, FC.PLAYER.reach);
    game.nearest = nearestFossil();
    FC.HUD.hit(game.pick);
  }

  function loop() {
    requestAnimationFrame(loop);
    var raw = clock.getDelta();
    var dt = Math.min(raw, 0.05);
    game.frame++;

    if (!game.state || !game.world) return;

    var simDt = (state.mode === 'play' && !game.shotMode) ? dt : 0;
    if (simDt > 0) {
      game.player.update(dt, game.world, game.keys, true);
      updateSim(dt);
    }
    updateCamera();

    agingClock += dt;
    if (agingClock > 0.2) {
      agingClock = 0;
      if (!game.shotMode && game.world) game.world.updateAging(state.elapsed);
    }

    rebuildClock += dt;
    if (rebuildClock > 0.1) {
      rebuildClock = 0;
      rebuildDirty();
    }

    hudClock += dt;
    if (hudClock > 0.1) {
      hudClock = 0;
      updateInteraction();
      FC.HUD.update(state, game.world, game.player, game.nearest, game.pick);
    }

    updateParticles(dt);
    game.renderer.render(game.scene, game.camera);

    if (shotParam && game.readyFrames < 8) {
      game.readyFrames++;
      if (game.readyFrames === 8) window.__shotReady = true;
    }
  }

  /* ---------- pointer lock and input ---------- */

  var pausedByLock = false;

  function startLocked() {
    if (game.shotMode) return;
    var canvas = game.renderer.domElement;
    if (canvas.requestPointerLock) canvas.requestPointerLock();
  }

  function stopLocked() {
    if (document.pointerLockElement) {
      pausedByLock = false;
      document.exitPointerLock();
    }
  }

  function setMode(mode) {
    state.mode = mode;
    FC.HUD.setMode(mode);
  }

  function startRun() {
    FC.Audio.resume();
    if (game.state.mode === 'title' || game.state.mode === 'pause' || game.state.mode === 'fail' || game.state.mode === 'win') {
      setMode('play');
    }
    startLocked();
  }

  function newRun() {
    var seed = makeSeed();
    resetState();
    resetWorld(seed);
    FC.HUD.setMode('play');
    state.mode = 'play';
    FC.Audio.resume();
    startLocked();
    toast('Find the bones. Craft amber. Guard the crystal.');
  }

  function bindInput() {
    var canvas = game.renderer.domElement;

    window.addEventListener('keydown', function (e) {
      if (e.code === 'Escape') {
        if (state.mode === 'play') {
          pausedByLock = true;
          setMode('pause');
          stopLocked();
        } else if (state.mode === 'pause') {
          startRun();
        }
        return;
      }
      if (state.mode !== 'play') return;
      game.keys[e.code] = true;
      if (e.code === 'Space') e.preventDefault();
      if (e.code === 'KeyF') craftAmber();
      if (/^Digit[1-5]$/.test(e.code)) {
        state.selected = parseInt(e.code.slice(5), 10) - 1;
        FC.Audio.play('place');
      }
    });

    window.addEventListener('keyup', function (e) {
      game.keys[e.code] = false;
    });

    var dragLook = false;
    var dragStart = { x: 0, y: 0 };
    var dragTravel = 0;

    canvas.addEventListener('mousedown', function (e) {
      if (state.mode !== 'play') return;
      if (document.pointerLockElement === canvas) {
        e.preventDefault();
        if (e.button === 0) breakBlock();
        if (e.button === 2) placeBlock();
        return;
      }
      // Pointer lock refused (some file:// contexts): drag to look and click
      // to act, so the vale is always playable.
      dragLook = true;
      dragTravel = 0;
      dragStart.x = e.clientX;
      dragStart.y = e.clientY;
      startLocked();
      e.preventDefault();
    });

    window.addEventListener('mouseup', function (e) {
      if (!dragLook) return;
      dragLook = false;
      if (document.pointerLockElement === canvas) return;
      if (dragTravel < 7) {
        if (e.button === 0) breakBlock();
        if (e.button === 2) placeBlock();
      }
    });

    window.addEventListener('contextmenu', function (e) { e.preventDefault(); });

    document.addEventListener('mousemove', function (e) {
      if (state.mode !== 'play') return;
      var locked = document.pointerLockElement === canvas;
      if (!locked && !dragLook) return;
      if (!locked) dragTravel += Math.abs(e.movementX || 0) + Math.abs(e.movementY || 0);
      game.player.yaw -= (e.movementX || 0) * 0.0022;
      game.player.pitch -= (e.movementY || 0) * 0.0022;
      var lim = Math.PI / 2 - 0.02;
      if (game.player.pitch > lim) game.player.pitch = lim;
      if (game.player.pitch < -lim) game.player.pitch = -lim;
    });

    document.addEventListener('pointerlockchange', function () {
      if (state.mode === 'play' && !document.pointerLockElement && !game.shotMode) {
        setMode('pause');
      }
    });

    window.addEventListener('wheel', function (e) {
      if (state.mode !== 'play') return;
      state.selected = (state.selected + (e.deltaY > 0 ? 1 : -1) + FC.HOTBAR.length) % FC.HOTBAR.length;
    }, { passive: true });

    document.getElementById('startBtn').addEventListener('click', startRun);
    document.getElementById('resumeBtn').addEventListener('click', startRun);
    document.getElementById('pauseRestartBtn').addEventListener('click', newRun);
    document.getElementById('failRestartBtn').addEventListener('click', newRun);
    document.getElementById('winRestartBtn').addEventListener('click', newRun);
  }

  /* ---------- boot ---------- */

  function boot() {
    initThree();
    makeParticleMats();
    FC.HUD.init();
    bindInput();

    var seed = makeSeed();
    resetWorld(seed);

    shotParam = urlParam('shot');
    if (shotParam) {
      game.shotMode = shotParam;
      if (FC.Shots.names.indexOf(shotParam) !== -1) {
        FC.Shots.apply(shotParam, game);
        game.world.now = state.elapsed;
        game.world.updateAging(state.elapsed);
        state.endangered = game.world.endangered();
        updateCrystalTiles();
        rebuildDirty(true);
        FC.HUD.setMode(state.mode);
        FC.HUD.update(state, game.world, game.player, nearestFossil(), null);
      }
    } else {
      FC.HUD.setMode('title');
    }

    updateCamera();
    clock.start();
    loop();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
