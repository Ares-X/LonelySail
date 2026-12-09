'use strict';

// Browser-side texture readback for QA probes: window.readTexture(record, x, y, width, height, level = 0) resolves to the
// sampled pixels as a Float32Array of RGBA, rows from the top of the texture. `record` is a makeTexture record
// such as sailQA.RT.sceneTex (one sample, drawable).
const source = `window.readTexture = async (record, x, y, width, height, level = 0) => {
  const device = sailQA.device, half = record.format === 'rgba16float', pixel = half ? 8 : 4, stride = Math.ceil(width * pixel / 256) * 256;
  const buffer = device.createBuffer({size:stride * height, usage:GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ});
  const encoder = device.createCommandEncoder();
  encoder.copyTextureToBuffer({texture:record.texture, mipLevel:level, origin:[x, y, 0]}, {buffer, bytesPerRow:stride}, [width, height]);
  device.queue.submit([encoder.finish()]);
  await buffer.mapAsync(GPUMapMode.READ);
  const mapped = buffer.getMappedRange(), out = new Float32Array(width * height * 4);
  for (let row = 0; row < height; row++) {
    const bytes = new (half ? Float16Array : Uint8Array)(mapped, row * stride, width * 4);
    for (let i = 0; i < width * 4; i++) out[row * width * 4 + i] = half ? bytes[i] : bytes[i] / 255;
  }
  buffer.destroy();
  return out;
};`;

async function installReadback(page) {
  await page.addInitScript(source);
}

module.exports = {installReadback};
