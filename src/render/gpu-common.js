// What both GPU backends (src/render/gpu-webgpu.js, src/render/gpu-webgl2.js) share: render states, sampler and target
// descriptions, vertex layouts, uniform values, the memory ledger and the telemetry panel's view of the frame.

// The telemetry panel's view of what is submitted: pass(label, descriptor, samples), draw(count, instances, topology), texture(label, size, format, bytes).
// null unless the panel is on, so a frame without it costs one comparison per call. pass: the pixel size of the pass begun
// last, which point sprites need.
const observer = {sink:null, pass:{width:0, height:0}};
function observeGpu(sink) { observer.sink = sink; }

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

const linear = {magFilter:'linear', minFilter:'linear'}, trilinear = {...linear, mipmapFilter:'linear'};
const repeat = {addressModeU:'repeat', addressModeV:'repeat', addressModeW:'repeat'};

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

// depth: comparison, or null to ignore depth. write: store the fragment's depth. blend: GPUBlendState.
// bias: {constant, slope}, WebGL's polygonOffset(slope, constant).
// colorMask: the channels that reach (red 1, green 2, blue 4, alpha 8) the colour targets; 0 for a depth-only draw into a target that has colour.
function renderState({depth = null, write = false, blend, cull = 'none', bias = {constant:0, slope:0}, colorMask = 0xF} = {}) {
  return Object.freeze({depth, write, blend, cull, bias, colorMask, key:JSON.stringify([depth, write, blend, cull, bias, colorMask])});
}
const State = {
  overlay:renderState(), opaque:renderState({depth:'less-equal', write:true}), behind:renderState({depth:'less-equal'}),
  // Premultiplied alpha over what is drawn, without writing depth: the rigging.
  blended:renderState({depth:'less-equal', blend:{color:{srcFactor:'one', dstFactor:'one-minus-src-alpha'}, alpha:{srcFactor:'one', dstFactor:'one-minus-src-alpha'}}}),
  // The same, hiding what is drawn behind it afterwards: a wave going over on the shore.
  blendedWritten:renderState({depth:'less-equal', write:true, blend:{color:{srcFactor:'one', dstFactor:'one-minus-src-alpha'}, alpha:{srcFactor:'one', dstFactor:'one-minus-src-alpha'}}}),
  // The same over the whole screen, for an image that has already been tested against the scene's depth.
  over:renderState({blend:{color:{srcFactor:'one', dstFactor:'one-minus-src-alpha'}, alpha:{srcFactor:'one', dstFactor:'one-minus-src-alpha'}}}),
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
  // The part of a floe below the water, blended by its alpha, nothing written. Its depth is that of the water over it (drifting-sea-ice.vert).
  submerged:renderState({depth:'less-equal', blend:{color:{srcFactor:'src-alpha', dstFactor:'one-minus-src-alpha'}, alpha:{srcFactor:'src-alpha', dstFactor:'one-minus-src-alpha'}}}),
};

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
// The full-screen triangle takes its corners from the vertex index.
const fullscreen = {buffers:[], layouts:[], index:null, count:3, key:'fullscreen'};
// A quad as a triangle strip of four vertices, which the shader places from the vertex index; one instance per quad.
const stripQuad = {buffers:[], layouts:[], index:null, count:4, key:'strip', topology:'triangle-strip'};

export {
  State, account, fullscreen, gpuMemory, linear, makeTarget, observeGpu, observer, renderState, repeat, setU, stripQuad, targetFormat, textureBytes,
  trilinear, vertexLayout
};
