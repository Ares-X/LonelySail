'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {createRequire}=require('node:module');
const {build,digest,defaultRoot}=require('./preview.cjs');

// A silent parallel analyser taps the real source scheduled into the normal
// destination path. No replacement clock, synthetic test signal or playback mock.
function tapBrowserAudio(){
 const Source=AudioBufferSourceNode.prototype,connect=AudioNode.prototype.connect,
   start=Source.start,stop=Source.stop,rows=[],active=new Set();
 const probes=new WeakMap();
 Source.connect=function(target,...args){
  if(target===this.context.destination&&!probes.has(this)){
   const a=this.context.createAnalyser(),silence=this.context.createGain();a.fftSize=512;silence.gain.value=0;
   connect.call(this,a);connect.call(a,silence);connect.call(silence,target);
   probes.set(this,a);
   if(window.planingWorklet?.ctx===this.context)connect.call(this,window.planingWorklet.node);
  }
  return connect.call(this,target,...args);
 };
 Source.start=function(when,offset,span){
  const row={when,offset,span,rate:this.buffer.sampleRate,startClock:this.context.currentTime,
    graph:this.context.state,stops:0,ended:false};
  rows.push(row);active.add(this);
  this.addEventListener('ended',()=>{row.ended=true;active.delete(this);},{once:true});
  const out=start.call(this,when,offset,span);
  window.lastFoley={node:this,row};
  return out;
 };
 Source.stop=function(...args){
  if(window.lastFoley?.node===this)window.lastFoley.row.stops++;
  active.delete(this);
  return stop.apply(this,args);
 };
 window.readFoley=()=>{
  let rms=0,peak=0;
  const n=window.lastFoley?.node,r=window.lastFoley?.row;
  if(n&&r){
   const a=probes.get(n),w=new Float32Array(a.fftSize);a.getFloatTimeDomainData(w);
   for(const v of w){rms+=v*v;peak=Math.max(peak,Math.abs(v));}
   rms=Math.sqrt(rms/w.length);
  }
  // currentTime can advance on the audio thread between JS reads. Bracket the
  // visual clock read with real AudioContext ticks; test outside-bracket drift,
  // not simultaneous equality of two separately timed reads.
  const before=n?.context.currentTime,head=window.hattieAuthor.playhead(),after=n?.context.currentTime;
  const timeAt=c=>r?Math.min(4.42,r.offset+Math.max(0,c-r.when)):null;
  return {rms,peak,clock:before,syncFrom:timeAt(before),syncTo:timeAt(after),
   active:active.size,rows:rows.map(r=>({...r})),contexts:window.observedAudioContexts.length,...head};
 };
}
async function installQuantumMeter(){
 // The check runs in the audio rendering thread so a slow CPU-rendered
 // Canvas frame cannot cause a measurement window to be missed.
 const ctx=window.observedAudioContexts[0],code=`
  class HattieQuantumMeter extends AudioWorkletProcessor {
   constructor(){super();this.pending=[];}
   process(inputs){
    const a=inputs[0]?.[0];
    let energy=0,n=a?.length??128;
    if(a)for(const v of a)energy+=v*v;
    this.pending.push([currentFrame,Math.sqrt(energy/n),n]);
    if(this.pending.length===8){this.port.postMessage(this.pending);this.pending=[];}
    return true;
   }
  }
  registerProcessor('hattie-quantum-meter',HattieQuantumMeter);
 `;
 const source='data:application/javascript;charset=utf-8,'+encodeURIComponent(code);
 await ctx.audioWorklet.addModule(source);
 const node=new AudioWorkletNode(ctx,'hattie-quantum-meter',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[1]});
 const records=[];
 node.port.onmessage=e=>records.push(...e.data);
 node.connect(ctx.destination); // meter outputs zeros; audible path remains direct.
 window.planingWorklet={ctx,node,records};
}

