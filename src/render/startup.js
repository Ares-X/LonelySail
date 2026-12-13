import { COLOR_FORMAT, DEPTH_FORMAT, DOCK_COLOR_FORMAT, DOCK_DEPTH_FORMAT } from './context.js';
import { haltVoyage, runtimeHalted } from '../startup/runtime-status.js';
import { bootWork, retryOnWebGL2 } from '../startup/cover-state.js';
import { RT, RenderResolution, rememberRenderLevel, tierPipelines } from './targets.js';
import { State, canvasTarget, fullscreen, preparePipelines, setU, stripQuad, targetFormat, utilitiesReady, vertexLayout } from './gpu.js';
import { NW } from '../shaders/sky.js';
import { Waves } from '../world/waves.js';
import { Schools } from '../wildlife/schools.js';
import { PR } from './programs.js';
import { propPipelines } from './props.js';
import { bindMantleSculpt, bindSleeperRelief } from '../world/sleeper-relief.js';
import { bakeOceanTextures, oceanBakePipelines } from './static-targets.js';
import { ripplePipelines } from './passes/ripples.js';
import { bindWindPatches } from './voyage-uniforms.js';
import { bowSheetMesh, rigSpanMesh, sprayPointMesh, vesselLayout } from '../vessels/vessel-mesh.js';
import { showerFBO } from './static-targets.js';
import { islandAttributes, reliefInstances } from '../world/coastlines.js';

