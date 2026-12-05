// Sail one unbroken parallel from Star Tide with the normal helm, automatic
// sheets and natural weather. The browser advances the same 20 ms hull solver
// offline and renders a frame every five simulated minutes.
'use strict';
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const gameFile = path.resolve(__dirname, '../lone_sail_v2.html');

function sailLeg({start, width}) {
  const dt = .12;
  let maxStep = 0, minDepth = Infinity, groundContacts = 0, seam = null;
  const fairway = DEPARTURE.z + 7360;
  for (let i = 0; i < 2500; i++) {
    const x = Weather.absX(), z = Weather.absZ();
    const remaining = width - (x - start.x);
    // Follow the open northern belt, then rejoin the departure parallel.
    const lane = start.z + (fairway - start.z) * smooth(300, 3500, remaining);
    const desired = Math.atan2(700, clamp(lane - z, -400, 400));
    const slip = clamp(Math.atan2(Boat.v, Math.max(1, Boat.u)), -.14, .14);
    const turn = angWrap(desired - Boat.heading) - slip - Boat.yawRate * .9;
    Keys.KeyA = turn > .055;
    Keys.KeyD = turn < -.055;
    Keys.KeyW = Boat.area < .95;
    GAME.step(dt);
    const nextX = Weather.absX(), nextZ = Weather.absZ();
    const advance = Math.hypot(nextX - x, nextZ - z);
    maxStep = Math.max(maxStep, advance);
    if (i % 25 === 0) minDepth = Math.min(minDepth, -Islands.chartDepth(nextX, nextZ));
    if (Boat.ground > .01) groundContacts++;
    const from = Globe.dx(x - DEPARTURE.x), to = Globe.dx(nextX - DEPARTURE.x);
    if (to < from - width / 2) seam = { from, to, advance, time: S.simT };
    if (nextX - start.x >= width) break;
  }
  GAME.render();
  return { x: Weather.absX(), z: Weather.absZ(), distance: S.dist, time: S.simT,
    region: SeaRegions.at(Weather.absX(), Weather.absZ())?.id,
    sameDocument: performance.timeOrigin === start.documentTime,
    originX: Waves.originX, maxStep, minDepth, groundContacts, seam,
    glError: document.querySelector('#c').getContext('webgl2').getError() };
}

async function main() {
  const source = fs.readFileSync(gameFile);
  const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome',
    args: process.platform === 'darwin' ? ['--use-angle=metal'] : [] });
  try {
    const page = await browser.newPage({viewport:{width:480,height:283}});
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(() => {
      let seed = 9848;
      Math.random = () => ((seed = (Math.imul(seed,1664525)+1013904223) >>> 0) / 4294967296);
    });
    await page.goto(pathToFileURL(gameFile).href + '?test&scene=star-tide');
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
      assert.deepEqual([last.sameDocument,last.groundContacts,last.glError],[true,0,0]);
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
      departure:start.region, arrival:last.region, worldWidthMetres:width,
      distanceSailedMetres:last.distance-start.distance,
      eastWestDisplacementMetres:last.x-start.x, distanceFromDepartureMetres:closure,
      simulatedSeconds:last.time-start.time, longitudeCrossings:crossings,
      maxPhysicsStepMetres:Math.max(...log.map(p=>p.maxStep)),
      minSampledDepthMetres:Math.min(...log.map(p=>p.minDepth)),
      sameDocument:true, groundContacts:0, webGLErrors:0
    }, null, 2));
  } finally { await browser.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
