'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const assert=require('node:assert/strict');
const {readModule}=require('./wgsl-sources.cjs');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {runBrowserSmoke} = require('./browser.cjs');
const {webgpuArgs} = require('./webgpu/run.cjs');
const {installReadback} = require('./qa-readback.cjs');

// The vertex stages under test are the game's own translated WGSL (src/shaders/wgsl). Each probe keeps a stage's text up to
// its entry point and adds a probe entry that runs the same code for a list of points and writes the result of point i into
// pixel i of an rgba32float target: what transform feedback captured under WebGL. The game bundle renames the functions
// of these modules, so the probes read the unrenamed files; their declarations are the ones the game compiles.
const shaderDirectory=path.join(__dirname,'..','src','shaders','wgsl');
function probeVertex(file,body){
  const source=readModule(shaderDirectory,file+'.vert.wgsl');
  const name=pattern=>source.match(pattern)[0];
  return source.slice(0,source.indexOf('@vertex'))+`
struct ProbeOut { @builtin(position) position: vec4<f32>, @location(0) @interpolate(flat) value: vec4<f32> }
@vertex fn main(@location(0) aPos: vec3<f32>, @builtin(vertex_index) probeIndex: u32) -> ProbeOut {
  ${body({name})}
  return ProbeOut(vec4<f32>((f32(probeIndex) + 0.5) / PROBE_COUNT * 2.0 - 1.0, 0.0, 0.5, 1.0), value);
}`;
}
const shaders={
  // The sea surface: the game's ocean vertex stage. vWorld stands on the tide, vH is the wave alone.
  surface:probeVertex('ocean',()=>`aPos_1 = aPos; gl_VertexIndex_1 = i32(probeIndex); gl_InstanceIndex_1 = 0i; displaceOceanVertex();
  let value = vec4<f32>(vWorld, vWorld.y);`),
  // The water a breaking sea stands on.
  breaker:probeVertex('shore-breaker',()=>`let point = seaPoint(aPos.xy, aPos.z).at; let value = vec4<f32>(point, point.y);`),
  // The surface point under a hull-contact vertex (the shared wave stage of the rain stage).
  contact:probeVertex('rain',({name})=>`var q = aPos.xy; var age = 0.0;
  let point = ${name(/nearWavePoint\w+/)}(&q, &age); let value = vec4<f32>(point, point.y);`)
};
const fragment=`@fragment fn main(@location(0) @interpolate(flat) value: vec4<f32>) -> @location(0) vec4<f32> { return value; }`;

