const { test } = require('node:test');
const assert = require('node:assert/strict');
const makeTrail = require('../trail.js');

test('the trail can be walked to each portfolio stop without passing through walls or sea', () => {
  const trail = makeTrail();
  for (const [x, z] of [
    [-9, -6],
    [13, -25],
    [7, -41],
    [0, 18],
  ]) {
    const path = trail.route(0, 18, x, z);
    assert.ok(path.length, `no route to ${x},${z}`);
    let from = { x: 0, z: 18 };
    for (const next of path) {
      const steps = Math.ceil(10 * Math.hypot(next.x - from.x, next.z - from.z));
      for (let i = 0; i <= steps; i++) {
        const f = i / (steps || 1),
          a = from.x + (next.x - from.x) * f,
          b = from.z + (next.z - from.z) * f;
        assert.ok(trail.walkable(a, b) && trail.height(a, b) > 1, `obstructed at ${a},${b}`);
      }
      from = next;
    }
    assert.ok(Math.hypot(from.x - x, from.z - z) < 0.5);
  }
  assert.equal(trail.walkable(7, -45), false);
  assert.equal(trail.walkable(-9, -10), false);
  assert.equal(trail.walkable(-55, 0), false);
});

test('camera boom retracts before crossing a cottage or hillside', () => {
  const t = makeTrail();
  assert.ok(t.boom(-9, t.height(-9, -6) + 1.6, -6, 0, 0, -1, 6) < 2);
  assert.ok(t.boom(0, t.height(0, 18) + 1.6, 18, 0, -0.8, 0.6, 6) < 3);
  assert.ok(t.boom(0, t.height(0, 18) + 1.6, 18, 0, 0.15, 1, 4) >= 3.9);
});
