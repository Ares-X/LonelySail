import { gl } from './context.js';
import { RT } from './targets.js';

// The water never samples the mirrored scene sharper than the blur its
// roughness and light already impose. Once that blur reaches a whole mip
// level, the mirrored scene is drawn into the half-size target instead.
const MirrorView = { fbo:null, tex:null, w:0, h:0, level:0 };

// blurLevels: the constant mip bias the ocean adds to every mirror sample.
// Hysteresis keeps the size from flickering while the weather drifts.
function beginMirror(blurLevels) {
  const half = RT.mirrorHalf && blurLevels > (MirrorView.level ? .88 : 1.12);
  MirrorView.level = +half;
  MirrorView.fbo = half ? RT.mirrorHalf.fbo : RT.mirrorFBO; MirrorView.tex = half ? RT.mirrorHalf.tex : RT.mirrorTex;
  MirrorView.w = half ? RT.mirrorHalf.w : RT.mirrorW; MirrorView.h = half ? RT.mirrorHalf.h : RT.mirrorH;
  gl.bindFramebuffer(gl.FRAMEBUFFER, MirrorView.fbo); gl.viewport(0, 0, MirrorView.w, MirrorView.h);
}

function finishMirror() {
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.activeTexture(gl.TEXTURE8); gl.bindTexture(gl.TEXTURE_2D, MirrorView.tex); gl.generateMipmap(gl.TEXTURE_2D);
}

export { MirrorView, beginMirror, finishMirror };
