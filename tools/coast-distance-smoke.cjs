// At a fixed camera, switching tessellation may not move the skyline or
// change the lighting on a slope. Render the actual terrain vertex shader
// on both sides of each switch after the elevation survey is available.
'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {launchBrowser} = require('./browser.cjs');

async function checkTransitions() {
  const width=960,height=540;
  const P=sailQA.program(sailQA.VS_ISL,sailQA.PREC+`
    in vec3 vN; in float vH; out vec4 colour;
    void main(){if(vH<0.)discard;colour=vec4(normalize(vN)*.5+.5,1.);}`,'coast distance');
  const colour=sailQA.gl.createTexture(),depth=sailQA.gl.createRenderbuffer(),frame=sailQA.gl.createFramebuffer();
  sailQA.gl.bindTexture(sailQA.gl.TEXTURE_2D,colour);
  sailQA.gl.texStorage2D(sailQA.gl.TEXTURE_2D,1,sailQA.gl.RGBA8,width,height);
  sailQA.gl.bindRenderbuffer(sailQA.gl.RENDERBUFFER,depth);
  sailQA.gl.renderbufferStorage(sailQA.gl.RENDERBUFFER,sailQA.gl.DEPTH_COMPONENT24,width,height);
  sailQA.gl.bindFramebuffer(sailQA.gl.FRAMEBUFFER,frame);
  sailQA.gl.framebufferTexture2D(sailQA.gl.FRAMEBUFFER,sailQA.gl.COLOR_ATTACHMENT0,sailQA.gl.TEXTURE_2D,colour,0);
  sailQA.gl.framebufferRenderbuffer(sailQA.gl.FRAMEBUFFER,sailQA.gl.DEPTH_ATTACHMENT,sailQA.gl.RENDERBUFFER,depth);
  sailQA.gl.viewport(0,0,width,height);sailQA.gl.disable(sailQA.gl.BLEND);sailQA.gl.disable(sailQA.gl.CULL_FACE);
  sailQA.gl.enable(sailQA.gl.DEPTH_TEST);sailQA.gl.depthMask(true);sailQA.gl.clearColor(0,0,0,0);sailQA.gl.useProgram(P.p);
  // This probe program uses the same sampler bindings as the live terrain.
  sailQA.gl.uniform1i(P.u.uIslandReliefMap,14);
  sailQA.gl.uniform1i(P.u.uLastReliefMap,15);
  const results=[];
  sailQA.Islands.prepareChart();
  for(const I of [sailQA.Islands.worldLand.find(i=>i.landGroup==='north-reach'),sailQA.Islands.allSites.find(i=>i.id==='-87,18')]){
    sailQA.bindCoastalSurvey(P,I,0);
    while(sailQA.pendingCoastalTiles.size)await new Promise(done=>setTimeout(done,10));
    sailQA.bindCoastalSurvey(P,I,0);
    const survey=sailQA.coastalSurvey(I);sailQA.setU(P,'uReliefBlend',[survey.previous.uv,1]);
    sailQA.setU(P,'uSurveyArrival',1);
    sailQA.setU(P,'uIsl',[0,0,I.R,I.H]);sailQA.setU(P,'uIslA2',I.a);sailQA.setU(P,'uIslP',I.p);
    sailQA.setU(P,'uIslS',I.s);sailQA.setU(P,'uIslType',I.type);
    const focalPixels=height*.5/Math.tan(.315), cell=survey.span/survey.cells, half=survey.span*.5;
    for(const boundary of [0,1]){
      // Stand where the nearest edge of the survey sits exactly on a change of
      // lattice: between two patch levels, then between patches and one sheet.
      const range=cell*focalPixels/2.5*2**(boundary ? 3 : 1);
      const nearest=k=>Math.hypot(Math.max(1.47*I.R*k-half,0),Math.max(2.1*I.R*k-half,0));
      let low=0,high=64;
      for(let i=0;i<60;i++){const middle=(low+high)/2; if(nearest(middle)<range)low=middle;else high=middle;}
      function pixels(k) {
        const eye=[I.R*1.47*k,4+I.H*.2,-I.R*2.1*k], distance=Math.hypot(eye[0],eye[2]);
        // The lattice is chosen for the game's lens. A longer one keeps the island
        // filling the frame, which magnifies any disagreement near the horizon.
        const vp=sailQA.M4.mul(sailQA.M4.persp(Math.min(.63,2*Math.atan(.9*I.R/distance)),width/height,Math.max(.3,distance*.05),2*distance+4*I.R),
          sailQA.M4.lookAt(eye,[0,I.H*.43,0],[0,1,0]));
        sailQA.setU(P,'uVP',vp);sailQA.setU(P,'uCamXZ',[eye[0],eye[2]]);
        sailQA.gl.clear(sailQA.gl.COLOR_BUFFER_BIT|sailQA.gl.DEPTH_BUFFER_BIT);
        sailQA.drawReliefPatches(P,I,0,0,vp,eye,focalPixels);
        const bytes=new Uint8Array(width*height*4);
        sailQA.gl.readPixels(0,0,width,height,sailQA.gl.RGBA,sailQA.gl.UNSIGNED_BYTE,bytes);
        return bytes;
      }
      const a=pixels(low*.999999),b=pixels(high*1.000001);
      let covered=0,changedCoverage=0,changedNormals=0;
      for(let i=0;i<a.length;i+=4){
        if(a[i+3]!==b[i+3])changedCoverage++;
        if(a[i+3] && b[i+3]){
          covered++;
          if(Math.abs(a[i]-b[i])>2 || Math.abs(a[i+1]-b[i+1])>2 || Math.abs(a[i+2]-b[i+2])>2)changedNormals++;
        }
      }
      results.push({id:I.id,boundary,covered,changedCoverage,changedNormals,glError:sailQA.gl.getError()});
    }
  }
  sailQA.gl.deleteFramebuffer(frame);sailQA.gl.deleteRenderbuffer(depth);sailQA.gl.deleteTexture(colour);sailQA.gl.deleteProgram(P.p);
  return results;
}
(async()=>{
  const browser=await launchBrowser();
  try{
    const page=await browser.newPage();
    const gameFile=path.resolve(process.argv[2]||qaGamePath());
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
