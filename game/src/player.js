/* First-person body: yaw/pitch look, WASD walk, gravity and jump, and an
   axis-separated AABB against the voxel grid. */
(function () {
  var FC = window.FC;
  var P = FC.PLAYER;

  function Player(x, y, z) {
    this.pos = new THREE.Vector3(x, y, z);
    this.vel = new THREE.Vector3();
    this.yaw = 0;
    this.pitch = 0;
    this.onGround = false;
  }

  Player.prototype.eyePosition = function (out) {
    out = out || new THREE.Vector3();
    return out.set(this.pos.x, this.pos.y + P.eye, this.pos.z);
  };

  Player.prototype.lookDir = function (out) {
    out = out || new THREE.Vector3();
    var cp = Math.cos(this.pitch);
    out.set(
      -Math.sin(this.yaw) * cp,
      Math.sin(this.pitch),
      -Math.cos(this.yaw) * cp
    );
    return out;
  };

  Player.prototype.collides = function (world, x, y, z) {
    var hw = P.halfWidth;
    var minX = x - hw, maxX = x + hw;
    var minY = y + 0.001, maxY = y + P.height;
    var minZ = z - hw, maxZ = z + hw;
    var ix0 = Math.floor(minX), ix1 = Math.ceil(maxX) - 1;
    var iy0 = Math.floor(minY), iy1 = Math.ceil(maxY) - 1;
    var iz0 = Math.floor(minZ), iz1 = Math.ceil(maxZ) - 1;
    for (var iy = iy0; iy <= iy1; iy++) {
      for (var ix = ix0; ix <= ix1; ix++) {
        for (var iz = iz0; iz <= iz1; iz++) {
          if (world.solidAt(ix, iy, iz)) return true;
        }
      }
    }
    return false;
  };

  Player.prototype.update = function (dt, world, keys, active) {
    var forward = 0, strafe = 0;
    if (active) {
      if (keys['KeyW'] || keys['ArrowUp']) forward += 1;
      if (keys['KeyS'] || keys['ArrowDown']) forward -= 1;
      if (keys['KeyD'] || keys['ArrowRight']) strafe += 1;
      if (keys['KeyA'] || keys['ArrowLeft']) strafe -= 1;
    }
    var len = Math.hypot(forward, strafe);
    if (len > 0) { forward /= len; strafe /= len; }

    var speed = (keys['ShiftLeft'] || keys['ShiftRight']) ? P.sprint : P.speed;
    var sinY = Math.sin(this.yaw), cosY = Math.cos(this.yaw);
    // yaw 0 looks toward -z
    var wishX = (-sinY * forward + cosY * strafe) * speed;
    var wishZ = (-cosY * forward - sinY * strafe) * speed;

    var accel = this.onGround ? 14 : 5;
    var blend = Math.min(1, accel * dt);
    this.vel.x += (wishX - this.vel.x) * blend;
    this.vel.z += (wishZ - this.vel.z) * blend;

    if (active && keys['Space'] && this.onGround) {
      this.vel.y = P.jump;
      this.onGround = false;
    }
    this.vel.y -= P.gravity * dt;
    if (this.vel.y < -30) this.vel.y = -30;

    var dx = this.vel.x * dt, dy = this.vel.y * dt, dz = this.vel.z * dt;
    var steps = Math.max(1, Math.ceil(Math.hypot(dx, dy, dz) / 0.07));
    var sx = dx / steps, sy = dy / steps, sz = dz / steps;
    var landed = false;

    for (var i = 0; i < steps; i++) {
      if (sx !== 0) {
        if (this.collides(world, this.pos.x + sx, this.pos.y, this.pos.z)) { sx = 0; this.vel.x = 0; }
        else this.pos.x += sx;
      }
      if (sz !== 0) {
        if (this.collides(world, this.pos.x, this.pos.y, this.pos.z + sz)) { sz = 0; this.vel.z = 0; }
        else this.pos.z += sz;
      }
      if (sy !== 0) {
        if (this.collides(world, this.pos.x, this.pos.y + sy, this.pos.z)) {
          if (sy < 0) landed = true;
          sy = 0;
          this.vel.y = 0;
        } else {
          this.pos.y += sy;
        }
      }
    }

    this.onGround = landed || this.collides(world, this.pos.x, this.pos.y - 0.08, this.pos.z);
    if (this.onGround && this.vel.y < 0) this.vel.y = 0;

    // never leave the vale
    if (this.pos.x < 0.6) this.pos.x = 0.6;
    if (this.pos.x > FC.WORLD.SX - 0.6) this.pos.x = FC.WORLD.SX - 0.6;
    if (this.pos.z < 0.6) this.pos.z = 0.6;
    if (this.pos.z > FC.WORLD.SZ - 0.6) this.pos.z = FC.WORLD.SZ - 0.6;
    if (this.pos.y < -8) this.pos.y = 24;
  };

  FC.Player = Player;
})();
