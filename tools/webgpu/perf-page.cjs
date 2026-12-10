'use strict';

// Writes output/webgpu/perf-check.html: the game's diagnostic build with a measuring script injected ahead of every
// game script, plus a loader that drives it and prints the numbers as plain text to paste back. It exists for browsers
// that cannot be driven from here (Safari): it records what the frame loop costs there, so that "GPU bound", "CPU bound"
// and "pipelines compiled mid-frame" can be told apart. Findings so far are in Issue #488.
//   node tools/webgpu/perf-page.cjs [--run]    --run opens the page in headless Chrome and prints its text
// Nothing under src/ is touched: the measuring code wraps the WebGPU prototypes and reads the diagnostic build's sailQA probes.
// Each game scene is a page load of the same file (the scene is a query parameter) and the results travel in the query
// string, so nothing depends on storage that a file:// page may not have.
//
// Open perf-check.html with no query for the full run (about 90 s, tab in the foreground): calm, storm, then the report with
//   1 environment  2 startup  3 scenes (calm, storm)  4 half resolution  5 cost of single API calls
//   6 fixed x4 / no-x4 configurations A..F   7 minimal x4 render-target matrix on a device of its own
// Single sections, by query (each ends with the line "done"):
//   ?only=7   section 7, no game (about 10-60 s)
//   ?only=8   section 8: in-game ablation of the x4 scene pass (skip one pipeline, one pass, occlusion, timestamps, resolve), about 100 s
//   ?only=9   section 9: reverse ablation (keep only some pipelines of the x4 scene pass, with anchors against drift), about 115 s
//   ?only=10  section 10: the shipped sky and boat fragment shaders on a device of its own, x1 / x4, placeholder uniforms and textures
//             (no real uniform capture, boat's vertex stage is generated), only two knock-out variants (no discard, constant colour);
//             per-texture, all-texture, derivative and loop knock-outs are not done
const fs = require('node:fs');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {launchBrowser} = require('../browser.cjs');
const {webgpuArgs} = require('./run.cjs');
const {qaGamePath} = require('../qa-build.cjs');
const {shippedPrograms} = require('../wgsl-sources.cjs');

const root = path.resolve(__dirname, '../..');
const outFile = path.join(root, 'output/webgpu/perf-check.html');
const WARM_MS = 3000, MEASURE_MS = 10000, BOOT_LIMIT_MS = 150000;
const SCENES = {calm: 'scene=02', storm: 'scene=04', msaa: 'scene=02', ablate: 'scene=02'};
const NEXT = {calm: 'storm', storm: 'msaa', msaa: 'report'};
const CONFIG_WARM_MS = 3000, CONFIG_MEASURE_MS = 8000;
// [name, multisampled, pixels, night]. Pixel counts are those of 1329x800 and 1595x960; the game fixes the aspect ratio.
const CONFIGS = [['A', false, 1329 * 800, false], ['B', true, 1329 * 800, false], ['C', false, 1595 * 960, false], ['D', true, 1595 * 960, false],
  ['E', true, 1329 * 800, true], ['F', false, 1329 * 800, true]];

// ---- shared by the injected script and the report page (both are serialised with toString) ----
function wrapCount(counts, proto, name, key) {
  const original = proto[name];
  if (!original) return null;
  proto[name] = function () { counts[key]++; return original.apply(this, arguments); };
  return original;
}
function stats(values) {
  const n = values.length;
  if (!n) return {n: 0};
  const sorted = Float64Array.from(values).sort();
  const at = p => sorted[Math.min(n - 1, Math.max(0, Math.ceil(p * n) - 1))];
  let sum = 0;
  for (const v of values) sum += v;
  return {n, mean: sum / n, p50: at(.5), p95: at(.95), p99: at(.99), max: sorted[n - 1], sum};
}

