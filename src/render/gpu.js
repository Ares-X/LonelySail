import { canvasContext, canvasFormat, device } from './context.js';

/* ---------------- WGSL reflection ---------------- */
// Sizes and offsets follow WGSL's own rules, which is how the translated modules read their uniform blocks.
function typeLayout(type, structs) {
  let m;
  if (/^[fiu]32$/.test(type)) return {align:4, size:4, scalar:type, count:1};
  if ((m = /^vec([234])<([fiu]32)>$/.exec(type))) return {align:m[1] === '2' ? 8 : 16, size:4 * m[1], scalar:m[2], count:+m[1]};
  if ((m = /^mat([234])x([234])<f32>$/.exec(type))) {
    const column = typeLayout(`vec${m[2]}<f32>`), stride = Math.ceil(column.size / column.align) * column.align;
    return {align:column.align, size:stride * m[1], scalar:'f32', count:+m[2], columns:+m[1], stride};
  }
  if ((m = /^array<(.+), (\d+)>$/.exec(type))) {
    const element = typeLayout(m[1], structs), stride = Math.ceil(element.size / element.align) * element.align;
    return {align:element.align, size:stride * m[2], scalar:element.scalar, element, length:+m[2], stride};
  }
  // An array element the translation padded to a 16-byte stride (tools/webgpu/translate.cjs): a vec4 in a struct
  // named after the element it stands for, whose value fills the leading components.
  if ((m = /^Padded_(?:(vec2)_)?([fiu]32)$/.exec(type))) return {...typeLayout(m[1] ? `${m[1]}<${m[2]}>` : m[2]), align:16, size:16};
  // A struct: its members in order, at 16-byte alignment, which is what a uniform buffer asks of a struct (and of the
  // member that follows it). Three's lights are arrays of these.
  if (structs[type]) {
    let offset = 0;
    const fields = structs[type].split('\n').map(line => {
      const [, name, memberType] = /^\s*(\w+): (.+),$/.exec(line), layout = typeLayout(memberType, structs);
      offset = Math.ceil(offset / layout.align) * layout.align;
      const field = {name, layout, offset};
      offset += layout.size;
      return field;
    });
    return {align:16, size:Math.ceil(offset / 16) * 16, fields};
  }
  throw Error('WGSL uniform type not handled: ' + type);
}
// A struct member, or each element of an array of structs, becomes one uniform per field under the dotted name WebGL
// reported: "directionalLights[0].direction". Fields that are structs or arrays of structs expand in turn.
function flatten({name, layout, offset}) {
  if (layout.fields) return layout.fields.flatMap(field => flatten({name:`${name}.${field.name}`, layout:field.layout, offset:offset + field.offset}));
  if (layout.element?.fields) return Array.from({length:layout.length}, (_, i) => flatten({name:`${name}[${i}]`, layout:layout.element, offset:offset + i * layout.stride})).flat();
  return [{name, layout, offset}];
}
// The resource declarations of one module: uniform blocks with their members, textures, samplers.
function reflect(code) {
  const structs = {}, bindings = [];
  for (const m of code.matchAll(/^struct (\w+) \{\n([\s\S]*?)\n\}/gm)) structs[m[1]] = m[2];
  for (const m of code.matchAll(/@group\((\d+)\) @binding\((\d+)\)\s+var(<uniform>)? (\w+): ([^;]+);/g)) {
    const entry = {group:+m[1], binding:+m[2], name:m[4], type:m[5]};
    if (m[3]) {
      let offset = 0, align = 1;
      entry.members = structs[entry.type].split('\n').map(line => {
        const [, name, type] = /^\s*(\w+): (.+),$/.exec(line), layout = typeLayout(type, structs);
        offset = Math.ceil(offset / layout.align) * layout.align;
        const member = {name:name.replace(/(\d)_$/, '$1'), layout, offset}; // naga appends "_" to names ending in a digit
        offset += layout.size; align = Math.max(align, layout.align);
        return member;
      }).flatMap(flatten);
      entry.size = Math.ceil(offset / align) * align;
    }
    bindings.push(entry);
  }
  return bindings;
}

/* ---------------- commands ---------------- */
// Uniform values of every draw in one submission, copied to the GPU together.
const uniformAlign = device.limits.minUniformBufferOffsetAlignment;
const arena = {bytes:new Uint8Array(1 << 20), used:0, epoch:0,
  buffer:device.createBuffer({label:'draw uniforms', size:1 << 20, usage:GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST})};
// Instance data that changes between the draws of one submission has the same problem as uniforms (a queue write lands
// before every command of the submission), and the same answer: each draw's data takes its own range of this arena.
const instanceArena = {bytes:new Uint8Array(1 << 20), used:0,
  buffer:device.createBuffer({label:'draw instances', size:1 << 20, usage:GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST})};
let encoder = null, pass = null, target = null;
// An occlusion query: whether any sample of the draws between beginOcclusion and endOcclusion passed the depth test.
const occlusion = {set:device.createQuerySet({type:'occlusion', count:1}), waiting:null, read:null,
  resolved:device.createBuffer({label:'occlusion result', size:8, usage:GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC})};
