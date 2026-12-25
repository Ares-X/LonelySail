// Exercise the dock through both shipped entry formats. Run headless only.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {launchBrowser} = require('./browser.cjs');
const {renderBuild} = require('./build-game.cjs');
const {waitForVoyageFrame} = require('./game-ready.cjs');
const {captureSeed, seedGame, frameHomeLanding} = require('./performance-scenes.cjs');

function observeContexts() {
  const original = HTMLCanvasElement.prototype.getContext;
  window.gameContexts = new Set();
  HTMLCanvasElement.prototype.getContext = function(type, ...args) {
    const context = original.call(this, type, ...args);
    if (context && ['webgl', 'webgl2', 'webgpu'].includes(type)) gameContexts.add(context);
    return context;
  };
}

// Manual-frame voyages drive the real coastal survey, mesh upload and scenery callbacks
// even when a software renderer gives the browser almost no idle opportunities.
function observeIdleWork() {
  const jobs=new Map();
  let completed=0;
  const request=window.requestIdleCallback.bind(window), cancel=window.cancelIdleCallback.bind(window);
  window.requestIdleCallback=(work,options)=>{
    const run=deadline=>{jobs.delete(id); work(deadline); completed++;};
    const id=request(run,options);
    jobs.set(id,run);
    return id;
  };
  window.cancelIdleCallback=id=>{jobs.delete(id); cancel(id);};
  window.advanceCoastWork=()=>{
    const end=performance.now()+16;
    const deadline={didTimeout:false,timeRemaining:()=>Math.max(0,end-performance.now())};
    while (jobs.size && deadline.timeRemaining()>0) {
      const [id,work]=jobs.entries().next().value;
      window.cancelIdleCallback(id);
      work(deadline);
    }
    return completed;
  };
}

async function settle() {
  // A finer relief fades in by the clock for .38 s after its tile lands, and carries the ground and its trees with it.
  const fading=()=>[...sailQA.coastalSurveys.values()].some(({changed,firstTileAt})=>performance.now()-Math.max(changed||0,firstTileAt||0)<400);
  const pending=()=>sailQA.pendingCoastalTiles.size || sailQA.pendingScenery.size || sailQA.pendingGroves.size || fading();
  sailQA.render();
  let lastWork=-1, lastProgress=performance.now();
  do {
    const completed=window.advanceCoastWork();
    if (lastWork!==completed) {
      lastWork=completed;
      lastProgress=performance.now();
    }
    if (!pending() && sailQA.coastMaterials.ready) {
      // Drawing the finished silhouette can request a closer level of detail.
      sailQA.render();
      if (!pending()) return;
      lastProgress=performance.now();
    }
    await new Promise(resolve=>setTimeout(resolve,0));
  } while (performance.now()-lastProgress<40000);
  throw Error('Coast streaming did not settle: '+JSON.stringify({
    tiles:sailQA.pendingCoastalTiles.size, scenery:sailQA.pendingScenery.size, groves:sailQA.pendingGroves.size,
    materials:sailQA.coastMaterials.ready, contexts:[...gameContexts].map(context=>context.canvas.id),
    callbacks:lastWork, boot:document.documentElement.dataset.boot, error:document.querySelector('#err').textContent
  }));
}

// The frame as 8-bit RGBA. The canvas holds it only until the task ends, so this runs right after render().
function canvasPixels() {
  const {canvas} = sailQA, copy = new OffscreenCanvas(canvas.width, canvas.height).getContext('2d', {willReadFrequently:true});
  copy.drawImage(canvas, 0, 0);
  return copy.getImageData(0, 0, canvas.width, canvas.height).data;
}

