'use strict';

// Opens the migration branch's diagnostic build under WebGPU, reports page errors and
// device validation errors, and saves a screenshot of the canvas.
//   node tools/webgpu/run.cjs [--scene=calm] [--quality=high] [--size=1280x720] [--out=output/webgpu/run.png]
const path = require('node:path');
const {launchBrowser, defaultBrowserArgs} = require('../browser.cjs');
const scenes = require('../performance-scenes.cjs');
const {qaGamePath} = require('../qa-build.cjs');

const option = (name, fallback) => (process.argv.find(arg => arg.startsWith('--' + name + '=')) || '').split('=')[1] || fallback;
const webgpuArgs = () => [...defaultBrowserArgs(), '--enable-unsafe-webgpu', '--enable-features=Vulkan'];

async function openVoyage(browser, {scene, quality, width, height, game = qaGamePath()}) {
  const tier = {high:1, medium:.9, low:.7}[quality];
  const context = await browser.newContext({viewport:{width, height}, deviceScaleFactor:1});
  const page = await context.newPage(), errors = [];
  page.on('pageerror', error => errors.push(String(error.stack || error)));
  page.on('console', message => { if (/error|warning/.test(message.type())) errors.push(message.type() + ': ' + message.text()); });
  await page.addInitScript(scenes.seedGame, scenes.captureSeed);
  const o = {width, height, dpr:1, renderScale:1, quality:tier, file:game};
  await page.goto(scenes.gameURL(o, scene, true), {timeout:120000});
  await page.waitForFunction(() => window.sailQA?.rendererReady || document.documentElement.dataset.boot === 'error', null, {timeout:180000});
  return {context, page, errors, o};
}

async function main() {
  const [width, height] = option('size', '1280x720').split('x').map(Number);
  const scene = option('scene', 'calm'), quality = option('quality', 'high'), out = path.resolve(option('out', 'output/webgpu/run.png'));
  const browser = await launchBrowser({args:webgpuArgs()});
  try {
    const {page, errors, o} = await openVoyage(browser, {scene, quality, width, height});
    const state = await page.evaluate(async () => {
      if (!window.sailQA?.rendererReady) return {boot:document.documentElement.dataset.boot, text:document.body.innerText.slice(0, 600)};
      const device = sailQA.device, faults = [];
      device.onuncapturederror = event => faults.push(event.error.message.slice(0, 1200));
      sailQA.render();
      await device.queue.onSubmittedWorkDone();
      return {pipelineMs:document.documentElement.dataset.pipelineMs, faults, adapter:sailQA.rendererInfo.actual};
    });
    if (!state.boot) {
      await scenes.configureScene(page, o, scene);
      state.frames = await page.evaluate(async () => {
        const faults = [];
        sailQA.device.onuncapturederror = event => faults.push(event.error.message.slice(0, 1200));
        for (let i = 0; i < 60; i++) { sailQA.step(1 / 30); sailQA.render(); }
        await sailQA.device.queue.onSubmittedWorkDone();
        return faults.slice(0, 6);
      });
      await page.locator('#c').screenshot({path:out});
    }
    console.log(JSON.stringify(state, null, 1));
    console.log(errors.slice(0, 12).join('\n---\n'));
  } finally { await browser.close(); }
}

if (require.main === module) main().catch(error => { console.error(error); process.exitCode = 1; });
module.exports = {openVoyage, webgpuArgs};
