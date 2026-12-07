/* ---------- render targets ---------- */
// A periodic 3D lattice supplies the cloud volume without external assets.
const cloudNoise = gl.createTexture();
gl.bindTexture(gl.TEXTURE_3D, cloudNoise);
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
gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA8, 32, 32, 32, 0, gl.RGBA, gl.UNSIGNED_BYTE, buildCloudVoxels());
gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

// Bake a seamless 16 m patch once. RG stores signed short-wave slopes, B the
// borders of drained bubbles, and A dense aerated water with openings in it.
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
// A periodic directional gravity/capillary spectrum for uSeaFilm.rg legacy readers.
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

// The coast uses the same six mipmapped scans in the web and offline builds.
function loadCoastMaterials(){
  const images=Array.from(document.querySelectorAll('#coast-materials img'));
  const surface={texture:gl.createTexture(),ready:false};
  function upload(){
    if(!images.every(im=>im.naturalWidth===512 && im.naturalHeight===512))return;
    const previous=gl.getParameter(gl.TEXTURE_BINDING_2D_ARRAY);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY,surface.texture);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY,10,gl.RGBA8,512,512,images.length);
    images.forEach((im,i)=>gl.texSubImage3D(gl.TEXTURE_2D_ARRAY,0,0,0,i,512,512,1,gl.RGBA,gl.UNSIGNED_BYTE,im));
    gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    const aniso=gl.getExtension('EXT_texture_filter_anisotropic');
    if(aniso)gl.texParameterf(gl.TEXTURE_2D_ARRAY,aniso.TEXTURE_MAX_ANISOTROPY_EXT,
      Math.min(4,gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY,previous);
    surface.ready=true;
  }
  if (QS.has('test') && images.every(im=>im.complete)) upload();
  else Promise.all(images.map(im=>im.decode())).then(upload).catch(error=>console.warn('Coast materials',error));
  return surface;
}
const coastMaterials=loadCoastMaterials();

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
    ShorePropagation.bake(I,layer,bed,n,shoreEncoding.span*I.R);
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
const shoreSurvey=bakeShoreSurvey();
ShorePropagation.upload();

const shadowSize = 512;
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
// Each strip alternates between the layers. Light and premultiplied distances
// always share the same history and weight, including on the sRGB path.
const showerCapture={time:-Infinity,x:0,z:0,y:0,sun:[0,0,0],strip:0,ready:false,
  changed:new Float64Array(SHOWER_STRIPS), layer:new Uint8Array(SHOWER_STRIPS),
  blend:new Float32Array(SHOWER_STRIPS)};
const reflectionW = 512, reflectionH = 128;
const reflectionTex = makeTex(reflectionW, reflectionH, true);
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
const reflectionFBO = makeFBO(reflectionTex,'天空倒影');
const pineShadowSize=192, pineShadowTex=makeTex(pineShadowSize,pineShadowSize,false);
const pineShadowFBO=makeFBO(pineShadowTex,'树影 RGBA8');
let pineShadowSun=[0,0,0];
gl.bindFramebuffer(gl.FRAMEBUFFER, null);

const recoveringGraphics=typeof graphicsRecoveryMode!=='undefined' && graphicsRecoveryMode;
const renderProfiles={
  high:{sectors:320,farSpacing:.034,mirrorScale:.5,mistScale:.26,mistLimit:320,
    multisample:true,bloomLevels:6,bloomShift:1,aerosol:48,drops:132,rain:1},
  medium:{sectors:192,farSpacing:.051,mirrorScale:.38,mistScale:.21,mistLimit:264,
    multisample:true,bloomLevels:5,bloomShift:1,aerosol:32,drops:80,rain:.75},
  low:{sectors:128,farSpacing:.068,mirrorScale:.28,mistScale:.17,mistLimit:208,
    multisample:false,bloomLevels:5,bloomShift:2,aerosol:20,drops:38,rain:.5}
};
const RT = { w:0, h:0, quality:1, pixelLimit:recoveringGraphics ? 1280*720 : Infinity,
  profile:null, skipMSAA:recoveringGraphics, settleUntil:0, bl:[] };