function beginCommands() {
  encoder = device.createCommandEncoder();
  arena.used = 0; arena.epoch++; instanceArena.used = 0;
  if (timeRequest) { frameTiming = {labels:[], ...timeRequest}; timeRequest = null; }
}
// Work done outside a frame (an asset's textures, mip levels included): its own commands, submitted at once,
// without taking a pending frame timing.
function withCommands(work) {
  const timed = timeRequest;
  timeRequest = null;
  beginCommands();
  work();
  submitCommands();
  timeRequest = timed;
}
// A buffer or texture let go while a frame is recorded (a model unloaded when the boat leaves its harbour) may already be
// used by that frame's commands, and a submission that uses a destroyed resource is invalid: it is destroyed after the submit.
const retired = [];
function destroyAfterSubmit(resource) {
  if (encoder) retired.push(resource);
  else resource.destroy();
}
function submitCommands() {
  if (arena.used) device.queue.writeBuffer(arena.buffer, 0, arena.bytes, 0, arena.used);
  if (instanceArena.used) device.queue.writeBuffer(instanceArena.buffer, 0, instanceArena.bytes, 0, instanceArena.used);
  const read = frameTiming && resolveTimes(frameTiming);
  device.queue.submit([encoder.finish()]);
  encoder = null;
  for (const resource of retired.splice(0)) resource.destroy();
  if (occlusion.read) readOcclusion(occlusion.read, occlusion.waiting);
  occlusion.read = occlusion.waiting = null;
  if (read) readTimes(read, frameTiming.labels).then(frameTiming.resolve, frameTiming.reject);
  frameTiming = null;
}

async function readOcclusion(read, resolve) {
  await read.mapAsync(GPUMapMode.READ);
  const passed = new BigUint64Array(read.getMappedRange())[0] > 0n;
  read.destroy();
  resolve(passed);
}

/* ---------------- GPU timing ---------------- */
// A timestamp can only be written at the boundary of a pass, so a timed frame gives every pass two slots of
// one query set: its start and its end, each slot written once. That includes the utility passes below
// (mip levels, depth resolve), which are passes of the frame like any other and carry their own labels; the
// frame's GPU time is the end of its last pass minus the start of its first, so a gap between passes counts
// and no pass can fall outside it. Timestamps are u64 nanoseconds. Chrome rounds them to 100 µs.
const MAX_TIMED_PASSES = 128;
const canTimeFrames = device.features.has('timestamp-query');
const timeQueries = canTimeFrames ? {
  set:device.createQuerySet({type:'timestamp', count:2 * MAX_TIMED_PASSES}),
  resolved:device.createBuffer({label:'frame timestamps', size:16 * MAX_TIMED_PASSES, usage:GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC})
} : null;
let timeRequest = null; // {promise, resolve, reject}: the next submission is timed
let frameTiming = null; // the same plus the labels of the passes begun so far, while a timed submission is open
// Resolves with {seconds, passes:[{label, seconds}]} once the timestamps of the next frame have been read back. Askers
// that want the same frame (the quality controller, the telemetry panel) share one request, so one frame is timed once.
function timeNextFrame() {
  if (!canTimeFrames) throw Error('This device has no timestamp-query feature');
  if (timeRequest) return timeRequest.promise;
  const request = {};
  request.promise = new Promise((resolve, reject) => { request.resolve = resolve; request.reject = reject; });
  timeRequest = request;
  return request.promise;
}
// The telemetry panel's view of what is submitted: pass(label, descriptor, samples), draw(count, instances, topology), texture(label, size, format, bytes).
// null unless the panel is on, so a frame without it costs one comparison per call.
let sink = null;
function observeGpu(observer) { sink = observer; }
// samples: the sample count of the attachments, for the telemetry's account of the frame graph.
function beginRenderPass(descriptor, label, samples = 1) {
  sink?.pass(label, descriptor, samples);
  if (frameTiming) {
    const slot = frameTiming.labels.length * 2;
    if (!label) throw Error('A pass of a timed frame needs a label');
    if (slot >= 2 * MAX_TIMED_PASSES) throw Error(`A timed frame has more than ${MAX_TIMED_PASSES} passes`);
    frameTiming.labels.push(label);
    descriptor.timestampWrites = {querySet:timeQueries.set, beginningOfPassWriteIndex:slot, endOfPassWriteIndex:slot + 1};
  }
  return encoder.beginRenderPass({label, ...descriptor});
}
// Call before finishing the encoder: resolves the timestamps and copies them to a buffer to read after the submission.
function resolveTimes({labels}) {
  if (!labels.length) throw Error('A frame asked to be timed drew no passes');
  const bytes = labels.length * 16, read = device.createBuffer({label:'frame timestamps read', size:bytes, usage:GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST});
  encoder.resolveQuerySet(timeQueries.set, 0, labels.length * 2, timeQueries.resolved, 0);
  encoder.copyBufferToBuffer(timeQueries.resolved, 0, read, 0, bytes);
  return read;
}
async function readTimes(read, labels) {
  await read.mapAsync(GPUMapMode.READ);
  const t = new BigUint64Array(read.getMappedRange().slice(0)), seconds = (from, to) => Number(t[to] - t[from]) * 1e-9;
  read.destroy();
  return {seconds:seconds(0, t.length - 1), passes:labels.map((label, i) => ({label, seconds:seconds(2 * i, 2 * i + 1)}))};
}

