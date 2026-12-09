import { Activity } from '../voyage/activity.js';
import { Boat } from '../vessels/boat-state.js';
import { runtimeHalted } from '../startup/runtime-status.js';
import { Globe, templeSite } from '../world/geography.js';
import { M4 } from '../core/math.js';
import { beginCommands, beginPass, endPass, submitCommands } from './gpu.js';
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
  drawLightning, drawRainAndSpray, drawSeaMist, drawSpindrift, drawVoyageSky, updateShowerAtlas,
  updateSkyReflection
} from './passes/atmosphere.js';
import { drawNavigationLights, drawSurfaceObjects } from './passes/surface-objects.js';
import { copyOceanSurface, drawOceanSurface, mirrorBlurLevels, oceanGridCenter } from './passes/ocean.js';
import { MirrorView, beginMirror, finishMirror } from './mirror-target.js';
import { breakerLips } from './passes/breakers.js';
import { finishScene } from './passes/composite.js';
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
// Passes marked 未移植 still issue WebGL calls, which do nothing (see unported-gl.js): they keep
// their CPU side — poses, streaming, light and mirror matrices — and draw nothing yet.
function drawVoyageFrame(omit, timer) {
  if(!pipelinesReady || runtimeHalted) return false;
  resize();
  Storm.prepareLight();
  const W = Weather.cur;
  beginCommands();
  if (Activity.temple) {
    const templeX = Globe.dx(templeSite.x-Waves.originX), templeZ = templeSite.z-Waves.originZ;
    drawUndersea(templeX,templeZ); // 未移植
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
  StarTide.update(W); // 未移植
  const weatherVeil=elderWeather(W);
  timer?.begin('showerAtlas');
  updateShowerAtlas(); // 未移植
  timer?.end();
  updateSkyReflection(timer);
  const coastFrameTime=performance.now();
  const lightVP = drawVesselShadow(timer);
  const works=collectHarbourObjects(Cam.pos,null,coastFrameTime,lighthouseBeacons(Cam.pos,null));
  drawWorksShadow(timer, works); // 未移植
  const lanternPos = M4.xform(Boat.model, vessel.lantern);
  const mirrorVP = seaReflectionView(Cam.vp);
  Birds.build(Cam.vp, mirrorVP);
  // 未移植：整个倒影场景。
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
  const landDepth=()=>drawSurfaceObjects(Cam.vp,Cam.pos,lightVP,lanternPos,coastFrameTime,false,omit,'depth'); // 未移植
  // Multisampling resolves into the composite target only after the scene is
  // drawn. Until then it holds the sea and the land, each shaded once per
  // pixel, with the distance to the eye in alpha.
  const shadedImage=RT.shadedImage;
  if(shadedImage){
    beginPass(RT.sceneFBO,{clear:[0,0,0,0],depth:1,label:'shaded image'});
    landDepth();
    // The opaque water goes first, so the bed beneath it is never shaded.
    drawOceanSurface(mirrorVP, lightVP, lanternPos, weatherVeil, timer, true);
    drawSurfaceObjects(Cam.vp,Cam.pos,lightVP,lanternPos,coastFrameTime,false,omit,'shade'); // 未移植
    endPass();
  }
  beginPass(RT.ms || RT.sceneFBO,{clear:[0,0,0,1],depth:1,label:'scene'});
  // Copy the opaque islands before the water or the overlapping ridges behind
  // them, including multisample coverage along the shoreline.
  if(shadedImage){
    drawSurfaceObjects(Cam.vp,Cam.pos,lightVP,lanternPos,coastFrameTime,false,omit,'resolve'); // 未移植
    copyOceanSurface();
  }else{
    landDepth();
    drawOceanSurface(mirrorVP, lightVP, lanternPos, weatherVeil, timer, false);
  }
  // 未移植：浮冰、灯笼水母、岛上物体（船和船上的东西已移植；陆地、倒影里的船未移植）。
  DriftIce.draw(Cam.vp,Cam.pos,false);
  LanternJellies.draw(W);
  const lights = drawSurfaceObjects(Cam.vp, Cam.pos, lightVP, lanternPos, coastFrameTime, false, omit, shadedImage ? 'objects' : undefined);
  // Opaque depth now rejects expensive sky/cloud samples behind the water and land.
  drawVoyageSky(timer);
  // 未移植：闪电、凝视、帆索、碎浪、海雾、营火、飞沫、航行灯、雨。海雾和营火原本会提前解析场景，移植时接回 finishScene。
  drawLightning(Cam.vp,Cam.pos,RT.w,RT.h,false);
  ElderGaze.testDepth();
  drawVeils(Cam.vp,Cam.pos,false,weatherVeil);
  drawFilteredRigging(W,lightVP,lanternPos);
  breakerLips.draw(W,oceanGridCenter,timer);
  CampFirePass.draw(drawSeaMist(W, timer),timer);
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
