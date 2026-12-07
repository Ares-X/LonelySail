import { MeshBasicNodeMaterial, QuadMesh, RenderTarget, WebGPURenderer } from 'three/webgpu';
import { mix, texture, uv, vec4 } from 'three/tsl';
import { createCloudHistory } from '../../src/experimental/three/cloud-history.js';

function density(history) {
  const [first, second] = history.textures.map(image => texture(image, uv()));
  return mix(first.r, second.r, history.blend);
}

// Write both values into a single RGBA8 target. This exercises the same filtering
// and history interpolation as the sky and avoids comparing separate screenshots.
export async function compare() {
  const adapter = await navigator.gpu?.requestAdapter();
  if (!adapter) return {skipped:'No WebGPU adapter'};
  const device = await adapter.requestDevice();
  const renderer = new WebGPURenderer({device});
  let fullscreen, compute, result, material;
  try {
    await renderer.init();
    fullscreen = await createCloudHistory(renderer, device, false);
    compute = await createCloudHistory(renderer, device, true);
    if (compute.info.actual !== 'compute') {
      if (compute.info.fallbackReason.includes('compute limits')) return {skipped:compute.info.fallbackReason};
      throw Error(compute.info.fallbackReason);
    }
    const size = compute.info.size;
    result = new RenderTarget(size, size, {depthBuffer:false});
    material = new MeshBasicNodeMaterial();
    material.fragmentNode = vec4(density(fullscreen), density(compute), 0, 1);
    material.toneMapped = false;
    const quad = new QuadMesh(material);
    const samples = [];
    let previous;
    const render = renderer.render.bind(renderer), dispatch = renderer.compute.bind(renderer);
    let draws = 0, dispatches = 0;
    renderer.render = (...args) => { draws++; return render(...args); };
    renderer.compute = (...args) => { dispatches++; return dispatch(...args); };
    for (const time of [0, .16, .16, .32, .8, 384.32, -.23, 0]) {
      draws = dispatches = 0;
      fullscreen.update(time);
      compute.update(time);
      const writes = [draws, dispatches];
      renderer.setRenderTarget(result);
      quad.render(renderer);
      renderer.setRenderTarget(null);
      const pixels = await renderer.readRenderTargetPixelsAsync(result, 0, 0, size, size);
      let error = 0, motion = 0, low = 255, high = 0;
      for (let i = 0; i < pixels.length; i += 4) {
        low = Math.min(low, pixels[i]);
        high = Math.max(high, pixels[i]);
        error = Math.max(error, Math.abs(pixels[i] - pixels[i + 1]));
        if (previous && previous[i] !== pixels[i]) motion++;
      }
      previous = pixels;
      samples.push({time, error, range:high-low, motion, writes});
    }
    return {samples, size};
  } finally {
    fullscreen?.dispose();
    compute?.dispose();
    material?.dispose();
    result?.dispose();
    await renderer.dispose();
    device.destroy();
  }
}
