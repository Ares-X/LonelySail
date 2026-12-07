'use strict';
const assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright-core');
const {renderBuild}=require('./build-game.cjs');

// Use the shipping programs, framebuffers, quality settings and colour encoding.
// A fixed fire pose and a known opaque half-plane isolate the volume pass.
async function exercise({quality,samples}) {
  const width=samples?1280:320,height=samples?720:180,profile=sailQA.renderProfiles[quality];
  let wetCPU;
  if(quality==='high'){
    sailQA.CampShore.active=true;sailQA.CampShore.player=sailQA.PineCampSite.world(-2.1,3.2);sailQA.CampLife.enter(sailQA.PineCampSite);
    const evolve=sailQA.CampLife.advanceWetness, skip=value=>value, paired=[], full=[];
    for(let round=0;round<35;round++){
      let effect,baseline;
      for(const enabled of [round%2===0,round%2!==0]){
        sailQA.CampLife.advanceWetness=enabled?evolve:skip;
        const start=performance.now();
        for(let k=0;k<100;k++)sailQA.CampLife.refresh(1/60);
        const perStep=(performance.now()-start)/100;
        if(enabled)effect=perStep;else baseline=perStep;
      }
      if(round>=4){paired.push(effect-baseline);full.push(effect);}
    }
    const p95=a=>a.sort((a,b)=>a-b)[Math.ceil(a.length*.95)-1];
    wetCPU={pairs:paired.length,stepsPerBatch:100,deltaP95Ms:p95(paired),wholeSampleP95Ms:p95(full)};
    sailQA.CampLife.advanceWetness=evolve;sailQA.CampLife.leave();sailQA.CampShore.active=false;sailQA.CampShore.player=null;
  }
  sailQA.releaseSceneTargets(); sailQA.allocateSceneTargets(width,height,profile);
  const eye=[.62,1.15,2.25],target=[0,.50,0];
  sailQA.Cam.pos=eye;sailQA.Cam.dir=sailQA.norm3(target.map((v,i)=>v-eye[i]));
  sailQA.Cam.view=sailQA.M4.lookAt(eye,target,[0,1,0]);
  sailQA.Cam.proj=sailQA.M4.persp(.86,width/height,.15,60000);sailQA.Cam.vp=sailQA.M4.mul(sailQA.Cam.proj,sailQA.Cam.view);
  const rotation=sailQA.Cam.view.slice();rotation[12]=rotation[13]=rotation[14]=0;
  sailQA.Cam.invVProt=sailQA.M4.inv(sailQA.M4.mul(sailQA.Cam.proj,rotation));
  const input=new sailQA.CampfireSimulation('steady'), lamp=sailQA.createFireIllumination('test');
  const fire=input.snapshot(17);lamp.update(17,.1,.18,fire);
  sailQA.CampLife.sample=()=>({firePoint:[0,0,0],fire,elapsed:17,weather:{windX:.1,windZ:.18},light:lamp.state});
  sailQA.gl.activeTexture(sailQA.gl.TEXTURE7);sailQA.gl.bindTexture(sailQA.gl.TEXTURE_3D,sailQA.cloudNoise);sailQA.gl.activeTexture(sailQA.gl.TEXTURE0);
  function clear(covered) {
    sailQA.gl.bindFramebuffer(sailQA.gl.FRAMEBUFFER,sailQA.RT.ms || sailQA.RT.sceneFBO);
    sailQA.gl.viewport(0,0,width,height);sailQA.gl.colorMask(true,true,true,true);sailQA.gl.depthMask(true);
    sailQA.gl.clearDepth(1);sailQA.gl.clearColor(0,0,0,1);sailQA.gl.clear(sailQA.gl.COLOR_BUFFER_BIT|sailQA.gl.DEPTH_BUFFER_BIT);
    if(covered){
      sailQA.gl.enable(sailQA.gl.SCISSOR_TEST);sailQA.gl.scissor(0,0,width/2,height);sailQA.gl.clearDepth(0);
      sailQA.gl.clear(sailQA.gl.DEPTH_BUFFER_BIT);sailQA.gl.disable(sailQA.gl.SCISSOR_TEST);sailQA.gl.clearDepth(1);
    }
  }
  function pixels(covered) {
    clear(covered);const prev=sailQA.CampFirePass.stats.draws;
    if(!sailQA.CampFirePass.draw(false))throw Error('Fire failed to resolve');
    const data=sailQA.HAS_FLOAT?new Float32Array(width*height*4):new Uint8Array(width*height*4);
    sailQA.gl.bindFramebuffer(sailQA.gl.READ_FRAMEBUFFER,sailQA.RT.sceneFBO);
    sailQA.gl.readPixels(0,0,width,height,sailQA.gl.RGBA,sailQA.HAS_FLOAT?sailQA.gl.FLOAT:sailQA.gl.UNSIGNED_BYTE,data);
    const lit=[0,0];
    for(let i=0;i<width*height;i++)if(data[i*4]>(sailQA.HAS_FLOAT?.025:12))lit[+(i%width>=width/2)]++;
    return {lit,draws:sailQA.CampFirePass.stats.draws-prev};
  }
  const open=pixels(false),screen=pixels(true);
  const ext=sailQA.gl.getExtension('EXT_disjoint_timer_query_webgl2');
  const timings={samplesPerPath:samples,available:!!ext,disjoint:0,baselineMs:[],fireMs:[]};
  if(samples && ext){
    const queries=[];
    for(let i=0;i<samples;i++)for(const fireOn of [i%2===0,i%2!==0]){
      clear(false);
      const q=sailQA.gl.createQuery();sailQA.gl.beginQuery(ext.TIME_ELAPSED_EXT,q);
      if(fireOn)sailQA.CampFirePass.draw(false);else sailQA.resolveSea(sailQA.gl.COLOR_BUFFER_BIT);
      sailQA.gl.endQuery(ext.TIME_ELAPSED_EXT);
      queries.push([q,fireOn]);sailQA.gl.flush();
      if(i%8===7) await new Promise(r=>setTimeout(r,0));
    }
    const deadline=performance.now()+30000;
    try {
      while(!sailQA.gl.getQueryParameter(queries.at(-1)[0],sailQA.gl.QUERY_RESULT_AVAILABLE)){
        if(performance.now()>deadline || sailQA.gl.isContextLost())throw Error('Camp fire timestamp timed out');
        await new Promise(r=>setTimeout(r,5));
      }
      if(sailQA.gl.getParameter(ext.GPU_DISJOINT_EXT))timings.disjoint=queries.length;
      else for(const [q,on] of queries)(on?timings.fireMs:timings.baselineMs).push(sailQA.gl.getQueryParameter(q,sailQA.gl.QUERY_RESULT)/1e6);
    } finally {for(const [q] of queries)sailQA.gl.deleteQuery(q);}
  }
  const stats={...sailQA.CampFirePass.stats},side=sailQA.CampFirePass.target.size;
  const live=sailQA.CampLife.sample;
  const programs=[sailQA.CampFirePass.volume.p,sailQA.CampFirePass.composite.p],tex=sailQA.CampFirePass.target.tex,fbo=sailQA.CampFirePass.target.fbo;
  const prevDraws=sailQA.CampFirePass.stats.draws;
  sailQA.CampLife.sample=()=>({light:{intensity:0,coalHeat:0,smoke:0}});
  sailQA.CampFirePass.draw(false);
  const coldKept=sailQA.CampFirePass.stats.draws===prevDraws && sailQA.gl.isTexture(tex) && programs.every(p=>sailQA.gl.isProgram(p));
  sailQA.CampFirePass.release();sailQA.CampLife.sample=()=>null;
  const before=sailQA.CampFirePass.stats.draws;
  sailQA.CampFirePass.draw(false);
  let fallback;
  if(quality==='high'){
    const check=sailQA.gl.checkFramebufferStatus.bind(sailQA.gl);
    let attempts=0,partialTexture,partialFBO;
    sailQA.gl.checkFramebufferStatus=()=>{
      attempts++;
      partialTexture=sailQA.gl.getFramebufferAttachmentParameter(sailQA.gl.FRAMEBUFFER,sailQA.gl.COLOR_ATTACHMENT0,sailQA.gl.FRAMEBUFFER_ATTACHMENT_OBJECT_NAME);
      partialFBO=sailQA.gl.getParameter(sailQA.gl.FRAMEBUFFER_BINDING);
      return sailQA.gl.FRAMEBUFFER_INCOMPLETE_ATTACHMENT;
    };
    try {
      sailQA.CampLife.sample=live;clear(false);
      const first=sailQA.CampFirePass.draw(false),second=sailQA.CampFirePass.draw(false);
      fallback={attempts,active:!sailQA.runtimeHalted,skipped:!first&&!second,programs:sailQA.CampFirePass.stats.programs,
        restored:sailQA.gl.getParameter(sailQA.gl.DRAW_FRAMEBUFFER_BINDING)===(sailQA.RT.ms || sailQA.RT.sceneFBO),
        freed:!sailQA.gl.isTexture(partialTexture)&&!sailQA.gl.isFramebuffer(partialFBO)};
    } finally {sailQA.gl.checkFramebufferStatus=check;sailQA.CampFirePass.release();sailQA.CampLife.sample=()=>null;}
  }
  return {quality,storage:sailQA.COLOR_FORMAT_NAME,msaa:!!sailQA.RT.ms,open,screen,stats,side,timings,wetCPU,
    after:sailQA.CampFirePass.stats.targets,afterPrograms:sailQA.CampFirePass.stats.programs,coldKept,
    fallback,freed:!sailQA.gl.isTexture(tex) && !sailQA.gl.isFramebuffer(fbo) && programs.every(p=>!sailQA.gl.isProgram(p)),
    awayDraws:sailQA.CampFirePass.stats.draws-before,error:sailQA.gl.getError()};
}

