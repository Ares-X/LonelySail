// Short and sustained helm orders at the same departure, with opposing orders to isolate the helm from the sea.
'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const file = path.resolve(process.argv[2] || path.join(__dirname, '..', 'lone_sail_v2.html'));
const url = pathToFileURL(file).href + '?test';
const deg = 180 / Math.PI;

async function advance(page, frames) {
  return page.evaluate(frames => {
    const start = Boat.heading;
    let grounded = false;
    for (let i = 0; i < frames; i++) {
      GAME.step(1 / 60);
      grounded ||= Boat.ground > 0;
    }
    return {heading: Boat.heading, turn: angWrap(Boat.heading - start), rudder: Boat.rudder,
      speed: Boat.u * 1.944, trim: Boat.autoTrim, grounded};
  }, frames);
}

async function measure(page, ship, left) {
  await page.goto(url);
  await page.keyboard.press('a'); // Cast off under hand steering before setting the paired runs.
  await page.keyboard.press('b');
  await page.locator('[data-ship="' + ship + '"]').click();
  await page.evaluate(() => {
    Boat.u = 3.2;
    Boat.heading = Waves.windAng + Math.PI - Math.PI / 2;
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
  await page.goto(url);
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

async function checkPilotTakeover(page) {
  await page.goto(url);
  await page.locator('#launch').click();
  await page.keyboard.press('r'); // leave auto-trim off before handing over
  await page.keyboard.press('g');
  await page.locator('#chart-coasts').click();
  await page.getByRole('button', {name: /灯岬港/}).click();
  await page.locator('#passage-start').click();
  await advance(page, 90);
  const pilot = () => page.evaluate(() => [PassagePilot.target?.id || null, Boat.autoTrim]);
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
    await page.addInitScript(() => localStorage.removeItem('lone-sail.ship'));
    for (const ship of ['sloop','junk','catamaran','corsair','black-pearl']) {
      const left = await measure(page, ship, true), right = await measure(page, ship, false);
      // Subtract the opposite run to remove the turn induced by waves and wind at rest.
      const relative = left.coast.heading - right.coast.heading;
      const headingEffect = Math.atan2(Math.sin(relative), Math.cos(relative)) * deg / 2;
      assert.ok(Math.abs(left.initial.speed - right.initial.speed) < .001, ship + ' matched entry speed');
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
        GAME.render(); return [document.querySelector('#err').textContent, gl.getError()];
      }), ['', 0]);
    }
    await checkInterframeTap(page);
    await checkPilotTakeover(page);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
}

main().catch(e => { console.error(e); process.exitCode = 1; });
