'use strict';
// Explicit local developer tool, never included in ordinary/Observer builds.
const fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const crypto=require('node:crypto'),assert=require('node:assert/strict');
const PORT_MIN=1024, TOKEN='x-lonelysail-test-instance';
const PREFS=[{name:'clipboard-read'},{name:'clipboard-write',allowWithoutSanitization:false},{name:'clipboard-write',allowWithoutSanitization:true}];
const USAGE='Usage: node tools/run-dev-player.cjs [--chrome /Applications/.../Contents/MacOS/Google Chrome]\nRequires macOS, system Chrome, supported Node installed outside your home directory, locked npm dependencies/assets and pinned Naga. Opens the original three starts in a separate local test window. Shift+Backquote in voyage. Builds in memory; ordinary output is not written. Closing the window discards the synthetic profile.';
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const delay=ms=>new Promise(r=>setTimeout(r,ms));

function parseCLI(argv){
 if(argv.length===1&&argv[0]==='--help')return {help:true};
 if(argv.length===0)return {};
 if(argv.length===2&&argv[0]==='--chrome'&&path.isAbsolute(argv[1]))return {chromePath:argv[1]};
 throw Error(USAGE);
}
function optionsForRoute(origin,value){
 try{
  const u=new URL(value);
  if(u.origin!==origin||u.hash||u.username||u.password)return null;
  const p=u.pathname+u.search;
  if(!['/','/?voyage=free','/?voyage=hardcore','/__dev-live'].includes(p))return null;
  return p;
 }catch{return null;}
}
function wrappedCSP(CSP){
 assert(CSP.includes("connect-src data: blob:"));
 return CSP.replace("connect-src data: blob:","connect-src 'self' data: blob:")+"; frame-ancestors 'none'";
}
function scopedRequestMint({origin,buildId}){
 // Per-launch secret lives only in Node. Opaque HMAC binds each nonce to a
 // generation, exact origin/path, actual main frame and compiled build.
 const key=crypto.randomBytes(32);
 return ({generation,mode,frame,path})=>{
  assert(Number.isSafeInteger(generation)&&generation>0&&typeof frame==='string'&&frame&&
    typeof path==='string'&&({story:'/',free:'/?voyage=free',hardcore:'/?voyage=hardcore'})[mode]===path,'Invalid Dev document capability scope');
  return crypto.createHmac('sha256',key).update(JSON.stringify([
    origin,buildId,generation,mode,frame,path,crypto.randomBytes(16).toString('hex')
  ])).digest('hex');
 };
}
function makeRequestHandler({authority,exactHost,policy,artifact,buildId}){
 return (req,res)=>{
  res.setHeader('cache-control','no-store');
  const token=req.headers[TOKEN], p=req.url;
  if(req.method!=='GET'||req.headers.host!==exactHost||typeof token!=='string'){
   res.writeHead(404).end('Not found');return;
  }
  if(p==='/__dev-live'){
    const pass=authority.permitHeartbeat(token);
    res.writeHead(pass?204:403,pass?{'x-dev-build':buildId}:{}).end();return;
  }
  if(!authority.consumeDocumentRequest({path:p,token,method:'GET'}).ok){res.writeHead(404).end('Not found');return;}
  res.writeHead(200,{'content-type':'text/html; charset=utf-8','content-security-policy':policy,
   'cross-origin-opener-policy':'same-origin','referrer-policy':'no-referrer','x-content-type-options':'nosniff'});
  res.end(artifact);
 };
}
async function waitFor(check,{ms=2500,interval=25,description}={}){
 const limit=Date.now()+ms;
 do{const value=check();if(value)return value;await delay(interval);}while(Date.now()<limit);
 throw Error(description??'Dev native verifier timed out');
}
const headerValue=(headers,name)=>Object.entries(headers).find(([k])=>k.toLowerCase()===name)?.[1];

