import { bootRoot, preparedGraphics, retryOnWebGL2, startupText } from '../startup/cover-state.js';
import { haltVoyage, runtimeHalted } from '../startup/runtime-status.js';

/* ---------------- GPU device ---------------- */
// The page shell opened the device before this script ran (src/startup/cover.js): WebGPU, or WebGL2 where WebGPU is
// missing or failed. graphics: {api, ...} as the backend of src/render/gpu.js takes it, plus what the rest of the game
// knows of the device whichever API draws: adapterInfo (vendor, architecture, device, description), maxTextureSize, and
// deviceLost, a promise that settles with {reason, message} if the device is lost.
// GPU adapter information identifies the hardware, while navigator.vendor identifies WebKit.
const webkitEngine = navigator.vendor === 'Apple Computer, Inc.';
const canvas = document.getElementById('c');
const prepared = preparedGraphics();
const graphics = prepared.api === 'webgl2' ? webgl2Graphics(prepared) : webgpuGraphics(prepared);
function webgpuGraphics({adapter, device}) {
  // A validation or out-of-memory error from any command, a WGSL error among them. Only the first report counts: what
  // follows it (a rejected pipeline, a draw with an invalid object) is its consequence. While the voyage is still
  // starting, the tab reloads on WebGL2 instead.
  device.addEventListener('uncapturederror', ({error}) => {
    // A GPUError is not an Error: it has a message and no text form of its own.
    const cause = `${error.constructor.name}: ${error.message}`;
    if (!runtimeHalted && !(bootRoot.dataset.boot === 'loading' && retryOnWebGL2(cause))) haltVoyage(startupText('renderDrawFault'), cause);
  });
  // Depth lives on the scene and shadow targets; the final canvas pass only writes colour.
  const canvasContext = canvas.getContext('webgpu'), canvasFormat = navigator.gpu.getPreferredCanvasFormat();
  canvasContext.configure({device, format:canvasFormat, alphaMode:'opaque'});
  return {api:'webgpu', adapter, device, canvasContext, canvasFormat, adapterInfo:adapter.info,
    maxTextureSize:device.limits.maxTextureDimension2D, deviceLost:device.lost};
}
// The renderer's name comes from WEBGL_debug_renderer_info where the browser gives it ("Apple GPU" on iOS).
function webgl2Graphics({gl, glsl, fallbackReason}) {
  // Half-float colour targets need one of these extensions.
  const floatTargets = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
  const named = gl.getExtension('WEBGL_debug_renderer_info');
  const renderer = gl.getParameter(named ? named.UNMASKED_RENDERER_WEBGL : gl.RENDERER), vendor = gl.getParameter(named ? named.UNMASKED_VENDOR_WEBGL : gl.VENDOR);
  const deviceLost = new Promise(resolve => canvas.addEventListener('webglcontextlost', () => resolve({reason:'unknown', message:'WebGL2 context lost'}), {once:true}));
  return {api:'webgl2', gl, glsl, floatTargets, fallbackReason, canvasFormat:'rgba8unorm', deviceLost, maxTextureSize:gl.getParameter(gl.MAX_TEXTURE_SIZE),
    adapterInfo:{vendor:vendor.toLowerCase().split(/[\s,]/)[0], architecture:'', device:'', description:renderer, isFallbackAdapter:/swiftshader|llvmpipe|software/i.test(renderer)}};
}
const {adapterInfo, maxTextureSize, deviceLost} = graphics;
// The WebGPU device and canvas context, for the local probes (tools/qa-bindings.cjs); undefined on WebGL2.
const {device, canvasContext} = graphics;
// Scene colour is linear half-float, multisampled or not (8-bit on a WebGL2 device that cannot draw half floats).
const COLOR_FORMAT = graphics.floatTargets === false ? 'rgba8unorm' : 'rgba16float', DEPTH_FORMAT = 'depth24plus';
// The dock preview cards: 8-bit sRGB colour and 16-bit depth, as the baseline's renderbuffers.
const DOCK_COLOR_FORMAT = 'rgba8unorm-srgb', DOCK_DEPTH_FORMAT = 'depth16unorm';

// Scene colour is stored as drawn, so storage scaling is the identity; the props shaders still read it.
const COLOR_FORMAT_NAME = COLOR_FORMAT === 'rgba16float' ? 'RGBA16F' : 'RGBA8';
const storageScale = new Float32Array([1,1,1,0]);

export {
  COLOR_FORMAT, COLOR_FORMAT_NAME, DEPTH_FORMAT, DOCK_COLOR_FORMAT, DOCK_DEPTH_FORMAT, adapterInfo, canvas, canvasContext, device, deviceLost, graphics,
  maxTextureSize, storageScale, webkitEngine
};