// Sample an occasional sea frame only while cadence is low. Never wait for
// the GPU; limited or disjoint timers fall back to the observed frame cadence.
const seaFrameTimer = {
  ext:gl.getExtension('EXT_disjoint_timer_query_webgl2'), query:null, next:0,
  reset() {
    if (this.query) gl.deleteQuery(this.query);
    this.query=null; this.next=0;
  },
  read(now) {
    if (!this.query || now<this.next) return null;
    this.next=now+100;
    if (!gl.getQueryParameter(this.query,gl.QUERY_RESULT_AVAILABLE)) return null;
    const seconds=gl.getParameter(this.ext.GPU_DISJOINT_EXT) ? 0 : gl.getQueryParameter(this.query,gl.QUERY_RESULT)*1e-9;
    gl.deleteQuery(this.query); this.query=null;
    return seconds>0 && Number.isFinite(seconds) ? seconds : null;
  },
  begin(now) {
    if (!this.ext || this.query || now<this.next) return false;
    this.next=now+500;
    if (gl.getQuery(this.ext.TIME_ELAPSED_EXT,gl.CURRENT_QUERY)) return false;
    this.query=gl.createQuery();
    if (!this.query) return false;
    gl.beginQuery(this.ext.TIME_ELAPSED_EXT,this.query);
    return true;
  }
};
const RenderResolution = {
  width: canvas.clientWidth, height: canvas.clientHeight,
  automatic: true, eco: false, level: 6, seconds: 0, frames: 0, fastSeconds: 0,
  slowFrames:0, cpuFrames:0, stalls:0, gpuSeconds:0, gpuSamples:0, trialCadence:0, unhelpfulCadence:0,
  justRaised:false, rejectedLevel:0, raiseDelay:8,
  profile() {
    if (RT.pixelLimit<Infinity) return renderProfiles.low;
    const scale=this.automatic ? this.level/6 : RT.quality;
    return scale<=.7 ? renderProfiles.low : scale<.95 ? renderProfiles.medium : renderProfiles.high;
  },
  density() {
    const dpr = window.devicePixelRatio || 1;
    if (!this.automatic) return Math.min(dpr, 1.25) * RT.quality;
    // Scale the WebGL buffer, leaving the instrument panel and chart at display resolution.
    const budget = Math.sqrt(1920 * 1080 / Math.max(1, this.width * this.height));
    return Math.min(dpr, 2, budget) * this.level / 6;
  },
  clearWindow() {
    this.seconds=this.frames=this.slowFrames=this.cpuFrames=0;
    this.gpuSeconds=this.gpuSamples=0;
  },
  observe(elapsed,simulation=0,gpu=null) {
    // One stall can be shader startup or a suspended page. A run of stalls
    // during visible sailing needs a cheaper scene even without a GPU timer.
    if(this.automatic && elapsed>.5 && simulation<elapsed*.6 && (gpu===null || gpu>=.015)){
      if(++this.stalls===3){
        this.level=Math.max(4,this.level-1);
        this.stalls=0; this.trialCadence=0;
      }
    }else this.stalls=0;
    if (elapsed <= 0 || elapsed > .5) {
      this.clearWindow();
      this.fastSeconds=0;
      if (elapsed<=0 && this.trialCadence) this.level=Math.min(6,this.level+1);
      this.trialCadence=this.unhelpfulCadence=0;
      this.justRaised=false; this.rejectedLevel=0; this.raiseDelay=8;
      seaFrameTimer.reset();
      return;
    }
    if (!this.automatic) return;
    this.seconds += elapsed;
    this.frames++;
    if (elapsed>.028) this.slowFrames++;
    if (simulation>.016 && simulation>elapsed*.6) this.cpuFrames++;
    if (gpu!==null) { this.gpuSeconds+=gpu; this.gpuSamples++; }
    if (this.seconds < 2) return;
    const priorLevel=this.level, raised=this.justRaised;
    this.justRaised=false;
    const average = this.seconds / this.frames;
    const gpuTime=this.gpuSamples ? this.gpuSeconds/this.gpuSamples : null;
    const slow=average>.028 && this.slowFrames*3>=this.frames;
    const cpuBusy=this.cpuFrames*2>=this.frames;
    // Keep detail on a refresh-capped display, and during CPU/streaming stalls.
    // Where timers are unavailable, keep a lower level only if it helped.
    const gpuHasRoom=gpuTime!==null && gpuTime<.015;
    const roomToRaise=gpuTime!==null && gpuTime*((this.level+1)/this.level)**2<.016;
    const retrying=this.rejectedLevel===this.level+1;
    const fast=retrying && gpuTime!==null ? roomToRaise : (average<.019 || roomToRaise);
    this.fastSeconds=fast ? this.fastSeconds+this.seconds : 0;
    if (this.unhelpfulCadence && Math.abs(average-this.unhelpfulCadence)>.2*this.unhelpfulCadence) this.unhelpfulCadence=0;
    if (this.trialCadence && average>this.trialCadence*.94) {
      this.level++;
      this.unhelpfulCadence=this.trialCadence;
      this.trialCadence=0;
      this.fastSeconds=0;
    } else if (slow && !cpuBusy && !gpuHasRoom && !this.unhelpfulCadence && this.level>4) {
      if (raised) {
        // The larger targets just missed cadence. Recreating them every eight
        // seconds can churn hundreds of megabytes during an otherwise steady voyage.
        this.raiseDelay=this.rejectedLevel===this.level ? Math.min(64,this.raiseDelay*2) : 16;
        this.rejectedLevel=this.level;
      }
      this.trialCadence=average;
      this.level--;
    } else {
      this.trialCadence=0;
      if (raised && !slow && this.rejectedLevel===this.level) {
        this.rejectedLevel=0; this.raiseDelay=8;
      }
      const delay=retrying && gpuTime===null ? this.raiseDelay : 8;
      if (this.level<6 && this.fastSeconds>=delay) {
        this.level++; this.justRaised=true;
        this.fastSeconds=0;
      }
    }
    if (priorLevel!==this.level) seaFrameTimer.reset();
    this.clearWindow();
  }
};
new ResizeObserver(([entry]) => {
  if (entry.contentRect.width!==RenderResolution.width || entry.contentRect.height!==RenderResolution.height) {
    RenderResolution.observe(0);
    // The compositor can stretch the last allocation while the window is being dragged.
    if (RT.w) RT.settleUntil=performance.now()+120;
  }
  RenderResolution.width = entry.contentRect.width;
  RenderResolution.height = entry.contentRect.height;
}).observe(canvas);

