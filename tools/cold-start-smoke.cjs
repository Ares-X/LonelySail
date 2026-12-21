// A cold shader cache must not hold the first frame back for the sleeper: its pipelines take 10 to 14 s each to
// compile (the rest of the game, 2.5 s together), so they compile after the first frame, and drawVeils skips the
// sleeper until they are ready. tools/webgpu/cold-pipeline.cjs makes every WGSL module differ from anything the system
// shader cache has seen, so the compile is cold.
'use strict';
const assert = require('node:assert/strict');
const {pathToFileURL} = require('node:url');
const {qaGamePath} = require('./qa-build.cjs');
const {runBrowserSmoke} = require('./browser.cjs');
const {installProbe} = require('./webgpu/cold-pipeline.cjs');

runBrowserSmoke(async browser=>{
    const page = await browser.newPage({viewport:{width:768, height:432}});
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(installProbe, {token:1 + Math.floor(Math.random() * 4000000), concurrency:0, defer:''});
    await page.goto(pathToFileURL(qaGamePath()).href + '?test&encounter=rlyeh');
    await page.waitForFunction(() => !!window.sailQA?.rendererReady, null, {timeout:240000});
    // The first frame is ready: none of the sleeper has compiled, and frames drawn now do not compile it either.
    const first = await page.evaluate(() => {
      const sleeper = label => /^sleeper in fog/.test(label ?? '');
      for (let i = 0; i < 3; i++) { sailQA.warm(.2); sailQA.render(); }
      return {sleeperReady:sailQA.sleeperReady, pipelinesMs:Number(document.documentElement.dataset.pipelineMs),
        compiled:coldProbe.pipelines.filter(p => sleeper(p.label) && p.doneAt).length, sync:coldProbe.sync.filter(s => sleeper(s.label)).length};
    });
    assert.deepEqual({ready:first.sleeperReady, compiled:first.compiled, sync:first.sync}, {ready:false, compiled:0, sync:0}, JSON.stringify(first));
    assert.ok(first.pipelinesMs < 8000, 'the first frame waited for ' + first.pipelinesMs + ' ms of pipelines');
    // Then the background compile finishes and the sleeper is drawn, still without a synchronous compile.
    await page.waitForFunction(() => window.sailQA.sleeperReady, null, {timeout:240000});
    // The depth query completes asynchronously. The silent prelude then runs on
    // the audio wall clock, which warm() does not advance.
    await page.waitForFunction(() => {
      sailQA.step(1/30);
      sailQA.render();
      return sailQA.Snd.quietLatched && !sailQA.ElderGaze.quiet;
    });
    const drawn = await page.evaluate(() => {
      for (let i = 0; i < 50; i++) { sailQA.warm(.2); sailQA.render(); }
      return {seen:sailQA.ElderGaze.visible === sailQA.sleeperBank, level:sailQA.ElderGaze.level,
        sync:coldProbe.sync.filter(s => /^sleeper in fog/.test(s.label ?? '')).length};
    });
    assert.ok(drawn.seen && drawn.level > .8 && drawn.sync === 0, JSON.stringify(drawn));
    assert.deepEqual(errors, []);
    console.log('cold start without the sleeper: ok', JSON.stringify({first, drawn}));
});
