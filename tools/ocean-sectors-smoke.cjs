// Compare the shipping sea program with and without horizontal sector culling.
'use strict';
const {qaGamePath}=require('./qa-build.cjs');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {launchBrowser} = require('./browser.cjs');
const {webgpuArgs} = require('./webgpu/run.cjs');
const {installReadback} = require('./qa-readback.cjs');

async function verify(quality){
  // Render until a frame draws the sea. A new quality reallocates the scene targets and waits for the device to
  // accept them (and for the other tier's pipelines), and no frame is drawn meanwhile. The first sea draw of the
  // frame carries the program, the state and the camera that the frame uses.
  async function renderSea(){
    const deadline=performance.now()+30000;
    for(;;){
      const mesh=sailQA.currentOceanMesh(), draw=mesh.draw;
      let inputs;
      mesh.draw=(...args)=>{inputs||=args;return draw(...args);};
      try{sailQA.render();}finally{mesh.draw=draw;}
      if(inputs)return {mesh,inputs};
      if(performance.now()>deadline)throw Error('Missing indexed ocean pass');
      await sailQA.device.queue.onSubmittedWorkDone();
    }
  }
  sailQA.RenderResolution.automatic=false;sailQA.RT.quality=quality;sailQA.warm(2);
  sailQA.Waves.setSea(24,8,1,1);sailQA.Waves.startSurge();sailQA.Waves.update(sailQA.S.simT+12);
  await renderSea();
  const {width:w,height:h}=sailQA.RT.seaTex || sailQA.RT.shadedTex;
  // Match the actual single-sample colour pass. Its size may differ from
  // the canvas when water is shaded at a lower resolution.
  const make=(label,format)=>sailQA.makeTexture({label,size:[w,h],format,target:true});
  const referenceTex=make('sector reference','rgba16float'),visibleTex=make('sector visible','rgba16float'),depth=make('sector depth','depth24plus');
  const targets=[referenceTex,visibleTex].map(color=>sailQA.makeTarget({color:[color],depth}));
  sailQA.device.pushErrorScope('validation');
  // Draw calls and indices the sea submits, counted where the pass encoder receives them.
  const encoder=GPURenderPassEncoder.prototype, drawIndexed=encoder.drawIndexed;
  let counting=null;
  encoder.drawIndexed=function(count,...rest){
    if(counting){counting.calls++;counting.indices+=count;}
    return drawIndexed.call(this,count,...rest);
  };
  const results=[];
  try{
    async function sample(name){
      const {mesh,inputs}=await renderSea();
      async function read(camera,index){
        const stats=counting={calls:0,indices:0};
        try{
          sailQA.withCommands(()=>{
            sailQA.beginPass(targets[index],{clear:[.9,0,.4,0],depth:1,label:'sector readback'});
            mesh.draw(inputs[0],inputs[1],inputs[2],inputs[3],camera);
            sailQA.endPass();
          });
        }finally{counting=null;}
        return {...stats,pixels:await readTexture([referenceTex,visibleTex][index],0,0,w,h)};
      }
      const full=await read(null,0),clipped=await read(inputs[4],1);
      const reference=full.pixels,visible=clipped.pixels;
      let changed=0,covered=0,coverageChanges=0;
      for(let i=0;i<visible.length;i+=4){
        // waterColor writes distance in alpha. Log coverage separately
        // without exempting any colour or distance mismatch.
        if((reference[i+3]===0)!==(visible[i+3]===0))coverageChanges++;
        if(reference[i+1]!==0 || Math.abs(reference[i]-.9)>.01 || Math.abs(reference[i+2]-.4)>.01)covered++;
        if(reference[i]!==visible[i] || reference[i+1]!==visible[i+1] ||
           reference[i+2]!==visible[i+2] || reference[i+3]!==visible[i+3])changed++;
      }
      results.push({name,full:{indices:full.indices,calls:full.calls},clipped:{indices:clipped.indices,calls:clipped.calls},changed,covered,coverageChanges});
    }
    await sample('entry');
    // Cross the angular seam in one turn; vertical views can see all directions.
    for(const [name,dir,up,delta] of [
      ['west',[-1,-.04,.002],[0,1,0],0],['east',[1,-.04,-.002],[0,1,0],0],
      ['nadir',[0,-1,0],[0,0,-1],100],['zenith',[0,1,0],[0,0,1],0],
      ['rolled',[.53,-.12,-.83],[.55,.72,.17],0],['distant hull',[-.71,0,.70],[0,1,0],500]
    ]){
      sailQA.Cam.pos=[sailQA.Boat.x+delta,delta===100?100:2.3,sailQA.Boat.z];
      sailQA.Cam.dir=sailQA.norm3(dir);sailQA.Cam.tgt=sailQA.add3(sailQA.Cam.pos,sailQA.Cam.dir);sailQA.Cam.up=sailQA.norm3(up);
      sailQA.Cam.updateMatrices(w/h);await sample(name);
    }
  }finally{
    encoder.drawIndexed=drawIndexed;
    for(const texture of [referenceTex,visibleTex,depth])texture.texture.destroy();
  }
  const error=await sailQA.device.popErrorScope();
  return {results,error:error?.message ?? null};
}

(async()=>{
  const browser=await launchBrowser({args:webgpuArgs()});
  const url=pathToFileURL(path.resolve(process.argv[2] || qaGamePath()));
  url.search='?test&scene=04&seed=9848';
  try{
    for(const viewport of [{width:768,height:432},{width:390,height:844}]){
      const page=await browser.newPage({viewport,offline:true});
      try{
        await installReadback(page);
        await page.goto(url.href);await page.waitForFunction(()=>!!window.sailQA?.rendererReady);
        for(const quality of [1,.85,.65]){
          const r=await page.evaluate(verify,quality);
          console.log(JSON.stringify({viewport,quality,...r}));
          assert.equal(r.error,null);
          for(const row of r.results){
            assert.equal(row.changed,0,JSON.stringify(row));
            if(row.name==='nadir' || row.name==='zenith'){
              assert.deepEqual(row.clipped,row.full,JSON.stringify(row));
            }else assert.ok(row.clipped.indices<row.full.indices*.85,JSON.stringify(row));
            // The whole sea and the contact patch, then the near disk and one range per wedge at most.
            assert.equal(row.full.calls,2,JSON.stringify(row));
            assert.ok(row.clipped.calls<=18,JSON.stringify(row));
          }
          assert.ok(r.results[0].covered>1000);
        }
      }finally{await page.close();}
    }
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
