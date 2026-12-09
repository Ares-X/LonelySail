import { COLOR_FORMAT, COLOR_STORAGE, HAS_FLOAT, colorStorageBinding, gl } from './context.js';
import { haltVoyage } from '../startup/runtime-status.js';
import { PREC } from '../shaders/sky.js';

let startupPrograms=[];
function finishProgramQueue(){startupPrograms=null;}
function compile(type, source) {
  const shader=gl.createShader(type);
  gl.shaderSource(shader,source);
  gl.compileShader(shader);
  return shader;
}
function loadUniformLocations(p, uniforms={}) {
  const count = gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);
  for (let i=0;i<count;i++) {
    const info = gl.getActiveUniform(p,i);
    uniforms[info.name.replace(/\[0\]$/,'')] = gl.getUniformLocation(p,info.name);
  }
  return uniforms;
}
function program(vs, fs, name, queue=startupPrograms) {
  const p=gl.createProgram(), u={};
  const vertex=compile(gl.VERTEX_SHADER,vs), fragment=compile(gl.FRAGMENT_SHADER,fs);
  gl.attachShader(p,vertex); gl.attachShader(p,fragment); gl.linkProgram(p);
  function finish() {
    if (!gl.getProgramParameter(p,gl.LINK_STATUS)) {
      for (const [shader,stage] of [[vertex,'.vs'],[fragment,'.fs']]) {
        if (gl.getShaderParameter(shader,gl.COMPILE_STATUS)) continue;
        const log=gl.getShaderInfoLog(shader), match=/0:(\d+)/.exec(log);
        const lines=gl.getShaderSource(shader).split('\n'), line=match?Number(match[1]):0;
        const first=Math.max(0,line-3), context=line?lines.slice(first,line+2).map((text,i)=>(first+i+1)+': '+text).join('\n'):'';
        throw new Error('Shader '+name+stage+':\n'+log+'\n'+context);
      }
      throw new Error('Link '+name+': '+gl.getProgramInfoLog(p));
    }
    if (!HAS_FLOAT && fs.includes(COLOR_STORAGE))
      gl.uniformBlockBinding(p,gl.getUniformBlockIndex(p,'ColorStorage'),colorStorageBinding);
    loadUniformLocations(p,u);
    gl.detachShader(p,vertex); gl.deleteShader(vertex);
    gl.detachShader(p,fragment); gl.deleteShader(fragment);
  }
  if (queue) queue.push({p,finish}); else finish();
  return {p,u};
}
// All scene layers share one linear exposure before the hardware sRGB write.
// Leaving alpha in its original units preserves coverage and premultiplied blending.
function sceneFragmentSource(fs) {
  if (!HAS_FLOAT) {
    fs = fs.replace(PREC, PREC + COLOR_STORAGE + '#define main shadeScene\n')
      + '\n#undef main\nvoid main(){shadeScene();o.rgb*=storageScale.x;}';
  }
  return fs;
}
function sceneProgram(vs, fs, name, queue=startupPrograms) {
  return program(vs,sceneFragmentSource(fs),name,queue);
}
// generic uniform setter by value shape
function setU(prog, name, v) {
  const loc = prog.u[name]; if (loc == null) return;
  if (typeof v === 'number') gl.uniform1f(loc, v);
  else if (v.length === 2) gl.uniform2fv(loc, v);
  else if (v.length === 3) gl.uniform3fv(loc, v);
  else if (v.length === 4) gl.uniform4fv(loc, v);
  else if (v.length === 16) gl.uniformMatrix4fv(loc, false, v);
  else gl.uniform4fv(loc, v);
}
function makeVAO(attribs, index, sharedIndex) {
  const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
  const bufs = {};
  attribs.forEach(a => {
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, a.data, a.usage || gl.STATIC_DRAW);
    gl.enableVertexAttribArray(a.loc); gl.vertexAttribPointer(a.loc, a.size, gl.FLOAT, false, 0, 0);
    bufs[a.loc] = b;
  });
  const ib = sharedIndex || (index && gl.createBuffer()) || null;
  if (ib) gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
  if (index) gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  return { vao, bufs, ib };
}
// Refresh `length` elements of a vertex buffer from the same offset of its CPU copy.
function updateBuffer(buffer, data, length=data.length, first=0) {
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferSubData(gl.ARRAY_BUFFER, first*data.BYTES_PER_ELEMENT, data, first, length);
}
// One interleaved buffer of vec4 slots that advances once per instance.
function instanceBuffer(vao, first, slots, data, usage=gl.DYNAMIC_DRAW) {
  const buffer = gl.createBuffer();
  gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  if (data) gl.bufferData(gl.ARRAY_BUFFER, data, usage);
  for (let i=0;i<slots;i++) {
    gl.enableVertexAttribArray(first+i); gl.vertexAttribPointer(first+i, 4, gl.FLOAT, false, slots*16, i*16);
    gl.vertexAttribDivisor(first+i, 1);
  }
  gl.bindVertexArray(null);
  return buffer;
}
function makeTex(w, h, color) {
  const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texImage2D(gl.TEXTURE_2D,0,color ? COLOR_FORMAT : gl.RGBA8,w,h,0,gl.RGBA,
    color && HAS_FLOAT ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE,null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return t;
}
// Validate after all of a target's attachments and draw buffers are in place.
function checkFBO(label, recoverable=false) {
  const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
  if (status === gl.FRAMEBUFFER_COMPLETE || gl.isContextLost()) return true;
  const error = new Error(label + ' · framebuffer status 0x' + status.toString(16));
  if (recoverable) { console.warn(error.message); return false; }
  haltVoyage('无法创建「' + label + '」画面。请刷新页面或更新显卡驱动。', error.stack);
  throw error;
}
function makeFBO(tex, label) {
  const f = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, f);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  if (label) checkFBO(label);
  return f;
}

export {
  checkFBO, finishProgramQueue, instanceBuffer, loadUniformLocations, makeFBO, makeTex, makeVAO, program,
  sceneFragmentSource, sceneProgram, setU, startupPrograms, updateBuffer
};
