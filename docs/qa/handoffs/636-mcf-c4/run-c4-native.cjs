'use strict';
// Private. Run only after independent explicit device/lock coordination. No retries. See README.
const fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const names=['canvas','scene','mirror'], seed=9848, width=1280,height=720;
const label='qa opaque mcf', mirrorSplit='qa opaque mcf mirror';
function pipelineFor(arm,pass){return pass==='sceneReflection' && arm==='Split' ? mirrorSplit : label;}

const geometrySHA='41034c6c1c1a4d38b0ea2ceb030ad41717e442c4682e6397b9268c86228e0b2f';

function armFaults() {
  window.__mcfFaults=[];
  sailQA.device.addEventListener('uncapturederror',e=>window.__mcfFaults.push(e.error.message));
  sailQA.device.lost.then(e=>window.__mcfFaults.push('Device lost: '+e.reason+' '+e.message));
}

async function settleHome() {
  const q=sailQA, deadline=performance.now()+14000;
  const pending=()=>q.pendingCoastalTiles.size+q.pendingScenery.size+q.pendingGroves.size+q.ShorePropagation.jobs.length+
    [...q.nearbyScenery.values()].filter(x=>x.view && x.view.level!==x.view.goal).length;
  let fixed=false;
  while(performance.now()<deadline) {
    q.render();
    if(q.runtimeHalted||window.__mcfFaults.length) throw Error('Rendering stopped during home settle: '+window.__mcfFaults.join(';'));
    if(!pending() && q.coastMaterials.ready && q.harbourRenderer.cargo.assetState==='ready') {
      if(fixed) return {pending:pending(),state:q.harbourRenderer.cargo.assetState};
      for(let i=0;i<36;i++) {
        q.step(1/30); q.render();
        await q.device.queue.onSubmittedWorkDone();
        if(q.runtimeHalted||window.__mcfFaults.length) throw Error('Rendering stopped during fixed clock advance');
      }
      fixed=true;
    }
    await new Promise(resolve=>setTimeout(resolve,35));
  }
  throw Error('Bounded coast/cargo settle did not finish: '+JSON.stringify({pending:pending(), cargo:q.harbourRenderer.cargo.assetState,boot:document.documentElement.dataset.boot}));
}

function homeState() {
  const q=sailQA;
  return {port:q.harbourAt()?.id,within:Math.hypot(q.Cam.tgt[0]-q.Cam.pos[0],q.Cam.tgt[2]-q.Cam.pos[2]),
    eye:[...q.Cam.pos],vp:[...q.Cam.vp],origin:[q.Waves.originX,q.Waves.originZ],time:[q.S.t,q.S.simT,q.Weather.hour,q.Sky.lightSample.hour],
    clockHeld:q.Weather.paused&&q.Weather.hourTgt===null,weather:q.OVR[q.Weather.ovr]?.name, tier:q.RT.quality, samples:q.RT.ms?4:1,
    seed:+q.QS.get('seed'),size:[q.canvas.width,q.canvas.height,q.RT.w,q.RT.h],mount:q.harbourRenderer.cargo.models?.children.length,
    backend:q.rendererInfo.actual,adapter:{vendor:q.device.adapterInfo.vendor,architecture:q.device.adapterInfo.architecture,isFallbackAdapter:q.device.adapterInfo.isFallbackAdapter},
    underway:q.underway,halted:q.runtimeHalted,running:q.running};
}

