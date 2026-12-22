// Exercise the public site root and the separately downloadable offline game.
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const {createHash} = require('node:crypto');
const http = require('node:http');
const {buffer} = require('node:stream/consumers');
const os = require('node:os');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {setTimeout: delay} = require('node:timers/promises');
const {launchBrowser} = require('./browser.cjs');
const {observeBrowserAudio} = require('./observe-browser-audio.cjs');
const {observeBoot,assertBootProgress} = require('./observe-boot.cjs');

const fileTypes = {'.html':'text/html; charset=utf-8', '.js':'text/javascript', '.css':'text/css', '.json':'application/json', '.jpg':'image/jpeg', '.png':'image/png',
  '.webp':'image/webp', '.woff2':'font/woff2', '.glb':'model/gltf-binary', '.mp4':'video/mp4', '.mp3':'audio/mpeg'};
const isRecording = name => /^assets\/audio\/[^/]+\.mp3$/.test(name);

async function startSite(files = require('./build-game.cjs').renderBuild(true, {previewWebsite:true})) {
  const requests = [];
  const state = {requests, scriptFailure:null, audioFailure:false};
  const server = http.createServer((req, res) => {
    const pathname = new URL(req.url, 'http://localhost').pathname;
    if (pathname === '/favicon.ico') return res.writeHead(204).end();
    const name = pathname.endsWith('/') ? pathname.slice(1) + 'index.html' : pathname.slice(1);
    requests.push(name);
    if (!files.has(name)) return res.writeHead(404).end();
    const hold=state.loadingRetry;
    if (hold && name==='index.html') hold.documents++;
    if (hold && /^assets\/audio\/detail-foley\.[a-f0-9]+\.mp3$/.test(name)) {
      if (hold.documents===1) {
        // Send the successful headers and a byte, then leave the response body in flight.
        res.writeHead(200, {'Content-Type':'image/webp','Cache-Control':'no-store'});
        res.write(files.get(name).subarray(0,1));
        hold.responses.add(res);
        res.once('close',()=>hold.responses.delete(res));
        return;
      }
      hold.recovered++;
    }
    if (name === 'download/lonelysail.html') res.setHeader('Content-Disposition', 'attachment; filename="lonelysail.html"');
    if (isRecording(name) && state.audioFailure) return res.writeHead(404, {'Cache-Control':'no-store'}).end();
    if (name.endsWith('.js')) {
      if (state.scriptFailure === 'missing') return res.writeHead(404, {'Cache-Control':'no-store'}).end();
      if (state.scriptFailure === 'empty') return res.writeHead(200, {'Content-Type':'text/javascript', 'Cache-Control':'no-store'}).end();
    }
    res.writeHead(200, {'Content-Type':fileTypes[path.extname(name)],
      'Cache-Control':name === 'index.html' ? 'no-cache' : 'public, max-age=600'}).end(files.get(name));
  });
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
  return Object.assign(state, {url:'http://127.0.0.1:' + server.address().port + '/', server});
}

function selectedWeather(page) {
  return page.locator('#weather-mode option:checked').textContent();
}

async function repeatVisits(page,site) {
  await page.addInitScript(()=>{
    // A slow readback can cross the first eleven-second cut to another sea. Sample
    // the label and the normal gameplay control in the first frame's own turn.
    const presented=new MutationObserver(()=>{
      if (!document.documentElement.hasAttribute('data-scene-presented')) return;
      window.firstVoyageWeather={
        label:document.getElementById('departure-weather').textContent,
        weather:document.querySelector('#weather-mode option:checked').textContent
      };
      presented.disconnect();
    });
    presented.observe(document,{subtree:true,attributes:true,attributeFilter:['data-scene-presented']});
  });
  const openings=[];
  const programs=()=>site.requests?.filter(name => /^game\..+\.js$/.test(name)).length;
  const downloaded=programs();
  for(let i=0;i<7;i++) {
    await page.goto(site.url,{waitUntil:'commit'});
    await page.locator('html[data-scene-presented]').waitFor({state:'attached'});
    const {label,weather}=await page.evaluate(()=>window.firstVoyageWeather);
    assert.ok(label.includes(weather));
    assert.notEqual(weather,openings.at(-1),'Consecutive unseeded visits must open on different skies');
    openings.push(weather);
  }
  console.log('Consecutive visits:',openings.join(', '));
  // The entry reads the program for its progress and then runs it from the HTTP cache: one download, repeat visits none.
  // A deployed preview keeps no request log.
  if (site.requests) assert.equal(programs()-downloaded,1);
}

// Accelerate the shell's long timeout while the game script is held at the network.
// Keep the GPU animation on the browser's own RAF timestamps and performance clock.
async function installPassageClock(page) {
  const graphicsClock=await page.evaluateHandle(()=>({
    request:window.requestAnimationFrame,cancel:window.cancelAnimationFrame,performance:window.performance
  }));
  try {
    await page.clock.install();
    await graphicsClock.evaluate(clock=>{
      window.requestAnimationFrame=clock.request;
      window.cancelAnimationFrame=clock.cancel;
      Object.defineProperty(window,'performance',{configurable:true,value:clock.performance});
    });
  } finally { await graphicsClock.dispose(); }
}

