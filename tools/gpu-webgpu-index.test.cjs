'use strict';

const assert = require('node:assert/strict');
const {test} = require('node:test');

function createMockWebGPU({failWrite = false} = {}) {
  globalThis.GPUBufferUsage = {VERTEX: 0x20, INDEX: 0x10, UNIFORM: 0x40, COPY_DST: 0x08, COPY_SRC: 0x04, MAP_READ: 0x01, QUERY_RESOLVE: 0x200};
  globalThis.GPUTextureUsage = {COPY_DST: 0x02, COPY_SRC: 0x01, TEXTURE_BINDING: 0x04, RENDER_ATTACHMENT: 0x10};
  globalThis.GPUShaderStage = {VERTEX: 1, FRAGMENT: 2};
  globalThis.GPUMapMode = {READ: 1};

  const buffers = [];
  const writes = [];
  const device = {
    limits: {minUniformBufferOffsetAlignment: 256},
    features: new Set(),
    createBuffer(desc) {
      const buf = {desc, destroyed: false, destroy() { this.destroyed = true; }};
      buffers.push(buf);
      return buf;
    },
    createQuerySet() { return {destroy() {}}; },
    createBindGroupLayout() { return {}; },
    createBindGroup() { return {}; },
    createShaderModule() { return {}; },
    createRenderPipelineAsync() { return Promise.resolve({}); },
    queue: {
      writeBuffer(buffer, bufferOffset, data, dataOffset = 0, size = data.length) {
        const bytes = size * data.BYTES_PER_ELEMENT;
        if (bufferOffset % 4 !== 0 || bytes % 4 !== 0) {
          throw new DOMException(`Unaligned writeBuffer size ${bytes}`, 'OperationError');
        }
        if (failWrite) throw new DOMException('Simulated writeBuffer failure', 'OperationError');
        const copy = new data.constructor(data.buffer.slice(
          data.byteOffset + dataOffset * data.BYTES_PER_ELEMENT,
          data.byteOffset + (dataOffset + size) * data.BYTES_PER_ELEMENT
        ));
        writes.push({buffer, bufferOffset, bytes, length: size, values: copy});
      }
    }
  };
  return {device, buffers, writes};
}

test('webgpu makeIndex pads odd Uint16Array uploads to 4 bytes while keeping draw count', async () => {
  const {gpuMemory} = await import('../src/render/gpu-common.js');
  const {webgpuBackend} = await import('../src/render/gpu-webgpu.js');
  const {device, writes} = createMockWebGPU();
  const baseBuffers = gpuMemory.buffers;
  const baseBytes = gpuMemory.bufferBytes;
  const gpu = webgpuBackend(device, {}, 'bgra8unorm', false);

  // Odd 3-element triangle
  const tri = new Uint16Array([0, 1, 2]);
  const triIdx = gpu.makeIndex(tri);
  assert.equal(triIdx.format, 'uint16');
  assert.equal(triIdx.count, 3);
  assert.equal(tri.length, 3);
  const wTri = writes.at(-1);
  assert.equal(wTri.bytes, 8);
  assert.deepEqual([...wTri.values], [0, 1, 2, 0]);
  triIdx.buffer.destroy();

  // Odd 6,897-element fish near-LOD size (13,794 B -> 13,796 B)
  const fish = new Uint16Array(6897);
  for (let i = 0; i < fish.length; i++) fish[i] = (i * 7) & 0xffff;
  const fishIdx = gpu.makeIndex(fish);
  assert.equal(fishIdx.format, 'uint16');
  assert.equal(fishIdx.count, 6897);
  const wFish = writes.at(-1);
  assert.equal(wFish.bytes, 13796);
  assert.equal(wFish.values.length, 6898);
  assert.equal(wFish.values[6897], 0);
  for (let i = 0; i < fish.length; i++) assert.equal(wFish.values[i], fish[i]);
  fishIdx.buffer.destroy();

  // Odd Uint16Array subview with non-zero byteOffset must copy only slice and keep caller intact
  const backing = new Uint16Array([99, 10, 20, 30, 88]);
  const sub = new Uint16Array(backing.buffer, 2, 3);
  const subIdx = gpu.makeIndex(sub);
  assert.equal(subIdx.count, 3);
  assert.deepEqual([...writes.at(-1).values], [10, 20, 30, 0]);
  assert.deepEqual([...backing], [99, 10, 20, 30, 88]);
  subIdx.buffer.destroy();

  // Even Uint16Array (2,850), odd Uint32Array (3), and empty Uint16Array (0)
  const even = new Uint16Array(2850);
  const evenIdx = gpu.makeIndex(even);
  assert.equal(evenIdx.format, 'uint16');
  assert.equal(evenIdx.count, 2850);
  assert.equal(writes.at(-1).bytes, 5700);
  evenIdx.buffer.destroy();

  const u32 = new Uint32Array([0, 1, 2]);
  const u32Idx = gpu.makeIndex(u32);
  assert.equal(u32Idx.format, 'uint32');
  assert.equal(u32Idx.count, 3);
  assert.equal(writes.at(-1).bytes, 12);
  u32Idx.buffer.destroy();

  const beforeEmptyWrites = writes.length;
  const emptyIdx = gpu.makeIndex(new Uint16Array(0));
  assert.equal(emptyIdx.format, 'uint16');
  assert.equal(emptyIdx.count, 0);
  assert.equal(writes.length, beforeEmptyWrites);
  emptyIdx.buffer.destroy();

  assert.equal(gpuMemory.buffers, baseBuffers);
  assert.equal(gpuMemory.bufferBytes, baseBytes);
});

