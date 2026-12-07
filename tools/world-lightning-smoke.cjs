'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright-core');

function exerciseLightning() {
  const weather={lightning:1};
  const intervals=[30,60].map(rate=>{
    Storm.timer=100;
    Storm.strike={age:0,decay:.059,strength:1,strokes:[[0,1],[.223,.54],[.414,.8]]};
    let exposure=0;
    for(let frame=0;frame<rate;frame++){
      Storm.update(1/rate,weather);
      exposure+=Storm.flash/rate;
    }
    return exposure;
  });

  // An already-started flash cannot survive a long foreground render stall
  // just because the voyage clock caps its work at half a second per frame.
  Storm.timer=100;
  Storm.strike={age:0,decay:.059,strength:1,strokes:[[0,1]]};
  advanceFrame(6);
  const expiredAfterStall=Storm.flash===0 && Storm.strike===null;

  const storm=OVR.find(entry=>entry.name==='雷暴');
  Weather.hour=17.25; Weather.init(storm); Sky.update(Weather.cur,Weather.hour);
  Cam.mode=3; Cam.dbgPos=[-10,6,-18]; Cam.dbgTgt=[0,20,130]; Cam.dbgFov=62; Cam.update(0);
  const random=Math.random;
  try{
    Storm.timer=0; Storm.kind=null; Storm.remainingKinds=[];
    Waves.windAng=0;
    Math.random=()=>.5;
    Storm.update(1/60,weather);
  }finally{ Math.random=random; }
  const strike=Storm.strike;
  const {x,y,z}=Storm.listener();
  const delay=thunderDelay(strike,{x,y,z});
  const timed=[343,1029].map(m=>thunderDelay({x,y,z:z+m},{x,y,z}));
  const actual=Storm.pending.delay;
  const center=[strike.x,strike.y,strike.z];
  const firstLine=Array.from(Storm.segments);
  Storm.generateChannel(strike);
  const deterministic=Storm.segments.every((value,i)=>value===firstLine[i] && Number.isFinite(value));
  Storm.prepareLight();
  const before=Array.from(Storm.light);
  Waves.originX+=Globe.width+290; Waves.originZ+=144;
  Storm.prepareLight();
  const rebased=Array.from(Storm.light);
  Waves.originX-=Globe.width+290; Waves.originZ-=144;
  Storm.prepareLight();

  const draws=[], draw=gl.drawArraysInstanced;
  gl.drawArraysInstanced=function(...args) {
    if(gl.getParameter(gl.CURRENT_PROGRAM)===PR.lightning.p){
      const fbo=gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING);
      draws.push({target:fbo===RT.mirrorFBO?'mirror':fbo===RT.sceneFBO || fbo===RT.ms?'scene':'other',count:args[3]});
    }
    return draw.apply(this,args);
  };
  try{ GAME.render(); }finally{ gl.drawArraysInstanced=draw; }
  const probeDisabled=gl.getUniform(PR.reflection.p,PR.reflection.u.uStrike)[3]===0;
  const renderError=gl.getError();

  function drawAgainstDepth(depth) {
    gl.bindFramebuffer(gl.FRAMEBUFFER,RT.sceneFBO);
    gl.viewport(0,0,RT.w,RT.h);
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL);
    gl.clearDepth(depth); gl.clearColor(0,0,0,0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    drawLightning(Cam.vp,Cam.pos,RT.w,RT.h,false);
    const pixels=HAS_FLOAT?new Float32Array(RT.w*RT.h*4):new Uint8Array(RT.w*RT.h*4);
    gl.readPixels(0,0,RT.w,RT.h,gl.RGBA,HAS_FLOAT?gl.FLOAT:gl.UNSIGNED_BYTE,pixels);
    let lit=0, horizontal=0;
    for(let i=0;i<pixels.length;i+=4) if(pixels[i]>(HAS_FLOAT?.01:12)){
      lit++;
      horizontal+=(i/4)%RT.w;
    }
    return {lit, horizontal:lit?horizontal/lit:0};
  }
  const visible=drawAgainstDepth(1), blocked=drawAgainstDepth(0);
  Cam.dbgPos=[Cam.dbgPos[0]+125,Cam.dbgPos[1],Cam.dbgPos[2]];
  Cam.dbgTgt=[Cam.dbgTgt[0]+125,Cam.dbgTgt[1],Cam.dbgTgt[2]];
  Cam.update(0);
  const moved=drawAgainstDepth(1);
  gl.clearDepth(1); gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  return {intervals, timed, delay, actual, deterministic, count:Storm.segmentCount, before, rebased,
    center, after:[strike.x,strike.y,strike.z], draws, probeDisabled, visible, blocked, moved, kind:strike.kind,
    format:COLOR_FORMAT_NAME, expiredAfterStall, renderError, glError:gl.getError()};
}

async function main(){
  const {env}=process;
  const args=process.platform==='darwin'?['--use-angle=metal']:[];
  const browser=await chromium.launch({channel:env.CHROME_CHANNEL || 'chrome',args});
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
        const url=pathToFileURL(path.resolve(process.argv[2] || path.join(__dirname,'..','lone_sail_v2.html')));
        await page.goto(url.href+'?test&scene=04');
        await page.waitForFunction(()=>Boolean(window.GAME) && !startupPrograms,{},{timeout:45000});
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
        assert.deepEqual(result.draws.map(draw=>draw.target),['mirror','scene']);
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
