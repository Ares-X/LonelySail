// #554. Compare like-for-like starts, rudder response, tacks, a squall and a
// grounding. Each scenario begins with the preset chosen in the game settings.
'use strict';
const assert = require('node:assert/strict');
const {launchBrowser} = require('./browser.cjs');
const {waitForVoyageFrame} = require('./game-ready.cjs');
const {fileURLToPath} = require('node:url');
const {board, trial, grounding, url: gameFile} = require('./upwind-tacking-smoke.cjs');
const url = 'https://helm.test/?test';

async function selectPreset(page, mode) {
  await page.keyboard.press('h');
  await page.locator('#help-tabs [data-manual="settings"]').click();
  await page.locator('#assist-preset').selectOption(mode);
  assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('lone-sail.sail-assist'))),
    {trim: mode !== 'pro', reef: mode === 'casual', hold: mode !== 'pro', crew: mode !== 'pro'});
  await page.locator('#help .panel-close').click();
  assert.deepEqual(await page.evaluate(() => {
    const {HelmAssist: h, Boat} = sailQA;
    return [h.preset(), Boat.autoTrim, h.reef, h.hold];
  }), [mode, mode !== 'pro', mode === 'casual', mode !== 'pro']);
}

// Observe a sustained sheet error and wait half a second before hauling.
// Release at the mark. These are the player's Q/E keys, including luffing.
function installTrimmer() {
  const {Boat, S, step} = sailQA;
  let wanted = 0, since = 0, held = '';
  const key = (name, down) => dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup',
    {key: name, code: 'Key' + name.toUpperCase(), bubbles: true}));
  window.sheetOrders = 0;
  window.helmStep = (...args) => {
    if (Boat.autoTrim) throw Error('automatic trim took over');
    const gap = Boat.ideal - Boat.sheet;
    const side = Math.abs(gap) > .05 ? Math.sign(gap) : 0;
    if (side !== wanted) {
      since = S.simT;
      wanted = side;
    }
    if (held && (held === 'e' ? gap <= 0 : gap >= 0)) {
      key(held, false);
      held = '';
    }
    if (!held && side && S.simT - since >= .5) {
      held = side > 0 ? 'e' : 'q';
      key(held, true);
      window.sheetOrders++;
    }
    step(...args);
  };
}

// Steer for a beam reach before the timed turn. Use the touch rail at
// human intervals and the actual key events for the sustained haul and turn.
function handle({turn, angle}) {
  const {Boat, Waves, Weather, PassagePilot, TouchHelm, S, angWrap} = sailQA;
  const step = window.helmStep || sailQA.step;
  const deg = 180 / Math.PI, dt = 1 / 60;
  const key = (name, down) => dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup',
    {key: name, code: 'Key' + name.toUpperCase(), bubbles: true}));
  // With no heading hold, mirror the beam reach for the same downwind
  // test on either tack. The casual profile also tests turning to weather.
  const tack = turn === 'a' && !sailQA.HelmAssist.hold ? -1 : 1;
  const course = angle ? Waves.windAng + Math.PI + angle / deg : tack * Math.PI / 2;
  const result = {ship: Boat.ship.id, turn, angle};
  PassagePilot.departureHeading = null;
  if (!angle) {
    Waves.A.fill(0); Waves.Q.fill(0); Waves.shape.fill(0);
    Waves.surge = null; Waves.Hs = Waves.windSeaHeight = Waves.setBound = 0;
    Waves.setSea = () => { Waves.windAng = 0; Weather.cur.wind = 6; S.gust.k = 1; S.gust.dir = 0; };
    Waves.stormEncounter = () => null;
    Object.assign(Boat, {u: 0, v: 0, yawRate: 0, rudder: 0, area: 0});
    key('w', true);
  }
  Boat.heading = course;
  const lift = [], roll = [], speed = [];
  for (let i = 1; i <= (angle ? 90 : 40) * 60; i++) {
    if (i % 15 === 1) TouchHelm.set(2.4 * Boat.yawRate - 2.8 * angWrap(course - Boat.heading));
    step(dt, 0);
    const knots = Boat.u * 1.944;
    if (angle && i > 30 * 60) {
      lift.push(Boat.y - .45 * Boat.ship.length * Math.sin(Boat.pitch));
      roll.push(Math.abs(Boat.roll) * deg);
    }
    if (Boat.area >= .999) result.full ??= i * dt;
    if (knots >= 1) result.one ??= i * dt;
    if (knots >= 3) result.three ??= i * dt;
    if (i > (angle ? 30 : 35) * 60) speed.push(knots);
  }
  const mean = values => values.reduce((a, b) => a + b) / values.length;
  const p95 = values => values.sort((a,b) => a - b)[Math.ceil(.95 * values.length) - 1];
  result.knots = mean(speed);
  if (angle) {
    result.lift = p95(lift) - mean(lift);
    result.roll = p95(roll);
    result.hs = Waves.Hs;
  } else key('w', false);
  TouchHelm.release();
  const before = Boat.heading;
  key(turn, true);
  for (let i = 1; i <= 300; i++) {
    step(dt, 0);
    if (Math.abs(Boat.rudder) >= .30) result.half ??= i * dt;
    if (Math.abs(Boat.rudder) >= .54) result.ninety ??= i * dt;
    if (i === 60) result.rate1 = Boat.yawRate * deg;
  }
  key(turn, false);
  const released = Boat.heading;
  result.rate5 = Boat.yawRate * deg;
  result.sweep = angWrap(released - before) * deg;
  if (!angle) {
    for (let i = 1; i <= 600; i++) {
      step(dt, 0);
      if (Math.abs(Boat.yawRate) * deg <= .5) result.stop ??= i * dt;
    }
    result.offset = angWrap(Boat.heading - released) * deg;
    result.held = PassagePilot.steadyCourse?.source === 'helm-hold';
    key(turn, true);
    step(dt, 0);
    result.manual = !PassagePilot.steadyCourse;
    key(turn, false);
  }
  if (window.helmStep) result.sheetOrders = window.sheetOrders;
  sailQA.render();
  return result;
}

