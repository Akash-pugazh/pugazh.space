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
      if (mode === 'walk')
        await page.addInitScript(() => {
          const start = AudioBufferSourceNode.prototype.start;
          window.sounds = [];
          AudioBufferSourceNode.prototype.start = function (...args) {
            window.sounds.push({ length: this.buffer?.duration, loop: this.loop });
            return start.apply(this, args);
          };
        });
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
      if (mode === 'walk') {
        await page.route('**/world.js', async (route) => {
          const response = await route.fetch();
          const body = (await response.text()).replace(
            'scene.add(actor.root);',
            'scene.add(actor.root); window.rigs = {actor, horse, coast};',
          );
          await route.fulfill({ response, body });
        });
        await page.route('**/walk.js', async (route) => {
          const response = await route.fetch();
          const body = `${await response.text()}
          const start = window.startWalk;
          window.startWalk = (...args) => {
            [window.bayView, window.field] = args;
            window.walker = start(...args);
            return window.walker;
          };`;
          await route.fulfill({ response, body });
        });
      }
      await page.goto(origin);
      assert.equal(await page.locator('#title-screen, #enter-sim, #help').count(), 0);
      const nav = page.locator('nav[aria-label="Portfolio"]');
      const guide = async (key) => {
        await nav.locator('[data-show="menu"]').click();
        assert.equal(
          await page.locator('dialog [data-show="problems"],dialog [data-show="bench"]').count(),
          0,
          'activity shortcuts must not be in the field guide',
        );
        if (key === 'bench' || key === 'problems') await page.locator('dialog [data-show="lab"]').click();
        await page.locator(`dialog [data-show="${key}"]`).click();
      };
      assert.equal(await nav.locator('button').count(), 1);
      await guide('about');
      const bio = await page.locator('#inside').innerText();
      assert.match(bio, /edit videos in DaVinci Resolve\./);
      assert.doesNotMatch(bio, /Premiere/i);
      assert.equal(await page.locator('dialog a[href="2026/"]').count(), 1);
      await page.keyboard.press('Escape');
      await guide('projects');
      assert.equal(await page.locator('.project-entry').count(), 5);
      assert.match(await page.locator('.project-entry').first().innerText(), /Open Downloader/i);
      await page.getByText('HT16K33 driver', { exact: false }).first().click();
      assert.match(await page.locator('#inside').innerText(), /I²C/);
      await page.locator('#close-dialog').click();
      await nav.locator('[data-show="menu"]').click();
      await page.locator('dialog [data-show="mail"]').click();
      assert.equal(await page.locator('dialog a[href^="mailto:"]').count(), 1);
      await page.keyboard.press('Escape');
      await guide('bench');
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
      if (mode === 'walk') {
        await page.locator('#bay').waitFor();
        assert.equal(await page.locator('#ride').count(), 0);
        await page.waitForFunction(
          () => window.sounds.filter((s) => s.loop && s.length > 10).length >= 2,
          null,
          { timeout: 4000 },
        );
        for (const shot of ['track', 'vista', 'reverse', 'follow']) {
          await page.keyboard.press('v');
          assert.equal(await page.locator('#bay').getAttribute('data-view'), shot);
        }
        await require('./physics.cjs')(page);
        await page.keyboard.press('f');
        assert.ok(!(await page.evaluate(() => window.walker.player.mounted)));
        await page.keyboard.down('f');
        const handAtMouth = () => {
          const root = window.rigs.actor.root;
          const joint = (name) =>
            root.getObjectByName(`mixamorig${name}`).getWorldPosition(new window.THREE.Vector3());
          return joint('RightHand').distanceTo(joint('Head')) < 0.26;
        };
        await page.waitForFunction(handAtMouth, null, { timeout: 2200 });
        await page.waitForFunction(() => {
          const { x, z, horse } = window.walker.player;
          return Math.hypot(x - horse.x, z - horse.z) < 1.5;
        });
        await page.keyboard.up('f');
        assert.ok(
          await page.evaluate(() => window.sounds.some((s) => s.length > 1.4 && s.length < 1.7)),
          'horse reply',
        );
        assert.ok(!(await page.evaluate(() => window.walker.player.mounted)));
        await page.waitForFunction(() => !window.walker.player.whistle, null, { timeout: 1200 });
        assert.equal(await page.evaluate(handAtMouth), false, 'arm returns to gait after the call');
        await page.keyboard.down('f');
        await page.waitForFunction(handAtMouth, null, { timeout: 2200 });
        await page.keyboard.up('f');
        assert.ok(
          !(await page.evaluate(() => window.walker.player.mounted)),
          'holding F near the saddle must not mount',
        );
        // A summoned horse normally arrives on the joystick side. A tap isn't steering.
        const tap = await page.evaluate(() => {
          const points = [];
          for (let y = 350; y < 560; y += 8)
            for (let x = 44; x < 180; x += 8) if (window.bayView.onHorse(x, y)) points.push({ x, y });
          return points[Math.floor(points.length / 2)];
        });
        assert.ok(tap);
        await page.touchscreen.tap(tap.x, tap.y);
        assert.ok(await page.evaluate(() => window.walker.player.mounted), 'tap horse on left side');
        await page.keyboard.press('f');
        assert.ok(!(await page.evaluate(() => window.walker.player.mounted)));
        await page.keyboard.press('f');
        assert.ok(await page.evaluate(() => window.walker.player.mounted));
        await page.keyboard.press('m');
        await page.locator('.trail-map [data-stop="work"]').click();
        await page.getByRole('button', { name: 'Ride here' }).click();
        await page.locator('dialog .problem').waitFor({ timeout: 15000 });
        assert.ok(
          await page.evaluate(
            () => window.sounds.filter((s) => s.length > 0.07 && s.length < 0.09).length >= 4,
          ),
          'hoof impacts',
        );
        assert.ok(
          await page.evaluate(
            () => window.walker.player.mounted && Math.abs(window.walker.player.z - 5) < 0.1,
          ),
        );
        await page.keyboard.press('Escape');
        await page.keyboard.down('f');
        await page.waitForTimeout(650);
        await page.keyboard.up('f');
        assert.ok(await page.evaluate(() => window.walker.player.mounted));
        await page.keyboard.press('f');
        assert.ok(!(await page.evaluate(() => window.walker.player.mounted)));
        await page.evaluate(() => window.walker.reset());
        assert.equal(
          await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length),
          0,
        );
        assert.equal(await page.evaluate(() => window.field.obstacles.filter((o) => o.sign).length), 4);
        await page.keyboard.press('m');
        const unreachable = await page.evaluate(() => {
          const points = document.querySelectorAll('.trail-map [data-stop]');
          return Array.from(points)
            .filter((p) => {
              const { e: x, f: z } = p.transform.baseVal[0].matrix;
              return !window.field.route(0, 18, x, z).length;
            })
            .map((p) => p.textContent);
        });
        assert.equal(await page.locator('.trail-map [data-stop]').count(), 7);
        assert.deepEqual(unreachable, []);
        await page.keyboard.press('Escape');
        const start = await page.evaluate(() => window.walker.player.z);
        const client = await page.context().newCDPSession(page);
        for (const [type, y] of [
          ['touchStart', 605],
          ['touchMove', 510],
        ]) {
          await client.send('Input.dispatchTouchEvent', { type, touchPoints: [{ x: 72, y }] });
        }
        await page.waitForFunction((initial) => window.walker.player.z < initial - 0.3, start);
        await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        await page.evaluate(() => window.walker.reset());
        for (const [type, x] of [
          ['touchStart', 65],
          ['touchMove', 125],
        ]) {
          await client.send('Input.dispatchTouchEvent', { type, touchPoints: [{ x, y: 604 }] });
        }
        await page.waitForFunction(() => window.walker.player.angle < Math.PI - 0.4, null, { timeout: 2000 });
        await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        await page.waitForFunction(
          () => Math.cos(window.walker.player.angle - Math.PI - window.bayView.yaw) > 0.999,
        );
        assert.ok(
          await page.evaluate(() => Math.hypot(window.walker.player.x, window.walker.player.z - 18) < 0.01),
          'touch turn should not walk sideways',
        );
        await page.evaluate(() => window.walker.reset());
        await page.keyboard.press('q');
        await page.getByRole('heading', { name: 'Engineering puzzles' }).waitFor({ timeout: 2000 });
        await page.keyboard.press('Escape');
        await page.keyboard.press('p');
        await page.locator('dialog [data-show="esp-ht16k33"]').click();
        await page.getByRole('button', { name: 'Chennai clock demo' }).click();
        await page.keyboard.press('Escape');
        await page.keyboard.press('m');
        await page.locator('[data-travel="about"]').click();
        await page
          .locator('dialog')
          .getByRole('heading', { name: 'Aakash Pugazh', exact: true })
          .waitFor({ timeout: 15000 });
        await page.keyboard.press('Escape');
        await page.keyboard.press('Escape');
        await page.getByRole('heading', { name: 'Field guide' }).waitFor({ timeout: 3000 });
        await page.locator('dialog summary').click();
        assert.match(await page.locator('.controls').first().innerText(), /Hold F\s+Whistle for horse/i);
        assert.ok((await page.locator('.controls kbd').count()) >= 12);
        // A recenter at the cottage must not jump back to the height of the ridge.
        await page.emulateMedia({ reducedMotion: 'no-preference' });
        const jump = await page.evaluate(() => {
          const player = window.walker.player;
          Object.assign(player, { x: -9, z: -6, speed: 0 });
          const positions = [];
          const { field, bayView } = window;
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
        assert.ok(jump < 0.1, `recenter changed height by ${jump}`);
        await page.keyboard.press('Escape');
        await require('./camera.cjs')(page);
        await page.evaluate(() => window.walker.reset());
        await page.keyboard.down('Shift');
        await page.keyboard.down('w');
        await page.waitForFunction(() => window.walker.player.z < 13, null, { timeout: 5000 });
        await page.keyboard.up('w');
        await page.keyboard.up('Shift');
        assert.ok(
          await page.evaluate(
            () => window.sounds.filter((s) => s.length > 0.39 && s.length < 0.44).length >= 3,
          ),
          'boots',
        );
        await page.locator('#sound').click();
        assert.equal(await page.locator('#sound').getAttribute('aria-pressed'), 'false');
        const muted = await page.evaluate(() => window.sounds.length);
        await page.keyboard.down('w');
        await page.waitForTimeout(700);
        await page.keyboard.up('w');
        assert.equal(await page.evaluate(() => window.sounds.length), muted);
        await page.locator('#sound').click();
        await page.keyboard.press('Escape');
        await page.locator('[data-reset]').click();
        assert.ok(await page.locator('#bay').isVisible());
      } else {
        await page.locator('#status').waitFor();
        assert.ok(await nav.isVisible());
      }
      await guide('problems');
      await page.locator('dialog [data-show="beacon"]').click();
      await page.locator('[data-check]').click();
      assert.match(await page.locator('.repair output').innerText(), /XOR/);
      await page.locator('#patch').fill('0B 03\n04 A4\n09 03');
      await page.locator('[data-check]').click();
      await page.locator('[data-copy]').click();
      assert.equal(await page.evaluate(() => window.displayFrame[4]), 0x03c0);
      await page.keyboard.press('Escape');
      for (const key of ['buffer', 'agents', 'delivery']) {
        await guide('problems');
        await page.locator(`dialog [data-show="${key}"]`).click();
        await page.locator('.problem').waitFor();
        await page.locator('.problem [type="submit"]').click();
        assert.match(await page.locator('.verdict').innerText(), /Test failed/i);
        await page.locator('.problem summary').click();
        await page.locator('.problem [data-apply]').click();
        await page.locator('.problem [type="submit"]').click();
        assert.match(await page.locator('.verdict').innerText(), /Solved/i);
        assert.ok(
          await page.evaluate(
            () =>
              document.querySelector('dialog').scrollWidth <= document.querySelector('dialog').clientWidth,
          ),
        );
        await page.keyboard.press('Escape');
      }
      assert.deepEqual(
        await page.evaluate(() => JSON.parse(localStorage.getItem('headland-solved-v1')).sort()),
        ['agents', 'beacon', 'buffer', 'delivery'],
      );
      await page.reload();
      await guide('problems');
      assert.equal(await page.locator('dialog [href="#done"]').count(), 4);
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