async function probe({kind,shaders,fragment}){
  if(!window.sailQA?.rendererReady)throw Error(document.getElementById('err').textContent);
  window.gpuFaults=[]; sailQA.device.onuncapturederror=event=>window.gpuFaults.push(event.error.message.slice(0,400));
  sailQA.warm(1.1);
  const field=sailQA.ShorePropagation, kDeep=sailQA.Waves.k[0];
  const ks=[3,7,16,300].map(depth=>{
    const k=field.waveNumber(kDeep,depth);
    return {k,error:Math.abs(k*Math.tanh(k*depth)-kDeep)};
  });
  const I=sailQA.Islands.landmarks.find(site=>site.kind===kind);
  const siteX=sailQA.Globe.dx(I.x-sailQA.Waves.originX), siteZ=I.z-sailQA.Waves.originZ;
  const points=[], depths=[], state=[], ahead=[], side=[];
  const [dx,dz]=sailQA.Waves.dir[0], dispersions=[], turns=[];
  let gain=0, leeScale=Infinity, windwardScale=0, maximumLag=0;
  let wetTarget=null;
  for(let j=-21;j<=21;j++)for(let i=-21;i<=21;i++){
    const x=Math.fround(siteX+i*I.R/18), z=Math.fround(siteZ+j*I.R/18);
    const depth=-sailQA.Islands.heightAt(x,z);
    if(depth<.8 || depth>24 || !field.at(x,z,state))continue;
    points.push(x,z,.4); depths.push(depth);
    if(state[3]<.94 || !field.at(x+dx,z+dz,ahead) || !field.at(x+dz,z-dx,side))continue;
    const along=kDeep+ahead[0]*ahead[3]-state[0]*state[3], across=side[0]*side[3]-state[0]*state[3];
    const scale=Math.min(state[1],state[2]/1.6), alongSite=dx*(x-siteX)+dz*(z-siteZ);
    maximumLag=Math.max(maximumLag,state[0]);gain=Math.max(gain,state[1]);
    if(alongSite>0)leeScale=Math.min(leeScale,scale);
    if(alongSite<0)windwardScale=Math.max(windwardScale,scale);
    if(depth<12 && along>0 && scale>.25){
      dispersions.push(Math.hypot(along,across)/kDeep);
      turns.push(Math.abs(Math.atan2(across,along)));
      if(depth>2 && (!wetTarget || state[0]>wetTarget.lag))wetTarget={x,z,lag:state[0]};
    }
  }
  // A final group of points is beyond either charted field. Compare every
  // output bit there with the same harmonics and the fields suspended.
  const coastalCount=depths.length;
  for(let i=0;i<8;i++){points.push(siteX+650+i*2,siteZ-680,.4);depths.push(300);}
  const count=depths.length;
  const mesh={...sailQA.makeMesh([{loc:0,size:3,data:Float32Array.from(points)}],null),topology:'point-list'};
  const texture=sailQA.makeTexture({label:'shore probe',size:[count,1],format:'rgba32float',target:true});
  const target=sailQA.makeTarget({color:[texture]});
  const windPatches=sailQA.PR.ocean.groups[0].resources[sailQA.PR.ocean.groups[0].blocks.WindPatches].buffer;
  const compile=(source,name)=>{
    const P=sailQA.program({vert:source.replaceAll('PROBE_COUNT',count+'.0'),frag:fragment},name,source.includes('uHullWave')?{unfilterable:['uHullWave']}:{});
    if('WindPatches' in P.groups[0].blocks)sailQA.bindBlock(P,'WindPatches',windPatches);
    return P;
  };
  const surface=compile(shaders.surface,'shore propagation surface probe');
  const breaker=compile(shaders.breaker,'shore propagation breaker probe');
  const contact=compile(shaders.contact,'shore propagation contact probe');
  async function evaluate(P){
    if (P===surface) {
      sailQA.placeSea(P);
      // Sample the whole survey, including points behind the camera.
      sailQA.setU(P,'uVP',new Float32Array(16));
    } else sailQA.Waves.bind(P);
    sailQA.setU(P,'uCenter',[0,0]);
    sailQA.withCommands(()=>{
      sailQA.beginPass(target,{clear:[0,0,0,0],label:'shore probe'});
      sailQA.draw(P,mesh,sailQA.State.overlay,0,count);
      sailQA.endPass();
    });
    return readTexture(texture,0,0,count,1);
  }
  let maxError=0, maxContactError=0, maxBreakerError=0, heightChange=0, changed=0,offshoreError=0;
  const xy=[];
  sailQA.Waves.setSea(6,3.8,.65,.2);
  for(const t of [19.3,23.7,26.6]){
    sailQA.Waves.update(t);
    const water=await evaluate(surface),hit=await evaluate(contact),root=await evaluate(breaker);
    const offshore=[];
    for(let i=0;i<depths.length;i++){
      const p=4*i, x=water[p], z=water[p+2], h=sailQA.Waves.height(x,z,xy);
      maxError=Math.max(maxError,Math.abs(water[p+3]-h));
      maxContactError=Math.max(maxContactError,Math.abs(hit[p+1]-h));
      maxBreakerError=Math.max(maxBreakerError,Math.abs(root[p+3]-water[p+3]));
      const correction=Math.abs(field.correction(xy[0],xy[1]));
      if(i<coastalCount){
        heightChange=Math.max(heightChange,correction);
        if(correction>.05)changed++;
      } else offshore.push(h);
    }
    const ready=field.sites.map(site=>site.ready);
    try{
      field.sites.forEach(site=>site.ready=false);
      const raw=await evaluate(surface),rawHit=await evaluate(contact);
      for(let i=coastalCount;i<depths.length;i++){
        const p=4*i;
        const baseline=sailQA.Waves.height(water[p],water[p+2]);
        offshoreError=Math.max(offshoreError,Math.abs(offshore[i-coastalCount]-baseline));
        for(let c=0;c<4;c++)offshoreError=Math.max(offshoreError,Math.abs(water[p+c]-raw[p+c]),Math.abs(hit[p+c]-rawHit[p+c]));
      }
    }finally{field.sites.forEach((site,i)=>site.ready=ready[i]);}
  }
  const old=field.correction(wetTarget.x,wetTarget.z);
  sailQA.Waves.originX+=256; sailQA.Waves.originZ-=256; sailQA.Waves.update(26.6);
  const shifted=field.correction(wetTarget.x-256,wetTarget.z+256);
  sailQA.Waves.originX-=256; sailQA.Waves.originZ+=256; sailQA.Waves.update(26.6);
  sailQA.render();sailQA.step(1/30);sailQA.render();
  await sailQA.device.queue.onSubmittedWorkDone();
  const p90=a=>a.sort((a,b)=>a-b)[Math.floor(a.length*.9)];
  return {kind,ks,points:coastalCount,maxError,maxContactError,maxBreakerError,heightChange,changed,offshoreError,
    maxLag:maximumLag,maxGain:gain,leeScale,windwardScale,shallowWaveNumberRatioP90:p90(dispersions),
    turningDegreesP90:p90(turns)*180/Math.PI,wetTarget,rebaseError:Math.abs(old-shifted),faults:window.gpuFaults};
}

