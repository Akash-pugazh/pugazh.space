const { test } = require('node:test');
const assert = require('node:assert/strict');
const makeTrail = require('../trail');
const makeRide = require('../ride');
const makeMotion = require('../motion');

const sprint = { forward: 1, sprint: true };
const still = { forward: 0 };
function setup(grade = 0) {
  const trail = makeTrail();
  trail.floor = (_x, z) => 10 + (18 - z) * grade;
  const p = { x: 0, z: 18, h: 0, v: 0, speed: 0, angle: Math.PI };
  const ride = makeRide(p, trail),
    events = [];
  const motion = makeMotion(p, trail, ride, (...args) => events.push(args));
  const tick = (input = still, dt = 1 / 120) => motion.advance(dt, () => input);
  return { trail, p, ride, motion, events, tick };
}

test('jump has anticipation, one physical arc, contact and recovery at all frame rates', () => {
  const traces = [];
  for (const fps of [30, 60, 120]) {
    const { p, tick, motion, events } = setup();
    motion.jump();
    const trace = [];
    for (let i = 1; i <= fps * 1.2; i++) {
      tick(still, 1 / fps);
      if (i % (fps / 30) === 0) trace.push([p.h, p.v, p.jump.stage]);
      if (i === fps / 2) motion.jump(); // no double jump
    }
    assert.equal(trace[0][2], 'load');
    const apex = Math.max(...trace.map(([height]) => height));
    assert.ok(apex > 0.37 && apex < 0.65, `standing apex ${apex}`);
    assert.ok(trace.some(([h, , s]) => s === 'land' && h === 0));
    assert.deepEqual(
      events.map(([name]) => name),
      ['launch', 'land'],
    );
    assert.equal(p.jump.stage, 'ground');
    assert.equal(p.h, 0);
    traces.push(trace);
  }
  assert.deepEqual(traces[0], traces[1]);
  assert.deepEqual(traces[0], traces[2]);
});

test('airborne feet follow a world-space parabola and carry momentum after input release', () => {
  for (const grade of [-0.44, 0.44]) {
    const { p, tick, motion, trail, events } = setup(grade);
    for (let i = 0; i < 40; i++) tick(sprint);
    motion.jump();
    for (let i = 0; i < 22 && p.jump.stage !== 'air'; i++) tick(sprint);
    assert.equal(p.jump.stage, 'air');
    const y = trail.floor(p.x, p.z) + p.h,
      v = p.v,
      z = p.z;
    for (let i = 0; i < 24; i++) tick(i < 12 ? still : { forward: -1 });
    assert.ok(z - p.z > 0.57, `air brake or instant turn: ${z - p.z}`);
    assert.ok(Math.abs(trail.floor(p.x, p.z) + p.h - (y + v * 0.2 - (9.81 * 0.2 * 0.2) / 2)) < 1e-6);
    for (let i = 0; i < 150; i++) tick();
    assert.equal(p.h, 0);
    assert.equal(events.filter(([id]) => id === 'land').length, 1);
  }
});

test('turning back in flight cannot spin a running jump away from its momentum', () => {
  const { p, motion, tick } = setup();
  for (let i = 0; i < 60; i++) tick(sprint);
  motion.jump();
  for (let i = 0; i < 15; i++) tick(sprint);
  const launch = p.z;
  for (let i = 0; i < 48; i++) tick({ forward: -1, steer: 1 });
  assert.ok(p.h > 0 && p.z < launch - 1.5);
  assert.ok(Math.abs(p.angle - Math.PI) < 0.5, 'facing backwards while still travelling forwards');
});

test('a press just before landing is buffered through impact, not applied in the air', () => {
  const { motion, p, tick, events } = setup();
  motion.jump();
  for (let i = 0; i < 120; i++) {
    tick();
    // About 0.1 seconds left in flight, plus the time spent absorbing impact.
    if (p.v < -1.8 && p.h < 0.26) {
      motion.jump();
      break;
    }
  }
  assert.ok(p.v < 0);
  for (let i = 0; i < 160; i++) tick();
  assert.deepEqual(
    events.map(([id]) => id),
    ['launch', 'land', 'launch', 'land'],
  );
});

