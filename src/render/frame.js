import { Activity } from '../voyage/activity.js';
import { Boat } from '../vessels/boat-state.js';
import { runtimeHalted } from '../startup/runtime-status.js';
import { Globe, templeSite } from '../world/geography.js';
import { M4 } from '../core/math.js';
import { beginCommands, beginPass, depthWriters, endPass, replayDepth, submitCommands } from './gpu.js';
import { pipelinesReady } from './startup.js';
import { Waves } from '../world/waves.js';
import { WMap, Weather, elderWeather } from '../world/weather.js';
import { Fish } from '../wildlife/flying-fish.js';
import { DriftIce } from '../wildlife/ice-and-reef.js';
import { LanternJellies, Schools, StarTide } from '../wildlife/schools.js';
import { Birds } from '../wildlife/seabirds.js';
import { vessel } from './scene-resources.js';
import { RT, resize } from './targets.js';
import { Storm } from '../world/trail-and-storm.js';
import { Cam } from '../voyage/camera.js';
import { S } from '../voyage/state.js';
import { drawFilteredRigging, drawVesselShadow, drawWorksShadow } from './passes/vessels.js';
import { collectHarbourObjects, lighthouseBeacons } from './harbour-pass.js';
import { ElderGaze, drawUndersea, drawVeils } from './passes/apparitions.js';
import {
  drawLightning, drawRainAndSpray, drawSeaMist, drawSpindrift, drawVoyageSky, seaMistWeather, updateShowerAtlas,
  updateSkyReflection
} from './passes/atmosphere.js';
import { drawNavigationLights, drawSurfaceObjects } from './passes/surface-objects.js';
import { copyOceanSurface, drawOceanSurface, mirrorBlurLevels, oceanGridCenter } from './passes/ocean.js';
import { MirrorView, beginMirror, finishMirror } from './mirror-target.js';
import { breakerLips } from './passes/breakers.js';
import { finishScene, sceneAir, scenePass } from './passes/composite.js';
import { CampFirePass } from './passes/camp-fire.js';
import { Fishing } from '../voyage/aboard.js';

// The mirror and main view share simulation poses, the coast streaming deadline and one GPU device.
const mirrorProjectionScale = .84;
function seaReflectionView(vp) {
  const flip=M4.ident(); flip[5]=-1;
  const wide=M4.ident(); wide[0]=wide[5]=mirrorProjectionScale;
  return M4.mul(wide,M4.mul(vp,flip));
}

