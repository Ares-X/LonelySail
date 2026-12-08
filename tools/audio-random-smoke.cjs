'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {build} = require('esbuild');
const {launchBrowser} = require('./browser.cjs');

// Use the real synthesizer and Web Audio, without booting a renderer. Only its
// world imports are replaced; gameplay RNG calls are counted at that boundary.
async function audioBundle(root) {
  const sound = path.join(root, 'src/audio/soundscape.js');
  const imports = new Map([...fs.readFileSync(sound, 'utf8').matchAll(/import \{([^}]+)\} from '([^']+)';/g)]
    .map(([, names, file]) => [path.resolve(path.dirname(sound), file), names.split(',').map(name => name.trim())]));
  const result = await build({
    stdin: {contents: 'import {Snd, lightningStrokes} from '+JSON.stringify(sound)+'; Object.assign(audioFixture,{Snd,lightningStrokes});',
      resolveDir: root},
    bundle: true, format: 'iife', write: false,
    plugins: [{name: 'audio-world-fixture', setup(bundler) {
      bundler.onResolve({filter: /^\.\.?\//}, args => {
        if (args.importer !== sound || args.path === '../core/math.js') return;
        return {path: path.resolve(path.dirname(sound), args.path), namespace: 'audio-world'};
      });
      bundler.onLoad({filter: /.*/, namespace: 'audio-world'}, args => {
        if (args.path.endsWith('/core/voyage-seed.js')) return {contents:
          'import {createVoyageRandom} from '+JSON.stringify(path.join(root,'src/core/voyage-random.js'))+';'+
          'export const voyageSeed=audioFixture.seed;'+
          'const random=createVoyageRandom(new URLSearchParams({seed:voyageSeed}));'+
          'export const voyageRandom=()=>{audioFixture.gameplayDraws++;return random();};', resolveDir: root};
        return {contents: imports.get(args.path).map(name =>
          'export const '+name+'=audioFixture.imports['+JSON.stringify(name)+'] ?? {};').join('\n')};
      });
    }}]
  });
  return result.outputFiles[0].text;
}

(async () => {
  const bundle = await audioBundle(path.resolve(process.argv[2] || path.join(__dirname, '..')));
  const browser = await launchBrowser();
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(String(error)));
    for (const sampleRate of [44100, 48000]) for (const seed of ['0', '273']) {
      await page.goto('about:blank');
      await page.evaluate(({sampleRate, seed}) => {
        const ctx = new OfflineAudioContext(2, sampleRate * 12, sampleRate);
        window.audioFixture = {seed, ctx, gameplayDraws: 0, imports: {
          takeEarlyVoyageAudio: () => ctx,
          voyageStopSignal: new AbortController().signal,
          CampAudio: {leave() {}},
          DeckFoley: {cancelSteps() {}},
          Weather: {mood: 'day'}
        }};
      }, {sampleRate, seed});
      await page.addScriptTag({content: bundle});
      assert.deepEqual(errors, []);
      const result = await page.evaluate(async () => {
        const f = window.audioFixture, sound = f.Snd;
        // Recordings are not involved in synthesis or score randomness.
        sound.prepareFoley = function () {
          this.voyageBank = this.actionBank = this.detailBank = Promise.resolve({});
        };
        sound.init();
        const afterInit = f.gameplayDraws;
        sound.musicLevel = .4;
        sound.mus.gain.value = .4;
        sound.amb.gain.value = .4;
        sound.phraseT = 0;
        sound.music();
        sound.unfoldPaper(true);
        sound.blow(15, -.2);
        sound.song(30, .3, {});
        // The visible flash already chose these strokes. Rendering their
        // thunder must not choose new world events or fish outcomes.
        sound.thunder(.1, .5, .2, .1, 'double', [[0,.84],[.5,1]]);
        const afterSound = f.gameplayDraws;
        const strokes = f.lightningStrokes('double');
        const afterFlash = f.gameplayDraws;
        const pcm = await f.ctx.startRendering();
        let peak = 0, squares = 0;
        for (const value of pcm.getChannelData(0)) {
          peak = Math.max(peak, Math.abs(value));
          squares += value * value;
        }
        return {afterInit, afterSound, afterFlash, strokes, peak, rms:Math.sqrt(squares/pcm.length)};
      });
      console.log(JSON.stringify({sampleRate, seed, ...result}));
      assert.deepEqual(errors, []);
      assert.equal(result.afterInit, 0, 'audio activation must not advance gameplay RNG');
      assert.equal(result.afterSound, 0, 'score and sound effects must not advance gameplay RNG');
      assert.equal(result.afterFlash, 1, 'visible lightning retains its shared world draw');
      assert.ok(result.peak > .001 && result.peak < 1 && result.rms > 0, 'the real audio graph is audible and finite');
    }
  } finally { await browser.close(); }
})().catch(error => {console.error(error); process.exitCode = 1;});