/* ---------------- programs ---------------- */
const emptyLayout = device.createBindGroupLayout({entries:[]}), emptyGroup = device.createBindGroup({layout:emptyLayout, entries:[]});
const textureKinds = {
  'texture_2d<f32>':['float', '2d'], 'texture_2d_array<f32>':['float', '2d-array'], 'texture_3d<f32>':['float', '3d'],
  'texture_depth_2d':['depth', '2d'], 'texture_depth_2d_array':['depth', '2d-array'], 'texture_depth_multisampled_2d':['depth', '2d']
};
// wgsl: {vert, frag}. Vertex resources sit in bind group 0, fragment resources in group 1.
// unfilterable: samplers that read a depth texture without comparing.
function program(wgsl, name, {unfilterable = [], present = false} = {}) {
  const P = {name, present, wgsl, u:{}, groups:[], modules:{}, pipelines:new Map()};
  for (const stage of ['vert', 'frag']) {
    const visibility = stage === 'vert' ? GPUShaderStage.VERTEX : GPUShaderStage.FRAGMENT, entries = [];
    const group = {slots:{}, blocks:{}, block:null, resources:[], bound:null};
    P.modules[stage] = device.createShaderModule({label:name + '.' + stage, code:wgsl[stage]});
    for (const b of reflect(wgsl[stage])) {
      if (b.members && b.type === 'gl_DefaultUniformBlock') {
        const data = new ArrayBuffer(b.size);
        group.block = {bytes:new Uint8Array(data), f32:new Float32Array(data), i32:new Int32Array(data), u32:new Uint32Array(data), dirty:true, epoch:-1, offset:0};
        for (const member of b.members) (P.u[member.name] ??= []).push({block:group.block, at:member.offset >> 2, layout:member.layout});
        entries.push({binding:b.binding, visibility, buffer:{type:'uniform', hasDynamicOffset:true, minBindingSize:b.size}});
        group.resources[b.binding] = {buffer:arena.buffer, size:b.size};
      } else if (b.members) {
        entries.push({binding:b.binding, visibility, buffer:{type:'uniform', minBindingSize:b.size}});
        group.blocks[b.type] = b.binding;
      } else {
        const [, uniform, part] = /^(\w+)_(sampler|image)$/.exec(b.name), slot = group.slots[uniform] ??= {}, plain = unfilterable.includes(uniform);
        slot[part] = b.binding;
        if (part === 'sampler') entries.push({binding:b.binding, visibility, sampler:{type:b.type === 'sampler_comparison' ? 'comparison' : plain ? 'non-filtering' : 'filtering'}});
        else {
          const [sampleType, viewDimension] = textureKinds[b.type];
          entries.push({binding:b.binding, visibility, texture:{sampleType:plain ? 'unfilterable-float' : sampleType, viewDimension}});
        }
      }
    }
    group.count = entries.length;
    group.layout = entries.length ? device.createBindGroupLayout({label:name + '.' + stage, entries}) : emptyLayout;
    P.groups.push(group);
  }
  P.layout = device.createPipelineLayout({bindGroupLayouts:P.groups.map(group => group.layout)});
  return P;
}
// Uniform setter by name. Arrays take a flat list of their elements; a shorter list sets the leading elements.
function setU(P, name, v) {
  const places = P.u[name];
  if (!places) return;
  for (const {block, at, layout} of places) {
    const view = layout.scalar === 'f32' ? block.f32 : layout.scalar === 'i32' ? block.i32 : block.u32;
    block.dirty = true;
    if (typeof v === 'number') view[at] = v;
    else if (layout.element) {
      const n = layout.element.count * (layout.element.columns ?? 1), step = layout.stride >> 2, count = Math.min(layout.length, Math.floor(v.length / n));
      if (step === n) for (let i = 0; i < count * n; i++) view[at + i] = v[i];
      else for (let i = 0; i < count; i++) for (let c = 0; c < n; c++) view[at + i * step + c] = v[i * n + c];
    } else if (layout.columns) {
      const step = layout.stride >> 2;
      for (let column = 0; column < layout.columns; column++) for (let row = 0; row < layout.count; row++) view[at + column * step + row] = v[column * layout.count + row];
    } else for (let c = 0; c < layout.count; c++) view[at + c] = v[c];
  }
}
// A texture carries its own sampler, as a WebGL texture carried its filtering.
function bindTexture(P, name, texture) {
  for (const group of P.groups) {
    const slot = group.slots[name];
    if (!slot || group.resources[slot.image] === texture.view) continue;
    group.resources[slot.image] = texture.view; group.bound = null;
    if ('sampler' in slot) group.resources[slot.sampler] = texture.sampler; // a texture only read by textureLoad has none
  }
}
// A named uniform block ("WindPatches") with a buffer of its own.
function bindBlock(P, type, buffer) {
  for (const group of P.groups) if (type in group.blocks) { group.resources[group.blocks[type]] = {buffer}; group.bound = null; }
}
function bindGroup(P, group) {
  if (!group.count) return emptyGroup;
  if (!group.bound) {
    const entries = [];
    group.resources.forEach((resource, binding) => entries.push({binding, resource}));
    if (entries.length !== group.count) throw Error(`${P.name}: ${group.count - entries.length} texture or block binding(s) not set`);
    group.bound = device.createBindGroup({label:P.name, layout:group.layout, entries});
  }
  return group.bound;
}
// The arena offset of a block's current values in this submission.
function uniformOffset(block) {
  if (block.dirty || block.epoch !== arena.epoch) {
    if (arena.used + block.bytes.length > arena.bytes.length) throw Error('Draw uniforms exceed the arena');
    arena.bytes.set(block.bytes, arena.used);
    block.offset = arena.used; block.epoch = arena.epoch; block.dirty = false;
    arena.used = Math.ceil((arena.used + block.bytes.length) / uniformAlign) * uniformAlign;
  }
  return block.offset;
}

