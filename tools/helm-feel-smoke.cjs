// Short and sustained helm orders at the same departure, with opposing orders to isolate the helm from the sea.
'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const {waitForVoyageFrame} = require('./game-ready.cjs');
const {grantFixtureHull,waitForFixtureHull,resetFixtureVoyage,openBreezeDeparture}=require('./fleet-fixture.cjs');
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require(process.env.PLAYWRIGHT_PATH || 'playwright');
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
  // Both key transitions occur between physics frames.
  await page.keyboard.press('a');
  const tap = await advance(page, 1);
  assert.ok(tap.rudder * deg > .25 && tap.rudder * deg < 2, 'short press reaches the blade once');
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
async function sailAhead(page, windAngle, command) {
  await resetFixtureVoyage(page,url);
  await openBreezeDeparture(page,url);
  if (windAngle === null) {
    await grantFixtureHull(page,'black-pearl');
    await page.keyboard.press('b');
    await page.locator('[data-ship="black-pearl"]').click();
    await waitForFixtureHull(page,'black-pearl');
  }
  await page.locator('#launch').click();
  if (windAngle !== null) await page.evaluate(degrees => {
    sailQA.Islands.active = [];
    Object.assign(sailQA.Boat, {u: .05, v: 0, heading: 0, yawRate: 0, area: 1, autoTrim: true});
    sailQA.PassagePilot.departureHeading = null;
    sailQA.Waves.A.fill(0); sailQA.Waves.Q.fill(0); sailQA.Waves.shape.fill(0);
    sailQA.Waves.surge = null; sailQA.Waves.Hs = sailQA.Waves.windSeaHeight = sailQA.Waves.setBound = 0;
    sailQA.Waves.setSea = () => {
      sailQA.Waves.windAng = degrees * Math.PI / 180;
      sailQA.Weather.cur.wind = 6;
      sailQA.S.gust.k = 1; sailQA.S.gust.dir = 0;
      sailQA.Boat.heading = 0; sailQA.Boat.yawRate = 0;
    };
  }, windAngle);
  if (command === 'idle') {
    await page.keyboard.press('h');
    await page.keyboard.press('w');
    await page.locator('#help .panel-close').click();
  } else {
    await page.keyboard.down('w');
    if (command === 'tap') await page.keyboard.up('w');
  }
  const run = frames => page.evaluate(frames => {
    const x = sailQA.Boat.x, z = sailQA.Boat.z, forward = sailQA.Boat.fwd();
    for (let i = 0; i < frames; i++) sailQA.step(1 / 60);
    return {knots: sailQA.Boat.u * 1.944, metres: (sailQA.Boat.x - x) * forward[0] + (sailQA.Boat.z - z) * forward[1],
      area: sailQA.Boat.area, ahead: sailQA.input.ahead, wind: Math.hypot(...sailQA.Boat.tw), grounded: sailQA.Boat.ground > 0};
  }, frames);
  const first = await run(360);
  if (command === 'release') await page.keyboard.up('w');
  const next = await run(1), later = await run(179);
  if (command === 'hold') await page.keyboard.up('w');
  assert.ok(!first.grounded && !later.grounded && first.area > .999, 'open-water comparison at full sail');
  assert.equal(first.ahead, command === 'hold' || command === 'release', 'only a sustained helm input requests forward drive');
  assert.equal(next.ahead, command === 'hold', 'releasing W removes the command on the next physics frame');
  if (windAngle !== null) assert.ok(Math.abs(first.wind - 6) < .001, 'identical six metre per second test wind');
  return {first, next, later};
}

async function checkForwardCommand(page) {
  // Wind angles are air velocity relative to the bow: 180° ahead, 0° astern.
  const head = await sailAhead(page, 180, 'hold');
  const beam = await sailAhead(page, 90, 'hold');
  const following = await sailAhead(page, 0, 'hold');
  const coast = await sailAhead(page, 180, 'release');
  const idle = await sailAhead(page, 180, 'idle');
  const heavyHold = await sailAhead(page, null, 'hold');
  const heavyTap = await sailAhead(page, null, 'tap');
  for (const run of [head, beam, following]) {
    assert.ok(run.first.knots > .15 && run.first.metres > .4, 'W moves forward from near rest: ' + JSON.stringify(run));
  }
  assert.ok(following.first.knots > beam.first.knots && following.first.metres > beam.first.metres,
    'the same W order makes the most headway with a following wind');
  assert.ok(beam.first.knots > head.first.knots && beam.first.metres > head.first.metres,
    'beam wind makes more headway than sailing directly upwind');
  assert.ok(head.first.knots > idle.first.knots + .2, 'W at full sail adds drive beyond passive sailing');
  assert.ok(Math.abs(coast.first.knots - head.first.knots) < .01, 'paired runs reach the same release speed');
  assert.ok(coast.next.knots > .9 * coast.first.knots && coast.next.metres > 0, 'key release preserves forward momentum');
  assert.ok(head.later.knots > coast.later.knots + .05 && head.later.metres > coast.later.metres,
    'releasing W ends the added headway; holding it beyond full sail continues to drive');
  assert.ok(heavyHold.first.knots > heavyTap.first.knots && heavyHold.first.metres > heavyTap.first.metres,
    'ordinary Black Pearl departure gains speed from holding W after all canvas is set');
  for (const [name, sample] of Object.entries({head, beam, following, coast, idle, heavyHold, heavyTap})) {
    console.log(name + ' at 6 s:', sample.first.knots.toFixed(2) + ' kn, ' + sample.first.metres.toFixed(2)
      + ' m ahead; next 3 s:', sample.later.knots.toFixed(2) + ' kn, ' + (sample.next.metres + sample.later.metres).toFixed(2) + ' m ahead');
  }
}

async function checkPilotTakeover(page) {
  await resetFixtureVoyage(page,url);
  await openBreezeDeparture(page,url);
  await page.locator('#launch').click();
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
  const browser = await chromium.launch({channel: process.env.CHROME_CHANNEL || 'chrome',
    args: process.platform === 'darwin' ? ['--use-angle=metal'] : []});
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
      assert.deepEqual(await page.evaluate(() => {
        sailQA.render(); return [document.querySelector('#err').textContent, sailQA.gl.getError()];
      }), ['', 0]);
    }
    await checkInterframeTap(page);
    await checkSailOrders(page);
    await checkPilotTakeover(page);
    await checkForwardCommand(page);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
}

main().catch(e => { console.error(e); process.exitCode = 1; });
