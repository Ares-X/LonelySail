// Compare the WebGPU height sampler used by the mainland mesh with the keel's
// soundings. Include the waterline, both sides of an LOD blend and cache eviction.
'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {launchBrowser} = require('./browser.cjs');
const {webgpuArgs} = require('./webgpu/run.cjs');
const {installReadback} = require('./qa-readback.cjs');

async function probe() {
  const {Islands} = sailQA, ROW = 2048;
  Islands.prepareChart();
  const sites = [Islands.landmarks.find(i=>i.kind==='lighthouse'),
    ...Islands.allSites.filter(i=>i.id?.includes(',')).slice(0,3),
    ...['north-reach','west-fells'].map(id=>Islands.worldLand.find(i=>i.landGroup===id))];
  if (sites.length!==6 || sites.some(site=>!site)) throw Error('Expected a lighthouse, three generated islands and two continents');
  // The island vertex stage's own height sampler (the translated islandReliefHeight, which reads both survey tiles and
  // blends them) and nothing else of it: its entry point is replaced by one that evaluates the triangle the GPU rasterizes
  // at a sounding position, including interpolation between its three displaced vertices, and writes the result to the
  // pixel numbered by the vertex index. WebGPU has no transform feedback; a point per sounding takes its place.
  // The shipped module is minified, so the sampler is found by what it reads: the function that blends the two survey tiles.
  const source = sailQA.PR.isl.wgsl.vert;
  const sampler = /fn (\w+)\(/.exec(source.slice(source.lastIndexOf('fn ', source.indexOf('textureSampleLevel(uLastReliefMap_image'))))[1];
  const probeVert = source.replace(/@vertex\s*fn main\(/, '@vertex fn island(')
    .replace(/(uSurveyArrival: f32,\n)\}/, '$1    uLattice: vec2<f32>,\n}') + `
struct ProbeVertex { @builtin(position) position: vec4<f32>, @location(0) h: f32 }
fn height(p: vec2<f32>) -> f32 { var at = p; return ${sampler}(&at); }
@vertex fn main(@location(0) pos: vec2<f32>, @builtin(vertex_index) index: u32) -> ProbeVertex {
  let lattice = unnamed.uLattice;
  let cell = (pos / lattice.x + vec2<f32>(0.5)) * lattice.y;
  let f = fract(cell);
  let corner = (floor(cell) / lattice.y - vec2<f32>(0.5)) * lattice.x;
  let stepM = lattice.x / lattice.y;
  let corners = vec4<f32>(height(corner), height(corner + vec2<f32>(stepM, 0.0)), height(corner + vec2<f32>(0.0, stepM)), height(corner + vec2<f32>(stepM)));
  let parity = floor(cell).x + floor(cell).y;
  let diagonal = parity - 2.0 * floor(parity / 2.0) < 0.5;
  let d = select(max(0.0, f.x + f.y - 1.0), min(f.x, f.y), diagonal);
  let column = f32(index % ${ROW}u);
  let row = f32(index / ${ROW}u);
  return ProbeVertex(vec4<f32>((column + 0.5) / ${ROW}.0 * 2.0 - 1.0, 1.0 - (row + 0.5) * 2.0 / ROWS, 0.0, 1.0),
    dot(corners, vec4<f32>(1.0 - f.x - f.y + d, f.x - d, f.y - d, d)));
}`;
  const frag = '@fragment fn main(@location(0) h: f32) -> @location(0) vec4<f32> { return vec4<f32>(h, 0.0, 0.0, 1.0); }';
  const results = [];
  sailQA.device.pushErrorScope('validation');
  for(const I of sites){
    const points=[], soundings=[];
    for(let i=0;i<4096;i++){
      const angle=i*2.399963, radius=I.R*sailQA.islShapeJ(I,angle);
      const fraction=i%2===0?.11+(i*.6180339%1)*.89:.94+(i*.38293%1)*.072;
      const x=Math.fround(radius*fraction*Math.cos(angle)), z=Math.fround(radius*fraction*Math.sin(angle));
      const height=sailQA.islHeightJ(I,x,z);
      if(height < -5.8)continue;
      points.push(x,z);soundings.push(height);
    }
    // Cross the former -6 m switch on both sides of the contour. Include
    // points by analytic depth, independent of the CPU result under test.
    for(let i=0;i<720;i++){
      const angle=i*Math.PI/360, shore=I.R*sailQA.islShapeJ(I,angle);
      for(const bed of [-6.6,-6.01,-5.99,-5.4]){
        const r=shore*(1-(bed+.30)/(.18*I.R));
        const x=Math.fround(r*Math.cos(angle)),z=Math.fround(r*Math.sin(angle));
        if(Math.max(Math.abs(x),Math.abs(z))<=1.68*I.R){points.push(x,z);soundings.push(sailQA.islHeightJ(I,x,z));}
      }
    }
    const count=soundings.length, rows=Math.ceil(count/ROW);
    const P=sailQA.program({vert:probeVert.replace('ROWS',rows+'.0'),frag},'relief probe');
    const mesh={...sailQA.makeMesh([{loc:0,size:2,data:new Float32Array(points)}]),topology:'point-list'};
    const output=sailQA.makeTexture({label:'relief probe',size:[ROW,rows],format:'rgba32float',target:true});
    const target=sailQA.makeTarget({color:[output]});
    async function sample(){
      sailQA.withCommands(()=>{
        sailQA.beginPass(target,{clear:[0,0,0,0],label:'relief probe'});
        sailQA.draw(P,mesh,sailQA.State.overlay,0,count);
        sailQA.endPass();
      });
      const texels=await readTexture(output,0,0,ROW,rows), values=new Float32Array(count);
      for(let i=0;i<count;i++)values[i]=texels[4*i];
      return values;
    }
    // Begin from the horizon survey even if the launch view previously visited this coast.
    sailQA.releaseDistantSurveys(I.x+sailQA.Globe.width*.43,I.z+32000,100);
    sailQA.islHeightJ(I,0,0);
    if(sailQA.coastalSurveys.has(I.s))throw Error('remote chart should not register a render survey');
    if(sailQA.bindCoastalSurvey(P,I,2))throw Error('first bind should queue a coarse tile');
    if(sailQA.coastalSurvey(I).tiles[2].row)throw Error('coarse rows computed in the draw');
    while(sailQA.pendingCoastalTiles.size)await new Promise(r=>setTimeout(r,10));
    sailQA.bindCoastalSurvey(P,I,2);
    const survey=sailQA.coastalSurvey(I);sailQA.setU(P,'uLattice',[survey.span,survey.cells]);
    const coarse=await sample();
    sailQA.bindCoastalSurvey(P,I,0);
    while(sailQA.pendingCoastalTiles.size)await new Promise(r=>setTimeout(r,10));
    sailQA.bindCoastalSurvey(P,I,0);
    const state=sailQA.coastalSurvey(I);
    sailQA.setU(P,'uReliefBlend',[state.previous.uv,0]);
    const start=await sample();
    sailQA.setU(P,'uReliefBlend',[state.previous.uv,.5]);
    const half=await sample();
    sailQA.setU(P,'uReliefBlend',[state.previous.uv,1]);
    const fine=await sample();
    let maxDepthError=0,crossings=0,maxBlendError=0,submerged=0;
    for(let i=0;i<fine.length;i++){
      const h=soundings[i];if(h<0)submerged++;
      // Only unclipped shallows need coincide with the mesh. The chart
      // continues into deep water past its survey floor.
      if(Math.max(fine[i],h)>-5)maxDepthError=Math.max(maxDepthError,Math.abs(fine[i]-h));
      if(Math.abs(h)>.1 && h*fine[i]<0)crossings++;
      maxBlendError=Math.max(maxBlendError,Math.abs(coarse[i]-start[i]),Math.abs((coarse[i]+fine[i])*.5-half[i]));
    }
    sailQA.releaseDistantSurveys(I.x+sailQA.Globe.width*.43,I.z+32000,100);
    // The survey textures have no explicit lifetime on WebGPU: they go with the last reference, which the release drops.
    const released=!sailQA.coastalSurveys.has(I.s) && !sailQA.pendingCoastalTiles.size;
    results.push({id:I.id,n:fine.length,submerged,maxDepthError,crossings,maxBlendError,released});
    output.texture.destroy();
  }
  const error=await sailQA.device.popErrorScope();
  return {results,error:error?.message ?? null};
}
(async()=>{
  const file=process.argv[2]||qaGamePath();
  const browser=await launchBrowser({args:webgpuArgs()});
  try{
    const p=await browser.newPage();
    await installReadback(p);
    await p.goto(pathToFileURL(path.resolve(file)).href+'?test&scene=01');
    await p.waitForFunction(()=>!!window.sailQA?.rendererReady);
    const {results,error}=await p.evaluate(probe);
    console.table(results);
    assert.equal(error,null);
    for(const r of results){
      assert(r.submerged>35 && r.n-r.submerged>900,r.id);
      assert(r.maxDepthError<.025 && !r.crossings && r.maxBlendError<.002,r.id);
      assert(r.released,r.id);
    }
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
