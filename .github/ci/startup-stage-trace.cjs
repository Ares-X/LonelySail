const assert=require('node:assert/strict');
const {chromium}=require('playwright-core');
const http=require('node:http'), fsp=require('node:fs/promises');
const assetTypes={'.html':'text/html','.js':'text/javascript','.mp3':'audio/mpeg','.glb':'model/gltf-binary','.webp':'image/webp','.woff2':'font/woff2','.png':'image/png','.svg':'image/svg','.webm':'video/webm'};
const originDir=require('node:path').resolve(process.argv[2]||'dist');
const mode=process.argv[3]||'latency';
const web=http.createServer(async(req,res)=>{
 try{
  const p=new URL(req.url,'http://localhost').pathname;
  const file=require('node:path').resolve(originDir,'.'+(p==='/'?'/index.html':p));
  assert.ok(file.startsWith(originDir+require('node:path').sep));
  const body=await fsp.readFile(file);
  const control=p==='/sw.js'?'no-cache':(/^\/(assets\/|game\.)/.test(p)?'public, max-age=31536000, immutable':'public, max-age=0, must-revalidate');
  res.writeHead(200,{'Content-Type':assetTypes[require('node:path').extname(file)]||'application/octet-stream','Cache-Control':control});
  res.end(body);
 }catch{res.writeHead(404).end();}
});
let origin;
const workerPrefix='lonelysail-web-v1-';
const input='/'+ '?practice&scene=02&seed=9848&boottrace=1';
const pause=ms=>new Promise(r=>setTimeout(r,ms));
function med(xs) { const a=xs.slice().sort((x,y)=>x-y); return a[Math.floor(a.length/2)]; }
async function notes(page) {
 return page.evaluate(()=>{const entries=performance.getEntriesByType('resource'),nav=performance.getEntriesByType('navigation')[0],assets=entries.filter(x=>new URL(x.name).origin===location.origin&&/\/(assets\/|game\.)/.test(new URL(x.name).pathname));
 const longTasks=window.lsTraceLongTasks||[];
 const trace=performance.getEntriesByType('mark').filter(m=>m.name.startsWith('ls.boot.')||m.name.startsWith('ls.asset.')).map(m=>[m.name,Math.round(m.startTime)]);
 return {trace,longTasks,firstScene:Math.round(window.benchScene??0),navFirstByte:Math.round(nav?.responseStart??0),navLastByte:Math.round(nav?.responseEnd??0),assetTail:Math.round(Math.max(0,...assets.map(x=>x.responseEnd))),ready:Math.round(window.benchReady??0),boot:document.documentElement.dataset.boot,rendered:document.documentElement.hasAttribute('data-scene-presented'),failure:document.querySelector('#err')?.textContent.trim(),assetCount:assets.length,resourceBytes:assets.reduce((s,x)=>s+x.transferSize,0),navBytes:nav?.transferSize,workerNav:!!nav?.workerStart,workerRequests:assets.filter(x=>x.workerStart>0).length,hasController:!!navigator.serviceWorker.controller};});
}
async function setup(page) {
 await page.addInitScript(()=>{
  window.lsTraceLongTasks=[];
  if (PerformanceObserver.supportedEntryTypes?.includes('longtask')) new PerformanceObserver(list=>{
    for (const task of list.getEntries()) if (task.duration>=150 && window.lsTraceLongTasks.length<30) window.lsTraceLongTasks.push([Math.round(task.startTime),Math.round(task.duration)]);
  }).observe({type:'longtask',buffered:true});
  const check=()=>{
    const html=document.documentElement;
    if (html?.hasAttribute('data-scene-presented') && window.benchScene===undefined) window.benchScene=performance.now();
    if (html?.dataset.boot==='ready' && html.hasAttribute('data-scene-presented') && window.benchReady===undefined) window.benchReady=performance.now();
  };
  new MutationObserver(check).observe(document,{subtree:true,attributes:true,childList:true,attributeFilter:['data-boot','data-scene-presented']});
  check();
 });
}
async function measure(page,cdp,stage,path=input) {
 const bypass=false;
 await cdp.send('Network.setBypassServiceWorker',{bypass});
 console.log(JSON.stringify({start:stage,mode,bypass}));
 await page.goto(new URL(path,origin).href,{waitUntil:'commit',timeout:60000});
 console.log(JSON.stringify({committed:stage,url:page.url()}));
 await page.waitForFunction(()=>window.benchReady!==undefined||document.documentElement?.dataset.boot==='error',null,{polling:100,timeout:135000});
 const state=await notes(page);
 console.log(JSON.stringify({stage,...state}));
 assert.ok(state.trace.some(([n])=>n.startsWith('ls.asset.decode-ready.')));
 assert.ok(state.trace.some(([n])=>n==='ls.boot.coast.prepare.ready'));
 assert.equal(state.boot,'ready',state.failure);
 assert.ok(state.rendered && state.ready>0);
 assert.ok(['start','assets.resolved','models.resolved','coast.resolved','foley.resolved','first-scene','ready'].every(key=>state.trace.some(([n])=>n==='ls.boot.'+key)), JSON.stringify(state.trace));
 if(stage==='seed-worker'){
   const until=Date.now()+140000;
   while (!await page.evaluate(async()=>!!(await navigator.serviceWorker.getRegistration())?.active)) {
     assert.ok(Date.now()<until,'deployed worker did not activate before deadline');
     await pause(200);
   }
   const warm=await page.evaluate(async prefix=>{const name=(await caches.keys()).find(x=>x.startsWith(prefix));return {name,count:name?(await (await caches.open(name)).keys()).length:0};},workerPrefix);
   assert.ok(warm.count>30);console.log(JSON.stringify({warm}));
 }
 return state;

}

