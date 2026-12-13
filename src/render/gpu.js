import { graphics, webkitEngine } from './context.js';
import {
  State, fullscreen, gpuMemory, linear, makeTarget, observeGpu, observer, renderState, repeat, setU, stripQuad, targetFormat, trilinear, vertexLayout
} from './gpu-common.js';
import { webgl2Backend } from './gpu-webgl2.js';
import { webgpuBackend } from './gpu-webgpu.js';

// The GPU layer every pass draws through, on the API the page shell opened (src/startup/cover.js): WebGPU, or WebGL2
// where it has none. Both take the same WGSL modules; WebGL2 reads naga's GLSL translation of them.
const backend = graphics.api === 'webgl2' ? webgl2Backend(graphics) : webgpuBackend(graphics.device, graphics.canvasContext, graphics.canvasFormat, webkitEngine);
export const {
  beginCommands, beginOcclusion, beginPass, bindBlock, bindTexture, canTimeFrames, canvasTarget, destroyAfterSubmit, draw, endOcclusion, endPass,
  generateMips, makeBuffer, makeIndex, makeMesh, makeTexture, preparePipelines, program, readPixels, resolveDepth, resolveMirror, sampler, submitCommands, textureView,
  timeNextFrame, updateBuffer, uploadImage, utilitiesReady, variant, watchAllocation, withCommands, writeTexture
} = backend;

function drawFS(P, state = State.overlay) { draw(P, fullscreen, state); }
// Point sprites: points [first, first + count) as instanced quads, six corners each (tools/webgpu/translate.cjs). The
// point's index is the instance index, so `streamed` holds the elements from 0 up to first + count.
function drawPoints(P, points, state, first, count, streamed) {
  setU(P, 'uPointPixel', [1 / observer.pass.width, 1 / observer.pass.height]);
  draw(P, points, state, 0, 6, count, streamed, first);
}
// An instanced draw of points, which has no attributes: `count` points in each of `instances`, six corners a point.
function drawPointInstances(P, state, count, instances) {
  setU(P, 'uPointPixel', [1 / observer.pass.width, 1 / observer.pass.height]);
  draw(P, fullscreen, state, 0, 6 * count, instances);
}

export {
  State, drawFS, drawPointInstances, drawPoints, fullscreen, gpuMemory, linear, makeTarget, observeGpu, renderState, repeat, setU, stripQuad,
  targetFormat, trilinear, vertexLayout
};
