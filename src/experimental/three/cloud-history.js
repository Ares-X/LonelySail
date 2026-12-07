import { MeshBasicNodeMaterial, QuadMesh, RenderTarget, RepeatWrapping, StorageTexture } from 'three/webgpu';
import { Fn, float, globalId, mix, textureStore, uniform, uv, vec2, vec3, vec4 } from 'three/tsl';

export const cloudInterval = .32;
const size = 256, groupSize = 8;

const cloudDensity = Fn(([p, samplePhase]) => {
  // A periodic lattice gives the fields matching values and derivatives at
  // both edges of a tile. Higher octaves shear as the synoptic field evolves.
  const lattice = (point, cells) => {
    const p = point.mul(cells);
    const base = p.floor();
    const f = p.fract();
    const blend = f.mul(f).mul(float(3).sub(f.mul(2)));
    const hash = (x, y) => {
      const site = base.add(vec2(x, y)).mod(cells);
      return site.dot(vec2(127.1, 311.7)).sin().mul(43758.5453).fract();
    };
    return mix(mix(hash(0, 0), hash(1, 0), blend.x), mix(hash(0, 1), hash(1, 1), blend.x), blend.y);
  };
  const shear = vec2(samplePhase.sin(), samplePhase.cos()).mul(.008);
  const large = lattice(p, 6);
  const warped = p.add(large.mul(.045)).add(shear);
  const density = large.mul(.48).add(lattice(warped, 16).mul(.30))
    .add(lattice(p.add(shear.mul(2)), 52).mul(.15)).add(lattice(p, 132).mul(.07));
  return vec4(vec3(density), 1);
});

function fullscreenSlices(renderer, phase) {
  const targets = [0, 1].map(() => new RenderTarget(size, size, {depthBuffer:false}));
  const material = new MeshBasicNodeMaterial();
  material.toneMapped = false;
  material.fragmentNode = cloudDensity(uv(), phase);
  const quad = new QuadMesh(material);
  quad.name = 'Cloud history';
  return {
    textures: targets.map(target => target.texture),
    write(slot) {
      const previous = renderer.getRenderTarget();
      try {
        renderer.setRenderTarget(targets[slot]);
        quad.render(renderer);
      } finally { renderer.setRenderTarget(previous); }
    },
    dispose() {
      material.dispose();
      for (const target of targets) target.dispose();
    }
  };
}

function computeSlices(renderer, phase) {
  const textures = [0, 1].map(() => {
    const output = new StorageTexture(size, size);
    output.generateMipmaps = false;
    return output;
  });
  const kernels = textures.map(output => Fn(() => {
    const pixel = globalId.xy;
    const centre = vec2(pixel).add(.5).div(size);
    textureStore(output, pixel, cloudDensity(centre, phase));
  })().compute([size / groupSize, size / groupSize, 1], [groupSize, groupSize, 1]).setName('Cloud history'));
  return {
    textures,
    write(slot) { renderer.compute(kernels[slot]); },
    dispose() {
      for (const kernel of kernels) kernel.dispose();
      for (const output of textures) output.dispose();
    }
  };
}

// RGBA8 storage needs no optional WebGPU feature. Actual allocation and a dispatch
// validate support before the history textures become inputs to any scene material.
export async function createCloudHistory(renderer, device, requestCompute) {
  const phase = uniform(0), blend = uniform(0);
  const info = {requested:requestCompute ? 'compute' : 'fullscreen', actual:'fullscreen',
    fallbackReason:null, size, format:'rgba8unorm'};
  let slices;
  if (requestCompute && device) {
    const limits = device.limits;
    if (limits.maxComputeWorkgroupSizeX < groupSize || limits.maxComputeWorkgroupSizeY < groupSize ||
        limits.maxComputeInvocationsPerWorkgroup < groupSize ** 2 || limits.maxComputeWorkgroupsPerDimension < size / groupSize ||
        limits.maxStorageTexturesPerShaderStage < 1 || limits.maxTextureDimension2D < size) {
      info.fallbackReason = 'WebGPU compute limits below cloud texture requirements';
    } else {
      device.pushErrorScope('out-of-memory');
      device.pushErrorScope('validation');
      try {
        slices = computeSlices(renderer, phase);
        for (const output of slices.textures) output.wrapS = output.wrapT = RepeatWrapping;
        slices.write(0);
        slices.write(1);
      } catch (error) {
        info.fallbackReason = error.message;
      } finally {
        const validation = await device.popErrorScope();
        const memory = await device.popErrorScope();
        info.fallbackReason ||= validation?.message || memory?.message || null;
      }
      if (info.fallbackReason) { slices?.dispose(); slices = null; }
      else info.actual = 'compute';
    }
  } else if (requestCompute) {
    info.fallbackReason = 'WebGL2 uses fullscreen cloud history';
  }
  if (!slices) {
    slices = fullscreenSlices(renderer, phase);
    for (const output of slices.textures) output.wrapS = output.wrapT = RepeatWrapping;
  }
  const keys = [NaN, NaN];
  return {
    info, textures:slices.textures, blend,
    update(time) {
      const base = Math.floor(time / cloudInterval);
      const slot = ((base % 2) + 2) % 2;
      for (let i = 0; i < 2; i++) {
        const index = (slot + i) % 2, key = base + i;
        if (keys[index] === key) continue;
        phase.value = key * cloudInterval / 115;
        slices.write(index);
        keys[index] = key;
      }
      const t = time / cloudInterval - base;
      blend.value = slot ? 1 - t : t;
    },
    dispose() { slices.dispose(); }
  };
}
