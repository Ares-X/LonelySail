import sceneLabels from '../core/scene-identifiers.js';
import { graphicsRecoveryMode, imageFile, imageReady } from '../startup/cover-state.js';
import { COLOR_FORMAT, DEPTH_FORMAT } from './context.js';
import { clamp, lerp, mulberry32, smooth } from '../core/math.js';
import {
  State, beginCommands, beginPass, drawFS, endPass, fullscreen, generateMips, linear, makeTarget, makeTexture, program, repeat, submitCommands, targetFormat, textureView, trilinear, uploadImage, writeTexture
} from './gpu.js';
import { WGSL } from '../shaders/wgsl/index.js';
import { SHOWER_HEIGHT, SHOWER_STRIPS, SHOWER_WIDTH } from '../shaders/sky.js';
import { shoreEncoding } from '../shaders/ocean.js';
import { Islands, islHeightJ } from '../world/coastlines.js';
import { ShorePropagation } from '../world/shore-propagation.js';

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
    // The last cell blends back into the first, or every cloud layer shows a crease where the volume repeats.
    const wrap=32/span, ax=Math.floor(x/span), ay=Math.floor(y/span), az=Math.floor(z/span);
    const sx=smooth(0,1,x/span-ax), sy=smooth(0,1,y/span-ay), sz=smooth(0,1,z/span-az);
    const at=(dx,dy,dz)=>lattice[index((ax+dx)%wrap+offset,(ay+dy)%wrap,(az+dz)%wrap)];
    const row=(dy,dz)=>lerp(at(0,dy,dz),at(1,dy,dz),sx);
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
const seaFilmProgram = program(WGSL['sea-surface-film'], 'sea surface film');
// A high-precision two-band seamless Fourier ocean slope spectrum, baked once at startup.
// RG holds 72 directional medium gravity-capillary modes (0.44m-8m) with Stokes crest advection;
// BA holds 72 independent fine capillary micro-facet modes (0.075m-0.61m) advected onto crests.
const waveDetailProgram = program(WGSL['ocean-spectral-detail'], 'ocean spectral detail');
// Two metres of sea foam: rafts of bubbles around open holes, and the lumps of a fresh heap.
const bubbleRaftProgram = program(WGSL['bubble-raft'], 'bubble raft');
// Call between beginCommands and submitCommands.
function bakeSurfaceTexture(material,format,label) {
  // Recovery keeps the same periodic spectra at a lower sampling density.
  // This cuts startup fragment work without changing simulation or normal quality.
  const size=graphicsRecoveryMode ? 512 : 1024;
  const texture=makeTexture({label,size:[size,size],format,mips:true,target:true,filter:{...trilinear,...repeat,maxAnisotropy:4}});
  const top=textureView(texture);
  beginPass(makeTarget({color:[top]}),{clear:[0,0,0,0],label:'surface bake'}); drawFS(material); endPass();
  generateMips(texture,'surface mips');
  return texture;
}
let seaFilm, waveDetail, bubbleRaft;
// For the startup compile: the bakes are drawn once, before the first frame.
const oceanBakePipelines=()=>[...[seaFilmProgram,bubbleRaftProgram].map(P=>[P,targetFormat(['rgba8unorm']),fullscreen,State.overlay]),[waveDetailProgram,targetFormat(['rgba16float']),fullscreen,State.overlay]];
function bakeOceanTextures(){
  beginCommands();
  seaFilm=bakeSurfaceTexture(seaFilmProgram,'rgba8unorm',sceneLabels["wave-surface-texture"]);
  waveDetail=bakeSurfaceTexture(waveDetailProgram,'rgba16float',sceneLabels["wave-spectrum"]);
  bubbleRaft=bakeSurfaceTexture(bubbleRaftProgram,'rgba8unorm',sceneLabels["foam-alongside"]+' raft');
  submitCommands();
}

// The coast uses the same six mipmapped scans in the web and offline builds.
function loadCoastMaterials(){
  const images=Array.from(document.querySelectorAll('#coast-materials img'));
  function layers(label,size) {
    return makeTexture({label,size,format:'rgba8unorm',view:'2d-array',mips:true,target:true,
      filter:{...trilinear,...repeat,maxAnisotropy:8}});
  }
  const surface={texture:layers(sceneLabels["coastal-materials"],[512,512,6]),wood:layers(sceneLabels["weathered-planks"],[1024,1024,3]),ready:false};
  // An ImageBitmap hands its decoded pixels to the driver directly. Uploading the
  // <img> instead makes the driver fetch the picture from the image cache and wait
  // for that readback, which holds a software or integrated GPU for many seconds.
  async function bitmap(im){
    await (imageReady(im) || im.decode());
    const file=imageFile?.(im);
    return createImageBitmap(file ? await file : await (await fetch(im.src)).blob());
  }
  function upload(bitmaps){
    try {
      if (bitmaps.length!==9 || !bitmaps.every(({width,height},i)=>width===height && width===(i<6?512:1024)))
        throw Error("A coastal or harbor material has the wrong size or layer count");
      bitmaps.slice(0,6).forEach((bitmap,layer)=>uploadImage(surface.texture,bitmap,layer));
      bitmaps.slice(6).forEach((bitmap,layer)=>uploadImage(surface.wood,bitmap,layer));
      beginCommands();
      generateMips(surface.texture,'coast mips');
      generateMips(surface.wood,'timber mips');
      submitCommands();
      surface.ready=true;
    } finally { for (const bitmap of bitmaps) bitmap.close(); }
  }
  surface.prepared=Promise.all(images.map(bitmap)).then(upload);
  surface.prepared.catch(()=>{});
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
  const texture=makeTexture({label:sceneLabels["coastline-survey"],size:[n,n,islands.length],format:'rgba8unorm',view:'2d-array'});
  writeTexture(texture,pixels,[n,n,islands.length]);
  return texture;
}
// Each strip alternates between the layers. Light and premultiplied distances
// always share the same history and weight, including on the sRGB path.
const showerCapture={time:-Infinity,presentedAt:-Infinity,x:0,z:0,y:0,sun:[0,0,0],strip:0,ready:false,
  changed:new Float64Array(SHOWER_STRIPS), layer:new Uint8Array(SHOWER_STRIPS),
  blend:new Float32Array(SHOWER_STRIPS)};