// The probe above checks shader math exactly. Render through the actual contact
// mesh as well, so a coarse LOD or an interpolation seam cannot pass on the
// strength of matching CPU and vertex formulas alone.
async function drawnContact({x,z}){
  const size=18,span=7;
  // The game's ocean vertex stage, with vH, the wave without the tide, written out as a 16-bit value.
  const programWater=sailQA.program({vert:sailQA.PR.ocean.wgsl.vert,frag:`@fragment fn main(@location(6) vH: f32) -> @location(0) vec4<f32> {
      let value = floor(clamp((vH + 16.0) / 32.0, 0.0, 1.0) * 65535.0 + 0.5);
      return vec4<f32>(floor(value / 256.0) / 255.0, (value % 256.0) / 255.0, 0.0, 1.0);
    }`},'nearshore hull contact',{unfilterable:['uHullWave']});
  sailQA.bindBlock(programWater,'WindPatches',sailQA.PR.ocean.groups[0].resources[sailQA.PR.ocean.groups[0].blocks.WindPatches].buffer);
  const texture=sailQA.makeTexture({label:'nearshore contact probe',size:[size,size],format:'rgba8unorm',target:true});
  // The higher of two sheets of water is the one seen: the open mesh lies sunk beneath the fine one beside the hull.
  const depth=sailQA.makeTexture({label:'nearshore contact probe depth',size:[size,size],format:'depth24plus',target:true});
  const target=sailQA.makeTarget({color:[texture],depth});
  const at=sailQA.HullWater.at, berth=[...at];
  const boat=[sailQA.Boat.x,sailQA.Boat.z],profile=sailQA.RT.profile, rows=[];
  window.gpuFaults=[];
  try{
    sailQA.Boat.x=x;sailQA.Boat.z=z;
    // The fine grid follows the hull-water window.
    at[0]=x+sailQA.Waves.originX;at[1]=z+sailQA.Waves.originZ;
    sailQA.placeSea(programWater);
    const vp=[2/span,0,0,0, 0,0,-.02,0, 0,2/span,0,0, -2*x/span,-2*z/span,0,1];
    sailQA.setU(programWater,'uVP',vp);
    for(const [quality,preset] of Object.entries(sailQA.renderProfiles)){
      sailQA.RT.profile=preset;
      for(const distance of [0,90]){
        const cx=x+distance,cz=z-.35*distance;
        sailQA.setU(programWater,'uCenter',[cx,cz]);
        let sum=0,maximum=0,n=0;
        for(const time of [19.3,23.7,26.6]){
          sailQA.Waves.update(time);sailQA.Waves.bind(programWater);
          sailQA.withCommands(()=>{
            sailQA.beginPass(target,{clear:[0,0,0,0],depth:1,label:'nearshore contact probe'});
            sailQA.currentOceanMesh().draw(programWater,sailQA.State.opaque,cx,cz);
            sailQA.endPass();
          });
          const pixels=await readTexture(texture,0,0,size,size);
          for(let iz=0;iz<size;iz++)for(let ix=0;ix<size;ix++){
            const off=4*(iz*size+ix);
            if(!Math.round(pixels[off+3]*255))throw new Error('Gap inside nearshore hull contact mesh');
            const wx=x+((ix+.5)/size-.5)*span,wz=z+((iz+.5)/size-.5)*span;
            if(sailQA.Islands.heightAt(wx,wz)>-.5)continue;
            const height=32*(Math.round(pixels[off]*255)*256+Math.round(pixels[off+1]*255))/65535-16+sailQA.Tide.level;
            const error=Math.abs(height-sailQA.Waves.height(wx,wz));
            maximum=Math.max(maximum,error);sum+=error*error;n++;
          }
        }
        rows.push({quality,distance,points:n,rms:Math.sqrt(sum/n),maximum});
      }
    }
  }finally{
    [sailQA.Boat.x,sailQA.Boat.z]=boat;[at[0],at[1]]=berth;sailQA.RT.profile=profile;
  }
  await sailQA.device.queue.onSubmittedWorkDone();
  return {rows,faults:window.gpuFaults};
}

