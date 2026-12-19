// The in-game diagnostic switch and panel (#435): off means no panel, no samples and no extra GPU queries; on
// (by setting or ?telemetry=1) gives a one-line chip that opens into four cards; the exported JSON follows the
// documented schema and carries no position or save data; the panel survives timestamp-query being absent, pausing,
// resizing and a quality change; and a device loss leaves a compact snapshot that the reloaded page can still show.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const http = require('node:http');
const path = require('node:path');
const {launchBrowser} = require('./browser.cjs');
const scenes = require('./performance-scenes.cjs');
const {qaGamePath} = require('./qa-build.cjs');
const {finishCoastWork, webgpuArgs} = require('./webgpu/run.cjs');

const game = path.resolve(process.argv[2] || qaGamePath());

// Counts the read-back buffers of timed frames: one is created per timed frame and destroyed when it has been read.
function countTimedFrames() {
  const counts = window.__timed = {created:0, destroyed:0};
  const create = GPUDevice.prototype.createBuffer, destroy = GPUBuffer.prototype.destroy;
  GPUDevice.prototype.createBuffer = function(descriptor) {
    if (descriptor?.label === 'frame timestamps read') counts.created++;
    return create.call(this, descriptor);
  };
  GPUBuffer.prototype.destroy = function() {
    if (this.label === 'frame timestamps read') counts.destroyed++;
    return destroy.call(this);
  };
}
// Holds the pipelines compiled after start-up (the other tier's, begun once the first frame can be drawn) until window.__releaseCompiles(),
// and counts every pipeline created from then on in window.__compiles.
function holdBackgroundCompile() {
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  let released = false;
  window.__compiles = 0;
  window.__releaseCompiles = () => { released = true; release(); };
  const create = GPUDevice.prototype.createRenderPipeline, createAsync = GPUDevice.prototype.createRenderPipelineAsync;
  GPUDevice.prototype.createRenderPipeline = function(descriptor) { if (released) window.__compiles++; return create.call(this, descriptor); };
  GPUDevice.prototype.createRenderPipelineAsync = async function(descriptor) {
    if (document.documentElement.dataset.pipelineMs && !released) await gate;
    if (released) window.__compiles++;
    return createAsync.call(this, descriptor);
  };
}
function withoutTimestampQuery() {
  const request = GPUAdapter.prototype.requestDevice;
  GPUAdapter.prototype.requestDevice = function(descriptor) {
    if (descriptor?.requiredFeatures) descriptor = {...descriptor, requiredFeatures:descriptor.requiredFeatures.filter(feature => feature !== 'timestamp-query')};
    return request.call(this, descriptor);
  };
}

// The storm scene driven by hand: the loop stays stopped and sailQA.frame(now) is the animation frame.
async function open(browser, {query = '', size = {width:1280, height:720}, init = []} = {}) {
  const context = await browser.newContext({viewport:size, deviceScaleFactor:1});
  const page = await context.newPage(), errors = [];
  page.on('pageerror', error => errors.push(String(error.stack || error)));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await page.addInitScript(scenes.seedGame, scenes.captureSeed);
  for (const script of init) await page.addInitScript(script);
  const o = {...size, dpr:1, renderScale:1, quality:1, file:game};
  const url = new URL(scenes.gameURL(o, 'storm', true));
  for (const [key, value] of new URLSearchParams(query)) url.searchParams.set(key, value);
  await page.goto(url.href, {timeout:120000});
  await page.waitForFunction(() => window.sailQA?.rendererReady, null, {timeout:180000});
  await scenes.configureScene(page, o, 'storm');
  await page.evaluate(finishCoastWork);
  return {context, page, errors};
}
// Animation frames 16.7 ms apart on the page's own clock, with real time for read-backs and the panel's timer.
const drive = (page, frames) => page.evaluate(async frames => {
  window.__t ??= performance.now();
  for (let i = 0; i < frames; i++) { sailQA.frame(window.__t += 16.7); await new Promise(resolve => setTimeout(resolve, 16)); }
}, frames);
const timed = page => page.evaluate(() => ({...window.__timed}));
const setSwitch = (page, on) => page.evaluate(on => {
  const box = document.getElementById('telemetry-toggle');
  box.checked = on;
  box.dispatchEvent(new Event('change'));
}, on);

// ---- the report schema (docs/performance.md, "实时诊断") ----
const isNumber = value => typeof value === 'number' && Number.isFinite(value);
const nullableNumber = value => value === null || isNumber(value);
const timingShape = value => {
  assert.deepEqual(Object.keys(value), ['count', 'p50', 'p95', 'p99', 'mean', 'max', 'onePercentLow', 'over40', 'over100']);
  assert.ok(Number.isInteger(value.count) && Number.isInteger(value.over40) && Number.isInteger(value.over100));
  for (const key of ['p50', 'p95', 'p99', 'mean', 'max', 'onePercentLow']) assert.ok(nullableNumber(value[key]), key);
  assert.equal(value.count === 0, value.p50 === null);
};
const forbiddenKeys = new Set(['x', 'z', 'y', 'lat', 'lon', 'latitude', 'longitude', 'position', 'pos', 'coords', 'coordinates', 'heading',
  'save', 'ledger', 'account', 'captain', 'coins', 'logbook', 'navigation', 'freight', 'name', 'email', 'userId', 'playerId', 'token']);