test('a running jump clears a low stone only if the entire arc and exit are clear', () => {
  for (const [height, distance, crosses] of [
    [0.22, 2.1, true],
    [0.22, 3.55, false],
    [1.1, 2.1, false],
  ]) {
    const { p, trail, tick, motion } = setup();
    for (let i = 0; i < 60; i++) tick(sprint);
    const z = p.z - distance;
    trail.obstacles.push({ x: 0, z, r: 0.32, top: 10 + height });
    assert.ok(!trail.walkable(0, z));
    motion.jump();
    for (let i = 0; i < 130; i++) {
      tick(sprint);
      if (Math.abs(p.z - z) < 0.61) assert.ok(p.h > height, 'feet inside rock');
    }
    assert.equal(p.h, 0);
    assert.ok(trail.walkable(p.x, p.z), 'landed inside the rock');
    assert.equal(p.z < z - 0.61, crosses, `stone ${height} m high at ${distance} m`);
  }
});

test('pausing mid-flight preserves the arc without replaying paused time', () => {
  const { p, tick, motion } = setup();
  for (let i = 0; i < 50; i++) tick(sprint);
  motion.jump();
  for (let i = 0; i < 32; i++) tick(sprint);
  const { z, h, v } = p;
  motion.stop();
  tick(still, 1 / 30);
  assert.ok(Math.abs(p.z - (z - 4.8 / 30)) < 1e-6);
  assert.ok(Math.abs(p.h - (h + v / 30 - 9.81 / 1800)) < 1e-6);
});

test('acceleration, uphill effort and braking affect distance; pause cannot replay stale velocity', () => {
  const flat = setup(),
    hill = setup(0.72);
  for (let i = 0; i < 80; i++) {
    flat.tick(sprint);
    hill.tick(sprint);
  }
  assert.ok(hill.p.z - flat.p.z > 0.25);
  const start = flat.p.z;
  for (let i = 0; i < 45; i++) flat.tick();
  assert.ok(start - flat.p.z > 0.1 && start - flat.p.z < 0.75);
  assert.equal(flat.p.speed, 0);
  flat.tick(sprint);
  flat.motion.stop();
  const end = flat.p.z;
  flat.tick(still, 3);
  assert.equal(flat.p.z, end);
});

test('glancing contact preserves tangent velocity and a second obstacle stops the slide', () => {
  const { trail, p, tick } = setup();
  trail.obstacles.push({ x: 0.2, z: 16, r: 0.65 }, { x: -2, z: 15.7, r: 0.78 });
  for (let i = 0; i < 105; i++) {
    tick(sprint);
    assert.ok(trail.walkable(p.x, p.z));
  }
  assert.ok(p.x < -0.48);
});

test('steering changes heading, then forward keeps that course at every frame rate', () => {
  for (const mounted of [false, true]) {
    const results = [];
    for (const fps of [30, 60, 120]) {
      const { p, tick } = setup();
      p.mounted = mounted;
      for (let i = 0; i < fps / 2; i++) tick({ steer: 1 }, 1 / fps);
      assert.equal(p.x, 0, 'turning in place should not move the player');
      assert.equal(p.z, 18);
      assert.ok(p.angle < Math.PI - 0.8 && p.angle > Math.PI - 1.7, 'turn right in place');
      const before = p.angle;
      for (let i = 0; i < fps / 5; i++) tick({ steer: 1, forward: 1 }, 1 / fps);
      const heading = p.angle;
      assert.ok(heading < before - 0.2, 'continue turning while moving');
      for (let i = 0; i < fps / 2; i++) tick({ forward: 1 }, 1 / fps);
      assert.ok(p.x > 0.9 && Math.abs(p.angle - heading) < 1e-6, 'releasing steer must not undo the turn');
      results.push([p.x, p.z, p.angle]);
    }
    assert.deepEqual(results[0], results[1]);
    assert.deepEqual(results[1], results[2]);
  }
});

