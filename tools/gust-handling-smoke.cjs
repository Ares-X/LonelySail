// Paired sailing runs with the same departure, wind, waves and sheet setting.
'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const {waitForVoyageFrame} = require('./game-ready.cjs');
const {waitForFixtureHull}=require('./fleet-fixture.cjs');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const {runBrowserSmoke} = require('./browser.cjs');

const file = path.resolve(process.argv[2] || qaGamePath());
const url = pathToFileURL(file).href + '?test';

async function advance(page, seconds) {
  return page.evaluate(seconds => {
    let heel = 0, drive = 0, speed = 0, ground = false;
    const frames = Math.round(seconds * 30);
    for (let i = 0; i < frames; i++) {
      sailQA.step(1 / 30);
      heel += Math.abs(sailQA.Boat.roll) * 180 / Math.PI;
      drive += sailQA.Boat.drive;
      speed += sailQA.Boat.u * 1.944;
      ground ||= sailQA.Boat.ground > 0;
    }
    const square = sailQA.Boat.airRig.panels.filter(p => p.sail.rig === 'square');
    return {heel: heel / frames, drive: drive / frames, speed: speed / frames, ground,
      roll: Math.abs(sailQA.Boat.roll) * 180 / Math.PI, spill: sailQA.Boat.spill,
      sheet: sailQA.Boat.sheet, area: sailQA.Boat.area, auto: sailQA.Boat.autoTrim,
      courses: square.filter(p => p.sail.reefBand[0] === 0).map(p => p.open),
      topsails: square.filter(p => p.sail.reefBand[0] > 0).map(p => p.open)};
  }, seconds);
}

async function passage(page, ship, hold, auto, windAngle = 65) {
  // Practice mode lets these matched runs prescribe the wind independently of campaign shelter.
  await page.goto(url+'&practice&scene=01');
  // Keys sent before the scene has its resources are only queued as a departure.
  await waitForVoyageFrame(page);
  await page.keyboard.press('b');
  await page.locator('[data-ship="' + ship + '"]').click();
  await waitForFixtureHull(page,ship);
  await page.keyboard.press('a'); // Cast off under hand steering before setting the paired runs.
  // Start on a close reach. Use the game's wind, waves, heel and speed
  // integration throughout. Leave the rudder free equally on both runs.
  await page.evaluate(windAngle => {
    sailQA.HelmAssist.hold=false;
    // Clear water off the bay, a kilometre and more from any shore.
    sailQA.Waves.originX=sailQA.DEPARTURE.x+2100; sailQA.Waves.originZ=sailQA.DEPARTURE.z-380;
    sailQA.Boat.x=sailQA.Boat.z=0; sailQA.Islands.update(0);
    sailQA.Weather.init(sailQA.OVR.find(preset => preset.name === '大风'));
    sailQA.Waves.windAng = sailQA.Weather.windBearing(sailQA.Weather.cur.storm);
    sailQA.Boat.heading = sailQA.Waves.windAng + Math.PI - windAngle * Math.PI / 180;
    sailQA.Boat.sheet = .66; sailQA.Boat.area=.8; sailQA.Boat.u = 3.2; sailQA.Boat.autoTrim=true;
  }, windAngle);
  // Compare the canvas alone: a passing crest rolls the square-riggers more than their courses do.
  await page.evaluate(() => {
    const {Waves} = sailQA;
    Waves.A.fill(0); Waves.Q.fill(0); Waves.shape.fill(0);
    Waves.surge = null; Waves.Hs = Waves.windSeaHeight = Waves.setBound = 0;
    Waves.setSea = () => {}; Waves.stormEncounter = () => null;
  });
  if (!auto) await page.keyboard.press('r');
  const entry = await advance(page, 2);
  if (hold) await page.keyboard.down('x');
  const gust = await advance(page, 3);
  const held = await advance(page, 3);
  if (hold) await page.keyboard.up('x');
  const free = await advance(page, 9);
  const error = await page.evaluate(() => {
    sailQA.render();
    return [sailQA.runtimeHalted, document.querySelector('#err').textContent.trim()];
  });
  assert.deepEqual(error, [false, '']);
  return {entry, gust, held, free};
}

