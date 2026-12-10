'use strict';
/* What each pass of the frame costs on the GPU, and what the frame costs as a whole.
   node tools/webgpu/pass-cost.cjs [--scenes=calm,harbour,storm-night] [--sizes=2560x1440] [--quality=high] [--pairs=12] [--frames=20] [--programs] [--file=<game.html>]
   The frame is held still (tools/webgpu/compare.cjs installTimer) and drawn in back-to-back batches, so the GPU stays busy and
   the wall-clock time of a batch is GPU throughput; pass timestamps cannot rank passes, because on Apple GPUs the begin/end stamps
   of consecutive passes overlap, and a pass emptied of its draws ends before the passes it overlaps. A variant batch is the same
   frame with the draws of every pass of one label dropped (the pass still clears, stores and resolves). Batches alternate ABBA;
   a pass's share is the median over pairs of 1 − variant/reference, and its milliseconds that share of the frame time
   (the median of the reference batches within 6% of the fastest).
   --programs also skips each program within each pass on its own ("sky@scene").
   A skipped pass also spares later passes the work on its pixels, so costs overlap a little: compare them within one
   configuration, don't add them up. The CPU side of a frame (callback and submission) comes from tools/performance-baseline.cjs. */
const {launchBrowser} = require('../browser.cjs');
const {acquireGpuLock} = require('../gpu-lock.cjs');
const {qaGamePath} = require('../qa-build.cjs');
const {webgpuArgs, finishCoastWork} = require('./run.cjs');
const {open, installMigration, settle, installTimer, median} = require('./compare.cjs');

const option = (name, fallback) => { const arg = process.argv.find(arg => arg.startsWith('--' + name + '=')); return arg ? arg.slice(name.length + 3) : fallback; };

// Runs in the page: draws are dropped when window.__skip names their pass ("scene") or their program in that pass
// ("sky@scene"). While window.__seen is a Set, every program@pass drawn is added to it.
function installSkip() {
  const begin = GPUCommandEncoder.prototype.beginRenderPass;
  GPUCommandEncoder.prototype.beginRenderPass = function(descriptor) {
    const pass = begin.call(this, descriptor);
    pass.__label = descriptor.label;
    return pass;
  };
  const setPipeline = GPURenderPassEncoder.prototype.setPipeline;
  GPURenderPassEncoder.prototype.setPipeline = function(pipeline) { this.__program = pipeline.label + '@' + this.__label; return setPipeline.call(this, pipeline); };
  for (const name of ['draw', 'drawIndexed', 'drawIndirect', 'drawIndexedIndirect']) {
    const draw = GPURenderPassEncoder.prototype[name];
    GPURenderPassEncoder.prototype[name] = function(...args) {
      window.__seen?.add(this.__program);
      if (this.__label !== window.__skip && this.__program !== window.__skip) draw.apply(this, args);
    };
  }
}

async function main() {
  const scenes = option('scenes', 'calm,harbour,storm-night').split(','), sizes = option('sizes', '2560x1440').split(',').map(s => s.split('x').map(Number));
  const quality = {high:1, medium:.9, low:.5}[option('quality', 'high')], pairs = +option('pairs', 12), frames = +option('frames', 20);
  const programs = process.argv.includes('--programs'), file = option('file', null) ?? qaGamePath(), lock = acquireGpuLock('pass-cost');
  const browser = await launchBrowser({args:webgpuArgs()});
  const report = [];
  try {
    for (const scene of scenes) for (const [width, height] of sizes) {
      lock.touch();
      const {context, page} = await open(browser, file, scene, quality, width, height, installMigration);
      await page.evaluate(installSkip);
      await page.evaluate(finishCoastWork);
      await page.evaluate(settle, 90);
      await page.evaluate(finishCoastWork);
      await page.evaluate(installTimer);
      const setup = await page.evaluate(async programs => {
        const timed = sailQA.timeNextFrame();
        window.__seen = new Set(); window.__draw(1);
        const {passes} = await timed, seen = [...window.__seen];
        window.__seen = null;
        return {labels:[...new Set(passes.map(p => p.label)), ...(programs ? seen : [])], canvas:[sailQA.RT.w, sailQA.RT.h], samples:sailQA.RT.ms ? 4 : 1,
          tier:Object.keys(sailQA.renderProfiles).find(key => sailQA.renderProfiles[key] === sailQA.RT.profile)};
      }, programs);
      const time = skip => page.evaluate(async ([skip, n]) => { window.__skip = skip; try { return await window.__time(n); } finally { window.__skip = null; } }, [skip, frames]);
      const reference = [], variants = Object.fromEntries(setup.labels.map(label => [label, []]));
      for (let i = 0; i < pairs; i++) {
        for (const label of setup.labels) {
          const order = i % 2 ? [label, null] : [null, label], ms = {};
          for (const skip of order) ms[skip ?? ''] = await time(skip);
          reference.push(ms['']);
          variants[label].push([ms[''], ms[label]]);
        }
        lock.touch();
      }
      // Load from other processes drifts over minutes; a pair is a few hundred milliseconds, so the ratio within each pair
      // survives it where absolute times don't. The frame time is taken from the quiet references.
      const fastest = Math.min(...reference), quiet = ms => ms <= fastest * 1.06, frameMs = median(reference.filter(quiet));
      const passes = setup.labels.map(label => {
        const share = median(variants[label].map(([a, b]) => 1 - b / a));
        return {label, share, savedMs:share * frameMs, quietPairs:variants[label].filter(([ms]) => quiet(ms)).length};
      }).sort((a, b) => b.share - a.share);
      const run = {scene, width, height, ...setup, framesPerBatch:frames, frameMs, fastestMs:fastest, quietReferences:reference.filter(quiet).length, references:reference.length, passes};
      report.push(run);
      console.log(`${scene} ${setup.tier} ${setup.canvas.join('×')} ×${setup.samples}: frame ${frameMs.toFixed(2)} ms (${run.quietReferences}/${reference.length} quiet references)`);
      for (const p of passes) console.log(`  ${p.label.padEnd(24)} ${p.savedMs.toFixed(2).padStart(6)} ms ${(100 * p.share).toFixed(1).padStart(5)}%  (${p.quietPairs}/${pairs} quiet)`);
      await context.close();
    }
  } finally { await browser.close(); lock.release(); }
  if (option('output')) require('node:fs').writeFileSync(option('output'), JSON.stringify(report, null, 1) + '\n');
}
main().catch(e => { console.error(e); process.exitCode = 1; });
