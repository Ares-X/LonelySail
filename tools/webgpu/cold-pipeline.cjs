'use strict';

// Cold-start measurement of the WebGPU pipeline compile at boot. Diagnostic only; never bundled, does not touch src/.
//   node tools/webgpu/cold-pipeline.cjs [--target=offline|web|<https url>] [--state=cold|warm|real] [--runs=3]
//     [--concurrency=N] [--defer=regex]
// Cold: every run starts in a fresh browser profile, and every WGSL module the page creates has one float literal in its
// text moved by a few ulps (random per run, same value for every module of the run), so the generated Metal source
// differs from anything the system shader cache has seen. Warm: a priming run with a fixed token, then --runs runs with
// the same token. Real: the texts as shipped (whatever the machine already has cached). --concurrency=N makes the page
// issue at most N createRenderPipelineAsync calls at a time (an experiment: shows whether 110 concurrent compiles slow
// each other); --defer=regex: programs whose vertex-module label matches resolve at once with a stand-in and compile after the first frame (sleeper, say). Prints one JSON object per run and a summary table. Holds the GPU lock while it runs.
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const {acquireGpuLock} = require('../gpu-lock.cjs');
const {renderBuild} = require('../build-game.cjs');
const {launchBrowser} = require('../browser.cjs');

const option = (name, fallback) => (process.argv.find(arg => arg.startsWith('--' + name + '=')) || '').slice(name.length + 3) || fallback;
const target = option('target', 'web'), state = option('state', 'cold'), runs = Number(option('runs', 3)), concurrency = Number(option('concurrency', 0));
const types = {'.html':'text/html; charset=utf-8', '.js':'text/javascript', '.jpg':'image/jpeg', '.webp':'image/webp', '.png':'image/png',
  '.woff2':'font/woff2', '.mp3':'audio/mpeg', '.mp4':'video/mp4', '.glb':'model/gltf-binary', '.svg':'image/svg+xml'};

// Runs inside the page before any script. cfg: {token (0 = leave the text alone), concurrency}.
function installProbe(cfg) {
  const m = window.coldProbe = {modules:0, changed:0, pipelines:[], sync:[], progress:[], long:[], marks:{}, label:new WeakMap()};
  const mark = name => { m.marks[name] ??= performance.now(); };
  // 1 + k * 2^-23: one float32 literal of the module becomes a different constant, which survives Tint's folding.
  const bump = code => {
    if (!cfg.token) return code;
    const at = code.indexOf('fn ');
    const body = code.slice(at);
    const hit = /(^|[^\w.])1f(?![\w.])/.exec(body);
    if (!hit) return code;
    m.changed++;
    const literal = (1 + cfg.token * 2 ** -23).toFixed(9) + 'f';
    return code.slice(0, at) + body.slice(0, hit.index + hit[1].length) + literal + body.slice(hit.index + hit[1].length + 2);
  };
  const createModule = GPUDevice.prototype.createShaderModule;
  GPUDevice.prototype.createShaderModule = function(descriptor) {
    m.modules++;
    const module = createModule.call(this, {...descriptor, code:bump(descriptor.code)});
    m.label.set(module, descriptor.label);
    return module;
  };
  let inflight = 0;
  const waiting = [];
  const createAsync = GPUDevice.prototype.createRenderPipelineAsync;
  const issue = (device, descriptor, resolve, reject) => {
    inflight++;
    const record = {label:descriptor.vertex?.module && m.label.get(descriptor.vertex.module), issuedAt:performance.now(), inflight};
    m.pipelines.push(record);
    mark('firstIssue');
    createAsync.call(device, descriptor).then(pipeline => {
      record.doneAt = performance.now();
      inflight--;
      const next = waiting.shift();
      if (next) issue(...next);
      resolve(pipeline);
    }, error => { inflight--; reject(error); });
  };
  const defer = cfg.defer && new RegExp(cfg.defer);
  GPUDevice.prototype.createRenderPipelineAsync = function(descriptor) {
    // --defer=regex: matching programs resolve at once with a stand-in (never drawn in this run) and compile for real after the first frame.
    if (defer && defer.test(m.label.get(descriptor.vertex?.module) ?? '') && !m.marks.pipelinesReady) {
      const device = this;
      const later = setInterval(() => { if (m.marks.ready) { clearInterval(later); new Promise((resolve, reject) => issue(device, descriptor, resolve, reject)); } }, 100);
      return Promise.resolve({});
    }
    return new Promise((resolve, reject) => {
      if (cfg.concurrency && inflight >= cfg.concurrency) waiting.push([this, descriptor, resolve, reject]);
      else issue(this, descriptor, resolve, reject);
    });
  };
  const createSync = GPUDevice.prototype.createRenderPipeline;
  GPUDevice.prototype.createRenderPipeline = function(descriptor) {
    const t = performance.now();
    try { return createSync.call(this, descriptor); }
    finally { m.sync.push({label:m.label.get(descriptor.vertex?.module), at:t, ms:performance.now() - t}); }
  };
  new MutationObserver(() => {
    const root = document.documentElement;
    if (root.dataset.pipelineMs) mark('pipelinesReady');
    if (root.hasAttribute('data-scene-presented')) mark('sceneSubmitted');
    if (root.dataset.boot === 'ready') mark('ready');
  }).observe(document, {subtree:true, attributes:true, attributeFilter:['data-pipeline-ms', 'data-scene-presented', 'data-boot']});
  new PerformanceObserver(list => { for (const e of list.getEntries()) m.long.push({at:e.startTime, ms:e.duration}); }).observe({type:'longtask', buffered:true});
  let last = '';
  setInterval(() => {
    const read = id => document.getElementById(id)?.textContent?.trim() ?? '';
    const bar = document.getElementById('boot-progress');
    const line = [read('boot-status'), read('boot-percent'), bar?.hasAttribute('value') ? Math.round(bar.value / (bar.max || 1) * 100) + '%bar' : 'indeterminate'].join(' | ');
    if (line !== last) { last = line; m.progress.push({at:performance.now(), line}); }
  }, 50);
}

