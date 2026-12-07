// Exercise the public site root and the separately downloadable offline game.
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const {createHash} = require('node:crypto');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require(process.env.PLAYWRIGHT_PATH || 'playwright-core');
const {renderBuild} = require('./build-game.cjs');

const fileTypes = {'.html':'text/html; charset=utf-8', '.js':'text/javascript', '.css':'text/css', '.jpg':'image/jpeg', '.png':'image/png',
  '.webp':'image/webp', '.woff2':'font/woff2', '.glb':'model/gltf-binary', '.mp4':'video/mp4', '.mp3':'audio/mpeg'};
const isRecording = name => /^assets\/audio\/[^/]+\.mp3$/.test(name);

async function startSite() {
  const files = renderBuild(true);
  const requests = [];
  const state = {requests, scriptFailure:null, audioFailure:false};
  const server = http.createServer((req, res) => {
    const pathname = new URL(req.url, 'http://localhost').pathname;
    if (pathname === '/favicon.ico') return res.writeHead(204).end();
    const name = pathname.endsWith('/') ? pathname.slice(1) + 'index.html' : pathname.slice(1);
    requests.push(name);
    if (!files.has(name)) return res.writeHead(404).end();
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

async function repeatVisits(page,site) {
  const openings=[];
  for(let i=0;i<7;i++) {
    await page.goto(site.url,{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>document.documentElement.hasAttribute('data-scene-presented'));
    const weather=await page.evaluate(()=>OVR[Weather.ovr].name);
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
    assert.equal(await page.evaluate(()=>!!window.GAME),false);
    await page.locator('#launch').tap();
    await page.clock.fastForward(22500);
    assert.equal(await label.textContent(),locked,'Requesting departure keeps this sky while downloads finish');
    assert.ok(await page.locator('#boot-heading').isVisible());
    assert.ok(await page.locator('#boot-progress').isVisible());
    assert.deepEqual(await page.evaluate(() => {
      window.gestureAudio = earlyVoyageAudio;
      return [queuedDeparture, !!window.GAME, document.documentElement.dataset.boot];
    }), [true, false, 'loading']);
    release();
    await page.waitForFunction(()=>document.documentElement.hasAttribute('data-scene-presented'));
    assert.deepEqual(await page.evaluate(()=>[bootRoot.dataset.boot,queuedDeparture,underway]),['loading',true,false]);
    assert.ok(locked.includes(await page.evaluate(()=>OVR[Weather.ovr].name)),
      'The game opens with the sky selected while the runtime was downloading');
    await checkScene(page);
    const position=await page.evaluate(()=>[Boat.x,Boat.z]);
    await page.waitForFunction(([x,z])=>Math.hypot(Boat.x-x,Boat.z-z)>.05,position);
  } finally {
    release();
    releaseAudio();
    await page.unrouteAll({behavior:'wait'});
  }
  await page.waitForFunction(()=>window.GAME && underway && S.dist>1 && Snd.ctx?.state==='running');
  assert.equal(await page.evaluate(() => window.gestureAudio === Snd.ctx), true);
  assert.deepEqual(await page.evaluate(() => Promise.all([Snd.foleyReady, Snd.actionFoleyReady, Snd.detailFoleyReady])), [true,true,true]);
  assert.equal(requests.filter(name => name.endsWith('.mp3')).length, 3);
  assert.equal(await page.evaluate(() => Boat.ship.id), 'sloop', 'New campaigns start aboard 白鹭');
  await page.waitForFunction(() => coastMaterials.ready);
  const assets=await page.locator('script[data-game]').evaluate(script=>JSON.parse(script.dataset.assets));
  assert.ok(assets.some(name=>name.endsWith('.glb')) && assets.some(name=>name.includes('chart-world')));
  assert.ok(assets.every(name=>requests.includes(new URL(name,site.url).pathname.slice(1))),'All packaged game assets arrived before the helm');
  assert.ok(!requests.some(name=>name.startsWith('assets/discover/')),'Playing does not preload the separate promotional site');
  assert.ok(await page.locator('#departure-footer').isHidden());
  await checkBrand(page, true);
  await checkIcons(page, true);
  await page.keyboard.down('a');
  try {
    await page.waitForFunction(() => Math.abs(Boat.rudder) > .1);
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
    await page.goto(site.url+'?seed=1',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.GAME && document.documentElement.hasAttribute('data-scene-presented'),null,{timeout:90000});
    await checkScene(page);
    const sea=page.locator('#c'), frame=await sea.screenshot();
    const start=await page.evaluate(()=>[Boat.x,Boat.z,S.simT,S.dist]);
    await page.waitForFunction(([x,z,t])=>S.simT>t && Math.hypot(Boat.x-x,Boat.z-z)>.05,start);
    assert.notDeepEqual(await sea.screenshot(),frame,'The actual voyage canvas is already sailing during the download');
    assert.deepEqual(await page.evaluate(()=>[underway,bootRoot.dataset.boot,S.dist]),[false,'loading',start[3]]);
    const before=await page.evaluate(()=>OVR[Weather.ovr].name);
    await page.clock.fastForward(11000);
    const after=await page.evaluate(()=>[OVR[Weather.ovr].name,departurePassage.weather]);
    assert.equal(after[0],after[1]);
    assert.notEqual(after[0],before,'The full renderer changes weather while the chart is downloading');
    await page.clock.fastForward(9000);
    assert.equal(await page.evaluate(()=>OVR[Weather.ovr].name),after[0]);
    await page.clock.fastForward(2500);
    assert.notEqual(await page.evaluate(()=>OVR[Weather.ovr].name),after[0]);
    await page.locator('#launch').tap();
    await page.evaluate(()=>document.getElementById('launch').click());
    assert.deepEqual(await page.evaluate(()=>[queuedDeparture,underway,bootRoot.dataset.boot]),[true,false,'loading']);
  } finally {release(); await page.unrouteAll({behavior:'wait'});}
  await page.waitForFunction(()=>underway && bootRoot.dataset.boot==='ready' && Ledger.loaded);
  await page.waitForFunction(()=>Ledger.state.logbook.voyages.some(v=>v.id===VoyageLog.id));
  assert.deepEqual(await page.evaluate(()=>Ledger.state.logbook.voyages.map(v=>v.events.filter(e=>e.id==='departure').length)),[1]);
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
    if (!await page.evaluate(()=>Snd.ready)) await page.locator('#launch').tap();
    await page.keyboard.press('g');
    await page.locator('#chart[open]').waitFor();
    await page.waitForFunction(()=>Chart.paper.naturalWidth && Chart.worldPlate.naturalWidth);
    await page.locator('#chart-local').click();
    await page.waitForFunction(()=>Chart.paintings.naturalWidth>0);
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
    const result=await page.evaluate(async()=>{
      const wreck=await loadKilnWreck();
      return {vertices:wreck.positions.count,foley:await Promise.all([Snd.foleyReady,Snd.actionFoleyReady,Snd.detailFoleyReady]),gl:gl.getError()};
    });
    assert.ok(result.vertices>100);
    assert.deepEqual(result.foley,[true,true,true]); assert.equal(result.gl,0);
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
  assert.equal(await page.evaluate(()=>typeof underway!=='undefined' && underway),false);
  const before=attempts;fail=false;
  await page.locator('#err button').click();
  await page.waitForFunction(()=>window.GAME && document.documentElement.dataset.boot==='ready');
  assert.ok(attempts>before);
  assert.equal(await page.locator('#err').innerText(),'');
}

async function renderFingerprint(frame) {
  const sources = await frame.evaluate(() => [drawVoyageFrame, drawVessel, drawOceanSurface,
    drawVoyageSky, drawLightning, drawRainAndSpray, FS_BOAT, FS_OCEAN, FS_SKY, FS_LIGHTNING, FS_RAIN].join('\n'));
  return createHash('sha256').update(sources).digest('hex');
}

// The public introduction stays readable without fetching the game or the trailer.
async function discoverVoyage(page, site) {
  await page.goto(site.url);
  await page.locator('#discover-link').waitFor();
  await page.waitForFunction(()=>document.documentElement.dataset.boot==='ready');
  const gameplayRenderer = await renderFingerprint(page);
  site.requests.length = 0;
  await page.locator('#discover-link').click();
  assert.equal(new URL(page.url()).pathname, '/discover/');
  assert.ok(!site.requests.some(name => /voyage-film.*\.mp4$/.test(name) || /^game\./.test(name)));
  const cover = page.locator('.sail-cover');
  await page.waitForFunction(() => document.querySelector('.sail-cover').dataset.surface === 'live');
  assert.equal(await page.evaluate(() => !!window.GAME), false, 'The website must not start a game');
  const first = await cover.getAttribute('data-scene');
  const observer = page.frames().find(frame => new URL(frame.url()).pathname === '/discover/observer/');
  assert.ok(observer, 'The local website embeds its own game observer');
  await checkScene(observer);
  assert.equal(await renderFingerprint(observer), gameplayRenderer, 'Both entry points use the same scene passes and shaders');
  assert.equal(await observer.evaluate(() => Boat.ship.id), 'black-pearl');
  assert.equal(await page.locator('.sail-passage').evaluate(frame => frame.inert && frame.tabIndex < 0), true);
  assert.ok(!site.requests.some(isRecording), 'Watching the background does not fetch game audio');
  assert.ok(!site.requests.some(name => /-passage\..*\.mp4$/.test(name)));
  assert.equal(await page.locator('.sail-controls button').count(), 1, 'Only pause is interactive');
  await page.waitForFunction(previous => document.querySelector('.sail-cover').dataset.scene !== previous, first, {timeout:30000});
  await page.locator('.sail-motion').click();
  await page.waitForFunction(() => document.querySelector('.sail-cover').dataset.motion === 'still');
  await page.waitForFunction(() => document.querySelector('.sail-cover').dataset.surface === 'live');
  assert.equal(await observer.evaluate(() => Boat.ship.id), 'black-pearl');
  await page.getByRole('navigation', {name:'主导航'}).getByRole('link', {name:'航海指南'}).click();
  await page.getByRole('heading', {name:'第一次出港'}).waitFor();
  assert.equal(await page.locator('link[rel="canonical"]').getAttribute('href'), 'https://wiki.lonelysail.app/guide/');
  await page.getByRole('link', {name:'孤帆官网首页'}).click();
  await page.locator('#watch-film').click();
  await page.waitForFunction(() => document.querySelector('#film video').currentTime > 0);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => document.querySelector('#film video').paused && document.activeElement.id === 'watch-film');
  await page.getByRole('link', {name:/白沙浅湾/}).click();
  await page.waitForFunction(() => window.GAME && document.documentElement.dataset.boot === 'ready');
  assert.deepEqual(await page.evaluate(() => [voyage.id, isVoyagePreview(), underway]), ['glass-lagoon', true, true]);
}

async function reducedMotionAndReplay(page, site) {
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

async function checkScene(page) {
  assert.equal(await page.evaluate(() => harbourRenderer.renderer.isWebGLRenderer &&
    harbourRenderer.renderer.getContext() === gl && gl.canvas === document.getElementById('c') &&
    window.renderSurfaces.size===1 && window.renderSurfaces.get(gl.canvas)===gl), true,
  'The production scene must draw on the voyage canvas.');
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
    assert.equal(await page.evaluate(() => !!window.GAME), false);
  }
  site.scriptFailure = null;
  site.requests.length = 0;
  await Promise.all([page.waitForNavigation({waitUntil:'domcontentloaded'}), retry.click()]);
  await page.waitForFunction(() => window.GAME && document.documentElement.dataset.boot === 'ready');
  assert.deepEqual(await page.evaluate(() => [voyage.id, Boat.ship.id, underway, gl.getError()]), ['13', 'sloop', true, 0]);
  assert.equal(site.requests.filter(name => name.endsWith('.js')).length, 1);
  assert.ok(await page.evaluate(()=>performance.getEntriesByType('resource').some(r=>r.name.endsWith('.glb'))),
    'The recovered scene link prepares game models even when the HTTP cache already has them');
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
    assert.equal(await page.evaluate(()=>typeof underway!=='undefined' && underway),false);
    site.audioFailure=false;
    await retry.click();
    await page.waitForFunction(()=>document.documentElement.dataset.boot==='ready');
    await page.locator('#launch').tap();
    await page.waitForFunction(()=>underway && Snd.ready);
    assert.deepEqual(await page.evaluate(()=>Promise.all([Snd.foleyReady,Snd.actionFoleyReady,Snd.detailFoleyReady])),[true,true,true]);
  } finally {
    site.audioFailure = false;
  }
}

async function offlineVoyage(page) {
  const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'lonelysail-offline-'));
  try {
    const file = 'lonelysail.html', target = path.join(temp, file);
    await fs.writeFile(target, renderBuild(false).get(file));
    await page.context().setOffline(true);
    const external = [];
    page.on('request', req => {
      if (/^https?:/.test(req.url()) || req.url().startsWith('file:') && req.url() !== pathToFileURL(target).href)
        external.push(req.url());
    });
    await page.goto(pathToFileURL(target).href);
    await page.waitForFunction(()=>document.documentElement.hasAttribute('data-scene-presented'));
    await checkScene(page);
    await page.locator('#launch').click();
    await page.waitForFunction(() => window.GAME && underway && S.dist > 1 && Snd.ctx?.state === 'running');
    assert.equal(await page.evaluate(() => Boat.ship.id), 'sloop');
    assert.deepEqual(await page.evaluate(() => Promise.all([Snd.foleyReady, Snd.actionFoleyReady, Snd.detailFoleyReady])), [true,true,true]);
    await checkBrand(page, false);
    await checkIcons(page, false);
    await page.keyboard.press('g');
    await page.waitForFunction(() => Chart.worldPlate.naturalWidth > 0);
    await checkScene(page);
    assert.deepEqual(external, [], 'The standalone download must work with no companion files');
    assert.equal(await page.evaluate(() => gl.getError()), 0);
    await page.evaluate(() => localStorage.setItem('lone-sail.ship', 'black-pearl'));
    await page.reload();
    await page.waitForFunction(() => window.GAME && Ledger.loaded && document.documentElement.dataset.boot === 'ready');
    assert.deepEqual(await page.evaluate(() => [Boat.ship.id, Object.keys(Ledger.state.fleet.owned)]),
      ['sloop',['sloop']], 'A new campaign cannot acquire an unpurchased ship through a stale local preference');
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
    if (!remote) site = await startSite();
    const tests=remote ? [queuedVoyage,repeatVisits,delayedResource,failedAsset] :
      [queuedVoyage,repeatVisits,delayedResource,failedAsset,retryAndDirectVoyage,offlineVoyage,missingAudio,discoverVoyage,reducedMotionAndReplay,localizedChapter];
    for (const test of tests) {
      const page = await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,locale:'zh-CN'});
      await page.addInitScript(()=>{
        window.renderSurfaces=new Map();
        const getContext=HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext=function(type,...args) {
          const context=getContext.call(this,type,...args);
          if (context && (type==='webgl' || type==='webgl2')) window.renderSurfaces.set(this,context);
          return context;
        };
      });
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      try {
        await test(page,remote?{url:new URL(remote).href}:site);
        console.log(test.name+' passed');
        assert.deepEqual(errors, []);
      } finally { await page.close(); }
    }
    console.log('Checked launch readiness, live sailing, resource recovery and first use without a network.');
  } finally {
    await browser.close();
    if (site) await new Promise(resolve => site.server.close(resolve));
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
