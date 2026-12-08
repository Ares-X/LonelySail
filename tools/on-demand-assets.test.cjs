'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const {isOnDemand, onDemandPrefixes} = require('./game-runtime.cjs');

test('on-demand files are the favicon, the chart, journal and office art and the models of scenes away from the berth', () => {
  for (const file of ['assets/ui/favicon.39d666af0a0e3cd4.png', 'assets/ui/chart-paper.webp', 'assets/ui/chart-landmarks.66913a67fac9f681.webp',
    'assets/ui/chart-world.74ebfb808677672a.webp', 'assets/ui/logbook-paper.2a59b88754be3f8f.webp',
    'assets/ui/nature-site.8d8744125ea699b1.jpg', 'assets/ui/port-office.ba2b1dbfbd41adca.webp',
    'assets/ui/cargo-plates.d89ea4cc6aae6bb8.webp', 'assets/ui/mail-boat.3158fafe681d0cdb.webp',
    'assets/camp/stone-fire-pit.f8a620acee444f46.glb', 'assets/wildlife/green-sea-turtle.d3dee429cf7eb770.glb',
    'assets/vessels/cabin-lantern.bc0a44d23cb1250f.glb', 'assets/archaeology/kiln-wreck.ab8e5abee24f14e3.glb']) {
    assert.equal(isOnDemand(file), true, file);
  }
  // Anything unlisted, including a file added later, stays a startup resource.
  for (const file of ['assets/coast/bedrock-albedo.bcdc0f646f85e4e6.jpg', 'assets/audio/detail-foley.bd0391d912b23f2f.mp3',
    'assets/harbour/delivery-crate.92277c877f9a1564.glb',
    'assets/fonts/sail-chart.208db83a9fb6cc3b.woff2', 'assets/ui/harbour-cover.c761e01d42766fbb.webp',
    'assets/vessels/a-later-ship.glb', 'assets/ui/a-later-panel.webp']) {
    assert.equal(isOnDemand(file), false, file);
  }
  assert.ok(onDemandPrefixes.every(prefix => prefix.startsWith('assets/') && !prefix.endsWith('.')));
});

test('the published build marks every on-demand file and keeps the startup set complete', () => {
  const {renderBuild} = require('./build-game.cjs');
  const files = renderBuild(true, {previewWebsite: false});
  const lists = html => {
    const get = name => JSON.parse(html.match(new RegExp("data-" + name + "='([^']*)'"))[1].replace(/&quot;/g, '"'));
    return {assets: get('assets'), onDemand: get('on-demand'), models: get('on-demand-models'), everyModel: Object.keys(get('models'))};
  };
  const web = lists(files.get('index.html').toString('utf8'));
  assert.ok(web.onDemand.length > 0 && web.onDemand.length < web.assets.length);
  assert.deepEqual(web.onDemand, web.assets.filter(isOnDemand));
  const startup = web.assets.filter(url => !web.onDemand.includes(url));
  for (const prefix of ['assets/coast/', 'assets/audio/', 'assets/harbour/', 'assets/fonts/'])
    assert.ok(startup.some(url => url.startsWith(prefix)), prefix + ' stays a startup resource');
  assert.ok(web.onDemand.some(url => url.includes('/favicon.')), 'the icon streams after the helm');
  assert.deepEqual(web.models, web.everyModel.filter(isOnDemand));
  assert.ok(web.everyModel.filter(url => url.startsWith('assets/harbour/')).every(url => !web.models.includes(url)),
    'the berth cargo is prepared before the helm');
  // The standalone edition embeds its files and still names the models that parse on demand.
  const offline = lists(files.get('download/lonelysail.html').toString('utf8'));
  assert.deepEqual(offline.assets, []);
  assert.deepEqual(offline.models, web.models);
});

async function checkImageRetry(source,failFirst=true) {
  const url='assets/ui/chart-landmarks.test.webp', calls=[], revoked=[], timers=new Map(), blobs=new Map();
  let seq=0, blobSeq=0, script, assets;
  const image={dataset:{src:url},isConnected:true,src:'',
    getAttribute(name){return name==='src' ? this.src : null;},
    async decode(){if (!blobs.get(this.src)?.valid) throw Error('undecodable image');}};
  const root={dataset:{boot:'ready'},setAttribute(){},hasAttribute(){return false;},style:{setProperty(){}}};
  const document={currentScript:{dataset:{game:'game.test.js',models:'{}',assets:JSON.stringify([url]),
    images:'[]',onDemand:JSON.stringify([url]),onDemandModels:'[]'}},
    fonts:[],querySelectorAll(selector){return selector==='img' ? [image] : [];},
    createElement(){return {};},head:{appendChild(value){script=value;}}};
  const window={LoneSailCover:{bootRoot:root,bootWork(){},showError(message){throw Error(message);},
    installAssets(value){assets=value;}}};
  const fetch=async (requested,options)=>{
    calls.push({requested,cache:options.cache});
    const valid=!failFirst || calls.length>1;
    return {ok:true,headers:{get:()=> 'image/webp'},blob:async()=>({valid})};
  };
  const URL={createObjectURL(file){const id='blob:test-'+(++blobSeq);blobs.set(id,file);return id;},
    revokeObjectURL(id){revoked.push(id);blobs.delete(id);}};
  const setTimeout=(callback,delay)=>{const id=++seq;timers.set(id,{callback,delay});return id;};
  const clearTimeout=id=>timers.delete(id);
  const console={warn(){}};
  const AbortSignal={timeout(){return {};}};
  new Function('window','document','fetch','URL','setTimeout','clearTimeout','console','AbortSignal',source)(
    window,document,fetch,URL,setTimeout,clearTimeout,console,AbortSignal);
  script.onload();
  await assets.ready;
  // All the fixture's requests and decodes are microtasks, not real I/O.
  async function settle(){for(let i=0;i<64;i++)await Promise.resolve();}
  await settle();
  const firstRetry=[...timers].find(([,timer])=>timer.delay===2000);
  if (failFirst) {
    if (!firstRetry) throw Error('No bounded retry was scheduled');
    timers.delete(firstRetry[0]);firstRetry[1].callback();
    await settle();
  }
  return {calls,revoked,valid:blobs.get(image.src)?.valid===true,activeUrls:blobs.size,
    retainedValid:(await assets.readFile(url)).valid,remainingRetries:[...timers.values()].map(t=>t.delay)};
}

