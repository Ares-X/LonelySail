'use strict';

// Draws one frozen frame twice — the WebGL2 baseline with only the ported programs drawing, and
// this branch under WebGPU — and compares the canvas and the intermediate targets value by value.
// Then times the same frame on both, alternating batches between the two pages.
//   node tools/webgpu/compare.cjs [--scenes=calm,storm] [--sizes=1280x720,2560x1440] [--quality=high]
//     [--settle=90] [--pairs=16] [--frames=20] [--no-timing] [--dump] [--baseline-mips] [--webgpu-eval=JS] [--force=JS] [--eval=JS]
// Results: docs/webgpu/comparison.json; difference images: output/webgpu/compare/.
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), zlib = require('node:zlib');
const {launchBrowser} = require('../browser.cjs');
const scenes = require('../performance-scenes.cjs');
const {acquireGpuLock} = require('../gpu-lock.cjs');
const {BASELINE, baselineGame} = require('./baseline.cjs');
const {qaGamePath} = require('../qa-build.cjs');
const {finishCoastWork, webgpuArgs} = require('./run.cjs');

const root = path.resolve(__dirname, '../..');
const option = (name, fallback) => { const arg = process.argv.find(arg => arg.startsWith('--' + name + '=')); return arg ? arg.slice(name.length + 3) : fallback; };
// PR entries that draw on the baseline side. Everything else, Three's programs included, is skipped,
// which leaves each target exactly as it was cleared — what the WebGPU side has for the passes not yet ported.
const PORTED = ['ocean', 'oceanResolve', 'sky', 'reflection', 'bright', 'down', 'up', 'comp', 'shadow', 'boat', 'isl', 'islDepth', 'islResolve', 'rigging', 'pts', 'shower', 'rain', 'bowSheets', 'overBow', 'glow', 'lightning', 'retina', 'mist', 'mistUp', 'pineShadow', 'campFlame', 'campFire', 'breakerLips', 'breakerSpray', 'spindrift', 'sleeper',
  'driftIce', 'tackle', 'flyingFish', 'flyingRings', 'plankton', 'whaleBreath', 'undersea', 'deepOne',
  'jellies', 'nightSwimmers', 'reefSkin', 'reefWake'];
// The programs three's renderer built: the camp's props, the berth's cargo and the sea turtle.
PORTED.push('three');