// Two patches in the same clear-water scene, close enough to share the weather.
async function crossPatch(page, dx, dz) {
  await page.goto(url + '&practice&scene=11');
  await waitForVoyageFrame(page);
  return page.evaluate(({dx, dz}) => {
    sailQA.HelmAssist.crew = false; // Compare what the canvas alone draws from each patch.
    sailQA.Boat.x += dx; sailQA.Boat.z += dz;
    sailQA.Boat.heading = sailQA.Waves.windAng + Math.PI - 1.6;
    sailQA.Boat.u = 2; sailQA.Boat.sheet = .85; sailQA.Boat.autoTrim = false;
    sailQA.warm(1); sailQA.render();
    // The ocean pass sets uGustWater from these values.
    const W = sailQA.Weather.cur, smooth = sailQA.smooth;
    const offsetX = sailQA.Waves.originX % 512 - sailQA.S.gust.shiftX, offsetZ = sailQA.Waves.originZ % 512 - sailQA.S.gust.shiftZ;
    const storm = W.storm, visible = smooth(.8, 4.2, W.wind) * (1 - .43 * smooth(11, 24, W.wind));
    const patch = sailQA.windPatch(sailQA.Boat.x + offsetX, sailQA.Boat.z + offsetZ, storm);
    return {surface: patch.base + storm * patch.shear, visible, wind: Math.hypot(...sailQA.Boat.tw),
      drive: sailQA.Boat.drive, speed: sailQA.Boat.u, grounded: sailQA.Boat.ground};
  }, {dx, dz});
}

async function touchRecovery(browser) {
  const context = await browser.newContext({viewport: {width: 390, height: 844},
    hasTouch: true, isMobile: true, deviceScaleFactor: 1});
  try {
    const page = await context.newPage();
    await page.goto(url);
    await page.locator('#launch').tap();
    const button = page.locator('#spill-wind');
    await button.scrollIntoViewIfNeeded();
    const box = await button.boundingBox();
    assert.ok(box && box.width > 0 && box.height > 0, 'touch control visible');
    const touchPoints = [{x: box.x + box.width / 2, y: box.y + box.height / 2}];
    const cdp = await context.newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', {type: 'touchStart', touchPoints});
    assert.ok((await advance(page, 2)).spill > .2, 'touch hold spills wind');
    const helm = await page.locator('[data-steer="KeyA"]').boundingBox();
    const helmTouch = {x: helm.x + helm.width / 2, y: helm.y + helm.height / 2, id: 2};
    await cdp.send('Input.dispatchTouchEvent', {type: 'touchStart', touchPoints: [{...touchPoints[0], id: 0}, helmTouch]});
    await advance(page, .5);
    assert.ok(await page.evaluate(() => sailQA.Boat.rudder > .15 && sailQA.Boat.spill > .3), 'can steer and ease together');
    await cdp.send('Input.dispatchTouchEvent', {type: 'touchEnd', touchPoints: []});
    assert.ok((await advance(page, 9)).spill < .04, 'touch release trims back in');
    const rail = await page.locator('#helm-rail').boundingBox();
    assert.ok(rail.x + rail.width < box.x, 'the helm and the sheets sit under separate thumbs');
    const hands = fraction => [{...touchPoints[0], id:0},
      {x:rail.x + rail.width*fraction, y:rail.y + rail.height/2, id:2}];
    await cdp.send('Input.dispatchTouchEvent', {type:'touchStart', touchPoints:hands(.75)});
    assert.ok((await advance(page, 1)).spill > .2);
    assert.ok(await page.evaluate(() => sailQA.Boat.rudder < -.25 && sailQA.Boat.rudder > -.32), 'hold partial starboard helm');
    await cdp.send('Input.dispatchTouchEvent', {type:'touchMove', touchPoints:hands(.25)});
    await advance(page, 1);
    assert.ok(await page.evaluate(() => sailQA.Boat.rudder > .25 && sailQA.Boat.rudder < .32 && sailQA.Boat.spill > .9), 'slide through centre while spilling');
    await cdp.send('Input.dispatchTouchEvent', {type: 'touchCancel', touchPoints: []});
    assert.ok((await advance(page, 9)).spill < .04, 'interrupted touch releases sail');
    assert.ok(await page.evaluate(() => sailQA.TouchHelm.axis === null && Math.abs(sailQA.Boat.rudder) < .01));
    await page.keyboard.down('x');
    assert.ok((await advance(page, 2)).spill > .2);
    await page.evaluate(() => dispatchEvent(new Event('blur')));
    assert.ok((await advance(page, 9)).spill < .04, 'lost window focus releases sail');
    await page.keyboard.up('x');
  } finally { await context.close(); }
}

