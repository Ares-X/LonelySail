'use strict';

// Real Service Worker lifecycle, isolated from WebGL timing. A local static
// server intentionally disables HTTP caching so reuse must come from Cache Storage.
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const http = require('node:http');
const {chromium} = require(process.env.PLAYWRIGHT_PATH || 'playwright-core');
const {addLocalCache} = require('./local-cache.cjs');

const pause = ms => new Promise(resolve=>setTimeout(resolve,ms));

async function waitForWorker(page, slot, expected) {
  // waitForFunction checks the predicate's return value for truthiness before
  // awaiting it. An async predicate returns a truthy Promise even when its
  // resolved value is false, so poll the resolved registration state here.
  const deadline = Date.now()+15000;
  do {
    const state = await page.evaluate(async key =>
      (await navigator.serviceWorker.getRegistration())?.[key]?.state, slot);
    if (state === expected) return;
    await pause(100);
  } while (Date.now()<deadline);
  throw Error('Service Worker '+slot+' did not reach '+expected);
}

async function waitForCacheKeys(page, expected) {
  const deadline = Date.now()+10000;
  let keys;
  do {
    keys = await page.evaluate(async()=>(await caches.keys()).sort());
    if (keys.length === expected.length && keys.every((key,index)=>key===expected[index])) return;
    await pause(100);
  } while (Date.now()<deadline);
  assert.deepEqual(keys,expected,'failed installation must not retain a partial cache');
}

// Each release has a program, a file every release shares, and a file loaded later in the voyage
// that changes with the release. The page script starts like src/startup/web-entry.js.
function fixture(version) {
  const files = new Map();
  function resource(path, ext, bytes) {
    const name = path+'.'+createHash('sha256').update(bytes).digest('hex').slice(0,16)+'.'+ext;
    files.set(name,bytes);
    return name;
  }
  const game = resource('game','js','window.release='+JSON.stringify(version)+';');
  const shared = resource('assets/ui/chart','webp','same bytes');
  const later = resource('assets/ui/letter','webp','letter '+version);
  const html = '<!doctype html><html data-boot="ready"><head></head><body><script>'+
    'window.asset="/'+shared+'"; window.later="/'+later+'";'+
    '(window.lonelySailRelease?.((done,total)=>sessionStorage.setItem("update",(sessionStorage.getItem("update")||"")+done+"/"+total+" "))'+
    ' ?? Promise.resolve(false)).then(updated=>{'+
    ' if (updated) return location.reload();'+
    ' const script=document.createElement("script"); script.src="/'+game+'"; document.head.append(script); });'+
    '</script></body></html>';
  files.set('index.html',addLocalCache(files,html,[game,shared,later]));
  return {files,game,shared,later};
}

// Open the game and wait until a release program runs, through any update reload.
async function openGame(context, url) {
  const page = await context.newPage();
  const started = Date.now();
  await page.goto(url, {timeout:10000});
  const deadline = Date.now()+15000;
  do {
    const release = await page.evaluate(()=>window.release).catch(()=>undefined);
    if (release) return {page, release, ms:Date.now()-started};
    await pause(50);
  } while (Date.now()<deadline);
  throw Error('No release started at '+url);
}

async function openControlledPage(context, url, version) {
  // A freshly activated worker may not control the initial client. Verify
  // control from a new navigation instead of relying on an in-place reload.
  for (let attempt=0; attempt<10; attempt++) {
    const {page, release} = await openGame(context, url);
    if (release === version && await page.evaluate(()=>!!navigator.serviceWorker.controller)) return page;
    await page.close();
    await pause(150);
  }
  throw Error('No controlled page for '+version);
}

const projectCaches = page => page.evaluate(async()=>(await caches.keys()).filter(name=>name.startsWith('lonelysail-web-v1-')).sort());

function fixtureLedger(write) {
  return new Promise((resolve,reject)=>{
    const open = indexedDB.open('cache-smoke-ledger',1);
    open.onupgradeneeded = ()=>open.result.createObjectStore('accounts');
    open.onerror = ()=>reject(open.error);
    open.onsuccess = ()=>{
      const db = open.result;
      const tx = db.transaction('accounts',write?'readwrite':'readonly');
      const store = tx.objectStore('accounts');
      const request = write ? store.put({silver:72, voyages:1},'captain') : store.get('captain');
      tx.oncomplete = ()=>{db.close(); resolve(request.result);};
      tx.onabort = ()=>{db.close(); reject(tx.error);};
    };
  });
}

