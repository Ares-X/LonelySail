import { imageReady } from '../startup/cover-state.js';
import { COLOR_FORMAT, COLOR_FORMAT_NAME, HAS_FLOAT, gl } from './context.js';
import { clamp, lerp, mulberry32, smooth } from '../core/math.js';
import { checkFBO, makeFBO, makeTex, program } from './webgl.js';
import { PREC, SHOWER_HEIGHT, SHOWER_STRIPS, SHOWER_WIDTH, VS_FS } from '../shaders/sky.js';
import { shoreEncoding } from '../shaders/ocean.js';
import { Islands, islHeightJ } from '../world/coastlines.js';
import { ShorePropagation } from '../world/shore-propagation.js';
import { drawFS } from './passes/composite.js';

/* ---------- native WebGL textures retained across target resizes ---------- */
// A periodic 3D lattice supplies the cloud volume without external assets.
function buildCloudVoxels() {
  const random = mulberry32(926), count = 32**3;
  // Keep the original fair-weather values in red; other channels bake the
  // turbulent thunderhead base once instead of resampling many noise octaves.
  const lattice=Uint8Array.from({length:count},()=>Math.floor(random()*256));
  const cells=Array.from({length:64},()=>[random(),random(),random()]);
  const rgba=new Uint8Array(count*4);
  const index=(x,y,z)=>(x&31)+((y&31)<<5)+((z&31)<<10);
  const field=(x,y,z,span,offset)=>{
    const ax=Math.floor(x/span), ay=Math.floor(y/span), az=Math.floor(z/span);
    const sx=smooth(0,1,x/span-ax), sy=smooth(0,1,y/span-ay), sz=smooth(0,1,z/span-az);
    const row=(dy,dz)=>lerp(lattice[index(ax+offset,ay+dy,az+dz)],lattice[index(ax+offset+1,ay+dy,az+dz)],sx);
    return lerp(lerp(row(0,0),row(1,0),sy),lerp(row(0,1),row(1,1),sy),sz);
  };
  for(let z=0;z<32;z++) for(let y=0;y<32;y++) for(let x=0;x<32;x++){
    const k=index(x,y,z), cx=x>>3, cy=y>>3, cz=z>>3;
    const fx=(x+.5)/8-cx, fy=(y+.5)/8-cy, fz=(z+.5)/8-cz;
    let distance=4;
    for(let dz=-1;dz<=1;dz++) for(let dy=-1;dy<=1;dy++) for(let dx=-1;dx<=1;dx++){
      const seed=cells[((cx+dx)&3)+4*((cy+dy)&3)+16*((cz+dz)&3)];
      const rx=dx+seed[0]-fx, ry=dy+seed[1]-fy, rz=dz+seed[2]-fz;
      distance=Math.min(distance,rx*rx+ry*ry+rz*rz);
    }
    rgba[k*4]=lattice[k];
    rgba[k*4+1]=.76*field(x+.5,y+.5,z+.5,8,2)+.24*field(x+.5,y+.5,z+.5,4,11);
    rgba[k*4+2]=255*clamp(1-Math.sqrt(distance)/1.18,0,1);
    rgba[k*4+3]=field(x+.5,y+.5,z+.5,8,21);
  }
  return rgba;
}
// A 16 m surface patch stores short-wave slopes and foam coverage.
const seaFilmProgram = program(VS_FS, PREC + `
in vec2 vUv; out vec4 o;
vec2 seed(vec2 p){
  vec3 h=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
  h+=dot(h,h.yzx+33.33); return fract((h.xx+h.yz)*h.zy);
}
float noiseAt(vec2 uv,float cells){
  vec2 p=uv*cells,i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(seed(mod(i,cells)).x,seed(mod(i+vec2(1,0),cells)).x,f.x),
             mix(seed(mod(i+vec2(0,1),cells)).x,seed(mod(i+1.,cells)).x,f.x),f.y);
}
// A periodic directional gravity/capillary spectrum for the signed slopes in uSeaFilm.rg.
vec2 surfaceSlopes(vec2 uv){
  vec2 slope=vec2(0.);
  for(int i=0;i<48;i++){
    float band=float(i);
    vec2 variation=seed(vec2(band+17.,band*.31+28.9));
    float radius=exp2(mix(1.5,6.2,fract(band*.618034+.329)));
    float angle=6.2831853*fract(band*.754878+.173)+.45*sin(6.2831853*(fract(band*.754878+.173)-.5))+(variation.x-.5)*.28;
    vec2 wave=floor(radius*vec2(cos(angle),sin(angle))+.5);
    float km=length(wave);
    if(km<1.5){ wave=vec2(2.,1.); km=length(wave); }
    vec2 direction=wave/km;
    float spread=.40+.60*pow(abs(direction.x),1.25);
    float amplitude=pow(km*.25,-.22)*(.66+.68*variation.y)*spread;
    float phase=6.2831853*(dot(wave,uv)+variation.x);
    float cs=cos(phase), sn=sin(phase);
    slope+=direction*amplitude*(cs+.20*(cs*cs-sn*sn));
  }
  return slope*.092;
}
vec2 foamCells(vec2 uv,float n){
  vec2 p=uv*n, i=floor(p),f=fract(p); float d1=5.,d2=5.;
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){
    vec2 k=vec2(x,y),r=k+.06+.88*seed(mod(i+k,n))-f;
    float d=dot(r,r);
    d2=min(d2,max(d,d1)); d1=min(d1,d);
  }
  return vec2(sqrt(d1),sqrt(d2)-sqrt(d1));
}
void main(){
  vec2 uv=vUv;
  vec2 broad=vec2(noiseAt(uv,5.),noiseAt(uv+.41,7.))-.5;
  float strands=noiseAt(uv+.027*broad,23.);
  vec2 filmUV=uv+.061*broad+.017*vec2(strands,noiseAt(uv.yx+.27,27.))+.006*vec2(noiseAt(uv,54.),noiseAt(uv+.37,62.));
  vec2 large=foamCells(filmUV,13.), small=foamCells(filmUV+vec2(.13,-.23),41.);
  vec2 beads=foamCells(uv+.006*broad,89.);
  float web=1.-smoothstep(.012,.108,large.y);
  float beadsRim=1.-smoothstep(.035,.17,abs(beads.x-.28));
  float fineWeb=1.-smoothstep(.015,.133,small.y);
  float membranes=clamp(web*(.49+.48*strands)+fineWeb*(.18+.54*strands)+.27*beadsRim,0.,1.);
  float islands=.43*noiseAt(filmUV,5.)+.27*noiseAt(filmUV,13.)+.17*strands+
                .13*noiseAt(filmUV,49.);
  float aeration=clamp(smoothstep(.37,.63,islands)+.38*fineWeb-.32*smoothstep(.21,.61,small.y),0.,1.);
  vec2 slope=surfaceSlopes(uv);
  o=vec4(clamp(.5+slope,0.,1.),membranes,aeration);
}`, 'sea surface film');
// Bake a high-precision two-band seamless Fourier ocean slope spectrum once at startup.
// RG holds 72 directional medium gravity-capillary modes (0.44m-8m) with Stokes crest advection;
// BA holds 72 independent fine capillary micro-facet modes (0.075m-0.61m) advected onto crests.
const waveDetailProgram = program(VS_FS, PREC + `
in vec2 vUv; out vec4 o;
vec2 seed(vec2 p){
  vec3 h=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
  h+=dot(h,h.yzx+33.33); return fract((h.xx+h.yz)*h.zy);
}
void main(){
  vec2 uv=vUv;
  vec2 disp=vec2(0.), sMed=vec2(0.), sCap=vec2(0.);
  for(int i=0;i<24;i++){
    float fi=float(i);
    float u1=fract(fi*.61803398875+.071);
    float u2=fract(fi*.75487766625+.193);
    vec2 rnd=seed(vec2(fi+11.3,fi*.47+3.7));
    float r=exp(mix(log(2.0),log(10.0),u1));
    float ang=(u2-.5)*6.2831853+.56*sin((u2-.5)*6.2831853)+(rnd.x-.5)*.22;
    vec2 kv=floor(r*vec2(cos(ang),sin(ang))+.5);
    float km=length(kv);
    if(km<1.8){ kv=vec2(2.,1.); km=length(kv); }
    vec2 dir=kv/km;
    float spread=.28+.72*pow(abs(dir.x),1.45);
    float amp=pow(km/4.,-.26)*(.65+.70*rnd.y)*spread;
    float ph=6.2831853*(dot(kv,uv)+rnd.x);
    float cs=cos(ph), sn=sin(ph);
    sMed+=dir*(amp*(cs+.28*(cs*cs-sn*sn)));
    disp+=dir*((amp/km)*sn);
  }
  vec2 advMed=uv-disp*.020;
  for(int i=0;i<48;i++){
    float fi=float(i);
    float u1=fract(fi*.61803398875+.317);
    float u2=fract(fi*.75487766625+.611);
    vec2 rnd=seed(vec2(fi+91.7,fi*.61+27.1));
    float r=exp(mix(log(8.5),log(36.0),u1));
    float ang=(u2-.5)*6.2831853+.54*sin((u2-.5)*6.2831853)+(rnd.x-.5)*.26;
    vec2 kv=floor(r*vec2(cos(ang),sin(ang))+.5);
    float km=length(kv);
    if(km<4.){ kv=vec2(5.,3.); km=length(kv); }
    vec2 dir=kv/km;
    float spread=.32+.68*pow(abs(dir.x),1.35);
    float amp=pow(km/8.,-.27)*(.62+.76*rnd.y)*spread;
    float ph=6.2831853*(dot(kv,advMed)+rnd.x);
    sMed+=dir*(amp*cos(ph));
  }
  vec2 advCap=uv-disp*.015;
  for(int i=0;i<72;i++){
    float fi=float(i);
    float u1=fract(fi*.61803398875+.529);
    float u2=fract(fi*.75487766625+.837);
    vec2 rnd=seed(vec2(fi+317.3,fi*.73+89.5));
    float r=exp(mix(log(26.0),log(210.0),u1));
    float ang=(u2-.5)*6.2831853+.46*sin((u2-.5)*6.2831853)+(rnd.x-.5)*.30;
    vec2 kv=floor(r*vec2(cos(ang),sin(ang))+.5);
    float km=length(kv);
    if(km<20.){ kv=vec2(23.,11.); km=length(kv); }
    vec2 dir=kv/km;
    float spread=.38+.62*pow(abs(dir.x),1.20);
    float amp=pow(km/40.,-.22)*(.60+.80*rnd.y)*spread;
    float ph=6.2831853*(dot(kv,advCap)+rnd.x);
    sCap+=dir*(amp*cos(ph));
  }
  sMed*=.078;
  sCap*=.068;
  o=${HAS_FLOAT ? 'vec4(sMed,sCap)' : 'clamp(vec4(.5)+vec4(sMed,sCap)*.5,0.,1.)'};
}`, 'ocean spectral detail');
function bakeSurfaceTexture(material,format,label) {
  const size=1024, tex=gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D,tex);
  gl.texStorage2D(gl.TEXTURE_2D,11,format,size,size);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  const filter=gl.getExtension('EXT_texture_filter_anisotropic');
  if(filter) gl.texParameterf(gl.TEXTURE_2D,filter.TEXTURE_MAX_ANISOTROPY_EXT,
                              Math.min(4,gl.getParameter(filter.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
  const fbo=makeFBO(tex,label); gl.bindTexture(gl.TEXTURE_2D,null);
  gl.viewport(0,0,size,size); gl.useProgram(material.p); drawFS();
  gl.bindFramebuffer(gl.FRAMEBUFFER,null); gl.bindTexture(gl.TEXTURE_2D,tex);
  gl.generateMipmap(gl.TEXTURE_2D); gl.deleteFramebuffer(fbo);
  gl.useProgram(null); gl.deleteProgram(material.p);
  return tex;
}
let seaFilm, waveDetail;
function bakeOceanTextures(){
  seaFilm=bakeSurfaceTexture(seaFilmProgram,gl.RGBA8,'浪面纹理 RGBA8');
  waveDetail=bakeSurfaceTexture(waveDetailProgram,HAS_FLOAT?gl.RGBA16F:gl.RGBA8,'海浪频谱');
}

// The coast uses the same six mipmapped scans in the web and offline builds.
function loadCoastMaterials(){
  const traceEnabled=new URLSearchParams(location.search).get('boottrace')==='1';
  function trace(stage) {
    if (!traceEnabled) return;
    try { performance.mark('ls.boot.coast.'+stage); }
    catch { /* Diagnostics must not interfere with startup. */ }
  }
  trace('prepare.start');
  const images=Array.from(document.querySelectorAll('#coast-materials img'));
  const surface={texture:gl.createTexture(),ready:false};
  function upload(){
    trace('upload.start');
    if (images.length!==6 || !images.every(im=>im.naturalWidth===512 && im.naturalHeight===512))
      throw Error('海岸材质的尺寸或图层数不正确');
    const previous=gl.getParameter(gl.TEXTURE_BINDING_2D_ARRAY);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY,surface.texture);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY,10,gl.RGBA8,512,512,images.length);
    images.forEach((im,i)=>{
      if (traceEnabled) trace('layer.'+i+'.upload.start');
      gl.texSubImage3D(gl.TEXTURE_2D_ARRAY,0,0,0,i,512,512,1,gl.RGBA,gl.UNSIGNED_BYTE,im);
      if (traceEnabled) trace('layer.'+i+'.upload.end');
    });
    trace('sampler.filters.start');
    gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    trace('sampler.filters.end');
    trace('sampler.extension.start');
    const aniso=gl.getExtension('EXT_texture_filter_anisotropic');
    trace('sampler.extension.end');
    if(aniso){
      trace('sampler.limit.start');
      const max=gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT);
      trace('sampler.limit.end');
      trace('sampler.apply.start');
      gl.texParameterf(gl.TEXTURE_2D_ARRAY,aniso.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(4,max));
      trace('sampler.apply.end');
    }
    trace('mipmaps.start');
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    trace('mipmaps.end');
    gl.bindTexture(gl.TEXTURE_2D_ARRAY,previous);
    surface.ready=true;
    trace('upload.end');
    trace('prepare.ready');
  }
  if (images.every(im=>im.complete && im.naturalWidth)) {
    trace('images.already-complete');
    upload(); surface.prepared=Promise.resolve();
  } else {
    surface.prepared=Promise.all(images.map((im,i)=>{
      const existing=imageReady(im);
      if (traceEnabled) trace('layer.'+i+(existing?'.wait.loader':'.wait.decode'));
      const ready=existing || im.decode();
      if (traceEnabled) ready.then(()=>trace('layer.'+i+'.image-ready'),()=>trace('layer.'+i+'.image-failed'));
      return ready;
    })).then(upload);
    surface.prepared.catch(()=>{});
  }
  return surface;
}
// Bake the same bed used by the rock meshes and keel soundings. A two-pass
// distance transform finds both banks of a tidal cut or a detached rock.
function bakeShoreSurvey(){
  const islands=Islands.landmarks.filter(I=>I.kind==='arch' || I.kind==='needles');
  const n=256, pixels=new Uint8Array(islands.length*n*n*4);
  islands.forEach((I,layer)=>{
    I.shoreLayer=layer+1;
    const cell=shoreEncoding.span*I.R/n, bed=new Float32Array(n*n), dist=new Float32Array(n*n);
    for(let y=0;y<n;y++)for(let x=0;x<n;x++)
      bed[y*n+x]=islHeightJ(I,(x+.5-n*.5)*cell,(y+.5-n*.5)*cell);
    ShorePropagation.queue(I,layer,bed,n,shoreEncoding.span*I.R);
    dist.fill(shoreEncoding.distanceRange);
    for(let k=0;k<bed.length;k++){
      const h=bed[k];
      for(const j of [k+1,k+n]){
        if(j>=bed.length || j===k+1 && j%n===0 || (h>=0)===(bed[j]>=0)) continue;
        const portion=Math.abs(h/(h-bed[j]));
        dist[k]=Math.min(dist[k],cell*portion);
        dist[j]=Math.min(dist[j],cell*(1-portion));
      }
    }
    for(const step of [1,-1]){
      const first=step>0?1:n-2, stop=step>0?n-1:0;
      for(let y=first;y!==stop;y+=step)for(let x=first;x!==stop;x+=step){
        const k=y*n+x, prev=k-step*n;
        dist[k]=Math.min(dist[k],dist[k-step]+cell,dist[prev]+cell,
          Math.min(dist[prev-step],dist[prev+step])+cell*Math.SQRT2);
      }
    }
    for(let k=0;k<dist.length;k++)if(bed[k]>0)dist[k]=-dist[k];
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
      const k=y*n+x, p=4*(layer*n*n+k);
      const gx=dist[k+(x<n-1?1:0)]-dist[k-(x>0?1:0)];
      const gz=dist[k+(y<n-1?n:0)]-dist[k-(y>0?n:0)], m=Math.hypot(gx,gz)||1;
      pixels[p]=Math.round(255*clamp((bed[k]-shoreEncoding.bedFloor)/shoreEncoding.bedRange,0,1));
      pixels[p+1]=Math.round(255*clamp(.5+dist[k]/shoreEncoding.distanceRange,0,1));
      pixels[p+2]=Math.round(127.5*(1+gx/m));
      pixels[p+3]=Math.round(127.5*(1+gz/m));
    }
  });
  const tex=gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D_ARRAY,tex);
  gl.texImage3D(gl.TEXTURE_2D_ARRAY,0,gl.RGBA8,n,n,islands.length,0,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.bindTexture(gl.TEXTURE_2D_ARRAY,null);
  return tex;
}
// Each strip alternates between the layers. Light and premultiplied distances
// always share the same history and weight, including on the sRGB path.
const showerCapture={time:-Infinity,presentedAt:-Infinity,x:0,z:0,y:0,sun:[0,0,0],strip:0,ready:false,
  changed:new Float64Array(SHOWER_STRIPS), layer:new Uint8Array(SHOWER_STRIPS),
  blend:new Float32Array(SHOWER_STRIPS)};
