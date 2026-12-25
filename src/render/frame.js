import { Activity } from '../voyage/activity.js';
import { Boat } from '../vessels/boat-state.js';
import { runtimeHalted } from '../startup/runtime-status.js';
import { Globe, templeSite } from '../world/geography.js';
import { M4, smooth } from '../core/math.js';
import { beginCommands, beginPass, endPass, submitCommands } from './gpu.js';
import { pipelinesReady } from './startup.js';
import { Waves } from '../world/waves.js';
import { Strand } from '../world/strand.js';
import { Tide } from '../world/tide.js';
import { releaseDistantScenery } from '../world/coastlines.js';
import { WMap, Weather, elderWeather } from '../world/weather.js';
import { Fish } from '../wildlife/flying-fish.js';
import { DriftIce } from '../wildlife/ice-and-reef.js';
import { LanternJellies, Schools, StarTide } from '../wildlife/schools.js';
import { Birds } from '../wildlife/seabirds.js';
import { vessel } from './scene-resources.js';
import { advanceHullWater } from './passes/hull-water.js';
import { gatherSpray } from './passes/hull-spray.js';
import { bakeRipples } from './passes/ripples.js';
import { RT, resize } from './targets.js';
import { Storm } from '../world/storm.js';
import { Cam } from '../voyage/camera.js';
import { S } from '../voyage/state.js';
import { drawFilteredRigging, drawLanternShadow, drawVesselShadow, drawWorksShadow, worksLightVP, worksReady } from './passes/vessels.js';
import { projectShore } from './passes/shore-shadows.js';
import { drawShoreContact, reflectQuay, drawShoreMist, drawShoreWeather } from './passes/shore.js';
import { harbourRenderer } from './coordinator.js';
import { collectHarbourObjects } from './harbour-pass.js';
import { lighthouseBeacons } from './lighthouse-beacons.js';
import { ElderGaze, drawUndersea, drawVeils, prepareVeils } from './passes/apparitions.js';
import {
  drawLightning, drawRainAndSpray, drawSeaMist, drawSkyBase, drawSpindrift, drawVoyageSky, lampFog, seaMistWeather, updateShowerAtlas,
  updateSkyReflection
} from './passes/atmosphere.js';
import { drawFireflies } from './passes/fireflies.js';
import { drawNavigationLights, drawPlayerMirror, drawSurfaceObjects } from './passes/surface-objects.js';
import { copyOceanSurface, drawOceanDepth, drawOceanSurface, oceanGridCenter } from './passes/ocean.js';
import { mirrorBlurLevels } from './sea-light.js';
import { MirrorView, beginMirror, finishMirror } from './mirror-target.js';
import { shoreBreakers } from './passes/shore-breakers.js';
import { finishScene, resolveSceneDepth, sceneAir, scenePass } from './passes/composite.js';
import { CampFirePass } from './passes/camp-fire.js';
import { CampLife, CampShore, Fishing, HomeBay, drawChimneySmoke, drawFarLamp, nightSea } from '../voyage/aboard.js';

// The mirror and main view share simulation poses, the coast streaming deadline and one GPU device.
const mirrorProjectionScale = .84;
function seaReflectionView(vp) {
  const flip=M4.ident(); flip[5]=-1; flip[13]=2*Tide.level;
  const wide=M4.ident(); wide[0]=wide[5]=mirrorProjectionScale;
  return M4.mul(wide,M4.mul(vp,flip));
}

