'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright-core');

function probe(){
  if(!window.GAME)throw Error(document.getElementById('err').textContent);
  const field=ShorePropagation, kDeep=Waves.k[0];
  const ks=[3,7,16,300].map(depth=>{
    const k=field.waveNumber(kDeep,depth);
    return {k,error:Math.abs(k*Math.tanh(k*depth)-kDeep)};
  });
  const I=Islands.landmarks.find(site=>site.kind==='arch');
  const siteX=Globe.dx(I.x-Waves.originX), siteZ=I.z-Waves.originZ;
  const points=[], depths=[];
  for(let j=-14;j<=14;j++)for(let i=-14;i<=14;i++){
    const x=Math.fround(siteX+4*i), z=Math.fround(siteZ+4*j);
    const depth=-Islands.heightAt(x,z);
    if(depth<.7 || depth>24)continue;
    points.push(x,z,.4); depths.push(depth);
  }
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
  const contact=compileProbe(PREC+OCEAN_UNI+`
    layout(location=0)in vec3 aPos; out vec3 point; out float h;
    void main(){point=nearWavePoint(aPos.xy,0.);h=point.y;gl_Position=vec4(0.);}`,['point','h']);
  function evaluate(P){
    gl.useProgram(P.p); Waves.bind(P);
    setU(P,'uVP',[.001,0,0,0, 0,.001,0,0, 0,0,.001,0, 0,0,0,1]);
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
  let maxError=0, maxContactError=0, heightChange=0, changed=0, maxCapRise=0;
  let maxLag=0, maxGain=0;
  const xy=[];
  Waves.setSea(6,3.8,.65,.2);
  for(const t of [19.3,23.7,26.6]){
    Waves.update(t);
    const water=evaluate(surface), hit=evaluate(contact);
    for(let i=0;i<depths.length;i++){
      const p=4*i, x=water[p], z=water[p+2];
      const h=Waves.height(x,z,xy);
      maxError=Math.max(maxError,Math.abs(water[p+3]-h));
      maxContactError=Math.max(maxContactError,Math.abs(hit[p+1]-h));
      const correction=Math.abs(field.correction(xy[0],xy[1]));
      heightChange=Math.max(heightChange,correction);
      if(correction>.05)changed++;
    }
  }
  for(let layer=0;layer<SHORE_RAY_LAYERS;layer++){
    for(let row=0;row<SHORE_RAY_SIZE;row++){
      for(let col=1;col<SHORE_RAY_SIZE;col++){
        const p=4*((layer*SHORE_RAY_SIZE+row)*SHORE_RAY_SIZE+col);
        maxCapRise=Math.max(maxCapRise,field.data[p+2]-field.data[p-2]);
        maxLag=Math.max(maxLag,field.data[p]);
        maxGain=Math.max(maxGain,field.data[p+1]);
      }
    }
  }
  const old=field.correction(siteX-24,siteZ-24);
  Waves.originX+=256; Waves.originZ-=256; Waves.update(26.6);
  const shifted=field.correction(siteX-24-256,siteZ-24+256);
  Waves.originX-=256; Waves.originZ+=256; Waves.update(26.6);
  gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER,0,null);
  gl.deleteBuffer(feedback);gl.deleteVertexArray(vbo.vao);gl.deleteBuffer(vbo.bufs[0]);
  gl.deleteProgram(surface.p);gl.deleteProgram(contact.p);
  GAME.render();GAME.step(1/30);GAME.render();
  return {ks,points:depths.length,maxError,maxContactError,heightChange,changed,
    maxCapRise,maxLag,maxGain,rebaseError:Math.abs(old-shifted),err:gl.getError()};
}

(async()=>{
  const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL || 'chrome',
    args:process.platform==='darwin'?['--use-angle=metal']:[]});
  try{
    const file=path.resolve(process.argv[2] || path.join(__dirname,'../lone_sail_v2.html'));
    for(const forceSRGB of [false,true]){
      const page=await browser.newPage({viewport:{width:960,height:540},offline:true});
      try{
        const errors=[];page.on('pageerror',e=>errors.push(e.message));
        if(forceSRGB)await page.addInitScript(()=>{
          const get=WebGL2RenderingContext.prototype.getExtension;
          WebGL2RenderingContext.prototype.getExtension=function(name){
            return name==='EXT_color_buffer_float'?null:get.call(this,name);
          };
        });
        await page.goto(pathToFileURL(file).href+'?test&scene=06&shore-waves');
        const r=await page.evaluate(probe);
        console.log(forceSRGB?'兼容色缓冲':'默认色缓冲',r);
        assert.deepEqual(errors,[]);
        assert.equal(r.err,0);
        assert.ok(r.points>80 && r.changed>40);
        assert.ok(r.ks.every((w,i)=>w.error<1e-6 && (!i || w.k<r.ks[i-1].k)));
        assert.ok(r.maxError<.009 && r.maxContactError<.009,'rendered water and contact match CPU height');
        assert.ok(r.heightChange>.25 && r.maxLag>.8 && r.maxGain>1.05,'depth changes the actual height, phase and gain');
        assert.equal(r.maxCapRise,0,'energy cap does not recover across a shallow bank');
        assert.ok(r.rebaseError<1e-5);
      }finally{await page.close();}
    }
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