// The fixed fender is struck squarely. On the shoal the keel instead
// ploughs progressively into a slope; record both the first and tenth second.
async function pier(page) {
  return page.evaluate(async () => {
    const {Boat, HARBOURS, Weather, Waves, S, Shipyard, harbourWorks} = sailQA;
    const home = HARBOURS.find(p => p.id === 'home'), pier = harbourWorks.home;
    const id = Boat.ship.id, before = Shipyard.fit(id).condition;
    sailQA.returnToVoyage({...sailQA.voyagePosition(), x:home.x + pier.x - pier.halfWidth - Boat.ship.length * .48 - 1,
      z:home.z + pier.z, heading:Math.PI / 2, u:2.5, v:0, area:0});
    Waves.A.fill(0); Waves.Q.fill(0); Waves.shape.fill(0);
    Waves.surge = null; Waves.Hs = Waves.windSeaHeight = Waves.setBound = 0;
    Waves.setSea = () => { Waves.windAng = 0; Weather.cur.wind = 6; S.gust.k = 1; S.gust.dir = 0; };
    const strike = Shipyard.strike.bind(Shipyard), strikes = [];
    Shipyard.strike = (...args) => {
      const result = strike(...args);
      strikes.push(result);
      return result;
    };
    const knots = () => Math.hypot(Boat.u, Boat.v) * 1.944;
    let impact;
    for (let i = 0; i < 120 && Boat.ground <= 0; i++) {
      impact = knots();
      sailQA.step(1 / 60);
    }
    for (let i = 0; i < 60; i++) sailQA.step(1 / 60);
    await Promise.all(strikes);
    return {id, impact, after:knots(), strikes:strikes.length, loss:before - Shipyard.fit(id).condition};
  });
}