function validate(report, {gpu}) {
  assert.deepEqual(Object.keys(report), ['schema', 'generatedAt', 'uptimeMs', 'windowSeconds', 'diagnosis', 'build', 'system', 'environment', 'backend', 'graphics', 'context', 'frame', 'cpu', 'gpu',
    'configurations', 'trend', 'geometry', 'resources', 'breakdown', 'streaming', 'stability', 'events', 'eventsDropped', 'previousSession']);
  assert.equal(report.schema, 'lonelysail-telemetry/5');
  assert.deepEqual(Object.keys(report.diagnosis), ['bottleneck', 'summary', 'findings', 'missing']);
  assert.ok(['gpu', 'cpu', 'pacing', 'none', 'unknown'].includes(report.diagnosis.bottleneck) && report.diagnosis.summary.length > 10, JSON.stringify(report.diagnosis));
  for (const finding of report.diagnosis.findings) assert.deepEqual(Object.keys(finding), ['topic', 'text']);
  assert.deepEqual(Object.keys(report.environment), ['battery', 'integratedGpu', 'secondAdapter', 'lowPowerSameAdapter', 'window', 'visible', 'probedAt']);
  assert.ok(Array.isArray(report.trend));
  for (const point of report.trend) assert.deepEqual(Object.keys(point), ['t', 'gpuP50', 'intervalP50', 'level', 'configuration']);
  assert.deepEqual(Object.keys(report.context), ['scene', 'practice', 'activity', 'ship', 'seaRegion', 'weather']);
  assert.deepEqual(Object.keys(report.context.weather), ['preset', 'hour', 'clockPaused', 'storm', 'rain', 'fog', 'cloud', 'lightning', 'wind']);
  assert.ok(isNumber(report.context.weather.hour) && typeof report.context.ship === 'string');
  assert.ok(!Number.isNaN(Date.parse(report.generatedAt)));
  assert.equal(report.windowSeconds, 30);
  assert.deepEqual(Object.keys(report.build), ['id', 'edition', 'userAgent']);
  assert.ok(['web', 'single-file'].includes(report.build.edition));
  assert.equal(report.backend.api, 'webgpu');
  assert.deepEqual(Object.keys(report.system), ['source', 'os', 'osVersion', 'browser', 'browserVersion', 'architecture', 'bitness', 'mobile', 'cpuCores', 'memoryGB', 'screen', 'colorGamut', 'hdr']);
  assert.ok(['client-hints', 'user-agent'].includes(report.system.source));
  // Headless Chromium answers client hints: the browser and its version must come through.
  assert.equal(report.system.browser, 'Chrome');
  assert.match(report.system.browserVersion, /^\d+\.\d+/);
  assert.ok(report.system.os && report.system.cpuCores > 0);
  assert.deepEqual(Object.keys(report.backend.adapter), ['vendor', 'architecture', 'device', 'description']);
  const capabilities = report.backend.capabilities;
  assert.deepEqual(Object.keys(capabilities), ['fallbackAdapter', 'canvasFormat', 'features', 'adapterFeatures', 'limits', 'wgslLanguageFeatures']);
  assert.ok(capabilities.limits.maxTextureDimension2D >= 8192 && Array.isArray(capabilities.features));
  assert.equal(typeof report.backend.timestampQuery, 'boolean');
  assert.deepEqual(Object.keys(report.graphics), ['tier', 'automatic', 'level', 'eco', 'safeMode', 'canvas', 'internal', 'devicePixelRatio', 'pixelLimit', 'configuration', 'pipelinesCompiling', 'switches']);
  assert.ok(Number.isInteger(report.graphics.pipelinesCompiling) && report.graphics.pipelinesCompiling >= 0 && Array.isArray(report.graphics.switches));
  for (const change of report.graphics.switches) assert.deepEqual(Object.keys(change), ['t', 'fromLevel', 'toLevel', 'fromTier', 'toTier', 'from', 'to']);
  assert.ok(isNumber(report.graphics.internal.width) && isNumber(report.graphics.canvas.width));
  assert.deepEqual(Object.keys(report.frame), ['paused', 'intervalMs', 'presentMs', 'rafFps', 'presentFps']);
  timingShape(report.frame.intervalMs); timingShape(report.frame.presentMs);
  assert.deepEqual(Object.keys(report.cpu), ['callbackMs', 'simulationMs', 'submitMs', 'longTasks']);
  assert.deepEqual(Object.keys(report.cpu.longTasks), ['count', 'totalMs', 'maxMs'], 'Chromium reports long tasks');
  timingShape(report.cpu.callbackMs); timingShape(report.cpu.simulationMs); timingShape(report.cpu.submitMs);
  assert.deepEqual(Object.keys(report.gpu), ['supported', 'wholeFrameMs', 'sampleAgeMs', 'requests', 'samples', 'passes', 'passesAdditive']);
  assert.equal(report.gpu.passesAdditive, false);
  assert.equal(report.gpu.supported, gpu);
  if (gpu) timingShape(report.gpu.wholeFrameMs); else assert.equal(report.gpu.wholeFrameMs, null);
  for (const pass of report.gpu.passes) {
    assert.deepEqual(Object.keys(pass), ['label', 'role', 'config', 'gpuMs', 'gpuAgeMs', 'gpuSamples', 'draws', 'triangles']);
    assert.ok(['main', 'reflection', 'shadow'].includes(pass.role));
    assert.equal(pass.config, report.graphics.configuration);
    if (!gpu) assert.equal(pass.gpuMs, null);
  }
  assert.ok(report.configurations.length >= 1 && report.configurations.length <= 6);
  assert.equal(report.configurations.filter(c => c.current).length, 1);
  for (const c of report.configurations) {
    assert.deepEqual(Object.keys(c), ['id', 'tier', 'multisampled', 'width', 'height', 'current', 'sinceMs', 'intervalMs', 'wholeFrameMs', 'passes', 'graph']);
    assert.deepEqual(Object.keys(c.wholeFrameMs), ['count', 'mean', 'p50', 'p95']);
    for (const pass of c.passes) assert.deepEqual(Object.keys(pass), ['label', 'role', 'samples', 'mean', 'p50', 'p95', 'last', 'lastAgeMs']);
    for (const pass of c.graph) {
      assert.deepEqual(Object.keys(pass), ['label', 'colour', 'depth']);
      for (const a of pass.colour) assert.deepEqual(Object.keys(a), ['samples', 'loadOp', 'storeOp', 'resolve']);
    }
  }
  assert.deepEqual(Object.keys(report.geometry), ['drawsSubmitted', 'trianglesSubmitted', 'passes', 'byRole']);
  assert.deepEqual(Object.keys(report.geometry.byRole), ['main', 'reflection', 'shadow']);
  assert.equal(report.resources.estimated, true);
  assert.deepEqual(Object.keys(report.resources), ['estimated', 'since', 'textures', 'buffers']);
  assert.ok(report.resources.textures.count > 10 && report.resources.textures.bytes > 0 && report.resources.buffers.count > 10,
    'the ledger counts what was made before the panel opened: ' + JSON.stringify(report.resources));
  if (report.breakdown) {
    const b = report.breakdown;
    assert.deepEqual(Object.keys(b), ['measuredAt', 'method', 'configuration', 'samplesPerState', 'full', 'half', 'frame', 'scenePass', 'parts']);
    for (const size of [b.full, b.half]) assert.deepEqual(Object.keys(size), ['width', 'height', 'pixels', 'frameMs', 'scenePassMs', 'passes']);
    assert.ok(b.half.pixels < b.full.pixels * .6 && b.half.pixels > b.full.pixels * .4, 'the second size has about half the pixels');
    assert.deepEqual(Object.keys(b.frame), ['fixedMs', 'perMegapixelMs', 'pixelShare']);
    assert.deepEqual(b.parts.map(part => part.id).sort(), ['effects', 'land', 'mist', 'ocean', 'rigging', 'sky']);
    for (const part of b.parts) assert.deepEqual(Object.keys(part), ['id', 'label', 'savedMs', 'savedHalfMs', 'share', 'fixedMs', 'perMegapixelMs', 'pixelShare']);
  }
  assert.deepEqual(Object.keys(report.streaming), ['coast', 'modelsAwaitingUse', 'failures', 'bytesTransferred']);
  assert.deepEqual(Object.keys(report.streaming.coast), ['tiles', 'scenery', 'groves', 'shoreJobs', 'resident']);
  assert.deepEqual(Object.keys(report.stability), ['deviceLostEvents', 'safeMode', 'safeModeCause', 'lastDeviceLoss']);
  assert.equal(report.stability.safeModeCause === null, !report.stability.safeMode);
  assert.ok(report.events.length <= 64);
  for (const event of report.events) assert.deepEqual(Object.keys(event), ['t', 'kind', 'text']);
  // The whole document: no key that names a position or a piece of the save, bounded size.
  const seen = [];
  JSON.stringify(report, (key, value) => { seen.push(key); return value; });
  assert.deepEqual(seen.filter(key => forbiddenKeys.has(key)), [], 'the report names a position or save field');
  assert.ok(JSON.stringify(report).length < 100000, 'the report is bounded');
}

