// Sail west around the world from Star Tide with the normal helm, automatic
// sheets and natural weather. The browser advances the same 20 ms hull solver
// offline and renders a frame every five simulated minutes.
'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const {waitForVoyageFrame} = require('./game-ready.cjs');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const {launchBrowser} = require('./browser.cjs');
const gameFile = qaGamePath();

function sailLeg({start, width}) {
  const dt = .12;
  let maxStep = 0, minDepth = Infinity, groundContacts = 0, seam = null;
  const warnings = new Set();
  let reefedSeconds = 0, arrived = false;

  const hand = window.helmWatch ??= {since: new Map(), next: 0, orders: new Set()};
  function key(name, down) {
    if (hand.orders.has(name) === down) return;
    dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', {key:name, code:'Key' + name.toUpperCase(), bubbles:true}));
    if (down) hand.orders.add(name); else hand.orders.delete(name);
  }
  for (let i = 0; i < 2500; i++) {
    const x = sailQA.Weather.absX(), z = sailQA.Weather.absZ();
    const remaining = width - (x - start.x);
    // Charted offsets north of home (metres). After skirting the strait
    // pass north of the first continent and south of the second. Leave
    // sea room on both sides for tacks around the two offshore islets.
    const lookAhead = 500;
    const straitDistance = Math.abs(sailQA.Globe.dx(x + lookAhead - sailQA.SeaRegions.places[5].x));
    const west = x + lookAhead - start.x;
    const north = 5100 + 1900 * sailQA.smooth(1600, 5700, straitDistance);
    const channel = sailQA.DEPARTURE.z + north
      - 4500 * sailQA.smooth(14200, 22000, west)
      - 1750 * sailQA.smooth(35000, 38500, west);
    // Once clear of the second continent, regain the departure latitude
    // south of the two islets. Leave room to tack past the shoal at (3400, 4700).
    const lane = channel + (start.z - channel) * sailQA.smooth(48100, 52000, west);
    const lookout = sailQA.VoyageSurvival.lookout;
    const now = sailQA.S.simT, warned = lookout && !lookout.impact && lookout.seconds > 0;
    if (warned && !hand.since.has(lookout.id)) {
      hand.since.set(lookout.id, now);
      warnings.add(lookout.id);
    }
    const facingCrest = warned && now - hand.since.get(lookout.id) >= 2;
    // Aim into the far half of the departure circle. If a tack crosses
    // the meridian wide, steer back to the mark rather than sailing on.
    const track = Math.atan2(Math.min(lookAhead, remaining + 60), sailQA.clamp(lane - z, -620, 620));
    const wind = Math.atan2(-sailQA.Boat.tw[0], -sailQA.Boat.tw[1]);
    const angle = sailQA.angWrap(track - wind);
    // A square rig needs sea room to wear. Stay on one reach through gusts
    // and put the wind on the other quarter when this tack loses ground.
    if (Math.abs(angle) > .25 || !hand.tack) hand.tack = Math.sign(angle) || 1;
    const reach = sailQA.Boat.u < .6 ? 1.35 : 1.12;
    const desired = facingCrest ? lookout.bearing : Math.abs(angle) < reach ? wind + hand.tack * reach : track;
    const slip = sailQA.clamp(Math.atan2(sailQA.Boat.v, Math.max(1, sailQA.Boat.u)), -.14, .14);
    const turn = sailQA.angWrap(desired - sailQA.Boat.heading) - slip - sailQA.Boat.yawRate * .9;
    const helm = turn;
    const roughChannel = sailQA.SeaRisk.current.level >= 3 && sailQA.Waves.Hs >= 2;
    const cruisingSail = .95 - .56 * sailQA.smooth(7, 17, sailQA.Boat.aws);
    const maxSail = facingCrest ? .10 : roughChannel ? .35 : 1;
    const sail = Math.min(cruisingSail, maxSail);
    if (roughChannel && sailQA.Boat.area <= .37) reefedSeconds += dt;
    if (now >= hand.next) {
      // One tap orders a fifth of the canvas. Only change the order when
      // the nearest available setting changes, and give the hand time to move.
      hand.next = now + .45;
      key('a', helm > .055); key('d', helm < -.055);
      key('w', sailQA.Boat.area < sail - .10); key('s', sailQA.Boat.area > sail + .10);
    }
    sailQA.step(dt);
    const nextX = sailQA.Weather.absX(), nextZ = sailQA.Weather.absZ();
    const advance = Math.hypot(nextX - x, nextZ - z);
    maxStep = Math.max(maxStep, advance);
    if (i % 25 === 0) minDepth = Math.min(minDepth, -sailQA.Islands.chartDepth(nextX, nextZ));
    if (sailQA.Boat.ground > .01) groundContacts++;
    const from = sailQA.Globe.dx(x - sailQA.DEPARTURE.x), to = sailQA.Globe.dx(nextX - sailQA.DEPARTURE.x);
    if (to < from - width / 2) seam = { from, to, advance, time: sailQA.S.simT };
    if (sailQA.VoyageSurvival.phase !== 'aboard') break;
    arrived = nextX - start.x >= width && Math.hypot(nextX - start.x - width, nextZ - start.z) < 120;
    if (arrived) break;
  }
  sailQA.render();
  return { x: sailQA.Weather.absX(), z: sailQA.Weather.absZ(), distance: sailQA.S.dist, time: sailQA.S.simT,
    region: sailQA.SeaRegions.at(sailQA.Weather.absX(), sailQA.Weather.absZ())?.id,
    sameDocument: performance.timeOrigin === start.documentTime,
    originX: sailQA.Waves.originX, arrived, maxStep, minDepth, groundContacts, seam,
    ship: sailQA.Boat.ship.id, phase: sailQA.VoyageSurvival.phase, condition: sailQA.VoyageSurvival.condition(),
    warnings: [...warnings], reefedSeconds, sea: sailQA.SeaRisk.current.id, waveHeight: sailQA.Waves.Hs, wind: sailQA.Weather.cur.wind,
    flood: sailQA.VoyageSurvival.flood, pilot: sailQA.PassagePilot.target?.id, casualty: sailQA.VoyageSurvival.pending?.reason,
    halted: sailQA.runtimeHalted };
}