const reflectionW = 512, reflectionH = 128;


const shadowSize=512, pineShadowSize=192;
let cloudNoise,coastMaterials,shoreSurvey,shadowTex,shadowFBO,showerLight,showerDepth,showerFBO,
  reflectionTex,reflectionFBO,pineShadowTex,pineShadowFBO;
function initializeStaticTargets(){
  ({cloudNoise,coastMaterials,shoreSurvey,shadowTex,shadowFBO,showerLight,showerDepth,showerFBO,
  reflectionTex,reflectionFBO,pineShadowTex,pineShadowFBO}=createStaticTargets());
}

function createStaticTargets(){
  const cloudNoise=gl.createTexture();
  gl.bindTexture(gl.TEXTURE_3D,cloudNoise);
  gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA8, 32, 32, 32, 0, gl.RGBA, gl.UNSIGNED_BYTE, buildCloudVoxels());
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

  const coastMaterials=loadCoastMaterials();
  const shoreSurvey=bakeShoreSurvey();

  const shadowTex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, shadowTex);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, shadowSize, shadowSize);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
  const shadowFBO = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, shadowFBO);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shadowTex, 0);
  gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
  checkFBO('日影 DEPTH_COMPONENT24');
  // A sailor can turn through 360 degrees between atmospheric updates. The two
  // panoramic maps stay in world bearings. The sky, distant land and water
  // sample the same light across the longitude seam.
  const showerTarget=()=>{
    const texture=gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D_ARRAY,texture);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY,1,COLOR_FORMAT,SHOWER_WIDTH,SHOWER_HEIGHT,2);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_WRAP_S,gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    return texture;
  };
  const showerLight=showerTarget(), showerDepth=showerTarget();
  const showerFBO=[0,1].map(layer=>{
    const fbo=gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);
    gl.framebufferTextureLayer(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,showerLight,0,layer);
    gl.framebufferTextureLayer(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT1,showerDepth,0,layer);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0,gl.COLOR_ATTACHMENT1]);
    checkFBO('雨幕双颜色附件 ' + COLOR_FORMAT_NAME + '/' + layer);
    return fbo;
  });
  const reflectionTex = makeTex(reflectionW, reflectionH, true);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
  const reflectionFBO = makeFBO(reflectionTex,'天空倒影');
  const pineShadowTex=makeTex(pineShadowSize,pineShadowSize,false);
  const pineShadowFBO=makeFBO(pineShadowTex,'树影 RGBA8');
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  return {cloudNoise,coastMaterials,shoreSurvey,shadowTex,shadowFBO,showerLight,showerDepth,showerFBO,
    reflectionTex,reflectionFBO,pineShadowTex,pineShadowFBO};
}

export {
  bakeOceanTextures, cloudNoise, coastMaterials, initializeStaticTargets, pineShadowFBO, pineShadowSize,
  pineShadowTex, reflectionFBO, reflectionH, reflectionTex, reflectionW, seaFilm, shadowFBO, shadowSize,
  shadowTex, shoreSurvey, showerCapture, showerDepth, showerFBO, showerLight, waveDetail
};
