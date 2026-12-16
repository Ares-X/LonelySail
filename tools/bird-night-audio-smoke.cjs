// Render only the real seabird synth into Web Audio PCM; no ambience/score can enter this graph.
'use strict';
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {qaGamePath}=require('./qa-build.cjs');
const {launchBrowser}=require('./browser.cjs');
(async()=>{
  const game=qaGamePath();
  const browser=await launchBrowser();
  try {
    const page=await browser.newPage({viewport:{width:960,height:540}});
    const errors=[];
    page.on('pageerror',e=>errors.push(String(e)));
    await page.goto(pathToFileURL(game).href+'?test&scene=16&seed=273',{waitUntil:'commit'});
    await page.waitForFunction(()=>Boolean(window.sailQA?.rendererReady),{},{timeout:90000});
    const samples=await page.evaluate(async()=>{
      const {Birds,Cam,Sky,Weather,Snd}=sailQA;
      const out=[];
      const cases=[['day-near',.40,40],['night-near',-.30,40],['dawn-retained',-.015,40],['day-behind',.40,-40],['day-far',.40,400],['day-no-birds',.40,null]];
      // Scene 16 looks nearly straight down. Measure distance along the horizontal bearing.
      const bearing=Math.atan2(Cam.dir[0],Cam.dir[2]);
      const birdAt=d=>({
        kind:'gull',mode:'line',p:[Cam.pos[0]+Math.sin(bearing)*d,Cam.pos[1]+1,Cam.pos[2]+Math.cos(bearing)*d],
        v:[0,0,8],spd:8,life:100,ph:0,bank:0,t:0,flapK:0
      });
      const weather={...Weather.cur,storm:0,rain:0};
      const shims=['ctx','ready','ambientLevel','amb','revAmb','pink','g','flt'];
      const original=Object.fromEntries(shims.map(name=>[name,Snd[name]]));
      const oldSun=Sky.sunDir[1];
      try {
        let retained=null;
        for (const [name,sun,distance] of cases) {
          const ctx=new OfflineAudioContext(2,96000,48000);
          let oscillators=0;
          const oscillator=ctx.createOscillator.bind(ctx);
          ctx.createOscillator=()=>{oscillators++;return oscillator();};
          Object.assign(Snd,{ctx,ready:true,ambientLevel:1,
            amb:ctx.createGain(),revAmb:ctx.createGain(),pink:ctx.createBuffer(1,4800,48000),
            g(level){const g=ctx.createGain();g.gain.value=level;return g;},
            flt(type,f,q){const node=ctx.createBiquadFilter();node.type=type;node.frequency.value=f;node.Q.value=q;return node;}
          });
          Snd.amb.connect(ctx.destination);
          Sky.sunDir[1]=sun;
          const bird=distance===null?null:(name==='night-near'||name==='dawn-retained')?retained:birdAt(distance);
          if(name==='day-near')retained=bird;
          Birds.list=bird?[bird]:[];
          // Isolate scheduling from spawning. Same previously present bird transitions day to night.
          Birds.albaT=Birds.vT=100;
          Birds.flocked=new Set(sailQA.Islands.active.map(island=>island.id));
          Birds.lastCaller=null;
          Birds.callT=0;
          Birds.update(.02,weather);
          const result=await ctx.startRendering();
          let peak=0;
          for(let i=0;i<result.numberOfChannels;i++) for(const v of result.getChannelData(i))peak=Math.max(peak,Math.abs(v));
          out.push({name,oscillators,peak,preserved:bird?Birds.list.includes(bird):null,count:Birds.list.length});
        }
      }finally {
        Sky.sunDir[1]=oldSun;
        Object.assign(Snd,original);
      }
      return out;
    });
    console.log(JSON.stringify(samples));
    assert.deepEqual(errors,[]);
    const byName=Object.fromEntries(samples.map(x=>[x.name,x]));
    for(const name of ['day-near','dawn-retained','day-behind'])assert.ok(byName[name].oscillators>0 && byName[name].peak>.001,name);
    for(const name of ['day-far','day-no-birds'])assert.ok(byName[name].oscillators===0 && byName[name].peak===0,name);
    assert.equal(byName['night-near'].preserved,true);
    assert.equal(byName['night-near'].oscillators,0);
    assert.equal(byName['night-near'].peak,0,'a previously active day bird must not still call in deep night');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
