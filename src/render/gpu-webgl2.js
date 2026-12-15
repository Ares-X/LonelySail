import { reflect } from './wgsl-reflect.js';
import { account, observer, setU, textureBytes, vertexLayout } from './gpu-common.js';

/* The GPU layer of src/render/gpu.js on WebGL2, for devices without WebGPU. The shaders are the same WGSL modules,
   translated to GLSL ES 3.00 by naga at build time (tools/wgsl-glsl.cjs); their uniform blocks keep WGSL's layout, which
   is std140's, so the bytes setU writes are the bytes the GLSL reads. Commands run as they are recorded: a queue write
   lands between the draws around it, where WebGPU puts it before the whole submission, which no caller relies on.
   naga turns clip space and depth into GL's (y negated, z from [0, 1] to [-1, 1]); a target's texel row 0 is then the
   row WebGPU puts there, so offscreen targets, viewports and scissors carry over unchanged. GL tells front from back in
   y-up window coordinates, WebGPU in y-down framebuffer ones, so every front face here is clockwise. The programs that
   draw to the canvas keep WebGPU's clip y (program() takes naga's flip out), so the picture is upright on GL's
   bottom-up default framebuffer; viewports and scissors on the canvas are flipped instead. */
export function webgl2Backend({gl, glsl:shaders, floatTargets}) {
const ext = name => gl.getExtension(name);
const floatLinear = !!ext('OES_texture_float_linear'), anisotropy = ext('EXT_texture_filter_anisotropic');
const parallel = ext('KHR_parallel_shader_compile');
gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
gl.pixelStorei(gl.PACK_ALIGNMENT, 1);

/* ---------------- formats ---------------- */
const F = gl, formats = {
  rgba16float:[F.RGBA16F, F.RGBA, F.HALF_FLOAT], rgba8unorm:[F.RGBA8, F.RGBA, F.UNSIGNED_BYTE], 'rgba8unorm-srgb':[F.SRGB8_ALPHA8, F.RGBA, F.UNSIGNED_BYTE],
  rg8unorm:[F.RG8, F.RG, F.UNSIGNED_BYTE], rg16float:[F.RG16F, F.RG, F.HALF_FLOAT], rgba32float:[F.RGBA32F, F.RGBA, F.FLOAT], r8unorm:[F.R8, F.RED, F.UNSIGNED_BYTE],
  r16float:[F.R16F, F.RED, F.HALF_FLOAT], r32float:[F.R32F, F.RED, F.FLOAT], depth24plus:[F.DEPTH_COMPONENT24, F.DEPTH_COMPONENT, F.UNSIGNED_INT],
  depth32float:[F.DEPTH_COMPONENT32F, F.DEPTH_COMPONENT, F.FLOAT], depth16unorm:[F.DEPTH_COMPONENT16, F.DEPTH_COMPONENT, F.UNSIGNED_SHORT]
};
const isDepth = format => format.startsWith('depth');
// What the GPU stores a target in: 8-bit when it cannot draw into half floats.
const stored = (format, target) => target && !floatTargets && /16float/.test(format) ? 'rgba8unorm' : format;

/* ---------------- samplers ---------------- */
const samplers = new Map();
const wraps = {repeat:F.REPEAT, 'clamp-to-edge':F.CLAMP_TO_EDGE, 'mirror-repeat':F.MIRRORED_REPEAT};
const compares = {never:F.NEVER, less:F.LESS, equal:F.EQUAL, 'less-equal':F.LEQUAL, greater:F.GREATER, 'not-equal':F.NOTEQUAL, 'greater-equal':F.GEQUAL, always:F.ALWAYS};
// WebGPU picks the nearest mip level when a sampler names no mipmap filter, so a mip chain is read here too.
function sampler(descriptor) {
  const key = JSON.stringify(descriptor);
  if (!samplers.has(key)) {
    const s = gl.createSampler(), d = descriptor, linearMag = d.magFilter === 'linear', linearMin = d.minFilter === 'linear';
    if (d.lodMinClamp !== undefined) gl.samplerParameterf(s, gl.TEXTURE_MIN_LOD, d.lodMinClamp);
    gl.samplerParameteri(s, gl.TEXTURE_MAG_FILTER, linearMag ? gl.LINEAR : gl.NEAREST);
    gl.samplerParameteri(s, gl.TEXTURE_MIN_FILTER, d.mipmapFilter === 'linear' ? (linearMin ? gl.LINEAR_MIPMAP_LINEAR : gl.NEAREST_MIPMAP_LINEAR)
      : linearMin ? gl.LINEAR_MIPMAP_NEAREST : gl.NEAREST_MIPMAP_NEAREST);
    for (const [axis, mode] of [[gl.TEXTURE_WRAP_S, d.addressModeU], [gl.TEXTURE_WRAP_T, d.addressModeV], [gl.TEXTURE_WRAP_R, d.addressModeW]])
      gl.samplerParameteri(s, axis, wraps[mode ?? 'clamp-to-edge']);
    if (d.compare) {
      gl.samplerParameteri(s, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
      gl.samplerParameteri(s, gl.TEXTURE_COMPARE_FUNC, compares[d.compare]);
    }
    if (anisotropy && d.maxAnisotropy > 1) gl.samplerParameterf(s, anisotropy.TEXTURE_MAX_ANISOTROPY_EXT, d.maxAnisotropy);
    samplers.set(key, s);
  }
  return samplers.get(key);
}
// GL cannot filter depth read as values, nor 32-bit floats without OES_texture_float_linear: such a texture samples its nearest texel.
function filterFor(format, filter) {
  if (filter.compare || !(isDepth(format) || /32float/.test(format) && !floatLinear)) return filter;
  return {...filter, magFilter:'nearest', minFilter:'nearest', mipmapFilter:'nearest', maxAnisotropy:1};
}

/* ---------------- textures ---------------- */
// view: {texture, level, layer}, an attachment. A multisampled texture is a renderbuffer: drawn into and resolved, never sampled.
function makeTexture({label, size, format, view = '2d', mips = false, samples = 1, filter = {magFilter:'linear', minFilter:'linear'}, target = false}) {
  const levels = mips ? Math.floor(Math.log2(Math.max(size[0], size[1]))) + 1 : 1, kept = stored(format, target);
  const bytes = textureBytes(size, kept, levels, samples, view === '3d');
  observer.sink?.texture(label, size, format, bytes);
  const [internal] = formats[kept], [width, height, depth = 1] = size;
  const texture = {kind:view, levels, layers:depth};
  if (samples > 1) {
    texture.renderbuffer = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, texture.renderbuffer);
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, Math.min(samples, gl.getParameter(gl.MAX_SAMPLES)), internal, width, height);
    texture.destroy = () => gl.deleteRenderbuffer(texture.renderbuffer);
  } else {
    texture.target = view === '3d' ? gl.TEXTURE_3D : view === '2d-array' ? gl.TEXTURE_2D_ARRAY : gl.TEXTURE_2D;
    texture.handle = gl.createTexture();
    gl.bindTexture(texture.target, texture.handle);
    if (texture.target === gl.TEXTURE_2D) gl.texStorage2D(gl.TEXTURE_2D, levels, internal, width, height);
    else gl.texStorage3D(texture.target, levels, internal, width, height, depth);
    texture.destroy = () => { gl.deleteTexture(texture.handle); for (const fbo of texture.fbos ?? []) gl.deleteFramebuffer(fbo); };
  }
  account(texture, 'textures', bytes);
  const made = {texture, format:kept, width, height, levels, sampler:sampler(filterFor(kept, filter))};
  made.view = {texture, level:0, layer:null};
  return made;
}
function textureView(made, {level = 0, layer = null} = {}) {
  return {format:made.format, width:Math.max(1, made.width >> level), height:Math.max(1, made.height >> level), view:{texture:made.texture, level, layer}};
}
// WebGL2 takes half floats only as a Uint16Array: a Float16Array (src/world/shore-propagation.js) is the same bytes.
function writeTexture(made, texels, [width, height, depth = 1], origin = [0, 0, 0]) {
  const {texture} = made, [, layout, type] = formats[made.format];
  const data = type === gl.HALF_FLOAT && !(texels instanceof Uint16Array) ? new Uint16Array(texels.buffer, texels.byteOffset, texels.byteLength >> 1) : texels;
  gl.bindTexture(texture.target, texture.handle);
  if (texture.target === gl.TEXTURE_2D) gl.texSubImage2D(gl.TEXTURE_2D, 0, origin[0], origin[1], width, height, layout, type, data);
  else gl.texSubImage3D(texture.target, 0, ...origin, width, height, depth, layout, type, data);
}
function uploadImage(made, image, layer = 0) {
  const {texture} = made, [, layout, type] = formats[made.format];
  gl.bindTexture(texture.target, texture.handle);
  if (texture.target === gl.TEXTURE_2D) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, layout, type, image);
  else gl.texSubImage3D(texture.target, 0, 0, 0, layer, image.width, image.height, 1, layout, type, image);
}
function generateMips(made) {
  gl.bindTexture(made.texture.target, made.texture.handle);
  gl.generateMipmap(made.texture.target);
}
function watchAllocation(work) {
  work();
  return Promise.resolve(gl.getError() === gl.OUT_OF_MEMORY ? {message:'WebGL2 ran out of memory allocating the scene targets'} : null);
}

