// Isolated diagnostic sessions only. Every accepted result belongs to the
// submitted pose. Waiting and reading results happens outside its GPU interval.
import { RendererInspector } from 'three/addons/inspector/RendererInspector.js';

const nextFrame = () => new Promise(resolve => requestAnimationFrame(resolve));

export const GL_COMPLETION_METHOD = 'WebGL2 fenceSync + flush + asynchronous clientWaitSync';

// This boundary includes browser wakeup latency. Groups can redraw the same
// surface without presenting intermediate frames. GPU pass time is collected
// separately using timestamp queries.
export async function waitForGLCompletion(gl) {
  if (gl.isContextLost()) throw Error('WebGL context lost before completion fence');
  const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  if (!fence) throw Error('Could not create WebGL completion fence');
  try {
    gl.flush();
    const deadline = performance.now() + 10000;
    while (performance.now() < deadline) {
      if (gl.isContextLost()) throw Error('WebGL context lost while waiting for completion');
      const status = gl.clientWaitSync(fence, 0, 0);
      if (status === gl.ALREADY_SIGNALED || status === gl.CONDITION_SATISFIED) {
        if (gl.getError() !== gl.NO_ERROR) throw Error('Study WebGL submission failed');
        return;
      }
      if (status !== gl.TIMEOUT_EXPIRED) throw Error('WebGL completion fence wait failed (' + status + ')');
      await new Promise(resolve => setTimeout(resolve, 0));
    }
    throw Error('Timed out waiting for WebGL completion fence');
  } finally { gl.deleteSync(fence); }
}

function report(method) {
  return {method, samplesMs:[], attempted:0, dropped:0, disjoint:0, reason:null};
}

function finishReport(result) {
  const ns = result.samplesMs.map(ms => Math.round(ms * 1e6));
  const unique = [...new Set(ns)].sort((a,b) => a-b);
  const gaps = unique.slice(1).map((n,i) => n - unique[i]);
  result.quantization = {distinct:unique.length, zero:ns.filter(n => n === 0).length,
    smallestObservedStepNs:gaps.length ? Math.min(...gaps) : null};
  return result;
}

export async function measureGLFrames(gl, draw, frameAt, count) {
  const result = report('WebGL2 EXT_disjoint_timer_query_webgl2 / two draws');
  const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  if (!ext || !gl.getQuery(ext.TIME_ELAPSED_EXT, ext.QUERY_COUNTER_BITS_EXT)) {
    result.reason = 'elapsed timestamp queries unavailable';
    return finishReport(result);
  }
  // Chrome drivers may retain a disjoint indication from initialization.
  gl.getParameter(ext.GPU_DISJOINT_EXT);
  const query = gl.createQuery();
  if (!query) {
    result.reason = 'query allocation failed';
    return finishReport(result);
  }
  const limit = performance.now() + 10000 + count * 180;
  try {
    while (result.samplesMs.length < count && result.attempted < count * 3 && performance.now() < limit) {
      await nextFrame();
      if (gl.isContextLost()) throw Error('Context lost during GPU study');
      const frame = frameAt(result.samplesMs.length);
      gl.beginQuery(ext.TIME_ELAPSED_EXT, query);
      try { draw(frame); } finally { gl.endQuery(ext.TIME_ELAPSED_EXT); }
      result.attempted++;
      // Never request the elapsed value until the driver marks it available.
      while (performance.now() < limit) {
        await nextFrame();
        if (gl.isContextLost()) throw Error('Context lost during GPU study');
        if (gl.getParameter(ext.GPU_DISJOINT_EXT)) { result.disjoint++; break; }
        if (gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) {
          const ns = gl.getQueryParameter(query, gl.QUERY_RESULT);
          if (Number.isFinite(ns) && ns >= 0) result.samplesMs.push(ns * 1e-6);
          break;
        }
      }
    }
  } finally { gl.deleteQuery(query); }
  result.dropped = result.attempted - result.samplesMs.length;
  if (result.samplesMs.length < count) result.reason = 'insufficient valid timestamp samples';
  return finishReport(result);
}

// Three's public inspector resolves pass timestamps against the original frame
// ID. The scalar resolveTimestampsAsync fallback alone can repeat a prior value.
export function createStudyGPUProbe(renderer, available) {
  let waiting = null;
  if (available) {
    class StudyInspector extends RendererInspector {
      resolveFrame(frame) {
        if (!waiting || frame.frameId !== waiting.id) return;
        const pass = frame.renders[0];
        const singlePass = frame.renders.length === 1 && frame.computes.length === 0;
        waiting.complete(singlePass && !pass.gpuNotAvailable && Number.isFinite(pass.gpu) && pass.gpu >= 0
          ? pass.gpu : null);
      }
    }
    renderer.inspector = new StudyInspector();
  }
  return async (draw, frameAt, count) => {
    const result = report('WebGPU timestamp-query / Three RendererInspector / single two-draw pass');
    if (!available) {
      result.reason = 'timestamp-query unavailable on the actual device';
      return finishReport(result);
    }
    const limit = performance.now() + 10000 + count * 180;
    while (result.samplesMs.length < count && result.attempted < count * 3 && performance.now() < limit) {
      await nextFrame();
      const frame = frameAt(result.samplesMs.length);
      result.attempted++;
      let timeout;
      try {
        const ms = await new Promise((resolve, reject) => {
          // The engine already began its current NodeFrame before this RAF.
          waiting = {id:renderer.info.frame, complete:resolve};
          timeout = setTimeout(() => resolve(null), 400);
          try { draw(frame); } catch (error) { reject(error); }
        });
        if (ms !== null) result.samplesMs.push(ms);
      } finally {
        clearTimeout(timeout);
        waiting = null;
      }
    }
    result.dropped = result.attempted - result.samplesMs.length;
    if (result.samplesMs.length < count) result.reason = 'insufficient resolved single-pass frames';
    return finishReport(result);
  };
}