/* ---------------- memory ledger ---------------- */
// The textures and buffers alive now, counted at creation and at destroy(), whether or not the telemetry panel is on, so its
// report shows what was made before it opened. Sizes are estimates: the driver pads and compresses as it likes.
const gpuMemory = {textures:0, textureBytes:0, unknownTextures:0, buffers:0, bufferBytes:0};
// Bytes a texel takes. A format not listed has its textures counted and their size left unknown.
const texelBytes = {rgba16float:8, rgba8unorm:4, 'rgba8unorm-srgb':4, rg8unorm:2, rg16float:4, rgba32float:16, r8unorm:1, r16float:2,
  r32float:4, bgra8unorm:4, depth24plus:4, depth32float:4, depth16unorm:2};
function textureBytes(size, format, levels, samples, volume) {
  const bytes = texelBytes[format];
  if (!bytes) return null;
  let texels = 0;
  for (let level = 0; level < levels; level++) {
    const depth = size[2] ?? 1;
    texels += Math.max(1, size[0] >> level) * Math.max(1, size[1] >> level) * (volume ? Math.max(1, depth >> level) : depth);
  }
  return texels * bytes * samples;
}
function account(resource, kind, bytes) {
  const sign = amount => {
    gpuMemory[kind] += amount;
    if (bytes === null) gpuMemory.unknownTextures += amount;
    else gpuMemory[kind === 'textures' ? 'textureBytes' : 'bufferBytes'] += amount * bytes;
  };
  sign(1);
  const destroy = resource.destroy.bind(resource);
  let alive = true;
  resource.destroy = () => { if (alive) { alive = false; sign(-1); } destroy(); };
}

/* ---------------- textures ---------------- */
const samplers = new Map();
function sampler(descriptor) {
  const key = JSON.stringify(descriptor);
  if (!samplers.has(key)) samplers.set(key, device.createSampler(descriptor));
  return samplers.get(key);
}
const linear = {magFilter:'linear', minFilter:'linear'}, trilinear = {...linear, mipmapFilter:'linear'};
const repeat = {addressModeU:'repeat', addressModeV:'repeat', addressModeW:'repeat'};
// size: [width, height] or [width, height, layers|depth]. view: '2d' | '2d-array' | '3d'.
// mips: true for a full chain. filter: sampler descriptor. target: can be drawn into, and when it
// has one sample, copied out of (the comparison and capture tools read targets back).
function makeTexture({label, size, format, view = '2d', mips = false, samples = 1, filter = linear, target = false}) {
  const levels = mips ? Math.floor(Math.log2(Math.max(size[0], size[1]))) + 1 : 1;
  const bytes = textureBytes(size, format, levels, samples, view === '3d');
  sink?.texture(label, size, format, bytes);
  const texture = device.createTexture({label, size, format, dimension:view === '3d' ? '3d' : '2d', mipLevelCount:levels, sampleCount:samples,
    usage:GPUTextureUsage.TEXTURE_BINDING | (samples > 1 ? 0 : GPUTextureUsage.COPY_DST) | (target ? GPUTextureUsage.RENDER_ATTACHMENT : 0) |
      (target && samples === 1 ? GPUTextureUsage.COPY_SRC : 0)});
  account(texture, 'textures', bytes);
  return {texture, format, width:size[0], height:size[1], levels, view:texture.createView({dimension:view}), sampler:sampler(filter)};
}
function writeTexture(texture, data, [width, height, depth = 1], origin = [0, 0, 0]) {
  device.queue.writeTexture({texture:texture.texture, origin}, data, {bytesPerRow:data.byteLength / (height * depth), rowsPerImage:height}, [width, height, depth]);
}

/* ---------------- targets, passes, draws ---------------- */
// What a pipeline needs to know of its target.
function targetFormat(colorFormats, depthFormat = null, samples = 1) {
  return {colorFormats, depthFormat, samples, key:[colorFormats, depthFormat, samples].join()};
}
// colour and depth: textures, or {format, view} for one layer or level of a texture. width, height: the pixel size of
// the attachments, which point sprites need (drawPoints); a {format, view} attachment must carry its own.
function makeTarget({color = [], depth = null, samples = 1}) {
  const {width, height} = color[0] ?? depth;
  return {...targetFormat(color.map(c => c.format), depth?.format, samples), views:color.map(c => c.view), depthView:depth?.view ?? null, width, height};
}
// The canvas hands out a new texture every frame.
const canvasTarget = {...targetFormat([canvasFormat]), views:[() => canvasContext.getCurrentTexture().createView()], depthView:null};
// clear: colour to clear to, otherwise the attachment is loaded. depth: likewise. resolve: single-sample texture
// that receives the multisampled colour when the pass ends. keepColor, keepDepth: false discards the attachment's contents when the
// pass ends, so a multisampled attachment that is resolved or not read again is never written to memory (a tile-based GPU keeps it
// on chip). scissor: [x, y, width, height] in pixels. viewport: the same,
// where the pass's triangles land (GL's viewport; rows count as the target's own, which the offscreen vertex stage keeps from the bottom).
// occlusion: the pass may hold one occlusion query. label: names the pass in GPU timings and validation messages.
function beginPass(to, {clear, depth, resolve, keepColor = true, keepDepth = true, label, scissor, viewport, occlusion:queried = false} = {}) {
  target = to;
  pass = beginRenderPass({
    occlusionQuerySet:queried ? occlusion.set : undefined,
    colorAttachments:to.views.map(view => ({view:typeof view === 'function' ? view() : view, resolveTarget:resolve?.view,
      loadOp:clear ? 'clear' : 'load', clearValue:clear, storeOp:keepColor ? 'store' : 'discard'})),
    depthStencilAttachment:to.depthView ? {view:to.depthView, depthLoadOp:depth === undefined ? 'load' : 'clear', depthClearValue:depth, depthStoreOp:keepDepth ? 'store' : 'discard'} : undefined
  }, label, to.samples);
  if (scissor) pass.setScissorRect(...scissor);
  if (viewport) pass.setViewport(...viewport, 0, 1);
}
function endPass() {
  pass.end(); pass = null; target = null;
  if (occlusion.waiting) {
    occlusion.read = device.createBuffer({label:'occlusion read', size:8, usage:GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST});
    encoder.resolveQuerySet(occlusion.set, 0, 1, occlusion.resolved, 0);
    encoder.copyBufferToBuffer(occlusion.resolved, 0, occlusion.read, 0, 8);
  }
}
function beginOcclusion() { pass.beginOcclusionQuery(0); }
// Resolves with whether any sample passed, after the submission that holds the pass has finished.
function endOcclusion() {
  pass.endOcclusionQuery();
  return new Promise(resolve => { occlusion.waiting = resolve; });
}