async function queuedVoyage(page, site) {
  let release, releaseAudio;
  const gameGate=new Promise(resolve=>{release=resolve;});
  const audioGate=new Promise(resolve=>{releaseAudio=resolve;});
  const requests=[];
  page.on('request',request=>{
    if (request.url().startsWith(site.url)) requests.push(new URL(request.url()).pathname.slice(1));
  });
  await page.route('**/game.*.js',async route=>{await gameGate; await route.continue();});
  await page.route('**/assets/audio/*.mp3',async route=>{await audioGate; await route.continue();});
  try {
    await page.goto(site.url+'?seed=4', {waitUntil:'commit'});
    const label=page.locator('#departure-weather');
    await label.waitFor();
    await installPassageClock(page);
    assert.ok((await label.textContent()).includes('风暴'));
    assert.equal(await page.evaluate(()=>window.renderSurfaces.size),0);
    assert.ok(!requests.some(name=>name.includes('harbour-cover')),'The old painted cover is not a startup resource');
    const locked=await label.textContent();
    await page.clock.fastForward(22500);
    assert.equal(await label.textContent(),locked,'The initial sky stays selected until the game draws its first frame');
    assert.equal(await page.locator('html[data-controls-ready]').count(),0);
    await page.locator('#launch').tap();
    const quote=page.locator('#boot-quote');
    assert.ok(await quote.isVisible());
    const seenQuotes=new Set([await quote.textContent()]);
    for (let i=0;i<2;i++) {
      await page.clock.fastForward(11000);
      const next=await quote.textContent();
      assert.ok(!seenQuotes.has(next),'Loading copy must not repeat in its first round: '+next);
      seenQuotes.add(next);
    }
    assert.equal(seenQuotes.size,3);
    assert.equal(await label.textContent(),locked,'Requesting departure keeps this sky while downloads finish');
    assert.ok(await page.locator('#boot-heading').isVisible());
    assert.ok(await page.locator('#boot-progress').isVisible());
    assert.deepEqual(await page.evaluate(() => {
      const root=document.documentElement;
      return [root.hasAttribute('data-departing'),window.observedAudioContexts.length,root.dataset.boot];
    }), [true, 1, 'loading']);
    release();
    await page.locator('html[data-scene-presented]').waitFor({state:'attached'});
    assert.equal(await page.locator('html[data-boot=loading][data-departing]:not([data-underway])').count(),1);
    assert.ok(locked.includes(await selectedWeather(page)),
      'The game opens with the sky selected while the runtime was downloading');
    await checkScene(page);
    const previous=await page.evaluate(()=>window.voyageDraws);
    await page.waitForFunction(count=>window.voyageDraws>count,previous,{polling:100});
  } finally {
    release();
    releaseAudio();
    await page.unrouteAll({behavior:'wait'});
  }
  await waitForSailing(page);
  assert.deepEqual(await page.evaluate(() => window.observedAudioContexts.map(audio => audio.state)), ['running']);
  assert.equal(await page.locator('#deck-vessel').textContent(), '白鹭');
  await waitForCoast(page);
  await waitForFoleyBanks(page);
  assert.equal(requests.filter(isRecording).length, 3);
  const packaged=await page.locator('script[data-game]').evaluate(script=>({assets:JSON.parse(script.dataset.assets),
    onDemand:JSON.parse(script.dataset.onDemand)}));
  const path=name=>new URL(name,site.url).pathname.slice(1);
  assert.ok(packaged.assets.some(name=>name.endsWith('.glb')) && packaged.assets.some(name=>name.includes('chart-paper')));
  assert.equal(packaged.assets.some(name=>name.includes('chart-world')),false,'World outlines ship with the simulation');
  const startup=packaged.assets.filter(name=>!packaged.onDemand.includes(name));
  assert.ok(startup.every(name=>requests.includes(path(name))),'Every startup game asset arrived before the helm');
  assert.ok(startup.some(name=>name.startsWith('assets/coast/')) && startup.some(name=>name.startsWith('assets/audio/')) &&
    startup.some(name=>name.startsWith('assets/harbour/')) && packaged.onDemand.some(name=>name.includes('chart-paper')),
    'The coast, the recordings and the berth cargo gate the helm; the chart art does not');
  // On-demand files start once every startup file is in the document, and every file is then retained.
  const retained=()=>page.evaluate(names=>names.every(name=>performance.getEntriesByType('resource').some(entry=>entry.name.endsWith(name))),packaged.assets);
  for (const deadline=Date.now()+60000; !await retained() && Date.now()<deadline;)
    await new Promise(resolve=>setTimeout(resolve,100));
  const timing=await page.evaluate(names=>names.map(name=>{
    const entry=performance.getEntriesByType('resource').find(entry=>entry.name.endsWith(name));
    return entry && [entry.startTime,entry.responseEnd];
  }),packaged.assets);
  assert.ok(timing.every(Boolean),'Every packaged game asset was requested');
  const lastStartup=Math.max(...timing.filter((_,i)=>!packaged.onDemand.includes(packaged.assets[i])).map(([,end])=>end));
  // The browser requests the page icon from its <link> by itself; only the game's own downloads are ordered.
  const gameDownload=name=>packaged.onDemand.includes(name) && !name.includes('/favicon.');
  const firstOnDemand=Math.min(...timing.filter((_,i)=>gameDownload(packaged.assets[i])).map(([start])=>start));
  assert.ok(firstOnDemand>=lastStartup,`On-demand files waited for the startup files (${firstOnDemand} < ${lastStartup})`);
  assert.ok(!requests.some(name=>name.startsWith('assets/discover/')),'Playing does not preload the separate promotional site');
  assert.ok(await page.locator('#departure-footer').isHidden());
  await checkBrand(page, true);
  await checkIcons(page, true);
  await page.keyboard.down('a');
  try {
    await page.locator('#helm-read').filter({hasText:/左舵 [1-9]/}).waitFor({state:'attached'});
  } finally { await page.keyboard.up('a'); }

  // Routing turns the HTTP cache off here, so the progress stream and the script each reach the server (repeatVisits
  // checks that a cached visit downloads the program once).
  assert.equal(requests.filter(name => /^game\..+\.js$/.test(name)).length, 2);
  await checkScene(page);
}

async function canvasCrop(page, canvas) {
  const clip=await canvas.boundingBox();
  assert.ok(clip && clip.width>0 && clip.height>0,'Expected a visible voyage canvas');
  // The canvas fills the viewport; clipping captures its real pixels without entering
  // the locator scroll/stability animation loop while the render clock is being driven.
  return page.screenshot({clip});
}

