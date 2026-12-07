// At a fixed camera, switching tessellation may not move the skyline or
// change the lighting on a slope. Render the actual terrain vertex shader
// on both sides of each switch after the elevation survey is available.
'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require(process.env.PLAYWRIGHT_PATH || 'playwright');

async function checkTransitions() {
  const width=960,height=540;
  const P=program(VS_ISL,PREC+`
    in vec3 vN; in float vH; out vec4 colour;
    void main(){if(vH<0.)discard;colour=vec4(normalize(vN)*.5+.5,1.);}`,'coast distance');
  const colour=gl.createTexture(),depth=gl.createRenderbuffer(),frame=gl.createFramebuffer();
  gl.bindTexture(gl.TEXTURE_2D,colour);
  gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA8,width,height);
  gl.bindRenderbuffer(gl.RENDERBUFFER,depth);
  gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT24,width,height);
  gl.bindFramebuffer(gl.FRAMEBUFFER,frame);
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,colour,0);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,depth);
  gl.viewport(0,0,width,height);gl.disable(gl.BLEND);gl.disable(gl.CULL_FACE);
  gl.enable(gl.DEPTH_TEST);gl.depthMask(true);gl.clearColor(0,0,0,0);gl.useProgram(P.p);
  // This probe program uses the same sampler bindings as the live terrain.
  gl.uniform1i(P.u.uIslandReliefMap,14);
  gl.uniform1i(P.u.uLastReliefMap,15);
  const results=[];
  Islands.prepareChart();
  for(const I of [Islands.worldLand.find(i=>i.landGroup==='north-reach'),Islands.allSites.find(i=>i.id==='-87,18')]){
    bindCoastalSurvey(P,I,0);
    while(pendingCoastalTiles.size)await new Promise(done=>setTimeout(done,10));
    bindCoastalSurvey(P,I,0);
    const survey=coastalSurvey(I);setU(P,'uReliefBlend',[survey.previous.uv,1]);
    setU(P,'uSurveyArrival',1);
    setU(P,'uIsl',[0,0,I.R,I.H]);setU(P,'uIslA2',I.a);setU(P,'uIslP',I.p);
    setU(P,'uIslS',I.s);setU(P,'uIslType',I.type);
    for(const boundary of [0,1]){
      // Keep the on-screen size fixed for both frames. The optical zoom
      // magnifies any disagreement near the horizon to expose small seams.
      const eye=[I.R*1.47,4,-I.R*2.1];
      const vp=M4.mul(M4.persp(.63,width/height,Math.max(.3,I.R*.05),90000),M4.lookAt(eye,[0,I.H*.43,0],[0,1,0]));
      setU(P,'uVP',vp);setU(P,'uCamXZ',[eye[0],eye[2]]);
      function pixels(detail) {
        gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
        drawReliefPatches(P,I,0,0,vp,detail);
        const bytes=new Uint8Array(width*height*4);
        gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,bytes);
        return bytes;
      }
      const a=pixels(boundary),b=pixels(boundary+.000001);
      let covered=0,changedCoverage=0,changedNormals=0;
      for(let i=0;i<a.length;i+=4){
        if(a[i+3]!==b[i+3])changedCoverage++;
        if(a[i+3] && b[i+3]){
          covered++;
          if(Math.abs(a[i]-b[i])>2 || Math.abs(a[i+1]-b[i+1])>2 || Math.abs(a[i+2]-b[i+2])>2)changedNormals++;
        }
      }
      results.push({id:I.id,boundary,covered,changedCoverage,changedNormals,glError:gl.getError()});
    }
  }
  gl.deleteFramebuffer(frame);gl.deleteRenderbuffer(depth);gl.deleteTexture(colour);gl.deleteProgram(P.p);
  return results;
}
(async()=>{
  const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',
    args:process.platform==='darwin'?['--use-angle=metal']:[]});
  try{
    const page=await browser.newPage();
    const gameFile=path.resolve(process.argv[2]||path.join(__dirname,'../lone_sail_v2.html'));
    await page.goto(pathToFileURL(gameFile).href+'?test&scene=01');
    const results=await page.evaluate(checkTransitions);
    console.table(results);
    for(const r of results){
      assert.equal(r.glError,0);assert(r.covered>1500,r.id);
      // Allow subpixel rasterization and curved-world depth rounding.
      assert(r.changedCoverage<=4 && r.changedNormals<=15,JSON.stringify(r));
    }
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