/* ---------------- buffers and meshes ---------------- */
const bufferTargets = {vertex:F.ARRAY_BUFFER, index:F.ELEMENT_ARRAY_BUFFER, uniform:F.UNIFORM_BUFFER};
function makeBuffer(data, usage, capacity = data.byteLength) {
  const buffer = {handle:gl.createBuffer(), usage}, size = Math.max(4, Math.ceil(capacity / 4) * 4);
  gl.bindVertexArray(null);
  gl.bindBuffer(bufferTargets[usage], buffer.handle);
  gl.bufferData(bufferTargets[usage], size, gl.DYNAMIC_DRAW);
  buffer.destroy = () => gl.deleteBuffer(buffer.handle);
  account(buffer, 'buffers', size);
  if (data.byteLength) updateBuffer(buffer, data);
  return buffer;
}
// Through the copy target, which takes any buffer and leaves the vertex array's index binding alone.
function updateBuffer(buffer, data, length = data.length, first = 0, at = first) {
  gl.bindBuffer(gl.COPY_WRITE_BUFFER, buffer.handle);
  gl.bufferSubData(gl.COPY_WRITE_BUFFER, at * data.BYTES_PER_ELEMENT, data, first, length);
}
function makeIndex(data) {
  return {buffer:makeBuffer(data, 'index'), format:data instanceof Uint16Array ? 'uint16' : 'uint32', count:data.length};
}
function makeMesh(attributes, index, stream) {
  const shared = index && ArrayBuffer.isView(index) ? makeIndex(index) : index;
  return {...vertexLayout(attributes, stream), buffers:attributes.map(a => a.constant ? {constant:a.constant} : makeBuffer(a.data, 'vertex')),
    index:shared?.buffer ?? null, indexFormat:shared?.format, count:shared?.count ?? 0};
}
// Instance data of one draw, in a buffer that is orphaned each submission.
const stream = {bytes:new Uint8Array(1 << 20), used:0, handle:gl.createBuffer()};
gl.bindBuffer(gl.ARRAY_BUFFER, stream.handle);
gl.bufferData(gl.ARRAY_BUFFER, stream.bytes.length, gl.STREAM_DRAW);
function streamInstances({data, length}) {
  const bytes = length * data.BYTES_PER_ELEMENT;
  if (stream.used + bytes > stream.bytes.length) throw Error('Draw instances exceed the arena');
  const at = stream.used;
  gl.bindBuffer(gl.COPY_WRITE_BUFFER, stream.handle);
  gl.bufferSubData(gl.COPY_WRITE_BUFFER, at, new Uint8Array(data.buffer, data.byteOffset, bytes));
  stream.used += Math.ceil(bytes / 16) * 16;
  return at;
}
const components = format => +(/x(\d)$/.exec(format)?.[1] ?? 1);
// The vertex array of a mesh, remade when one of its buffers is replaced (the ocean's contact patch grows).
function bindMesh(mesh, streamedAt, firstInstance) {
  const current = mesh.buffers.map(b => b.handle ?? b.constant).concat(mesh.index?.handle);
  if (!mesh.vao || mesh.vaoBuffers.some((b, i) => b !== current[i])) {
    if (mesh.vao) gl.deleteVertexArray(mesh.vao);
    mesh.vao = gl.createVertexArray(); mesh.vaoBuffers = current;
    gl.bindVertexArray(mesh.vao);
    mesh.buffers.forEach((buffer, slot) => {
      const {attributes:[a]} = mesh.layouts[slot];
      if (buffer.constant) { gl.disableVertexAttribArray(a.shaderLocation); return; }
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer.handle);
      gl.enableVertexAttribArray(a.shaderLocation);
      gl.vertexAttribPointer(a.shaderLocation, components(a.format), gl.FLOAT, false, 0, 0);
    });
    if (mesh.index) gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.index.handle);
  } else gl.bindVertexArray(mesh.vao);
  // Constant attributes are vertex-array-independent state in GL: set at each draw.
  mesh.buffers.forEach((buffer, slot) => { if (buffer.constant) gl.vertexAttrib4fv(mesh.layouts[slot].attributes[0].shaderLocation, [...buffer.constant, ...[0, 0, 0, 1].slice(buffer.constant.length)]); });
  if (streamedAt !== null) {
    const layout = mesh.layouts[mesh.buffers.length];
    gl.bindBuffer(gl.ARRAY_BUFFER, stream.handle);
    for (const a of layout.attributes) {
      gl.enableVertexAttribArray(a.shaderLocation);
      gl.vertexAttribPointer(a.shaderLocation, components(a.format), gl.FLOAT, false, layout.arrayStride, streamedAt + firstInstance * layout.arrayStride + a.offset);
      gl.vertexAttribDivisor(a.shaderLocation, 1);
    }
  }
}