async function switchAndPanel(browser) {
  const {context, page, errors} = await open(browser, {init:[countTimedFrames, holdBackgroundCompile]});
  try {
    await page.evaluate(() => { sailQA.RenderResolution.automatic = false; });   // the quality controller does not time frames
    // After start-up the other tier's pipelines compile in the background. They are held back here, so that the panel's
    // counter can be seen above zero (the window is not a race), and then let go.
    await page.waitForFunction(() => sailQA.Telemetry.compiling() >= 1, null, {timeout:30000});
    await page.evaluate(() => window.__releaseCompiles());
    await page.waitForFunction(() => sailQA.Telemetry.compiling() === 0, null, {timeout:120000});
    // Off: nothing exists, nothing is sampled, no frame is timed.
    assert.equal(await page.locator('#telemetry').count(), 0);
    await drive(page, 90);
    assert.deepEqual(await page.evaluate(() => [sailQA.Telemetry.enabled, sailQA.Telemetry.state, !!document.getElementById('telemetry')]), [false, null, false]);
    assert.deepEqual(await timed(page), {created:0, destroyed:0});

    // On by the setting: a chip first, four cards when opened.
    await setSwitch(page, true);
    assert.equal(await page.evaluate(() => localStorage.getItem('lone-sail.telemetry')), '1');
    await drive(page, 120);
    const chip = page.locator('.telemetry-ctl'), compact = page.locator('.telemetry-compact');
    await chip.waitFor();
    assert.match(await compact.textContent(), /^\d+ FPS · p95 [\d.]+ ms · GPU [\d.]+ ms$/);
    assert.equal(await page.locator('.telemetry-body').isHidden(), true, 'the panel starts collapsed');
    assert.equal(await chip.getAttribute('aria-expanded'), 'false');
    await chip.click();
    await drive(page, 20);
    assert.equal(await page.locator('.telemetry-body').isVisible(), true);
    assert.equal(await chip.getAttribute('aria-expanded'), 'true');
    // Every card is built with the panel, in this fixed order, whatever the GPU has reported yet.
    const labels = await page.locator('.metric-label').allTextContents();
    assert.match(labels[5], /^GPU passes · high · ×4 · \d+×\d+ · n \d+ samples \(timestamps overlap; do not add them\. Compare within this configuration\.\)$/);
    labels[5] = 'GPU passes';
    assert.deepEqual(labels, ['Diagnosis', 'Frame interval', 'CPU frame callback', 'GPU frame time', 'Passes / draws per frame',
      'GPU passes', 'Quality / render resolution', 'Quality changes', 'Resources (estimated)', 'Streaming / stability', 'Scene breakdown (run full diagnosis)']);
    // The panel keeps clear of the sailing HUD: the other fixed HUD elements and the panel do not intersect.
    const overlaps = await page.evaluate(() => {
      const box = selector => { const node = document.querySelector(selector); const r = node?.getBoundingClientRect(); return r && r.width && r.height ? r : null; };
      const panel = box('#telemetry');
      return ['#masthead', '#compass', '#actions', '#instruments', '#sail-trim'].filter(selector => {
        const r = box(selector);
        return r && r.left < panel.right && r.right > panel.left && r.top < panel.bottom && r.bottom > panel.top;
      });
    });
    assert.deepEqual(overlaps, []);
    const text = await page.locator('.telemetry-body').innerText();
    assert.match(text, /GPU frame time\s+[\d.]+ \/ [\d.]+ ms/);
    assert.match(text, /do not add them/);
    assert.match(text, /Live allocations tracked since page load/);
    await chip.click();
    assert.equal(await page.locator('.telemetry-body').isHidden(), true);

    // Timed frames exist now, each read-back is released, and at most one request is outstanding.
    const on = await timed(page);
    assert.ok(on.created > 5, 'the panel times frames: ' + JSON.stringify(on));
    const gpuState = await page.evaluate(() => { const s = sailQA.Telemetry.state; return {samples:s.gpuSamples, requests:s.gpuRequests, ring:s.config.gpu.size}; });
    assert.ok(gpuState.requests - gpuState.samples <= 1 && gpuState.ring > 3, JSON.stringify(gpuState));

    // Export: the same text through the clipboard and as a download, matching the schema.
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await chip.click();
    await page.getByRole('button', {name:'Copy report'}).click();
    await page.waitForFunction(() => [...document.querySelectorAll('.telemetry-actions button')].some(b => b.textContent === 'Copied'));
    const copied = JSON.parse(await page.evaluate(() => navigator.clipboard.readText()));
    validate(copied, {gpu:true});
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', {name:'Download JSON'}).click()]);
    const downloaded = JSON.parse(await fs.readFile(await download.path(), 'utf8'));
    validate(downloaded, {gpu:true});
    assert.match(download.suggestedFilename(), /^lonelysail-telemetry-\d+s\.json$/);
    assert.equal(downloaded.geometry.passes > 5 && downloaded.geometry.drawsSubmitted > 50, true, 'submitted counts come from the draw paths');
    assert.ok(downloaded.gpu.passes.some(pass => pass.role === 'reflection') && downloaded.gpu.passes.some(pass => pass.role === 'shadow'));
    assert.ok(downloaded.gpu.passes.some(pass => pass.gpuMs > 0));
    // No save data or position: compare against the live state.
    const secrets = await page.evaluate(() => ({ledger:Object.keys(sailQA.Ledger.state), x:sailQA.Boat.x, z:sailQA.Boat.z}));
    const raw = JSON.stringify(downloaded);
    assert.deepEqual(secrets.ledger.filter(key => ['coins', 'logbook', 'navigation', 'freight', 'captain', 'archiveId'].includes(key) && raw.includes(`"${key}"`)), []);
    for (const value of [secrets.x, secrets.z]) assert.ok(!raw.includes(String(Math.round(value))) || Math.abs(value) < 100, 'position leaked');

    // The breakdown: each part of the scene pass off in turn, the canvas covered, the level held, everything restored after.
    const sampledBefore = await page.evaluate(() => ({frames:sailQA.Telemetry.state.interval.size, gpu:sailQA.Telemetry.state.gpuSamples}));
    await page.getByRole('button', {name:'Full diagnosis'}).click();
    await page.waitForFunction(() => {
      sailQA.frame(window.__t += 16.7);
      return !document.querySelector('.breakdown-cover') && /Run again/.test(document.querySelector('.telemetry-actions').innerText);
    }, null, {polling:20, timeout:120000});
    // The diagnosis drew hundreds of partial frames; none of them is in the frame or GPU samples, and the window reaches past them.
    const sampledAfter = await page.evaluate(() => { const s = sailQA.Telemetry.state; return {frames:s.interval.size, excluded:s.excluded.end - s.excluded.start}; });
    assert.ok(sampledAfter.frames - sampledBefore.frames < 30 && sampledAfter.excluded > 1000, JSON.stringify({sampledBefore, sampledAfter}));
    const measured = JSON.parse(await page.evaluate(() => sailQA.reportText()));
    validate(measured, {gpu:true});
    assert.equal(measured.breakdown.method, 'gpu timestamps');
    assert.ok(measured.breakdown.full.frameMs > 0 && measured.breakdown.full.scenePassMs > 0 && measured.breakdown.frame.fixedMs !== null, JSON.stringify(measured.breakdown));
    assert.deepEqual(await page.evaluate(() => [sailQA.RenderResolution.measureScale, sailQA.RT.w > 1000]), [1, true], 'the full size is back');
    assert.match(measured.diagnosis.findings.map(f => f.text).join('\n'), /按两种分辨率实测/);
    // On a fast GPU the parts' savings sit inside the timestamp noise, so only their presence is checked here; that each switch
    // removes its part was checked by screenshots taken under the cover.
    assert.ok(measured.breakdown.parts.every(part => isNumber(part.savedMs)), JSON.stringify(measured.breakdown.parts));
    assert.deepEqual(await page.evaluate(() => [sailQA.RenderResolution.held, sailQA.RenderResolution.level]), [false, 6]);
    await page.waitForFunction(() => /Frame [\d.]+ ms · Fixed -?[\d.]+ ms · -?[\d.]+ ms\/MP/.test(document.querySelector('.telemetry-body').innerText));
    const findingText = await page.locator('.metric-conclusion .metric-sub').innerText();
    assert.match(findingText, /Measured at [\d.]+ and [\d.]+ MP/);
    assert.doesNotMatch(findingText, /\p{Script=Han}/u);

    // The fields a Safari measurement needs: per-pass GPU time, interval mean and p95, callback CPU, passes and draws per
    // frame, tier and internal size, tier switches, pipelines compiling.
    const figures = async () => JSON.parse(await page.evaluate(() => sailQA.reportText()));
    const first = await figures();
    assert.ok(first.frame.intervalMs.mean > 0 && first.frame.intervalMs.p95 > 0, 'interval mean and p95');
    assert.ok(first.cpu.callbackMs.count > 0 && first.cpu.callbackMs.p95 > 0, 'frame-callback CPU');
    assert.ok(first.geometry.passes > 5 && first.geometry.drawsSubmitted > 50, 'passes and draws per frame');
    assert.ok(first.gpu.passes.filter(pass => pass.gpuMs > 0).length > 5, 'per-pass GPU time');
    assert.deepEqual([first.graphics.tier, first.graphics.level, first.graphics.switches.length, first.graphics.pipelinesCompiling], ['high', 6, 0, 0]);
    await chip.click();
    const panelText = await page.locator('.telemetry-body').innerText();
    for (const pattern of [/\d+(\.\d)? FPS · [\d.]+ ms/, /p95 [\d.]+ · p99/, /[\d.]+ \/ [\d.]+ ms\s*Simulation p95/, /\d+ passes · \d+ draws/, /high · L6 · \d+×\d+/, /Pipelines compiling 0/, /Quality changes\s*0 changes/]) assert.match(panelText, pattern);
    await chip.click();

    // Forced tier switches: high L6 → medium L5 (same multisampled pipelines), then → low L4 (compiled in the background after
    // start-up). Neither compiles anything, and the panel's counter stays 0 throughout.
    await page.evaluate(() => { window.__compiles = 0; window.__compiling = 0; sailQA.RenderResolution.automatic = true; sailQA.RenderResolution.level = 5; });
    await page.waitForFunction(() => { sailQA.frame(window.__t += 16.7); window.__compiling = Math.max(window.__compiling, sailQA.Telemetry.compiling()); return sailQA.Telemetry.state.switches.length > 0; }, null, {polling:50, timeout:60000});
    const medium = await figures();
    const [change] = medium.graphics.switches;
    assert.deepEqual([change.fromTier, change.toTier, change.fromLevel, change.toLevel], ['high', 'medium', 6, 5]);
    assert.deepEqual([medium.graphics.tier, medium.graphics.level], ['medium', 5]);
    assert.match(medium.events.find(event => event.kind === 'quality').text, /^画质 high L6→medium L5，内部尺寸 \d+×\d+→\d+×\d+$/);
    await page.evaluate(() => { sailQA.RenderResolution.level = 4; });
    await page.waitForFunction(() => {
      sailQA.frame(window.__t += 16.7);
      window.__compiling = Math.max(window.__compiling, sailQA.Telemetry.compiling());
      return sailQA.Telemetry.state.switches.length > 1;
    }, null, {polling:50, timeout:120000});
    const low = await figures();
    assert.deepEqual([low.graphics.tier, low.graphics.level, low.graphics.switches.length], ['low', 4, 2]);
    assert.equal(low.graphics.switches[1].fromTier, 'medium');
    assert.deepEqual(await page.evaluate(() => [window.__compiles, window.__compiling]), [0, 0], 'a tier switch compiled a pipeline or showed one compiling');
    // Pass timings are kept per configuration: the low tier's own passes, none of the multisampled ones, and both entries in the report.
    await page.waitForFunction(() => {
      sailQA.frame(window.__t += 16.7);
      const c = sailQA.Telemetry.state.config;
      return c.tier === 'low' && c.gpuTotal >= 1 && c.passes.size > 5;
    }, null, {polling:50, timeout:120000});
    const kept = await figures();
    const [high, lowConfig] = [kept.configurations.find(c => c.tier === 'high'), kept.configurations.find(c => c.tier === 'low')];
    assert.ok(high.multisampled && !lowConfig.multisampled && lowConfig.current && !high.current);
    assert.ok(high.wholeFrameMs.count > 0 && lowConfig.wholeFrameMs.count > 0 && high.passes.length > 5 && lowConfig.passes.length > 5);
    const exclusive = high.passes.map(pass => pass.label).filter(label => !lowConfig.passes.some(pass => pass.label === label));
    assert.ok(exclusive.includes('depth resolve'), 'the multisampled tier has passes the low tier lacks: ' + exclusive);
    assert.deepEqual(kept.gpu.passes.map(pass => pass.label).filter(label => exclusive.includes(label)), [], 'a pass of the previous configuration is listed');
    assert.ok(kept.gpu.passes.every(pass => pass.config === lowConfig.id));
    const sampleCounts = config => new Set(config.graph.flatMap(pass => [...pass.colour, ...(pass.depth ? [pass.depth] : [])].map(a => a.samples)));
    assert.deepEqual([...sampleCounts(high)].sort(), [1, 4]);
    assert.deepEqual([...sampleCounts(lowConfig)], [1]);
    if (await chip.getAttribute('aria-expanded') === 'false') await chip.click();
    await page.waitForFunction(exclusive => {
      const rows = [...document.querySelectorAll('.pass-row:not([hidden]) span')].map(node => node.textContent);
      return rows.length > 0 && !rows.some(name => exclusive.includes(name)) && /low · ×1/.test(document.querySelector('.telemetry-body').innerText);
    }, exclusive, {polling:100, timeout:30000});
    await chip.click();
    await drive(page, 30);
    assert.equal((await figures()).graphics.pipelinesCompiling, 0);
    await chip.click();
    assert.match(await page.locator('.telemetry-body').innerText(), /high L6→medium L5/);
    await chip.click();
    // The controller still times its own frames (level < 6), through the same request the panel shares.
    await drive(page, 90);
    assert.ok(await page.evaluate(() => sailQA.seaFrameTimer.next > 0), 'the quality controller still takes its samples');

    // Pause and resume through the page's visibility: no stray request, the pairing holds.
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', {configurable:true, value:true});
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await drive(page, 30);
    await page.evaluate(() => {
      delete document.hidden;
      document.dispatchEvent(new Event('visibilitychange'));
    });
    const before = await page.evaluate(() => sailQA.Telemetry.state.interval.size);
    await drive(page, 60);
    const resumed = await page.evaluate(() => { const s = sailQA.Telemetry.state; return {frames:s.interval.size, outstanding:s.gpuRequests - s.gpuSamples, visibility:sailQA.Telemetry.events().filter(e => e.kind === 'visibility').length}; });
    assert.ok(resumed.frames > before && resumed.outstanding <= 1 && resumed.visibility === 2, JSON.stringify(resumed));
    // Resize: new targets, the same collector.
    await page.setViewportSize({width:900, height:600});
    await drive(page, 90);
    const resized = await page.evaluate(() => { const s = sailQA.Telemetry.state; return {width:sailQA.RT.w, outstanding:s.gpuRequests - s.gpuSamples, ring:s.config.gpu.size}; });
    assert.ok(resized.width < 1280 && resized.outstanding <= 1 && resized.ring > 3, JSON.stringify(resized));
    await page.waitForFunction(() => window.__timed.created - window.__timed.destroyed <= 1);
    const settled = await timed(page);

    // Switched off again: the panel is gone, collection stops, no further timed frames, no panel mutations.
    await page.evaluate(() => { sailQA.RenderResolution.automatic = false; });   // the controller's own timed frames are not the panel's
    await setSwitch(page, false);
    // A request already made when the switch went off still times the next frame; after that nothing does.
    await drive(page, 5);
    await page.waitForFunction(() => window.__timed.created === window.__timed.destroyed);
    const idle = await timed(page);
    await page.evaluate(() => { window.__panelMutations = 0; new MutationObserver(list => { window.__panelMutations += list.length; }).observe(document.querySelector('#telemetry'), {subtree:true, childList:true, characterData:true}); });
    await drive(page, 60);
    assert.deepEqual(await timed(page), idle);
    assert.deepEqual(await page.evaluate(() => [window.__panelMutations, sailQA.Telemetry.enabled, sailQA.Telemetry.state, document.querySelector('#telemetry').hidden]), [0, false, null, true]);
    assert.equal(await page.evaluate(() => localStorage.getItem('lone-sail.telemetry')), '0');
    assert.deepEqual(errors, []);
    console.log('Off: no panel, no samples, no timed frames. On: chip, four cards, clear of the HUD, JSON matches the schema and holds no position or save; quality, pause and resize keep the pairing.');
  } finally { await context.close(); }
}

