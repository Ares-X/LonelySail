// r187's official inspector matches asynchronous timestamp results to frame and
// pass IDs. A scalar resolveTimestampsAsync() can also return its last value.
import { RendererInspector } from 'three/addons/inspector/RendererInspector.js';

export function createGPUDiagnostics(renderer, scene, camera) {
  let capture = null;
  class VoyageInspector extends RendererInspector {
    addFrame(frame) {
      if (capture && frame.startTime >= capture.start && frame.renders.length) {
        const {render, memory} = renderer.info;
        capture.pending.set(frame.frameId, {
          drawCalls: render.drawCalls, triangles: render.triangles, trackedBytes: memory.total,
          textureBytes: memory.texturesSize, attributeBytes: memory.attributesSize + memory.indexAttributesSize
        });
      }
      super.addFrame(frame);
    }

    resolveFrame(frame) {
      const counters = capture?.pending.get(frame.frameId);
      if (!counters) return;
      capture.pending.delete(frame.frameId);
      const elapsedMs = {};
      const seen = new Set();
      // renders is already a flat list; walking children too would count
      // the reflection twice. Each timestamp measures a real GPU pass body.
      for (const pass of [...frame.renders, ...frame.computes]) {
        if (seen.has(pass.uid) || pass.gpuNotAvailable || !Number.isFinite(pass.gpu) || pass.gpu < 0) {
          capture.dropped++;
          return;
        }
        seen.add(pass.uid);
        let name;
        if (pass.scene === scene) name = pass.camera === camera ? 'mainScene' : 'sceneReflection';
        else if (pass.name === 'Cloud history') name = pass.isComputeStats ? 'cloudHistoryCompute' : 'cloudHistory';
        else if (pass.name === 'Output Color Transform') name = 'canvasOutput';
        else name = pass.isComputeStats ? 'otherCompute' : 'otherRender';
        elapsedMs[name] = (elapsedMs[name] || 0) + pass.gpu;
      }
      capture.samples.push({frameId: frame.frameId, elapsedMs, ...counters});
    }
  }
  renderer.inspector = new VoyageInspector();
  return {
    beginCapture() {
      capture = {start:performance.now(), samples:[], pending:new Map(), dropped:0};
    },
    endCapture() {
      const {samples, pending, dropped} = capture;
      capture = null;
      return {method:'Three RendererInspector / WebGPU timestamp-query', samples,
        skippedIncomplete:pending.size + dropped};
    }
  };
}
