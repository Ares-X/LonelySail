'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {pathToFileURL}=require('node:url'),{createRequire}=require('node:module');
const {build,digest,defaultRoot}=require('./preview.cjs');
function tap(){
 const Target=AudioBufferSourceNode.prototype,start=Target.start,stop=Target.stop,connect=AudioNode.prototype.connect;
 const active=new Set(),rows=[],meters=new WeakMap();
 Target.connect=function(to,...args){
  if(to===this.context.destination&&!meters.has(this)){
   const a=this.context.createAnalyser(),muted=this.context.createGain();
   a.fftSize=512;muted.gain.value=0;
   connect.call(this,a);connect.call(a,muted);connect.call(muted,to);meters.set(this,a);
   if(window.mabelMeter?.ctx===this.context)connect.call(this,window.mabelMeter.node);
  }
  return connect.call(this,to,...args);
 };
 Target.start=function(when,offset,span){
  const o={when,offset,span,rate:this.buffer.sampleRate,stopped:false,ended:false};
  rows.push(o);active.add(this);
  this.addEventListener('ended',()=>{active.delete(this);o.ended=true;},{once:true});
  window.latest={node:this,record:o};
  return start.call(this,when,offset,span);
 };
 Target.stop=function(...args){
  if(window.latest?.node===this)window.latest.record.stopped=true;
  active.delete(this);return stop.apply(this,args);
 };
 window.readMabelRub=()=>{
  const a=window.latest,ctx=a?.node.context,an=a&&meters.get(a.node),before=ctx?.currentTime;
  const real=window.mabelAuthor.playhead(),after=ctx?.currentTime,r=a?.record;
  let rms=0;
  if(an){const data=new Float32Array(an.fftSize);an.getFloatTimeDomainData(data);
   rms=Math.sqrt(data.reduce((v,p)=>v+p*p,0)/data.length);}
  const wall=t=>r?Math.min(MabelAuthor.duration,r.offset+Math.max(0,t-r.when)):null;
  return {...real,contexts:window.observedAudioContexts.length,nodes:active.size,rows:rows.map(o=>({...o})),
   rms,min:wall(before),max:wall(after)};
 };
}
async function meter(){
  const ctx=window.observedAudioContexts[0],source=`
class MabelMeter extends AudioWorkletProcessor{
 constructor(){super();this.batch=[];}
 process(input){
  const a=input[0]?.[0];let e=0,n=a?.length??128;
  if(a)for(const v of a)e+=v*v;
  this.batch.push([currentFrame,Math.sqrt(e/n),n]);
  if(this.batch.length===8){this.port.postMessage(this.batch);this.batch=[];}
  return true;
 }
}
registerProcessor('mabel-quantum-meter',MabelMeter);`;
  await ctx.audioWorklet.addModule('data:application/javascript;charset=utf-8,'+encodeURIComponent(source));
  const node=new AudioWorkletNode(ctx,'mabel-quantum-meter',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[1]}),records=[];
  node.port.onmessage=e=>records.push(...e.data);
  node.connect(ctx.destination); // output always zero; source remains connected directly
  window.mabelMeter={ctx,node,records};
}
async function verify(root,out){
 const requireBase=createRequire(path.join(root,'package.json'));
 const {chromium}=requireBase('playwright-core'),{observeBrowserAudio}=requireBase('./tools/observe-browser-audio.cjs');
 const html=path.join(out,'mabel.html'),built=await build(root,html);
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,headless:true,
  args:['--disable-gpu','--disable-webgl','--disable-accelerated-2d-canvas','--disable-gpu-compositing','--no-sandbox']});
 const proof={browser:browser.version(),build:built,requests:[],errors:[]};
 try{
  const ctx=await browser.newContext({offline:true,viewport:{width:1000,height:770}});
  await ctx.route(/^https?:/i,r=>{proof.requests.push(r.request().url());return r.abort();});
  const page=await ctx.newPage();page.on('pageerror',err=>proof.errors.push(err.message));
  page.on('console',m=>{if(m.type()==='error')proof.errors.push(m.text());});
  await page.addInitScript(observeBrowserAudio);await page.addInitScript(tap);
  await page.goto(pathToFileURL(html).href);await page.waitForFunction(()=>!!window.mabelAuthor);
  const read=()=>page.evaluate(()=>window.readMabelRub());
  const play=()=>page.locator('#toggle').click(),toggle=()=>page.locator('#rub').click(),seek=t=>page.locator('#seek').fill(String(t));
  const at=t=>page.waitForFunction(n=>window.mabelAuthor.playhead().seconds>=n,t,{timeout:10000});
  const audio=()=>page.waitForFunction(()=>window.mabelAuthor.playhead().master==='audio');
  const quiet=async()=>{await page.waitForTimeout(95);const q=await read();assert.equal(q.rms,0);return q;};
  assert.equal((await read()).contexts,0);assert.equal((await read()).enabled,false);
  await play();await at(4.54);assert.equal((await read()).contexts,0);await seek(0);
  await toggle();await page.waitForFunction(()=>window.observedAudioContexts[0]?.state==='running');
  assert.equal((await read()).rows.length,0);await page.evaluate(meter);
  await play();await audio();
  proof.monitor=await page.evaluate(async()=>{
   let delta=0,maxNodes=0;
   while(window.mabelAuthor.playhead().running){
    const s=window.readMabelRub();
    if(s.master==='audio')delta=Math.max(delta,s.min-s.seconds,s.seconds-s.max);
    maxNodes=Math.max(maxNodes,s.nodes);
    await new Promise(r=>setTimeout(r,16));
   }
   return {delta,maxNodes};
  });
  assert.ok(proof.monitor.delta<=1e-6);assert.equal(proof.monitor.maxNodes,1);
  const ended=await quiet();assert.ok(ended.rows[0].ended);assert.equal(ended.nodes,0);assert.equal(ended.seconds,5.76);
  proof.windows=await page.evaluate(r=>{
   const windows=[[.17,1.45],[1.62,2.10],[4.518,4.612],[2.20,3.40],[3.62,4.42],[4.72,5.67]].map(([a,b])=>({a,b,n:0,nonzero:0,peakRms:0}));
   const on=[];
   for(const [frame,rms,n] of window.mabelMeter.records){
    const l=r.offset+frame/r.rate-r.when,h=l+n/r.rate,w=windows.find(w=>l>=w.a&&h<=w.b);
    if(rms>1e-7)on.push([l,h]);
    if(w){w.n++;w.nonzero+=+(rms>1e-7);w.peakRms=Math.max(w.peakRms,rms);}
   }
   return {windows,first:on[0]?.[0],end:on.at(-1)?.[1],nonzero:on.length};
  },ended.rows[0]);
  const w=proof.windows;assert.ok(w.first>4.45&&w.end<4.69&&w.nonzero>49);
  for(const [i,q]of w.windows.entries()){
   assert.ok(q.n>=27,JSON.stringify(q));
   if(i===2)assert.ok(q.nonzero===q.n&&q.peakRms>.005&&q.peakRms<.026,JSON.stringify(q));
   else assert.equal(q.peakRms,0,JSON.stringify(q));
  }
  const png=()=>page.evaluate(()=>document.querySelector('canvas').toDataURL().split(',')[1]);
  const live=await png();await page.evaluate(()=>window.mabelAuthor.seek(5.76));assert.equal(live,await png());
  proof.endPNG=digest(Buffer.from(live,'base64'));
  await play();await audio();await at(.22);const replay=await read();assert.ok(replay.rows[1].offset<.04);
  await seek(4.11);const hold=await quiet();assert.equal(hold.nodes,0);assert.equal(hold.rows.length,2);
  await play();await audio();
  const hit=await page.evaluate(async()=>{
   while(window.mabelAuthor.playhead().seconds<4.19)await new Promise(r=>setTimeout(r,5));
   const s=window.readMabelRub();document.querySelector('#toggle').click();return s;
  });
  // The .19-second rub is shorter than worst-case canvas dispatch. Pause
  // before it and measure the originally scheduled rub window on the audio
  // thread, rather than assuming a JS analyser poll landed mid-rub.
  await page.waitForTimeout(525);
  const stopped=await quiet();assert.ok(hit.seconds<4.46);
  assert.ok(hit.rows[2].offset>4.09&&hit.rows[2].offset<4.22);
  assert.ok(stopped.rows[2].ended&&stopped.rows[2].stopped);assert.equal(stopped.nodes,0);assert.equal(stopped.running,false);
  const canceled=await page.evaluate(r=>{
   let blocks=0,peak=0;
   for(const [frame,rms,n] of window.mabelMeter.records){
    const a=r.offset+frame/r.rate-r.when,b=a+n/r.rate;
    if(a>=4.49&&b<=4.64){blocks++;peak=Math.max(peak,rms);}
   }
   return {blocks,peak};
  },stopped.rows[2]);
  assert.ok(canceled.blocks>=40,JSON.stringify(canceled));assert.equal(canceled.peak,0);
  await seek(4.90);
  const late=await quiet();assert.equal(late.rows.length,3);assert.equal(late.nodes,0);
  await play();await audio();await at(5.10);assert.equal((await read()).rms,0);
  await toggle();const muted=await quiet();assert.equal(muted.enabled,false);assert.equal(muted.nodes,0);assert.equal(muted.running,true);
  await seek(0);
  proof.controls={optionalDefault:true,pauseAt:hit.seconds,afterPauseRMS:stopped.rms,cancelledFutureRub:canceled,
   seekRMS:hold.rms,restartOffset:replay.rows[1].offset,resumeOffset:hit.rows[2].offset,afterTensionRMS:late.rms,mutedRMS:muted.rms};
  assert.deepEqual(proof.requests,[]);assert.deepEqual(proof.errors,[]);await ctx.close();
 }catch(e){proof.failure=e.message;throw e;}
 finally{await browser.close();fs.writeFileSync(path.join(out,'hemp-browser.json'),JSON.stringify(proof,null,2)+'\n');}
 console.log(JSON.stringify({engine:proof.browser,windows:proof.windows,controls:proof.controls,monitor:proof.monitor},null,2));
}
const output=process.argv[2],at=process.argv.indexOf('--game-root');
if(!output){console.error('node verify-hemp.cpu.cjs /output [--game-root path]');process.exit(2);}
verify(at<0?defaultRoot:path.resolve(process.argv[at+1]),path.resolve(output)).catch(e=>{console.error(e);process.exitCode=1;});
