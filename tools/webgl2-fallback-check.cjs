'use strict';
const assert=require('node:assert/strict'), fs=require('node:fs'), path=require('node:path'), http=require('node:http');
const {pathToFileURL}=require('node:url');
const {launchBrowser}=require('./browser.cjs');
// Production build only: no bound game internals, no JS click, game time or frame simulation.
const root=path.resolve(__dirname,'..','dist');
const main=fs.readFileSync(path.join(root,'index.html'),'utf8');
const mainJS=main.match(/data-game="([^"]+)"/)[1], compat=main.match(/data-webgl2="([^"]+)"/)[1];
const mime={html:'text/html',js:'text/javascript',jpg:'image/jpeg',webp:'image/webp',png:'image/png',woff2:'font/woff2',mp3:'audio/mpeg',glb:'model/gltf-binary'};
// 'previous' accepts an actual pre-compat release's built files, not a mock worker or a fixture cache.
const previous=process.env.WEBGL2_PREVIOUS_DIST && path.resolve(process.env.WEBGL2_PREVIOUS_DIST);
let serving=root;
const server=http.createServer((req,res)=>{
  let name=new URL(req.url,'http://localhost').pathname.slice(1);
  if(!name || name.endsWith('/')) name+='index.html';
  if(name==='__seed') {res.writeHead(200,{'Content-Type':'text/html'}).end('<!doctype html><title>fixture</title>');return;}
  const file=path.resolve(serving,name);
  if(!file.startsWith(serving+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404).end();return;}
  const bytes=fs.readFileSync(file);
  res.writeHead(200,{'Content-Type':mime[path.extname(file).slice(1)]||'application/octet-stream',
    'Cache-Control':name.endsWith('.html')?'no-cache':'public,max-age=3600','Content-Length':bytes.length}).end(bytes);
});
async function run(browser,url,mode) {
  const context=await browser.newContext({viewport:{width:800,height:540},deviceScaleFactor:1});
  let page=await context.newPage();
  const requests=[];
  try {
    await context.addInitScript(mode=>{
      if(mode!=='forced') Object.defineProperty(Navigator.prototype,'gpu',{get:()=>undefined});
    },mode);
    const warmed=mode==='warm'||mode==='previous';
    if(warmed) {
      if(mode==='previous') {
        assert.ok(previous,'set WEBGL2_PREVIOUS_DIST to an unmodified pre-compat build');
        assert.doesNotMatch(fs.readFileSync(path.join(previous,'index.html'),'utf8'),/data-webgl2=/);
        serving=previous;
      }
      await page.goto(url+'__seed');await page.evaluate(async()=>{
        localStorage.setItem('lone-sail.ship','formal-sentinel');
        await new Promise((resolve,reject)=>{const r=indexedDB.open('lone-sail.harbour',1);
          r.onupgradeneeded=()=>r.result.createObjectStore('accounts').put('original','test');
          r.onerror=()=>reject(r.error); r.onsuccess=()=>{r.result.close();resolve();};});
      });
      console.log(mode,'seeded both formal save sentinels');
      await page.evaluate(()=>navigator.serviceWorker.register('/sw.js').then(()=>true));
      console.log(mode,'registered shipped worker; waiting for full warm cache');
      // Playwright considers a returned Promise truthy before its value resolves. Poll the resolved state in Node.
      const deadline=Date.now()+45000;
      while(await page.evaluate(async()=>(await navigator.serviceWorker.getRegistration())?.active?.state)!=='activated') {
        if(Date.now()>=deadline) throw Error('shipped worker did not finish activation');
        await new Promise(resolve=>setTimeout(resolve,100));
      }
      console.log(mode,'worker active');
      const active=await page.evaluate(async()=>{const names=(await caches.keys()).filter(n=>n.startsWith('lonelysail-web-v1-'));const c=await caches.open(names[0]);return {names,paths:(await c.keys()).map(r=>new URL(r.url).pathname).sort()};});
      // Verify the complete actual shipped manifest, not just worker installation or a non-empty cache.
      const sw=fs.readFileSync(path.join(serving,'sw.js'),'utf8');
      const [release,,manifest]=JSON.parse('['+sw.slice(sw.lastIndexOf('})(')+3).replace(/\);\s*$/,'')+']');
      assert.deepEqual(active.names,['lonelysail-web-v1-'+release]);
      assert.deepEqual(active.paths,['/',...manifest.map(([f])=>'/'+f)].sort());
      console.log(mode,'complete installed cache',release,active.paths.length);
      // The shipped worker does not claim existing pages. Use a genuinely new controlled client after install.
      await page.close();page=await context.newPage();await page.goto(url+'__seed');
      assert.ok(await page.evaluate(()=>!!navigator.serviceWorker.controller),'new client was not controlled');
      console.log(mode,'new client is controlled by shipped worker');
      serving=root; // switch the HTTP server to the candidate while leaving the actual prior SW/client intact
      if(mode==='previous') {
        // A real navigation, without executing the old game twice or triggering a second SW registration.
        const response=page.waitForResponse(r=>r.url()===url+'?renderer=webgl2'&&r.request().isNavigationRequest());
        await page.evaluate(()=>{const frame=document.createElement('iframe');frame.sandbox='allow-same-origin';frame.src='/?renderer=webgl2';document.body.append(frame);});
        const original=await response;
        assert.ok(original.fromServiceWorker());
        assert.ok((await original.body()).equals(fs.readFileSync(path.join(previous,'index.html'))));
        console.log(mode,'/?renderer=webgl2 served the unchanged original shell by the actual previous worker');
      }

    }
    page.on('request',r=>{const u=new URL(r.url());if(u.protocol==='http:'||u.protocol==='https:')requests.push(u.pathname.slice(1));});
    const target=mode==='file'?pathToFileURL(path.join(root,'download','lonelysail-webgl2.html')).href:url+(mode==='previous'?'compat/':mode==='forced'?'?renderer=webgl2':'');
    await page.goto(target,{waitUntil:'commit'}).catch(e=>{if(!/interrupted|ERR_ABORTED/.test(e.message))throw e;});
    if(mode!=='file') await page.waitForURL('**/'+compat,{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>document.documentElement.matches('[data-boot="ready"][data-scene-presented], [data-boot="error"]'),null,{polling:200,timeout:90000});
    assert.equal(await page.getAttribute('html','data-boot'),'ready');
    const point=await page.locator('#launch').evaluate(button=>{
      const r=button.getBoundingClientRect(), x=r.x+r.width/2,y=r.y+r.height/2;
      return {x,y,hit:button.contains(document.elementFromPoint(x,y)),text:button.textContent.trim()};
    });
    assert.ok(point.hit,JSON.stringify(point));
    await page.mouse.click(point.x,point.y);
    await page.waitForFunction(()=>document.documentElement.hasAttribute('data-underway'),null,{polling:200,timeout:20000});
    const before=await page.locator('#helm-read').innerText(),heading=await page.locator('#course-read').innerText();
    await page.keyboard.down('ArrowRight');
    let right;
    try { right=await (await page.waitForFunction(()=>{const s=document.querySelector('#helm-read').textContent;return /右舵 [1-9]/.test(s) && s;},null,{polling:200,timeout:25000})).jsonValue(); }
    finally { await page.keyboard.up('ArrowRight'); }
    const state=await page.evaluate(async()=>({boot:document.documentElement.dataset.boot,course:document.querySelector('#course-read').textContent,
      helm:document.querySelector('#helm-read').textContent,speed:document.querySelector('#speed-read').textContent,
      w:document.querySelector('#c').width,h:document.querySelector('#c').height,db:(await indexedDB.databases()).map(x=>x.name)}));
    assert.ok(state.db.includes('webgl2-sail.harbour'));assert.ok(state.w*state.h<=640*360);
    if(mode==='file')assert.equal(requests.length,0);
    else assert.ok(!requests.includes(mainJS),'requested unused main program '+mainJS);
    if(warmed) {
      const saved=await page.evaluate(()=>new Promise((resolve,reject)=>{
        const r=indexedDB.open('lone-sail.harbour');
        r.onerror=()=>reject(r.error);r.onsuccess=()=>{
          const q=r.result.transaction('accounts').objectStore('accounts').get('test');q.onerror=()=>reject(q.error);
          q.onsuccess=()=>{r.result.close();resolve([localStorage.getItem('lone-sail.ship'),q.result]);};};
      }));
      assert.deepEqual(saved,['formal-sentinel','original']);
      // Old and updated versions of /sw.js may both be alive (one waiting). They must still belong to the
      // single original registration. Reject an extra scope or a compatibility-specific worker script.
      const registrations=await page.evaluate(async()=>(await navigator.serviceWorker.getRegistrations()).map(r=>({
        scope:r.scope,scripts:[r.active,r.waiting,r.installing].filter(Boolean).map(w=>w.scriptURL)
      })));
      assert.equal(registrations.length,1);assert.equal(registrations[0].scope,url);
      assert.ok(registrations[0].scripts.length && registrations[0].scripts.every(src=>src===url+'sw.js'));
      assert.ok(context.serviceWorkers().every(w=>w.url()===url+'sw.js'));
      console.log(mode,'one original SW scope, worker versions',registrations[0].scripts.length);
    }
    console.log(mode,JSON.stringify({before,right,heading,...state,httpRequests:requests.length,programs:requests.filter(n=>n.startsWith('game.'))}));
    if(process.env.WEBGL2_CAPTURE && mode===(process.env.WEBGL2_CAPTURE_MODE||'missing')) {
      // Capture the rendered WebGL back buffer on a game frame. Some software compositors stall full-page
      // screenshots even when the game is presenting frames and responding to the helm.
      const shot=await page.waitForFunction(()=>{
        const c=document.getElementById('c'), copy=document.createElement('canvas');
        copy.width=c.width;copy.height=c.height;
        const ctx=copy.getContext('2d');ctx.drawImage(c,0,0);
        const {data}=ctx.getImageData(0,0,copy.width,copy.height),colors=new Set();let opaque=0;
        for(let i=0;i<data.length;i+=64) if(data[i+3]>240){opaque++;colors.add((data[i]<<16)|(data[i+1]<<8)|data[i+2]);}
        return opaque>256 && colors.size>64 && {png:copy.toDataURL('image/png'),colors:colors.size,opaque};
      },null,{polling:'raf',timeout:20000});
      const {png,colors,opaque}=await shot.jsonValue();
      fs.writeFileSync(process.env.WEBGL2_CAPTURE,Buffer.from(png.split(',')[1],'base64'));
      console.log(mode,'rendered game canvas PNG',JSON.stringify({colors,opaque}));
    }
  } finally {serving=root;await context.close();}
}
(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const browser=await launchBrowser();
  try {
    const modes=process.argv.slice(2), failures=[];
    for(const mode of modes.length?modes:['missing','forced','file','warm']) {
      console.log('Testing',mode);
      try {await run(browser,'http://127.0.0.1:'+server.address().port+'/',mode);}
      catch(e){failures.push(mode+': '+e.message);console.error(mode,e.message);}
    }
    assert.deepEqual(failures,[]);
  }
  finally {await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;server.close();});