async function viaAddress(browser) {
  const {context, page, errors} = await open(browser, {query:'telemetry=1'});
  try {
    assert.equal(await page.evaluate(() => [document.getElementById('telemetry-toggle').checked, sailQA.Telemetry.enabled, localStorage.getItem('lone-sail.telemetry')]).then(String), 'true,true,');
    await drive(page, 60);
    assert.match(await page.locator('.telemetry-compact').textContent(), /^\d+ FPS/);
    assert.deepEqual(errors, []);
    console.log('?telemetry=1 turns the panel on for the page without writing the saved setting.');
  } finally { await context.close(); }
}

// The faint word at the top right is the same saved setting as the manual's checkbox: it turns the panel on and off, survives a
// reload, follows the checkbox, and keeps clear of the other HUD elements, at a desktop and a phone size.
async function cornerSwitch(browser, size) {
  const {context, page, errors} = await open(browser, {size});
  try {
    const corner = page.locator('#telemetry-corner'), state = () => page.evaluate(() => ({on:sailQA.Telemetry.enabled, panel:!!document.querySelector('#telemetry:not([hidden])'),
      box:document.getElementById('telemetry-toggle').checked, pressed:document.getElementById('telemetry-corner').getAttribute('aria-pressed'), saved:localStorage.getItem('lone-sail.telemetry')}));
    assert.equal(await corner.getAttribute('aria-label'), 'Performance diagnostics');
    assert.equal(await corner.innerText(), 'Perf');
    assert.equal(await corner.evaluate(node => node.tagName), 'BUTTON');
    assert.deepEqual(await state(), {on:false, panel:false, box:false, pressed:'false', saved:null});
    const overlaps = () => page.evaluate(() => {
      const box = selector => { const node = document.querySelector(selector); const r = node?.getBoundingClientRect(); return r && r.width && r.height ? r : null; };
      const mine = box('#telemetry-corner');
      return ['#masthead', '#compass', '#actions', '#instruments', '#sail-trim', '#sail-orders'].filter(selector => {
        const r = box(selector);
        return r && r.left < mine.right && r.right > mine.left && r.top < mine.bottom && r.bottom > mine.top;
      });
    });
    assert.deepEqual(await overlaps(), []);
    await corner.click();
    assert.deepEqual(await state(), {on:true, panel:true, box:true, pressed:'true', saved:'1'});
    assert.deepEqual(await overlaps(), []);
    await page.reload();
    await page.waitForFunction(() => window.sailQA?.rendererReady, null, {timeout:180000});
    assert.deepEqual(await state(), {on:true, panel:true, box:true, pressed:'true', saved:'1'}, 'the choice survives a reload');
    await corner.click();
    assert.deepEqual(await state(), {on:false, panel:false, box:false, pressed:'false', saved:'0'});
    await setSwitch(page, true);
    assert.equal((await state()).pressed, 'true', 'the corner follows the manual checkbox');
    await setSwitch(page, false);
    assert.deepEqual(await state(), {on:false, panel:false, box:false, pressed:'false', saved:'0'});
    assert.deepEqual(errors, []);
    console.log(`The corner word turns the panel on and off at ${size.width}×${size.height}, persists, follows the checkbox and overlaps nothing.`);
  } finally { await context.close(); }
}

