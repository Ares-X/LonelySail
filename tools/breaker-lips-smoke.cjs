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
      return {count:before.length,program:!!sailQA.breakerLips.program,gl:sailQA.gl.getError()};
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
    const event=before.find(e=>e.col===137 && e.row===1601) || before.find(e=>e.strength>.55) || before[0];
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
    while(!sailQA.breakerLips.mesh && performance.now()<deadline){
      sailQA.render(); await new Promise(resolve=>setTimeout(resolve,16));
    }
    if(!sailQA.breakerLips.mesh)throw Error('Storm programs did not produce visible wave geometry');
    const triangles=[], droplets=[];
    let medium;
    const drawElements=sailQA.gl.drawElementsInstanced, drawArrays=sailQA.gl.drawArraysInstanced;
    sailQA.gl.drawElementsInstanced=function(mode,n,type,offset,count){
      if(this.getParameter(this.CURRENT_PROGRAM)===sailQA.breakerLips.program.p)
        triangles.push(n*count/3);
      return drawElements.call(this,mode,n,type,offset,count);
    };
    sailQA.gl.drawArraysInstanced=function(mode,offset,n,count){
      if(this.getParameter(this.CURRENT_PROGRAM)===sailQA.breakerLips.spray.p)
        droplets.push(n*count);
      return drawArrays.call(this,mode,offset,n,count);
    };
    try {
      sailQA.render();
      const actual=sailQA.breakerLips.draw,spray=sailQA.breakerLips.drawSpray;
      const highProfile=sailQA.RT.profile,highEye=sailQA.Cam.dbgPos,highTarget=sailQA.Cam.dbgTgt;
      const selected=before.find(e=>e.seed>=.52 && e.strength>.20);
      if(!selected)throw Error('Missing medium-tier fixture');
      const point=[];sailQA.BreakerEvents.section(selected,.5,sailQA.S.simT,point);
      const mx=point[0]-sailQA.Waves.originX,mz=point[1]-sailQA.Waves.originZ;
      sailQA.Cam.dbgPos=[mx-selected.dx*15+selected.dz*15,3,mz-selected.dz*15-selected.dx*15];
      sailQA.Cam.dbgTgt=[mx,sailQA.Waves.height(mx,mz),mz];sailQA.Cam.update(0);
      // Use the native frame/depth targets; change only the supplemental draw tier.
      sailQA.breakerLips.draw=function(...args){sailQA.RT.profile=sailQA.renderProfiles.medium;try{return actual.apply(this,args);}finally{sailQA.RT.profile=highProfile;}};
      sailQA.breakerLips.drawSpray=function(...args){sailQA.RT.profile=sailQA.renderProfiles.medium;try{return spray.apply(this,args);}finally{sailQA.RT.profile=highProfile;}};
      try{sailQA.render();medium={count:sailQA.breakerLips.count,triangles:triangles.pop(),droplets:droplets.pop()};}
      finally{
        sailQA.breakerLips.draw=actual;sailQA.breakerLips.drawSpray=spray;
        sailQA.Cam.dbgPos=highEye;sailQA.Cam.dbgTgt=highTarget;sailQA.Cam.update(0);
      }
    } finally {
      sailQA.gl.drawElementsInstanced=drawElements;
      sailQA.gl.drawArraysInstanced=drawArrays;
    }

    // No contact/physics alteration when the supplementary geometry is drawn.
    const sameHull=JSON.stringify([...sailQA.Boat.model])===JSON.stringify(hull);
    const sameBase=height()===baseHeight;
    const eventMotion=Math.hypot(later[0]-center[0],later[1]-center[1]);
    const maxLipTriangles=2*sailQA.BREAKER_LIMIT*sailQA.BREAKER_RIBS*sailQA.BREAKER_ROWS;

    // Sample the *drawn* scene depth with the production vertices. Ignore blended colour
    // and separate the submerged first 2.5% of each active rib from its upper edge.
    let contact;
    if(sailQA.COLOR_FORMAT_NAME==='RGBA16F'){
      const probe=sailQA.program(sailQA.VS_BREAKER_LIP,sailQA.PREC+`
        in vec2 vPatch; in vec4 vEvent;
        uniform vec2 uBand; out vec4 o;
        void main(){
          if(vEvent.x<.12 || vEvent.y>.79 || vPatch.y<uBand.x || vPatch.y>uBand.y)discard;
          o=vec4(1.);
        }`,'breaker contact probe',null);
      const actual=sailQA.breakerLips.draw,queries=[];
      sailQA.breakerLips.draw=function(weather,centre,timer){
        actual.call(this,weather,centre,timer);
        if(!this.count)return;
        if(sailQA.gl.getParameter(sailQA.gl.DRAW_FRAMEBUFFER_BINDING)!==(sailQA.RT.ms || sailQA.RT.sceneFBO) ||
          !sailQA.gl.isEnabled(sailQA.gl.DEPTH_TEST) || sailQA.gl.getParameter(sailQA.gl.DEPTH_WRITEMASK))throw Error('Unexpected breaker depth state');
        this.bindEvents(probe);
        sailQA.setU(probe,'uOceanCenter',centre);sailQA.setU(probe,'uAngularPitch',sailQA.TAU/sailQA.RT.profile.sectors);
        const full=6*sailQA.BREAKER_RIBS*sailQA.BREAKER_ROWS,medium=sailQA.RT.profile.sectors<320;
        const test=(lo,hi)=>{
          sailQA.setU(probe,'uBand',[lo,hi]);
          const q=sailQA.gl.createQuery();sailQA.gl.beginQuery(sailQA.gl.ANY_SAMPLES_PASSED,q);
          sailQA.gl.drawElementsInstanced(sailQA.gl.TRIANGLES,medium?full/4:full,sailQA.gl.UNSIGNED_SHORT,medium?2*full:0,this.count);
          sailQA.gl.endQuery(sailQA.gl.ANY_SAMPLES_PASSED);return q;
        };
        sailQA.gl.colorMask(false,false,false,false);
        const foot=test(0,.025),lip=test(.45,.98);
        sailQA.gl.disable(sailQA.gl.DEPTH_TEST);const projectedFoot=test(0,.025);
        sailQA.gl.enable(sailQA.gl.DEPTH_TEST);sailQA.gl.colorMask(true,true,true,true);
        queries.push({foot,lip,projectedFoot});
      };
      try{
        for(let i=0;i<64;i++){sailQA.render();for(let j=0;j<6;j++)sailQA.step(1/60);}
        sailQA.gl.flush();
        const deadline=performance.now()+10000;
        while(queries.some(({projectedFoot:q})=>!sailQA.gl.getQueryParameter(q,sailQA.gl.QUERY_RESULT_AVAILABLE))){
          if(performance.now()>deadline)throw Error('Breaker contact queries timed out');
          await new Promise(resolve=>setTimeout(resolve,8));
        }
        contact={samples:queries.length,foot:0,lip:0,projectedFoot:0};
        for(const trio of queries)for(const [key,q] of Object.entries(trio))
          contact[key]+=Number(sailQA.gl.getQueryParameter(q,sailQA.gl.QUERY_RESULT));
      }finally{
        for(const trio of queries)for(const q of Object.values(trio))sailQA.gl.deleteQuery(q);
        sailQA.breakerLips.draw=actual;sailQA.gl.deleteProgram(probe.p);
      }
    }
    const profile=sailQA.RT.profile;
    sailQA.RT.profile={sectors:128};
    sailQA.breakerLips.draw(w.cur,sailQA.oceanGridCenter);
    const low=sailQA.breakerLips.count;
    if(sailQA.breakerLips.program || sailQA.breakerLips.mesh)throw Error('Low tier retained storm geometry');
    sailQA.RT.profile=profile;
    w.init(sailQA.OVR.find(p=>p.name==='无风'));
    sailQA.Waves.setSea(w.cur.wind,w.cur.swell,w.cur.chop,w.cur.ripple);
    const calm=collect().length;
    return {before,turned,rebased,triangles,droplets,maxLipTriangles,low,calm,sameHull,sameBase,
      contact,medium,eventMotion,speed:event.speed,range,format:sailQA.COLOR_FORMAT_NAME,gl:sailQA.gl.getError()};
  },storm);
  assert.deepEqual(errors,[]);
  assert.equal(result.gl,0);
  return result;
}

async function main(){
  const browser=await launchBrowser();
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
        assert.ok(result.medium.count>0);
        assert.equal(result.medium.triangles,2*16*4*result.medium.count);
        assert.equal(result.medium.droplets,16*result.medium.count);
        assert.ok(result.sameHull && result.sameBase);
        if(result.contact){
          console.log('native ocean depth',result.contact);
          assert.ok(result.contact.projectedFoot>0 && result.contact.lip>0,'Expected measurable projected roots and an emerging lip');
          assert.equal(result.contact.foot,0,'An emerging crest has an exposed foot');
        }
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