/* ---------------- programs ---------------- */
// wgsl: {vert, frag, id}. shaders: {modules:{file:glsl}, programs:{id:[vertex file, fragment file]}} (tools/wgsl-glsl.cjs).
// The WGSL still gives the uniform layout and the names.
function program(wgsl, name, {present = false} = {}) {
  const files = shaders.programs[wgsl.id], glsl = files && {vert:shaders.modules[files[0]], frag:shaders.modules[files[1]]}, flipped = 'gl_Position.yz = vec2(-gl_Position.y, gl_Position.z * 2.0 - gl_Position.w);';
  if (!glsl) throw Error(`${name}: no GLSL for shader program ${wgsl.id}`);
  if (present && !glsl.vert.includes(flipped)) throw Error(`${name}: naga's clip-space line not found`);
  const P = {name, present, wgsl, u:{}, blocks:[], named:{}, units:{}, unitCount:0, bound:[], handle:null,
    glsl:present ? {...glsl, vert:glsl.vert.replace(flipped, 'gl_Position.z = gl_Position.z * 2.0 - gl_Position.w;')} : glsl};
  for (const stage of ['vert', 'frag']) for (const b of reflect(wgsl[stage])) {
    const glslName = `_group_${b.group}_binding_${b.binding}_${stage === 'vert' ? 'vs' : 'fs'}`;
    if (b.members && b.type === 'gl_DefaultUniformBlock') {
      const data = new ArrayBuffer(b.size), block = {bytes:new Uint8Array(data), f32:new Float32Array(data), i32:new Int32Array(data), u32:new Uint32Array(data),
        dirty:true, buffer:null, glslName};
      for (const member of b.members) (P.u[member.name] ??= []).push({block, at:member.offset >> 2, layout:member.layout});
      P.blocks.push(block);
    } else if (b.members) (P.named[b.type] ??= []).push({glslName, buffer:null});
    // A draw can bind textures before the program finishes linking.
    else if (b.name.endsWith('_image')) (P.units[b.name.slice(0, -6)] ??= []).push({glslName, unit:P.unitCount++});
  }
  return P;
}
// A program that shares P's uniforms and bindings and draws with other values of its fragment stage's `override`
// constants: naga writes each as a `const bool` line, which tools/wgsl-glsl.cjs checks the rewrite below reproduces
// exactly. The uniform buffers are made by whichever of the programs links first.
function variant(P, name, {fragmentEntry, constants}) {
  if (fragmentEntry) throw Error(`${name}: WebGL2 draws with each module's main entry alone`);
  let frag = P.glsl.frag;
  for (const [key, value] of Object.entries(constants)) {
    const line = new RegExp(`^const bool ${key} = (true|false);$`, 'm');
    if (!line.test(frag)) throw Error(`${name}: no override ${key} in shader program ${P.wgsl.id}`);
    frag = frag.replace(line, `const bool ${key} = ${value ? 'true' : 'false'};`);
  }
  return {...P, name, glsl:{...P.glsl, frag}, handle:null, shaders:null, linked:false};
}
// The GLSL interface block whose instance is `glslName`.
const blockName = (P, glslName) => new RegExp(`uniform (\\w+) \\{ \\w+ ${glslName}; \\}`).exec(P.glsl.vert + P.glsl.frag)[1];
// Programs with the same stages (the vessels' and the harbour's, two shadows) link once and keep their own uniform
// buffers: ANGLE on D3D11 compiles a program's HLSL when it links, and that took FXC half a minute for the vessels (#611).
const linkedStages = new Map();
function compile(P) {
  const key = P.glsl.vert + '\0' + P.glsl.frag, linked = linkedStages.get(key);
  if (linked) { P.handle = linked.handle; P.shaders = linked.shaders; return; }
  const shader = (type, source) => { const s = gl.createShader(type); gl.shaderSource(s, source); gl.compileShader(s); return s; };
  P.shaders = [shader(gl.VERTEX_SHADER, P.glsl.vert), shader(gl.FRAGMENT_SHADER, P.glsl.frag)];
  P.handle = gl.createProgram();
  for (const s of P.shaders) gl.attachShader(P.handle, s);
  gl.linkProgram(P.handle);
  linkedStages.set(key, P);
}
// After linking: the blocks' binding points and the textures' units, set once.
function finishLink(P) {
  if (!gl.getProgramParameter(P.handle, gl.LINK_STATUS)) {
    const logs = P.shaders.map((s, i) => `${['vert', 'frag'][i]}: ${gl.getShaderInfoLog(s)}`).join('\n');
    throw Error(`${P.name}: GLSL program did not link\n${gl.getProgramInfoLog(P.handle)}\n${logs}`);
  }
  for (const s of P.shaders.splice(0)) gl.deleteShader(s);
  gl.useProgram(P.handle);
  let point = 0;
  const bindPoint = place => { place.point = point; gl.uniformBlockBinding(P.handle, gl.getUniformBlockIndex(P.handle, blockName(P, place.glslName)), point++); };
  P.blocks.forEach(bindPoint);
  for (const places of Object.values(P.named)) places.forEach(bindPoint);
  for (const places of Object.values(P.units)) for (const place of places) {
    gl.uniform1i(gl.getUniformLocation(P.handle, place.glslName), place.unit);
  }
  // std140 rounds a block up to 16 bytes, where WGSL's rule leaves a lone f32 at 4: the buffer takes GL's size.
  for (const block of P.blocks) if (!block.buffer) {
    const size = gl.getActiveUniformBlockParameter(P.handle, gl.getUniformBlockIndex(P.handle, blockName(P, block.glslName)), gl.UNIFORM_BLOCK_DATA_SIZE);
    block.buffer = gl.createBuffer();
    gl.bindBuffer(gl.UNIFORM_BUFFER, block.buffer);
    gl.bufferData(gl.UNIFORM_BUFFER, Math.max(size, block.bytes.byteLength), gl.DYNAMIC_DRAW);
  }
  P.firstInstance = gl.getUniformLocation(P.handle, 'naga_vs_first_instance');
  P.linked = true;
}
function bindTexture(P, name, made) {
  for (const place of P.units[name] ?? []) P.bound[place.unit] = made;
}
function bindBlock(P, type, buffer) {
  for (const place of P.named[type] ?? []) place.buffer = buffer;
}
function linkNow(P) {
  if (!P.handle) { console.warn(`${P.name}: program was not prepared; linked on the main thread`); compile(P); }
  finishLink(P);
}
// Links every program the uses name. KHR_parallel_shader_compile lets the driver work while the page keeps drawing the
// cover; without it the links block, one per task.
function preparePipelines(uses, progress) {
  const programs = [...new Set(uses.map(([P]) => P))].filter(P => !P.linked);
  const weight = P => P.wgsl.vert.length + P.wgsl.frag.length, all = programs.reduce((sum, P) => sum + weight(P), 0) || 1;
  let done = 0, finished = 0;
  for (const P of programs) if (!P.handle) compile(P);
  const ready = P => !parallel || gl.getProgramParameter(P.handle, parallel.COMPLETION_STATUS_KHR);
  return Promise.all(programs.map(P => new Promise((resolve, reject) => {
    const poll = () => {
      if (P.linked) return resolve();
      if (!ready(P)) return setTimeout(poll, 16);
      try { finishLink(P); } catch (error) { return reject(error); }
      finished += weight(P);
      progress?.(++done, programs.length, finished / all);
      resolve();
    };
    setTimeout(poll);
  }))).then(() => { if (!programs.length) progress?.(0, 0, 1); });
}