async function frame({mask,skip,programName,mirrorProgramName,phase}) {
  const q=sailQA,device=q.device;
  const holding=()=>[q.S.t,q.S.simT,q.Weather.hour,q.Sky.lightSample.hour];
  const trace=phase ? {phase, ordinal:++window.__mcfCaptureOrdinal, frames:0, rgbaReads:{canvas:0,scene:0,mirror:0},
    completedMaps:0, submittedCopyCommands:0, completedQueueFences:0, before:holding(), after:null} : null;
  window.__mcfMount?.setMask(mask);
  const wants=(program,pass)=>(skip==='stock' && /^cargo m/.test(program)) ||
    (skip==='main' && pass==='scene' && program===programName) ||
    (skip==='mirror' && pass==='sceneReflection' && program===mirrorProgramName);
  const rendered={}, suppressed={}, passNames=new WeakMap(), programs=new WeakMap();
  const c=GPUCommandEncoder.prototype,p=GPURenderPassEncoder.prototype;
  const begin=c.beginRenderPass,pipeline=p.setPipeline, draw=p.draw,indexed=p.drawIndexed;
  c.beginRenderPass=function(desc){const pass=begin.apply(this,arguments);passNames.set(pass,desc.label);return pass;};
  p.setPipeline=function(which){programs.set(this,which.label);return pipeline.apply(this,arguments);};
  function watch(drawCall) {return function(count,instances=1){
    const pass=passNames.get(this),program=programs.get(this), key=program+'@'+pass;
    if(count>0&&instances>0&&wants(program,pass)) {suppressed[key]=(suppressed[key]??0)+1;return;}
    if(count>0&&instances>0) rendered[key]=(rendered[key]??0)+1;
    return drawCall.apply(this,arguments);
  };}
  p.draw=watch(draw); p.drawIndexed=watch(indexed);
  try {
    if(!q.render()) throw Error('Actual voyage frame not drawn');
    if(trace)trace.frames++;
    window.__grabs={canvas:{width:q.canvas.width,height:q.canvas.height,format:'rgba8unorm',data:window.__canvasPixels()}};
    if(trace)trace.rgbaReads.canvas++;
  } finally { c.beginRenderPass=begin;p.setPipeline=pipeline;p.draw=draw;p.drawIndexed=indexed; }
  for(const [name,t] of Object.entries({scene:q.RT.sceneTex,mirror:q.MirrorView.tex})){
    if(t?.format!=='rgba16float') throw Error('Expected actual RGBA16F '+name+' target; got '+t?.format);
    const row=t.width*8,stride=Math.ceil(row/256)*256;
    const buffer=device.createBuffer({size:stride*t.height,usage:GPUBufferUsage.MAP_READ|GPUBufferUsage.COPY_DST});
    try {
      const enc=device.createCommandEncoder();
      enc.copyTextureToBuffer({texture:t.texture},{buffer,bytesPerRow:stride},[t.width,t.height]);
      device.queue.submit([enc.finish()]);
      if(trace)trace.submittedCopyCommands++;
      await buffer.mapAsync(GPUMapMode.READ);
      if(trace)trace.completedMaps++;
      const raw=new Uint8Array(buffer.getMappedRange()), packed=new Uint8Array(row*t.height);
      for(let y=0;y<t.height;y++) packed.set(raw.subarray(y*stride,y*stride+row),y*row);
      // Deliberately raw bytes: avoids discarding half-float sign/alpha or converting RGBA to PNG before comparisons.
      window.__grabs[name]={width:t.width,height:t.height,format:'rgba16float-raw',data:packed};
      if(trace)trace.rgbaReads[name]++;
    } finally { buffer.destroy(); }
  }
  await device.queue.onSubmittedWorkDone();
  if(trace){trace.completedQueueFences++;trace.after=holding();}
  if(q.runtimeHalted||window.__mcfFaults.length) throw Error('Graphics fault: '+window.__mcfFaults.join(';').slice(0,1600));
  return {rendered,suppressed,trace};
}

function difference(a,b,box) {
  assert.deepEqual([a.width,a.height,a.format],[b.width,b.height,b.format]);
  const stride=a.format==='rgba16float-raw'?8:4;
  assert.equal(a.data.length,a.width*a.height*stride);
  assert.equal(b.data.length,a.data.length);
  const aa=Buffer.from(a.data.buffer,a.data.byteOffset,a.data.byteLength),bb=Buffer.from(b.data.buffer,b.data.byteOffset,b.data.byteLength);
  const bounds=[a.width,a.height,-1,-1]; let changed=0,outside=0;
  // Offscreen WGSL negates clip Y; the stored intermediate therefore uses +y→down here.
  const px=ndc=>(ndc+1)*a.width/2,py=ndc=>(ndc+1)*a.height/2;
  const roi=box&&[px(box.x[0])-2,py(box.y[0])-2,px(box.x[1])+2,py(box.y[1])+2];
  for(let k=0;k<a.data.length;k+=stride){
    let same=true;
    for(let c=0;c<stride&&same;c++) same=aa[k+c]===bb[k+c];
    if(same)continue;
    const x=k/stride%a.width,y=Math.floor(k/stride/a.width);
    changed++; bounds[0]=Math.min(bounds[0],x); bounds[1]=Math.min(bounds[1],y);bounds[2]=Math.max(bounds[2],x); bounds[3]=Math.max(bounds[3],y);
    if(roi&&(x<roi[0]||y<roi[1]||x>roi[2]||y>roi[3]))outside++;
  }
  return {changed,pixels:a.width*a.height,exact:aa.equals(bb),bounds,roi,outside,hashes:[sha(aa),sha(bb)]};
}

function inspectHalf(a,b) {
 const strict=difference(a,b);assert.equal(a.format,"rgba16float-raw");
 const view=t=>new DataView(t.data.buffer,t.data.byteOffset,t.data.byteLength),A=view(a),B=view(b);
 const half=h=>{const e=h>>10&31,m=h&1023,s=h&32768?-1:1;return e===31?s*(m?NaN:Infinity):s*(e?(1024+m)*2**(e-25):m*2**(-24))};
 const changed=[0,0,0,0], signedZero=[0,0,0,0], nonfinite=[0,0,0,0], maxAbs=[0,0,0,0], pixels=[];
 for(let i=0;i<A.byteLength;i+=8){
  let mask=0;
  for(let k=0;k<4;k++){
    const x=A.getUint16(i+2*k,true),y=B.getUint16(i+2*k,true);
    if(x===y)continue;
    changed[k]++;mask|=1<<k;
    const u=half(x),v=half(y);
    if(!Number.isFinite(u)||!Number.isFinite(v))nonfinite[k]++;
    else if(u===0&&v===0)signedZero[k]++;
    else maxAbs[k]=Math.max(maxAbs[k],Math.abs(v-u));
  }
  if(mask)pixels.push([i/8%a.width,Math.floor(i/8/a.width),mask,A.getBigUint64(i,true).toString(16).padStart(16,"0"),B.getBigUint64(i,true).toString(16).padStart(16,"0")]);
 }
 assert.equal(pixels.length,strict.changed);
 return {strict,changed,signedZero,nonfinite,maxAbs,pixels}
}

