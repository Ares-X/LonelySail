import { Activity } from '../voyage/activity.js';
import { Boat } from '../vessels/boat-state.js';
import { runtimeHalted } from '../startup/runtime-status.js';
import { HAS_FLOAT, gl, setStorageRange } from './context.js';
import { Globe, templeSite } from '../world/geography.js';
import { M4 } from '../core/math.js';
import { startupPrograms } from './webgl.js';
import { Waves } from '../world/waves.js';
import { WMap, Weather, elderWeather } from '../world/weather.js';
import { Fish } from '../wildlife/flying-fish.js';
import { DriftIce } from '../wildlife/ice-and-reef.js';
import { LanternJellies, Schools, StarTide } from '../wildlife/schools.js';
import { Birds } from '../wildlife/seabirds.js';
import { vessel } from './scene-resources.js';
import { cloudNoise, reflectionTex, shadowTex, showerDepth, showerLight } from './static-targets.js';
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
import { finishScene, sceneStorageRange } from './passes/composite.js';
import { CampFirePass } from './passes/camp-fire.js';
import { Fishing } from '../voyage/aboard.js';

// The mirror and main view share simulation poses, the coast streaming deadline and one WebGL2 context.
const mirrorProjectionScale = .84;
function seaReflectionView(vp) {
  const flip=M4.ident(); flip[5]=-1;
  const wide=M4.ident(); wide[0]=wide[5]=mirrorProjectionScale;
  return M4.mul(wide,M4.mul(vp,flip));
}

let wildlifeFrameTime = -1;
function drawVoyageFrame(omit, timer) {
  if(startupPrograms || runtimeHalted) return false;
  resize();
  Storm.prepareLight();
  const W = Weather.cur;
  if (Activity.temple) {
    if (!HAS_FLOAT) setStorageRange(1.25);
    const templeX = Globe.dx(templeSite.x-Waves.originX), templeZ = templeSite.z-Waves.originZ;
    drawUndersea(templeX,templeZ);
    timer?.begin('postProcess');
    finishScene(W);
    timer?.end();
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
  gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_3D, cloudNoise);
  gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, WMap.tex); gl.activeTexture(gl.TEXTURE0);
  gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
  if (!HAS_FLOAT) setStorageRange(sceneStorageRange(W));
  timer?.begin('showerAtlas');
  updateShowerAtlas();
  timer?.end();
  gl.activeTexture(gl.TEXTURE12); gl.bindTexture(gl.TEXTURE_2D_ARRAY,showerLight);
  gl.activeTexture(gl.TEXTURE13); gl.bindTexture(gl.TEXTURE_2D_ARRAY,showerDepth);
  gl.activeTexture(gl.TEXTURE0);
  updateSkyReflection(timer);
  const coastFrameTime=performance.now();
  const lightVP = drawVesselShadow(timer);
  const works=collectHarbourObjects(Cam.pos,null,coastFrameTime,lighthouseBeacons(Cam.pos,null));
  drawWorksShadow(timer, works);
  gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, reflectionTex);
  gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D_ARRAY, shadowTex);
  const lanternPos = M4.xform(Boat.model, vessel.lantern);
  const mirrorVP = seaReflectionView(Cam.vp);
  Birds.build(Cam.vp, mirrorVP);
  timer?.begin('sceneReflection');
  beginMirror(mirrorBlurLevels(W));
  gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL);
  gl.clearColor(0,0,0,0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  const mirrorEye=[Cam.pos[0],-Cam.pos[1],Cam.pos[2]];
  // Overlapping ridges and both faces of the clipped shore would each run the
  // whole land shader. Their depth goes first, as it does for the main view.
  gl.colorMask(false,false,false,false);
  drawSurfaceObjects(mirrorVP, mirrorEye, lightVP, lanternPos, coastFrameTime, true, undefined, 'depth');
  gl.colorMask(true,true,true,true);
  drawSurfaceObjects(mirrorVP, mirrorEye, lightVP, lanternPos, coastFrameTime, true);
  DriftIce.prepare();
  DriftIce.draw(mirrorVP,mirrorEye,true);
  drawLightning(mirrorVP,mirrorEye,MirrorView.w,MirrorView.h,true);
  drawVeils(mirrorVP,mirrorEye,true,weatherVeil);
  finishMirror();
  timer?.end();
  gl.activeTexture(gl.TEXTURE0);
  gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL);
  // Every land draw of this frame uses the same survey fade, geomorph and clip plane.
  const landDepth=()=>{
    gl.colorMask(false,false,false,false);
    drawSurfaceObjects(Cam.vp,Cam.pos,lightVP,lanternPos,coastFrameTime,false,omit,'depth');
    gl.colorMask(true,true,true,true);
  };
  // Multisampling resolves into the composite target only after the scene is
  // drawn. Until then it holds the sea and the land, each shaded once per
  // pixel, with the distance to the eye in alpha.
  const shadedImage=RT.shadedImage;
  if(shadedImage){
    gl.bindFramebuffer(gl.FRAMEBUFFER,RT.sceneFBO); gl.viewport(0,0,RT.w,RT.h);
    gl.clearColor(0,0,0,0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    landDepth();
    // The opaque water goes first, so the bed beneath it is never shaded.
    drawOceanSurface(mirrorVP, lightVP, lanternPos, weatherVeil, timer, true);
    drawSurfaceObjects(Cam.vp,Cam.pos,lightVP,lanternPos,coastFrameTime,false,omit,'shade');
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, RT.ms || RT.sceneFBO); gl.viewport(0, 0, RT.w, RT.h);
  gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  // Copy the opaque islands before the water or the overlapping ridges behind
  // them, including multisample coverage along the shoreline.
  if(shadedImage){
    // Binding a coast survey leaves its own unit active.
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D,RT.sceneTex);
    drawSurfaceObjects(Cam.vp,Cam.pos,lightVP,lanternPos,coastFrameTime,false,omit,'resolve');
    gl.activeTexture(gl.TEXTURE0);
    copyOceanSurface();
    // Later passes bind their own inputs. Unbind the image before the
    // composite writes this texture, without querying previous GL state.
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D,null);
  }else{
    landDepth();
    drawOceanSurface(mirrorVP, lightVP, lanternPos, weatherVeil, timer, false);
  }
  DriftIce.draw(Cam.vp,Cam.pos,false);
  LanternJellies.draw(W);
  const lights = drawSurfaceObjects(Cam.vp, Cam.pos, lightVP, lanternPos, coastFrameTime, false, omit, shadedImage ? 'objects' : undefined);
  // Opaque depth now rejects expensive sky/cloud samples behind the water and land.
  drawVoyageSky(timer);
  drawLightning(Cam.vp,Cam.pos,RT.w,RT.h,false);
  ElderGaze.testDepth();
  drawVeils(Cam.vp,Cam.pos,false,weatherVeil);
  drawFilteredRigging(W,lightVP,lanternPos);
  breakerLips.draw(W,oceanGridCenter,timer);
  const mistResolved = drawSeaMist(W, timer);
  const sceneResolved = CampFirePass.draw(mistResolved,timer);
  drawSpindrift(W, timer);
  breakerLips.drawSpray(W,timer);
  gl.enable(gl.BLEND); gl.depthMask(false);
  drawNavigationLights(W, lights, lanternPos);
  drawRainAndSpray(W, omit);
  timer?.begin('postProcess');
  finishScene(W,sceneResolved);
  timer?.end();
  return true;
}

export { drawVoyageFrame, mirrorProjectionScale, seaReflectionView };