// Keep the last map painting in flight after the production ocean starts drawing.
async function delayedResource(page, site) {
  const asset='**/chart-landmarks.*.webp';
  let release,releaseGame;
  const gameGate=new Promise(resolve=>{releaseGame=resolve;});
  await page.route('**/game.*.js',async route=>{await gameGate; await route.continue();});
  const gate=new Promise(resolve=>{ release=resolve; });
  await page.route(asset,async route=>{await gate; await route.continue();});
  try {
    await page.goto(site.url+'?seed=1',{waitUntil:'commit'});
    await page.locator('#departure-weather').waitFor();
    await installPassageClock(page);
    releaseGame();
    await page.locator('html[data-scene-presented]').waitFor({state:'attached',timeout:90000});
    await checkScene(page);
    const sea=page.locator('#c'), beforeFrame=await canvasCrop(page,sea);
    const draws=await page.evaluate(()=>window.voyageDraws);
    await page.waitForFunction(previous=>window.voyageDraws>previous,draws,{polling:100});
    assert.notDeepEqual(await canvasCrop(page,sea),beforeFrame,'The voyage canvas animates before the chart arrives');
    const label=page.locator('#departure-weather'), harbour=await label.textContent();
    await page.locator('html[data-boot=ready]').waitFor({state:'attached'});
    await page.clock.fastForward(11000);
    await page.waitForFunction(harbour=>document.getElementById('departure-weather').textContent!==harbour,harbour);
    const distant=await label.textContent();
    await page.clock.fastForward(9000);
    assert.equal(await label.textContent(),distant);
    await page.clock.fastForward(2500);
    await page.waitForFunction(distant=>document.getElementById('departure-weather').textContent!==distant,distant);
    // The painting is on demand: it holds back neither the ready voyage nor its departure.
    assert.equal(await page.locator('#boot-reload').isVisible(),false,'No reload action before launch');
    await page.locator('html[data-boot=ready]:not([data-underway])').waitFor({state:'attached'});
    await page.locator('#launch').tap();
    await waitForSailing(page);
    // The first impression must already have all four landmarks.
    await page.keyboard.press('g');
    await page.locator('#chart[open]').waitFor();
    await page.evaluate(()=>{
      const c=document.getElementById('chart-plot').getContext('2d'), draw=c.drawImage;
      window.chartPrints=[];
      c.drawImage=function(image,...args){
        if(image.id?.startsWith('chart-landmarks')) window.chartPrints.push(image.id);
        return draw.call(this,image,...args);
      };
    });
    await page.locator('#chart-local').click();
    assert.ok(await page.evaluate(()=>window.chartPrints.includes('chart-landmarks-proof')));
    assert.equal(await page.evaluate(()=>!!document.getElementById('chart-landmarks').getAttribute('src')),false,
      'The map painting is still in flight');
  } finally {releaseGame(); release(); await page.unrouteAll({behavior:'wait'});}
  await waitForChartImage(page,'chart-landmarks');
  await checkChartImages(page,['chart-paper','chart-landmarks']);
  await page.locator('#chart-world').click();
  assert.equal(await page.locator('#chart-world').getAttribute('aria-pressed'),'true');
  await page.keyboard.press('Escape');
  await waitForOneDeparture(page);
  await firstUseOffline(page);
}

// A startup file that stays in flight keeps the voyage loading after the launch
// tap. Waiting remains the default; the reload action is the player's to use.
async function stalledStartup(page, site) {
  const asset='**/assets/audio/detail-foley.*.mp3';
  let release,releaseGame;
  const gameGate=new Promise(resolve=>{releaseGame=resolve;});
  await page.route('**/game.*.js',async route=>{await gameGate; await route.continue();});
  const gate=new Promise(resolve=>{ release=resolve; });
  await page.route(asset,async route=>{await gate; await route.continue();});
  await page.addInitScript(observeBoot);
  try {
    await page.goto(site.url+'?seed=1',{waitUntil:'commit'});
    await page.locator('#departure-weather').waitFor();
    await installPassageClock(page);
    releaseGame();
    await page.locator('html[data-scene-presented]').waitFor({state:'attached',timeout:90000});
    await checkScene(page);
    assert.equal(await page.locator('html[data-boot=loading]:not([data-underway])').count(),1);
    assert.equal(await page.locator('#boot-reload').isVisible(),false,'No reload action before launch');
    await page.locator('#launch').tap();
    await page.evaluate(()=>document.getElementById('launch').click());
    assert.equal(await page.locator('html[data-departing][data-boot=loading]:not([data-underway])').count(),1);
    await page.getByRole('button',{name:'重新加载',exact:true}).waitFor({state:'visible'});
  } finally {releaseGame(); release(); await page.unrouteAll({behavior:'wait'});}
  await waitForSailing(page);
  await assertBootProgress(page);
  assert.ok(await page.evaluate(()=>window.bootLog.some(([line,value])=>line==='正在载入航行程序' && value>0)),
    'The program download moves the bar');
  // A diagnostic report names the release of a web build.
  const [download]=await Promise.all([page.waitForEvent('download'), page.evaluate(()=>{
    const box=document.getElementById('telemetry-toggle');
    box.checked=true; box.dispatchEvent(new Event('change'));
    [...document.querySelectorAll('button')].find(button=>button.textContent==='Download JSON').click();
  })]);
  const {build}=JSON.parse(await buffer(await download.createReadStream()));
  assert.equal(build.edition,'web');
  assert.equal('game.'+build.id+'.js', await page.locator('script[data-game]').getAttribute('data-game'));
  assert.equal(await page.locator('#boot-reload').isVisible(),false,'Reload action ends when the sea is ready');
  await waitForOneDeparture(page);
}

// Read the actual stored log via the same account the player can export.
async function waitForOneDeparture(page) {
  const deadline=Date.now()+(process.env.CI ? 90000 : 30000);
  do {
    const recorded=await page.evaluate(async () => {
      const db=await new Promise((resolve,reject)=>{
        const request=indexedDB.open('lone-sail.harbour');
        request.onsuccess=()=>resolve(request.result);
        request.onerror=()=>reject(request.error);
      });
      try {
        const account=await new Promise((resolve,reject)=>{
          const request=db.transaction('accounts').objectStore('accounts').get('captain');
          request.onsuccess=()=>resolve(request.result);
          request.onerror=()=>reject(request.error);
        });
        const voyages=account?.logbook?.voyages;
        return voyages?.length===1 && voyages[0].events.filter(event=>event.id==='departure').length===1;
      } finally { db.close(); }
    });
    if (recorded) return;
    await delay(150);
  } while (Date.now()<deadline);
  assert.fail('Expected exactly one committed departure in the voyage log');
}