async function run(browser, mode) {
    const page = await browser.newPage({viewport: {width: 1280, height: 720}});
    // Preset persistence across navigations needs a shared storage origin.
    // Serve the same offline build locally. file: storage is browser-dependent.
    await page.route('https://helm.test/**', route => route.request().isNavigationRequest()
      ? route.fulfill({path: fileURLToPath(gameFile), contentType: 'text/html'})
      : route.fulfill({status: 404}));
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    const checks = [];
    const check = (pass, item, row) => { if (!pass) checks.push({item, row}); };
    const log = row => console.log(JSON.stringify(row, (_, value) => typeof value === 'number' ? +value.toFixed(3) : value));
    for (const ship of ['sloop', 'junk', 'corsair', 'black-pearl']) {
      await board(page, ship, url);
      await selectPreset(page, mode);
      if (mode === 'pro' && ship === 'sloop') {
        // R is a temporary override. A manual sheet order must take back
        // control without changing the stored preference for a new voyage.
        for (const key of ['q', 'e']) {
          await page.keyboard.press('r');
          assert.ok(await page.evaluate(() => sailQA.Boat.autoTrim));
          await page.keyboard.down(key);
          await page.evaluate(() => sailQA.step(1 / 60));
          await page.keyboard.up(key);
          assert.deepEqual(await page.evaluate(() => [sailQA.Boat.autoTrim, sailQA.HelmAssist.preset()]), [false, 'pro']);
        }
      }
      const starTide = async () => {
        await page.goto(url + '&scene=star-tide');
        await waitForVoyageFrame(page);
        await page.waitForFunction(id => sailQA.VoyageSurvival.loaded && sailQA.Boat.ship.id === id, ship);
        assert.equal(await page.evaluate(() => sailQA.HelmAssist.preset()), mode);
        if (mode === 'pro') await page.evaluate(installTrimmer);
      };
      const square = ship === 'corsair' || ship === 'black-pearl';
      await starTide();
      for (const turn of ['d', 'a']) {
        const r = await page.evaluate(handle, {turn});
        log(r);
        const side = turn === 'a' ? 1 : -1;
        check(r.full <= 4 && r.one <= (square ? 8 : 5) && r.three <= (square ? 25 : 12) && r.knots >= 3, 'start', r);
        check(r.half <= .5 && r.ninety <= 1 && side * r.rate1 >= (square ? 1 : 3) &&
          side * r.sweep >= (square ? 7 : 18) && r.stop <= 3, 'response', r);
        check(r.manual && (mode !== 'pro' ? r.held && Math.abs(r.offset) <= 3 : !r.held),
          'release and retake', r);
      }
      await starTide();
      const {recovered, tacks, firstLeg, vmg} = await trial(page, true);
      const beating = {ship, recovered, tacks, firstLeg, vmg};
      if (mode === 'pro') {
        beating.sheetOrders = await page.evaluate(() => window.sheetOrders);
        check(beating.sheetOrders > 0, 'trim by hand', beating);
      }
      log(beating);
      check(recovered !== null && recovered < 45 && (square || recovered <= 25) &&
        tacks >= 1 && firstLeg > .2 && (square || vmg > .2), 'in irons', beating);
      if (mode === 'standard' && square) check(recovered <= 30, 'square rig recovery', beating);
      await starTide();
      const bank = {ship, ...await grounding(page)};
      log(bank);
      check(bank.impactKnots > 4 && bank.knotsAfter10s < Math.min(1.5, bank.impactKnots * .15) && bank.ploughedMetres < 18 &&
        bank.strikes === 1 && bank.loss >= 2 && bank.loss <= 20 && bank.offAfter !== null, 'shoal', bank);
      await starTide();
      const direct = await pier(page);
      log(direct);
      check(direct.impact > 4 && direct.after <= direct.impact / 2 && direct.strikes === 1 &&
        direct.loss >= 2 && direct.loss <= 8, 'direct collision', direct);
    }
    for (const angle of [60, 104]) {
      await page.goto(url + '&practice=prologue&scene=rain-lighthouse');
      await waitForVoyageFrame(page);
      await selectPreset(page, mode);
      if (mode === 'pro') await page.evaluate(installTrimmer);
      const row = await page.evaluate(handle, {turn:'a', angle});
      log(row);
      if (mode === 'pro') check(row.sheetOrders > 0, 'trim by hand', row);
      check(row.hs > 3 && row.knots > 0 && row.roll > 0 && row.lift > 0, 'rain', row);
      if (angle === 60) check(row.lift >= 1.2 && row.lift <= 2.2 && row.roll <= 22 && row.rate5 >= 2, 'bow sea', row);
    }
    assert.deepEqual(errors, []);
    assert.deepEqual(checks, []);
    console.log(mode + ': four hulls, both turns, tacks, groundings and both wave headings passed');
    await page.close();
}

async function main() {
  const modes = ['casual', 'standard', 'pro'];
  const requested = process.argv[2];
  if (requested) assert.ok(modes.includes(requested));
  const browser = await launchBrowser();
  try {
    for (const mode of requested ? [requested] : modes) await run(browser, mode);
  } finally { await browser.close(); }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
