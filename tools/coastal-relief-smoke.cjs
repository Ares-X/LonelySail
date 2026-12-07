// Compare the WebGL height sampler used by the mainland mesh with the keel's
// soundings. Include the waterline, both sides of an LOD blend and cache eviction.
'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require(process.env.PLAYWRIGHT_PATH || 'playwright');

async function probe() {
  const {Islands} = sailQA;
  Islands.prepareChart();
  const sites = [Islands.landmarks.find(i=>i.kind==='lighthouse'),
    ...['-87,18','-89,19','-92,13'].map(id=>Islands.allSites.find(i=>i.id===id)),
    ...['north-reach','west-fells'].map(id=>Islands.worldLand.find(i=>i.landGroup===id))];
  // Evaluate the triangle that the GPU rasterizes at a sounding position,
  // including interpolation between its three displaced vertices.
  const vs = sailQA.compile(sailQA.gl.VERTEX_SHADER,sailQA.PREC+sailQA.GLSL_ISLAND_RELIEF+`
    layout(location=0) in vec2 pos; uniform vec2 uLattice; out float h;
    void main(){
      vec2 cell=(pos/uLattice.x+.5)*uLattice.y, f=fract(cell);
      vec2 corner=(floor(cell)/uLattice.y-.5)*uLattice.x;
      float stepM=uLattice.x/uLattice.y;
      vec4 corners=vec4(islandReliefHeight(corner),islandReliefHeight(corner+vec2(stepM,0.)),
        islandReliefHeight(corner+vec2(0.,stepM)),islandReliefHeight(corner+stepM));
      bool diagonal=mod(dot(floor(cell),vec2(1.)),2.)<.5;
      float d=diagonal?min(f.x,f.y):max(0.,f.x+f.y-1.);
      h=dot(corners,vec4(1.-f.x-f.y+d,f.x-d,f.y-d,d));gl_Position=vec4(0.);
    }`,'relief probe');
  const fs = sailQA.compile(sailQA.gl.FRAGMENT_SHADER,sailQA.PREC+'out vec4 o;void main(){o=vec4(0.);}','probe output');
  const program=sailQA.gl.createProgram();
  sailQA.gl.attachShader(program,vs); sailQA.gl.attachShader(program,fs);
  sailQA.gl.transformFeedbackVaryings(program,['h'],sailQA.gl.INTERLEAVED_ATTRIBS); sailQA.gl.linkProgram(program);
  if(!sailQA.gl.getProgramParameter(program,sailQA.gl.LINK_STATUS))throw Error(sailQA.gl.getProgramInfoLog(program));
  const P={p:program,u:{}};
  for(const name of ['uIslandReliefMap','uLastReliefMap','uReliefBlend','uReliefSurvey','uLattice'])
    P.u[name]=sailQA.gl.getUniformLocation(program,name);
  sailQA.gl.useProgram(program);
  // This probe has its own program, so mirror the live startup sampler units.
  sailQA.gl.uniform1i(P.u.uIslandReliefMap,14);
  sailQA.gl.uniform1i(P.u.uLastReliefMap,15);
  const results=[];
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
    const positions=sailQA.makeVAO([{loc:0,size:2,data:new Float32Array(points)}]);
    const buffer=sailQA.gl.createBuffer(), values=new Float32Array(soundings.length);
    sailQA.gl.bindVertexArray(positions.vao);sailQA.gl.bindBuffer(sailQA.gl.TRANSFORM_FEEDBACK_BUFFER,buffer);
    sailQA.gl.bufferData(sailQA.gl.TRANSFORM_FEEDBACK_BUFFER,values.byteLength,sailQA.gl.STREAM_READ);
    sailQA.gl.bindBufferBase(sailQA.gl.TRANSFORM_FEEDBACK_BUFFER,0,buffer);
    function sample(){
      sailQA.gl.enable(sailQA.gl.RASTERIZER_DISCARD);sailQA.gl.beginTransformFeedback(sailQA.gl.POINTS);
      sailQA.gl.drawArrays(sailQA.gl.POINTS,0,values.length);sailQA.gl.endTransformFeedback();
      sailQA.gl.disable(sailQA.gl.RASTERIZER_DISCARD);sailQA.gl.getBufferSubData(sailQA.gl.TRANSFORM_FEEDBACK_BUFFER,0,values);
      return values.slice();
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
    const coarse=sample();
    sailQA.bindCoastalSurvey(P,I,0);
    while(sailQA.pendingCoastalTiles.size)await new Promise(r=>setTimeout(r,10));
    sailQA.bindCoastalSurvey(P,I,0);
    const state=sailQA.coastalSurvey(I);
    sailQA.setU(P,'uReliefBlend',[state.previous.uv,0]);
    const start=sample();
    sailQA.setU(P,'uReliefBlend',[state.previous.uv,.5]);
    const half=sample();
    sailQA.setU(P,'uReliefBlend',[state.previous.uv,1]);
    const fine=sample();
    let maxDepthError=0,crossings=0,maxBlendError=0,submerged=0;
    for(let i=0;i<fine.length;i++){
      const h=soundings[i];if(h<0)submerged++;
      // Only unclipped shallows need coincide with the mesh. The chart
      // continues into deep water past its survey floor.
      if(Math.max(fine[i],h)>-5)maxDepthError=Math.max(maxDepthError,Math.abs(fine[i]-h));
      if(Math.abs(h)>.1 && h*fine[i]<0)crossings++;
      maxBlendError=Math.max(maxBlendError,Math.abs(coarse[i]-start[i]),Math.abs((coarse[i]+fine[i])*.5-half[i]));
    }
    const texture=state.active.texture;
    sailQA.releaseDistantSurveys(I.x+sailQA.Globe.width*.43,I.z+32000,100);
    const released=!sailQA.gl.isTexture(texture) && !sailQA.coastalSurveys.has(I.s) && !sailQA.pendingCoastalTiles.size;
    results.push({id:I.id,n:values.length,submerged,maxDepthError,crossings,maxBlendError,released,glError:sailQA.gl.getError()});
    sailQA.gl.bindBufferBase(sailQA.gl.TRANSFORM_FEEDBACK_BUFFER,0,null);sailQA.gl.deleteBuffer(buffer);
    sailQA.gl.deleteVertexArray(positions.vao);sailQA.gl.deleteBuffer(positions.bufs[0]);
  }
  sailQA.gl.deleteProgram(program);sailQA.gl.deleteShader(vs);sailQA.gl.deleteShader(fs);
  return results;
}
(async()=>{
  const file=process.argv[2]||qaGamePath();
  const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',
    args:process.platform==='darwin'?['--use-angle=metal']:[]});
  try{
    const p=await browser.newPage();
    await p.goto(pathToFileURL(path.resolve(file)).href+'?test&scene=01');
    await p.waitForFunction(()=>!!window.sailQA?.rendererReady);
    const results=await p.evaluate(probe);
    console.table(results);
    for(const r of results){
      assert(r.submerged>35 && r.n-r.submerged>900,r.id);
      assert(r.maxDepthError<.025 && !r.crossings && r.maxBlendError<.002,r.id);
      assert(r.released && r.glError===0,r.id);
    }
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
