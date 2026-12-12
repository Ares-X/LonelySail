// Exercise WebGL2 with normal capabilities and with only 8-bit colour targets (#635).
// Both must start a voyage, sail and draw a picture with no WebGL error.
'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {qaGamePath} = require('./qa-build.cjs');
const {launchBrowser} = require('./browser.cjs');
const {ensureUnderway, openBreezeDeparture} = require('./fleet-fixture.cjs');

async function checkVoyage(browser, gameURL, scenario, captureDir) {
  const page = await browser.newPage({viewport:{width:960, height:540}});
  try {
    const problems = [];
    page.on('pageerror', error => problems.push(error.message));
    // Chrome reports GL errors as console warnings ("GL_INVALID_OPERATION", "WebGL: INVALID_VALUE").
    page.on('console', message => { if (message.type() === 'error' || /WebGL|GL_INVALID/.test(message.text())) problems.push(message.text()); });
    if (scenario === 'rgba8') await page.addInitScript(() => {
      // Leave the real WebGL2 context and all other capabilities available.
      const getExtension = WebGL2RenderingContext.prototype.getExtension;
      WebGL2RenderingContext.prototype.getExtension = function (name) {
        if (/^EXT_color_buffer_(float|half_float)$/i.test(name)) return null;
        return getExtension.call(this, name);
      };
    });
    await openBreezeDeparture(page, gameURL);
    await ensureUnderway(page);
    const backend = await page.evaluate(() => ({api:sailQA.graphics.api, reason:sailQA.graphics.fallbackReason, reported:sailQA.rendererInfo.actual}));
    assert.deepEqual(backend, {api:'webgl2', reason:'网址要求 WebGL2。', reported:'webgl2'});
    const {format, floatTargets} = await page.evaluate(() => {
      const gl = sailQA.canvas.getContext('webgl2');
      return {
        format:sailQA.RT.sceneTex.format,
        floatTargets:!!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float')),
      };
    });
    if (scenario === 'rgba8') assert.equal(floatTargets, false);
    assert.equal(format, floatTargets ? 'rgba16float' : 'rgba8unorm');
    // Sail for ten seconds of simulated time, drawing as the game does, with the diagnostics recording the frame graph.
    const sailed = await page.evaluate(() => {
      sailQA.Telemetry.start();
      const from = {x:sailQA.Boat.x, z:sailQA.Boat.z};
      for (let i = 0; i < 600; i++) { sailQA.step(1 / 60); if (i % 10 === 0) sailQA.render(); }
      return Math.hypot(sailQA.Boat.x - from.x, sailQA.Boat.z - from.z);
    });
    assert.ok(sailed > 1, `the boat moved ${sailed.toFixed(2)} m in ten seconds`);
    // The canvas holds a picture: its pixels vary, which a black or cleared frame does not.
    const {spread, seaContrast} = await page.evaluate(() => {
      sailQA.render();
      const probe = document.createElement('canvas');
      probe.width = 64; probe.height = 36;
      const ctx = probe.getContext('2d');
      ctx.drawImage(sailQA.canvas, 0, 0, 64, 36);
      const {data} = ctx.getImageData(0, 0, 64, 36), luma = [];
      for (let i = 0; i < data.length; i += 4) luma.push(data[i] + data[i + 1] + data[i + 2]);
      // At this fixed berth and heading the lower-left patch is open water.
      // Measure across each row so the vertical sky gradient cannot pass for waves.
      let seaContrast = 0;
      for (let y = 21; y < 27; y++) {
        const row = luma.slice(y * probe.width + 5, y * probe.width + 14);
        seaContrast += (Math.max(...row) - Math.min(...row)) / 6;
      }
      return {spread:Math.max(...luma) - Math.min(...luma), seaContrast};
    });
    assert.ok(spread > 120, `the frame's brightness spans only ${spread}`);
    assert.ok(seaContrast > 20, `the open-water patch has only ${seaContrast.toFixed(1)} horizontal contrast`);
    const reportedFormat = await page.evaluate(() => sailQA.rendererInfo.capabilities.sceneColor);
    assert.equal(reportedFormat, floatTargets ? 'RGBA16F' : 'RGBA8');
    // The frame graph describes each pass's attachments as it does on WebGPU.
    const graph = await page.evaluate(() => [...sailQA.Telemetry.state.config.graph.values()]);
    assert.ok(graph.length > 3 && graph.every(pass => pass.colour.every(a => a.loadOp && a.storeOp && a.samples)), JSON.stringify(graph.slice(0, 3)));
    if (captureDir) await page.screenshot({path:path.join(captureDir, scenario + '.png')});
    assert.deepEqual(problems, []);
    console.log('webgl2 fallback: ok', JSON.stringify({scenario, format, sailed:+sailed.toFixed(1), spread, seaContrast:+seaContrast.toFixed(1)}));
  } finally { await page.close(); }
}

async function main() {
  const file = process.argv[2] || qaGamePath();
  const gameURL = pathToFileURL(path.resolve(file)).href + '?test&gpu=webgl2';
  const captureDir = process.env.WEBGL2_FALLBACK_CAPTURE_DIR;
  const browser = await launchBrowser();
  try {
    for (const scenario of ['default', 'rgba8']) await checkVoyage(browser, gameURL, scenario, captureDir);
  } finally { await browser.close(); }
}

main().catch(error => { console.error(error); process.exit(1); });
