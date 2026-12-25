// Serve the repo over HTTP, then run with Playwright installed and Chrome on PATH.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const origin = process.env.URL || 'http://127.0.0.1:8247/';
(async () => {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] });
  try {
    for (const mode of ['no-webgl', 'asset-failure', 'walk']) {
      const page = await browser.newPage({
        viewport: { width: 420, height: 760 },
        hasTouch: true,
        reducedMotion: 'reduce',
      });
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      page.on('console', (m) => {
        if (m.text().includes('Shader Error')) errors.push(m.text());
      });
      if (mode === 'no-webgl')
        await page.addInitScript(() => {
          const original = HTMLCanvasElement.prototype.getContext;
          HTMLCanvasElement.prototype.getContext = function (name, ...args) {
            return name.includes('webgl') ? null : original.call(this, name, ...args);
          };
        });
      if (mode === 'asset-failure') await page.route('**/assets/explorer/**', (r) => r.abort());
      await page.goto(origin);
      if (mode === 'walk')
        await page.evaluate(() => {
          // Exercise the actual collision field, including scene-generated rocks and trees.
          const create = window.makeTrail;
          window.makeTrail = () => {
            const start = window.startWalk;
            window.startWalk = (...args) => {
              window.bayView = args[0];
              window.walker = start(...args);
              return window.walker;
            };
            window.field = create();
            return window.field;
          };
        });
      const title = page.locator('#title-screen');
      assert(
        (await title.isVisible()) && !(await page.locator('dialog').isVisible()),
        'Welcome should not disappear without WebGL',
      );
      await title.locator('[data-show="projects"]').click();
      await page.getByText('HT16K33 driver', { exact: false }).first().click();
      assert.match(await page.locator('#inside').innerText(), /I²C/);
      await page.locator('#close-dialog').click();
      await title.locator('[data-show="mail"]').click();
      assert.equal(await page.locator('dialog a[href^="mailto:"]').count(), 1);
      await page.keyboard.press('Escape');
      await title.locator('[data-show="projects"]').click();
      await page.locator('dialog [data-show="bench"]').click();
      await page.getByRole('button', { name: 'Clear frame' }).click();
      await page.getByRole('button', { name: 'ROW2 COM5', exact: true }).click();
      const wire = page.locator('#payload');
      assert.equal(await wire.inputValue(), '00 00 00 00 00 00 00 00 00 00 00 04 00 00 00 00 00');
      await wire.fill('00 FF');
      await page.getByText('Decode bytes').click();
      assert.match(await page.locator('#feedback').innerText(), /17 bytes/);
      await wire.fill('00 01 00 00 00 00 00 00 00 00 00 00 00 00 00 00 80');
      await page.getByText('Decode bytes').click();
      assert.equal(await page.locator('.leds [aria-pressed="true"]').count(), 2);
      const download = page.waitForEvent('download');
      await page.getByText('Download .c').click();
      assert.equal((await download).suggestedFilename(), 'display_frame.c');
      await page.locator('#close-dialog').click();
      if (mode !== 'no-webgl') await page.locator('#enter-sim').click();
      if (mode === 'walk') {
        await page.locator('#hud-layer').waitFor();
        assert.equal(
          await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length),
          0,
        );
        assert.equal(await page.evaluate(() => window.field.obstacles.filter((o) => o.sign).length), 4);
        await page.keyboard.press('m');
        const unreachable = await page.evaluate(() => {
          const points = document.querySelectorAll('.trail-map g');
          return Array.from(points)
            .filter((p) => {
              const { e: x, f: z } = p.transform.baseVal[0].matrix;
              return !window.field.route(0, 18, x, z).length;
            })
            .map((p) => p.textContent);
        });
        assert.equal(await page.locator('.trail-map g').count(), 7);
        assert.deepEqual(unreachable, []);
        await page.keyboard.press('Escape');
        const start = await page.locator('#distance').innerText();
        const client = await page.context().newCDPSession(page);
        for (const [type, y] of [
          ['touchStart', 605],
          ['touchMove', 510],
        ]) {
          await client.send('Input.dispatchTouchEvent', { type, touchPoints: [{ x: 72, y }] });
        }
        await page.waitForFunction(
          (initial) => document.querySelector('#distance').innerText !== initial,
          start,
        );
        await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        await page.keyboard.press('p');
        await page.locator('dialog [data-show="esp-ht16k33"]').click();
        await page.getByRole('button', { name: 'Chennai clock demo' }).click();
        await page.keyboard.press('Escape');
        await page.keyboard.press('m');
        await page.locator('[data-travel="about"]').click();
        await page.getByRole('heading', { name: 'Aakash Pugazh', exact: true }).waitFor({ timeout: 15000 });
        await page.keyboard.press('Escape');
        await page.keyboard.press('Escape');
        await page.getByRole('heading', { name: 'Paused' }).waitFor({ timeout: 3000 });
        // A recenter at the cottage must not jump back to the height of the ridge.
        await page.emulateMedia({ reducedMotion: 'no-preference' });
        const jump = await page.evaluate(() => {
          const player = window.walker.player;
          Object.assign(player, { x: -9, z: -6, speed: 0 });
          const positions = [];
          const boom = field.boom;
          field.boom = (...args) => {
            positions.push(args[1]);
            return boom(...args);
          };
          bayView.draw(player, 1);
          bayView.reset(player);
          bayView.draw(player, 1 / 60);
          field.boom = boom;
          window.walker.reset();
          return Math.abs(positions[1] - positions[0]);
        });
        assert.ok(jump < 0.1, 'recenter changed height by ' + jump);
        await page.keyboard.press('Escape');
        await page.keyboard.down('Shift');
        await page.keyboard.down('w');
        await page.waitForFunction(() => window.walker.player.z < 13, null, { timeout: 5000 });
        await page.keyboard.up('w');
        await page.keyboard.up('Shift');
        await page.keyboard.press('Escape');
        await page.evaluate(() => {
          location.hash = 'projects';
        });
        await page.getByText('Title screen').click();
        await title.waitFor({ timeout: 4000 });
      } else {
        await page.locator('#enter-sim').waitFor({ state: 'hidden' });
        assert(await title.isVisible());
      }
      assert.deepEqual(errors, []);
      console.log(mode, 'OK');
      await page.close();
    }
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
