// The horse occupies the same world as the walker; calling never teleports either.
function makeRide(player, trail, available = true) {
  const horse = {};
  let path, target, repath, sidestep;
  const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const close = (radius = 2.1) => distance(player, horse) <= radius && trail.direct(player, horse);
  const horseGround = (x, z) => trail.walkable(x, z, 0.47);

  // Check the chest and haunches as well as the saddle when turning in
  // tight spaces. Unlike a centre-only circle this also catches side swipes.
  function fits(x, z, angle) {
    const sx = Math.sin(angle),
      sz = Math.cos(angle);
    return (
      horseGround(x, z) &&
      trail.clear(x + sx * 0.71, z + sz * 0.71, 0.34) &&
      trail.clear(x - sx * 0.61, z - sz * 0.61, 0.36)
    );
  }
  function wideRoute(from, x, z) {
    // A valid standing pose beside a post may have no room to pivot. Walk
    // straight out of the tight spot first, checking the entire horse.
    let start = from;
    if (from.mounted && !trail.clear(from.x, from.z, 1.06)) {
      for (let i = 1; i <= 15; i++) {
        const a = from.x + Math.sin(from.angle) * i * 0.1;
        const b = from.z + Math.cos(from.angle) * i * 0.1;
        if (!fits(a, b, from.angle)) break;
        if (trail.clear(a, b, 1.06)) {
          start = { x: a, z: b };
          break;
        }
      }
    }
    // Keep a full turning circle through every bend. Taper only at an
    // endpoint already in a confined space, never merely because it is near.
    const tightStart = !trail.walkable(start.x, start.z, 1.06);
    const tightEnd = !trail.walkable(x, z, 1.06);
    const allowed = (a, b) => {
      let radius = 1.06;
      if (tightStart) radius = Math.min(radius, 0.47 + 0.28 * Math.hypot(a - start.x, b - start.z));
      if (tightEnd) radius = Math.min(radius, 0.47 + 0.28 * Math.hypot(a - x, b - z));
      return trail.walkable(a, b, radius);
    };
    const path = trail.route(start.x, start.z, x, z, allowed);
    if (path.length && start !== from) path.unshift(start);
    return path;
  }

  // A capsule along the horse's spine. The radius includes the walker's shoulders.
  // Return the nearest point on the axis so glancing hits slide along the flank.
  function overlap(x, z, body, radius = 0.79) {
    const dx = x - body.x,
      dz = z - body.z;
    if (dx * dx + dz * dz > 4) return null;
    const sx = Math.sin(body.angle),
      sz = Math.cos(body.angle);
    const along = Math.max(-0.64, Math.min(1.04, dx * sx + dz * sz));
    if ((dx - sx * along) ** 2 + (dz - sz * along) ** 2 >= radius ** 2) return null;
    return { x: body.x + sx * along, z: body.z + sz * along };
  }
  const contact = (x, z) => available && !player.mounted && overlap(x, z, horse);
  const walkable = (x, z) => (player.mounted ? horseGround(x, z) : !contact(x, z) && trail.walkable(x, z));
  // Planning samples are at most 10 cm apart. Pad the curved ends by 1 cm
  // (more than the 6.4 mm tangent gap) but allow a start already against the horse.
  const avoids = (x, z, body, from) => (x === from.x && z === from.z) || !overlap(x, z, body, 0.8);
  function route(x, z) {
    if (player.mounted) return wideRoute(player, x, z);
    if (!available) return trail.route(player.x, player.z, x, z, walkable);
    const allowed = (a, b) => avoids(a, b, horse, player) && trail.walkable(a, b);
    // A stop can be occupied by the horse. Approach its side instead of its centre.
    if (!avoids(x, z, horse, player)) return beside(horse, player, allowed);
    return trail.route(player.x, player.z, x, z, allowed);
  }
  function reset() {
    player.mounted = false;
    horse.bank = horse.pivot = 0;
    horse.backing = false;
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
      if (!horseGround(x, z) || !trail.route(x, z, 0, 18, horseGround).length) continue;
      Object.assign(horse, { x, z, angle: 2.06, speed: 0 });
      return;
    }
    Object.assign(horse, { x: 0, z: 18, angle: Math.PI, speed: 0 });
  }
  function beside(body, from, allowed) {
    for (const turn of [1, -1, 0.7, -0.7, 1.3, -1.3, 0, 2]) {
      const a = body.angle + (turn * Math.PI) / 2;
      const x = body.x + Math.sin(a) * 1.35,
        z = body.z + Math.cos(a) * 1.35;
      if (from === player && overlap(x, z, horse)) continue;
      if (!trail.direct(body, { x, z })) continue;
      const route =
        allowed === horseGround ? wideRoute(from, x, z) : trail.route(from.x, from.z, x, z, allowed);
      if (route.length && (from !== body || route.length === 1)) return route;
    }
    return [];
  }
  function approach(sideways = false) {
    target = { x: player.x, z: player.z };
    sidestep = sideways;
    repath = 0.45;
    if (sideways) {
      // A post can block mounting even when turning would hit the caller.
      // Keep the horse's heading fixed and plan the translation in reverse:
      // test its centre against the mirrored capsule anchored on the player.
      const keepOut = { ...target, angle: horse.angle + Math.PI };
      path = beside(player, horse, (x, z) => horseGround(x, z) && avoids(x, z, keepOut, horse));
      return;
    }
    path = beside(player, horse, horseGround);
    if (!path.length) path = trail.route(horse.x, horse.z, player.x, player.z, horseGround);
  }
  function interact() {
    if (player.h || player.v || player.jump?.stage === 'load') return 'airborne';
    if (player.mounted) {
      const spot = beside(player, player)[0];
      if (!spot) return 'blocked';
      Object.assign(player, spot, { speed: 0, mounted: false });
      horse.speed = horse.bank = horse.pivot = 0;
      horse.backing = false;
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
      const { x, z, angle, speed, bank, pivot, backing } = player;
      Object.assign(horse, { x, z, angle, speed, bank, pivot, backing });
      return;
    }
    const previousSpeed = horse.speed;
    horse.speed = 0;
    if (!path.length) return;
    repath -= dt;
    if (repath <= 0 && distance(player, target) > 1.1) approach();
    if (sidestep ? close() : close(1.38)) path = [];
    if (!path.length) return;
    const p = path[0],
      d = distance(horse, p);
    const turn = Math.atan2(p.x - horse.x, p.z - horse.z) - horse.angle;
    const speed = Math.min(
      sidestep ? 1.55 : 6.5,
      previousSpeed + dt * 9,
      distance(horse, player) * 1.55,
      Math.sqrt(18 * d) + 0.32,
    );
    const ratio = Math.min(1, (speed * dt) / Math.max(d, 1e-6));
    const next = {
      angle: sidestep
        ? horse.angle
        : horse.angle + Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-dt * 9)),
      x: horse.x + (p.x - horse.x) * ratio,
      z: horse.z + (p.z - horse.z) * ratio,
      speed,
    };
    // Test both the turn and translation before committing the horse's pose.
    if (!fits(next.x, next.z, next.angle) && fits(horse.x, horse.z, horse.angle)) {
      // At a tight shoulder the horse can sidestep without swinging its rump
      // into a post. Never accept a pose that clips a tree or wall.
      next.angle = horse.angle;
      if (!fits(next.x, next.z, next.angle)) {
        path = [];
        return;
      }
    }
    if (overlap(player.x, player.z, next)) {
      if (!sidestep && !close()) approach(true);
      else path = [];
      return;
    }
    Object.assign(horse, next);
    if (ratio === 1) path.shift();
  }
  reset();
  return {
    horse,
    walkable,
    fits,
    contact,
    route,
    reset,
    interact,
    step,
    get approaching() {
      return path.length > 0;
    },
    get action() {
      if (player.mounted) return 'Dismount';
      if (close()) return 'Mount';
      return path.length ? 'Approaching' : 'Call horse';
    },
  };
}
if (typeof module !== 'undefined') module.exports = makeRide;
