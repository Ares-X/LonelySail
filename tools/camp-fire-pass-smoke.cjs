'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {launchBrowser} = require('./browser.cjs');
const {webgpuArgs} = require('./webgpu/run.cjs');
const {installReadback} = require('./qa-readback.cjs');
const {qaGamePath} = require('./qa-build.cjs');

// Use the shipping programs, targets, quality tiers and colour encoding. A fixed fire pose and a known opaque
// half-plane (a depth image standing in for the resolved scene depth) isolate the volume pass.
async function exercise({quality,samples}) {
  const width=samples?1280:320,height=samples?720:180,profile=sailQA.renderProfiles[quality],device=sailQA.device;
  device.pushErrorScope('validation');
  let wetCPU;
  if(quality==='high'){
    sailQA.CampShore.active=true;sailQA.CampShore.player=sailQA.CampShore.camp.world(-2.1,3.2);sailQA.CampLife.enter(sailQA.CampShore.camp);sailQA.CampLife.pitch({u:0,v:0});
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
  const {RT,CampFirePass,Cam}=sailQA;
  sailQA.releaseSceneTargets(); sailQA.allocateSceneTargets(width,height,profile);
  const eye=[.62,1.15,2.25],target=[0,.50,0];
  Cam.pos=eye;Cam.dir=sailQA.norm3(target.map((v,i)=>v-eye[i]));
  Cam.view=sailQA.M4.lookAt(eye,target,[0,1,0]);
  Cam.proj=sailQA.M4.persp(.86,width/height,.15,60000);Cam.vp=sailQA.M4.mul(Cam.proj,Cam.view);
  const rotation=Cam.view.slice();rotation[12]=rotation[13]=rotation[14]=0;
  Cam.invVProt=sailQA.M4.inv(sailQA.M4.mul(Cam.proj,rotation));
  const show=fire=>Object.defineProperty(sailQA.CampShore,'fire',{value:fire,configurable:true});
  const input=sailQA.CampfireSimulation.burning(.66), lamp=sailQA.createFireIllumination('test');
  const fire=input.snapshot(17);lamp.update(17,.1,.18,fire);
  const burning={firePoint:[0,0,0],axes:[1,0,0,1],wood:sailQA.campBillets,fire,elapsed:17,weather:{windX:.1,windZ:.18},light:lamp.state};
  show(burning);
  // The fire reads the resolved scene depth: here an image that is empty (the far plane) or holds an opaque
  // wall (depth 0, nearest) over the left half.
  const depthImage=covered=>{
    const record=sailQA.makeTexture({label:covered?'camp fire test wall':'camp fire test open',size:[width,height],format:'depth16unorm',filter:{}});
    const depth=new Uint16Array(width*height).fill(65535);
    if(covered)for(let y=0;y<height;y++)depth.fill(0,y*width,y*width+width/2);
    device.queue.writeTexture({texture:record.texture},depth,{bytesPerRow:width*2},[width,height]);
    return record;
  };
  const depths={false:depthImage(false),true:depthImage(true)}, sceneDepth=RT.sceneDepth;
  const clear=()=>{sailQA.beginPass(RT.sceneFBO,{clear:[0,0,0,1],depth:1,label:'camp fire test clear'});sailQA.endPass();};
  async function pixels(covered) {
    RT.sceneDepth=depths[covered];
    const plan=CampFirePass.plan();
    if(!plan)throw Error('Fire failed to resolve');
    const prev=CampFirePass.stats.draws;
    sailQA.withCommands(()=>{clear();CampFirePass.draw(plan);});
    const data=await readTexture(RT.sceneTex,0,0,width,height);
    const lit=[0,0];
    for(let i=0;i<width*height;i++)if(data[i*4]>.025)lit[+(i%width>=width/2)]++;
    return {lit,draws:CampFirePass.stats.draws-prev};
  }
  let open,screen,timings;
  try {
    open=await pixels(false);screen=await pixels(true);
    timings={samplesPerPath:samples,available:sailQA.canTimeFrames,fireFrameMs:[]};
    if(samples && sailQA.canTimeFrames){
      RT.sceneDepth=depths[false];
      const plan=CampFirePass.plan();
      // A frame is the clear and the fire's two passes; a clear alone has no time worth reading.
      for(let i=0;i<samples;i++){
        const timed=sailQA.timeNextFrame();
        sailQA.beginCommands();clear();CampFirePass.draw(plan);sailQA.submitCommands();
        timings.fireFrameMs.push((await timed).seconds*1000);
      }
    }
  } finally {RT.sceneDepth=sceneDepth;for(const record of Object.values(depths))record.texture.destroy();}
  const stats={...CampFirePass.stats},side=CampFirePass.target.size;
  const tex=CampFirePass.target.tex, volume=CampFirePass.target;
  // A destroyed texture fails the submission that uses it.
  const usable=async record=>{
    const readback=device.createBuffer({size:256,usage:GPUBufferUsage.COPY_DST});
    device.pushErrorScope('validation');
    const encoder=device.createCommandEncoder();
    encoder.copyTextureToBuffer({texture:record.texture},{buffer:readback},[1,1]);
    device.queue.submit([encoder.finish()]);
    const error=await device.popErrorScope();
    readback.destroy();
    return !error;
  };
  const prevDraws=CampFirePass.stats.draws;
  show({light:{intensity:0,coalHeat:0,smoke:0}});
  const coldKept=CampFirePass.plan()===null && CampFirePass.stats.draws===prevDraws && CampFirePass.target===volume && await usable(tex);
  CampFirePass.release();show(null);
  const before=CampFirePass.stats.draws;
  const away=CampFirePass.plan();
  const result={quality,msaa:!!RT.ms,open,screen,stats,side,timings,wetCPU,
    after:CampFirePass.stats.targets,coldKept,away,
    freed:CampFirePass.target===null && !await usable(tex),
    awayDraws:CampFirePass.stats.draws-before,fault:null};
  show(burning);
  await device.queue.onSubmittedWorkDone();
  result.fault=(await device.popErrorScope())?.message??null;
  show(null);
  return result;
}

async function main(){
  const samples=Number(process.env.CAMP_GPU_SAMPLES || 0);
  assert.ok(Number.isSafeInteger(samples) && samples>=0 && samples<=300);
  const browser=await launchBrowser({args:webgpuArgs()});
  try {
    const page=await browser.newPage({viewport:{width:640,height:360}});
    try {
      const errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      await installReadback(page);
      await page.goto(pathToFileURL(path.resolve(process.argv[2] || qaGamePath())).href+'?test&seed=154',{waitUntil:'domcontentloaded'});
      await page.waitForFunction(()=>window.sailQA?.rendererReady || document.documentElement.dataset.boot==='error',null,{timeout:120000});
      assert.ok(await page.evaluate(()=>!!window.sailQA?.rendererReady),await page.locator('#err').textContent());
      for(const [quality,steps] of [['high',40],['medium',24],['low',12]]){
        const r=await page.evaluate(exercise,{quality,samples});
        assert.equal(r.fault,null);assert.equal(r.stats.lastSteps,steps);assert.equal(r.stats.targets,1);
        assert.ok(r.side<=768);assert.equal(r.after,0);assert.equal(r.awayDraws,0);
        assert.equal(r.away,null);assert.ok(r.coldKept && r.freed);
        assert.equal(r.open.draws,2);assert.equal(r.screen.draws,2);
        assert.ok(r.open.lit.every(n=>n>=15),JSON.stringify(r.open));
        assert.ok(r.screen.lit[0]<=r.open.lit[0]*.04,'Fire leaked through opaque depth');
        assert.ok(r.screen.lit[1]>=r.open.lit[1]*.93,'Opaque left half hid the open right half');
        if(quality==='low')assert.equal(r.msaa,false);
        console.log(JSON.stringify(r));
      }
      assert.deepEqual(errors,[]);
    } finally {await page.close();}
  } finally {await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