async function main(){
  const samples=Number(process.env.CAMP_GPU_SAMPLES || 0),files=renderBuild(true,{diagnostics:true});
  assert.ok(Number.isSafeInteger(samples) && samples>=0 && samples<=300);
  const browser=await chromium.launch({headless:true,channel:process.env.CHROME_CHANNEL || 'chrome',
    args:process.platform==='darwin'?['--use-angle=metal']:[]});
  try {
    for(const rgba8 of [false,true]){
      const page=await browser.newPage({viewport:{width:640,height:360}});
      try {
        if(rgba8)await page.addInitScript(()=>{
          const original=WebGL2RenderingContext.prototype.getExtension;
          WebGL2RenderingContext.prototype.getExtension=function(n){return n==='EXT_color_buffer_float'?null:original.call(this,n);};
        });
        await page.route('http://127.0.0.1:45276/**',route=>{
          const key=new URL(route.request().url()).pathname.slice(1)||'index.html';
          const body=files.get(key);
          return body===undefined ? route.fulfill({status:404}) : route.fulfill({body,
            contentType:key.endsWith('.js')?'application/javascript':key.endsWith('.html')?'text/html':'application/octet-stream'});
        });
        await page.goto('http://127.0.0.1:45276/?test&seed=154',{waitUntil:'domcontentloaded'});
        await page.waitForFunction(()=>window.sailQA?.rendererReady || document.documentElement.dataset.boot==='error',null,{timeout:120000});
        assert.ok(await page.evaluate(()=>!!window.sailQA?.rendererReady),await page.locator('#err').textContent());
        for(const [quality,steps] of [['high',32],['medium',16],['low',0]]){
          const r=await page.evaluate(exercise,{quality,samples});
          assert.equal(r.error,0);assert.equal(r.stats.lastSteps,steps);assert.equal(r.stats.targets,1);
          assert.ok(r.side<=256);assert.equal(r.after,0);assert.equal(r.awayDraws,0);
          assert.equal(r.afterPrograms,0);assert.ok(r.coldKept && r.freed);
          if(quality==='high')assert.deepEqual(r.fallback,{attempts:1,active:true,skipped:true,programs:0,restored:true,freed:true});
          assert.equal(r.open.draws,2);assert.equal(r.screen.draws,2);
          assert.ok(r.open.lit.every(n=>n>=15),JSON.stringify(r.open));
          assert.ok(r.screen.lit[0]<=r.open.lit[0]*.04,'Fire leaked through opaque depth');
          assert.ok(r.screen.lit[1]>=r.open.lit[1]*.93,'Opaque left half hid the open right half');
          if(rgba8)assert.equal(r.storage,'SRGB8_ALPHA8');
          if(quality==='low')assert.equal(r.msaa,false);
          console.log(JSON.stringify(r));
        }
      } finally {await page.close();}
    }
  } finally {await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
