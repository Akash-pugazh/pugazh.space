const { test } = require('node:test');
const assert = require('node:assert/strict');
const makeTrail = require('../trail');
const makeRide = require('../ride');

function setup() {
  const player = { x: 0, z: 18, angle: Math.PI, h: 0, v: 0, speed: 0 };
  const trail = makeTrail();
  const ride = makeRide(player, trail);
  return { player, trail, ride };
}

test('whistle brings a horse, never auto-mounts; dismount places rider on solid ground', () => {
  const { player, trail, ride } = setup();
  assert.equal(ride.action, 'Call horse');
  assert.equal(ride.interact(), 'called');
  for (let i = 0; i < 300; i++) ride.step(1 / 60);
  assert.equal(ride.action, 'Mount');
  assert.ok(!player.mounted);
  assert.equal(ride.interact(), 'mounted');
  assert.ok(player.mounted);
  Object.assign(player, { x: -9, z: -6, speed: 5 });
  ride.step(0.02);
  assert.equal(ride.horse.z, -6);
  assert.equal(ride.interact(), 'dismounted');
  assert.ok(!player.mounted && trail.walkable(player.x, player.z));
  assert.ok(Math.hypot(player.x + 9, player.z + 6) > 0.95);
});
test('a close horse beyond a rock must take a clear approach before mounting', () => {
  const { player, trail, ride } = setup();
  Object.assign(ride.horse, { x: 1.8, z: 18 });
  trail.obstacles.push({ x: 0.9, z: 18, r: 0.38 });
  assert.equal(ride.interact(), 'called');
  assert.ok(!player.mounted);
  for (let i = 0; i < 300; i++) ride.step(1 / 60);
  assert.equal(ride.action, 'Mount');
  assert.equal(trail.route(player.x, player.z, ride.horse.x, ride.horse.z).length, 1);
});

test('the approaching horse stops short even when the caller is directly in front', () => {
  const { player, ride } = setup();
  Object.assign(ride.horse, { x: 0, z: 14, angle: 0 });
  assert.equal(ride.interact(), 'called');
  // Walk into the approach line. The horse must brake before its nose hits us.
  player.x = -1;
  for (let i = 0; i < 180; i++) {
    ride.step(1 / 60);
    const { x, z, angle } = ride.horse;
    const dx = player.x - x,
      dz = player.z - z;
    const along = Math.max(-0.6, Math.min(1, dx * Math.sin(angle) + dz * Math.cos(angle)));
    assert.ok(
      Math.hypot(dx - Math.sin(angle) * along, dz - Math.cos(angle) * along) >= 0.74,
      'horse ran into caller',
    );
  }
  assert.equal(ride.action, 'Mount');
});

test('walking and route smoothing respect a turned horse; mounting removes the self-collision', () => {
  const { player, ride } = setup();
  Object.assign(ride.horse, { x: 0, z: 16, angle: Math.PI / 2 });
  assert.equal(ride.walkable(1.47, 16), false);
  assert.equal(ride.walkable(-1.05, 16), false);
  assert.equal(ride.walkable(0, 16.6), false);
  assert.equal(ride.walkable(0, 17), true);
  const path = ride.route(0, 14);
  assert.ok(path.length > 1);
  let start = player;
  for (const goal of path) {
    for (let i = 1; i <= 50; i++) {
      const x = start.x + ((goal.x - start.x) * i) / 50,
        z = start.z + ((goal.z - start.z) * i) / 50;
      assert.ok(ride.walkable(x, z), 'route enters the horse');
    }
    start = goal;
  }
  assert.equal(ride.interact(), 'mounted');
  assert.ok(ride.walkable(player.x, player.z));
  assert.equal(ride.interact(), 'dismounted');
  assert.ok(ride.walkable(player.x, player.z));
});

test('a horse boxed in by the caller and a sign can sidestep to a clear mounting line', () => {
  const { player, trail, ride } = setup();
  player.angle = -Math.PI / 2;
  Object.assign(ride.horse, { x: 0.796, z: 18, angle: 0 });
  trail.obstacles.push({ x: 0.265, z: 17.63, r: 0.15 });
  assert.ok(ride.walkable(player.x, player.z));
  assert.equal(ride.interact(), 'called');
  for (let i = 0; i < 240; i++) {
    ride.step(1 / 60);
    assert.ok(ride.walkable(player.x, player.z));
    assert.ok(trail.walkable(ride.horse.x, ride.horse.z, 0.47));
  }
  assert.equal(ride.action, 'Mount');
});

test('a shallow graze between route samples detours instead of selecting the same blocked segment', () => {
  const { player, ride } = setup();
  Object.assign(ride.horse, { x: 0, z: 16, angle: 0 });
  Object.assign(player, { x: -0.05, z: 14.571 });
  const path = ride.route(1.95, 14.571);
  assert.ok(ride.walkable(player.x, player.z));
  assert.equal(ride.walkable(0, 14.571), false);
  assert.ok(path.length > 1, 'direct path clips the hindquarters');
  assert.deepEqual(path.at(-1), { x: 1.95, z: 14.571 });
});

test('occupied destinations end beside the horse; missing models do not block travel', () => {
  const { player, trail, ride } = setup();
  const { x, z } = ride.horse;
  const path = ride.route(x, z);
  assert.ok(path.length);
  const end = path.at(-1);
  assert.ok(ride.walkable(end.x, end.z));
  assert.ok(Math.hypot(end.x - x, end.z - z) <= 2.1);
  const absent = makeRide(player, trail, false);
  assert.ok(absent.walkable(x, z));
  assert.deepEqual(absent.route(x, z), trail.route(player.x, player.z, x, z));
});

test('a moving caller can recall the horse; no mounting mid jump', () => {
  const { player, ride } = setup();
  ride.interact();
  player.z = 12;
  for (let i = 0; i < 500; i++) ride.step(1 / 60);
  assert.equal(ride.action, 'Mount');
  player.h = 0.1;
  ride.interact();
  assert.ok(!player.mounted);
  player.h = 0;
  ride.interact();
  // The walk controller returns the player to the ridge before resetting the horse.
  Object.assign(player, { x: 0, z: 18, angle: Math.PI });
  ride.reset();
  assert.ok(!player.mounted);
  assert.equal(ride.action, 'Call horse');
});
