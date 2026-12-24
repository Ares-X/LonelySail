/* The website observer draws every passage, at the start, middle and end of its hours and in fair and foul weather, with
   the shader programs its bundle carries (tools/game-runtime.cjs observerPrograms) and nothing else. Runs the built
   website's own observer page in a frame, the way the site does. --report prints the programs the run drew. */
'use strict';
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const {launchBrowser} = require('./browser.cjs');
const {websiteFiles} = require('./build-website.cjs');
const {observerPrograms} = require('./game-runtime.cjs');
const {passages} = require('./website-passages.cjs');
const {webgpuArgs} = require('./webgpu/run.cjs');

const mime = {'.html':'text/html;charset=utf-8', '.js':'text/javascript', '.css':'text/css', '.webp':'image/webp', '.glb':'model/gltf-binary', '.png':'image/png', '.jpg':'image/jpeg'};
const harness = `<!doctype html><meta charset="utf-8"><iframe id="o" src="/observer/" style="width:1280px;height:720px;border:0"></iframe>
<script>window.log=[];addEventListener('message',event=>window.log.push(event.data));
window.post=message=>document.getElementById('o').contentWindow.postMessage(message,location.origin);</script>`;

// Runs in every frame before the page: which programs get drawn, and what the device reports unasked.
function watchDevice() {
  const labels = new WeakMap(), wrap = (prototype, name, replacement) => { const original = prototype[name]; prototype[name] = function (...args) { return replacement.call(this, original, args); }; };
  window.drawnPrograms = new Set();
  window.frameCount = 0;
  window.deviceFaults = [];
  wrap(GPUDevice.prototype, 'createRenderPipeline', function (original, args) { const pipeline = original.apply(this, args); labels.set(pipeline, args[0].label); return pipeline; });
  wrap(GPUDevice.prototype, 'createRenderPipelineAsync', function (original, args) { return original.apply(this, args).then(pipeline => { labels.set(pipeline, args[0].label); return pipeline; }); });
  wrap(GPURenderPassEncoder.prototype, 'setPipeline', function (original, args) { window.drawnPrograms.add(labels.get(args[0])); if (labels.get(args[0]) === 'comp') window.frameCount++; return original.apply(this, args); });
  wrap(GPUAdapter.prototype, 'requestDevice', function (original, args) {
    return original.apply(this, args).then(device => { device.addEventListener('uncapturederror', event => window.deviceFaults.push(event.error.message.slice(0, 600))); return device; });
  });
}

async function main() {
  const files = websiteFiles(false);
  const server = http.createServer((request, response) => {
    const url = decodeURIComponent(request.url.split('?')[0]);
    if (url === '/__harness') { response.setHeader('content-type', 'text/html'); response.end(harness); return; }
    const key = url.slice(1).endsWith('/') || url === '/' ? url.slice(1) + 'index.html' : url.slice(1), body = files.get(key);
    if (body === undefined) { response.statusCode = 404; response.end(); return; }
    response.setHeader('content-type', mime[path.extname(key)] || 'application/octet-stream');
    response.end(body);
  });
  await new Promise(resolve => server.listen(0, resolve));
  const browser = await launchBrowser({args:webgpuArgs()});
  try {
    const page = await (await browser.newContext({viewport:{width:1280, height:720}})).newPage(), problems = [], warnings = [];
    page.on('pageerror', error => problems.push(String(error.message)));
    // The observer reports why it stopped in a console warning, and sends the site only lonelysail:error.
    page.on('console', message => { if (message.type() === 'warning') warnings.push(message.text()); });
    page.on('response', response => { if (response.status() >= 400) problems.push(response.status() + ' ' + response.url()); });
    await page.addInitScript(watchDevice);
    await page.goto('http://localhost:' + server.address().port + '/__harness');
    await page.waitForFunction(() => window.log.some(message => message.type === 'lonelysail:ready' || message.type === 'lonelysail:error'), null, {timeout:60000});
    assert.ok(await page.evaluate(() => window.log.some(message => message.type === 'lonelysail:ready')), 'The observer did not report ready');
    const frame = page.frames().find(candidate => candidate !== page.mainFrame());
    let shown = 0;
    for (const {id, from, to} of passages) {
      for (const hour of [from, (from + to) / 2, to - .25]) {
        for (const weather of [.05, .97]) {
          await page.evaluate(scene => {
            window.firstMessage = window.log.length;
            window.post({type:'lonelysail:scene', ...scene});
            window.post({type:'lonelysail:motion', running:true});
          }, {id, hour:hour % 24, weather, phase:(hour * 7 + weather * 13) % 90});
          await page.waitForFunction(() => window.log.slice(window.firstMessage).some(m => m.type === 'lonelysail:presented' || m.type === 'lonelysail:error'), null, {timeout:30000});
          const outcome = await page.evaluate(() => window.log.slice(window.firstMessage).find(m => m.type === 'lonelysail:presented' || m.type === 'lonelysail:error').type);
          assert.equal(outcome, 'lonelysail:presented', `${id} at ${hour} h, weather ${weather}: ${outcome}\n${warnings.join('\n')}`);
          // Chance events (a strike, a flying fish) need frames to pass: let the scene run for seventy-five more.
          const frames = await frame.evaluate(() => window.frameCount);
          await frame.waitForFunction(count => window.frameCount >= count + 75, frames, {timeout:30000});
          shown++;
        }
      }
    }
    const drawn = await frame.evaluate(() => [...window.drawnPrograms].sort());
    assert.deepEqual(await frame.evaluate(() => window.deviceFaults), [], 'The device reported validation errors');
    assert.deepEqual(problems, [], 'The page reported errors');
    if (process.argv.includes('--report')) console.log(JSON.stringify({drawn, bundled:observerPrograms}));
    console.log(`Drew ${shown} observer scenes with ${drawn.length} shader programs.`);
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