test('an HTTP 200 image that fails decoding is refetched and its invalid Blob URL released', async () => {
  const source=require('node:fs').readFileSync(require('node:path').join(__dirname,'../src/startup/web-entry.js'),'utf8');
  const result=await checkImageRetry(source);
  assert.deepEqual(result.calls.map(call=>call.cache),['default','reload']);
  assert.ok(result.calls.every(call=>call.requested==='assets/ui/chart-landmarks.test.webp'));
  assert.deepEqual(result.revoked,['blob:test-1']);
  assert.equal(result.activeUrls,1);
  assert.equal(result.valid,true);
  assert.equal(result.retainedValid,true);
  assert.deepEqual(result.remainingRetries,[]);
});

test('a healthy on-demand image keeps a single retained file and Blob URL', async () => {
  const source=require('node:fs').readFileSync(require('node:path').join(__dirname,'../src/startup/web-entry.js'),'utf8');
  const result=await checkImageRetry(source,false);
  assert.equal(result.calls.length,1);
  assert.equal(result.valid,true);
  assert.equal(result.retainedValid,true);
  assert.equal(result.activeUrls,1);
  assert.deepEqual(result.revoked,[]);
  assert.deepEqual(result.remainingRetries,[]);
});

async function checkModelRetry(webSource,modelSource,{badResponses=1,concurrent=false,offline=false,abortOnParse=false}={}) {
  const id='assets/camp/test.glb', source=offline?'data:model/gltf-binary;base64,AAAA':'assets/camp/test.abcd.glb';
  const calls=[], parses=[];
  let assets, script;
  const root={dataset:{boot:'ready'},setAttribute(){},hasAttribute(){return false;},style:{setProperty(){}}};
  const document={currentScript:{dataset:{game:offline?'':'game.test.js',models:JSON.stringify({[id]:source}),
    assets:'[]',images:'[]',onDemand:'[]',onDemandModels:JSON.stringify([id])}},fonts:[],
    querySelectorAll(){return [];},createElement(){return {};},head:{appendChild(value){script=value;}}};
  const window={LoneSailCover:{bootRoot:root,bootWork(){},showError(message){throw Error(message);},
    installAssets(value){assets=value;}}};
  const fetch=async (requested,options)=>{
    calls.push({requested,cache:options.cache});
    const valid=calls.length>badResponses;
    return {ok:true,headers:{get:()=> 'model/gltf-binary'},blob:async()=>({arrayBuffer:async()=>({valid})})};
  };
  const console={warn(){}}, AbortSignal={timeout(){return {};}};
  new Function('window','document','fetch','setTimeout','clearTimeout','console','AbortSignal',webSource)(
    window,document,fetch,()=>1,()=>{},console,AbortSignal);
  script?.onload();
  await assets.ready;
  const signal={aborted:false,reason:Error('aborted')};
  class GLTFLoader {
    async parseAsync(bytes) {
      parses.push(bytes.valid);
      if (abortOnParse) signal.aborted=true;
      if (!bytes.valid) throw Error('invalid GLB');
      return {scene:{valid:true}};
    }
  }
  // Run the real loader module body with only its import boundaries substituted.
  const body=modelSource.replace(/^import .*;\s*$/gm,'').replace(/^export /gm,'');
  const load=new Function('readAssetFile','GLTFLoader',body+'\nreturn loadVoyageGLTF;')(
    (...args)=>assets.readFile(...args),GLTFLoader);
  const results=await Promise.allSettled(Array.from({length:concurrent?2:1},()=>load(id,signal)));
  return {calls,parses,results:results.map(result=>result.status==='fulfilled'?'ok':result.reason.message)};
}

test('bad retained GLB is replaced once and concurrent decoders share the fresh download', async () => {
  const fs=require('node:fs'), path=require('node:path');
  const web=fs.readFileSync(path.join(__dirname,'../src/startup/web-entry.js'),'utf8');
  const model=fs.readFileSync(path.join(__dirname,'../src/render/scene/asset-gltf.js'),'utf8');
  const result=await checkModelRetry(web,model,{concurrent:true});
  assert.deepEqual(result.calls.map(call=>call.cache),['default','reload']);
  assert.deepEqual(result.results,['ok','ok']);
  assert.equal(result.parses.filter(Boolean).length,2);
  assert.equal(result.parses.length,4);
});

test('model retry is bounded; healthy, aborted and immutable offline loads do not redownload', async () => {
  const fs=require('node:fs'), path=require('node:path');
  const web=fs.readFileSync(path.join(__dirname,'../src/startup/web-entry.js'),'utf8');
  const model=fs.readFileSync(path.join(__dirname,'../src/render/scene/asset-gltf.js'),'utf8');
  for (const [options,count,outcome] of [[{badResponses:2},2,'invalid GLB'],
    [{badResponses:0},1,'ok'],[{abortOnParse:true},1,'aborted'],[{offline:true},1,'invalid GLB']]) {
    const result=await checkModelRetry(web,model,options);
    assert.equal(result.calls.length,count);
    assert.deepEqual(result.results,[outcome]);
  }
});