// A failure notice copies a report that needs neither the panel nor a running voyage.
async function failureNotice(browser) {
  const {context, page, errors} = await open(browser);
  try {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.evaluate(() => window.LoneSailCover.showError('测试失败', new Error('smoke failure')));
    await page.getByRole('button', {name:'复制诊断报告'}).click();
    await page.waitForFunction(() => document.getElementById('err-report').textContent.startsWith('已复制'));
    const report = JSON.parse(await page.evaluate(() => navigator.clipboard.readText()));
    assert.equal(report.schema, 'lonelysail-failure/1');
    assert.equal(report.message, '测试失败');
    assert.match(report.cause, /smoke failure/);
    assert.ok(report.graphics.webgpu && report.graphics.adapter.features.length > 0, JSON.stringify(report.graphics));
    assert.ok(report.clientHints?.fullVersionList?.length > 0, 'client hints');
    assert.equal(report.game.schema, 'lonelysail-telemetry/5', 'the game adds its baseline report with the panel off');
    assert.ok(report.game.resources.textures.count > 10 && report.game.context.ship);
    const seen = [];
    JSON.stringify(report, (key, value) => { seen.push(key); return value; });
    assert.deepEqual(seen.filter(key => forbiddenKeys.has(key)), [], 'the failure report names a position or save field');
    assert.deepEqual(errors, []);
    console.log('A failure notice copies its own report: the error, the browser, what WebGPU offered and the game baseline.');
  } finally { await context.close(); }
}