let wildlifeFrameTime = -1;
function drawVoyageFrame(omit, timer) {
  if(!pipelinesReady || runtimeHalted) return false;
  resize();
  if (RT.confirming) return false;
  Storm.prepareLight();
  const W = Weather.cur;
  beginCommands();
  if (Activity.temple) {
    const templeX = Globe.dx(templeSite.x-Waves.originX), templeZ = templeSite.z-Waves.originZ;
    scenePass('undersea');
    depthWriters(()=>drawUndersea(templeX,templeZ));
    endPass();
    timer?.begin('postProcess');
    finishScene(W);
    timer?.end();
    submitCommands();
    return true;
  }
  // Catch-up steps still advance every animal and water contact. Both views
  // share the final poses, including when a test or photo renders twice.
  if (wildlifeFrameTime !== S.simT || Schools.survey!==Fishing.shoals) {
    Fish.prepareInstances(); Schools.prepareUniforms();
    wildlifeFrameTime = S.simT;
  }
  WMap.update();
  StarTide.update(W);
  const weatherVeil=elderWeather(W);
  timer?.begin('showerAtlas');
  updateShowerAtlas();
  timer?.end();
  updateSkyReflection(timer);
  const coastFrameTime=performance.now();
  const lightVP = drawVesselShadow(timer);
  const works=collectHarbourObjects(Cam.pos,null,coastFrameTime,lighthouseBeacons(Cam.pos,null));
  drawWorksShadow(timer, works);
  const lanternPos = M4.xform(Boat.model, vessel.lantern);
  const mirrorVP = seaReflectionView(Cam.vp);
  Birds.build(Cam.vp, mirrorVP);
  timer?.begin('sceneReflection');
  beginMirror(mirrorBlurLevels(W));
  const mirrorEye=[Cam.pos[0],-Cam.pos[1],Cam.pos[2]];
  // Overlapping ridges and both faces of the clipped shore would each run the
  // whole land shader. Their depth goes first, as it does for the main view.
  drawSurfaceObjects(mirrorVP, mirrorEye, lightVP, lanternPos, coastFrameTime, true, undefined, 'depth');
  drawSurfaceObjects(mirrorVP, mirrorEye, lightVP, lanternPos, coastFrameTime, true);
  DriftIce.prepare();
  DriftIce.draw(mirrorVP,mirrorEye,true);
  drawLightning(mirrorVP,mirrorEye,MirrorView.w,MirrorView.h,true);
  drawVeils(mirrorVP,mirrorEye,true,weatherVeil);
  finishMirror();
  timer?.end();
  // Every land draw of this frame uses the same survey fade, geomorph and clip plane.
  const landDepth=()=>drawSurfaceObjects(Cam.vp,Cam.pos,lightVP,lanternPos,coastFrameTime,false,omit,'depth');
  // Multisampling resolves into the composite target only after the scene is
  // drawn. Until then it holds the sea and the land, each shaded once per
  // pixel, with the distance to the eye in alpha.
  const shadedImage=RT.shadedImage;
  // The sea mist, the camp fire and the composite's air read the scene depth. The multisampled depth is never stored, so with
  // multisampling it is made in the shaded-image pass, which already holds the land and the sea: the depth-writing steps of the
  // scene pass (the same calls) draw once more there, and only on a frame with a reader. Without multisampling the scene pass
  // writes RT.sceneDepth itself.
  const mist=seaMistWeather(W), fire=CampFirePass.plan(), resolved=!!(mist || fire), readsDepth=resolved || sceneAir(W)>0;
  const iceStep=()=>DriftIce.draw(Cam.vp,Cam.pos,false);
  const objectsStep=()=>drawSurfaceObjects(Cam.vp, Cam.pos, lightVP, lanternPos, coastFrameTime, false, omit, shadedImage ? 'objects' : undefined);
  const veilsStep=()=>drawVeils(Cam.vp,Cam.pos,false,weatherVeil);
  if(RT.ms && (shadedImage || readsDepth)){
    beginPass(RT.shadedFBO,{clear:[0,0,0,0],depth:1,label:'shaded image'});
    landDepth();
    // The opaque water goes first, so the bed beneath it is never shaded.
    drawOceanSurface(mirrorVP, lightVP, lanternPos, weatherVeil, timer, true);
    if(shadedImage) drawSurfaceObjects(Cam.vp,Cam.pos,lightVP,lanternPos,coastFrameTime,false,omit,'shade');
    if(readsDepth) replayDepth(()=>{ iceStep(); objectsStep(); veilsStep(); });
    endPass();
  }
  scenePass('scene',true);
  // Copy the opaque islands before the water or the overlapping ridges behind
  // them, including multisample coverage along the shoreline.
  if(shadedImage){
    // Land and sea depth are already in the shaded-image pass's depth.
    depthWriters(()=>{
      drawSurfaceObjects(Cam.vp,Cam.pos,lightVP,lanternPos,coastFrameTime,false,omit,'resolve');
      copyOceanSurface();
    });
  }else depthWriters(()=>{
    landDepth();
    drawOceanSurface(mirrorVP, lightVP, lanternPos, weatherVeil, timer, false);
  });
  depthWriters(iceStep);
  LanternJellies.draw(W);
  const lights = depthWriters(objectsStep);
  // Opaque depth now rejects expensive sky/cloud samples behind the water and land.
  drawVoyageSky(timer);
  drawLightning(Cam.vp,Cam.pos,RT.w,RT.h,false);
  ElderGaze.testDepth();
  depthWriters(veilsStep);
  drawFilteredRigging(W,lightVP,lanternPos);
  breakerLips.draw(W,oceanGridCenter,timer);
  // The sea mist and the camp fire read the scene depth, which a pass cannot sample while drawing it: the scene
  // pass ends here (its colour resolves as it does), the mist and fire composite onto the resolved colour, and the particles
  // the baseline draws after them go on the single-sample target without clearing it (manual 5, steps 5 and 6).
  if(resolved){
    endPass();
    if(mist) drawSeaMist(W, mist, timer);
    if(fire) CampFirePass.draw(fire, timer);
    beginPass(RT.sceneFBO,{label:'scene late'});
  }
  drawSpindrift(W, timer);
  breakerLips.drawSpray(W,timer);
  drawNavigationLights(W, lights, lanternPos);
  drawRainAndSpray(W, omit);
  endPass();
  timer?.begin('postProcess');
  finishScene(W);
  timer?.end();
  submitCommands();
  return true;
}

export { drawVoyageFrame, mirrorProjectionScale, seaReflectionView };
