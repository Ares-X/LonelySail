/* Run with an installed Playwright and Chrome. An optional HTML path selects the game. */
'use strict';
const {grantFixtureHull,waitForFixtureHull,resetFixtureVoyage}=require('./fleet-fixture.cjs');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const file = process.argv[2] || path.join(__dirname, '..', 'lone_sail_v2.html');
const url = pathToFileURL(path.resolve(file)).href + '?test&nostart';

async function measure(page, kind, degrees) {
  await resetFixtureVoyage(page);
  await page.goto(url);
  await grantFixtureHull(page,'black-pearl');
  await page.keyboard.press('b');
  await page.locator('[data-ship="black-pearl"]').click();
  await waitForFixtureHull(page,'black-pearl');
  await page.keyboard.press('a');
  return page.evaluate(({kind, degrees}) => {
    const windTest = kind === 'wind', bearing = degrees * Math.PI / 180;
    const speed = windTest ? 0 : 2.5, dt = 1 / 60;
    const input = {steer: 0, sail: 0, sheet: 0}, gust = {dir: 0, k: 1};
    const weather = {...Weather.cur, wind: windTest ? 10 : speed, rain: 0};
    // Hold course and speed in open water. During the tow the sails are furled
    // and the air travels with the boat, isolating the incident wave forces.
    Islands.active = [];
    Object.assign(Boat, {x: 0, z: 0, y: 0, vy: 0, roll: 0, rv: 0, pitch: 0, pv: 0,
      area: windTest ? 1 : 0, sheet: .8, boom: 0, yard: 0, jib: 0, autoTrim: true, waterShip: null});
    Waves.originX = Waves.originZ = 0;
    Waves.A.fill(0); Waves.Q.fill(0); Waves.shape.fill(0);
    Waves.surge = null; Waves.setBound = 0; Waves.Hs = 0; Waves.windSeaHeight = 0;
    Waves.windAng = windTest ? bearing : 0;
    if (!windTest) {
      // Single 48 m travelling wave in the same spectrum the game normally samples.
      Waves.dir[0] = [Math.sin(bearing), Math.cos(bearing)];
      Waves.L[0] = 48; Waves.k[0] = 2 * Math.PI / 48;
      Waves.om[0] = Math.sqrt(9.81 * Waves.k[0]); Waves.phi0[0] = .61;
      Waves.A[0] = 1.36; Waves.Q[0] = .62; Waves.shape[0] = .09;
      Waves.Hs = 2 * Math.SQRT2 * Waves.A[0];
    }
    const crossings = [], yaw = [];
    for (let frame = 0; frame < (windTest ? 14 : 55) / dt; frame++) {
      Boat.heading = 0; Boat.u = speed; Boat.v = 0; Boat.yawRate = 0;
      const previousPitch = Boat.pitch;
      Waves.update(frame * dt);
      Boat.update(dt, input, weather, gust);
      if (frame * dt <= 10 || windTest) continue;
      if (Boat.pitch > 0 && previousPitch <= 0) crossings.push(frame * dt);
      if (frame % 12 === 0) yaw.push(Boat.yawRate / dt);
    }
    GAME.render();
    if (gl.getError() || gl.isContextLost()) throw Error('WebGL error');
    return {
      heel: Boat.roll,
      jib: Boat.sailLoads.find(p => p.sail.rig === 'jib').billow,
      square: Boat.sailLoads.filter(p => p.sail.rig === 'square').map(p => p.billow),
      hz: crossings.length > 1 ? (crossings.length - 1) / (crossings.at(-1) - crossings[0]) : 0,
      yaw
    };
  }, {kind, degrees});
}

async function main() {
  const browser = await chromium.launch({channel: process.env.CHROME_CHANNEL || 'chrome',
    headless: true, args: process.platform === 'darwin' ? ['--use-angle=metal'] : []});
  try {
    const page = await browser.newPage({viewport: {width: 820, height: 520}});
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    // Wave and wind bearings are propagation directions. Port wind blows towards -X.
    const port = await measure(page, 'wind', -90), starboard = await measure(page, 'wind', 90);
    assert.ok(port.heel * starboard.heel < 0 && Math.abs(port.heel + starboard.heel) < .02, 'opposite wind must reverse heel');
    assert.ok(port.jib * starboard.jib < 0, 'opposite wind must fill the other side of the jib');
    assert.ok(Math.max(...port.square) - Math.min(...port.square) > .001, 'square sails must load independently');

    const head = await measure(page, 'wave', 180), following = await measure(page, 'wave', 0);
    const stillHz = Math.sqrt(9.81 * 2 * Math.PI / 48) / (2 * Math.PI);
    assert.ok(Math.abs(head.hz - (stillHz + 2.5 / 48)) < .01, 'head-sea pitch encounter frequency');
    assert.ok(Math.abs(following.hz - (stillHz - 2.5 / 48)) < .01, 'following-sea pitch encounter frequency');
    const plus = await measure(page, 'wave', 45), minus = await measure(page, 'wave', -45);
    const peak = Math.max(...plus.yaw.map(Math.abs));
    assert.ok(peak > .001 && plus.yaw.every((v, i) => Math.abs(v + minus.yaw[i]) < .05 * peak),
      'mirrored quartering waves must excite opposite yaw at each phase');
    const stern = await page.evaluate(() => {
      // Prescribe the same immersion on both quarters. A bow impact should
      // not paint a stern wave when anchored, backing, or out of the water.
      Waves.A.fill(0); Boat.waterFlow.fill(0); bowHead.fill(.35);
      Boat.model = M4.ident(); Boat.model[13] = -Boat.ship.depth; Boat.v = 0;
      function pressure(speed, yaw = 0, wet = true) {
        Boat.u = speed; Boat.yawRate = yaw; Boat.waterborne = wet;
        Trail.update(0, S.simT); GAME.render();
        return [...gl.getUniform(PR.ocean.p, PR.ocean.u.uSternHead)];
      }
      return {ahead:pressure(3), port:pressure(3,.25), starboard:pressure(3,-.25),
        stopped:pressure(0), backing:pressure(-2), dry:pressure(3,0,false), error:gl.getError()};
    });
    assert.ok(stern.ahead.every(head => head > 0) && stern.port[0] < stern.port[1]);
    assert.deepEqual(stern.port, stern.starboard.slice().reverse(), 'mirrored turns exchange stern loads');
    for (const state of ['stopped','backing','dry']) assert.deepEqual(stern[state], [0,0], state);
    assert.equal(stern.error, 0);
    assert.deepEqual(errors, []);
    console.log('Directional sail loads, heel, pitch encounter frequency and quartering-wave yaw passed.');
  } finally {
    await browser.close();
  }
}
main().catch(e => { console.error(e); process.exitCode = 1; });