let pipelinesReady=false, sleeperReady=false, templeReady=false;
// Every pipeline of one tier's frame: with the scene drawn into a multisampled target (the high and medium tiers), or
// without (the low tier and the safe mode, which draw every program into the single-sample target). Another combination
// of program, target and state compiles when it is first drawn.
function startupPipelines(multisampled) {
  const sea=vertexLayout([{loc:0,size:3}]), lip=vertexLayout([{loc:0,size:2}]), image=targetFormat([COLOR_FORMAT]);
  const scene=targetFormat([COLOR_FORMAT],DEPTH_FORMAT), sceneSamples=multisampled ? targetFormat([COLOR_FORMAT],DEPTH_FORMAT,4) : scene, shadow=targetFormat([],DEPTH_FORMAT);
  // Vessel meshes: the hull, a mesh with a tiller sleeve, one with sail battens, and the running rig (casts a shadow only).
  const solid=[{loc:0,size:3},{loc:1,size:3},{loc:2,size:3},{loc:3,size:1}];
  const vessels=[vesselLayout(solid), vesselLayout([...solid,{loc:4,size:2}]), vesselLayout([...solid,{loc:5,size:2}])];
  const rig=vesselLayout([{loc:0,size:3},{loc:1,size:3},{loc:2,size:3,constant:[0,0,0]},{loc:3,size:1,constant:[0]}]);
  // Land meshes: bare, with a survey, with an ice parent (all three read their other attributes as constants), and the relief lattice.
  const land=[{loc:0,size:2}], surveyed=[...land,{loc:1,size:4}], ice=[...surveyed,{loc:2,size:2},{loc:3,size:4}];
  const lattice=vertexLayout(islandAttributes(land,true),reliefInstances);
  // A floe's rim lattice and its slab and break; a flying fish and its pose, heading and bank; a ripple's grid and its source and direction.
  const floe=vertexLayout([{loc:0,size:3}],[{loc:1,size:4},{loc:2,size:4}]);
  const flyingFish=vertexLayout(solid,[{loc:4,size:4},{loc:5,size:4},{loc:6,size:4}]), rings=vertexLayout([{loc:0,size:2}],[{loc:1,size:4},{loc:2,size:4}]);
  const terrain=[...[land,surveyed,ice].map(attributes=>[vertexLayout(islandAttributes(attributes)),State.opaque,State.depthOnly]),[lattice,State.opaqueCulled,State.depthOnlyCulled]];
  // The mirror has no culling, so its relief lattice draws with the flat states; its single-sample target is the same format as the shaded image's.
  const pipelines = [
    // Berths and lighthouses (the mirror and the shaded image take the single-sample target), their shadow, and the camp's props.
    [PR.harbour,scene,vessels[0],State.opaque],
    [PR.harbour,sceneSamples,vessels[0],State.opaque],
    [PR.worksShadow,shadow,vessels[0],State.caster],
    ...propPipelines(scene,sceneSamples),
    [PR.isl,scene,lattice,State.opaque], [PR.islDepth,scene,lattice,State.depthOnly],
    // The running rig is drawn solid only into single-sample targets; the main ×4 view draws it filtered.
    ...[...vessels,rig].map(mesh=>[PR.boat,scene,mesh,State.opaque]),
    ...terrain.flatMap(([mesh,shade,depth])=>[[PR.isl,scene,mesh,shade],[PR.islDepth,scene,mesh,depth],[PR.islResolve,sceneSamples,mesh,shade]]),
    // The sea's depth alone: before its colour in a single-sample scene, and in the shaded image beneath a smaller sea image.
    ...(PR.oceanDepth ? [[PR.oceanDepth,scene,sea,State.depthOnly]] : []), oceanPipeline(PR.ocean,multisampled),
    [PR.oceanResolve,sceneSamples,sea,State.opaque], [PR.sky,sceneSamples,fullscreen,State.behind], [PR.sky,image,fullscreen,State.overlay], [PR.skyUpsample,sceneSamples,fullscreen,State.behind], [PR.sky,sceneSamples,fullscreen,State.skySharp],
    [PR.reflection,image,fullscreen,State.overlay], [PR.bright,image,fullscreen,State.overlay], [PR.down,image,fullscreen,State.overlay],
    [PR.up,image,fullscreen,State.additive], [PR.comp,canvasTarget,fullscreen,State.overlay],
    ...vessels.map(mesh=>[PR.boat,sceneSamples,mesh,State.opaque]),
    ...[...vessels,rig].map(mesh=>[PR.shadow,shadow,mesh,State.caster]),
    [PR.shower,showerFBO[0],fullscreen,State.overlay], [PR.retina,targetFormat(['rgba8unorm']),fullscreen,State.overlay],
    [PR.rigging,sceneSamples,rigSpanMesh,State.blended], [PR.pts,sceneSamples,sprayPointMesh,State.blended],
    [PR.rain,sceneSamples,stripQuad,State.blended], [PR.bowSheets,sceneSamples,bowSheetMesh,State.blended], [PR.overBow,sceneSamples,fullscreen,State.blended],
    [PR.glow,sceneSamples,fullscreen,State.additiveTested], [PR.glow,sceneSamples,fullscreen,State.probe],
    [PR.lightning,sceneSamples,stripQuad,State.lightning], [PR.lightning,scene,stripQuad,State.blended],
    // The sea mist and camp fire: their own targets, and the composite onto the colour of the resolved scene.
    [PR.pineShadow,targetFormat(['rgba8unorm']),fullscreen,State.overlay], [PR.mist,image,fullscreen,State.overlay],
    [PR.mistUp,image,fullscreen,State.blended], [PR.lanternFog,image,fullscreen,State.additive], [PR.campFlame,image,fullscreen,State.overlay], [PR.campFire,image,fullscreen,State.blended],
    // The particles drawn after a mist or fire has resolved the scene go on the single-sample target; the low tier draws them there always.
    [PR.pts,scene,sprayPointMesh,State.blended],
    [PR.rain,scene,stripQuad,State.blended], [PR.bowSheets,scene,bowSheetMesh,State.blended], [PR.overBow,scene,fullscreen,State.blended],
    [PR.glow,scene,fullscreen,State.additiveTested],
    // Wave lips and the sea spray: in the scene pass, and the spray also after a resolve.
    [PR.breakerLips,sceneSamples,lip,State.blended],
    [PR.spindrift,sceneSamples,fullscreen,State.blended], [PR.breakerSpray,sceneSamples,fullscreen,State.blended],
    [PR.spindrift,scene,fullscreen,State.blended], [PR.breakerSpray,scene,fullscreen,State.blended],
    // The dock preview cards: the boat and its rig on an 8-bit sRGB card (its shadow pass is the vessel shadow's).
    ...[...vessels,rig].map(mesh=>[PR.boat,targetFormat([DOCK_COLOR_FORMAT],DOCK_DEPTH_FORMAT),mesh,State.opaque]),
    // The reef apparition, the drifting floes, the fishing gear, the flying fish with their rings, the whale's blow, and the temple's water column and snow.
    [PR.deepOne,sceneSamples,fullscreen,State.blendedCullFrontWritten], [PR.deepOne,scene,fullscreen,State.blendedCullFrontWritten], [PR.deepOne,scene,fullscreen,State.blendedCullBackWritten],
    [PR.driftIce,sceneSamples,floe,State.opaque], [PR.driftIce,sceneSamples,floe,State.submerged], [PR.driftIce,scene,floe,State.opaque], [PR.driftIce,scene,floe,State.submerged],
    [PR.tackle,sceneSamples,vessels[0],State.opaque], [PR.tackle,scene,vessels[0],State.opaque],
    [PR.flyingFish,sceneSamples,flyingFish,State.opaque], [PR.flyingFish,scene,flyingFish,State.opaque],
    [PR.flyingRings,sceneSamples,rings,State.blended], [PR.flyingRings,scene,rings,State.blended],
    [PR.whaleBreath,sceneSamples,fullscreen,State.blended], [PR.whaleBreath,scene,fullscreen,State.blended],
    [PR.undersea,sceneSamples,fullscreen,State.opaque], [PR.undersea,scene,fullscreen,State.opaque],
    [PR.plankton,sceneSamples,fullscreen,State.additiveTested], [PR.plankton,scene,fullscreen,State.additiveTested],
    // The lantern jellies (a bell grid with one pose each, as a ripple's), the star tide's swimmer map, and the reef swimmers: their skin (also in the mirror) and wake grid.
    [PR.jellies,sceneSamples,rings,State.blended], [PR.jellies,scene,rings,State.blended],
    [PR.nightSwimmers,targetFormat(['rgba8unorm']),vertexLayout([],[{loc:0,size:4},{loc:1,size:4}]),State.additive],
    [PR.reefSkin,sceneSamples,vessels[0],State.opaque], [PR.reefSkin,scene,vessels[0],State.opaque],
    [PR.reefWake,sceneSamples,lip,State.blended], [PR.reefWake,scene,lip,State.blended]
  ];
  return pipelines.filter(([program])=>!program.absent);
}
// The sea's colour pipeline of one tier, for the open sea (PR.ocean) or the reef temple's (PR.oceanTemple).
function oceanPipeline(P,multisampled) {
  return [P,targetFormat([COLOR_FORMAT],DEPTH_FORMAT),vertexLayout([{loc:0,size:3}]),PR.oceanDepth && !multisampled ? State.depthEqual : State.opaque];
}
// The sea near the reef temple adds its trench to the open sea's shader, which under WebGL2 on Windows took FXC longer
// than the 89 s a cold start may (#611). Nothing near the start of a voyage shows it, so it compiles after the first frame,
// for both tiers, and drawOceanSurface draws the open sea until `templeReady`.
const templePipelines=multisampled=>PR.oceanTemple.absent ? [] : [oceanPipeline(PR.oceanTemple,multisampled)];
// The sleeper's three pipelines take 10 to 14 s each to compile with a cold shader cache (370 KB of fragment WGSL), ten
// times the other hundred together, so the first frame does not wait for them: they compile after it, for the tier it
// draws and for the other, and drawVeils skips the sleeper until `sleeperReady` (its mirror and the low tier draw single-sample).
function sleeperPipelines(multisampled) {
  const scene=targetFormat([COLOR_FORMAT],DEPTH_FORMAT), sceneSamples=multisampled ? targetFormat([COLOR_FORMAT],DEPTH_FORMAT,4) : scene;
  return [[PR.sleeper,sceneSamples,fullscreen,State.blendedCullFront], [PR.sleeper,scene,fullscreen,State.blendedCullFront], [PR.sleeper,scene,fullscreen,State.blendedCullBack]]
    .filter(([program])=>!program.absent);
}
function finishStartupPrograms() {
  bindWindPatches([PR.ocean, PR.oceanResolve]);
  // Water parcels use the same dispersion as boat physics at both foam ages.
  const foamLag=new Float32Array(NW*4);
  for(let i=0;i<NW;i++){
    const w=Waves.om[i];
    foamLag.set([Math.cos(.85*w),Math.sin(.85*w),Math.cos(2.4*w),Math.sin(2.4*w)],i*4);
  }
  setU(PR.ocean,'uFoamLag',foamLag);
  Schools.bindPoses(PR.ocean);
  if (!PR.sleeper.absent) {
    bindSleeperRelief(PR.sleeper);
    bindMantleSculpt(PR.sleeper);
  }
  bakeOceanTextures();
}

