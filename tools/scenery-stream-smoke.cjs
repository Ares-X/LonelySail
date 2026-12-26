// Exercise streamed coastal scenery through the renderer and verify GPU eviction.
'use strict';
const {waitForVoyageFrame}=require('./game-ready.cjs');
const {qaGamePath} = require('./qa-build.cjs');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {launchBrowser} = require('./browser.cjs');
const {webgpuArgs} = require('./webgpu/run.cjs');
const {installBufferRecording} = require('./qa-readback.cjs');

// Streaming two neighbouring coastlines must not duplicate their index store. The meshes live only inside `stream`, so
// that releasing them leaves nothing but the WeakRefs.
async function sharedCoastIndices(){
  window.gpuFaults=[]; sailQA.device.onuncapturederror=event=>window.gpuFaults.push(event.error.message.slice(0,400));
  const x=sailQA.Weather.absX(),z=sailQA.Weather.absZ(),seg=31,rings=[5,3,2];
  const stream=async()=>{
    const request=(id,offset)=>sailQA.requestScenery(id,x+offset,z,100,sailQA.islandMeshRows(seg,rings),true).mesh;
    const first=request('test-west-grid',0),second=request('test-east-grid',400);
    const stored=bufferUploads.get(second.index),data=new Uint16Array(stored.buffer,stored.byteOffset,second.count);
    let ordered=true;
    for(let i=0;i<data.length;i+=6){
      const cell=i/6,row=Math.floor(cell/seg),j=cell%seg,a=row*seg+j,b=row*seg+(j+1)%seg;
      const expected=[a,a+seg,b,b,a+seg,b+seg];
      if(!expected.every((v,k)=>data[i+k]===v))ordered=false;
    }
    return {ordered,shared:first.index===second.index && first.indexFormat==='uint16',refs:[new WeakRef(first),new WeakRef(second)]};
  };
  const {ordered,shared,refs}=await stream();
  sailQA.releaseDistantScenery(x+400,z);
  const survived=sailQA.nearbyScenery.has('test-east-grid') && !sailQA.nearbyScenery.has('test-west-grid') && await collected([refs[0]]) && !!refs[1].deref();
  sailQA.releaseDistantScenery(x+800,z);
  return {ordered,shared,survived,released:await collected(refs) && !sailQA.nearbyScenery.has('test-east-grid'),
    faults:await sailQA.device.queue.onSubmittedWorkDone().then(()=>window.gpuFaults)};
}

async function probe(kind){
  const site=kind==='bank' ? sailQA.Islands.worldLand.find(i=>i.landGroup==='west-fells') :
    kind==='island' ? sailQA.Islands.gen(-87,18) : kind==='needles' ? sailQA.Islands.landmarks.find(i=>i.kind==='needles') :
    sailQA.Islands.worldLand.find(i=>i.glacier);
  const rim=site.R*sailQA.islShapeJ(site,0);
  sailQA.Waves.originX=site.x+rim+230;sailQA.Waves.originZ=site.z;
  sailQA.Boat.x=0;sailQA.Boat.z=0;sailQA.Boat.heading=-Math.PI/2;
  sailQA.Islands.timer=0;sailQA.Islands.update(0);
  sailQA.Cam.mode=0;sailQA.Cam.yawOff=0;sailQA.Cam.first=true;sailQA.Cam.update(0);

  const selected=()=>{
    if(kind==='island')return [sailQA.nearbyScenery.get(site.s)].filter(Boolean);
    return [...sailQA.nearbyScenery].filter(([k])=>typeof k==='string' && k.startsWith(site.id+'/')).map(([,entry])=>entry);
  };
  // Start from cold geometry, including on returning to the glacier.
  sailQA.releaseDistantScenery(sailQA.Weather.absX(),sailQA.Weather.absZ()+100000);
  sailQA.render();
  const stream=async()=>{
    const requests=selected();
    const deferred=requests.length>0 && requests.every(entry=>!entry.mesh && sailQA.pendingScenery.has(entry));
    const until=performance.now()+45000;
    while(requests.some(entry=>!entry.mesh)){
      if(performance.now()>until)throw Error('Scenery did not complete: '+kind);
      await new Promise(done=>setTimeout(done,16));
    }
    sailQA.render();
    const drawnVertices=requests.reduce((n,e)=>n+e.mesh.count,0);
    const entry=requests.find(e=>e.mesh.count);
    // Moving within the retention band must keep the prepared mesh.
    if(entry)sailQA.releaseDistantScenery(entry.x+entry.keepRange-20,entry.z);
    return {deferred,drawnVertices,retained:Boolean(entry) && selected().includes(entry),refs:requests.map(e=>new WeakRef(e.mesh))};
  };
  const {deferred,drawnVertices,retained,refs}=await stream();
  sailQA.releaseDistantScenery(sailQA.Weather.absX(),sailQA.Weather.absZ()+100000);
  const removed=!selected().length && !sailQA.pendingScenery.size && await collected(refs);
  // Evict again before a single idle turn. No detached generator may upload later.
  sailQA.render();
  sailQA.releaseDistantScenery(sailQA.Weather.absX(),sailQA.Weather.absZ()+100000);
  await new Promise(r=>setTimeout(r,32));
  return {kind,deferred,drawnVertices,retained,removed,cancelled:!sailQA.nearbyScenery.size && !sailQA.pendingScenery.size,
    faults:await sailQA.device.queue.onSubmittedWorkDone().then(()=>window.gpuFaults)};
}

