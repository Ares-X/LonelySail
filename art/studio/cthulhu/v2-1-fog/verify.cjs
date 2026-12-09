'use strict';
const assert=require('node:assert/strict'), fs=require('node:fs'), http=require('node:http'), path=require('node:path');
const {createHash}=require('node:crypto'), {createRequire}=require('node:module');
const root=path.resolve(process.argv[2]||'.');
const local=createRequire(path.join(root,'package.json'));
const {chromium}=local('playwright-core'), {build}=local('esbuild');
const sceneModule=path.join(root,'src/render/scene/gltf-resource.js');
const modelRoot=path.join(root,'art/studio/cthulhu/v2-1-fog');
const expected={
 'model.glb':'3eb1b8116ba6f6df7ddf3523fe69a01fd68eff6ab81440f02a24af60a5b8ac13',
 'lod-0.glb':'1c38286a97ed7d9c4d0dd0df8ab3812db86b2dfa8c85a7e3ae7aca06a64d7c87',
 'lod-2.glb':'a34a7e3a11d82137edf9b47cee083866abb8e277ac3049657143cfec8d270dd3',
};
const sha=b=>createHash('sha256').update(b).digest('hex');
async function run(){
 const parserSHA=sha(fs.readFileSync(sceneModule));
 assert.equal(parserSHA,'e9383a4b57e31410303c7a9d33725907482ace9c9050c5f0e903a4c5f1ace057','test expects pinned b270e3a6 parser source bytes');
 const assets=Object.fromEntries(Object.entries(expected).map(([file,hash])=>{
   const bytes=fs.readFileSync(path.join(modelRoot,file));
   assert.equal(sha(bytes),hash,file);
   return [file,{bytes,hash}];
 }));
 const js=(await build({entryPoints:[path.join(__dirname,'consumer.mjs')],bundle:true,format:'esm',write:false,
   nodePaths:[path.join(root,'node_modules')],alias:{'lonelysail-gltf-resource':sceneModule}})).outputFiles[0].text;
 const requests=[];
 const srv=http.createServer((q,r)=>{
   requests.push(q.url);
   if(q.url==='/'){r.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});r.end('<meta charset="utf-8"><link rel="icon" href="data:,"><script type="module" src="/consumer.mjs"></script>');return}
   if(q.url==='/consumer.mjs'){r.writeHead(200,{'Content-Type':'text/javascript'});r.end(js);return}
   const k=q.url?.startsWith('/assets/')&&q.url.slice(8);
   if(Object.hasOwn(assets,k)){r.writeHead(200,{'Content-Type':'model/gltf-binary','Content-Length':assets[k].bytes.length,'Cache-Control':'no-store'});r.end(assets[k].bytes);return}
   r.writeHead(404);r.end();
 });
 await new Promise((resolve,reject)=>{srv.once('error',reject);srv.listen(0,'127.0.0.1',resolve)});
 let browser;
 try{
   browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),
     args:['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader','--no-sandbox']});
   const page=await browser.newPage(),errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   page.on('console',e=>{if(e.type()==='error')errors.push(e.text())});
   const origin='http://127.0.0.1:'+srv.address().port;
   await page.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
   await page.addInitScript(()=>{addEventListener('error',e=>{window.consumerError=e.message});addEventListener('unhandledrejection',e=>{window.consumerError=String(e.reason)});});
   await page.goto(origin);
   try{await page.waitForFunction(()=>window.consumerReport!=null||window.consumerError!=null,undefined,{timeout:45000})}
   catch(e){throw new Error('consumer: '+errors.join('; '),{cause:e})}
   assert.equal(await page.evaluate(()=>window.consumerError??null),null);
   assert.deepEqual(errors,[]);
   assert(Object.keys(expected).every(f=>requests.includes('/assets/'+f)));
   console.log(JSON.stringify({repoRevision:'b270e3a6c52b9add60f51040ef9847a43adde294',parserSHA,modelHashes:expected,
     softwareBrowser:browser.version(),runtime:await page.evaluate(()=>window.consumerReport),
     scope:'Loopback fixture, real pinned GLTF parser and software WebGL2 renderer; not the game, hardware performance, or weather.'
   },null,2));
 }finally{await browser?.close();await new Promise(r=>srv.close(r));}
}
run().catch(e=>{console.error(e);process.exitCode=1});
