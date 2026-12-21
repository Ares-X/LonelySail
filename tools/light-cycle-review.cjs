// Check the playable weather controls, polar light continuity and touch helm.
'use strict';
const {qaGamePath}=require('./qa-build.cjs');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {launchBrowser}=require('./browser.cjs');

const viewport={width:1280,height:720};
const mooringQuery='?test&practice';

async function context(browser,options={}) {
  const ctx=await browser.newContext({viewport,deviceScaleFactor:1,...options});
  await ctx.addInitScript(()=>{
    let seed=9848;
    Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  });
  return ctx;
}

async function checkPlayback(browser,file) {
  const ctx=await context(browser);const errors=[];const page=await ctx.newPage();
  page.on('pageerror',e=>errors.push(e.message));
  const result={};
  try{
    await page.goto(file);await page.locator('#launch').click();await page.locator('#launch').waitFor({state:'hidden'});
    await page.waitForFunction(()=>!!window.sailQA?.rendererReady);
    const start=await page.evaluate(()=>sailQA.S.simT);
    await page.keyboard.down('d');
    try{await page.waitForFunction(s=>sailQA.S.simT>s+.65,start);}finally{await page.keyboard.up('d');}
    result.ordinary=await page.evaluate(()=>({clock:sailQA.Weather.hour,sim:sailQA.S.simT,dist:sailQA.S.dist,rudder:sailQA.Boat.rudder}));
    assert.ok(result.ordinary.dist>0 && result.ordinary.rudder<-.05);
    await page.goto(file+mooringQuery);
    const options=await page.locator('#weather-mode option').evaluateAll(list=>list.map(o=>({name:o.textContent,value:Number(o.value)})));
    assert.ok(options.some(o=>o.value===-1));assert.equal(new Set(options.map(o=>o.value)).size,options.length);
    result.presets=[];
    for(const opt of [...options.filter(o=>o.value>=0),options.find(o=>o.value===-1)]){
      await page.locator('#deck-tools-toggle').click();
      await page.locator('#help-open').click();await page.locator('#help-tabs [data-manual=trial]').click();await page.locator('#weather-mode').selectOption(String(opt.value));
      const evidence=await page.evaluate(()=>{
        const {Weather}=sailQA;
        const sample=()=>[Weather.cur.rain,Weather.cur.fogA,Weather.cur.cloud,Weather.cur.lightning];
        let previous=sample(),maxStep=0;
        for(let i=0;i<36*30;i++){
          sailQA.step(1/30);const now=sample();
          maxStep=Math.max(maxStep,...now.map((v,j)=>Math.abs(v-previous[j])));previous=now;
        }
        sailQA.render();
        return {mode:Weather.ovr,maxStep,rain:Weather.cur.rain,fog:Weather.cur.fogA,cloud:Weather.cur.cloud,
          lightning:Weather.cur.lightning,halted:sailQA.runtimeHalted};
      });
      assert.equal(evidence.mode,opt.value);assert.ok(Number.isFinite(evidence.maxStep)&&evidence.maxStep<.15);
      assert.equal(evidence.halted,false);result.presets.push({...opt,...evidence});
    }
    for(let i=0;i<5;i++)await page.keyboard.press(']');
    result.continuity=await page.evaluate(()=>{
      const {Weather,Sky}=sailQA;
      let previous=[...Sky.zen,...Sky.hor,...Sky.ambTop],prevHour=Weather.hour,wraps=0,worst=0,atMidnight=0;
      for(let i=0;i<49*30;i++){
        sailQA.step(1/30);const now=[...Sky.zen,...Sky.hor,...Sky.ambTop];
        const d=Math.max(...now.map((v,j)=>Math.abs(v-previous[j])));
        if(prevHour>23&&Weather.hour<1){wraps++;atMidnight=Math.max(atMidnight,d);}
        worst=Math.max(worst,d);previous=now;prevHour=Weather.hour;
      }
      return {wraps,worst,atMidnight,step:1/30,clockRate:Weather.timeFlow};
    });
    assert.ok(result.continuity.wraps>=1&&Number.isFinite(result.continuity.worst));assert.ok(result.continuity.atMidnight<.1);
    await page.goto(file+mooringQuery);
    result.polarContinuity=await page.evaluate(()=>{
      const {Weather,Sky,Boat,Waves,Globe}=sailQA;
      const clear=Array.from(document.querySelector('#weather-mode').options).find(o=>o.textContent==='晴朗');
      Weather.setOverride(Number(clear.value));sailQA.warm(40);
      const air=structuredClone(Weather.cur),samples=[];
      for(const latitude of [83,90]){
        Waves.originZ=Globe.zAtLatitude(latitude/90)-Boat.z;
        Weather.update(0); // Settle the observing position before timing the fixed meridian.
        for(const hour of [12,0]){
          Weather.hour=(hour+24-10/60)%24;
          const first=Weather.hour,check={latitude:Globe.latitude(Weather.absZ())*90,center:hour,first};
          let prior,maxDelta=0;
          for(let i=0;i<=20;i++){
            if(i)Weather.update(1); // At the ordinary rate each step advances one minute of local time.
            Sky.update(air,Weather.hour);
            const sample=[...Sky.hor,...Sky.zen,...Sky.ambTop,...Sky.ambBot];
            if(prior)maxDelta=Math.max(maxDelta,...sample.map((value,c)=>Math.abs(value-prior[c])));
            if(i===10)check.crossing=Weather.hour;
            prior=sample;
          }
          samples.push({...check,end:Weather.hour,minuteSteps:20,maxDelta});
        }
      }
      return samples;
    });
    for(const s of result.polarContinuity){
      assert.ok(Math.abs(((s.crossing-s.center+36)%24)-12)<1e-6,JSON.stringify(s));
      assert.ok(Math.abs((s.end-s.first+24)%24-20/60)<1e-6,JSON.stringify(s));
      assert.ok(Number.isFinite(s.maxDelta)&&s.maxDelta<.02,JSON.stringify(s));
    }
    await page.goto(file+'?test&practice&scene=10');
    result.naturalRainEdge=await page.evaluate(()=>{
      sailQA.warm(10);sailQA.render();
      const w=sailQA.Weather;
      return {mode:w.ovr,localRain:w.cur.rain,rainbow:w.cur.rainbow,farStorm:w.farStorm,
        clock:w.hour};
    });
    const edge=result.naturalRainEdge;
    assert.ok(edge.mode===-1&&edge.localRain<.2&&edge.rainbow>.2&&edge.farStorm>.2,JSON.stringify(edge));
    assert.deepEqual(errors,[]);
  }finally{await ctx.close();}
  const mobile=await context(browser,{viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  try{
    const p=await mobile.newPage();p.on('pageerror',e=>errors.push(e.message));
    await p.goto(file);await p.locator('#launch').tap();
    await p.waitForFunction(()=>!!window.sailQA?.rendererReady);
    await p.locator('#deck-tools-toggle').tap();
    await p.locator('#help-open').tap();await p.locator('#help-tabs [data-manual=trial]').click();await p.locator('#weather-mode').selectOption({label:'雷暴'});
    await p.waitForFunction(()=>window.sailQA?.rendererReady && document.documentElement.dataset.boot==='ready');
    const box=await p.locator('#helm-axis').boundingBox();assert.ok(box);
    const cdp=await mobile.newCDPSession(p),point={x:box.x+box.width*.85,y:box.y+box.height/2};
    const t=await p.evaluate(()=>sailQA.S.simT);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});
    try {
      await p.waitForFunction(t=>sailQA.S.simT>t+.8 && sailQA.Boat.rudder<-.05,t);
      result.mobile=await p.evaluate(()=>{
        sailQA.render();
        return {viewport:[innerWidth,innerHeight],mode:sailQA.Weather.ovr,rudder:sailQA.Boat.rudder,sailed:sailQA.S.dist,halted:sailQA.runtimeHalted};
      });
    } finally {await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}
    const m=result.mobile;
    assert.ok(m.sailed>0&&m.rudder<-.05&&!m.halted,JSON.stringify(m));
    // Let the actual storm settle, then read the low-precision framebuffer at night.
    await p.keyboard.press('6');
    m.nightStorm=await p.evaluate(()=>{
      sailQA.warm(40);sailQA.render();
      const cv=document.querySelector('#c'),tiny=document.createElement('canvas');tiny.width=32;tiny.height=56;
      const ctx=tiny.getContext('2d',{willReadFrequently:true});ctx.drawImage(cv,0,0,32,56);
      const pixels=ctx.getImageData(0,0,32,56).data;let sum=0,peak=0,black=0;
      for(let i=0;i<pixels.length;i+=4){
        const l=.2126*pixels[i]+.7152*pixels[i+1]+.0722*pixels[i+2];
        sum+=l;peak=Math.max(peak,l);if(l<1)black++;
      }
      return {hour:sailQA.Weather.hour,rain:sailQA.Weather.cur.rain,meanLuma:sum/(32*56),peak,blackFraction:black/(32*56)};
    });
    assert.ok(m.nightStorm.rain>.65&&m.nightStorm.peak>8&&m.nightStorm.blackFraction<.98,JSON.stringify(m.nightStorm));
    assert.deepEqual(errors,[]);
  }finally{await mobile.close();}
  return result;
}

async function main() {
  assert.ok(process.argv.slice(2).every(arg=>arg==='--check'),'Usage: node tools/light-cycle-review.cjs [--check]');
  const url=pathToFileURL(qaGamePath()).href;
  const browser=await launchBrowser();
  try {
    const checks=await checkPlayback(browser,url);
    console.log('天气选项',checks.presets.length,'昼夜跨日',checks.continuity.wraps);
  } finally {await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
