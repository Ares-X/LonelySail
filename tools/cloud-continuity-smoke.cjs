// Exercise temporal presentation through the real atlas scheduler and GPU MRT
// path. A known cloud front isolates cache jumps from stochastic cloud shading.
'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {launchBrowser} = require('./browser.cjs');
const url=pathToFileURL(path.resolve(process.argv[2] || qaGamePath())).href;

async function exercise(browser,rgba8){
  const page=await browser.newPage({viewport:{width:480,height:320}});
  const errors=[]; page.on('pageerror',e=>errors.push(e.message));
  try{
    if(rgba8) await page.addInitScript(()=>{
      const get=WebGL2RenderingContext.prototype.getExtension;
      WebGL2RenderingContext.prototype.getExtension=function(name){
        return name==='EXT_color_buffer_float'?null:get.call(this,name);
      };
    });
    await page.goto(url+'?test&scene=04');
    await page.waitForFunction(()=>window.sailQA?.rendererReady && !sailQA.startupPrograms);
    const result=await page.evaluate(()=>{
      sailQA.render();
      const original=sailQA.PR.shower, saved={nearest:sailQA.Weather.nearestShower,mix:sailQA.Weather.skyMix[2],squall:sailQA.Sky.squall};
      const fixture=sailQA.program(sailQA.VS_FS,sailQA.PREC+`uniform float uTime;
        layout(location=0) out vec4 light;layout(location=1) out vec4 depths;
        void main(){float v=step(1000.025,uTime);light=v*vec4(vec3(.8,.4,.2)*${sailQA.HAS_FLOAT?'1.':'.25'},1.);depths=v*vec4(.2,.3,.4,.5);}`,'cloud test front');
      const probe=sailQA.program(sailQA.VS_FS,sailQA.PREC+'const vec3 storageScale=vec3(1.);\n'+sailQA.GLSL_ANGWRAP+sailQA.GLSL_COMMON+`
        uniform float uProbeX;out vec4 o;
        void main(){
          float az=(uProbeX-.5)*6.2831853, el=mix(showerFloor,1.5707963,.25);
          vec3 ray=vec3(sin(az)*cos(el),sin(el),cos(az)*cos(el)), col=vec3(0.);
          float water=0.;
          offshoreView(ray,32000.,0.,col,water);
          vec4 depth=sampleShowerAtlas(uShowerDepth,vec2(uProbeX,.5));
          o=vec4(col.r,1.-clearSun,depth.g,depth.a);
        }`,'cloud test readback');
      const tex=sailQA.makeTex(1,1,false), fbo=sailQA.makeFBO(tex,'cloud test');
      let captures=0;
      const draw=sailQA.gl.drawArrays;
      sailQA.gl.drawArrays=function(...args){
        const p=sailQA.gl.getParameter(sailQA.gl.CURRENT_PROGRAM);
        if(p===fixture.p) captures++;
        return draw.apply(this,args);
      };
      function read(x=10.5){
        sailQA.gl.bindFramebuffer(sailQA.gl.FRAMEBUFFER,fbo); sailQA.gl.viewport(0,0,1,1); sailQA.gl.useProgram(probe.p);
        sailQA.gl.activeTexture(sailQA.gl.TEXTURE0);sailQA.gl.bindTexture(sailQA.gl.TEXTURE_2D_ARRAY,sailQA.showerLight);sailQA.gl.uniform1i(probe.u.uShowerLight,0);
        sailQA.gl.activeTexture(sailQA.gl.TEXTURE1);sailQA.gl.bindTexture(sailQA.gl.TEXTURE_2D_ARRAY,sailQA.showerDepth);sailQA.gl.uniform1i(probe.u.uShowerDepth,1);
        sailQA.gl.uniform1f(probe.u.uShowerReady,1);
        sailQA.gl.uniform1fv(probe.u.uShowerBlend,sailQA.showerCapture.blend);
        sailQA.gl.uniform1f(probe.u.uProbeX,x/sailQA.SHOWER_WIDTH);
        sailQA.drawFS(); const out=new Uint8Array(4);sailQA.gl.readPixels(0,0,1,1,sailQA.gl.RGBA,sailQA.gl.UNSIGNED_BYTE,out);
        sailQA.gl.bindFramebuffer(sailQA.gl.FRAMEBUFFER,null);return Array.from(out);
      }
      function reset(){
        sailQA.Weather.nearestShower=0;sailQA.Weather.skyMix[2]=0;sailQA.Sky.squall=0;
        sailQA.S.t=1000;sailQA.showerCapture.ready=false;sailQA.gl.disable(sailQA.gl.BLEND);sailQA.gl.disable(sailQA.gl.DEPTH_TEST);sailQA.updateShowerAtlas();
      }
      function checkAtlasSizes(){
        // Exercise the production sampler at reduced widths without resizing
        // the voyage's targets or changing its fixed-width capture scheduler.
        const p=sailQA.program(sailQA.VS_FS,sailQA.PREC+'const vec3 storageScale=vec3(1.);\n'+sailQA.GLSL_COMMON+`
          uniform highp sampler2DArray uAtlas;uniform float uProbeX;out vec4 o;
          void main(){o=sampleShowerAtlas(uAtlas,vec2(uProbeX,.5));}`,'cloud atlas size test');
        const gl=sailQA.gl, texture=gl.createTexture(), results=[];
        try{
          gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);gl.viewport(0,0,1,1);gl.useProgram(p.p);
          gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D_ARRAY,texture);gl.uniform1i(p.u.uAtlas,0);
          gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
          gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
          gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_WRAP_S,gl.REPEAT);
          const float=sailQA.HAS_FLOAT, scale=float?1:255, strips=sailQA.SHOWER_STRIPS;
          for(const width of [sailQA.SHOWER_WIDTH,1024,sailQA.SHOWER_WIDTH/2]){
            const data=float?new Float32Array(width*8):new Uint8Array(width*8);
            for(let i=0;i<width;i++){
              data.set([scale,0,0,scale],4*i);
              data.set([0,scale,scale,0],4*(width+i));
            }
            gl.texImage3D(gl.TEXTURE_2D_ARRAY,0,float?gl.RGBA16F:gl.SRGB8_ALPHA8,width,1,2,0,gl.RGBA,
              float?gl.FLOAT:gl.UNSIGNED_BYTE,data);
            let maxError=0,samples=0;
            for(const values of [[0,1],[.125,.375,.625,.875],[.5]]){
              const blend=Float32Array.from({length:strips},(_,i)=>values[i%values.length]);
              gl.uniform1fv(p.u.uShowerBlend,blend);
              for(let boundary=0;boundary<=strips;boundary++)for(const offset of [-.49,-.25,0,.25,.49]){
                const uv=boundary/strips+offset/width, x=uv*width-.5,left=Math.floor(x),f=x-left;
                const strip=i=>Math.floor(((i%width)+width)%width/(width/strips));
                const amount=blend[strip(left)]*(1-f)+blend[strip(left+1)]*f;
                gl.uniform1f(p.u.uProbeX,uv);sailQA.drawFS();
                const out=new Uint8Array(4);gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,out);
                for(let channel=0;channel<4;channel++)
                  maxError=Math.max(maxError,Math.abs(out[channel]-255*(channel===0||channel===3?1-amount:amount)));
                samples++;
              }
            }
            results.push({width,samples,maxError});
          }
          return results;
        }finally{
          gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.deleteTexture(texture);gl.deleteProgram(p.p);
        }
      }
      try{
        sailQA.PR.shower=fixture;reset(); const initial=read();
        sailQA.S.t+=.05;sailQA.updateShowerAtlas();const first=read();
        const samples=[first], captureCounts=[captures];
        for(let i=0;i<6;i++){sailQA.S.t+=1/60;sailQA.updateShowerAtlas();samples.push(read());captureCounts.push(captures);}
        const before=read(), drawBefore=captures;sailQA.updateShowerAtlas();const paused=read();
        const repeatDraws=captures-drawBefore;
        const stripWidth=sailQA.SHOWER_WIDTH/sailQA.SHOWER_STRIPS;
        const stripEdge=[stripWidth-.5,stripWidth,stripWidth+.5].map(read);
        const wrapEdge=[sailQA.SHOWER_WIDTH-.5,0,.5].map(read);
        sailQA.S.t=999;sailQA.updateShowerAtlas();const rollback=read();
        reset();sailQA.S.t+=.05;sailQA.updateShowerAtlas();sailQA.S.t+=.06;sailQA.updateShowerAtlas();const thirty=read();
        reset();sailQA.S.t+=.05;sailQA.updateShowerAtlas();for(let i=0;i<3;i++){sailQA.S.t+=.02;sailQA.updateShowerAtlas();}const fifty=read();
        // A change to the visible atlas must also reach the rough-water sky probe
        // in this frame. Drive both passes in the same order as drawVoyageFrame.
        sailQA.updateSkyReflection();
        sailQA.Weather.nearestShower=32000;sailQA.updateShowerAtlas();sailQA.updateSkyReflection();const hidden=!sailQA.showerCapture.ready;
        const mirrorHidden=sailQA.gl.getUniform(sailQA.PR.reflection.p,sailQA.PR.reflection.u.uShowerReady);
        sailQA.Weather.nearestShower=0;sailQA.updateShowerAtlas();sailQA.updateSkyReflection();const resumed=read();
        const mirrorResumed=sailQA.gl.getUniform(sailQA.PR.reflection.p,sailQA.PR.reflection.u.uShowerReady);
        let sunUpdates=0;
        const counter={begin(){sunUpdates++;},end(){}};
        const sun=sailQA.Sky.sunDir.slice();
        try{
          [sailQA.Sky.sunDir[0],sailQA.Sky.sunDir[2]]=[-sun[2],sun[0]];
          sailQA.updateSkyReflection(counter);sailQA.updateSkyReflection(counter);
        }finally{for(let i=0;i<3;i++) sailQA.Sky.sunDir[i]=sun[i];}
        reset();sailQA.S.t+=.05;sailQA.updateShowerAtlas();sailQA.Cam.pos[0]+=100;sailQA.S.t+=.01;sailQA.updateShowerAtlas();const relocated=read();sailQA.Cam.pos[0]-=100;
        reset();sailQA.S.t+=.05;sailQA.updateShowerAtlas();sailQA.S.t+=.025;sailQA.updateShowerAtlas();
        sailQA.S.t-=.01;sailQA.updateShowerAtlas();const subStripRollback=read();
        const atlasSizes=checkAtlasSizes();
        return {atlasSizes,sunUpdates,mirrorHidden,mirrorResumed,subStripRollback,kind:sailQA.COLOR_FORMAT_NAME,initial,first,samples,before,paused,repeatDraws,rollback,thirty,fifty,hidden,resumed,relocated,captureCounts,stripEdge,wrapEdge,gl:sailQA.gl.getError()};
      }finally{
        sailQA.gl.drawArrays=draw;sailQA.PR.shower=original;
        sailQA.Weather.nearestShower=saved.nearest;sailQA.Weather.skyMix[2]=saved.mix;sailQA.Sky.squall=saved.squall;
        sailQA.showerCapture.ready=false;
        sailQA.gl.deleteProgram(fixture.p);sailQA.gl.deleteProgram(probe.p);sailQA.gl.deleteFramebuffer(fbo);sailQA.gl.deleteTexture(tex);
      }
    });
    assert.equal(result.gl,0,JSON.stringify(result));
    for(const size of result.atlasSizes){
      assert.equal(size.samples,255);
      assert.ok(size.maxError<=1,JSON.stringify({kind:result.kind,...size}));
    }
    assert.equal(result.sunUpdates,1,'in-place sun rotation must refresh the probe exactly once at the same timestamp');
    assert.equal(result.mirrorHidden,0,'the water probe must drop hidden showers immediately');
    assert.equal(result.mirrorResumed,1,'the water probe must pick up a new shower immediately');
    assert.equal(result.subStripRollback[1],255,'rewinding between captures must discard the future presentation');
    assert.deepEqual(result.initial,[0,0,0,0]);
    assert.deepEqual(result.first,result.initial,'a new strip must begin at the previous coverage');
    for(let i=1;i<result.samples.length;i++)assert.ok(result.samples[i][1]>result.samples[i-1][1], 'cloud coverage must keep moving between raymarch captures');
    assert.equal(result.captureCounts[0],result.captureCounts[1],'first visible transition requires no additional capture');
    const fullLight=result.resumed[0];
    assert.ok(Math.abs(fullLight-204)<=2,'both storage formats must represent the same bright cloud');
    for(const sample of result.samples){
      assert.ok(Math.abs(sample[0]-fullLight*sample[1]/255)<=3,
        `cloud radiance must follow coverage: ${sample} at full radiance ${fullLight}`);
      assert.ok(Math.abs(sample[2]-.3*sample[1])<=3,'premultiplied distance tracks coverage');
      assert.ok(Math.abs(sample[3]-.5*sample[1])<=3,'last distance tracks coverage');
    }
    assert.deepEqual(result.before,result.paused,'repeated photo renders do not advance history');
    assert.equal(result.repeatDraws,0);
    assert.deepEqual(result.rollback,[0,0,0,0],'time rewind resets old weather');
    assert.ok(Math.abs(result.thirty[1]-result.fifty[1])<=3,'equal elapsed time has equal response at different frame rates');
    assert.ok(result.hidden && result.resumed[1]===255 && result.relocated[1]===255,'re-entry and relocation bypass stale history');
    for(const [left,edge,right] of [result.stripEdge,result.wrapEdge]){
      assert.notEqual(left[1],right[1]);
      for(let channel=0;channel<4;channel++)assert.ok(Math.abs(edge[channel]-(left[channel]+right[channel])/2)<=1);
    }
    await page.evaluate(()=>{sailQA.render();});
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify(result));
  }finally{await page.close();}
}
(async()=>{
  const browser=await launchBrowser();
  try{await exercise(browser,false);await exercise(browser,true);}finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
