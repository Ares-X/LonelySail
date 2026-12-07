// Verify the real gesture, flash and delayed audio paths in Chrome.
'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require(process.env.PLAYWRIGHT_PATH || 'playwright');

async function main() {
  const args = ['--autoplay-policy=user-gesture-required'];
  if (process.platform === 'darwin') args.push('--use-angle=metal');
  const browser = await chromium.launch({channel: process.env.CHROME_CHANNEL || 'chrome', args});
  try {
    const file = path.resolve(process.argv[2] || path.join(__dirname, '..', 'lonelysail.html'));
    const url = pathToFileURL(file).href;
    const errors = [];
    const page = await browser.newPage();
    page.on('pageerror', error => errors.push(error.message));

    await page.goto(url + '?test');
    await page.locator('#deck-tools-toggle').click();
    await page.locator('#help-open').click();
    await page.locator('#weather-mode').selectOption({label:'雷暴'});
    await page.waitForFunction(() => Snd.ctx?.state === 'running');
    assert.equal(await page.evaluate(() => underway), false);
    assert.equal(await page.locator('#launch').isVisible(), true);

    for (const unlockInTime of [true, false]) {
      await page.goto(url + '?scene=03&test');
      await page.waitForFunction(() => window.GAME);
      await page.evaluate(() => GAME.render());
      assert.equal(await page.locator('#launch').innerText(), '开启声音');
      assert.ok(await page.locator('#departure').isHidden());
      assert.ok(await page.locator('#instruments').isVisible());
      const flash = await page.evaluate(() => {
        Storm.timer = 0;
        // Keep the flash far enough away to click before its sound arrives.
        const random = Math.random;
        try {
          Math.random = () => .8;
          Storm.update(.025, {lightning:1});
        } finally { Math.random = random; }
        GAME.render();
        return {light:Storm.flash, ready:Snd.ready, delay:Storm.pending.delay};
      });
      assert.ok(flash.light > 0 && !flash.ready);
      if (!unlockInTime) await page.waitForFunction(() => performance.now() > Storm.pending.due + 20);
      await page.locator('#launch').click();
      await page.waitForFunction(() => Snd.ctx?.state === 'running' && !Storm.pending);
      assert.equal(await page.locator('#launch').isVisible(), false);
      // In test mode the simulation is paused. Measure the actual environmental
      // output without starting waves, rain, music, or a cast-off transient.
      const sound = await page.evaluate(async ({delay, unlockInTime}) => {
        const ctx = Snd.ctx, meter = ctx.createAnalyser();
        meter.fftSize = 1024; Snd.amb.connect(meter);
        const samples = new Float32Array(meter.fftSize);
        const begin = ctx.currentTime, until = unlockInTime ? delay + .85 : .55;
        let first = null, peak = 0;
        while (ctx.currentTime - begin < until) {
          meter.getFloatTimeDomainData(samples);
          for (const sample of samples) peak = Math.max(peak, Math.abs(sample));
          if (first === null && peak > .002) first = ctx.currentTime - begin;
          await new Promise(done => setTimeout(done, 15));
        }
        Snd.amb.disconnect(meter);
        return {first, peak};
      }, {delay:flash.delay, unlockInTime});
      if (unlockInTime) {
        assert.ok(sound.first > .2 && sound.first < flash.delay + .4 && sound.peak > .02, JSON.stringify(sound));
      } else {
        assert.ok(sound.peak < .00001, JSON.stringify(sound));
      }
      console.log(unlockInTime ? 'Thunder after unlock' : 'Expired flash', sound);
    }
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
