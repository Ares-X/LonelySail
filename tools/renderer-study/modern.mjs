import {
  BufferAttribute, BufferGeometry, PerspectiveCamera, DataTexture, DoubleSide,
  LinearFilter, LinearMipmapLinearFilter, LinearSRGBColorSpace, Matrix4, Mesh,
  MeshBasicNodeMaterial, NoColorSpace, NoToneMapping, RepeatWrapping, RGBAFormat,
  Scene, UnsignedByteType, Vector3, WebGLCoordinateSystem, WebGPUCoordinateSystem,
  WebGPURenderer
} from 'three/webgpu';
import {attribute, positionGeometry, uniform, vec4} from 'three/tsl';
import {GL_COMPLETION_METHOD, createStudyGPUProbe, measureGLFrames, waitForGLCompletion} from './timer.mjs';
import {createStudyMaterials} from './modern-shading.mjs';

function slopeMap(mips, anisotropy) {
  const {data, width, height} = mips[0];
  const map = new DataTexture(data, width, height, RGBAFormat, UnsignedByteType);
  map.colorSpace = NoColorSpace;
  map.wrapS = map.wrapT = RepeatWrapping;
  map.minFilter = LinearMipmapLinearFilter;
  map.magFilter = LinearFilter;
  map.anisotropy = anisotropy;
  map.mipmaps = mips;
  map.generateMipmaps = false;
  map.flipY = false;
  map.needsUpdate = true;
  return map;
}

// Only the first untimed warmup draw is observed. WebGPU exposes the sampler
// descriptor at creation. WebGL also lets us read the bound texture parameter.
function observeSampler(device, gl, expected, draw) {
  const owner = device || gl;
  const key = device ? 'createSampler' : 'texParameterf';
  const original = owner[key], own = Object.getOwnPropertyDescriptor(owner, key);
  const ext = gl?.getExtension('EXT_texture_filter_anisotropic');
  let configured = null;
  owner[key] = function(...args) {
    const result = original.apply(this, args);
    if (device && args[0]?.maxAnisotropy === expected) configured = args[0].maxAnisotropy;
    if (gl && args[1] === ext?.TEXTURE_MAX_ANISOTROPY_EXT) configured = gl.getTexParameter(args[0], args[1]);
    return result;
  };
  try { draw(); }
  finally {
    if (own) Object.defineProperty(owner, key, own);
    else delete owner[key];
  }
  if (configured !== expected) throw Error('Expected sampler anisotropy ' + expected + ', observed ' + configured);
  return configured;
}

