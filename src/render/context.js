import { preparedGraphics } from '../startup/cover-state.js';
import { gl } from './unported-gl.js';
import { haltVoyage, runtimeHalted } from '../startup/runtime-status.js';

/* ---------------- WebGPU device ---------------- */
// The page shell requested the adapter and device before this script ran.
const canvas = document.getElementById('c');
const { adapter, device } = preparedGraphics();
// A validation or out-of-memory error from any command. Pipelines rejected at startup are reported by
// preparePipelines with more detail, so only the first report counts.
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

// What the passes not yet moved to WebGPU still import. Half-float colour is always available now,
// so their sRGB storage path is dead and goes when each pass is ported.
const HAS_FLOAT = true, COLOR_FORMAT_NAME = 'RGBA16F', COLOR_STORAGE = '', colorStorageBinding = 5;
const coastAnisotropy = null, parallelCompile = null, storageScale = new Float32Array([1,1,1,0]);

export {
  COLOR_FORMAT, COLOR_FORMAT_NAME, COLOR_STORAGE, DEPTH_FORMAT, DOCK_COLOR_FORMAT, DOCK_DEPTH_FORMAT, HAS_FLOAT, adapter, canvas, canvasContext, canvasFormat,
  coastAnisotropy, colorStorageBinding, device, gl, parallelCompile, storageScale
};
