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

function fixture(version) {
  const files = new Map();
  function resource(path, ext, bytes) {
    const name = path+'.'+createHash('sha256').update(bytes).digest('hex').slice(0,16)+'.'+ext;
    files.set(name,bytes);
    return name;
  }
  const game = resource('game','js','window.release='+JSON.stringify(version)+';');
  const shared = resource('assets/ui/chart','webp','same bytes');
  const html = '<!doctype html><html data-boot="ready"><body><script src="/'+game+'"></script><script>window.asset="/'+shared+'"</script></body></html>';
  files.set('index.html',addLocalCache(files,html,[game,shared]));
  return {files,game,shared};
}

async function openControlledPage(context, url, version) {
  // A freshly activated worker may not control the initial client. Verify
  // control from a new navigation instead of relying on an in-place reload.
  for (let attempt=0; attempt<10; attempt++) {
    const page = await context.newPage();
    try {
      await page.goto(url, {timeout:10000});
      const matches = await page.evaluate(expected =>
        window.release === expected && !!navigator.serviceWorker.controller, version);
      if (matches) return page;
    } catch (error) {
      await page.close();
      throw error;
    }
    await page.close();
    await pause(150);
  }
  throw Error('No controlled page for '+version);
}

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
    const gameAssetRequests = ()=>requests.filter(path=>path===first.game || path===first.shared).length;
    const afterInstall = gameAssetRequests();
    let page = await openControlledPage(context,url,'v1');
    const secondPage = await openControlledPage(context,url,'v1');
    assert.equal(await page.evaluate(()=>fetch(window.asset).then(r=>r.text())),'same bytes');
    assert.equal(gameAssetRequests(),afterInstall,'warm online tabs must reuse cached assets');
    await page.evaluate(()=>{localStorage.setItem('lone-sail.cache-test','preserve'); return caches.open('unrelated-cache');});
    await page.evaluate(fixtureLedger, true);
    await context.setOffline(true);
    await page.close();
    page = await openControlledPage(context,url+'?scene=practice','v1');
    assert.equal(await page.evaluate(()=>window.release),'v1');
    assert.equal(await page.evaluate(()=>location.search),'?scene=practice');
    assert.equal(await page.evaluate(()=>fetch(window.asset).then(r=>r.text())),'same bytes');
    assert.equal(gameAssetRequests(),afterInstall,'offline reopen must make no asset requests');
    await assert.rejects(page.evaluate(()=>fetch('/api/test')));
    await context.setOffline(false);
    assert.equal(await page.evaluate(()=>fetch('/api/test').then(r=>r.text())),'live');
    const before = requests.filter(path=>path===first.shared).length;
    const cachedV1 = await page.evaluate(async()=>(await caches.keys()).sort());
    current=broken; corrupt=true;
    await page.evaluate(async()=>{
      const reg=await navigator.serviceWorker.getRegistration();
      const failed=new Promise(resolve=>{
        const timer=setTimeout(()=>resolve(false),10000);
        reg.addEventListener('updatefound',()=>{
          const worker=reg.installing;
          if (!worker) return;
          const check=()=>{
            if(worker.state!=='redundant') return;
            clearTimeout(timer);
            worker.removeEventListener('statechange',check);
            resolve(true);
          };
          worker.addEventListener('statechange',check); check();
        },{once:true});
      });
      await reg.update();
      if (!await failed) throw Error('Corrupt update did not become redundant');
    });
    assert.equal(await page.evaluate(()=>window.release),'v1');
    // Redundant marks the failed worker, not the end of every update check
    // initiated by the two open documents. Wait for observable cleanup, but
    // do not move on to v2 if the failed install's cache persists.
    await waitForCacheKeys(page,cachedV1);
    current=next; corrupt=false;
    await page.evaluate(async()=>{const reg=await navigator.serviceWorker.getRegistration(); await reg.update();});
    await waitForWorker(page,'waiting','installed');
    assert.equal(requests.filter(path=>path===first.shared).length,before);
    assert.equal(await page.evaluate(()=>window.release),'v1');
    assert.equal(await secondPage.evaluate(()=>window.release),'v1');
    assert.ok(await secondPage.evaluate(()=>!!navigator.serviceWorker.controller));
    // While another tab is open, a refresh keeps the old release so that voyage keeps its files.
    await secondPage.reload();
    assert.equal(await secondPage.evaluate(()=>window.release),'v1');
    assert.equal(await secondPage.evaluate(async()=>(await navigator.serviceWorker.getRegistration())?.waiting?.state),'installed');
    await page.close();
    // In the only open tab, a refresh loads the installed release instead of the cached one.
    await secondPage.reload();
    assert.equal(await secondPage.evaluate(()=>window.release),'v2');
    await secondPage.close();
    page = await openControlledPage(context,url,'v2');
    assert.equal(await page.evaluate(()=>localStorage.getItem('lone-sail.cache-test')),'preserve');
    assert.deepEqual(await page.evaluate(fixtureLedger, false),{silver:72, voyages:1});
    const activated = await page.evaluate(()=>caches.keys());
    assert.ok(activated.includes('unrelated-cache'));
    const projectCaches = activated.filter(name=>name.startsWith('lonelysail-web-v1-'));
    assert.equal(projectCaches.length,1);
    assert.ok(!cachedV1.includes(projectCaches[0]),'activation must remove the obsolete v1 cache');
    await context.setOffline(true);
    await page.reload();
    assert.equal(await page.evaluate(()=>window.release),'v2');
    await context.close();
    console.log('Local cache: offline reopen, failed update, incremental reuse, two-tab activation and stored progress passed.');
  } finally {
    if (browser) await browser.close();
    await new Promise(resolve=>server.close(resolve));
  }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
