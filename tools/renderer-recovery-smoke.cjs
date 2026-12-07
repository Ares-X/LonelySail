// Exercise the shipped WebGL entry point in an isolated browser profile.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const http = require('node:http');
const path = require('node:path');
const {fileURLToPath, pathToFileURL} = require('node:url');
const {chromium} = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const url = pathToFileURL(path.resolve(process.argv[2] || path.join(__dirname,'..','lonelysail.html'))).href;

async function recoverEarlyDeparture(page) {
  // Stream the shipped single file as a slow download. Its cover accepts a real
  // click before any game script has arrived; the restored document loads normally.
  const html = await fs.readFile(fileURLToPath(url), 'utf8');
  const split = html.indexOf('<div id="coast-materials"');
  assert.ok(split > html.indexOf('id="launch"'));
  let finishDownload, documents = 0;
  const server = http.createServer((request, response) => {
    if (request.url !== '/') return response.writeHead(404).end();
    response.writeHead(200, {'Content-Type':'text/html;charset=utf-8', 'Cache-Control':'no-store'});
    if (++documents > 1) return response.end(html);
    response.write(html.slice(0, split));
    finishDownload = () => response.end(html.slice(split));
  });
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
  try {
    await page.addInitScript(() => {
      if (sessionStorage.getItem('hold-first-launch')) return;
      const raf = window.requestAnimationFrame.bind(window);
      // Hold the initial program-link callback while the queued launch waits for
      // the first usable frame. Rendering cannot win a race against WEBGL_lose_context below.
      window.requestAnimationFrame = callback => {
        if (!document.currentScript || !document.documentElement.hasAttribute('data-controls-ready')) return raf(callback);
        window.requestAnimationFrame = raf;
        sessionStorage.setItem('hold-first-launch', '1');
        return 0;
      };
    });
    const origin = 'http://127.0.0.1:' + server.address().port + '/';
    await page.goto(origin, {waitUntil:'commit'});
    await page.locator('#launch').click();
    assert.deepEqual(await page.evaluate(() => [queuedDeparture, typeof gl, !!window.GAME]), [true, 'undefined', false]);
    finishDownload();
    finishDownload = null;

    await page.waitForFunction(() => typeof Ledger !== 'undefined' && Ledger.loaded && queuedDeparture);
    const account = await page.evaluate(async () => {
      await Ledger.change(draft => { draft.coins += 7; });
      return {coins:Ledger.state.coins, revision:Ledger.state.revision};
    });
    assert.deepEqual(await page.evaluate(() => [!!window.GAME, scenePresented, underway]), [false, false, false]);
    await page.evaluate(() => {
      window.loss = gl.getExtension('WEBGL_lose_context');
      loss.loseContext();
    });
    await page.locator('#err button').waitFor();
    assert.equal(await page.evaluate(() => history.state?.loneSailDeparture), true);
    await Promise.all([page.waitForEvent('load'), page.evaluate(() => loss.restoreContext())]);
    await page.waitForFunction(() => window.GAME && scenePresented && Ledger.loaded &&
      Ledger.state.logbook.voyages.some(v=>v.id===VoyageLog.id));
    assert.deepEqual(await page.evaluate(() => [
      location.search, graphicsRecoveryMode, underway, Boat.ship.id, Ledger.state.coins,
      Ledger.state.revision, !history.state?.loneSailDeparture, LonelySailRenderer.actual, gl.getError(),
    ]), ['', true, true, 'sloop', account.coins, account.revision+1, true, 'three-webgl2', 0]);
    assert.deepEqual(await page.evaluate(() => Ledger.state.logbook.voyages.map(
      v=>v.events.filter(e=>e.id==='departure').length)), [1]);
    await page.locator('#departure').waitFor({state:'hidden'});
    await page.keyboard.down('a');
    try { await page.waitForFunction(() => Math.abs(Boat.rudder) > .12); }
    finally { await page.keyboard.up('a'); }

    // A second real driver recovery stays paused and leaves retry to the player.
    await page.evaluate(() => {
      window.loss = gl.getExtension('WEBGL_lose_context');
      loss.loseContext();
    });
    await page.locator('#err button').waitFor();
    await page.evaluate(() => loss.restoreContext());
    await page.waitForFunction(() => !gl.isContextLost());
    assert.deepEqual(await page.evaluate(() => [graphicsRestarting, runtimeHalted]), [false, true]);
    assert.equal(documents, 2);
    console.log('Manual castoff during download survives a pre-frame WebGL loss, the helm and ledger recover, and a second loss stays paused.');
  } finally {
    finishDownload?.();
    await new Promise(resolve => server.close(resolve));
  }
}

