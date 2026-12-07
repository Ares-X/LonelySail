import { ACESFilmicToneMapping, DirectionalLight, FogExp2, HemisphereLight, PerspectiveCamera, REVISION, Scene, WebGLCoordinateSystem, WebGPUCoordinateSystem, WebGPURenderer } from 'three/webgpu';
import { cloudInterval, createCloudSky } from './clouds.js';
import { createGPUDiagnostics } from './diagnostics.js';
import { createOcean } from './ocean.js';
import { createRain } from './rain.js';
import { createSceneAssets } from './scene-assets.js';

async function requestWebGPU() {
  if (!navigator.gpu) throw new Error('WebGPU API unavailable');
  const adapter = await navigator.gpu.requestAdapter({powerPreference: 'high-performance', featureLevel: 'compatibility'});
  if (!adapter) throw new Error('WebGPU adapter unavailable');
  // r187 disables MSAA on devices without core-features-and-limits. Request the
  // optional features used by this graph and its diagnostics when advertised.
  const requiredFeatures = ['core-features-and-limits', 'timestamp-query'].filter(name => adapter.features.has(name));
  const device = await adapter.requestDevice({requiredFeatures});
  return {device, info: adapter.info};
}

function positionCamera(camera, source, coordinateSystem) {
  camera.position.fromArray(source.pos);
  camera.up.fromArray(source.up);
  camera.lookAt(source.tgt[0], source.tgt[1], source.tgt[2]);
  camera.coordinateSystem = coordinateSystem;
  const m = camera.projectionMatrix.fromArray(source.proj).elements;
  // The game lens already contains portrait and scene-specific lens shifts.
  // Convert only clip Z from OpenGL [-w,w] to WebGPU [0,w].
  camera.near = m[14] / (m[10] - 1);
  camera.far = 60000;
  if (coordinateSystem === WebGPUCoordinateSystem) {
    for (let i = 2; i < 16; i += 4) m[i] = .5 * (m[i] + m[i + 1]);
  }
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
}

