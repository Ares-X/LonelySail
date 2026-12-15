// Verify the eight #649 mounts via real draw slots. The canvas and tackle stay in place.
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {launchBrowser} = require('./browser.cjs');
const {finishCoastWork} = require('./webgpu/run.cjs');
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

    // LOD transitions continue on the wall clock even with the simulation frozen.
    await page.evaluate(() => sailQA.step(1 / 30));
    await page.evaluate(finishCoastWork);
    await page.waitForFunction(() => {
      sailQA.render();
      return sailQA.coastMaterials.ready && !window.__coastPending() &&
        ![...sailQA.coastalSurveys.values()].some(s => s.previous && s.previous !== s.active &&
          performance.now() - s.changed < 400);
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

    // sailForces mutates the boat and its air rig. Take the load sample on a copy so
    // the screenshot still shows exactly the same wind and canvas as a normal frame.
    const equipment = await page.evaluateHandle(() => ({
      hand: sailQA.vessel.helmParts[0].hand,
      cloth: sailQA.vessel.sails[0].mesh,
      tackle: sailQA.vessel.attach['fishing.tackle'].mesh,
    }));
    const sailing = () => page.evaluate(original => {
      const {Boat, vessel} = sailQA;
      return {
        hand: vessel.helmParts[0].hand === original.hand,
        cloth: vessel.sails[0].mesh === original.cloth,
        tackle: vessel.attach['fishing.tackle'].mesh === original.tackle,
        rudder: Boat.rudder,
        forces: sailQA.sailForces({...Boat, airRig: null}, vessel.sails, 4.5, -2, 1 / 60, vessel.flexMasts),
      };
    }, equipment);
    const baselineSailing = await sailing();
    assert.ok(Number.isFinite(baselineSailing.rudder) && baselineSailing.rudder !== 0);
    assert.ok(Object.values(baselineSailing.forces).every(Number.isFinite));
    assert.notEqual(baselineSailing.forces.drive, 0);
    const baselineSnap = await page.evaluate(() => ({
      ship: sailQA.Boat.ship.id,
      parts: sailQA.vesselPartSnapshot(sailQA.vessel),
    }));
    assert.equal(baselineSnap.ship, 'sloop');
    const partIds = ['hull', 'deck', 'cabin', 'carvingWear', 'rudderTiller', 'mastSpars', 'hatch', 'lanternCover'];
    assert.deepEqual(Object.keys(baselineSnap.parts), partIds);

    // Capture the rendered scene itself. HUD transitions can continue while simulation is paused.
    const shot = async () => Buffer.from(await page.evaluate(() => {
      sailQA.render();
      return document.querySelector('#c').toDataURL().split(',')[1];
    }), 'base64');
    // With a cold coast cache a newly visible tile may settle one frame after
    // the queues drain. Require two identical unmodified captures before swaps.
    let previous = await shot(), baselineShot;
    const deadline = Date.now() + 40000;
    do {
      baselineShot = await shot();
      if (baselineShot.equals(previous)) break;
      assert.ok(Date.now() < deadline, 'unmodified scene did not settle');
      previous = baselineShot;
    } while (true);
    const baselineFrame = await measureFrame();
    assert.ok(baselineFrame.draws <= 189, `sloop scene exceeded 189 draws: ${baselineFrame.draws}`);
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
      assert.equal(afterFrame.draws, baselineFrame.draws, `swapping ${id} split a batch`);
      // The shadow, mirror and main view must each carry the exact geometry delta.
      assert.equal(afterFrame.triangles - baselineFrame.triangles, 3 * swap.triangleDelta);
      assert.ok(afterFrame.triangles < baselineFrame.triangles, `replacement of ${id} did not reach the renderer`);
      assert.deepEqual(await sailing(), baselineSailing, `equipment or sailing changed during ${id} swap`);

      if (shotDir && id === 'cabin') {
        fs.writeFileSync(path.join(shotDir, 'sloop-cabin-placeholder.png'), await shot());
      }

      const restored = await page.evaluate(partId => sailQA.replaceVesselPart(sailQA.vessel, partId, 'default'), id);
      assert.equal(restored.ok, true);
      assert.equal(restored.replaced, false);
      assert.deepEqual(restored.parts, baselineSnap.parts);

      report.push({
        part: id,
        mountId: baselineSnap.parts[id].mountId,
        materialChannel: baselineSnap.parts[id].materialChannel,
        baseHash: baselineSnap.parts[id].hash,
        placeholderHash: swap.hash,
        otherSevenUnchanged: true,
        baseTriangles: baselineSnap.parts[id].triangles,
        placeholderTriangles: swap.triangles,
        triangleDelta: swap.triangleDelta,
        frameDrawDelta: afterFrame.draws - baselineFrame.draws,
      });
    }

    // A shorter early piece moves every subsequent range. Keep the mast out
    // while refitting the deck, then restore the stock and the spars separately.
    for (const [id, mode] of [['mastSpars','placeholder'], ['rudderTiller','placeholder'],
      ['deck','placeholder'], ['deck','default'], ['rudderTiller','default'], ['mastSpars','default']]) {
      const swap = await page.evaluate(([part, action]) => sailQA.replaceVesselPart(sailQA.vessel, part, action), [id, mode]);
      assert.equal(swap.ok, true);
      assert.equal(swap.parts.mastSpars.replaced, id !== 'mastSpars' || mode === 'placeholder');
      assert.equal((await measureFrame()).draws, baselineFrame.draws);
      assert.deepEqual(await sailing(), baselineSailing);
    }

    // Verify invalid input resilience at runtime.
    for (const [id, mode] of [['nonexistent','placeholder'], ['__proto__','placeholder'], ['hull','hull-shell'], ['rudderTiller',42]]) {
      assert.equal(await page.evaluate(([id, mode]) => sailQA.replaceVesselPart(sailQA.vessel, id, mode).ok, [id, mode]), false);
    }

    // Same-camera, same-seed screenshot after restoring all 8 parts must be byte-identical (0 pixel diff).
    const restoredFrame = await measureFrame();
    assert.deepEqual(restoredFrame, baselineFrame, 'draw call count must return to baseline after restore');
    assert.deepEqual(await page.evaluate(() => sailQA.vesselPartSnapshot(sailQA.vessel)), baselineSnap.parts);
    assert.deepEqual(await sailing(), baselineSailing);
    const restoredShot = await shot();
    if (shotDir) fs.writeFileSync(path.join(shotDir, 'sloop-restored.png'), restoredShot);
    assert.equal(Buffer.compare(baselineShot, restoredShot), 0, 'restored screenshot must have 0 byte/pixel diff vs baseline');

    assert.equal(await page.evaluate(() => sailQA.runtimeHalted), false);
    assert.equal(errors.length, 0, `unexpected console/page errors: ${errors.join('; ')}`);

    console.log('SLOOP_PART_CONTRACT_REPORT', JSON.stringify({
      baselineSailing,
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