const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
(async()=>{
 await new Promise(resolve=>web.listen(0,'127.0.0.1',resolve));
 origin=new URL('http://127.0.0.1:'+web.address().port);
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'lonelysail-profile-ab-'));
 const rounds=Number(process.env.LS_ROUNDS||4);
 const a=[],d=[];
 async function run(kind,stage){
   console.log(JSON.stringify({process:'launch',kind,stage}));
   const dir=path.join(root,kind);
   fs.mkdirSync(dir,{recursive:true});
   const context=await chromium.launchPersistentContext(dir,{
     channel:'chrome',headless:true,
     args:['--use-angle=swiftshader','--enable-unsafe-swiftshader',`--disk-cache-dir=${path.join(dir,'explicit-http-cache')}`],
     viewport:{width:800,height:480},deviceScaleFactor:.5,serviceWorkers:kind==='worker'?'allow':'block',
   });
   try{
     const page=context.pages()[0]||await context.newPage();
     await setup(page);
     page.on('pageerror',e=>console.log(JSON.stringify({pageError:e.message,stack:e.stack})));
     page.on('requestfailed',r=>console.log(JSON.stringify({requestFailed:r.failure()?.errorText,path:new URL(r.url()).pathname})));
     const cdp=await context.newCDPSession(page);
     await cdp.send('Network.enable');
     if(mode==='latency') await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:120,downloadThroughput:2*1024*1024/8,uploadThroughput:800*1024/8,connectionType:'cellular4g'});
     const state=await measure(page,cdp,stage);
     if(stage==='warm-worker') assert.ok(state.hasController&&state.workerNav);
     if(stage==='warm-http') assert.ok(!state.hasController&&!state.workerNav);
     return state.ready;
   }finally{await context.close();}
 }
 try{
   await run('http','seed-http');
   await run('worker','seed-worker');
   for(let i=0;i<rounds;i++){
     if(i%2){a.push(await run('worker','warm-worker'));d.push(await run('http','warm-http'));}
     else {d.push(await run('http','warm-http'));a.push(await run('worker','warm-worker'));}
   }
   console.log(JSON.stringify({mode,isolatedPersistentProfiles:true,workerReadyMs:a,warmHttpReadyMs:d,workerMedianMs:med(a),httpMedianMs:med(d)}));
 }finally{web.closeAllConnections();web.close();fs.rmSync(root,{recursive:true,force:true});}
})().catch(e=>{console.error(e);web.closeAllConnections();web.close();process.exitCode=1});
