import { Activity } from '../../voyage/activity.js';
import { Boat } from '../../vessels/boat-state.js';
import { Globe, SeaRegions, distantSeaBounds, inkSeaMark, nearSeaBounds, templeSite } from '../../world/geography.js';
import { gl } from '../context.js';
import { clamp, lerp, scale3, smooth } from '../../core/math.js';
import { setU } from '../webgl.js';
import { bowHead } from '../../shaders/ocean.js';
import { Waves } from '../../world/waves.js';
import { Sky } from '../../world/sky.js';
import { Weather } from '../../world/weather.js';
import { Islands } from '../../world/coastlines.js';
import { Schools, StarTide } from '../../wildlife/schools.js';
import { Whales } from '../../wildlife/whales.js';
import { PR } from '../programs.js';
import { oceanMesh, vessel } from '../scene-resources.js';
import { seaFilm, shoreSurvey, waveDetail } from '../static-targets.js';
import { Trail } from '../../world/trail-and-storm.js';
import { Cam } from '../../voyage/camera.js';
import { BIO, common } from '../voyage-uniforms.js';
import { S } from '../../voyage/state.js';
import { templeDaylight } from './apparitions.js';
import { worksDepth, worksLightVP, worksReady, worksTexel } from './vessels.js';
import { MirrorView } from '../mirror-target.js';
import { FishingVisual } from '../../voyage/aboard.js';

function seaRoughness(W) { return 0.02 * smooth(1, 8, W.wind) + W.rain * 0.06 + 0.04 * smooth(10, 18, W.wind); }
function daySeaLight(W) {
  return smooth(-.025,.17,Sky.sunDir[1])*(1-smooth(.18,.57,W.storm))*(1-smooth(.32,.83,W.fogA));
}
// Mip levels by which the water blurs every sample of the mirrored scene.
function mirrorBlurLevels(W) { return lerp(1+6*seaRoughness(W), .18+.6*smooth(.55,6.9,W.wind), daySeaLight(W)); }