/* ---------------- in the page ---------------- */
function installBaseline(ported) {
  // These programs are made on first use, inside their pass, not in the PR table.
  const lazy = {campFlame:() => sailQA.CampFirePass.volume, campFire:() => sailQA.CampFirePass.composite,
    breakerLips:() => sailQA.breakerLips.program, breakerSpray:() => sailQA.breakerLips.spray,
    // Made inside their modules, which the baseline's diagnostic bindings do not all expose: found by the name they were linked under.
    driftIce:() => ({p:window.__programs.get('drifting sea ice')}), tackle:() => ({p:window.__programs.get('fishing tackle')}),
    flyingFish:() => ({p:window.__programs.get('flying fish')}), flyingRings:() => ({p:window.__programs.get('flying fish surface rings')}),
    jellies:() => ({p:window.__programs.get('lantern jellyfish')}), nightSwimmers:() => ({p:window.__programs.get('night swimmers')}),
    reefSkin:() => ({p:window.__programs.get('reef swimmers')}), reefWake:() => ({p:window.__programs.get('reef swimmer wakes')})};
  const gl = sailQA.gl, keep = new Set(ported.filter(name => name !== 'three' && !(name in lazy)).map(name => sailQA.PR[name].p));
  // 'three': every program three's renderer built.
  const harbour = ported.includes('three') ? sailQA.harbourRenderer : null;
  const threePrograms = () => new Set(harbour.renderer.info.programs.map(program => program.program));
  const keeping = p => keep.has(p) || harbour && threePrograms().has(p) || ported.some(name => name in lazy && p === lazy[name]()?.p);
  let current = null;
  const useProgram = gl.useProgram;
  gl.useProgram = function(p) { current = p; return useProgram.call(this, p); };
  const guard = (owner, method) => {
    const draw = owner[method];
    owner[method] = function(...args) { if (keeping(current)) return draw.apply(this, args); };
  };
  for (const method of ['drawArrays', 'drawElements', 'drawRangeElements', 'drawArraysInstanced', 'drawElementsInstanced']) guard(gl, method);
  const multi = gl.getExtension('WEBGL_multi_draw');
  if (multi) for (const method of ['multiDrawElementsWEBGL', 'multiDrawArraysWEBGL']) guard(multi, method);
  const channel = new MessageChannel();
  const nextTask = () => new Promise(resolve => { channel.port1.onmessage = resolve; channel.port2.postMessage(0); });
  window.__sync = async () => {
    const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    let status;
    while ((status = gl.clientWaitSync(fence, 0, 0)) === gl.TIMEOUT_EXPIRED) await nextTask();
    gl.deleteSync(fence);
    if (status === gl.WAIT_FAILED) throw Error('GPU fence wait failed');
  };
}
function installMigration() {
  window.__faults = [];
  sailQA.device.onuncapturederror = event => window.__faults.push(event.error.message.slice(0, 800));
  window.__sync = () => sailQA.device.queue.onSubmittedWorkDone();
}
// The same simulation steps and draws on both sides. Each frame is waited for: the answers to the game's own
// asynchronous queries (the gaze's occlusion test, WebGL's query result, WebGPU's buffer map) only arrive
// when the page yields, and a loop that never yields leaves each side with the answers of its last pause.
async function settle(frames) {
  let submitted=0;
  for (let i = 0; i < frames; i++) {
    sailQA.step(1 / 30);
    if (sailQA.render()===true) submitted++;
    await window.__sync();
  }
  return submitted;
}
function installTimer() {
  let tick = 0;
  const base = sailQA.S.t;
  // One held simulation step; presentation time advances at 60 Hz so the cached sky probe refreshes at its own rate.
  const draw = count => { for (let i = 0; i < count; i++) { sailQA.S.t = base + (++tick) / 60; sailQA.render(); } };
  window.__draw = draw;
  window.__time = async frames => {
    draw(1); await window.__sync();
    const start = performance.now();
    draw(frames);
    await window.__sync();
    return (performance.now() - start) / frames;
  };
}
// Pure GPU time per frame, in milliseconds, of a batch of held frames; null when the batch cannot be trusted.
// Baseline: TIME_ELAPSED around each frame, read once the batch is done; a disjoint event discards it.
function installBaselineGpuTimer() {
  const gl = sailQA.gl, ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  window.__gpuTimerAvailable = !!ext;
  const channel = new MessageChannel();
  const nextTask = () => new Promise(resolve => { channel.port1.onmessage = resolve; channel.port2.postMessage(0); });
  window.__gpuTime = async frames => {
    window.__draw(1); await window.__sync();
    gl.getParameter(ext.GPU_DISJOINT_EXT); // reading it clears the flag
    const queries = [];
    for (let i = 0; i < frames; i++) {
      const query = gl.createQuery();
      gl.beginQuery(ext.TIME_ELAPSED_EXT, query); window.__draw(1); gl.endQuery(ext.TIME_ELAPSED_EXT);
      queries.push(query);
      // One frame at a time: with frames queued behind each other, each query also spans the wait for the one before it.
      await window.__sync();
    }
    while (!gl.getQueryParameter(queries.at(-1), gl.QUERY_RESULT_AVAILABLE)) await nextTask();
    const disjoint = gl.getParameter(ext.GPU_DISJOINT_EXT), error = gl.getError();
    if (error) throw Error('GL error ' + error + ' around the timer queries');
    const ms = queries.reduce((sum, query) => sum + gl.getQueryParameter(query, gl.QUERY_RESULT), 0) * 1e-6 / frames;
    for (const query of queries) gl.deleteQuery(query);
    return disjoint ? null : {ms};
  };
}
// WebGPU: every frame of the batch asks for its own timestamps. passes: milliseconds per frame of each pass label.
function installMigrationGpuTimer() {
  window.__gpuTimerAvailable = sailQA.canTimeFrames;
  window.__gpuTime = async frames => {
    window.__draw(1); await window.__sync();
    const timed = [];
    for (let i = 0; i < frames; i++) { timed.push(sailQA.timeNextFrame()); window.__draw(1); }
    const results = await Promise.all(timed), passes = {};
    for (const {passes: list} of results) for (const {label, seconds} of list) passes[label] = (passes[label] ?? 0) + seconds * 1e3 / frames;
    return {ms:results.reduce((sum, r) => sum + r.seconds, 0) * 1e3 / frames, passes};
  };
}
function digest() {
  const {S, Cam, Boat, Waves, Sky, Storm, Weather, RT, canvas} = sailQA;
  return {t:S.t, simT:S.simT, eye:[...Cam.pos], vp:[...Cam.vp], boat:[Boat.x, Boat.z], origin:[Waves.originX, Waves.originZ], waveHs:Waves.Hs,
    sun:[...Sky.sunDir], flash:Storm.flash, weather:{...Weather.cur}, hour:Weather.hour, target:[RT.w, RT.h], samples:RT.ms ? 4 : 1,
    shadedImage:!!RT.shadedImage, mirror:[sailQA.MirrorView.level, sailQA.MirrorView.w, sailQA.MirrorView.h], canvas:[canvas.width, canvas.height],
    // Work that arrives in idle time must have ended, and faded in, alike on both sides.
    coastWork:window.__coastPending(),
    shoreFields:[...sailQA.ShorePropagation.uniforms]};
}
function canvasPixels() {
  const {canvas} = sailQA, plate = new OffscreenCanvas(canvas.width, canvas.height).getContext('2d', {willReadFrequently:true});
  plate.drawImage(canvas, 0, 0);
  return new Uint8Array(plate.getImageData(0, 0, canvas.width, canvas.height).data.buffer);
}
// Both capture functions draw the frame and leave window.__grabs[name] = {width, height, format, data},
// rows in the order the GPU stores them, except the canvas, which is top row first.
function captureBaseline(sizes) {
  const gl = sailQA.gl, RT = sailQA.RT, grabs = window.__grabs = {};
  sailQA.render();
  const {width, height} = sailQA.canvas, bottomUp = new Uint8Array(width * height * 4), canvas = new Uint8Array(width * height * 4);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, bottomUp);
  for (let y = 0; y < height; y++) canvas.set(bottomUp.subarray((height - 1 - y) * width * 4, (height - y) * width * 4), y * width * 4);
  grabs.canvas = {width, height, format:'rgba8unorm', data:canvas};
  // The 2D-canvas route the WebGPU side has to use must return the same bytes here.
  const drawn = window.__canvasPixels();
  let disagree = 0;
  for (let i = 0; i < drawn.length; i++) if (i % 4 !== 3 && drawn[i] !== canvas[i]) disagree++;
  // The mirror is whichever of its two sizes the frame drew into.
  const textures = {scene:RT.sceneTex, bloom:RT.bl[0].t, skyProbe:sailQA.reflectionTex, seaFilm:sailQA.seaFilm, waveDetail:sailQA.waveDetail, mirror:sailQA.MirrorView.tex, mist:RT.mistTex,
    showerLight:sailQA.showerLight, showerDepth:sailQA.showerDepth};
  const fbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  for (const [name, size] of Object.entries(sizes)) {
    if (size.layer === undefined) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, textures[size.texture], size.level);
    else gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, textures[size.texture], size.level, size.layer);
    const float = size.format === 'rgba16float', data = float ? new Float32Array(size.width * size.height * 4) : new Uint8Array(size.width * size.height * 4);
    gl.readPixels(0, 0, size.width, size.height, gl.RGBA, float ? gl.FLOAT : gl.UNSIGNED_BYTE, data);
    grabs[name] = {...size, data};
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.deleteFramebuffer(fbo);
  return {canvasRoutesDisagree:disagree, glError:gl.getError()};
}
async function captureMigration() {
  const {device, RT} = sailQA, grabs = window.__grabs = {};
  sailQA.render();
  grabs.canvas = {width:sailQA.canvas.width, height:sailQA.canvas.height, format:'rgba8unorm', data:window.__canvasPixels()};
  // The mirror is whichever of its two sizes the frame drew into.
  const textures = {scene:RT.sceneTex, bloom:RT.bl[0].t, skyProbe:sailQA.reflectionTex, seaFilm:sailQA.seaFilm, waveDetail:sailQA.waveDetail, mirror:sailQA.MirrorView.tex, mist:RT.mistTex,
    showerLight:sailQA.showerLight, showerDepth:sailQA.showerDepth};
  const sizes = {};
  // Mip chains are targets too: the top level, the next one and a far one. The shower atlases are arrays of two layers.
  // The undersea view draws no mirror, so a texture that was never made is left out.
  const reads = Object.entries(textures).filter(([, t]) => t).flatMap(([name, t]) => name.startsWith('shower') ? [0, 1].map(layer => [name + ' ' + layer, name, 0, layer]) :
    t.levels > 1 ? [0, 1, 4].map(level => [level ? name + ' mip ' + level : name, name, level]) : [[name, name, 0]]);
  for (const [name, key, level, layer] of reads) {
    const {texture, format} = textures[key], width = textures[key].width >> level, height = textures[key].height >> level;
    const pixel = format === 'rgba16float' ? 8 : 4, stride = Math.ceil(width * pixel / 256) * 256;
    const buffer = device.createBuffer({size:stride * height, usage:GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ});
    const encoder = device.createCommandEncoder();
    encoder.copyTextureToBuffer({texture, mipLevel:level, origin:[0, 0, layer ?? 0]}, {buffer, bytesPerRow:stride}, [width, height]);
    device.queue.submit([encoder.finish()]);
    await buffer.mapAsync(GPUMapMode.READ);
    const mapped = buffer.getMappedRange();
    let data;
    if (pixel === 8) {
      data = new Float32Array(width * height * 4);
      for (let y = 0; y < height; y++) data.set(new Float16Array(mapped, y * stride, width * 4), y * width * 4);
    } else {
      data = new Uint8Array(width * height * 4);
      for (let y = 0; y < height; y++) data.set(new Uint8Array(mapped, y * stride, width * 4), y * width * 4);
    }
    buffer.destroy();
    grabs[name] = {width, height, format, data};
    sizes[name] = {width, height, format, texture:key, level, layer};
  }
  return {sizes, faults:window.__faults, pipelineMs:+document.documentElement.dataset.pipelineMs, adapter:{vendor:device.adapterInfo.vendor, architecture:device.adapterInfo.architecture}};
}
// --baseline-mips: every level of the three mipmapped inputs, read on the baseline side and written
// into the WebGPU textures, to tell a difference in the mip chains from one in the shaders.
function mipSizes() {
  const textures = {skyProbe:sailQA.reflectionTex, seaFilm:sailQA.seaFilm, waveDetail:sailQA.waveDetail};
  return Object.entries(textures).flatMap(([key, t]) => Array.from({length:t.levels}, (_, level) =>
    ({name:key + ' level ' + level, texture:key, level, width:Math.max(1, t.width >> level), height:Math.max(1, t.height >> level), format:t.format})));
}
function readBaselineLevels(sizes) {
  const gl = sailQA.gl, textures = {skyProbe:sailQA.reflectionTex, seaFilm:sailQA.seaFilm, waveDetail:sailQA.waveDetail}, grabs = window.__grabs = {};
  const fbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  for (const size of sizes) {
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, textures[size.texture], size.level);
    const float = size.format === 'rgba16float', data = float ? new Float32Array(size.width * size.height * 4) : new Uint8Array(size.width * size.height * 4);
    gl.readPixels(0, 0, size.width, size.height, gl.RGBA, float ? gl.FLOAT : gl.UNSIGNED_BYTE, data);
    grabs[size.name] = {...size, data};
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.deleteFramebuffer(fbo);
}
async function writeMigrationLevel([size, base64]) {
  const bytes = new Uint8Array(await (await fetch('data:application/octet-stream;base64,' + base64)).arrayBuffer());
  const textures = {skyProbe:sailQA.reflectionTex, seaFilm:sailQA.seaFilm, waveDetail:sailQA.waveDetail};
  const data = size.format === 'rgba16float' ? new Float16Array(new Float32Array(bytes.buffer)) : bytes;
  sailQA.device.queue.writeTexture({texture:textures[size.texture].texture, mipLevel:size.level}, data, {bytesPerRow:data.byteLength / size.height}, [size.width, size.height]);
}
async function grabChunk([name, from, to]) {
  const {data} = window.__grabs[name], bytes = new Uint8Array(data.buffer, from, Math.min(to, data.byteLength) - from);
  return new Promise(resolve => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.slice(reader.result.indexOf(',') + 1));
    reader.readAsDataURL(new Blob([bytes]));
  });
}

