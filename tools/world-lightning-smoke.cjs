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

  const draws=[], draw=sailQA.gl.drawArraysInstanced;
  sailQA.gl.drawArraysInstanced=function(...args) {
    if(sailQA.gl.getParameter(sailQA.gl.CURRENT_PROGRAM)===sailQA.PR.lightning.p){
      const fbo=sailQA.gl.getParameter(sailQA.gl.DRAW_FRAMEBUFFER_BINDING);
      // The reflection draw must land in the framebuffer beginMirror selected,
      // including the half-size target used once the sea is rough enough.
      const mirror=fbo===sailQA.MirrorView.fbo;
      const scene=fbo===sailQA.RT.sceneFBO || fbo===sailQA.RT.ms;
      draws.push({target:mirror?'mirror':scene?'scene':'other',count:args[3]});
    }
    return draw.apply(this,args);
  };
  try{ sailQA.render(); }finally{ sailQA.gl.drawArraysInstanced=draw; }
  const probeDisabled=sailQA.gl.getUniform(sailQA.PR.reflection.p,sailQA.PR.reflection.u.uStrike)[3]===0;
  const renderError=sailQA.gl.getError();

  function drawAgainstDepth(depth) {
    sailQA.gl.bindFramebuffer(sailQA.gl.FRAMEBUFFER,sailQA.RT.sceneFBO);
    sailQA.gl.viewport(0,0,sailQA.RT.w,sailQA.RT.h);
    sailQA.gl.enable(sailQA.gl.DEPTH_TEST); sailQA.gl.depthMask(true); sailQA.gl.depthFunc(sailQA.gl.LEQUAL);
    sailQA.gl.clearDepth(depth); sailQA.gl.clearColor(0,0,0,0);
    sailQA.gl.clear(sailQA.gl.COLOR_BUFFER_BIT | sailQA.gl.DEPTH_BUFFER_BIT);
    sailQA.drawLightning(sailQA.Cam.vp,sailQA.Cam.pos,sailQA.RT.w,sailQA.RT.h,false);
    const pixels=sailQA.HAS_FLOAT?new Float32Array(sailQA.RT.w*sailQA.RT.h*4):new Uint8Array(sailQA.RT.w*sailQA.RT.h*4);
    sailQA.gl.readPixels(0,0,sailQA.RT.w,sailQA.RT.h,sailQA.gl.RGBA,sailQA.HAS_FLOAT?sailQA.gl.FLOAT:sailQA.gl.UNSIGNED_BYTE,pixels);
    let lit=0, horizontal=0;
    for(let i=0;i<pixels.length;i+=4) if(pixels[i]>(sailQA.HAS_FLOAT?.01:12)){
      lit++;
      horizontal+=(i/4)%sailQA.RT.w;
    }
    return {lit, horizontal:lit?horizontal/lit:0};
  }
  const visible=drawAgainstDepth(1), blocked=drawAgainstDepth(0);
  sailQA.Cam.dbgPos=[sailQA.Cam.dbgPos[0]+125,sailQA.Cam.dbgPos[1],sailQA.Cam.dbgPos[2]];
  sailQA.Cam.dbgTgt=[sailQA.Cam.dbgTgt[0]+125,sailQA.Cam.dbgTgt[1],sailQA.Cam.dbgTgt[2]];
  sailQA.Cam.update(0);
  const moved=drawAgainstDepth(1);
  sailQA.gl.clearDepth(1); sailQA.gl.bindFramebuffer(sailQA.gl.FRAMEBUFFER,null);
  return {intervals, timed, delay, actual, deterministic, count:sailQA.Storm.segmentCount, before, rebased,
    center, after:[strike.x,strike.y,strike.z], draws, probeDisabled, visible, blocked, moved, kind:strike.kind,
    format:sailQA.COLOR_FORMAT_NAME, expiredAfterStall, renderError, glError:sailQA.gl.getError()};
}

async function main(){
  const {env}=process;
  const browser=await launchBrowser({channel:env.CHROME_CHANNEL || 'chrome'});
  try{
    for(const compatibility of [false,true]){
      const page=await browser.newPage({viewport:{width:640,height:360}});
      try{
        const errors=[];
        page.on('pageerror',error=>errors.push(error.message));
        if(compatibility)await page.addInitScript(()=>{
          const get=WebGL2RenderingContext.prototype.getExtension;
          WebGL2RenderingContext.prototype.getExtension=function(name){
            return name==='EXT_color_buffer_float'?null:get.call(this,name);
          };
        });
        const url=pathToFileURL(path.resolve(process.argv[2] || qaGamePath()));
        await page.goto(url.href+'?test&scene=04');
        await page.waitForFunction(()=>Boolean(window.sailQA?.rendererReady) && !sailQA.startupPrograms,{},{timeout:45000});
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
        assert.deepEqual(result.draws.map(draw=>draw.target),['mirror','scene'],JSON.stringify(result.draws));
        assert.ok(result.draws.every(draw=>draw.count===result.count));
        assert.ok(result.probeDisabled);
        assert.ok(result.visible.lit>20 && result.blocked.lit===0,'Channel must obey scene depth');
        assert.ok(result.moved.lit>20 && Math.abs(result.moved.horizontal-result.visible.horizontal)>10,
          'Translating the camera changes the channel projection');
        if(compatibility)assert.equal(result.format,'SRGB8_ALPHA8');
        assert.equal(result.renderError,0);
        assert.equal(result.glError,0);
      }finally{ await page.close(); }
    }
  }finally{ await browser.close(); }
}

main().catch(error=>{console.error(error);process.exitCode=1;});
