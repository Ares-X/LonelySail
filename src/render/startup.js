import { gl, parallelCompile } from './context.js';
import { QS } from '../voyage/catalog.js';
import { haltVoyage, runtimeHalted } from '../startup/runtime-status.js';
import { bootWork } from '../startup/cover-state.js';
import { finishProgramQueue, startupPrograms } from './webgl.js';
import { NW } from '../shaders/sky.js';
import { Waves } from '../world/waves.js';
import { Schools } from '../wildlife/schools.js';
import { PR } from './programs.js';
import { bindMantleSculpt, bindSleeperRelief } from '../world/sleeper-relief.js';
import { bakeOceanTextures } from './static-targets.js';
import { bindWindPatches } from './voyage-uniforms.js';

function finishStartupPrograms() {
  finishProgramQueue();
  // These samplers are active even on open ocean before the first coast tile.
  // Unit 0 can hold the same scene colour texture the single-sample pass writes.
  for (const program of [PR.boat, PR.isl, PR.islDepth, PR.islResolve]) {
    gl.useProgram(program.p);
    gl.uniform1i(program.u.uIslandReliefMap, 14);
    gl.uniform1i(program.u.uLastReliefMap, 15);
  }
  bindWindPatches([PR.ocean, PR.oceanResolve]);
  // Water parcels use the same dispersion as boat physics at both foam ages.
  const foamLag=new Float32Array(NW*4);
  for(let i=0;i<NW;i++){
    const w=Waves.om[i];
    foamLag.set([Math.cos(.85*w),Math.sin(.85*w),Math.cos(2.4*w),Math.sin(2.4*w)],i*4);
  }
  gl.useProgram(PR.ocean.p);
  gl.uniform4fv(PR.ocean.u.uFoamLag,foamLag);
  Schools.bindPoses(PR.ocean);
  bindSleeperRelief(PR.sleeper);
  bindMantleSculpt(PR.sleeper);
  bakeOceanTextures();
}

function startGameWebGL(onReady) {
  const testing=QS.has('test'), total=startupPrograms.length;
  let linked=0;
  function linkPrograms() {
    if (runtimeHalted || gl.isContextLost()) return;
    try {
      const deadline=performance.now()+8;
      for (const link of startupPrograms) {
        if (link.finished) continue;
        if (!testing && parallelCompile && !gl.getProgramParameter(link.p,parallelCompile.COMPLETION_STATUS_KHR)) continue;
        link.finish();
        link.finished=true;
        linked++;
        // Without parallel compilation, checking a link can block on the GPU.
        // Yield to input and paint between batches of completed programs.
        if (!testing && performance.now() >= deadline) break;
      }
      if (linked < total) {
        bootWork('renderer','正在准备航行画面',linked,total+2);
        requestAnimationFrame(linkPrograms);
        return;
      }
      finishStartupPrograms();
      bootWork('renderer','正在绘制海面',total+1,total+2);
      onReady();
    } catch (error) {
      haltVoyage('海面未能启动。请刷新页面重试。',error.stack || String(error));
      console.error(error);
    }
  }
  bootWork('renderer','正在准备航行画面',0,total+2);
  if (testing) linkPrograms();
  else requestAnimationFrame(linkPrograms);
}

export { startGameWebGL };
