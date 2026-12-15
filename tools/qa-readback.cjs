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

// Read the live tackle uniforms immediately before each draw, after the
// selected eye, actual mesh and leader endpoint have been supplied.
function sampleFishSubmissions() {
  const {PR, S, observeGpu, observer, render} = window.sailQA;
  const time = S.simT, previousSink = observer.sink;
  const u = PR.tackle.u, kind = Object.getOwnPropertyDescriptor(u, 'uKind');
  const read = name => {
    const {block, at, layout} = (name === 'uKind' ? kind.value : u[name])[0];
    return Array.from({length:(layout.columns ?? 1) * layout.count}, (_, i) =>
      block.f32[at + (layout.columns ? Math.floor(i / layout.count) * (layout.stride >> 2) + i % layout.count : i)]);
  };
  const fish = [], lines = [];
  let tackleDraw = false;
  Object.defineProperty(u, 'uKind', {configurable:true, enumerable:kind.enumerable, get() {
    tackleDraw = true;
    return kind.value;
  }});
  try {
    observeGpu({pass(){}, texture(){}, draw(count,instances=1) {
      if (!tackleDraw) return;
      tackleDraw = false;
      const mirror = read('uMirror')[0] === 1;
      const type = read('uKind')[0];
      if (type === 1 && !read('uSchoolBatch')[0]) {
        fish.push({mirror,count,model:read('uModel'),pose:read('uPose')});
      } else if (type === 3) {
        const {block,at}=u.uShoal[0], bends=read('uPose')[3];
        if(instances!==bends+1)throw Error('Missing leader spans');
        let start=read('uLineA');
        for(let i=0;i<instances;i++){
          const end=i===bends ? read('uLineB') : Array.from(block.f32.subarray(at+i*4,at+i*4+3));
          lines.push({mirror,start,end});
          start=end;
        }
      }
    }});
    render();
    if (S.simT !== time) throw Error('Fishing simulation advanced during draw');
    return {fish,lines};
  } finally {
    observeGpu(previousSink);
    Object.defineProperty(u, 'uKind', kind);
  }
}

module.exports = {installBufferRecording, installReadback, sampleFishSubmissions};
