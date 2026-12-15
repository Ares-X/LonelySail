// Diagnostic verification for #649 Gate 1 Step 1:
// 1) Verifies all 6 sloop parts (hull, sail, rudder, deck, cabin, tackle) have stable mount IDs, size, orientation, material channels.
// 2) Replaces each part one-by-one with a placeholder mesh in diagnostic mode, asserting the other 5 hashes stay unchanged and reporting triangle & draw call deltas.
// 3) Restores and verifies same-camera, same-seed screenshot pixel diff === 0 against baseline.
// 4) Verifies sailing.js sailForces and rudder angle stay identical before/during/after part split.
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {launchBrowser} = require('./browser.cjs');
const {qaGamePath} = require('./qa-build.cjs');

const url = pathToFileURL(path.resolve(process.argv[2] || qaGamePath())).href;
const shotDir = process.env.SLOOP_SHOT_DIR || '';

async function main() {
  const browser = await launchBrowser();
  const page = await browser.newPage({viewport: {width: 1280, height: 720}});
  const errors = [];
  page.on('pageerror', err => errors.push(err.message));
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });

  try {
    await page.goto(url + '?test&scene=01&seed=7');
    await page.waitForFunction(() => window.sailQA?.rendererReady && sailQA.RT.w > 0 && sailQA.vessel?.partContract, null, {timeout: 90000});

    // Freeze on one deterministic frame and let async terrain tiles/scenery finish streaming.
    await page.evaluate(async () => {
      sailQA.step(1 / 30);
      const start = performance.now();
      let stable = 0;
      for (;;) {
        sailQA.render();
        let ready = typeof sailQA.coastMaterials === 'undefined' || sailQA.coastMaterials.ready;
        if (typeof sailQA.pendingCoastalTiles !== 'undefined') {
          ready = ready && !sailQA.pendingCoastalTiles.size &&
            (typeof sailQA.pendingScenery === 'undefined' || !sailQA.pendingScenery.size);
          for (const s of sailQA.coastalSurveys.values()) {
            if (s.active && s.previous && s.active !== s.previous && performance.now() - s.changed < 400) {
              ready = false;
              break;
            }
          }
        }
        stable = ready ? stable + 1 : 0;
        if (stable >= 3) break;
        if (performance.now() - start > 40000) throw Error('terrain/scenery did not settle');
        await new Promise(resolve => requestAnimationFrame(resolve));
      }
    });

    const measureFrame = async () => page.evaluate(() => {
      let draws = 0, triangles = 0;
      sailQA.observeGpu({
        pass() {},
        texture() {},
        draw(count, instances = 1, topology = 'triangle-list') {
          draws++;
          if (topology === 'triangle-list') triangles += Math.floor(count / 3) * instances;
        }
      });
      sailQA.render();
      sailQA.observeGpu(null);
      return {draws, triangles};
    });

    const baselineSnap = await page.evaluate(() => ({
      ship: sailQA.Boat.ship.id,
      parts: sailQA.vesselPartSnapshot(sailQA.vessel),
      rudder: sailQA.Boat.rudder,
      forces: sailQA.sailForces(sailQA.Boat, sailQA.vessel.sails, 4.5, -2.0, 0, sailQA.vessel.flexMasts),
    }));
    assert.equal(baselineSnap.ship, 'sloop');
    const partIds = ['hull', 'sail', 'rudder', 'deck', 'cabin', 'tackle'];
    assert.deepEqual(Object.keys(baselineSnap.parts), partIds);

    // Capture the rendered scene itself. HUD transitions can continue while simulation is paused.
    const shot = async () => Buffer.from(await page.evaluate(() => {
      sailQA.render();
      return document.querySelector('#c').toDataURL().split(',')[1];
    }), 'base64');
    const baselineFrame = await measureFrame();
    const baselineShot = await shot();
    if (shotDir) {
      fs.mkdirSync(shotDir, {recursive: true});
      fs.writeFileSync(path.join(shotDir, 'sloop-baseline.png'), baselineShot);
    }

    const report = [];
    for (const id of partIds) {
      const swap = await page.evaluate(partId => sailQA.replaceVesselPart(sailQA.vessel, partId, 'placeholder'), id);
      assert.equal(swap.ok, true, `replace ${id} failed`);
      assert.equal(swap.replaced, true);
      assert.notEqual(swap.hash, baselineSnap.parts[id].hash);
      assert.equal(swap.triangleDelta, swap.triangles - baselineSnap.parts[id].triangles);
      for (const other of partIds) {
        if (other !== id) {
          assert.equal(swap.parts[other].hash, baselineSnap.parts[other].hash, `swapping ${id} mutated ${other} hash`);
          assert.equal(swap.parts[other].replaced, false);
        }
      }
      const afterFrame = await measureFrame();
      assert.ok(afterFrame.draws > 0, `frame drew 0 calls during ${id} swap`);
      const forcesDuring = await page.evaluate(() => ({
        rudder: sailQA.Boat.rudder,
        forces: sailQA.sailForces(sailQA.Boat, sailQA.vessel.sails, 4.5, -2.0, 0, sailQA.vessel.flexMasts),
      }));
      assert.equal(forcesDuring.rudder, baselineSnap.rudder, `rudder changed during ${id} swap`);
      assert.deepEqual(forcesDuring.forces, baselineSnap.forces, `sailForces changed during ${id} swap`);

      if (shotDir && id === 'cabin') {
        fs.writeFileSync(path.join(shotDir, 'sloop-cabin-placeholder.png'), await shot());
      }

      const restored = await page.evaluate(partId => sailQA.replaceVesselPart(sailQA.vessel, partId, 'default'), id);
      assert.equal(restored.ok, true);
      assert.equal(restored.replaced, false);
      assert.equal(restored.hash, baselineSnap.parts[id].hash);

      report.push({
        part: id,
        mountId: baselineSnap.parts[id].mountId,
        materialChannel: baselineSnap.parts[id].materialChannel,
        baseHash: baselineSnap.parts[id].hash,
        placeholderHash: swap.hash,
        otherFiveUnchanged: true,
        baseTriangles: baselineSnap.parts[id].triangles,
        placeholderTriangles: swap.triangles,
        triangleDelta: swap.triangleDelta,
        frameDrawDelta: afterFrame.draws - baselineFrame.draws,
      });
    }

    // Verify invalid input resilience at runtime.
    for (const [id, mode] of [['nonexistent','placeholder'], ['__proto__','placeholder'], ['hull','hull-shell'], ['rudder',42]]) {
      assert.equal(await page.evaluate(([id, mode]) => sailQA.replaceVesselPart(sailQA.vessel, id, mode).ok, [id, mode]), false);
    }

    // Same-camera, same-seed screenshot after restoring all 6 parts must be byte-identical (0 pixel diff).
    const restoredFrame = await measureFrame();
    assert.equal(restoredFrame.draws, baselineFrame.draws, 'draw call count must return to baseline after restore');
    assert.deepEqual(await page.evaluate(() => sailQA.vesselPartSnapshot(sailQA.vessel)), baselineSnap.parts);
    const restoredShot = await shot();
    if (shotDir) fs.writeFileSync(path.join(shotDir, 'sloop-restored.png'), restoredShot);
    assert.equal(Buffer.compare(baselineShot, restoredShot), 0, 'restored screenshot must have 0 byte/pixel diff vs baseline');

    assert.equal(await page.evaluate(() => sailQA.runtimeHalted), false);
    assert.equal(errors.length, 0, `unexpected console/page errors: ${errors.join('; ')}`);

    console.log('SLOOP_PART_CONTRACT_REPORT', JSON.stringify({
      baselineFrame,
      restoredFrame,
      screenshotByteDiff: 0,
      parts: report,
    }, null, 2));
  } finally {
    await page.close();
    await browser.close();
  }
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