function releaseMultisampleTarget() {
  if (RT.ms) gl.deleteFramebuffer(RT.ms);
  if (RT.msC) gl.deleteRenderbuffer(RT.msC);
  if (RT.msD) gl.deleteRenderbuffer(RT.msD);
  RT.ms=RT.msC=RT.msD=null;
}
function releaseSceneTargets() {
  releaseMultisampleTarget();
  for (const key of ['sceneFBO','mistComposite','mistFBO','mirrorFBO']) {
    if (RT[key]) gl.deleteFramebuffer(RT[key]);
    RT[key]=null;
  }
  for (const key of ['sceneTex','sceneDepth','mistTex','mirrorTex']) {
    if (RT[key]) gl.deleteTexture(RT[key]);
    RT[key]=null;
  }
  if (RT.mirrorDepth) gl.deleteRenderbuffer(RT.mirrorDepth);
  RT.mirrorDepth=null;
  for (const b of RT.bl) { gl.deleteFramebuffer(b.f); gl.deleteTexture(b.t); }
  RT.bl=[];
  RT.w=RT.h=0;
}
class SceneTargetUnavailable extends Error {}
function requireSceneTarget(attachments,label) {
  const status=gl.checkFramebufferStatus(gl.FRAMEBUFFER);
  if (attachments && status===gl.FRAMEBUFFER_COMPLETE) return;
  // An incomplete allocation may also have set OUT_OF_MEMORY. Read it here,
  // before trying a smaller backing store, so its cause is kept in diagnostics.
  throw new SceneTargetUnavailable(label+' · framebuffer 0x'+status.toString(16)+' · GL 0x'+gl.getError().toString(16));
}
function allocateSceneTargets(w,h,profile) {
  // Shrink first when rotating the display. A wide width paired briefly with
  // the previous portrait height would otherwise create an oversized canvas.
  if (h<canvas.height) canvas.height=h;
  if (w!==canvas.width) canvas.width=w;
  if (h!==canvas.height) canvas.height=h;
  if (gl.drawingBufferWidth!==w || gl.drawingBufferHeight!==h)
    throw new SceneTargetUnavailable('画布 '+w+'×'+h+' 无法分配');
  const mirrorScale = Math.min(profile.mirrorScale, 768 / Math.max(w, h));
  RT.mirrorW = Math.max(2, Math.round(w * mirrorScale)); RT.mirrorH = Math.max(2, Math.round(h * mirrorScale));
  RT.mirrorTex = makeTex(RT.mirrorW, RT.mirrorH, true);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  RT.mirrorFBO = makeFBO(RT.mirrorTex);
  RT.mirrorDepth = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, RT.mirrorDepth);
  gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, RT.mirrorW, RT.mirrorH);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, RT.mirrorDepth);
  requireSceneTarget(RT.mirrorFBO && RT.mirrorTex && RT.mirrorDepth,'水面倒影');
  RT.sceneTex = makeTex(w, h, true); RT.sceneFBO = makeFBO(RT.sceneTex);
  RT.sceneDepth = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, RT.sceneDepth);
  gl.texStorage2D(gl.TEXTURE_2D,1,gl.DEPTH_COMPONENT24,w,h);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,RT.sceneDepth,0);
  requireSceneTarget(RT.sceneFBO && RT.sceneTex && RT.sceneDepth,'场景合成');
  const mistScale = Math.min(profile.mistScale, profile.mistLimit / Math.max(w,h));
  RT.mistW = Math.max(2,Math.round(w*mistScale)); RT.mistH = Math.max(2,Math.round(h*mistScale));
  RT.mistTex = makeTex(RT.mistW,RT.mistH,true); RT.mistFBO = makeFBO(RT.mistTex);
  requireSceneTarget(RT.mistFBO && RT.mistTex,'海雾');
  // The depth-aware composite reads the resolved depth while writing scene colour.
  RT.mistComposite = makeFBO(RT.sceneTex);
  requireSceneTarget(RT.mistComposite,'海雾合成');
  for (let i=0;i<profile.bloomLevels;i++) {
    const bw=Math.max(2,w>>(i+profile.bloomShift)), bh=Math.max(2,h>>(i+profile.bloomShift));
    const t=makeTex(bw,bh,true), f=makeFBO(t);
    RT.bl.push({t,f,w:bw,h:bh});
    requireSceneTarget(t && f,'辉光 '+i);
  }
  // Give single-sample scene, depth and postprocessing storage priority.
  // Some drivers advertise a multisample count that the colour/depth pair cannot use.
  const samples=RT.supportedSamples;
  if (samples && !RT.skipMSAA && profile.multisample) {
    const allocate = (format) => {
      const buffer = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, buffer);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, format, w, h);
      return buffer;
    };
    RT.msC = allocate(COLOR_FORMAT);
    RT.msD = allocate(gl.DEPTH_COMPONENT24);
    RT.ms = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, RT.ms);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, RT.msC);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, RT.msD);
    if (!RT.ms || !RT.msC || !RT.msD || !checkFBO(`场景 ${COLOR_FORMAT_NAME}/DEPTH_COMPONENT24 · ${w}×${h} · samples=${samples}`, true)) {
      if (!gl.isContextLost()) console.warn('多采样已停用，GL 0x'+gl.getError().toString(16));
      releaseMultisampleTarget();
      RT.skipMSAA=true;
    }
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  RT.w=w; RT.h=h; RT.profile=profile;
}
function resize() {
  if (RT.w && performance.now()<RT.settleUntil) return false;
  if (RT.supportedSamples===undefined) {
    const depth=gl.getInternalformatParameter(gl.RENDERBUFFER,gl.DEPTH_COMPONENT24,gl.SAMPLES);
    const color=gl.getInternalformatParameter(gl.RENDERBUFFER,COLOR_FORMAT,gl.SAMPLES);
    RT.supportedSamples=Math.max(0,...(color || []).filter(n=>n<=4 && depth?.includes(n)));
  }
  if (!RT.maxExtent) {
    const viewport=gl.getParameter(gl.MAX_VIEWPORT_DIMS);
    const limit=Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE),gl.getParameter(gl.MAX_RENDERBUFFER_SIZE));
    RT.maxExtent=[Math.min(limit,viewport[0]),Math.min(limit,viewport[1])];
  }
  const width=Math.max(1,RenderResolution.width), height=Math.max(1,RenderResolution.height);
  const requested=Math.min(RenderResolution.density(),RT.maxExtent[0]/width,RT.maxExtent[1]/height);
  for (let attempt=0;attempt<3;attempt++) {
    const scale=Math.min(requested,Math.sqrt(RT.pixelLimit/(width*height)));
    const w=Math.max(16,Math.floor(width*scale)), h=Math.max(16,Math.floor(height*scale));
    const profile=RenderResolution.profile();
    if (w===RT.w && h===RT.h && profile===RT.profile) return false;
    releaseSceneTargets();
    try {
      allocateSceneTargets(w,h,profile);
      return true;
    } catch (error) {
      releaseSceneTargets();
      if (!(error instanceof SceneTargetUnavailable) || gl.isContextLost()) throw error;
      if (attempt===2 || w*h<=320*180) {
        haltVoyage('无法分配航行画面。可缩小窗口后重新加载。',error.message);
        throw error;
      }
      RT.skipMSAA=true;
      RT.pixelLimit=Math.min(1280*720,w*h/2);
      console.warn('降低场景分辨率以重试显存分配',error.message);
    }
  }
}
