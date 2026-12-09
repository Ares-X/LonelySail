import { COLOR_FORMAT, DEPTH_FORMAT, gl } from './context.js';
import { haltVoyage, runtimeHalted } from '../startup/runtime-status.js';
import { bootWork } from '../startup/cover-state.js';
import { State, canvasTarget, fullscreen, preparePipelines, setU, targetFormat, vertexLayout } from './gpu.js';
import { NW } from '../shaders/sky.js';
import { Waves } from '../world/waves.js';
import { Schools } from '../wildlife/schools.js';
import { PR } from './programs.js';
import { bindMantleSculpt, bindSleeperRelief } from '../world/sleeper-relief.js';
import { bakeOceanTextures } from './static-targets.js';
import { bindWindPatches } from './voyage-uniforms.js';
import { vesselLayout } from '../vessels/vessel-mesh.js';

let pipelinesReady=false;
// Every pipeline of the high and medium tiers' frame. Another combination of program, target and
// state (the low tier draws the sky without multisampling) compiles when it is first drawn.
function startupPipelines() {
  const sea=vertexLayout([{loc:0,size:3}]), image=targetFormat([COLOR_FORMAT]);
  const scene=targetFormat([COLOR_FORMAT],DEPTH_FORMAT), sceneSamples=targetFormat([COLOR_FORMAT],DEPTH_FORMAT,4), shadow=targetFormat([],DEPTH_FORMAT);
  // Vessel meshes: the hull, a mesh with a tiller sleeve, one with sail battens, and the running rig (casts a shadow only).
  const solid=[{loc:0,size:3},{loc:1,size:3},{loc:2,size:3},{loc:3,size:1}];
  const vessels=[vesselLayout(solid), vesselLayout([...solid,{loc:4,size:2}]), vesselLayout([...solid,{loc:5,size:2}])];
  const rig=vesselLayout([{loc:0,size:3},{loc:1,size:3},{loc:2,size:3,constant:[0,0,0]},{loc:3,size:1,constant:[0]}]);
  return [
    [PR.ocean,scene,sea,State.opaque], [PR.oceanResolve,sceneSamples,sea,State.opaque], [PR.sky,sceneSamples,fullscreen,State.behind],
    [PR.reflection,image,fullscreen,State.overlay], [PR.bright,image,fullscreen,State.overlay], [PR.down,image,fullscreen,State.overlay],
    [PR.up,image,fullscreen,State.additive], [PR.comp,canvasTarget,fullscreen,State.overlay],
    ...vessels.map(mesh=>[PR.boat,sceneSamples,mesh,State.opaque]),
    ...[...vessels,rig].map(mesh=>[PR.shadow,shadow,mesh,State.caster])
  ];
}
function finishStartupPrograms() {
  // 未移植：岛的浮雕贴图槽位。
  for (const program of [PR.isl, PR.islDepth, PR.islResolve]) {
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
  setU(PR.ocean,'uFoamLag',foamLag);
  Schools.bindPoses(PR.ocean);
  bindSleeperRelief(PR.sleeper);
  bindMantleSculpt(PR.sleeper);
  bakeOceanTextures();
}

// Pipelines compile off the main thread while the CPU builds the world.
function startRenderer(onReady) {
  const uses=startupPipelines(), started=performance.now();
  bootWork('renderer','正在准备航行画面',0,uses.length+2);
  preparePipelines(uses,(done,total)=>bootWork('renderer','正在准备航行画面',done,total+2)).then(()=>{
    if (runtimeHalted) return;
    document.documentElement.dataset.pipelineMs=Math.round(performance.now()-started);
    finishStartupPrograms();
    pipelinesReady=true;
    bootWork('renderer','正在绘制海面',uses.length+1,uses.length+2);
    onReady();
  }).catch(error=>{
    haltVoyage('海面未能启动。请刷新页面重试。',error);
    console.error(error);
  });
}

export { pipelinesReady, startRenderer };
