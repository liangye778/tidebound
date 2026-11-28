/* Voxel picking: march a short ray from the eye and return the first solid
   cell plus the face it was entered through. */
(function () {
  var FC = window.FC;

  FC.pick = function (world, origin, dir, maxDist) {
    var step = 0.045;
    var px = origin.x, py = origin.y, pz = origin.z;
    var prev = { x: Math.floor(px), y: Math.floor(py), z: Math.floor(pz) };
    var t = 0;
    while (t < maxDist) {
      t += step;
      px = origin.x + dir.x * t;
      py = origin.y + dir.y * t;
      pz = origin.z + dir.z * t;
      var bx = Math.floor(px), by = Math.floor(py), bz = Math.floor(pz);
      if (bx === prev.x && by === prev.y && bz === prev.z) continue;
      if (world.solidAt(bx, by, bz)) {
        var b = world.get(bx, by, bz);
        if (!b) return null;
        return {
          x: bx, y: by, z: bz,
          nx: prev.x - bx, ny: prev.y - by, nz: prev.z - bz,
          type: b.type,
          block: b,
          dist: t
        };
      }
      prev = { x: bx, y: by, z: bz };
    }
    return null;
  };
})();