// depth: comparison, or null to ignore depth. write: store the fragment's depth. blend: GPUBlendState.
// bias: {constant, slope}, WebGL's polygonOffset(slope, constant).
// colorMask: GPUColorWrite bits that reach the colour targets; 0 for a depth-only draw into a target that has colour.
function renderState({depth = null, write = false, blend, cull = 'none', bias = {constant:0, slope:0}, colorMask = GPUColorWrite.ALL} = {}) {
  return Object.freeze({depth, write, blend, cull, bias, colorMask, key:JSON.stringify([depth, write, blend, cull, bias, colorMask])});
}
const State = {
  overlay:renderState(), opaque:renderState({depth:'less-equal', write:true}), behind:renderState({depth:'less-equal'}),
  // Premultiplied alpha over what is drawn, without writing depth: the rigging.
  blended:renderState({depth:'less-equal', blend:{color:{srcFactor:'one', dstFactor:'one-minus-src-alpha'}, alpha:{srcFactor:'one', dstFactor:'one-minus-src-alpha'}}}),
  // Light sprites over the scene, behind what is in front of them: additive and depth-tested, writing no depth.
  additiveTested:renderState({depth:'less-equal', blend:{color:{srcFactor:'one', dstFactor:'one'}, alpha:{srcFactor:'one', dstFactor:'one'}}}),
  // A volume drawn as the faces of its box that point away from (main view) or toward (mirror) the eye: the sleeper in the fog.
  blendedCullFront:renderState({depth:'less-equal', cull:'front', blend:{color:{srcFactor:'one', dstFactor:'one-minus-src-alpha'}, alpha:{srcFactor:'one', dstFactor:'one-minus-src-alpha'}}}),
  blendedCullBack:renderState({depth:'less-equal', cull:'back', blend:{color:{srcFactor:'one', dstFactor:'one-minus-src-alpha'}, alpha:{srcFactor:'one', dstFactor:'one-minus-src-alpha'}}}),
  // The view sky's full-resolution layer over its half-resolution rest, weighted by the alpha that left (sky.frag), which it
  // sets back to one: the scene's alpha is the distance to the eye, and the sky's is one.
  skySharp:renderState({depth:'less-equal', blend:{color:{srcFactor:'dst-alpha', dstFactor:'one'}, alpha:{srcFactor:'one', dstFactor:'zero'}}}),
  // Lightning in the main view adds its light and leaves alpha as it was.
  lightning:renderState({depth:'less-equal', blend:{color:{srcFactor:'one', dstFactor:'one'}, alpha:{srcFactor:'zero', dstFactor:'one'}}}),
  // Depth test only, nothing written: what an occlusion query counts.
  probe:renderState({depth:'less-equal', colorMask:0}),
  additive:renderState({blend:{color:{srcFactor:'one', dstFactor:'one'}, alpha:{srcFactor:'one', dstFactor:'one'}}}),
  // Casters into a shadow map: polygonOffset(1.5, 2).
  caster:renderState({depth:'less-equal', write:true, bias:{constant:2, slope:1.5}}),
  // The land: its depth first (no colour), and the relief patches, which cull the back face.
  depthOnly:renderState({depth:'less-equal', write:true, colorMask:0}),
  opaqueCulled:renderState({depth:'less-equal', write:true, cull:'back'}),
  depthOnlyCulled:renderState({depth:'less-equal', write:true, cull:'back', colorMask:0}),
  // The reef apparition's box, like the sleeper's but writing depth.
  blendedCullFrontWritten:renderState({depth:'less-equal', write:true, cull:'front', blend:{color:{srcFactor:'one', dstFactor:'one-minus-src-alpha'}, alpha:{srcFactor:'one', dstFactor:'one-minus-src-alpha'}}}),
  blendedCullBackWritten:renderState({depth:'less-equal', write:true, cull:'back', blend:{color:{srcFactor:'one', dstFactor:'one-minus-src-alpha'}, alpha:{srcFactor:'one', dstFactor:'one-minus-src-alpha'}}}),
  // The part of a floe below the water: only what lies behind the water's depth, blended by its alpha, nothing written.
  submerged:renderState({depth:'greater', blend:{color:{srcFactor:'src-alpha', dstFactor:'one-minus-src-alpha'}, alpha:{srcFactor:'src-alpha', dstFactor:'one-minus-src-alpha'}}}),
};
function pipelineDescriptor(P, to, mesh, state) {
  return {
    label:P.name, layout:P.layout,
    vertex:{module:P.modules.vert, entryPoint:'main', buffers:mesh.layouts},
    fragment:{module:P.modules.frag, entryPoint:'main', targets:to.colorFormats.map(format => ({format, blend:state.blend, writeMask:state.colorMask}))},
    // The translated vertex stages negate clip Y for every target but the canvas, which mirrors the winding.
    primitive:{topology:mesh.topology ?? 'triangle-list', frontFace:P.present ? 'ccw' : 'cw', cullMode:state.cull},
    depthStencil:to.depthFormat ? {format:to.depthFormat, depthWriteEnabled:state.write, depthCompare:state.depth ?? 'always',
      depthBias:state.bias.constant, depthBiasSlopeScale:state.bias.slope} : undefined,
    multisample:{count:to.samples}
  };
}
const pipelineKey = (to, mesh, state) => to.key + '|' + mesh.key + '|' + state.key;
// P.pipelines: target key → mesh key → state key → the pipeline, or the promise of it while it compiles. Each level is keyed
// by a string its object already carries, so a draw finds its pipeline without building a key.
function pipelineEntries(P, to, mesh) {
  let byMesh = P.pipelines.get(to.key);
  if (!byMesh) P.pipelines.set(to.key, byMesh = new Map());
  let byState = byMesh.get(mesh.key);
  if (!byState) byMesh.set(mesh.key, byState = new Map());
  return byState;
}
// Off the main thread. Returns the pipeline, or a promise of it.
function compilePipeline(P, to, mesh, state) {
  const entries = pipelineEntries(P, to, mesh);
  let entry = entries.get(state.key);
  if (!entry) {
    entry = device.createRenderPipelineAsync(pipelineDescriptor(P, to, mesh, state)).then(pipeline => {
      // A draw that could not wait may have compiled it meanwhile; either serves.
      if (!(entries.get(state.key) instanceof GPURenderPipeline)) entries.set(state.key, pipeline);
      return pipeline;
    }, async error => { throw await pipelineFailure(P, pipelineKey(to, mesh, state), error); });
    entries.set(state.key, entry);
  }
  return entry;
}
// A module with WGSL errors does not throw when created; its pipeline is what gets rejected, and the
// rejection can carry an empty message. The reasons are in the modules' compilation messages.
async function pipelineFailure(P, key, error) {
  const lines = [`${P.name}: pipeline ${key} was rejected`, `${error.name} reason=${error.reason} message=${error.message}`];
  for (const stage of ['vert', 'frag']) {
    const source = P.wgsl[stage].split('\n');
    for (const m of (await P.modules[stage].getCompilationInfo()).messages.filter(m => m.type === 'error').slice(0, 6)) {
      lines.push(`${P.name}.${stage} ${m.lineNum}:${m.linePos} ${m.message}`, '    ' + source[m.lineNum - 1]);
    }
  }
  return Error(lines.join('\n'));
}
// Compile ahead of the first frame, off the main thread. uses: [program, target, mesh, state].
// A table can name one pipeline twice (the tier without multisampling has no separate multisampled target): it compiles once.
// progress(done, total, fraction): fraction weighs each pipeline by its shader source, as the large ones finish last.
function preparePipelines(uses, progress) {
  const weight = ([P]) => P.wgsl.vert.length + P.wgsl.frag.length;
  const all = uses.reduce((sum, use) => sum + weight(use), 0);
  let done = 0, finished = 0;
  return Promise.all(uses.map(async use => {
    const [P, to, mesh, state] = use;
    await compilePipeline(P, to, mesh, state);
    finished += weight(use);
    progress?.(++done, uses.length, finished / all);
  }));
}
// A draw whose pipeline was not prepared compiles it on the main thread, which stalls the frame. It is not skipped instead:
// one-time draws (the baked sea textures, mip chains) would stay wrong. The warning names what the preparation lists miss.
function compileNow(P, to, mesh, state) {
  console.warn(`${P.name}: pipeline ${pipelineKey(to, mesh, state)} was not prepared; compiled on the main thread`);
  const pipeline = device.createRenderPipeline(pipelineDescriptor(P, to, mesh, state));
  pipelineEntries(P, to, mesh).set(state.key, pipeline);
  return pipeline;
}
// streamed: {data, length}, the first `length` elements of a typed array, for a mesh made with instance attributes
// (makeMesh's third argument); it is read by this draw only. Instance i reads element i of it, firstInstance included.
function draw(P, mesh, state, first = 0, count = mesh.count, instances = 1, streamed = null, firstInstance = 0) {
  sink?.draw(count, instances, mesh.topology);
  let pipeline = P.pipelines.get(target.key)?.get(mesh.key)?.get(state.key);
  if (!(pipeline instanceof GPURenderPipeline)) pipeline = compileNow(P, target, mesh, state);
  pass.setPipeline(pipeline);
  P.groups.forEach((group, index) => pass.setBindGroup(index, bindGroup(P, group), group.block ? [uniformOffset(group.block)] : []));
  mesh.buffers.forEach((buffer, slot) => pass.setVertexBuffer(slot, buffer));
  if (streamed) pass.setVertexBuffer(mesh.buffers.length, instanceArena.buffer, streamInstances(streamed));
  if (mesh.index) {
    pass.setIndexBuffer(mesh.index, mesh.indexFormat);
    pass.drawIndexed(count, instances, first);
  } else pass.draw(count, instances, first, firstInstance);
}
// Point sprites: points [first, first + count) as instanced quads, six corners each (tools/webgpu/translate.cjs). The
// point's index is the instance index, so `streamed` holds the elements from 0 up to first + count.
function drawPoints(P, points, state, first, count, streamed) {
  setU(P, 'uPointPixel', [1 / target.width, 1 / target.height]);
  draw(P, points, state, 0, 6, count, streamed, first);
}
// An instanced draw of points, which has no attributes: `count` points in each of `instances`, six corners a point.
function drawPointInstances(P, state, count, instances) {
  setU(P, 'uPointPixel', [1 / target.width, 1 / target.height]);
  draw(P, fullscreen, state, 0, 6 * count, instances);
}

