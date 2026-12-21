// Short and sustained helm orders at the same departure, with opposing orders to isolate the helm from the sea.
'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const {waitForVoyageFrame} = require('./game-ready.cjs');
const {grantFixtureHull,waitForFixtureHull,resetFixtureVoyage,openBreezeDeparture}=require('./fleet-fixture.cjs');
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {launchBrowser} = require('./browser.cjs');
const file = path.resolve(process.argv[2] || qaGamePath());
const url = pathToFileURL(file).href + '?test';
const deg = 180 / Math.PI;

async function advance(page, frames) {
  return page.evaluate(frames => {
    const start = sailQA.Boat.heading;
    let grounded = false;
    for (let i = 0; i < frames; i++) {
      sailQA.step(1 / 60);
      grounded ||= sailQA.Boat.ground > 0;
    }
    return {heading: sailQA.Boat.heading, turn: sailQA.angWrap(sailQA.Boat.heading - start), rudder: sailQA.Boat.rudder,
      speed: sailQA.Boat.u * 1.944, area: sailQA.Boat.area, trim: sailQA.Boat.autoTrim, grounded};
  }, frames);
}

async function measure(page, ship, left) {
  await resetFixtureVoyage(page,url);
  await openBreezeDeparture(page,url);
  await grantFixtureHull(page,ship);
  await page.keyboard.press('b');
  await page.locator('[data-ship="' + ship + '"]').click();
  await waitForFixtureHull(page,ship);
  await openBreezeDeparture(page,url);
  await waitForFixtureHull(page,ship);
  await page.keyboard.press('a'); // Cast off under hand steering before setting the paired runs.
  await page.evaluate(() => {
    sailQA.HelmAssist.hold = false; // Measure the bare helm, without the course hold.
    // Clear water off the bay, a kilometre and more from any shore.
    sailQA.Waves.originX = sailQA.DEPARTURE.x + 2100; sailQA.Waves.originZ = sailQA.DEPARTURE.z - 380;
    sailQA.Boat.x = sailQA.Boat.z = 0; sailQA.Islands.update(0);
    sailQA.Boat.u = 3.2;
    sailQA.Boat.heading = sailQA.Waves.windAng + Math.PI - Math.PI / 2;
  });
  const initial = await advance(page, 60);
  const key = left ? 'a' : 'd', opposite = left ? 'd' : 'a';
  await page.keyboard.down(key);
  const tap = await advance(page, 6);
  await page.keyboard.up(key);
  const coast = await advance(page, 90);
  await page.keyboard.down(key);
  const held = await advance(page, 120);
  await page.keyboard.up(key);
  await page.keyboard.down(opposite);
  const counter = await advance(page, 18);
  await page.keyboard.up(opposite);
  const released = await advance(page, 90);
  assert.ok([initial, tap, coast, held, counter, released].every(s => !s.grounded && s.speed > 0 && s.trim));
  return {initial, tap, coast, held, counter, released};
}

async function checkInterframeTap(page) {
  await resetFixtureVoyage(page,url);
  await openBreezeDeparture(page,url);
  await page.locator('#launch').click();
  await page.evaluate(() => { sailQA.HelmAssist.hold = false; sailQA.PassagePilot.departureHeading = null; sailQA.Boat.rudder = 0; });
  // Both key transitions occur between physics frames.
  await page.keyboard.press('a');
  const tap = await advance(page, 1);
  assert.ok(tap.rudder * deg > .25 && tap.rudder * deg < 2, 'short press reaches the blade once: ' + tap.rudder * deg);
  const release = await advance(page, 1);
  assert.ok(release.rudder < tap.rudder, 'between-frame press does not stick');
  await advance(page, 120);
  await page.keyboard.press('d');
  await page.keyboard.press('h');
  assert.equal(await page.locator('#help').evaluate(dialog => dialog.open), true);
  await page.locator('#help .panel-close').click();
  const cancelled = await advance(page, 1);
  assert.ok(Math.abs(cancelled.rudder) * deg < .01, 'a modal cancels even an unconsumed press');
  console.log('Between-frame tap and cancelled tap', (tap.rudder*deg).toFixed(2), (cancelled.rudder*deg).toFixed(2), 'degrees');
}

