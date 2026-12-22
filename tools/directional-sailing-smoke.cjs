/* Run with an installed Playwright and Chrome. An optional HTML path selects the game. */
'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const {ensureUnderway,grantFixtureHull,waitForFixtureHull,resetFixtureVoyage}=require('./fleet-fixture.cjs');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const {runBrowserSmoke} = require('./browser.cjs');

const file = process.argv[2] || qaGamePath();
const url = pathToFileURL(path.resolve(file)).href + '?test&nostart';

async function measure(page, kind, degrees) {
  await resetFixtureVoyage(page);
  await page.goto(url);
  await ensureUnderway(page);
  await grantFixtureHull(page,'black-pearl');
  await page.keyboard.press('b');
  await page.locator('[data-ship="black-pearl"]').click();
  await waitForFixtureHull(page,'black-pearl');
  await page.keyboard.press('a');
  return page.evaluate(({kind, degrees}) => {
    const windTest = kind === 'wind', bearing = degrees * Math.PI / 180;
    const speed = windTest ? 0 : 2.5, dt = 1 / 60;
    const input = {steer: 0, sail: 0, sheet: 0}, gust = {dir: 0, k: 1};
    const weather = {...sailQA.Weather.cur, wind: windTest ? 10 : speed, rain: 0};
    // Hold course and speed in open water. During the tow the sails are furled
    // and the air travels with the boat, isolating the incident wave forces.
    sailQA.Islands.active = [];
    Object.assign(sailQA.Boat, {x: 0, z: 0, y: 0, vy: 0, roll: 0, rv: 0, pitch: 0, pv: 0,
      area: windTest ? 1 : 0, sheet: .8, boom: 0, yard: 0, jib: 0, autoTrim: true, waterShip: null});
    sailQA.Waves.originX = sailQA.Waves.originZ = 0;
    sailQA.Waves.A.fill(0); sailQA.Waves.Q.fill(0); sailQA.Waves.shape.fill(0);
    sailQA.Waves.surge = null; sailQA.Waves.setBound = 0; sailQA.Waves.Hs = 0; sailQA.Waves.windSeaHeight = 0;
    sailQA.Waves.windAng = windTest ? bearing : 0;
    if (!windTest) {
      // Single 48 m travelling wave in the same spectrum the game normally samples.
      sailQA.Waves.dir[0] = [Math.sin(bearing), Math.cos(bearing)];
      sailQA.Waves.L[0] = 48; sailQA.Waves.k[0] = 2 * Math.PI / 48;
      sailQA.Waves.om[0] = Math.sqrt(9.81 * sailQA.Waves.k[0]); sailQA.Waves.phi0[0] = .61;
      sailQA.Waves.A[0] = 1.36; sailQA.Waves.Q[0] = .62; sailQA.Waves.shape[0] = .09;
      sailQA.Waves.Hs = 2 * Math.SQRT2 * sailQA.Waves.A[0];
    }
    const crossings = [], yaw = [];
    for (let frame = 0; frame < (windTest ? 14 : 55) / dt; frame++) {
      sailQA.Boat.heading = 0; sailQA.Boat.u = speed; sailQA.Boat.v = 0; sailQA.Boat.yawRate = 0;
      const previousPitch = sailQA.Boat.pitch;
      sailQA.Waves.update(frame * dt);
      sailQA.updateBoat(sailQA.Boat, dt, input, weather, gust);
      if (frame * dt <= 10 || windTest) continue;
      if (sailQA.Boat.pitch > 0 && previousPitch <= 0) crossings.push(frame * dt);
      if (frame % 12 === 0) yaw.push(sailQA.Boat.yawRate / dt);
    }
    sailQA.render();
    if (sailQA.runtimeHalted) throw Error('Voyage halted');
    return {
      heel: sailQA.Boat.roll,
      jib: sailQA.Boat.sailLoads.find(p => p.sail.rig === 'jib').billow,
      square: sailQA.Boat.sailLoads.filter(p => p.sail.rig === 'square').map(p => p.billow),
      hz: crossings.length > 1 ? (crossings.length - 1) / (crossings.at(-1) - crossings[0]) : 0,
      yaw
    };
  }, {kind, degrees});
}

// Settled speeds under canvas alone on a flat sea, held on course. Each trial gives the wind (m/s), the true-wind
// angle in degrees, the sail set, and a sheet angle when set by hand.
async function flatTrials(page, ship, trials) {
  await resetFixtureVoyage(page);
  await page.goto(url);
  await ensureUnderway(page);
  await grantFixtureHull(page,ship);
  await page.keyboard.press('b');
  await page.locator('[data-ship="'+ship+'"]').click();
  await waitForFixtureHull(page,ship);
  await page.keyboard.press('a');
  return page.evaluate(trials => {
    const {Boat, Waves, Weather, Islands} = sailQA, dt = 1 / 60;
    Islands.active = []; Waves.originX = Waves.originZ = 0;
    Waves.A.fill(0); Waves.Q.fill(0); Waves.shape.fill(0);
    Waves.surge = null; Waves.setBound = Waves.Hs = Waves.windSeaHeight = Waves.windAng = 0;
    return trials.map(({wind, angle, area = 1, sheet, crew = false}) => {
      const weather = {...Weather.cur, wind, rain: 0}, heading = Math.PI * (1 - angle / 180);
      Object.assign(Boat, {y: 0, vy: 0, roll: 0, rv: 0, pitch: 0, pv: 0, u: 1.5, v: 0, area, press: 0, spill: 0,
        aback: 0, waterShip: null, airRig: null, autoTrim: sheet === undefined, sheet: sheet ?? .5});
      if (crew) Object.assign(Boat, {u:0, rudder:0, boom:0, jib:0, yard:0, headYard:0, backMizzen:0, lee:1});
      let forward = 0, upwind = 0;
      for (let i = 0; i < (crew ? 30 : 25) / dt; i++) {
        Object.assign(Boat, {x: 0, z: 0, heading, yawRate: 0});
        sailQA.updateBoat(Boat, dt, {steer: 0, sail: 0, sheet: 0, crew}, weather, {dir: 0, k: 1});
        if (crew && i >= 20 / dt) {
          forward += Boat.u * dt;
          upwind -= Boat.z; // Actual progress, including leeway. Wind blows along +Z.
        }
      }
      return crew ? {knots: forward * 1.944 / 10, vmg: upwind * 1.944 / 10} : Boat.u;
    });
  }, trials);
}

