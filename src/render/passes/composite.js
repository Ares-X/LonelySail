import { Activity } from '../../voyage/activity.js';
import { gl } from '../context.js';
import { clamp, scale3, smooth } from '../../core/math.js';
import { State, beginPass, bindTexture, canvasTarget, drawFS as drawFullscreen, endPass, makeTarget, resolveDepth, setU } from '../gpu.js';
import { Sky } from '../../world/sky.js';
import { PR } from '../programs.js';
import { emptyVAO } from '../scene-resources.js';
import { reflectionTex } from '../static-targets.js';
import { RT } from '../targets.js';
import { Storm } from '../../world/trail-and-storm.js';
import { Cam } from '../../voyage/camera.js';
import { ElderGaze } from './apparitions.js';

// 未移植的通道还在用这两个 WebGL 版本；空壳上下文下它们什么都不做。
function drawFS() { gl.bindVertexArray(emptyVAO); gl.drawArrays(gl.TRIANGLES, 0, 3); }
function resolveSea() {}

function sceneStorageRange(W) {
  const direct = smooth(.02,.20,Sky.sunDir[1]) * (1-smooth(.30,.78,Math.max(W.fogA,W.rain)));
  // A flash can cross the clipping threshold even under a dense rain deck.
  return 1.25+6.75*Math.max(direct,clamp(Storm.flash,0,1));
}

// WebGL resolved with a blit at the end of the frame. A WebGPU resolve belongs to a pass, and the
// sea's copy samples the composite texture inside the scene pass, so the resolve is a pass of its own.
function resolveScene(depth) {
  // Single-sample tiers already drew into the composite textures.
  if (!RT.ms) return;
  beginPass(makeTarget({color:[RT.msC],samples:4}),{resolve:RT.sceneTex,keepColor:false}); endPass();
  if (depth) resolveDepth(RT.msD,RT.sceneDepth);
}
// Call after the scene pass has ended.
function finishScene(W) {
  let P;
  const sun=Sky.sunDir;
  const cloudBreaks=smooth(.15,.54,W.cloud)*(1-smooth(.68,.97,W.cloud));
  const humidAir=.18+.60*cloudBreaks+.72*W.skyFog;
  const air=!Activity.temple && sun[1]>.018
      ? .00029*humidAir*smooth(.018,.085,sun[1])*(1-smooth(.30,.85,W.rain)) : 0;
  resolveScene(air>0);
  ElderGaze.remember();
  const B = RT.bl;
  P = PR.bright; bindTexture(P,'uTex',RT.sceneTex); setU(P, 'uTh', 1.1 / Sky.expo);
  beginPass(B[0].f); drawFullscreen(P); endPass();
  P = PR.down;
  for (let i = 1; i < B.length; i++) { bindTexture(P,'uTex',B[i - 1].t); beginPass(B[i].f); drawFullscreen(P); endPass(); }
  P = PR.up;
  for (let i = B.length - 1; i > 0; i--) {
    bindTexture(P,'uTex',B[i].t); setU(P, 'uW', 0.85);
    beginPass(B[i - 1].f); drawFullscreen(P,State.additive); endPass();
  }
  P = PR.comp;
  bindTexture(P,'uScene',RT.sceneTex); bindTexture(P,'uBloom',B[0].t);
  ElderGaze.bind(P);
  setU(P,'uAir',air);
  // Both are only read when uAir is positive.
  bindTexture(P,'uDepth',RT.sceneDepth); bindTexture(P,'uSkyReflection',reflectionTex);
  if(air>0){
    setU(P,'uInvRotationVP',Cam.invVProt); setU(P,'uForward',Cam.dir);
    setU(P,'uProjZ',[Cam.proj[10],Cam.proj[14]]); setU(P,'uCloudBase',Sky.cloudBase);
    setU(P,'uSunDir',sun); setU(P,'uShaftLight',scale3(Sky.sunCol,.105+.18*(1-smooth(.12,.60,sun[1]))));
  }
  setU(P, 'uExpo', Sky.expo); setU(P, 'uBloomK', 0.06); setU(P, 'uSat', W.sat);
  setU(P, 'uLift', W.lift); setU(P, 'uGain', W.gain);
  beginPass(canvasTarget); drawFullscreen(P); endPass();
}

export { drawFS, finishScene, resolveSea, sceneStorageRange };