async function verify(root,out){
 const req=createRequire(path.join(root,'package.json'));
 const {chromium}=req('playwright-core');
 const {observeBrowserAudio}=req('./tools/observe-browser-audio.cjs');
 const file=path.join(out,'hattie.html'),compiled=await build(root,file);
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,headless:true,args:[
   '--disable-gpu','--disable-webgl','--disable-gpu-compositing','--disable-accelerated-2d-canvas','--no-sandbox']});
 const proof={engine:browser.version(),compiled,external:[],errors:[],controls:[]};
 try{
  const ctx=await browser.newContext({viewport:{width:1000,height:741},offline:true});
  await ctx.route(/^https?:/,r=>{proof.external.push(r.request().url());return r.abort();});
  const page=await ctx.newPage();
  page.on('pageerror',e=>proof.errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')proof.errors.push(m.text());});
  await page.addInitScript(observeBrowserAudio);await page.addInitScript(tapBrowserAudio);
  await page.goto(pathToFileURL(file).href);await page.waitForFunction(()=>!!window.hattieAuthor);
  const read=()=>page.evaluate(()=>window.readFoley()),play=()=>page.locator('#toggle').click(),
    toggle=()=>page.locator('#cloth').click(),seek=t=>page.locator('#seek').fill(''+t);
  const time=t=>page.waitForFunction(x=>window.hattieAuthor.playhead().seconds>=x,t,{timeout:8000});
  const audioClock=()=>page.waitForFunction(()=>window.hattieAuthor.playhead().master==='audio');
  async function quiet(){
   await page.waitForTimeout(110);
   const r=await read();assert.equal(r.rms,0);return r;
  }
  const idle=await read();assert.equal(idle.contexts,0);assert.equal(idle.enabled,false);
  await play();await time(1.32);
  assert.equal((await read()).contexts,0);
  await seek(0);
  await toggle();await page.waitForFunction(()=>window.observedAudioContexts[0]?.state==='running');
  await page.evaluate(installQuantumMeter);
  assert.equal((await read()).rows.length,0);
  await play();await audioClock();
  const monitor=await page.evaluate(async()=>{
   let delta=0,max=0;
   while(window.hattieAuthor.playhead().running){
    const a=window.readFoley();max=Math.max(max,a.active);
    if(a.master==='audio')delta=Math.max(delta,a.syncFrom-a.seconds,a.seconds-a.syncTo);
    await new Promise(r=>setTimeout(r,19));
   }
   return {maxOutsideClockBracket:delta,maximumActiveSources:max};
  });
  const tail=await quiet();assert.equal(tail.active,0);assert.equal(tail.seconds,4.42);assert.ok(tail.rows[0].ended);
  const windows=await page.evaluate(source=>{
   const ranges=[[.24,1.13],[1.28,1.46],[1.61,2.72],[3.03,4.30]];
   const windows=ranges.map(([a,b])=>({a,b,n:0,nonzero:0,maxRms:0}));
   for(const [frame,rms,n] of window.planingWorklet.records){
    const a=source.offset+frame/source.rate-source.when,b=a+n/source.rate;
    const q=windows.find(r=>a>=r.a&&b<=r.b);
    if(q){q.n++;q.maxRms=Math.max(q.maxRms,rms);if(rms>1e-7)q.nonzero++;}
   }
   return windows;
  },tail.rows[0]);
  proof.fullPlayback={monitor,windows,source:tail.rows[0]};
  assert.ok(monitor.maxOutsideClockBracket<=1e-6);assert.equal(monitor.maximumActiveSources,1);
  for(const [i,q] of windows.entries()){
   assert.ok(q.n>=40,JSON.stringify(q));
   if(i===1)assert.ok(q.nonzero>38&&q.maxRms>.008,JSON.stringify(q));
   else assert.equal(q.maxRms,0,JSON.stringify(q));
  }
  const ended=Buffer.from(await page.evaluate(()=>document.querySelector('canvas').toDataURL().split(',')[1]),'base64');
  await page.evaluate(()=>window.hattieAuthor.seek(4.42,0));
  const direct=Buffer.from(await page.evaluate(()=>document.querySelector('canvas').toDataURL().split(',')[1]),'base64');
  assert.deepEqual(ended,direct);proof.fullPlayback.lastFrame=digest(ended);
  await play();await audioClock();await time(.27);
  const replay=await read();assert.ok(replay.rows[1].offset<.028);
  await seek(1.22);const afterScrub=await quiet();assert.equal(afterScrub.rows.length,2);assert.equal(afterScrub.running,false);assert.equal(afterScrub.active,0);
  await play();await audioClock();
  // Deliberately invoke the real button handler inside the short rub before
  // automation round-trip delay can move it past the rubbing interval.
  const pause=await page.evaluate(async()=>{
   while(window.hattieAuthor.playhead().seconds<1.36)await new Promise(r=>setTimeout(r,4));
   const s=window.readFoley();document.querySelector('#toggle').click();return s;
  });
  assert.ok(pause.seconds>=1.36&&pause.seconds<1.50&&pause.rows[2].offset>1.20&&pause.rows[2].offset<1.27,JSON.stringify(pause));
  assert.ok(pause.rms>.003,JSON.stringify(pause));
  const paused=await quiet();assert.equal(paused.running,false);assert.equal(paused.active,0);
  assert.equal(paused.rows[2].stops,1);assert.ok(paused.rows[2].ended);
  await seek(2.05);const held=await quiet();
  assert.equal(held.rows.length,3);assert.equal(held.seconds,2.05);assert.equal(held.active,0);
  await play();await audioClock();await time(2.25);const duringHold=await read();assert.equal(duringHold.rms,0);
  assert.ok(duringHold.rows[3].offset>2.025&&duringHold.rows[3].offset<2.087);
  const beforeToggle=duringHold.seconds;await toggle();const muted=await quiet();
  assert.ok(muted.seconds>beforeToggle);assert.equal(muted.running,true);assert.equal(muted.enabled,false);assert.equal(muted.active,0);
  await seek(3.4);
  proof.controls=[{replayOffset:replay.rows[1].offset,pausedAt:pause.seconds,pauseBeforeRms:pause.rms,
   pauseAfterRms:paused.rms,seekRms:held.rms,resumeOffset:pause.rows[2].offset,holdReplayRms:duringHold.rms,toggleOffRms:muted.rms}];
  assert.deepEqual(proof.errors,[]);assert.deepEqual(proof.external,[]);
  await ctx.close();
 }catch(e){proof.failure=e.message;throw e;}
 finally{await browser.close();fs.writeFileSync(path.join(out,'cloth-browser.json'),JSON.stringify(proof,null,2)+'\n');}
 console.log(JSON.stringify({proof:proof.fullPlayback,controls:proof.controls,errors:proof.errors,external:proof.external},null,2));
}
const out=process.argv[2]?path.resolve(process.argv[2]):fs.mkdtempSync(path.join(os.tmpdir(),'hattie-cloth-'));
const flag=process.argv.indexOf('--game-root'),root=flag===-1?defaultRoot:path.resolve(process.argv[flag+1]);
verify(root,out).catch(e=>{console.error(e);process.exitCode=1;});