/* ---------------- state ---------------- */
const factors = {zero:F.ZERO, one:F.ONE, src:F.SRC_COLOR, 'one-minus-src':F.ONE_MINUS_SRC_COLOR, 'src-alpha':F.SRC_ALPHA, 'one-minus-src-alpha':F.ONE_MINUS_SRC_ALPHA,
  dst:F.DST_COLOR, 'one-minus-dst':F.ONE_MINUS_DST_COLOR, 'dst-alpha':F.DST_ALPHA, 'one-minus-dst-alpha':F.ONE_MINUS_DST_ALPHA};
const operations = {add:F.FUNC_ADD, subtract:F.FUNC_SUBTRACT, 'reverse-subtract':F.FUNC_REVERSE_SUBTRACT, min:F.MIN, max:F.MAX};
let appliedState = null;
gl.frontFace(gl.CW);
function applyState(state) {
  if (appliedState === state) return;
  appliedState = state;
  if (state.depth) { gl.enable(gl.DEPTH_TEST); gl.depthFunc(compares[state.depth]); } else gl.disable(gl.DEPTH_TEST);
  gl.depthMask(state.write);
  if (state.blend) {
    const {color, alpha} = state.blend;
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(factors[color.srcFactor], factors[color.dstFactor], factors[alpha.srcFactor], factors[alpha.dstFactor]);
    gl.blendEquationSeparate(operations[color.operation ?? 'add'], operations[alpha.operation ?? 'add']);
  } else gl.disable(gl.BLEND);
  if (state.cull === 'none') gl.disable(gl.CULL_FACE); else { gl.enable(gl.CULL_FACE); gl.cullFace(state.cull === 'front' ? gl.FRONT : gl.BACK); }
  if (state.bias.constant || state.bias.slope) { gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(state.bias.slope, state.bias.constant); }
  else gl.disable(gl.POLYGON_OFFSET_FILL);
  const m = state.colorMask;
  gl.colorMask(!!(m & 1), !!(m & 2), !!(m & 4), !!(m & 8));
}

