// The horse occupies the same world as the walker; calling never teleports either.
function makeRide(player, trail) {
  const horse = {};
  let path, target, repath;
  const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const close = (radius = 2.1) => distance(player, horse) <= radius && trail.direct(player, horse);
  function reset() {
    player.mounted = false;
    path = [];
    // Keep the horse in sight at the shoulder of the downhill track.
    for (const [x, z] of [
      [-2.9, 13.1],
      [-2.3, 13],
      [-4.7, 12],
      [-4, 11],
      [3, 12],
      [-2, 14],
    ]) {
      if (!trail.walkable(x, z) || !trail.route(x, z, 0, 18).length) continue;
      Object.assign(horse, { x, z, angle: 2.06, speed: 0 });
      return;
    }
    Object.assign(horse, { x: 0, z: 18, angle: Math.PI, speed: 0 });
  }
  function beside(body, from) {
    for (const turn of [1, -1, 0.7, -0.7, 1.3, -1.3, 0, 2]) {
      const a = body.angle + (turn * Math.PI) / 2;
      const x = body.x + Math.sin(a) * 1.35,
        z = body.z + Math.cos(a) * 1.35;
      if (!trail.direct(body, { x, z })) continue;
      const route = trail.route(from.x, from.z, x, z);
      if (route.length && (from !== body || route.length === 1)) return route;
    }
    return [];
  }
  function approach() {
    target = { x: player.x, z: player.z };
    path = beside(player, horse);
    if (!path.length) path = trail.route(horse.x, horse.z, player.x, player.z);
    repath = 0.45;
  }
  function interact() {
    if (player.h || player.v) return 'airborne';
    if (player.mounted) {
      const spot = beside(player, player)[0];
      if (!spot) return 'blocked';
      Object.assign(player, spot, { speed: 0, mounted: false });
      horse.speed = 0;
      return 'dismounted';
    }
    if (!close()) {
      approach();
      return path.length ? 'called' : 'blocked';
    }
    path = [];
    Object.assign(player, { x: horse.x, z: horse.z, angle: horse.angle, mounted: true, speed: 0 });
    return 'mounted';
  }
  function step(dt) {
    if (player.mounted) {
      const { x, z, angle, speed } = player;
      Object.assign(horse, { x, z, angle, speed });
      return;
    }
    horse.speed = 0;
    if (!path.length) return;
    repath -= dt;
    if (repath <= 0 && distance(player, target) > 1.1) approach();
    if (close(1.38)) path = [];
    if (!path.length) return;
    const p = path[0],
      d = distance(horse, p);
    const turn = Math.atan2(p.x - horse.x, p.z - horse.z) - horse.angle;
    horse.angle += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-dt * 9));
    horse.speed = Math.min(6.5, distance(horse, player) * 1.32);
    const ratio = Math.min(1, (horse.speed * dt) / Math.max(d, 1e-6));
    horse.x += (p.x - horse.x) * ratio;
    horse.z += (p.z - horse.z) * ratio;
    if (ratio === 1) path.shift();
  }
  reset();
  return {
    horse,
    reset,
    interact,
    step,
    get action() {
      if (player.mounted) return 'Dismount';
      if (close()) return 'Mount';
      return path.length ? 'Approaching' : 'Call horse';
    },
  };
}
if (typeof module !== 'undefined') module.exports = makeRide;
