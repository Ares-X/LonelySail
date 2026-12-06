'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require(process.env.PLAYWRIGHT_PATH || 'playwright');

async function main() {
  const browser = await chromium.launch({channel:process.env.CHROME_CHANNEL || 'chrome',headless:true,
    args:process.platform==='darwin' ? ['--use-angle=metal'] : []});
  try {
    const page=await browser.newPage({viewport:{width:960,height:680}});
    const errors=[]; page.on('pageerror',e=>errors.push(e.message));
    const file=path.resolve(process.argv[2] || path.join(__dirname,'..','lone_sail_v2.html'));
    await page.goto(pathToFileURL(file).href+'?test&scene=flying-fish');
    await page.locator('#fish-open').click();
    await page.waitForFunction(()=>Snd.ready && Snd.ctx.state==='running');
    await page.evaluate(() => {
      Weather.hour=12; Weather.paused=true; Weather.init(OVR.find(w=>w.name==='无风'));
      const w=Weather.cur; Waves.setSea(w.wind,w.swell,w.chop,w.ripple); GAME.warm(2);
      const ctx=Snd.ctx, split=ctx.createChannelSplitter(2);
      Snd.fishingBus.connect(split);
      const meters=[0,1].map(ch=>{
        const meter=ctx.createAnalyser(); meter.fftSize=2048; split.connect(meter,ch); return meter;
      });
      const ambient=ctx.createAnalyser(); ambient.fftSize=2048; Snd.amb.connect(ambient);
      const wave=new Float32Array(2048);
      const peak=meter=>{
        meter.getFloatTimeDomainData(wave); let p=0;
        for (const s of wave) p=Math.max(p,Math.abs(s));
        return p;
      };
      const events=[], contact=FishingSound.contact, action=FishingSound.play;
      const taps=new Map(), surface=[];
      FishingSound.contact=function(kind,...args){
        events.push(kind);
        if (Fishing.phase==='fight') surface.push({kind,clear:Fishing.leap>Fishing.fishDepth});
        // Unity-gain test inserts preserve the shipping mix and also let us measure
        // an actual fin strike separately from the gear, foam and ambience around it.
        const bus=Snd.fishingBus;
        if (!taps.has(kind)) {
          const input=ctx.createGain(), meter=ctx.createAnalyser();
          input.connect(bus); input.connect(meter);
          taps.set(kind,{input,meter,peak:0});
        }
        Snd.fishingBus=taps.get(kind).input;
        try {return contact.call(this,kind,...args)} finally {Snd.fishingBus=bus}
      };
      const readContacts=()=>{for(const tap of taps.values())tap.peak=Math.max(tap.peak,peak(tap.meter))};
      let observedWheel, wheelMeter;
      FishingSound.play=function(kind){events.push(kind);return action.call(this,kind)};
      window.audioTrial={
        events,surface,readContacts,
        impacts:()=>Object.fromEntries([...taps].map(([kind,tap])=>[kind,tap.peak])),
        // The game clock may be fixed; the native audio renderer must progress for a real PCM observation.
        async sample(seconds,tick=false) {
          const start=ctx.currentTime, channels=[0,0], gear={wind:0,payout:0};
          let amb=0, active=0, count=0;
          const deadline=performance.now()+seconds*3000+1500;
          while (ctx.currentTime-start<seconds) {
            if (ctx.state!=='running' || performance.now()>deadline) throw new Error('Web Audio 时钟停止');
            if(tick) GAME.step(1/30);
            const wheel=FishingSound.wheel;
            if(wheel) {
              if(wheel!==observedWheel) {
                observedWheel=wheel; wheelMeter=ctx.createAnalyser(); wheel.pan.connect(wheelMeter);
              }
              const direction=wheel.payout?'payout':'wind';
              gear[direction]=Math.max(gear[direction],peak(wheelMeter));
            }
            readContacts();
            const frame=meters.map(peak);
            frame.forEach((p,ch)=>{channels[ch]=Math.max(channels[ch],p)});
            amb=Math.max(amb,peak(ambient));
            if(Math.max(...frame)>.00015)active++;
            count++;
            await new Promise(resolve=>setTimeout(resolve,30));
          }
          return {channels,amb,gear,active:active/count};
        }
      };
    });
    const sample=(s,tick=false)=>page.evaluate(([s,tick])=>audioTrial.sample(s,tick),[s,tick]);
    const active=(audio,label)=>assert.ok(Math.min(...audio.channels)>.0002,label+' '+JSON.stringify(audio));
    const silent=(audio,label)=>assert.ok(Math.max(...audio.channels)<.00005,label+' '+JSON.stringify(audio));
    async function kit(method,rod,bait) {
      await page.locator('#fish-kit').click(); await page.locator('#fish-method-'+method).click();
      await page.locator('#fish-rod').selectOption(rod); await page.locator('#fish-bait').selectOption(bait);
      await page.locator('#fish-kit-done').click();
    }
    async function cast(expected) {
      await page.locator('#fish-action').click();
      await page.waitForFunction(()=>Fishing.phase==='cast');
      assert.equal(await page.evaluate(()=>{
        for(let i=0;i<120 && Fishing.phase==='cast';i++) GAME.step(1/30);
        return Fishing.phase;
      }),expected);
      await sample(.7); // let the casting swish and lure landing finish
    }
    await kit('lure','spinning','minnow');
    // Choose a later natural bite so the audio sampling window finishes before a strike.
    await page.evaluate(()=>{Math.random=mulberry32(4)});
    await cast('retrieve');
    silent(await sample(.20,true),'待收饵');
    await page.keyboard.down('Space');
    const before=await page.evaluate(()=>Fishing.distance);
    await sample(1.05,true); const winding=await sample(.35,true);
    active(winding,'持续收线'); assert.ok(winding.active>.35 && winding.gear.wind>.001 && winding.gear.payout===0,JSON.stringify(winding));
    assert.ok(await page.evaluate(d=>Fishing.held && Fishing.distance<d-.35,before));
    // A browser losing focus releases the action even with no subsequent simulation frame.
    await page.evaluate(()=>window.dispatchEvent(new Event('blur')));
    await page.keyboard.up('Space'); await sample(.6); silent(await sample(.22),'失焦后的轮声');

    await page.evaluate(()=>{
      const v=byId('volA');v.value=0;v.dispatchEvent(new Event('input'));
    });
    await sample(.55);
    await page.keyboard.down('Space');
    const muted=await sample(.28,true);
    active(muted,'重新收线'); assert.ok(muted.amb<.00005,'环境静音 '+JSON.stringify(muted));
    await page.keyboard.up('Space');
    await page.evaluate(()=>{const v=byId('volA');v.value=.8;v.dispatchEvent(new Event('input'))});
    await sample(.65); silent(await sample(.2),'线轮停止');
    await page.keyboard.press('Escape'); const stow=await sample(.55);
    active(stow,'收竿'); await sample(.6); silent(await sample(.2,true),'收竿返航');

    await page.locator('#fish-open').click(); await kit('float','boat','live-scad');
    await cast('wait'); silent(await sample(.22,true),'候漂');
    const bite=await page.evaluate(()=>{
      // Reproduce a giant from its eligible interval. Keep the game's normal selection, size and strength.
      const original=Fishing.beginBite;
      Fishing.beginBite=function(){
        const draw=pickFeedingFish, random=Math.random;
        Math.random=mulberry32(111);
        pickFeedingFish=(weight,rng,pool)=>{
          const weights=pool.map(weight), index=pool.findIndex(f=>f.id==='black-marlin');
          if(index<0 || weights[index]===0)throw new Error('黑枪鱼未进入这片水域的鱼口');
          const roll=(weights.slice(0,index).reduce((a,b)=>a+b,0)+weights[index]/2)/weights.reduce((a,b)=>a+b,0);
          return draw(weight,()=>{rng();return roll},pool);
        };
        try{return original.call(this)}finally{Math.random=random;pickFeedingFish=draw;Fishing.beginBite=original}
      };
      for(let i=0;i<1800 && Fishing.phase==='wait';i++)GAME.step(1/30);
      Math.random=mulberry32(707);return Fishing.catchFish?.weight;
    });
    assert.ok(bite>=65,'实钓的巨鱼 '+bite);
    await page.keyboard.press('Space'); await sample(.6);
    const initialLine=await page.evaluate(()=>Fishing.lineOut);
    const payout=await sample(1.55,true);
    assert.ok(await page.evaluate(start=>Fishing.lineOut>start+.1,initialLine),'鱼冲刺时实际出线');
    active(payout,'冲刺放线'); assert.ok(payout.gear.payout>.001 && payout.gear.wind===0,JSON.stringify(payout));
    const finish=await page.evaluate(async ()=>{
      const key=down=>window.dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{key:' ',code:'Space',bubbles:true,cancelable:true}));
      for(let i=0;i<4500 && Fishing.phase==='fight';i++){
        const reel=Fishing.held ? Fishing.tension<.72 : Fishing.tension<.46;
        if(reel!==Fishing.held)key(reel);
        GAME.step(1/30);
        // Exercise a complete breach/re-entry on the running audio clock before expediting the landing.
        if(i<150) {
          audioTrial.readContacts(); await new Promise(resolve=>setTimeout(resolve,18));
        }
      }
      key(false);return {phase:Fishing.phase,events:[...new Set(audioTrial.events)]};
    });
    assert.equal(finish.phase,'landed',JSON.stringify(finish));
    for(const kind of ['hook','breach','entry','tail','land','stow']) assert.ok(finish.events.includes(kind),kind+' '+JSON.stringify(finish));
    await sample(1.3); silent(await sample(.2),'靠舷结束收线');
    await page.locator('#fish-action').click(); const released=await sample(.65);
    active(released,'舷边放流拍水');
    assert.ok(await page.evaluate(()=>audioTrial.events.includes('release') && Fishing.phase==='ready'));
    const impacts=await page.evaluate(()=>audioTrial.impacts());
    for(const kind of ['tail','breach','entry','land','release']) assert.ok(impacts[kind]>.001,JSON.stringify(impacts));
    assert.ok(await page.evaluate(()=>audioTrial.surface.every(e=>e.kind==='breach' ? e.clear :
      e.kind==='entry' || e.kind==='tail' ? !e.clear : true)),'鱼体离开水面时没有尾拍水声');
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({winding,payout,released,stow,impacts,kg:bite}));
  } finally {await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1});
