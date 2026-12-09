// Attribute frame cost by switching one piece of the frame off at a time.
//
// GPU timer queries on ANGLE Metal report command-buffer intervals that overlap
// between passes. This tool instead holds one simulation step and renders it
// with and without each program, target or setting, waiting on a GPU fence
// after every short batch. The two sides of a comparison alternate a few frames
// apart, and the result is the median of their paired ratios, so other
// applications using the GPU slow both sides alike.
'use strict';
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const {captureSeed, scenarios, seedGame, gameURL, configureScene} = require('./performance-scenes.cjs');

function options(args) {
  const o = {scenario:'storm', width:1280, height:720, dpr:1, quality:1, renderScale:1, settle:10,
    frames:2, pairs:16, file:null, output:null, only:null};
  for (const a of args) {
    const m = /^--([^=]+)=(.+)$/.exec(a);
    const key = m?.[1] === 'render-scale' ? 'renderScale' : m?.[1];
    if (!m || !Object.hasOwn(o, key)) throw Error('Unknown option: ' + a);
    o[key] = typeof o[key] === 'number' ? Number(m[2]) : m[2];
  }
  if (!Object.hasOwn(scenarios, o.scenario)) throw Error('Unknown scenario ' + o.scenario);
  for (const k of ['width', 'height', 'frames', 'pairs']) {
    if (!Number.isInteger(o[k]) || o[k] < 1) throw Error('Invalid ' + k);
  }
  if (!(o.quality >= .5 && o.quality <= 1.5) || !(o.renderScale >= .25 && o.renderScale <= 2) || !(o.settle >= 0 && o.settle <= 300))
    throw Error('Invalid quality, render scale or settle time');
  return o;
}