// ---- injected before every game script (the stage's page load) ----
function probe(config) {
  const t0 = performance.now();
  const rel = () => performance.now() - t0;
  const R = {stage: config.stage, loaderMs: config.loaderMs, marks: [], errors: [], progress: [], bootCalls: [], blocks: [], windows: {}};
  const mark = name => { if (!R.marks.some(m => m[1] === name)) R.marks.push([rel(), name]); };
  const fail = text => { if (R.errors.length < 12) R.errors.push(rel().toFixed(0) + ' ms: ' + String(text).slice(0, 600)); };
  window.addEventListener('error', event => fail('error: ' + (event.error && event.error.stack || event.message)));
  window.addEventListener('unhandledrejection', event => fail('rejection: ' + (event.reason && event.reason.stack || event.reason)));
  mark('probe start');

  // ---- API call counters and timers ----
  const C = {pass: 0, draw: 0, setPipeline: 0, setBindGroup: 0, setVertexBuffer: 0, createBindGroup: 0, createTexture: 0, createBuffer: 0,
    writeBuffer: 0, writeTexture: 0, submit: 0, getCurrentTexture: 0, copyExternal: 0};
  let phase = 'boot', errorSink = null;
  const pipelineLabels = new WeakMap();
  const sync = {shaderModules: {n: 0, sum: 0, max: 0}, pipelines: []};
  const asyncPipelines = {starts: [], resolves: [], failed: 0};
  const D = GPUDevice.prototype, Q = GPUQueue.prototype, E = GPUCommandEncoder.prototype, P = GPURenderPassEncoder.prototype;
  for (const [proto, name, key] of [[D, 'createBindGroup', 'createBindGroup'], [D, 'createTexture', 'createTexture'], [D, 'createBuffer', 'createBuffer'],
    [Q, 'writeBuffer', 'writeBuffer'], [Q, 'writeTexture', 'writeTexture'], [Q, 'submit', 'submit'], [Q, 'copyExternalImageToTexture', 'copyExternal'],
    [E, 'beginRenderPass', 'pass'], [P, 'setPipeline', 'setPipeline'], [P, 'setBindGroup', 'setBindGroup'], [P, 'setVertexBuffer', 'setVertexBuffer'],
    [P, 'draw', 'draw'], [P, 'drawIndexed', 'draw'], [P, 'drawIndirect', 'draw'], [P, 'drawIndexedIndirect', 'draw'],
    [GPUCanvasContext.prototype, 'getCurrentTexture', 'getCurrentTexture']]) wrapCount(C, proto, name, key);
  // What each pass does with its attachments, by label, for the window being measured.
  const countedPass = E.beginRenderPass;
  E.beginRenderPass = function (descriptor) {
    if (win && descriptor) {
      const label = descriptor.label || '(no label)';
      const op = a => (a.loadOp || '-') + '/' + (a.storeOp || '-') + (a.resolveTarget ? '+resolve' : '');
      const text = 'color[' + (descriptor.colorAttachments || []).map(op).join(', ') + '] depth[' +
        (descriptor.depthStencilAttachment ? (descriptor.depthStencilAttachment.depthLoadOp || '-') + '/' + (descriptor.depthStencilAttachment.depthStoreOp || '-') : 'none') + ']';
      const entry = win.passDesc[label] || (win.passDesc[label] = {n: 0, texts: {}});
      entry.n++; entry.texts[text] = (entry.texts[text] || 0) + 1;
    }
    return countedPass.apply(this, arguments);
  };
  // Ablation of the game's own multisampled path: which draws and passes are turned into no-ops is set by `abl`.
  const abl = {on: false, skipped: 0, discover: null, pipeline: null, skipPasses: null, skipMain: false, noOcclusion: false, noTimestamps: false, depthDiscard: false, noResolve: false, keep: null, firstOnly: false};
  if (config.stage === 'ablate') {
    const passInfo = new WeakMap();
    const begin = E.beginRenderPass;
    E.beginRenderPass = function (descriptor) {
      const color = descriptor && descriptor.colorAttachments && descriptor.colorAttachments[0];
      const info = {label: descriptor && descriptor.label || '', main: !!(color && color.resolveTarget), pipeline: '', seen: new Set()};
      if (abl.on && descriptor) {
        if (abl.noTimestamps) delete descriptor.timestampWrites;
        if (info.main) {
          if (abl.noOcclusion) delete descriptor.occlusionQuerySet;
          if (abl.depthDiscard && descriptor.depthStencilAttachment) descriptor.depthStencilAttachment.depthStoreOp = 'discard';
          if (abl.noResolve) for (const attachment of descriptor.colorAttachments) { delete attachment.resolveTarget; attachment.storeOp = 'store'; }
        }
      }
      const pass = begin.apply(this, arguments);
      passInfo.set(pass, info);
      return pass;
    };
    const setPipeline = P.setPipeline;
    P.setPipeline = function (pipeline) {
      const info = passInfo.get(this);
      if (info) info.pipeline = pipelineLabels.get(pipeline) || pipeline.label || '(unlabelled)';
      return setPipeline.apply(this, arguments);
    };
    for (const name of ['draw', 'drawIndexed', 'drawIndirect', 'drawIndexedIndirect']) {
      const original = P[name];
      P[name] = function () {
        const info = passInfo.get(this);
        if (info && abl.on) {
          if (info.main && abl.discover) abl.discover.set(info.pipeline, (abl.discover.get(info.pipeline) || 0) + 1);
          if ((abl.skipPasses && abl.skipPasses.has(info.label)) || (info.main && (abl.skipMain || (abl.pipeline !== null && info.pipeline === abl.pipeline) || (abl.keep && !abl.keep.has(info.pipeline))))) { abl.skipped++; return undefined; }
          if (info.main && abl.firstOnly) { if (info.seen.has(info.pipeline)) { abl.skipped++; return undefined; } info.seen.add(info.pipeline); }
        }
        return original.apply(this, arguments);
      };
    }
    for (const name of ['beginOcclusionQuery', 'endOcclusionQuery']) {
      const original = P[name];
      P[name] = function () {
        const info = passInfo.get(this);
        if (abl.on && abl.noOcclusion && info && info.main) return undefined;
        return original.apply(this, arguments);
      };
    }
  }
  const nativeDone = Q.onSubmittedWorkDone;
  const originalModule = D.createShaderModule;
  D.createShaderModule = function () {
    const s = performance.now();
    mark('first createShaderModule');
    try { return originalModule.apply(this, arguments); }
    finally { const ms = performance.now() - s; sync.shaderModules.n++; sync.shaderModules.sum += ms; sync.shaderModules.max = Math.max(sync.shaderModules.max, ms); R.lastModuleT = rel(); }
  };
  const originalSync = D.createRenderPipeline;
  D.createRenderPipeline = function (descriptor) {
    const s = performance.now();
    try { const pipe = originalSync.apply(this, arguments); pipelineLabels.set(pipe, descriptor && descriptor.label || ''); return pipe; }
    finally { sync.pipelines.push({label: descriptor && descriptor.label || '(no label)', ms: performance.now() - s, t: rel(), phase}); }
  };
  const originalAsync = D.createRenderPipelineAsync;
  D.createRenderPipelineAsync = function (descriptor) {
    mark('first createRenderPipelineAsync');
    const pipelineLabel = descriptor && descriptor.label || '';
    asyncPipelines.starts.push(rel());
    const promise = originalAsync.apply(this, arguments);
    promise.then(pipe => { mark('first pipeline resolved'); asyncPipelines.resolves.push(rel()); pipelineLabels.set(pipe, pipelineLabel); }, () => { asyncPipelines.failed++; });
    return promise;
  };
  let adapter = null, device = null;
  const originalRequestAdapter = GPU.prototype.requestAdapter;
  GPU.prototype.requestAdapter = function () {
    mark('requestAdapter called');
    const promise = originalRequestAdapter.apply(this, arguments);
    promise.then(a => { adapter = adapter || a; mark('requestAdapter resolved'); });
    return promise;
  };
  const originalRequestDevice = GPUAdapter.prototype.requestDevice;
  GPUAdapter.prototype.requestDevice = function () {
    mark('requestDevice called');
    const promise = originalRequestDevice.apply(this, arguments);
    promise.then(d => {
      device = device || d; mark('requestDevice resolved');
      d.addEventListener('uncapturederror', event => { fail('GPU error: ' + event.error.message); if (errorSink && errorSink.length < 3) errorSink.push(event.error.message.slice(0, 200)); });
      // The ablation stage makes the game draw things it did not plan to; the game would halt the voyage on the first validation error.
      if (config.stage === 'ablate') { const add = d.addEventListener.bind(d); d.addEventListener = function (type) { if (type === 'uncapturederror') return undefined; return add.apply(null, arguments); }; }
      d.lost.then(info => fail('device lost: ' + info.reason + ' ' + info.message));
    });
    return promise;
  };

  // ---- the cover's progress reports: LoneSailCover is frozen, so replace it as it is assigned ----
  let cover;
  Object.defineProperty(window, 'LoneSailCover', {configurable: true, get: () => cover, set(value) {
    cover = Object.freeze({...value,
      bootWork(name, text, done, total) {
        R.bootCalls.push([+rel().toFixed(1), name, done, total]);
        if (text === '海面就绪') mark('bootWork 海面就绪 (first frame presented)');
        return value.bootWork(name, text, done, total);
      },
      startGraphics(start) {
        mark('startGraphics called');
        return value.startGraphics(function () { mark('game script starts'); return start.apply(this, arguments); });
      }});
  }});

  // ---- what a player sees of the boot: the bar, the percentage, the label ----
  let lastProgress = '';
  const sampleProgress = () => {
    const bar = document.getElementById('boot-progress'), percent = document.getElementById('boot-percent'), label = document.getElementById('boot-status');
    const text = [bar ? bar.getAttribute('value') + '/' + bar.getAttribute('max') : 'no bar', percent ? (percent.hidden ? 'pct hidden' : percent.textContent) : 'no pct',
      label ? label.textContent : 'no label', document.documentElement.dataset.boot].join(' | ');
    if (text !== lastProgress && R.progress.length < 60) { lastProgress = text; R.progress.push([+rel().toFixed(0), text]); }
  };
  let bootState = document.documentElement.dataset.boot;
  const watch = () => {
    const state = document.documentElement.dataset.boot;
    if (state !== bootState) { bootState = state; mark('data-boot=' + state); }
    if (document.documentElement.hasAttribute('data-scene-presented')) mark('data-scene-presented');
    if (document.documentElement.hasAttribute('data-graphics-pending')) mark('data-graphics-pending set'); else if (R.marks.some(m => m[1] === 'data-graphics-pending set')) mark('data-graphics-pending cleared');
  };

  // ---- main-thread stalls: a short timer and the compositor's frame callback both show a blocked thread ----
  let lastTick = performance.now(), maxTimerGap = 0, maxRafGap = 0, lastNativeRaf = 0;
  const noteBlock = (kind, ms, at) => { if (ms > 60) { R.blocks.push([+at.toFixed(0), kind, +ms.toFixed(0)]); R.blocks.sort((a, b) => b[2] - a[2]); R.blocks.length = Math.min(R.blocks.length, 8); } };
  const nativeRaf = window.requestAnimationFrame.bind(window);
  const stalls = {boot: {timer: 0, raf: 0}, all: {timer: 0, raf: 0}};
  setInterval(() => {
    const now = performance.now(), gap = now - lastTick;
    lastTick = now;
    const group = phase === 'boot' ? stalls.boot : null;
    if (group) group.timer = Math.max(group.timer, gap);
    stalls.all.timer = Math.max(stalls.all.timer, gap);
    noteBlock('timer', gap, now - t0 - gap);
    sampleProgress(); watch();
  }, 8);
  (function loop(t) {
    if (lastNativeRaf) {
      const gap = t - lastNativeRaf;
      if (phase === 'boot') stalls.boot.raf = Math.max(stalls.boot.raf, gap);
      stalls.all.raf = Math.max(stalls.all.raf, gap);
    }
    lastNativeRaf = t;
    nativeRaf(loop);
  })(0);

  // ---- the game's frame loop, as scheduled through requestAnimationFrame ----
  let win = null, frameT = -1, frameCpu = 0, openFrame = false, prevSnap = null, doneSeen = 0, windowId = 0;
  const per = ['pass', 'draw', 'setPipeline', 'setBindGroup', 'setVertexBuffer', 'createBindGroup', 'createTexture', 'createBuffer', 'writeBuffer', 'writeTexture', 'submit', 'getCurrentTexture'];
  const qa = () => window.sailQA || null;
  const tierName = () => {
    const q = qa();
    if (!q) return '?';
    const profile = q.RenderResolution.profile();
    return Object.keys(q.renderProfiles).find(k => q.renderProfiles[k] === profile) || '?';
  };
  const targetState = () => {
    const q = qa();
    return q ? tierName() + ' level ' + q.RenderResolution.level + (q.RenderResolution.automatic ? ' auto' : ' fixed') + ' targets ' + q.RT.w + 'x' + q.RT.h : 'sailQA missing';
  };
  // Per label: the GPU time of the label's passes summed within one timed frame, and how many such passes the frame had.
  const passStats = timed => {
    const byLabel = {};
    for (const frame of timed) {
      const sums = {}, counts = {};
      for (const pass of frame.passes) { sums[pass.label] = (sums[pass.label] || 0) + pass.seconds * 1000; counts[pass.label] = (counts[pass.label] || 0) + 1; }
      for (const label in sums) { const e = byLabel[label] || (byLabel[label] = {ms: [], counts: []}); e.ms.push(sums[label]); e.counts.push(counts[label]); }
    }
    return Object.fromEntries(Object.entries(byLabel).map(([label, e]) => [label, {...stats(e.ms), perFrame: stats(e.counts).mean}]));
  };
  const startWindow = name => {
    win = {name, id: ++windowId, intervals: [], cpu: [], gpu: [], per: Object.fromEntries(per.map(k => [k, []])), sync: [], tiers: [], start: rel(),
      startState: targetState(), startCounts: {...C}, asyncAtStart: asyncPipelines.starts.length, timed: [], passDesc: {}};
    prevSnap = null; openFrame = false; frameT = -1; win.lastState = win.startState;
  };
  const endWindow = () => {
    const w = win; win = null;
    const out = {state: w.startState, endState: targetState(), tierChanges: w.tiers, ms: rel() - w.start, frames: w.intervals.length,
      interval: stats(w.intervals), over33: w.intervals.filter(v => v > 33).length, over100: w.intervals.filter(v => v > 100).length,
      cpu: stats(w.cpu), gpu: stats(w.gpu), per: Object.fromEntries(per.map(k => [k, stats(w.per[k])])),
      sync: sync.pipelines.filter(p => p.t >= w.start).map(p => [p.label, +p.ms.toFixed(2), +p.t.toFixed(0)]),
      asyncPipelinesDuring: asyncPipelines.starts.length - w.asyncAtStart,
      startAt: Math.round(w.start), endAt: Math.round(rel()),
      frameGpu: stats(w.timed.map(t => t.seconds * 1000)), passGpu: passStats(w.timed), passDesc: w.passDesc,
      errors: R.errors.length};
    return out;
  };
  window.requestAnimationFrame = callback => nativeRaf(t => {
    const s = performance.now();
    mark('first game rAF callback');
    if (t !== frameT) {
      if (win && openFrame) win.cpu.push(frameCpu);
      if (win) {
        if (frameT >= 0) win.intervals.push(t - frameT);
        if (prevSnap) for (const k of per) win.per[k].push(C[k] - prevSnap[k]);
        prevSnap = {...C};
        const state = targetState();
        if (state !== win.lastState) { win.tiers.push([+(rel() - win.start).toFixed(0), win.lastState, state]); win.lastState = state; }
      }
      frameT = t; frameCpu = 0; openFrame = true;
    }
    try { callback(t); }
    finally {
      const e = performance.now();
      frameCpu += e - s;
      if (win && device && C.submit !== doneSeen) {
        doneSeen = C.submit;
        const mine = win;
        nativeDone.call(device.queue).then(() => { if (win === mine) mine.gpu.push(performance.now() - e); });
      }
    }
  });

  // ---- the run: wait for the first frame, warm up, measure; the storm stage then halves the render density ----
  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
  const env = () => {
    const q = qa(), canvas = document.getElementById('c');
    const info = {};
    if (adapter && adapter.info) for (const key in adapter.info) if (typeof adapter.info[key] !== 'function') info[key] = adapter.info[key];
    return {userAgent: navigator.userAgent, devicePixelRatio: devicePixelRatio, inner: innerWidth + 'x' + innerHeight, screen: screen.width + 'x' + screen.height,
      canvasBacking: canvas ? canvas.width + 'x' + canvas.height : '?', canvasCss: canvas ? canvas.clientWidth + 'x' + canvas.clientHeight : '?',
      renderTargets: q ? q.RT.w + 'x' + q.RT.h : '?', tier: tierName(), level: q ? q.RenderResolution.level : null, automatic: q ? q.RenderResolution.automatic : null,
      multisample: q ? !!q.RenderResolution.profile().multisample && !q.RT.skipMSAA : null, quality: q ? q.RT.quality : null,
      adapterInfo: info, features: device ? [...device.features].sort() : [],
      limits: device ? Object.fromEntries(['maxTextureDimension2D', 'maxBindGroups', 'maxUniformBufferBindingSize', 'maxStorageBufferBindingSize'].map(k => [k, device.limits[k]])) : {}};
  };
  const status = document.createElement('div');
  status.style.cssText = 'position:fixed;left:8px;top:8px;z-index:2147483647;background:#000c;color:#fff;font:13px/1.4 Menlo,monospace;padding:6px 10px;pointer-events:none;white-space:pre';
  const setStatus = text => { status.textContent = '孤帆性能自检 · ' + config.stage + ' · ' + text + '\n请保持这个标签页在前台、不要操作。'; if (!status.isConnected && document.body) document.body.append(status); };
  const next = () => {
    R.stalls = {bootTimerMax: +stalls.boot.timer.toFixed(0), bootRafMax: +stalls.boot.raf.toFixed(0), allTimerMax: +stalls.all.timer.toFixed(0), allRafMax: +stalls.all.raf.toFixed(0)};
    R.sync = {shaderModules: sync.shaderModules, pipelines: sync.pipelines.filter(p => p.phase === 'boot').map(p => [p.label, +p.ms.toFixed(2), +p.t.toFixed(0)])};
    R.async = {n: asyncPipelines.starts.length, failed: asyncPipelines.failed, starts: asyncPipelines.starts.map(v => Math.round(v)), resolves: asyncPipelines.resolves.map(v => Math.round(v))};
    R.bootCalls = R.bootCalls.slice(0, 500);
    const data = {...config.prior, [config.stage]: R};
    const text = btoa(unescape(encodeURIComponent(JSON.stringify(data))));
    location.replace(config.nextBase + encodeURIComponent(text));
  };
  // The fixed-configuration stage: adaptive quality off, the multisampling and the pixel count set, and read back from the game.
  const startTelemetry = () => {
    const q = qa();
    q.RenderResolution.automatic = false;
    const recordGpu = q.Telemetry.recordGpu;
    q.Telemetry.recordGpu = function (state, frame) { if (win) win.timed.push(frame); return recordGpu.call(this, state, frame); };
    q.Telemetry.start();
  };
  // Fixes the tier at high, the multisampling and the pixel count, and waits until the game has reallocated its targets.
  const applyConfig = async (name, multisampled, pixels, night) => {
    const q = qa(), RR = q.RenderResolution, T = q.RT;
    phase = 'config-' + name;
    T.quality = 1; T.skipMSAA = !multisampled;
    RR.density = () => Math.sqrt(pixels / (Math.max(1, RR.width) * Math.max(1, RR.height)));
    if (night) { q.Weather.hour = 23; q.Weather.hourTgt = null; }
    const settleBy = performance.now() + 60000;
    // resize() leaves the targets alone while the size and tier are unchanged, so a change of multisampling alone forces a new allocation.
    if (!!T.ms !== multisampled) T.profile = null;
    for (;;) {
      q.resize();
      if (!T.confirming && T.w && T.profile === RR.profile() && !!T.ms === multisampled && Math.abs(T.w * T.h - pixels) / pixels < .05) break;
      if (performance.now() > settleBy) { fail('config ' + name + ' did not settle: ' + targetState() + ' ms=' + !!T.ms); break; }
      setStatus('配置 ' + name + ' 切换中');
      await sleep(100);
    }
  };
  const runConfigs = async () => {
    const q = qa(), T = q.RT;
    startTelemetry();
    R.configs = [];
    for (const [name, multisampled, pixels, night] of config.configs) {
      await applyConfig(name, multisampled, pixels, night);
      for (let left = config.configWarmMs; left > 0; left -= 500) { setStatus('配置 ' + name + ' 预热 ' + (left / 1000).toFixed(1) + ' s'); await sleep(500); }
      startWindow(name);
      const readback = {w: T.w, h: T.h, multisampled: !!T.ms, tier: tierName(), hour: q.Weather.hour, skipMSAA: !!T.skipMSAA};
      for (let left = config.configMeasureMs; left > 0; left -= 500) { setStatus('配置 ' + name + ' 测量 ' + (left / 1000).toFixed(1) + ' s'); await sleep(500); }
      R.configs.push({name, requestedMultisample: multisampled, requestedPixels: pixels, night, readback, ...endWindow(), readbackEnd: {w: T.w, h: T.h, multisampled: !!T.ms}});
    }
    q.Telemetry.stop();
  };
  // Sets the ablation of one variant, lets it run `warm` ms, measures `measure` ms and returns the row.
  const measureOne = async (v, warm, measure, label) => {
    Object.assign(abl, {pipeline: null, skipPasses: null, skipMain: false, noOcclusion: false, noTimestamps: false, depthDiscard: false, noResolve: false, keep: null, firstOnly: false}, v.set);
    errorSink = [];
    for (let left = warm; left > 0; left -= 500) { setStatus(label + ' 预热'); await sleep(Math.min(500, left)); }
    startWindow(v.id);
    const skippedBefore = abl.skipped;
    for (let left = measure; left > 0; left -= 500) { setStatus(label + ' 测量'); await sleep(Math.min(500, left)); }
    const w = endWindow(), skipped = abl.skipped - skippedBefore;
    await sleep(100);
    const row = {id: v.id, kind: v.kind || 'variant', startS: w.startAt / 1000, p50: w.interval.p50, mean: w.interval.mean, done: w.gpu.mean, gpu: w.frameGpu.p50, gpuN: w.frameGpu.n || 0, skipped, draws: w.per.draw.mean, frames: w.frames, errors: errorSink.slice()};
    errorSink = null;
    return row;
  };
  // Section 9: only some pipelines kept in the multisampled scene pass, with anchors against the drift.
  const runReverse = async () => {
    const q = qa(), began = performance.now();
    startTelemetry();
    await applyConfig('B', true, 1097 * 968, false);
    abl.on = true; abl.discover = new Map();
    const rows = [];
    let discovered = [];
    for (let i = 0; i < 5; i++) {
      rows.push(await measureOne({id: '开头热身 ' + 2 * i + '-' + 2 * (i + 1) + ' s', kind: 'drift-start', set: {}}, 0, 2000, '反向消融：开头热身 ' + (i + 1) + '/5'));
      if (i === 0) { discovered = [...abl.discover].filter(([label]) => label).sort((a, b) => b[1] - a[1]); abl.discover = null; }
    }
    const labels = discovered.map(([label]) => label), has = list => list.filter(label => labels.includes(label));
    let variants = labels.map(label => ({id: 'only ' + label, set: {keep: new Set([label])}}));
    const extras = [];
    if (has(['sky', 'ocean resolve', 'island resolve']).length > 1) extras.push({id: 'only sky + ocean resolve + island resolve', set: {keep: new Set(has(['sky', 'ocean resolve', 'island resolve']))}});
    if (has(['boat', 'harbour', 'filtered rigging']).length > 1) extras.push({id: 'only boat + harbour + filtered rigging', set: {keep: new Set(has(['boat', 'harbour', 'filtered rigging']))}});
    extras.push({id: 'only the first draw of each pipeline', set: {firstOnly: true}});
    const per = config.reverseWarmMs + config.reverseMeasureMs + 300;
    const estimate = list => (list.length + 2 * (Math.ceil(list.length / 3) + 1)) * per / 1000 + 20 + (performance.now() - began) / 1000;
    const dropped = estimate([...variants, ...extras]) > 170;
    if (!dropped) variants = [...variants, ...extras];
    // A fixed-seed shuffle: the order is the same on every run, and no pipeline is always measured at the same point of any drift.
    let seed = 9;
    const random = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    for (let i = variants.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [variants[i], variants[j]] = [variants[j], variants[i]]; }
    const schedule = [];
    const anchors = () => schedule.push({id: 'anchor keep all', kind: 'keep', set: {}}, {id: 'anchor skip all', kind: 'skip', set: {skipMain: true}});
    anchors();
    variants.forEach((v, i) => { schedule.push(v); if (i % 3 === 2 || i === variants.length - 1) anchors(); });
    const plan = {count: schedule.length, warm: config.reverseWarmMs / 1000, measure: config.reverseMeasureMs / 1000, droppedCombos: dropped, variants: variants.length};
    plan.plannedS = (performance.now() - began) / 1000 + schedule.length * per / 1000 + 10 + 5;
    const scheduleStart = performance.now();
    for (const [index, v] of schedule.entries()) rows.push(await measureOne(v, config.reverseWarmMs, config.reverseMeasureMs, '反向消融 ' + (index + 1) + '/' + schedule.length + ' ' + v.id + '；计划总时长约 ' + Math.round(plan.plannedS) + ' s'));
    for (let i = 0; i < 5; i++) rows.push(await measureOne({id: '结尾 ' + 2 * i + '-' + 2 * (i + 1) + ' s', kind: 'keep-end', set: {}}, 0, 2000, '反向消融：结尾 ' + (i + 1) + '/5'));
    plan.actualS = (performance.now() - began) / 1000;
    plan.scheduleS = (performance.now() - scheduleStart) / 1000;
    abl.on = false;
    R.reverse = {plan, rows, discovered, notes: R.errors.slice()};
    q.Telemetry.stop();
  };
  const runAblation = async () => {
    const q = qa();
    startTelemetry();
    const began = performance.now();
    await applyConfig('B', true, 1097 * 968, false);
    for (let left = 3000; left > 0; left -= 500) { setStatus('消融：预热 ' + (left / 1000).toFixed(1) + ' s'); await sleep(500); }
    // Which pipelines the multisampled scene pass draws with.
    abl.on = true; abl.discover = new Map();
    await sleep(1500);
    const discovered = [...abl.discover].filter(([label]) => label).sort((a, b) => b[1] - a[1]);
    abl.discover = null;
    const sets = [['shaded image', ['shaded image']], ['depth resolve', ['depth resolve']], ['sceneReflection', ['sceneReflection']], ['sceneReflection mips', ['sceneReflection mips']],
      ['sky probe + sky probe mips', ['sky probe', 'sky probe mips']], ['bloom bright/down/up', ['bloom bright', 'bloom down', 'bloom up']], ['vessel shadow + works shadow', ['vessel shadow', 'works shadow']]];
    const variants = [{id: '0 baseline (start)', set: {}}];
    for (const [label] of discovered) variants.push({id: '1 skip pipeline ' + label, set: {pipeline: label}});
    variants.push({id: '2 skip all draws of the x4 scene pass', set: {skipMain: true}});
    for (const [name, labels] of sets) variants.push({id: '3 skip pass ' + name, set: {skipPasses: new Set(labels)}});
    variants.push({id: '4 no occlusionQuerySet on the x4 pass', set: {noOcclusion: true}}, {id: '5 no timestampWrites on any pass', set: {noTimestamps: true}},
      {id: '6 x4 depth storeOp discard + skip depth resolve', set: {depthDiscard: true, skipPasses: new Set(['depth resolve'])}},
      {id: '7 x4 pass without resolveTarget, colour store', set: {noResolve: true}}, {id: '0 baseline (end)', set: {}});
    const warm = variants.length > 40 ? 1000 : 1500, measure = variants.length > 40 ? 2000 : 3000;
    const plan = {count: variants.length, warm: warm / 1000, measure: measure / 1000, overheadS: (performance.now() - began) / 1000};
    plan.plannedS = plan.overheadS + variants.length * (warm + measure + 300) / 1000;
    const rows = [], variantStart = performance.now();
    for (const [index, v] of variants.entries()) rows.push(await measureOne(v, warm, measure, '消融 ' + (index + 1) + '/' + variants.length + ' ' + v.id + '；计划总时长约 ' + Math.round(plan.plannedS) + ' s'));
    plan.actualS = (performance.now() - variantStart) / 1000;
    abl.on = false;
    R.ablation = {plan, rows, discovered, notes: R.errors.slice()};
    q.Telemetry.stop();
  };
  (async () => {
    try {
      const deadline = performance.now() + config.bootLimit;
      const booted = () => document.documentElement.dataset.boot;
      while (booted() === 'loading' || !qa()) {
        if (performance.now() > deadline) { fail('no first frame within the limit; data-boot=' + booted()); break; }
        setStatus('启动中 ' + (rel() / 1000).toFixed(1) + ' s');
        await sleep(250);
      }
      if (booted() === 'error') fail('boot error: ' + (document.getElementById('err') || {textContent: ''}).textContent.slice(0, 600));
      if (booted() === 'ready' && qa() && config.stage === 'ablate') {
        R.bootEnd = rel();
        await (config.reverse ? runReverse() : runAblation());
      } else if (booted() === 'ready' && qa() && config.stage === 'msaa') {
        R.bootEnd = rel();
        R.env = env();
        await runConfigs();
      } else if (booted() === 'ready' && qa()) {
        R.bootEnd = rel();
        phase = 'warmup';
        for (let left = config.warmMs; left > 0; left -= 500) { setStatus('预热 ' + (left / 1000).toFixed(1) + ' s'); await sleep(500); }
        R.env = env();
        phase = 'measure';
        startWindow(config.stage);
        for (let left = config.measureMs; left > 0; left -= 500) { setStatus('测量 ' + (left / 1000).toFixed(1) + ' s'); await sleep(500); }
        R.windows[config.stage] = endWindow();
        if (config.stage === 'storm') {
          const resolution = qa().RenderResolution, density = resolution.density(), before = targetState();
          resolution.density = () => density * .5;
          qa().resize();
          phase = 'half-warmup';
          for (let left = config.warmMs; left > 0; left -= 500) { setStatus('半分辨率预热 ' + (left / 1000).toFixed(1) + ' s'); await sleep(500); }
          phase = 'half';
          startWindow('stormHalf');
          R.halfDensity = [+density.toFixed(3), +(density * .5).toFixed(3), before];
          for (let left = config.measureMs; left > 0; left -= 500) { setStatus('半分辨率测量 ' + (left / 1000).toFixed(1) + ' s'); await sleep(500); }
          R.windows.stormHalf = endWindow();
          R.halfDensity.push(targetState());
        }
      }
    } catch (error) { fail('probe: ' + (error && error.stack || error)); }
    next();
  })();
  setTimeout(() => { fail('stage watchdog'); next(); }, config.bootLimit + config.warmMs * 2 + config.measureMs * 2 + 60000 + (config.configs.length + 1) * (config.configWarmMs + config.configMeasureMs + 60000) + (config.stage === 'ablate' ? 500000 : 0));
}