// #1437. Unmodified 221ced56, true-wind angles 90/135/180, in knots.
// A single useful tack is sufficient to prove the best tack beats heading straight upwind.
const reference = {
  sloop: [8.5668,9.5186,9.8589, 9.1656,10.2258,10.6022, 8.4926,10.3673,10.7446],
  junk: [9.1658,10.1634,10.5133, 9.8108,10.9120,11.2945, 9.4393,11.0778,11.4721],
  corsair: [10.2860,11.4369,11.8149, 10.8541,12.2796,12.6982, 10.2422,12.5412,12.8870],
  'black-pearl': [15.5520,15.5525,15.5530, 13.8784,15.5529,15.5535, 12.5877,15.5526,15.5535]
};
async function checkCrew(page, ship) {
  const winds = [5,10,16];
  const trials = winds.flatMap(wind => [90,135,180,0,40].map(angle => ({wind, angle, crew:true})));
  for (const angle of [90,180]) trials.push({wind:10, angle, sheet:.14, crew:true});
  const results = await flatTrials(page, ship, trials);
  for (const [i, wind] of winds.entries()) {
    const [beam, broad, run, head, tack] = results.slice(i*5);
    const label = JSON.stringify({ship,wind,beam,broad,run,head,tack});
    for (const [j, speed] of [beam,broad,run].entries()) {
      assert.ok(Math.abs(speed.knots / reference[ship][3*i+j] - 1) <= .05, label);
    }
    assert.ok(head.vmg >= 2.5 && tack.vmg >= 1.15 * head.vmg, label);
    if (wind === 10) {
      const [tightBeam, tightRun] = results.slice(-2);
      assert.ok(tightBeam.knots <= .75 * beam.knots && tightRun.knots <= .85 * run.knots,
        label + JSON.stringify({tightBeam,tightRun}));
    }
  }
}

runBrowserSmoke(async browser=>{
    const page = await browser.newPage({viewport: {width: 820, height: 520}});
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    // Wave and wind bearings are propagation directions. Port wind blows towards -X.
    const port = await measure(page, 'wind', -90), starboard = await measure(page, 'wind', 90);
    assert.ok(port.heel * starboard.heel < 0 && Math.abs(port.heel + starboard.heel) < .02, 'opposite wind must reverse heel');
    assert.ok(port.jib * starboard.jib < 0, 'opposite wind must fill the other side of the jib');
    assert.ok(Math.max(...port.square) - Math.min(...port.square) > .001, 'square sails must load independently');

    for (const ship of ['corsair', 'black-pearl']) {
      const reach = {wind: 7, angle: 95};
      const [crew, ...sheets] = await flatTrials(page, ship, [reach, ...[.4, .53, .66, .8, .93, 1.1].map(sheet => ({...reach, sheet}))]);
      const hand = Math.max(...sheets);
      assert.ok(crew > .95 * hand, `${ship} on a beam reach: crew trim ${crew.toFixed(2)} m/s, best by hand ${hand.toFixed(2)} m/s`);
    }
    for (const ship of ['sloop', 'corsair', 'black-pearl']) {
      const [breeze, breezeReefed, gale, galeReefed] = await flatTrials(page, ship,
        [7, 20].flatMap(wind => [1, .6].map(area => ({wind, angle: 60, area}))));
      assert.ok(breeze > 1.1 * breezeReefed, `${ship} in a breeze: full sail ${breeze.toFixed(2)} m/s, reefed ${breezeReefed.toFixed(2)} m/s`);
      assert.ok(galeReefed > gale, `${ship} in a gale: full sail ${gale.toFixed(2)} m/s, reefed ${galeReefed.toFixed(2)} m/s`);
    }

    for (const ship of Object.keys(reference)) await checkCrew(page, ship);
    const head = await measure(page, 'wave', 180), following = await measure(page, 'wave', 0);
    const stillHz = Math.sqrt(9.81 * 2 * Math.PI / 48) / (2 * Math.PI);
    assert.ok(Math.abs(head.hz - (stillHz + 2.5 / 48)) < .01, 'head-sea pitch encounter frequency');
    assert.ok(Math.abs(following.hz - (stillHz - 2.5 / 48)) < .01, 'following-sea pitch encounter frequency');
    const plus = await measure(page, 'wave', 45), minus = await measure(page, 'wave', -45);
    const peak = Math.max(...plus.yaw.map(Math.abs));
    assert.ok(peak > .001 && plus.yaw.every((v, i) => Math.abs(v + minus.yaw[i]) < .05 * peak),
      'mirrored quartering waves must excite opposite yaw at each phase');
    assert.deepEqual(errors, []);
    console.log('Directional sail loads, heel, pitch encounter frequency, quartering-wave yaw, square-rig reaching trim and reefing in a gale passed.');
});
