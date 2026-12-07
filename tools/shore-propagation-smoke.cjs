'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright-core');

function probe(kind){
  if(!window.GAME)throw Error(document.getElementById('err').textContent);
  GAME.warm(1.1);
  const field=ShorePropagation, kDeep=Waves.k[0];
  const ks=[3,7,16,300].map(depth=>{
    const k=field.waveNumber(kDeep,depth);
    return {k,error:Math.abs(k*Math.tanh(k*depth)-kDeep)};
  });
  const I=Islands.landmarks.find(site=>site.kind===kind);
  const siteX=Globe.dx(I.x-Waves.originX), siteZ=I.z-Waves.originZ;
  const points=[], depths=[], state=[], ahead=[], side=[];
  const [dx,dz]=Waves.dir[0], dispersions=[], turns=[];
  let gain=0, leeScale=Infinity, windwardScale=0, maximumLag=0;
  let wetTarget=null;
  for(let j=-21;j<=21;j++)for(let i=-21;i<=21;i++){
    const x=Math.fround(siteX+i*I.R/18), z=Math.fround(siteZ+j*I.R/18);
    const depth=-Islands.heightAt(x,z);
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
  const vbo=makeVAO([{loc:0,size:3,data:Float32Array.from(points)}]);
  const out=new Float32Array(4*depths.length), feedback=gl.createBuffer();
  gl.bindBuffer(gl.TRANSFORM_FEEDBACK_BUFFER,feedback);
  gl.bufferData(gl.TRANSFORM_FEEDBACK_BUFFER,out.byteLength,gl.STREAM_READ);
  gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER,0,feedback);
  const link=gl.linkProgram;
  function compileProbe(vs,varyings){
    gl.linkProgram=function(p){
      gl.transformFeedbackVaryings(p,varyings,gl.INTERLEAVED_ATTRIBS);
      link.call(gl,p);
    };
    try {return program(vs,PREC+'out vec4 o; void main(){o=vec4(0.);}','shore propagation probe');}
    finally {gl.linkProgram=link;}
  }
  const surface=compileProbe(VS_OCEAN,['vWorld','vH']);
  const breaker=compileProbe(PREC+BREAKER_GEOMETRY+`
    layout(location=0)in vec3 aPos; out vec3 point; out float h;
    void main(){point=breakerRoot(aPos.xy,0.,aPos.z);h=point.y;gl_Position=vec4(0.);}`,['point','h']);
  const contact=compileProbe(PREC+OCEAN_UNI+`
    layout(location=0)in vec3 aPos; out vec3 point; out float h;
    void main(){point=nearWavePoint(aPos.xy,0.);h=point.y;gl_Position=vec4(0.);}`,['point','h']);
  function evaluate(P){
    gl.useProgram(P.p); Waves.bind(P);
    setU(P,'uVP',[.0001,0,0,0, 0,.0001,0,0, 0,0,.0001,0, 0,0,0,1]);
    setU(P,'uCenter',[0,0]);
    gl.bindVertexArray(vbo.vao);
    gl.enable(gl.RASTERIZER_DISCARD);
    gl.beginTransformFeedback(gl.POINTS);
    gl.drawArrays(gl.POINTS,0,depths.length);
    gl.endTransformFeedback();
    gl.disable(gl.RASTERIZER_DISCARD);
    gl.getBufferSubData(gl.TRANSFORM_FEEDBACK_BUFFER,0,out);
    return out.slice();
  }
  let maxError=0, maxContactError=0, maxBreakerError=0, heightChange=0, changed=0,offshoreError=0;
  const xy=[];
  Waves.setSea(6,3.8,.65,.2);
  for(const t of [19.3,23.7,26.6]){
    Waves.update(t);
    const water=evaluate(surface),hit=evaluate(contact),root=evaluate(breaker);
    const offshore=[];
    for(let i=0;i<depths.length;i++){
      const p=4*i, x=water[p], z=water[p+2], h=Waves.height(x,z,xy);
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
        const baseline=Waves.height(water[p],water[p+2]);
        offshoreError=Math.max(offshoreError,Math.abs(offshore[i-coastalCount]-baseline));
        for(let c=0;c<4;c++)offshoreError=Math.max(offshoreError,Math.abs(water[p+c]-raw[p+c]),Math.abs(hit[p+c]-rawHit[p+c]));
      }
    }finally{field.sites.forEach((site,i)=>site.ready=ready[i]);}
  }
  const old=field.correction(wetTarget.x,wetTarget.z);
  Waves.originX+=256; Waves.originZ-=256; Waves.update(26.6);
  const shifted=field.correction(wetTarget.x-256,wetTarget.z+256);
  Waves.originX-=256; Waves.originZ+=256; Waves.update(26.6);
  gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER,0,null);
  gl.deleteBuffer(feedback);gl.deleteVertexArray(vbo.vao);gl.deleteBuffer(vbo.bufs[0]);
  gl.deleteProgram(surface.p);gl.deleteProgram(contact.p);gl.deleteProgram(breaker.p);
  GAME.render();GAME.step(1/30);GAME.render();
  const p90=a=>a.sort((a,b)=>a-b)[Math.floor(a.length*.9)];
  return {kind,ks,points:coastalCount,maxError,maxContactError,maxBreakerError,heightChange,changed,offshoreError,
    maxLag:maximumLag,maxGain:gain,leeScale,windwardScale,shallowWaveNumberRatioP90:p90(dispersions),
    turningDegreesP90:p90(turns)*180/Math.PI,wetTarget,rebaseError:Math.abs(old-shifted),err:gl.getError()};
}