export async function createRenderer({canvas, requested, onLost}) {
  const gpu = requested === 'webgpu' ? await requestWebGPU() : null;
  const profileGPU = gpu?.device.features.has('timestamp-query') &&
    new URLSearchParams(location.search).get('gpuProfile') === '1';
  let renderer;
  try {
    renderer = new WebGPURenderer({trackTimestamp:profileGPU, canvas, device: gpu?.device, forceWebGL: !gpu,
      antialias: true, samples: 4, alpha: false, powerPreference: 'high-performance'});
  } catch (error) {
    gpu?.device.destroy();
    throw error;
  }
  let disposed = false, failure = null, established = false;
  let sky, ocean, rain, assets;
  function fail(reason) {
    if (disposed || failure) return;
    failure = new Error(reason);
    if (established) onLost?.(failure.message);
  }
  renderer.onDeviceLost = info => fail(info.api + ' device lost: ' + (info.message || info.reason));
  renderer.onError = info => fail(info.api + ' ' + info.type + ': ' + info.message);
  renderer.debug.onShaderError = (gl, program, vs, fs) => fail('WebGL shader: ' +
    [gl.getProgramInfoLog(program), gl.getShaderInfoLog(vs), gl.getShaderInfoLog(fs)].filter(Boolean).join(' '));
  if (gpu) gpu.device.lost.then(info => fail('WebGPU device lost: ' + (info.message || info.reason)));
  async function dispose() {
    if (disposed) return;
    disposed = true;
    assets?.dispose();
    rain?.dispose();
    ocean?.dispose();
    sky?.dispose();
    // A supplied device belongs to us. Wait for Three to release its resources.
    try {
      if (renderer.initialized) await renderer.dispose();
    } finally {
      gpu?.device.destroy();
    }
  }
  try {
    try {
      await renderer.init();
    } catch (cause) {
      const api = gpu ? 'WebGPU' : 'WebGL2';
      throw new Error(api + ' graphics context initialization failed: ' + cause.message, {cause});
    }
    if (failure) throw failure;
    const isWebGPU = renderer.coordinateSystem === WebGPUCoordinateSystem;
    if (!isWebGPU && renderer.coordinateSystem !== WebGLCoordinateSystem) throw new Error('Unknown Three.js backend');
    // Three may automatically downgrade within init(). Let the coordinator retry
    // on a fresh canvas and preserve the actual cause in the experiment report.
    if (!!gpu !== isWebGPU) throw new Error('Three.js could not initialize the requested backend');
    const gl = isWebGPU ? null : renderer.getContext();
    const debug = gl?.getExtension('WEBGL_debug_renderer_info');
    if (gl && !gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) {
      throw new Error('Three.js offshore reflection needs a renderable half-float color target');
    }
    const capabilities = {
      threeRevision: REVISION,
      adapter: isWebGPU ? gpu.info?.description || gpu.info?.architecture || gpu.info?.vendor || 'unavailable'
        : debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
      features: isWebGPU ? Array.from(gpu.device.features).sort() : gl.getSupportedExtensions().sort(),
      maxTextureDimension2D: isWebGPU ? gpu.device.limits.maxTextureDimension2D : gl.getParameter(gl.MAX_TEXTURE_SIZE),
      timestampQuery: isWebGPU ? gpu.device.features.has('timestamp-query') : !!gl.getExtension('EXT_disjoint_timer_query_webgl2'),
      depthRange: isWebGPU ? '0..1' : '-1..1',
      sceneColor: 'linear RGBA16F',
      samples: renderer.samples,
      cloudHistorySeconds: cloudInterval
    };
    renderer.toneMapping = ACESFilmicToneMapping;
    const scene = new Scene();
    const camera = new PerspectiveCamera();
    const diagnostics = profileGPU ? createGPUDiagnostics(renderer, scene, camera) : null;
    const sunlight = new DirectionalLight(), skylight = new HemisphereLight();
    scene.fog = new FogExp2();
    sky = await createCloudSky({renderer, device: gpu?.device,
      requestCompute: new URLSearchParams(location.search).get('cloudCompute') === '1'});
    capabilities.cloudHistory = sky.historyInfo;
    ocean = createOcean();
    rain = createRain();
    assets = createSceneAssets(scene);
    scene.backgroundNode = sky.background;
    scene.add(sunlight, skylight, ocean.mesh, rain.mesh);
    let width = 0, height = 0;
    function prepare(frame) {
      if (failure) throw failure;
      if (disposed) throw new Error('Renderer disposed');
      if (width !== frame.width || height !== frame.height) {
        width = frame.width;
        height = frame.height;
        renderer.setSize(width, height, false);
      }
      positionCamera(camera, frame.camera, renderer.coordinateSystem);
      const {sky: light, weather} = frame;
      sunlight.position.fromArray(light.sunDir);
      sunlight.color.fromArray(light.sunCol);
      skylight.color.fromArray(light.ambTop);
      skylight.groundColor.fromArray(light.ambBot);
      scene.fog.color.fromArray(light.fogCol);
      scene.fog.density = weather.fog;
      renderer.toneMappingExposure = light.expo;
      sky.update(frame);
      ocean.update(frame);
      rain.update(frame);
      assets.update(frame);
    }
    function render(frame) {
      prepare(frame);
      renderer.render(scene, camera);
      if (failure) throw failure;
    }
    return {
      backend: isWebGPU ? 'webgpu' : 'forceWebGL', capabilities, diagnostics,
      async firstFrame(frame) {
        // Startup-only completion and validation. The normal RAF path never
        // reads back pixels, waits for submissions or pushes error scopes.
        gpu?.device.pushErrorScope('validation');
        try {
          prepare(frame);
          await renderer.compileAsync(scene, camera);
          renderer.render(scene, camera);
          if (gpu) await gpu.device.queue.onSubmittedWorkDone();
          if (gl && (gl.isContextLost() || gl.getError() !== gl.NO_ERROR)) fail('WebGL rejected the first frame');
        } finally {
          if (gpu) {
            const error = await gpu.device.popErrorScope();
            if (error) fail(error.message);
          }
        }
        if (failure) throw failure;
        established = true;
      },
      render,
      setAnimationLoop: callback => renderer.setAnimationLoop(callback),
      dispose
    };
  } catch (error) {
    await dispose();
    throw error;
  }
}
