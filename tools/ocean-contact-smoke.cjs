// Read the drawn water triangles back at fixed world coordinates while changing the mesh's camera origin.
'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const {grantFixtureHull,waitForFixtureHull}=require('./fleet-fixture.cjs');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const {runBrowserSmoke} = require('./browser.cjs');
const {webgpuArgs} = require('./webgpu/run.cjs');
const {installReadback} = require('./qa-readback.cjs');

async function measure(underWay) {
  const W=64,span=26;
  // The sea's own vertex stage, with a fragment stage that returns what it displaced: the height of the wave,
  // to which the tide is still to be added, and the difference of the world position's own height from it (vH, vWorld).
  const probe=sailQA.program({vert:sailQA.PR.ocean.wgsl.vert,frag:`
    @fragment fn main(@location(6) vH: f32, @location(1) vWorld: vec3<f32>) -> @location(0) vec4<f32> {
      return vec4<f32>(vH, vWorld.y - vH, 0.0, 1.0);
    }`},'contact probe',{unfilterable:['uHullWave']});
  // The wind patches are one buffer the sea programs share.
  const {resources,blocks}=sailQA.PR.ocean.groups[0];
  sailQA.bindBlock(probe,'WindPatches',resources[blocks.WindPatches].buffer);
  const texture=sailQA.makeTexture({label:'contact probe',size:[W,W],format:'rgba32float',target:true});
  // The higher of two sheets of water is the one seen: the open mesh lies sunk beneath the fine one.
  const depth=sailQA.makeTexture({label:'contact probe depth',size:[W,W],format:'depth24plus',target:true});
  const target=sailQA.makeTarget({color:[texture],depth});
  sailQA.device.pushErrorScope('validation');
  if(underWay)for(let f=0;f<60;f++){for(let k=0;k<2;k++){sailQA.Boat.u=3;sailQA.step(1/60);}sailQA.render();}
  const {x,z,ship}=sailQA.Boat,heading=sailQA.Boat.heading,foreX=Math.sin(heading),foreZ=Math.cos(heading);
  sailQA.placeSea(probe);
  const far=122;
  const centers=[[x,z],[x+36,z],[x+far,z],[x-far*.8,z+far*.6]];
  const mesh=sailQA.currentOceanMesh();
  const draw=(time,cx,cz,tx,tz)=>{
    sailQA.Waves.update(time);sailQA.Waves.bind(probe);
    const vp=[2/span,0,0,0, 0,0,-.02,0, 0,2/span,0,0, -2*tx/span,-2*tz/span,0,1];
    sailQA.setU(probe,'uVP',vp);sailQA.setU(probe,'uCenter',[cx,cz]);
    sailQA.withCommands(()=>{
      sailQA.beginPass(target,{clear:[0,0,0,0],depth:1,label:'contact probe'});
      mesh.draw(probe,sailQA.State.opaque,cx,cz);
      sailQA.endPass();
    });
  };
  if(underWay){
    draw(sailQA.S.simT,x,z,x,z);
    const pixels=await readTexture(texture,0,0,W,W);
    let pushed=0;
    for(let n=1;n<pixels.length;n+=4)pushed=Math.max(pushed,pixels[n]-sailQA.Tide.level);
    texture.texture.destroy();depth.texture.destroy();
    return {pushed,error:(await sailQA.device.popErrorScope())?.message ?? null};
  }
  const results=[];
  for(const [wind,swell,chop] of [[6,1.3,.65],[17,5.5,.88]]){
    sailQA.Waves.setSea(wind,swell,chop,1);
    for(const [cx,cz] of centers){
      let errors=0,total=0,worst=0,topped=0,overRail=0;
      for(let i=0;i<5;i++){
        // Shift the readback astern on alternate frames to sample both the hull and its wake.
        const aft=i%2 ? ship.length*.9 : 0,tx=x-aft*foreX,tz=z-aft*foreZ;
        draw(21.5+i*3.1,cx,cz,tx,tz);
        const pixels=await readTexture(texture,0,0,W,W);
        for(let j=0;j<W;j++)for(let k=0;k<W;k++){
          const n=4*(j*W+k),surface=pixels[n]+sailQA.Tide.level,dx=(k+.5)/W*span-span/2,dz=(j+.5)/W*span-span/2;
          if(!pixels[n+3])throw Error('Water contact mesh has a hole '+JSON.stringify({id:ship.id,cx,cz,wind,i,j,k,dx,dz,tx,tz}));
          const wx=tx+dx,wz=tz+dz,across=(wx-x)*foreZ-(wz-z)*foreX;
          if(Math.abs(across)>ship.beam*.5+1 || Math.abs(dx*foreX+dz*foreZ)>ship.length*.5)continue;
          const error=Math.abs(surface-sailQA.Waves.height(wx,wz));
          errors+=error*error;worst=Math.max(worst,error);total++;
          // Inside the open hull the drawn sea stops at the rail, however far the passing wave tops it.
          const local=y=>sailQA.M4.xform(sailQA.Boat.inv,[wx,y,wz]);
          const inside=local(0), rail=sailQA.hullData(ship).deck(inside[2])+(ship.coaming||0)*ship.depth;
          if(Math.abs(inside[2])<ship.length*.45 && Math.abs(inside[0])-ship.hullOffset<sailQA.hullData(ship).section(0,inside[2],1,1,0)[0]-.6){
            if(local(surface)[1]>rail)topped++;
            overRail=Math.max(overRail,local(pixels[n]+pixels[n+1])[1]-rail);
          }
        }
      }
      results.push({range:Math.round(Math.hypot(cx-x,cz-z)),wind,rms:Math.sqrt(errors/total),worst,topped,overRail});
    }
  }
  // Compare the manual surge with the same background sea, clock and sample position.
  // The displaced camera centre exercises the near-ship mesh across its LODs.
  sailQA.Waves.startSurge();
  const event=sailQA.Waves.surge, pixel=W/2, pixelOffset=.5*span/W;
  const sample=async (time,surge)=>{
    sailQA.Waves.surge=surge;
    draw(time,x+far,z,x,z);
    const read=await readTexture(texture,pixel,pixel,1,1);
    if(!read[3])throw Error('Contact sample is outside the water mesh');
    return {gpu:read[0],cpu:sailQA.Waves.height(x+pixelOffset,z+pixelOffset)};
  };
  const surge=[];
  for(const age of [0,10,20,30,48]){
    const time=event.start+age;
    const without=await sample(time,null), withSurge=await sample(time,event);
    surge.push({age,active:sailQA.Waves.surge!==null,cpu:withSurge.cpu-without.cpu,gpu:withSurge.gpu-without.gpu});
  }
  // A real forecast window in the strait launches this wave. Read the hull's
  // pixel at the warning and impact, with the identical ordinary sea underneath.
  const origin=[sailQA.Waves.originX,sailQA.Waves.originZ], previousTime=sailQA.S.wt;
  const strait=sailQA.SeaRegions.places.find(sea=>sea.id==='squall-passage');
  sailQA.Waves.originX=strait.x-x; sailQA.Waves.originZ=strait.z-z;
  // The fine grid follows the absolute hull-water window across a rebase.
  const at=sailQA.HullWater.at.slice();
  sailQA.HullWater.at[0]=strait.x; sailQA.HullWater.at[1]=strait.z;
  sailQA.placeSea(probe);
  sailQA.S.wt=Array.from({length:96},(_,i)=>i*sailQA.SeaRisk.window+sailQA.SeaRisk.window/2)
    .find(t=>sailQA.SeaRisk.forecast(strait.x,strait.z,t)>.8);
  if(sailQA.S.wt===undefined)throw Error('No forecasted storm reached the strait');
  sailQA.Weather.sampleNatural();
  const stormAt=async time=>{
    const live=await sample(time,null), severity=sailQA.SeaRisk.severity;
    // Disabling severity clears the train's age. Restore it after sampling
    // the control sea, or the warned crest starts growing from zero again.
    const start=sailQA.Waves.swellStart;
    sailQA.SeaRisk.severity=0;
    const calm=await sample(time,null);
    sailQA.SeaRisk.severity=severity;
    sailQA.Waves.swellStart=start;
    return {cpu:live.cpu-calm.cpu,gpu:live.gpu-calm.gpu};
  };
  const wt=sailQA.S.wt;
  const warnings=new Map();
  let storm=null;
  for(let i=0;i<50*30;i++){
    const t=i/30;
    sailQA.S.wt=wt+t*sailQA.Weather.timeFlow*60;
    sailQA.Weather.sampleNatural();
    sailQA.Waves.update(t);
    const crest=sailQA.SeaRisk.encounter();
    if(!crest)continue;
    if(crest.seconds>4 && !warnings.has(crest.id))
      warnings.set(crest.id,{...await stormAt(t),seconds:crest.seconds});
    if(crest.impact && warnings.has(crest.id) && sailQA.Waves.stormHeight(x,z)>1.5){
      storm={id:crest.id,warning:warnings.get(crest.id),impact:await stormAt(t)};
      break;
    }
  }
  sailQA.HullWater.at[0]=at[0]; sailQA.HullWater.at[1]=at[1];
  [sailQA.Waves.originX,sailQA.Waves.originZ]=origin; sailQA.S.wt=previousTime;
  sailQA.Weather.sampleNatural(); sailQA.Waves.update(sailQA.S.simT);
  texture.texture.destroy();depth.texture.destroy();
  const error=await sailQA.device.popErrorScope();
  return {results,surge,storm,error:error?.message ?? null};
}
runBrowserSmoke(async browser=>{
    for(const [id,width,height] of [['sloop',1024,640],['black-pearl',390,844]]){
      const page=await browser.newPage({viewport:{width,height}});
      await installReadback(page);
      // The forecast crest needs natural weather from the first physics step.
      await page.goto(pathToFileURL(path.resolve(process.argv[2] || qaGamePath())).href+'?test&nostart');
      await grantFixtureHull(page,id);
      await page.locator('#deck-tools-toggle').click();
      await page.locator('#fleet-open').click();
      await page.locator('[data-ship="'+id+'"]').click();
      await waitForFixtureHull(page,id);
      if(id==='black-pearl'){
        const moved=await page.evaluate(()=>{
          sailQA.Waves.originX=sailQA.DEPARTURE.x+sailQA.Globe.width/2-514;
          sailQA.Boat.x=520;
          const before=sailQA.Waves.originX;
          sailQA.step(1/60);
          for(let f=0;f<150;f++)sailQA.RenderResolution.observe(.022+.010*(sailQA.RenderResolution.level-4));
          sailQA.render();
          return [sailQA.Waves.originX-before,sailQA.RenderResolution.level];
        });
        assert.deepEqual(moved,[512,4]);
      }else await page.evaluate(()=>sailQA.render());
      for(const level of id==='sloop' ? [6,5,4] : [4]){
        await page.evaluate(level=>{sailQA.RenderResolution.level=level;sailQA.render();},level);
        const {results,surge,storm,error}=await page.evaluate(measure,false);
        console.log(id,level,JSON.stringify(results));
        console.log(id,level,'manual surge',JSON.stringify(surge));
        console.log(id,level,'forecast storm wave',JSON.stringify(storm));
        assert.equal(error,null);
        assert.ok(storm,'The warned crest must physically reach the hull');
        assert.ok(storm.impact.gpu>1.35 && storm.impact.gpu-storm.warning.gpu>1,JSON.stringify(storm));
        for(const q of [storm.warning,storm.impact])assert.ok(Math.abs(q.cpu-q.gpu)<.045,JSON.stringify(storm));
        for(const q of results){
          assert.ok(q.rms < (q.wind<10 ? .012 : .035),JSON.stringify(q));
          assert.ok(q.overRail<.01,'the passing sea stands over the rail inside the hull '+JSON.stringify(q));
        }
        assert.ok(results.some(q=>q.wind>10 && q.topped>0),'a storm crest tops the rail inside the hull');
        for(const [i,q] of surge.entries()){
          const expectedSign=[0,-1,1,-1,0][i], label=JSON.stringify(q);
          assert.equal(q.active,q.age<48,label);
          assert.ok(Math.abs(q.cpu-q.gpu)<.035,label);
          if(expectedSign){
            assert.ok(q.cpu*expectedSign>.5 && q.gpu*expectedSign>.5,label);
          }else{
            assert.ok(Math.abs(q.cpu)<.001 && Math.abs(q.gpu)<.001,label);
          }
        }
      }
      const push=await page.evaluate(measure,true);
      console.log(id,'under way',JSON.stringify(push));
      assert.equal(push.error,null);
      assert.ok(push.pushed>.05,'the hull pushes up water of its own '+JSON.stringify(push));
      await page.close();
    }
}, {args:webgpuArgs()});
