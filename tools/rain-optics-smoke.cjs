// Exercise the actual mist shader against a known scene depth and world-space rain cell.
'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright-core');
const file=pathToFileURL(path.resolve(process.argv[2] || path.join(__dirname,'../lone_sail_v2.html'))).href;

async function measure(browser,compatibility){
  const page=await browser.newPage({viewport:{width:480,height:320},offline:true});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  try{
    if(compatibility) await page.addInitScript(()=>{
      const getExtension=WebGL2RenderingContext.prototype.getExtension;
      WebGL2RenderingContext.prototype.getExtension=function(name){
        return name==='EXT_color_buffer_float' ? null : getExtension.call(this,name);
      };
    });
    await page.goto(file+'?test&scene=04');
    await page.waitForFunction(()=>window.GAME && !startupPrograms);
    const result=await page.evaluate(()=>{
      GAME.render();
      const W={...Weather.cur,wind:0,fogA:0,rain:1};
      Sky.bankCloud=Sky.fogReach=Sky.mythBank=Sky.pineDawn=0;
      Sky.squall=Sky.night=0;
      Weather.preview.amount=Weather.preview.storm=1;
      Weather.showerX=Waves.originX; Weather.showerZ=Waves.originZ;
      Weather.showers.fill(0);
      Cam.pos=[0,6,0];

      function ray(x,y,z){
        Cam.dir=norm3([x,y,z]);
        // Every probe pixel looks along the same world ray regardless of viewport or orbit.
        Cam.invVProt=Float32Array.of(0,0,0,0,0,0,0,0,0,0,0,0,...Cam.dir,1);
      }
      function sample(range){
        const eyeDepth=(Cam.proj[14]/range-Cam.proj[10]+1)*.5;
        gl.bindFramebuffer(gl.FRAMEBUFFER,RT.ms || RT.sceneFBO);
        gl.depthMask(true); gl.clearDepth(eyeDepth); gl.clear(gl.DEPTH_BUFFER_BIT);
        gl.clearDepth(1);
        if(!drawSeaMist(W)) return 0;
        const out=HAS_FLOAT ? new Float32Array(4) : new Uint8Array(4);
        gl.bindFramebuffer(gl.FRAMEBUFFER,RT.mistFBO);
        gl.readPixels(RT.mistW>>1,RT.mistH>>1,1,1,gl.RGBA,HAS_FLOAT?gl.FLOAT:gl.UNSIGNED_BYTE,out);
        return out[3]/(HAS_FLOAT?1:255);
      }
      ray(0,0,1);
      const depths=[9,40,80,150,220,600];
      const preset=depths.map(sample);
      const farProbe=program(VS_FS,PREC+COLOR_STORAGE+GLSL_ANGWRAP+GLSL_COMMON+`
        uniform float uRange;
        out vec4 o;
        void main(){
          vec3 color=vec3(1.);
          deckRainView(vec3(0.,0.,1.),uRange,color);
          o=vec4(0.,0.,0.,color.r);
        }`,'rain transport hand-off test');
      const probeTex=makeTex(1,1,false);
      const probeFBO=makeFBO(probeTex);
      gl.viewport(0,0,1,1);
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      gl.useProgram(farProbe.p);
      setU(farProbe,'uWeatherEye',[0,6,0]);
      setU(farProbe,'uRainTransport',Weather.rainTransport());
      const far=depths.map(d=>{
        setU(farProbe,'uRange',d);
        drawFS();
        const out=new Uint8Array(4);
        gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,out);
        return out[3]/255;
      });
      gl.deleteFramebuffer(probeFBO);
      gl.deleteTexture(probeTex);
      gl.deleteProgram(farProbe.p);
      const expected=depths.map(d=>{
        const transition=Math.min(NEAR_RAIN_LIMIT-80,Math.max(0,d-80));
        const length=Math.min(80,d)+transition*(1-.5*transition/(NEAR_RAIN_LIMIT-80));
        return 1-Math.exp(-.00128*length);
      });
      ray(0,.8,.6);
      Cam.pos[1]=406;
      const deckTop=sample(80);
      Cam.pos[1]=6;

      Weather.preview.amount=Weather.preview.storm=0;
      W.rain=0;
      // A fixed rain core to the north is sampled from windward to leeward.
      Waves.windAng=0;
      Weather.showers.set([0,240,800,1]);
      const track=[];
      ray(0,0,1);
      for(let x=-2650;x<=2650;x+=50){
        Cam.pos[0]=x;
        track.push(sample(220));
      }
      Cam.pos[0]=0;
      const forward=sample(220);
      ray(0,0,-1);
      const backward=sample(220);
      ray(0,0,1);
      const turnBack=sample(220);
      const nearSail=sample(9);
      const solo=seaMistParameters(W);
      function compositePixel(range,withRain){
        const depth=(Cam.proj[14]/range-Cam.proj[10]+1)*.5;
        gl.bindFramebuffer(gl.FRAMEBUFFER,RT.ms || RT.sceneFBO);
        gl.depthMask(true);gl.clearDepth(depth);gl.clearColor(.012,.012,.012,1.);
        gl.clear(gl.DEPTH_BUFFER_BIT|gl.COLOR_BUFFER_BIT);gl.clearDepth(1.);
        if(withRain)drawSeaMist(W,null,solo,true);
        finishScene(W,false,withRain);
        const pixel=new Uint8Array(4);
        gl.readPixels(RT.w>>1,RT.h>>1,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
        return (pixel[0]+pixel[1]+pixel[2])/3;
      }
      const columnEffect=[9,220].map(range=>compositePixel(range,true)-compositePixel(range,false));
      Object.assign(Weather.cur,{rain:0,wind:0,fogA:0});
      GAME.render();
      const columnActive=gl.getUniform(PR.comp.p,PR.comp.u.uRainColumnActive);
      const clear=Weather.compute({...Weather.F,fog:0,storm:0}).fog;
      const wet=Weather.compute({...Weather.F,fog:0,storm:1}).fog;
      return {kind:COLOR_FORMAT_NAME,depths,preset,far,expected,deckTop,track,forward,backward,turnBack,nearSail,columnEffect,columnActive,
        clear,wet,glError:gl.getError(),renderer:gl.getParameter(gl.RENDERER)};
    });
    assert.deepEqual(errors,[]);
    assert.equal(result.glError,0);
    for(const [i,actual] of result.preset.entries()){
      assert.ok(Math.abs(actual-result.expected[i])<.008,'near rain is depth-clipped to its share of the total path');
      const transmission=(1-actual)*result.far[i];
      assert.ok(Math.abs(transmission-Math.exp(-.00128*result.depths[i]))<.008,
        'the rendered near and far paths apply one continuous extinction');
    }
    assert.ok(result.deckTop<.012,'rain stops at the cloud base on an upward ray');
    assert.equal(result.track[0],0);
    assert.equal(result.track.at(-1),0);
    assert.ok(Math.max(...result.track)>.07,'the near path sees the approaching offshore cell with a dry local forecast');
    for(const [i,alpha] of result.track.slice(1).entries()){
      assert.ok(Math.abs(alpha-result.track[i])<.065,'crossing the world-space rain edge creates no opacity jump');
    }
    assert.ok(result.nearSail<.04 && result.forward>result.nearSail*6,'the foreground sail retains contrast');
    assert.equal(result.columnActive,1,'a local shower uses the final composition when spray and mist are absent');
    assert.ok(result.columnEffect[1]>3 && result.columnEffect[0]<result.columnEffect[1]*.5,
      'the resolved depth keeps a 9 m sail clear against the full rain column');
    assert.equal(result.forward,result.turnBack,'looking away and back leaves the cell in its world position');
    assert.ok(Math.abs(result.forward-result.backward)>.005,'opposite bearings see different depth through the same core');
    assert.equal(result.clear,result.wet,'the generic fog path does not include rainfall again');
    const {track,...summary}=result;
    console.log({...summary,peak:Math.max(...track),maxTrackJump:Math.max(...track.slice(1).map((v,i)=>Math.abs(v-track[i])))});
  }finally{await page.close();}
}
(async()=>{
  const args=process.env.RAIN_SWIFTSHADER ? ['--use-angle=swiftshader','--enable-unsafe-swiftshader']
    : process.platform==='darwin' ? ['--use-angle=metal'] : [];
  const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL || 'chrome',args});
  try{
    await measure(browser,false);
    await measure(browser,true);
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