async function contextRestore(page) {
  await page.goto(url);
  await page.waitForFunction(() => !!window.GAME);
  await page.locator('#launch').click();
  await page.waitForFunction(() => S.simT > 1 && Snd.ctx?.state === 'running');
  await page.keyboard.press('h');
  await page.locator('#help[open]').waitFor();
  const saved = await page.evaluate(async () => {
    await Ledger.ready;
    await Ledger.change(draft => { draft.coins += 7; });
    await Freight.start('mail');
    window.loss = gl.getExtension('WEBGL_lose_context');
    // Leave some progress in the live cargo, between its periodic checkpoints.
    const cargo=Freight.current();
    cargo.elapsed=5.5; Freight.sinceSave=.5;
    loss.loseContext();
    return {coins:Ledger.state.coins,id:cargo.id,elapsed:cargo.elapsed};
  });
  await page.locator('#err button').waitFor();
  assert.equal(await page.locator('dialog[open]').count(),0,'the retry stays reachable over a modal');
  assert.ok(await page.evaluate(()=>!history.state?.loneSailPosition),'freight uses its own checkpoint');
  const time = await page.evaluate(() => S.simT);
  await page.locator('#c').dispatchEvent('pointerdown');
  await page.waitForTimeout(250);
  assert.deepEqual(await page.evaluate(() => [S.simT, gl.isContextLost(), Snd.ctx.state]), [time,true,'suspended']);
  await Promise.all([page.waitForEvent('load'), page.evaluate(() => loss.restoreContext())]);
  await page.waitForFunction(() => window.GAME && Ledger.loaded);
  assert.deepEqual(await page.evaluate(() => {
    const cargo=Ledger.state.freight.cargo;
    return [graphicsRecoveryMode,Ledger.state.coins,cargo.id,cargo.elapsed,gl.isContextLost(),document.querySelector('#err').textContent];
  }),[true,saved.coins,saved.id,saved.elapsed,false,'']);

  await page.waitForFunction(()=>underway && S.dist>1);
  await page.keyboard.down('a');
  await page.waitForFunction(()=>Math.abs(Boat.rudder)>.1);
  await page.keyboard.up('a');
  await page.evaluate(() => {
    window.loss=gl.getExtension('WEBGL_lose_context');
    window.secondDocument=performance.timeOrigin;
    loss.loseContext();
  });
  await page.locator('#err button').waitFor();
  await page.evaluate(() => loss.restoreContext());
  await page.waitForFunction(()=>!gl.isContextLost());
  await page.waitForTimeout(350);
  assert.equal(await page.evaluate(()=>window.secondDocument===performance.timeOrigin),true);
  assert.match(await page.locator('#err').textContent(),/再次/);
  await Promise.all([page.waitForEvent('load'),page.locator('#err button').click()]);
  await page.waitForFunction(()=>window.GAME && Ledger.loaded && bootRoot.dataset.boot==='ready');
  assert.deepEqual(await page.evaluate(()=>[graphicsRecoveryMode,Ledger.state.coins,gl.getError()]),[true,saved.coins,0]);
  await page.keyboard.press('h');
  await page.locator('#help[open]').waitFor();
  await page.getByText('声音与画质',{exact:true}).click();
  await Promise.all([page.waitForEvent('load'),page.locator('#graphics-normal').click()]);
  await page.waitForFunction(()=>window.GAME && Ledger.loaded && bootRoot.dataset.boot==='ready');
  assert.deepEqual(await page.evaluate(()=>[graphicsRecoveryMode,Ledger.state.coins,gl.getError()]),[false,saved.coins,0]);
  console.log('One automatic recovery, then a manual retry. Helm, cargo checkpoint, balance and quality reset survive.');
}

