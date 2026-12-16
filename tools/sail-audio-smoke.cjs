'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const {ensureUnderway,grantFixtureHull,waitForFixtureHull}=require('./fleet-fixture.cjs');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const {launchBrowser} = require('./browser.cjs');

async function main() {
  const browser = await launchBrowser();
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const file = path.resolve(process.argv[2] || qaGamePath());
    await page.goto(pathToFileURL(file).href + '?test',{waitUntil:'commit'});
    await ensureUnderway(page);
    await page.waitForFunction(() => sailQA.Snd.ready && sailQA.Snd.ctx.state === 'running');
    assert.ok(await page.evaluate(() => sailQA.Snd.foleyReady), 'offline sail recordings decode');
    assert.ok(await page.evaluate(() => sailQA.Snd.detailFoleyReady), 'offline ship details decode');
    assert.ok(await page.evaluate(() => sailQA.Snd.actionFoleyReady), 'offline action recordings decode');
    const silentOrInvalid=await page.evaluate(()=>Object.entries(sailQA.Snd.foley).filter(([,buffer])=>{
      const samples=buffer.getChannelData(0);
      return !samples.every(Number.isFinite) || !samples.some(x=>Math.abs(x)>.001);
    }).map(([key])=>key));
    assert.deepEqual(silentOrInvalid, [], 'every decoded cue produces finite, audible samples');
    await page.keyboard.press('b');
    const ship = process.argv[3] || 'black-pearl';
    await grantFixtureHull(page,ship);
    await page.locator('[data-ship=' + JSON.stringify(ship) + ']').click();
    await waitForFixtureHull(page,ship);
    const result = await page.evaluate(async () => {
      const probe = sailQA.Snd.ctx.createAnalyser(), wave = new Float32Array(2048);
      sailQA.Snd.canvasBus.connect(probe); // upstream of the sea, score and master fader
      const counts = {flap: 0, fill: 0}, sound = sailQA.Snd.soundCanvas;
      sailQA.Snd.soundCanvas = function(panel, level, fill, pan) {
        counts[fill ? 'fill' : 'flap']++;
        sound.call(this, panel, level, fill, pan);
      };
      Object.assign(sailQA.Boat, {heading: 0, sheet: .83, area: 1, autoTrim: true});
      sailQA.Islands.active = [];
      sailQA.Waves.A.fill(0); sailQA.Waves.Q.fill(0); sailQA.Waves.shape.fill(0); sailQA.Waves.surge = null;
      sailQA.Cam.mode = 2;
      const dt = .025, input = {steer: 0, sail: 0, sheet: 0}, gust = {k: 1, dir: 0};
      async function measure(seconds, wind, area) {
        const start = sailQA.Snd.ctx.currentTime;
        let peak = 0;
        counts.fill = counts.flap = 0;
        for (let elapsed = 0; elapsed < seconds; elapsed = sailQA.Snd.ctx.currentTime - start) {
          // A controlled tow through a tack holds translation fixed. The
          // sails, the yards, the spatial mix and the audio clock run normally.
          sailQA.Boat.heading = sailQA.Boat.u = sailQA.Boat.v = sailQA.Boat.yawRate = 0; sailQA.Boat.area = area;
          sailQA.Waves.windAng = (108 + 144 * sailQA.smooth(.65, 2.9, elapsed)) * Math.PI / 180;
          sailQA.updateBoat(sailQA.Boat, dt, input, {...sailQA.Weather.cur, wind, rain: 0}, gust);
          sailQA.Cam.update(dt);
          sailQA.Snd.update(dt, {waveH: 0, wind, gust: 1, rain: 0, vy: sailQA.Boat.vy,
            slam: 0, rv: sailQA.Boat.rv, shore: 1200, island: null, gybe: sailQA.Boat.gybe});
          // Allow the previous stroke to decay before checking for silence.
          if (elapsed > .55) {
            probe.getFloatTimeDomainData(wave);
            for (const value of wave) peak = Math.max(peak, Math.abs(value));
          }
          await new Promise(done => setTimeout(done, dt * 1000));
        }
        return {...counts, peak};
      }
      const tack = await measure(4.4, 11, 1);
      const furled = await measure(1.1, 11, 0);
      Object.assign(sailQA.Boat, {rv: 0, pv: 0, vy: 0, y: -.02-sailQA.Boat.ship.loadDraft, roll: 0, pitch: 0});
      const calm = await measure(1.1, 0, 1);
      sailQA.Snd.canvasBus.disconnect(probe);

      // Keep rain intensity fixed and move only the listener. Let the native
      // AudioParams settle before comparing near/far material balances.
      async function rainAt(listener) {
        sailQA.Cam.pos = sailQA.M4.xform(sailQA.Boat.model, listener);
        sailQA.Snd.mixRain(.6, .5, 0, .5);
        // eslint-disable-next-line no-restricted-syntax -- the rain gains ramp in audio time
        await new Promise(done => setTimeout(done, 600));
        return {wood: sailQA.Snd.heavyDrops.gain.value, sea: sailQA.Snd.waterDrops.gain.value};
      }
      const near = await rainAt([0, sailQA.hullData(sailQA.Boat.ship).deck(0) + 1.6, 0]);
      const far = await rainAt([120, 8, 0]);
      async function seaRainMix(amount, gale) {
        sailQA.Snd.mixRain(amount, .5, gale, .5);
        // eslint-disable-next-line no-restricted-syntax -- the sea-rain gains ramp in audio time
        await new Promise(done => setTimeout(done, 820));
        const {rainLayers,foley}=sailQA.Snd;
        if (rainLayers.some(layer => !layer.source || Object.values(foley).includes(layer.source.buffer)))
          throw Error('Rain must use generated buffers on every surface');
        if (new Set(rainLayers.map(layer=>layer.source.buffer)).size !== rainLayers.length)
          throw Error('Rain surfaces share a waveform');
        return {light:sailQA.Snd.seaRainLight.gain.value, heavy:sailQA.Snd.seaRainHeavy.gain.value};
      }
      const drizzle = await seaRainMix(.18, 0);
      const downpour = await seaRainMix(.97, 1);
      sailQA.Snd.mixRain(0, 0, 0, 0);
      // eslint-disable-next-line no-restricted-syntax -- the loops fade out in audio time
      await new Promise(done => setTimeout(done, 1350));
      sailQA.Snd.mixRain(0, 0, 0, 0);
      const stopped = sailQA.Snd.rainLayers.every(layer => !layer.source);
      sailQA.Snd.mixRain(.3, .5, 0, .5);
      const restarted = sailQA.Snd.rainLayers.every(layer => layer.source?.buffer === layer.buffer);
      return {tack, furled, calm, near, far, drizzle, downpour, stopped, restarted};
    });
    assert.ok(result.tack.flap && result.tack.fill && result.tack.peak > .001, JSON.stringify(result.tack));
    for (const silent of [result.furled, result.calm]) {
      assert.equal(silent.flap + silent.fill, 0);
      assert.ok(silent.peak < .0001, JSON.stringify(silent));
    }
    assert.ok(result.far.sea > .01 && result.near.wood > .01);
    assert.ok(result.near.wood / result.near.sea > 10 * result.far.wood / result.far.sea);
    assert.ok(result.drizzle.light>.06 && result.drizzle.heavy<.025, 'light rain exposes the sparse drops');
    assert.ok(result.downpour.heavy>.22 && result.downpour.light<.08, 'a squall crossfades to the denser sheet');
    assert.ok(result.stopped && result.restarted);
    assert.deepEqual(errors, []);
    console.log(ship, JSON.stringify(result));
  } finally {
    await browser.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
