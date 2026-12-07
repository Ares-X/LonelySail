// Exercise streamed coastal scenery through the renderer and verify GPU eviction.
'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright');

// Streaming two neighbouring coastlines must not duplicate their index store.
function sharedCoastIndices(){
  const x=Weather.absX(),z=Weather.absZ(),seg=31,rings=[5,3,2];
  const request=(id,offset)=>requestScenery(id,x+offset,z,100,islandMeshRows(seg,rings),true).mesh;
  const first=request('test-west-grid',0),second=request('test-east-grid',400);
  gl.bindVertexArray(second.vao);
  const data=new Uint16Array(second.count);
  gl.getBufferSubData(gl.ELEMENT_ARRAY_BUFFER,0,data);
  let ordered=true;
  for(let i=0;i<data.length;i+=6){
    const cell=i/6,row=Math.floor(cell/seg),j=cell%seg,a=row*seg+j,b=row*seg+(j+1)%seg;
    const expected=[a,a+seg,b,b,a+seg,b+seg];
    if(!expected.every((v,k)=>data[i+k]===v))ordered=false;
  }
  gl.bindVertexArray(null);
  const shared=first.ib===second.ib && first.indexType===gl.UNSIGNED_SHORT;
  releaseDistantScenery(x+400,z);
  const survived=gl.isBuffer(second.ib) && gl.isVertexArray(second.vao) && !gl.isVertexArray(first.vao);
  releaseDistantScenery(x+800,z);
  return {ordered,shared,survived,released:!gl.isBuffer(first.ib),error:gl.getError()};
}

async function probe(kind){
  const site=kind==='bank' ? Islands.worldLand.find(i=>i.landGroup==='west-fells') :
    kind==='island' ? Islands.gen(-87,18) : kind==='needles' ? Islands.landmarks.find(i=>i.kind==='needles') :
    Islands.worldLand.find(i=>i.glacier);
  const rim=site.R*islShapeJ(site,0);
  Waves.originX=site.x+rim+230;Waves.originZ=site.z;
  Boat.x=0;Boat.z=0;Boat.heading=-Math.PI/2;
  Islands.timer=0;Islands.update(0);
  Cam.mode=0;Cam.yawOff=0;Cam.first=true;Cam.update(0);

  const selected=()=>{
    if(kind==='island')return [nearbyScenery.get(site.s)].filter(Boolean);
    return [...nearbyScenery].filter(([k])=>typeof k==='string' && k.startsWith(site.id+'/')).map(([,entry])=>entry);
  };
  // Start from cold geometry, including on returning to the glacier.
  releaseDistantScenery(Weather.absX(),Weather.absZ()+100000);
  GAME.render();
  const requests=selected();
  const deferred=requests.length>0 && requests.every(entry=>!entry.mesh && pendingScenery.has(entry));
  const until=performance.now()+45000;
  while(requests.some(entry=>!entry.mesh)){
    if(performance.now()>until)throw Error('Scenery did not complete: '+kind);
    await new Promise(done=>setTimeout(done,16));
  }
  GAME.render();
  const meshes=requests.map(entry=>entry.mesh);
  const drawnVertices=meshes.reduce((n,m)=>n+m.count,0);
  const entry=requests.find(e=>e.mesh.count);
  // Moving within the retention band must keep the prepared mesh.
  if(entry)releaseDistantScenery(entry.x+entry.keepRange-20,entry.z);
  const retained=entry && selected().includes(entry) && gl.isVertexArray(entry.mesh.vao);
  releaseDistantScenery(Weather.absX(),Weather.absZ()+100000);
  const removed=!selected().length && !pendingScenery.size && meshes.every(m=>!gl.isVertexArray(m.vao) &&
    Object.values(m.bufs).every(buffer=>!gl.isBuffer(buffer)) && (!m.ib || gl.isBuffer(m.ib)===Boolean(m.topology?.users)));
  // Evict again before a single idle turn. No detached generator may upload later.
  GAME.render();
  releaseDistantScenery(Weather.absX(),Weather.absZ()+100000);
  await new Promise(r=>setTimeout(r,32));
  return {kind,deferred,drawnVertices,retained,removed,cancelled:!nearbyScenery.size && !pendingScenery.size,error:gl.getError()};
}

// A direct view of the reef must draw its full survey in the very first frame.
function firstNeedleFrame(){
  const reef=Islands.landmarks.find(i=>i.kind==='needles');
  const ids=[reef.id+'/survey/0',reef.id+'/survey/1'];
  const cold=ids.every(key=>!nearbyScenery.has(key));
  const picked=[];
  const choose=needleSurveyMesh;
  needleSurveyMesh=(island,lod,pixels)=>{
    const mesh=choose(island,lod,pixels);
    picked.push([lod,mesh.count]);
    return mesh;
  };
  try { GAME.render(); } finally { needleSurveyMesh=choose; }
  return {cold,picked};
}

(async()=>{
  const file=process.argv[2]||path.join(__dirname,'../lonelysail.html');
  const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',
    args:process.platform==='darwin'?['--use-angle=metal']:[]});
  try{
    const page=await browser.newPage({viewport:{width:720,height:420}});
    await page.goto(pathToFileURL(path.resolve(file))+'?test&scene=01');
    await page.waitForFunction(()=>!!window.GAME);
    assert.deepEqual(await page.evaluate(sharedCoastIndices),{ordered:true,shared:true,survived:true,released:true,error:0});
    for(const kind of ['island','bank','ice','needles']){
      const result=await page.evaluate(probe,kind);
      console.log(result);
      assert.ok(result.deferred && result.retained && result.removed && result.cancelled);
      assert.ok(result.drawnVertices>0);
      assert.equal(result.error,0);
    }
    await page.setViewportSize({width:1200,height:800});
    await page.goto(pathToFileURL(path.resolve(file))+'?test&scene=07');
    await page.waitForFunction(()=>!!window.GAME);
    const first=await page.evaluate(firstNeedleFrame);
    assert.ok(first.cold && first.picked.some(([lod])=>lod===0),JSON.stringify(first));
    for(const [lod,count] of first.picked) assert.equal(count,[123600,31680,11424][lod]);
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