runBrowserSmoke(async browser=>{
    const file=path.resolve(process.argv[2] || qaGamePath());
    for(const [scene,kind] of [['06','arch'],['07','needles']]){
      const page=await browser.newPage({viewport:{width:960,height:540},offline:true});
      try{
        const errors=[];page.on('pageerror',e=>errors.push(e.message));
        await installReadback(page);
        await page.goto(pathToFileURL(file).href+'?test&seed=110&scene='+scene);
        await page.waitForFunction(()=>document.documentElement.dataset.boot==='error' || window.sailQA?.rendererReady && sailQA.ShorePropagation.sites.length===2 && sailQA.ShorePropagation.sites.every(site=>site.ready),null,{timeout:60000});
        assert.ok(await page.evaluate(()=>!!window.sailQA?.rendererReady),await page.locator('#err').textContent());
        const r=await page.evaluate(probe,{kind,shaders,fragment});
        console.log(r);
        assert.deepEqual(errors,[]);
        assert.deepEqual(r.faults,[]);
        assert.ok(r.points>80 && r.changed>40);
        assert.ok(r.ks.every((w,i)=>w.error<1e-6 && (!i || w.k<r.ks[i-1].k)));
        assert.ok(r.maxError<.009 && r.maxContactError<.009,'rendered water and contact match CPU height');
        assert.ok(r.heightChange>.25 && r.maxLag>.8 && r.maxGain>1.05,'depth changes the actual height, phase and gain');
        assert.ok(r.maxBreakerError<.005,'breaker roots follow the same surveyed surface as the ocean mesh');
        assert.equal(r.offshoreError,0,'offshore surface and buoyancy are bit-identical');
        assert.ok(r.shallowWaveNumberRatioP90>1.2 && r.turningDegreesP90>5,'shallow wavelength and arrival direction respond to the seabed');
        assert.ok(r.leeScale<r.windwardScale*.75,'the lee receives less energy than the windward shelf');
        assert.ok(r.rebaseError<1e-5);
        const grid=await page.evaluate(drawnContact,r.wetTarget);
        console.log(kind,'drawn surface',JSON.stringify(grid));
        assert.deepEqual(grid.faults,[]);
        for(const line of grid.rows)assert.ok(line.points>100 && line.rms<.035,JSON.stringify(line));
      }finally{await page.close();}
    }
}, {args:webgpuArgs()});
