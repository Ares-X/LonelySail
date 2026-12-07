'use strict';
const {grantFixtureHull,waitForFixtureHull}=require('./fleet-fixture.cjs');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

async function run() {
  const file = path.resolve(process.argv[2] || path.join(__dirname, '..', 'lone_sail_v2.html'));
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
      const {length, squareRig} = Boat.ship;
      let key = '', grounded = false, inputs = 0;
      function steer(next) {
        if (next === key) return;
        if (key) window.dispatchEvent(new KeyboardEvent('keyup', {code: 'Key'+key, key: key.toLowerCase()}));
        if (next) window.dispatchEvent(new KeyboardEvent('keydown', {code: 'Key'+next, key: next.toLowerCase()}));
        key = next; inputs++;
      }
      // Hold real helm keys. Look through the near gate towards the next leg
      // as a helmsman cutting a corner would; do not write to vessel physics.
      for (let tick=0; tick<3000 && SailTrial.phase==='sailing'; tick++) {
        const gate = SailTrial.currentGate, next = SailTrial.gates[SailTrial.index+1];
        const x = Globe.dx(gate.x-Weather.absX()), z = gate.z-Weather.absZ();
        const remaining = x*gate.dx+z*gate.dz, across = -x*gate.dz+z*gate.dx;
        const offset = clamp(.3*across, -.43*gate.half, .43*gate.half);
        const lead = Math.min(10, 5+.30*length);
        const aim = Math.atan2(x+gate.dx*lead+gate.dz*offset, z+gate.dz*lead-gate.dx*offset);
        const from = Math.atan2(-Boat.tw[0], -Boat.tw[1]), windAngle = wrap(aim-from);
        const close = (squareRig ? 60 : 49)*Math.PI/180;
        const side = Math.abs(windAngle)>Math.PI/12 ? Math.sign(windAngle) : Math.sign(wrap(Boat.heading-from)) || 1;
        let target = Math.abs(windAngle)<close ? from+side*close : aim;
        if (next && remaining>=0 && Math.abs(across)<gate.half) {
          const run = Math.max(12, length*(squareRig?1.12:.62)*1.12 + Boat.u*(squareRig?7:3));
          const turn = wrap(Math.atan2(next.dx,next.dz)-target);
          if (Math.abs(turn)<.78*Math.PI) target += turn*clamp(1-remaining/run, 0, 1)*.82;
        }
        const drift = clamp(Math.atan2(Boat.v,Math.max(1.1,Boat.u)), -.16,.16);
        const error = wrap(target-Boat.heading) - Boat.yawRate*(squareRig?4.2:1.9) - drift;
        const helm = error*(Boat.u-Boat.waterFlow[5]<-.07 ? -1 : 1);
        steer(Math.abs(helm)<.035 ? '' : helm>0 ? 'A' : 'D');
        advanceFrame(1/30); // one displayed frame at the normal hand-sailing pace
        grounded ||= Boat.ground>0;
      }
      steer('');
      for (let i=0; i<8; i++) GAME.step(1/30); // allow the instrument refresh at 10 Hz
      GAME.render();
      const chart = document.querySelector('#trial-plot');
      const logAtFinish = chart.toDataURL(), x = Weather.absX(), z = Weather.absZ();
      GAME.warm(2);
      if (SailTrial.phase === 'finished') {
        if (SailTrial.track.length < 5 || Math.hypot(Globe.dx(Weather.absX()-x),Weather.absZ()-z)<.1)
          throw new Error('missing sailed track or run-out');
        if (chart.toDataURL() !== logAtFinish) throw new Error('finished chart moved after crossing');
      }
      return {phase:SailTrial.phase, splits:SailTrial.splits, seconds:SailTrial.elapsed,
        inputs, grounded, gl:gl.getError(), error:document.querySelector('#err').textContent.trim()};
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
