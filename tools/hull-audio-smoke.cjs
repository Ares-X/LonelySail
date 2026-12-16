'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {launchBrowser} = require('./browser.cjs');

const effects = ['creak', 'haul', 'gybeSnd', 'slap', 'soundCanvas', 'thud', 'glassTap'];
const rate = 32000, seconds = 30;

async function measure(browser, file, name, scene, preset) {
  const page = await browser.newPage({viewport: {width: 900, height: 640}});
  try {
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    // Schedule the real frame loop on Chrome's offline render clock. Stereo mix
    // occupies channels 0/1. The others are dry taps for identifying short sounds.
    await page.addInitScript(({effects, rate, seconds}) => {
      let seed = 0x42c0ffee;
      Math.random = () => { seed = (Math.imul(1664525, seed) + 1013904223) >>> 0; return seed / 4294967296; };
      window.AudioContext = function () {
        const ctx = new OfflineAudioContext(2 + effects.length, rate * seconds, rate);
        const merger = ctx.createChannelMerger(2 + effects.length), stereo = ctx.createChannelSplitter(2);
        merger.connect(ctx.destination);
        stereo.connect(merger, 0, 0); stereo.connect(merger, 1, 1);
        const connect = AudioNode.prototype.connect;
        AudioNode.prototype.connect = function (dest, ...args) {
          return connect.call(this, dest === ctx.destination ? stereo : dest, ...args);
        };
        window.resumeRender = ctx.resume.bind(ctx);
        // Audio has been unlocked by the actual UI gesture. Render suspensions
        // below are synchronization points for the test driver.
        Object.defineProperty(ctx, 'state', {get: () => 'running'});
        ctx.resume = () => Promise.resolve();
        window.taps = effects.map((_, index) => {
          const mono = ctx.createGain(); mono.channelCount = 1; mono.channelCountMode = 'explicit';
          mono.connect(merger, 0, index + 2);
          return mono;
        });
        return ctx;
      };
    }, {effects, rate, seconds});
    // The opening is a live harbour passage that rotates through seven weathers.
    // The moored and departure trials keep to the noon breeze.
    await page.goto(pathToFileURL(file).href + '?test' + (scene ? '&scene=' + scene : '&seed=1'));
    if (!scene) await page.evaluate(() => window.LoneSailCover.stopDeparturePassages());
    await page.waitForFunction(() => window.sailQA?.rendererReady);
    if (!scene) assert.equal(await page.evaluate(() => sailQA.harbourPassage?.weather), '微风');
    if (name === 'moored') {
      await page.keyboard.press('g'); await page.keyboard.press('g');
    } else {
      await page.locator('#launch').click();
    }
    if (preset) {
      await page.keyboard.press('h');
      await page.locator('#weather-mode').selectOption({label: preset});
      await page.evaluate(() => {
        sailQA.Weather.update(100);
        const w = sailQA.Weather.cur; sailQA.Waves.setSea(w.wind, w.swell, w.chop, w.ripple);
      });
    }
    if (name === 'manual') {
      const key = await page.evaluate(() => sailQA.Boat.sheet > .8 ? 'q' : 'e');
      await page.keyboard.down(key);
    }
    const capture = !!process.env.HULL_AUDIO_CAPTURE;
    const row = await page.evaluate(async ({effects, rate, seconds, capture, name}) => {
      if (!(await sailQA.Snd.foleyReady)) throw Error('Unable to decode the offline voyage sound effects');
      if (!(await sailQA.Snd.detailFoleyReady)) throw Error('Unable to decode the offline rig recordings');
      if (!(await sailQA.Snd.actionFoleyReady)) throw Error('Unable to decode the offline water recordings');
      const ctx = sailQA.Snd.ctx, events = Object.fromEntries(effects.map(key => [key, []]));
      const heel = [];
      if (name === 'steady') {
        // Isolate a full drawing sail under unchanging transverse load, at the
        // audio input boundary. All the other trials use the untouched hull.
        const update = sailQA.Snd.update;
        sailQA.Snd.update = function (dt, state) {
          const {roll, rv, billow} = sailQA.Boat;
          Object.assign(sailQA.Boat, {roll: .25, rv: 0, billow: 1});
          try { update.call(this, dt, {...state, rv: 0}); }
          finally { Object.assign(sailQA.Boat, {roll, rv, billow}); }
        };
      }
      let active = -1;
      const water = {heavy:[], light:[], pier:[]}; let wash=0;
      const recordedHauls = [], playFoley = sailQA.Snd.playFoley, haulIndex = effects.indexOf('haul');
      sailQA.Snd.playFoley = function (cue, ...args) {
        const source = playFoley.call(this, cue, ...args);
        if (source && active === haulIndex) recordedHauls.push(cue);
        if (source && effects[active]==='slap') water[cue===this.lastBreaker?'heavy':'light'].push(cue);
        if (source && cue.startsWith('pile')) water.pier.push(cue);
        return source;
      };
      const pan = sailQA.Snd.fxPan;
      sailQA.Snd.fxPan = function (...args) {
        const source = pan.apply(this, args);
        if (active >= 0) source.connect(taps[active]);
        return source;
      };
      effects.forEach((key, index) => {
        const sound = sailQA.Snd[key];
        sailQA.Snd[key] = function (...args) {
          events[key].push(ctx.currentTime);
          if (key === 'creak') heel.push([+sailQA.Boat.roll.toFixed(3), +sailQA.Boat.rv.toFixed(3)]);
          active = index;
          try { return sound.apply(this, args); } finally { active = -1; }
        };
      });
      const start = sailQA.S.simT, dt = 1024 / rate;
      let checkpoint = ctx.suspend(dt);
      const rendering = ctx.startRendering();
      for (let turn = 1; turn * dt < seconds; turn++) {
        await checkpoint;
        sailQA.advanceFrame(dt);
        wash=Math.max(wash,sailQA.Snd.deckWater.gain.value);
        if ((turn + 1)*dt < seconds) checkpoint = ctx.suspend((turn + 1)*dt);
        await resumeRender();
      }
      const buffer = await rendering;
      const report = {};
      effects.forEach((key, index) => {
        const pcm = buffer.getChannelData(index + 2);
        let peak = 0;
        for (const x of pcm) peak = Math.max(peak, Math.abs(x));
        // Count a stroke only when its dry voice produces PCM in its attack window.
        const audible = events[key].filter((t, i) => {
          const end = Math.min(seconds, t + .16, events[key][i+1] ?? seconds);
          for (let j = Math.floor(t*rate); j < Math.floor(end*rate); j++)
            if (Math.abs(pcm[j]) > .0001) return true;
          return false;
        });
        report[key] = {times: audible.map(t => +t.toFixed(2)), peak: +peak.toFixed(5)};
      });
      let clip;
      if (capture) {
        // Capped excerpts keep results small. Retain the unnormalised stereo master.
        const first = name === 'manual' ? 0 : rate * 4, frames = rate * 12, pcm = new Int16Array(frames*2);
        for (let ch = 0; ch < 2; ch++) {
          const data = buffer.getChannelData(ch);
          for (let i = 0; i < frames; i++) pcm[i*2+ch] = Math.round(32767*Math.max(-1, Math.min(1, data[first+i])));
        }
        const bytes = new Uint8Array(pcm.buffer), chunks = [];
        for (let i = 0; i < bytes.length; i += 8192) chunks.push(String.fromCharCode(...bytes.subarray(i, i+8192)));
        clip = btoa(chunks.join(''));
      }
      return {effects: report, heel, recordedHauls, water, wash, simulation: +(sailQA.S.simT - start).toFixed(1), wind: +sailQA.Weather.cur.wind.toFixed(2), clip};
    }, {effects, rate, seconds, capture, name});
    for(const [kind, cues] of Object.entries(row.water)){
      assert.ok(cues.every((cue,i)=>cue!==cues[i-1]),name+' repeats '+kind+' water: '+cues.join(', '));
    }
    assert.deepEqual(errors, []);
    if (capture) {
      const pcm = Buffer.from(row.clip, 'base64'), header = Buffer.alloc(44);
      header.write('RIFF'); header.writeUInt32LE(36 + pcm.length, 4); header.write('WAVEfmt ', 8);
      header.writeUInt32LE(16, 16); header.writeUInt16LE(1, 20); header.writeUInt16LE(2, 22);
      header.writeUInt32LE(rate, 24); header.writeUInt32LE(rate*4, 28); header.writeUInt16LE(4, 32);
      header.writeUInt16LE(16, 34); header.write('data', 36); header.writeUInt32LE(pcm.length, 40);
      await fs.writeFile(path.join(process.env.HULL_AUDIO_CAPTURE, name + '.wav'), Buffer.concat([header, pcm]));
    }
    delete row.clip;
    console.log(name, JSON.stringify(row));
    return row;
  } finally { await page.close(); }
}

