import { preparedGraphics } from '../startup/cover-state.js';
import { haltVoyage, runtimeHalted } from '../startup/runtime-status.js';

/* ---------------- WebGPU device ---------------- */
// The page shell requested the adapter and device before this script ran.
const canvas = document.getElementById('c');
const { adapter, device } = preparedGraphics();
// A validation or out-of-memory error from any command, a WGSL error among them. Only the first report counts: what
// follows it (a rejected pipeline, a draw with an invalid object) is its consequence.
device.addEventListener('uncapturederror', ({error}) => {
  // A GPUError is not an Error: it has a message and no text form of its own.
  if (!runtimeHalted) haltVoyage('显卡报告了绘制错误。请刷新页面重试。', `${error.constructor.name}: ${error.message}`);
});
// Depth lives on the scene and shadow targets; the final canvas pass only writes colour.
const canvasContext = canvas.getContext('webgpu');
const canvasFormat = navigator.gpu.getPreferredCanvasFormat();
canvasContext.configure({ device, format:canvasFormat, alphaMode:'opaque' });
// Scene colour is linear half-float on every WebGPU device, multisampled or not.
const COLOR_FORMAT = 'rgba16float', DEPTH_FORMAT = 'depth24plus';
// The dock preview cards: 8-bit sRGB colour and 16-bit depth, as the baseline's renderbuffers.
const DOCK_COLOR_FORMAT = 'rgba8unorm-srgb', DOCK_DEPTH_FORMAT = 'depth16unorm';

// What the rest of the game knows of the device, the same whichever API draws: the adapter's description, the largest
// texture side, and a promise that settles with {reason, message} if the device is lost.
const adapterInfo = adapter.info, maxTextureSize = device.limits.maxTextureDimension2D, deviceLost = device.lost;

// Scene colour is half-float on every WebGPU device, so storage scaling is the identity; the props shaders still read it.
const COLOR_FORMAT_NAME = 'RGBA16F';
const storageScale = new Float32Array([1,1,1,0]);

export {
  COLOR_FORMAT, COLOR_FORMAT_NAME, DEPTH_FORMAT, DOCK_COLOR_FORMAT, DOCK_DEPTH_FORMAT, adapter, adapterInfo, canvas, canvasContext, canvasFormat,
  device, deviceLost, maxTextureSize, storageScale
};
