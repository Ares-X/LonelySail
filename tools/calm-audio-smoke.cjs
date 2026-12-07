'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require(process.env.PLAYWRIGHT_PATH || 'playwright');

// Find a real re-entry, then listen to the same contact at two distances.
async function checkShoal(page) {
  const results = await page.evaluate(async () => {
    const dt=1/60, x=Boat.x+5, z=Boat.z+3;
    const profile=schoolProfile(fishingGroundAt({x:x+Waves.originX,z:z+Waves.originZ}).id,385,true);
    const school={...profile,x,z,vx:0,vz:0,R:8,k:1,t:30,life:120};
    let hit,frame=0;
    for(;frame<60*90 && !hit;frame++){
      S.t=dt*frame;
      const before=Spray.next;
      Schools.waterContacts(school,dt,false);
      if(Spray.next!==before) {
        const ring=Fish.rings.at(-1);
        if(ring.entry) hit={time:S.t,x:ring.x,z:ring.z};
      }
    }
    if(!hit) throw Error('no surfacing fish returned through the film in 90 seconds');
    const rate = 48000, ctx = new OfflineAudioContext(2, 5.7*rate, rate);
    window.AudioContext = function () { return ctx; };
    Snd.init();
    if (Snd.ctx!==ctx) throw Error('Fish contacts must render into the OfflineAudioContext being measured');
    Snd.setVol(0, .85);
    const events = [[.22,5,true], [.57,5,true], [.92,5,false], [2.25,5,true], [3.6,45,true], [4.8,45,false]];
    const waits = events.map(([when]) => ctx.suspend(when));
    const rendering = ctx.startRendering(), particles = [];
    for (const [i, [, distance, feeding]] of events.entries()) {
      await waits[i];
      const before = Spray.next;
      Cam.pos=[hit.x+distance,Waves.height(hit.x,hit.z),hit.z];
      if (feeding) {
        S.t=hit.time-dt; Schools.waterContacts(school,dt,false);
        S.t=hit.time; Schools.waterContacts(school,dt,false);
      } else splash(hit.x,hit.z,6,1.6,.6,.5,.25);
      particles.push((Spray.next - before + SPRAY_N) % SPRAY_N);
      await ctx.resume();
    }
    const pcm = (await rendering).getChannelData(0);
    return events.map(([when], i) => ({
      particles: particles[i],
      peak: pcm.subarray(Math.floor(when*rate), Math.floor((when+.32)*rate))
        .reduce((peak, x) => Math.max(peak, Math.abs(x)), 0)
    }));
  });
  const [first, repeat, nearSplash, next, far, farSplash] = results;
  assert.ok(results.every(event => event.particles>0), 'each contact emits visible spray');
  assert.ok(first.peak > .001 && next.peak > .001, 'a nearby school carries again after a pause');
  assert.ok(repeat.peak < .0001 && far.peak < .0001, 'one close cluster, no distant feeding noise');
  assert.ok(nearSplash.peak > .001 && farSplash.peak > .001, 'ordinary water impacts retain their reach');
}