async function serve(files) {
  const server = http.createServer((request, response) => {
    const key = new URL(request.url, 'http://localhost').pathname.slice(1) || 'index.html';
    if (!files.has(key)) return response.writeHead(404).end();
    response.writeHead(200, {'Content-Type':types[path.extname(key)] || 'application/octet-stream', 'Cache-Control':'no-store'}).end(files.get(key));
  });
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
  return {url:'http://127.0.0.1:' + server.address().port, close:() => { server.close(); server.closeAllConnections(); }};
}

const quantile = (sorted, q) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))];

async function sample(url, token) {
  const browser = await launchBrowser({headless:true});
  try {
    const page = await browser.newPage({viewport:{width:960, height:600}, serviceWorkers:'block'});
    const bad = [];
    page.on('pageerror', error => bad.push(error.message));
    if (/^http:\/\/127/.test(url)) await page.route('**/*', route => route.request().url().startsWith(new URL(url).origin + '/') || /^(data|blob):/.test(route.request().url()) ? route.continue() : route.abort());
    await page.addInitScript(installProbe, {token, concurrency, defer:option('defer', '')});
    await page.goto(url, {waitUntil:'commit'});
    await page.locator('html:is([data-boot=ready],[data-boot=error])').waitFor({state:'attached', timeout:240000});
    // The other tier's background compile starts right after the first frame; give it time to finish.
    await page.waitForFunction(() => { const p = window.coldProbe.pipelines; return performance.now() - window.coldProbe.marks.ready > 8000 && p.every(x => x.doneAt); }, null, {timeout:60000, polling:250}).catch(async error => { console.error(await page.evaluate(() => JSON.stringify({now:performance.now(), marks:window.coldProbe.marks, open:window.coldProbe.pipelines.filter(x => !x.doneAt)}))); throw error; });
    return await page.evaluate(() => {
      const m = window.coldProbe, root = document.documentElement;
      return {boot:root.dataset.boot, pipelineMs:Number(root.dataset.pipelineMs), marks:m.marks, modules:m.modules, changed:m.changed,
        pipelines:m.pipelines.map(p => ({label:p.label, issuedAt:p.issuedAt, doneAt:p.doneAt, inflight:p.inflight})), sync:m.sync, progress:m.progress, long:m.long};
    }).then(r => ({...r, errors:bad}));
  } finally { await browser.close(); }
}

