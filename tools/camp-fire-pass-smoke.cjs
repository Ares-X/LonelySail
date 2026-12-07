'use strict';
const assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright-core');
const {renderBuild}=require('./build-game.cjs');

// Use the shipping programs, framebuffers, quality settings and colour encoding.
// A fixed fire pose and a known opaque half-plane isolate the volume pass.
async function exercise({quality,samples}) {
  const width=samples?1280:320,height=samples?720:180,profile=renderProfiles[quality];
  let wetCPU;
  if(quality==='high'){
    CampShore.active=true;CampShore.player=PineCampSite.world(-2.1,3.2);CampLife.enter(PineCampSite);
    const evolve=CampLife.advanceWetness, skip=value=>value, paired=[], full=[];
    for(let round=0;round<35;round++){
      let effect,baseline;
      for(const enabled of [round%2===0,round%2!==0]){
        CampLife.advanceWetness=enabled?evolve:skip;
        const start=performance.now();
        for(let k=0;k<100;k++)CampLife.refresh(1/60);
        const perStep=(performance.now()-start)/100;
        if(enabled)effect=perStep;else baseline=perStep;
      }
      if(round>=4){paired.push(effect-baseline);full.push(effect);}
    }
    const p95=a=>a.sort((a,b)=>a-b)[Math.ceil(a.length*.95)-1];
    wetCPU={pairs:paired.length,stepsPerBatch:100,deltaP95Ms:p95(paired),wholeSampleP95Ms:p95(full)};
    CampLife.advanceWetness=evolve;CampLife.leave();CampShore.active=false;CampShore.player=null;
  }
  releaseSceneTargets(); allocateSceneTargets(width,height,profile);
  const eye=[.62,1.15,2.25],target=[0,.50,0];
  Cam.pos=eye;Cam.dir=norm3(target.map((v,i)=>v-eye[i]));
  Cam.view=M4.lookAt(eye,target,[0,1,0]);
  Cam.proj=M4.persp(.86,width/height,.15,60000);Cam.vp=M4.mul(Cam.proj,Cam.view);
  const rotation=Cam.view.slice();rotation[12]=rotation[13]=rotation[14]=0;
  Cam.invVProt=M4.inv(M4.mul(Cam.proj,rotation));
  const input=new CampfireSimulation('steady'), lamp=createFireIllumination('test');
  const fire=input.snapshot(17);lamp.update(17,.1,.18,fire);
  CampLife.sample=()=>({firePoint:[0,0,0],fire,elapsed:17,weather:{windX:.1,windZ:.18},light:lamp.state});
  gl.activeTexture(gl.TEXTURE7);gl.bindTexture(gl.TEXTURE_3D,cloudNoise);gl.activeTexture(gl.TEXTURE0);
  function clear(covered) {
    gl.bindFramebuffer(gl.FRAMEBUFFER,RT.ms || RT.sceneFBO);
    gl.viewport(0,0,width,height);gl.colorMask(true,true,true,true);gl.depthMask(true);
    gl.clearDepth(1);gl.clearColor(0,0,0,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    if(covered){
      gl.enable(gl.SCISSOR_TEST);gl.scissor(0,0,width/2,height);gl.clearDepth(0);
      gl.clear(gl.DEPTH_BUFFER_BIT);gl.disable(gl.SCISSOR_TEST);gl.clearDepth(1);
    }
  }
  function pixels(covered) {
    clear(covered);const prev=CampFirePass.stats.draws;
    if(!CampFirePass.draw(false))throw Error('Fire failed to resolve');
    const data=HAS_FLOAT?new Float32Array(width*height*4):new Uint8Array(width*height*4);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER,RT.sceneFBO);
    gl.readPixels(0,0,width,height,gl.RGBA,HAS_FLOAT?gl.FLOAT:gl.UNSIGNED_BYTE,data);
    const lit=[0,0];
    for(let i=0;i<width*height;i++)if(data[i*4]>(HAS_FLOAT?.025:12))lit[+(i%width>=width/2)]++;
    return {lit,draws:CampFirePass.stats.draws-prev};
  }
  const open=pixels(false),screen=pixels(true);
  const ext=gl.getExtension('EXT_disjoint_timer_query_webgl2');
  const timings={samplesPerPath:samples,available:!!ext,disjoint:0,baselineMs:[],fireMs:[]};
  if(samples && ext){
    const queries=[];
    for(let i=0;i<samples;i++)for(const fireOn of [i%2===0,i%2!==0]){
      clear(false);
      const q=gl.createQuery();gl.beginQuery(ext.TIME_ELAPSED_EXT,q);
      if(fireOn)CampFirePass.draw(false);else resolveSea(gl.COLOR_BUFFER_BIT);
      gl.endQuery(ext.TIME_ELAPSED_EXT);
      queries.push([q,fireOn]);gl.flush();
      if(i%8===7) await new Promise(r=>setTimeout(r,0));
    }
    const deadline=performance.now()+30000;
    try {
      while(!gl.getQueryParameter(queries.at(-1)[0],gl.QUERY_RESULT_AVAILABLE)){
        if(performance.now()>deadline || gl.isContextLost())throw Error('Camp fire timestamp timed out');
        await new Promise(r=>setTimeout(r,5));
      }
      if(gl.getParameter(ext.GPU_DISJOINT_EXT))timings.disjoint=queries.length;
      else for(const [q,on] of queries)(on?timings.fireMs:timings.baselineMs).push(gl.getQueryParameter(q,gl.QUERY_RESULT)/1e6);
    } finally {for(const [q] of queries)gl.deleteQuery(q);}
  }
  const stats={...CampFirePass.stats},side=CampFirePass.target.size;
  const live=CampLife.sample;
  const programs=[CampFirePass.volume.p,CampFirePass.composite.p],tex=CampFirePass.target.tex,fbo=CampFirePass.target.fbo;
  const prevDraws=CampFirePass.stats.draws;
  CampLife.sample=()=>({light:{intensity:0,coalHeat:0,smoke:0}});
  CampFirePass.draw(false);
  const coldKept=CampFirePass.stats.draws===prevDraws && gl.isTexture(tex) && programs.every(p=>gl.isProgram(p));
  CampFirePass.release();CampLife.sample=()=>null;
  const before=CampFirePass.stats.draws;
  CampFirePass.draw(false);
  let fallback;
  if(quality==='high'){
    const check=gl.checkFramebufferStatus.bind(gl);
    let attempts=0,partialTexture,partialFBO;
    gl.checkFramebufferStatus=()=>{
      attempts++;
      partialTexture=gl.getFramebufferAttachmentParameter(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.FRAMEBUFFER_ATTACHMENT_OBJECT_NAME);
      partialFBO=gl.getParameter(gl.FRAMEBUFFER_BINDING);
      return gl.FRAMEBUFFER_INCOMPLETE_ATTACHMENT;
    };
    try {
      CampLife.sample=live;clear(false);
      const first=CampFirePass.draw(false),second=CampFirePass.draw(false);
      fallback={attempts,active:!runtimeHalted,skipped:!first&&!second,programs:CampFirePass.stats.programs,
        restored:gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING)===(RT.ms || RT.sceneFBO),
        freed:!gl.isTexture(partialTexture)&&!gl.isFramebuffer(partialFBO)};
    } finally {gl.checkFramebufferStatus=check;CampFirePass.release();CampLife.sample=()=>null;}
  }
  return {quality,storage:COLOR_FORMAT_NAME,msaa:!!RT.ms,open,screen,stats,side,timings,wetCPU,
    after:CampFirePass.stats.targets,afterPrograms:CampFirePass.stats.programs,coldKept,
    fallback,freed:!gl.isTexture(tex) && !gl.isFramebuffer(fbo) && programs.every(p=>!gl.isProgram(p)),
    awayDraws:CampFirePass.stats.draws-before,error:gl.getError()};
}

async function main(){
  const samples=Number(process.env.CAMP_GPU_SAMPLES || 0),files=renderBuild(true);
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
        await page.waitForFunction(()=>window.GAME || document.documentElement.dataset.boot==='error',null,{timeout:120000});
        assert.ok(await page.evaluate(()=>!!window.GAME),await page.locator('#err').textContent());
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
