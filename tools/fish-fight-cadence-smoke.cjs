// Replay identical tackle, hooked specimens and timed player inputs through the
// foreground frame scheduler. The sea-finding tests cover the cast and bite.
'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {launchBrowser} = require('./browser.cjs');

const entry = process.argv[2] || qaGamePath();
const url = /^(https?|file):/.test(entry) ? new URL(entry) : pathToFileURL(path.resolve(entry));
url.searchParams.set('scene', 'flying-fish');
url.searchParams.set('test', '');
const capture = process.env.FISH_CADENCE_CAPTURE;

async function replay(browser, hz, stall, tactic, netTick) {
  const page = await browser.newPage({viewport:{width:840,height:560}});
  try {
    if (url.protocol==='file:') await page.context().setOffline(true);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(() => {
      let seed = 707;
      Math.random = () => {
        seed = Math.imul(seed,1664525) + 1013904223 >>> 0;
        return seed / 4294967296;
      };
    });
    await page.goto(url.href,{waitUntil:'domcontentloaded',timeout:90000});
    await page.waitForFunction(() => window.sailQA?.rendererReady && sailQA.Ledger.loaded,null,{timeout:90000});
    // Test mode holds requestAnimationFrame until the first frame is drawn.
    await page.evaluate(() => sailQA.render());
    await page.locator('#fish-open').click();
    const result = await page.evaluate(({hz,stall,tactic,netTick}) => {
      sailQA.Weather.hour=12; sailQA.Weather.paused=true; sailQA.Weather.init(sailQA.OVR.find(p=>p.name==='无风'));
      sailQA.Waves.setSea(sailQA.Weather.cur.wind,sailQA.Weather.cur.swell,sailQA.Weather.cur.chop,sailQA.Weather.cur.ripple);
      sailQA.warm(1.5);
      const f=sailQA.Fishing, heavy=tactic==='overload' || tactic==='give-line';
      const species=f.species.find(s=>s.id===(heavy?'black-marlin':'scad'));
      f.rodId=heavy?'boat':'shore';
      const length=heavy?2.5:.30;
      f.catchFish={species,length,weight:species.mass*length**3,
        bite:{...sailQA.fishingConditions(),ground:f.location().id,hour:12,rod:f.rodId,bait:f.baitId,method:f.method}};
      f.target=f.castPoint(sailQA.FishingStation.origin,sailQA.FishingStation.bearing,14);
      f.floatDepth=.7;
      f.angle=Math.atan2(f.target.x-sailQA.FishingStation.origin.x,f.target.z-sailQA.FishingStation.origin.z);
      f.distance=14;
      const key=(code,down)=>dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{
        code,key:{Space:' ',KeyN:'n'}[code] || code,bubbles:true,cancelable:true
      }));
      // Wildlife and spray can draw different quantities of random numbers at
      // different cadences. Give only the fish's successive runs the same draws.
      const nextRun=f.newRun, fishRandom=sailQA.mulberry32(27);
      f.newRun=function() {
        const random=Math.random;
        try {Math.random=fishRandom; return nextRun.call(this);}
        finally {Math.random=random;}
      };
      f.transition('bite','');
      key('Space',true); key('Space',false);
      if (f.phase!=='fight') throw Error('Hook input did not start the fight');
      const id=species.id, before={guide:f.records[id]?.count||0,hold:sailQA.Ledger.state.fishMarket.hold[id]?.count||0};
      const kg=f.catchFish.weight, samples=[];
      if (heavy) {
        key('ArrowRight',true); key('ArrowRight',false);
        key('ArrowUp',true); key('ArrowUp',false);
        key('Space',true);
      }
      let tick=0, missed=false, sawOpen=false, sawClose=false;
      // Use integer ticks divisible by each cadence. The 250 ms gap replaces
      // ordinary frames between 0.50 and 0.75 s, when no input changes.
      const increment=120/hz, start=sailQA.S.simT, workClock=performance.now;
      const started=performance.now();
      const fightStartLine=f.lineOut;
      let slipped=0, wound=0;
      let warning=null, pulses=0, firstPulse=null, warningStart=null, sag=0, bend=0;
      const play=sailQA.FishingSound.play;
      sailQA.FishingSound.play=function(event,...args) {
        if (event==='taut' || event==='slack') {
          pulses++;
          firstPulse ??= tick/120;
        }
        return play.call(this,event,...args);
      };
      const update=f.fight;
      f.fight=function(dt) {
        update.call(this,dt);
        if (this.phase==='fight') {slipped+=this.payoutRate*dt; wound+=this.windRate*dt;}
      };
      try {
        // Keep CPU-budget exhaustion out of the frame-frequency comparison.
        // frame-pacing-smoke exercises slow CPU budgets independently.
        performance.now=()=>started;
        const limit=tactic==='give-line'?3:20;
        while (tick<120*limit && f.phase==='fight') {
          if (tactic==='land') {
            if (tick===120) key('Space',true);
            if (f.rail?.missed) missed=true;
            // The first flash of the landing cue can be at the very edge of
            // reach. Watch it close, then lead the next turn: the hand leaves
            // the reel and the rim takes another 200 ms to enter the water.
            // Only the reference reads the cue. Replay that tick at every rate.
            if (missed && netTick===undefined && tick%4===0 && !Number.isFinite(f.rail.netAge)) {
              if (sawClose && f.canLand) netTick=tick;
              else if (sawOpen && !f.canLand) sawClose=true;
              else if (f.canLand) sawOpen=true;
            }
            if (tick===1200 || tick===netTick) {key('KeyN',true); key('KeyN',false);}
          }
          if (tactic==='give-line' && tick===120) {
            key('Space',false);
            key('ArrowDown',true); key('ArrowDown',false);
          }
          const ticks=stall && tick===60?30:increment;
          sailQA.advanceFrame(ticks/120);
          tick+=ticks;
          if (f.phase==='fight' && warning!==f.lineWarning) {
            warning=f.lineWarning; warningStart=tick/120;
          }
          if (warning) {
            const rod=sailQA.FishingRodMotion;
            sag=Math.max(sag,rod.sag); bend=Math.max(bend,-rod.bend.x);
          }
          if (tick<=360 && tick%60===0)
            samples.push({seconds:tick/120,line:f.lineOut,tension:f.tension,stamina:f.stamina});
          if (![f.lineOut,f.stamina,f.tension].every(Number.isFinite) || f.lineOut<0 || f.stamina<0)
            throw Error('Invalid fight state at '+tick/120+' s');
        }
        key('Space',false);
        if (f.phase!=='fight') {
          for(let i=0;i<3;i++) {key('KeyN',true); key('KeyN',false); sailQA.advanceFrame(1/60);}
        }
      } finally {performance.now=workClock; f.newRun=nextRun; f.fight=update; sailQA.FishingSound.play=play;}
      sailQA.render();
      return {warning,warningStart,sag,bend,firstPulse,pulses,hz,stall,tactic,missed,netTick,id,kg,before,samples,slipped,wound,startLine:fightStartLine,endLine:f.lineOut,
        elapsed:tick/120,simulated:sailQA.S.simT-start-(f.phase==='fight'?0:.05),
        phase:f.phase,message:f.message,bundle:document.querySelector('script[data-game]')?.dataset.game || 'offline'};
    },{hz,stall,tactic,netTick});
    if (result.phase==='landed') await page.waitForFunction(id=>sailQA.Ledger.state.fishMarket.hold[id]?.count>0,result.id);
    result.after=await page.evaluate(id=>({
      guide:sailQA.Fishing.records[id]?.count||0,hold:sailQA.Ledger.state.fishMarket.hold[id]?.count||0
    }),result.id);
    if (capture && hz===60 && !stall) {
      fs.mkdirSync(capture,{recursive:true});
      await page.screenshot({path:path.join(capture,tactic+'.png')});
    }
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify(result));
    return result;
  } finally {await page.close();}
}

