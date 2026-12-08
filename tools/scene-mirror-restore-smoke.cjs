'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const tools=path.resolve(process.cwd(),'tools');
const {launchBrowser}=require(path.join(tools,'browser.cjs'));
const game=pathToFileURL(require(path.join(tools,'qa-build.cjs')).qaGamePath()).href;
(async()=>{
 const browser=await launchBrowser();
 try{
   const page=await browser.newPage({viewport:{width:640,height:360}});
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.goto(game+'?test&scene=16&seed=328',{waitUntil:'commit'});
   await page.waitForFunction(()=>Boolean(window.sailQA?.rendererReady),{},{timeout:80000});
   const result=await page.evaluate(()=>{
     const {RT,RenderResolution:q,gl,render,resize,PR}=sailQA;
     q.automatic=false; RT.quality=.5;RT.skipMSAA=true;RT.settleUntil=0;
     q.width=640;q.height=360;q.density=()=>1;
     resize();
     const scene=RT.sceneFBO,color=RT.sceneTex,depth=RT.sceneDepth;
     RT.sceneMirrorAllocation=false;
     resize();
     let bound, reject=true, hits=0;
     const oldBind=gl.bindFramebuffer,oldCheck=gl.checkFramebufferStatus;
     gl.bindFramebuffer=function(mode,fbo){if(mode===gl.FRAMEBUFFER||mode===gl.DRAW_FRAMEBUFFER)bound=fbo;return oldBind.call(this,mode,fbo);};
     gl.checkFramebufferStatus=function(mode){
       const status=oldCheck.call(this,mode);
       if(reject && bound && bound===RT.mirrorFBO){hits++;return gl.FRAMEBUFFER_UNSUPPORTED;}
       return status;
     };
     try{
       function frame(){
         const passes=[];
         render(undefined,{begin(name){passes.push(name);},end(){}});
         return {sameScene:RT.sceneFBO===scene&&RT.sceneTex===color&&RT.sceneDepth===depth,mirror:!!RT.mirrorFBO,
           dims:[RT.w,RT.h],hits,requested:RT.sceneMirrorAllocation,shader:gl.getUniform(PR.ocean.p,PR.ocean.u.uSceneMirrorEnabled),
           pass:passes.filter(x=>x==='sceneReflection').length,glError:gl.getError()};
       }
       RT.sceneMirrorAllocation=true;
       const rejected=frame(), stable=frame();
       reject=false;RT.sceneMirrorAllocation=true;
       return {format:sailQA.COLOR_FORMAT_NAME,rejected,stable,accepted:frame()};
     }finally{gl.bindFramebuffer=oldBind;gl.checkFramebufferStatus=oldCheck;}
   });
   console.log(JSON.stringify(result));
   const {rejected,stable,accepted}=result;
   assert.ok([rejected,stable,accepted].every(x=>x.sameScene&&x.glError===0));
   assert.deepEqual([rejected.dims,stable.dims,accepted.dims],[[640,360],[640,360],[640,360]]);
   assert.deepEqual([rejected.hits,stable.hits,accepted.hits],[1,1,1]);
   assert.deepEqual([rejected.requested,stable.requested,accepted.requested],[false,false,true]);
   assert.deepEqual([rejected.shader,stable.shader,accepted.shader],[0,0,1]);
   assert.deepEqual([rejected.pass,stable.pass,accepted.pass],[0,0,1]);
   assert.deepEqual(errors,[]);
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
