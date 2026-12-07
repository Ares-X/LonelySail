// Test the ordinary voyage clock and the main WebGL sky pass in both formats.
'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright-core');
const game=pathToFileURL(path.resolve(process.argv[2] || qaGamePath())).href;

async function verify(browser, compatibility){
  const page=await browser.newPage({viewport:{width:640,height:450},reducedMotion:'reduce'});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  try {
    await page.addInitScript(({compatibility})=>{
      let seed=403;
      Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
      if(!compatibility) return;
      const get=WebGL2RenderingContext.prototype.getExtension;
      WebGL2RenderingContext.prototype.getExtension=function(name){
        return name==='EXT_color_buffer_float' ? null : get.call(this,name);
      };
    },{compatibility});
    await page.goto(game+'?test&scene=13');
    await page.waitForFunction(()=>window.sailQA?.rendererReady && !sailQA.startupPrograms);
    await page.evaluate(()=>sailQA.render());
    await page.locator('#cover-art').waitFor({state:'hidden'});
    const state=await page.evaluate(()=>{
      const meteor=sailQA.NightMeteors, clear={...sailQA.Weather.cur,cloud:.04,skyFog:.005,fogA:0,storm:0,rain:0,cirrus:0};
      function sky(hour=22.5) {
        Object.assign(sailQA.Weather.cur,clear);
        sailQA.Weather.hour=hour;
        sailQA.Weather.hourTgt=null;
        sailQA.Weather.paused=false;
        sailQA.Weather.timeFlow=1/60;
        sailQA.manualPace.fast=false;
        sailQA.Sky.update(sailQA.Weather.cur,hour);
      }
      function clock(seconds, sim=seconds, weather=sailQA.Weather.cur) {
        sailQA.S.wt=seconds; sailQA.S.simT=sim;
        meteor.update(weather);
      }
      const first=Array.from({length:60},(_,i)=>meteor.encounter(i)).find(event=>event && !event.fireball);
      const rare=Array.from({length:180},(_,i)=>meteor.encounter(i)).find(event=>event?.fireball);
      const count=start=>Array.from({length:360},(_,i)=>meteor.encounter(start+i)).filter(Boolean).length;
      const expected=JSON.stringify(meteor.encounter(Math.floor(first.when/24)));
      const reproducible=Array.from({length:10},()=>JSON.stringify(meteor.encounter(Math.floor(first.when/24)))).every(event=>event===expected);
      function begin(event=first, hour=22.5) {
        sky(hour);
        clock(event.when-2);
        clock(event.when-.03);
      }
      begin();
      const t=sailQA.S.simT;
      sailQA.step(.1);
      assertBrowser(meteor.active?.when===first.when && sailQA.S.simT>t && meteor.head[3]>0,
        'normal simulation must reach the meteor window');
      clock(first.when+.29);
      const head=Array.from(meteor.head), tail=Array.from(meteor.tail);
      sailQA.Cam.mode=3;
      sailQA.Cam.dbgPos=[sailQA.Boat.x,2.6,sailQA.Boat.z];
      sailQA.Cam.dbgTgt=sailQA.add3(sailQA.Cam.dbgPos,sailQA.norm3(sailQA.mix3(head,tail,.5)));
      sailQA.Cam.update(0);
      clock(first.when+.41);
      const moved=Math.hypot(...meteor.head.slice(0,3).map((x,i)=>x-head[i]));
      clock(first.when+1.1);
      const ended=meteor.active===null && meteor.head[3]===0;

      begin();
      sailQA.Weather.paused=true;
      clock(first.when-.03,first.when+.5);
      const paused=meteor.head[3]===0;
      sailQA.Weather.paused=false;
      clock(first.when+.15);
      sailQA.manualPace.fast=true;
      clock(first.when+.22);
      const fast=meteor.head[3]===0 && meteor.active===null && sailQA.voyageRate()===3;
      sailQA.manualPace.fast=false;
      clock(first.when+.35);
      const noBackfill=meteor.head[3]===0;
      begin(first,12);
      clock(first.when+.15);
      const daylight=meteor.head[3]===0;
      begin();
      sailQA.Weather.hourTgt=1;
      clock(first.when+.15);
      const jumping=meteor.head[3]===0;
      begin();
      clock(first.when+.15,first.when+.15,{...clear,rain:.8});
      const raining=meteor.head[3]===0;
      begin();
      clock(first.when+2);
      const skipped=meteor.head[3]===0;
      begin();
      sailQA.Weather.timeFlow=1/120;
      clock(first.when+.04,first.when+.08);
      clock(first.when+.60,first.when+1.2);
      const shortInSlowClock=meteor.head[3]===0;

      begin(rare);
      clock(rare.when+.55);
      assertBrowser(meteor.tail[3]===1 && meteor.head[3]>.5,'fireball must already be in flight');
      sailQA.Cam.mode=3; sailQA.Cam.dbgPos=[sailQA.Boat.x,2.6,sailQA.Boat.z];
      sailQA.Cam.dbgTgt=sailQA.add3(sailQA.Cam.dbgPos,sailQA.norm3(sailQA.mix3(meteor.head,meteor.tail,.48)));
      sailQA.Cam.dbgFov=52; sailQA.Cam.update(0);
      return {hour:sailQA.Weather.hour,reproducible,warm:count(0),rest:count(360),moved,ended,paused,fast,
        noBackfill,daylight,jumping,raining,skipped,shortInSlowClock,format:sailQA.COLOR_FORMAT_NAME,exposure:sailQA.Sky.expo};
      function assertBrowser(condition,message) {if(!condition) throw Error(message);}
    });
    assert.equal(state.format,compatibility?'SRGB8_ALPHA8':'RGBA16F');
    assert.ok(state.reproducible && state.warm>state.rest*2);
    assert.ok(state.moved>.015);
    for(const key of ['ended','paused','fast','noBackfill','daylight','jumping','raining','skipped','shortInSlowClock']) {
      assert.equal(state[key],true,key);
    }
    const visible=await page.evaluate(()=>{
      const snapshot=()=>{
        sailQA.render();
        const data=new Uint8Array(sailQA.RT.w*sailQA.RT.h*4);
        sailQA.gl.readPixels(0,0,sailQA.RT.w,sailQA.RT.h,sailQA.gl.RGBA,sailQA.gl.UNSIGNED_BYTE,data);
        return data;
      };
      const strength=sailQA.NightMeteors.head[3], on=snapshot();
      sailQA.NightMeteors.head[3]=0;
      const off=snapshot();
      let brighter=0,peak=0;
      for(let i=0;i<on.length;i+=4) {
        const light=Math.max(on[i]-off[i],on[i+1]-off[i+1],on[i+2]-off[i+2]);
        if(light>=18) brighter++;
        peak=Math.max(light,peak);
      }
      sailQA.NightMeteors.head[3]=strength;
      sailQA.render();
      return {brighter,peak,pixels:sailQA.RT.w*sailQA.RT.h,error:sailQA.gl.getError(),exposure:sailQA.Sky.expo};
    });
    assert.equal(visible.error,0);
    assert.equal(visible.exposure,state.exposure,'a local event cannot change the sky exposure');
    assert.ok(visible.peak>=60 && visible.brighter>=9 && visible.brighter<visible.pixels*.02,JSON.stringify(visible));
    if(process.env.METEOR_CAPTURE_DIR)
      await page.screenshot({path:path.join(process.env.METEOR_CAPTURE_DIR,state.format+'.png')});
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({state,visible}));
  } finally {await page.close();}
}
(async()=>{
  const browser=await chromium.launch({headless:true,channel:process.env.CHROME_CHANNEL || 'chrome',
    args:process.platform==='darwin'?['--use-angle=metal']:[]});
  try {await verify(browser,false); await verify(browser,true);}
  finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