async function main() {
  const browser=await launchBrowser();
  try {
    for (const tactic of ['land','overload','give-line','slack']) {
      const runs=[];
      for (const [hz,stall] of [[60,false],[30,false],[120,false],[60,true]]) {
        const r=await replay(browser,hz,stall,tactic,runs[0]?.netTick);
        const label=tactic+' at '+hz+' Hz'+(stall?' with 250 ms gap':'');
        assert.ok(Math.abs(r.elapsed-r.simulated)<1e-5,label+' ran at normal voyage speed');
        const landed=tactic==='land'?1:0;
        assert.deepEqual(r.after,{guide:r.before.guide+landed,hold:r.before.hold+landed},label+' settlement');
        if (tactic==='land') {
          assert.ok(r.missed && r.netTick>1200,label+' missed the out-of-reach fish before a second scoop');
          assert.equal(r.phase,'landed',label);
          assert.ok(r.wound>8,label+' reels to the gunwale');
        } else if (tactic==='give-line') {
          assert.equal(r.phase,'fight',label+' survives the run');
          assert.ok(r.slipped>.4 && r.wound>.3,label+' clutch and reel both work');
        } else {
          assert.equal(r.phase,'lost',label);
          assert.equal(r.warning,tactic==='overload'?'taut':'slack',label);
          assert.ok(r.elapsed-r.warningStart>=1 && r.pulses>=3 && r.elapsed-r.firstPulse>=1,label+' one second of visible and audible warning');
          assert.ok(tactic==='overload'?r.bend>.7:r.sag>.15,label+' bent rod or slack line');
          console.log(label,r.warning,(r.elapsed-r.warningStart).toFixed(3)+' s',r.pulses+' pulses');
          if (tactic==='overload') assert.match(r.message,/线绷断/,label);
          else assert.equal(r.message,'钓线张力不足，鱼甩头脱钩了。',label);
        }
        runs.push(r);
      }
      const reference=runs[0];
      for (const r of runs.slice(1)) {
        assert.equal(r.kg,reference.kg);
        assert.ok(Math.abs(r.elapsed-reference.elapsed)<=1/30+1e-6,'the outcome stays within one 30 Hz frame');
        assert.equal(r.samples.length,reference.samples.length);
        for (const [i,s] of r.samples.entries()) {
          const base=reference.samples[i];
          assert.equal(s.seconds,base.seconds);
          assert.ok(Math.abs(s.line-base.line)<.1 && Math.abs(s.tension-base.tension)<.04 &&
            Math.abs(s.stamina-base.stamina)<.03,'rod response at '+s.seconds+' s: '+JSON.stringify({s,base}));
        }
      }
    }
  } finally {await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