/* ---------------- targets and passes ---------------- */
let target = null, passOptions = null;
const attachment = (view, point) => {
  const {texture, level, layer} = view;
  if (texture.renderbuffer) gl.framebufferRenderbuffer(gl.FRAMEBUFFER, point, gl.RENDERBUFFER, texture.renderbuffer);
  else if (layer === null) gl.framebufferTexture2D(gl.FRAMEBUFFER, point, gl.TEXTURE_2D, texture.handle, level);
  else gl.framebufferTextureLayer(gl.FRAMEBUFFER, point, texture.handle, level, layer);
};
// A framebuffer per target, kept on it, and deleted with the textures it draws into.
function framebuffer(to) {
  if (to.canvas) return null;
  if (!to.fbo) {
    to.fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, to.fbo);
    to.views.forEach((view, i) => attachment(view, gl.COLOR_ATTACHMENT0 + i));
    if (to.depthView) attachment(to.depthView, gl.DEPTH_ATTACHMENT);
    gl.drawBuffers(to.views.map((_, i) => gl.COLOR_ATTACHMENT0 + i));
    for (const view of [...to.views, to.depthView].filter(Boolean)) (view.texture.fbos ??= []).push(to.fbo);
  }
  return to.fbo;
}
// A texture as a single-attachment framebuffer to read from or resolve into.
function textureFramebuffer(made) {
  made.texture.readFbo ??= framebuffer({views:isDepth(made.format) ? [] : [made.view], depthView:isDepth(made.format) ? made.view : null});
  return made.texture.readFbo;
}
const canvasTarget = {colorFormats:['rgba8unorm'], depthFormat:null, samples:1, key:'canvas', views:[], depthView:null, canvas:true};
const flip = ([x, y, w, h]) => [x, gl.drawingBufferHeight - y - h, w, h];
function beginPass(to, {clear, depth, resolve, keepColor = true, keepDepth = true, label, scissor, viewport} = {}) {
  // The same account of the pass as the WebGPU backend gives the telemetry's frame graph.
  const samples = to.samples;
  observer.sink?.pass(label, {colour:to.views.map(() => ({samples, loadOp:clear ? 'clear' : 'load', storeOp:keepColor ? 'store' : 'discard', resolve:!!resolve})),
    depth:to.depthView ? {samples, loadOp:depth === undefined ? 'load' : 'clear', storeOp:keepDepth ? 'store' : 'discard'} : null});
  target = to; passOptions = {resolve, keepColor, keepDepth}; observer.pass = to;
  gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer(to));
  const width = to.canvas ? gl.drawingBufferWidth : to.width, height = to.canvas ? gl.drawingBufferHeight : to.height;
  gl.viewport(...(viewport ? (to.canvas ? flip(viewport) : viewport) : [0, 0, width, height]));
  if (scissor) { gl.enable(gl.SCISSOR_TEST); gl.scissor(...(to.canvas ? flip(scissor) : scissor)); } else gl.disable(gl.SCISSOR_TEST);
  if (clear) {
    gl.colorMask(true, true, true, true); appliedState = null;
    if (to.canvas) { gl.clearColor(...clear); gl.clear(gl.COLOR_BUFFER_BIT); }
    else to.views.forEach((_, i) => gl.clearBufferfv(gl.COLOR, i, clear));
  }
  if (depth !== undefined && to.depthView) { gl.depthMask(true); appliedState = null; gl.clearBufferfv(gl.DEPTH, 0, [depth]); }
}
function endPass() {
  const {resolve, keepColor, keepDepth} = passOptions, to = target;
  if (resolve) {
    // Made before binding: making a framebuffer binds it for reading and drawing.
    const into = textureFramebuffer(resolve);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, to.fbo);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, into);
    gl.disable(gl.SCISSOR_TEST);
    gl.blitFramebuffer(0, 0, to.width, to.height, 0, 0, resolve.width, resolve.height, gl.COLOR_BUFFER_BIT, gl.NEAREST);
  }
  if (!to.canvas && (!keepColor || !keepDepth && to.depthView)) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, to.fbo);
    gl.invalidateFramebuffer(gl.FRAMEBUFFER, [...(keepColor ? [] : to.views.map((_, i) => gl.COLOR_ATTACHMENT0 + i)), ...(keepDepth || !to.depthView ? [] : [gl.DEPTH_ATTACHMENT])]);
  }
  target = passOptions = null;
}
// blitFramebuffer(DEPTH_BUFFER_BIT): the multisampled depth into a single-sample one.
function resolveDepth(from, to) {
  const read = textureFramebuffer(from), into = textureFramebuffer(to);
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, read);
  gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, into);
  gl.disable(gl.SCISSOR_TEST);
  gl.blitFramebuffer(0, 0, from.width, from.height, 0, 0, to.width, to.height, gl.DEPTH_BUFFER_BIT, gl.NEAREST);
}
function readPixels(made) {
  const pixels = new Uint8Array(made.width * made.height * 4);
  gl.bindFramebuffer(gl.FRAMEBUFFER, textureFramebuffer(made));
  gl.readPixels(0, 0, made.width, made.height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
  return Promise.resolve(pixels);
}

/* ---------------- occlusion ---------------- */
const query = gl.createQuery();
function beginOcclusion() { gl.beginQuery(gl.ANY_SAMPLES_PASSED_CONSERVATIVE, query); }
// GL answers no sooner than the next task, and only once the GPU has finished the draws.
function endOcclusion() {
  gl.endQuery(gl.ANY_SAMPLES_PASSED_CONSERVATIVE);
  return new Promise(resolve => {
    const poll = () => gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE) ? resolve(!!gl.getQueryParameter(query, gl.QUERY_RESULT)) : setTimeout(poll, 4);
    setTimeout(poll);
  });
}

