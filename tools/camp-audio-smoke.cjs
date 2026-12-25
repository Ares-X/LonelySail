'use strict';
const {pitchCamp} = require('./shore-hand.cjs');
const {qaGamePath} = require('./qa-build.cjs');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {runBrowserSmoke} = require('./browser.cjs');

// Capture the ambience bus in the actual world as the player walks and sits.
// Between input changes advance gameplay against the existing audio clock.
async function recordVoyage(browser,file,dir){
  const {approach,tick,walkingAxes,walkTo,reach,entry}=require('./camp-voyage-smoke.cjs');
  const context=await browser.newContext({offline:true,viewport:{width:1280,height:720}});
  try{
    const page=await context.newPage();
    await page.goto(pathToFileURL(file).href+entry);
    await page.waitForFunction(()=>window.sailQA?.rendererReady);
    await page.evaluate(()=>sailQA.render());
    await approach(page,null);
    await page.locator('#shore-land').click(); await tick(page,1.5);
    const axes=await walkingAxes(page,null);
    await walkTo(page,null,axes,1.3,-.8);
    await pitchCamp(page);
    await page.evaluate(()=>{sailQA.CampLife.wood.stacked=5;});
    await reach(page,null,'hearth','生火');
    await reach(page,null,'hearth','添柴');
    await page.locator('#shore-help').click();
    await page.locator('#help-tabs [data-manual=trial]').click();
    await page.locator('#weather-mode').selectOption({label:'中雨'}); await tick(page,28);
    await page.evaluate(()=>{
      const ctx=sailQA.Snd.ctx,stream=ctx.createMediaStreamDestination(),chunks=[];
      const recorder=new MediaRecorder(stream.stream,{mimeType:'audio/webm;codecs=opus'});
      sailQA.Snd.amb.connect(stream);
      recorder.ondataavailable=e=>chunks.push(e.data);
      const done=new Promise(resolve=>recorder.onstop=resolve), start=ctx.currentTime;
      window.campTrack={stages:[],mark(name){
        const camp=sailQA.CampLife.sample();
        this.stages.push({name,seconds:ctx.currentTime-start,simT:sailQA.S.simT,fire:camp?.fire.state,feedId:camp?.fire.feedId,
          roof:camp?.listener.roof,rain:sailQA.Weather.cur.rain,seated:sailQA.CampShore.seated,voices:sailQA.CampAudio.stats()});
      },async finish(){
        recorder.stop();await done;
        sailQA.Snd.amb.disconnect(stream); stream.stream.getTracks().forEach(t=>t.stop());
        const data=new Uint8Array(await new Blob(chunks).arrayBuffer());
        let binary='';for(const b of data)binary+=String.fromCharCode(b);
        return {audio:btoa(binary),stages:this.stages};
      }};
      recorder.start();
    });
    const advance=(p,seconds)=>p.evaluate(async seconds=>{
      const ctx=sailQA.Snd.ctx,deadline=ctx.currentTime+seconds;
      let previous=ctx.currentTime;
      while(ctx.currentTime<deadline){
        await new Promise(resolve=>setTimeout(resolve,32));
        const t=ctx.currentTime; sailQA.step(Math.min(.12,t-previous));previous=t;
      }
    },seconds);
    const hold=async(name,seconds)=>{
      await advance(page,.06);
      await page.evaluate(name=>campTrack.mark(name),name);
      await advance(page,seconds);
    };
    await hold('雨中火塘',1.3);
    // Approach the bench from the fire side. Its seat is solid until the player sits.
    await walkTo(page,null,axes,-1.3,.8,advance);
    await reach(page,null,'bench','坐在木凳上'); await hold('天幕下坐听棚雨',1.5);
    // Hours of burning at once: the sound of a fire that has gone down, and of one that has gone out.
    const burn=seconds=>page.evaluate(seconds=>sailQA.CampLife.fire.advance(seconds,sailQA.S.simT),seconds);
    await burn(400); await hold('火塌下去，只剩余烬',1.5);
    await reach(page,null,'hearth','添柴'); await hold('向余烬添柴',1.4);
    await burn(2000); await hold('火熄后留下棚雨与海声',1.2);
    await page.keyboard.press('Escape');
    await walkTo(page,null,await walkingAxes(page,null),-1.3,-.6,advance);
    await hold('走出天幕',1);
    await page.locator('#shore-return').click(); await hold('回船，岸浪仍在',1.1);
    const {audio,stages}=await page.evaluate(()=>campTrack.finish());
    assert.ok(stages[1].roof>.9 && stages[1].seated && stages[2].fire==='embers' && stages[4].fire==='out');
    assert.ok(stages[3].voices.woodEvents>stages[2].voices.woodEvents && stages.at(-1).voices.nodes===0);
    await fs.writeFile(path.join(dir,'camp-voyage.webm'),Buffer.from(audio,'base64'));
    await fs.writeFile(path.join(dir,'camp-voyage.json'),JSON.stringify(stages,null,2)+'\n');
  }finally{await context.close();}
}

