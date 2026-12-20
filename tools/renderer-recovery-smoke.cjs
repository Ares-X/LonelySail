// Exercise the shipped WebGPU entry point's device-loss recovery in an isolated browser profile.
// A real loss is induced by crashing the GPU process through CDP (Browser.crashGpuProcess), as tools/webgpu/robustness.cjs does.
// The page reloads itself once after the first loss; the tool holds that reload request at its own HTTP server so the
// paused state (report, modal, clock, audio, checkpoints) can be read from the document that lost its device.
'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const http = require('node:http');
const path = require('node:path');
const {launchBrowser, defaultBrowserArgs} = require('./browser.cjs');
const game = path.resolve(process.argv[2] || qaGamePath());
const webgpuArgs = () => [...defaultBrowserArgs(), '--enable-unsafe-webgpu', '--enable-features=Vulkan'];

// Serves the game document. Reload requests wait at hold() until release() so a test can inspect the paused page.
// With slowFirst the first document stops before the game scripts until finish() is called.
async function serve(slowFirst = false) {
  const html = await fs.readFile(game, 'utf8');
  const split = html.indexOf('<div id="coast-materials"');
  assert.ok(split > html.indexOf('id="launch"'));
  const state = {documents:0, finish:null, held:null};
  const server = http.createServer(async (request, response) => {
    if (new URL(request.url, 'http://localhost').pathname !== '/') return response.writeHead(404).end();
    response.writeHead(200, {'Content-Type':'text/html;charset=utf-8', 'Cache-Control':'no-store'});
    const first = ++state.documents === 1;
    if (state.held) {
      const held = state.held;
      state.held = null;
      held.arrived();
      await held.released;
    }
    if (first && slowFirst) {
      response.write(html.slice(0, split));
      state.finish = () => response.end(html.slice(split));
    } else response.end(html);
  });
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
  state.origin = 'http://127.0.0.1:' + server.address().port + '/';
  // Returns a function that waits for the next document request and one that lets it through.
  state.hold = () => {
    let arrived, release;
    const waiting = new Promise(resolve => { arrived = resolve; });
    state.held = {arrived, released:new Promise(resolve => { release = resolve; })};
    return {arrived:waiting, release};
  };
  state.close = () => { state.finish?.(); return new Promise(resolve => server.close(resolve)); };
  return state;
}

// Reads the document that lost its device while the browser is still navigating away from it: Playwright cannot evaluate
// in a frame with a pending navigation, so the page reports itself once the error notice shows and two frames have passed.
async function watchPause(page) {
  const reports = [], waiting = [];
  await page.exposeBinding('qaPaused', (source, report) => (waiting.shift() || (value => reports.push(value)))(report));
  await page.addInitScript(() => {
    const seen = new MutationObserver(async () => {
      if (!document.querySelector('#err-retry')) return;
      seen.disconnect();
      const state = () => ({simT:sailQA.S.simT, halted:sailQA.runtimeHalted, restarting:sailQA.graphicsRestarting, audio:sailQA.Snd.ctx?.state});
      const first = state();
      document.querySelector('#c').dispatchEvent(new PointerEvent('pointerdown'));
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      if (sailQA.Snd.ctx && sailQA.Snd.ctx.state !== 'suspended') {
        await new Promise(resolve => sailQA.Snd.ctx.addEventListener('statechange', () => sailQA.Snd.ctx.state === 'suspended' && resolve()));
      }
      window.qaPaused({
        first, second:state(), report:document.querySelector('#err pre')?.textContent, notice:document.querySelector('#err').textContent,
        modals:document.querySelectorAll('dialog[open]').length, position:!!history.state?.loneSailPosition, departure:history.state?.loneSailDeparture === true,
      });
    });
    seen.observe(document, {subtree:true, childList:true});
  });
  return () => new Promise(resolve => { const report = reports.shift(); if (report) resolve(report); else waiting.push(resolve); });
}

const crashGpu = session => session.send('Browser.crashGpuProcess');
// Use the real device and renderer while supplying Safari's observed loss report.
async function installDestroyedReport(page) {
  await page.addInitScript(() => {
    const request=GPUAdapter.prototype.requestDevice;
    GPUAdapter.prototype.requestDevice=async function(...args) {
      const device=await request.apply(this,args);
      const nativeLoss=device.lost;
      const loss=new Promise(resolve=>{
        window.reportDestroyedDevice=()=>resolve({reason:'destroyed',message:''});
        nativeLoss.then(resolve);
      });
      Object.defineProperty(device,'lost',{value:loss});
      return device;
    };
  });
}
const ready = () => window.sailQA?.rendererReady && sailQA.Ledger.loaded && sailQA.bootRoot.dataset.boot === 'ready';

