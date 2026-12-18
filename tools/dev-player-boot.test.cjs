'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const {wrapDeveloperPlayer}=require('./dev-player-boot.cjs');
const {makeDeveloperPlayer}=require('./build-dev-player.cjs');
const emitEntry=require('./dev-player-entry.cjs');
const policy={origin:'http://localhost:41375',buildId:'0123456789abcdef0123456789abcdef'};
const html='<!doctype html><html><head><title>Stock fixture</title></head><body><button>Story</button><button>Free</button><button>Hardcore</button><script type="application/json" id="voyage-glsl">[]</script><script>/* LonelySail developer panel runtime v1 */</script></body></html>';
function unpack(encoded){
 const pieces=[...encoded.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)];
 assert.equal(pieces.length,2);
 return {original:JSON.parse(pieces[0][2]),prelude:pieces[1][2]};
}
async function start(prelude,{origin=policy.origin,dirty=false,sw=false,secure=true,mode='',owner=null}={}){
 const writes=[],out=[],status={};let opened=0;
 const window={WebSocket(){throw Error('egress');},RTCPeerConnection(){throw Error('egress');}};window.top=window;
 const navigator={serviceWorker:{controller:sw?{}:null,getRegistrations:async()=>[]},sendBeacon(){throw Error('egress');}};
 const localStorage={length:dirty||owner?1:0,getItem:k=>{assert.equal(k,'lonelysail.dev-origin.v1');return owner;},setItem:(...data)=>writes.push(data)};
 const document={getElementById:id=>id==='dev-player-payload'?{textContent:JSON.stringify(html)}:status,
  open(){opened++;},write(s){out.push(s);},close(){}};
 await vm.runInNewContext(prelude,{window,navigator,isSecureContext:secure,location:{origin,search:mode},localStorage,
  sessionStorage:{length:0},indexedDB:{databases:async()=>[]},document});
 return {writes,out,status,opened,window,navigator};
}
test('actual wrapped fixture payload preserves three ordinary launches and defers scripts until ownership proof',async()=>{
 const received=[];
 const artifact=makeDeveloperPlayer(policy,(online,opts)=>{
  received.push({online,opts});return new Map([['lonelysail.html',html]]);
 });
 assert.deepEqual(received,[{online:false,opts:{developerPlayer:policy}}]);
 const {original,prelude}=unpack(artifact);assert.equal(original,html);
 for(const mode of ['', '?voyage=free','?voyage=hardcore']){
  const x=await start(prelude,{mode});
  assert.equal(x.opened,1);assert.equal(x.out[0].replace(' data-lonelysail-dev-panel="'+policy.buildId+'"',''),html);
  assert.deepEqual(x.writes,[['lonelysail.dev-origin.v1',policy.buildId]]);
  assert.equal(typeof x.window.WebSocket,'undefined');assert.equal(typeof x.window.RTCPeerConnection,'undefined');
  assert.equal(x.navigator.sendBeacon(),false);
  assert.equal(Object.getOwnPropertyDescriptor(x.window,'WebSocket').writable,false);
 }
 const revisit=await start(prelude,{owner:policy.buildId});
 assert.equal(revisit.opened,1);assert.deepEqual(revisit.writes,[]);
});
test('preboot fails closed on regular origins, unknown storage, ownership mismatch, insecure origin and active SW',async()=>{
 const {prelude}=unpack(wrapDeveloperPlayer(html,policy));
 for(const args of [{origin:'https://lonelysail.app'},{dirty:true},{owner:'different'},{secure:false},{sw:true}]){
  const x=await start(prelude,args);
  assert.equal(x.opened,0);assert.deepEqual(x.out,[]);assert.deepEqual(x.writes,[]);assert.ok(x.status.textContent);
 }
 assert.throws(()=>wrapDeveloperPlayer(html,{...policy,origin:'https://lonelysail.pages.dev'}),/dedicated explicit local origin/);
 for(const unsafe of ['data-community-api="https://examples.org"','data-game="web.js"','window.sailQA={}'])
  assert.throws(()=>wrapDeveloperPlayer(html+unsafe,policy),/no QA or community/);
});
test('only the alternate entry imports the original game after guard; adapter is never writable',()=>{
 const code=emitEntry(policy);
 new vm.Script(code);
 const guard=code.indexOf('throw Error("Developer player boot proof missing: LonelySail developer panel runtime v1")');
 assert(guard>=0 && guard<code.indexOf("await import('./src/game-entry.js')"));
 assert.match(code,/editable:false,canPick:false/);
 assert.match(code,/initManualTestPanel\(\{adapter,host,opener/);
 assert.doesNotMatch(code,/lonelysail-dev-adapter-ready/);
 assert.doesNotMatch(code,/window\.sailQA|\.relocate\(|Ledger\.|[?&]test=/);
});

test('ordinary bundler selects stock entry and does not copy or emit Dev files',()=>{
 const fs=require('node:fs'),path=require('node:path'),src=fs.readFileSync(path.join(__dirname,'bundle-game.cjs'),'utf8');
 const observed=[];
 const mockFS={readFileSync:()=>'',mkdirSync(){},mkdtempSync:()=>'/work/output/bundle-1',cpSync(){},rmSync(){},
   copyFileSync:(from)=>observed.push(path.basename(from))};
 const stubs={'node:fs':mockFS,'node:path':path,'esbuild':{buildSync(o){
   observed.push(o.stdin?.sourcefile??o.entryPoints.join(','));
   return {metafile:{outputs:{out:{imports:[]}},inputs:{}},outputFiles:[{text:o.stdin?.contents??'stock player'}]};
 }},'./wgsl-sources.cjs':{stageShaders(){}},'./wgsl-glsl.cjs':{translate:()=>({})},
 './story-content.cjs':()=>({}),'./dev-player-entry.cjs':emitEntry};
 const mockRequire=p=>{assert(Object.hasOwn(stubs,p),p);return stubs[p];};
 mockRequire.resolve=()=>'/fixture/package/index.js';
 const module={exports:{}};
 vm.runInNewContext(src,{module,require:mockRequire});
 const {assertPlayerRelease}=require('./dev-panel-core.cjs');
 const normal=module.exports('/work');
 assert.deepEqual(observed,['src/game-entry.js']);
 assert.doesNotThrow(()=>assertPlayerRelease(new Map([['lonelysail.html',normal.code],['game.js',normal.code]])));
 observed.length=0;
 const dev=module.exports('/work',{developerPlayer:policy});
 assert.deepEqual(observed,['dev-panel-core.cjs','dev-panel-ui.mjs','developer-player-entry.js']);
 for(const file of ['lonelysail.html','download/lonelysail.html','game.js'])
  assert.throws(()=>assertPlayerRelease(new Map([[file,dev.code]])),/Non-player diagnostics in release output/);
 assert.throws(()=>module.exports('/work',{developerPlayer:policy,diagnostics:true}),/cannot share/);
});