// Runs in the page. Wraps draw submission once; every switch below reads this state.
function installSwitches() {
  const gl = sailQA.gl, state = window.__ablation = {
    program:null, target:null, skipPrograms:new Set(), skipTargets:new Set(), census:null,
    names:new Map(), baseTime:sailQA.S.t, originals:{}
  };
  for (const [name, entry] of Object.entries(sailQA.PR)) state.names.set(entry.p, name);
  const useProgram = gl.useProgram, bindFramebuffer = gl.bindFramebuffer;
  gl.useProgram = function(p) { state.program = p; return useProgram.call(this, p); };
  gl.bindFramebuffer = function(target, fbo) {
    if (target !== gl.READ_FRAMEBUFFER) state.target = fbo;
    return bindFramebuffer.call(this, target, fbo);
  };
  const targetName = () => {
    const RT = sailQA.RT, t = state.target;
    return t === null ? 'canvas' : t === RT.mirrorFBO || t === RT.mirrorHalf?.fbo ? 'mirror' : t === RT.ms || t === RT.sceneFBO ? 'scene' :
      t === RT.mistFBO ? 'mist' : t === RT.mistComposite ? 'mistComposite' : RT.bl.some(b => b.f === t) ? 'bloom' : 'other';
  };
  const programName = () => state.names.get(state.program) ?? 'three';
  const wrap = (owner, method, elements) => {
    const draw = owner[method];
    owner[method] = function(...args) {
      const program = programName(), target = targetName();
      if (state.skipPrograms.has(program) || state.skipTargets.has(target) || state.skipPrograms.has(program + '@' + target)) return;
      if (state.census) {
        const row = state.census[program + '@' + target] ??= {draws:0, elements:0};
        row.draws++; row.elements += elements(args);
      }
      return draw.apply(this, args);
    };
  };
  const sum = list => { let n = 0; for (const v of list) n += v; return n; };
  wrap(gl, 'drawArrays', a => a[2]);
  wrap(gl, 'drawElements', a => a[1]);
  wrap(gl, 'drawRangeElements', a => a[3]);
  wrap(gl, 'drawArraysInstanced', a => a[2] * a[3]);
  wrap(gl, 'drawElementsInstanced', a => a[1] * a[4]);
  const multi = gl.getExtension('WEBGL_multi_draw');
  if (multi) {
    wrap(multi, 'multiDrawElementsWEBGL', a => sum(Array.prototype.slice.call(a[1], a[2], a[2] + a[6])));
    wrap(multi, 'multiDrawArraysWEBGL', a => sum(Array.prototype.slice.call(a[3], a[4], a[4] + a[5])));
  }
  // Same vertex work, depth and coverage as the real sea, with no surface shading.
  state.ocean = sailQA.PR.ocean;
  state.plainOcean = sailQA.program(sailQA.VS_OCEAN, sailQA.PREC + 'out vec4 o;void main(){o=vec4(.02,.05,.07,1.);}', 'ablation sea');
  state.density = sailQA.RenderResolution.density;
  state.landImage = !!sailQA.RT.landImage;
  // Chrome treats finish() as a flush, and a Metal read waits only for the command
  // buffers it depends on. A fence completes after every pass queued before it.
  const channel = new MessageChannel();
  const nextTask = () => new Promise(resolve => { channel.port1.onmessage = resolve; channel.port2.postMessage(0); });
  state.sync = async () => {
    if (gl.isContextLost()) throw Error('GPU context lost during ablation');
    const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (!fence) throw Error('Could not create GPU fence for ablation');
    const deadline = performance.now() + 30000;
    try {
      gl.flush();
      // The status of a sync object only changes between tasks.
      for (;;) {
        if (gl.isContextLost()) throw Error('GPU context lost during ablation');
        const status = gl.clientWaitSync(fence, 0, 0);
        if (status === gl.ALREADY_SIGNALED || status === gl.CONDITION_SATISFIED) return;
        if (status !== gl.TIMEOUT_EXPIRED) throw Error('GPU fence wait failed during ablation: ' + status);
        if (performance.now() >= deadline) throw Error('GPU fence did not complete within 30s during ablation');
        await nextTask();
      }
    } finally {
      gl.deleteSync(fence);
    }
  };
  state.apply = config => {
    const RT = sailQA.RT;
    state.skipPrograms = new Set(config.skipPrograms ?? []);
    state.skipTargets = new Set(config.skipTargets ?? []);
    sailQA.PR.ocean = config.plainOcean ? state.plainOcean : state.ocean;
    const skipMSAA = !!config.noMSAA, scale = config.scale ?? 1;
    if (state.skipMSAA !== skipMSAA || state.scale !== scale) {
      state.skipMSAA = skipMSAA; state.scale = scale;
      RT.skipMSAA = skipMSAA;
      const density = state.density.call(sailQA.RenderResolution);
      sailQA.RenderResolution.density = () => density * scale;
      sailQA.releaseSceneTargets();
      sailQA.resize();
      state.landImage = RT.landImage;
    }
    // Without its single-sample image the land is shaded inside the multisampled pass.
    RT.landImage = state.landImage && !config.landInScene;
    return {size:[RT.w, RT.h], samples:RT.ms ? RT.supportedSamples : 0};
  };
  // The world stays on one simulation step. Presentation time still advances
  // at 60 Hz so the cached sky probe and shower strips refresh at their own rate.
  // It never runs backwards: a time jump would rebuild the whole shower atlas.
  let tick = 0;
  const draw = count => { for (let i = 0; i < count; i++) { sailQA.S.t = state.baseTime + (++tick) / 60; sailQA.render(); } };
  const time = async (config, frames) => {
    const setup = state.apply(config);
    // The first frame after a switch can create pipelines or clear new targets.
    draw(1); await state.sync();
    const start = performance.now();
    draw(frames);
    await state.sync();
    return {ms:(performance.now() - start) / frames, setup};
  };
  state.compare = async (config, pairs, frames, reference = {}) => {
    const base = [], variant = [];
    let setup;
    for (let i = 0; i < pairs; i++) {
      // ABBA order cancels a steady drift within each two pairs.
      const first = i % 4 === 0 || i % 4 === 3;
      for (const side of first ? [0, 1] : [1, 0]) {
        const result = await time(side ? config : reference, frames);
        if (side) { variant.push(result.ms); setup = result.setup; } else base.push(result.ms);
      }
    }
    state.apply({});
    return {base, variant, setup};
  };
  state.census = {};
  sailQA.render();
  const census = state.census; state.census = null;
  return {census, programs:[...new Set(Object.keys(census).map(k => k.split('@')[0]))],
    targets:[...new Set(Object.keys(census).map(k => k.split('@')[1]))]};
}