async function reloadDuringLoading(page,site) {
  const url=site.url+'?seed=1#loading-retry-smoke';
  const hold={documents:0,recovered:0,responses:new Set()};
  site.loadingRetry=hold;
  try {
    await page.goto(url,{waitUntil:'commit'});
    await page.locator('html[data-scene-presented]').waitFor({state:'attached'});
    // Rendering can start before Chromium requests the recording; await the server's witness too.
    const deadline=Date.now()+(process.env.CI ? 90000 : 30000);
    while (!hold.responses.size && Date.now()<deadline) await delay(50);
    assert.ok(hold.responses.size>0,'Expected a live partial HTTP 200 recording response');
    await page.evaluate(()=>localStorage.setItem('lone-sail.test-loading-retry','keep'));
    await page.locator('#launch').tap();
    const reload=page.getByRole('button',{name:'重新加载',exact:true});
    await reload.waitFor({state:'visible'});
    assert.equal(hold.documents,1,'The waiting state has not refreshed by itself');
    assert.equal(await page.locator('html[data-boot=loading][data-departing]:not([data-underway])').count(),1);
    await Promise.all([page.waitForNavigation({waitUntil:'commit'}),reload.tap()]);
    assert.equal(page.url(),url,'Reload keeps the query and fragment');
    await page.locator('html[data-boot=ready][data-scene-presented]').waitFor({state:'attached'});
    assert.equal(hold.documents,2,'Only the manual reload requests another document');
    assert.ok(hold.recovered>0,'The new document fetched the full recording');
    assert.equal(await reload.isVisible(),false);
    assert.equal(await page.evaluate(()=>localStorage.getItem('lone-sail.test-loading-retry')),'keep');
    assert.equal(await page.locator('html[data-underway]').count(),0,'The previous click is not replayed on refresh');
    await page.locator('#launch').tap();
    await waitForSailing(page);
    await waitForOneDeparture(page);
  } finally {
    site.loadingRetry=null;
    for (const response of hold.responses) response.destroy();
  }
}

