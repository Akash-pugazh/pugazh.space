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

  // Exercise the real signposts, outcrops and height mesh, not just the map
  // polyline. A route can fit at the saddle but hit a post at the first turn.
  await page.evaluate(() => {
    const p = { x: -2, z: 14, angle: Math.PI, h: 0, v: 0 };
    const ride = window.makeRide(p, window.field);
    const motion = window.makeMotion(p, window.field, ride, () => {});
    p.mounted = true;
    const path = ride.route(-9, -6);
    for (let i = 0; i < 2400 && path.length; i++) {
      const { x, z } = path[0];
      motion.advance(
        1 / 120,
        () => ({ x: x - p.x, z: z - p.z, route: true }),
        () => {
          throw new Error('blocked riding from South ridge to the lab');
        },
      );
      if (Math.hypot(x - p.x, z - p.z) < 0.001) path.shift();
    }
    if (Math.hypot(p.x + 9, p.z + 6) > 0.001) throw new Error('never reached the lab');
  });

  // Sample real skin motion during a standing jump. The old implementation
  // froze a running pose in midair and had no preparation or landing.
  await page.evaluate(() => {
    const { actor } = window.rigs;
    const player = window.walker.player;
    const point = new window.THREE.Vector3();
    window.jumpTrace = [];
    function record() {
      const joint = (name) => actor.root.getObjectByName('mixamorig' + name).getWorldPosition(point).y;
      window.jumpTrace.push({
        stage: player.jump?.stage,
        h: player.h,
        hips: joint('Hips') - window.rigs.coast.floor(player.x, player.z),
        hand: joint('RightHand') - joint('Hips'),
      });
      if (window.jumpTrace.length < 180 && !window.stopTrace) requestAnimationFrame(record);
    }
    record();
  });
  await page.keyboard.press('Space');
  await page.waitForFunction(() => window.jumpTrace.some((f) => f.stage === 'land'), null, { timeout: 2700 });
  await page.waitForFunction(() => window.walker.player.jump.stage === 'ground');
  const trace = await page.evaluate(() => {
    window.stopTrace = true;
    return window.jumpTrace;
  });
  const low = (stage) => Math.min(...trace.filter((f) => f.stage === stage).map((f) => f.hips));
  assert.ok(low('load') < 0.98 && low('land') < 0.95, 'hips compress before lift and after impact');
  assert.ok(Math.max(...trace.map((f) => f.hand)) > 0.28, 'arms drive upward');
  assert.ok(Math.max(...trace.map((f) => f.h)) > 0.36);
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
