'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright-core');

async function main(){
  const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL || 'chrome',headless:true,
    args:process.platform==='darwin'?['--use-angle=metal']:[]});
  try{
    const context=await browser.newContext({offline:true,viewport:{width:800,height:560}});
    const page=await context.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(()=>{
      window.campAudioContexts=0;
      const Native=window.AudioContext;
      window.AudioContext=new Proxy(Native,{construct(target,args){
        window.campAudioContexts++;
        return Reflect.construct(target,args);
      }});
    });
    const file=path.resolve(process.argv[2] || path.join(__dirname,'..','lone_sail_v2.html'));
    await page.goto(pathToFileURL(file).href+'?test&nostart&seed=163');
    await page.waitForFunction(()=>window.GAME);
    assert.equal(await page.evaluate(()=>window.campAudioContexts),0);
    await page.evaluate(()=>{
      // Freeze the camera and drive the real fire simulation and 25 Hz mix
      // deterministically. Camp-voyage covers walking and boarding from the helm.
      const fire=new CampfireSimulation('steady'), glow=createFireIllumination('test-pines');
      const frame={visit:1,elapsed:0,firePoint:[1,.15,-2],weather:{rain:0},listener:{roof:0},light:glow.state};
      const fixture=window.audioCamp={fire,frame,ashore:true};
      CampLife.sample=()=>fixture.ashore?frame:null;
      Cam.pos=[0,1.3,0]; Cam.view=M4.lookAt(Cam.pos,[0,1.3,-1],[0,1,0]);
      fixture.step=(dt=.05)=>{
        frame.elapsed+=dt;
        fire.advance(dt,frame.elapsed); frame.fire=fire.snapshot(frame.elapsed);
        glow.update(frame.elapsed,.25,.1,frame.fire);
        Snd.update(dt,{waveH:.35,wind:2,gust:1,rain:frame.weather.rain,vy:0,rv:0,slam:0,shore:10});
      };
      fire.addWood(0); fixture.step(); // event before the real audio gesture
      window.trackCampNodes=new Set();
      let tracking=false;
      const voice=CampAudio.voice;
      CampAudio.voice=function(...args){
        tracking=true;
        try{return voice.apply(this,args);}finally{tracking=false;}
      };
      const connect=AudioNode.prototype.connect,disconnect=AudioNode.prototype.disconnect;
      AudioNode.prototype.connect=function(...args){
        if(tracking)trackCampNodes.add(this);
        return connect.apply(this,args);
      };
      AudioNode.prototype.disconnect=function(...args){
        if(!args.length)trackCampNodes.delete(this);
        return disconnect.apply(this,args);
      };
    });
    await page.locator('#launch').click();
    await page.waitForFunction(()=>Snd.ready && Snd.ctx.state==='running');
    const capture=process.env.CAMP_AUDIO_CAPTURE;
    const result=await page.evaluate(async record=>{
      const {fire,frame,step}=audioCamp,ctx=Snd.ctx;
      const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
      let recorder,stream,chunks=[],stopped;
      if(record){
        stream=ctx.createMediaStreamDestination(); Snd.amb.connect(stream);
        recorder=new MediaRecorder(stream.stream,{mimeType:'audio/webm;codecs=opus'});
        recorder.ondataavailable=e=>chunks.push(e.data);
        stopped=new Promise(resolve=>recorder.onstop=resolve);
        recorder.start();
      }
      async function run(ms){
        const end=performance.now()+ms;
        do{step(.04);await delay(40);}while(performance.now()<end);
      }
      async function peak(voice,ms){
        const split=ctx.createChannelSplitter(2),meters=[ctx.createAnalyser(),ctx.createAnalyser()];
        voice.spatial.connect(split);
        meters.forEach((m,i)=>{m.fftSize=4096; split.connect(m,i);});
        let peaks=[0,0],data=new Float32Array(4096),end=performance.now()+ms;
        do{
          step(.04); await delay(30);
          for(let ch=0;ch<2;ch++){
            meters[ch].getFloatTimeDomainData(data);
            for(const v of data)peaks[ch]=Math.max(peaks[ch],Math.abs(v));
          }
        }while(performance.now()<end);
        // Natural terminal cleanup can already have removed this voice's tap.
        if(trackCampNodes.has(voice.spatial))voice.spatial.disconnect(split);
        split.disconnect(); meters.forEach(m=>m.disconnect());
        return peaks;
      }
      const stages=[],mark=name=>stages.push({name,seconds:ctx.currentTime-begin});
      const begin=ctx.currentTime;
      mark('走向火塘'); step(); const before=CampAudio.stats().woodEvents;
      const right=await peak(CampAudio.loops.get('flame'),record?800:300);
      const rightPan=CampAudio.loops.get('flame').spatial.pan.value;
      frame.firePoint[0]=-1; await run(250);
      const left=await peak(CampAudio.loops.get('flame'),record?650:250);
      const closeGain=CampAudio.loops.get('flame').gain.gain.value;
      frame.firePoint[0]=-17; await run(400);
      const farGain=CampAudio.loops.get('flame').gain.gain.value;
      mark('进入天幕');frame.firePoint[0]=-1; frame.weather.rain=.79; frame.listener.roof=1;
      await run(230);
      const roof=await peak(CampAudio.loops.get('roof'),record?900:340);
      mark('添柴'); fire.addWood(frame.elapsed); step();
      const wood=await peak([...CampAudio.transients][0],320);
      const afterWood=CampAudio.stats().woodEvents;
      step();step();
      const repeated=CampAudio.stats().woodEvents;
      mark('压低火焰，留下余烬'); fire.setState('embers',frame.elapsed); await run(140);
      const embers=await peak(CampAudio.loops.get('embers'),record?1300:900);
      const emberOnly=!CampAudio.loops.has('flame');
      mark('熄火，雨落在棚布'); fire.setState('out',frame.elapsed); await run(record?900:160);
      const extinguished=[...CampAudio.loops.keys()];
      const checkbox=document.getElementById('camp-roof-sound'); checkbox.click(); await run(120);
      const roofMuted=CampAudio.stats().nodes===0; checkbox.click(); await run(100);
      const roofRestored=CampAudio.loops.has('roof');
      mark('走出天幕并回船'); frame.listener.roof=0; await run(record?800:150);
      audioCamp.ashore=false; await run(record?650:100);
      const aboard=CampAudio.stats();
      let recording=null;
      if(record){
        recorder.stop();await stopped;
        Snd.amb.disconnect(stream); stream.stream.getTracks().forEach(t=>t.stop());
        const data=new Uint8Array(await new Blob(chunks).arrayBuffer());
        let binary='';for(const octet of data)binary+=String.fromCharCode(octet);
        recording=btoa(binary);
      }
      // Re-enter, mute during a feed and turn sound back on within the .25s event window.
      audioCamp.ashore=true; frame.visit++; fire.setState('small',frame.elapsed);step();
      Snd.setVol(0,0); fire.addWood(frame.elapsed); step(); Snd.setVol(0,.85);step();
      const afterMute=CampAudio.stats().woodEvents;
      // Likewise consume events while the page was away. Use the project's
      // tab visibility lifecycle and wait for the real context suspension.
      Object.defineProperty(document,'hidden',{configurable:true,value:true});
      document.dispatchEvent(new Event('visibilitychange'));
      await ctx.suspend();
      const hidden=CampAudio.stats();
      fire.reset();fire.addWood(frame.elapsed);frame.fire=fire.snapshot(frame.elapsed);
      delete document.hidden;document.dispatchEvent(new Event('visibilitychange')); await ctx.resume();step();
      const afterResume=CampAudio.stats().woodEvents;
      fire.reset(); step();
      fire.addWood(frame.elapsed); step(.35); const stale=CampAudio.stats().woodEvents;
      const fireCheckbox=document.getElementById('camp-fire-sound'); fireCheckbox.click();
      fire.addWood(frame.elapsed);step();fireCheckbox.click();step();
      const afterStemMute=CampAudio.stats().woodEvents;
      let maxLoops=0,maxTransients=0;
      for(let i=0;i<20;i++){
        audioCamp.ashore=true;frame.visit++;frame.listener.roof=1; fire.reset();step();
        for(let j=0;j<3;j++){
          fire.addWood(frame.elapsed);step();
          const counts=CampAudio.stats();
          maxLoops=Math.max(maxLoops,counts.loops);maxTransients=Math.max(maxTransients,counts.transients);
        }
        audioCamp.ashore=false;step();
      }
      await delay(150);
      return {contexts:campAudioContexts,before,right,rightPan,left,closeGain,farGain,roof,wood,afterWood,repeated,
        embers,emberOnly,extinguished,roofMuted,roofRestored,aboard,afterMute,hidden,afterResume,stale,afterStemMute,
        maxLoops,maxTransients,final:CampAudio.stats(),connectedNodes:trackCampNodes.size,stages,recording};
    },!!capture);
    const {recording,...r}=result;
    assert.equal(r.contexts,1);assert.equal(r.before,0);
    assert.ok(r.right[1]>r.right[0]*1.2 && r.left[0]>r.left[1]*1.2 && r.rightPan>.3,'listener-relative stereo');
    assert.ok(r.closeGain>r.farGain*4,'distance attenuation');
    assert.ok(Math.max(...r.roof)>.01 && Math.max(...r.embers)>.001 && Math.max(...r.wood)>.02,'measurable independent stems and attack');
    assert.equal(r.afterWood,1);
    for(const count of [r.repeated,r.afterMute,r.afterResume,r.stale,r.afterStemMute])assert.equal(count,1,'no repeated, stale or muted feed');
    assert.ok(r.emberOnly && r.roofMuted && r.roofRestored);
    assert.deepEqual(r.extinguished,['roof']);
    assert.equal(r.maxLoops,3); assert.equal(r.maxTransients,2);
    for(const phase of [r.aboard,r.hidden,r.final])assert.deepEqual([phase.loops,phase.transients,phase.nodes],[0,0,0]);
    assert.equal(r.connectedNodes,0);assert.deepEqual(errors,[]);
    if(capture){
      await fs.mkdir(capture,{recursive:true});
      await fs.writeFile(path.join(capture,'camp-voyage.webm'),Buffer.from(recording,'base64'));
      await fs.writeFile(path.join(capture,'camp-audio.json'),JSON.stringify(r,null,2)+'\n');
    }
    console.log(JSON.stringify(r));
  }finally{await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
