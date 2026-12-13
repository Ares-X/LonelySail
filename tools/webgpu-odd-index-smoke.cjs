// Verify #744 on real Chrome WebGPU and WebGL2: odd-length Uint16Array index upload pads to 4 B while drawing original count.
'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {launchBrowser} = require('./browser.cjs');
const {qaGamePath} = require('./qa-build.cjs');

const url = pathToFileURL(path.resolve(process.argv[2] || qaGamePath())).href;

async function checkWebGPU(browser) {
  const page = await browser.newPage({viewport: {width: 800, height: 600}});
  const errors = [];
  page.on('pageerror', err => errors.push(err.message));
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  try {
    await page.goto(url + '?test&scene=04');
    await page.waitForFunction(() => window.sailQA?.rendererReady && sailQA.RT.w > 0, null, {timeout: 90000});
    const result = await page.evaluate(async () => {
      const api = sailQA.graphics.api;
      if (api !== 'webgpu') return {api, skipped: true};
      const device = sailQA.device;

      // 1. Confirm native WebGPU synchronously rejects unaligned 6-byte writeBuffer.
      let rawThrown = null;
      const probeBuf = device.createBuffer({size: 8, usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST});
      try {
        device.queue.writeBuffer(probeBuf, 0, new Uint16Array([0, 1, 2]));
      } catch (err) {
        rawThrown = err.name;
      } finally {
        probeBuf.destroy();
      }

      const baseBuffers = sailQA.gpuMemory.buffers;
      const baseBytes = sailQA.gpuMemory.bufferBytes;

      // 2. Render one triangle via native pipeline using buffers produced by sailQA.makeIndex.
      const wgsl = `
        @vertex fn vs(@location(0) p: vec2<f32>) -> @builtin(position) vec4<f32> { return vec4<f32>(p, 0.0, 1.0); }
        @fragment fn fs() -> @location(0) vec4<f32> { return vec4<f32>(1.0, 0.5, 0.25, 1.0); }
      `;
      const mod = device.createShaderModule({code: wgsl});
      const pipeline = await device.createRenderPipelineAsync({
        layout: 'auto',
        vertex: {module: mod, entryPoint: 'vs', buffers: [{arrayStride: 8, attributes: [{shaderLocation: 0, offset: 0, format: 'float32x2'}]}]},
        fragment: {module: mod, entryPoint: 'fs', targets: [{format: 'rgba8unorm'}]},
        primitive: {topology: 'triangle-list'}
      });
      const verts = new Float32Array([-0.8, -0.8, 0.8, -0.8, 0.0, 0.8]);
      const vbuf = device.createBuffer({size: verts.byteLength, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST});
      device.queue.writeBuffer(vbuf, 0, verts);

      async function drawWithIndex(indexData) {
        const idx = sailQA.makeIndex(indexData);
        const tex = sailQA.makeTexture({label: 'odd-idx-test', size: [16, 16], format: 'rgba8unorm', target: true, copy: true});
        let pixels;
        try {
          const enc = device.createCommandEncoder();
          const pass = enc.beginRenderPass({
            colorAttachments: [{view: tex.view, loadOp: 'clear', clearValue: {r: 0, g: 0, b: 0, a: 1}, storeOp: 'store'}]
          });
          pass.setPipeline(pipeline);
          pass.setVertexBuffer(0, vbuf);
          pass.setIndexBuffer(idx.buffer, idx.format);
          if (idx.count > 0) pass.drawIndexed(idx.count);
          pass.end();
          const read = device.createBuffer({size: 256 * 16, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST});
          enc.copyTextureToBuffer({texture: tex.texture}, {buffer: read, bytesPerRow: 256}, [16, 16]);
          device.queue.submit([enc.finish()]);
          await read.mapAsync(GPUMapMode.READ);
          const mapped = new Uint8Array(read.getMappedRange());
          pixels = new Uint8Array(16 * 16 * 4);
          for (let y = 0; y < 16; y++) pixels.set(mapped.subarray(y * 256, y * 256 + 64), y * 64);
          read.destroy();
          return {format: idx.format, count: idx.count, pixels: Array.from(pixels)};
        } finally {
          idx.buffer.destroy();
          tex.texture.destroy();
        }
      }

      const refU32 = await drawWithIndex(new Uint32Array([0, 1, 2]));
      const oddU16 = await drawWithIndex(new Uint16Array([0, 1, 2]));

      const backing = new Uint16Array([99, 0, 1, 2, 88]);
      const oddSub = await drawWithIndex(new Uint16Array(backing.buffer, 2, 3));
      const evenSub = await drawWithIndex(new Uint16Array(backing.buffer, 2, 2)); // 2 indices (even, byteOffset=2)

      // 6,897-index odd Uint16 (real black-porgy near LOD length) repeating valid triangle [0,1,2]
      const fish6897 = new Uint16Array(6897);
      for (let i = 0; i < 6897; i++) fish6897[i] = i % 3;
      const oddFish = await drawWithIndex(fish6897);

      const even2850 = new Uint16Array(2850);
      for (let i = 0; i < 2850; i++) even2850[i] = i % 3;
      const evenFish = await drawWithIndex(even2850);

      const emptyU16 = await drawWithIndex(new Uint16Array(0));

      vbuf.destroy();

      const diff = (a, b) => a.reduce((n, v, i) => n + (v !== b[i] ? 1 : 0), 0);
      const center = (8 * 16 + 8) * 4;
      return {
        api,
        rawThrown,
        centerRGBA: oddU16.pixels.slice(center, center + 4),
        diffOddVsRef: diff(oddU16.pixels, refU32.pixels),
        diffSubVsRef: diff(oddSub.pixels, refU32.pixels),
        diffFishVsRef: diff(oddFish.pixels, refU32.pixels),
        diffEvenVsRef: diff(evenFish.pixels, refU32.pixels),
        counts: {
          oddU16: oddU16.count,
          oddSub: oddSub.count,
          evenSub: evenSub.count,
          oddFish: oddFish.count,
          evenFish: evenFish.count,
          refU32: refU32.count,
          emptyU16: emptyU16.count
        },
        backingIntact: backing[0] === 99 && backing[4] === 88,
        memDeltaBuffers: sailQA.gpuMemory.buffers - baseBuffers,
        memDeltaBytes: sailQA.gpuMemory.bufferBytes - baseBytes,
        halted: sailQA.runtimeHalted
      };
    });

    assert.equal(errors.length, 0, `unexpected console/page errors: ${errors.join('; ')}`);
    assert.equal(result.api, 'webgpu', `expected WebGPU backend, got ${result.api}`);
    assert.equal(result.rawThrown, 'OperationError', 'native WebGPU should reject raw 6-byte writeBuffer');
    assert.deepEqual(result.centerRGBA, [255, 128, 64, 255], 'triangle center pixel must match coral shader output');
    assert.equal(result.diffOddVsRef, 0, 'odd Uint16(3) pixels must match Uint32(3) reference');
    assert.equal(result.diffSubVsRef, 0, 'odd Uint16 subview pixels must match reference');
    assert.equal(result.diffFishVsRef, 0, 'odd Uint16(6897) pixels must match reference');
    assert.equal(result.diffEvenVsRef, 0, 'even Uint16(2850) pixels must match reference');
    assert.deepEqual(result.counts, {oddU16: 3, oddSub: 3, evenSub: 2, oddFish: 6897, evenFish: 2850, refU32: 3, emptyU16: 0});
    assert.equal(result.backingIntact, true);
    assert.equal(result.memDeltaBuffers, 0, 'gpuMemory buffer count must return to baseline');
    assert.equal(result.memDeltaBytes, 0, 'gpuMemory buffer bytes must return to baseline');
    assert.equal(result.halted, false);
    console.log('WebGPU odd-index check PASS:', JSON.stringify({
      api: result.api, rawThrown: result.rawThrown, counts: result.counts, centerRGBA: result.centerRGBA
    }));
  } finally {
    await page.close();
  }
}