async function checkSailOrders(page) {
  const area = () => page.evaluate(() => sailQA.Boat.area);
  const close = (actual, expected, message) => assert.ok(Math.abs(actual - expected) < .001,
    message + ': expected ' + expected.toFixed(3) + ', saw ' + actual.toFixed(3));
  await resetFixtureVoyage(page,url);
  await openBreezeDeparture(page,url);
  await page.locator('#launch').click();
  close(await area(), .8, 'button casts off with working canvas');
  const helm = page.locator('#helm-read');
  assert.ok(await helm.isVisible(), 'helm is visible with the rig controls folded');
  await page.keyboard.press('s'); // A complete key press between physics frames.
  close((await advance(page, 12)).area, .74, 'the halyard continues moving after release');
  close((await advance(page, 30)).area, .60, 'one tap reefs twenty percentage points');
  await advance(page, 30);
  assert.match(await helm.innerText(), /60\s*%/);
  close(await area(), .60, 'released sail stays at its ordered area');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('s');
  close((await advance(page, 84)).area, .20, 'successive taps accumulate even within one frame');
  await page.keyboard.press('w');
  const moving = (await advance(page, 10)).area;
  await page.keyboard.press('s');
  assert.ok((await advance(page, 1)).area < moving, 'opposite order reverses on the next step');
  await advance(page, 90);
  const before = await area();
  await page.keyboard.down('w');
  close((await advance(page, 84)).area, before + .42, 'held key keeps hauling at thirty points per second');
  await page.keyboard.up('w');
  close((await advance(page, 50)).area, before + .42, 'release after a long hold finishes the order');
  await page.keyboard.down('d');
  const turn = await advance(page, 80);
  const readout = await helm.innerText();
  assert.match(readout, /右/);
  assert.ok(readout.includes(String(Math.round(Math.abs(turn.rudder) * deg))), 'helm shows measured rudder angle: ' + readout);
  await page.keyboard.up('d');
  await resetFixtureVoyage(page,url);
  await openBreezeDeparture(page,url);
  await page.keyboard.press('w');
  close(await area(), .8, 'keyboard casts off with working canvas');
  close((await advance(page, 42)).area, 1, 'the same first W press also raises the sail');
  await page.keyboard.press('s');
  await advance(page, 42);
  await page.keyboard.press('ArrowUp');
  close((await advance(page, 42)).area, 1, 'ArrowUp hauls like W');
  await page.keyboard.press('s');
  await advance(page, 42);
  await page.keyboard.down('w');
  const swapArea = (await advance(page, 6)).area;
  await page.keyboard.down('s');
  close((await advance(page, 2)).area, swapArea, 'opposing held keys cancel');
  await page.keyboard.up('w');
  await page.keyboard.up('s');
  close((await advance(page, 42)).area, swapArea - .2, 'rolling onto the opposite key completes the new order');
  await page.keyboard.press('s');
  await page.keyboard.press('h');
  await page.locator('#help .panel-close').click();
  close((await advance(page, 42)).area, swapArea - .2, 'opening a dialog clears an unfinished sail order');
  await page.goto(url + '&practice&scene=12',{waitUntil:'domcontentloaded',timeout:90000});
  await waitForVoyageFrame(page);
  close((await advance(page, 1)).area, 1, 'authored underway scene opens under its specified canvas');
  console.log('Button and keyboard cast-off, sail taps, repeats, reversal, hold and helm readout passed');
}

// Compare the same wind, course and displacement through the ordinary keyboard
// handler and GAME.step. Only the controlled runs flatten the sea and hold course.
async function sailAhead(page, windAngle, command, crew = true) {
  await resetFixtureVoyage(page,url);
  await openBreezeDeparture(page,url);
  await page.locator('#launch').click();
  await page.evaluate(([degrees, crew]) => {
    sailQA.Islands.active = [];
    Object.assign(sailQA.Boat, {u: .05, v: 0, heading: 0, yawRate: 0, area: 1, autoTrim: true});
    sailQA.HelmAssist.crew = crew;
    sailQA.PassagePilot.departureHeading = null;
    sailQA.Waves.A.fill(0); sailQA.Waves.Q.fill(0); sailQA.Waves.shape.fill(0);
    sailQA.Waves.surge = null; sailQA.Waves.Hs = sailQA.Waves.windSeaHeight = sailQA.Waves.setBound = 0;
    sailQA.Waves.setSea = () => {
      sailQA.Waves.windAng = degrees * Math.PI / 180;
      sailQA.Weather.cur.wind = 6;
      sailQA.S.gust.k = 1; sailQA.S.gust.dir = 0;
      sailQA.Boat.heading = 0; sailQA.Boat.yawRate = 0;
    };
  }, [windAngle, crew]);
  await page.keyboard.down('w');
  const run = frames => page.evaluate(frames => {
    const x = sailQA.Boat.x, z = sailQA.Boat.z, forward = sailQA.Boat.fwd();
    for (let i = 0; i < frames; i++) sailQA.step(1 / 60);
    return {knots: sailQA.Boat.u * 1.944, metres: (sailQA.Boat.x - x) * forward[0] + (sailQA.Boat.z - z) * forward[1],
      area: sailQA.Boat.area, wind: Math.hypot(...sailQA.Boat.tw), grounded: sailQA.Boat.ground > 0};
  }, frames);
  const first = await run(360);
  if (command === 'release') await page.keyboard.up('w');
  const next = await run(1), later = await run(179);
  if (command === 'hold') await page.keyboard.up('w');
  assert.ok(!first.grounded && !later.grounded && first.area > .999, 'open-water comparison at full sail');
  assert.ok(Math.abs(first.wind - 6) < .001, 'identical six metre per second test wind');
  return {first, next, later};
}