function streamInstances({data, length}) {
  const bytes = length * data.BYTES_PER_ELEMENT;
  if (instanceArena.used + bytes > instanceArena.bytes.length) throw Error('Draw instances exceed the arena');
  instanceArena.bytes.set(new Uint8Array(data.buffer, data.byteOffset, bytes), instanceArena.used);
  const at = instanceArena.used;
  instanceArena.used += bytes;
  return at;
}

/* ---------------- meshes ---------------- */
const paddedSize = bytes => Math.max(4, Math.ceil(bytes / 4) * 4);
function makeBuffer(data, usage, capacity = data.byteLength) {
  const buffer = device.createBuffer({size:paddedSize(capacity), usage:usage | GPUBufferUsage.COPY_DST});
  account(buffer, 'buffers', paddedSize(capacity));
  if (data.byteLength) updateBuffer(buffer, data);
  return buffer;
}
// Refresh `length` elements of a buffer from the same offset of its CPU copy;
// `at` places them elsewhere in the buffer. Runs of 16-bit indices must cover whole 32-bit words.
function updateBuffer(buffer, data, length = data.length, first = 0, at = first) {
  device.queue.writeBuffer(buffer, at * data.BYTES_PER_ELEMENT, data, first, length);
}
// One float buffer per attribute {loc, size, data}, and an optional 16- or 32-bit index list.
// {loc, size, constant:[…]} is WebGL's constant attribute: every vertex reads the same values from one shared buffer.
// stream: [{loc, size}] float attributes of one interleaved buffer that advances per instance, read from `draw`'s `streamed`.
function vertexLayout(attributes, stream = []) {
  const format = size => size === 1 ? 'float32' : 'float32x' + size;
  const layouts = attributes.map(a => ({arrayStride:a.constant ? 0 : 4 * a.size, attributes:[{shaderLocation:a.loc, offset:0, format:format(a.size)}]}));
  if (stream.length) {
    let offset = 0;
    const interleaved = stream.map(a => { const attribute = {shaderLocation:a.loc, offset, format:format(a.size)}; offset += 4 * a.size; return attribute; });
    layouts.push({arrayStride:offset, stepMode:'instance', attributes:interleaved});
  }
  return {layouts, key:JSON.stringify(layouts)};
}
const constants = new Map();
function constantBuffer(values) {
  const key = values.join();
  if (!constants.has(key)) constants.set(key, makeBuffer(new Float32Array(values), GPUBufferUsage.VERTEX));
  return constants.get(key);
}
// An index list that several meshes share: {buffer, format, count}.
function makeIndex(data) {
  return {buffer:makeBuffer(data, GPUBufferUsage.INDEX), format:data instanceof Uint16Array ? 'uint16' : 'uint32', count:data.length};
}
// index: a typed array, or a makeIndex result to share.
function makeMesh(attributes, index, stream) {
  const shared = index && ArrayBuffer.isView(index) ? makeIndex(index) : index;
  return {...vertexLayout(attributes, stream), buffers:attributes.map(a => a.constant ? constantBuffer(a.constant) : makeBuffer(a.data, GPUBufferUsage.VERTEX)),
    index:shared?.buffer ?? null, indexFormat:shared?.format, count:shared?.count ?? 0};
}
// The full-screen triangle takes its corners from the vertex index.
const fullscreen = {buffers:[], layouts:[], index:null, count:3, key:'fullscreen'};
// A quad as a triangle strip of four vertices, which the shader places from the vertex index; one instance per quad.
const stripQuad = {buffers:[], layouts:[], index:null, count:4, key:'strip', topology:'triangle-strip'};
function drawFS(P, state = State.overlay) { draw(P, fullscreen, state); }

