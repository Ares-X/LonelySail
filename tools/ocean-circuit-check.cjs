// Sail one unbroken parallel from Star Tide with the normal helm, automatic
// sheets and natural weather. The browser advances the same 20 ms hull solver
// offline and renders a frame every five simulated minutes.
'use strict';
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright-core');
const gameFile = path.resolve(__dirname, '../lonelysail.html');

function sailLeg({start, width}) {
  const dt = .12;
  let maxStep = 0, minDepth = Infinity, groundContacts = 0, seam = null;
  const warnings = new Set();
  let reefedSeconds = 0;

  for (let i = 0; i < 2500; i++) {
    const x = Weather.absX(), z = Weather.absZ();
    const remaining = width - (x - start.x);
    // Sail west in the northern ocean. Skirt the west wind in the strait on
    // its southern side, then return to the original latitude for landfall.
    const lookAhead = 500;
    const straitDistance = Math.abs(Globe.dx(x + lookAhead - SeaRegions.places[5].x));
    const fairway = DEPARTURE.z + 5100 + 2260 * smooth(1600, 5700, straitDistance);
    const lane = start.z + (fairway - start.z) * smooth(300, 3500, remaining - lookAhead);
    const lookout = VoyageSurvival.lookout;
    const facingCrest = lookout && !lookout.impact && lookout.seconds > 0;
    if (facingCrest) warnings.add(lookout.id);
    const desired = facingCrest ? lookout.bearing : Math.atan2(lookAhead, clamp(lane - z, -620, 620));
    const slip = clamp(Math.atan2(Boat.v, Math.max(1, Boat.u)), -.14, .14);
    const turn = angWrap(desired - Boat.heading) - slip - Boat.yawRate * .9;
    const helm = turn * (Boat.u - Boat.waterFlow[5] < -.06 ? -1 : 1);
    Keys.KeyA = helm > .055;
    Keys.KeyD = helm < -.055;
    const roughChannel = SeaRisk.current.level >= 3 && Waves.Hs >= 2;
    const cruisingSail = .95 - .56 * smooth(7, 17, Boat.aws);
    const maxSail = facingCrest ? .10 : roughChannel ? .35 : 1;
    const sail = Math.min(cruisingSail, maxSail);
    if (roughChannel && Boat.area <= .37) reefedSeconds += dt;
    Keys.KeyW = Boat.area < sail - .015;
    Keys.KeyS = Boat.area > sail + .015;
    GAME.step(dt);
    const nextX = Weather.absX(), nextZ = Weather.absZ();
    const advance = Math.hypot(nextX - x, nextZ - z);
    maxStep = Math.max(maxStep, advance);
    if (i % 25 === 0) minDepth = Math.min(minDepth, -Islands.chartDepth(nextX, nextZ));
    if (Boat.ground > .01) groundContacts++;
    const from = Globe.dx(x - DEPARTURE.x), to = Globe.dx(nextX - DEPARTURE.x);
    if (to < from - width / 2) seam = { from, to, advance, time: S.simT };
    if (nextX - start.x >= width || VoyageSurvival.phase !== 'aboard') break;
  }
  GAME.render();
  return { x: Weather.absX(), z: Weather.absZ(), distance: S.dist, time: S.simT,
    region: SeaRegions.at(Weather.absX(), Weather.absZ())?.id,
    sameDocument: performance.timeOrigin === start.documentTime,
    originX: Waves.originX, maxStep, minDepth, groundContacts, seam,
    ship: Boat.ship.id, phase: VoyageSurvival.phase, condition: VoyageSurvival.condition(),
    warnings: [...warnings], reefedSeconds, sea: SeaRisk.current.id, waveHeight: Waves.Hs, wind: Weather.cur.wind,
    flood: VoyageSurvival.flood, pilot: PassagePilot.target?.id, casualty: VoyageSurvival.pending?.reason,
    glError: document.querySelector('#c').getContext('webgl2').getError() };
}

async function main() {
  const source = fs.readFileSync(gameFile);
  const browser = await chromium.launch({ headless: true, channel: process.env.CHROME_CHANNEL || 'chrome',
    args: process.platform === 'darwin' ? ['--use-angle=metal'] : [] });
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
    await page.waitForFunction(() => Ledger.loaded && VoyageSurvival.loaded);
    // Provision the purchase at the home shipyard before entering Star Tide.
    await page.evaluate(() => Ledger.change(draft => {
      draft.coins += FLEET.find(ship => ship.id === 'black-pearl').price;
    }));
    await page.keyboard.press('b');
    await page.locator('#fleet [data-ship="black-pearl"]').click();
    await page.waitForFunction(() => Ledger.state.fleet.owned['black-pearl'] && Boat.ship.id === 'black-pearl');
    await page.goto(url + '?test&scene=star-tide');
    await page.waitForFunction(() => Ledger.loaded && VoyageSurvival.loaded && Boat.ship.id === 'black-pearl');
    const {start,width} = await page.evaluate(() => ({
      width: Globe.width,
      start: {x:Weather.absX(),z:Weather.absZ(),distance:S.dist,time:S.simT,
        documentTime:performance.timeOrigin,region:SeaRegions.at(Weather.absX(),Weather.absZ())?.id}
    }));
    const log = [];
    let last;
    for (let i = 0; i < 220; i++) {
      last = await page.evaluate(sailLeg, {start,width});
      log.push(last);
      assert.equal(last.phase, 'aboard', JSON.stringify(last));
      assert.equal(last.ship, 'black-pearl', JSON.stringify(last));
      if (i % 20 === 0) console.error('已向西航行', Math.round((last.x-start.x)/1000), '公里');
      assert.deepEqual([last.sameDocument,last.groundContacts,last.glError],[true,0,0],JSON.stringify(last));
      assert.ok(last.maxStep < 5 && last.minDepth > 4, JSON.stringify(last));
      if (last.x - start.x >= width) break;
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
