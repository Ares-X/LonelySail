'use strict';
const {qaGamePath} = require('./qa-build.cjs');
// Matched production frames. The baseline skips only the new supplementary geometry.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright-core');
const root=path.resolve(__dirname,'..'),out=process.env.BREAKER_OUTPUT || path.join(root,'output','wave-lips');
const url=pathToFileURL(qaGamePath()).href+'?test&scene=squall-passage&seed=132';
const frames=Number(process.env.BREAKER_FRAMES || 600),rounds=Number(process.env.BREAKER_ROUNDS || 3);
const warm=Number(process.env.BREAKER_WARMUP || 30);
const pct=(a,p)=>a.slice().sort((a,b)=>a-b)[Math.ceil(p*a.length)-1];
function summary(a){return a.length?{n:a.length,p50:pct(a,.5),p95:pct(a,.95),p99:pct(a,.99)}:null;}
function setup({angle,enabled}){
  sailQA.Weather.init(sailQA.OVR.find(p=>p.name==='风暴'));sailQA.Weather.paused=true;sailQA.Weather.hour=12.7;
  sailQA.Waves.setSea(sailQA.Weather.cur.wind,sailQA.Weather.cur.swell,sailQA.Weather.cur.chop,sailQA.Weather.cur.ripple);sailQA.warm(1.2);
  sailQA.BreakerEvents.collect(sailQA.Weather.cur,sailQA.S.simT);
  const crest=sailQA.BreakerEvents.events.slice(0,sailQA.BreakerEvents.count).find(e=>e.col===137 && e.row===1601);
  if(!crest)throw Error('Reference storm front missing');
  const p=[];sailQA.BreakerEvents.section(crest,.5,sailQA.S.simT,p);
  const x=p[0]-sailQA.Waves.originX,z=p[1]-sailQA.Waves.originZ;
  const eyeX=x-crest.dx*15+crest.dz*15,eyeZ=z-crest.dz*15-crest.dx*15;
  sailQA.Cam.mode=3;sailQA.Cam.frameX=0;sailQA.Cam.frameY=0;sailQA.Cam.dbgFov=42;
  const floor=angle==='low'?.66:2.8;
  sailQA.Cam.dbgPos=[eyeX,Math.max(floor,sailQA.Waves.height(eyeX,eyeZ)+floor*.65),eyeZ];
  sailQA.Cam.dbgTgt=[x,sailQA.Waves.height(x,z)+.20,z];sailQA.Cam.update(0);
  const submit=sailQA.breakerLips.draw;
  window.showLips=on=>{sailQA.breakerLips.draw=on?submit:function(){this.count=0;};};
  showLips(enabled);
  const driver=sailQA.gl.getExtension('WEBGL_debug_renderer_info');
  return {eye:sailQA.Cam.pos,target:sailQA.Cam.tgt,renderer:driver?sailQA.gl.getParameter(driver.UNMASKED_RENDERER_WEBGL):null,
    sectors:sailQA.RT.profile.sectors,auto:sailQA.RenderResolution.automatic,drawSize:[sailQA.RT.w,sailQA.RT.h],storm:sailQA.Weather.cur.storm,wind:sailQA.Weather.cur.wind,hs:sailQA.Waves.Hs};
}
async function pageFor(browser,enabled,angle='side',existing){
 const page=existing || await browser.newPage({viewport:{width:1280,height:720},deviceScaleFactor:1,offline:true});
 if(existing)await page.reload();
 else{
   await page.addInitScript(()=>{localStorage.setItem('lone-sail.quality','1');});
   await page.goto(url);
 }
 await page.waitForFunction(()=>window.sailQA?.rendererReady || document.documentElement.dataset.boot==='error');
 assert.ok(await page.evaluate(()=>!!window.sailQA?.rendererReady),await page.locator('#err').textContent());
 const pose=await page.evaluate(setup,{angle,enabled});assert.deepEqual(pose.drawSize,[1280,720]);assert.equal(pose.auto,false);assert.equal(pose.sectors,320);
 return {page,pose};
}
async function cadence({frames,warm}){
  const raf=()=>new Promise(requestAnimationFrame),start=performance.now();
  while(performance.now()-start<warm*1000){await raf();sailQA.render();}
  let last=await raf();const cpu=[],interval=[],drawn=[];
  for(let i=0;i<frames;i++){
    const t=performance.now(); sailQA.step(1/60);sailQA.render();cpu.push(performance.now()-t);
    drawn.push(sailQA.breakerLips.count);const next=await raf();interval.push(next-last);last=next;
  }
  return {cpu,interval,drawn,gl:sailQA.gl.getError()};
}
async function gpuCapture({frames,warm,samples}){
 const ext=sailQA.gl.getExtension('EXT_disjoint_timer_query_webgl2');
 const bits=ext && sailQA.gl.getQuery(ext.TIME_ELAPSED_EXT,ext.QUERY_COUNTER_BITS_EXT);
 if(!bits)return {available:false};
 const pause=()=>new Promise(resolve=>setTimeout(resolve,2));
 async function drain(){
   const sync=sailQA.gl.fenceSync(sailQA.gl.SYNC_GPU_COMMANDS_COMPLETE,0);
   const deadline=performance.now()+10000;
   try{
     sailQA.gl.flush();
     while(true){
       const status=sailQA.gl.clientWaitSync(sync,0,0);
       if(status===sailQA.gl.ALREADY_SIGNALED || status===sailQA.gl.CONDITION_SATISFIED)return;
       if(status===sailQA.gl.WAIT_FAILED || sailQA.gl.isContextLost() || performance.now()>deadline)throw Error('GPU fence failed');
       await pause();
     }
   }finally{sailQA.gl.deleteSync(sync);}
 }
 async function measure(draw,batch=1){
   // Isolate command buffers on Metal. Pipelined timer queries on this driver
   // can cover neighbouring submissions and even exceed the observed wall time.
   await drain();
   const q=sailQA.gl.createQuery(),deadline=performance.now()+10000;
   try{
     sailQA.gl.beginQuery(ext.TIME_ELAPSED_EXT,q);
     try{for(let i=0;i<batch;i++)draw();}finally{sailQA.gl.endQuery(ext.TIME_ELAPSED_EXT);}
     sailQA.gl.flush();
     while(!sailQA.gl.getQueryParameter(q,sailQA.gl.QUERY_RESULT_AVAILABLE)){
       if(performance.now()>deadline || sailQA.gl.isContextLost())throw Error('GPU timer failed');
       await pause();
     }
     if(sailQA.gl.getParameter(ext.GPU_DISJOINT_EXT))throw Error('Disjoint timer sample');
     return sailQA.gl.getQueryParameter(q,sailQA.gl.QUERY_RESULT)/(1e6*batch);
   }finally{sailQA.gl.deleteQuery(q);}
 }
 const result={available:true,bits,disjoint:false,baseline:[],lips:[],sheet:[],spray:[],batch:16};
 const start=performance.now();
 while(performance.now()-start<warm*1000){sailQA.render();await new Promise(requestAnimationFrame);}
 let step=0;
 for(let i=0;i<samples;i++){
   const target=Math.round((i+1)*frames/samples);
   while(step<target){sailQA.step(1/60);step++;}
   for(const enabled of i%2?[true,false]:[false,true]){
     showLips(enabled);
     result[enabled?'lips':'baseline'].push(await measure(()=>sailQA.render()));
   }
   showLips(true);
   const targets={};
   sailQA.render(null,{begin(name){
     if(name==='breakerLips' || name==='breakerSpray')
       targets[name]=sailQA.gl.getParameter(sailQA.gl.DRAW_FRAMEBUFFER_BINDING);
   },end(){}});
   if(!targets.breakerLips)continue;
   if(!targets.breakerSpray)throw Error('Missing matching spray draw');
   // Keep the frame's original colour/depth attachments, MSAA and wave phase.
   // A batch amortizes the timer and tile load/store. Both real draws keep depth read-only.
   const prepare=fbo=>{
     sailQA.gl.bindFramebuffer(sailQA.gl.FRAMEBUFFER,fbo);sailQA.gl.viewport(0,0,sailQA.RT.w,sailQA.RT.h);
     sailQA.gl.enable(sailQA.gl.DEPTH_TEST);sailQA.gl.depthFunc(sailQA.gl.LEQUAL);sailQA.gl.depthMask(false);sailQA.gl.disable(sailQA.gl.CULL_FACE);
   };
   prepare(targets.breakerLips);
   result.sheet.push(await measure(()=>sailQA.breakerLips.draw(sailQA.Weather.cur,sailQA.oceanGridCenter),result.batch));
   prepare(targets.breakerSpray);
   result.spray.push(await measure(()=>sailQA.breakerLips.drawSpray(sailQA.Weather.cur),result.batch));
 }
 result.gl=sailQA.gl.getError();
 return result;
}
async function visuals(browser){
 for(const angle of ['side','low']){
   const {page,pose}=await pageFor(browser,true,angle);
   try{
     await page.evaluate(async()=>{for(let i=0;i<40&&!sailQA.breakerLips.mesh;i++){sailQA.render();await new Promise(requestAnimationFrame);}});
     const steps=120,folder=path.join(out,angle);fs.mkdirSync(folder,{recursive:true});
     let best=0;const differences=[];
     for(let i=0;i<steps;i++){
       const result=await page.evaluate(best=>{
         const comparison=window.crestComparison ||= Object.assign(document.createElement('canvas'),{width:1280,height:360});
         const ctx=comparison.getContext('2d',{willReadFrequently:true});
         showLips(false);sailQA.render();ctx.drawImage(sailQA.canvas,0,0,640,360);
         showLips(true);sailQA.render();ctx.drawImage(sailQA.canvas,640,0,640,360);
         const pix=ctx.getImageData(0,0,1280,360).data;
         let changed=0,peak=0;
         for(let y=0;y<360;y++)for(let x=0;x<640;x++){
           const k=(y*1280+x)*4,j=k+640*4;
           const d=Math.max(Math.abs(pix[k]-pix[j]),Math.abs(pix[k+1]-pix[j+1]),Math.abs(pix[k+2]-pix[j+2]));
           if(d>=5)changed++;peak=Math.max(peak,d);
         }
         const frame=comparison.toDataURL('image/jpeg',.93).split(',')[1];
         let pair;
         if(changed>best){
           const snap=()=>sailQA.canvas.toDataURL('image/png').split(',')[1];
           const lips=snap();showLips(false);sailQA.render();pair=[snap(),lips];showLips(true);
         }
         for(let j=0;j<5;j++)sailQA.step(1/60);
         return {frame,pair,changed,peak};
       },best);
       differences.push([result.changed,result.peak]);
       fs.writeFileSync(path.join(folder,'clip-'+String(i).padStart(3,'0')+'.jpg'),Buffer.from(result.frame,'base64'));
       if(result.pair){best=result.changed;for(const [j,name] of ['base','lips'].entries())fs.writeFileSync(path.join(folder,name+'.png'),Buffer.from(result.pair[j],'base64'));}
     }
     require('node:child_process').execFileSync('ffmpeg',['-loglevel','error','-y','-framerate','12','-i',path.join(folder,'clip-%03d.jpg'),'-c:v','libx264','-pix_fmt','yuv420p','-crf','17',path.join(folder,'comparison.mp4')]);
     assert.ok(best>6,'Neither view showed a visible crest');
     fs.writeFileSync(path.join(folder,'differences.json'),JSON.stringify(differences));
     fs.writeFileSync(path.join(folder,'view.json'),JSON.stringify(pose));
   }finally{await page.close();}
 }
}
async function main(){
 fs.mkdirSync(out,{recursive:true});
 const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',headless:true,args:process.platform==='darwin'?['--use-angle=metal']:[]});
 try{
   if(process.argv.includes('--visual')){await visuals(browser);return;}
   if(process.argv.includes('--gpu')){
     const samples=Math.min(frames,Number(process.env.BREAKER_GPU_SAMPLES || 96));
     const {page,pose}=await pageFor(browser,true),data=await page.evaluate(gpuCapture,{frames,warm,samples});
     const aggregate={};
     if(data.available){
       assert.equal(data.gl,0);assert.equal(data.disjoint,false);
       assert.equal(data.baseline.length,samples);assert.equal(data.lips.length,samples);
       assert.ok(data.sheet.length && data.sheet.length===data.spray.length);
       data.passes=data.sheet.map((x,i)=>x+data.spray[i]);
       for(const key of ['baseline','lips','sheet','spray','passes'])aggregate[key]=summary(data[key]);
     }
     console.log(JSON.stringify(aggregate));
     fs.writeFileSync(path.join(out,'gpu.json'),JSON.stringify({browser:browser.version(),warm,frames,pose,aggregate,data}));
     return;
   }
   const runs=[];
   let activePage;
   for(let r=0;r<rounds;r++)for(const enabled of r%2?[true,false]:[false,true]){
     const {page,pose}=await pageFor(browser,enabled,'side',activePage);
     activePage=page;
     const data=await page.evaluate(cadence,{frames,warm});
     if(data.gl!==undefined)assert.equal(data.gl,0);
     const aggregate={};
     for(const k of ['cpu','interval'])if(data[k])aggregate[k]=summary(data[k]);
     runs.push({round:r+1,enabled,pose,aggregate,data});
     fs.writeFileSync(path.join(out,'cadence.json'),JSON.stringify({browser:browser.version(),warm,frames,runs}));
     console.log(enabled?'wave lips':'baseline',r+1,JSON.stringify(aggregate));
   }
 }finally{await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
