'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const {waitForGameControls} = require('./game-ready.cjs');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {launchBrowser} = require('./browser.cjs');

const url=pathToFileURL(qaGamePath()).href;
async function check(page, storm) {
  const errors=[]; page.on('pageerror',e=>errors.push(e.message));
  await page.goto(url+'?test&scene=squall-passage&seed=132');
  // The manual-frame renderer is ready only after every voyage resource is in place.
  await waitForGameControls(page);
  const result=await page.evaluate(async storm=>{
    if (!window.sailQA?.rendererReady) throw Error(document.querySelector('#err').textContent);
    const w=sailQA.Weather;
    w.init(sailQA.OVR.find(p=>p.name===(storm?'风暴':'无风')));
    w.paused=true; w.hour=12.7;
    sailQA.Waves.setSea(w.cur.wind,w.cur.swell,w.cur.chop,w.cur.ripple);
    sailQA.warm(1.2);
    const height=()=>sailQA.Waves.height(sailQA.Boat.x,sailQA.Boat.z);
    const hull=[...sailQA.Boat.model];
    const baseHeight=height();
    const collect=()=> {
      sailQA.BreakerEvents.collect(w.cur,sailQA.S.simT);
      return sailQA.BreakerEvents.events.slice(0,sailQA.BreakerEvents.count).map(e=>JSON.parse(JSON.stringify(e)));
    };
    const before=collect();
    if (!storm) {
      sailQA.render();
      return {count:before.length,halted:sailQA.runtimeHalted};
    }

    const yaw=sailQA.Cam.yawOff;
    sailQA.Cam.yawOff+=1.6; sailQA.Cam.first=true; sailQA.Cam.update(0);
    const turned=collect();
    sailQA.Cam.yawOff=yaw; sailQA.Cam.first=true; sailQA.Cam.update(0);

    const {x:boatX,z:boatZ}=sailQA.Boat;
    sailQA.Waves.originX+=256; sailQA.Boat.x-=256;
    sailQA.Waves.originZ-=256; sailQA.Boat.z+=256;
    const rebased=collect();
    sailQA.Waves.originX-=256; sailQA.Boat.x=boatX;
    sailQA.Waves.originZ+=256; sailQA.Boat.z=boatZ;

    // Frame a real wind crest from just off its lee side.
    // Pick a crest whose middle is actually peeling above the trough.
    // A newly scheduled front has no visible geometry yet.
    const event=before.find(e=>{
      const age=sailQA.BreakerEvents.sectionAge(e,.5,sailQA.S.simT);
      if (age<.42 || age>.94) return false;
      const point=[];
      sailQA.BreakerEvents.section(e,.5,sailQA.S.simT,point);
      return sailQA.Waves.height(point[0]-sailQA.Waves.originX,point[1]-sailQA.Waves.originZ)>0;
    });
    if(!event)throw Error('Expected a world-space breaking crest in a developed storm');
    const center=[], later=[];
    sailQA.BreakerEvents.section(event,.5,sailQA.S.simT,center);
    sailQA.BreakerEvents.section(event,.5,sailQA.S.simT+.25,later);
    const range=Math.hypot(center[0]-w.absX(),center[1]-w.absZ());
    const x=center[0]-sailQA.Waves.originX, z=center[1]-sailQA.Waves.originZ;
    const ex=x-event.dx*15+event.dz*15, ez=z-event.dz*15-event.dx*15;
    sailQA.Cam.mode=3; sailQA.Cam.frameX=0; sailQA.Cam.frameY=0; sailQA.Cam.dbgFov=42;
    sailQA.Cam.dbgPos=[ex, Math.max(2.8,sailQA.Waves.height(ex,ez)+1.2),ez];
    sailQA.Cam.dbgTgt=[x,sailQA.Waves.height(x,z)+.2,z];
    sailQA.Cam.update(0);

    const deadline=performance.now()+10000;
    while(!sailQA.breakerLips.count && performance.now()<deadline){
      sailQA.render(); await new Promise(resolve=>setTimeout(resolve,16));
    }
    if(!sailQA.breakerLips.count)throw Error('Storm programs did not produce visible wave geometry');
    // The sheets and droplets must change the picture: the same frame with the pass skipped differs.
    const draw=sailQA.breakerLips.draw, drawSpray=sailQA.breakerLips.drawSpray;
    const frame=()=>{
      sailQA.render();
      const {canvas}=sailQA, plate=new OffscreenCanvas(canvas.width,canvas.height).getContext('2d',{willReadFrequently:true});
      plate.drawImage(canvas,0,0);
      return plate.getImageData(0,0,canvas.width,canvas.height).data;
    };
    const lipsOn=frame(), count=sailQA.breakerLips.count;
    sailQA.breakerLips.draw=function(){this.count=0;};
    const lipsOff=frame();
    sailQA.breakerLips.draw=draw;
    let changed=0;
    for(let i=0;i<lipsOn.length;i+=4)if(Math.max(Math.abs(lipsOn[i]-lipsOff[i]),Math.abs(lipsOn[i+1]-lipsOff[i+1]),Math.abs(lipsOn[i+2]-lipsOff[i+2]))>=5)changed++;
    let medium;
    {
      sailQA.render();
      const highProfile=sailQA.RT.profile,highEye=sailQA.Cam.dbgPos,highTarget=sailQA.Cam.dbgTgt;
      const selected=before.find(e=>e.seed>=.52 && e.strength>.20);
      if(!selected)throw Error('Missing medium-tier fixture');
      const point=[];sailQA.BreakerEvents.section(selected,.5,sailQA.S.simT,point);
      const mx=point[0]-sailQA.Waves.originX,mz=point[1]-sailQA.Waves.originZ;
      sailQA.Cam.dbgPos=[mx-selected.dx*15+selected.dz*15,3,mz-selected.dz*15-selected.dx*15];
      sailQA.Cam.dbgTgt=[mx,sailQA.Waves.height(mx,mz),mz];sailQA.Cam.update(0);
      // Use the native frame/depth targets; change only the supplemental draw tier.
      sailQA.breakerLips.draw=function(...args){sailQA.RT.profile=sailQA.renderProfiles.medium;try{return draw.apply(this,args);}finally{sailQA.RT.profile=highProfile;}};
      sailQA.breakerLips.drawSpray=function(...args){sailQA.RT.profile=sailQA.renderProfiles.medium;try{return drawSpray.apply(this,args);}finally{sailQA.RT.profile=highProfile;}};
      try{sailQA.render();medium={count:sailQA.breakerLips.count};}
      finally{
        sailQA.breakerLips.draw=draw;sailQA.breakerLips.drawSpray=drawSpray;
        sailQA.Cam.dbgPos=highEye;sailQA.Cam.dbgTgt=highTarget;sailQA.Cam.update(0);
      }
    }

    // No contact/physics alteration when the supplementary geometry is drawn.
    const sameHull=JSON.stringify([...sailQA.Boat.model])===JSON.stringify(hull);
    const sameBase=height()===baseHeight;
    const eventMotion=Math.hypot(later[0]-center[0],later[1]-center[1]);
    const profile=sailQA.RT.profile;
    sailQA.RT.profile={sectors:128};
    sailQA.breakerLips.draw(w.cur,sailQA.oceanGridCenter);
    const low=sailQA.breakerLips.count;
    sailQA.RT.profile=profile;
    w.init(sailQA.OVR.find(p=>p.name==='无风'));
    sailQA.Waves.setSea(w.cur.wind,w.cur.swell,w.cur.chop,w.cur.ripple);
    const calm=collect().length;
    return {before,turned,rebased,count,changed,low,calm,sameHull,sameBase,
      medium,eventMotion,speed:event.speed,range,halted:sailQA.runtimeHalted};
  },storm);
  assert.deepEqual(errors,[]);
  assert.equal(result.halted,false);
  return result;
}

async function main(){
  const browser=await launchBrowser();
  try {
    const page=await browser.newPage({viewport:{width:960,height:540},offline:true});
    try {
      const result=await check(page,true);
      assert.ok(result.before.length>0 && result.before.length<=12);
      assert.deepEqual(result.turned,result.before,'turning does not emit a new front');
      assert.deepEqual(result.rebased,result.before,'floating origin keeps release phase and location');
      assert.ok(result.range>20 && result.range<120);
      assert.ok(Math.abs(result.eventMotion-result.speed*.25)<1e-8);
      assert.ok(result.count>0 && result.count<=result.before.length);
      assert.ok(result.changed>6,'The wave sheets and droplets must show in the frame');
      assert.ok(result.medium.count>0);
      assert.ok(result.sameHull && result.sameBase);
      assert.equal(result.low,0);
      assert.equal(result.calm,0);
      console.log({events:result.before.length,drawn:result.count,changed:result.changed});
    } finally {await page.close();}
    const calm=await browser.newPage({viewport:{width:800,height:450},offline:true});
    try {assert.deepEqual(await check(calm,false),{count:0,halted:false});}
    finally {await calm.close();}
  } finally {await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