// Use the island mesh, shore material and camera from a playable landing.
async function checkWeather(browser,file){
  const {approach,tick,walkingAxes,walkTo,entry}=require('./camp-voyage-smoke.cjs');
  const page=await browser.newPage({offline:true,viewport:{width:1000,height:640}});
  try {
    await page.goto(pathToFileURL(file).href+entry);
    await page.waitForFunction(()=>window.sailQA?.rendererReady);
    await page.evaluate(()=>sailQA.render());
    await approach(page,null);
    await page.locator('#shore-land').click(); await tick(page,1.5);
    await page.evaluate(()=>{
      const {Weather,OVR}=sailQA;
      Weather.setOverride(OVR.findIndex(o=>o.name==='中雨'));
      for(let i=0;i<240;i++)Weather.update(.5);
    });
    const read=()=>page.evaluate(async()=>{
      const {Snd:s,step}=sailQA;
      for(let i=0;i<18;i++){
        step(.05);
        await new Promise(resolve=>setTimeout(resolve,50));
      }
      // A layer that has been stopped is silent, and the browser no longer moves its gain.
      const heard=layer=>layer.source ? layer.gain.value : 0;
      return {sand:heard(s.sandRain),leaves:heard(s.leafRain),wind:heard(s.treeWind),
        sea:heard(s.seaRainLight),deck:heard(s.deckPatter),pan:s.treePan.pan.value,
        sources:[s.sandRain,s.leafRain,s.treeWind].filter(layer=>layer.source).length};
    });
    const beach=await read();
    await walkTo(page,null,await walkingAxes(page,null),8.7,7.75);
    const trees=await read();
    assert.ok(beach.sand>.1 && trees.sand<.02 && trees.leaves>beach.leaves*5,JSON.stringify({beach,trees}));
    assert.ok(trees.wind>.01 && trees.sea<beach.sea*.5 && trees.deck<.001);
    await page.evaluate(()=>sailQA.CampShore.look(Math.PI/.004,0));
    const turned=await read();
    assert.ok(trees.pan*turned.pan<0);
    await page.locator('#shore-return').click(); await tick(page,1.5);
    await page.evaluate(()=>sailQA.Cam.selectView(2));
    await read();
    const aboard=await read();
    assert.ok(aboard.deck>.1 && aboard.sources===0);
    return {beach,trees,turned,aboard};
  } finally {await page.close();}
}