async function recoverEarlyDeparture(page, {gpu}) {
  // Stream the shipped single file as a slow download. Its cover accepts a real click before any game script
  // has arrived; the restored document loads normally.
  const site = await serve(true), nextPause = await watchPause(page);
  try {
    await page.addInitScript(() => {
      if (sessionStorage.getItem('hold-first-launch')) return;
      sessionStorage.setItem('hold-first-launch', '1');
      // No pipeline of the first document finishes compiling, so no frame can be presented before the loss.
      const create = GPUDevice.prototype.createRenderPipelineAsync;
      GPUDevice.prototype.createRenderPipelineAsync = () => new Promise(() => {});
      window.releasePipelines = () => { GPUDevice.prototype.createRenderPipelineAsync = create; };
    });
    await page.goto(site.origin, {waitUntil:'commit'});
    await page.locator('#launch').click();
    assert.deepEqual(await page.evaluate(() => [document.documentElement.hasAttribute('data-departing'), typeof window.sailQA, !!window.sailQA?.rendererReady]), [true, 'undefined', false]);
    site.finish();
    site.finish = null;

    await page.waitForFunction(() => window.sailQA?.Ledger && sailQA.Ledger.loaded && document.documentElement.hasAttribute('data-departing'));
    const account = await page.evaluate(async () => {
      await sailQA.Ledger.change(draft => { draft.coins += 7; });
      return {coins:sailQA.Ledger.state.coins, revision:sailQA.Ledger.state.revision};
    });
    assert.deepEqual(await page.evaluate(() => [!!window.sailQA?.rendererReady, sailQA.scenePresented, sailQA.underway]), [false, false, false]);
    const reload = site.hold();
    await crashGpu(gpu);
    assert.equal((await nextPause()).departure, true);
    await Promise.all([page.waitForEvent('load'), reload.release()]);
    await page.waitForFunction(() => window.sailQA?.rendererReady && sailQA.scenePresented && sailQA.Ledger.loaded &&
      sailQA.Ledger.state.logbook.voyages.some(v=>v.id===sailQA.VoyageLog.id));
    assert.deepEqual(await page.evaluate(() => [
      location.search, sailQA.graphicsRecoveryMode, sailQA.underway, sailQA.Boat.ship.id, sailQA.Ledger.state.coins,
      sailQA.Ledger.state.revision, !history.state?.loneSailDeparture, sailQA.rendererInfo.actual,
    ]), ['?graphics=safe', true, true, 'sloop', account.coins, account.revision+1, true, 'webgpu']);
    assert.deepEqual(await page.evaluate(() => sailQA.Ledger.state.logbook.voyages.map(
      v=>v.events.filter(e=>e.id==='departure').length)), [1]);
    await page.locator('#departure').waitFor({state:'hidden'});
    await page.keyboard.down('a');
    try { await page.waitForFunction(() => Math.abs(sailQA.Boat.rudder) > .12); }
    finally { await page.keyboard.up('a'); }

    // A second real device loss stays paused and leaves retry to the player.
    await crashGpu(gpu);
    const again = await nextPause();
    assert.deepEqual([again.second.restarting, again.second.halted], [false, true]);
    assert.equal(site.documents, 2);
    // The retry is the player's: it reloads once more, into the same low-memory mode (this browser has no GPU left to boot it).
    await Promise.all([page.waitForEvent('load'), page.locator('#err-retry').click()]);
    assert.deepEqual([site.documents, page.url()], [3, site.origin + '?graphics=safe']);
    console.log('Manual castoff during download survives a pre-frame device loss, the helm and ledger recover, and a second loss stays paused.');
  } finally { await site.close(); }
}

