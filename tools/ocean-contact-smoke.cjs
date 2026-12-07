// Read the drawn water triangles back at fixed world coordinates while changing the mesh's camera origin.
'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const {grantFixtureHull,waitForFixtureHull}=require('./fleet-fixture.cjs');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright');

function measure() {
  const W=64,span=26;
  const probe=sailQA.program(sailQA.VS_OCEAN,sailQA.PREC+'in vec3 vWorld; in float vH; out vec4 o; void main(){o=vec4(vH,vWorld.y-vH,0.,1.);}','contact probe');
  const texture=sailQA.gl.createTexture();
  sailQA.gl.bindTexture(sailQA.gl.TEXTURE_2D,texture);
  sailQA.gl.texStorage2D(sailQA.gl.TEXTURE_2D,1,sailQA.gl.RGBA32F,W,W);
  sailQA.gl.texParameteri(sailQA.gl.TEXTURE_2D,sailQA.gl.TEXTURE_MIN_FILTER,sailQA.gl.NEAREST);
  sailQA.gl.texParameteri(sailQA.gl.TEXTURE_2D,sailQA.gl.TEXTURE_MAG_FILTER,sailQA.gl.NEAREST);
  const fbo=sailQA.makeFBO(texture),pixels=new Float32Array(W*W*4);
  sailQA.gl.bindFramebuffer(sailQA.gl.FRAMEBUFFER,fbo);sailQA.gl.viewport(0,0,W,W);
  sailQA.gl.disable(sailQA.gl.BLEND);sailQA.gl.disable(sailQA.gl.DEPTH_TEST);sailQA.gl.disable(sailQA.gl.CULL_FACE);
  sailQA.gl.useProgram(probe.p);
  const {x,z,ship}=sailQA.Boat,heading=sailQA.Boat.heading,foreX=Math.sin(heading),foreZ=Math.cos(heading);
  sailQA.setU(probe,'uBoatPos',[x,sailQA.Boat.y,z]);sailQA.setU(probe,'uBoatInv',sailQA.Boat.inv);
  sailQA.setU(probe,'uHullSize',[ship.beam/2.24,ship.depth,ship.length/7,ship.hullOffset]);
  sailQA.setU(probe,'uSternHead',[.8,.7]);
  const far=122;
  const centers=[[x,z],[x+36,z],[x+far,z],[x-far*.8,z+far*.6]];
  const draw=(time,cx,cz,tx,tz)=>{
    sailQA.Waves.update(time);sailQA.Waves.bind(probe);
    const vp=[2/span,0,0,0, 0,0,0,0, 0,2/span,0,0, -2*tx/span,-2*tz/span,0,1];
    sailQA.setU(probe,'uVP',vp);sailQA.setU(probe,'uCenter',[cx,cz]);
    sailQA.gl.clearColor(0,0,0,0);sailQA.gl.clear(sailQA.gl.COLOR_BUFFER_BIT);
    sailQA.oceanMesh.draw(cx,cz);
  };
  const results=[];
  for(const [wind,swell,chop] of [[6,1.3,.65],[17,5.5,.88]]){
    sailQA.Waves.setSea(wind,swell,chop,1);
    for(const [cx,cz] of centers){
      let errors=0,total=0,worst=0,stern=0;
      for(let i=0;i<5;i++){
        // Shift the readback astern on alternate frames to sample both the hull and its wake.
        const aft=i%2 ? ship.length*.9 : 0,tx=x-aft*foreX,tz=z-aft*foreZ;
        draw(21.5+i*3.1,cx,cz,tx,tz);
        sailQA.gl.readPixels(0,0,W,W,sailQA.gl.RGBA,sailQA.gl.FLOAT,pixels);
        for(let j=0;j<W;j++)for(let k=0;k<W;k++){
          const n=4*(j*W+k),dx=(k+.5)/W*span-span/2,dz=(j+.5)/W*span-span/2;
          if(!pixels[n+3])throw Error('Water contact mesh has a hole '+JSON.stringify({id:ship.id,cx,cz,wind,i,j,k,dx,dz,tx,tz,gl:sailQA.gl.getError()}));
          const wx=tx+dx,wz=tz+dz,across=(wx-x)*foreZ-(wz-z)*foreX;
          if(Math.abs(across)>ship.beam*.5+1 || Math.abs(dx*foreX+dz*foreZ)>ship.length*.5)continue;
          const error=Math.abs(pixels[n]-sailQA.Waves.height(wx,wz));
          errors+=error*error;worst=Math.max(worst,error);total++;
          stern=Math.max(stern,Math.abs(pixels[n+1]));
        }
      }
      results.push({range:Math.round(Math.hypot(cx-x,cz-z)),wind,rms:Math.sqrt(errors/total),worst,stern});
    }
  }
  // Compare the manual surge with the same background sea, clock and sample position.
  // The displaced camera centre exercises the near-ship mesh across its LODs.
  sailQA.Waves.startSurge();
  const event=sailQA.Waves.surge, pixel=W/2, pixelOffset=.5*span/W;
  const sample=(time,surge)=>{
    sailQA.Waves.surge=surge;
    draw(time,x+far,z,x,z);
    sailQA.gl.readPixels(pixel,pixel,1,1,sailQA.gl.RGBA,sailQA.gl.FLOAT,pixels);
    if(!pixels[3])throw Error('Contact sample is outside the water mesh');
    return {gpu:pixels[0],cpu:sailQA.Waves.height(x+pixelOffset,z+pixelOffset)};
  };
  const surge=[0,10,20,30,48].map(age=>{
    const time=event.start+age;
    const without=sample(time,null), withSurge=sample(time,event);
    return {age,active:sailQA.Waves.surge!==null,cpu:withSurge.cpu-without.cpu,gpu:withSurge.gpu-without.gpu};
  });
  // A real forecast window in the strait launches this wave. Read the hull's
  // pixel at the warning and impact, with the identical ordinary sea underneath.
  const origin=[sailQA.Waves.originX,sailQA.Waves.originZ], previousTime=sailQA.S.wt;
  const strait=sailQA.SeaRegions.places.find(sea=>sea.id==='squall-passage');
  sailQA.Waves.originX=strait.x-x; sailQA.Waves.originZ=strait.z-z;
  sailQA.S.wt=Array.from({length:96},(_,i)=>i*sailQA.SeaRisk.window+sailQA.SeaRisk.window/2)
    .find(t=>sailQA.SeaRisk.forecast(strait.x,strait.z,t)>.8);
  if(sailQA.S.wt===undefined)throw Error('No forecasted storm reached the strait');
  sailQA.Weather.sampleNatural();
  const stormAt=time=>{
    const live=sample(time,null), severity=sailQA.SeaRisk.severity;
    sailQA.SeaRisk.severity=0;
    const calm=sample(time,null);
    sailQA.SeaRisk.severity=severity;
    return {cpu:live.cpu-calm.cpu,gpu:live.gpu-calm.gpu};
  };
  const warnings=new Map();
  let storm=null;
  for(let i=0;i<50*30;i++){
    const t=i/30;
    sailQA.Waves.update(t);
    const crest=sailQA.SeaRisk.encounter();
    if(!crest)continue;
    if(crest.seconds>4 && !warnings.has(crest.id))
      warnings.set(crest.id,{...stormAt(t),seconds:crest.seconds});
    if(crest.impact && warnings.has(crest.id) && sailQA.Waves.stormHeight(x,z)>1.5){
      storm={id:crest.id,warning:warnings.get(crest.id),impact:stormAt(t)};
      break;
    }
  }
  [sailQA.Waves.originX,sailQA.Waves.originZ]=origin; sailQA.S.wt=previousTime;
  sailQA.Weather.sampleNatural(); sailQA.Waves.update(sailQA.S.simT);
  sailQA.gl.deleteProgram(probe.p);sailQA.gl.deleteFramebuffer(fbo);sailQA.gl.deleteTexture(texture);sailQA.gl.bindFramebuffer(sailQA.gl.FRAMEBUFFER,null);
  return {results,surge,storm,gl:sailQA.gl.getError()};
}
(async()=>{
  const browser=await chromium.launch({channel:'chrome',args:process.platform==='darwin'?['--use-angle=metal']:[]});
  try{
    for(const [id,width,height] of [['sloop',1024,640],['black-pearl',390,844]]){
      const page=await browser.newPage({viewport:{width,height}});
      if(id==='black-pearl')await page.addInitScript(()=>{
        const get=WebGL2RenderingContext.prototype.getExtension;
        WebGL2RenderingContext.prototype.getExtension=function(name){
          return name==='WEBGL_multi_draw' ? null : get.call(this,name);
        };
      });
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
        const {results,surge,storm,gl}=await page.evaluate(measure);
        console.log(id,level,JSON.stringify(results));
        console.log(id,level,'manual surge',JSON.stringify(surge));
        console.log(id,level,'forecast storm wave',JSON.stringify(storm));
        assert.equal(gl,0);
        assert.ok(storm,'The warned crest must physically reach the hull');
        assert.ok(storm.impact.gpu>1.35 && storm.impact.gpu-storm.warning.gpu>1,JSON.stringify(storm));
        for(const q of [storm.warning,storm.impact])assert.ok(Math.abs(q.cpu-q.gpu)<.045,JSON.stringify(storm));
        for(const q of results){
          assert.ok(q.rms < (q.wind<10 ? .012 : .035),JSON.stringify(q));
          assert.ok(q.stern>.10,JSON.stringify(q));
        }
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
      await page.close();
    }
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