const reflectionW = 512, reflectionH = 128;


// One depth array holds two sun shadows: layer 0 follows the vessel, layer 1 the
// harbour works and lighthouses near the camera.
const shadowSize=1024, pineShadowSize=192;
let cloudNoise,coastMaterials,shoreSurvey,shadowTex,shadowFBO,worksFBO,lanternShadowFBO,showerLight,showerDepth,showerFBO,
  reflectionTex,reflectionFBO,pineShadowTex,pineShadowFBO;
// The atlas changes with the quality tier, independently of the canvas size.
function sizeShowerAtlas(scale) {
  const width=SHOWER_WIDTH*scale, height=SHOWER_HEIGHT*scale;
  if(showerLight?.width===width) return;
  releaseShowerAtlas();
  // A sailor can turn through 360 degrees between atmospheric updates. The two
  // panoramic maps stay in world bearings. The sky, distant land and water
  // sample the same light across the longitude seam.
  const showerTarget=label=>makeTexture({label,size:[width,height,2],format:COLOR_FORMAT,view:'2d-array',target:true,
    filter:{...linear,addressModeU:'repeat'}});
  showerLight=showerTarget(sceneLabels["rain-lighting"]);
  showerDepth=showerTarget(sceneLabels["rain-depth"]);
  // One target per layer, writing the light and the distance maps together.
  showerFBO=[0,1].map(layer=>makeTarget({color:[showerLight,showerDepth].map(texture=>textureView(texture,{layer}))}));
}

function releaseShowerAtlas() {
  showerLight?.texture.destroy();
  showerDepth?.texture.destroy();
  showerLight=showerDepth=showerFBO=null;
  showerCapture.ready=false;
}

function initializeStaticTargets(){
  ({cloudNoise,coastMaterials,shoreSurvey,shadowTex,shadowFBO,worksFBO,lanternShadowFBO,
  reflectionTex,reflectionFBO,pineShadowTex,pineShadowFBO}=createStaticTargets());
}

function createStaticTargets(){
  const cloudNoise=makeTexture({label:sceneLabels["cloud-volume-noise"],size:[32,32,32],format:'rgba8unorm',view:'3d',filter:{...linear,...repeat}});
  writeTexture(cloudNoise,buildCloudVoxels(),[32,32,32]);

  const coastMaterials=loadCoastMaterials();
  const shoreSurvey=bakeShoreSurvey();

  // Layer 0 is the vessel's shadow, drawn every frame the light is up; layer 1 the works', drawn when the light is up and
  // a berth or lighthouse is near; layer 2 the vessel as her own lantern sees her, drawn while the lantern burns in fog.
  // Until then each is cleared to the far plane, which shades nothing.
  const shadowTex=makeTexture({label:sceneLabels["sun-shadow"],size:[shadowSize,shadowSize,3],format:DEPTH_FORMAT,view:'2d-array',target:true,
    filter:{...linear,compare:'less-equal'}});
  const shadowLayers=[0,1,2].map(layer=>makeTarget({depth:textureView(shadowTex,{layer})}));
  beginCommands();
  for(const layer of shadowLayers){ beginPass(layer,{depth:1,label:'shadow clear'}); endPass(); }
  submitCommands();
  const [shadowFBO, worksFBO, lanternShadowFBO]=shadowLayers;
  const reflectionTex=makeTexture({label:sceneLabels["sky-reflection"],size:[reflectionW,reflectionH],format:COLOR_FORMAT,mips:true,target:true,
    filter:{...trilinear,addressModeU:'repeat'}});
  const top=textureView(reflectionTex);
  const reflectionFBO=makeTarget({color:[top]});
  const pineShadowTex=makeTexture({label:sceneLabels["tree-shadow-rgba8"],size:[pineShadowSize,pineShadowSize],format:'rgba8unorm',target:true});
  const pineShadowFBO=makeTarget({color:[pineShadowTex]});
  return {cloudNoise,coastMaterials,shoreSurvey,shadowTex,shadowFBO,worksFBO,lanternShadowFBO,
    reflectionTex,reflectionFBO,pineShadowTex,pineShadowFBO};
}

export {
  bakeOceanTextures, cloudNoise, oceanBakePipelines, coastMaterials, initializeStaticTargets, lanternShadowFBO, pineShadowFBO,
  bubbleRaft, pineShadowTex, reflectionFBO, reflectionTex, seaFilm, shadowFBO, shadowSize,
  releaseShowerAtlas, sizeShowerAtlas, shadowTex, shoreSurvey, showerCapture, showerDepth, showerFBO, showerLight, waveDetail, worksFBO
};