async function main() {
  const first = fixture('v1'), broken = fixture('broken'), next = fixture('v2');
  let current = first, corrupt = false;
  const requests = [];
  const server = http.createServer((req,res)=>{
    const path = new URL(req.url,'http://localhost').pathname.slice(1) || 'index.html';
    requests.push(path);
    if (path === 'api/test') return res.writeHead(200,{'Cache-Control':'no-store'}).end('live');
    // Like a Cloudflare Pages deployment, only the current release's files exist.
    const body = current.files.get(path);
    if (body === undefined) return res.writeHead(404).end();
    res.writeHead(200,{'Cache-Control':'no-store',
      'Content-Type':path.endsWith('.js')?'text/javascript':path.endsWith('.html')?'text/html':'image/webp'});
    const bytes = corrupt && path===current.game?'bad data':body;
    // Force an observable install interval before the first worker is active.
    if (current===first && path===first.shared) setTimeout(()=>res.end(bytes), 250);
    else res.end(bytes);
  });
  await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve));
  const url = 'http://127.0.0.1:'+server.address().port+'/';
  let browser;
  try {
    browser = await chromium.launch({headless:true,channel:process.env.CHROME_CHANNEL || 'chrome',args:['--no-sandbox']});
    const context = await browser.newContext();
    const initialPage = await context.newPage();
    await initialPage.goto(url);
    await waitForWorker(initialPage,'active','activated');
    await initialPage.close();
    const v1Files = ()=>requests.filter(path=>[first.game,first.shared,first.later].includes(path)).length;
    const afterInstall = v1Files();
    let page = await openControlledPage(context,url,'v1');
    const atSea = await openControlledPage(context,url,'v1');
    assert.equal(await page.evaluate(()=>fetch(window.asset).then(r=>r.text())),'same bytes');
    assert.equal(v1Files(),afterInstall,'warm online tabs must reuse cached assets');
    await page.evaluate(()=>{localStorage.setItem('lone-sail.cache-test','preserve'); return caches.open('unrelated-cache');});
    await page.evaluate(fixtureLedger, true);

    // Offline: the version check fails at once and the cached release starts.
    await context.setOffline(true);
    await page.close();
    const offline = await openGame(context,url+'?scene=practice');
    page = offline.page;
    assert.equal(offline.release,'v1');
    assert.ok(offline.ms<3000,'offline start must not wait for the version check ('+offline.ms+' ms)');
    assert.equal(await page.evaluate(()=>location.search),'?scene=practice');
    assert.equal(await page.evaluate(()=>fetch(window.asset).then(r=>r.text())),'same bytes');
    assert.equal(v1Files(),afterInstall,'offline reopen must make no asset requests');
    await assert.rejects(page.evaluate(()=>fetch('/api/test')));
    await context.setOffline(false);
    assert.equal(await page.evaluate(()=>fetch('/api/test').then(r=>r.text())),'live');
    await page.close();

    // A deployment whose program is corrupt: the update fails part-way and the page starts the complete old release.
    const cachedV1 = await projectCaches(atSea);
    current=broken; corrupt=true;
    const failed = await openGame(context,url);
    assert.equal(failed.release,'v1');
    await failed.page.close();
    await waitForCacheKeys(atSea,(await atSea.evaluate(async()=>(await caches.keys()).sort())).filter(name=>!name.startsWith('lonelysail-web-v1-') || cachedV1.includes(name)));
    assert.deepEqual(await projectCaches(atSea),cachedV1);

    // A new deployment: the first entry reads the manifest, downloads only what changed and starts v2.
    current=next; corrupt=false;
    const since = requests.length;
    const updated = await openGame(context,url);
    page = updated.page;
    assert.equal(updated.release,'v2','the first entry after a deployment starts the new release');
    const downloaded = requests.slice(since).filter(path=>path!=='sw.js').sort();
    assert.deepEqual(downloaded,['index.html',next.game,next.later].sort(),'only the shell and the changed files are downloaded');
    assert.match(await page.evaluate(()=>sessionStorage.getItem('update')),/0\/3 .*3\/3 $/);

    // The tab already at sea keeps v1, and its later v1 file, gone from the server, still loads.
    assert.equal(await atSea.evaluate(()=>window.release),'v1');
    assert.equal(await atSea.evaluate(()=>fetch(window.later).then(r=>r.text())),'letter v1');
    assert.equal((await projectCaches(page)).length,2,'v1 stays while a page runs it');

    // Once it closes, the next start removes v1.
    await atSea.close();
    await page.close();
    page = await openControlledPage(context,url,'v2');
    assert.equal(await page.evaluate(()=>localStorage.getItem('lone-sail.cache-test')),'preserve');
    assert.deepEqual(await page.evaluate(fixtureLedger, false),{silver:72, voyages:1});
    const deadline = Date.now()+5000;
    while ((await projectCaches(page)).length>1 && Date.now()<deadline) await pause(100);
    const remaining = await projectCaches(page);
    assert.equal(remaining.length,1);
    assert.ok(!cachedV1.includes(remaining[0]),'the obsolete v1 cache is removed');
    assert.ok((await page.evaluate(()=>caches.keys())).includes('unrelated-cache'));
    await context.setOffline(true);
    await page.close();
    assert.equal((await openGame(context,url)).release,'v2');
    await context.close();
    console.log('Local cache: offline start, failed update, first-entry update with only changed files, '+
      'old tab kept at sea, cleanup and stored progress passed (update '+updated.ms+' ms, offline start '+offline.ms+' ms).');
  } finally {
    if (browser) await browser.close();
    await new Promise(resolve=>server.close(resolve));
  }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
