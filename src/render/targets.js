import sceneLabels from '../core/scene-identifiers.js';
import { graphicsRecoveryMode, startupText } from '../startup/cover-state.js';
import { haltVoyage } from '../startup/runtime-status.js';
import { readLocal, writeLocal } from '../storage/keys.js';
import { releaseShowerAtlas, sizeShowerAtlas } from './static-targets.js';
import { COLOR_FORMAT, DEPTH_FORMAT, adapterInfo, canvas, maxTextureSize, webkitEngine } from './context.js';
import { canTimeFrames, linear, makeTarget, makeTexture, resolveMirror, textureView, timeNextFrame, trilinear, watchAllocation } from './gpu.js';
import { FrameTimingUnavailable } from './gpu-webgpu.js';

const recoveringGraphics=typeof graphicsRecoveryMode!=='undefined' && graphicsRecoveryMode;
const fullShower={scale:1,steps:56,interval:.045};
const renderProfiles={
  high:{shower:fullShower,sectors:320,farSpacing:.034,mirrorScale:.5,mistScale:.26,mistLimit:320,
    multisample:true,halfSky:true,bloomLevels:6,bloomShift:1,aerosol:48,drops:132,rain:1},
  medium:{shower:fullShower,sectors:192,farSpacing:.051,mirrorScale:.38,mistScale:.21,mistLimit:264,
    multisample:true,halfSky:true,bloomLevels:5,bloomShift:1,aerosol:32,drops:80,rain:.75},
  low:{shower:{scale:.5,steps:40,interval:.065},sectors:128,farSpacing:.068,mirrorScale:.28,mistScale:.17,mistLimit:208,
    multisample:false,halfSky:false,bloomLevels:5,bloomShift:2,aerosol:20,drops:38,rain:.5}
};
// The pipelines of each tier's frame differ in whether the scene target is multisampled. startRenderer
// compiles the tier of the first allocation and sets `compile` for the other; a run-time change of tier waits
// for its pipelines, so no frame compiles one at its first draw.
const tierPipelines = {
  compile:null, done:new Map(), ready:new Set(),
  begin(multisampled, compiled) {
    this.done.set(multisampled, compiled);
    compiled.then(() => this.ready.add(multisampled), () => {});
  },
  prepare(multisampled) {
    if (!this.done.has(multisampled)) this.begin(multisampled, this.compile(multisampled));
    return this.done.get(multisampled);
  }
};
// The multisampled scene resolves a shaded image whose alpha stores signed land and water distances.
const signedSceneColor=COLOR_FORMAT==='rgba16float';
// The sea's per-pixel shading costs about as much as the rest of the frame (#630) and is filtered by its pixel footprint,
// so a smaller image only softens it. It is shaded at no more than 1080p's pixels, in steps of half the pixel count:
// with multisampling, 1080p and below whole, 1440p at 0.71 in each direction, 4K at 0.5. A single-sample scene (the low
// tier, WebKit) is drawn for weaker GPUs and shades its sea at half its size or less. Its resolve matches the image's
// samples by the distance in their alpha, which needs a signed colour format; without one the sea is drawn whole.
const seaPixels=1920*1080;
function seaImageScale(w,h,multisampled) {
  if (!multisampled && !signedSceneColor) return 1;
  let halvings=multisampled ? 0 : 2;
  while (w*h/2**halvings>seaPixels*1.001) halvings++;
  return 2**(-halvings/2);
}
// WebKit's multisampled scene pass is costly (#488); use the single-sample path even at high and medium tiers.
const RT = { w:0, h:0, quality:1, pixelLimit:recoveringGraphics ? 854*480 : Infinity,
  profile:null, skipMSAA:recoveringGraphics || webkitEngine || !signedSceneColor, settleUntil:0, bl:[],
  // The scene targets were allocated and the device has not yet said whether it had the memory: nothing draws into them.
  confirming:false, allocationFailures:0 };