// The openings are live harbour passages; keep the seeded noon breeze for every restore.
async function deviceRestore(page, {gpu}) {
  const site = await serve(), nextPause = await watchPause(page);
  try {
    await page.goto(site.origin + '?seed=154');
    await page.waitForFunction(() => !!window.sailQA?.rendererReady);
    await page.locator('#launch').click();
    await page.waitForFunction(() => sailQA.S.simT > 1 && sailQA.Snd.ctx?.state === 'running');
    await page.keyboard.press('h');
    await page.locator('#help[open]').waitFor();
    const saved = await page.evaluate(async () => {
      await sailQA.Ledger.ready;
      await sailQA.Ledger.change(draft => { draft.coins += 7; });
      await sailQA.Freight.start('mail');
      // Leave some progress in the live cargo, between its periodic checkpoints.
      const cargo=sailQA.Freight.current();
      cargo.elapsed=5.5; sailQA.Freight.sinceSave=.5;
      return {coins:sailQA.Ledger.state.coins,id:cargo.id,elapsed:cargo.elapsed};
    });
    const reload = site.hold();
    await crashGpu(gpu);
    const paused = await nextPause();
    assert.match(paused.report,/^GPU device lost at [\d.]+ s/);
    assert.match(paused.report,/renderer: \S/);
    assert.match(paused.report,/startup: ready, scene presented, renderer ready/);
    assert.match(paused.report,/graphics: normal, canvas \d+×\d+/);
    assert.match(paused.report,/reason: unknown/);
    assert.equal(paused.modals,0,'the retry stays reachable over a modal');
    assert.ok(!paused.position,'freight uses its own checkpoint');
    // The voyage stays paused: a click on the canvas does not move the clock or wake the audio across two frames.
    assert.deepEqual([paused.second.simT, paused.second.halted, paused.second.restarting, paused.second.audio],
      [paused.first.simT, true, true, 'suspended']);
    await Promise.all([page.waitForEvent('load'), reload.release()]);
    await page.waitForFunction(ready);
    assert.deepEqual(await page.evaluate(() => {
      const cargo=sailQA.Ledger.state.freight.cargo;
      return [sailQA.graphicsRecoveryMode,sailQA.Ledger.state.coins,cargo.id,cargo.elapsed,sailQA.runtimeHalted,document.querySelector('#err').textContent];
    }),[true,saved.coins,saved.id,saved.elapsed,false,'']);

    await page.waitForFunction(()=>sailQA.underway && sailQA.S.dist>1);
    await page.keyboard.down('a');
    await page.waitForFunction(()=>Math.abs(sailQA.Boat.rudder)>.1);
    await page.keyboard.up('a');
    await page.keyboard.press('h');
    await page.locator('#help[open]').waitFor();
    await page.locator('#help-tabs button',{hasText:'设置'}).click();
    await Promise.all([page.waitForEvent('load'),page.locator('#graphics-normal').click()]);
    await page.waitForFunction(ready);
    assert.deepEqual(await page.evaluate(()=>[sailQA.graphicsRecoveryMode,sailQA.Ledger.state.coins]),[false,saved.coins]);
    console.log('One automatic recovery. Helm, cargo checkpoint, balance and the quality reset survive.');
  } finally { await site.close(); }
}

