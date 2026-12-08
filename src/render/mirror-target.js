import { gl } from './context.js';
import { RT } from './targets.js';
import { checkFBO } from './webgl.js';

// The water never samples the mirrored scene sharper than the blur its
// roughness and light already impose. Render into that mip level directly
// and make it the texture's base level, so the ocean shader's textureSize
// and textureLod stay in the same units without a second allocation.
const MirrorView = { fbo:null, w:0, h:0, level:0 };
let levelFBOs = [], levelTex = null;

function levelFramebuffer(level) {
  if (levelTex !== RT.mirrorTex) {
    for (const fbo of levelFBOs) if (fbo && fbo !== RT.mirrorFBO) gl.deleteFramebuffer(fbo);
    levelFBOs = [RT.mirrorFBO]; levelTex = RT.mirrorTex;
  }
  if (levelFBOs[level] !== undefined) return levelFBOs[level];
  // Mip levels exist only after the first mipmap generation of this texture.
  gl.activeTexture(gl.TEXTURE8); gl.bindTexture(gl.TEXTURE_2D, RT.mirrorTex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_BASE_LEVEL, 0); gl.generateMipmap(gl.TEXTURE_2D);
  let fbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, RT.mirrorTex, level);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, RT.mirrorDepth);
  if (!checkFBO('水面倒影 ' + level, true)) { gl.deleteFramebuffer(fbo); fbo = null; }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return levelFBOs[level] = fbo;
}

// blurLevels: the constant mip bias the ocean adds to every mirror sample.
// Hysteresis keeps the level from flickering while the weather drifts.
function beginMirror(blurLevels) {
  let level = MirrorView.level;
  if (blurLevels > level + 1.12 || blurLevels < level - .12) level = Math.floor(blurLevels);
  level = Math.max(0, Math.min(2, level));
  while (level > 0 && (Math.min(RT.mirrorW, RT.mirrorH) >> level < 48 || !levelFramebuffer(level))) level--;
  MirrorView.level = level;
  MirrorView.fbo = level ? levelFramebuffer(level) : RT.mirrorFBO;
  MirrorView.w = Math.max(1, RT.mirrorW >> level); MirrorView.h = Math.max(1, RT.mirrorH >> level);
  gl.bindFramebuffer(gl.FRAMEBUFFER, MirrorView.fbo); gl.viewport(0, 0, MirrorView.w, MirrorView.h);
}

function finishMirror() {
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.activeTexture(gl.TEXTURE8); gl.bindTexture(gl.TEXTURE_2D, RT.mirrorTex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_BASE_LEVEL, MirrorView.level);
  gl.generateMipmap(gl.TEXTURE_2D);
}

export { MirrorView, beginMirror, finishMirror };