runBrowserSmoke(async browser=>{
    const page = await browser.newPage({viewport: {width: 800, height: 500}});
    const errors = [];
    page.on('pageerror', err => errors.push(err.message));
    for (const ship of ['sloop', 'junk', 'catamaran', 'corsair', 'black-pearl']) {
      const auto = ship === 'junk' || ship === 'black-pearl';
      const windAngle = ship === 'black-pearl' ? 75 : 65;
      const baseline = await passage(page, ship, false, auto, windAngle);
      const trial = await passage(page, ship, true, auto, windAngle);
      assert.ok(Math.abs(baseline.entry.speed - trial.entry.speed) < .01, 'matched entry speed');
      assert.ok(trial.held.spill > .2 && trial.free.spill < .05, ship + ' responds and recovers');
      assert.ok(!trial.gust.ground && !trial.held.ground && !trial.free.ground, 'clear of shoals');
      assert.equal(trial.free.auto, auto);
      assert.equal(trial.free.area, trial.entry.area);
      if (!auto) assert.equal(trial.free.sheet, trial.entry.sheet);
      // Square-riggers only gather the courses. Their topsails keep them heeled.
      assert.ok(ship === 'corsair' || ship === 'black-pearl' || trial.held.heel < baseline.held.heel - .2, ship + ' heels less under the same wind: ' + JSON.stringify([baseline.held.heel, trial.held.heel, baseline.held.speed, trial.held.speed]));
      assert.ok(trial.held.speed < baseline.held.speed - .1, ship + ' sacrifices speed by holding the line out');
      if (ship === 'corsair' || ship === 'black-pearl') {
        assert.ok(trial.held.courses.length > 0 && trial.held.topsails.length > 0);
        assert.ok(trial.held.courses.every((open, i) => open < baseline.held.courses[i] - .05), 'courses gather');
        assert.deepEqual(trial.held.topsails, baseline.held.topsails, 'upper canvas stays spread');
        assert.ok(trial.free.courses.every((open, i) => open > trial.held.courses[i]), 'courses reopen');
      }
      console.log(ship, 'mean heel', baseline.held.heel.toFixed(2), trial.held.heel.toFixed(2),
        'degrees; forward speed', baseline.held.speed.toFixed(2), trial.held.speed.toFixed(2), 'knots');
    }
    // Opposite tack and a different point of sail.
    const beam = await passage(page, 'sloop', false, false, -90);
    const eased = await passage(page, 'sloop', true, false, -90);
    assert.ok(eased.held.heel < beam.held.heel && eased.held.drive < beam.held.drive, 'opposite beam reach spills wind');
    console.log('opposite beam reach, mean heel', beam.held.heel.toFixed(2), eased.held.heel.toFixed(2), 'degrees');
    const lull = await crossPatch(page, -20, -56), puff = await crossPatch(page, 60, 40);
    assert.ok(lull.visible > .5 && puff.visible > .5 && lull.surface < -.7 && puff.surface > .7);
    assert.ok(puff.wind > lull.wind + 1 && puff.drive > lull.drive && puff.speed > lull.speed);
    assert.deepEqual([lull.grounded, puff.grounded], [0, 0]);
    console.log('Adjacent wind patches (m/s)', lull.wind.toFixed(2), puff.wind.toFixed(2));
    await touchRecovery(browser);
    assert.deepEqual(errors, []);
    console.log('Touch hold, release, interruption and focus loss passed.');
});