runBrowserSmoke(async browser=>{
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
    const file=path.resolve(process.argv[2] || qaGamePath());
    await page.goto(pathToFileURL(file).href+'?test&nostart&seed=163');
    await page.waitForFunction(()=>window.sailQA?.rendererReady);
    await page.evaluate(()=>sailQA.render());
    assert.equal(await page.evaluate(()=>window.campAudioContexts),0);
    await page.evaluate(()=>{
      // Freeze the camera and drive the real fire simulation and 25 Hz mix
      // deterministically. Camp-voyage covers walking and boarding from the helm.
      const fire=sailQA.CampfireSimulation.burning(.5), glow=sailQA.createFireIllumination('test-pines');
      const frame={beach:'pine',visit:1,elapsed:0,firePoint:[1,.15,-2],canvasPoint:[1,1,-2],brushPoint:[-2,2,-7],
        weather:{rain:0,windX:0,windZ:0,sunElevation:.3},listener:{roof:0,sand:0,wetness:0},light:glow.state};
      const fixture=window.audioCamp={fire,frame,ashore:true};
      // A different fire, as after some hours or on another visit. Its wood count goes on, as one hearth's does.
      fixture.burn=fuel=>{ fixture.fire=sailQA.CampfireSimulation.restore({...sailQA.CampfireSimulation.burning(fuel).checkpoint(),feedId:fixture.fire.checkpoint().feedId},frame.elapsed); };
      Object.defineProperty(sailQA.CampShore,'fire',{get:()=>fixture.ashore?frame:null});
      sailQA.Cam.pos=[0,1.3,0]; sailQA.Cam.view=sailQA.M4.lookAt(sailQA.Cam.pos,[0,1.3,-1],[0,1,0]);
      fixture.step=(dt=.05)=>{
        frame.elapsed+=dt;
        fixture.fire.advance(dt,frame.elapsed); frame.fire=fixture.fire.snapshot(frame.elapsed);
        glow.update(frame.elapsed,.25,.1,frame.fire);
        sailQA.Snd.update(dt,{waveH:.35,wind:2,gust:1,rain:frame.weather.rain,vy:0,rv:0,slam:0,shore:10});
      };
      fixture.fire.addWood(0); fixture.step(); // event before the real audio gesture
      window.trackCampNodes=new Set();
      let tracking=false;
      const voice=sailQA.CampAudio.voice;
      sailQA.CampAudio.voice=function(...args){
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
    await page.waitForFunction(()=>sailQA.Snd.ready && sailQA.Snd.ctx.state==='running');
    assert.equal(await page.evaluate(()=>sailQA.Snd.actionFoleyReady),true,'Camp sound samples decode');
    assert.equal(await page.evaluate(()=>sailQA.Snd.detailFoleyReady),true,'Camp detail samples decode');
    const capture=process.env.CAMP_AUDIO_CAPTURE;
    const r=await page.evaluate(async()=>{
      const {frame,step}=audioCamp,ctx=sailQA.Snd.ctx;
      const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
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
      mark('走向火塘');
      // Hold back only the flame asset to reproduce the gesture/decode race.
      const flame=sailQA.Snd.foley.campFire;
      delete sailQA.Snd.foley.campFire;
      sailQA.CampAudio.leave(true); step();
      const fallback=sailQA.CampAudio.loops.get('flame');
      sailQA.Snd.foley.campFire=flame;
      step();
      const retiringFallback=fallback.source.buffer!==flame && fallback.stopping;
      await run(180);
      const before=sailQA.CampAudio.stats().woodEvents;
      const sampledFire=sailQA.CampAudio.loops.get('flame').source.buffer===sailQA.Snd.foley.campFire;
      const right=await peak(sailQA.CampAudio.loops.get('flame'),300);
      const rightPan=sailQA.CampAudio.loops.get('flame').spatial.pan.value;
      frame.firePoint[0]=-1; await run(250);
      const left=await peak(sailQA.CampAudio.loops.get('flame'),250);
      const closeGain=sailQA.CampAudio.loops.get('flame').gain.gain.value;
      frame.firePoint[0]=-17; await run(400);
      const farGain=sailQA.CampAudio.loops.get('flame').gain.gain.value;
      mark('进入天幕');frame.firePoint[0]=-1; frame.weather.rain=.79; frame.listener.roof=1;
      await run(230);
      const synthRoof=sailQA.CampAudio.loops.get('roof').source.buffer===sailQA.CampAudio.buffers.roof;
      const roof=await peak(sailQA.CampAudio.loops.get('roof'),340);
      mark('添柴'); audioCamp.fire.addWood(frame.elapsed); step();
      const woodVoice=[...sailQA.CampAudio.transients][0];
      const sampledLog=[sailQA.Snd.foley.campLog,sailQA.Snd.foley.campLogB].includes(woodVoice.source.buffer);
      const wood=await peak(woodVoice,320);
      const afterWood=sailQA.CampAudio.stats().woodEvents;
      step();step();
      const repeated=sailQA.CampAudio.stats().woodEvents;
      mark('压低火焰，留下余烬'); audioCamp.burn(.1); await run(140);
      const embers=await peak(sailQA.CampAudio.loops.get('embers'),900);
      const emberOnly=!sailQA.CampAudio.loops.has('flame');
      mark('熄火，雨落在棚布'); audioCamp.burn(0); await run(160);
      const extinguished=[...sailQA.CampAudio.loops.keys()];
      const checkbox=document.getElementById('camp-roof-sound'); checkbox.click(); await run(120);
      const roofMuted=sailQA.CampAudio.stats().nodes===0; checkbox.click(); await run(100);
      const roofRestored=sailQA.CampAudio.loops.has('roof');
      mark('走出天幕并回船'); frame.listener.roof=0; await run(150);
      audioCamp.ashore=false; await run(100);
      const aboard=sailQA.CampAudio.stats();
      // Re-enter, mute during a feed and turn sound back on within the .25s event window.
      audioCamp.ashore=true; frame.visit++; audioCamp.burn(.3);step();
      sailQA.Snd.setVol(0,0); audioCamp.fire.addWood(frame.elapsed); step(); sailQA.Snd.setVol(0,.85);step();
      const afterMute=sailQA.CampAudio.stats().woodEvents;
      // Likewise consume events while the page was away. Use the project's
      // tab visibility lifecycle and wait for the real context suspension.
      Object.defineProperty(document,'hidden',{configurable:true,value:true});
      document.dispatchEvent(new Event('visibilitychange'));
      await ctx.suspend();
      const hidden=sailQA.CampAudio.stats();
      audioCamp.burn(.3);audioCamp.fire.addWood(frame.elapsed);frame.fire=audioCamp.fire.snapshot(frame.elapsed);
      delete document.hidden;document.dispatchEvent(new Event('visibilitychange')); await ctx.resume();step();
      const afterResume=sailQA.CampAudio.stats().woodEvents;
      audioCamp.burn(.3); step();
      audioCamp.fire.addWood(frame.elapsed); step(.35); const stale=sailQA.CampAudio.stats().woodEvents;
      const fireCheckbox=document.getElementById('camp-fire-sound'); fireCheckbox.click();
      audioCamp.fire.addWood(frame.elapsed);step();fireCheckbox.click();step();
      const afterStemMute=sailQA.CampAudio.stats().woodEvents;
      let maxLoops=0,maxTransients=0;
      for(let i=0;i<20;i++){
        audioCamp.ashore=true;frame.visit++;frame.listener.roof=1; audioCamp.burn(.3);step();
        for(let j=0;j<3;j++){
          audioCamp.fire.addWood(frame.elapsed);step();
          const counts=sailQA.CampAudio.stats();
          maxLoops=Math.max(maxLoops,counts.loops);maxTransients=Math.max(maxTransients,counts.transients);
        }
        audioCamp.ashore=false;step();
      }
      audioCamp.ashore=true;frame.visit++;
      Object.assign(frame.weather,{rain:0,windX:8,sunElevation:.3});
      await run(150);
      const scopedDay=[...sailQA.CampAudio.loops.keys()];
      const synthTarp=sailQA.CampAudio.loops.get('tarp')?.source.buffer===sailQA.CampAudio.buffers.tarp;
      Object.assign(frame.weather,{windX:2,sunElevation:-.3});
      await run(160);
      const sampledNight=sailQA.CampAudio.loops.get('night')?.source.buffer===sailQA.Snd.foley.campNight;
      const dryNight=sailQA.CampAudio.loops.get('night')?.gain.gain.value ?? 0;
      Object.assign(frame.weather,{rain:.82,windX:11});
      await run(160);
      const wetNight=sailQA.CampAudio.loops.has('night');
      audioCamp.ashore=false;step();
      await delay(150);
      return {contexts:campAudioContexts,before,retiringFallback,sampledFire,synthRoof,sampledLog,right,rightPan,left,closeGain,farGain,roof,wood,afterWood,repeated,
        embers,emberOnly,extinguished,roofMuted,roofRestored,aboard,afterMute,hidden,afterResume,stale,afterStemMute,
        maxLoops,maxTransients,scopedDay,synthTarp,sampledNight,dryNight,wetNight,
        final:sailQA.CampAudio.stats(),connectedNodes:trackCampNodes.size,stages};
    });
    assert.equal(r.contexts,1);assert.equal(r.before,0);
    assert.ok(r.retiringFallback && r.sampledFire && r.synthRoof && r.sampledLog,'The live mixer fades the fallback into camp recordings');
    assert.ok(r.right[1]>r.right[0]*1.2 && r.left[0]>r.left[1]*1.2 && r.rightPan>.3,'listener-relative stereo');
    assert.ok(r.closeGain>r.farGain*4,'distance attenuation');
    assert.ok(Math.max(...r.roof)>.01 && Math.max(...r.embers)>.001 && Math.max(...r.wood)>.02,'measurable independent stems and attack');
    assert.equal(r.afterWood,1);
    for(const count of [r.repeated,r.afterMute,r.afterResume,r.stale,r.afterStemMute])assert.equal(count,1,'no repeated, stale or muted feed');
    assert.ok(r.emberOnly && r.roofMuted && r.roofRestored);
    assert.deepEqual(r.extinguished,['roof']);
    assert.ok(r.maxLoops<=7); assert.equal(r.maxTransients,2);
    assert.ok(r.synthTarp && !r.scopedDay.includes('night'),'Canvas flexes in the wind');
    assert.ok(r.sampledNight && r.dryNight>.01 && !r.wetNight,'Insects carry on calm nights and fade in rain');
    for(const phase of [r.aboard,r.hidden,r.final])assert.deepEqual([phase.loops,phase.transients,phase.nodes],[0,0,0]);
    assert.equal(r.connectedNodes,0);assert.deepEqual(errors,[]);
    await context.close();
    r.weather=await checkWeather(browser,file);
    if(capture){
      await fs.mkdir(capture,{recursive:true});
      await recordVoyage(browser,file,capture);
      await fs.writeFile(path.join(capture,'camp-audio.json'),JSON.stringify(r,null,2)+'\n');
    }
    console.log(JSON.stringify(r));
});