// The transform feedback above checks shader math exactly. Render through the
// actual contact mesh as well, so a coarse LOD or an interpolation seam cannot
// pass on the strength of matching CPU and vertex formulas alone.
function drawnContact({x,z}){
  const size=18,span=7,rgba=new Uint8Array(size*size*4);
  const vs=VS_OCEAN, fs=PREC+`
    in float vH; out vec4 o;
    void main(){
      float value=floor(clamp((vH+16.)/32.,0.,1.)*65535.+.5);
      o=vec4(floor(value/256.)/255.,mod(value,256.)/255.,0.,1.);
    }`;
  const programWater=program(vs,fs,'nearshore hull contact');
  const tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);
  gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA8,size,size);
  const fbo=makeFBO(tex,'nearshore contact probe');
  const boat=[Boat.x,Boat.z],profile=RT.profile, rows=[];
  const dither=gl.isEnabled(gl.DITHER);
  try{
    Boat.x=x;Boat.z=z;
    gl.disable(gl.DITHER);gl.disable(gl.CULL_FACE);gl.disable(gl.BLEND);gl.disable(gl.DEPTH_TEST);
    gl.useProgram(programWater.p);gl.viewport(0,0,size,size);
    const vp=[2/span,0,0,0, 0,0,0,0, 0,2/span,0,0, -2*x/span,-2*z/span,0,1];
    setU(programWater,'uVP',vp);
    for(const [quality,preset] of Object.entries(renderProfiles)){
      RT.profile=preset;
      for(const distance of [0,90]){
        const cx=x+distance,cz=z-.35*distance;
        setU(programWater,'uCenter',[cx,cz]);
        let sum=0,maximum=0,n=0;
        for(const time of [19.3,23.7,26.6]){
          Waves.update(time);Waves.bind(programWater);
          gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);
          oceanMesh.draw(cx,cz);gl.readPixels(0,0,size,size,gl.RGBA,gl.UNSIGNED_BYTE,rgba);
          for(let iz=0;iz<size;iz++)for(let ix=0;ix<size;ix++){
            const off=4*(iz*size+ix);
            if(!rgba[off+3])throw new Error('Gap inside nearshore hull contact mesh');
            const wx=x+((ix+.5)/size-.5)*span,wz=z+((iz+.5)/size-.5)*span;
            if(Islands.heightAt(wx,wz)>-.5)continue;
            const height=32*(rgba[off]*256+rgba[off+1])/65535-16;
            const error=Math.abs(height-Waves.height(wx,wz));
            maximum=Math.max(maximum,error);sum+=error*error;n++;
          }
        }
        rows.push({quality,distance,points:n,rms:Math.sqrt(sum/n),maximum});
      }
    }
  }finally{
    [Boat.x,Boat.z]=boat;RT.profile=profile;
    if(dither)gl.enable(gl.DITHER);
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.deleteFramebuffer(fbo);gl.deleteTexture(tex);gl.deleteProgram(programWater.p);
  }
  return {rows,glError:gl.getError()};
}

(async()=>{
  const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL || 'chrome',
    args:process.platform==='darwin'?['--use-angle=metal']:[]});
  try{
    const file=path.resolve(process.argv[2] || path.join(__dirname,'../lonelysail.html'));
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
        await page.waitForFunction(()=>document.documentElement.dataset.boot==='error' || window.GAME && ShorePropagation.sites.length===2 && ShorePropagation.sites.every(site=>site.ready),null,{timeout:60000});
        assert.ok(await page.evaluate(()=>!!window.GAME),await page.locator('#err').textContent());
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