/* ---------------- draws ---------------- */
const topologies = {'triangle-list':F.TRIANGLES, 'triangle-strip':F.TRIANGLE_STRIP, 'line-list':F.LINES, 'line-strip':F.LINE_STRIP, 'point-list':F.POINTS};
// On an uncached visit startup gives a full program a stand-in (src/render/startup.js, #611): its lean variant, drawn in
// its place until it compiles, then over it on the lean share of the pixels (lean-dissolve.wgsl). Every state these
// programs draw with tests depth less-equal or equal, so the lean pixels replace the full ones; the one that blends, the
// sky's sharp layer, the lean sky draws the same, so the full sky draws it alone.
function draw(P, ...args) {
  const stand = P.standIn;
  if (!stand) return drawProgram(P, ...args);
  const share = stand.share(), [, state] = args;
  setU(P, 'uLeanShare', share);
  if (share < 1) drawProgram(P, ...args);
  if (share === 1 || !state.blend) drawProgram(stand.lean, ...args);
}
function drawProgram(P, mesh, state, first = 0, count = mesh.count, instances = 1, streamed = null, firstInstance = 0) {
  observer.sink?.draw(count, instances, mesh.topology);
  if (!P.linked) linkNow(P);
  gl.useProgram(P.handle);
  applyState(state);
  for (const block of P.blocks) {
    gl.bindBufferBase(gl.UNIFORM_BUFFER, block.point, block.buffer);
    if (block.dirty) { gl.bufferSubData(gl.UNIFORM_BUFFER, 0, block.bytes); block.dirty = false; }
  }
  for (const places of Object.values(P.named)) for (const place of places) {
    if (!place.buffer) throw Error(`${P.name}: uniform block not bound`);
    gl.bindBufferBase(gl.UNIFORM_BUFFER, place.point, place.buffer.handle);
  }
  if (Object.keys(P.bound).length !== P.unitCount) throw Error(`${P.name}: ${P.unitCount - Object.keys(P.bound).length} texture binding(s) not set`);
  P.bound.forEach((made, unit) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(made.texture.target, made.texture.handle);
    gl.bindSampler(unit, made.sampler);
  });
  if (P.firstInstance) gl.uniform1ui(P.firstInstance, firstInstance);
  bindMesh(mesh, streamed ? streamInstances(streamed) : null, firstInstance);
  const mode = topologies[mesh.topology ?? 'triangle-list'];
  if (mesh.index) gl.drawElementsInstanced(mode, count, mesh.indexFormat === 'uint16' ? gl.UNSIGNED_SHORT : gl.UNSIGNED_INT, first * (mesh.indexFormat === 'uint16' ? 2 : 4), instances);
  else gl.drawArraysInstanced(mode, first, count, instances);
}

/* ---------------- submissions ---------------- */
function beginCommands() {
  stream.used = 0;
  gl.bindBuffer(gl.ARRAY_BUFFER, stream.handle);
  gl.bufferData(gl.ARRAY_BUFFER, stream.bytes.length, gl.STREAM_DRAW);
}
function submitCommands() { gl.flush(); }
function withCommands(work) { beginCommands(); work(); submitCommands(); }
// GL deletes an object once the draws that use it have finished.
function destroyAfterSubmit(resource) { resource.destroy(); }

return {
  beginCommands, beginOcclusion, beginPass, bindBlock, bindTexture, canTimeFrames:false, canvasTarget, destroyAfterSubmit, draw, endOcclusion, endPass,
  generateMips, makeBuffer, makeIndex, makeMesh, makeTexture, preparePipelines, program, readPixels, resolveDepth, sampler, submitCommands, textureView,
  timeNextFrame() { throw Error('WebGL2 has no GPU timestamps here'); }, updateBuffer, uploadImage, utilitiesReady:Promise.resolve(), variant,
  watchAllocation, withCommands, writeTexture
};
}
