'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {createRequire}=require('node:module');
const {build,defaultRoot}=require('./preview.cjs');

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
  const before=n?.context.currentTime,head=window.abnerAuthor.playhead(),after=n?.context.currentTime;
  const timeAt=c=>r?Math.min(5.62,r.offset+Math.max(0,c-r.when)):null;
  return {rms,peak,clock:before,syncFrom:timeAt(before),syncTo:timeAt(after),
   active:active.size,rows:rows.map(r=>({...r})),contexts:window.observedAudioContexts.length,...head};
 };
}
async function installQuantumMeter(){
 // The check runs in the audio rendering thread so a slow CPU-rendered
 // Canvas frame cannot cause a measurement window to be missed.
 const ctx=window.observedAudioContexts[0],code=`
  class AbnerQuantumMeter extends AudioWorkletProcessor {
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
  registerProcessor('abner-quantum-meter',AbnerQuantumMeter);
 `;
 const source='data:application/javascript;charset=utf-8,'+encodeURIComponent(code);
 await ctx.audioWorklet.addModule(source);
 const node=new AudioWorkletNode(ctx,'abner-quantum-meter',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[1]});
 const records=[];
 node.port.onmessage=e=>records.push(...e.data);
 node.connect(ctx.destination); // meter outputs zeros; audible path remains direct.
 window.planingWorklet={ctx,node,records};
}