async function firstUseOffline(page) {
  // The document retains every packaged file, on demand included, before the network leaves.
  const packaged=await page.evaluate(()=>JSON.parse(document.querySelector('script[data-assets]').dataset.assets));
  const retained=()=>page.evaluate(names=>names.every(name=>performance.getEntriesByType('resource').some(entry=>entry.name.endsWith(name))),packaged);
  for (const deadline=Date.now()+60000; !await retained() && Date.now()<deadline;)
    await new Promise(resolve=>setTimeout(resolve,100));
  assert.ok(await retained(),'Every packaged game asset is retained');
  const missing=[];
  const watch=request=>{
    if (/^https?:/.test(request.url()) && /\/assets\//.test(new URL(request.url()).pathname)) missing.push(request.url());
  };
  page.on('request',watch);
  const session=await page.context().newCDPSession(page);
  await session.send('Network.enable');
  await session.send('Network.setCacheDisabled',{cacheDisabled:true});
  await page.context().setOffline(true);
  try {
    if (await page.locator('#launch').isVisible()) await page.locator('#launch').tap();
    await page.keyboard.press('g');
    await page.locator('#chart[open]').waitFor();
    await checkChartImages(page,['chart-paper','chart-landmarks']);
    await page.locator('#chart-local').click();
    await checkChartImages(page,['chart-landmarks']);
    await page.keyboard.press('Escape');
    await page.keyboard.press('b');
    await page.locator('#fleet[open]').waitFor();
    assert.ok(await page.locator('#fleet-list canvas').count()>0);
    await page.keyboard.press('Escape');
    await page.locator('#port-open').click();
    await page.locator('[data-office=journal]').click();
    await page.locator('#nature-open').waitFor();
    await page.locator('#nature-open').click();
    await page.locator('#nature-shutter').waitFor();
    await page.locator('#nature-stow').click();
    await waitForFoleyBanks(page);
    await checkScene(page);
    assert.deepEqual(missing,[],'First use made an external game-asset request after departure');
  } finally {
    page.off('request',watch);
    await page.context().setOffline(false); await session.detach();
  }
}

async function failedAsset(page,site) {
  let fail=true, attempts=0;
  // A startup file still stops the voyage before the helm; the on-demand case is lateAsset.
  await page.route('**/assets/coast/bedrock-albedo.*.jpg',route=>{
    attempts++;
    return fail ? route.fulfill({status:503,body:'temporarily unavailable'}) : route.continue();
  });
  await page.goto(site.url,{waitUntil:'domcontentloaded'});
  await page.locator('#err-retry').waitFor();
  assert.ok(attempts>0);
  assert.equal(await page.locator('html').getAttribute('data-boot'),'error');
  assert.equal(await page.locator('html[data-underway]').count(),0);
  const before=attempts;fail=false;
  await page.locator('#err-retry').click();
  await page.locator('html[data-boot=ready]').waitFor();
  assert.ok(attempts>before);
  assert.equal(await page.locator('#err').innerText(),'');
}

// The page icon is decoration. A missing one leaves the helm to the sea.
async function missingIcon(page,site) {
  await page.route('**/assets/ui/favicon.*.png',route=>route.fulfill({status:404,body:''}));
  try {
    await page.goto(site.url+'?seed=1',{waitUntil:'commit'});
    await page.locator('html[data-boot=ready]').waitFor({state:'attached'});
    assert.equal(await page.locator('#err').innerText(),'');
  } finally { await page.unrouteAll({behavior:'wait'}); }
}

// An on-demand file that fails once stops nothing: it is fetched again on its
// own, and the chart has its painting when it opens.
async function lateAsset(page,site) {
  let attempts=0;
  await page.route('**/chart-landmarks.*.webp',route=>{
    attempts++;
    return attempts===1 ? route.fulfill({status:503,body:'temporarily unavailable'}) : route.continue();
  });
  try {
    await page.goto(site.url,{waitUntil:'domcontentloaded'});
    await page.locator('html[data-boot=ready]').waitFor();
    assert.equal(await page.locator('#err').innerText(),'');
    // On-demand files queue behind the startup files, so the first attempt can follow the helm.
    // eslint-disable-next-line no-restricted-syntax -- polling interval for a request seen only in Node
    for (const deadline=Date.now()+60000; !attempts && Date.now()<deadline;) await page.waitForTimeout(100);
    // eslint-disable-next-line no-restricted-syntax -- time must pass to show no immediate refetch
    await page.waitForTimeout(500);
    assert.equal(attempts,1,'The failed painting is not refetched at once');
    await waitForChartImage(page,'chart-landmarks');
    assert.ok(attempts>=2,'The painting was requested again');
    await page.locator('#launch').tap();
    await waitForSailing(page);
    await page.keyboard.press('g');
    await page.locator('#chart[open]').waitFor();
    await checkChartImages(page,['chart-landmarks']);
  } finally { await page.unrouteAll({behavior:'wait'}); }
}

function observePassageGraphics() {
  const sources=new Set(), create=GPUDevice.prototype.createShaderModule;
  GPUDevice.prototype.createShaderModule=function(descriptor) {
    sources.add(descriptor.code);
    return create.call(this,descriptor);
  };
  window.passageGraphics=()=>({sources:[...sources]});
}

async function renderFingerprint(frame) {
  const {sources}=await frame.evaluate(()=>window.passageGraphics());
  const passes={vessel:'uCanvasColor',ocean:'uNearCentre',sky:'uMeteorHead',lightning:'vWeight',rain:'vRainLight'};
  return Object.fromEntries(Object.entries(passes).map(([name,identifier])=>{
    const matches=sources.filter(source=>source.includes(identifier)).sort();
    assert.ok(matches.length>0,'Missing '+name+' shader');
    return [name,createHash('sha256').update(matches.join('\n')).digest('hex')];
  }));
}

// The public introduction runs its own read-only view of the game's sea and ship.
async function discoverVoyage(page, site) {
  await page.addInitScript(observePassageGraphics);
  await page.goto(site.url,{waitUntil:'commit'});
  await page.locator('html[data-boot=ready]').waitFor();
  const gameplayRenderer=await renderFingerprint(page);
  site.requests.length=0;
  await page.locator('#discover-link').click();
  assert.equal(new URL(page.url()).pathname,'/discover/');
  assert.ok(!site.requests.some(name=>/voyage-film.*\.mp4$/.test(name) || /^game\./.test(name)));
  const cover=page.locator('.sail-cover');
  await page.locator('.sail-cover[data-surface=live]').waitFor();
  assert.equal(await page.locator('#c').count(),0,'The website runs its observer inside the background frame');
  const first=await cover.getAttribute('data-scene');
  const observer=page.frames().find(frame=>new URL(frame.url()).pathname==='/discover/observer/');
  assert.ok(observer,'The local website embeds its own game observer');
  await checkScene(observer);
  assert.deepEqual(await renderFingerprint(observer),gameplayRenderer,'Both entry points compile the same voyage shaders');
  assert.equal(await page.locator('.sail-passage').evaluate(frame=>frame.inert && frame.tabIndex<0),true);
  assert.ok(!site.requests.some(isRecording),'Watching the background does not fetch game audio');
  assert.ok(!site.requests.some(name=>/-passage\..*\.mp4$/.test(name)));
  assert.equal(await page.locator('.sail-controls button').count(),1,'Only pause is interactive');
  await page.waitForFunction(previous=>document.querySelector('.sail-cover').dataset.scene!==previous,first,{polling:100});
  await page.locator('.sail-motion').click();
  await page.locator('.sail-cover[data-motion=still][data-surface=live]').waitFor();
  await page.getByRole('navigation', {name:'主导航'}).getByRole('link', {name:'航海指南'}).click();
  await page.getByRole('heading', {name:'第一次出港'}).waitFor();
  assert.equal(await page.locator('link[rel="canonical"]').getAttribute('href'), 'https://wiki.lonelysail.app/guide/');
  await page.getByRole('link', {name:'孤帆官网首页'}).click();
  await page.locator('#watch-film').click();
  await page.waitForFunction(() => document.querySelector('#film video').currentTime > 0);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => document.querySelector('#film video').paused && document.activeElement.id === 'watch-film');
  await page.getByRole('link', {name:/白沙浅湾/}).click();
  await page.locator('html[data-boot=ready][data-underway]').waitFor();
  const query = new URL(page.url()).searchParams;
  assert.equal(query.get('scene'), 'glass-lagoon');
  assert.ok(query.has('practice'));
  assert.equal(await page.locator('#scene-course').inputValue(),'glass-lagoon');
}

async function reducedMotionAndReplay(page, site) {
  // Drop the chart setting launchBrowser stores, so only what the website writes is left.
  await page.addInitScript(()=>localStorage.removeItem('lone-sail.chart-survey'));
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.route('**/discover/observer/', route => route.fulfill({status:404, contentType:'text/html', body:'Observer unavailable'}));
  site.requests.length = 0;
  await page.goto(site.url + 'discover/');
  await page.getByRole('button', {name:'播放自动航行'}).waitFor();
  assert.ok(!site.requests.some(name => name.includes('/observer/') || /-passage\..*\.mp4$/.test(name)),
    'Reduced motion should load the still cover without any moving background');
  await page.getByRole('button', {name:'播放自动航行'}).click();
  await page.waitForFunction(() => document.querySelector('.sail-cover').dataset.surface === 'replay'
    && document.querySelector('.sail-replay').currentTime > 0);
  assert.deepEqual(await page.locator('.sail-replay').evaluate(video => [video.muted,video.loop,video.controls]), [true,true,false]);
  await page.getByRole('button', {name:'暂停自动航行'}).click();
  assert.equal(await page.locator('.sail-replay').evaluate(video => video.paused), true);
  const first = await page.evaluate(() => JSON.parse(localStorage.getItem('lonelysail.website.opening')));
  await page.reload();
  await page.getByRole('button', {name:'播放自动航行'}).waitFor();
  const next = await page.evaluate(() => JSON.parse(localStorage.getItem('lonelysail.website.opening')));
  for (const key of ['id','hour','band']) assert.notEqual(first[key], next[key], key + ' changes on reopening');
  assert.deepEqual(await page.evaluate(() => Object.keys(localStorage)), ['lonelysail.website.opening'],
    'Only the website presentation preference may be written');

}

