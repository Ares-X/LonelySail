'use strict';

// Real Service Worker lifecycle, isolated from WebGL timing. A local static
// server intentionally disables HTTP caching so reuse must come from Cache Storage.
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const http = require('node:http');
const {chromium} = require(process.env.PLAYWRIGHT_PATH || 'playwright-core');
const {addLocalCache} = require('./local-cache.cjs');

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
    res.end(corrupt && path===current.game?'bad data':body);
  });
  await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve));
  const url = 'http://127.0.0.1:'+server.address().port+'/';
  let browser;
  try {
    browser = await chromium.launch({headless:true,channel:process.env.CHROME_CHANNEL || 'chrome',args:['--no-sandbox']});
    const context = await browser.newContext();
    let page = await context.newPage();
    await page.goto(url);
    await page.waitForFunction(async()=> (await navigator.serviceWorker.getRegistration())?.active?.state==='activated');
    await page.reload();
    await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
    await page.evaluate(()=>{localStorage.setItem('lone-sail.cache-test','preserve'); return caches.open('unrelated-cache');});
    await context.setOffline(true);
    await page.goto(url+'?scene=practice');
    assert.equal(await page.evaluate(()=>window.release),'v1');
    assert.equal(await page.evaluate(()=>location.search),'?scene=practice');
    assert.equal(await page.evaluate(()=>fetch(window.asset).then(r=>r.text())),'same bytes');
    await assert.rejects(page.evaluate(()=>fetch('/api/test')));
    await context.setOffline(false);
    assert.equal(await page.evaluate(()=>fetch('/api/test').then(r=>r.text())),'live');
    const before = requests.filter(path=>path===first.shared).length;
    current=broken; corrupt=true;
    await page.evaluate(async()=>{
      const reg=await navigator.serviceWorker.getRegistration();
      const failed=new Promise(resolve=>reg.addEventListener('updatefound',()=>{
        const worker=reg.installing;
        const check=()=>{if(worker.state==='redundant') resolve();};
        worker.addEventListener('statechange',check); check();
      },{once:true}));
      await reg.update();
      await failed;
    });
    assert.equal(await page.evaluate(()=>window.release),'v1');
    current=next; corrupt=false;
    await page.evaluate(async()=>{const reg=await navigator.serviceWorker.getRegistration(); await reg.update();});
    await page.waitForFunction(async()=> (await navigator.serviceWorker.getRegistration())?.waiting?.state==='installed');
    assert.equal(requests.filter(path=>path===first.shared).length,before);
    assert.equal(await page.evaluate(()=>window.release),'v1');
    // The active page must not be forced to update. Closing all controlled pages
    // allows the browser's normal activation algorithm to switch the release.
    await page.close();
    page=await context.newPage();
    // Keep visiting until the old worker finishes releasing its final client.
    for(let attempt=0;attempt<15;attempt++) {
      await page.goto(url);
      if(await page.evaluate(()=>window.release)==='v2') break;
      await page.close();
      await new Promise(resolve=>setTimeout(resolve,200));
      page=await context.newPage();
    }
    assert.equal(await page.evaluate(()=>window.release),'v2');
    assert.equal(await page.evaluate(()=>localStorage.getItem('lone-sail.cache-test')),'preserve');
    assert.ok(await page.evaluate(async()=> (await caches.keys()).includes('unrelated-cache')));
    await context.setOffline(true);
    await page.reload();
    assert.equal(await page.evaluate(()=>window.release),'v2');
    await context.close();
    console.log('Local cache: real browser offline launch, failed update, incremental reuse and safe activation passed.');
  } finally {
    if (browser) await browser.close();
    await new Promise(resolve=>server.close(resolve));
  }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