// readPixels: copy a single-sample texture (made with target:true) into a buffer that can be mapped for reading. Call
// between beginCommands and submitCommands, outside a pass. bytesPerRow is a multiple of 256.
function copyTextureToBuffer(texture, buffer, bytesPerRow) {
  encoder.copyTextureToBuffer({texture:texture.texture}, {buffer, bytesPerRow}, [texture.width, texture.height]);
}

/* ---------------- helpers WebGL had built in ---------------- */
const utilityVertex = `@vertex fn main(@builtin(vertex_index) i: u32) -> @builtin(position) vec4<f32> {
  return vec4<f32>(f32((i << 1u) & 2u) * 2.0 - 1.0, f32(i & 2u) * 2.0 - 1.0, 0.0, 1.0);
}`;
const utility = (label, fragment) => {
  const P = {name:label, present:true, groups:[], pipelines:new Map(), wgsl:{vert:utilityVertex, frag:fragment},
    modules:{vert:device.createShaderModule({label, code:utilityVertex}), frag:device.createShaderModule({label, code:fragment})}};
  return P;
};
// generateMipmap: each level is the 2×2 average of the one above it, taken as one bilinear sample
// between the four texels — the filter arithmetic of the GPU, as WebGL's own mip generation used.
// The sample sits at the level's own normalised coordinate, so a source of odd size (the level halves
// rounding down) is stretched over the whole level, as it is there; for even sizes this is the 2×2 average.
const mipShader = utility('mip level', `@group(0) @binding(0) var source: texture_2d<f32>;
@group(0) @binding(1) var bilinear: sampler;
@fragment fn main(@builtin(position) at: vec4<f32>) -> @location(0) vec4<f32> {
  return textureSampleLevel(source, bilinear, at.xy / vec2<f32>(max(textureDimensions(source) / 2u, vec2<u32>(1u))), 0.0);
}`);
const mipDescriptor = format => ({fragment:{module:mipShader.modules.frag, entryPoint:'main', targets:[{format}]}});
const depthDescriptor = format => ({fragment:{module:depthShader.modules.frag, entryPoint:'main', targets:[]},
  depthStencil:{format, depthWriteEnabled:true, depthCompare:'always'}});