// Deep links and language choices must always keep the reader in the same chapter.
async function localizedChapter(page, site) {
  const route = 'discover/ja/guide/?from=site#questions';
  await page.goto(site.url + route);
  assert.equal(await page.locator('html').getAttribute('lang'), 'ja');
  await page.locator('details.language summary').click();
  await page.locator('a[data-language="en"]').click();
  await page.waitForURL(site.url + 'discover/en/guide/?from=site#questions');
  assert.equal(await page.locator('html').getAttribute('lang'), 'en');
  await page.goto('about:blank');
  await page.goto(site.url + 'discover/');
  await page.waitForURL(site.url + 'discover/en/');
  assert.equal(await page.locator('html').getAttribute('lang'), 'en');
}

// Observe the browser API actually presenting the voyage, including the Linux WebGL2 fallback.
function watchVoyageFrame() {
  window.voyageDraws=0;
  window.renderSurfaces=new Map();
  window.deviceLost=null;
  window.gpuErrors=[];
  const get=HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext=function(type,...args) {
    const context=get.call(this,type,...args);
    if (context && (type==='webgpu' || type==='webgl2')) window.renderSurfaces.set(this,context);
    return context;
  };
  // Offscreen passes alone do not put a frame on screen. Track the draw
  // target without forcing a synchronous readback on every mesh.
  const gl=WebGL2RenderingContext.prototype, offscreen=new WeakSet();
  const bind=gl.bindFramebuffer;
  gl.bindFramebuffer=function(target,buffer) {
    bind.call(this,target,buffer);
    if (target!==this.READ_FRAMEBUFFER) {
      if (buffer) offscreen.add(this);
      else offscreen.delete(this);
    }
  };
  for (const method of ['drawArraysInstanced','drawElementsInstanced']) {
    const draw=gl[method];
    gl[method]=function(...args) {
      draw.apply(this,args);
      if (this.canvas.id==='c' && !offscreen.has(this)) window.voyageDraws++;
    };
  }
  if (!navigator.gpu) return;
  const present=GPUCanvasContext.prototype.getCurrentTexture;
  GPUCanvasContext.prototype.getCurrentTexture=function() {
    if (this.canvas.id==='c') window.voyageDraws++;
    return present.call(this);
  };
  const request=GPUAdapter.prototype.requestDevice;
  GPUAdapter.prototype.requestDevice=async function(...args) {
    const device=await request.apply(this,args);
    device.lost.then(info=>{window.deviceLost=info.reason;});
    device.addEventListener('uncapturederror',event=>window.gpuErrors.push(event.error.message));
    return device;
  };
}

async function checkScene(page) {
  assert.deepEqual(await page.evaluate(() => {
    const canvas=document.querySelector('#c');
    const context=window.renderSurfaces.get(canvas);
    if (context instanceof WebGL2RenderingContext) {
      if (context.isContextLost()) window.deviceLost='webglcontextlost';
      const error=context.getError();
      if (error!==context.NO_ERROR) window.gpuErrors.push(error);
    }
    return [window.voyageDraws > 0, window.renderSurfaces.size, context?.canvas === canvas, window.deviceLost, window.gpuErrors.length,
      typeof window.sailQA, typeof window.GAME, typeof Boat, typeof Ledger];
  }), [true,1,true,null,0,'undefined','undefined','undefined','undefined']);
}

// Count decoded banks on the browser's audio context, including embedded offline data.
function observeFoleyBanks() {
  const decode = BaseAudioContext.prototype.decodeAudioData;
  window.decodedFoleyBanks = 0;
  BaseAudioContext.prototype.decodeAudioData = async function(...args) {
    const bank = await decode.apply(this, args);
    if (bank.length > 0) window.decodedFoleyBanks++;
    return bank;
  };
}

async function waitForFoleyBanks(page) {
  await page.waitForFunction(() => window.decodedFoleyBanks === 3,null,{polling:100});
}

async function checkChartImages(page, ids) {
  const widths=await page.evaluate(async names=>Promise.all(names.map(async id=>{
    const image=document.getElementById(id);
    await image.decode();
    return image.naturalWidth;
  })),ids);
  assert.ok(widths.every(width=>width>0));
}

async function waitForChartImage(page, id) {
  await page.waitForFunction(id=>{
    const image=document.getElementById(id);
    return !!image?.getAttribute('src') && image.naturalWidth>0;
  },id,{polling:100,timeout:90000});
}

async function waitForCoast(page) {
  const widths=await page.locator('#coast-materials img').evaluateAll(images=>Promise.all(images.map(async image=>{
    await image.decode(); return image.naturalWidth;
  })));
  assert.ok(widths.length && widths.every(width=>width>0));
}

async function waitForSailing(page) {
  await page.locator('html[data-boot=ready][data-underway]').waitFor();
  await page.locator('#status').filter({hasText:/已航 [1-9]/}).waitFor({state:'attached'});
}

async function checkBrand(page, online) {
  const title = '孤帆 · LonelySail｜免费 3D 帆船航海游戏';
  const site = 'https://lonelysail.app/';
  assert.equal(await page.title(), title);
  assert.equal(await page.locator('#departure-name [lang="en"]').textContent(), 'LonelySail');
  assert.equal(await page.locator('link[rel="canonical"]').getAttribute('href'), site);
  const socialTitle = page.locator('meta[property="og:title"]');
  const socialUrl = page.locator('meta[property="og:url"]');
  if (online) {
    assert.equal(await socialTitle.getAttribute('content'), 'LonelySail | Free 3D sailing game');
    assert.equal(await socialUrl.getAttribute('content'), site);
  } else {
    assert.equal(await socialTitle.count(), 0);
    assert.equal(await socialUrl.count(), 0);
  }
}