async function verify(root,out){
 const req=createRequire(path.join(root,'package.json'));
 const {chromium}=req('playwright-core');
 const {observeBrowserAudio}=req('./tools/observe-browser-audio.cjs');
 const html=path.join(out,'abner-foley.html'),buildReceipt=await build(root,html);
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,headless:true,
  args:['--disable-gpu','--disable-webgl','--disable-gpu-compositing','--disable-accelerated-2d-canvas','--no-sandbox']});
 const result={engine:browser.version(),build:buildReceipt,external:[],errors:[],cases:[]};
 try{
  const ctx=await browser.newContext({viewport:{width:1000,height:776},offline:true});
  const page=await ctx.newPage();
  await page.addInitScript(observeBrowserAudio);
  await page.addInitScript(tapBrowserAudio);
  await ctx.route(/^https?:/,r=>{result.external.push(r.request().url());return r.abort();});
  page.on('pageerror',e=>result.errors.push(String(e)));
  page.on('console',m=>{if(m.type()==='error')result.errors.push(m.text());});
  await page.goto(pathToFileURL(html).href);
  await page.waitForFunction(()=>!!window.abnerAuthor);
  const read=()=>page.evaluate(()=>window.readFoley());
  const play=()=>page.locator('#toggle').click();
  const sound=()=>page.locator('#foley').click();
  const scrub=t=>page.locator('#seek').fill(''+t);
  const seek=t=>page.evaluate(t=>window.abnerAuthor.seek(t,0),t);
  const at=t=>page.waitForFunction(t=>{const p=window.abnerAuthor.playhead();return p.seconds>=t;},t,{timeout:9000});
  function silent(actual){assert.ok(actual.rms<=1e-7,JSON.stringify(actual));}
  async function noTail(){
   await page.waitForTimeout(100);
   const s=await read();silent(s);assert.equal(s.active,0);return s;
  }
  async function gateAudio(){
   await page.waitForFunction(()=>window.abnerAuthor.playhead().master==='audio');
  }
  const start=await read();
  assert.equal(start.contexts,0);assert.equal(start.enabled,false);silent(start);
  await play();await at(.5);const stillMuted=await read();
  assert.equal(stillMuted.contexts,0);silent(stillMuted);await play();await seek(0);
  await sound();
  await page.waitForFunction(()=>window.observedAudioContexts[0]?.state==='running');
  await page.evaluate(installQuantumMeter);
  const idle=await read();silent(idle);assert.equal(idle.rows.length,0);assert.equal(idle.active,0);
  result.cases.push({name:'muted default and enabling while parked',contextDefault:start.contexts,sourcesAfterEnable:idle.rows.length});
  await play();await gateAudio();
  const observed=await page.evaluate(async()=>{
   let delta=0,concurrent=0,maxBracketWidth=0;
   while(window.abnerAuthor.playhead().running){
    const s=window.readFoley();concurrent=Math.max(concurrent,s.active);
    if(s.master==='audio'){
     delta=Math.max(delta,s.syncFrom-s.seconds,s.seconds-s.syncTo);
     maxBracketWidth=Math.max(maxBracketWidth,s.syncTo-s.syncFrom);
    }
    await new Promise(r=>setTimeout(r,17));
   }
   return {maxClockEscape:delta,maxBracketWidth,maximumLiveSources:concurrent};
  });
  const ended=await noTail();
  observed.windows=await page.evaluate(source=>{
   const windows=[[.07,.265],[.46,.99],[1.19,2.03],[2.32,2.81],[3.10,5.49]];
   const rows=windows.map(([lo,hi])=>({lo,hi,n:0,max:0,min:1,above:0}));
   for(const [frame,rms,n] of window.planingWorklet.records){
    const start=source.offset+frame/source.rate-source.when,end=start+n/source.rate;
    const r=rows.find(r=>start>=r.lo&&end<=r.hi);
    if(r){r.n++;r.max=Math.max(r.max,rms);r.min=Math.min(r.min,rms);if(rms>.003)r.above++;}
   }
   return rows;
  },ended.rows[0]);
  assert.equal(observed.maximumLiveSources,1);
  result.observed=observed;
  assert.ok(observed.maxClockEscape<.00001,JSON.stringify(observed));
  for(const [i,r] of observed.windows.entries()){
   assert.ok(r.n>=40,r.lo+' not measured on audio thread: '+r.n);
   if(i%2)assert.ok(r.above>=12&&r.max>.012,JSON.stringify(r));
   else assert.ok(r.max<=1e-7,JSON.stringify(r));
  }
  assert.equal(ended.rows[0].ended,true);
  assert.equal(ended.seconds,5.62);assert.equal(ended.running,false);
  result.cases.push({name:'audio clock matched, audio-thread windows and actual silent gaps',...observed,source:ended.rows[0]});
  await play();await at(.63);const playing=await read();
  assert.ok(playing.rms>.003&&playing.rows[1].offset<.034);
  assert.equal(playing.active,1);
  await play();
  const paused=await noTail();assert.equal(paused.running,false);assert.ok(paused.rows[1].stops===1&&paused.rows[1].ended);
  await scrub(.73);
  const afterScrub=await noTail();
  assert.equal(afterScrub.rows.length,2);assert.equal(afterScrub.seconds,.73);
  await play();await gateAudio();await at(.89);
  const resumed=await read();
  assert.ok(resumed.rms>.003);
  assert.ok(Math.abs(resumed.rows[2].offset-.73)<.041,'resume offset');
  assert.equal(resumed.active,1);
  result.cases.push({name:'replay restarts; pause stops; paused seek is silent; resume reads offset',replayOffset:playing.rows[1].offset,
   pausedRms:paused.rms,scrubRms:afterScrub.rms,resumeOffset:resumed.rows[2].offset});
  await scrub(1.62);
  const scrubDuring=await noTail();assert.equal(scrubDuring.running,false);assert.equal(scrubDuring.rows.length,3);
  await play();await gateAudio();await at(1.82);
  const gap=await read();silent(gap);assert.ok(Math.abs(gap.rows[3].offset-1.62)<.041);
  await at(2.48);
  const secondCut=await read();
  assert.ok(secondCut.rms>.003);
  await sound();
  const off=await noTail();
  assert.ok(off.seconds>secondCut.seconds&&off.running&&!off.enabled&&off.master==='wall');
  assert.equal(off.rows.length,4);
  result.cases.push({name:'scrub while running stops old source; return silent; muting does not pause picture',
   gapRms:gap.rms,secondCutRms:secondCut.rms,mutedRms:off.rms});
  // Capture the real button event, not the previous automation round trip.
  // Slow headless compositing can take many frames to dispatch a click.
  await page.evaluate(()=>document.querySelector('#foley').addEventListener('click',()=>{
   window.enableClicked=window.abnerAuthor.playhead();
  },{capture:true,once:true}));
  await sound();await gateAudio();
  const enabledDuring=await read(),click=await page.evaluate(()=>window.enableClicked);
  result.enabledDuring={started:enabledDuring.rows[4]?.offset,click};
  assert.equal(click.running,true);assert.equal(click.enabled,false);assert.equal(click.master,'wall');
  assert.ok(enabledDuring.rows[4].offset>=click.seconds-.003&&enabledDuring.rows[4].offset<click.seconds+.04,JSON.stringify(result.enabledDuring));
  await page.evaluate(()=>window.abnerAuthor.seek(4.39,21));
  const parked=await noTail();silent(parked);assert.equal(parked.rows.length,5);assert.equal(parked.seconds,4.39);
  result.cases.push({name:'enable during playback uses current offset and direct seek stops without touching hold sound',
   offset:enabledDuring.rows[4].offset,holdRms:parked.rms,holdIsSilent:true});
  assert.deepEqual(result.external,[]);assert.deepEqual(result.errors,[]);
  await ctx.close();
 }catch(e){
  result.failure=e.message;throw e;
 }finally{
  await browser.close();
  fs.writeFileSync(path.join(out,'foley-browser.json'),JSON.stringify(result,null,2)+'\n');
 }
 console.log(JSON.stringify(result,null,2));
}
const out=process.argv[2]?path.resolve(process.argv[2]):fs.mkdtempSync(path.join(os.tmpdir(),'abner-foley-'));
const flag=process.argv.indexOf('--game-root'),root=flag===-1?defaultRoot:path.resolve(process.argv[flag+1]);
verify(root,out).catch(e=>{console.error(e);process.exitCode=1;});