async function checkWebGL2(browser) {
  const page = await browser.newPage({viewport: {width: 800, height: 600}});
  const errors = [];
  page.on('pageerror', err => errors.push(err.message));
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  try {
    await page.goto(url + '?test&scene=04&gpu=webgl2');
    await page.waitForFunction(() => window.sailQA?.rendererReady && sailQA.RT.w > 0, null, {timeout: 90000});
    const result = await page.evaluate(() => {
      const baseBuffers = sailQA.gpuMemory.buffers;
      const baseBytes = sailQA.gpuMemory.bufferBytes;
      const idx = sailQA.makeIndex(new Uint16Array([0, 1, 2]));
      const out = {
        api: sailQA.graphics.api,
        format: idx.format,
        count: idx.count,
        halted: sailQA.runtimeHalted
      };
      idx.buffer.destroy();
      out.memDeltaBuffers = sailQA.gpuMemory.buffers - baseBuffers;
      out.memDeltaBytes = sailQA.gpuMemory.bufferBytes - baseBytes;
      return out;
    });
    assert.equal(errors.length, 0, `unexpected WebGL2 errors: ${errors.join('; ')}`);
    assert.equal(result.api, 'webgl2');
    assert.equal(result.format, 'uint16');
    assert.equal(result.count, 3);
    assert.equal(result.memDeltaBuffers, 0);
    assert.equal(result.memDeltaBytes, 0);
    assert.equal(result.halted, false);
    console.log('WebGL2 negative control PASS:', JSON.stringify(result));
  } finally {
    await page.close();
  }
}

async function main() {
  const browser = await launchBrowser();
  try {
    await checkWebGPU(browser);
    await checkWebGL2(browser);
  } finally {
    await browser.close();
  }
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