function summarize(r) {
  const ready = r.marks.pipelinesReady, first = r.marks.firstIssue;
  const done = r.pipelines.filter(p => p.doneAt);
  const startup = done.filter(p => p.issuedAt < ready - 10), background = done.filter(p => p.issuedAt >= ready - 10);
  const dur = p => p.doneAt - p.issuedAt;
  const byLabel = new Map();
  for (const p of done) { const e = byLabel.get(p.label) ?? {label:p.label, n:0, total:0, max:0}; e.n++; e.total += dur(p); e.max = Math.max(e.max, dur(p)); byLabel.set(p.label, e); }
  const perPipeline = done.map(dur).sort((a, b) => a - b);
  const span = list => list.length ? Math.max(...list.map(p => p.doneAt)) - Math.min(...list.map(p => p.issuedAt)) : 0;
  const longBefore = r.long.filter(l => l.at < (r.marks.ready ?? Infinity)), maxLong = longBefore.reduce((a, l) => Math.max(a, l.ms), 0);
  return {
    pipelineMs:r.pipelineMs, readyMs:Math.round(r.marks.ready), firstIssueMs:Math.round(first), pipelinesReadyAtMs:Math.round(ready),
    modules:r.modules, modulesChanged:r.changed, asyncPipelines:r.pipelines.length, startupPipelines:startup.length, backgroundPipelines:background.length,
    startupSpanMs:Math.round(span(startup)), backgroundSpanMs:Math.round(span(background)),
    backgroundIssuedBeforeReadyMs:background.length ? Math.round(r.marks.ready - Math.min(...background.map(p => p.issuedAt))) : null,
    syncPipelines:r.sync.length, syncMs:Math.round(r.sync.reduce((a, s) => a + s.ms, 0)),
    pipelineMsPerPipeline:{p50:Math.round(quantile(perPipeline, .5)), p90:Math.round(quantile(perPipeline, .9)), max:Math.round(perPipeline.at(-1)), sum:Math.round(perPipeline.reduce((a, b) => a + b, 0))},
    maxInflight:Math.max(0, ...r.pipelines.map(p => p.inflight)),
    slowest:[...byLabel.values()].sort((a, b) => b.max - a.max).slice(0, 15).map(e => ({label:e.label, n:e.n, maxMs:Math.round(e.max), totalMs:Math.round(e.total)})),
    longestMainThreadBlockMs:Math.round(maxLong), longTasksBeforeReady:longBefore.length,
    progress:r.progress.map(p => [Math.round(p.at), p.line]), errors:r.errors
  };
}

async function main() {
  const gpu = acquireGpuLock('cold-pipeline');
  let server = null, url = target;
  const out = [];
  try {
    if (target === 'web' || target === 'offline') {
      const files = renderBuild(true, {previewWebsite:false});
      if (target === 'web') { server = await serve(files); url = server.url + '/'; }
      else {
        const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'cold-pipeline-'));
        fs.writeFileSync(path.join(dir, 'lonelysail.html'), files.get('download/lonelysail.html'));
        url = 'file://' + path.join(dir, 'lonelysail.html');
        process.on('exit', () => fs.rmSync(dir, {recursive:true, force:true}));
      }
    }
    const fixed = 1 + Math.floor(Math.random() * 4000000);
    if (state === 'warm') await sample(url, fixed);
    for (let i = 0; i < runs; i++) {
      gpu.touch();
      const token = state === 'cold' ? 1 + Math.floor(Math.random() * 4000000) : state === 'warm' ? fixed : 0;
      const result = summarize(await sample(url, token));
      out.push(result);
      console.log(JSON.stringify({target, state, concurrency, run:i + 1, token, ...result}));
    }
    console.table(out.map(r => ({pipelineMs:r.pipelineMs, readyMs:r.readyMs, startup:r.startupPipelines, background:r.backgroundPipelines, bgOverlapBeforeReady:r.backgroundIssuedBeforeReadyMs, p50:r.pipelineMsPerPipeline.p50, max:r.pipelineMsPerPipeline.max, longestBlock:r.longestMainThreadBlockMs, modulesChanged:r.modulesChanged})));
  } finally { server?.close(); gpu.release(); }
}
if (require.main === module) main().catch(error => { console.error(error); process.exitCode = 1; });
module.exports = {installProbe};