async function attachNativeRoutes({chrome,page,context,origin,buildId,policy,authority,sealDocument,observeChoices,fail}){
 const cdp=await context.newCDPSession(page);
 const browserCDP=await chrome.newBrowserCDPSession();
 const target=await cdp.send('Target.getTargetInfo');
 assert(target.targetInfo.browserContextId,'No isolated native BrowserContext');
 for(const permission of PREFS)await browserCDP.send('Browser.setPermission',{
   permission,setting:'denied',browserContextId:target.targetInfo.browserContextId
 });
 await cdp.send('Page.enable');await cdp.send('Network.enable');
 let liveMain=(await cdp.send('Page.getFrameTree')).frameTree.frame;
 const main=liveMain.id;
 assert.equal(liveMain.url,'about:blank');
 // Recent CDP-owned top document request records, not page-supplied data.
 const seen=new Map();let pending=null,verified=null,job=null,observe=null,stopped=false;
 function die(error){
   if(stopped)return;
   stopped=true;authority.stop();observe?.dispose();fail(error);
 }
 cdp.on('Page.frameNavigated',({frame})=>{
  if(frame.parentId)return;
  if(frame.id!==main){die(Error('Dev main frame identity changed'));return;}
  liveMain=frame;
  if(!pending || frame.url!==pending.url)die(Error('Unexpected Dev root navigation'));
 });
 cdp.on('Page.navigatedWithinDocument',({frameId,url})=>{
  if(frameId===main&&url!==liveMain.url)die(Error('Unexpected Dev same-document URL change'));
 });
 cdp.on('Page.frameDetached',({frameId})=>{if(frameId===main)die(Error('Dev main frame was detached'));});
 context.on('page',next=>{if(next!==page)die(Error('Unexpected additional Dev tab or popup'));});
 page.on('close',()=>die(null));
 cdp.on('Network.requestWillBeSent',ev=>{
  if(ev.frameId!==main||ev.type!=='Document')return;
  if(ev.redirectResponse){die(Error('Redirect forbidden on Dev document'));return;}
  if(!optionsForRoute(origin,ev.request.url)){die(Error('Unapproved Dev document URL'));return;}
  seen.set(ev.requestId,{loaderId:ev.loaderId,url:ev.request.url,requestId:ev.requestId,headers:null});
  if(seen.size>4)seen.delete(seen.keys().next().value);
 });
 cdp.on('Network.responseReceived',ev=>{
  const row=seen.get(ev.requestId);
  if(!row||row.loaderId!==ev.loaderId||ev.type!=='Document')return;
  row.status=ev.response.status;row.headers=ev.response.headers;row.responseURL=ev.response.url;
 });
 await context.routeWebSocket('**/*',ws=>ws.close());
 await context.route('**/*',async route=>{
  try{
   if(stopped)return route.abort('blockedbyclient');
   const request=route.request(), url=request.url(), navigation=request.isNavigationRequest();
   if(!navigation&&(url.startsWith('blob:')||url.startsWith('data:')))return route.continue();
   const p=optionsForRoute(origin,url);
   if(!p||request.method()!=='GET'){
    if(navigation)die(Error('Refused out-of-scope Dev navigation'));
    return route.abort('blockedbyclient');
   }
   if(request.frame()!==page.mainFrame()){
    if(navigation)die(Error('Refused subframe Dev navigation'));
    return route.abort('blockedbyclient');
   }
   if(navigation){
    if(p==='/__dev-live'){die(Error('Heartbeat is not a document'));return route.abort('blockedbyclient');}
    if(pending&&!verified){die(Error('Overlapping Dev document navigation'));return route.abort('blockedbyclient');}
    if(verified){
      authority.suspendOldDocument({frame:main,document:verified.document});
      if(pending?.url===url)throw Error('Reloading or restarting a local test is disabled. Close the test window and start a fresh synthetic voyage.');
    }
    const spec={path:p,frame:main,mainFrame:true,method:'GET'};
    // Allow only bounded delivery of a matching CDP isolated-world trusted click,
    // not fallback authority when something else caused the navigation.
    await waitFor(()=>authority.canBeginTopDocument(spec),{ms:1000,description:'No verified original stock navigation intent'});
    const next=authority.beginTopDocument(spec);assert(next.ok,'Dev mode authority refused document');
    verified=null;pending={...next,url};
    observe?.dispose();observe=null;
    const headers=await request.allHeaders();delete headers[TOKEN];headers[TOKEN]=next.token;
    return route.continue({headers});
   }
   if(p!=='/__dev-live')return route.abort('blockedbyclient');
   const headers=await request.allHeaders();delete headers[TOKEN];
   if(verified&&pending?.generation===verified.generation&&liveMain.loaderId===verified.document&&liveMain.url===pending.url)
    headers[TOKEN]=pending.token;
   // Before proof a real heartbeat is denied. Headerless polling is expected.
   return route.continue({headers});
  }catch(e){die(e);await route.abort('blockedbyclient').catch(()=>{});}
 });
 page.on('response',response=>{
  if(!response.request().isNavigationRequest()||response.request().frame()!==page.mainFrame()||stopped)return;
  const expected=pending;
  if(!expected||job||response.url()!==expected.url||response.status()!==200){die(Error('Unexpected Dev navigation response'));return;}
  job=(async()=>{
   const row=await waitFor(()=>{
    if(stopped||pending!==expected)return null;
    if(liveMain.url!==expected.url)return null;
    return [...seen.values()].find(v=>v.loaderId===liveMain.loaderId&&v.url===expected.url&&v.headers);
   },{ms:6000,description:'No exact native document loader/response evidence'});
   assert.equal(row.responseURL,expected.url);assert.equal(row.status,200);
   assert.equal(headerValue(row.headers,'content-security-policy'),policy);
   await page.waitForSelector('html[data-boot="ready"]',{state:'attached',timeout:45000});
   const receipt=await page.evaluate(async flags=>[
    location.origin,location.href,window.top===window,isSecureContext,
    document.documentElement.dataset.lonelysailDevPanel,localStorage.getItem('lonelysail.dev-origin.v1'),
    typeof navigator.clipboard,...await Promise.all(flags.map(async d=>(await navigator.permissions.query(d)).state)),
    !!navigator.serviceWorker.controller,typeof window.sailQA,typeof window.WebSocket,
    typeof window.RTCPeerConnection,typeof window.showOpenFilePicker],PREFS);
   assert.deepEqual(receipt,[origin,expected.url,true,true,buildId,buildId,'undefined','denied','denied','denied',
    false,'undefined','undefined','undefined','undefined']);
   const synthetic=await context.storageState({indexedDB:false});
   assert(synthetic.origins.every(entry=>entry.origin===origin),'Dev context accessed an unexpected origin');
   assert(!stopped&&pending===expected&&liveMain.id===main&&liveMain.loaderId===row.loaderId);
   const document=row.loaderId;
   observe=await observeChoices({cdp,frame:main,document,authority,readLiveMain:()=>({frame:liveMain.id,document:liveMain.loaderId})});
   assert(!stopped&&pending===expected&&liveMain.loaderId===document);
   const accepted=sealDocument({generation:expected.generation,document,frame:main});
   assert(accepted.ok,'Native proof refused Dev game');
   verified={...accepted,document};
   // Genuine runtime permit only, gameplay still needs separate in-game Enable.
   console.log('Local test document verified:',accepted.mode);
   // Safety only: game UI may request terminal closure, never positive authority.
   void page.waitForFunction(()=>[...document.querySelectorAll('#manual-test-panel p[role="status"]')].some(x=>
     /^(Test ended\.|测试已结束；)/.test(x.textContent)),{},{timeout:0}).then(()=>{
      if(!stopped&&verified?.generation===expected.generation)die(null);
     }).catch(()=>{});
  })().catch(die).finally(()=>{job=null;});
 });
 return Object.freeze({stop(){stopped=true;authority.stop();observe?.dispose();}});
}
async function main(args=process.argv.slice(2)){
 const flags=parseCLI(args);
 if(flags.help){console.log(USAGE);return;}
 if(process.platform!=='darwin')throw Error('This isolated local Dev player requires macOS.');
 const root=path.resolve(__dirname,'..');
 // No automatic install, asset download or write to ordinary build output.
 const {preparedManifest}=require('./prepare-assets.cjs');
 for(const locked of preparedManifest(root)){
  const src=path.join(root,locked.path), status=fs.lstatSync(src);
  if(!status.isFile()||status.size!==locked.bytes||hash(fs.readFileSync(src))!==locked.sha256)
   throw Error('Prepare exact local game assets separately before opening Dev.');
 }
 const {renderBuild}=require('./build-game.cjs');
 const {config,wrapDeveloperPlayer,CSP}=require('./dev-player-boot.cjs');
 const {createModeAuthority}=require('./dev-mode-authority.cjs');
 const {makeMacChromeHost}=require('./dev-mac-host.cjs');
 const {observeStockModeChoices}=require('./dev-stock-observer.cjs');
 const server=http.createServer((req,res)=>handler?handler(req,res):res.writeHead(404).end('Not found'));
 let handler=null,native,host,routeDriver,authority;
 let finish,finishError=null,settled=false;
 const finished=new Promise(resolve=>{finish=resolve;});
 function fail(error){
  if(settled)return;
  settled=true;finishError=error;authority?.stop();finish();
 }
 const signals=['SIGINT','SIGTERM'];
 const onSignal=()=>fail(null);
 for(const s of signals)process.once(s,onSignal);
 try{
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
  server.on('error',fail);
  const address=server.address();
  assert(address&&address.address==='127.0.0.1'&&address.port>=PORT_MIN);
  const port=address.port,origin='http://localhost:'+port;
  const listener=p=>server.listening&&server.address()?.address==='127.0.0.1'&&server.address()?.port===p;
  const p=config(origin,crypto.randomBytes(16).toString('hex'));
  const stock=renderBuild(false,{developerPlayer:{...p,scenario:true}}).get('lonelysail.html');
  if(settled)return;
  const artifact=wrapDeveloperPlayer(stock,p,{scenario:true}),policy=wrappedCSP(CSP);
  let expectedSeal=null;
  authority=createModeAuthority({
   mint:scopedRequestMint(p),
   checkProcess:()=>!settled&&!!native?.checkProcess()&&listener(port),
   checkFirstDocument:d=>!!native?.checkProcess()&&d.seal===expectedSeal&&d.frame===expectedSeal?.frame&&
     d.generation===expectedSeal?.generation&&d.document===expectedSeal?.document
  });
  function sealDocument(scope){
   expectedSeal=Object.freeze({...scope});
   try{return authority.verifyNativeDocument({...scope,seal:expectedSeal});}finally{expectedSeal=null;}
  }
  handler=makeRequestHandler({authority,exactHost:new URL(origin).host,policy,artifact,buildId:p.buildId});
  host=makeMacChromeHost({port,checkOwnedLoopbackListener:listener,...flags});
  await host.proveNetwork();
  if(settled)return;
  native=await host.launch({
   loadChromium:()=>require('playwright-core').chromium,
   installDrivers:async context=>{
    routeDriver=await attachNativeRoutes({...context,origin,buildId:p.buildId,policy,authority,sealDocument,
      observeChoices:observeStockModeChoices,fail});
   }
  });
  assert(!settled&&native.checkProcess(),'Local Chrome proof expired before first navigation');
  console.log('Opening isolated local test player. Existing three starts; Shift+Backquote in voyage.');
  await native.page.goto(origin+'/',{waitUntil:'domcontentloaded',timeout:25000});
  await finished;
  if(finishError)throw finishError;
 }finally{
  routeDriver?.stop();authority?.stop();handler=null;
  try{await host?.close();}
  finally{
   server.closeAllConnections();
   await new Promise(resolve=>server.close(()=>resolve()));
   for(const s of signals)process.removeListener(s,onSignal);
  }
 }
}
module.exports={parseCLI,optionsForRoute,scopedRequestMint,makeRequestHandler,wrappedCSP,attachNativeRoutes,main};
if(require.main===module)main().catch(e=>{console.error(e.message);process.exitCode=1;});