export async function createModern({canvas, backend, variant, sceneData, profileGPU = false}) {
  const useGPU = backend === 'three-gpu';
  if (!useGPU && backend !== 'three-fallback') throw Error('Unknown Three backend: ' + backend);
  let device, adapter;
  if (useGPU) {
    adapter = await navigator.gpu?.requestAdapter({powerPreference:'high-performance'});
    if (!adapter) throw Error('No WebGPU adapter');
    const requiredFeatures = profileGPU && adapter.features.has('timestamp-query') ? ['timestamp-query'] : [];
    device = await adapter.requestDevice({requiredFeatures});
  }
  let renderer, failure, gl, first = true, disposed = false;
  const resources = [];
  async function dispose() {
    if (disposed) return;
    disposed = true;
    for (const resource of resources) resource.dispose();
    try { await renderer?.dispose(); }
    finally { device?.destroy(); gl?.getExtension('WEBGL_lose_context')?.loseContext(); }
  }
  try {
    const trackTimestamp = Boolean(profileGPU && device?.features.has('timestamp-query'));
    renderer = new WebGPURenderer({canvas, device, trackTimestamp, forceWebGL:!useGPU, alpha:false,
      antialias:false, depth:true, stencil:false, outputBufferType:UnsignedByteType});
    renderer.onError = info => { failure = Error(info.message); };
    renderer.onDeviceLost = info => { failure = Error(info.message || 'Graphics device lost'); };
    renderer.debug.onShaderError = (context, program, vs, fs) => {
      failure = Error([context.getProgramInfoLog(program), context.getShaderInfoLog(vs), context.getShaderInfoLog(fs)].filter(Boolean).join('\n'));
    };
    const gpuProbe = profileGPU && useGPU ? createStudyGPUProbe(renderer, trackTimestamp) : null;
    await renderer.init();
    if (renderer.coordinateSystem !== (useGPU ? WebGPUCoordinateSystem : WebGLCoordinateSystem)) {
      throw Error('Three initialized an unexpected backend');
    }
    gl = useGPU ? null : renderer.getContext();
    renderer.toneMapping = NoToneMapping;
    // Both shaders write the final display encoding themselves. Disabling the
    // engine's conversion avoids a third fullscreen draw in the comparison.
    renderer.outputColorSpace = LinearSRGBColorSpace;
    renderer.setPixelRatio(1);
    renderer.setSize(canvas.width, canvas.height, false);

    const world = new Scene(), camera = new PerspectiveCamera();
    const u = {
      time:uniform(0), origin:uniform(new Vector3()), forward:uniform(new Vector3()),
      right:uniform(new Vector3()), up:uniform(new Vector3()), aspect:uniform(1),
      tanHalfFov:uniform(1), vp:uniform(new Matrix4())
    };
    const anisotropic = variant === 'anisotropic';
    if (anisotropic && renderer.getMaxAnisotropy() < 8) throw Error('Matched 8x anisotropy unavailable');
    const slopes = variant === 'analytic' ? null : slopeMap(sceneData.mips, anisotropic ? 8 : 1);
    if (slopes) resources.push(slopes);
    const {sea, solid} = createStudyMaterials(u, sceneData, slopes);

    const screen = new BufferGeometry();
    screen.setAttribute('position', new BufferAttribute(new Float32Array([-1,-1,0, 3,-1,0, -1,3,0]), 3));
    const solidGeometry = new BufferGeometry();
    const {positions,normals,colors} = sceneData.geometry;
    solidGeometry.setAttribute('position',new BufferAttribute(positions,3));
    solidGeometry.setAttribute('normal',new BufferAttribute(normals,3));
    solidGeometry.setAttribute('color',new BufferAttribute(colors,3));

    const seaMaterial = new MeshBasicNodeMaterial({side:DoubleSide, depthWrite:false, depthTest:false});
    seaMaterial.vertexNode = vec4(positionGeometry.xy, 0, 1);
    seaMaterial.fragmentNode = sea;
    const solidMaterial = new MeshBasicNodeMaterial({side:DoubleSide});
    solidMaterial.vertexNode = u.vp.mul(vec4(attribute('position','vec3'), 1));
    solidMaterial.fragmentNode = solid;
    const water = new Mesh(screen, seaMaterial), lighthouse = new Mesh(solidGeometry, solidMaterial);
    water.renderOrder = -1;
    water.frustumCulled = lighthouse.frustumCulled = false;
    world.add(water, lighthouse);
    resources.push(screen, solidGeometry, seaMaterial, solidMaterial);
    const clipDepth = new Matrix4().set(1,0,0,0, 0,1,0,0, 0,0,.5,.5, 0,0,0,1);
    const debug = gl?.getExtension('WEBGL_debug_renderer_info');
    const adapterName = useGPU ? adapter.info?.description || adapter.info?.architecture || adapter.info?.vendor
      : debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);

    const capabilities = {
      completionMethod:useGPU ? 'WebGPU queue.onSubmittedWorkDone' : GL_COMPLETION_METHOD,
      adapter:adapterName,
      features:useGPU ? [...device.features].sort() : gl.getSupportedExtensions().sort(),
      maxTextureDimension2D:useGPU ? device.limits.maxTextureDimension2D : gl.getParameter(gl.MAX_TEXTURE_SIZE),
      drawCalls:0, triangles:0
    };
    const api = {
      backend, adapter:adapterName, capabilities, dispose,
      draw(frame) {
        if (failure) throw failure;
        u.time.value = frame.time;
        u.origin.value.fromArray(frame.origin); u.forward.value.fromArray(frame.forward);
        u.right.value.fromArray(frame.right); u.up.value.fromArray(frame.up);
        u.aspect.value = frame.aspect; u.tanHalfFov.value = frame.tanHalfFov;
        u.vp.value.fromArray(frame.viewProjection);
        if (useGPU) u.vp.value.premultiply(clipDepth);
        if (first && anisotropic) {
          capabilities.anisotropy = observeSampler(device, gl, 8, () => renderer.render(world, camera));
          capabilities.anisotropyEvidence = device ? 'WebGPU sampler descriptor' : 'WebGL texture parameter';
        } else renderer.render(world, camera);
        if (failure) throw failure;
        if (first) {
          first = false;
          capabilities.drawCalls = renderer.info.render.drawCalls;
          capabilities.triangles = renderer.info.render.triangles;
          if (renderer.info.render.drawCalls !== 2) throw Error('Expected 2 draws, got ' + renderer.info.render.drawCalls);
        }
      },
      async finish() {
        if (device) await device.queue.onSubmittedWorkDone();
        else await waitForGLCompletion(gl);
        if (failure) throw failure;
      }
    };
    if (profileGPU) {
      api.measureGPU = (frameAt,count=90) => useGPU ? gpuProbe(api.draw,frameAt,count)
        : measureGLFrames(gl,api.draw,frameAt,count);
    }
    return api;
  } catch (error) {
    await dispose();
    throw error;
  }
}