async function checkIcons(page, online) {
  const icon = await page.locator('link[rel="icon"]').getAttribute('href');
  assert.equal(await page.locator('link[rel="apple-touch-icon"]').getAttribute('href'), icon);
  assert.match(icon, online ? /^blob:/ : /^data:image\/png;base64,/);
  assert.deepEqual(await page.evaluate(src => new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve([img.naturalWidth, img.naturalHeight]);
    img.onerror = () => reject(new Error('The favicon did not load'));
    img.src = src;
  }), icon), [180, 180]);
}

async function retryAndDirectVoyage(page, site) {
  const retry = page.locator('#err-retry');
  for (const [failure, message] of [['missing', /下载失败/], ['empty', /未完整载入/]]) {
    site.scriptFailure = failure;
    await page.goto(site.url + '?scene=13');
    await retry.waitFor();
    assert.match(await page.locator('#err').innerText(), message);
    assert.equal(await page.locator('html').getAttribute('data-boot'), 'error');
  }
  site.scriptFailure = null;
  site.requests.length = 0;
  await Promise.all([page.waitForNavigation({waitUntil:'domcontentloaded'}), retry.click()]);
  await page.locator('html[data-boot=ready][data-underway]').waitFor();
  assert.equal(await page.locator('#scene-course').inputValue(), '13');
  assert.equal(await page.locator('#deck-vessel').textContent(), '白鹭');
  assert.equal(site.requests.filter(name => name.endsWith('.js')).length, 1);
  assert.ok(await page.evaluate(()=>performance.getEntriesByType('resource').some(r=>r.name.endsWith('.glb'))));
  await checkScene(page);
  await firstUseOffline(page);
}

async function failedFoleyDecode(page,site) {
  await page.addInitScript(() => {
    const decode=BaseAudioContext.prototype.decodeAudioData;
    const createBuffer=BaseAudioContext.prototype.createBuffer;
    const start=AudioBufferSourceNode.prototype.start, synthesized=new WeakSet();
    window.syntheticAmbienceLoops=0;
    BaseAudioContext.prototype.createBuffer=function(...args) {
      const buffer=createBuffer.apply(this,args);
      if (window.observedAudioContexts.includes(this)) synthesized.add(buffer);
      return buffer;
    };
    AudioBufferSourceNode.prototype.start=function(...args) {
      if (this.loop && synthesized.has(this.buffer)) window.syntheticAmbienceLoops++;
      return start.apply(this,args);
    };
    window.rejectedFoleyBanks=0;
    window.unhandledFoleyErrors=[];
    window.addEventListener('unhandledrejection',event=>window.unhandledFoleyErrors.push(String(event.reason)));
    BaseAudioContext.prototype.decodeAudioData=async function(...args) {
      try { return await decode.apply(this,args); }
      catch(error) {window.rejectedFoleyBanks++;throw error;}
    };
  });
  let release, attempts=0;
  const gate=new Promise(resolve=>{release=resolve;});
  await page.route('**/assets/audio/detail-foley.*.mp3',async route=>{
    attempts++;
    await gate;
    await route.fulfill({status:200,contentType:'audio/mpeg',body:Buffer.from('invalid sample bank')});
  });
  try {
    await page.goto(site.url+'?seed=1',{waitUntil:'commit'});
    await page.locator('html[data-scene-presented]').waitFor({state:'attached'});
    await checkScene(page);
    await page.locator('#launch').tap();
    assert.equal(await page.locator('html[data-departing][data-boot=loading]').count(),1);
    release();
    await page.locator('html:not([data-boot=loading])').waitFor({state:'attached'});
    await page.waitForFunction(()=>window.rejectedFoleyBanks===1 && window.decodedFoleyBanks===2,null,{polling:100});
    const boot=await page.locator('html').getAttribute('data-boot');
    console.log('Corrupt recorded detail bank:',JSON.stringify({boot,requests:attempts,decoded:2,rejected:1}));
    assert.equal(boot,'ready','A rejected optional Foley decode must not block the first voyage');
    await waitForSailing(page);
    await checkScene(page);
    assert.equal(attempts,1);
    assert.ok(await page.evaluate(()=>window.syntheticAmbienceLoops>0),'Synthetic ambience still starts');
    assert.deepEqual(await page.evaluate(()=>window.observedAudioContexts.map(audio=>audio.state)),['running']);
    assert.deepEqual(await page.evaluate(()=>window.unhandledFoleyErrors),[]);
  } finally {release(); await page.unrouteAll({behavior:'wait'});}
}

const chartFontRoute='**/assets/fonts/sail-chart.*.woff2';

function waitForChartFont(page,status) {
  return page.waitForFunction(expected=>Array.from(document.fonts).some(face=>
    face.family.includes('Sail Chart') && face.status===expected),status);
}

async function delayedDecorativeFont(page, site) {
  let release, fontRequests=0;
  const fontGate=new Promise(resolve=>{ release=resolve; });
  await page.route(chartFontRoute,async route=>{
    fontRequests++;
    await fontGate;
    await route.continue();
  });
  try {
    await page.goto(site.url+'?seed=1',{waitUntil:'commit'});
    await page.locator('html[data-boot=ready][data-scene-presented]').waitFor({state:'attached'});
    await page.locator('#launch').press('Enter');
    await waitForSailing(page);
    await page.keyboard.down('a');
    try {
      await page.locator('#helm-read').filter({hasText:/左舵 [1-9]/}).waitFor({state:'attached'});
    } finally { await page.keyboard.up('a'); }
    await waitForChartFont(page,'loading');
    assert.equal(fontRequests,1,'The helm responds while the single chart font request is still held');

    // Playwright screenshots wait for document.fonts. Capture after releasing
    // this gate; delayedResource separately checks early frames with the map held.
    release();
    await waitForChartFont(page,'loaded');
    await page.keyboard.press('g');
    const chart=page.locator('#chart[open]');
    await chart.waitFor();
    assert.equal(fontRequests,1,'The chart reuses the loaded face without another request');
    await page.keyboard.press('Escape');
    await chart.waitFor({state:'hidden'});
    await checkScene(page);
    const sea=page.locator('#c'), first=await canvasCrop(page,sea);
    const draws=await page.evaluate(()=>window.voyageDraws);
    await page.waitForFunction(previous=>window.voyageDraws>previous,draws,{polling:100});
    assert.notDeepEqual(await canvasCrop(page,sea),first,'The voyage keeps rendering after the deferred face loads');
  } finally {release(); await page.unrouteAll({behavior:'wait'});}
}