async function underwayRestore(page) {
  const site = await serve(), nextPause = await watchPause(page);
  try {
    await installDestroyedReport(page);
    await page.goto(site.origin + '?seed=154');
    await page.locator('#launch').click();
    await page.waitForFunction(()=>sailQA.bootRoot.dataset.boot==='ready' && sailQA.underway && sailQA.Ledger.loaded);
    const original=await page.evaluate(()=>{
      const position=sailQA.voyagePosition(), start=sailQA.S.dist, x=sailQA.Waves.originX,z=sailQA.Waves.originZ;
      // Travel out of the harbour using the real sailing step, including a world-origin shift.
      for(let i=0;i<2400 && sailQA.S.dist<start+760;i++) sailQA.advanceFrame(.25);
      return {position,shifted:sailQA.Waves.originX!==x || sailQA.Waves.originZ!==z};
    });
    assert.ok(original.shifted,'the logged position must survive a world-origin shift');
    await page.keyboard.down('a'); await page.waitForFunction(()=>Math.abs(sailQA.Boat.rudder)>.14); await page.keyboard.up('a');
    await page.keyboard.press('h'); await page.locator('#help[open]').waitFor();
    const saved=await page.evaluate(async()=>{
      await sailQA.VoyageLog.flush(true);
      // Leave one unwritten entry while the help dialog holds the boat still.
      sailQA.VoyageLog.add('recovery-watch','记录交班船位');
      sailQA.VoyageSurvival.flood=.43;
      const {revision,navigation,logbook,...account}=sailQA.Ledger.state;
      return {...sailQA.voyagePosition(),distance:sailQA.S.dist,revision,account,epoch:navigation.epoch,cargoLoss:navigation.cargoLoss,
        journal:sailQA.VoyageLog.id};
    });
    const sailed=Math.hypot(saved.x-original.position.x,saved.z-original.position.z);
    assert.ok(sailed>540,'should be well clear of the original berth: '+sailed);
    // Observe the first recovered frame before the next rAF advances the hull.
    // A later Playwright read also includes sailing while the ledger loads.
    await page.addInitScript(()=>{
      const ready=new MutationObserver(()=>{
        if(document.documentElement?.dataset.boot==='ready'){
          window.firstRestoredPosition=sailQA.voyagePosition();
          ready.disconnect();
        }
      });
      ready.observe(document,{subtree:true,attributes:true,attributeFilter:['data-boot']});
    });
    const reload = site.hold();
    await page.evaluate(()=>window.reportDestroyedDevice());
    const paused=await nextPause();
    assert.ok(paused.position,'free sailing has a tab-only position');
    assert.match(paused.report,/reason: destroyed/);
    await Promise.all([page.waitForEvent('load'),reload.release()]);
    await page.waitForFunction(()=>sailQA.bootRoot.dataset.boot==='ready' && sailQA.underway && sailQA.Ledger.loaded && sailQA.VoyageLog.id);
    const restored=await page.evaluate(()=>{
      const voyages=sailQA.Ledger.state.logbook.voyages;
      const record=voyages.find(v=>v.id===sailQA.VoyageLog.id);
      const {revision,navigation,logbook,...account}=sailQA.Ledger.state;
      return {...sailQA.voyagePosition(),distance:sailQA.S.dist,revision,account,epoch:navigation.epoch,cargoLoss:navigation.cargoLoss,
        consumed:!history.state?.loneSailPosition,journal:sailQA.VoyageLog.id,flood:sailQA.VoyageSurvival.flood,
        voyageCount:voyages.length,events:record?.events.map(e=>e.id)};
    });
    const first=await page.evaluate(()=>window.firstRestoredPosition);
    const firstDelta=Math.hypot(first.x-saved.x,first.z-saved.z);
    assert.ok(firstDelta<1,'the first recovered frame moved '+firstDelta+' m');
    const delta=Math.hypot(restored.x-saved.x,restored.z-saved.z);
    assert.ok(delta<4,'restored position moved '+delta+' m');
    const angle=restored.heading-saved.heading, degrees=Math.abs(Math.atan2(Math.sin(angle),Math.cos(angle)))*180/Math.PI;
    assert.ok(degrees<3,'heading changed by '+degrees+' degrees');
    assert.ok(Math.abs(restored.distance-saved.distance)<4);
    assert.deepEqual([restored.ship,restored.area,restored.autoTrim,restored.epoch,restored.cargoLoss,restored.consumed],
      [saved.ship,saved.area,saved.autoTrim,saved.epoch,saved.cargoLoss,true]);
    assert.deepEqual(restored.account,saved.account,'Recovery keeps every account section outside navigation and the logbook');
    // The journal flush commits once. A pagehide or a first post-reload sailing
    // frame can also commit its navigation checkpoint in the measurement interval.
    assert.ok(restored.revision>=saved.revision+1 && restored.revision<=saved.revision+3,
      'Unexpected recovery writes: '+saved.revision+' → '+restored.revision);
    assert.ok(Math.abs(restored.flood-.43)<.015,'graphics recovery keeps water in the hull');
    assert.equal(restored.journal,saved.journal);
    assert.equal(restored.voyageCount,1);
    assert.equal(restored.events.filter(id=>id==='departure').length,1);
    assert.equal(restored.events.filter(id=>id==='recovery-watch').length,1);
    await page.keyboard.down('d'); await page.waitForFunction(()=>Math.abs(sailQA.Boat.rudder)>.15); await page.keyboard.up('d');
    await page.evaluate(()=>window.reportDestroyedDevice());
    const again=await nextPause();
    assert.deepEqual([again.second.halted,again.second.restarting,site.documents],[true,false,2]);
    assert.match(again.report,/reason: destroyed/);
    console.log('Recovered free sailing '+sailed.toFixed(1)+' m offshore within '+firstDelta.toFixed(2)+' m on the first frame and '+delta.toFixed(2)+' m after ledger load, '+degrees.toFixed(2)+' degrees; odometer, helm and ledger checked.');
  } finally { await site.close(); }
}