function smokeMetrics() {
  const sample=(width,height,format)=>({width,height,format,data:new Uint8Array(width*height*(format==='rgba16float-raw'?8:4))});
  const a=sample(8,8,'rgba16float-raw'),b=sample(8,8,'rgba16float-raw');
  assert.ok(difference(a,b).exact);
  b.data[(4*8+3)*8+7]=128; // single alpha bit must be measured
  assert.equal(difference(a,b,{x:[-.4,0],y:[0,.2]}).outside,0);
  assert.deepEqual(difference(a,b).bounds,[3,4,3,4]);
  assert.equal(difference(a,b,{x:[.9,1],y:[-.9,-.8]}).outside,1);
  assert.throws(()=>difference(a,sample(9,8,'rgba16float-raw')));
  assert.throws(()=>difference(a,{...b,data:new Uint8Array(1)}));
}

function sortOriginalIndices(buckets, raw) {
  const keys=['below','straddling','above'];
  const sorted=new raw.constructor(raw.length), ranges={};let start=0;
  for(const k of keys){sorted.set(buckets[k],start);ranges[k]=[start,buckets[k].length];start+=buckets[k].length;}
  if(start!==raw.length)throw Error('Split omitted original indices');
  return {sorted,ranges};
}
async function installOriginalProbe(data,subset) {
  const probe=await sailQA.inspectMcf(data);
  if(!probe.parts.every(r=>r.selection==='qaMcf') || probe.parts.length!==3) throw Error('Expected original material-bearing ship parts');
  let split;
  if(subset){
    // Reorder ONLY a second diagnostic copy's triangle indices, keeping every vertex and the source material. The primary full
    // probe stays byte-for-byte and is closed before this copy mounts. The 3 draws then use real drawRange offsets in one GPU index buffer.
    probe.scene.updateMatrixWorld(true);
    const part=probe.parts.find(p=>p.object.material.name==='Paint_Hull_Tarred_Weathered_Wood');
    if(!part) throw Error('Missing original hull surface');
    probe.parts.splice(0,probe.parts.length,part);
    const geometry=part.object.geometry, g=geometry.getAttribute('position'), raw=geometry.index?.array, model=part.object.matrixWorld.elements, checked=[];
    if(!raw || raw.length!==776*3 || g.count!==824)throw Error('Unexpected source mesh');
    const evaluateY=(e,k)=>e[1]*g.getX(k)+e[5]*g.getY(k)+e[9]*g.getZ(k)+e[13];
    const before=Array.from({length:g.count},(_,i)=>1.42+3.6*evaluateY(model,i));
    const buckets={below:[],straddling:[],above:[]};
    for(let i=0;i<raw.length;i+=3) {
      const t=[raw[i],raw[i+1],raw[i+2]], n=t.filter(k=>before[k]<0).length;
      buckets[n===3?'below':n===0?'above':'straddling'].push(...t);
    }
    const {sorted,ranges}=window.__sortMcfIndices(buckets,raw);
    raw.set(sorted);geometry.index.needsUpdate=true;
    split={object:part.object,geometry, ranges,before,evaluateY};
  }
  const mount=await sailQA.mountMcf(probe);
  try {
    const bounds=mount.frustum();
    for(const f of Object.values(bounds))if(f.boxes.some(b=>!b.inside))throw Error('One or more original parts did not enter actual camera');
    if(split){
      const {object,before,evaluateY,ranges}=split, actual=Array.from({length:before.length},(_,i)=>evaluateY(object.matrixWorld.elements,i));
      for(let i=0;i<actual.length;i++) if(Math.abs(actual[i]-before[i])>1e-5||(actual[i]<0)!==(before[i]<0))
        throw Error('Cannot prove partition in actual mounted world Y');
      const count=Object.fromEntries(Object.entries(ranges).map(([role,[,n]])=>[role,n/3]));
      if(count.below!==113||count.straddling!==79||count.above!==584)throw Error('Original world plane census changed');
      window.__mcfSplit=split;
    }
    window.__mcfMount=mount;
    return {bounds,triangles:split?Object.fromEntries(Object.entries(split.ranges).map(([k,v])=>[k,v[1]/3])):null};
  } catch(error) {mount.close();throw error;}
}
function choose(group) {
  const s=window.__mcfSplit, range=s?.ranges[group];
  if(!range) throw Error('No exact original triangle range: '+group);
  s.geometry.setDrawRange(range[0],range[1]);
}
function remove() {
  window.__mcfMount?.close();window.__mcfMount=null;window.__mcfSplit=null;
}
async function anchorMatchedCapture() {
  const q=sailQA;
  const pending=q.pendingCoastalTiles.size+q.pendingScenery.size+q.pendingGroves.size+q.ShorePropagation.jobs.length+
    [...q.nearbyScenery.values()].filter(x=>x.view&&x.view.level!==x.view.goal).length;
  if(!q.rendererReady || q.runtimeHalted || q.running || !q.underway || pending ||
    !q.coastMaterials.ready || q.harbourRenderer.cargo.assetState!=='ready' ||
    document.documentElement.dataset.boot!=='ready' || !window.__mcfMount)
    throw Error('Existing real game readiness or original full probe not confirmed');
  await q.device.queue.onSubmittedWorkDone();
  if(q.runtimeHalted||window.__mcfFaults.length)throw Error('Committed prep work did not reach the ready fence');
  window.__mcfCaptureOrdinal=0;
  return {pending, readiness:'true game and full-load complete', preparationQueueFences:1,
    clock:[q.S.t,q.S.simT,q.Weather.hour,q.Sky.lightSample.hour]};
}
const matchedPlan=[
  {phase:'on-1',ordinal:1,mask:'all',skip:null},
  {phase:'on-2',ordinal:2,mask:'all',skip:null},
  {phase:'main-only',ordinal:3,mask:'all',skip:'mirror'}
];
function assertMatchedStep(trace, spec, clock) {
  assert.deepEqual(trace,{phase:spec.phase,ordinal:spec.ordinal,frames:1,rgbaReads:{canvas:1,scene:1,mirror:1},
    completedMaps:2,submittedCopyCommands:2,completedQueueFences:1, before:clock,after:clock},
    'Held draw/read/wait/clock mismatch at '+spec.phase);
}
function matchedCpuControls(){
  assert.equal(pipelineFor('R1','scene'),label);
  assert.equal(pipelineFor('R1','sceneReflection'),label);
  assert.equal(pipelineFor('Split','scene'),label);
  assert.equal(pipelineFor('Split','sceneReflection'),mirrorSplit);
  const c=[1.700000000000002,1.700000000000002,15,15];
  const entries=matchedPlan.map(s=>({phase:s.phase,ordinal:s.ordinal,frames:1,rgbaReads:{canvas:1,scene:1,mirror:1},
    completedMaps:2,submittedCopyCommands:2,completedQueueFences:1,before:c,after:c}));
  entries.forEach((t,i)=>assertMatchedStep(t,matchedPlan[i],c));
  const row=entries[2], spec=matchedPlan[2];
  assert.throws(()=>assertMatchedStep({...row,ordinal:4},spec,c));
  assert.throws(()=>assertMatchedStep({...row,completedQueueFences:0},spec,c));
  assert.throws(()=>assertMatchedStep({...row,completedMaps:1},spec,c));
  assert.throws(()=>assertMatchedStep({...row,after:[1.73,1.73,15,15]},spec,c));
}
function r2CpuControls() {
  smokeMetrics();
  const raw=new Uint16Array([3,2,1,6,5,4,9,8,7]);
  const r=sortOriginalIndices({below:[9,8,7],straddling:[3,2,1],above:[6,5,4]},raw);
  assert.deepEqual([...r.sorted],[9,8,7,3,2,1,6,5,4]);
  assert.deepEqual(r.ranges,{below:[0,3],straddling:[3,3],above:[6,3]});
  assert.deepEqual([...raw],[3,2,1,6,5,4,9,8,7]);
  assert.throws(()=>sortOriginalIndices({below:[1],straddling:[2],above:[]},raw),/omitted/);
}
function installFirstFrameCensus(){
  const records={modules:{},syncPipelines:{},asyncPipelines:{},targetDraws:{}};
  const d=GPUDevice.prototype, enc=GPUCommandEncoder.prototype, pass=GPURenderPassEncoder.prototype;
  const optional=name=>/^qa opaque mcf(?: mirror)?(?:\.|$)/.test(name);
  const legacy=name=>/^prop colour(?: uv)?(?:\.|$)/.test(name);
  const relevant=name=>optional(name)||legacy(name);
  const originals={module:d.createShaderModule,pipeline:d.createRenderPipeline,async:d.createRenderPipelineAsync,
    begin:enc.beginRenderPass,set:pass.setPipeline,draw:pass.draw,indexed:pass.drawIndexed};
  const count=(table,key)=>{table[key]=(table[key]??0)+1;};
  function wrap(method,table) {return function(desc,...rest){
    const name=String(desc?.label??'');
    const value=method.call(this,desc,...rest);
    if(relevant(name))count(table,name);
    return value;
  };}
  d.createShaderModule=wrap(originals.module,records.modules);
  d.createRenderPipeline=wrap(originals.pipeline,records.syncPipelines);
  d.createRenderPipelineAsync=wrap(originals.async,records.asyncPipelines);
  const labels=new WeakMap(), programs=new WeakMap();
  enc.beginRenderPass=function(desc,...rest){const x=originals.begin.call(this,desc,...rest);labels.set(x,desc.label);return x;};
  pass.setPipeline=function(p,...rest){const value=originals.set.call(this,p,...rest);programs.set(this,p.label);return value;};
  function wrapDraw(method){return function(countIn,instances=1){
    const value=method.apply(this,arguments),name=programs.get(this), ins=labels.get(this);
    if(countIn>0&&instances>0 && (relevant(name)||name==='comp')) count(records.targetDraws,name+'@'+ins);
    return value;
  };}
  pass.draw=wrapDraw(originals.draw);pass.drawIndexed=wrapDraw(originals.indexed);
  const observed=new MutationObserver(()=>{
    if(document.documentElement?.hasAttribute('data-scene-presented')){
      window.__mcfNormalFirstFrame={...records,manual:new URLSearchParams(location.search).has('test'),boot:document.documentElement.dataset.boot};
      observed.disconnect();
      d.createShaderModule=originals.module; d.createRenderPipeline=originals.pipeline; d.createRenderPipelineAsync=originals.async;
      enc.beginRenderPass=originals.begin;pass.setPipeline=originals.set;pass.draw=originals.draw;pass.drawIndexed=originals.indexed;
    }
  });
  observed.observe(document,{childList:true,subtree:true,attributes:true,attributeFilter:['data-scene-presented']});
}
async function actualAutomaticFirstFrame(browser,file,helpers) {
  const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,offline:true});
  const page=await context.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  try {
    await page.addInitScript(helpers.seedGame,seed);
    await page.addInitScript(installFirstFrameCensus);
    await page.goto(helpers.gameURL({file},'harbour',false),{timeout:8000,waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.__mcfNormalFirstFrame||document.documentElement.dataset.boot==='error',null,{timeout:27000});
    const state=await page.evaluate(()=>({first:window.__mcfNormalFirstFrame??null,actual:window.sailQA?.rendererInfo?.actual??null,boot:document.documentElement.dataset.boot}));
    assert.ok(state.first,'Real automatic first frame not observed: '+state.boot);
    assert.equal(state.actual,'webgpu');
    assert.equal(state.first.manual,false);
    assert.ok(state.first.targetDraws['comp@composite']>0,'Actual canvas composite not drawn');
    assert.deepEqual(errors,[]);
    const counts=Object.fromEntries(['modules','syncPipelines','asyncPipelines','targetDraws'].map(k=>[k,
      Object.entries(state.first[k]).filter(([label])=>label.startsWith('qa opaque mcf')).reduce((v,[,n])=>v+n,0)]));
    const legacy=['prop colour','prop colour uv'].map(name=>({name,
      modules:(state.first.modules[name+'.vert']??0)+(state.first.modules[name+'.frag']??0),
      pipelines:(state.first.syncPipelines[name]??0)+(state.first.asyncPipelines[name]??0)}));
    return {...state,counts,legacy};
  } finally { await context.close(); }
}
async function main(){
  const freeze=['r1-dir','split-dir','output'].map((arg,i)=>path.resolve(process.argv[i+2]));
  const [r1,r2,out]=freeze; // r2 contains locally generated C4, not old C3
  const seal1=JSON.parse(fs.readFileSync(path.join(r1,'seal.json'),'utf8'));
  const seal2=JSON.parse(fs.readFileSync(path.join(r2,'seal.json'),'utf8'));
  function signed(arm,file,digest){
    assert.match(file,/^[\w.\/-]+$/);assert.ok(!file.startsWith('/')&&!file.split('/').includes('..'));
    const full=path.join(arm,file);assert.ok(fs.lstatSync(full).isFile());
    assert.equal(sha(fs.readFileSync(full)),digest,'SHA-256 '+file);
    return full;
  }
  for(const [dir,seal] of [[r1,seal1],[r2,seal2]])for(const [file,digest] of Object.entries(seal.files))signed(dir,file,digest);
  assert.equal(seal1.base,seal2.base);assert.equal(seal1.packageLock,seal2.packageLock);
  assert.deepEqual(seal1.qaTrees,seal2.previousQaTrees);
  assert.equal(seal1.files['A.html'],'e226e74d4cc7a902ceaa7d7df1d4d4734c59523e26466f1bb35f08a98ec0fcd2');
  assert.equal(seal1.files['B.html'],'44eea1375a225be185788aa9eca1ef00dc7124f437b8014609a9ab7b7b447fdc');
  assert.equal(seal1.files['starter.glb'],geometrySHA);
  const host=process.env.MCF_STOCK_SOURCE;
  assert.ok(host && path.isAbsolute(host));
  signed(host,'package-lock.json',seal1.packageLock);
  for(const [file,digest] of Object.entries(seal1.stockTools))signed(host,file,digest);
  assert.equal(require(path.join(host,'node_modules/playwright-core/package.json')).version,'1.65.2');
  r2CpuControls();
  assert.deepEqual(seal2.c4, {status:'CPU-compiled, not native', base:'c33475df74a1b98bc827370445f5fae5461c9a5a', unmodifiedES300:97, totalES300:98, candidateFragment:'6bc1394198e672952ab9ad9b11b94f95927a6c43605d901fcd71bf6361940e76'});
  assert.match(seal2.files['C4.html'],/^[a-f0-9]{64}$/);
  matchedCpuControls();
  if(process.env.MCF_PREFLIGHT_ONLY==='1'){console.log('Exact A/R1/split and same-order CPU positive/negative program-selector checks passed; no browser.');return;}
  assert.equal(process.env.MCF_DEVICE_WINDOW,'approved');
  fs.mkdirSync(out,{recursive:false});
  const {launchBrowser}=require(path.join(host,'tools/browser.cjs'));
  const {gameURL,seedGame,frameHomeLanding}=require(path.join(host,'tools/performance-scenes.cjs'));
  const {fetchGrab,png}=require(path.join(host,'tools/webgpu/compare.cjs'));
  const {webgpuArgs}=require(path.join(host,'tools/webgpu/run.cjs'));
  assert.ok(!fs.existsSync('/tmp/lonelysail-gpu-quiet'),'Existing lock; no reaping/no waiting');
  const lock=require(path.join(host,'tools/gpu-lock.cjs')).tryGpuLock('private mcF reflected-world waterline');
  assert.ok(lock);
  const report={status:'started',meta:seal2,testMode:'c4-mcf-mirror-flag-removal-same-held-readiness-v1',results:[]};
  const stamp=(name,data)=>{report.results.push({name,data});fs.writeFileSync(path.join(out,'receipt.json'),JSON.stringify(report,null,2));console.log(name,JSON.stringify(data).slice(0,380));};
  const data='data:model/gltf-binary;base64,'+fs.readFileSync(path.join(r1,'starter.glb')).toString('base64');
  let browser,failure;
  const signal=()=>{failure=Error('Interrupted');void browser?.close();};
  process.on('SIGINT',signal);process.on('SIGTERM',signal);
  const timer=setTimeout(()=>{failure=Error('Total 135s budget expired');void browser?.close();},135000);
  const allEqual=(a,b)=>Object.fromEntries(names.map(n=>[n,difference(a[n],b[n])]));
  function exact(a,b,name) {
    const r=allEqual(a,b);stamp(name,r);assert.ok(Object.values(r).every(t=>t.exact),name);
  }
  function storeRaw(name,t) {
    assert.match(name,/^[a-z0-9-]+$/i); assert.equal(t.format,'rgba16float-raw');
    assert.equal(t.data.byteLength,t.width*t.height*8);
    const raw=Buffer.from(t.data.buffer,t.data.byteOffset,t.data.byteLength), file=name+'.rgba16f.gz';
    fs.writeFileSync(path.join(out,file),require('node:zlib').gzipSync(raw));
    stamp(name+' raw capture',{file,width:t.width,height:t.height,format:t.format,sha256:sha(raw)});
  }
  function imageFile(name,t){
    const bytes=Buffer.from(t.data.buffer,t.data.byteOffset,t.data.byteLength), rgb=Buffer.alloc(t.width*t.height*3), half=t.format==='rgba16float-raw';
    for(let i=0;i<t.width*t.height;i++)for(let c=0;c<3;c++){
      if(!half){rgb[i*3+c]=bytes[i*4+c];continue;}
      const b=bytes.readUInt16LE(i*8+c*2), e=(b>>10)&31,m=b&1023;
      const v=(b&32768)||e===31?0:e===0?m*2**-24:(1+m/1024)*2**(e-15);
      rgb[i*3+c]=Math.round(255*(v/(1+v))**(1/2.2));
    }
    fs.writeFileSync(path.join(out,name+'.png'),png(t.width,t.height,rgb));
  }
  const contextFor=async(file,arm)=>{
    lock.touch();
    const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,offline:true});
    const page=await context.newPage(), errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    try{
      await page.addInitScript(seedGame,seed);
      await page.addInitScript(()=>{window.__canvasPixels=()=>{
        const c=sailQA.canvas, copy=new OffscreenCanvas(c.width,c.height).getContext('2d',{willReadFrequently:true});
        copy.drawImage(c,0,0);return new Uint8Array(copy.getImageData(0,0,c.width,c.height).data.buffer);
      };});
      await page.addInitScript('window.__sortMcfIndices = '+sortOriginalIndices);
      await page.addInitScript('window.__installMcfOriginal = '+installOriginalProbe);
      await page.goto(gameURL({file},'golden-harbour',true),{timeout:8000,waitUntil:'domcontentloaded'});
      await page.waitForFunction(()=>window.sailQA?.rendererReady||document.documentElement.dataset.boot==='error',null,{timeout:27000});
      await page.evaluate(()=>{
        if(!window.sailQA?.rendererReady)throw Error('Offline boot not ready: '+document.querySelector('#err').textContent);
        if(sailQA.rendererInfo.actual!=='webgpu')throw Error('No WebGPU');
      });
      await page.evaluate(armFaults);
      await page.evaluate(()=>{if(!sailQA.render())throw Error('No initial real frame');});
      await page.locator('html[data-boot="ready"][data-scene-presented]').waitFor({state:'attached',timeout:5500});
      await page.locator('#launch').click({timeout:4500});
      await page.waitForFunction(()=>sailQA.underway&&!sailQA.harbourPassage,null,{timeout:4500});
      await page.evaluate(async()=>{
        const q=sailQA;
        await q.Ledger.change(d=>{d.salvage.landed=3;d.salvage.returned.home=['keepsake','box'];});
        const preset=q.OVR.find(s=>s.name==='微风');if(!preset)throw Error('Missing 微风 preset');
        q.Weather.init(preset);q.Weather.paused=true;q.Weather.hourTgt=null;q.Weather.hour=15;
        q.RenderResolution.automatic=false;q.RT.quality=1;q.RenderResolution.observe(0);
        q.RenderResolution.density=()=>1;q.resize();
      });
      await page.waitForFunction(()=>{sailQA.resize();return !sailQA.RT.confirming && sailQA.RT.profile===sailQA.RenderResolution.profile();},null,{timeout:6500});
      await page.evaluate(frameHomeLanding);
      await page.evaluate(settleHome);
      const state=await page.evaluate(homeState);
      assert.equal(state.port,'home');assert.equal(state.mount,7);assert.equal(state.underway,true);assert.equal(state.halted,false);assert.equal(state.running,false);
      assert.equal(state.clockHeld,true);assert.equal(state.seed,seed);assert.equal(state.weather,'微风');
      assert.equal(state.tier,1);assert.equal(state.time[2],15);assert.equal(state.time[3],15);assert.equal(state.samples,4);
      assert.deepEqual(state.size,[width,height,width,height]);
      assert.equal(state.adapter.isFallbackAdapter,false);
      if(process.platform==='darwin')assert.equal(state.adapter.vendor,'apple');
      const grab=async(mask='none',skip=null,phase=null)=>{
        const calls=await page.evaluate(frame,{mask,skip,programName:label,mirrorProgramName:pipelineFor(arm,'sceneReflection'),phase});
        const pixels=Object.fromEntries(await Promise.all(names.map(async n=>[n,await fetchGrab(page,n)])));
        assert.deepEqual(errors,[]);return {calls,pixels};
      };
      return {context,page,state,grab};
    } catch(e){await context.close();throw e;}
  };
  async function checkArm(file,arm,refState){
    const {context,page,state,grab}=await contextFor(file,arm);
    try{
      stamp(arm+' actual setup',state);
      if(refState)assert.deepEqual(state,refState,'Held player-camera data differs across source arms');
      const base=await grab();
      assert.ok(['scene','sceneReflection'].every(pass=>Object.entries(base.calls.rendered).some(([key,n])=>n>0&&/^cargo m/.test(key)&&key.endsWith('@'+pass))));
      if(arm==='A') {
        const positive=allEqual(base.pixels,(await grab('none','stock')).pixels);stamp('A real stock cargo contrast',positive);
        assert.ok(positive.scene.changed>30&&positive.mirror.changed>20);
        exact(base.pixels,(await grab()).pixels,'A/A old stock 3 targets');
        return {state,off:base.pixels};
      }
      const info=await page.evaluate(d=>window.__installMcfOriginal(d,false),data);
      stamp(arm+' original full probe',info);
      const ready=await page.evaluate(anchorMatchedCapture), receipt=[];
      assert.deepEqual(ready.clock,state.time,'World clock not held at the matched readiness barrier');
      stamp(arm+' matched readiness/fence #0',ready);
      const at=async ordinal=>{
        const spec=matchedPlan[ordinal-1];
        const result=await grab(spec.mask,spec.skip,spec.phase);
        assertMatchedStep(result.calls.trace,spec,ready.clock);
        if(arm==='Split'){
          assert.equal(result.calls.rendered[mirrorSplit+'@scene']??0,0,'The waterline fragment leaked into main');
          assert.equal(result.calls.rendered[label+'@sceneReflection']??0,0,'Unclipped R1 fragment leaked into reflection');
        }
        const mir=pipelineFor(arm,'sceneReflection')+'@sceneReflection';
        const perPass={main:result.calls.rendered[label+'@scene']??0,mirror:result.calls.rendered[mir]??0,
          mirrorSuppressed:result.calls.suppressed[mir]??0};
        assert.deepEqual(perPass,ordinal===3?{main:3,mirror:0,mirrorSuppressed:3}:{main:3,mirror:3,mirrorSuppressed:0});
        const item={trace:result.calls.trace,perPass};
        receipt.push(item);
        stamp(arm+' matched capture #'+ordinal,item);
        return result;
      };
      const full=await at(1);
      storeRaw(arm+'-full-mirror',full.pixels.mirror);
      storeRaw(arm+'-empty-mirror',base.pixels.mirror);
      const repeat=await at(2);
      exact(full.pixels,repeat.pixels,arm+'/'+arm+' full raw 3 targets');
      const mainOnly=await at(3);
      assert.equal(mainOnly.calls.suppressed[pipelineFor(arm,'sceneReflection')+'@sceneReflection'],3,'Only new hull’s colour reflection suppressed');
      assert.equal(mainOnly.calls.rendered[label+'@scene'],3,'Direct opaque model draw is retained');
      imageFile(arm+'-full-canvas',full.pixels.canvas);
      imageFile(arm+'-full-mirror-debug',full.pixels.mirror);
      await page.evaluate(remove);
      exact(base.pixels,(await grab()).pixels,arm+' full probe removed');

      const groups=await page.evaluate(d=>window.__installMcfOriginal(d,true),data);
      stamp(arm+' exact world-Y index groups',groups);
      assert.deepEqual(groups.triangles,{below:113,straddling:79,above:584});
      const target={};
      for(const kind of ['below','straddling','above']){
        await page.evaluate(choose,kind);
        const result=await grab('all');
        assert.equal(result.calls.rendered[pipelineFor(arm,'sceneReflection')+'@sceneReflection'],1,kind+' original mesh was not submitted (including the discarded control)');
        target[kind]=result.pixels.mirror;
        storeRaw(arm+'-'+kind+'-mirror',target[kind]);
      }
      await page.evaluate(remove);
      const mask=Object.fromEntries(Object.entries(target).map(([k,m])=>[k,difference(m,base.pixels.mirror,groups.bounds.mirror)]));
      stamp(arm+' single-surface visible world-plane witness',mask);
      assert.ok(mask.above.changed>20 && mask.above.outside===0);
      if(arm==='R1')assert.ok(mask.below.changed>20&&mask.below.outside===0,'No actual submerged native regression was reproduced');
      else assert.ok(mask.below.exact,'Fully submerged actual geometry still writes to mirror');
      assert.ok(mask.straddling.changed>0&&mask.straddling.outside===0,'Crossing geometry never survives the region');
      return {state,off:base.pixels,full:full.pixels,mainOnly:mainOnly.pixels,groups:target,heldTrace:{ready,receipt}};
    } finally {await context.close();}
  }
  try{
    browser=await launchBrowser({args:webgpuArgs(),timeout:14000});
    const startup=await actualAutomaticFirstFrame(browser,path.join(r2,'C4.html'),{gameURL,seedGame});
    stamp('Split true automatic first frame: modules, pipeline requests, native draws',startup);
    assert.deepEqual(startup.counts,{modules:0,syncPipelines:0,asyncPipelines:0,targetDraws:0},'Optional mcF work appeared at actual first frame');
    assert.ok(startup.legacy.every(x=>x.modules===2 && x.pipelines>0),'Old cF/cD programs not positively observed at startup');
    const a=await checkArm(path.join(r1,'A.html'),'A');
    const b=await checkArm(path.join(r1,'B.html'),'R1',a.state);
    exact(a.off,b.off,'A/R1 no probe 3 targets');
    const c=await checkArm(path.join(r2,'C4.html'),'Split',a.state);
    exact(a.off,c.off,'A/C4 no probe 3 targets and current shared cargo');
    assert.deepEqual(b.heldTrace,c.heldTrace,'Identical R1/C4 held capture/fence steps were not verified');
    stamp('matched held operation trace equal',b.heldTrace);
    exact(b.mainOnly,c.mainOnly,'R1/C4 direct main and unchanged stock mirror, probe mirror off');
    const above=difference(b.groups.above,c.groups.above), straddling=difference(b.groups.straddling,c.groups.straddling), native=difference(b.full.mirror,c.full.mirror);
    stamp('Raw R1/C4 material vs waterline causal differences',{above,straddling,native});
    const groups=Object.fromEntries(['below','straddling','above'].map(k=>[k,inspectHalf(b.groups[k],c.groups[k])]));
    const audit={groups, full:inspectHalf(b.full.mirror,c.full.mirror)};
    fs.writeFileSync(path.join(out,'isolated-raw-differences.json.gz'),require('node:zlib').gzipSync(JSON.stringify(audit)));
    assert.ok(above.exact,'All-nonnegative original reflected mesh raw bytes changed');
    assert.ok(straddling.changed>0&&native.changed>0,'Crossing or full mirror positive contrast missing');
    report.status='HOLD fixed-scene gates passed; mixed-surface non-occluded, grazing and moving cases still require independently validated raw anchors';
    stamp('final',report.status);
    process.exitCode=2;
  } catch(e){report.status='HOLD';stamp('failure',String((failure??e).stack??e));throw failure??e;}
  finally{
    clearTimeout(timer);process.removeListener('SIGINT',signal);process.removeListener('SIGTERM',signal);
    try{await browser?.close();}finally{lock.release();}
  }
}
if(require.main===module) main().catch(e=>{console.error(e);process.exitCode=1;});
module.exports={difference,smokeMetrics,r2CpuControls,matchedCpuControls};
