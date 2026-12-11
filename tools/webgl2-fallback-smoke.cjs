// Without WebGPU the game draws with WebGL2 and naga's GLSL of the same WGSL (#600). ?gpu=webgl2 takes that path on a
// browser that has WebGPU: the voyage must start, sail and draw a picture with no WebGL error, and the report must name
// the backend it ran on.
'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {qaGamePath} = require('./qa-build.cjs');
const {launchBrowser} = require('./browser.cjs');
const {ensureUnderway} = require('./fleet-fixture.cjs');

async function main() {
  const file = process.argv[2] || qaGamePath();
  const browser = await launchBrowser();
  try {
    const page = await browser.newPage({viewport:{width:960, height:540}});
    const problems = [];
    page.on('pageerror', error => problems.push(error.message));
    // Chrome reports GL errors as console warnings ("GL_INVALID_OPERATION", "WebGL: INVALID_VALUE").
    page.on('console', message => { if (message.type() === 'error' || /WebGL|GL_INVALID/.test(message.text())) problems.push(message.text()); });
    await page.goto(pathToFileURL(path.resolve(file)).href + '?test&nostart&gpu=webgl2');
    await ensureUnderway(page);
    const backend = await page.evaluate(() => ({api:sailQA.graphics.api, reason:sailQA.graphics.fallbackReason, reported:sailQA.rendererInfo.actual}));
    assert.deepEqual(backend, {api:'webgl2', reason:'网址要求 WebGL2。', reported:'webgl2'});
    // Sail for ten seconds of simulated time, drawing as the game does, with the diagnostics recording the frame graph.
    const sailed = await page.evaluate(() => {
      sailQA.Telemetry.start();
      const from = {x:sailQA.Boat.x, z:sailQA.Boat.z};
      for (let i = 0; i < 600; i++) { sailQA.step(1 / 60); if (i % 10 === 0) sailQA.render(); }
      return Math.hypot(sailQA.Boat.x - from.x, sailQA.Boat.z - from.z);
    });
    assert.ok(sailed > 1, `the boat moved ${sailed.toFixed(2)} m in ten seconds`);
    // The canvas holds a picture: its pixels vary, which a black or cleared frame does not.
    const spread = await page.evaluate(() => {
      sailQA.render();
      const probe = document.createElement('canvas');
      probe.width = 64; probe.height = 36;
      const ctx = probe.getContext('2d');
      ctx.drawImage(sailQA.canvas, 0, 0, 64, 36);
      const {data} = ctx.getImageData(0, 0, 64, 36), luma = [];
      for (let i = 0; i < data.length; i += 4) luma.push(data[i] + data[i + 1] + data[i + 2]);
      return Math.max(...luma) - Math.min(...luma);
    });
    assert.ok(spread > 120, `the frame's brightness spans only ${spread}`);
    // The frame graph describes each pass's attachments as it does on WebGPU.
    const graph = await page.evaluate(() => [...sailQA.Telemetry.state.config.graph.values()]);
    assert.ok(graph.length > 3 && graph.every(pass => pass.colour.every(a => a.loadOp && a.storeOp && a.samples)), JSON.stringify(graph.slice(0, 3)));
    assert.deepEqual(problems, []);
    console.log('webgl2 fallback: ok', JSON.stringify({sailed:+sailed.toFixed(1), spread}));
  } finally { await browser.close(); }
}

main().catch(error => { console.error(error); process.exit(1); });
