import { preparedVoyageContext, showError } from '../startup/cover-state.js';

/* ---------------- GL helpers ---------------- */
const canvas = document.getElementById('c');
// Depth lives on the scene and shadow targets; the final canvas pass only writes colour.
// The separate watch-only page has no previous voyage to recover.
const gl = preparedVoyageContext?.() ?? canvas.getContext('webgl2', {
  antialias:false,alpha:false,depth:false,powerPreference:'high-performance',preserveDrawingBuffer:false
});
if (!gl) { showError('当前无法建立 WebGL 2 图形上下文。请检查浏览器的硬件加速和显卡状态后刷新。'); throw new Error('no webgl2'); }
// Check the optional ocean draw path before queued GPU work can block the query.
const oceanMultiDraw=gl.getExtension('WEBGL_multi_draw');
const HAS_FLOAT = !!gl.getExtension('EXT_color_buffer_float');
gl.getExtension('OES_texture_float_linear');
// Read the coast's filtering limit while nothing is queued. A capability query waits
// for the GL work already submitted, so it must not sit behind the startup uploads.
const anisotropy=gl.getExtension('EXT_texture_filter_anisotropic');
const coastAnisotropy=anisotropy ? Object.freeze({
  pname: anisotropy.TEXTURE_MAX_ANISOTROPY_EXT,
  level: Math.min(4,gl.getParameter(anisotropy.MAX_TEXTURE_MAX_ANISOTROPY_EXT))
}) : null;

const COLOR_FORMAT = HAS_FLOAT ? gl.RGBA16F : gl.SRGB8_ALPHA8;
const COLOR_FORMAT_NAME = HAS_FLOAT ? 'RGBA16F' : 'SRGB8_ALPHA8';
const COLOR_STORAGE = HAS_FLOAT ? '' : 'layout(std140) uniform ColorStorage { vec3 storageScale; };\n';
const colorStorageBinding = 5, colorStorage = HAS_FLOAT ? null : gl.createBuffer();
// RGB write scale, scene read scale, cached sky read scale, then std140 padding.
const storageScale = new Float32Array([1,1,1,0]);
if (colorStorage) {
  gl.bindBuffer(gl.UNIFORM_BUFFER,colorStorage);
  gl.bufferData(gl.UNIFORM_BUFFER,storageScale,gl.DYNAMIC_DRAW);
  gl.bindBufferBase(gl.UNIFORM_BUFFER,colorStorageBinding,colorStorage);
  gl.bindBuffer(gl.UNIFORM_BUFFER,null);
}
function setStorageRange(range, skyRange=storageScale[2]) {
  if (storageScale[1] === range && storageScale[2] === skyRange) return;
  storageScale[0] = 1/range; storageScale[1] = range; storageScale[2] = skyRange;
  gl.bindBuffer(gl.UNIFORM_BUFFER,colorStorage);
  gl.bufferSubData(gl.UNIFORM_BUFFER,0,storageScale);
  gl.bindBuffer(gl.UNIFORM_BUFFER,null);
}

// Submit the startup programs together so the driver can compile while the CPU builds the world.
const parallelCompile=gl.getExtension('KHR_parallel_shader_compile');

export {
  COLOR_FORMAT, COLOR_FORMAT_NAME, COLOR_STORAGE, HAS_FLOAT, canvas, coastAnisotropy, colorStorageBinding, gl,
  oceanMultiDraw, parallelCompile, setStorageRange, storageScale
};