function captureBerth() {
  const stats = {contexts:gameContexts.size, gameCanvas:[...gameContexts].every(context => context.canvas === document.querySelector('#c'))};
  const props = sailQA.harbourRenderer, drawProps = props.draw, castShadow = props.drawShadow;

  function visibleDock(shown, hidden) {
    let count = 0, brightness = 0;
    for (let i=0; i<shown.length; i+=4) {
      if (Math.max(Math.abs(shown[i]-hidden[i]), Math.abs(shown[i+1]-hidden[i+1]),
        Math.abs(shown[i+2]-hidden[i+2])) >= 5) {
        count++;
        brightness += .2126*shown[i] + .7152*shown[i+1] + .0722*shown[i+2];
      }
    }
    return {count, pixels:shown.length/4, luma:count ? brightness/count : 0};
  }

  function castShadowPixels(shown, unshaded) {
    // Pixels the works' own shadow darkens in the final image, and any it lit by mistake.
    let darker = 0, brighter = 0;
    for (let i=0; i<shown.length; i+=4) {
      const luma = k => .2126*k[i] + .7152*k[i+1] + .0722*k[i+2];
      const delta = luma(shown) - luma(unshaded);
      if (delta <= -5) darker++; else if (delta >= 5) brighter++;
    }
    return {darker, brighter, pixels:shown.length/4};
  }

  try {
    // The works layer is cached across frames. Each capture casts it afresh.
    const castFrame = () => { sailQA.worksFit.target = null; sailQA.render(); return canvasPixels(); };
    const shown = castFrame();
    // The berth's props (cargo, camp, turtle) leave the pass.
    props.draw = function() {};
    const hidden = castFrame();
    props.draw = drawProps;
    // An unshaded frame leaves the cargo's cast out of the works' shadow layer.
    props.drawShadow = function() {};
    const unshaded = castFrame();
    return {stats, visible:visibleDock(shown,hidden), shadow:castShadowPixels(shown,unshaded), halted:sailQA.runtimeHalted, backend:sailQA.rendererInfo.actual,
      hour:sailQA.Weather.hour, lantern:sailQA.S.lanternOn, sun:sailQA.Sky.sunCol, cargo:sailQA.harbourRenderer.cargo.assetState};
  } finally {
    props.draw = drawProps; props.drawShadow = castShadow;
  }
}

function verifyDraws(frame) {
  const {stats} = frame;
  assert.equal(frame.halted, false, 'The game and target readbacks must finish without graphics errors');
  assert.equal(frame.backend,'webgpu');
  assert.equal(stats.gameCanvas, true);
  assert.equal(stats.contexts, 1, 'The harbour may not allocate a second graphics context');
  assert.equal(frame.cargo, 'ready');
  const visible = frame.visible;
  // A missing berth cargo changes no pixels.
  assert.ok(visible.count/visible.pixels > .002 && visible.luma > 0,
    'Berth cargo made no visible contribution at ' + frame.hour + 'h: ' + JSON.stringify(visible));
}

async function readyCargo(page) {
  await page.waitForFunction(()=>{
    sailQA.render();
    return sailQA.harbourRenderer.cargo.assetState==='ready';
  },null,{timeout:45000});
  const names=await page.evaluate(()=>sailQA.harbourRenderer.cargo.models.children.map(node=>node.name).sort());
  assert.deepEqual(names,['交接木箱','抄网','果箱','橡木桶','缆绳','铁箍橡木桶','绳柄船箱'].sort());
}