async function main() {
  const browser = await launchBrowser();
  try {
    const file = path.resolve(process.argv[2] || qaGamePath());
    const results = {};
    for (const trial of [['moored'], ['departure'], ['calm','02'], ['fair','01'], ['gale','01','大风'],
      ['manual','01'], ['steady','01']]) {
      results[trial[0]] = await measure(browser, file, ...trial);
    }
    for (const name of ['moored','departure','calm','fair','gale']) {
      assert.equal(results[name].effects.haul.peak, 0, name + ': automatic trimming emitted a rope stroke');
    }
    assert.equal(results.steady.effects.creak.peak, 0, 'steady heel and steady sail load creaked');
    for (const name of ['moored','calm','fair']) {
      assert.equal(results[name].effects.creak.peak, 0, name + ': settled hull creaked');
    }
    const rope = results.manual.effects.haul;
    assert.ok(rope.times.length && rope.peak > .001 && rope.times.at(-1) < 5, 'manual sheet travel, then end stop');
    const takes = results.manual.recordedHauls;
    assert.ok(takes.length>1 && takes.every((cue,i)=>i===0 || cue!==takes[i-1]),
      'the player draws different rope recordings across successive strokes');
    const rough = results.gale;
    assert.ok(rough.effects.creak.times.length && rough.effects.creak.peak > .001 &&
      rough.heel.some(([angle, velocity]) => Math.abs(angle) > .18 && angle*velocity > .018),
      'rough sea must produce audible creak while the real hull is loading');
    assert.ok(rough.effects.slap.times.length && rough.effects.slap.peak > .005, 'audible wave entries');
    assert.ok(rough.water.heavy.length>=2 && rough.water.light.length>=2, 'exercise successive breakers and light contacts');
    assert.ok(rough.wash>0,'water crossing the sloop rail must run back off the deck');
    assert.equal(results.moored.wash,0,'no deck runoff on a dry moored hull');
    const canvas = rough.effects.soundCanvas;
    assert.ok(canvas.times.length > 0 && canvas.times.length < 20 && canvas.peak > .001,
      'rough wind should move the canvas audibly without beating throughout the gust');
  } finally { await browser.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
