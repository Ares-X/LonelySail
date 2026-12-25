'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { pathToFileURL } = require('node:url');
const { launchBrowser } = require('../browser.cjs');
const { acquireGpuSlot } = require('../gpu-lock.cjs');
const { qaGamePath } = require('../qa-build.cjs');
const { captureSeed, seedGame } = require('../performance-scenes.cjs');
const { finishCoastWork, installMigration } = require('./compare.cjs');
const { webgpuArgs } = require('./run.cjs');

const sites = ['verdant-atoll','star-tide','polar-drift'];
const day = 24*60;
const phases = [12*day,36*day];

function distribution({sites,phases,day}) {
  const {Weather,SeaRegions,Sky,S,Boat,Waves,Globe}=sailQA;
  return sites.map(id=>{
    const {x,z}=SeaRegions.places.find(p=>p.id===id);
    const rows=phases.map(center=>{
      let rain=0,pours=0,fog=0,snow=0,clear=0;
      for(let i=0;i<256;i++){
        const t=center+(i-128)*33;
        const w=Weather.forecastAt(x+900*Math.sin(i*.67),z+540*Math.cos(i*.47),t,7);
        rain+=w.rain; snow+=Number(w.snow>.05); fog+=w.fogA;
        pours+=Number(w.rain>.05); clear+=Number(w.cloud<.45 && w.rain<.02);
      }
      return {rain:rain/256,fog:fog/256,snow,pours,clear};
    });
    const x0=Weather.absX(), z0=Weather.absZ(), wt=S.wt;
    Waves.originX=x-Boat.x; Waves.originZ=z-Boat.z;
    const daylight=phases.map(t=>{
      const w=Weather.forecastAt(x,z,t,12);
      let hours=0;
      const skyWeather={...Weather.cur,solarSeason:w.solarSeason};
      for(let i=0;i<96;i++){
        Sky.update(skyWeather,(i+.5)/4);
        // The higher body drives both the shadow map and the ocean highlights.
        if(!(Sky.sunDir[1]*Sky.moonDir[1]<=0))throw Error(id+' inconsistent sun and moon at '+t+' / '+i);
        if(Sky.sunDir[1]>0)hours+=.25;
      }
      return hours;
    });
    let largestStep=0;
    const season=t=>Weather.forecastAt(x,z,t,10);
    for(let j=-10;j<10;j++){
      const a=season(48*day+j),b=season(48*day+j+1);
      largestStep=Math.max(largestStep,Math.abs(a.solarSeason-b.solarSeason));
    }
    Waves.originX=x0-Boat.x; Waves.originZ=z0-Boat.z; S.wt=wt;
    Sky.update(Weather.cur,Weather.hour);
    let coastStep=0;
    for(let i=0;i<120;i++){
      const zz=z+(i-60)*64;
      const a=Weather.forecastAt(x,zz,phases[1],10);
      const b=Weather.forecastAt(x,zz+64,phases[1],10);
      coastStep=Math.max(coastStep,Math.abs(a.iceSeason-b.iceSeason));
    }
    const left=Weather.forecastAt(x,z,phases[1],10), wrapped=Weather.forecastAt(x+Globe.width,z,phases[1],10);
    return {id,rows,daylight,largestStep,coastStep,wrapDelta:Math.abs(left.rain-wrapped.rain)};
  });
}

function sampleTimes({site,phases}) {
  const {Weather}=sailQA;
  return phases.map((center,phase)=>{
    const samples=Array.from({length:64},(_,i)=>{
      const time=center+(i-32)*45;
      return {time,...Weather.forecastAt(Weather.absX(),Weather.absZ(),time,10)};
    }).sort((a,b)=>site==='polar-drift'?a.snow-b.snow:a.rain-b.rain);
    return samples[site==='polar-drift'?55:phase===0?46:16].time;
  });
}