// The panel was left expanded last time, so it builds its full report while the game is still loading.
const leftExpanded = () => localStorage.setItem('lone-sail.telemetry-open', '1');
async function withoutTimestamps(browser) {
  const {context, page, errors} = await open(browser, {query:'telemetry=1', init:[withoutTimestampQuery, countTimedFrames, leftExpanded]});
  try {
    assert.equal(await page.evaluate(() => sailQA.canTimeFrames), false);
    await drive(page, 90);
    assert.match(await page.locator('.telemetry-compact').textContent(), /GPU N\/A ms$/);
    assert.equal(await page.locator('.telemetry-ctl').getAttribute('aria-expanded'), 'true');
    const text = await page.locator('.telemetry-body').innerText();
    assert.match(text, /GPU frame time\s*N\/A\s*No timestamp-query support/);
    assert.deepEqual(await page.locator('.pass-row:visible').count(), 0);
    assert.deepEqual(await timed(page), {created:0, destroyed:0});
    validate(JSON.parse(await page.evaluate(() => sailQA.reportText())), {gpu:false});
    // CPU figures stay honest: the submit time is labelled as CPU and is not presented as GPU time.
    assert.match(text, /Draw submission p95 [\d.]+ \(CPU, not GPU\)/);
    assert.deepEqual(errors, []);
    console.log('Without timestamp-query every GPU figure is N/A, no frame is timed, CPU figures remain.');
  } finally { await context.close(); }
}