// The parts of the scene pass a frame draws. The diagnostic breakdown (src/diagnostics/breakdown.js) turns one off at a time
// and times the frame without it; nothing else changes them.
const sceneParts = {land:true, ocean:true, sky:true, rigging:true, effects:true, mist:true};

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
    bakeRipples(timer);
    scenePass('undersea',false);
    drawUndersea(templeX,templeZ);
    endPass();
    timer?.begin('postProcess');
    finishScene(W);
    timer?.end();
    submitCommands();
    return true;
  }
  // The sea off the palm cay is alight every night, off the other warm beaches on a few.
  const beach=CampShore.place?.beach, abroad=nightSea();
  Strand.fire=Math.max(abroad?.kind==='glow' ? 1.6*abroad.strength : 0,beach?.name==='palm' ? smooth(120,60,Math.hypot(Globe.dx(Waves.originX+Cam.pos[0]-beach.fire.x),Waves.originZ+Cam.pos[2]-beach.fire.z)) : 0);
  Strand.survey(Cam.pos);
  releaseDistantScenery(Waves.originX+Cam.pos[0],Waves.originZ+Cam.pos[2]);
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
  HomeBay.addWorks(works);
  const forest=drawWorksShadow(timer, works);
  const lanternPos = M4.xform(Boat.model, vessel.attach['lamp.stern'].at);
  const mirrorVP = seaReflectionView(Cam.vp);
  Birds.build(Cam.vp, mirrorVP);
  prepareVeils(mirrorVP,[Cam.pos[0],2*Tide.level-Cam.pos[1],Cam.pos[2]],weatherVeil);
  timer?.begin('sceneReflection');
  beginMirror(mirrorBlurLevels(W));
  const mirrorEye=[Cam.pos[0],2*Tide.level-Cam.pos[1],Cam.pos[2]];
  // Overlapping ridges and both faces of the clipped shore would each run the
  // whole land shader. Their depth goes first, as it does for the main view.
  drawSurfaceObjects(mirrorVP, mirrorEye, lightVP, lanternPos, coastFrameTime, true, undefined, 'depth');
  drawSurfaceObjects(mirrorVP, mirrorEye, lightVP, lanternPos, coastFrameTime, true);
  DriftIce.prepare();
  DriftIce.draw(mirrorVP,mirrorEye,true);
  drawLightning(mirrorVP,mirrorEye,MirrorView.w,MirrorView.h,true);
  drawVeils(mirrorVP,mirrorEye,true,weatherVeil,MirrorView.w,MirrorView.h);
  finishMirror();
  beginPass(RT.vesselFBO,{clear:[0,0,0,0],depth:1,label:'vessel reflection'});
  drawPlayerMirror(mirrorVP,mirrorEye,lightVP,lanternPos);
  finishMirror(RT.vesselTex);
  const shore=sceneParts.land && Cam.shoreTime!==null && harbourRenderer.shore;
  projectShore(shore);
  if(shore && shore.wet>0 && Cam.pos[1]-shore.deckY<6)reflectQuay(harbourRenderer,shore);
  timer?.end();
  // Every land draw of this frame uses the same survey fade, geomorph and clip plane.
  const landDepth=()=>sceneParts.land && drawSurfaceObjects(Cam.vp,Cam.pos,lightVP,lanternPos,coastFrameTime,false,omit,'depth');
  // Multisampling resolves into the composite target only after the scene is
  // drawn. Until then it holds the sea and the land, each shaded once per
  // pixel, with the distance to the eye in alpha.
  const shadedImage=RT.shadedImage;
  if (sceneParts.sky) drawSkyBase(timer);
  if (sceneParts.ocean) { advanceHullWater(timer); bakeRipples(timer); }
  // Where the scene has more pixels than the sea is shaded at (targets.js), the sea goes into an image of its own.
  const seaImage=RT.seaFBO && sceneParts.ocean;
  if (seaImage) {
    beginPass(RT.seaFBO,{clear:[0,0,0,0],depth:1,label:'sea image'});
    landDepth();
    drawOceanSurface(mirrorVP, lightVP, lanternPos, weatherVeil, timer, true);
    endPass();
  }
  if(shadedImage){
    beginPass(RT.shadedFBO,{clear:[0,0,0,0],depth:1,label:'shaded image'});
    landDepth();
    // The opaque water goes first, so the bed beneath it is never shaded.
    if (seaImage) drawOceanDepth();
    else if (sceneParts.ocean) drawOceanSurface(mirrorVP, lightVP, lanternPos, weatherVeil, timer, true);
    if (sceneParts.land) drawSurfaceObjects(Cam.vp,Cam.pos,lightVP,lanternPos,coastFrameTime,false,omit,'shade');
    endPass();
  }
  // The sea mist, the camp fire and the composite's air read the scene depth, which only the pass that draws it can store.
  const onFoot=sceneParts.land && (shore || CampLife.sample() || CampShore.active);
  const mist=seaMistWeather(W,shore?0:forest), fire=CampFirePass.plan(), spray=sceneParts.ocean && sceneParts.effects && !shore, resolved=!!(mist || fire || onFoot || spray), readsDepth=resolved || sceneAir(W)>0;
  if (sceneParts.sky) prepareVeils(Cam.vp,Cam.pos,weatherVeil);
  scenePass('scene',readsDepth,true);
  // Copy the opaque islands before the water or the overlapping ridges behind
  // them, including multisample coverage along the shoreline.
  if(shadedImage){
    if (sceneParts.land) drawSurfaceObjects(Cam.vp,Cam.pos,lightVP,lanternPos,coastFrameTime,false,omit,'resolve');
    if (sceneParts.ocean) copyOceanSurface();
  }else{
    landDepth();
    if (seaImage) copyOceanSurface();
    else if (sceneParts.ocean) drawOceanSurface(mirrorVP, lightVP, lanternPos, weatherVeil, timer, false);
  }
  if (sceneParts.effects) { DriftIce.draw(Cam.vp,Cam.pos,false); LanternJellies.draw(W); }
  const lights = sceneParts.land ? drawSurfaceObjects(Cam.vp, Cam.pos, lightVP, lanternPos, coastFrameTime, false, omit, shadedImage ? 'objects' : undefined) : [];
  if (sceneParts.sky) { drawVoyageSky(); drawLightning(Cam.vp,Cam.pos,RT.w,RT.h,false); }
  ElderGaze.testDepth();
  if (sceneParts.sky) drawVeils(Cam.vp,Cam.pos,false,weatherVeil,RT.w,RT.h);
  if (sceneParts.effects) {
    shoreBreakers.draw(W,mirrorVP,oceanGridCenter,timer);
  }
  // The sea mist and the camp fire read the resolved scene depth, which a pass cannot sample while drawing it: the scene
  // pass ends here (its colour resolves as it does), the mist and fire composite onto the resolved colour, and the particles
  // the baseline draws after them go on the single-sample target without clearing it (manual 5, steps 5 and 6).
  if(resolved){
    endPass();
    resolveSceneDepth();
    if(onFoot)drawShoreContact();
    const lanternVP = mist && sceneParts.mist && lampFog(W)>0 && drawLanternShadow(lanternPos);
    if(mist && sceneParts.mist) drawSeaMist(W, mist, lanternPos, lanternVP, worksLightVP, worksReady, timer);
    if(shore && sceneParts.mist) drawShoreMist(shore);
    if(fire && sceneParts.mist) CampFirePass.draw(fire, timer);
    if(spray)gatherSpray();
    beginPass(RT.sceneFBO,{label:'scene late'});
  }
  // The rigging leaves no depth, so mist drawn over it would lay the air out to the skyline across a rope at arm's length.
  if (sceneParts.rigging) drawFilteredRigging(W,lightVP,lanternPos);
  if (sceneParts.effects) {
    drawSpindrift(W, timer, shore);
    drawNavigationLights(W, lights, lanternPos);
    drawFarLamp(W); drawFireflies(W);
    if(shore)drawShoreWeather(shore,W.rain>.001);
    if(sceneParts.land)drawChimneySmoke(W,lights);
    drawRainAndSpray(W, omit, lanternPos,shore);
  }
  endPass();
  if(!resolved && readsDepth) resolveSceneDepth();
  timer?.begin('postProcess');
  finishScene(W);
  timer?.end();
  submitCommands();
  return true;
}

export { drawVoyageFrame, mirrorProjectionScale, sceneParts, seaReflectionView };
