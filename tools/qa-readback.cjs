'use strict';

// Browser-side texture readback for QA probes: window.readTexture(record, x, y, width, height, level = 0) resolves to the
// sampled pixels as a Float32Array of RGBA, rows from the top of the texture. `record` is a makeTexture record
// such as sailQA.RT.sceneTex (one sample, drawable); rgba8unorm, rgba16float and rgba32float.
const source = `window.readTexture = async (record, x, y, width, height, level = 0) => {
  const device = sailQA.device, float = record.format === 'rgba16float' || record.format === 'rgba32float', wide = record.format === 'rgba32float', pixel = wide ? 16 : float ? 8 : 4, stride = Math.ceil(width * pixel / 256) * 256;
  const buffer = device.createBuffer({size:stride * height, usage:GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ});
  const encoder = device.createCommandEncoder();
  encoder.copyTextureToBuffer({texture:record.texture, mipLevel:level, origin:[x, y, 0]}, {buffer, bytesPerRow:stride}, [width, height]);
  device.queue.submit([encoder.finish()]);
  await buffer.mapAsync(GPUMapMode.READ);
  const mapped = buffer.getMappedRange(), out = new Float32Array(width * height * 4);
  for (let row = 0; row < height; row++) {
    const bytes = new (wide ? Float32Array : float ? Float16Array : Uint8Array)(mapped, row * stride, width * 4);
    for (let i = 0; i < width * 4; i++) out[row * width * 4 + i] = float ? bytes[i] : bytes[i] / 255;
  }
  buffer.destroy();
  return out;
};`;

async function installReadback(page) {
  await page.addInitScript(source);
}

// Index and vertex buffers are not copy sources, so a probe that needs a mesh's index list or attributes reads what the
// game wrote into them: window.bufferUploads maps each GPUBuffer with INDEX or VERTEX usage to a Uint8Array of its contents.
const bufferRecorder = `(() => {
  const written = window.bufferUploads = new WeakMap(), write = GPUQueue.prototype.writeBuffer;
  GPUQueue.prototype.writeBuffer = function(buffer, offset, data, dataOffset = 0, size) {
    if (buffer.usage & (GPUBufferUsage.INDEX | GPUBufferUsage.VERTEX)) {
      const bytes = ArrayBuffer.isView(data) ? data : new Uint8Array(data), unit = bytes.BYTES_PER_ELEMENT ?? 1;
      const part = new Uint8Array(bytes.buffer, bytes.byteOffset + dataOffset * unit, (size ?? bytes.length - dataOffset) * unit);
      const stored = written.get(buffer) ?? new Uint8Array(buffer.size);
      stored.set(part, offset); written.set(buffer, stored);
    }
    return write.apply(this, arguments);
  };
})();`;

async function installBufferRecording(page) {
  await page.addInitScript(bufferRecorder);
}

// For an isolated QA render, read the real tackle uniform block at the following draw.
function sampleFishSubmissions() {
  const {Fishing, PR, S, observeGpu, observer, render} = window.sailQA;
  if (typeof observeGpu !== 'function' || !observer) throw Error('QA draw observer not bound');
  const time = S.simT, previousSink = observer.sink;
  const u = PR.tackle.u, pattern = Object.getOwnPropertyDescriptor(u, 'uPattern');
  if (!pattern?.configurable || !pattern.value?.length) throw Error('Tackle uniforms not ready');
  const read = name => {
    const {block, at, layout} = (name === 'uPattern' ? pattern.value : u[name])[0];
    return Array.from({length:(layout.columns ?? 1) * layout.count}, (_, i) =>
      block.f32[at + (layout.columns ? Math.floor(i / layout.count) * (layout.stride >> 2) + i % layout.count : i)]);
  };
  const rows = [];
  let fishNext = false;
  Object.defineProperty(u, 'uPattern', {configurable:true, enumerable:pattern.enumerable, get() {
    if (fishNext) throw Error('Previous fish uniforms were not consumed by a draw');
    fishNext = read('uKind')[0] === 1;
    return pattern.value;
  }});
  try {
    observeGpu({pass(){}, texture(){}, draw(count) {
      if (!fishNext) return;
      if (read('uKind')[0] !== 1 || count <= 0) throw Error('Fish uniforms paired to a non-fish draw');
      fishNext = false;
      rows.push({mirror:read('uMirror')[0] === 1, count, model:read('uModel'), pose:read('uPose'),
        skinWater:read('uSkinWater'), marking:read('uMarking'), pattern:read('uPattern')[0]});
    }});
    if (!render() || S.simT !== time) throw Error('No single, frozen game frame submitted');
    if (fishNext || !rows.length) throw Error('No complete fish submission in this frame');
    return {catchId:Fishing.catchFish?.species.id, phase:Fishing.phase, time, age:Fishing.age, rows};
  } finally {
    observeGpu(previousSink);
    Object.defineProperty(u, 'uPattern', pattern);
  }
}

module.exports = {installBufferRecording, installReadback, sampleFishSubmissions};
