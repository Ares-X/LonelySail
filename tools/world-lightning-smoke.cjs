'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {launchBrowser} = require('./browser.cjs');

function exerciseLightning() {
  const weather={lightning:1};
  const intervals=[30,60].map(rate=>{
    sailQA.Storm.timer=100;
    sailQA.Storm.strike={age:0,decay:.059,strength:1,strokes:[[0,1],[.223,.54],[.414,.8]]};
    let exposure=0;
    for(let frame=0;frame<rate;frame++){
      sailQA.Storm.update(1/rate,weather);
      exposure+=sailQA.Storm.flash/rate;
    }
    return exposure;
  });

  // An already-started flash cannot survive a long foreground render stall
  // just because the voyage clock caps its work at half a second per frame.
  sailQA.Storm.timer=100;
  sailQA.Storm.strike={age:0,decay:.059,strength:1,strokes:[[0,1]]};
  sailQA.advanceFrame(6);
  const expiredAfterStall=sailQA.Storm.flash===0 && sailQA.Storm.strike===null;

  const storm=sailQA.OVR.find(entry=>entry.name==='雷暴');
  sailQA.Weather.hour=17.25; sailQA.Weather.init(storm); sailQA.Sky.update(sailQA.Weather.cur,sailQA.Weather.hour);
  sailQA.Cam.mode=3; sailQA.Cam.dbgPos=[-10,6,-18]; sailQA.Cam.dbgTgt=[0,20,130]; sailQA.Cam.dbgFov=62; sailQA.Cam.update(0);
  const random=Math.random;
  try{
    sailQA.Storm.timer=0; sailQA.Storm.kind=null; sailQA.Storm.remainingKinds=[];
    sailQA.Waves.windAng=0;
    Math.random=()=>.5;
    sailQA.Storm.update(1/60,weather);
  }finally{ Math.random=random; }
  const strike=sailQA.Storm.strike;
  const {x,y,z}=sailQA.Storm.listener();
  const delay=sailQA.thunderDelay(strike,{x,y,z});
  const timed=[343,1029].map(m=>sailQA.thunderDelay({x,y,z:z+m},{x,y,z}));
  const actual=sailQA.Storm.pending.delay;
  const center=[strike.x,strike.y,strike.z];
  const firstLine=Array.from(sailQA.Storm.segments);
  sailQA.Storm.generateChannel(strike);
  const deterministic=sailQA.Storm.segments.every((value,i)=>value===firstLine[i] && Number.isFinite(value));
  sailQA.Storm.prepareLight();
  const before=Array.from(sailQA.Storm.light);
  sailQA.Waves.originX+=sailQA.Globe.width+290; sailQA.Waves.originZ+=144;
  sailQA.Storm.prepareLight();
  const rebased=Array.from(sailQA.Storm.light);
  sailQA.Waves.originX-=sailQA.Globe.width+290; sailQA.Waves.originZ-=144;
  sailQA.Storm.prepareLight();

  sailQA.render();

  return {intervals, timed, delay, actual, deterministic, count:sailQA.Storm.segmentCount, before, rebased,
    center, after:[strike.x,strike.y,strike.z], kind:strike.kind, expiredAfterStall, halted:sailQA.runtimeHalted};
}

async function main(){
  const {env}=process;
  const browser=await launchBrowser({channel:env.CHROME_CHANNEL || 'chrome'});
  try{
    const page=await browser.newPage({viewport:{width:640,height:360}});
    try{
      const errors=[];
      page.on('pageerror',error=>errors.push(error.message));
      const url=pathToFileURL(path.resolve(process.argv[2] || qaGamePath()));
      await page.goto(url.href+'?test&scene=04');
      await page.waitForFunction(()=>Boolean(window.sailQA?.rendererReady),{},{timeout:45000});
      const result=await page.evaluate(exerciseLightning);
      console.log(JSON.stringify(result));
      assert.deepEqual(errors,[]);
      assert.deepEqual(result.timed,[1,3]);
      assert.ok(result.delay>.6 && result.delay<7 && result.actual===result.delay);
      assert.ok(result.deterministic && result.count>24 && result.count<=512);
      assert.ok(result.expiredAfterStall);
      assert.ok(Math.abs(result.intervals[0]/result.intervals[1]-1)<.10);
      assert.deepEqual(result.center,result.after);
      assert.ok(Math.abs(result.before[0]-290-result.rebased[0])<.001);
      assert.ok(Math.abs(result.before[2]-144-result.rebased[2])<.001);
      assert.equal(result.halted,false);
    }finally{ await page.close(); }
  }finally{ await browser.close(); }
}

main().catch(error=>{console.error(error);process.exitCode=1;});