async function missingDecorativeFont(page, site) {
  let fontRequests=0;
  await page.route(chartFontRoute,route=>{
    fontRequests++;
    return route.fulfill({status:404});
  });
  await page.goto(site.url+'?seed=1',{waitUntil:'commit'});
  await page.locator('html[data-boot=ready]').waitFor({state:'attached'});
  await page.locator('#launch').press('Enter');
  await waitForSailing(page);
  await page.keyboard.press('g');
  await page.locator('#chart[open]').waitFor();
  await waitForChartFont(page,'error');
  assert.equal(fontRequests,1,'the failed decorative font does not repeat its request');
  await checkScene(page);
}

async function missingAudio(page, site) {
  site.audioFailure = true;
  try {
    await page.goto(site.url,{waitUntil:'domcontentloaded'});
    const retry=page.locator('#err-retry');
    await retry.waitFor();
    assert.equal(await page.locator('html').getAttribute('data-boot'),'error');
    assert.equal(await page.locator('html[data-underway]').count(),0);
    site.audioFailure=false;
    await retry.click();
    await page.locator('html[data-boot=ready]').waitFor({state:'attached'});
    await page.locator('#launch').tap();
    await waitForSailing(page);
    await waitForFoleyBanks(page);
    assert.deepEqual(await page.evaluate(()=>window.observedAudioContexts.map(audio=>audio.state)),['running']);
  } finally {
    site.audioFailure = false;
  }
}

async function offlineVoyage(page, site) {
  const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'lonelysail-offline-'));
  try {
    const file = 'lonelysail.html', target = path.join(temp, file);
    // Use a browser download, then open only that file in a disconnected context.
    const waiting = page.waitForEvent('download');
    await page.setContent('<a href="' + site.url + 'download/lonelysail.html">Download</a>');
    await page.getByRole('link', {name:'Download'}).click();
    const download = await waiting;
    assert.equal(download.suggestedFilename(), file);
    await download.saveAs(target);
    const published = path.resolve(__dirname, '../dist/download', file);
    assert.deepEqual(await fs.readFile(target), await fs.readFile(published));
    await page.context().setOffline(true);
    const external = [];
    page.on('request', req => {
      if (/^https?:/.test(req.url()) || req.url().startsWith('file:') && req.url() !== pathToFileURL(target).href)
        external.push(req.url());
    });
    await page.goto(pathToFileURL(target).href,{waitUntil:'commit'});
    await page.locator('html[data-scene-presented]').waitFor({state:'attached'});
    await checkScene(page);
    await page.locator('#launch').click();
    await waitForSailing(page);
    assert.equal(await page.locator('#deck-vessel').textContent(), '白鹭');
    await waitForFoleyBanks(page);
    await checkBrand(page, false);
    await checkIcons(page, false);
    await page.keyboard.press('g');
    await checkChartImages(page,['chart-paper','chart-landmarks']);
    await waitForChartFont(page,'loaded');
    await checkScene(page);
    assert.deepEqual(external, [], 'The standalone download must work with no companion files');
    await page.evaluate(() => localStorage.setItem('lone-sail.ship', 'black-pearl'));
    await page.reload();
    await page.locator('html[data-boot=ready]').waitFor();
    await page.locator('#deck-tools-toggle').tap();
    await page.locator('#fleet-open').tap();
    await page.locator('#fleet[open]').waitFor();
    assert.deepEqual(await page.locator('#fleet-list [data-ship]').evaluateAll(cards =>
      cards.filter(card => card.querySelector('.ship-board').textContent.startsWith('已购')).map(card => card.dataset.ship)),
      ['sloop'], 'A stale local preference cannot award another ship');
    assert.equal(await page.locator('#fleet-list [aria-pressed=true]').getAttribute('data-ship'),'sloop');
    await checkScene(page);
    assert.deepEqual(external, [], 'Reloading the offline voyage must also remain self-contained');
  } finally { await fs.rm(temp, {recursive:true, force:true}); }
}

module.exports = {startSite};

if (require.main === module) (async () => {
  const browser = await launchBrowser();
  let site;
  try {
    const remote=process.argv[2];
    if (!remote) site=await startSite();
    const groups={departure:[queuedVoyage,repeatVisits],recovery:[delayedResource,stalledStartup,reloadDuringLoading,delayedDecorativeFont],
      retry:[failedAsset,missingIcon,lateAsset,failedFoleyDecode,missingAudio,missingDecorativeFont],
      offline:[retryAndDirectVoyage,offlineVoyage],website:[discoverVoyage,reducedMotionAndReplay,localizedChapter]};
    const group=process.env.SMOKE_GROUP;
    if (group && !Object.hasOwn(groups,group)) throw Error('Unknown SMOKE_GROUP: '+group);
    const tests=remote ? [queuedVoyage,repeatVisits,delayedResource,failedAsset] :
      group ? groups[group] : Object.values(groups).flat();
    for (const test of tests) {
      const page = await browser.newPage({viewport:{width:390, height:844}, isMobile:true, hasTouch:true, locale:'zh-CN', serviceWorkers:'block'});
      await page.addInitScript(watchVoyageFrame);
      await page.addInitScript(observeBrowserAudio);
      await page.addInitScript(observeFoleyBanks);
      const pageError = new Promise((_, reject) => page.once('pageerror', reject));
      try {
        await Promise.race([test(page,remote ? {url:new URL(remote).href} : site),pageError]);
        console.log(test.name+' passed');
      } finally { await page.close(); }
    }
    console.log('Checked live departure, queued launches, first use offline, resource recovery, the downloadable game and the multilingual website.');
  } finally {
    await browser.close();
    if (site) await new Promise(resolve => site.server.close(resolve));
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