async function capture(page,t) {
  return page.evaluate(async time=>{
    const {S,Weather,Sky,Cam,Boat,WMap,rendererInfo}=sailQA;
    Weather.hour=10; Weather.hourTgt=null; Weather.paused=true;
    Weather.setOverride(-1);
    S.wt=time;
    Weather.init();
    Sky.update(Weather.cur,Weather.hour);
    WMap.build();
    if(!sailQA.render()) throw Error('Season frame was not submitted');
    const uri=sailQA.canvas.toDataURL('image/png');
    await window.__sync();
    if(window.__faults.length) throw Error(window.__faults.join('\n'));
    const W=Weather.cur, canvas=sailQA.canvas;
    return {uri,pose:[Boat.x,Boat.y,Boat.z,Boat.heading,...Cam.vp],
      weather:{rain:W.rain,snow:W.snow,fog:W.fogA,cloud:W.cloud,ice:W.iceSeason,sun:Sky.sunDir},renderer:rendererInfo.actual,
      width:canvas.width,height:canvas.height};
  },t);
}
async function recoverOldChart(browser,file,polar) {
  const context=await browser.newContext({offline:true});
  try {
    const page=await context.newPage();
    await page.addInitScript(({x,z})=>{
      // The existing recovery checkpoint has no seasonal fields.
      history.replaceState({loneSailPosition:{x,z,heading:0,u:0,v:0,area:.5,sheet:.7,
        hour:10,distance:800,airTime:36*24*60,weather:-1,autoTrim:true,ship:'sloop'}},'');
    },polar);
    await page.goto(file+'?test&graphics=safe');
    await page.waitForFunction(()=>window.sailQA?.rendererReady,null,{timeout:120000});
    return await page.evaluate(()=>{
      const {S,Weather}=sailQA;
      return {airTime:S.wt,hour:Weather.hour,ice:Weather.cur.iceSeason};
    });
  }finally{await context.close();}
}
async function main() {
  const output=path.resolve(process.argv[2] || 'output/season-review');
  fs.mkdirSync(output,{recursive:true});
  const file=pathToFileURL(qaGamePath()).href;
  const lock=acquireGpuSlot('regional seasons');
  let browser;
  try {
    browser=await launchBrowser({args:webgpuArgs()});
    const result={seed:captureSeed,capture:[],distribution:null};
    let polar;
    for(const [site,quality] of [...sites.map(id=>[id,1]),['polar-drift',.7]]){
      lock.touch();
      const context=await browser.newContext({viewport:{width:1120,height:672},deviceScaleFactor:1,offline:true});
      try {
        const page=await context.newPage(), errors=[];
        page.on('pageerror',err=>errors.push(err.message));
        await page.addInitScript(seedGame,captureSeed);
        await page.goto(file+'?test&practice&scene='+site+'&seed='+captureSeed);
        await page.waitForFunction(()=>window.sailQA?.rendererReady,null,{timeout:120000});
        await page.evaluate(installMigration);
        await page.evaluate(q=>{
          sailQA.RenderResolution.automatic=false;
          sailQA.RT.quality=q;
          sailQA.RenderResolution.observe(0);
        },quality);
        await page.waitForFunction(()=>{sailQA.resize();return !sailQA.RT.confirming && sailQA.RT.profile===sailQA.RenderResolution.profile();},null,{timeout:60000});
        await page.evaluate(finishCoastWork);
        await page.evaluate(()=>sailQA.render());
        await page.waitForFunction(()=>sailQA.Sleeper?.state!=='loading',null,{timeout:120000});
        if(!result.distribution)result.distribution=await page.evaluate(distribution,{sites,phases,day});
        // Populate the real near-field state and frame the voyage once.
        await page.evaluate(()=>{sailQA.step(1/30);sailQA.render();});
        await page.evaluate(finishCoastWork);
        await page.evaluate(()=>sailQA.render());
        await page.waitForFunction(()=>sailQA.Sleeper?.state!=='loading',null,{timeout:120000});
        if(site==='polar-drift')polar=await page.evaluate(()=>({x:sailQA.Weather.absX(),z:sailQA.Weather.absZ()}));
        const times=await page.evaluate(sampleTimes,{site,phases});
        const pair=[];
        for(const [i,time] of times.entries()){
          const {uri,...shot}=await capture(page,time);
          const data=Buffer.from(uri.split(',')[1],'base64'), name=site+'-'+quality+'-'+i+'.png';
          assert.ok(data.length>30000);
          assert.equal(shot.renderer,'webgpu');
          fs.writeFileSync(path.join(output,name),data);
          pair.push({...shot,time,name,hash:createHash('sha256').update(data).digest('hex')});
        }
        assert.deepEqual(pair[0].pose,pair[1].pose);
        assert.notEqual(pair[0].hash,pair[1].hash);
        assert.deepEqual(errors,[]);
        const progressed=await page.evaluate(()=>{
          const {S,Weather,step}=sailQA, before=S.wt;
          step(1/30);
          const held=S.wt;
          Weather.paused=false;step(1/30);
          return {before,held,after:S.wt};
        });
        assert.equal(progressed.held,progressed.before);
        assert.ok(progressed.after>progressed.held);
        result.capture.push({site,quality,pair,progressed});
        console.log(site,quality,pair.map(f=>f.weather));
      }finally{await context.close();}
    }
    const [atoll,transition,north]=result.distribution;
    result.recovery=await recoverOldChart(browser,file,polar);
    fs.writeFileSync(path.join(output,'results.json'),JSON.stringify(result,null,2));
    assert.ok(Math.abs(result.recovery.airTime-36*day)<2 && result.recovery.ice<-.8);
    assert.ok(atoll.rows[0].pours>atoll.rows[1].pours && atoll.rows[0].fog>atoll.rows[1].fog);
    assert.ok(transition.rows[0].rain>transition.rows[1].rain);
    assert.ok(north.rows[1].snow>0 && north.rows[1].snow<256 && north.daylight[0]>north.daylight[1]);
    assert.ok([atoll,transition].every(r=>r.rows.every(p=>p.snow===0)));
    assert.ok(result.distribution.every(r=>r.largestStep<.001 && r.coastStep<.03 && r.wrapDelta<1e-6));
  }finally{try{await browser?.close();}finally{lock.release();}}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