// ---- the report page: a benchmark of what one API call costs here, and the text of everything ----
async function bench() {
  const adapter = await navigator.gpu.requestAdapter({powerPreference: 'high-performance'});
  const device = await adapter.requestDevice();
  const out = {};
  const best = async (n, run) => { let min = Infinity; for (let i = 0; i < 3; i++) { const s = performance.now(); await run(n); min = Math.min(min, (performance.now() - s) / n * 1000); } return min; };
  const module = device.createShaderModule({code: '@vertex fn v(@builtin(vertex_index) i: u32) -> @builtin(position) vec4<f32> { var p = array<vec2<f32>, 3>(vec2<f32>(-1., -1.), vec2<f32>(3., -1.), vec2<f32>(-1., 3.)); return vec4<f32>(p[i], 0., 1.); }\n@fragment fn f() -> @location(0) vec4<f32> { return vec4<f32>(0., 0., 0., 1.); }'});
  const layout = device.createBindGroupLayout({entries: [{binding: 0, visibility: 3, buffer: {type: 'uniform', hasDynamicOffset: true}}]});
  const pipeline = await device.createRenderPipelineAsync({layout: device.createPipelineLayout({bindGroupLayouts: [layout]}), vertex: {module, entryPoint: 'v'},
    fragment: {module, entryPoint: 'f', targets: [{format: 'rgba8unorm'}]}});
  const uniforms = device.createBuffer({size: 1024, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST});
  const group = device.createBindGroup({layout, entries: [{binding: 0, resource: {buffer: uniforms, size: 64}}]});
  const view = device.createTexture({size: [64, 64], format: 'rgba8unorm', usage: GPUTextureUsage.RENDER_ATTACHMENT}).createView();
  const data = new Float32Array(16);
  const counts = {};
  const originals = {};
  const calls = {
    writeBuffer: n => { for (let i = 0; i < n; i++) device.queue.writeBuffer(uniforms, 0, data); },
    createBindGroup: n => { for (let i = 0; i < n; i++) device.createBindGroup({layout, entries: [{binding: 0, resource: {buffer: uniforms, size: 64}}]}); },
    createBuffer: n => { for (let i = 0; i < n; i++) device.createBuffer({size: 64, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST}).destroy(); },
    createTexture: n => { for (let i = 0; i < n; i++) device.createTexture({size: [64, 64], format: 'rgba8unorm', usage: GPUTextureUsage.RENDER_ATTACHMENT}).destroy(); }
  };
  const measureCalls = async label => {
    out[label] = {};
    for (const [name, n] of [['writeBuffer', 5000], ['createBindGroup', 2000], ['createBuffer', 1000], ['createTexture', 300]]) out[label][name] = await best(n, calls[name]);
    // One render pass of N draw units (setPipeline, setBindGroup with a dynamic offset, draw): the cost of recording, of finish() and of submit.
    const n = 20000;
    const encoder = device.createCommandEncoder();
    const pass = encoder.beginRenderPass({colorAttachments: [{view, loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 1]}]});
    pass.setPipeline(pipeline);
    const record = {};
    const time = (name, run) => { const s = performance.now(); run(); record[name] = (performance.now() - s) / n * 1000; };
    time('setPipeline', () => { for (let i = 0; i < n; i++) pass.setPipeline(pipeline); });
    time('setBindGroup', () => { for (let i = 0; i < n; i++) pass.setBindGroup(0, group, [(i & 3) * 256]); });
    time('draw', () => { for (let i = 0; i < n; i++) pass.draw(3); });
    time('drawUnit', () => { for (let i = 0; i < n; i++) { pass.setPipeline(pipeline); pass.setBindGroup(0, group, [(i & 3) * 256]); pass.draw(3); } });
    pass.end();
    let s = performance.now();
    const commands = encoder.finish();
    record.finishPerUnit = (performance.now() - s) / (n * 4) * 1000;
    s = performance.now();
    device.queue.submit([commands]);
    await device.queue.onSubmittedWorkDone();
    record.submitAndDoneMs = performance.now() - s;
    Object.assign(out[label], record);
  };
  await measureCalls('raw');
  const idle = [];
  for (let i = 0; i < 30; i++) { const s = performance.now(); device.queue.submit([]); await device.queue.onSubmittedWorkDone(); idle.push(performance.now() - s); }
  out.idleDone = stats(idle);
  for (const [proto, name, key] of [[GPUQueue.prototype, 'writeBuffer', 'wb'], [GPUDevice.prototype, 'createBindGroup', 'bg'], [GPUDevice.prototype, 'createBuffer', 'buf'], [GPUDevice.prototype, 'createTexture', 'tex'],
    [GPURenderPassEncoder.prototype, 'setPipeline', 'sp'], [GPURenderPassEncoder.prototype, 'setBindGroup', 'sg'], [GPURenderPassEncoder.prototype, 'draw', 'd'], [GPUCommandEncoder.prototype, 'beginRenderPass', 'p']]) {
    counts[key] = 0; originals[name] = wrapCount(counts, proto, name, key);
  }
  await measureCalls('wrapped');
  device.destroy();
  return out;
}