test('backing up keeps the same view direction and brakes before changing direction', () => {
  for (const mounted of [false, true]) {
    const { p, tick } = setup();
    p.mounted = mounted;
    for (let i = 0; i < 70; i++) tick(sprint);
    const z = p.z;
    for (let i = 0; i < 6; i++) tick({ forward: -1 });
    assert.ok(p.z < z, 'cannot reverse instantly');
    for (let i = 0; i < 110; i++) tick({ forward: -1, sprint: true });
    assert.equal(p.angle, Math.PI);
    assert.equal(p.backing, true);
    assert.ok(p.speed > 0.6 && p.speed < 1.8, 'backing up uses a walk, never a gallop');
    const back = p.z;
    tick({ forward: -1 });
    assert.ok(p.z > back);
  }
});

test('mounted steering has inertia, no sideways gallop, and no jump', () => {
  const { p, tick, motion, events } = setup();
  p.mounted = true;
  for (let i = 0; i < 120; i++) tick(sprint);
  const { x, z, angle } = p;
  motion.jump();
  for (let i = 0; i < 12; i++) tick({ forward: 1, steer: 1, sprint: true });
  assert.ok(Math.abs(p.angle - angle) < 0.36);
  assert.ok(Math.abs(p.x - x) < 0.2 && z - p.z > 0.4);
  assert.equal(p.h, 0);
  assert.deepEqual(events, []);
});

test('steep ground blocks manual and routed movement; camera uses the mesh and a near-plane margin', () => {
  const { trail } = setup();
  trail.floor = (x) => 10 + 2 * Math.max(0, x);
  assert.equal(trail.walkable(1, 18), false);
  assert.deepEqual(trail.route(-1, 18, 1, 18), []);
  assert.ok(trail.boom(-1, 11, 18, 1, 0, 0, 4) < 1.5);
  trail.floor = () => 1;
  trail.obstacles.push({ x: 0.38, z: 16, r: 0.18 });
  assert.ok(trail.boom(0, 2, 18, 0, 0, -1, 4) < 2);
});

test('a waypoint behind the character starts with a pivot, not a backwards sprint', () => {
  for (const mounted of [false, true]) {
    const { p, tick } = setup();
    p.mounted = mounted;
    for (let i = 0; i < 360 && p.z < 21.999; i++) {
      const before = p.angle;
      tick({ x: 0, z: 22 - p.z, route: true });
      assert.ok(Math.abs(p.angle - before) < 0.05, 'auto turn snapped');
      assert.ok(p.pivot <= 1.65, 'pivot animated as a sprint');
      if (Math.cos(p.angle) < 0) assert.equal(p.z, 18);
    }
    assert.ok(Math.abs(p.z - 22) < 0.001, 'route did not finish');
  }
});

test('the horse can leave its original hitch and reach the overlook without turning through the sign', () => {
  const { ride, p, motion, trail } = setup();
  trail.obstacles.push({ x: -3.31, z: 14, r: 0.15 });
  Object.assign(p, { x: -2, z: 14 });
  assert.equal(ride.interact(), 'mounted');
  const route = ride.route(-4, 5);
  assert.ok(route.length);
  for (let i = 0; i < 900 && route.length; i++) {
    const { x, z } = route[0];
    const input = { x: x - p.x, z: z - p.z, route: true };
    motion.advance(
      1 / 120,
      () => input,
      () => assert.fail('mounted route cancelled at the sign'),
    );
    assert.ok(ride.fits(p.x, p.z, p.angle), 'horse clipped the sign');
    if (Math.hypot(x - p.x, z - p.z) < 0.001) route.shift();
  }
  assert.ok(Math.hypot(p.x + 4, p.z - 5) < 0.001, 'did not reach the overlook');
});

test('turning the mounted horse into a tree checks the front and rear, not only the saddle', () => {
  const { ride, trail } = setup();
  trail.obstacles.push({ x: 0, z: 17.1, r: 0.17 });
  assert.ok(trail.walkable(0, 18, 0.47));
  assert.equal(ride.fits(0, 18, Math.PI), false);
  assert.equal(ride.fits(0, 18, 0), false);
  assert.equal(ride.fits(0, 18, Math.PI / 2), true);
});
