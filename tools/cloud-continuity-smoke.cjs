// Exercise temporal presentation through the real atlas scheduler and GPU MRT
// path. A known cloud front isolates cache jumps from stochastic cloud shading.
'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright-core');
const url=pathToFileURL(path.resolve(process.argv[2] || path.join(__dirname,'..','lonelysail.html'))).href;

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
    await page.waitForFunction(()=>window.GAME && !startupPrograms);
    const result=await page.evaluate(()=>{
      GAME.render();
      const original=PR.shower, saved={nearest:Weather.nearestShower,mix:Weather.skyMix[2],squall:Sky.squall};
      const fixture=program(VS_FS,PREC+`uniform float uTime;
        layout(location=0) out vec4 light;layout(location=1) out vec4 depths;
        void main(){float v=step(1000.025,uTime);light=v*vec4(vec3(.8,.4,.2)*${HAS_FLOAT?'1.':'.25'},1.);depths=v*vec4(.2,.3,.4,.5);}`,'cloud test front');
      const probe=program(VS_FS,PREC+'const vec3 storageScale=vec3(1.);\n'+GLSL_ANGWRAP+GLSL_COMMON+`
        uniform float uProbeX;out vec4 o;
        void main(){
          float az=(uProbeX-.5)*6.2831853, el=mix(showerFloor,1.5707963,.25);
          vec3 ray=vec3(sin(az)*cos(el),sin(el),cos(az)*cos(el)), col=vec3(0.);
          float water=0.;
          offshoreView(ray,32000.,0.,col,water);
          vec4 depth=sampleShowerAtlas(uShowerDepth,vec2(uProbeX,.5));
          o=vec4(col.r,1.-clearSun,depth.g,depth.a);
        }`,'cloud test readback');
      const tex=makeTex(1,1,false), fbo=makeFBO(tex,'cloud test');
      let captures=0;
      const draw=gl.drawArrays;
      gl.drawArrays=function(...args){
        const p=gl.getParameter(gl.CURRENT_PROGRAM);
        if(p===fixture.p) captures++;
        return draw.apply(this,args);
      };
      function read(x=10.5){
        gl.bindFramebuffer(gl.FRAMEBUFFER,fbo); gl.viewport(0,0,1,1); gl.useProgram(probe.p);
        gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D_ARRAY,showerLight);gl.uniform1i(probe.u.uShowerLight,0);
        gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D_ARRAY,showerDepth);gl.uniform1i(probe.u.uShowerDepth,1);
        gl.uniform1f(probe.u.uShowerReady,1);
        gl.uniform1fv(probe.u.uShowerBlend,showerCapture.blend);
        gl.uniform1f(probe.u.uProbeX,x/SHOWER_WIDTH);
        drawFS(); const out=new Uint8Array(4);gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,out);
        gl.bindFramebuffer(gl.FRAMEBUFFER,null);return Array.from(out);
      }
      function reset(){
        Weather.nearestShower=0;Weather.skyMix[2]=0;Sky.squall=0;
        S.t=1000;showerCapture.ready=false;gl.disable(gl.BLEND);gl.disable(gl.DEPTH_TEST);updateShowerAtlas();
      }
      try{
        PR.shower=fixture;reset(); const initial=read();
        S.t+=.05;updateShowerAtlas();const first=read();
        const samples=[first], captureCounts=[captures];
        for(let i=0;i<6;i++){S.t+=1/60;updateShowerAtlas();samples.push(read());captureCounts.push(captures);}
        const before=read(), drawBefore=captures;updateShowerAtlas();const paused=read();
        const repeatDraws=captures-drawBefore;
        const stripWidth=SHOWER_WIDTH/SHOWER_STRIPS;
        const stripEdge=[stripWidth-.5,stripWidth,stripWidth+.5].map(read);
        const wrapEdge=[SHOWER_WIDTH-.5,0,.5].map(read);
        S.t=999;updateShowerAtlas();const rollback=read();
        reset();S.t+=.05;updateShowerAtlas();S.t+=.06;updateShowerAtlas();const thirty=read();
        reset();S.t+=.05;updateShowerAtlas();for(let i=0;i<3;i++){S.t+=.02;updateShowerAtlas();}const fifty=read();
        // A change to the visible atlas must also reach the rough-water sky probe
        // in this frame. Drive both passes in the same order as drawVoyageFrame.
        updateSkyReflection();
        Weather.nearestShower=32000;updateShowerAtlas();updateSkyReflection();const hidden=!showerCapture.ready;
        const mirrorHidden=gl.getUniform(PR.reflection.p,PR.reflection.u.uShowerReady);
        Weather.nearestShower=0;updateShowerAtlas();updateSkyReflection();const resumed=read();
        const mirrorResumed=gl.getUniform(PR.reflection.p,PR.reflection.u.uShowerReady);
        let sunUpdates=0;
        const counter={begin(){sunUpdates++;},end(){}};
        const sun=Sky.sunDir.slice();
        try{
          [Sky.sunDir[0],Sky.sunDir[2]]=[-sun[2],sun[0]];
          updateSkyReflection(counter);updateSkyReflection(counter);
        }finally{for(let i=0;i<3;i++) Sky.sunDir[i]=sun[i];}
        reset();S.t+=.05;updateShowerAtlas();Cam.pos[0]+=100;S.t+=.01;updateShowerAtlas();const relocated=read();Cam.pos[0]-=100;
        reset();S.t+=.05;updateShowerAtlas();S.t+=.025;updateShowerAtlas();
        S.t-=.01;updateShowerAtlas();const subStripRollback=read();
        return {sunUpdates,mirrorHidden,mirrorResumed,subStripRollback,kind:COLOR_FORMAT_NAME,initial,first,samples,before,paused,repeatDraws,rollback,thirty,fifty,hidden,resumed,relocated,captureCounts,stripEdge,wrapEdge,gl:gl.getError()};
      }finally{
        gl.drawArrays=draw;PR.shower=original;
        Weather.nearestShower=saved.nearest;Weather.skyMix[2]=saved.mix;Sky.squall=saved.squall;
        showerCapture.ready=false;
        gl.deleteProgram(fixture.p);gl.deleteProgram(probe.p);gl.deleteFramebuffer(fbo);gl.deleteTexture(tex);
      }
    });
    assert.equal(result.gl,0,JSON.stringify(result));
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
    await page.evaluate(()=>{GAME.render();});
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify(result));
  }finally{await page.close();}
}
(async()=>{
  const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL || 'chrome',args:process.platform==='darwin'?['--use-angle=metal']:[]});
  try{await exercise(browser,false);await exercise(browser,true);}finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
