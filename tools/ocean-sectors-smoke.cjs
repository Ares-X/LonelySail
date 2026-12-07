// Compare the shipping sea program with and without horizontal sector culling.
'use strict';
const {qaGamePath}=require('./qa-build.cjs');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright-core');

function verify(quality){
  sailQA.RenderResolution.automatic=false;sailQA.RT.quality=quality;sailQA.warm(2);sailQA.render();
  sailQA.Waves.setSea(24,8,1,1);sailQA.Waves.startSurge();sailQA.Waves.update(sailQA.S.simT+12);
  const w=sailQA.canvas.width,h=sailQA.canvas.height,mesh=sailQA.currentOceanMesh(),multi=sailQA.gl.getExtension('WEBGL_multi_draw');
  const tex=sailQA.makeTex(w,h,false),target=sailQA.makeFBO(tex,'sector readback'),depth=sailQA.gl.createRenderbuffer();
  sailQA.gl.bindRenderbuffer(sailQA.gl.RENDERBUFFER,depth);sailQA.gl.renderbufferStorage(sailQA.gl.RENDERBUFFER,sailQA.gl.DEPTH_COMPONENT24,w,h);
  sailQA.gl.framebufferRenderbuffer(sailQA.gl.FRAMEBUFFER,sailQA.gl.DEPTH_ATTACHMENT,sailQA.gl.RENDERBUFFER,depth);sailQA.checkFBO('sector readback');
  const reference=new Uint8Array(4*w*h),visible=new Uint8Array(reference.length);
  const draw=sailQA.oceanMesh.draw,stop={},results=[];
  function sample(name){
    let inputs;
    sailQA.oceanMesh.draw=(...args)=>{inputs=args;throw stop;};
    try{sailQA.render();}catch(error){if(error!==stop)throw error;}finally{sailQA.oceanMesh.draw=draw;}
    if(!inputs)throw Error('Missing indexed ocean pass');
    sailQA.gl.bindFramebuffer(sailQA.gl.FRAMEBUFFER,target);sailQA.gl.viewport(0,0,w,h);
    sailQA.gl.disable(sailQA.gl.BLEND);sailQA.gl.depthMask(true);sailQA.gl.enable(sailQA.gl.DEPTH_TEST);
    function read(camera,bytes){
      const elements=sailQA.gl.drawElements,batch=multi?.multiDrawElementsWEBGL;
      let indices=0,calls=0;
      sailQA.gl.drawElements=function(...a){calls++;indices+=a[1];return elements.apply(sailQA.gl,a);};
      if(multi)multi.multiDrawElementsWEBGL=function(mode,counts,first,type,offsets,start,n){
        calls++;for(let i=0;i<n;i++)indices+=counts[first+i];
        return batch.call(multi,mode,counts,first,type,offsets,start,n);
      };
      try{
        sailQA.gl.clearColor(.9,0,.4,1);sailQA.gl.clear(sailQA.gl.COLOR_BUFFER_BIT|sailQA.gl.DEPTH_BUFFER_BIT);
        mesh.draw(inputs[0],inputs[1],camera);
        sailQA.gl.readPixels(0,0,w,h,sailQA.gl.RGBA,sailQA.gl.UNSIGNED_BYTE,bytes);
      }finally{sailQA.gl.drawElements=elements;if(multi)multi.multiDrawElementsWEBGL=batch;}
      return {indices,calls};
    }
    const full=read(null,reference),clipped=read(inputs[2],visible);
    let changed=0,covered=0;
    for(let i=0;i<visible.length;i+=4){
      if(reference[i+1]!==0 || Math.abs(reference[i]-230)>2 || Math.abs(reference[i+2]-102)>2)covered++;
      if(reference[i]!==visible[i] || reference[i+1]!==visible[i+1] ||
         reference[i+2]!==visible[i+2] || reference[i+3]!==visible[i+3])changed++;
    }
    results.push({name,full,clipped,changed,covered});
  }
  sample('entry');
  // Cross the angular seam in one turn; vertical views can see all directions.
  for(const [name,dir,up,delta] of [
    ['west',[-1,-.04,.002],[0,1,0],0],['east',[1,-.04,-.002],[0,1,0],0],
    ['nadir',[0,-1,0],[0,0,-1],100],['zenith',[0,1,0],[0,0,1],0],
    ['rolled',[.53,-.12,-.83],[.55,.72,.17],0],['distant hull',[-.71,0,.70],[0,1,0],500]
  ]){
    sailQA.Cam.pos=[sailQA.Boat.x+delta,delta===100?100:2.3,sailQA.Boat.z];
    sailQA.Cam.dir=sailQA.norm3(dir);sailQA.Cam.tgt=sailQA.add3(sailQA.Cam.pos,sailQA.Cam.dir);sailQA.Cam.up=sailQA.norm3(up);
    sailQA.Cam.updateMatrices(w/h);sample(name);
  }
  sailQA.gl.bindFramebuffer(sailQA.gl.FRAMEBUFFER,null);sailQA.gl.deleteFramebuffer(target);sailQA.gl.deleteTexture(tex);sailQA.gl.deleteRenderbuffer(depth);
  return {results,multi:!!multi,error:sailQA.gl.getError()};
}

(async()=>{
  const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL || 'chrome',
    args:process.platform==='darwin'?['--use-angle=metal']:[]});
  const url=pathToFileURL(path.resolve(process.argv[2] || qaGamePath()));
  url.search='?test&scene=04&seed=9848';
  try{
    for(const fallback of [false,true]){
      const page=await browser.newPage({viewport:fallback?{width:390,height:844}:{width:768,height:432},offline:true});
      try{
        if(fallback)await page.addInitScript(()=>{
          const get=WebGL2RenderingContext.prototype.getExtension;
          WebGL2RenderingContext.prototype.getExtension=function(n){return n==='WEBGL_multi_draw'?null:get.call(this,n);};
        });
        await page.goto(url.href);await page.waitForFunction(()=>!!window.sailQA?.rendererReady);
        for(const quality of fallback ? [1,.65] : [1,.85,.65]){
          const r=await page.evaluate(verify,quality);
          assert.equal(r.error,0);if(fallback)assert.equal(r.multi,false);
          for(const row of r.results){
            assert.equal(row.changed,0,JSON.stringify(row));
            if(!r.multi || row.name==='nadir' || row.name==='zenith'){
              assert.deepEqual(row.clipped,row.full,JSON.stringify(row));
            }else assert.ok(row.clipped.indices<row.full.indices*.85,JSON.stringify(row));
          }
          if(fallback && quality===1){
            assert.deepEqual(r.results[0].full,{indices:566184,calls:28},'Ring-major contact draws at entry');
          }
          assert.ok(r.results[0].covered>1000);
          console.log(JSON.stringify({quality,...r}));
        }
      }finally{await page.close();}
    }
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
