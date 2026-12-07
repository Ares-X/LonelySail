'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright-core');

const url=pathToFileURL(path.join(__dirname,'..','lone_sail_v2.html')).href;
async function check(page, storm) {
  const errors=[]; page.on('pageerror',e=>errors.push(e.message));
  await page.goto(url+'?test&scene=squall-passage&seed=132');
  const result=await page.evaluate(async storm=>{
    if (!window.GAME) throw Error(document.querySelector('#err').textContent);
    const w=Weather;
    w.init(OVR.find(p=>p.name===(storm?'风暴':'无风')));
    w.paused=true; w.hour=12.7;
    Waves.setSea(w.cur.wind,w.cur.swell,w.cur.chop,w.cur.ripple);
    GAME.warm(1.2);
    const height=()=>Waves.height(Boat.x,Boat.z);
    const hull=[...Boat.model];
    const baseHeight=height();
    const collect=()=> {
      BreakerEvents.collect(w.cur,S.simT);
      return BreakerEvents.events.slice(0,BreakerEvents.count).map(e=>JSON.parse(JSON.stringify(e)));
    };
    const before=collect();
    if (!storm) {
      GAME.render();
      return {count:before.length,program:!!breakerLips.program,gl:gl.getError()};
    }

    const yaw=Cam.yawOff;
    Cam.yawOff+=1.6; Cam.first=true; Cam.update(0);
    const turned=collect();
    Cam.yawOff=yaw; Cam.first=true; Cam.update(0);

    const {x:boatX,z:boatZ}=Boat;
    Waves.originX+=256; Boat.x-=256;
    Waves.originZ-=256; Boat.z+=256;
    const rebased=collect();
    Waves.originX-=256; Boat.x=boatX;
    Waves.originZ+=256; Boat.z=boatZ;

    // Frame a real wind crest from just off its lee side.
    const event=before.find(e=>e.col===137 && e.row===1601) || before.find(e=>e.strength>.55) || before[0];
    if(!event)throw Error('Expected a world-space breaking crest in a developed storm');
    const center=[], later=[];
    BreakerEvents.section(event,.5,S.simT,center);
    BreakerEvents.section(event,.5,S.simT+.25,later);
    const range=Math.hypot(center[0]-w.absX(),center[1]-w.absZ());
    const x=center[0]-Waves.originX, z=center[1]-Waves.originZ;
    const ex=x-event.dx*15+event.dz*15, ez=z-event.dz*15-event.dx*15;
    Cam.mode=3; Cam.frameX=0; Cam.frameY=0; Cam.dbgFov=42;
    Cam.dbgPos=[ex, Math.max(2.8,Waves.height(ex,ez)+1.2),ez];
    Cam.dbgTgt=[x,Waves.height(x,z)+.2,z];
    Cam.update(0);

    const deadline=performance.now()+10000;
    while(!breakerLips.mesh && performance.now()<deadline){
      GAME.render(); await new Promise(resolve=>setTimeout(resolve,16));
    }
    if(!breakerLips.mesh)throw Error('Storm programs did not produce visible wave geometry');
    const triangles=[], droplets=[];
    const drawElements=gl.drawElementsInstanced, drawArrays=gl.drawArraysInstanced;
    gl.drawElementsInstanced=function(mode,n,type,offset,count){
      if(this.getParameter(this.CURRENT_PROGRAM)===breakerLips.program.p)
        triangles.push(n*count/3);
      return drawElements.call(this,mode,n,type,offset,count);
    };
    gl.drawArraysInstanced=function(mode,offset,n,count){
      if(this.getParameter(this.CURRENT_PROGRAM)===breakerLips.spray.p)
        droplets.push(n*count);
      return drawArrays.call(this,mode,offset,n,count);
    };
    try { GAME.render(); }
    finally {
      gl.drawElementsInstanced=drawElements;
      gl.drawArraysInstanced=drawArrays;
    }

    // No contact/physics alteration when the supplementary geometry is drawn.
    const sameHull=JSON.stringify([...Boat.model])===JSON.stringify(hull);
    const sameBase=height()===baseHeight;
    const eventMotion=Math.hypot(later[0]-center[0],later[1]-center[1]);
    const maxLipTriangles=2*BREAKER_LIMIT*BREAKER_RIBS*BREAKER_ROWS;

    const profile=RT.profile;
    RT.profile={sectors:128};
    breakerLips.draw(w.cur,oceanGridCenter);
    const low=breakerLips.count;
    if(breakerLips.program || breakerLips.mesh)throw Error('Low tier retained storm geometry');
    RT.profile=profile;
    w.init(OVR.find(p=>p.name==='无风'));
    Waves.setSea(w.cur.wind,w.cur.swell,w.cur.chop,w.cur.ripple);
    const calm=collect().length;
    return {before,turned,rebased,triangles,droplets,maxLipTriangles,low,calm,sameHull,sameBase,
      eventMotion,speed:event.speed,range,format:COLOR_FORMAT_NAME,gl:gl.getError()};
  },storm);
  assert.deepEqual(errors,[]);
  assert.equal(result.gl,0);
  return result;
}

async function main(){
  const browser=await chromium.launch({headless:true,channel:process.env.CHROME_CHANNEL || 'chrome',
    args:process.platform==='darwin'?['--use-angle=metal']:[]});
  try {
    for(const format of ['float','srgb8']) {
      const page=await browser.newPage({viewport:{width:960,height:540},offline:true});
      try {
        if(format==='srgb8') await page.addInitScript(()=>{
          const original=WebGL2RenderingContext.prototype.getExtension;
          WebGL2RenderingContext.prototype.getExtension=function(name){
            return name==='EXT_color_buffer_float'?null:original.call(this,name);
          };
        });
        const result=await check(page,true);
        if(format==='srgb8') assert.equal(result.format,'SRGB8_ALPHA8');
        assert.ok(result.before.length>0 && result.before.length<=12);
        assert.deepEqual(result.turned,result.before,'turning does not emit a new front');
        assert.deepEqual(result.rebased,result.before,'floating origin keeps release phase and location');
        assert.ok(result.range>20 && result.range<120);
        assert.ok(Math.abs(result.eventMotion-result.speed*.25)<1e-8);
        assert.equal(result.triangles.length,1);
        assert.equal(result.droplets.length,1);
        assert.ok(result.triangles[0]>0 && result.triangles[0]<=result.maxLipTriangles);
        assert.ok(result.droplets[0]>0 && result.droplets[0]<=384);
        assert.ok(result.sameHull && result.sameBase);
        assert.equal(result.low,0);
        assert.equal(result.calm,0);
        console.log(result.format,{events:result.before.length,triangles:result.triangles[0],droplets:result.droplets[0]});
      } finally {await page.close();}
    }
    const page=await browser.newPage({viewport:{width:800,height:450},offline:true});
    try {assert.deepEqual(await check(page,false),{count:0,program:false,gl:0});}
    finally {await page.close();}
  } finally {await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
