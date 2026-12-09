import { preparedGraphics } from '../startup/cover-state.js';
import { gl } from './unported-gl.js';

/* ---------------- WebGPU device ---------------- */
// The page shell requested the adapter and device before this script ran.
const canvas = document.getElementById('c');
const { adapter, device } = preparedGraphics();
// Depth lives on the scene and shadow targets; the final canvas pass only writes colour.
const canvasContext = canvas.getContext('webgpu');
const canvasFormat = navigator.gpu.getPreferredCanvasFormat();
canvasContext.configure({ device, format:canvasFormat, alphaMode:'opaque' });
// Scene colour is linear half-float on every WebGPU device, multisampled or not.
const COLOR_FORMAT = 'rgba16float', DEPTH_FORMAT = 'depth24plus';

// What the passes not yet moved to WebGPU still import. Half-float colour is always available now,
// so their sRGB storage path is dead and goes when each pass is ported.
const HAS_FLOAT = true, COLOR_FORMAT_NAME = 'RGBA16F', COLOR_STORAGE = '', colorStorageBinding = 5;
const coastAnisotropy = null, parallelCompile = null, storageScale = new Float32Array([1,1,1,0]);
function setStorageRange() {}

export {
  COLOR_FORMAT, COLOR_FORMAT_NAME, COLOR_STORAGE, DEPTH_FORMAT, HAS_FLOAT, adapter, canvas, canvasContext, canvasFormat,
  coastAnisotropy, colorStorageBinding, device, gl, parallelCompile, setStorageRange, storageScale
};