async function intentionalLoss(page) {
  const site=await serve();
  try {
    await installDestroyedReport(page);
    for (const mode of ['pagehide','cached','destroy']) {
      await page.goto(site.origin+'?practice&scene=02&test');
      await page.waitForFunction(()=>window.sailQA?.rendererReady);
      await page.evaluate(()=>sailQA.render());
      await page.waitForFunction(ready);
      const documents=site.documents;
      assert.deepEqual(await page.evaluate(async mode=>{
        const {device}=sailQA;
        if (mode==='destroy') device.destroy();
        else {
          dispatchEvent(new PageTransitionEvent('pagehide',{persisted:mode==='cached'}));
          window.reportDestroyedDevice();
        }
        const {reason}=await device.lost;
        return [reason,sailQA.runtimeHalted,sailQA.graphicsRestarting,history.state?.loneSailPosition ?? null];
      },mode),['destroyed',false,false,null]);
      assert.equal(site.documents,documents);
      if (mode==='cached') {
        const reload=page.waitForEvent('load');
        await page.evaluate(()=>dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true})));
        await reload;
        assert.equal(new URL(page.url()).searchParams.get('graphics'),'safe');
        await page.evaluate(()=>sessionStorage.removeItem('lone-sail.graphics-recovery'));
      }
    }
    console.log('Explicit destroy and page exit avoid recovery. A cached page recovers on return.');
  } finally { await site.close(); }
}

async function blockedSessionStorage(page, {gpu}) {
  const site = await serve();
  try {
    await page.addInitScript(()=>{
      Object.defineProperty(window,'sessionStorage',{get(){ throw new DOMException('blocked','SecurityError'); }});
    });
    await page.goto(site.origin + '?scene=13#sea');
    await page.waitForFunction(()=>window.sailQA?.rendererReady && sailQA.underway);
    const reload=page.waitForEvent('load');
    await crashGpu(gpu);
    await reload;
    await page.waitForFunction(()=>window.sailQA?.rendererReady && sailQA.underway && sailQA.S.dist>1);
    assert.deepEqual(await page.evaluate(()=>[sailQA.graphicsRecoveryMode,sailQA.voyage.id,location.hash]),[true,'13','#sea']);
    console.log('A session with blocked storage can restore the same night voyage using the URL fallback.');
  } finally { await site.close(); }
}

async function requestedSafeMode(page) {
  const site=await serve();
  try {
    await page.goto(site.origin+'?test&nostart&graphics=safe');
    await require('./game-ready.cjs').waitForVoyageFrame(page);
    await page.keyboard.press('h');
    await page.locator('#help-tabs [data-manual=settings]').click();
    const note=page.locator('#graphics-recovery-note');
    for (const [language,message] of [['zh','已启用低显存模式。'],['en','Low-memory graphics mode is on.']]) {
      await page.locator('#game-language').selectOption(language);
      assert.equal(await note.evaluate(el=>el.firstChild.nodeValue.trim()),message);
      assert.ok(await note.isVisible());
    }
    await page.evaluate(()=>sessionStorage.setItem('lone-sail.graphics-recovery','1'));
    await page.reload();
    await require('./game-ready.cjs').waitForVoyageFrame(page);
    assert.equal(await note.evaluate(el=>el.firstChild.nodeValue.trim()),
      'Rendering was interrupted. This tab is using a low-memory graphics mode.');
  } finally { await site.close(); }
}

(async () => {
  for (const check of [requestedSafeMode,recoverEarlyDeparture,deviceRestore,underwayRestore,intentionalLoss,blockedSessionStorage]) {
    // Chrome stops offering a WebGPU adapter once its GPU process has crashed twice, so each check gets its own browser.
    const browser = await launchBrowser({args:webgpuArgs()});
    try {
      const gpu = await browser.newBrowserCDPSession();
      const page = await browser.newPage({viewport:{width:720,height:440}});
      await check(page, {gpu});
    } finally { await browser.close(); }
  }
})().catch(error => { console.error(error); process.exitCode=1; });
