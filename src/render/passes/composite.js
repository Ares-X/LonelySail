import { HAS_FLOAT, gl, setStorageRange } from '../context.js';
import { clamp, scale3, smooth } from '../../core/math.js';
import { setU } from '../webgl.js';
import { Sky } from '../../world/sky.js';
import { PR } from '../programs.js';
import { emptyVAO } from '../scene-resources.js';
import { reflectionTex } from '../static-targets.js';
import { RT } from '../targets.js';
import { Storm } from '../../world/trail-and-storm.js';
import { Cam } from '../../voyage/camera.js';
import { TempleView } from '../../voyage/temple-view.js';
import { ElderGaze } from './apparitions.js';

function drawFS() { gl.bindVertexArray(emptyVAO); gl.drawArrays(gl.TRIANGLES, 0, 3); }

function sceneStorageRange(W) {
  const direct = smooth(.02,.20,Sky.sunDir[1]) * (1-smooth(.30,.78,Math.max(W.fogA,W.rain)));
  // A flash can cross the clipping threshold even under a dense rain deck.
  return 1.25+6.75*Math.max(direct,clamp(Storm.flash,0,1));
}

function resolveSea(mask) {
  // Single-sample drivers already drew into the composite textures.
  if (!RT.ms) return;
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER,RT.ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,RT.sceneFBO);
  gl.blitFramebuffer(0,0,RT.w,RT.h,0,0,RT.w,RT.h,mask,gl.NEAREST);
}
function finishScene(W,sceneResolved=false) {
  let P;
  const sun=Sky.sunDir;
  const cloudBreaks=smooth(.15,.54,W.cloud)*(1-smooth(.68,.97,W.cloud));
  const humidAir=.18+.60*cloudBreaks+.72*W.skyFog;
  const air=!TempleView.active && sun[1]>.018
      ? .00029*humidAir*smooth(.018,.085,sun[1])*(1-smooth(.30,.85,W.rain)) : 0;
  if (!sceneResolved) {
    resolveSea(gl.COLOR_BUFFER_BIT|(air>0?gl.DEPTH_BUFFER_BIT:0));
  }
  gl.disable(gl.DEPTH_TEST);
  ElderGaze.remember();
  const B = RT.bl;
  gl.bindFramebuffer(gl.FRAMEBUFFER, B[0].f); gl.viewport(0, 0, B[0].w, B[0].h);
  P = PR.bright; gl.useProgram(P.p); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, RT.sceneTex); gl.uniform1i(P.u.uTex, 0); setU(P, 'uTh', 1.1 / Sky.expo); drawFS();
  P = PR.down; gl.useProgram(P.p);
  for (let i = 1; i < B.length; i++) { gl.bindFramebuffer(gl.FRAMEBUFFER, B[i].f); gl.viewport(0, 0, B[i].w, B[i].h); gl.bindTexture(gl.TEXTURE_2D, B[i - 1].t); gl.uniform1i(P.u.uTex, 0); drawFS(); }
  P = PR.up; gl.useProgram(P.p); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
  for (let i = B.length - 1; i > 0; i--) { gl.bindFramebuffer(gl.FRAMEBUFFER, B[i - 1].f); gl.viewport(0, 0, B[i - 1].w, B[i - 1].h); gl.bindTexture(gl.TEXTURE_2D, B[i].t); gl.uniform1i(P.u.uTex, 0); setU(P, 'uW', 0.85); drawFS(); }
  gl.disable(gl.BLEND);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, RT.w, RT.h);
  P = PR.comp; gl.useProgram(P.p);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, RT.sceneTex); gl.uniform1i(P.u.uScene, 0);
  gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, B[0].t); gl.uniform1i(P.u.uBloom, 1);
  ElderGaze.bind(P);
  setU(P,'uAir',air);
  gl.uniform1i(P.u.uDepth,2); gl.uniform1i(P.u.uSkyReflection,4);
  if(air>0){
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D,RT.sceneDepth);
    gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D,reflectionTex);
    setU(P,'uInvRotationVP',Cam.invVProt); setU(P,'uForward',Cam.dir);
    setU(P,'uProjZ',[Cam.proj[10],Cam.proj[14]]); setU(P,'uCloudBase',Sky.cloudBase);
    setU(P,'uSunDir',sun); setU(P,'uShaftLight',scale3(Sky.sunCol,.105+.18*(1-smooth(.12,.60,sun[1]))));
  }
  gl.activeTexture(gl.TEXTURE0);
  setU(P, 'uExpo', Sky.expo); setU(P, 'uBloomK', 0.06); setU(P, 'uSat', W.sat);
  setU(P, 'uLift', W.lift); setU(P, 'uGain', W.gain);
  drawFS();
  // Independently rendered shipyard cards use unit exposure.
  if (!HAS_FLOAT) setStorageRange(1);
}

export { drawFS, finishScene, resolveSea, sceneStorageRange };
