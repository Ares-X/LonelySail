// Exercise the QA-only planar mirror gate without using timings as assertions.
'use strict';
const assert = require('node:assert/strict');
const {pathToFileURL} = require('node:url');
const {launchBrowser} = require('./browser.cjs');
const {qaGamePath} = require('./qa-build.cjs');

async function exercise(browser, game, fallback) {
  const page = await browser.newPage({viewport:{width:640,height:360}});
  const errors = [];
  page.on('pageerror',error=>errors.push(error.message));
  try {
    if (fallback) await page.addInitScript(()=>{
      const getExtension=WebGL2RenderingContext.prototype.getExtension;
      WebGL2RenderingContext.prototype.getExtension=function(name){
        return name==='EXT_color_buffer_float'?null:getExtension.call(this,name);
      };
    });
    await page.goto(game+'?test&scene=16&seed=328',{waitUntil:'commit',timeout:90000});
    await page.waitForFunction(()=>Boolean(window.sailQA?.rendererReady),{},{timeout:90000});
    const result=await page.evaluate(()=>{
      const {gl, RT, RenderResolution, PR, render, S}=sailQA;
      const ocean=PR.ocean, gate=ocean.u.uSceneMirrorEnabled;
      if (gate==null) throw Error('The diagnostic build is missing the ocean mirror gate');
      RenderResolution.automatic=false; RT.quality=.65;
      RenderResolution.density=()=>1;
      const ops=['bindFramebuffer','activeTexture','bindTexture','generateMipmap'];
      const old=Object.fromEntries(ops.map(op=>[op,gl[op]]));
      let binds=0,mips=0,unit=gl.TEXTURE0;
      const textures=new Map();
      gl.bindFramebuffer=function(target,fbo){
        if (fbo && fbo===RT.mirrorFBO) binds++;
        return old.bindFramebuffer.call(this,target,fbo);
      };
      gl.activeTexture=function(value){unit=value;return old.activeTexture.call(this,value);};
      gl.bindTexture=function(target,tex){
        if (target===gl.TEXTURE_2D) textures.set(unit,tex);
        return old.bindTexture.call(this,target,tex);
      };
      gl.generateMipmap=function(target){
        if (target===gl.TEXTURE_2D && textures.get(unit)===RT.mirrorTex) mips++;
        return old.generateMipmap.call(this,target);
      };
      function sample(setting,width,height) {
        if (setting===undefined) delete RT.sceneMirrorEnabled;
        else RT.sceneMirrorEnabled=setting;
        RenderResolution.width=width; RenderResolution.height=height; RT.settleUntil=0;
        binds=0;mips=0;
        const passes=[];
        render(undefined,{begin(name){passes.push(name);},end(){}});
        return {canvas:[RT.w,RT.h],mips,binds,mirrorAllocated:!!RT.mirrorFBO,
          mirrorPasses:passes.filter(name=>name==='sceneReflection').length,
          oceanPasses:passes.filter(name=>name==='ocean').length,
          shader:gl.getUniform(ocean.p,gate),error:gl.getError(),lost:gl.isContextLost()};
      }
      try {
        const time=S.simT;
        const frames=[sample(undefined,640,360),sample(false,640,360),sample(false,576,324),sample(true,576,324)];
        return {format:sailQA.COLOR_FORMAT_NAME,frames,simulationUnchanged:S.simT===time};
      } finally {
        delete RT.sceneMirrorEnabled;
        for (const op of ops) gl[op]=old[op];
      }
    });
    if (fallback) assert.equal(result.format,'SRGB8_ALPHA8');
    assert.equal(result.simulationUnchanged,true);
    assert.deepEqual(result.frames.map(x=>x.canvas),[[640,360],[640,360],[576,324],[576,324]]);
    assert.deepEqual(result.frames.map(x=>x.mirrorPasses),[1,0,0,1]);
    assert.deepEqual(result.frames.map(x=>x.mips),[1,0,0,1]);
    assert.deepEqual(result.frames.map(x=>x.shader),[1,0,0,1]);
    assert.ok(result.frames.every(x=>x.oceanPasses===1 && x.mirrorAllocated && x.error===0 && !x.lost));
    assert.ok(result.frames[0].binds>0 && result.frames[1].binds===0 && result.frames[3].binds>0);
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({fallback,...result}));
  } finally {await page.close();}
}

(async()=>{
  const game=pathToFileURL(qaGamePath()).href;
  const browser=await launchBrowser();
  try {
    await exercise(browser,game,false);
    await exercise(browser,game,true);
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
