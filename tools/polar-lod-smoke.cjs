// Cold arrival, both distance thresholds and registered parent geometry, using the real WebGPU passes.
'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const assert=require('node:assert/strict');
const {writeFileSync}=require('node:fs');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {runBrowserSmoke} = require('./browser.cjs');
const {webgpuArgs} = require('./webgpu/run.cjs');
const {installBufferRecording} = require('./qa-readback.cjs');

async function probe({kind,save}){
  window.gpuFaults=[]; sailQA.device.onuncapturederror=event=>window.gpuFaults.push(event.error.message.slice(0,400));
  const island=sailQA.Islands.active.find(I=>I.kind===kind);
  if(!island) throw Error('Route did not reach '+kind);
  // Keep the voyage camera and sun. Isolate this coastline from unrelated streamed tiles.
  sailQA.Islands.active=[island];
  sailQA.releaseDistantScenery(sailQA.Weather.absX(),sailQA.Weather.absZ()+100000);
  const choose=sailQA.polarSceneryView, pictures=[], errors=[];
  let time=10, radius=22, passes=[], previous, boundaryDifference=0, maxStep=0, maxChanged=0;
  sailQA.polarSceneryView=(site,_screenRadius)=>{
    const view=choose(site,radius,time);
    passes.push({level:view.level,mesh:view.mesh,amount:view.parentMix});
    return view;
  };
  function frame(capture){
    passes=[];
    sailQA.render();
    if(passes.length<3 || !passes.every(p=>p.level===passes[0].level && p.mesh===passes[0].mesh && p.amount===passes[0].amount))
      throw Error('Mirror/depth/main disagree at '+time+' ('+passes.length+' passes)');
    if(capture){
      const {canvas}=sailQA, plate=new OffscreenCanvas(canvas.width,canvas.height).getContext('2d',{willReadFrequently:true});
      plate.drawImage(canvas,0,0);
      const bytes=plate.getImageData(0,0,canvas.width,canvas.height).data;
      if(previous && ['ready','step','half'].includes(capture)){
        let diff=0, changed=0;
        for(let i=0;i<bytes.length;i+=4){
          const r=Math.abs(bytes[i]-previous[i]),g=Math.abs(bytes[i+1]-previous[i+1]),b=Math.abs(bytes[i+2]-previous[i+2]);
          diff+=r+g+b;
          if(Math.max(r,g,b)>=8)changed++;
        }
        if(capture==='ready') boundaryDifference=diff;
        else {maxStep=Math.max(maxStep,diff);maxChanged=Math.max(maxChanged,changed);}
      }
      previous=bytes;
      if(save && capture!=='step')pictures.push([capture,sailQA.canvas.toDataURL('image/jpeg',.89).split(',')[1]]);
    }
    return passes[0].level;
  }
  async function arrive(level){
    const entry=sailQA.nearbyScenery.get(island.id+'/ice/'+level);
    if(!entry)throw Error('Missing background request at level '+level);
    const until=performance.now()+30000;
    while(!entry.mesh){
      if(performance.now()>until)throw Error('Timed out at level '+level);
      await new Promise(done=>setTimeout(done,12));
    }
    return entry.mesh;
  }
  async function validateParent(fine,parent){
    // A child starts with exact parent GPU attributes. The non-degenerate
    // triangles at that endpoint must cover each original triangle once.
    const key=(pos,samples,i)=>[pos[2*i],pos[2*i+1],samples[4*i],samples[4*i+1],samples[4*i+2],samples[4*i+3]].join(',');
    const grid=parent.iceGrid, byVertex=new Map();
    for(let i=0;i<grid.pos.length/2;i++)byVertex.set(key(grid.pos,grid.samples,i),i);
    // What the game uploaded into the buffers a draw binds (vertex and index buffers are not copy sources).
    const uploaded=(handle,Type)=>{const bytes=bufferUploads.get(handle);return new Type(bytes.buffer,bytes.byteOffset,bytes.length/Type.BYTES_PER_ELEMENT);};
    const slot=location=>fine.layouts.findIndex(layout=>layout.attributes[0].shaderLocation===location);
    const pos=uploaded(fine.buffers[slot(2)],Float32Array),normal=uploaded(fine.buffers[slot(3)],Float32Array);
    const parentId=new Uint32Array(pos.length/2);
    for(let i=0;i<parentId.length;i++){
      const id=byVertex.get(key(pos,normal,i)); if(id===undefined)throw Error('Unregistered child vertex');
      parentId[i]=id;
    }
    const indexOf=(mesh,count)=>bufferUploads.get(mesh.index).subarray(0,count*(mesh.indexFormat==='uint16'?2:4));
    const typed=(mesh,count)=>{const bytes=indexOf(mesh,count);return mesh.indexFormat==='uint16'?new Uint16Array(bytes.buffer,bytes.byteOffset,count):new Uint32Array(bytes.buffer,bytes.byteOffset,count);};
    const indices=typed(fine,fine.count),previousIndices=typed(parent,parent.count);
    const triangles=new Set();
    for(let i=0;i<previousIndices.length;i+=3)triangles.add(previousIndices[i]+','+previousIndices[i+1]+','+previousIndices[i+2]);
    for(let i=0;i<indices.length;i+=3){
      const a=parentId[indices[i]],b=parentId[indices[i+1]],c=parentId[indices[i+2]];
      if(a!==b && b!==c && a!==c && !triangles.delete(a+','+b+','+c))throw Error('Child triangle crosses the parent surface');
    }
    if(triangles.size)throw Error('Missing parent faces');
    return previousIndices.length/3;
  }
  function settle(target,from){
    let level=from;
    for(let i=0;i<60 && level!==target;i++){
      time+=34;
      const next=frame(target===2 && from===3?(i===12?'half':'step'):null);
      const direction=Math.sign(target-from);
      if(direction*(next-level)<-1e-7 || Math.abs(next-level)>.041 || next===target && i<15)
        throw Error('Discontinuous level '+level+' -> '+next);
      level=next;
    }
    if(level!==target)throw Error('Could not reach '+target);
    return level;
  }
  const faces=[];
  try{
    // Let the rest of the scene settle while the fallback is the only
    // available mesh. No event-loop yield for publishing an ice tier here.
    for(let i=0;i<6;i++)frame();
    if(frame('cold')!==3)throw Error('Missing horizon fallback');
    let parent=island.iceHorizon;
    for(const [level,pixels] of [[2,22],[1,64],[0,260]]){
      radius=pixels; time+=34;frame();
      const mesh=await arrive(level);
      time+=34;
      if(frame(level===2?'ready':null)!==level+1)throw Error('Published directly on availability');
      faces.push(await validateParent(mesh,parent));parent=mesh;
      settle(level,level+1);
      frame(level===2?'far':level===1?'middle':'near');
    }
    for(const px of [208,216,205,217]){
      radius=px;time+=34;if(frame()!==0)throw Error('High tier chatter');
    }
    radius=165;time+=34;frame();settle(1,0);
    for(const px of [34,39,33,40]){
      radius=px;time+=34;if(frame()!==1)throw Error('Mid tier chatter');
    }
    radius=25;time+=34;frame();settle(2,1);
    await sailQA.device.queue.onSubmittedWorkDone();
    errors.push(...window.gpuFaults);
    return {faces,boundaryDifference,maxStep,maxChanged,pictures,errors};
  }finally{sailQA.polarSceneryView=choose;}
}
runBrowserSmoke(async browser=>{
    for(const [scene,kind] of [['glacier-approach','twin-ridge-glacier'],['north-ice-approach','north-ice-7'],['south-ice-approach','south-ice-8']]){
      const page=await browser.newPage({viewport:{width:720,height:405}});
      try{
        const errors=[];
        page.on('pageerror',e=>errors.push(e.message));
        await installBufferRecording(page);
        await page.goto(pathToFileURL(qaGamePath())+'?test&scene='+scene);
        await page.waitForFunction(()=>!!window.sailQA?.rendererReady);
        const dir=process.env.POLAR_FRAMES_DIR;
        const result=await page.evaluate(probe,{kind,save:!!dir});
        for(const [label,base64] of result.pictures)
          writeFileSync(path.join(dir,kind+'-'+label+'.jpg'),Buffer.from(base64,'base64'));
        delete result.pictures;
        console.log(kind,result);
        assert.deepEqual(errors,[]);assert.deepEqual(result.errors,[]);
        assert.equal(result.boundaryDifference,0,'Cold and newly ready frames match');
        assert.ok(result.maxStep>0 && result.faces.every(n=>n>0),'Coast actually refines');
      }finally{await page.close();}
    }
}, {args:webgpuArgs()});
