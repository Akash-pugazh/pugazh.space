// Metres, seconds, radians. Input and rendering can run at different rates;
// all motion, including a summoned horse, advances on the same 120 Hz clock.
function makeMotion(player, trail, ride, cue) {
  const dt = 1 / 120,
    gravity = 9.81;
  const { abs, atan2, cos, sin, hypot, min, max, sqrt } = Math;
  const clamp = (v, lo, hi) => max(lo, min(hi, v));
  const jump = (player.jump = { stage: 'ground', age: 0, drive: 0, impact: 0, duration: 0 });
  let vx = 0,
    vz = 0,
    credit = 0,
    crossing = 0,
    buffer = 0;

  function stop() {
    credit = buffer = player.bank = player.pivot = 0;
    // Clear input on pause, but don't kill the momentum of a jump in flight.
    if (!player.h && !player.v) {
      vx = vz = crossing = player.speed = 0;
      player.backing = false;
      jump.stage = 'ground';
    }
  }
  function prepare() {
    // A buffered jump pushes out of the current crouch instead of snapping
    // upright for a frame and immediately bending the knees again.
    jump.rebound = jump.stage === 'land' ? jump.age / jump.duration : 0;
    jump.stage = 'load';
    jump.age = 0;
    jump.drive = min(1, player.speed / 4.8);
    jump.duration = 0.15 - 0.05 * jump.drive;
    player.whistle = 0;
    buffer = 0;
  }
  function requestJump() {
    if (player.mounted) return;
    if (jump.stage === 'ground') prepare();
    else if (jump.stage === 'land' || player.v < 0) buffer = 0.14;
  }
  function vertical(rise) {
    jump.age += dt;
    if (jump.stage === 'load' && jump.age >= jump.duration - 1e-8) {
      jump.stage = 'air';
      jump.age = 0;
      player.v = 3.02 + 0.42 * jump.drive + clamp(rise / dt, -1.05, 2.45);
      cue('launch', jump.drive);
    } else if (jump.stage === 'air') {
      // h is clearance for rendering, not a spring attached to the terrain.
      // Subtract the change in support height to keep the arc in world space.
      player.h += player.v * dt - (gravity * dt * dt) / 2 - rise;
      player.v -= gravity * dt;
      if (player.h <= 0) {
        jump.impact = clamp((rise / dt - player.v) / 4, 0.45, 1.45);
        jump.stage = 'land';
        jump.age = 0;
        jump.duration = 0.24 + 0.06 * jump.impact - 0.06 * jump.drive;
        player.v = player.h = 0;
        cue('land', jump.impact);
      }
    } else if (jump.stage === 'land') {
      if (buffer > 0 && jump.age >= 0.075) prepare();
      else if (jump.age >= jump.duration) jump.stage = 'ground';
    }
    // Once the press makes it to contact, keep it through impact absorption.
    if (jump.stage !== 'land') buffer = max(0, buffer - dt);
  }

  // Before leaving clear ground above a low obstacle, check the whole
  // remaining crossing in world space. Only commit if both boots can get
  // past it before touchdown. Walls, trees and the horse stay solid.
  function crossingSteps(dx, dz) {
    if (ride.approaching || hypot(dx, dz) < 0.005) return 0;
    const y = trail.floor(player.x, player.z) + player.h;
    for (let i = 1; i <= 120; i++) {
      const x = player.x + dx * i,
        z = player.z + dz * i;
      if (ride.contact(x, z)) return 0;
      if (trail.walkable(x, z)) return i;
      const t = dt * i;
      const soles = y + player.v * t - (gravity * t * t) / 2 - 0.06;
      if (soles <= trail.floor(x, z) || !trail.walkable(x, z, 0.29, soles)) return 0;
    }
    return 0;
  }

  // A substep is at most 6.9 cm. Bisect a blocked step, keep the tangent
  // component and check it against the next contact (e.g. the corner of a hut).
  function move(dx, dz, routed) {
    const free = player.mounted ? (x, z) => ride.fits(x, z, player.angle) : ride.walkable;
    for (let pass = 0; pass < 2; pass++) {
      const { x, z } = player;
      const open = free(x + dx, z + dz);
      if (!open && !crossing && !pass && !routed && jump.stage === 'air') crossing = crossingSteps(dx, dz);
      if (open || crossing) {
        if (crossing) crossing--;
        player.x += dx;
        player.z += dz;
        return;
      }
      if (routed) return { x: x + dx, z: z + dz };
      let a = 0,
        b = 1;
      for (let i = 0; i < 7; i++) {
        const t = (a + b) * 0.5;
        if (free(x + dx * t, z + dz * t)) a = t;
        else b = t;
      }
      player.x += a * dx;
      player.z += a * dz;
      const px = x + b * dx,
        pz = z + b * dz;
      const hit = ride.contact(px, pz);
      const n = hit ? { x: px - hit.x, z: pz - hit.z } : trail.normal(px, pz, player.mounted ? 0.47 : 0.29);
      if (!n) break;
      const dot = dx * n.x + dz * n.z;
      if (dot >= 0) break;
      const inward = dot / (n.x * n.x + n.z * n.z);
      dx = (dx - inward * n.x) * (1 - a);
      dz = (dz - inward * n.z) * (1 - a);
      if (hypot(dx, dz) < 1e-6) break;
    }
  }

  // Keyboard and stick steer the body, never the lagging camera. Only a
  // chart or point-and-walk route supplies a target in world coordinates.
  function turnBody(input, running, air) {
    const { mounted, angle, x, z } = player;
    let delta,
      pivot = false;
    if (input.route) {
      const heading = air && running > 0.5 ? atan2(vx, vz) : atan2(input.x, input.z);
      const error = atan2(sin(heading - angle), cos(heading - angle));
      const limit = (4.8 * dt) / (1 + (mounted ? 0.24 : 0.06) * running);
      const requested = air ? error * (1 - Math.exp(-dt * 2.5)) : error;
      delta = clamp(requested, -limit, limit);
      pivot = abs(error) > (mounted ? limit + 0.001 : 0.35);
    } else {
      const rate = mounted ? 2.25 / (1 + 0.13 * running) : 2.7 / (1 + 0.053 * running);
      delta = -(input.steer || 0) * (air ? 0.72 : rate) * dt;
    }
    if (mounted && delta && !ride.fits(x, z, angle + delta)) {
      if (input.route) return 'blocked';
      delta = 0;
    }
    player.angle += delta;
    const bank = mounted ? (-delta / dt) * running * 0.009 : 0;
    player.bank += (bank - player.bank) * (1 - Math.exp(-dt * 8));
    // Keep the boots/hooves stepping during a pivot without inventing travel.
    player.pivot = air ? 0 : min(1.5, abs(delta / dt) * (mounted ? 0.46 : 0.29));
    return pivot ? 'pivot' : 'move';
  }

  function step(input) {
    const { route, sprint, forward = 0 } = input;
    const { x, z, mounted } = player;
    const air = jump.stage === 'air';
    const floor = trail.floor(x, z),
      running = hypot(vx, vz);
    const turn = turnBody(input, running, air);
    if (turn === 'blocked') return { x, z };

    const len = route ? hypot(input.x, input.z) : abs(forward);
    const ux = route && len ? input.x / len : sin(player.angle);
    const uz = route && len ? input.z / len : cos(player.angle);
    const direction = forward < 0 ? -1 : 1;
    const grade =
      len && !air ? (trail.floor(x + ux * 0.32 * direction, z + uz * 0.32 * direction) - floor) / 0.32 : 0;
    const grip = trail.pathDistance(x, z) < 1.22 ? 1 : 0.88;
    let speed = mounted ? 4.4 : 1.7;
    if (route) speed = mounted ? 6.6 : 2.65;
    if (sprint) speed = mounted ? 8.2 : 4.8;
    if (forward < 0) speed = mounted ? 1.45 : 1.12;
    const pace = route ? 1 : forward;
    const target = (speed * pace * (1 - 0.18 * clamp(grade, 0, 1))) / hypot(1, grade);
    const brake = (mounted ? 9 : 22) * grip;
    if (route && !air) {
      // Brake into each waypoint and turn before starting the next leg.
      const travel =
        turn === 'pivot'
          ? 0
          : min(len / dt, target, sqrt(2 * brake * len), running + (mounted ? 7 : 16) * dt);
      vx = ux * travel;
      vz = uz * travel;
    } else if (mounted) {
      const along = vx * ux + vz * uz;
      const accel = abs(target) < abs(along) || target * along < 0 ? brake : 7 * grip;
      const travel = along + clamp(target - along, -accel * dt, accel * dt);
      vx = ux * travel;
      vz = uz * travel;
    } else if (!air || (len && !crossing)) {
      const dx = ux * target - vx,
        dz = uz * target - vz;
      const groundAccel = abs(target) < running ? brake : 18 * grip;
      const accel = air ? 2.35 : groundAccel;
      const f = min(1, (accel * dt) / max(hypot(dx, dz), 1e-8));
      vx += dx * f;
      vz += dz * f;
    }
    const blocked = (vx || vz) && move(vx * dt, vz * dt, route);
    vx = (player.x - x) / dt;
    vz = (player.z - z) / dt;
    player.backing = !route && vx * ux + vz * uz < -0.01;
    const rise = trail.floor(player.x, player.z) - floor;
    player.speed = hypot(vx, vz, air ? 0 : rise / dt);
    vertical(rise);
    return blocked;
  }
  function advance(elapsed, read, obstructed) {
    credit += clamp(elapsed, 0, 0.1);
    while (credit + 1e-9 >= dt) {
      credit -= dt;
      const input = read();
      if (!input) break;
      const hit = step(input);
      if (hit) obstructed(hit);
      ride.step(dt);
    }
  }
  stop();
  return { advance, jump: requestJump, stop };
}
if (typeof module !== 'undefined') module.exports = makeMotion;