// Sample an occasional sea frame only while cadence is low. Never wait for
// the GPU; a device without timestamp queries falls back to the observed frame cadence.
const seaFrameTimer = {
  waiting:false, seconds:null, next:0, epoch:0,
  // A level change makes the sample in flight stale; it is dropped when it arrives.
  reset() { this.seconds=null; this.next=0; this.epoch++; },
  read(now) {
    if (this.seconds===null || now<this.next) return null;
    const seconds=this.seconds;
    this.seconds=null; this.next=now+100;
    return seconds>0 && Number.isFinite(seconds) ? seconds : null;
  },
  // Times the next frame drawn.
  begin(now) {
    if (!canTimeFrames || this.waiting || this.seconds!==null || now<this.next) return false;
    this.next=now+500; this.waiting=true;
    const epoch=this.epoch;
    timeNextFrame().then(frame=>{
      this.waiting=false;
      if (epoch===this.epoch) this.seconds=frame.seconds;
    }, error=>{
      this.waiting=false;
      if (!(error instanceof FrameTimingUnavailable)) throw error;
    });
    return true;
  }
};
// The automatic level this GPU last settled on, saved whenever the page is hidden (which includes closing it). A session
// starts there instead of stepping down from the top over its first seconds; it still rises when the GPU has room.
const levelKey='lone-sail.render-level.'+[adapterInfo.vendor,adapterInfo.architecture,adapterInfo.device,adapterInfo.description].join('|');
const rememberedLevel=Number(readLocal(levelKey));
const RenderResolution = {
  width: canvas.clientWidth, height: canvas.clientHeight,
  automatic: true, eco: false, level: Number.isInteger(rememberedLevel) && rememberedLevel>=4 && rememberedLevel<=6 ? rememberedLevel : 6, seconds: 0, frames: 0, fastSeconds: 0,
  slowFrames:0, cpuFrames:0, stalls:0, gpuSeconds:0, gpuSamples:0, trialCadence:0, unhelpfulCadence:0,
  justRaised:false, rejectedLevel:0, raiseDelay:8, beforeRaiseGpu:null, rejectedRatio:0,
  // The diagnostic breakdown holds the level while it draws partial frames, which would read as spare GPU time, and
  // scales the scene buffers (measureScale, linear) to tell the cost that follows the pixel count from the one that does not.
  held:false, measureScale:1,
  trialStartLevel:0, trialStartGpu:null, rejectedGpuTime:null,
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
  slowInterval() {
    // A native 30 Hz callback can meet the eco target even on a fast GPU.
    return this.eco ? 1/30+.003 : .028;
  },
  observe(elapsed,simulation=0,gpu=null) {
    if (this.held) return;
    const gpuBudget=this.eco ? .032 : .016;
    const gpuHasRoom=gpu!==null && gpu<gpuBudget-.001;
    // One stall can be shader startup or a suspended page. A run of stalls
    // during visible sailing needs a cheaper scene even without a GPU timer.
    if(this.automatic && elapsed>.5 && simulation<elapsed*.6 && !gpuHasRoom){
      if(++this.stalls===3){
        this.level=Math.max(4,this.level-1);
        this.stalls=0; this.trialCadence=0;
      }
    }else this.stalls=0;
    if (elapsed <= 0 || elapsed > .5) {
      this.clearWindow();
      this.fastSeconds=0;
      if (elapsed<=0 && this.trialCadence) this.level=Math.min(6,Math.max(this.level+1,this.trialStartLevel));
      this.trialCadence=this.unhelpfulCadence=0;
      this.trialStartLevel=0; this.trialStartGpu=this.rejectedGpuTime=null;
      this.justRaised=false; this.rejectedLevel=0; this.raiseDelay=8;
      this.beforeRaiseGpu=null; this.rejectedRatio=0;
      seaFrameTimer.reset();
      return;
    }
    if (!this.automatic) return;
    this.seconds += elapsed;
    this.frames++;
    if (elapsed>this.slowInterval()) this.slowFrames++;
    if (simulation>.016 && simulation>elapsed*.6) this.cpuFrames++;
    if (gpu!==null) { this.gpuSeconds+=gpu; this.gpuSamples++; }
    if (this.seconds < 2) return;
    const priorLevel=this.level, raised=this.justRaised;
    this.justRaised=false;
    const average = this.seconds / this.frames;
    const gpuTime=this.gpuSamples ? this.gpuSeconds/this.gpuSamples : null;
    const slow=average>this.slowInterval() && this.slowFrames*3>=this.frames;
    const cpuBusy=this.cpuFrames*2>=this.frames;
    // Keep detail on a refresh-capped display, and during CPU/streaming stalls.
    // Where timers are unavailable, keep a lower level only if it helped.
    const spareGpuTime=gpuTime!==null && gpuTime<gpuBudget-.001;
    const gpuOverBudget=gpuTime!==null && gpuTime>=gpuBudget;
    const retrying=this.rejectedLevel===this.level+1;
    // Enabling MSAA costs more than the increase in pixel area alone. After
    // a failed probe use the measured ratio for that transition on this canvas.
    const cost=Math.max(((this.level+1)/this.level)**2,retrying ? this.rejectedRatio : 0);
    const roomToRaise=gpuTime!==null && gpuTime*cost<gpuBudget;
    const fastCadence=average<(this.eco ? 1/30+.001 : .019);
    const fast=gpuTime!==null && (retrying || this.eco) ? roomToRaise : (fastCadence || roomToRaise);
    this.fastSeconds=fast ? this.fastSeconds+this.seconds : 0;
    const strongerGpuEvidence=gpuOverBudget && (this.rejectedGpuTime===null || gpuTime>this.rejectedGpuTime*1.2);
    if (this.unhelpfulCadence && (strongerGpuEvidence || Math.abs(average-this.unhelpfulCadence)>.2*this.unhelpfulCadence)) this.unhelpfulCadence=0;
    if (this.trialCadence && average<=this.trialCadence*.94) {this.trialStartLevel=0; this.trialStartGpu=null;}
    // Adjacent GPU-bound tiers can both miss the same display refresh. Keep
    // lowering while measured GPU work exceeds the budget, even if rAF has
    // not crossed its next cadence step yet. Unknown/capped displays still
    // undo a trial that brought no observable improvement.
    if (this.trialCadence && !gpuOverBudget && average>this.trialCadence*.94) {
      this.level=this.trialStartLevel || this.level+1;
      this.rejectedGpuTime=this.trialStartGpu;
      this.trialStartLevel=0; this.trialStartGpu=null;
      this.unhelpfulCadence=this.trialCadence;
      this.trialCadence=0;
      this.fastSeconds=0;
    } else if (slow && !cpuBusy && !spareGpuTime && !this.unhelpfulCadence && this.level>4) {
      if (raised) {
        // The larger targets just missed cadence. Recreating them every eight
        // seconds can churn hundreds of megabytes during an otherwise steady voyage.
        this.raiseDelay=this.rejectedLevel===this.level ? Math.min(64,this.raiseDelay*2) : 16;
        this.rejectedLevel=this.level;
        this.rejectedRatio=gpuTime!==null && this.beforeRaiseGpu>0 ? gpuTime/this.beforeRaiseGpu : 0;
      }
      if (!this.trialStartLevel){ this.trialStartLevel=this.level; this.trialStartGpu=gpuTime; }
      this.trialCadence=average;
      this.level--;
    } else {
      this.trialCadence=0; this.trialStartLevel=0; this.trialStartGpu=null;
      if (raised && !slow && this.rejectedLevel===this.level) {
        this.rejectedLevel=0; this.raiseDelay=8;
      }
      const delay=retrying ? this.raiseDelay : 8;
      if (this.level<6 && this.fastSeconds>=delay) {
        this.beforeRaiseGpu=gpuTime;
        this.level++; this.justRaised=true;
        this.fastSeconds=0;
      }
    }
    if (priorLevel!==this.level) seaFrameTimer.reset();
    this.clearWindow();
  }
};
// startRenderer calls this once.
function rememberRenderLevel() {
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && RenderResolution.automatic) writeLocal(levelKey,String(RenderResolution.level));
  });
}
new ResizeObserver(([entry]) => {
  if (entry.contentRect.width!==RenderResolution.width || entry.contentRect.height!==RenderResolution.height) {
    RenderResolution.observe(0);
    // The compositor can stretch the last allocation while the window is being dragged.
    if (RT.w) RT.settleUntil=performance.now()+120;
  }
  RenderResolution.width = entry.contentRect.width;
  RenderResolution.height = entry.contentRect.height;
}).observe(canvas);

