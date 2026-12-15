'use strict';

// Opens the migration branch's diagnostic build under WebGPU, reports page errors and
// device validation errors, and saves a screenshot of the canvas.
//   node tools/webgpu/run.cjs [--scene=calm|storm-night] [--quality=high] [--size=1280x720] [--out=output/webgpu/run.png]
//     [--eval=JS] before the frames settle (set the hour, say), [--final=JS] after them, then one more frame is drawn (trigger a lightning strike)
const path = require('node:path');
const {launchBrowser, defaultBrowserArgs} = require('../browser.cjs');
const scenes = require('../performance-scenes.cjs');
const {qaGamePath} = require('../qa-build.cjs');

const option = (name, fallback) => (process.argv.find(arg => arg.startsWith('--' + name + '=')) || '').slice(name.length + 3) || fallback;
const webgpuArgs = () => [...defaultBrowserArgs(), '--enable-unsafe-webgpu', '--enable-features=Vulkan'];

async function openVoyage(browser, {scene, quality, width, height, game = qaGamePath()}) {
  const tier = {high:1, medium:.9, low:.7}[quality];
  const context = await browser.newContext({viewport:{width, height}, deviceScaleFactor:1});
  const page = await context.newPage(), errors = [];
  page.on('pageerror', error => errors.push(String(error.stack || error)));
  page.on('console', message => { if (/error|warning/.test(message.type())) errors.push(message.type() + ': ' + message.text()); });
  await page.addInitScript(scenes.seedGame, scenes.captureSeed);
  const o = {width, height, dpr:1, renderScale:1, quality:tier, file:game};
  await page.goto(scenes.gameURL(o, scene.replace(/-night$/, ''), true), {timeout:120000});
  await page.waitForFunction(() => window.sailQA?.rendererReady || document.documentElement.dataset.boot === 'error', null, {timeout:180000});
  return {context, page, errors, o};
}

// Coast tiles, scenery and the refracted-swell fields are baked in idle slices of wall-clock time,
// and each swell field fades in over a second of simulation from the moment its bake ends. The polar and
// glacier shelf meshes also morph between detail levels at a rate set by the wall-clock time between frames
// (polarSceneryView), so a held frame is only reproducible once every such view has reached its goal level.
// A view left out of the frame (beyond fog or range) keeps its level until it is drawn again, so only the views the
// latest sailQA.render() drew count. Let all of it finish before the steps that both sides must take identically;
// leaves window.__coastPending.
async function finishCoastWork() {
  const deadline = performance.now() + 90000;
  if (!window.__coastPending) {
    const render = sailQA.render;
    sailQA.render = function(...args) { window.__coastDrawnAt = performance.now(); return render.apply(this, args); };
  }
  const pending = window.__coastPending = () => sailQA.pendingCoastalTiles.size + sailQA.pendingScenery.size + sailQA.pendingGroves.size + sailQA.ShorePropagation.jobs.length +
    [...sailQA.nearbyScenery.values()].filter(({view}) => view && view.level !== view.goal && view.time >= window.__coastDrawnAt).length;
  for (;;) {
    sailQA.render();
    if (!pending()) return;
    if (performance.now() > deadline) throw Error('Coast work did not finish');
    await new Promise(resolve => setTimeout(resolve, 30));
  }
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
      // "storm-night" is the scene "storm" with the ship's clock at 23:00.
      await scenes.configureScene(page, o, scene.replace(/-night$/, ''));
      if (scene.endsWith('-night')) await page.evaluate(() => { sailQA.Weather.hour = 23; sailQA.Weather.hourTgt = null; });
      const settle = frames => page.evaluate(async frames => {
        const faults = [];
        sailQA.device.onuncapturederror = event => faults.push(event.error.message.slice(0, 1200));
        for (let i = 0; i < frames; i++) { sailQA.step(1 / 30); sailQA.render(); }
        await sailQA.device.queue.onSubmittedWorkDone();
        return faults.slice(0, 6);
      }, frames);
      const pending = () => page.evaluate(() => window.__coastPending());
      if (option('eval')) await page.evaluate(option('eval'));
      await page.evaluate(finishCoastWork);
      state.frames = await settle(60);
      // Sailing on brings new coast into range: finish that too, then let its swell fields fade in.
      while (await pending()) { await page.evaluate(finishCoastWork); state.frames.push(...await settle(45)); }
      if (option('final')) {
        await page.evaluate(option('final'));
        state.frames.push(...await page.evaluate(async () => {
          const faults = [];
          sailQA.device.onuncapturederror = event => faults.push(event.error.message.slice(0, 1200));
          sailQA.render();
          await sailQA.device.queue.onSubmittedWorkDone();
          return faults;
        }));
      }
      await page.locator('#c').screenshot({path:out});
    }
    console.log(JSON.stringify(state, null, 1));
    console.log(errors.slice(0, 12).join('\n---\n'));
  } finally { await browser.close(); }
}

if (require.main === module) main().catch(error => { console.error(error); process.exitCode = 1; });
module.exports = {finishCoastWork, openVoyage, webgpuArgs};