// ---- section 7: a small matrix on a device of its own, to find which format x sampling x usage is slow ----
async function bench7(stats, budgetMs) {
  const started = performance.now();
  const adapter = await navigator.gpu.requestAdapter({powerPreference: 'high-performance'});
  const want = ['timestamp-query', 'rg11b10ufloat-renderable'].filter(name => adapter.features.has(name));
  const device = await adapter.requestDevice({requiredFeatures: want});
  const hasTimestamps = want.includes('timestamp-query'), hasRg = want.includes('rg11b10ufloat-renderable');
  const rows = [], notes = [];
  device.addEventListener('uncapturederror', event => { if (notes.length < 10) notes.push('GPU error: ' + event.error.message.slice(0, 240)); });
  const FRAMES = 60, WARM = 4, DYN_SLOT = 256;
  const modules = new Map();
  const module = code => { let m = modules.get(code); if (!m) modules.set(code, m = device.createShaderModule({code})); return m; };
  const FULL = '@vertex fn v(@builtin(vertex_index) i: u32) -> @builtin(position) vec4<f32> { var p = array<vec2<f32>, 3>(vec2<f32>(-1., -1.), vec2<f32>(3., -1.), vec2<f32>(-1., 3.)); return vec4<f32>(p[i], 0.5, 1.); }';
  const tile = 'let o = vec2<f32>(-0.95 + f32(n % 16u) * 0.115, -0.95 + f32(n / 16u) * 0.115); var c = array<vec2<f32>, 3>(vec2<f32>(0., 0.), vec2<f32>(1., 0.), vec2<f32>(0., 1.));';
  const SMALL = '@vertex fn v(@builtin(vertex_index) i: u32, @builtin(instance_index) n: u32) -> @builtin(position) vec4<f32> { ' + tile + ' return vec4<f32>(o + c[i] * 0.1, 0.9 - f32(n) * 0.001, 1.); }';
  const DYNAMIC = '@group(0) @binding(0) var<uniform> u: vec4<f32>;\n@vertex fn v(@builtin(vertex_index) i: u32) -> @builtin(position) vec4<f32> { let n = u32(u.x); ' + tile + ' return vec4<f32>(o + c[i] * 0.1, 0.9 - f32(n) * 0.001, 1.); }';
  const plain = (k, a = 1) => `@fragment fn f() -> @location(0) vec4<f32> { return vec4<f32>(${k.toFixed(3)}, 0.2, 0.1, ${a.toFixed(2)}); }`;
  const DISCARD = `@fragment fn f(@builtin(position) p: vec4<f32>) -> @location(0) vec4<f32> { if (fract(p.x * 0.5) < 0.5) { discard; } return vec4<f32>(0.5, 0.2, 0.1, 1.); }`;
  const FRAGDEPTH = 'struct O { @location(0) c: vec4<f32>, @builtin(frag_depth) d: f32 }\n@fragment fn f() -> O { return O(vec4<f32>(0.5, 0.2, 0.1, 1.), 0.5); }';
  const CHAIN = '@group(0) @binding(0) var t: texture_2d<f32>;\n@group(0) @binding(1) var s: sampler;\n@fragment fn f(@builtin(position) p: vec4<f32>) -> @location(0) vec4<f32> { return textureSampleLevel(t, s, p.xy * 0.001, 0.) * 0.99; }';
  const BLEND = {color: {srcFactor: 'src-alpha', dstFactor: 'one-minus-src-alpha', operation: 'add'}, alpha: {srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add'}};
  const sampler = device.createSampler({magFilter: 'linear', minFilter: 'linear'});
  const dynLayout = device.createBindGroupLayout({entries: [{binding: 0, visibility: GPUShaderStage.VERTEX, buffer: {type: 'uniform', hasDynamicOffset: true, minBindingSize: 16}}]});
  const dynBuffer = device.createBuffer({size: 1 << 20, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST});
  const dynData = new Float32Array((1 << 20) / 4);
  for (let i = 0; i < 4096; i++) dynData[i * DYN_SLOT / 4] = i;
  device.queue.writeBuffer(dynBuffer, 0, dynData);
  const dynGroup = device.createBindGroup({layout: dynLayout, entries: [{binding: 0, resource: {buffer: dynBuffer, size: 16}}]});
  const dynPipelineLayout = device.createPipelineLayout({bindGroupLayouts: [dynLayout]});
  const timestamps = hasTimestamps ? device.createQuerySet({type: 'timestamp', count: 4}) : null;
  const timestampBuffer = hasTimestamps ? device.createBuffer({size: 32, usage: GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC}) : null;
  const timestampRead = hasTimestamps ? device.createBuffer({size: 32, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST}) : null;
  const median = values => (values.length ? stats(values).p50 : null);

  async function runCell(c) {
    const [w, h] = c.size, usage = GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING;
    const textures = [], make = d => { const t = device.createTexture(d); textures.push(t); return t; };
    const pipeline = (vs, fs, o = {}) => device.createRenderPipelineAsync({layout: o.layout || 'auto', vertex: {module: module(vs), entryPoint: 'v'},
      fragment: {module: module(fs), entryPoint: 'f', targets: [{format: o.color || c.color, blend: o.blend}]}, primitive: {topology: 'triangle-list'},
      depthStencil: (o.depth === undefined ? c.depth : o.depth) ? {format: c.depth, depthWriteEnabled: o.write !== false, depthCompare: 'less'} : undefined,
      multisample: {count: o.samples || c.samples}});
    const single = make({size: [w, h], format: c.color, usage});
    const multi = c.samples > 1 ? make({size: [w, h], format: c.color, sampleCount: c.samples, usage: GPUTextureUsage.RENDER_ATTACHMENT}) : null;
    const depthTexture = c.depth ? make({size: [w, h], format: c.depth, sampleCount: c.samples, usage: GPUTextureUsage.RENDER_ATTACHMENT}) : null;
    const work = c.work, blend = work === 'blend1' || work === 'blend80' ? BLEND : undefined;
    const alpha = blend ? .5 : 1;
    let mainPipelines = [], fullPipeline = null;
    const fullscreenWork = work === 'tri1' || work === 'discard' || work === 'blend1';
    if (fullscreenWork) mainPipelines = [await pipeline(FULL, work === 'discard' ? DISCARD : plain(.5, alpha), {blend})];
    else if (work === 'multi80') mainPipelines = await Promise.all(Array.from({length: 40}, (_, k) => pipeline(SMALL, plain(k / 40))));
    else if (work === 'dyn80' || work === 'dyn250') mainPipelines = [await pipeline(DYNAMIC, plain(.5), {layout: dynPipelineLayout})];
    else mainPipelines = [await pipeline(SMALL, plain(.5, alpha), {blend})];
    if (work === 'fragdepth') fullPipeline = await pipeline(FULL, FRAGDEPTH, {write: false});
    if (work === 'fs80') fullPipeline = await pipeline(FULL, plain(.5));
    const P0 = mainPipelines[0];
    const occlusion = work === 'occl' ? device.createQuerySet({type: 'occlusion', count: 8}) : null;
    const occlusionBuffer = occlusion ? device.createBuffer({size: 64, usage: GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC}) : null;
    const draws = pass => {
      if (fullscreenWork) { pass.setPipeline(P0); pass.draw(3); return; }
      if (fullPipeline) { pass.setPipeline(fullPipeline); pass.draw(3); }
      if (work === 'multi80') { for (let i = 0; i < 80; i++) { pass.setPipeline(mainPipelines[i % 40]); pass.draw(3, 1, 0, i); } return; }
      pass.setPipeline(P0);
      if (work === 'dyn80' || work === 'dyn250') { const n = work === 'dyn80' ? 80 : 250; for (let i = 0; i < n; i++) { pass.setBindGroup(0, dynGroup, [i * DYN_SLOT]); pass.draw(3); } return; }
      for (let i = 0; i < 80; i++) {
        const queried = occlusion && i % 10 === 0;
        if (queried) pass.beginOcclusionQuery(i / 10);
        pass.draw(3, 1, 0, i);
        if (queried) pass.endOcclusionQuery();
      }
    };
    // The frame's passes, in order; the multisampled one is the main pass.
    const steps = [];
    if (c.pre === 'mips') {
      const mips = make({size: [256, 256], format: 'rgba16float', mipLevelCount: 9, usage});
      const chain = await pipeline(FULL, CHAIN, {color: 'rgba16float', depth: null, samples: 1}), seed = await pipeline(FULL, plain(.3), {color: 'rgba16float', depth: null, samples: 1});
      for (let k = 0; k < 9; k++) {
        const view = mips.createView({baseMipLevel: k, mipLevelCount: 1});
        const group = k ? device.createBindGroup({layout: chain.getBindGroupLayout(0), entries: [{binding: 0, resource: mips.createView({baseMipLevel: k - 1, mipLevelCount: 1})}, {binding: 1, resource: sampler}]}) : null;
        steps.push({descriptor: () => ({colorAttachments: [{view, loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 1]}]}), draw: pass => { pass.setPipeline(k ? chain : seed); if (group) pass.setBindGroup(0, group); pass.draw(3); }});
      }
    }
    const mainView = (multi || single).createView(), resolveView = multi ? single.createView() : undefined, depthView = depthTexture ? depthTexture.createView() : undefined;
    steps.push({main: true, descriptor: () => ({colorAttachments: [{view: mainView, resolveTarget: resolveView, loadOp: c.load, clearValue: [0, 0, 0, 1], storeOp: multi ? 'discard' : 'store'}],
      depthStencilAttachment: depthView ? {view: depthView, depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: c.store ? 'store' : 'discard'} : undefined,
      occlusionQuerySet: occlusion || undefined}), draw: draws});
    if (c.post === 'chain') {
      const chain = await pipeline(FULL, CHAIN, {color: 'rgba16float', depth: null, samples: 1});
      let source = single;
      for (let i = 0; i < 5; i++) {
        const target = make({size: [Math.max(1, w >> (i + 1)), Math.max(1, h >> (i + 1))], format: 'rgba16float', usage}), view = target.createView();
        const group = device.createBindGroup({layout: chain.getBindGroupLayout(0), entries: [{binding: 0, resource: source.createView()}, {binding: 1, resource: sampler}]});
        steps.push({descriptor: () => ({colorAttachments: [{view, loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 1]}]}), draw: pass => { pass.setPipeline(chain); pass.setBindGroup(0, group); pass.draw(3); }});
        source = target;
      }
    }
    const mainIndex = steps.findIndex(s => s.main), last = steps.length - 1, timed = hasTimestamps && c.timestamps !== false;
    const main = [], span = [], done = [];
    for (let frame = 0; frame < WARM + FRAMES; frame++) {
      const encoder = device.createCommandEncoder();
      steps.forEach((step, j) => {
        const descriptor = step.descriptor();
        if (timed) {
          const begin = j === 0 ? 0 : j === mainIndex ? 2 : undefined, end = j === last ? 1 : j === mainIndex ? 3 : undefined;
          if (begin !== undefined || end !== undefined) {
            descriptor.timestampWrites = {querySet: timestamps};
            if (begin !== undefined) descriptor.timestampWrites.beginningOfPassWriteIndex = begin;
            if (end !== undefined) descriptor.timestampWrites.endOfPassWriteIndex = end;
          }
        }
        const pass = encoder.beginRenderPass(descriptor);
        step.draw(pass);
        pass.end();
      });
      if (timed) { encoder.resolveQuerySet(timestamps, 0, 4, timestampBuffer, 0); encoder.copyBufferToBuffer(timestampBuffer, 0, timestampRead, 0, 32); }
      if (occlusion) encoder.resolveQuerySet(occlusion, 0, 8, occlusionBuffer, 0);
      const commands = encoder.finish();
      const s = performance.now();
      device.queue.submit([commands]);
      await device.queue.onSubmittedWorkDone();
      const latency = performance.now() - s;
      let gpuMain = null, gpuSpan = null;
      if (timed) {
        await timestampRead.mapAsync(GPUMapMode.READ);
        const t = new BigUint64Array(timestampRead.getMappedRange().slice(0));
        timestampRead.unmap();
        const startIndex = mainIndex === 0 ? 0 : 2, endIndex = mainIndex === last ? 1 : 3;
        gpuMain = Number(t[endIndex] - t[startIndex]) / 1e6; gpuSpan = Number(t[1] - t[0]) / 1e6;
      }
      if (frame < WARM) continue;
      done.push(latency);
      if (gpuMain !== null && gpuMain > 0 && gpuMain < 5000) main.push(gpuMain);
      if (gpuSpan !== null && gpuSpan > 0 && gpuSpan < 5000) span.push(gpuSpan);
    }
    for (const t of textures) t.destroy();
    return {main: median(main), span: median(span), done: median(done), gpuSamples: main.length};
  }

  const base = {samples: 4, color: 'rgba16float', depth: 'depth24plus', store: false, work: 'small80', size: [1097, 968], load: 'clear', timestamps: true};
  const large = [1317, 1162];
  const cells = [];
  const add = (id, over, pair) => cells.push({id, pair, ...base, ...over});
  add('base', {}, 'base'); add('base-x1', {samples: 1}, 'base');
  add('rgba8unorm', {color: 'rgba8unorm'});
  add('rg11b10ufloat', {color: 'rg11b10ufloat', need: hasRg});
  add('no-depth', {depth: null}); add('depth24 store', {store: true}); add('depth32f discard', {depth: 'depth32float'});
  add('1 fullscreen tri', {work: 'tri1'}); add('80 draws 40 pipelines', {work: 'multi80'}); add('fragment discard', {work: 'discard'}); add('blend fullscreen', {work: 'blend1'});
  add('size 1317x1162', {size: large});
  add('game: bloom chain after', {post: 'chain'}); add('game: mips before', {pre: 'mips'}); add('loadOp load', {load: 'load'});
  add('occlusion queries', {work: 'occl'}, 'occl'); add('occlusion queries x1', {work: 'occl', samples: 1}, 'occl');
  add('frag_depth draw', {work: 'fragdepth'}, 'fragdepth'); add('frag_depth draw x1', {work: 'fragdepth', samples: 1}, 'fragdepth');
  add('fullscreen+80 (control)', {work: 'fs80'}, 'fs80'); add('fullscreen+80 (control) x1', {work: 'fs80', samples: 1}, 'fs80');
  add('no timestampWrites', {timestamps: false}, 'nots'); add('no timestampWrites x1', {timestamps: false, samples: 1}, 'nots');
  add('dynamic uniform 80', {work: 'dyn80'}, 'dyn80'); add('dynamic uniform 80 x1', {work: 'dyn80', samples: 1}, 'dyn80');
  add('dynamic uniform 250', {work: 'dyn250'}, 'dyn250'); add('dynamic uniform 250 x1', {work: 'dyn250', samples: 1}, 'dyn250');
  add('blend 80 draws', {work: 'blend80'}, 'blend80'); add('blend 80 draws x1', {work: 'blend80', samples: 1}, 'blend80');
  for (const c of cells) {
    const row = {id: c.id, pair: c.pair, samples: c.samples, color: c.color, depth: c.depth ? c.depth + (c.store ? ' store' : ' discard') : 'none', work: c.work, size: c.size.join('x'),
      extra: [c.pre && 'pre ' + c.pre, c.post && 'post ' + c.post, c.load === 'load' && 'loadOp load', c.timestamps === false && 'no timestampWrites'].filter(Boolean).join(', ')};
    if (c.need === false) { row.skipped = c.color + ' is not a renderable format on this device'; rows.push(row); continue; }
    if (performance.now() - started > budgetMs) { row.skipped = 'time budget used up'; rows.push(row); continue; }
    device.pushErrorScope('validation');
    try { Object.assign(row, await runCell(c)); }
    catch (error) { row.skipped = 'error: ' + String(error && error.message || error).slice(0, 200); }
    const scope = await device.popErrorScope();
    if (scope) row.skipped = 'validation: ' + scope.message.slice(0, 200);
    rows.push(row);
  }
  device.destroy();
  return {rows, notes, features: want, elapsed: performance.now() - started, timestamps: hasTimestamps};
}

