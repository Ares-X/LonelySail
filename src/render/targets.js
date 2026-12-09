import { graphicsRecoveryMode } from '../startup/cover-state.js';
import { COLOR_FORMAT, COLOR_FORMAT_NAME, HAS_FLOAT, canvas, gl } from './context.js';
import { haltVoyage } from '../startup/runtime-status.js';
import { checkFBO, makeFBO, makeTex } from './webgl.js';

const recoveringGraphics=typeof graphicsRecoveryMode!=='undefined' && graphicsRecoveryMode;
const renderProfiles={
  high:{sectors:320,farSpacing:.034,mirrorScale:.5,mistScale:.26,mistLimit:320,
    multisample:true,bloomLevels:6,bloomShift:1,aerosol:48,drops:132,rain:1},
  medium:{sectors:192,farSpacing:.051,mirrorScale:.38,mistScale:.21,mistLimit:264,
    multisample:true,bloomLevels:5,bloomShift:1,aerosol:32,drops:80,rain:.75},
  low:{sectors:128,farSpacing:.068,mirrorScale:.28,mistScale:.17,mistLimit:208,
    multisample:false,bloomLevels:5,bloomShift:2,aerosol:20,drops:38,rain:.5}
};
const RT = { w:0, h:0, quality:1, pixelLimit:recoveringGraphics ? 854*480 : Infinity,
  profile:null, skipMSAA:recoveringGraphics, settleUntil:0, bl:[] };
// Sample an occasional sea frame only while cadence is low. Never wait for
// the GPU; limited or disjoint timers fall back to the observed frame cadence.
const seaFrameTimer = {
  ext:recoveringGraphics ? null : gl.getExtension('EXT_disjoint_timer_query_webgl2'), query:null, next:0,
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
    const roomToRaise=gpuTime!==null && gpuTime*((this.level+1)/this.level)**2<gpuBudget;
    const retrying=this.rejectedLevel===this.level+1;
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
      }
      if (!this.trialStartLevel){ this.trialStartLevel=this.level; this.trialStartGpu=gpuTime; }
      this.trialCadence=average;
      this.level--;
    } else {
      this.trialCadence=0; this.trialStartLevel=0; this.trialStartGpu=null;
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
  if (RT.mirrorHalf) {
    gl.deleteFramebuffer(RT.mirrorHalf.fbo); gl.deleteTexture(RT.mirrorHalf.tex); gl.deleteRenderbuffer(RT.mirrorHalf.depth);
  }
  RT.mirrorHalf=null;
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
  // Sixteen bits cannot separate land beyond a few hundred metres: every distant
  // ridge then passes the depth test and runs the whole land shader.
  RT.mirrorDepth = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, RT.mirrorDepth);
  gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, RT.mirrorW, RT.mirrorH);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, RT.mirrorDepth);
  requireSceneTarget(RT.mirrorFBO && RT.mirrorTex && RT.mirrorDepth,'水面倒影');
  // Rough or unlit water blurs the mirror by a whole mip level or more;
  // the mirrored scene is then drawn at half size.
  const halfW=RT.mirrorW>>1, halfH=RT.mirrorH>>1;
  if (Math.min(halfW,halfH)>=48) {
    const half=RT.mirrorHalf={w:halfW,h:halfH,tex:makeTex(halfW,halfH,true)};
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    half.fbo=makeFBO(half.tex);
    half.depth=gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, half.depth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, halfW, halfH);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, half.depth);
    requireSceneTarget(half.fbo && half.tex && half.depth,'半幅水面倒影');
  }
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
  // The single-sample composite target can first carry the land shaded once per
  // pixel. Its alpha then stores a distance, which needs the half-float format.
  RT.shadedImage=!!RT.ms && HAS_FLOAT;
  RT.w=w; RT.h=h; RT.profile=profile;
}
function inspectTargetLimits() {
  if (RT.supportedSamples===undefined && RT.skipMSAA) RT.supportedSamples=0;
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
}
function resize() {
  if (RT.w && performance.now()<RT.settleUntil) return false;
  inspectTargetLimits();
  const width=Math.max(1,RenderResolution.width), height=Math.max(1,RenderResolution.height);
  const requested=Math.min(RenderResolution.density(),(RT.maxExtent?.[0] ?? Infinity)/width,(RT.maxExtent?.[1] ?? Infinity)/height);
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

export { RT, RenderResolution, renderProfiles, resize, seaFrameTimer };