function releaseSceneTargets() {
  RT.vesselTex?.mirrorSource?.texture.destroy();
  RT.vesselTex?.texture.destroy();
  RT.vesselTex=RT.vesselFBO=null;
  RT.deckTex?.mirrorSource?.texture.destroy();
  RT.deckTex?.texture.destroy();
  RT.deckTex=RT.deckFBO=null;
  RT.mirrorTex?.mirrorSource?.texture.destroy();
  RT.mirrorHalf?.tex.mirrorSource?.texture.destroy();
  for (const key of ['sceneTex','sceneDepth','mirrorTex','mirrorDepth','msC','msD','shadedTex','seaTex','seaDepth','mistTex','skyHalf','sunBeams']) {
    RT[key]?.texture.destroy();
    RT[key]=null;
  }
  if (RT.mirrorHalf) { RT.mirrorHalf.tex.texture.destroy(); RT.mirrorHalf.depth.texture.destroy(); }
  for (const b of RT.bl) b.t.texture.destroy();
  for (const key of ['sceneFBO','shadedFBO','seaFBO','ms','mistComposite','mistFBO','mirrorFBO','mistTex','mirrorHalf','skyHalfFBO','sunBeamsFBO']) RT[key]=null;
  RT.bl=[];
  RT.w=RT.h=0;
}
// The water always samples the same mip chain. Only WebKit WebGPU resolves into level 0 (#599).
const mirrorColor=(label,w,h)=>makeTexture({label,size:[w,h],format:COLOR_FORMAT,mips:true,target:true,filter:trilinear});
// After the sea mirror has resolved, the wet deck can reuse its depth.
export function deckTarget() {
  if(!RT.deckTex) {
    RT.deckTex=mirrorColor(sceneLabels["pier-reflection"],RT.mirrorW,RT.mirrorH);
    RT.deckFBO=mirrorTarget(RT.deckTex,RT.mirrorDepth);
  }
  return RT.deckFBO;
}
function mirrorTarget(color,depth) {
  if (resolveMirror) {
    color.mirrorSource=makeTexture({label:sceneLabels["reflection-draw-target"],size:[color.width,color.height],format:color.format,target:true});
  }
  return makeTarget({color:[color.mirrorSource ?? textureView(color)],depth});
}
function allocateSceneTargets(w,h,profile) {
  sizeShowerAtlas(profile.shower.scale);
  // Shrink first when rotating the display. A wide width paired briefly with
  // the previous portrait height would otherwise create an oversized canvas.
  if (h<canvas.height) canvas.height=h;
  if (w!==canvas.width) canvas.width=w;
  if (h!==canvas.height) canvas.height=h;
  const mirrorScale = Math.min(profile.mirrorScale, 1440 / Math.max(w, h));
  RT.mirrorW = Math.max(2, Math.round(w * mirrorScale)); RT.mirrorH = Math.max(2, Math.round(h * mirrorScale));
  // Sixteen bits cannot separate land beyond a few hundred metres: every distant
  // ridge then passes the depth test and runs the whole land shader.
  RT.mirrorTex = mirrorColor(sceneLabels["water-reflection"],RT.mirrorW,RT.mirrorH);
  RT.mirrorDepth = makeTexture({label:sceneLabels["water-reflection-depth"],size:[RT.mirrorW,RT.mirrorH],format:DEPTH_FORMAT,target:true});
  RT.mirrorFBO = mirrorTarget(RT.mirrorTex,RT.mirrorDepth);
  // Rough or unlit water blurs the mirror by a whole mip level or more;
  // the mirrored scene is then drawn at half size.
  const halfW=RT.mirrorW>>1, halfH=RT.mirrorH>>1;
  if (Math.min(halfW,halfH)>=48) {
    const half=RT.mirrorHalf={w:halfW,h:halfH,tex:mirrorColor(sceneLabels["half-resolution-water-reflection"],halfW,halfH)};
    half.depth=makeTexture({label:sceneLabels["half-resolution-water-reflection-depth"],size:[halfW,halfH],format:DEPTH_FORMAT,target:true});
    half.fbo=mirrorTarget(half.tex,half.depth);
  }
  // The player's ship is mirrored after the coast and can reuse its depth.
  RT.vesselTex=mirrorColor(sceneLabels["near-vessel-reflection"],RT.mirrorW,RT.mirrorH);
  RT.vesselFBO=mirrorTarget(RT.vesselTex,RT.mirrorDepth);
  RT.sceneTex = makeTexture({label:sceneLabels["scene-composite"],size:[w,h],format:COLOR_FORMAT,target:true});
  // The composite reads depth as plain values, which a depth texture only gives unfiltered.
  RT.sceneDepth = makeTexture({label:sceneLabels["scene-depth"],size:[w,h],format:DEPTH_FORMAT,target:true,filter:{}});
  RT.sceneFBO = makeTarget({color:[RT.sceneTex],depth:RT.sceneDepth});
  const mistScale = Math.min(profile.mistScale, profile.mistLimit / Math.max(w,h));
  RT.mistW = Math.max(2,Math.round(w*mistScale)); RT.mistH = Math.max(2,Math.round(h*mistScale));
  RT.mistTex = makeTexture({label:sceneLabels["low-resolution-sea-mist"],size:[RT.mistW,RT.mistH],format:COLOR_FORMAT,target:true});
  RT.mistFBO = makeTarget({color:[RT.mistTex]});
  // The depth-aware composite reads the resolved depth while writing scene colour, so it has no depth attachment.
  RT.mistComposite = makeTarget({color:[RT.sceneTex]});
  // The view sky but for its sharp terms, at half the size in each direction (atmosphere.js drawSkyBase). At 720p and below
  // the low tier gains about nothing from it (measured) and its clouds lose detail, so it draws the sky whole.
  if (profile.halfSky) {
    RT.skyHalf = makeTexture({label:sceneLabels["half-resolution-sky"],size:[Math.ceil(w/2),Math.ceil(h/2)],format:COLOR_FORMAT,target:true,filter:linear});
    RT.skyHalfFBO = makeTarget({color:[RT.skyHalf]});
    // Beams of sunlight through gaps in the clouds, gathered from the half-resolution sky (composite.js).
    RT.sunBeams = makeTexture({label:sceneLabels["sun-beams"],size:[Math.ceil(w/4),Math.ceil(h/4)],format:COLOR_FORMAT,target:true,filter:linear});
    RT.sunBeamsFBO = makeTarget({color:[RT.sunBeams]});
  }
  for (let i=0;i<profile.bloomLevels;i++) {
    const bw=Math.max(2,w>>(i+profile.bloomShift)), bh=Math.max(2,h>>(i+profile.bloomShift));
    const t=makeTexture({label:sceneLabels["bloom"]+i,size:[bw,bh],format:COLOR_FORMAT,target:true,filter:linear});
    RT.bl.push({t,f:makeTarget({color:[t]}),w:bw,h:bh});
  }
  const multisampled=!RT.skipMSAA && profile.multisample;
  if (multisampled) {
    RT.msC = makeTexture({label:sceneLabels["scene-4"],size:[w,h],format:COLOR_FORMAT,samples:4,target:true});
    RT.msD = makeTexture({label:sceneLabels["scene-depth-4"],size:[w,h],format:DEPTH_FORMAT,samples:4,target:true});
    RT.ms = makeTarget({color:[RT.msC],depth:RT.msD,samples:4});
    // The scene pass resolves into the composite texture as it ends, so the image it copies from is a texture of its own.
    RT.shadedTex = makeTexture({label:sceneLabels["shaded-image"],size:[w,h],format:COLOR_FORMAT,target:true});
    RT.shadedFBO = makeTarget({color:[RT.shadedTex],depth:RT.sceneDepth});
  }
  const seaScale=seaImageScale(w,h,multisampled);
  if (seaScale<1) {
    const size=[Math.ceil(w*seaScale),Math.ceil(h*seaScale)];
    RT.seaTex = makeTexture({label:sceneLabels["sea-image"],size,format:COLOR_FORMAT,target:true});
    RT.seaDepth = makeTexture({label:sceneLabels["sea-image-depth"],size,format:DEPTH_FORMAT,target:true});
    RT.seaFBO = makeTarget({color:[RT.seaTex],depth:RT.seaDepth});
  }
  RT.shadedImage=!!RT.ms;
  RT.w=w; RT.h=h; RT.profile=profile;
}
// The device reports a failed allocation to an error scope, and only asynchronously. Until it has answered, the
// targets are not drawn into (drawVoyageFrame waits on RT.confirming). The baseline retried at once, up to three times,
// with a lower pixel cap and no multisampling; this does the same one answer at a time.
function haltTier(error) {
  haltVoyage(startupText('renderStartupFault'),error);
  console.error(error);
}
function confirmSceneTargets(w,h,allocated) {
  RT.confirming=true;
  allocated.then(error=>{
    if (!error) { RT.confirming=false; RT.allocationFailures=0; return; }
    releaseSceneTargets();
    releaseShowerAtlas();
    if (++RT.allocationFailures>=3 || w*h<=320*180) {
      haltVoyage(startupText('renderTargetFault'),error.message);
      return;
    }
    RT.skipMSAA=true;
    RT.pixelLimit=Math.min(1280*720,w*h/2);
    console.warn("Retrying GPU memory allocation at a lower scene resolution",error.message);
    // The retry is single-sample: its pipelines first, and nothing draws meanwhile.
    tierPipelines.prepare(false).then(()=>{ RT.confirming=false; resize(); },haltTier);
  });
}
function resize() {
  if (RT.confirming || RT.w && performance.now()<RT.settleUntil) return false;
  RT.supportedSamples=RT.skipMSAA ? 0 : 4;
  const limit=maxTextureSize;
  const width=Math.max(1,RenderResolution.width), height=Math.max(1,RenderResolution.height);
  const requested=Math.min(RenderResolution.density(),limit/width,limit/height);
  const scale=Math.min(requested,Math.sqrt(RT.pixelLimit/(width*height)))*RenderResolution.measureScale;
  const w=Math.max(16,Math.floor(width*scale)), h=Math.max(16,Math.floor(height*scale));
  const profile=RenderResolution.profile();
  if (w===RT.w && h===RT.h && profile===RT.profile) return false;
  // The old targets keep drawing until the new tier's pipelines are compiled. The first allocation is of the tier
  // startRenderer compiles, and nothing draws before it is done.
  const multisampled=!RT.skipMSAA && profile.multisample;
  if (RT.w && !tierPipelines.ready.has(multisampled)) {
    tierPipelines.prepare(multisampled).catch(haltTier);
    return false;
  }
  releaseSceneTargets();
  confirmSceneTargets(w,h,watchAllocation(()=>allocateSceneTargets(w,h,profile)));
  return true;
}

export { RT, RenderResolution, rememberRenderLevel, renderProfiles, resize, seaFrameTimer, tierPipelines };
