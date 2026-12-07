'use strict';
// Matched production frames. The baseline skips only the new supplementary geometry.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright-core');
const root=path.resolve(__dirname,'..'),out=process.env.BREAKER_OUTPUT || path.join(root,'output','wave-lips');
const url=pathToFileURL(path.join(root,'lone_sail_v2.html')).href+'?test&scene=squall-passage&seed=132';
const frames=Number(process.env.BREAKER_FRAMES || 600),rounds=Number(process.env.BREAKER_ROUNDS || 3);
const warm=Number(process.env.BREAKER_WARMUP || 30);
const pct=(a,p)=>a.slice().sort((a,b)=>a-b)[Math.ceil(p*a.length)-1];
function summary(a){return a.length?{n:a.length,p50:pct(a,.5),p95:pct(a,.95),p99:pct(a,.99)}:null;}
function setup({angle,enabled}){
  Weather.init(OVR.find(p=>p.name==='风暴'));Weather.paused=true;Weather.hour=12.7;
  Waves.setSea(Weather.cur.wind,Weather.cur.swell,Weather.cur.chop,Weather.cur.ripple);GAME.warm(1.2);
  BreakerEvents.collect(Weather.cur,S.simT);
  const crest=BreakerEvents.events.slice(0,BreakerEvents.count).find(e=>e.col===137 && e.row===1601);
  if(!crest)throw Error('Reference storm front missing');
  const p=[];BreakerEvents.section(crest,.5,S.simT,p);
  const x=p[0]-Waves.originX,z=p[1]-Waves.originZ;
  const eyeX=x-crest.dx*15+crest.dz*15,eyeZ=z-crest.dz*15-crest.dx*15;
  Cam.mode=3;Cam.frameX=0;Cam.frameY=0;Cam.dbgFov=42;
  const floor=angle==='low'?.66:2.8;
  Cam.dbgPos=[eyeX,Math.max(floor,Waves.height(eyeX,eyeZ)+floor*.65),eyeZ];
  Cam.dbgTgt=[x,Waves.height(x,z)+.20,z];Cam.update(0);
  const submit=breakerLips.draw;
  window.showLips=on=>{breakerLips.draw=on?submit:function(){this.count=0;};};
  showLips(enabled);
  return {eye:Cam.pos,target:Cam.tgt,drawSize:[RT.w,RT.h],storm:Weather.cur.storm,wind:Weather.cur.wind,hs:Waves.Hs};
}
async function pageFor(browser,enabled,angle='side'){
 const page=await browser.newPage({viewport:{width:1280,height:720},deviceScaleFactor:1,offline:true});
 await page.addInitScript(()=>{localStorage.setItem('lone-sail.quality','1');});
 await page.goto(url);await page.waitForFunction(()=>window.GAME || document.documentElement.dataset.boot==='error');
 assert.ok(await page.evaluate(()=>!!window.GAME),await page.locator('#err').textContent());
 const pose=await page.evaluate(setup,{angle,enabled});assert.deepEqual(pose.drawSize,[1280,720]);
 return {page,pose};
}
async function cadence({frames,warm}){
  const raf=()=>new Promise(requestAnimationFrame),start=performance.now();
  while(performance.now()-start<warm*1000){await raf();GAME.render();}
  let last=await raf();const cpu=[],interval=[],drawn=[];
  for(let i=0;i<frames;i++){
    const t=performance.now(); GAME.step(1/60);GAME.render();cpu.push(performance.now()-t);
    drawn.push(breakerLips.count);const next=await raf();interval.push(next-last);last=next;
  }
  return {cpu,interval,drawn,gl:gl.getError()};
}
async function gpuCapture({frames,profile}){
 const ext=gl.getExtension('EXT_disjoint_timer_query_webgl2');
 if(!ext || !gl.getQuery(ext.TIME_ELAPSED_EXT,ext.QUERY_COUNTER_BITS_EXT))return {available:false};
 const all=[],sheet=[],spray=[];
 function query(bucket){const q=gl.createQuery();bucket.push(q);gl.beginQuery(ext.TIME_ELAPSED_EXT,q);}
 function end(){gl.endQuery(ext.TIME_ELAPSED_EXT);}
 const timer={active:false,begin(name){if(name==='breakerLips'||name==='breakerSpray'){query(name==='breakerLips'?sheet:spray);this.active=true;}},end(){if(this.active){end();this.active=false;}}};
 for(let i=0;i<30;i++){GAME.render();await new Promise(requestAnimationFrame);}
 for(let i=0;i<frames;i++){
   GAME.step(1/60);
   if(profile)GAME.render(null,timer);
   else{query(all);GAME.render();end();}
   if(i%15===14){gl.flush();await new Promise(requestAnimationFrame);}
 }
 gl.flush();
 const queries=[...all,...sheet,...spray],limit=performance.now()+30000;
 while(queries.some(q=>!gl.getQueryParameter(q,gl.QUERY_RESULT_AVAILABLE))){
   if(performance.now()>limit || gl.isContextLost())throw Error('GPU query timeout');
   await new Promise(r=>setTimeout(r,5));
 }
 const disjoint=gl.getParameter(ext.GPU_DISJOINT_EXT);
 function collect(bucket){return bucket.map(q=>{const ns=disjoint?null:gl.getQueryParameter(q,gl.QUERY_RESULT);gl.deleteQuery(q);return ns===null?null:ns/1e6;});}
 return {available:true,disjoint,all:collect(all),sheet:collect(sheet),spray:collect(spray),gl:gl.getError()};
}
async function visuals(browser){
 for(const angle of ['side','low']){
   const {page,pose}=await pageFor(browser,true,angle);
   try{
     await page.evaluate(async()=>{for(let i=0;i<40&&!breakerLips.mesh;i++){GAME.render();await new Promise(requestAnimationFrame);}});
     const steps=120,folder=path.join(out,angle);fs.mkdirSync(folder,{recursive:true});
     let best=0;const differences=[];
     for(let i=0;i<steps;i++){
       const result=await page.evaluate(best=>{
         const comparison=window.crestComparison ||= Object.assign(document.createElement('canvas'),{width:1280,height:360});
         const ctx=comparison.getContext('2d',{willReadFrequently:true});
         showLips(false);GAME.render();ctx.drawImage(canvas,0,0,640,360);
         showLips(true);GAME.render();ctx.drawImage(canvas,640,0,640,360);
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
           const snap=()=>canvas.toDataURL('image/png').split(',')[1];
           const lips=snap();showLips(false);GAME.render();pair=[snap(),lips];showLips(true);
         }
         for(let j=0;j<5;j++)GAME.step(1/60);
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
   const hardware=process.argv.includes('--gpu'),runs=[];
   for(let r=0;r<(hardware?1:rounds);r++)for(const mode of hardware?['baseline','lips','passes']:r%2?['lips','baseline']:['baseline','lips']){
     const enabled=mode!=='baseline',profile=mode==='passes';
     const {page,pose}=await pageFor(browser,enabled);
     let data;
     try{data=await page.evaluate(hardware?gpuCapture:cadence,{frames,profile,warm});}finally{await page.close();}
     if(data.gl!==undefined)assert.equal(data.gl,0);
     if(data.disjoint)throw Error('Disjoint timestamps');
     const aggregate={};
     for(const k of ['cpu','interval','all','sheet','spray'])if(data[k])aggregate[k]=summary(data[k]);
     runs.push({round:r+1,enabled,profile,pose,aggregate,data});
     fs.writeFileSync(path.join(out,hardware?'gpu.json':'cadence.json'),JSON.stringify({browser:browser.version(),warm,frames,runs}));
     console.log(enabled?'wave lips':'baseline',r+1,JSON.stringify(aggregate));
   }
 }finally{await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