async function main() {
  const file = path.resolve(process.argv[2] || path.join(__dirname, '..', 'lone_sail_v2.html'));
  const browser = await chromium.launch({channel: process.env.CHROME_CHANNEL || 'chrome', headless: true,
    args: process.platform === 'darwin' ? ['--use-angle=metal'] : []});
  try {
    const page = await browser.newPage({viewport: {width: 960, height: 680}});
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    // The procedural beds expose their gain parameter. Find its owning node so a meter
    // can tap the PCM immediately after that gain, without rerouting the game mix.
    await page.addInitScript(() => {
      const gains = new WeakMap(), createGain = BaseAudioContext.prototype.createGain;
      BaseAudioContext.prototype.createGain = function () {
        const node = createGain.call(this);
        gains.set(node.gain, node);
        return node;
      };
      window.gainNode = param => gains.get(param);
    });
    async function open(scene) {
      await page.goto(pathToFileURL(file).href + '?test&scene=' + scene);
      await page.keyboard.press('h');
      await page.locator('#sailing-view').selectOption('2');
      await page.waitForFunction(() => window.GAME && Snd.ready && Snd.ctx.state === 'running');
      assert.ok(await page.evaluate(() => Snd.foleyReady), 'offline wind recording decodes');
      await page.evaluate(() => {
        const stems = {air: Snd.windPan, ocean: gainNode(Snd.ocean.gain), wash: gainNode(Snd.wash.gain),
          wake: gainNode(Snd.wake.gain), shore: Snd.shorePan, ambience: Snd.amb};
        const meters = Object.fromEntries(Object.entries(stems).map(([key, source]) => {
          const meter = Snd.ctx.createAnalyser();
          meter.fftSize = 2048;
          source.connect(meter);
          return [key, meter];
        }));
        const buffer = new Float32Array(2048);
        Boat.area = 0;
        // Advance the weather front and the wave spectrum through their shipping
        // transition functions while the boat stays on station. Each PCM window
        // below runs the complete game step at native audio-clock speed.
        window.advanceFront = seconds => {
          for (let left = seconds; left > 0; left -= .5) {
            const dt = Math.min(.5, left);
            Weather.update(dt);
            const w = Weather.cur;
            Waves.setSea(w.wind, w.swell, w.chop, w.ripple, dt);
          }
        };
        window.readSea = async (glide = false) => {
          if (glide) Boat.u = 4;
          const energy = Object.fromEntries(Object.keys(meters).map(key => [key, 0]));
          let samples = 0, wakeFrames = 0, last = Snd.ctx.currentTime;
          const start = last, deadline = performance.now() + 8000;
          while (Snd.ctx.currentTime - start < 2.3) {
            const now = Snd.ctx.currentTime;
            if (performance.now() > deadline) throw new Error('Web Audio clock stalled');
            if (!glide) Boat.u = Boat.v = 0;
            if (now > last) GAME.step(Math.min(.08, now - last));
            last = now;
            if (now - start > 1) {
              for (const [key, meter] of Object.entries(meters)) {
                meter.getFloatTimeDomainData(buffer);
                for (const x of buffer) energy[key] += x*x;
              }
              if (Trail.head?.t === S.simT) wakeFrames++;
              samples += buffer.length;
            }
            await new Promise(resolve => setTimeout(resolve, 32));
          }
          const db = n => n ? 10*Math.log10(n/samples) : -Infinity;
          return {wind: Weather.cur.wind, wave: Waves.windSeaHeight, swell: Waves.Hs, speed: Boat.u,
            coast: Islands.nearestShore(Cam.pos[0], Cam.pos[2]).d, wakeFrames,
            ...Object.fromEntries(Object.entries(energy).map(([key, n]) => [key, db(n)]))};
        };
      });
    }
    async function weather(label) {
      await page.keyboard.press('h');
      await page.locator('#weather-mode').selectOption({label});
    }
    async function read(seconds, glide = false) {
      return page.evaluate(async ([seconds, glide]) => {
        advanceFront(seconds);
        return readSea(glide);
      }, [seconds, glide]);
    }
    await open('13');
    await weather('无风');
    const calm = await read(240), glide = await read(0, true);
    await weather('微风');
    const breeze = await read(200);
    await weather('大风');
    const gale = await read(240);
    await weather('无风');
    const beforeEasing = await page.evaluate(() => Weather.cur.wind);
    const easing = await read(8), after = await read(240);
    await open('fishing-ledge');
    await weather('无风');
    const cove = await read(240);
    await weather('大风');
    const surf = await read(240);
    console.table(Object.fromEntries(Object.entries({calm, glide, breeze, gale, easing, after, cove, surf})
      .map(([name, row]) => [name, Object.fromEntries(Object.entries(row).map(([k, v]) => [k, +v.toFixed(3)]))])));
    assert.ok(calm.wind < .7 && calm.wave < .04 && Math.abs(calm.speed) < .1, 'flat water and stopped hull');
    assert.ok(calm.air < -90 && calm.wash < -90 && calm.wake < -90 && calm.shore < -90,
      'no wind, whitewater, wake or distant surf in a calm offshore scene');
    assert.ok(calm.ocean < -50 && calm.ocean > -85, 'a quiet unbroken swell remains audible');
    assert.ok(glide.speed > 1 && glide.wakeFrames > 0 && calm.wakeFrames === 0, 'visible wake from coasting hull');
    assert.ok(glide.wake > -50 && glide.air < -90 && glide.wash < -90 && glide.ambience > -52,
      'coasting wakes the water while the calm air stays quiet');
    assert.ok(breeze.air > -75 && gale.air > breeze.air + 15 && gale.wash > -55, 'breeze and breaking gale');
    assert.ok(Math.abs(beforeEasing - gale.wind) < .1 && easing.wind < gale.wind && easing.wind > breeze.wind,
      'weather front leaves the original wind in place at selection and passes through an intermediate strength');
    assert.ok(gale.air > easing.air + 3 && easing.air > after.air + 20 && after.air < -90 && after.wash < -87,
      'wind falls gradually, with spray fading as the wind sea subsides');
    assert.ok(cove.coast < 100 && calm.coast > 1000 && cove.shore < -49 &&
      surf.shore > -65 && surf.shore > cove.shore + 5, 'nearby run-up follows swell strength');
    // A saved voyage can resume its live sound graph on load. Give the separate
    // offline fish-contact recording a fresh captain and its own Web Audio clock.
    await page.close();
    const shoal=await browser.newPage();
    shoal.on('pageerror',e=>errors.push(e.message));
    await shoal.goto(pathToFileURL(file).href+'?test');
    await shoal.waitForFunction(()=>window.GAME && Ledger.loaded);
    await checkShoal(shoal);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
}
main().catch(e => { console.error(e); process.exitCode = 1; });
