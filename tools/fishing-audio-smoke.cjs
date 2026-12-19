'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const {waitForVoyageFrame} = require('./game-ready.cjs');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs/promises');
const {pathToFileURL} = require('node:url');
const {launchBrowser} = require('./browser.cjs');

async function main() {
  const browser = await launchBrowser();
  try {
    const page=await browser.newPage({viewport:{width:960,height:680}});
    const errors=[]; page.on('pageerror',e=>errors.push(e.message));
    const file=path.resolve(process.argv[2] || qaGamePath());
    await page.goto(pathToFileURL(file).href+'?test&scene=flying-fish');
    await waitForVoyageFrame(page);
    await page.locator('#fish-open').click();
    await page.waitForFunction(()=>sailQA.Snd.ready && sailQA.Snd.ctx.state==='running');
    await page.evaluate(() => {
      sailQA.Weather.hour=12; sailQA.Weather.paused=true; sailQA.Weather.init(sailQA.OVR.find(w=>w.name==='无风'));
      const w=sailQA.Weather.cur; sailQA.Waves.setSea(w.wind,w.swell,w.chop,w.ripple); sailQA.warm(2);
      const ctx=sailQA.Snd.ctx, split=ctx.createChannelSplitter(2);
      sailQA.Snd.fishingBus.connect(split);
      const meters=[0,1].map(ch=>{
        const meter=ctx.createAnalyser(); meter.fftSize=2048; split.connect(meter,ch); return meter;
      });
      const ambient=ctx.createAnalyser(); ambient.fftSize=2048; sailQA.Snd.amb.connect(ambient);
      const wave=new Float32Array(2048);
      const peak=meter=>{
        meter.getFloatTimeDomainData(wave); let p=0;
        for (const s of wave) p=Math.max(p,Math.abs(s));
        return p;
      };
      const events=[], contact=sailQA.FishingSound.contact, action=sailQA.FishingSound.play;
      const taps=new Map(), surface=[], railHits=[];
      const lips=[];
      const throughTap=(kind,emit)=>{
        // Unity-gain test inserts preserve the shipping mix and also let us measure
        // an actual fin strike separately from the gear, foam and ambience around it.
        const bus=sailQA.Snd.fishingBus;
        if (!taps.has(kind)) {
          const input=ctx.createGain(), meter=ctx.createAnalyser();
          input.connect(bus); input.connect(meter);
          taps.set(kind,{input,meter,peak:0});
        }
        sailQA.Snd.fishingBus=taps.get(kind).input;
        try {return emit()} finally {sailQA.Snd.fishingBus=bus}
      };
      sailQA.FishingSound.contact=function(kind,...args){
        events.push(kind);
        if (sailQA.Fishing.phase==='fight') surface.push({kind,clear:sailQA.Fishing.leap>sailQA.Fishing.fishDepth});
        return throughTap(kind,()=>contact.call(this,kind,...args));
      };
      const sampleWater=sailQA.FishingRodMotion.sampleWater;
      sailQA.FishingRodMotion.sampleWater=function(point,prior,dt,gear) {
        const before=this.bend.v, deflection=this.bend.x, count=surface.length;
        const next=sampleWater.call(this,point,prior,dt,gear);
        if (surface.length>count) railHits.push({kind:surface.at(-1).kind,stage:sailQA.Fishing.rail.stage,
          dry:prior.gap,wet:next.gap,gear,line:sailQA.Fishing.linePull,kick:before-this.bend.v,flex:deflection-this.bend.x});
        return next;
      };
      const readContacts=()=>{for(const tap of taps.values())tap.peak=Math.max(tap.peak,peak(tap.meter))};
      const wheelMeters=new WeakMap();
      sailQA.FishingSound.play=function(kind){
        events.push(kind);
        if (sailQA.Fishing.method==='lure' && (kind==='bite' || kind==='guide-touch')) {
          lips.push({kind,at:sailQA.S.simT,phase:sailQA.Fishing.phase,mouth:!!sailQA.Fishing.take,
            fish:sailQA.Fishing.pursuit?.take.species.id,depth:sailQA.Fishing.hookDepth});
          return throughTap(kind,()=>action.call(this,kind));
        }
        return action.call(this,kind);
      };
      window.audioTrial={
        events,surface,lips,railHits,readContacts,
        impacts:()=>Object.fromEntries([...taps].map(([kind,tap])=>[kind,tap.peak])),
        // The game clock may be fixed; the native audio renderer must progress for a real PCM observation.
        async sample(seconds,tick=false) {
          const start=ctx.currentTime, channels=[0,0], gear={wind:0,payout:0}, rates={wind:0,payout:0};
          let amb=0, active=0, count=0;
          const deadline=performance.now()+seconds*3000+1500;
          while (ctx.currentTime-start<seconds) {
            if (ctx.state!=='running' || performance.now()>deadline) throw new Error('Web Audio 时钟停止');
            if(tick) sailQA.step(1/30);
            for (const [direction,part] of [['wind',sailQA.FishingSound.windWheel],['payout',sailQA.FishingSound.dragWheel]]) {
              const wheel=part.voice;
              if (!wheel) continue;
              if (!wheelMeters.has(wheel)) {
                const meter=ctx.createAnalyser(); wheel.pan.connect(meter); wheelMeters.set(wheel,meter);
              }
              gear[direction]=Math.max(gear[direction],peak(wheelMeters.get(wheel)));
              rates[direction]=Math.max(rates[direction],wheel.source.playbackRate.value);
            }
            readContacts();
            const frame=meters.map(peak);
            frame.forEach((p,ch)=>{channels[ch]=Math.max(channels[ch],p)});
            amb=Math.max(amb,peak(ambient));
            if(Math.max(...frame)>.00015)active++;
            count++;
            await new Promise(resolve=>setTimeout(resolve,30));
          }
          return {channels,amb,gear,rates,active:active/count};
        }
      };
    });
    const sample=(s,tick=false)=>page.evaluate(([s,tick])=>audioTrial.sample(s,tick),[s,tick]);
    const active=(audio,label)=>assert.ok(Math.min(...audio.channels)>.0002,label+' '+JSON.stringify(audio));
    const silent=(audio,label)=>assert.ok(Math.max(...audio.channels)<.00005,label+' '+JSON.stringify(audio));
    const captureDir=process.env.FISH_AUDIO_CAPTURE;
    async function startClip() {
      if (!captureDir) return;
      await page.evaluate(()=>{
        const tap=sailQA.Snd.ctx.createMediaStreamDestination();
        sailQA.Snd.fishingBus.connect(tap);
        const rec=new MediaRecorder(tap.stream,{mimeType:'audio/webm;codecs=opus'});
        const chunks=[]; rec.ondataavailable=e=>chunks.push(e.data);
        window.finishReelClip=new Promise(resolve=>{
          rec.onstop=()=>{
            sailQA.Snd.fishingBus.disconnect(tap); tap.stream.getTracks().forEach(track=>track.stop());
            const reader=new FileReader();
            reader.onload=()=>resolve(reader.result.split(',')[1]);
            reader.readAsDataURL(new Blob(chunks));
          };
        });
        window.stopReelClip=()=>rec.stop(); rec.start();
      });
    }
    async function endClip(name) {
      if (!captureDir) return;
      const data=await page.evaluate(()=>{window.stopReelClip();return window.finishReelClip;});
      await fs.writeFile(path.join(captureDir,name+'.webm'),Buffer.from(data,'base64'));
    }
    async function kit(method,rod,bait) {
      await page.locator('#fish-kit').click(); await page.locator('#fish-method-'+method).click();
      await page.locator('#fish-rod').selectOption(rod); await page.locator('#fish-bait').selectOption(bait);
      await page.locator('#fish-kit-done').click();
    }
    async function cast(expected) {
      await page.locator('#fish-action').click();
      await page.waitForFunction(()=>sailQA.Fishing.phase==='cast');
      assert.equal(await page.evaluate(()=>{
        for(let i=0;i<120 && sailQA.Fishing.phase==='cast';i++) sailQA.step(1/30);
        return sailQA.Fishing.phase;
      }),expected);
      await sample(.7); // let the casting swish and lure landing finish
    }
    await kit('lure','spinning','minnow');
    // Choose a later natural bite so the audio sampling window finishes before a strike.
    await page.evaluate(()=>{Math.random=sailQA.mulberry32(4)});
    await cast('retrieve');
    silent(await sample(.20,true),'待收饵');
    await page.keyboard.press('ArrowLeft'); await startClip();
    await page.keyboard.down('Space');
    const before=await page.evaluate(()=>sailQA.Fishing.distance);
    await sample(.36,true); const slow=await sample(.32,true);
    await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight');
    await sample(.42,true); const winding=await sample(.35,true);
    assert.ok(winding.rates.wind>slow.rates.wind*1.65,'快收的齿频应跟随实际轮速 '+JSON.stringify({slow,winding}));
    await endClip('收饵变速');
    active(winding,'持续收线'); assert.ok(winding.active>.35 && winding.gear.wind>.001 && winding.gear.payout===0,JSON.stringify(winding));
    assert.ok(await page.evaluate(d=>sailQA.Fishing.held && sailQA.Fishing.distance<d-.35,before));
    // A browser losing focus releases the action even with no subsequent simulation frame.
    await page.evaluate(()=>window.dispatchEvent(new Event('blur')));
    await page.keyboard.up('Space'); await sample(.6); silent(await sample(.22),'失焦后的轮声');

    await page.evaluate(()=>{
      const v=sailQA.byId('volA');v.value=0;v.dispatchEvent(new Event('input'));
    });
    await sample(.55);
    await page.keyboard.down('Space');
    const muted=await sample(.28,true);
    active(muted,'重新收线'); assert.ok(muted.amb<.00005,'环境静音 '+JSON.stringify(muted));
    await page.keyboard.up('Space');
    await page.evaluate(()=>{const v=sailQA.byId('volA');v.value=.8;v.dispatchEvent(new Event('input'))});
    await sample(.65); silent(await sample(.2),'线轮停止');
    await page.keyboard.press('Escape'); const stow=await sample(.55);
    active(stow,'收竿'); await sample(.6); silent(await sample(.2,true),'收竿返航');

    const chooseEligible=(id,seed)=>page.evaluate(([id,seed])=>{
      // Reproduce a fish from its eligible interval. Keep the game's normal selection, size and strength.
      const original=sailQA.Fishing.beginBite;
      sailQA.Fishing.beginBite=function(){
        const draw=sailQA.pickFeedingFish, random=Math.random;
        Math.random=sailQA.mulberry32(seed);
        sailQA.pickFeedingFish=(weight,rng,pool)=>{
          const weights=pool.map(weight), index=pool.findIndex(f=>f.id===id);
          if(index<0 || weights[index]===0)throw new Error(id+' 未进入这片水域的鱼口');
          const roll=(weights.slice(0,index).reduce((a,b)=>a+b,0)+weights[index]/2)/weights.reduce((a,b)=>a+b,0);
          return draw(weight,()=>{rng();return roll},pool);
        };
        try{return original.call(this)}finally{Math.random=random;sailQA.pickFeedingFish=draw;sailQA.Fishing.beginBite=original}
      };
    },[id,seed]);
    await page.locator('#fish-open').click(); await kit('lure','spinning','spoon');
    await chooseEligible('rainbow-runner',31);
    await cast('retrieve'); await page.keyboard.down('Space');
    await page.evaluate(()=>{
      for(let i=0;i<1000 && !sailQA.Fishing.pursuit && sailQA.Fishing.phase==='retrieve';i++) sailQA.step(1/30);
      if (!sailQA.Fishing.pursuit || sailQA.Fishing.take) throw Error('追饵窗口应在试触之前出现');
      audioTrial.lips.length=0;
    });
    await startClip();
    const follow=await page.evaluate(async()=>{
      let freeFrames=0;
      for(let i=0;i<380 && sailQA.Fishing.phase==='retrieve';i++) {
        sailQA.step(1/30);
        if (!sailQA.Fishing.take && sailQA.Fishing.pursuit) {
          freeFrames++;
          if (audioTrial.lips.length) throw Error('追饵时产生了鱼口音');
        }
        await new Promise(r=>setTimeout(r,27)); audioTrial.readContacts();
      }
      return {phase:sailQA.Fishing.phase,freeFrames,lips:[...audioTrial.lips]};
    });
    assert.equal(follow.phase,'bite',JSON.stringify(follow));
    assert.ok(follow.freeFrames>4);
    assert.deepEqual(follow.lips.map(s=>s.kind),['guide-touch','bite']);
    assert.ok(follow.lips.every(s=>s.fish==='rainbow-runner' && s.mouth));
    assert.ok(follow.lips[1].at>follow.lips[0].at+.1);
    await sample(.30); await endClip('跟饵试触与咬实');
    const jawSound=await page.evaluate(()=>audioTrial.impacts());
    assert.ok(jawSound['guide-touch']>.001 && jawSound.bite>.004,JSON.stringify(jawSound));
    await page.keyboard.up('Space'); await page.keyboard.press('Escape'); await sample(.65);

    await page.locator('#fish-open').click(); await kit('float','boat','live-scad');
    await cast('wait'); silent(await sample(.22,true),'候漂');
    await chooseEligible('black-marlin',111);
    const bite=await page.evaluate(()=>{
      for(let i=0;i<1800 && sailQA.Fishing.phase==='wait';i++)sailQA.step(1/30);
      Math.random=sailQA.mulberry32(707);return sailQA.Fishing.catchFish?.weight;
    });
    assert.ok(bite>=65,'实钓的巨鱼 '+bite);
    await startClip(); await page.keyboard.press('Space'); await sample(.6);
    const initialLine=await page.evaluate(()=>sailQA.Fishing.lineOut);
    const payout=await sample(1.55,true);
    assert.ok(await page.evaluate(start=>sailQA.Fishing.lineOut>start+.1,initialLine),'鱼冲刺时实际出线');
    active(payout,'冲刺放线'); assert.ok(payout.gear.payout>.001 && payout.gear.wind===0,JSON.stringify(payout));
    await endClip('扬竿与巨鱼出线');
    const finishAtRail=giant=>page.evaluate(async giant=>{
      const key=down=>window.dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{key:' ',code:'Space',bubbles:true,cancelable:true}));
      let both=0, windOnly=0;
      for(let i=0;i<4500 && sailQA.Fishing.phase==='fight';i++){
        const reel=sailQA.Fishing.held ? sailQA.Fishing.tension<.72 : sailQA.Fishing.tension<.46;
        if(reel!==sailQA.Fishing.held)key(reel);
        if(sailQA.Fishing.canLand && !Number.isFinite(sailQA.Fishing.rail.netAge))
          for(const type of ['keydown','keyup']) window.dispatchEvent(new KeyboardEvent(type,{key:'n',code:'KeyN',bubbles:true,cancelable:true}));
        sailQA.step(1/30);
        if (sailQA.FishingSound.windWheel.voice && sailQA.Fishing.windRate>.05) {
          if (sailQA.FishingSound.dragWheel.voice && sailQA.Fishing.payoutRate>.05) both++;
          if (!sailQA.FishingSound.dragWheel.voice && sailQA.Fishing.payoutRate<.022) windOnly++;
        }
        // Exercise a complete breach/re-entry on the running audio clock before expediting the landing.
        if ((giant && i<150) || sailQA.Fishing.rail) {
          audioTrial.readContacts(); await new Promise(resolve=>setTimeout(resolve,18));
        }
      }
      key(false);return {phase:sailQA.Fishing.phase,events:[...new Set(audioTrial.events)],both,windOnly};
    },giant);
    const finish=await finishAtRail(true);
    assert.equal(finish.phase,'landed',JSON.stringify(finish));
    assert.ok(finish.both>0 && finish.windOnly>0,'载荷下摇柄与滑泄可同响，回收余线时只有曲柄 '+JSON.stringify(finish));
    for(const kind of ['hook','breach','entry','tail','rail-slap','cradle','stow']) assert.ok(finish.events.includes(kind),kind+' '+JSON.stringify(finish));
    await sample(1.3); silent(await sample(.2),'靠舷结束收线');
    await page.locator('#fish-action').click(); const released=await sample(.65);
    active(released,'舷边放流拍水');
    assert.ok(await page.evaluate(()=>audioTrial.events.includes('release') && sailQA.Fishing.phase==='ready'));
    await kit('float','boat','worm'); await cast('wait'); await chooseEligible('flying-fish',3);
    assert.equal(await page.evaluate(()=>{
      for(let i=0;i<1800 && sailQA.Fishing.phase==='wait';i++)sailQA.step(1/30);
      return sailQA.Fishing.phase;
    }),'bite');
    await page.keyboard.press('Space');
    const netted=await finishAtRail(false);
    assert.equal(netted.phase,'landed',JSON.stringify(netted));
    const hits=await page.evaluate(()=>audioTrial.railHits);
    assert.ok(hits.filter(e=>e.kind==='net').length===1 && hits.filter(e=>e.kind==='cradle').length===1,JSON.stringify(hits));
    assert.ok(hits.some(e=>e.kind==='rail-slap' && e.stage==='turn'),JSON.stringify(hits));
    assert.ok(hits.every(e=>e.dry>=0 && e.wet<0 && (e.gear || e.line===0 ? e.kick===0 && e.flex===0 : e.flex>0)),JSON.stringify(hits));
    const impacts=await page.evaluate(()=>audioTrial.impacts());
    for(const kind of ['tail','breach','entry','rail-slap','cradle','net','release']) assert.ok(impacts[kind]>.001,JSON.stringify(impacts));
    assert.ok(await page.evaluate(()=>audioTrial.surface.every(e=>e.kind==='breach' ? e.clear :
      e.kind==='entry' || e.kind==='tail' ? !e.clear : true)),'鱼体离开水面时没有尾拍水声');
    // At equal winding and payout rates the handle and pawl move, but no line passes the guides.
    const sounds=await page.evaluate(()=>{
      const {FishingSound:s}=sailQA;
      const turn=(wind,slip)=>{
        s.spool(wind,.6,slip);
        return [!!s.windWheel.voice,!!s.dragWheel.voice,!!s.guides.voice];
      };
      return [turn(1,0),turn(0,1),turn(1,1),turn(0,0)];
    });
    assert.deepEqual(sounds,[[true,false,true],[false,true,true],[true,true,false],[false,false,false]]);
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({follow,jawSound,slow,winding,payout,finish,released,stow,impacts,hits,kg:bite}));
  } finally {await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1});
