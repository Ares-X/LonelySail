'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright-core');

function probe(kind){
  if(!window.sailQA?.rendererReady)throw Error(document.getElementById('err').textContent);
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
  const vbo=sailQA.makeVAO([{loc:0,size:3,data:Float32Array.from(points)}]);
  const out=new Float32Array(4*depths.length), feedback=sailQA.gl.createBuffer();
  sailQA.gl.bindBuffer(sailQA.gl.TRANSFORM_FEEDBACK_BUFFER,feedback);
  sailQA.gl.bufferData(sailQA.gl.TRANSFORM_FEEDBACK_BUFFER,out.byteLength,sailQA.gl.STREAM_READ);
  sailQA.gl.bindBufferBase(sailQA.gl.TRANSFORM_FEEDBACK_BUFFER,0,feedback);
  const link=sailQA.gl.linkProgram;
  function compileProbe(vs,varyings){
    sailQA.gl.linkProgram=function(p){
      sailQA.gl.transformFeedbackVaryings(p,varyings,sailQA.gl.INTERLEAVED_ATTRIBS);
      link.call(sailQA.gl,p);
    };
    try {return sailQA.program(vs,sailQA.PREC+'out vec4 o; void main(){o=vec4(0.);}','shore propagation probe');}
    finally {sailQA.gl.linkProgram=link;}
  }
  const surface=compileProbe(sailQA.VS_OCEAN,['vWorld','vH']);
  const breaker=compileProbe(sailQA.PREC+sailQA.BREAKER_GEOMETRY+`
    layout(location=0)in vec3 aPos; out vec3 point; out float h;
    void main(){point=breakerRoot(aPos.xy,0.,aPos.z);h=point.y;gl_Position=vec4(0.);}`,['point','h']);
  const contact=compileProbe(sailQA.PREC+sailQA.OCEAN_UNI+`
    layout(location=0)in vec3 aPos; out vec3 point; out float h;
    void main(){point=nearWavePoint(aPos.xy,0.);h=point.y;gl_Position=vec4(0.);}`,['point','h']);
  function evaluate(P){
    sailQA.gl.useProgram(P.p); sailQA.Waves.bind(P);
    sailQA.setU(P,'uVP',[.0001,0,0,0, 0,.0001,0,0, 0,0,.0001,0, 0,0,0,1]);
    sailQA.setU(P,'uCenter',[0,0]);
    sailQA.gl.bindVertexArray(vbo.vao);
    sailQA.gl.enable(sailQA.gl.RASTERIZER_DISCARD);
    sailQA.gl.beginTransformFeedback(sailQA.gl.POINTS);
    sailQA.gl.drawArrays(sailQA.gl.POINTS,0,depths.length);
    sailQA.gl.endTransformFeedback();
    sailQA.gl.disable(sailQA.gl.RASTERIZER_DISCARD);
    sailQA.gl.getBufferSubData(sailQA.gl.TRANSFORM_FEEDBACK_BUFFER,0,out);
    return out.slice();
  }
  let maxError=0, maxContactError=0, maxBreakerError=0, heightChange=0, changed=0,offshoreError=0;
  const xy=[];
  sailQA.Waves.setSea(6,3.8,.65,.2);
  for(const t of [19.3,23.7,26.6]){
    sailQA.Waves.update(t);
    const water=evaluate(surface),hit=evaluate(contact),root=evaluate(breaker);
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
      const raw=evaluate(surface),rawHit=evaluate(contact);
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
  sailQA.gl.bindBufferBase(sailQA.gl.TRANSFORM_FEEDBACK_BUFFER,0,null);
  sailQA.gl.deleteBuffer(feedback);sailQA.gl.deleteVertexArray(vbo.vao);sailQA.gl.deleteBuffer(vbo.bufs[0]);
  sailQA.gl.deleteProgram(surface.p);sailQA.gl.deleteProgram(contact.p);sailQA.gl.deleteProgram(breaker.p);
  sailQA.render();sailQA.step(1/30);sailQA.render();
  const p90=a=>a.sort((a,b)=>a-b)[Math.floor(a.length*.9)];
  return {kind,ks,points:coastalCount,maxError,maxContactError,maxBreakerError,heightChange,changed,offshoreError,
    maxLag:maximumLag,maxGain:gain,leeScale,windwardScale,shallowWaveNumberRatioP90:p90(dispersions),
    turningDegreesP90:p90(turns)*180/Math.PI,wetTarget,rebaseError:Math.abs(old-shifted),err:sailQA.gl.getError()};
}

// The transform feedback above checks shader math exactly. Render through the
// actual contact mesh as well, so a coarse LOD or an interpolation seam cannot
// pass on the strength of matching CPU and vertex formulas alone.
function drawnContact({x,z}){
  const size=18,span=7,rgba=new Uint8Array(size*size*4);
  const vs=sailQA.VS_OCEAN, fs=sailQA.PREC+`
    in float vH; out vec4 o;
    void main(){
      float value=floor(clamp((vH+16.)/32.,0.,1.)*65535.+.5);
      o=vec4(floor(value/256.)/255.,mod(value,256.)/255.,0.,1.);
    }`;
  const programWater=sailQA.program(vs,fs,'nearshore hull contact');
  const tex=sailQA.gl.createTexture();sailQA.gl.bindTexture(sailQA.gl.TEXTURE_2D,tex);
  sailQA.gl.texStorage2D(sailQA.gl.TEXTURE_2D,1,sailQA.gl.RGBA8,size,size);
  const fbo=sailQA.makeFBO(tex,'nearshore contact probe');
  const boat=[sailQA.Boat.x,sailQA.Boat.z],profile=sailQA.RT.profile, rows=[];
  const dither=sailQA.gl.isEnabled(sailQA.gl.DITHER);
  try{
    sailQA.Boat.x=x;sailQA.Boat.z=z;
    sailQA.gl.disable(sailQA.gl.DITHER);sailQA.gl.disable(sailQA.gl.CULL_FACE);sailQA.gl.disable(sailQA.gl.BLEND);sailQA.gl.disable(sailQA.gl.DEPTH_TEST);
    sailQA.gl.useProgram(programWater.p);sailQA.gl.viewport(0,0,size,size);
    const vp=[2/span,0,0,0, 0,0,0,0, 0,2/span,0,0, -2*x/span,-2*z/span,0,1];
    sailQA.setU(programWater,'uVP',vp);
    for(const [quality,preset] of Object.entries(sailQA.renderProfiles)){
      sailQA.RT.profile=preset;
      for(const distance of [0,90]){
        const cx=x+distance,cz=z-.35*distance;
        sailQA.setU(programWater,'uCenter',[cx,cz]);
        let sum=0,maximum=0,n=0;
        for(const time of [19.3,23.7,26.6]){
          sailQA.Waves.update(time);sailQA.Waves.bind(programWater);
          sailQA.gl.clearColor(0,0,0,0);sailQA.gl.clear(sailQA.gl.COLOR_BUFFER_BIT);
          sailQA.oceanMesh.draw(cx,cz);sailQA.gl.readPixels(0,0,size,size,sailQA.gl.RGBA,sailQA.gl.UNSIGNED_BYTE,rgba);
          for(let iz=0;iz<size;iz++)for(let ix=0;ix<size;ix++){
            const off=4*(iz*size+ix);
            if(!rgba[off+3])throw new Error('Gap inside nearshore hull contact mesh');
            const wx=x+((ix+.5)/size-.5)*span,wz=z+((iz+.5)/size-.5)*span;
            if(sailQA.Islands.heightAt(wx,wz)>-.5)continue;
            const height=32*(rgba[off]*256+rgba[off+1])/65535-16;
            const error=Math.abs(height-sailQA.Waves.height(wx,wz));
            maximum=Math.max(maximum,error);sum+=error*error;n++;
          }
        }
        rows.push({quality,distance,points:n,rms:Math.sqrt(sum/n),maximum});
      }
    }
  }finally{
    [sailQA.Boat.x,sailQA.Boat.z]=boat;sailQA.RT.profile=profile;
    if(dither)sailQA.gl.enable(sailQA.gl.DITHER);
    sailQA.gl.bindFramebuffer(sailQA.gl.FRAMEBUFFER,null);sailQA.gl.deleteFramebuffer(fbo);sailQA.gl.deleteTexture(tex);sailQA.gl.deleteProgram(programWater.p);
  }
  return {rows,glError:sailQA.gl.getError()};
}

(async()=>{
  const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL || 'chrome',
    args:process.platform==='darwin'?['--use-angle=metal']:[]});
  try{
    const file=path.resolve(process.argv[2] || qaGamePath());
    for(const [scene,kind] of [['06','arch'],['07','needles']])for(const forceSRGB of [false,true]){
      const page=await browser.newPage({viewport:{width:960,height:540},offline:true});
      try{
        const errors=[];page.on('pageerror',e=>errors.push(e.message));
        if(forceSRGB)await page.addInitScript(()=>{
          const get=WebGL2RenderingContext.prototype.getExtension;
          WebGL2RenderingContext.prototype.getExtension=function(name){
            return name==='EXT_color_buffer_float'?null:get.call(this,name);
          };
        });
        await page.goto(pathToFileURL(file).href+'?test&seed=110&scene='+scene);
        await page.waitForFunction(()=>document.documentElement.dataset.boot==='error' || window.sailQA?.rendererReady && sailQA.ShorePropagation.sites.length===2 && sailQA.ShorePropagation.sites.every(site=>site.ready),null,{timeout:60000});
        assert.ok(await page.evaluate(()=>!!window.sailQA?.rendererReady),await page.locator('#err').textContent());
        const r=await page.evaluate(probe,kind);
        console.log(forceSRGB?'兼容色缓冲':'默认色缓冲',r);
        assert.deepEqual(errors,[]);
        assert.equal(r.err,0);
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
        assert.equal(grid.glError,0);
        for(const line of grid.rows)assert.ok(line.points>100 && line.rms<.035,JSON.stringify(line));
      }finally{await page.close();}
    }
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
