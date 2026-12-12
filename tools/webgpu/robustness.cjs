'use strict';

// Exercises the three robustness boundaries of the WebGPU build in headless Chrome and prints what happened.
//   node tools/webgpu/robustness.cjs --test=loss|loss-handler|oom|oom-floor|tier-low|tier-switch [--scene=calm] [--quality=high|medium|low]
//     loss          a real device loss: the GPU process is crashed through CDP (Browser.crashGpuProcess)
//     loss-repeat   the same in a tab already in safe mode, which keeps the message and its retry
//     loss-handler  device.destroy(): reported as 'destroyed', which the page must ignore (no halt, no reload)
//     oom           the first scene-target allocation reports out-of-memory (a stand-in for popErrorScope), the retry succeeds
//     oom-floor     every allocation reports out-of-memory: the voyage halts with its message
//     tier-low      pipelines compiled at draw time after the first frames of a low-tier start (expected none)
//     tier-switch   high to low and back at run time: when the new tier is compiled, and whether any frame compiles one at draw time
const {launchBrowser} = require('../browser.cjs');
const {qaGamePath} = require('../qa-build.cjs');
const {openVoyage, webgpuArgs} = require('./run.cjs');

const option = (name, fallback) => (process.argv.find(arg => arg.startsWith('--' + name + '=')) || '').slice(name.length + 3) || fallback;
// A stand-in for popErrorScope in the page: the real scope is popped (the stack stays balanced) and `failures` of its
// answers are replaced by an out-of-memory error. Production code never sees a flag; this is all on the device object.
const failAllocations = failures => {
  const device = sailQA.device, pop = device.popErrorScope.bind(device);
  window.__scopeAnswers = [];
  device.popErrorScope = async () => {
    const real = await pop();
    const forced = failures > 0 && !real;
    if (forced) failures--;
    window.__scopeAnswers.push(forced ? 'forced out-of-memory' : real ? real.constructor.name : 'ok');
    return forced ? {constructor:{name:'GPUOutOfMemoryError'}, message:'forced by the test'} : real;
  };
};
const countLatePipelines = () => {
  const device = sailQA.device, create = device.createRenderPipeline.bind(device);
  window.__latePipelines = [];
  device.createRenderPipeline = descriptor => { window.__latePipelines.push(descriptor.label + ' x' + (descriptor.multisample?.count ?? 1) + ' ' + (descriptor.fragment?.targets.map(t => t.format) ?? []) + ' ' + (descriptor.depthStencil?.format ?? '') + ' buffers ' + JSON.stringify((descriptor.vertex.buffers ?? []).map(b => b.attributes.map(a => a.shaderLocation + a.format.slice(0, 1))) ) + ' blend ' + !!descriptor.fragment?.targets[0]?.blend + ' cull ' + descriptor.primitive.cullMode); return create(descriptor); };
};
const countLatePipelinesAtStart = () => {
  const create = GPUDevice.prototype.createRenderPipeline;
  window.__latePipelines = [];
  window.__lateCounting = false;
  GPUDevice.prototype.createRenderPipeline = function (descriptor) {
    if (window.__lateCounting) window.__latePipelines.push(descriptor.label + ' x' + (descriptor.multisample?.count ?? 1) + ' ' + (descriptor.fragment?.targets.map(t => t.format) ?? []) + ' ' + (descriptor.depthStencil?.format ?? '') + ' buffers ' + JSON.stringify((descriptor.vertex.buffers ?? []).map(b => b.attributes.map(a => a.shaderLocation + a.format.slice(0, 1))) ) + ' blend ' + !!descriptor.fragment?.targets[0]?.blend + ' cull ' + descriptor.primitive.cullMode);
    return create.call(this, descriptor);
  };
};
const frames = (count) => sailQA.step && (async () => {
  for (let i = 0; i < count; i++) { sailQA.step(1 / 30); sailQA.render(); }
  await sailQA.device.queue.onSubmittedWorkDone();
})();
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