/* ---------------- in Node ---------------- */
async function fetchGrab(page, name) {
  const {width, height, format, bytes} = await page.evaluate(name => {
    const g = window.__grabs[name];
    return {width:g.width, height:g.height, format:g.format, bytes:g.data.byteLength};
  }, name);
  const parts = [], step = 24 << 20;
  for (let from = 0; from < bytes; from += step) parts.push(Buffer.from(await page.evaluate(grabChunk, [name, from, from + step]), 'base64'));
  const buffer = Buffer.concat(parts);
  const data = format === 'rgba16float' ? new Float32Array(buffer.buffer, buffer.byteOffset, bytes / 4) : new Uint8Array(buffer.buffer, buffer.byteOffset, bytes);
  return {width, height, format, data};
}
const crcTable = Array.from({length:256}, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
function png(width, height, rgb) {
  const chunk = (type, body) => {
    const out = Buffer.alloc(body.length + 12);
    out.writeUInt32BE(body.length, 0); out.write(type, 4, 'ascii'); body.copy(out, 8);
    let crc = ~0;
    for (let i = 4; i < out.length - 4; i++) crc = crcTable[(crc ^ out[i]) & 255] ^ (crc >>> 8);
    out.writeUInt32BE(~crc >>> 0, out.length - 4);
    return out;
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0); header.writeUInt32BE(height, 4); header.set([8, 2, 0, 0, 0], 8);
  const rows = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y++) rgb.copy(rows, y * (width * 3 + 1) + 1, y * width * 3, (y + 1) * width * 3);
  return Buffer.concat([Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'), chunk('IHDR', header), chunk('IDAT', zlib.deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]);
}
// Differences are in units of one 8-bit level: byte targets directly, float targets as value × 255.
function compare(a, b, imageFile, includeAlpha = false) {
  const {width, height, data:A} = a, B = b.data, scale = a.format === 'rgba16float' ? 255 : 1, pixels = width * height;
  let max = 0, sum = 0, over = 0, any = 0, maxAlpha = 0, worst = 0, nonFinite = 0;
  const image = imageFile && Buffer.alloc(pixels * 3);
  for (let i = 0; i < pixels; i++) {
    let d = 0;
    for (let c = 0; c < 3; c++) {
      const delta = Math.abs(A[i * 4 + c] - B[i * 4 + c]) * scale;
      if (!Number.isFinite(delta)) { nonFinite++; continue; }
      sum += delta;
      if (delta > d) d = delta;
    }
    const alpha = Math.abs(A[i * 4 + 3] - B[i * 4 + 3]) * scale;
    if (alpha > maxAlpha) maxAlpha = alpha;
    if (d > max) { max = d; worst = i; }
    if (d > 1) over++;
    if (d > 0 || (includeAlpha && alpha > 0)) any++;
    if (image) {
      // Black: identical. Blue: within one level. Yellow to red: beyond it.
      const at = i * 3;
      if (d > 1) { image[at] = 255; image[at + 1] = Math.max(0, 255 - (d - 1) * 24); }
      else if (d > 0) { image[at + 2] = 90 + 165 * d; }
      else if (includeAlpha && alpha > 0) image[at + 1] = 255;
    }
  }
  if (image) {
    // Top row first for viewing; only the canvas already is.
    const upright = imageFile.includes('canvas') ? image : Buffer.concat(Array.from({length:height}, (_, y) => image.subarray((height - 1 - y) * width * 3, (height - y) * width * 3)));
    fs.writeFileSync(imageFile, png(width, height, upright));
  }
  return {size:[width, height], format:a.format, maxLevels:max, meanLevels:sum / (pixels * 3), overOneLevel:over / pixels, differing:any / pixels,
    maxAlphaLevels:maxAlpha, worstPixel:[worst % width, Math.floor(worst / width)], nonFinite};
}
const median = values => { const s = [...values].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const mean = values => values.reduce((a, b) => a + b, 0) / values.length;
// Pure-GPU summary. A null batch (disjoint timer on the baseline) leaves its pair out. The quiet-pair rule is
// the wall-clock one, applied to the baseline's GPU time.
function gpuTimes(baseBatches, variantBatches, available, pairs, frames) {
  const methods = {
    baselineMethod:available[0] ? 'EXT_disjoint_timer_query_webgl2 TIME_ELAPSED around each frame, each frame waited for before the next starts, summed over the batch and read after it; batches with GPU_DISJOINT_EXT set are discarded' :
      'unavailable: the baseline browser has no EXT_disjoint_timer_query_webgl2',
    webgpuMethod:available[1] ? 'timestamp-query: end of the last pass minus start of the first, timeNextFrame() on every frame of the batch' : 'unavailable: no timestamp-query feature'
  };
  const out = {framesPerBatch:frames, pairs, ...methods, baselineMs:null, webgpuMs:null, ratio:null, ratioAllPairs:null, keptPairs:0, validPairs:0, passMs:null};
  if (available[1]) out.webgpuMs = mean(variantBatches.map(b => b.ms));
  if (!available[0] || !available[1]) return out;
  const valid = baseBatches.map((b, i) => b && variantBatches[i] ? [b.ms, variantBatches[i].ms, variantBatches[i].passes] : null).filter(Boolean);
  const fastest = Math.min(...valid.map(p => p[0])), kept = valid.filter(p => p[0] <= fastest * 1.06);
  const passMs = {};
  for (const p of kept) for (const [name, ms] of Object.entries(p[2])) passMs[name] = (passMs[name] ?? 0) + ms / kept.length;
  Object.assign(out, {validPairs:valid.length, keptPairs:kept.length, baselineMs:median(kept.map(p => p[0])), webgpuMs:median(kept.map(p => p[1])),
    ratio:median(kept.map(p => p[1] / p[0])), ratioAllPairs:median(valid.map(p => p[1] / p[0])), passMs,
    baselineBatches:baseBatches.map(b => b && b.ms), webgpuBatches:variantBatches.map(b => b.ms)});
  return out;
}
const same = (x, y) => JSON.stringify(x) === JSON.stringify(y);

async function open(browser, file, scene, quality, width, height, install, installArg, {offline = false} = {}) {
  const context = await browser.newContext({viewport:{width, height}, deviceScaleFactor:1, offline});
  const page = await context.newPage(), errors = [];
  page.on('pageerror', error => errors.push(String(error.stack || error).slice(0, 600)));
  await page.addInitScript(scenes.seedGame, scenes.captureSeed);
  await page.addInitScript('window.__canvasPixels = ' + canvasPixels);
  await page.addInitScript(() => { window.__programs = new Map(); window.__programHook = (name, vs, fs, p) => window.__programs.set(name, p); });
  // Counts Math.random draws, for the record. The simulation has its own seeded stream; what draws from
  // this one is Three, four numbers for each object it names, and the WebGPU side creates no Three renderer yet.
  await page.addInitScript(() => { const random = Math.random; window.__randomDraws = 0; Math.random = () => { window.__randomDraws++; return random(); }; });
  const o = {width, height, dpr:1, renderScale:1, quality, file};
  // "storm-night" is the scene "storm" with the ship's clock at 23:00.
  const night = scene.endsWith('-night'), base = night ? scene.slice(0, -6) : scene;
  await page.goto(scenes.gameURL(o, base, true), {timeout:120000});
  await page.waitForFunction(() => (window.sailQA?.rendererReady && window.sailQA.sleeperReady !== false) || document.documentElement.dataset.boot === 'error', null, {timeout:240000});
  if (!await page.evaluate(() => !!window.sailQA?.rendererReady)) throw Error(file + ' did not start: ' + errors.join('\n'));
  // Before the first frame, so nothing an unported pass caches is ever drawn on the baseline side.
  await page.evaluate(install, installArg);
  await page.evaluate(() => sailQA.render());
  await scenes.configureScene(page, o, base);
  if (night) await page.evaluate(() => { sailQA.Weather.hour = 23; sailQA.Weather.hourTgt = null; });
  return {context, page, errors};
}

async function main() {
  const sceneNames = option('scenes', 'calm,storm').split(','), sizes = option('sizes', '1280x720,2560x1440').split(',').map(s => s.split('x').map(Number));
  const quality = {high:1, medium:.9, low:.7}[option('quality', 'high')], settleFrames = +option('settle', 90);
  const pairs = +option('pairs', 16), frames = +option('frames', 20), timing = !process.argv.includes('--no-timing');
  const baselineMips = process.argv.includes('--baseline-mips');
  const imageDir = path.join(root, 'output/webgpu/compare');
  fs.mkdirSync(imageDir, {recursive:true});
  const baselineFile = baselineGame(), migrationFile = qaGamePath();
  const lock = acquireGpuLock('webgpu-compare');
  const browser = await launchBrowser({args:webgpuArgs()});
  const runs = [];
  try {
    for (const scene of sceneNames) for (const [width, height] of sizes) {
      lock.touch();
      const label = `${scene}-${width}x${height}`;
      const gl = await open(browser, baselineFile, scene, quality, width, height, installBaseline, PORTED);
      const gpu = await open(browser, migrationFile, scene, quality, width, height, installMigration);
      // A diagnosis aid: script run on the WebGPU page before it settles, to try a hypothesis without rebuilding.
      if (option('webgpu-eval')) await gpu.page.evaluate(option('webgpu-eval'));
      // A state forced on both pages before they settle (a turtle sighted, say).
      if (option('force')) for (const side of [gl, gpu]) await side.page.evaluate(option('force'));
      await gl.page.evaluate(finishCoastWork); await gpu.page.evaluate(finishCoastWork);
      const drawsBefore = [await gl.page.evaluate(() => window.__randomDraws), await gpu.page.evaluate(() => window.__randomDraws)];
      await gl.page.evaluate(settle, settleFrames);
      await gpu.page.evaluate(settle, settleFrames);
      // Sailing on brings new coast into range. Finish that too, then let its swell fields fade in on both sides.
      for (let round = 0; round < 6; round++) {
        const pending = async side => side.page.evaluate(() => window.__coastPending());
        if (!(await pending(gl) + await pending(gpu))) break;
        await gl.page.evaluate(finishCoastWork); await gpu.page.evaluate(finishCoastWork);
        await gl.page.evaluate(settle, 45); await gpu.page.evaluate(settle, 45);
      }
      // The gaze's answers arrive asynchronously, a different number of frames after the question on each API, so a
      // sighting in the early frames can leave one side with a gaze level the other never had. It decays with a
      // time constant of a couple of seconds; let it (a level that is held by a sighting in sight is left alone).
      const gazeDecaying = side => side.page.evaluate(() => { const g = sailQA.ElderGaze; return g.level > 0 && !(g.site && g.visible === g.site); });
      for (let round = 0; round < 20 && (await gazeDecaying(gl) || await gazeDecaying(gpu)); round++) {
        await gl.page.evaluate(settle, 30); await gpu.page.evaluate(settle, 30);
      }
      const drawsAfter = [await gl.page.evaluate(() => window.__randomDraws), await gpu.page.evaluate(() => window.__randomDraws)];
      const settleDraws = drawsAfter.map((n, i) => n - drawsBefore[i]);
      // The other diagnosis aid: script run on both pages once they have settled, to see what a difference depends on.
      if (option('eval')) for (const side of [gl, gpu]) console.log('eval', JSON.stringify(await side.page.evaluate(option('eval'))));
      const stateGL = await gl.page.evaluate(digest), stateGPU = await gpu.page.evaluate(digest);
      if (baselineMips) {
        const levels = await gpu.page.evaluate(mipSizes);
        await gl.page.evaluate(readBaselineLevels, levels);
        for (const size of levels) {
          const {data} = await fetchGrab(gl.page, size.name);
          await gpu.page.evaluate(writeMigrationLevel, [size, Buffer.from(data.buffer, data.byteOffset, data.byteLength).toString('base64')]);
        }
      }
      const captured = await gpu.page.evaluate(captureMigration);
      const check = await gl.page.evaluate(captureBaseline, captured.sizes);
      const targets = {};
      for (const name of ['canvas', ...Object.keys(captured.sizes)]) {
        const [baseline, migration] = [await fetchGrab(gl.page, name), await fetchGrab(gpu.page, name)];
        targets[name] = compare(baseline, migration, path.join(imageDir, `${label}-${name}.png`));
        // Raw values of both sides, for locating a difference.
        if (process.argv.includes('--dump')) for (const [side, grab] of [['webgl2', baseline], ['webgpu', migration]])
          fs.writeFileSync(path.join(imageDir, `${label}-${name}.${side}.${grab.format}`), Buffer.from(grab.data.buffer, grab.data.byteOffset, grab.data.byteLength));
        console.log(label.padEnd(20), name.padEnd(17), `max ${targets[name].maxLevels.toFixed(3)}  mean ${targets[name].meanLevels.toFixed(5)}  >1/255 ${(100 * targets[name].overOneLevel).toFixed(4)}%  any ${(100 * targets[name].differing).toFixed(2)}%`);
      }
      const run = {scene, width, height, sameFrame:same(stateGL, stateGPU), state:stateGPU,
        ...(same(stateGL, stateGPU) ? {} : {baselineState:stateGL}), randomDraws:{startup:drawsBefore, settle:settleDraws}, baselineCheck:check, faults:captured.faults,
        pipelineMs:captured.pipelineMs, adapter:captured.adapter, targets, errors:{baseline:gl.errors, webgpu:gpu.errors}};
      if (!run.sameFrame) console.log(label, 'the two sides are NOT on the same frame; differing:', Object.keys(stateGL).filter(key => !same(stateGL[key], stateGPU[key])).map(key => key + ' ' + JSON.stringify(stateGL[key]) + ' vs ' + JSON.stringify(stateGPU[key])).join('; ').slice(0, 600));
      if (timing) {
        await gl.page.evaluate(installTimer); await gpu.page.evaluate(installTimer);
        await gl.page.evaluate(installBaselineGpuTimer); await gpu.page.evaluate(installMigrationGpuTimer);
        const gpuAvailable = [await gl.page.evaluate(() => window.__gpuTimerAvailable), await gpu.page.evaluate(() => window.__gpuTimerAvailable)];
        const base = [], variant = [], baseGpu = [], variantGpu = [];
        for (let i = 0; i < pairs; i++) {
          // ABBA order cancels a steady drift within each two pairs. Each side's wall-clock batch is followed by
          // its GPU batch: the per-frame timestamp queries of the second would disturb the first.
          for (const side of i % 4 === 0 || i % 4 === 3 ? [0, 1] : [1, 0]) {
            const {page} = side ? gpu : gl;
            (side ? variant : base).push(await page.evaluate(n => window.__time(n), frames));
            if (gpuAvailable[side]) (side ? variantGpu : baseGpu).push(await page.evaluate(n => window.__gpuTime(n), frames));
          }
          lock.touch();
        }
        // Other sessions load this GPU. Keep a pair only when its baseline batch is near the fastest seen.
        const fastest = Math.min(...base), kept = base.map((ms, i) => [ms, variant[i]]).filter(([ms]) => ms <= fastest * 1.06);
        run.timing = {framesPerBatch:frames, pairs, keptPairs:kept.length, baselineMs:median(kept.map(p => p[0])), webgpuMs:median(kept.map(p => p[1])),
          ratio:median(kept.map(p => p[1] / p[0])), ratioAllPairs:median(base.map((ms, i) => variant[i] / ms)), base, variant};
        run.gpuTiming = gpuTimes(baseGpu, variantGpu, gpuAvailable, pairs, frames);
        run.faults = await gpu.page.evaluate(() => window.__faults);
        console.log(label.padEnd(20), `WebGL2 ${run.timing.baselineMs.toFixed(2)} ms  WebGPU ${run.timing.webgpuMs.toFixed(2)} ms  ×${run.timing.ratio.toFixed(3)}  (${kept.length}/${pairs} quiet pairs)`);
        const g = run.gpuTiming;
        console.log(label.padEnd(20), g.baselineMs === null ? `GPU only: WebGL2 ${g.baselineMethod}; WebGPU ${g.webgpuMs?.toFixed(2)} ms` :
          `GPU only: WebGL2 ${g.baselineMs.toFixed(2)} ms  WebGPU ${g.webgpuMs.toFixed(2)} ms  ×${g.ratio.toFixed(3)}  (${g.keptPairs}/${pairs} quiet pairs, ${g.validPairs} valid)`);
      }
      runs.push(run);
      await gl.context.close(); await gpu.context.close();
    }
  } finally { await browser.close(); lock.release(); }
  const report = {schemaVersion:1, createdAt:new Date().toISOString(), baseline:BASELINE,
    migration:require('node:child_process').execFileSync('git', ['describe', '--always', '--dirty', '--abbrev=40', '--exclude=*'], {cwd:root}).toString().trim(),
    host:{platform:os.platform(), arch:os.arch(), cpu:os.cpus()[0]?.model, browser:browser.version()},
    options:{quality, settleFrames, pairs, frames, portedPrograms:PORTED},
    notes:['Differences are in 8-bit levels: byte targets directly, half-float targets as value × 255 (linear, before the display curve).',
      'overOneLevel is the fraction of pixels whose largest RGB difference exceeds one level; differing is the fraction with any difference.',
      'The baseline draws only portedPrograms; every other draw, Three included, is skipped before the first frame.',
      'gpuTiming is pure GPU time per frame: the baseline sums TIME_ELAPSED queries around each frame (frames fenced one at a time, as queued frames make each query span the wait for its predecessor), WebGPU takes the end of the last pass minus the start of the first from timestamp queries. The two mechanisms differ; each run records its methods. Medians are over quiet pairs (baseline within 6% of its fastest batch); passMs is the mean over those pairs of each pass label summed over a frame, and on a tile-based GPU the passes overlap, so it does not add up to the frame total.',
      'Timing is wall time per frame for one held simulation step, each batch ended by a GPU fence or onSubmittedWorkDone. It includes the CPU side of the frame, which on the WebGPU side still runs the passes not yet ported against an inert WebGL object.'],
    runs};
  // The committed record is the full run only: default scenes and sizes, with timing, no diagnosis aids.
  if (process.argv.slice(2).every(arg => arg.startsWith('--pairs=') || arg.startsWith('--frames='))) fs.writeFileSync(path.join(root, 'docs/webgpu/comparison.json'), JSON.stringify(report, null, 1) + '\n');
  else fs.writeFileSync(path.join(root, 'output/webgpu/comparison.json'), JSON.stringify(report, null, 1) + '\n');
}

if (require.main === module) main().catch(error => { console.error(error); process.exitCode = 1; });
module.exports = {open, installMigration, finishCoastWork, settle, installTimer, installMigrationGpuTimer, digest, captureMigration, fetchGrab, compare, png, median};