function report7(data, error) {
  const f = (v, d = 2) => (v === null || v === undefined || !isFinite(v) ? '-' : (+v).toFixed(d));
  const lines = ['== 7. ×4 目标最小基准 (report 阶段，自建设备；每格 60 帧、单通道带 resolveTarget、×4 颜色 storeOp discard；GPU 为 timestamp-query 的 ×4 通道时间，done 为 submit -> onSubmittedWorkDone) =='];
  if (!data) return lines.concat(['benchmark failed: ' + error]).join('\n');
  lines.push(`device features used: ${data.features.join(', ') || '(none)'}   timestamp-query: ${data.timestamps ? 'yes' : 'no (GPU 列为空)'}   elapsed ${f(data.elapsed / 1000, 1)} s`);
  lines.push('cell                          samples color          depth                work              size       GPU p50 ms  span p50 ms  done p50 ms  note');
  for (const r of data.rows) {
    lines.push(`${r.id.padEnd(30)}${String(r.samples).padEnd(8)}${r.color.padEnd(14)}${r.depth.padEnd(21)}${r.work.padEnd(11)}${r.size.padEnd(11)}` +
      (r.skipped ? 'skipped: ' + r.skipped : `${f(r.main).padStart(10)}  ${f(r.span).padStart(11)}  ${f(r.done).padStart(11)}  ${r.extra}`));
  }
  const byId = Object.fromEntries(data.rows.filter(r => !r.skipped).map(r => [r.id, r]));
  const base = byId.base, ratio = (a, b) => (a && b ? a / b : null);
  lines.push('', 'base = ×4 + rgba16float + depth24plus(discard) + 80 draws with one pipeline, 1097x968.');
  if (base) {
    const slow = [], fast = [];
    for (const r of Object.values(byId)) {
      if (r === base || r.pair) continue;
      const g = ratio(r.main, base.main), d = ratio(r.done, base.done);
      const text = `${r.id} (GPU ${f(r.main)} ms = ${f(g)}x, done ${f(r.done)} ms = ${f(d)}x)`;
      // A ratio only counts when the difference is at least 1 ms, so that noise on a fast device is not reported.
      const gap = (a, b) => Math.abs((a || 0) - (b || 0)) >= 1;
      if (((g || 0) > 3 && gap(r.main, base.main)) || ((d || 0) > 3 && gap(r.done, base.done))) slow.push(text);
      if (((g && 1 / g > 3) && gap(r.main, base.main)) || ((d && 1 / d > 3) && gap(r.done, base.done))) fast.push(text);
    }
    lines.push('相对基准格变慢超过 3 倍的因素 (且绝对差至少 1 ms): ' + (slow.length ? '\n  ' + slow.join('\n  ') : '无'));
    lines.push('相对基准格变快超过 3 倍的因素 (且绝对差至少 1 ms): ' + (fast.length ? '\n  ' + fast.join('\n  ') : '无'));
  }
  lines.push('', '成对对照 (×4 / ×1 的耗时比；比值明显大于 1 的因素才与多重采样有关):');
  const pairs = {};
  for (const r of data.rows) if (!r.skipped && r.pair) (pairs[r.pair] = pairs[r.pair] || {})[r.samples] = r;
  for (const [name, p] of Object.entries(pairs)) {
    if (p[4] && p[1]) lines.push(`  ${name.padEnd(12)} GPU ${f(p[4].main)} / ${f(p[1].main)} ms = ${f(ratio(p[4].main, p[1].main))}x   done ${f(p[4].done)} / ${f(p[1].done)} ms = ${f(ratio(p[4].done, p[1].done))}x`);
  }
  lines.push(data.notes.length ? '设备错误:\n  ' + data.notes.join('\n  ') : '设备错误: 无');
  return lines.join('\n');
}

// ---- section 8: ablation of the game's own x4 path ----
function report8(a, error) {
  const f = (v, d = 1) => (v === null || v === undefined || !isFinite(v) ? '-' : (+v).toFixed(d));
  const lines = ['== 8. ×4 路径消融 (游戏内，calm，自适应画质关，high 档，×4，约 1097×968，即第 6 节的配置 B；跳过绘制由工具侧包装 draw 实现，不改 src/) =='];
  if (!a || !a.rows) return lines.concat(['not measured' + (error ? ': ' + error : '')]).join('\n');
  const p = a.plan;
  lines.push(`variants: ${p.count}，每个预热 ${p.warm} s、测 ${p.measure} s；计划总时长约 ${f(p.plannedS, 0)} s (含启动和切换约 ${f(p.overheadS, 0)} s)，实际变体部分 ${f(p.actualS, 0)} s`,
    `×4 场景通道里出现的管线 label (${a.discovered.length}): ` + a.discovered.map(([label, n]) => `${label}x${n}`).join(', '),
    'rAF 为页面帧回调间隔；GPU 为 timestamp-query 的整帧时间 p50 (样本数)；done 为 submit -> onSubmittedWorkDone 平均；skipped 为窗口内被改成空操作的绘制数，draws/frame 为实际执行的绘制');
  const baselines = a.rows.filter(r => r.id.startsWith('0 '));
  const reference = baselines.length ? baselines.reduce((s, r) => s + r.p50, 0) / baselines.length : null;
  const referenceGpu = baselines.filter(r => r.gpuN).length ? baselines.filter(r => r.gpuN).reduce((s, r) => s + r.gpu, 0) / baselines.filter(r => r.gpuN).length : null;
  lines.push(`基线 rAF p50: ${baselines.map(r => f(r.p50, 2)).join(' / ')} ms (开头 / 结尾，两者之差即漂移)；基线整帧 GPU p50: ${baselines.map(r => f(r.gpu, 2)).join(' / ')} ms`, '');
  lines.push('variant (rAF p50 升序)'.padEnd(52) + 'rAF p50   rAF mean  done mean  GPU p50 (n)    skipped  draws/frame  errors');
  for (const r of [...a.rows].sort((x, y) => x.p50 - y.p50)) {
    lines.push(`${r.id.padEnd(52)}${f(r.p50, 2).padStart(7)}  ${f(r.mean, 2).padStart(9)}  ${f(r.done, 2).padStart(9)}  ${(f(r.gpu, 2) + ' (' + r.gpuN + ')').padStart(12)}  ${String(r.skipped).padStart(8)}  ${f(r.draws, 1).padStart(11)}  ${r.errors.length ? r.errors.join(' | ') : ''}`);
  }
  const noSkip = a.rows.filter(r => !r.id.startsWith('0 ') && !r.skipped && !/occlusion|timestampWrites|resolveTarget|discard/.test(r.id));
  lines.push('', '没有跳过任何绘制的变体 (说明匹配失败或该通道本帧没有出现): ' + (noSkip.length ? noSkip.map(r => r.id).join('; ') : '无'));
  const faster = a.rows.filter(r => !r.id.startsWith('0 ') && reference && r.p50 < reference * .7);
  const fasterGpu = a.rows.filter(r => !r.id.startsWith('0 ') && referenceGpu && r.gpuN && r.gpu < referenceGpu * .7);
  lines.push('相对基线 rAF p50 下降超过 30% 的变体: ' + (faster.length ? '\n  ' + faster.map(r => `${r.id}: ${f(r.p50, 2)} ms vs 基线 ${f(reference, 2)} ms`).join('\n  ') : '无'),
    '相对基线整帧 GPU p50 下降超过 30% 的变体 (补充): ' + (fasterGpu.length ? '\n  ' + fasterGpu.map(r => `${r.id}: ${f(r.gpu, 2)} ms vs 基线 ${f(referenceGpu, 2)} ms`).join('\n  ') : '无'));
  lines.push(a.notes.length ? '页面错误:\n  ' + a.notes.join('\n  ') : '页面错误: 无');
  return lines.join('\n');
}