// Pipelines compile off the main thread while the CPU builds the world. The tier compiled here is the one the first
// scene targets are allocated for; the other follows once the first frame can be drawn, so that a switch of tier finds its
// pipelines compiled (targets.js waits for them if it comes sooner).
function startRenderer(onReady) {
  rememberRenderLevel();
  const multisampled=!RT.skipMSAA && RenderResolution.profile().multisample;
  const uses=[...startupPipelines(multisampled),...oceanBakePipelines(),...ripplePipelines()], started=performance.now();
  tierPipelines.compile=tier=>preparePipelines(startupPipelines(tier));
  bootWork('renderer',0,uses.length);
  bootWork('world',1,1);
  const compiled=Promise.all([preparePipelines(uses,(done,total,fraction)=>bootWork('renderer',done,total,fraction)),utilitiesReady]);
  tierPipelines.begin(multisampled,compiled);
  compiled.then(()=>{
    if (runtimeHalted) return;
    document.documentElement.dataset.pipelineMs=Math.round(performance.now()-started);
    finishStartupPrograms();
    pipelinesReady=true;
    onReady();
    if(!RT.skipMSAA) tierPipelines.prepare(!multisampled);
    const temple=[...templePipelines(multisampled),...(RT.skipMSAA ? [] : templePipelines(!multisampled))];
    preparePipelines(temple).then(()=>{ templeReady=true; },error=>{
      if (!runtimeHalted) console.error(error);
    });
    const sleeper=[...sleeperPipelines(multisampled),...(RT.skipMSAA ? [] : sleeperPipelines(!multisampled))];
    preparePipelines(sleeper).then(()=>{ sleeperReady=true; },error=>{
      if (!runtimeHalted) console.error(error);
    });
  }).catch(error=>{
    // A bad module or a lost device is reported before the pipelines reject, and names the cause. WebGPU that cannot
    // compile them hands the tab to WebGL2.
    if (!runtimeHalted && !retryOnWebGL2(error)) haltVoyage('海面未能启动。请刷新页面重试。',error);
    console.error(error);
  });
}

export { pipelinesReady, sleeperReady, startRenderer, templeReady };