async function main() {
  const test = option('test', 'loss'), scene = option('scene', 'calm'), quality = option('quality', 'high');
  const browser = await launchBrowser({args:webgpuArgs()});
  try {
    const {page, errors, context} = await openVoyage(browser, {scene, quality, width:1280, height:720});
    const snapshot = () => page.evaluate(() => ({boot:document.documentElement.dataset.boot, errorText:document.body.innerText.slice(0, 400),
      canvas:[sailQA.canvas.width, sailQA.canvas.height], rt:[sailQA.RT.w, sailQA.RT.h, sailQA.RT.profile && sailQA.RT.profile.sectors, !!sailQA.RT.ms],
      pixelLimit:sailQA.RT.pixelLimit, skipMSAA:sailQA.RT.skipMSAA, scopes:window.__scopeAnswers, late:window.__latePipelines, halted:sailQA.runtimeHalted}));
    if (test === 'loss' || test === 'loss-handler' || test === 'loss-repeat') {
      // A second loss in a safe-mode tab: no automatic restart, the message and the retry stay.
      if (test === 'loss-repeat') {
        await page.goto(page.url() + '&graphics=safe');
        await page.waitForFunction(() => window.sailQA?.rendererReady, null, {timeout:180000});
      }
      await page.evaluate(frames, 5);
      await page.evaluate(() => { window.__reloads = 0; sessionStorage.removeItem('probe'); });
      const before = await snapshot();
      if (test !== 'loss-handler') {
        const session = await browser.newBrowserCDPSession();
        await session.send('Browser.crashGpuProcess');
        await page.waitForFunction(() => document.documentElement.dataset.boot === 'error' || document.querySelector('[role=alert], #boot-error'), null, {timeout:30000}).catch(() => {});
      } else {
        // Stand-in: the page's own device.lost promise cannot be settled from outside, so the handler is reached through
        // the reason the browser would give. device.destroy() would report 'destroyed', which the handler ignores by design.
        await page.evaluate(() => sailQA.device.destroy());
        await sleep(500);
      }
      await sleep(1500);
      console.log(JSON.stringify({test, before, after:await snapshot().catch(error => String(error)), url:page.url()}, null, 1));
    } else if (test === 'oom' || test === 'oom-floor') {
      await page.evaluate(failAllocations, test === 'oom' ? 1 : 1e9);
      await page.evaluate(frames, 3);
      // A different canvas size makes the next resize allocate again.
      await page.setViewportSize({width:1000, height:600});
      await sleep(300);
      const drawn = await page.evaluate(async () => {
        const out = [];
        for (let i = 0; i < 12; i++) { out.push(sailQA.render()); await new Promise(resolve => setTimeout(resolve, 30)); }
        return out;
      });
      console.log(JSON.stringify({test, drawn, after:await snapshot()}, null, 1));
    } else if (test === 'tier-low') {
      // Safe mode starts on the low tier: no multisampling, the pixel cap of the recovery tab.
      await page.addInitScript(countLatePipelinesAtStart);
      await page.goto(page.url() + '&graphics=safe');
      await page.waitForFunction(() => window.sailQA?.rendererReady, null, {timeout:180000});
      await page.evaluate(() => { window.__lateCounting = true; });
      await page.evaluate(frames, 20);
      console.log(JSON.stringify({test, quality, after:await snapshot()}, null, 1));
    } else if (test === 'tier-switch') {
      await page.evaluate(countLatePipelines);
      const log = await page.evaluate(async () => {
        const out = [];
        sailQA.RenderResolution.automatic = false;
        for (const quality of [.7, 1, .7]) {
          sailQA.RT.quality = quality;
          const start = performance.now();
          let rendered = 0, skipped = 0;
          for (let i = 0; i < 400; i++) {
            const changed = sailQA.resize();
            if (sailQA.render()) rendered++; else skipped++;
            if (changed) { out.push({quality, changedAfterMs:Math.round(performance.now() - start), sectors:sailQA.RT.profile.sectors, ms:!!sailQA.RT.ms}); break; }
            await new Promise(resolve => setTimeout(resolve, 5));
          }
          await new Promise(resolve => setTimeout(resolve, 200));
          for (let i = 0; i < 5; i++) { sailQA.render(); await new Promise(resolve => setTimeout(resolve, 20)); }
          out.push({quality, rendered, skipped, sectors:sailQA.RT.profile.sectors, late:window.__latePipelines.splice(0)});
        }
        return out;
      });
      console.log(JSON.stringify({test, log}, null, 1));
    }
    console.log(errors.slice(0, 8).join('\n---\n'));
    await context.close();
  } finally { await browser.close(); }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