// Serves the single file so a reload is an ordinary navigation to the same origin.
async function serve() {
  const html = await fs.readFile(game, 'utf8');
  const server = http.createServer((request, response) => {
    if (new URL(request.url, 'http://localhost').pathname !== '/') return response.writeHead(404).end();
    response.writeHead(200, {'Content-Type':'text/html;charset=utf-8', 'Cache-Control':'no-store'}).end(html);
  });
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
  return {origin:'http://127.0.0.1:' + server.address().port + '/', close:() => new Promise(resolve => server.close(resolve))};
}
// A real device loss, as tools/renderer-recovery-smoke.cjs induces it. Chrome stops offering an adapter after two GPU
// crashes in a browser, so this check has a browser of its own.
async function deviceLoss() {
  const browser = await launchBrowser({args:webgpuArgs()}), site = await serve();
  try {
    const gpu = await browser.newBrowserCDPSession();
    const page = await browser.newPage({viewport:{width:1100, height:640}});
    await page.goto(site.origin + '?seed=154&telemetry=1');
    await page.waitForFunction(() => !!window.sailQA?.rendererReady);
    await page.locator('#launch').click();
    await page.waitForFunction(() => sailQA.bootRoot.dataset.boot === 'ready' && sailQA.S.simT > 3 && sailQA.Telemetry.state.interval.size > 90);
    const before = await page.evaluate(() => JSON.parse(sailQA.reportText()).frame.intervalMs.count);
    assert.ok(before > 90);
    await Promise.all([page.waitForEvent('load'), gpu.send('Browser.crashGpuProcess')]);
    await page.waitForFunction(() => window.sailQA?.rendererReady && sailQA.scenePresented && sailQA.Telemetry.enabled);
    // The reloaded page is in safe mode, collection starts again, and the snapshot taken at the loss is still there.
    assert.match(await page.locator('.telemetry-compact').textContent(), / · Previous interruption recorded$/);
    await page.locator('.telemetry-ctl').click();
    await page.waitForFunction(() => document.querySelector('.telemetry-previous')?.hidden === false);
    const after = await page.evaluate(() => ({url:location.search, report:JSON.parse(sailQA.reportText()), line:document.querySelector('.telemetry-previous')?.hidden}));
    assert.equal(after.url.includes('graphics=safe') && after.url.includes('telemetry=1'), true, after.url);
    assert.equal(after.line, false, 'the panel shows the previous snapshot');
    const previous = after.report.previousSession;
    assert.ok(previous && previous.frame.count > 0 && previous.events.some(event => event.kind === 'device-lost'), JSON.stringify(previous));
    assert.ok(previous.frame.count <= before + 120, 'the snapshot is the old page window, not the new one');
    assert.ok(JSON.stringify(previous).length < 8000, 'the snapshot is compact');
    validate(after.report, {gpu:after.report.backend.timestampQuery});
    assert.equal(after.report.stability.safeModeCause, 'device lost');
    assert.ok(after.report.stability.lastDeviceLoss.reason !== undefined && after.report.stability.lastDeviceLoss.internal[0] > 0, JSON.stringify(after.report.stability));
    console.log('A device loss keeps a compact snapshot (' + previous.frame.count + ' frames, ' + previous.events.length + ' events) that the safe-mode page shows and exports.');
  } finally { await browser.close(); await site.close(); }
}

(async () => {
  const browser = await launchBrowser({args:webgpuArgs()});
  try {
    await switchAndPanel(browser);
    await viaAddress(browser);
    await withoutTimestamps(browser);
    await failureNotice(browser);
    await cornerSwitch(browser, {width:1280, height:720});
    await cornerSwitch(browser, {width:390, height:844});
  } finally { await browser.close(); }
  await deviceLoss();
})().catch(error => { console.error(error); process.exitCode = 1; });