async function underwayRestore(page) {
  await page.goto(url);
  await page.locator('#launch').click();
  await page.waitForFunction(()=>bootRoot.dataset.boot==='ready' && underway && Ledger.loaded);
  const original=await page.evaluate(()=>{
    const position=voyagePosition(), start=S.dist, x=Waves.originX,z=Waves.originZ;
    // Travel out of the harbour using the real sailing step, including a world-origin shift.
    for(let i=0;i<2400 && S.dist<start+760;i++) advanceFrame(.25);
    return {position,shifted:Waves.originX!==x || Waves.originZ!==z};
  });
  assert.ok(original.shifted,'the logged position must survive a world-origin shift');
  await page.keyboard.down('a'); await page.waitForFunction(()=>Math.abs(Boat.rudder)>.14); await page.keyboard.up('a');
  await page.keyboard.press('h'); await page.locator('#help[open]').waitFor();
  const saved=await page.evaluate(async()=>{
    await VoyageLog.flush(true);
    // Leave one unwritten entry while the help dialog holds the boat still.
    VoyageLog.add('recovery-watch','记录交班船位');
    VoyageSurvival.flood=.43;
    const {revision,navigation,logbook,...account}=Ledger.state;
    const here={...voyagePosition(),distance:S.dist,revision,account,epoch:navigation.epoch,cargoLoss:navigation.cargoLoss,
      journal:VoyageLog.id};
    window.loss=gl.getExtension('WEBGL_lose_context'); loss.loseContext();
    return here;
  });
  const sailed=Math.hypot(saved.x-original.position.x,saved.z-original.position.z);
  assert.ok(sailed>540,'should be well clear of the original berth: '+sailed);
  await page.locator('#err button').waitFor();
  assert.ok(await page.evaluate(()=>!!history.state?.loneSailPosition),'free sailing has a tab-only position');
  // Observe the first recovered frame before the next rAF advances the hull.
  // A later Playwright read also includes sailing while the ledger loads.
  await page.addInitScript(()=>{
    const ready=new MutationObserver(()=>{
      if(document.documentElement?.dataset.boot==='ready'){
        window.firstRestoredPosition=voyagePosition();
        ready.disconnect();
      }
    });
    ready.observe(document,{subtree:true,attributes:true,attributeFilter:['data-boot']});
  });
  await Promise.all([page.waitForEvent('load'),page.evaluate(()=>loss.restoreContext())]);
  await page.waitForFunction(()=>bootRoot.dataset.boot==='ready' && underway && Ledger.loaded && VoyageLog.id);
  const restored=await page.evaluate(()=>{
    const voyages=Ledger.state.logbook.voyages;
    const record=voyages.find(v=>v.id===VoyageLog.id);
    const {revision,navigation,logbook,...account}=Ledger.state;
    return {...voyagePosition(),distance:S.dist,revision,account,epoch:navigation.epoch,cargoLoss:navigation.cargoLoss,
      consumed:!history.state?.loneSailPosition,gl:gl.getError(),journal:VoyageLog.id,flood:VoyageSurvival.flood,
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
  assert.deepEqual([restored.ship,restored.area,restored.autoTrim,restored.epoch,restored.cargoLoss,restored.consumed,restored.gl],
    [saved.ship,saved.area,saved.autoTrim,saved.epoch,saved.cargoLoss,true,0]);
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
  await page.keyboard.down('d'); await page.waitForFunction(()=>Math.abs(Boat.rudder)>.15); await page.keyboard.up('d');
  console.log('Recovered free sailing '+sailed.toFixed(1)+' m offshore within '+firstDelta.toFixed(2)+' m on the first frame and '+delta.toFixed(2)+' m after ledger load, '+degrees.toFixed(2)+' degrees; odometer, helm and ledger checked.');
}

async function blockedSessionStorage(page) {
  await page.addInitScript(()=>{
    Object.defineProperty(window,'sessionStorage',{get(){ throw new DOMException('blocked','SecurityError'); }});
  });
  await page.goto(url+'?scene=13#sea');
  await page.waitForFunction(()=>window.GAME && underway);
  await page.evaluate(()=>{ window.loss=gl.getExtension('WEBGL_lose_context'); loss.loseContext(); });
  await page.locator('#err button').waitFor();
  const reload=page.waitForEvent('load');
  await page.evaluate(()=>loss.restoreContext());
  await reload;
  await page.waitForFunction(()=>window.GAME && underway && S.dist>1);
  assert.deepEqual(await page.evaluate(()=>[graphicsRecoveryMode,voyage.id,location.hash,gl.getError()]),[true,'13','#sea',0]);
  console.log('A session with blocked storage can restore the same night voyage using the URL fallback.');
}

async function frameFailures(page) {
  await page.addInitScript(() => {
    const raf = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = callback => {
      if (callback.name !== 'frame') return raf(callback);
      window.nextFrame = callback;
      return 0;
    };
  });
  await page.goto(url);
  await page.waitForFunction(() => !!window.GAME);
  await page.locator('#launch').click();
  const states = await page.evaluate(() => {
    let clock = performance.now(), inject = false;
    const draw = render;
    render = () => { if (inject) throw new Error('test frame failure'); draw(); };
    return [true,false,true,true,true].map(fail => {
      inject = fail;
      const callback = window.nextFrame;
      window.nextFrame = null;
      callback(clock += 30);
      return [!!window.nextFrame, !!document.querySelector('#err').textContent];
    });
  });
  assert.deepEqual(states,[[true,true],[true,false],[true,true],[true,true],[false,true]]);
  assert.equal(await page.locator('#err details').getAttribute('open'),null);
  assert.match(await page.locator('#err pre').textContent(),/test frame failure/);
  await Promise.all([page.waitForEvent('load'),page.locator('#err button').click()]);
  assert.equal(await page.locator('#err').textContent(),'');
  console.log('A healthy frame recovers. Three consecutive frame failures pause with diagnostics and a usable reload.');
}

async function framebufferFailures(page) {
  await page.addInitScript(() => {
    const check = WebGL2RenderingContext.prototype.checkFramebufferStatus;
    WebGL2RenderingContext.prototype.checkFramebufferStatus = function(target) {
      if (location.search.includes('failRain') && this.getParameter(this.DRAW_BUFFER1) === this.COLOR_ATTACHMENT1)
        return this.FRAMEBUFFER_UNSUPPORTED;
      const type = this.getFramebufferAttachmentParameter(target,this.COLOR_ATTACHMENT0,this.FRAMEBUFFER_ATTACHMENT_OBJECT_TYPE);
      if (type === this.RENDERBUFFER) {
        const color = this.getFramebufferAttachmentParameter(target,this.COLOR_ATTACHMENT0,this.FRAMEBUFFER_ATTACHMENT_OBJECT_NAME);
        const prior = this.getParameter(this.RENDERBUFFER_BINDING);
        this.bindRenderbuffer(this.RENDERBUFFER,color);
        const samples = this.getRenderbufferParameter(this.RENDERBUFFER,this.RENDERBUFFER_SAMPLES);
        this.bindRenderbuffer(this.RENDERBUFFER,prior);
        if (samples > 0) {
          window.rejectedSamples = samples;
          return this.FRAMEBUFFER_UNSUPPORTED;
        }
      }
      return check.call(this,target);
    };
  });
  await page.goto(url+'?test');
  await page.waitForFunction(() => !!window.GAME);
  const result = await page.evaluate(() => {
    let copies=0;
    const blit=gl.blitFramebuffer;
    gl.blitFramebuffer=function(...args){copies++;return blit.apply(this,args);};
    try {GAME.step(1/30); GAME.render();} finally {gl.blitFramebuffer=blit;}
    gl.bindFramebuffer(gl.FRAMEBUFFER,RT.sceneFBO);
    const depthType=gl.getFramebufferAttachmentParameter(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.FRAMEBUFFER_ATTACHMENT_OBJECT_TYPE);
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    return [window.rejectedSamples,RT.ms===null,depthType===gl.TEXTURE,copies,gl.getError(),document.querySelector('#err').textContent];
  });
  assert.ok(result[0]>0,'test backend must offer an MSAA sample count');
  assert.deepEqual(result.slice(1),[true,true,0,0,'']);
  await page.goto(url+'?test&failRain');
  await page.locator('#err button').waitFor();
  assert.match(await page.locator('#err').textContent(),/雨幕.*0x8cdd/s);
  assert.equal(await page.locator('#err button').count(),1);
  assert.equal(await page.evaluate(() => !!window.GAME),false);
  console.log('An incomplete MSAA target falls back to a real single-sample frame. An unsupported rain target stops before drawing.');
}

(async () => {
  const browser = await chromium.launch({channel:process.env.CHROME_CHANNEL || 'chrome',headless:true,
    args:process.platform === 'darwin' ? ['--use-angle=metal'] : []});
  try {
    for (const check of [recoverEarlyDeparture,contextRestore,underwayRestore,blockedSessionStorage,frameFailures,framebufferFailures]) {
      const page = await browser.newPage({viewport:{width:720,height:440}});
      try { await check(page); } finally { await page.close(); }
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode=1; });
