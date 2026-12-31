const assert = require('node:assert/strict');

module.exports = async function checkCamera(page) {
  const state = () =>
    page.evaluate(() => {
      const { x, z, angle } = window.walker.player;
      return { x, z, angle };
    });
  const behind = () =>
    page.waitForFunction(
      () => {
        const error = window.walker.player.angle - Math.PI - window.bayView.yaw;
        return Math.cos(error) > 0.999;
      },
      null,
      { timeout: 2400 },
    );
  // Holding W through a turn used to steer back to the old camera axes on keyup.
  await page.keyboard.down('w');
  await page.keyboard.down('d');
  await page.waitForFunction(() => window.walker.player.angle < Math.PI - 0.62);
  await page.keyboard.up('d');
  const turn = await state();
  await page.waitForFunction((x) => window.walker.player.x > x + 0.34, turn.x, { timeout: 2000 });
  await page.keyboard.up('w');
  assert.ok(Math.abs((await state()).angle - turn.angle) < 0.05, 'lost heading on keyup');
  await behind();
  await page.evaluate(() => window.walker.reset());

  // Turn in place, then take a few steps backwards without a 180° camera swing.
  await page.keyboard.down('ArrowLeft');
  await page.waitForFunction(() => window.walker.player.angle > Math.PI + 0.48);
  await page.keyboard.up('ArrowLeft');
  await behind();
  const pivot = await state();
  assert.ok(Math.hypot(pivot.x, pivot.z - 18) < 0.01, 'turn in place');
  await page.keyboard.down('s');
  await page.waitForFunction(() => window.walker.player.z > 18.14, null, { timeout: 2000 });
  await page.keyboard.up('s');
  assert.ok(Math.abs((await state()).angle - pivot.angle) < 0.05, 'backing up changed heading');

  // A fast drag can request more than a half-turn before the next frame.
  // It must start in the same direction as a small drag, not take a shortcut.
  const turns = await page.evaluate(() => {
    const { walker, bayView } = window;
    return [80, 800, -800].map((dx) => {
      walker.reset();
      bayView.orbit(dx, 0);
      bayView.draw(walker.player, 1 / 60);
      return Math.sign(bayView.yaw);
    });
  });
  assert.deepEqual(turns, [-1, -1, 1], 'fast drags reversed the camera');

  // Looking to the side must not send a held forward input off course.
  await page.evaluate(() => window.walker.reset());
  await page.keyboard.down('w');
  await page.mouse.move(80, 410);
  await page.mouse.down();
  await page.mouse.move(320, 410, { steps: 4 });
  await page.waitForFunction(() => Math.abs(window.bayView.yaw) > 0.65, null, { timeout: 2000 });
  await page.mouse.up();
  await behind();
  await page.keyboard.up('w');
  assert.ok(Math.abs((await state()).x) < 0.02, 'drag bent the walking path');
  await page.evaluate(() => window.walker.reset());
  // Explicit cinematic selection lasts while travelling straight. The next
  // steering input returns to follow, rather than leaving the controls inverted.
  await page.keyboard.down('w');
  await page.waitForFunction(() => window.walker.player.speed > 0.4);
  await page.keyboard.press('v');
  await page.waitForFunction(() => window.walker.player.z < 17.76, null, { timeout: 2000 });
  assert.equal(
    await page.locator('#bay').getAttribute('data-view'),
    'track',
    'ignored the camera key while walking',
  );
  await page.keyboard.down('ArrowRight');
  await page.waitForFunction(() => window.walker.player.angle < Math.PI - 0.3);
  await page.keyboard.up('ArrowRight');
  await page.keyboard.up('w');
  assert.equal(
    await page.locator('#bay').getAttribute('data-view'),
    'follow',
    'steering restores the chase view',
  );
  await behind();
};