async function entry(browser, base) {
  const page = await browser.newPage({viewport:{width:480,height:320},deviceScaleFactor:1});
  const errors = [], requests = [];
  page.on('pageerror', error=>errors.push(error.message));
  page.on('request', request=>requests.push({url:request.url(),type:request.resourceType()}));
  try {
    await page.addInitScript(seedGame, captureSeed);
    await page.addInitScript(observeContexts);
    await page.addInitScript('window.canvasPixels = ' + canvasPixels);
    await page.addInitScript(observeIdleWork);
    const url = new URL(base);
    url.search = new URLSearchParams({seed:String(captureSeed),test:''});
    await page.goto(url.href,{timeout:120000});
    await page.waitForFunction(()=>window.sailQA?.rendererReady && sailQA.Ledger.loaded || document.querySelector('#err-retry'),null,{timeout:120000});
    assert.ok(await page.evaluate(()=>!!window.sailQA?.rendererReady),await page.locator('#err').innerText());

    // Take the helm before fixing the ship clock for the two lighting measurements.
    await waitForVoyageFrame(page);
    await page.locator('#launch').click();
    assert.ok(await page.evaluate(()=>sailQA.underway && !sailQA.harbourPassage));
    await page.evaluate(()=>sailQA.Ledger.change(draft=>{draft.salvage.returned.home=['keepsake','box'];}));
    await page.evaluate(frameHomeLanding);
    async function measure(hour) {
      await page.evaluate(hour=>{sailQA.Weather.paused=true; sailQA.Weather.hourTgt=null; sailQA.Weather.hour=hour; sailQA.step(1/30);},hour);
      await page.evaluate(settle);
      await readyCargo(page);
      const frame = await page.evaluate(captureBerth);
      verifyDraws(frame);
      console.log(url.protocol,hour+'h','visible cargo pixels',frame.visible.count,'shadowed pixels',frame.shadow.darker);
      return frame;
    }
    // In this seed the storm already lights the lanterns at 15h.
    // Keep verifying both overcast draws and the response of the lamps.
    const day = await measure(15), night = await measure(1);
    assert.deepEqual([day.hour,night.hour],[15,1]);

    assert.ok(night.lantern > .8 && day.lantern < night.lantern, 'Dock lamps must respond to solar time');

    const scripts = requests.filter(request=>request.type==='script');
    if (url.protocol==='file:') {
      assert.equal(scripts.length,0,'The offline game must embed its entire program');
      assert.ok(requests.every(request=>!/^https?:/.test(request.url)),'Offline entry made an HTTP request');
    } else {
      assert.deepEqual(scripts.map(request=>new URL(request.url).pathname.replace(/[a-f0-9]{16}/,'HASH')),
        ['/game.HASH.js'],'Online entry must load one game program');
    }

    await page.setViewportSize({width:540,height:350});
    await page.waitForFunction(()=>sailQA.RenderResolution.width===innerWidth && performance.now()>=sailQA.RT.settleUntil);
    const voyage = await page.evaluate(()=>{
      const before=sailQA.S.dist;
      sailQA.warm(4); sailQA.render();
      return {underway:sailQA.underway,advance:sailQA.S.dist-before,width:sailQA.RT.w,height:sailQA.RT.h,backend:sailQA.rendererInfo.actual,
        error:document.querySelector('#err').textContent,halted:sailQA.runtimeHalted,contexts:gameContexts.size};
    });
    assert.ok(voyage.underway && voyage.advance>.1 && voyage.width>480 && voyage.height>320,JSON.stringify(voyage));
    assert.deepEqual([voyage.backend,voyage.error,voyage.halted,voyage.contexts],['webgpu','',false,1]);

    // The opening weather of this seed hides the sun. Clear it before asking
    // the works' shadow to show: one frame with the cast, one with the layer empty.
    await page.evaluate(()=>{sailQA.Weather.setOverride(0); sailQA.warm(40);});
    await page.evaluate(frameHomeLanding);
    const lit = await measure(15);
    // Compare a sunlit berth with the same berth after dark. In a downpour
    // the night lamps can make the cargo brighter than in the afternoon.
    const dark = await measure(1);
    assert.ok(lit.visible.luma > dark.visible.luma, 'The lit daytime berth must differ from the night image');
    assert.ok(Math.max(...lit.sun) > 1, 'The cleared afternoon must have a sun: ' + JSON.stringify(lit.sun));
    // The lighter's bulwark and deck load hide most of the cargo's cast from this camera, about 36 pixels are left.
    // The overcast frames above measure 0, so a missing cast still fails.
    assert.ok(lit.shadow.darker > 20 && lit.shadow.darker > 3*lit.shadow.brighter,
      'The works’ shadow must darken the berth without lighting anything: ' + JSON.stringify(lit.shadow));
    console.log(url.protocol,'clear 15h','shadowed pixels',lit.shadow.darker,'lit by mistake',lit.shadow.brighter);
    assert.deepEqual(errors,[]);
  } finally { await page.close(); }
}

async function main() {
  const group=process.env.SMOKE_GROUP;
  if (group && !['web','offline'].includes(group)) throw Error('Unknown SMOKE_GROUP: '+group);
  let server, tmp, browser, offline;
  try {
    if (group!=='offline') {
      const pages=renderBuild(true,{diagnostics:true});
      server=http.createServer((request,response)=>{
        const name=new URL(request.url,'http://localhost').pathname.slice(1) || 'index.html';
        if (!pages.has(name)) return response.writeHead(404).end();
        const type=name.endsWith('.js') ? 'text/javascript' : name.endsWith('.html') ? 'text/html;charset=utf-8' : 'application/octet-stream';
        response.writeHead(200,{'Content-Type':type}).end(pages.get(name));
      });
    }
    if (group!=='web') {
      tmp=await fs.mkdtemp(path.join(os.tmpdir(),'lonely-sail-harbour-'));
      const [[name,html]]=renderBuild(false,{diagnostics:true});
      const file=path.join(tmp,name);
      await fs.writeFile(file,html);
      offline=pathToFileURL(file).href;
    }
    if (server) await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve));
    browser=await launchBrowser();
    if (server) await entry(browser,'http://127.0.0.1:'+server.address().port+'/');
    if (offline) await entry(browser,offline);
    console.log('Harbour scene passed:',group || 'web and offline');
  } finally {
    await browser?.close();
    if (server?.listening) await new Promise(resolve=>server.close(resolve));
    if (tmp) await fs.rm(tmp,{recursive:true,force:true});
  }
}
main().catch(error=>{console.error(error);process.exitCode=1;});