test('webgpu makeBuffer rolls back buffer and gpuMemory accounting if writeBuffer throws', async () => {
  const {gpuMemory} = await import('../src/render/gpu-common.js');
  const {webgpuBackend} = await import('../src/render/gpu-webgpu.js');
  const {device, buffers} = createMockWebGPU({failWrite: true});
  const baseBuffers = gpuMemory.buffers;
  const baseBytes = gpuMemory.bufferBytes;
  const gpu = webgpuBackend(device, {}, 'bgra8unorm', false);
  const createdBefore = buffers.length;

  assert.throws(() => gpu.makeBuffer(new Uint16Array([0, 1, 2, 3]), 'index'), /OperationError/);
  assert.equal(buffers.length, createdBefore + 1);
  assert.equal(buffers.at(-1).destroyed, true);
  assert.equal(gpuMemory.buffers, baseBuffers);
  assert.equal(gpuMemory.bufferBytes, baseBytes);
});

test('a timed frame spans query sets without truncating passes or losing the gaps between them', async () => {
  const {webgpuBackend} = await import('../src/render/gpu-webgpu.js');
  const {device} = createMockWebGPU();
  const submissions = [];
  device.features.add('timestamp-query');
  device.createQuerySet = descriptor => ({...descriptor, ticks:new BigUint64Array(descriptor.count)});
  const renderError = Error('A real render pass failed');
  device.queue.submit = commands => submissions.push(...commands);
  device.createCommandEncoder = () => {
    const frame = {passes:[], queries:[], copies:[]};
    return {
      beginRenderPass(descriptor) {
        if (descriptor.label === 'broken') throw renderError;
        const timing = descriptor.timestampWrites;
        if (timing) {
          const {querySet, beginningOfPassWriteIndex:start, endOfPassWriteIndex:end} = timing;
          assert.ok(end < querySet.count);
          const i = frame.passes.length;
          querySet.ticks[start] = BigInt(i * 10000);
          querySet.ticks[end] = querySet.ticks[start] + BigInt(i + 1);
        }
        frame.passes.push({label:descriptor.label, timing});
        return {end() {}};
      },
      resolveQuerySet(set, first, count, dest, offset) {
        frame.queries.push(count);
        dest.ticks ??= new BigUint64Array(dest.desc.size / 8);
        dest.ticks.set(set.ticks.subarray(first, first + count), offset / 8);
      },
      copyBufferToBuffer(source, at, read, offset, bytes) {
        frame.copies.push([offset, bytes]);
        read.ticks ??= new BigUint64Array(read.desc.size / 8);
        read.ticks.set(source.ticks.subarray(at / 8, (at + bytes) / 8), offset / 8);
        read.mapAsync = async () => {};
        read.getMappedRange = () => read.ticks.buffer;
      },
      finish: () => frame
    };
  };
  const gpu = webgpuBackend(device, {}, 'bgra8unorm', false);
  await gpu.utilitiesReady;
  const target = {views:[{}], depthView:null, samples:1};
  function drawFrame(count) {
    gpu.beginCommands();
    for (let pass = 0; pass < count; pass++) {
      gpu.beginPass(target, {label:'scene '+pass});
      gpu.endPass();
    }
    gpu.submitCommands();
  }
  const full = gpu.timeNextFrame();
  drawFrame(128);
  assert.equal((await full).passes.length, 128);
  assert.deepEqual(submissions[0].queries, [256]);

  const long = gpu.timeNextFrame();
  assert.equal(gpu.timeNextFrame(), long, 'quality and telemetry still share the pending sample');
  drawFrame(259);
  const result = await long;
  assert.deepEqual(submissions[1].queries, [256, 256, 6]);
  assert.deepEqual(submissions[1].copies, [[0, 2048], [2048, 2048], [4096, 48]]);
  assert.equal(result.seconds, (258 * 10000 + 259) * 1e-9);
  assert.deepEqual(result.passes, Array.from({length:259}, (_,i) => ({label:'scene '+i, seconds:(i + 1) * 1e-9})));

  drawFrame(259);
  assert.deepEqual(submissions[2].passes.map(p => p.label), submissions[1].passes.map(p => p.label));
  assert.ok(submissions[2].passes.every(p => !p.timing));

  const next = gpu.timeNextFrame();
  drawFrame(1);
  assert.deepEqual((await next).passes.map(p => p.label), ['scene 0']);
  assert.deepEqual(submissions[3].queries, [2]);
  assert.equal(submissions[3].passes[0].timing.querySet, submissions[1].passes[0].timing.querySet);

  const abandoned = assert.rejects(gpu.timeNextFrame(), /A timed frame was not submitted/);
  gpu.beginCommands(); gpu.beginPass(target, {label:'before failure'}); gpu.endPass();
  assert.throws(() => gpu.beginPass(target, {label:'broken'}), error => error === renderError);
  const afterFailure = gpu.timeNextFrame();
  drawFrame(2);
  await abandoned;
  assert.deepEqual((await afterFailure).passes.map(p => p.label), ['scene 0','scene 1']);
  assert.deepEqual(submissions[4].passes.map(p => p.timing.beginningOfPassWriteIndex), [0,2]);
});
