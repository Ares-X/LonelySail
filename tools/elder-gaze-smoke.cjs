// Exercise an unobstructed sighting and the same bearing from behind a real island.
'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

async function main() {
  const browser = await chromium.launch({channel: process.env.CHROME_CHANNEL || 'chrome',
    args: process.platform === 'darwin' ? ['--use-angle=metal'] : []});
  try {
    const page = await browser.newPage({viewport: {width: 768, height: 432}});
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    const url = pathToFileURL(path.join(__dirname, '..', 'lone_sail_v2.html'));
    await page.goto(url.href + '?test&encounter=rlyeh');

    async function advance(frames) {
      for (let i=0; i<frames; i++) {
        await page.evaluate(async () => {
          GAME.warm(.2);
          GAME.render();
          // WebGL only makes an asynchronous visibility query available on a later event loop turn.
          gl.finish();
          await new Promise(requestAnimationFrame);
        });
      }
      return page.evaluate(() => ({level:ElderGaze.level, pressure:ElderGaze.pressure,
        seen:ElderGaze.visible===sleeperBank, captured:Number.isFinite(ElderGaze.capturedAt),
        glError:gl.getError()}));
    }
    const exposed = await advance(50);
    assert.ok(exposed.seen && exposed.level>.8 && exposed.captured, JSON.stringify(exposed));
    assert.equal(exposed.glError, 0);
    await page.emulateMedia({reducedMotion:'reduce'});
    const reduced = await advance(3);
    assert.ok(reduced.level>.8 && !reduced.captured);
    const optics = await page.evaluate(() => Array.from(gl.getUniform(PR.comp.p,PR.comp.u.uGaze)));
    assert.deepEqual(optics.slice(2), [0,0], 'reduced motion keeps the grade and removes moving optics');

    await page.evaluate(() => {
      // Water on the far side of the high island southwest of the sleeper.
      const x=Globe.dx(sleeperBank.x-Waves.originX), z=sleeperBank.z-Waves.originZ;
      Cam.encounter=false; Cam.mode=3;
      Cam.dbgPos=[x-1085,2,z-1068]; Cam.dbgTgt=[x,160,z]; Cam.dbgFov=42;
    });
    const hidden = await advance(80);
    assert.ok(hidden.pressure>.3 && !hidden.seen && hidden.level<.015, JSON.stringify(hidden));
    assert.equal(hidden.glError, 0);
    assert.deepEqual(errors, []);
    assert.equal((await page.locator('#err').textContent()).trim(), '');
    console.log(JSON.stringify({exposed, reduced, hidden}));
  } finally {
    await browser.close();
  }
}
main().catch(error => { console.error(error); process.exitCode=1; });