async function checkForwardCommand(page) {
  // Wind angles are air velocity relative to the bow: 180° ahead, 0° astern.
  const head = await sailAhead(page, 180, 'hold');
  const beam = await sailAhead(page, 90, 'hold');
  const following = await sailAhead(page, 0, 'hold');
  const coast = await sailAhead(page, 180, 'release');
  const canvasHead = await sailAhead(page, 180, 'hold', false);
  const canvasBeam = await sailAhead(page, 90, 'hold', false);
  // The author's rule: holding W always goes forward, slower against the wind and faster with it.
  assert.ok(head.later.knots > 2.5, 'the crew walks the boat forward head to wind: ' + JSON.stringify(head));
  assert.ok(beam.later.knots > head.later.knots + 1 && following.later.knots > beam.later.knots,
    'the boat goes faster as the wind comes round behind: ' + JSON.stringify({head, beam, following}));
  assert.ok(Math.abs(head.later.knots - coast.later.knots) < .01, 'the boat keeps going once W is released at full sail');
  // Pro sails on canvas alone.
  assert.ok(canvasHead.later.knots < .3 && canvasBeam.later.knots > 1, 'on canvas alone the boat stalls head to wind: ' + JSON.stringify({canvasHead, canvasBeam}));
  for (const [name, sample] of Object.entries({head, beam, following, coast, canvasHead, canvasBeam})) {
    console.log(name + ' at 6 s:', sample.first.knots.toFixed(2) + ' kn, ' + sample.first.metres.toFixed(2)
      + ' m ahead; next 3 s:', sample.later.knots.toFixed(2) + ' kn, ' + (sample.next.metres + sample.later.metres).toFixed(2) + ' m ahead');
  }
}

// The casual preset reefs in a freshening wind and shakes out to the player's canvas,
// and holds the bow where the tiller was let go. Pro leaves both to the player.
async function checkAssists(page) {
  await resetFixtureVoyage(page,url);
  await openBreezeDeparture(page,url);
  await page.locator('#launch').click();
  await page.keyboard.press('h');
  await page.locator('#help-tabs [data-manual="settings"]').click();
  await page.locator('#assist-preset').selectOption('casual');
  assert.deepEqual(await page.evaluate(() => [sailQA.HelmAssist.trim, sailQA.HelmAssist.reef, sailQA.HelmAssist.hold,
    localStorage.getItem('lone-sail.sail-assist')]), [true, true, true, '{"trim":true,"reef":true,"hold":true,"crew":true}']);
  await page.locator('#assist-hold').uncheck();
  assert.equal(await page.locator('#assist-preset').inputValue(), 'custom', 'a changed item shows the preset as custom');
  await page.locator('#assist-hold').check();
  await page.locator('#help .panel-close').click();
  const sail = (wind, frames) => page.evaluate(([wind, frames]) => {
    sailQA.Islands.active = [];
    sailQA.Waves.A.fill(0); sailQA.Waves.Q.fill(0); sailQA.Waves.shape.fill(0);
    sailQA.Waves.surge = null; sailQA.Waves.Hs = sailQA.Waves.windSeaHeight = sailQA.Waves.setBound = 0;
    sailQA.Waves.setSea = () => {
      sailQA.Waves.windAng = Math.PI / 2; sailQA.Weather.cur.wind = wind;
      sailQA.S.gust.k = 1; sailQA.S.gust.dir = 0;
    };
    const areas = [];
    for (let i = 0; i < frames; i++) { sailQA.step(1 / 60); if (i % 60 === 0) areas.push(sailQA.Boat.area); }
    return {area: sailQA.Boat.area, min: Math.min(...areas), heading: sailQA.Boat.heading, hold: sailQA.PassagePilot.departureHeading};
  }, [wind, frames]);
  await page.evaluate(() => {
    Object.assign(sailQA.Boat, {u: 2, v: 0, heading: 0, yawRate: 0, area: 1});
    sailQA.PassagePilot.departureHeading = null;
  });
  const light = await sail(2, 600);
  assert.ok(light.min > .99, 'full canvas stays set in a light wind: ' + JSON.stringify(light));
  const gale = await sail(18, 1800);
  assert.ok(gale.area < .6, 'the auto-reef takes sail in when the wind freshens: ' + JSON.stringify(gale));
  const eased = await sail(2, 1800);
  assert.ok(eased.area > .99, 'the reef shakes out to the canvas the player set: ' + JSON.stringify(eased));
  await page.keyboard.down('s');
  await advance(page, 90);
  await page.keyboard.up('s');
  const lowered = (await advance(page, 1)).area;
  const kept = await sail(2, 600);
  assert.ok(Math.abs(kept.area - lowered) < .02, 'a sail the player lowered is not raised again: ' + lowered + ' ' + kept.area);
  // Turn, let go, and keep the new heading through ten seconds of sea.
  await page.keyboard.down('a');
  await advance(page, 120);
  await page.keyboard.up('a');
  const letGo = await page.evaluate(() => sailQA.Boat.heading);
  const held = await sail(8, 600);
  assert.ok(held.hold !== null && Math.abs(Math.atan2(Math.sin(held.heading - letGo), Math.cos(held.heading - letGo))) < .15,
    'the bow stays where the tiller was let go: ' + JSON.stringify({letGo, held}));
  await page.keyboard.press('h');
  await page.locator('#help-tabs [data-manual="settings"]').click();
  await page.locator('#assist-preset').selectOption('pro');
  await page.locator('#help .panel-close').click();
  assert.equal(await page.evaluate(() => sailQA.PassagePilot.departureHeading), null, 'turning the hold off hands the tiller back');
  console.log('assists', JSON.stringify({light: light.min, gale: gale.area, eased: eased.area, lowered, kept: kept.area, letGo, held: held.heading}));
}

