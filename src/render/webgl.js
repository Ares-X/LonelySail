/* ---------------- GL helpers ---------------- */
const spectatorMode = document.documentElement.hasAttribute('data-observer');
const canvas = document.getElementById('c');
// Depth lives on the scene and shadow targets; the final canvas pass only writes colour.
const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
if (!gl) { showError('需要支持 WebGL2 的浏览器（Chrome / Edge / Firefox / Safari 15+）。'); throw new Error('no webgl2'); }
let runtimeHalted = false;
function haltVoyage(message, details, retry) {
  runtimeHalted = true;
  // A context can be lost before the audio subsystem has finished initializing.
  try { Snd.ctx?.suspend().catch(error => console.warn('audio suspend', error)); } catch {}
  showError(message, details, retry);
}
let graphicsRetryURL, graphicsRestarting=false, pendingVoyageWrites;
async function restartGraphics() {
  if (graphicsRestarting) return;
  graphicsRestarting=true;
  const reload=()=>{
    if (graphicsRetryURL && graphicsRetryURL!==location.href) location.replace(graphicsRetryURL);
    else location.reload();
  };
  if (pendingVoyageWrites) {
    const notice=setTimeout(()=>{
      showError('航簿仍在保存。可以继续等候，或从上次写入的进度重新启航。',undefined,reload);
    },3000);
    await pendingVoyageWrites;
    clearTimeout(notice);
  }
  reload();
}
canvas.addEventListener('webglcontextlost', event => {
  event.preventDefault();
  if (spectatorMode) { haltVoyage('观景画面已中断。'); return; }
  // Remember the first failure before any reload, including a manual browser refresh.
  try { sessionStorage.setItem(graphicsRecoveryKey,'1'); }
  catch {
    const url=new URL(location.href);
    url.searchParams.set('graphics','safe');
    graphicsRetryURL=url.href;
    try { history.replaceState(history.state,'',url); } catch {}
  }
  savePendingDeparture();
  const savedPosition=window.GAME && saveGraphicsVoyage();
  for (const dialog of document.querySelectorAll('dialog[open]')) dialog.close();
  const message=graphicsRecoveryMode ? '显卡再次中断了画面，航行已暂停。' :
    '显卡中断了画面，图形恢复后会自动重启一次。';
  const restartAt=savedPosition ? '低显存模式将从刚才的船位续航。' : '重新启航会打开当前航线。';
  haltVoyage(message+restartAt+' 已写入航簿的进度会保留。',undefined,restartGraphics);
});
// Only the first failure can restart the page automatically. Repeated resets
// on an unstable driver leave the message and a user-controlled retry in place.
canvas.addEventListener('webglcontextrestored', () => { if (!spectatorMode && !graphicsRecoveryMode) restartGraphics(); });
const HAS_FLOAT = !!gl.getExtension('EXT_color_buffer_float');
gl.getExtension('OES_texture_float_linear');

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
let startupPrograms=[];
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