// ---- section 9: the reverse ablation ----
function report9(a, error) {
  const f = (v, d = 1) => (v === null || v === undefined || !isFinite(v) ? '-' : (+v).toFixed(d));
  const lines = ['== 9. ×4 场景通道反向消融 (只保留某些管线，其余绘制全部跳过；其他通道不动；配置同第 8 节) =='];
  if (!a || !a.rows) return lines.concat(['not measured' + (error ? ': ' + error : '')]).join('\n');
  const p = a.plan;
  lines.push(`schedule: ${p.count} 个测量，每个预热 ${p.warm} s、测 ${p.measure} s，另有开头和结尾各 10 s 的全部保留；计划总时长约 ${f(p.plannedS, 0)} s，实际 ${f(p.actualS, 0)} s` + (p.droppedCombos ? '；组合项和“每种第一次绘制”因超时被砍掉' : ''),
    `×4 场景通道里出现的管线 label (${a.discovered.length}): ` + a.discovered.map(([label, n]) => `${label}x${n}`).join(', '),
    '顺序固定种子打乱，每 3 个变体前后各有一对锚点 (anchor keep all / anchor skip all)。ratio = 该变体 / 它前后最近两个“全部保留”读数的均值 (<1 表示比全部保留快)；GPU 为 timestamp-query 的整帧 p50，不用分通道时间');
  const rows = a.rows, keeps = rows.map((r, i) => (r.kind === 'keep' || r.kind === 'keep-end' ? i : -1)).filter(i => i >= 0);
  const ratio = (i, key) => {
    const before = keeps.filter(k => k < i).pop(), after = keeps.find(k => k > i);
    const refs = [before, after].filter(k => k !== undefined).map(k => rows[k][key]).filter(v => isFinite(v) && v > 0);
    return refs.length && rows[i][key] > 0 ? rows[i][key] / (refs.reduce((x, y) => x + y, 0) / refs.length) : null;
  };
  const series = kind => rows.filter(r => r.kind === kind);
  lines.push('', '漂移: 开头 10 s 全部保留，每 2 s 的 rAF p50 / mean / 整帧 GPU p50 (n):');
  for (const r of series('drift-start')) lines.push(`  ${r.id.padEnd(18)} ${f(r.p50, 2)} / ${f(r.mean, 2)} ms   GPU ${f(r.gpu, 2)} (${r.gpuN})   done ${f(r.done, 2)}`);
  lines.push('结尾 10 s 全部保留:');
  for (const r of series('keep-end')) lines.push(`  ${r.id.padEnd(18)} ${f(r.p50, 2)} / ${f(r.mean, 2)} ms   GPU ${f(r.gpu, 2)} (${r.gpuN})   done ${f(r.done, 2)}`);
  lines.push('', '按执行顺序 (start 为从页面载入起的秒数):', 'start s  variant'.padEnd(58) + 'rAF p50  rAF mean  done  GPU p50 (n)   ratio rAF  ratio GPU  ratio done  skipped  draws/f  errors');
  rows.forEach((r, i) => {
    if (r.kind === 'drift-start' || r.kind === 'keep-end') return;
    const isAnchor = r.kind === 'keep' || r.kind === 'skip';
    lines.push(`${f(r.startS, 1).padStart(7)}  ${r.id.padEnd(48)}${f(r.p50, 2).padStart(7)}  ${f(r.mean, 2).padStart(8)}  ${f(r.done, 2).padStart(5)}  ${(f(r.gpu, 2) + ' (' + r.gpuN + ')').padStart(12)}   ` +
      (isAnchor ? '        -          -           -' : `${f(ratio(i, 'p50'), 2).padStart(9)}  ${f(ratio(i, 'gpu'), 2).padStart(9)}  ${f(ratio(i, 'done'), 2).padStart(10)}`) + `  ${String(r.skipped).padStart(7)}  ${f(r.draws, 1).padStart(7)}  ${r.errors.join(' | ')}`);
  });
  lines.push('', '按 rAF p50 升序 (含锚点):');
  for (const r of rows.filter(r => r.kind !== 'drift-start' && r.kind !== 'keep-end').sort((x, y) => x.p50 - y.p50)) lines.push(`  ${r.id.padEnd(48)} rAF p50 ${f(r.p50, 2)} ms  GPU ${f(r.gpu, 2)} ms  (start ${f(r.startS, 1)} s)`);
  const variantRows = rows.map((r, i) => [r, i]).filter(([r]) => r.kind === 'variant');
  const fast = variantRows.filter(([, i]) => (ratio(i, 'p50') || 9) < .7 || (ratio(i, 'gpu') || 9) < .7);
  const slow = variantRows.filter(([, i]) => (ratio(i, 'p50') || 0) > .9 && (ratio(i, 'gpu') || 0) > .9);
  lines.push('', '相对前后“全部保留”锚点，rAF 或整帧 GPU 比值低于 0.7 的变体 (只留这些管线就明显变快): ' + (fast.length ? '\n  ' + fast.map(([r, i]) => `${r.id}: rAF x${f(ratio(i, 'p50'), 2)}, GPU x${f(ratio(i, 'gpu'), 2)}`).join('\n  ') : '无'),
    '比值都在 0.9 以上的变体 (只留这些管线就和全部保留一样慢): ' + (slow.length ? '\n  ' + slow.map(([r, i]) => `${r.id}: rAF x${f(ratio(i, 'p50'), 2)}, GPU x${f(ratio(i, 'gpu'), 2)}`).join('\n  ') : '无'));
  lines.push(a.notes.length ? '页面错误:\n  ' + a.notes.join('\n  ') : '页面错误: 无');
  return lines.join('\n');
}

