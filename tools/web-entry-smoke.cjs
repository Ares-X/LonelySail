// Exercise the public site root and the separately downloadable offline game.
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require(process.env.PLAYWRIGHT_PATH || 'playwright-core');
const {renderBuild} = require('./build-game.cjs');
const {observeBrowserAudio} = require('./observe-browser-audio.cjs');

const fileTypes = {'.html':'text/html; charset=utf-8', '.js':'text/javascript', '.css':'text/css', '.jpg':'image/jpeg', '.png':'image/png',
  '.webp':'image/webp', '.woff2':'font/woff2', '.glb':'model/gltf-binary', '.mp4':'video/mp4', '.mp3':'audio/mpeg'};
const isRecording = name => /^assets\/audio\/[^/]+\.mp3$/.test(name);

async function startSite() {
  const files = renderBuild(true, {previewWebsite:true});
  const requests = [];
  const state = {requests, scriptFailure:null, gate:null, audioGate:null, audioFailure:false};
  const server = http.createServer(async (req, res) => {
    const pathname = new URL(req.url, 'http://localhost').pathname;
    if (pathname === '/favicon.ico') return res.writeHead(204).end();
    const name = pathname.endsWith('/') ? pathname.slice(1) + 'index.html' : pathname.slice(1);
    requests.push(name);
    if (!files.has(name)) return res.writeHead(404).end();
    if (name === 'download/lonelysail.html') res.setHeader('Content-Disposition', 'attachment; filename="lonelysail.html"');
    if (isRecording(name)) {
      if (state.audioGate) await state.audioGate;
      if (state.audioFailure) return res.writeHead(404, {'Cache-Control':'no-store'}).end();
    }
    if (name.endsWith('.js')) {
      if (state.gate) await state.gate;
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
  const openings=[];
  for(let i=0;i<7;i++) {
    await page.goto(site.url,{waitUntil:'commit'});
    await page.locator('html[data-scene-presented]').waitFor({state:'attached'});
    const weather=await selectedWeather(page);
    assert.ok((await page.locator('#departure-weather').textContent()).includes(weather));
    assert.notEqual(weather,openings.at(-1),'Consecutive unseeded visits must open on different skies');
    openings.push(weather);
  }
  console.log('Consecutive visits:',openings.join(', '));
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
    await page.clock.install();
    await page.goto(site.url+'?seed=4', {waitUntil:'commit'});
    const label=page.locator('#departure-weather');
    await label.waitFor();
    assert.ok((await label.textContent()).includes('风暴'));
    assert.equal(await page.evaluate(()=>window.renderSurfaces.size),0);
    assert.ok(!requests.some(name=>name.includes('harbour-cover')),'The old painted cover is not a startup resource');
    const locked=await label.textContent();
    await page.clock.fastForward(22500);
    assert.equal(await label.textContent(),locked,'The initial sky stays selected until the game draws its first frame');
    assert.equal(await page.locator('html[data-controls-ready]').count(),0);
    await page.locator('#launch').tap();
    await page.clock.fastForward(22500);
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
  const assets=await page.locator('script[data-game]').evaluate(script=>JSON.parse(script.dataset.assets));
  assert.ok(assets.some(name=>name.endsWith('.glb')) && assets.some(name=>name.includes('chart-world')));
  assert.ok(assets.every(name=>requests.includes(new URL(name,site.url).pathname.slice(1))),'All packaged game assets arrived before the helm');
  assert.ok(!requests.some(name=>name.startsWith('assets/discover/')),'Playing does not preload the separate promotional site');
  assert.ok(await page.locator('#departure-footer').isHidden());
  await checkBrand(page, true);
  await checkIcons(page, true);
  await page.keyboard.down('a');
  try {
    await page.waitForFunction(() => /左舵 [1-9]/.test(document.querySelector('#helm-read').textContent));
  } finally { await page.keyboard.up('a'); }

  assert.equal(requests.filter(name => /^game\..+\.js$/.test(name)).length, 1);
  await checkScene(page);
}

// Keep the last map painting in flight after the production ocean starts drawing.
async function delayedResource(page, site) {
  const asset='**/chart-landmarks.*.webp';
  let release;
  const gate=new Promise(resolve=>{ release=resolve; });
  await page.route(asset,async route=>{await gate; await route.continue();});
  try {
    await page.clock.install();
    await page.goto(site.url+'?seed=1',{waitUntil:'commit'});
    await page.locator('html[data-scene-presented]').waitFor({state:'attached',timeout:90000});
    await checkScene(page);
    const sea=page.locator('#c'), beforeFrame=await sea.screenshot();
    const draws=await page.evaluate(()=>window.voyageDraws);
    await page.waitForFunction(previous=>window.voyageDraws>previous,draws,{polling:100});
    assert.notDeepEqual(await sea.screenshot(),beforeFrame,'The voyage canvas animates before the chart arrives');
    assert.equal(await page.locator('html[data-boot=loading]:not([data-underway])').count(),1);
    const weather=await selectedWeather(page);
    await page.clock.fastForward(11000);
    const next=await selectedWeather(page);
    assert.ok((await page.locator('#departure-weather').textContent()).includes(next));
    assert.notEqual(next,weather);
    await page.clock.fastForward(9000);
    assert.equal(await selectedWeather(page),next);
    await page.clock.fastForward(2500);
    assert.notEqual(await selectedWeather(page),next);
    await page.locator('#launch').tap();
    await page.evaluate(()=>document.getElementById('launch').click());
    assert.equal(await page.locator('html[data-departing][data-boot=loading]:not([data-underway])').count(),1);
  } finally {release(); await page.unrouteAll({behavior:'wait'});}
  await waitForSailing(page);
  // Check the stored log after the double tap using the same account the player can export.
  await page.waitForFunction(async () => {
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
  },null,{polling:150});
  await firstUseOffline(page);
}

async function firstUseOffline(page) {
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
    await checkChartImages(page,['chart-paper','chart-world-paint']);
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
  await page.route('**/chart-landmarks.*.webp',route=>{
    attempts++;
    return fail ? route.fulfill({status:503,body:'temporarily unavailable'}) : route.continue();
  });
  await page.goto(site.url,{waitUntil:'domcontentloaded'});
  await page.locator('#err button').waitFor();
  assert.ok(attempts>0);
  assert.equal(await page.locator('html').getAttribute('data-boot'),'error');
  assert.equal(await page.locator('html[data-underway]').count(),0);
  const before=attempts;fail=false;
  await page.locator('#err button').click();
  await page.locator('html[data-boot=ready]').waitFor();
  assert.ok(attempts>before);
  assert.equal(await page.locator('#err').innerText(),'');
}

// The public introduction stays readable without fetching the game or the trailer.
async function discoverVoyage(page, site) {
  await page.goto(site.url);
  await page.locator('#discover-link').waitFor();
  site.requests.length = 0;
  await page.locator('#discover-link').click();
  assert.equal(new URL(page.url()).pathname, '/discover/');
  assert.ok(!site.requests.some(name => /voyage-film.*\.mp4$/.test(name) || /^game\./.test(name)));
  const cover = page.locator('.sail-cover');
  await page.waitForFunction(() => document.querySelector('.sail-cover').dataset.surface === 'live');
  assert.equal(await page.locator('#c').count(), 0, 'The website must not mount the game canvas');
  assert.ok(!site.requests.some(name => /-passage\..*\.mp4$|assets\/website\/(?:lagoon|dusk)\..*\.webp$/.test(name)),
    'The first view loads only the selected environment and no fallback film');
  await page.locator('[data-view="lagoon"]').click();
  await page.waitForFunction(() => document.querySelector('.sail-cover').dataset.scene === 'lagoon');
  await page.locator('.sail-motion').click();
  await page.waitForFunction(() => document.querySelector('.sail-cover').dataset.motion === 'still');
  assert.equal(await cover.getAttribute('data-surface'), 'live');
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
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.route('**/assets/website/sailing.*.js', route => route.abort());
  site.requests.length = 0;
  await page.goto(site.url + 'discover/');
  await page.getByRole('button', {name:'播放自动航行'}).waitFor();
  assert.ok(!site.requests.some(name => /sailing\.[\da-f]+\.js$|-passage\..*\.mp4$/.test(name)),
    'Reduced motion should load the still cover without any moving background');
  await page.getByRole('button', {name:'播放自动航行'}).click();
  await page.waitForFunction(() => document.querySelector('.sail-cover').dataset.surface === 'replay'
    && document.querySelector('.sail-replay').currentTime > 0);
  assert.deepEqual(await page.locator('.sail-replay').evaluate(video => [video.muted,video.loop,video.controls]), [true,true,false]);
  await page.getByRole('button', {name:'暂停自动航行'}).click();
  assert.equal(await page.locator('.sail-replay').evaluate(video => video.paused), true);
  assert.equal(await page.evaluate(() => localStorage.length), 0, 'Watching the website must leave the save untouched');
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

// Observe real WebGL2 submissions on the voyage canvas from outside the application.
function watchVoyageFrame() {
  window.voyageDraws=0;
  window.renderSurfaces=new Map();
  const get=HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext=function(type,...args) {
    const context=get.call(this,type,...args);
    if (context && (type==='webgl' || type==='webgl2')) window.renderSurfaces.set(this,context);
    return context;
  };
  for (const method of ['drawArrays','drawElements']) {
    const draw=WebGL2RenderingContext.prototype[method];
    WebGL2RenderingContext.prototype[method]=function(...args) {
      if (this.canvas.id==='c') window.voyageDraws++;
      return draw.apply(this,args);
    };
  }
}

async function checkScene(page) {
  assert.deepEqual(await page.evaluate(() => {
    const context=document.querySelector('#c').getContext('webgl2');
    return [window.voyageDraws > 0, window.renderSurfaces.size, window.renderSurfaces.get(context.canvas) === context, !context.isContextLost(), context.getError(),
      typeof window.sailQA, typeof window.GAME, typeof Boat, typeof Ledger];
  }), [true,1,true,true,0,'undefined','undefined','undefined','undefined']);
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
  await page.waitForFunction(() => window.decodedFoleyBanks === 3);
}

async function checkChartImages(page, ids) {
  const widths=await page.evaluate(async names=>Promise.all(names.map(async id=>{
    const image=document.getElementById(id);
    await image.decode();
    return image.naturalWidth;
  })),ids);
  assert.ok(widths.every(width=>width>0));
}

async function waitForCoast(page) {
  await page.waitForFunction(() => [...document.querySelectorAll('#coast-materials img')].every(image => image.naturalWidth > 0));
}

async function waitForSailing(page) {
  await page.locator('html[data-boot=ready][data-underway]').waitFor();
  await page.waitForFunction(() => /已航 [1-9]/.test(document.querySelector('#status').textContent));
}

async function checkBrand(page, online) {
  const title = '孤帆 · LonelySail｜帆船航海游戏';
  const site = 'https://lonelysail.app/';
  assert.equal(await page.title(), title);
  assert.equal(await page.locator('#departure-name [lang="en"]').textContent(), 'LonelySail');
  assert.equal(await page.locator('link[rel="canonical"]').getAttribute('href'), site);
  const socialTitle = page.locator('meta[property="og:title"]');
  const socialUrl = page.locator('meta[property="og:url"]');
  if (online) {
    assert.equal(await socialTitle.getAttribute('content'), title);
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
  const retry = page.locator('#err button');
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

async function missingAudio(page, site) {
  site.audioFailure = true;
  try {
    await page.goto(site.url,{waitUntil:'domcontentloaded'});
    const retry=page.locator('#err button');
    await retry.waitFor();
    assert.equal(await page.locator('html').getAttribute('data-boot'),'error');
    assert.equal(await page.locator('html[data-underway]').count(),0);
    site.audioFailure=false;
    await retry.click();
    await page.waitForFunction(()=>document.documentElement.dataset.boot==='ready');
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
    await checkChartImages(page,['chart-paper','chart-world-paint']);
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

(async () => {
  const browser = await chromium.launch({headless:true, channel:process.env.CHROME_CHANNEL || 'chrome',
    args:process.platform === 'darwin' ? ['--use-angle=metal'] : []});
  let site;
  try {
    const remote=process.argv[2];
    if (!remote) site=await startSite();
    const tests=remote ? [queuedVoyage,repeatVisits,delayedResource,failedAsset] :
      [queuedVoyage,repeatVisits,delayedResource,failedAsset,retryAndDirectVoyage,offlineVoyage,missingAudio,discoverVoyage,reducedMotionAndReplay,localizedChapter];
    for (const test of tests) {
      const page = await browser.newPage({viewport:{width:390, height:844}, isMobile:true, hasTouch:true, locale:'zh-CN'});
      await page.addInitScript(watchVoyageFrame);
      await page.addInitScript(observeBrowserAudio);
      await page.addInitScript(observeFoleyBanks);
      page.setDefaultTimeout(process.env.CI ? 90000 : 30000);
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
