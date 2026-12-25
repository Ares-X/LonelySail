import { Activity } from '../../voyage/activity.js';
import { scale3, smooth } from '../../core/math.js';
import { State, beginPass, bindTexture, canvasTarget, drawFS as drawFullscreen, endPass, resolveDepth, setU } from '../gpu.js';
import { Sky } from '../../world/sky.js';
import { PR } from '../programs.js';
import { reflectionTex } from '../static-targets.js';
import { RT } from '../targets.js';
import { Cam } from '../../voyage/camera.js';
import { paintHarbour } from './shore.js';
import { ElderGaze } from './apparitions.js';

// The composite's air: the sun's shafts and haze, read from the resolved depth (zero where it is not drawn).
function sceneAir(W) {
  const sun=Sky.sunDir;
  const cloudBreaks=smooth(.15,.54,W.cloud)*(1-smooth(.68,.97,W.cloud));
  const humidAir=.18+.60*cloudBreaks+.72*W.skyFog;
  return Activity.temple ? 0 : .00029*humidAir*smooth(0,.085,sun[1])*(1-smooth(.30,.85,W.rain));
}
// Beams through gaps in the clouds, gathered from the half-resolution sky toward the sun's place on screen. Returns
// their strength for the composite: strongest with a low sun, faint at noon, fading as the sun leaves the frame, touches
// the horizon or is lost in rain or fog. The low tier draws the sky whole and has none.
const sunUV=[0,0];
function drawSunBeams(sun,W) {
  if (!RT.sunBeams) return 0;
  const m=Cam.vp, w=m[3]*sun[0]+m[7]*sun[1]+m[11]*sun[2];
  if (w <= 0) return 0;
  const u=.5+.5*(m[0]*sun[0]+m[4]*sun[1]+m[8]*sun[2])/w, v=.5+.5*(m[1]*sun[0]+m[5]*sun[1]+m[9]*sun[2])/w;
  const framed=(1-smooth(.15,.6,Math.max(-u,u-1,0)))*(1-smooth(.15,.6,Math.max(-v,v-1,0)));
  if (framed <= 0) return 0;
  const P=PR.sunBeams;
  sunUV[0]=u; sunUV[1]=v;
  bindTexture(P,'uSky',RT.skyHalf); setU(P,'uSunUV',sunUV); setU(P,'uAspect',RT.w/RT.h);
  beginPass(RT.sunBeamsFBO,{label:'sun beams'}); drawFullscreen(P); endPass();
  return 24*framed*(.25+.75*(1-smooth(.12,.6,sun[1])))*smooth(0,.03,sun[1])*(1-smooth(.30,.85,Math.max(W.rain,W.skyFog)));
}
// WebGL resolved with a blit. A WebGPU colour resolve belongs to the pass that draws it, so the multisampled scene colour is
// resolved as that pass ends and is never stored; depth has no resolve, so it is stored only when a later pass reads it.
// The sea's copy samples the shaded image, a texture of its own, because the composite texture is the resolve target.
function scenePass(label, readsDepth, occlusion = false) {
  const draw = {clear:[0,0,0,1], depth:1, label, occlusion};
  beginPass(RT.ms || RT.sceneFBO, RT.ms ? {...draw, resolve:RT.sceneTex, keepColor:false, keepDepth:readsDepth} : draw);
}
// After the scene pass: the depth the sea mist, the camp fire and the composite's air read (WebGL blitted it, from the first sample).
function resolveSceneDepth() { if (RT.ms) resolveDepth(RT.msD,RT.sceneDepth); }
// Call after the scene pass has ended and, if anything read it, its depth is resolved.
function finishScene(W,shore) {
  if(shore)return paintHarbour(shore);
  let P;
  const sun=Sky.sunDir, air=sceneAir(W);
  ElderGaze.remember();
  const B = RT.bl;
  P = PR.bright; bindTexture(P,'uTex',RT.sceneTex); setU(P, 'uTh', 1.1 / Sky.expo);
  beginPass(B[0].f,{label:'bloom bright'}); drawFullscreen(P); endPass();
  P = PR.down;
  for (let i = 1; i < B.length; i++) { bindTexture(P,'uTex',B[i - 1].t); beginPass(B[i].f,{label:'bloom down'}); drawFullscreen(P); endPass(); }
  P = PR.up;
  for (let i = B.length - 1; i > 0; i--) {
    bindTexture(P,'uTex',B[i].t); setU(P, 'uW', 0.85);
    beginPass(B[i - 1].f,{label:'bloom up'}); drawFullscreen(P,State.additive); endPass();
  }
  const beams=air>0 ? drawSunBeams(sun,W) : 0;
  P = PR.comp;
  bindTexture(P,'uScene',RT.sceneTex); bindTexture(P,'uBloom',B[0].t);
  ElderGaze.bind(P);
  setU(P,'uAir',air);
  // Both are only read when uAir is positive.
  bindTexture(P,'uDepth',RT.sceneDepth); bindTexture(P,'uSkyReflection',reflectionTex);
  bindTexture(P,'uSunBeams',RT.sunBeams || reflectionTex); setU(P,'uBeams',beams); setU(P,'uSunUV',sunUV);
  if(air>0){
    setU(P,'uInvRotationVP',Cam.invVProt); setU(P,'uForward',Cam.dir);
    setU(P,'uProjZ',[Cam.proj[10],Cam.proj[14]]); setU(P,'uCloudBase',Sky.cloudBase);
    setU(P,'uSunDir',sun); setU(P,'uShaftLight',scale3(Sky.sunCol,.105+.18*(1-smooth(.12,.60,sun[1]))));
  }
  setU(P, 'uExpo', Sky.expo); setU(P, 'uBloomK', 0.06); setU(P, 'uSat', W.sat);
  setU(P, 'uLift', W.lift); setU(P, 'uGain', W.gain);
  beginPass(canvasTarget,{label:'composite'}); drawFullscreen(P); endPass();
}

export { finishScene, resolveSceneDepth, sceneAir, scenePass };