function median(values) {
  const sorted = [...values].sort((a, b) => a - b), mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

async function main() {
  const o = options(process.argv.slice(2));
  o.file ??= require('./qa-build.cjs').qaGamePath();
  const {launchBrowser} = require('./browser.cjs');
  const browser = await launchBrowser();
  try {
    const context = await browser.newContext({viewport:{width:o.width, height:o.height}, deviceScaleFactor:o.dpr});
    const page = await context.newPage(), errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.addInitScript(seedGame, captureSeed);
    await page.goto(gameURL(o, o.scenario, true), {timeout:120000});
    await page.waitForFunction(() => window.sailQA?.rendererReady, null, {timeout:120000});
    await configureScene(page, o, o.scenario);
    const pose = await page.evaluate(async settle => {
      // Sail the real simulation to the measured step, drawing as the game would
      // so the wake, spray, streamed coast and cached probes have their usual contents.
      for (let i = 0; i < settle * 30; i++) { sailQA.step(1 / 30); if (i % 3 === 0) sailQA.render(); }
      const deadline = performance.now() + 40000;
      for (;;) {
        sailQA.render();
        if ((!sailQA.coastMaterials || sailQA.coastMaterials.ready) && !sailQA.pendingCoastalTiles.size &&
            !sailQA.pendingScenery.size && !sailQA.pendingGroves.size) break;
        if (performance.now() > deadline) throw Error('Scene streaming did not settle');
        await new Promise(resolve => setTimeout(resolve, 30));
      }
      const info = sailQA.gl.getExtension('WEBGL_debug_renderer_info');
      return {simT:sailQA.S.simT, camera:Array.from(sailQA.Cam.pos), ship:sailQA.Boat.ship.id, hour:sailQA.Weather.hour,
        weather:{wind:sailQA.Weather.cur.wind, rain:sailQA.Weather.cur.rain, storm:sailQA.Weather.cur.storm, waveHs:sailQA.Waves.Hs},
        gpu:info ? sailQA.gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : null, colorFormat:sailQA.COLOR_FORMAT_NAME};
    }, o.settle);
    const {census, programs, targets} = await page.evaluate(installSwitches);

    const configs = [];
    if (targets.includes('mirror')) configs.push({name:'no mirror scene', skipTargets:['mirror']});
    for (const key of Object.keys(census)) if (key.endsWith('@mirror')) configs.push({name:'no ' + key, skipPrograms:[key]});
    // Reallocating the scene targets is slow, so these alternate in longer batches.
    if (await page.evaluate(() => !!sailQA.RT.landImage)) configs.push({name:'land shaded per MSAA fragment', landInScene:true});
    configs.push({name:'no MSAA', noMSAA:true, realloc:true}, {name:'half resolution', scale:.5, realloc:true},
      {name:'sea without surface shading', plainOcean:true});
    for (const program of programs) configs.push({name:'no ' + program, skipPrograms:[program]});
    const selected = o.only ? configs.filter(c => o.only.split(',').some(part => c.name.includes(part))) : configs;
    if (!selected.length) throw Error('No ablation configuration matches --only=' + o.only +
      '; available: ' + configs.map(c => c.name).join(', '));

    const rows = [], baseline = [];
    for (const {name, realloc, ...config} of selected) {
      const result = await page.evaluate(([c, pairs, frames]) => window.__ablation.compare(c, pairs, frames),
        [config, realloc ? Math.ceil(o.pairs / 2) : o.pairs, realloc ? o.frames * 3 : o.frames]);
      const ratios = result.base.map((ms, i) => result.variant[i] / ms).sort((a, b) => a - b);
      const quartile = q => ratios[Math.min(ratios.length - 1, Math.floor(q * ratios.length))];
      baseline.push(...result.base);
      rows.push({name, ratio:median(ratios), ratioLow:quartile(.25), ratioHigh:quartile(.75),
        baseMs:median(result.base), variantMs:median(result.variant), ...result.setup, base:result.base, variant:result.variant});
    }
    rows.sort((a, b) => a.ratio - b.ratio);
    const glError = await page.evaluate(() => sailQA.gl.getError());
    const base = median(baseline), quiet = [...baseline].sort((a, b) => a - b)[Math.floor(baseline.length / 10)];
    const report = {schemaVersion:1, createdAt:new Date().toISOString(), options:o, randomSeed:captureSeed,
      host:{platform:os.platform(), arch:os.arch(), cpu:os.cpus()[0]?.model, browser:browser.version()},
      notes:['Wall time per frame for one held simulation step. Each batch ends on a GPU fence, so it covers every queued pass and the CPU submission.',
        'ratio is the median of variant/baseline over adjacent batches. ratioLow and ratioHigh are its quartiles.',
        'Presentation time advances at 60 Hz, so the 12 Hz sky probe and the shower strips are amortised.',
        'Savings overlap and are not additive: removing the sea exposes sky pixels its depth would reject, and every scene target shares MSAA.',
        'No vertical sync is involved. baselineMs moves with other GPU load on the machine; baselineQuietMs is its lowest decile.'],
      pose, baselineMs:base, baselineQuietMs:quiet, rows, census, errors, glError};
    if (o.output) {
      await fs.mkdir(path.dirname(path.resolve(o.output)), {recursive:true});
      await fs.writeFile(o.output, JSON.stringify(report, null, 2) + '\n');
    }
    console.log(`${o.scenario} ${o.width}×${o.height} quality ${o.quality} · ${pose.gpu}`);
    console.log(`baseline ${base.toFixed(1)} ms/frame median, ${quiet.toFixed(1)} ms in its quietest decile\n`);
    console.log('switch'.padEnd(32) + 'frame time'.padStart(11) + 'saved'.padStart(8) + '   quartiles of saving');
    for (const r of rows) {
      const share = v => (100 * (1 - v)).toFixed(0) + '%';
      console.log(r.name.padEnd(32) + ('×' + r.ratio.toFixed(2)).padStart(11) + share(r.ratio).padStart(8) +
        `   ${share(r.ratioHigh)} to ${share(r.ratioLow)}`);
    }
    console.log('\nprogram@target'.padEnd(35) + 'draws'.padStart(7) + 'elements'.padStart(11));
    for (const [key, row] of Object.entries(census).sort((a, b) => b[1].elements - a[1].elements))
      console.log(key.padEnd(34) + String(row.draws).padStart(7) + String(row.elements).padStart(11));
    if (errors.length || glError) { console.error('errors', errors, 'GL 0x' + glError.toString(16)); process.exitCode = 1; }
    await context.close();
  } finally { await browser.close(); }
}

if (require.main === module) main().catch(error => { console.error(error); process.exitCode = 1; });
module.exports = {options, median, installSwitches};
