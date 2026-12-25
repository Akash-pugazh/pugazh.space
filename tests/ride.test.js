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