const utilityDescriptor = (P, descriptor) => ({label:P.name, layout:'auto', vertex:{module:P.modules.vert, entryPoint:'main'}, primitive:{topology:'triangle-list'}, ...descriptor});
function utilityPipeline(P, descriptor, key) {
  if (!P.pipelines.has(key)) {
    console.warn(`${P.name}: pipeline for ${key} was not prepared; compiled on the main thread`);
    P.pipelines.set(key, device.createRenderPipeline(utilityDescriptor(P, descriptor)));
  }
  return P.pipelines.get(key);
}
// Call between beginCommands and submitCommands, outside a pass.
// label names its passes in GPU timings. The views and bind groups of each step are kept on the texture.
function generateMips(texture, label) {
  if (!texture.mipSteps) {
    const pipeline = utilityPipeline(mipShader, mipDescriptor(texture.format), texture.format);
    texture.mipSteps = [];
    for (let level = 1; level < texture.levels; level++) for (let layer = 0; layer < texture.texture.depthOrArrayLayers; layer++) {
      const slice = baseMipLevel => texture.texture.createView({dimension:'2d', baseMipLevel, mipLevelCount:1, baseArrayLayer:layer, arrayLayerCount:1});
      texture.mipSteps.push({pipeline, to:slice(level),
        group:device.createBindGroup({layout:pipeline.getBindGroupLayout(0), entries:[{binding:0, resource:slice(level - 1)}, {binding:1, resource:sampler(linear)}]})});
    }
  }
  for (const {pipeline, to, group} of texture.mipSteps) {
    const mip = beginRenderPass({colorAttachments:[{view:to, loadOp:'clear', storeOp:'store'}]}, label);
    mip.setPipeline(pipeline);
    mip.setBindGroup(0, group);
    mip.draw(3); mip.end();
  }
}
// blitFramebuffer(DEPTH_BUFFER_BIT) from a multisampled depth buffer: WebGPU resolves colour only.
const depthShader = utility('depth resolve', `@group(0) @binding(0) var source: texture_depth_multisampled_2d;
@fragment fn main(@builtin(position) at: vec4<f32>) -> @builtin(frag_depth) f32 { return textureLoad(source, vec2<i32>(at.xy), 0); }`);
// Compiled off the main thread as soon as this module loads: the mip levels of the formats mip chains are made in (scene
// colour, baked and loaded 8-bit textures) and the depth resolve of scene depth. A format not listed compiles at its first
// use, on the main thread; it is still made there, because a skipped mip chain or depth resolve would stay wrong.
const utilitiesReady = Promise.all([
  ...['rgba16float', 'rgba8unorm', 'rgba8unorm-srgb'].map(format => [mipShader, format, mipDescriptor(format)]),
  ...['depth24plus'].map(format => [depthShader, format, depthDescriptor(format)])
].map(async ([P, format, descriptor]) => {
  const pipeline = await device.createRenderPipelineAsync(utilityDescriptor(P, descriptor))
    .catch(async error => { throw await pipelineFailure(P, format, error); });
  if (!P.pipelines.has(format)) P.pipelines.set(format, pipeline);
}));
// The bind group is kept on the source texture.
function resolveDepth(from, to) {
  const pipeline = utilityPipeline(depthShader, depthDescriptor(to.format), to.format);
  from.resolveGroup ??= device.createBindGroup({layout:pipeline.getBindGroupLayout(0), entries:[{binding:0, resource:from.view}]});
  const resolve = beginRenderPass({colorAttachments:[], depthStencilAttachment:{view:to.view, depthLoadOp:'clear', depthClearValue:1, depthStoreOp:'store'}}, 'depth resolve');
  resolve.setPipeline(pipeline);
  resolve.setBindGroup(0, from.resolveGroup);
  resolve.draw(3); resolve.end();
}

export {
  State, beginCommands, beginOcclusion, beginPass, bindBlock, bindTexture, canTimeFrames, canvasTarget, destroyAfterSubmit, draw, drawFS, drawPointInstances, drawPoints, endOcclusion, endPass, fullscreen, generateMips, linear, makeBuffer,
  makeIndex, makeMesh, makeTarget, makeTexture, observeGpu, preparePipelines, program, renderState, repeat, resolveDepth, sampler, setU, stripQuad, submitCommands, targetFormat,
  gpuMemory, timeNextFrame, trilinear, updateBuffer, utilitiesReady, vertexLayout, withCommands, writeTexture,
  copyTextureToBuffer
};
