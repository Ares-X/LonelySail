// Every hull can recover from lying head to wind and work to windward by tacking,
// steered through the ordinary tiller input on a flat sea in a steady breeze.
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
// A light coaster, a junk, a square-rigged two-master and the largest ship.
const ships = (process.env.SHIPS || 'sloop,junk,corsair,black-pearl').split(',');

async function board(page, ship) {
  await resetFixtureVoyage(page,url);
  await openBreezeDeparture(page,url);
  if (ship !== 'sloop') {
    await grantFixtureHull(page,ship);
    await page.keyboard.press('b');
    await page.locator('[data-ship="' + ship + '"]').click();
    await waitForFixtureHull(page,ship);
  }
  await page.locator('#launch').click();
  await waitForVoyageFrame(page);
}

function trial(page) {
  return page.evaluate(() => {
    const {Boat, Waves, Weather, S, TouchHelm, PassagePilot, Islands, angWrap} = sailQA;
    Islands.active = [];
    Waves.A.fill(0); Waves.Q.fill(0); Waves.shape.fill(0);
    Waves.surge = null; Waves.Hs = Waves.windSeaHeight = Waves.setBound = 0;
    Waves.setSea = () => { Waves.windAng = 0; Weather.cur.wind = 7; S.gust.k = 1; S.gust.dir = 0; };
    Waves.setSea();
    // Air moves toward windAng, so the bow points into the wind at windAng + π.
    const eye = Math.PI;
    Object.assign(Boat, {heading: eye, u: 0, v: 0, yawRate: 0, area: 1, autoTrim: true});
    PassagePilot.departureHeading = null;
    const noGo = Boat.ship.squareRig ? .95 : .6, dt = 1 / 60;
    const off = () => Math.abs(angWrap(Boat.heading - eye));
    // Steer for close-hauled on one tack with the passage pilot's tiller rule,
    // reversed while the boat makes sternway, until the bow is off and the sail draws.
    const helm = target => {
      const astern = Boat.u - Boat.waterFlow[5] < -.06 ? -1 : 1;
      const error = angWrap(target - Boat.heading);
      TouchHelm.axis = Math.max(-1, Math.min(1, 2.8 * error - 2.4 * Boat.yawRate)) * astern;
      return error;
    };
    let recovered = null, maxOff = 0, maxU = 0;
    const early = [];
    for (let i = 0; i < 60 * 60 && recovered === null; i++) {
      helm(eye + noGo + .3); sailQA.step(dt);
      if (i % 180 === 0) early.push([Math.round(angWrap(Boat.heading - eye) * 57.3), +Boat.u.toFixed(2), +Boat.sheet.toFixed(2), +Boat.boom.toFixed(2), +Boat.rudder.toFixed(2)]);
      maxOff = Math.max(maxOff, off()); maxU = Math.max(maxU, Boat.u);
      if (off() > noGo && Boat.u > .3) recovered = i * dt;
    }
    // Close-hauled on each tack, going about once the boat is 60 m off the wind's line.
    const x0 = Weather.absX(), z0 = Weather.absZ();
    let side = Math.sign(angWrap(Boat.heading - eye)) || 1, tacks = 0, turning = 0, longest = 0, stalls = 0;
    const seconds = 240, trace = [];
    for (let i = 0; i < seconds * 60; i++) {
      const cross = Weather.absX() - x0; // heading eye + θ (side > 0) runs toward −x
      if (!turning && -cross * side > 60) { side = -side; turning = 1e-9; }
      const target = eye + side * (noGo + .3);
      const error = helm(target);
      sailQA.step(dt);
      if (i % 600 === 0) trace.push([Math.round(angWrap(Boat.heading - eye) * 57.3), +Boat.u.toFixed(2), Math.round(cross), +Boat.sheet.toFixed(2), +Boat.awa.toFixed(2)]);
      if (turning) {
        turning += dt;
        if (Math.abs(error) < .2) { tacks++; longest = Math.max(longest, turning); turning = 0; }
        else if (turning > 60) { stalls++; turning = 0; }
      }
    }
    TouchHelm.axis = null;
    const upwind = -(Weather.absZ() - z0); // toward the bow at eye = π
    return {ship: Boat.ship.id, recovered, maxOff, maxU, tacks, stalls, longest, vmg: upwind / seconds, early, trace, knots: Boat.u * 1.944};
  });
}

async function main() {
  const browser = await launchBrowser();
  const errors = [];
  try {
    const page = await browser.newPage({viewport: {width: 1280, height: 720}});
    page.on('pageerror', e => errors.push(e.message));
    const results = [];
    for (const ship of ships) {
      await board(page, ship);
      const r = await trial(page);
      console.log(JSON.stringify(r));
      results.push(r);
      assert.equal(r.ship, ship);
      assert.ok(r.recovered !== null && r.recovered < 90, ship + ' falls off from head to wind and fills its sail');
      assert.ok(r.tacks >= 1, ship + ' goes about on both tacks: ' + JSON.stringify(r));
      assert.ok(r.vmg > .2, ship + ' makes ground to windward: ' + JSON.stringify(r));
    }
    assert.deepEqual(errors, []);
    console.log('Every hull recovers from head to wind and beats to windward');
  } finally { await browser.close(); }
}

main().catch(e => { console.error(e); process.exitCode = 1; });