async function main() {
  const source = fs.readFileSync(gameFile);
  const browser = await launchBrowser();
  try {
    const page = await browser.newPage({viewport:{width:480,height:283}});
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(() => {
      let seed = 9848;
      Math.random = () => ((seed = (Math.imul(seed,1664525)+1013904223) >>> 0) / 4294967296);
    });
    const url = pathToFileURL(gameFile).href;
    await page.goto(url + '?test');
    await waitForVoyageFrame(page);
    await page.waitForFunction(() => sailQA.Ledger.loaded && sailQA.VoyageSurvival.loaded);
    // Provision the purchase at the home shipyard before entering Star Tide.
    await page.evaluate(() => sailQA.Ledger.change(draft => {
      draft.coins += sailQA.Shipyard.unlockStatus(sailQA.FLEET.find(ship => ship.id === 'black-pearl'), draft).activePrice;
    }));
    await page.keyboard.press('b');
    await page.locator('#fleet [data-ship="black-pearl"]').click();
    await page.waitForFunction(() => sailQA.Ledger.state.fleet.owned['black-pearl'] && sailQA.Boat.ship.id === 'black-pearl');
    await page.goto(url + '?test&scene=star-tide');
    await waitForVoyageFrame(page);
    await page.waitForFunction(() => sailQA.Ledger.loaded && sailQA.VoyageSurvival.loaded && sailQA.Boat.ship.id === 'black-pearl');
    const {start,width} = await page.evaluate(() => ({
      width: sailQA.Globe.width,
      start: {x:sailQA.Weather.absX(),z:sailQA.Weather.absZ(),distance:sailQA.S.dist,time:sailQA.S.simT,
        documentTime:performance.timeOrigin,region:sailQA.SeaRegions.at(sailQA.Weather.absX(),sailQA.Weather.absZ())?.id}
    }));
    const log = [];
    let last;
    for (let i = 0; i < 220; i++) {
      last = await page.evaluate(sailLeg, {start,width});
      log.push(last);
      assert.equal(last.phase, 'aboard', JSON.stringify(last));
      assert.equal(last.ship, 'black-pearl', JSON.stringify(last));
      if (i % 20 === 0) console.error('已向西航行', Math.round((last.x-start.x)/1000), '公里');
      assert.deepEqual([last.sameDocument,last.groundContacts,last.halted],[true,0,false],JSON.stringify(last));
      assert.ok(last.maxStep < 5 && last.minDepth > 4, JSON.stringify(last));
      if (last.arrived) break;
    }
    const crossings = log.flatMap(leg => leg.seam ? [leg.seam] : []);
    const closure = Math.hypot(last.x - start.x - width, last.z - start.z);
    assert.ok(last.x - start.x >= width && closure < 120, '未回到出发水域：' + closure);
    assert.equal(crossings.length, 1);
    assert.equal(start.region, 'star-tide');
    assert.equal(last.region, start.region);
    assert.deepEqual(errors, []);
    assert.ok(fs.readFileSync(gameFile).equals(source), '测试期间源码已更改');
    console.log(JSON.stringify({
      sourceSHA256:createHash('sha256').update(source).digest('hex'),
      departure:start.region, arrival:last.region, weather:'natural', direction:'westbound', worldWidthMetres:width,
      distanceSailedMetres:last.distance-start.distance,
      eastWestDisplacementMetres:last.x-start.x, distanceFromDepartureMetres:closure,
      simulatedSeconds:last.time-start.time, longitudeCrossings:crossings,
      ship: last.ship, finalCondition: last.condition,
      roughWaterReefedSeconds: Math.round(log.reduce((total, leg) => total + leg.reefedSeconds, 0)),
      weatherWarnings: new Set(log.flatMap(leg => leg.warnings)).size,
      maxPhysicsStepMetres:Math.max(...log.map(p=>p.maxStep)),
      minSampledDepthMetres:Math.min(...log.map(p=>p.minDepth)),
      sameDocument:true, groundContacts:0, webGLErrors:0
    }, null, 2));
  } finally { await browser.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