// ---- section 10: the game's own sky and boat fragment shaders, drawn on a device of their own ----
async function bench10(stats, data, budgetMs) {
  const started = performance.now();
  const reflect = new Function(data.reflect + '\nreturn reflect;')();
  const adapter = await navigator.gpu.requestAdapter({powerPreference: 'high-performance'});
  const timed = adapter.features.has('timestamp-query');
  const device = await adapter.requestDevice({requiredFeatures: timed ? ['timestamp-query'] : []});
  const notes = [], rows = [];
  device.addEventListener('uncapturederror', event => { if (notes.length < 8) notes.push('GPU error: ' + event.error.message.slice(0, 240)); });
  const kinds = {'texture_2d<f32>': ['float', '2d'], 'texture_2d_array<f32>': ['float', '2d-array'], 'texture_3d<f32>': ['float', '3d'],
    'texture_depth_2d': ['depth', '2d'], 'texture_depth_2d_array': ['depth', '2d-array']};
  const FRAMES = 60, WARM = 4, FULL_W = 1097, FULL_H = 968;
  const sampler = device.createSampler({magFilter: 'linear', minFilter: 'linear', addressModeU: 'repeat', addressModeV: 'repeat', addressModeW: 'repeat'});
  const comparison = device.createSampler({magFilter: 'linear', minFilter: 'linear', compare: 'less'});
  const nearest = device.createSampler({});
  const queries = timed ? device.createQuerySet({type: 'timestamp', count: 2}) : null;
  const queryBuffer = timed ? device.createBuffer({size: 16, usage: GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC}) : null;
  const queryRead = timed ? device.createBuffer({size: 16, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST}) : null;
  const median = values => (values.length ? stats(values).p50 : null);

  // A vertex stage for a fragment stage whose inputs it must supply: a grid over most of the screen with plausible varyings.
  const generatedVertex = fragment => {
    const inputs = [.../fn main\(([^\n]*)\)/.exec(fragment)[1].matchAll(/@location\((\d+)\)(?: @interpolate\((\w+)\))? (\w+): ([\w<>]+)/g)];
    const fields = inputs.map(m => `@location(${m[1]}) ${m[2] ? '@interpolate(flat) ' : ''}${m[3]}: ${m[4]},`).join('\n  ');
    const values = inputs.map(m => {
      const [, , , name, type] = m;
      const value = type === 'f32' ? '1.0' : type === 'vec2<f32>' ? 'uv' : type === 'vec3<f32>' ? (/^vN/.test(name) ? 'vec3<f32>(0., 1., 0.)' : /^vW/.test(name) ? 'vec3<f32>(uv.x * 20., 0.5, uv.y * 20. + 10.)' : 'vec3<f32>(0.5, 0.4, 0.3)') : `${type}(0.5)`;
      return `o.${name} = ${value};`;
    }).join('\n  ');
    return `struct Out { @builtin(position) p: vec4<f32>,\n  ${fields} }
@vertex fn main(@builtin(vertex_index) i: u32) -> Out {
  let q = i / 6u; let k = i % 6u;
  var corner = array<vec2<f32>, 6>(vec2<f32>(0., 0.), vec2<f32>(1., 0.), vec2<f32>(0., 1.), vec2<f32>(1., 0.), vec2<f32>(1., 1.), vec2<f32>(0., 1.));
  let uv = (vec2<f32>(f32(q % 16u), f32(q / 16u)) + corner[k]) / 16.;
  var o: Out;
  o.p = vec4<f32>((uv.x * 2. - 1.) * 0.9, (uv.y * 2. - 1.) * 0.9, 0.3 + uv.y * 0.1, 1.);
  ${values}
  return o;
}`;
  };
  const programs = [
    {name: 'sky', vert: data.sky.vert, frag: data.sky.frag, vertices: 3, depthWrite: false},
    {name: 'boat', vert: generatedVertex(data.boat.frag), frag: data.boat.frag, vertices: 16 * 16 * 6, depthWrite: true}
  ];
  const buildResources = program => {
    // Layouts and bind groups from the shaders' own declarations, as gpu.js builds them: vertex stage in group 0, fragment stage in group 1.
    const groups = [];
    program.textures = [];
    for (const [group, code, visibility] of [[0, program.vert, GPUShaderStage.VERTEX], [1, program.frag, GPUShaderStage.FRAGMENT]]) {
      const bindings = reflect(code).filter(b => b.group === group), entries = [], resources = [];
      const kindOf = {};
      for (const b of bindings) if (kinds[b.type]) kindOf[b.name.replace(/_image$/, '')] = kinds[b.type];
      for (const b of bindings) {
        if (b.members) {
          entries.push({binding: b.binding, visibility, buffer: {type: 'uniform'}});
          resources.push({binding: b.binding, resource: {buffer: device.createBuffer({size: Math.max(16, b.size), usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST})}});
        } else if (kinds[b.type]) {
          const [sampleType, viewDimension] = kinds[b.type];
          const size = viewDimension === '3d' ? [32, 32, 32] : viewDimension === '2d-array' ? [128, 128, 4] : [128, 128, 1];
          const texture = device.createTexture({size, dimension: viewDimension === '3d' ? '3d' : '2d', format: sampleType === 'depth' ? 'depth24plus' : 'rgba16float', usage: GPUTextureUsage.TEXTURE_BINDING});
          program.textures.push(texture);
          entries.push({binding: b.binding, visibility, texture: {sampleType, viewDimension}});
          resources.push({binding: b.binding, resource: texture.createView({dimension: viewDimension})});
        } else {
          const kind = kindOf[b.name.replace(/_sampler$/, '')];
          const type = b.type === 'sampler_comparison' ? 'comparison' : kind && kind[0] === 'depth' ? 'non-filtering' : 'filtering';
          entries.push({binding: b.binding, visibility, sampler: {type}});
          resources.push({binding: b.binding, resource: type === 'comparison' ? comparison : type === 'non-filtering' ? nearest : sampler});
        }
      }
      const layout = device.createBindGroupLayout({entries});
      groups.push({layout, group: device.createBindGroup({layout, entries: resources})});
    }
    program.layout = device.createPipelineLayout({bindGroupLayouts: groups.map(g => g.layout)});
    program.groups = groups.map(g => g.group);
  };
  const variantsOf = fragment => [
    ['no discard', fragment.replace(/\bdiscard;/g, '')],
    ['constant colour (upper bound)', fragment.replace(/(fn main\([^\n]*\{)/, '$1\n    if (true) { return vec4<f32>(0.5, 0.4, 0.3, 1.); }')]
  ];

  async function runCell(program, fragment, samples, format, [w, h]) {
    device.pushErrorScope('validation');
    const module = device.createShaderModule({code: fragment});
    const info = await module.getCompilationInfo();
    const errors = info.messages.filter(m => m.type === 'error');
    if (errors.length) { await device.popErrorScope(); throw Error('shader module rejected: ' + errors[0].message.slice(0, 120)); }
    const pipeline = await device.createRenderPipelineAsync({layout: program.layout, vertex: {module: device.createShaderModule({code: program.vert}), entryPoint: 'main'},
      fragment: {module, entryPoint: 'main', targets: [{format}]}, primitive: {topology: 'triangle-list', frontFace: 'cw'},
      depthStencil: {format: 'depth24plus', depthWriteEnabled: program.depthWrite, depthCompare: 'less-equal'}, multisample: {count: samples}});
    const scope = await device.popErrorScope();
    if (scope) throw Error('validation: ' + scope.message.slice(0, 160));
    const single = device.createTexture({size: [w, h], format, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING});
    const multi = samples > 1 ? device.createTexture({size: [w, h], format, sampleCount: samples, usage: GPUTextureUsage.RENDER_ATTACHMENT}) : null;
    const depth = device.createTexture({size: [w, h], format: 'depth24plus', sampleCount: samples, usage: GPUTextureUsage.RENDER_ATTACHMENT});
    const colorView = (multi || single).createView(), resolveView = multi ? single.createView() : undefined, depthView = depth.createView();
    const gpu = [], done = [];
    for (let frame = 0; frame < WARM + FRAMES; frame++) {
      const encoder = device.createCommandEncoder();
      const pass = encoder.beginRenderPass({colorAttachments: [{view: colorView, resolveTarget: resolveView, loadOp: 'clear', clearValue: [0, 0, 0, 1], storeOp: multi ? 'discard' : 'store'}],
        depthStencilAttachment: {view: depthView, depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'discard'},
        timestampWrites: timed ? {querySet: queries, beginningOfPassWriteIndex: 0, endOfPassWriteIndex: 1} : undefined});
      pass.setPipeline(pipeline);
      program.groups.forEach((group, index) => pass.setBindGroup(index, group));
      pass.draw(program.vertices);
      pass.end();
      if (timed) { encoder.resolveQuerySet(queries, 0, 2, queryBuffer, 0); encoder.copyBufferToBuffer(queryBuffer, 0, queryRead, 0, 16); }
      const commands = encoder.finish();
      const s = performance.now();
      device.queue.submit([commands]);
      await device.queue.onSubmittedWorkDone();
      const latency = performance.now() - s;
      let ms = null;
      if (timed) {
        await queryRead.mapAsync(GPUMapMode.READ);
        const t = new BigUint64Array(queryRead.getMappedRange().slice(0));
        queryRead.unmap();
        ms = Number(t[1] - t[0]) / 1e6;
      }
      if (frame < WARM) continue;
      done.push(latency);
      if (ms !== null && ms > 0 && ms < 5000) gpu.push(ms);
    }
    single.destroy(); multi && multi.destroy(); depth.destroy();
    return {gpu: median(gpu), done: median(done)};
  }

  for (const program of programs) {
    buildResources(program);
    const cells = [['x1 rgba16float', program.frag, 1, 'rgba16float', [FULL_W, FULL_H]], ['x4 rgba16float', program.frag, 4, 'rgba16float', [FULL_W, FULL_H]],
      ['x4 rgba8unorm', program.frag, 4, 'rgba8unorm', [FULL_W, FULL_H]], ['x4 rgba16float half size', program.frag, 4, 'rgba16float', [FULL_W >> 1, FULL_H >> 1]],
      ...variantsOf(program.frag).map(([name, code]) => ['x4 ' + name, code, 4, 'rgba16float', [FULL_W, FULL_H]])];
    for (const [id, fragment, samples, format, size] of cells) {
      const row = {program: program.name, id, samples, format, size: size.join('x')};
      if (performance.now() - started > budgetMs) row.skipped = 'time budget used up';
      else { try { Object.assign(row, await runCell(program, fragment, samples, format, size)); } catch (error) { row.skipped = String(error && error.message || error).slice(0, 200); } }
      rows.push(row);
    }
  }
  device.destroy();
  return {rows, notes, timed, elapsed: performance.now() - started};
}

function report10(data, error) {
  const f = (v, d = 2) => (v === null || v === undefined || !isFinite(v) ? '-' : (+v).toFixed(d));
  const lines = ['== 10. 游戏着色器独立复现 (sky 与 boat 的发货片元着色器，自建设备，1097×968，每格 60 帧) ==',
    '占位值: uniform 缓冲全零，纹理按声明的类型建小尺寸全零占位 (2d 与 2d-array 128²，3D 32³，深度用 depth24plus)，采样器按声明建 (比较采样器带 compare)；没有抓取真实 uniform 和纹理。',
    'sky 用发货的顶点着色器 (全屏三角形)；boat 的顶点着色器由工具按片元输入自动生成 (铺满大半屏的 16×16 格子，varying 取占位值)，不是发货的顶点着色器。',
    '没做的敲除变体: 逐个纹理变量、全部纹理、显式导数、循环上限。已做: 去掉 discard，片元入口直接返回常量色。'];
  if (!data) return lines.concat(['benchmark failed: ' + error]).join('\n');
  lines.push(`timestamp-query: ${data.timed ? 'yes' : 'no'}   elapsed ${f(data.elapsed / 1000, 1)} s`, '', 'program  cell                                     size       GPU p50 ms  done p50 ms  note');
  for (const r of data.rows) lines.push(`${r.program.padEnd(8)} ${r.id.padEnd(40)} ${r.size.padEnd(10)} ` + (r.skipped ? 'skipped: ' + r.skipped : `${f(r.gpu).padStart(10)}  ${f(r.done).padStart(11)}`));
  lines.push('');
  for (const name of ['sky', 'boat']) {
    const find = id => data.rows.find(r => r.program === name && r.id === id && !r.skipped);
    const x1 = find('x1 rgba16float'), x4 = find('x4 rgba16float');
    if (x1 && x4) lines.push(`${name}: x4 / x1  GPU ${f(x4.gpu)} / ${f(x1.gpu)} ms = ${f(x4.gpu / x1.gpu)}x   done ${f(x4.done)} / ${f(x1.done)} ms = ${f(x4.done / x1.done)}x`);
    const half = find('x4 rgba16float half size');
    if (x4 && half) lines.push(`${name}: x4 half size / full size  GPU ${f(half.gpu / x4.gpu)}x   done ${f(half.done / x4.done)}x`);
    const fast = data.rows.filter(r => r.program === name && !r.skipped && /^x4 (no discard|constant)/.test(r.id) && x4 && (r.gpu < x4.gpu / 2 || r.done < x4.done / 2));
    lines.push(`${name}: 让 x4 耗时下降超过一半的变体: ` + (fast.length ? fast.map(r => r.id).join('; ') : '无'));
  }
  lines.push(data.notes.length ? '设备错误:\n  ' + data.notes.join('\n  ') : '设备错误: 无');
  return lines.join('\n');
}

function report(data, benchData, benchError, extra) {
  const lines = [];
  const print = (...text) => lines.push(...text);
  const f = (v, d = 1) => (v === undefined || v === null || !isFinite(v) ? 'n/a' : (+v).toFixed(d));
  const ms = (v, d = 1) => f(v, d) + ' ms';
  const sum = s => (s && s.n ? `n=${s.n} mean ${ms(s.mean)} p50 ${ms(s.p50)} p95 ${ms(s.p95)} p99 ${ms(s.p99)} max ${ms(s.max)}` : 'no samples');
  const calm = data.calm || {}, storm = data.storm || {};
  const first = calm.env ? calm : storm;
  print('LoneSail perf check', 'report page: ' + location.protocol, '');

  print('== 1. 环境 ==');
  const e = first.env;
  if (e) {
    print('user agent: ' + e.userAgent, `devicePixelRatio: ${e.devicePixelRatio}`, `window (inner): ${e.inner}   screen: ${e.screen}`,
      `canvas backing store: ${e.canvasBacking}   canvas CSS size: ${e.canvasCss}`, `render targets (scene): ${e.renderTargets}`,
      `quality tier: ${e.tier}   multisampled: ${e.multisample}   adaptive level: ${e.level} (${e.automatic ? 'automatic' : 'fixed'})   RT.quality: ${e.quality}`,
      'adapter.info: ' + JSON.stringify(e.adapterInfo), 'device limits: ' + JSON.stringify(e.limits), 'device features: ' + e.features.join(', '));
  } else print('environment not captured (no stage reached the measuring window)');

  print('', '== 2. 启动 (毫秒从注入脚本开始计；一个阶段 = 一次页面载入，calm 是这次会话里的第一次载入，storm 是第二次) ==');
  for (const stage of [calm, storm]) {
    if (!stage.stage) continue;
    print('', `-- stage ${stage.stage} (注入脚本在导航开始后 ${ms(stage.loaderMs, 0)} 启动) --`);
    print('timeline:'); for (const [t, name] of stage.marks) print(`  ${f(t, 0).padStart(7)} ms  ${name}`);
    const s = stage.sync || {shaderModules: {n: 0, sum: 0, max: 0}, pipelines: []};
    print(`createShaderModule (synchronous): ${s.shaderModules.n} calls, total ${ms(s.shaderModules.sum)}, slowest ${ms(s.shaderModules.max)}`);
    print(`createRenderPipeline (synchronous) before the first frame: ${s.pipelines.length} calls, total ${ms(s.pipelines.reduce((a, p) => a + p[1], 0))}`);
    for (const p of s.pipelines.slice(0, 12)) print(`  ${p[2]} ms  ${p[0]}  ${ms(p[1])}`);
    const a = stage.async;
    if (a && a.resolves.length) {
      const sorted = [...a.resolves].sort((x, y) => x - y), startFirst = Math.min(...a.starts), last = sorted[sorted.length - 1];
      print(`createRenderPipelineAsync: ${a.n} started (first at ${startFirst} ms, last at ${Math.max(...a.starts)} ms), ${a.resolves.length} resolved, ${a.failed} rejected`,
        `  resolve time: earliest ${sorted[0]} ms, median ${sorted[sorted.length >> 1]} ms, latest ${last} ms (spread ${last - sorted[0]} ms)`);
      const buckets = {};
      for (const t of sorted) { const k = Math.floor((t - sorted[0]) / 100) * 100; buckets[k] = (buckets[k] || 0) + 1; }
      print('  resolves per 100 ms after the earliest: ' + Object.entries(buckets).map(([k, n]) => `+${k}:${n}`).join(' '));
      print(`  resolved within 20 ms of the latest: ${sorted.filter(t => last - t <= 20).length} of ${sorted.length}`);
    } else print('createRenderPipelineAsync: none resolved' + (a ? ` (${a.n} started)` : ''));
    print(`main-thread stall before the first frame: timer gap max ${ms(stage.stalls && stage.stalls.bootTimerMax, 0)}, rAF gap max ${ms(stage.stalls && stage.stalls.bootRafMax, 0)}`,
      `  whole stage: timer gap max ${ms(stage.stalls && stage.stalls.allTimerMax, 0)}, rAF gap max ${ms(stage.stalls && stage.stalls.allRafMax, 0)}`,
      '  longest stalls (at ms, source, length): ' + (stage.blocks.length ? stage.blocks.map(b => `${b[0]}/${b[1]}/${b[2]} ms`).join('  ') : 'none over 60 ms'));
    const renderer = stage.bootCalls.filter(c => c[1] === 'renderer'), files = stage.bootCalls.filter(c => c[1] !== 'renderer');
    print(`bootWork('renderer', ...) calls: ${renderer.length}` + (renderer.length ? `, first at ${renderer[0][0]} ms (${renderer[0][2]}/${renderer[0][3]}), last at ${renderer[renderer.length - 1][0]} ms (${renderer[renderer.length - 1][2]}/${renderer[renderer.length - 1][3]})` : ''),
      `  other phases (files ...): ${files.length} calls` + (files.length ? `, ${files[0][0]} .. ${files[files.length - 1][0]} ms, last ${files[files.length - 1][1]} ${files[files.length - 1][2]}/${files[files.length - 1][3]}` : ''));
    for (let i = 0; i < renderer.length; i += 8) print('  ' + renderer.slice(i, i + 8).map(c => `${c[0]}ms:${c[2]}/${c[3]}`).join('  '));
    print('what the boot bar showed (ms, value/max | percentage | label | data-boot):');
    for (const [t, text] of stage.progress) print(`  ${String(t).padStart(6)}  ${text}`);
    print('page errors: ' + (stage.errors.length ? '\n  ' + stage.errors.join('\n  ') : 'none'));
  }

  print('', '== 3. 场景 (真实帧循环，预热 3 秒后测 10 秒) ==',
    'rAF interval 以 rAF 时间戳之差计；latency 从帧回调结束起算到 GPU 完成该帧提交。同一阶段内只在有 submit 的帧上取一次。');
  const scene = (title, w) => {
    print('', `-- ${title} --`);
    if (!w) { print('not measured (the stage did not reach a first frame)'); return; }
    const intervalMean = w.interval.mean;
    print(`measured ${f(w.ms / 1000, 1)} s, ${w.frames} frames, ${f(1000 / intervalMean, 1)} fps average`,
      'render targets/tier at start: ' + w.state, 'render targets/tier at end:   ' + w.endState,
      'quality or size changes during the window: ' + (w.tierChanges.length ? w.tierChanges.map(c => `at ${c[0]} ms: ${c[1]} -> ${c[2]}`).join('; ') : 'none'),
      'rAF interval: ' + sum(w.interval), `frames over 33 ms: ${w.over33}   frames over 100 ms: ${w.over100}`,
      'frame callback CPU time: ' + sum(w.cpu),
      'submit -> onSubmittedWorkDone latency: ' + sum(w.gpu));
    const per = w.per;
    print('per frame (mean / max):');
    for (const [key, label] of [['pass', 'render passes'], ['draw', 'draw calls'], ['setPipeline', 'setPipeline'], ['setBindGroup', 'setBindGroup'], ['setVertexBuffer', 'setVertexBuffer'],
      ['createBindGroup', 'createBindGroup'], ['createTexture', 'createTexture'], ['createBuffer', 'createBuffer'], ['writeBuffer', 'writeBuffer'], ['writeTexture', 'writeTexture'], ['submit', 'queue.submit'], ['getCurrentTexture', 'getCurrentTexture']]) {
      print(`  ${label.padEnd(18)} ${f(per[key].mean, 2).padStart(8)} / ${f(per[key].max, 0)}`);
    }
    print(`synchronous createRenderPipeline during the window: ${w.sync.length}` + (w.sync.length ? ' (label, ms, at ms)' : ''));
    for (const p of w.sync.slice(0, 40)) print(`  ${p[0]}  ${ms(p[1])}  at ${p[2]} ms`);
    print(`createRenderPipelineAsync started during the window: ${w.asyncPipelinesDuring}`);
  };
  scene('calm', calm.windows && calm.windows.calm);
  scene('storm', storm.windows && storm.windows.storm);

  print('', '== 4. 分辨率对照 (storm，渲染密度降到 0.5 倍：每边一半，像素数四分之一；用游戏的 RenderResolution.density 入口) ==');
  const half = storm.windows && storm.windows.stormHalf, full = storm.windows && storm.windows.storm;
  if (half && full) {
    print(`density ${storm.halfDensity[0]} -> ${storm.halfDensity[1]}; before: ${storm.halfDensity[2]}; after: ${storm.halfDensity[3]}`);
    scene('storm at half resolution', half);
    print('', `rAF interval mean: ${ms(full.interval.mean)} at full resolution, ${ms(half.interval.mean)} at half (ratio ${f(half.interval.mean / full.interval.mean, 2)})`,
      `rAF interval p95: ${ms(full.interval.p95)} -> ${ms(half.interval.p95)}`, `onSubmittedWorkDone latency mean: ${ms(full.gpu.mean)} -> ${ms(half.gpu.mean)}`,
      `callback CPU mean: ${ms(full.cpu.mean)} -> ${ms(half.cpu.mean)}`);
  } else print('not measured');

  print('', '== 5. 每次 API 调用的开销 (空闲 GPU，页面里的微基准；wrapped = 被测量脚本包了一层的同一调用) ==');
  if (benchData) {
    const row = (name, unit = 'µs') => print(`  ${name.padEnd(16)} raw ${f(benchData.raw[name], 2)} ${unit}   wrapped ${f(benchData.wrapped[name], 2)} ${unit}`);
    for (const name of ['writeBuffer', 'createBindGroup', 'createBuffer', 'createTexture', 'setPipeline', 'setBindGroup', 'draw', 'drawUnit']) row(name);
    print(`  finish() per recorded command: raw ${f(benchData.raw.finishPerUnit, 2)} µs   wrapped ${f(benchData.wrapped.finishPerUnit, 2)} µs`,
      `  submit + onSubmittedWorkDone for 20000 draw units (empty 64x64 target): raw ${ms(benchData.raw.submitAndDoneMs)}   wrapped ${ms(benchData.wrapped.submitAndDoneMs)}`,
      '  idle queue round trip (empty submit -> onSubmittedWorkDone): ' + sum(benchData.idleDone));
  } else print('benchmark failed: ' + benchError);
  print('', '== 6. 多重采样对照 (calm，自适应画质关，每个配置预热 3 秒后测 8 秒；E、F 在夜间 23:00，使最终合成通道不读深度) ==');
  const msaa = data.msaa;
  if (msaa && msaa.configs && msaa.configs.length) {
    print('档位固定为 high，只用 RT.skipMSAA 开关多重采样，内部像素数由 RenderResolution.density 设定；下面的尺寸、是否多重采样、各通道都是从游戏状态读回。',
      '同一配置的所有样本都落在该配置自己的窗口内，各窗口按时间先后互不重叠；通道时间来自 timestamp-query，约每 200 ms 一次采样。');
    for (const c of msaa.configs) {
      const r = c.readback, passes = Object.entries(c.passGpu).sort((x, y) => y[1].p50 - x[1].p50);
      const depthPass = Object.keys(c.passDesc).filter(l => /depth resolve/i.test(l));
      const scene = c.passDesc.scene;
      print('', `-- 配置 ${c.name}: 要求 ${c.requestedMultisample ? '×4' : '无'}多重采样 ${c.requestedPixels} 像素${c.night ? '，夜间' : ''} --`,
        `读回: 内部分辨率 ${r.w}x${r.h} (${r.w * r.h} 像素)，多重采样 ${r.multisampled ? '是 (×4)' : '否'}，档位 ${r.tier}，钟点 ${f(r.hour, 1)}；窗口结束时 ${c.readbackEnd.w}x${c.readbackEnd.h} 多重采样 ${c.readbackEnd.multisampled ? '是' : '否'}`,
        `窗口 ${c.startAt} .. ${c.endAt} ms，${c.frames} 帧；画质变化: ${c.tierChanges.length ? c.tierChanges.map(t => t.join(' ')).join('; ') : '无'}`,
        'rAF interval: ' + `mean ${ms(c.interval.mean)} p50 ${ms(c.interval.p50)} p95 ${ms(c.interval.p95)}`,
        'submit -> onSubmittedWorkDone: ' + `mean ${ms(c.gpu.mean)} p95 ${ms(c.gpu.p95)}`,
        'timestamp-query 整帧 GPU: ' + (c.frameGpu.n ? `n=${c.frameGpu.n} p50 ${ms(c.frameGpu.p50)} p95 ${ms(c.frameGpu.p95)}` : '没有样本 (timestamp-query 不可用或读回失败)'),
        `每帧 render pass: ${f(c.per.pass.mean, 1)}`,
        `depth resolve 通道: ${depthPass.length ? '出现 (' + depthPass.map(l => l + ' ×' + c.passDesc[l].n).join(', ') + ')' : '没有出现'}`,
        `scene 通道的附件: ` + (scene ? Object.entries(scene.texts).map(([t, n]) => `${t} ×${n}`).join('; ') : '没有 scene 通道'));
      print('各通道 GPU 时间 (同一标签每帧的合计，p50 / p95 / 样本数 / 每帧此标签通道数)：');
      for (const [label, st] of passes) print(`  ${label.padEnd(24)} ${ms(st.p50, 2).padStart(10)} / ${ms(st.p95, 2).padStart(10)}  n=${st.n}  x${f(st.perFrame, 1)}`);
      print('各通道附件操作 (loadOp/storeOp，+resolve 为带 resolveTarget；次数为窗口内总数)：');
      for (const [label, d] of Object.entries(c.passDesc).sort()) print(`  ${label.padEnd(24)} ${Object.entries(d.texts).map(([t, n]) => `${t} x${n}`).join('; ')}`);
    }
    print('', '配置对照 (整帧 GPU p50 / rAF p50 / submit->done 平均):');
    for (const c of msaa.configs) print(`  ${c.name}  ${c.readback.w}x${c.readback.h} ${c.readback.multisampled ? '×4' : '无'}${c.night ? ' 夜' : ''}  ${ms(c.frameGpu.p50, 2)} / ${ms(c.interval.p50)} / ${ms(c.gpu.mean)}`);
    print(msaa.errors.length ? '页面错误:\n  ' + msaa.errors.join('\n  ') : '页面错误: 无');
  } else print('not measured' + (msaa && msaa.errors.length ? ': ' + msaa.errors.join(' | ') : ''));
  if (extra) print('', extra);
  print('', 'done');
  return lines.join('\n');
}

// ---- the page everyone opens: redirects to the first stage, plays the game for a stage, or shows the report ----
function loader(gameHtml, sources, settings) {
  const started = performance.now();
  const query = new URLSearchParams(location.search), stage = query.get('perf');
  const base = location.href.split('?')[0];
  const onlyParam = query.get('only');
  const urlFor = (name, prior, only) => base + '?' + (settings.scenes[name] ? 'practice&' + settings.scenes[name] + '&seed=9848&' : '') + (only ? 'only=' + only + '&' : '') + 'perf=' + name + '&perfdata=' + (prior || '');
  const only = onlyParam === '7' || onlyParam === '10';
  if (!stage && (onlyParam === '8' || onlyParam === '9')) { location.replace(urlFor('ablate', '', onlyParam)); return; }
  if (!stage && !only) { location.replace(urlFor('calm', '')); return; }
  const raw = query.get('perfdata');
  const prior = raw ? JSON.parse(decodeURIComponent(escape(atob(raw)))) : {};
  if (stage === 'report' || only) {
    const out = document.getElementById('out');
    document.getElementById('copy').onclick = () => {
      const range = document.createRange(); range.selectNodeContents(out);
      const selection = getSelection(); selection.removeAllRanges(); selection.addRange(range);
      (navigator.clipboard ? navigator.clipboard.writeText(out.textContent) : Promise.reject()).catch(() => document.execCommand('copy'));
    };
    out.textContent = '正在测量…';
    const tools = {stats: new Function('return ' + sources.stats)(), wrapCount: new Function('return ' + sources.wrapCount)()};
    const fn = name => new Function('wrapCount', 'stats', 'return (' + sources[name] + ')')(tools.wrapCount, tools.stats);
    (async () => {
      let text;
      try {
        if (onlyParam === '10') {
          let data10 = null, error10 = '';
          try { data10 = await fn('bench10')(tools.stats, settings.shaders10, 80000); } catch (error) { error10 = String(error && error.stack || error); }
          text = 'LoneSail perf check (only section 10)\n' + navigator.userAgent + '\n\n' + fn('report10')(data10, error10) + '\n\ndone';
        } else if (onlyParam === '9') {
          text = 'LoneSail perf check (only section 9)\n' + navigator.userAgent + '\n\n' + fn('report9')(prior.ablate && prior.ablate.reverse, prior.ablate ? prior.ablate.errors.join(' | ') : 'the ablation stage did not return') + '\n\ndone';
        } else if (onlyParam === '8') {
          text = 'LoneSail perf check (only section 8)\n' + navigator.userAgent + '\n\n' + fn('report8')(prior.ablate && prior.ablate.ablation, prior.ablate ? prior.ablate.errors.join(' | ') : 'the ablation stage did not return') + '\n\ndone';
        } else {
        let data7 = null, error7 = '';
        try { data7 = await fn('bench7')(tools.stats, settings.benchBudgetMs); } catch (error) { error7 = String(error && error.stack || error); }
        const section7 = fn('report7')(data7, error7);
        if (only) text = 'LoneSail perf check (only section 7)\n' + navigator.userAgent + '\n\n' + section7 + '\n\ndone';
        else {
          out.textContent = '正在测量单次 API 调用的开销…';
          let benchData = null, benchError = '';
          try { benchData = await fn('bench')(); } catch (error) { benchError = String(error && error.stack || error); }
          text = fn('report')(prior, benchData, benchError, section7);
        }
        }
      } catch (error) { text = 'report error: ' + (error && error.stack || error); }
      out.textContent = text;
      document.body.dataset.done = '';
    })();
    return;
  }
  const config = {stage, prior, loaderMs: started, warmMs: settings.warmMs, measureMs: settings.measureMs, bootLimit: settings.bootLimit, configs: settings.configs, configWarmMs: settings.configWarmMs, configMeasureMs: settings.configMeasureMs, reverse: onlyParam === '9', reverseWarmMs: settings.reverseWarmMs, reverseMeasureMs: settings.reverseMeasureMs,
    nextBase: stage === 'ablate' ? urlFor('report', '', onlyParam) : urlFor(settings.next[stage], '')};
  const script = '<script>\n' + sources.shared + '\n(' + sources.probe + ')(' + JSON.stringify(config) + ');\n<\/script>';
  document.open();
  document.write(gameHtml.replace('<meta charset="utf-8">', tag => tag + '\n' + script));
  document.close();
}

// The shipped sky and boat modules (minified as the game ships them) and gpu.js's own WGSL reflection, for section 10.
function shaderData() {
  const {modules, programs} = shippedPrograms(path.join(root, 'src/shaders/wgsl'), ['sky', 'boat']);
  const program = id => programs.find(p => p.id === id);
  const gpuSource = fs.readFileSync(path.join(root, 'src/render/gpu.js'), 'utf8');
  const from = gpuSource.indexOf('/* ---------------- WGSL reflection'), to = gpuSource.indexOf('/* ---------------- commands');
  if (from < 0 || to < from) throw Error('gpu.js no longer has the reflection section the performance page reuses');
  return {sky: {vert: modules[program('sky').vert], frag: modules[program('sky').frag]}, boat: {frag: modules[program('boat').frag]}, reflect: gpuSource.slice(from, to)};
}

function render() {
  const game = fs.readFileSync(qaGamePath(), 'utf8');
  if (!game.includes('<meta charset="utf-8">')) throw Error('The game page has no meta charset to inject after');
  const sources = {shared: wrapCount.toString() + '\n' + stats.toString(), probe: probe.toString(), bench: bench.toString(), report: report.toString(), bench7: bench7.toString(), report7: report7.toString(), bench10: bench10.toString(), report10: report10.toString(), report8: report8.toString(), report9: report9.toString(),
    wrapCount: '(' + wrapCount.toString() + ')', stats: '(' + stats.toString() + ')'};
  const settings = {shaders10: shaderData(), scenes: SCENES, next: NEXT, warmMs: WARM_MS, measureMs: MEASURE_MS, bootLimit: BOOT_LIMIT_MS, configs: CONFIGS, configWarmMs: CONFIG_WARM_MS, configMeasureMs: CONFIG_MEASURE_MS, benchBudgetMs: 55000, reverseWarmMs: 1500, reverseMeasureMs: 3000};
  const embed = value => JSON.stringify(value).replace(/</g, '\\u003c').replace(/[\u2028\u2029]/g, c => '\\u' + c.charCodeAt(0).toString(16));
  return `<!doctype html>
<meta charset="utf-8">
<title>孤帆 性能自检</title>
<style>html,body{margin:0;height:100%}body{font:13px/1.45 Menlo,monospace;padding:12px;box-sizing:border-box;display:flex;flex-direction:column}
pre{flex:1;margin:8px 0 0;overflow:auto;white-space:pre-wrap;word-break:break-all;user-select:all;border:1px solid #888;padding:8px}button{font:inherit;padding:4px 14px}</style>
<p style="margin:0">孤帆 WebGPU 性能自检。会自动依次载入两个场景（共约一分钟），请保持本标签页在前台。出现下面的文字且末行为 done 后，点“复制”或全选文字发回。</p>
<div><button id="copy" type="button">复制</button></div>
<pre id="out">正在载入…
</pre>
<script>
(${loader.toString()})(${embed(game)}, ${embed(sources)}, ${embed(settings)});
</script>
`;
}

async function main() {
  fs.mkdirSync(path.dirname(outFile), {recursive: true});
  fs.writeFileSync(outFile, render());
  console.log(`${outFile}: ${(fs.statSync(outFile).size / 1048576).toFixed(1)} MB`);
  if (!process.argv.includes('--run')) return;
  const browser = await launchBrowser({args: webgpuArgs()});
  try {
    const page = await (await browser.newContext({viewport: {width: 1280, height: 720}, deviceScaleFactor: 1})).newPage();
    await page.goto(pathToFileURL(outFile).href, {timeout: 120000});
    await page.waitForSelector('body[data-done]', {state: 'attached', timeout: 600000});
    const text = await page.locator('#out').innerText();
    console.log(text);
    const problems = [];
    for (const heading of ['== 1.', '== 2.', '== 3.', '== 4.', '== 5.', '== 6.', '== 7.']) if (!text.includes(heading)) problems.push('missing section ' + heading);
    if (/NaN|Infinity|undefined|n\/a|not measured|no samples|report error|benchmark failed/.test(text)) problems.push('non-finite or missing numbers in the report');
    if (problems.length) { console.error(problems.join('\n')); process.exitCode = 1; }
  } finally { await browser.close(); }
}

if (require.main === module) main().catch(error => { console.error(error); process.exitCode = 1; });