const oceanGridCenter=[0,0], galeSea=[0,0], gustWater=[0,0,0,0];
// Everything that moves a vertex of the sea, shared by its multisampled copy.
function placeSea(P) {
  setU(P, 'uVP', Cam.vp); setU(P,'uCenter',oceanGridCenter);
  Waves.bind(P);
  setU(P, 'uGaleSea', galeSea); setU(P,'uGustWater',gustWater);
  setU(P, 'uAftTaper', Boat.ship.sternTaper); setU(P,'uWaistRise',Boat.ship.waistRise || 0);
  setU(P, 'uHullSize', [Boat.ship.beam/2.24, Boat.ship.depth, Boat.ship.length/7, Boat.ship.hullOffset]);
  setU(P, 'uBoatInv', Boat.inv); setU(P, 'uBoatPos', [Boat.x, Boat.y, Boat.z]);
  gl.uniform4fv(P.u.uBowHead,bowHead);
  gl.uniform2fv(P.u.uSternHead,Trail.sternHead);
}
// image: shade into the single-sample image for copyOceanSurface.
function drawOceanSurface(mirrorVP, lightVP, lanternPos, weatherVeil, timer, image) {
  const W = Weather.cur;
  const templeX = Globe.dx(templeSite.x-Waves.originX), templeZ = templeSite.z-Waves.originZ;
  const templeVis = 1-smooth(150,230,Math.hypot(Cam.pos[0]-templeX,Cam.pos[2]-templeZ));
  timer?.begin('ocean');
  const P = PR.ocean; gl.useProgram(P.p); common(P);
  gl.activeTexture(gl.TEXTURE10); gl.bindTexture(gl.TEXTURE_2D,StarTide.tex || seaFilm); gl.uniform1i(P.u.uSwimmerMap,10);
  setU(P,'uSwimmerArea',[StarTide.cx-Waves.originX,StarTide.cz-Waves.originZ,1/StarTide.span,StarTide.visible]);
  SeaRegions.relativeBounds(Waves.originX,Waves.originZ);
  gl.uniform4f(P.u.uInkBasin,Globe.dx(inkSeaMark.x-Waves.originX),inkSeaMark.z-Waves.originZ,
    1/inkSeaMark.along,1/inkSeaMark.across);
  gl.uniform4fv(P.u.uSeaArea,nearSeaBounds);
  if(P.u.uFarSeaArea) gl.uniform4fv(P.u.uFarSeaArea,distantSeaBounds);
  if(P.u.uSeaShape) gl.uniform4fv(P.u.uSeaShape,SeaRegions.shapes.subarray(0,P.u.uFarSeaArea?32:16));
  gl.activeTexture(gl.TEXTURE9); gl.bindTexture(gl.TEXTURE_2D,seaFilm); gl.uniform1i(P.u.uSeaFilm,9);
  // Keep the rain depth on unit 13 for the water, land and sky draws that follow.
  gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D,waveDetail); gl.uniform1i(P.u.uWaveDetail,1);
  gl.activeTexture(gl.TEXTURE0); gl.uniform1i(P.u.uBoatShadow, 5);
  gl.uniform1i(P.u.uSceneReflection,8); setU(P,'uReflectionVP',mirrorVP);
  setU(P,'uTrenchDay',templeDaylight()); setU(P,'uElderWeather',weatherVeil);
  setU(P, 'uTempleVis', templeVis); setU(P, 'uTempleXZ', [templeX,templeZ]);
  setU(P, 'uLightVP', lightVP); setU(P,'uWorksLightVP',worksLightVP); setU(P,'uWorksReady',worksReady); setU(P,'uWorksTexel',worksTexel); setU(P,'uWorksDepth',worksDepth);
  setU(P, 'uWindDir', [Math.sin(Waves.windAng),Math.cos(Waves.windAng)]);
  oceanGridCenter[0]=Math.round(Cam.pos[0]/.4)*.4; oceanGridCenter[1]=Math.round(Cam.pos[2]/.4)*.4;
  setU(P, 'uWaterCol', W.water); setU(P, 'uSSSCol', W.sss); setU(P, 'uBioCol', BIO); setU(P, 'uShallow', W.shallow);
  setU(P, 'uLanternPos', lanternPos); setU(P, 'uLanternCol', scale3([1.0, 0.6, 0.26], 1.3 * S.lanternOn));
  const breakingWind = Waves.breakingWind;
  const fogSea=Sky.bankCloud*smooth(7.0,11.8,breakingWind);
  const spilling=smooth(7.0,13.8,breakingWind)*smooth(1.3,3.1,Waves.Hs)*smooth(.20,.78,W.storm);
  const shoalBreak=Sky.mythBank*smooth(.60,1.75,Waves.Hs)*smooth(1.5,6.4,breakingWind);
  galeSea[0]=Math.max(smooth(8,16.5,breakingWind),fogSea*.92,spilling,shoalBreak*.90);
  galeSea[1]=Math.max(smooth(.20,.90,W.storm),fogSea*.83,shoalBreak*.66);
  const daySea=daySeaLight(W);
  setU(P,'uDaySea',[daySea,smooth(.55,6.9,W.wind),smooth(.43,.92,W.cloud)]);
  gustWater[0]=Waves.originX%512-S.gust.shiftX; gustWater[1]=Waves.originZ%512-S.gust.shiftZ;
  gustWater[2]=W.storm; gustWater[3]=smooth(.8,4.2,W.wind)*(1-.43*smooth(11,24,W.wind));
  placeSea(P); setU(P,'uSeaImage',+image);
  setU(P, 'uDetail', 1); setU(P, 'uFoamTh', lerp(-.6, .55, smooth(2, 16, breakingWind))); setU(P, 'uFoamAmt', Waves.foamAmount);
  setU(P, 'uStreak', smooth(11, 20, W.wind)); setU(P, 'uBio', W.bio * smooth(-0.02, -0.12, Sky.sunDir[1])); setU(P, 'uRain', W.rain);
  setU(P, 'uWaveH', Math.max(Waves.Hs * 0.5, 0.05)); setU(P, 'uRough', seaRoughness(W)); setU(P, 'uMirrorBlur', [mirrorBlurLevels(W), MirrorView.level]);
  setU(P, 'uMirror', smooth(0.5, 0.12, Waves.Hs) * 0.85); setU(P, 'uWorldT', S.simT); setU(P, 'uWindTravel', [S.windTravel[0]%4096,S.windTravel[1]%4096]);
  gl.uniform4fv(P.u.uTrail, Trail.u); gl.uniform4uiv(P.u.uTrailFlow, Trail.flow); setU(P, 'uTrailN', Trail.n); setU(P, 'uTrailBounds', Trail.bounds);
  setU(P, 'uCoaming', Boat.ship.coaming || 0);
  if(Boat.ship.hullOffset) setU(P,'uBridgeDeck',vessel.sprayPlatform);
  const IU = Islands.uniforms(Cam.vp);
  gl.activeTexture(gl.TEXTURE11); gl.bindTexture(gl.TEXTURE_2D_ARRAY,shoreSurvey); gl.uniform1i(P.u.uShoreSurvey,11);
  gl.uniform1iv(P.u.uSurveyLayer,IU.survey); gl.activeTexture(gl.TEXTURE0);
  if (P.u.uIslA) { gl.uniform4fv(P.u.uIslA, IU.A); gl.uniform4fv(P.u.uIslB, IU.B); gl.uniform4fv(P.u.uIslC, IU.C); } setU(P, 'uIslN', IU.n);
  if (P.u.uSchool) gl.uniform4fv(P.u.uSchool, Schools.u);
  const swimmer=FishingVisual.waterAnimal();
  if(swimmer){
    const shape=swimmer.species.shape,width=FishingVisual.forms[shape]?.[0]??.186;
    setU(P,'uSwimmerLight',[swimmer.visibility ?? 1,swimmer.swim===undefined?0:
      clamp(1.35*swimmer.roll+.22*Math.sin(swimmer.swim),-1,1)]);
    setU(P,'uHookFish',[...swimmer.p,swimmer.length]);
    setU(P,'uHookHeading',[Math.sin(swimmer.yaw),Math.cos(swimmer.yaw),width,
      shape==='eel' ? -(swimmer.amplitude ?? (Activity.fishing==='landed'?.08:.14))
        : Number(shape==='marlin'||shape==='swordfish'||shape==='needle')]);
  }else setU(P,'uHookFish',[0,0,0,0]);
  setU(P, 'uWhale', Whales.shadow());
  setU(P,'uWhaleGlow',Whales.nearGlow);setU(P,'uWhaleImpact',Whales.impact);
  oceanMesh.draw(oceanGridCenter[0],oceanGridCenter[1],Cam);
  timer?.end();
}
// Give the image drawn by drawOceanSurface its multisample coverage and depth.
// The image is bound to unit 0.
function copyOceanSurface() {
  const P = PR.oceanResolve; gl.useProgram(P.p);
  placeSea(P); setU(P,'uCamPos',Cam.pos); gl.uniform1i(P.u.uShaded,0);
  oceanMesh.draw(oceanGridCenter[0],oceanGridCenter[1],Cam);
}

export { copyOceanSurface, drawOceanSurface, mirrorBlurLevels, oceanGridCenter };
