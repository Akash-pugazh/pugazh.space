const assert = require('node:assert/strict');

module.exports = async function checkPhysics(page) {
  // Measure the rendered skins, not just their root positions. Try uphill,
  // downhill and across the steep part of the trail, including a flight phase.
  const gaps = await page.evaluate(() => {
    const { actor, horse, coast } = window.rigs;
    const { player } = window.walker;
    const point = new window.THREE.Vector3();
    const { floor } = coast;
    // Compare the fast height lookup with real triangle intersections on both sides of the grid diagonal.
    const ray = new window.THREE.Raycaster();
    for (const [x, z] of [
      [0.08, 10.08],
      [0.32, 10.32],
      [-1.28, 12.51],
    ]) {
      ray.ray.origin.set(x, 40, z);
      ray.ray.direction.set(0, -1, 0);
      const y = ray.intersectObject(coast.land, false)[0].point.y;
      if (Math.abs(y - floor(x, z)) > 0.0001)
        throw new Error('Ground lookup differs from rendered triangles');
    }
    function clearance(root, name) {
      const mesh = root.getObjectByName(name);
      let lowest = Infinity;
      for (let i = 0; i < mesh.geometry.attributes.position.count; i++) {
        mesh.getVertexPosition(i, point).applyMatrix4(mesh.matrixWorld);
        lowest = Math.min(lowest, point.y - floor(point.x, point.z));
      }
      return lowest;
    }
    const poses = [];
    for (const [angle, speed] of [
      [0, 0],
      [Math.PI / 2, 0],
      [Math.PI, 1.7],
      [0, 1.7],
      [Math.PI, 4.8],
    ]) {
      Object.assign(player, { x: 0, z: 10, speed, angle });
      Object.assign(player.horse, { x: -2, z: 10, speed: speed * 1.65, angle });
      window.bayView.draw(player, 0.48);
      poses.push([clearance(actor.root, 'TrailRider'), clearance(horse.root, 'Bay')]);
    }
    player.h = 0.65;
    window.bayView.draw(player, 0.1);
    const airborne = clearance(actor.root, 'TrailRider');
    window.walker.reset();
    return { poses, airborne };
  });
  for (const [boot, hoof] of gaps.poses) {
    assert.ok(boot >= -0.018 && hoof >= -0.022, `terrain penetration ${JSON.stringify(gaps)}`);
  }
  assert.ok(
    gaps.poses[0].every((gap) => gap < 0.04),
    'feet floating at rest',
  );
  assert.ok(gaps.airborne > 0.22, 'jump snapped to the ground');

  // Sprint broadside into the horse. It must stay put and the gait must stop.
  await page.evaluate(() => Object.assign(window.walker.player.horse, { x: 0, z: 16, angle: Math.PI / 2 }));
  await page.keyboard.down('Shift');
  await page.keyboard.down('w');
  await page.waitForFunction(() => window.walker.player.z < 17, null, { timeout: 2500 });
  await page.waitForTimeout(450);
  const { z, speed } = await page.evaluate(() => window.walker.player);
  await page.keyboard.up('w');
  await page.keyboard.up('Shift');
  assert.ok(z >= 16.74 && speed < 0.1, `walked through horse: z=${z} speed=${speed}`);
  await page.evaluate(() => window.walker.reset());
};
