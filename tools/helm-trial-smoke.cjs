'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const {grantFixtureHull,waitForFixtureHull}=require('./fleet-fixture.cjs');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

async function run() {
  const file = path.resolve(process.argv[2] || qaGamePath());
  const ship = process.argv[3] || 'sloop';
  const browser = await chromium.launch({channel: process.env.CHROME_CHANNEL || 'chrome',
    args: process.platform === 'darwin' ? ['--use-angle=metal'] : []});
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(pathToFileURL(file).href + '?test');
    await page.locator('#launch').click();
    await grantFixtureHull(page,ship);
    await page.keyboard.press('b');
    await page.locator('[data-ship=' + JSON.stringify(ship) + ']').click();
    await waitForFixtureHull(page,ship);
    await page.locator('#deck-tools-toggle').click();
    await page.locator('#trial-start').click();
    await page.keyboard.down('w');
    const result = await page.evaluate(() => {
      const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
      const {length, squareRig} = sailQA.Boat.ship;
      let key = '', grounded = false, inputs = 0;
      function steer(next) {
        if (next === key) return;
        if (key) window.dispatchEvent(new KeyboardEvent('keyup', {code: 'Key'+key, key: key.toLowerCase()}));
        if (next) window.dispatchEvent(new KeyboardEvent('keydown', {code: 'Key'+next, key: next.toLowerCase()}));
        key = next; inputs++;
      }
      // Hold real helm keys. Look through the near gate towards the next leg
      // as a helmsman cutting a corner would; do not write to vessel physics.
      for (let tick=0; tick<3000 && sailQA.SailTrial.phase==='sailing'; tick++) {
        const gate = sailQA.SailTrial.currentGate, next = sailQA.SailTrial.gates[sailQA.SailTrial.index+1];
        const x = sailQA.Globe.dx(gate.x-sailQA.Weather.absX()), z = gate.z-sailQA.Weather.absZ();
        const remaining = x*gate.dx+z*gate.dz, across = -x*gate.dz+z*gate.dx;
        const offset = sailQA.clamp(.3*across, -.43*gate.half, .43*gate.half);
        const lead = Math.min(10, 5+.30*length);
        const aim = Math.atan2(x+gate.dx*lead+gate.dz*offset, z+gate.dz*lead-gate.dx*offset);
        const from = Math.atan2(-sailQA.Boat.tw[0], -sailQA.Boat.tw[1]), windAngle = wrap(aim-from);
        const close = (squareRig ? 60 : 49)*Math.PI/180;
        const side = Math.abs(windAngle)>Math.PI/12 ? Math.sign(windAngle) : Math.sign(wrap(sailQA.Boat.heading-from)) || 1;
        let target = Math.abs(windAngle)<close ? from+side*close : aim;
        if (next && remaining>=0 && Math.abs(across)<gate.half) {
          const run = Math.max(12, length*(squareRig?1.12:.62)*1.12 + sailQA.Boat.u*(squareRig?7:3));
          const turn = wrap(Math.atan2(next.dx,next.dz)-target);
          if (Math.abs(turn)<.78*Math.PI) target += turn*sailQA.clamp(1-remaining/run, 0, 1)*.82;
        }
        const drift = sailQA.clamp(Math.atan2(sailQA.Boat.v,Math.max(1.1,sailQA.Boat.u)), -.16,.16);
        const error = wrap(target-sailQA.Boat.heading) - sailQA.Boat.yawRate*(squareRig?4.2:1.9) - drift;
        const helm = error*(sailQA.Boat.u-sailQA.Boat.waterFlow[5]<-.07 ? -1 : 1);
        steer(Math.abs(helm)<.035 ? '' : helm>0 ? 'A' : 'D');
        sailQA.advanceFrame(1/30); // one displayed frame at the normal hand-sailing pace
        grounded ||= sailQA.Boat.ground>0;
      }
      steer('');
      for (let i=0; i<8; i++) sailQA.step(1/30); // allow the instrument refresh at 10 Hz
      sailQA.render();
      const chart = document.querySelector('#trial-plot');
      const logAtFinish = chart.toDataURL(), x = sailQA.Weather.absX(), z = sailQA.Weather.absZ();
      sailQA.warm(2);
      if (sailQA.SailTrial.phase === 'finished') {
        if (sailQA.SailTrial.track.length < 5 || Math.hypot(sailQA.Globe.dx(sailQA.Weather.absX()-x),sailQA.Weather.absZ()-z)<.1)
          throw new Error('missing sailed track or run-out');
        if (chart.toDataURL() !== logAtFinish) throw new Error('finished chart moved after crossing');
      }
      return {phase:sailQA.SailTrial.phase, splits:sailQA.SailTrial.splits, seconds:sailQA.SailTrial.elapsed,
        inputs, grounded, gl:sailQA.gl.getError(), error:document.querySelector('#err').textContent.trim()};
    });
    await page.keyboard.up('w');
    assert.equal(result.phase, 'finished', JSON.stringify(result));
    assert.equal(result.splits.length, 3);
    assert.ok(result.splits.every(t => t>0));
    assert.ok(Math.abs(result.splits.reduce((sum,t)=>sum+t,0)-result.seconds)<.02);
    assert.ok(result.inputs>1 && !result.grounded);
    assert.equal(result.gl, 0); assert.equal(result.error, ''); assert.deepEqual(errors, []);
    assert.ok(await page.locator('#trial-again').isVisible());
    console.log(ship, JSON.stringify(result));
  } finally { await browser.close(); }
}
run().catch(error => {console.error(error); process.exitCode=1;});
