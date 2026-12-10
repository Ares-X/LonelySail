// At a fixed camera, switching tessellation may not move the skyline or
// change the lighting on a slope. Draw the actual terrain vertex stage on
// both sides of each switch after the elevation survey is available.
'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {launchBrowser} = require('./browser.cjs');
const {webgpuArgs} = require('./webgpu/run.cjs');
const {installReadback} = require('./qa-readback.cjs');

async function checkTransitions() {
  const width=960,height=540;
  // The game's island vertex stage with a fragment stage that writes the surface normal.
  const P=sailQA.program({vert:sailQA.PR.isl.wgsl.vert,frag:`
    @fragment fn main(@location(1) vN: vec3<f32>, @location(3) vH: f32) -> @location(0) vec4<f32> {
      if (vH < 0.0) { discard; }
      return vec4<f32>(normalize(vN) * 0.5 + 0.5, 1.0);
    }`},'coast distance');
  const colour=sailQA.makeTexture({label:'coast distance',size:[width,height],format:'rgba8unorm',target:true});
  const depth=sailQA.makeTexture({label:'coast distance depth',size:[width,height],format:'depth24plus',target:true});
  const target=sailQA.makeTarget({color:[colour],depth});
  const results=[];
  sailQA.Islands.prepareChart();
  sailQA.device.pushErrorScope('validation');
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
      async function pixels(k) {
        const eye=[I.R*1.47*k,4+I.H*.2,-I.R*2.1*k], distance=Math.hypot(eye[0],eye[2]);
        // The lattice is chosen for the game's lens. A longer one keeps the island
        // filling the frame, which magnifies any disagreement near the horizon.
        const vp=sailQA.M4.mul(sailQA.M4.persp(Math.min(.63,2*Math.atan(.9*I.R/distance)),width/height,Math.max(.3,distance*.05),2*distance+4*I.R),
          sailQA.M4.lookAt(eye,[0,I.H*.43,0],[0,1,0]));
        sailQA.setU(P,'uVP',vp);sailQA.setU(P,'uCamXZ',[eye[0],eye[2]]);
        sailQA.withCommands(()=>{
          sailQA.beginPass(target,{clear:[0,0,0,0],depth:1,label:'coast distance'});
          // Unculled, as the mirror draws it: both faces of every triangle count.
          sailQA.drawReliefPatches(P,sailQA.State.opaque,I,0,0,vp,eye,focalPixels);
          sailQA.endPass();
        });
        return Float32Array.from(await readTexture(colour,0,0,width,height),v=>Math.round(v*255));
      }
      const a=await pixels(low*.999999),b=await pixels(high*1.000001);
      let covered=0,changedCoverage=0,changedNormals=0;
      for(let i=0;i<a.length;i+=4){
        if(a[i+3]!==b[i+3])changedCoverage++;
        if(a[i+3] && b[i+3]){
          covered++;
          if(Math.abs(a[i]-b[i])>2 || Math.abs(a[i+1]-b[i+1])>2 || Math.abs(a[i+2]-b[i+2])>2)changedNormals++;
        }
      }
      results.push({id:I.id,boundary,covered,changedCoverage,changedNormals});
    }
  }
  const error=await sailQA.device.popErrorScope();
  colour.texture.destroy();depth.texture.destroy();
  return {results,error:error?.message ?? null};
}
(async()=>{
  const browser=await launchBrowser({args:webgpuArgs()});
  try{
    const page=await browser.newPage();
    await installReadback(page);
    const gameFile=path.resolve(process.argv[2]||qaGamePath());
    await page.goto(pathToFileURL(gameFile).href+'?test&scene=01');
    await page.waitForFunction(()=>!!window.sailQA?.rendererReady);
    const {results,error}=await page.evaluate(checkTransitions);
    console.table(results);
    assert.equal(error,null);
    for(const r of results){
      assert(r.covered>1500,r.id);
      // Allow subpixel rasterization and curved-world depth rounding.
      assert(r.changedCoverage<=4 && r.changedNormals<=15,JSON.stringify(r));
    }
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