async function checkPilotTakeover(page) {
  await resetFixtureVoyage(page,url);
  await openBreezeDeparture(page,url);
  await page.locator('#launch').click();
  await page.evaluate(() => { sailQA.HelmAssist.hold = false; });
  await page.keyboard.press('r'); // leave auto-trim off before handing over
  await page.keyboard.press('g');
  await page.locator('#chart-coasts').click();
  await page.getByRole('button', {name: /灯岬港/}).click();
  await page.locator('#passage-start').click();
  await advance(page, 90);
  const pilot = () => page.evaluate(() => [sailQA.PassagePilot.target?.id || null, sailQA.Boat.autoTrim]);
  assert.deepEqual(await pilot(), ['cape', true]);
  await page.keyboard.down('ArrowLeft');
  await advance(page, 6);
  assert.deepEqual(await pilot(), [null, false]);
  await page.evaluate(() => dispatchEvent(new Event('blur')));
  const afterBlur = await advance(page, 90);
  assert.ok(Math.abs(afterBlur.rudder) < .01 && !afterBlur.trim);
  await page.keyboard.up('ArrowLeft');
}

async function main() {
  const browser = await launchBrowser();
  try {
    const page = await browser.newPage({viewport: {width: 840, height: 560}});
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    for (const ship of ['sloop','junk','catamaran','corsair','black-pearl']) {
      const left = await measure(page, ship, true), right = await measure(page, ship, false);
      // Subtract the opposite run to remove the turn induced by waves and wind at rest.
      const relative = left.coast.heading - right.coast.heading;
      const headingEffect = Math.atan2(Math.sin(relative), Math.cos(relative)) * deg / 2;
      assert.ok(Math.abs(left.initial.speed - right.initial.speed) < .001, ship + ' matched entry speed: ' + left.initial.speed + ' / ' + right.initial.speed);
      assert.ok(headingEffect > .02 && left.held.turn > right.held.turn, ship + ' answers a short and a sustained helm');
      for (const [run, side] of [[left, 1], [right, -1]]) {
        assert.ok(run.tap.rudder * side * deg > 1 && run.tap.rudder * side * deg < 8, ship + ' fine 100ms correction');
        assert.ok(run.held.rudder * side * deg > 32, ship + ' full helm after two seconds');
        assert.ok(run.counter.rudder * side * deg < -4, ship + ' counterhelm crosses centre within 300ms');
        assert.ok(Math.abs(run.released.rudder) * deg < .15, ship + ' released helm returns to centre');
      }
      console.log(ship, JSON.stringify({tap: left.tap.rudder * deg, headingEffect,
        full: left.held.rudder * deg, holdTurn: (left.held.turn-right.held.turn)*deg/2,
        counter: left.counter.rudder * deg, released: left.released.rudder * deg,
        speed: left.held.speed}));
      assert.equal(await page.evaluate(() => {
        sailQA.render(); return document.querySelector('#err').textContent;
      }), '');
    }
    await checkInterframeTap(page);
    await checkSailOrders(page);
    await checkPilotTakeover(page);
    await checkForwardCommand(page);
    await checkAssists(page);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
}

main().catch(e => { console.error(e); process.exitCode = 1; });
