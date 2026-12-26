import { reflect } from './wgsl-reflect.js';
import { account, linear, observer, targetFormat, textureBytes, vertexLayout } from './gpu-common.js';

// A sample can be lost without making the submission a render fault.
export class FrameTimingUnavailable extends Error {}

// The GPU layer of src/render/gpu.js on WebGPU.
export function webgpuBackend(device, canvasContext, canvasFormat, webkitEngine) {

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
  // Starting a new encoder must not keep the query indices of an abandoned submission.
  if (frameTiming) frameTiming.reject(new FrameTimingUnavailable('A timed frame was not submitted'));
  frameTiming = null;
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
const retired = [], afterSubmit = [];
function destroyAfterSubmit(resource) {
  if (encoder) retired.push(resource);
  else resource.destroy();
}
function submitCommands() {
  if (arena.used) device.queue.writeBuffer(arena.buffer, 0, arena.bytes, 0, arena.used);
  if (instanceArena.used) device.queue.writeBuffer(instanceArena.buffer, 0, instanceArena.bytes, 0, instanceArena.used);
  const timing = frameTiming, read = timing && resolveTimes(timing);
  device.queue.submit([encoder.finish()]);
  encoder = null;
  for (const resource of retired.splice(0)) resource.destroy();
  for (const then of afterSubmit.splice(0)) then();
  if (occlusion.read) readOcclusion(occlusion.read, occlusion.waiting);
  occlusion.read = occlusion.waiting = null;
  frameTiming = null;
  if (read) readTimes(read, timing.labels).then(timing.resolve, timing.reject);
}

async function readOcclusion(read, resolve) {
  await read.mapAsync(GPUMapMode.READ);
  const passed = new BigUint64Array(read.getMappedRange())[0] > 0n;
  read.destroy();
  resolve(passed);
}

/* ---------------- GPU timing ---------------- */
// A timestamp can only be written at the boundary of a pass, so a timed frame gives every pass two slots:
// its start and its end, each slot written once. That includes the utility passes below
// (mip levels, depth resolve), which are passes of the frame like any other and carry their own labels; the
// frame's GPU time is the end of its last pass minus the start of its first, so a gap between passes counts
// and no pass can fall outside it. Timestamps are u64 nanoseconds. Chrome rounds them to 100 µs.
// Several hull-water steps can share one frame. Grow the pool on demand and reuse it across submissions.
const PASSES_PER_SET = 128;
const canTimeFrames = device.features.has('timestamp-query');
const timeSets = [];
const resolvedTimes = canTimeFrames ? device.createBuffer({label:'frame timestamps', size:16 * PASSES_PER_SET,
  usage:GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC}) : null;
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
// What a pass attaches, for the telemetry's frame graph; samples is the sample count of the attachments.
function passGraph({colorAttachments, depthStencilAttachment}, samples) {
  return {colour:colorAttachments.map(a => ({samples, loadOp:a.loadOp, storeOp:a.storeOp, resolve:!!a.resolveTarget})),
    depth:depthStencilAttachment ? {samples, loadOp:depthStencilAttachment.depthLoadOp, storeOp:depthStencilAttachment.depthStoreOp} : null};
}
function beginRenderPass(descriptor, label, samples = 1) {
  if (observer.sink) observer.sink.pass(label, passGraph(descriptor, samples));
  if (frameTiming) {
    if (!label) throw Error('A pass of a timed frame needs a label');
    const index = frameTiming.labels.length, set = Math.floor(index / PASSES_PER_SET), slot = 2 * (index % PASSES_PER_SET);
    timeSets[set] ??= device.createQuerySet({type:'timestamp', count:2 * PASSES_PER_SET});
    descriptor.timestampWrites = {querySet:timeSets[set], beginningOfPassWriteIndex:slot, endOfPassWriteIndex:slot + 1};
    frameTiming.labels.push(label);
  }
  return encoder.beginRenderPass({label, ...descriptor});
}
// Call before finishing the encoder: resolves the timestamps and copies them to a buffer to read after the submission.
function resolveTimes({labels}) {
  if (!labels.length) throw Error('A frame asked to be timed drew no passes');
  const bytes = labels.length * 16, read = device.createBuffer({label:'frame timestamps read', size:bytes, usage:GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST});
  // Copy each set into its place in the frame before resolving the next into the same scratch buffer.
  for (let first = 0; first < labels.length; first += PASSES_PER_SET) {
    const count = Math.min(PASSES_PER_SET, labels.length - first);
    encoder.resolveQuerySet(timeSets[first / PASSES_PER_SET], 0, count * 2, resolvedTimes, 0);
    encoder.copyBufferToBuffer(resolvedTimes, 0, read, first * 16, count * 16);
  }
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
// A program that shares P's uniforms and bindings and draws with another fragment entry of its module, or other values
// of its `override` constants (bools as 0 or 1).
const variant = (P, name, {fragmentEntry = P.fragmentEntry, constants = {}}) =>
  ({...P, name, fragmentEntry, constants:{...P.constants, ...constants}, pipelines:new Map()});
// wgsl: {vert, frag}. Vertex resources sit in bind group 0, fragment resources in group 1.
// unfilterable: samplers that read a depth texture without comparing.
function program(wgsl, name, {unfilterable = [], present = false} = {}) {
  const P = {name, present, wgsl, u:{}, groups:[], modules:{}, constants:{}, pipelines:new Map()};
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


/* ---------------- textures ---------------- */
const samplers = new Map();
function sampler(descriptor) {
  const key = JSON.stringify(descriptor);
  if (!samplers.has(key)) samplers.set(key, device.createSampler(descriptor));
  return samplers.get(key);
}
// size: [width, height] or [width, height, layers|depth]. view: '2d' | '2d-array' | '3d'.
// mips: true for a full chain. filter: sampler descriptor. target: can be drawn into, and when it
// has one sample, copied out of (the comparison and capture tools read targets back).
function makeTexture({label, size, format, view = '2d', mips = false, samples = 1, filter = linear, target = false}) {
  const levels = mips ? Math.floor(Math.log2(Math.max(size[0], size[1]))) + 1 : 1;
  const bytes = textureBytes(size, format, levels, samples, view === '3d');
  observer.sink?.texture(label, size, format, bytes);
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
// The canvas hands out a new texture every frame.
const canvasTarget = {...targetFormat([canvasFormat]), views:[() => canvasContext.getCurrentTexture().createView()], depthView:null};
// clear: colour to clear to, otherwise the attachment is loaded. depth: likewise. resolve: single-sample texture
// that receives the multisampled colour when the pass ends. keepColor, keepDepth: false discards the attachment's contents when the
// pass ends, so a multisampled attachment that is resolved or not read again is never written to memory (a tile-based GPU keeps it
// on chip). scissor: [x, y, width, height] in pixels. viewport: the same,
// where the pass's triangles land (GL's viewport; rows count as the target's own, which the offscreen vertex stage keeps from the bottom).
// occlusion: the pass may hold one occlusion query. label: names the pass in GPU timings and validation messages.
function beginPass(to, {clear, depth, resolve, keepColor = true, keepDepth = true, label, scissor, viewport, occlusion:queried = false} = {}) {
  target = to; observer.pass = to;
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

function pipelineDescriptor(P, to, mesh, state) {
  return {
    label:P.name, layout:P.layout,
    vertex:{module:P.modules.vert, entryPoint:'main', buffers:mesh.layouts},
    fragment:{module:P.modules.frag, entryPoint:P.fragmentEntry ?? 'main', constants:P.constants, targets:to.colorFormats.map(format => ({format, blend:state.blend, writeMask:state.colorMask}))},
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
// Let each program's first pipeline finish before requesting more layouts of it. On Windows
// submitting all variants together can compile the same large shader many times in parallel.
function preparePipelines(uses, progress, openingPrograms) {
  const weight = ([P]) => P.wgsl.vert.length + P.wgsl.frag.length;
  const all = uses.reduce((sum, use) => sum + weight(use), 0);
  let done = 0, finished = 0;
  return Promise.all(uses.map(async use => {
    const [P, to, mesh, state] = use;
    if (openingPrograms?.has(P)) await openingPrograms.get(P);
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
  observer.sink?.draw(count, instances, mesh.topology);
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
// usage: 'vertex', 'index' or 'uniform'.
const bufferUsage = {vertex:GPUBufferUsage.VERTEX, index:GPUBufferUsage.INDEX, uniform:GPUBufferUsage.UNIFORM};
function makeBuffer(data, usage, capacity = data.byteLength) {
  const size = paddedSize(capacity);
  const buffer = device.createBuffer({size, usage:bufferUsage[usage] | GPUBufferUsage.COPY_DST});
  try {
    if (data.byteLength) updateBuffer(buffer, data);
  } catch (error) {
    buffer.destroy();
    throw error;
  }
  account(buffer, 'buffers', size);
  return buffer;
}
// Refresh `length` elements of a buffer from the same offset of its CPU copy;
// `at` places them elsewhere in the buffer. Runs of 16-bit indices must cover whole 32-bit words.
function updateBuffer(buffer, data, length = data.length, first = 0, at = first) {
  device.queue.writeBuffer(buffer, at * data.BYTES_PER_ELEMENT, data, first, length);
}
const constants = new Map();
function constantBuffer(values) {
  const key = values.join();
  if (!constants.has(key)) constants.set(key, makeBuffer(new Float32Array(values), 'vertex'));
  return constants.get(key);
}
// An index list that several meshes share: {buffer, format, count}.
// GPUQueue.writeBuffer requires a 4-byte multiple, so an odd-length 16-bit index list uploads a
// temporary +1 element copy padded with 0 while drawIndexed keeps the original element count.
function makeIndex(data) {
  const uint16 = data instanceof Uint16Array;
  let upload = data;
  if (uint16 && (data.length & 1)) {
    upload = new Uint16Array(data.length + 1);
    upload.set(data);
  }
  return {buffer:makeBuffer(upload, 'index'), format:uint16 ? 'uint16' : 'uint32', count:data.length};
}
// index: a typed array, or a makeIndex result to share.
function makeMesh(attributes, index, stream) {
  const shared = index && ArrayBuffer.isView(index) ? makeIndex(index) : index;
  return {...vertexLayout(attributes, stream), buffers:attributes.map(a => a.constant ? constantBuffer(a.constant) : makeBuffer(a.data, 'vertex')),
    index:shared?.buffer ?? null, indexFormat:shared?.format, count:shared?.count ?? 0};
}

// readPixels of a single-sample 8-bit RGBA texture made with target:true: resolves with its rows, top first as drawn, packed
// without padding, once the submission has finished. Call between beginCommands and submitCommands, outside a pass.
// The buffer a copy lands in starts every row on a 256-byte boundary.
function readPixels(texture) {
  const {width, height} = texture, rowBytes = Math.ceil(width * 4 / 256) * 256;
  const buffer = device.createBuffer({label:'readback', size:rowBytes * height, usage:GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST});
  encoder.copyTextureToBuffer({texture:texture.texture}, {buffer, bytesPerRow:rowBytes}, [width, height]);
  return new Promise(resolve => afterSubmit.push(async () => {
    await buffer.mapAsync(GPUMapMode.READ);
    const mapped = new Uint8Array(buffer.getMappedRange()), pixels = new Uint8Array(width * height * 4);
    for (let y = 0; y < height; y++) pixels.set(mapped.subarray(y * rowBytes, y * rowBytes + width * 4), y * width * 4);
    buffer.destroy();
    resolve(pixels);
  }));
}
// An image, bitmap or canvas into a layer of a texture, at its full size.
function uploadImage(texture, image, layer = 0) {
  device.queue.copyExternalImageToTexture({source:image}, {texture:texture.texture, origin:[0, 0, layer]}, [image.width, image.height]);
}
// One level and layer of a texture, as an attachment of makeTarget: {format, width, height, view}.
function textureView(texture, {level = 0, layer = null} = {}) {
  return {format:texture.format, width:Math.max(1, texture.width >> level), height:Math.max(1, texture.height >> level),
    view:texture.texture.createView(layer === null ? {baseMipLevel:level, mipLevelCount:1} : {dimension:'2d', baseMipLevel:level, mipLevelCount:1, baseArrayLayer:layer, arrayLayerCount:1})};
}
// Textures made by `work` that the device could not find memory for: resolves with the error, or null.
function watchAllocation(work) {
  device.pushErrorScope('out-of-memory');
  work();
  return device.popErrorScope();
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
// STOP-GAP #599. On iPhone the mirror already contains NaNs before mip generation.
// Skipping the land prepass and copying from a separate attachment both reproduced
// the flash. The GPU write corruption remains unexplained. Use the original clear
// value for a bad texel so the sea sees sky there, before filtering spreads it.
const mirrorShader = webkitEngine && utility('mirror resolve', `@group(0) @binding(0) var source: texture_2d<f32>;
@fragment fn main(@builtin(position) at: vec4<f32>) -> @location(0) vec4<f32> {
  let colour = textureLoad(source, vec2<i32>(at.xy), 0);
  let exponent = vec4<u32>(0x7f800000u);
  let invalid = any((bitcast<vec4<u32>>(colour) & exponent) == exponent);
  return select(colour, vec4<f32>(0.0), invalid);
}`);
const colourDescriptor = (P, format) => ({fragment:{module:P.modules.frag, entryPoint:'main', targets:[{format}]}});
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
    const pipeline = utilityPipeline(mipShader, colourDescriptor(mipShader, texture.format), texture.format);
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
  ...['rgba16float', 'rgba8unorm', 'rgba8unorm-srgb'].map(format => [mipShader, format, colourDescriptor(mipShader, format)]),
  ...(mirrorShader ? [[mirrorShader, 'rgba16float', colourDescriptor(mirrorShader, 'rgba16float')]] : []),
  ...['depth24plus'].map(format => [depthShader, format, depthDescriptor(format)])
].map(async ([P, format, descriptor]) => {
  const pipeline = await device.createRenderPipelineAsync(utilityDescriptor(P, descriptor))
    .catch(async error => { throw await pipelineFailure(P, format, error); });
  if (!P.pipelines.has(format)) P.pipelines.set(format, pipeline);
}));
function resolveMirror(to) {
  const pipeline = utilityPipeline(mirrorShader, colourDescriptor(mirrorShader, to.format), to.format);
  to.resolveGroup ??= device.createBindGroup({layout:pipeline.getBindGroupLayout(0), entries:[{binding:0, resource:to.mirrorSource.view}]});
  to.baseView ??= textureView(to).view;
  const resolve = beginRenderPass({colorAttachments:[{view:to.baseView, loadOp:'clear', storeOp:'store'}]}, 'sceneReflection resolve');
  resolve.setPipeline(pipeline);
  resolve.setBindGroup(0, to.resolveGroup);
  resolve.draw(3); resolve.end();
}
// The bind group is kept on the source texture.
function resolveDepth(from, to) {
  const pipeline = utilityPipeline(depthShader, depthDescriptor(to.format), to.format);
  from.resolveGroup ??= device.createBindGroup({layout:pipeline.getBindGroupLayout(0), entries:[{binding:0, resource:from.view}]});
  const resolve = beginRenderPass({colorAttachments:[], depthStencilAttachment:{view:to.view, depthLoadOp:'clear', depthClearValue:1, depthStoreOp:'store'}}, 'depth resolve');
  resolve.setPipeline(pipeline);
  resolve.setBindGroup(0, from.resolveGroup);
  resolve.draw(3); resolve.end();
}

return {
  beginCommands, beginOcclusion, beginPass, bindBlock, bindTexture, canTimeFrames, canvasTarget, destroyAfterSubmit, draw, endOcclusion, endPass,
  resolveMirror:webkitEngine ? resolveMirror : null,
  generateMips, makeBuffer, makeIndex, makeMesh, makeTexture, preparePipelines, program, readPixels, resolveDepth, sampler, submitCommands, textureView,
  timeNextFrame, updateBuffer, uploadImage, utilitiesReady, variant, watchAllocation, withCommands, writeTexture
};
}