// Ashore the eye can be hundreds of metres from the ship. The grass around it must outlast the sweep of far scenery.
async function grassFarFromShip(){
  const {Boat,Cam,Islands,Waves,islHeightJ,islShapeJ,nearbyScenery,render}=sailQA, site=Islands.gen(-87,18);
  const shore=site.R*islShapeJ(site,0);
  Waves.originX=site.x+shore+230;Waves.originZ=site.z;Boat.x=Boat.z=0;Islands.timer=0;Islands.update(0);
  const u=shore-70, y=islHeightJ(site,u,0)+1.7, eye=[u-shore-230,y,0];
  Object.assign(Cam,{mode:3,dbgPos:eye,dbgTgt:[eye[0]-20,y-3,0],dbgFov:60});
  const grass=()=>[...nearbyScenery].filter(([key])=>String(key).startsWith(site.id+'/turf/'));
  const frame=()=>{Cam.update(0);render();};
  for(const until=performance.now()+45000;;){
    frame();
    if(grass().length && grass().every(([,entry])=>entry.mesh))break;
    if(performance.now()>until)throw Error('The grass did not complete');
    await new Promise(done=>setTimeout(done,16));
  }
  const before=grass();
  Islands.timer=0;Islands.update(0);frame();
  return {cells:before.length,kept:before.filter(([key,entry])=>nearbyScenery.get(key)===entry).length,away:Math.hypot(eye[0],eye[2])};
}

// A direct view of the reef must draw its full survey in the very first frame.
function firstNeedleFrame(){
  const reef=sailQA.Islands.landmarks.find(i=>i.kind==='needles');
  const ids=[reef.id+'/survey/0',reef.id+'/survey/1'];
  const cold=ids.every(key=>!sailQA.nearbyScenery.has(key));
  const picked=[];
  const choose=sailQA.needleSurveyMesh;
  sailQA.needleSurveyMesh=(island,lod,pixels)=>{
    const mesh=choose(island,lod,pixels);
    picked.push([lod,mesh.count]);
    return mesh;
  };
  try { sailQA.render(); } finally { sailQA.needleSurveyMesh=choose; }
  return {cold,picked};
}

// WebGPU buffers have no explicit delete: a mesh's buffers go with its last reference, so "released" means the mesh
// object is unreachable and collected (the browser runs with --expose-gc). WeakRefs are made in an earlier task than the
// collection, as a WeakRef target stays alive for the rest of the job that made or read it.
async function collected(refs) {
  for (let attempt = 0; attempt < 20; attempt++) {
    await new Promise(done => setTimeout(done, 0));
    window.gc();
    if (refs.every(ref => !ref.deref())) return true;
  }
  return false;
}

(async()=>{
  const file=process.argv[2]||qaGamePath();
  const browser=await launchBrowser({args:[...webgpuArgs(),'--js-flags=--expose-gc']});
  try{
    const page=await browser.newPage({viewport:{width:720,height:420}});
    await page.addInitScript(`window.collected=${collected};`);
    await installBufferRecording(page);
    await page.goto(pathToFileURL(path.resolve(file))+'?test&scene=01');
    // The first frame builds nearby woods immediately. Probe streaming after departure.
    await waitForVoyageFrame(page);
    assert.deepEqual(await page.evaluate(sharedCoastIndices),{ordered:true,shared:true,survived:true,released:true,faults:[]});
    for(const kind of ['island','bank','ice','needles']){
      const result=await page.evaluate(probe,kind);
      console.log(result);
      assert.ok(result.deferred && result.retained && result.removed && result.cancelled);
      assert.ok(result.drawnVertices>0);
      assert.deepEqual(result.faults,[]);
    }
    const grass=await page.evaluate(grassFarFromShip);
    console.log(grass);
    assert.ok(grass.cells>0 && grass.kept===grass.cells && grass.away>250);
    await page.setViewportSize({width:1200,height:800});
    await page.goto(pathToFileURL(path.resolve(file))+'?test&scene=07');
    await page.waitForFunction(()=>!!window.sailQA?.rendererReady);
    const first=await page.evaluate(firstNeedleFrame);
    assert.ok(first.cold && first.picked.some(([lod])=>lod===0),JSON.stringify(first));
    for(const [lod,count] of first.picked) assert.equal(count,[245784,52920,11160][lod]);
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
