import { Activity } from '../../voyage/activity.js';
import { Boat } from '../../vessels/boat-state.js';
import { Globe, SeaRegions, distantSeaBounds, inkSeaMark, nearSeaBounds, templeSite } from '../../world/geography.js';
import { clamp, lerp, mix3, scale3, smooth } from '../../core/math.js';
import { State, bindTexture, setU } from '../gpu.js';
import { Waves } from '../../world/waves.js';
import { Sky } from '../../world/sky.js';
import { Weather } from '../../world/weather.js';
import { Islands, uploadSurveyTile } from '../../world/coastlines.js';
import { noRelief } from './surface-objects.js';
import { Schools, StarTide } from '../../wildlife/schools.js';
import { Whales } from '../../wildlife/whales.js';
import { PR } from '../programs.js';
import { oceanMesh, vessel } from '../scene-resources.js';
import { seaFilm, shadowTex, shoreSurvey, waveDetail } from '../static-targets.js';
import { RT } from '../targets.js';
import { Cam } from '../../voyage/camera.js';
import { BIO, common } from '../voyage-uniforms.js';
import { S } from '../../voyage/state.js';
import { templeDaylight } from './apparitions.js';
import { bindHullWater } from './hull-water.js';
import { bindRipples } from './ripples.js';
import { worksDepth, worksLightVP, worksReady, worksTexel } from './vessels.js';
import { MirrorView } from '../mirror-target.js';
import { FishingVisual } from '../../voyage/aboard.js';
import { beamHeading, nearestBeacon } from '../lighthouse-beacons.js';
import { templeReady } from '../startup.js';

function seaRoughness(W) { return 0.02 * smooth(1, 8, W.wind) + W.rain * 0.06 + 0.04 * smooth(10, 18, W.wind); }
// How far ripples of a few centimetres scatter a mirrored ray, as a variance each way: four times half the slope variance
// Cox and Munk (1954) measured, .00512 a metre per second. Air slower than about .7 m/s raises none and leaves a mirror;
// above 5 m/s the longer ripples in the maps carry the rest.
function fineTurn(W) { return .0102*smooth(.4, 1.1, W.wind)*Math.min(W.wind, 5); }
function daySeaLight(W) {
  return smooth(-.025,.17,Sky.sunDir[1])*(1-smooth(.18,.57,W.storm))*(1-smooth(.32,.83,W.fogA));
}
// Mip levels by which the water blurs every sample of the mirrored scene.
function mirrorBlurLevels(W) { return lerp(1+6*seaRoughness(W), .18+.6*smooth(.55,6.9,W.wind), daySeaLight(W)); }

// Bubbles stirred under a gale scatter every colour alike: the water keeps its brightness and turns slate.
function galeGrey(color, gale) {
  const light=.21*color[0]+.72*color[1]+.07*color[2];
  return mix3(color,[light*.82,light*1.03,light*1.18],.75*gale);
}

const oceanGridCenter=[0,0], galeSea=[0,0], gustWater=[0,0,0,0];
// Everything that moves a vertex of the sea, shared by its multisampled copy.
function placeSea(P) {
  setU(P, 'uVP', Cam.vp); 
  Waves.bind(P);
  setU(P, 'uGaleSea', galeSea); setU(P,'uGustWater',gustWater);
  setU(P, 'uAftTaper', Boat.ship.sternTaper); setU(P,'uWaistRise',Boat.ship.waistRise || 0);
  setU(P, 'uCoaming', Boat.ship.coaming || 0);
  setU(P, 'uHullSize', [Boat.ship.beam/2.24, Boat.ship.depth, Boat.ship.length/7, Boat.ship.hullOffset]);
  setU(P, 'uBoatInv', Boat.inv); setU(P, 'uBoatPos', [Boat.x, Boat.y, Boat.z]);
  bindHullWater(P);
  // The sea's colour takes its shallows from the nearest coasts; the vertices take the seabed the hull's sea height feels.
  const IU = Islands.uniforms(Cam.vp);
  bindShoals(P);
  bindTexture(P,'uShoreSurvey',shoreSurvey);
  setU(P,'uSurveyLayer',IU.survey);
  setU(P, 'uIslA', IU.A); setU(P, 'uIslB', IU.B); setU(P, 'uIslC', IU.C); setU(P, 'uIslN', IU.n);
}
const shoalA = new Float32Array(24), shoalB = new Float32Array(24), shoalC = new Float32Array(24), shoalTile = new Float32Array(8);
function bindShoals(P) {
  const sites = Islands.shoals, maps = [noRelief, noRelief];
  sites.forEach(({I, tile, slot}, k) => {
    const ready = tile && tile.row >= tile.n;
    shoalA.set([I.x - Waves.originX, I.z - Waves.originZ, I.R, ready ? slot + 1 : 0], 4 * k);
    shoalB.set(I.a, 4 * k); shoalC.set(I.p, 4 * k);
    if (!ready) return;
    uploadSurveyTile(tile); maps[slot] = tile.texture;
    const s = tile.s; shoalTile.set([tile.uv, s.floor, s.range, 0], 4 * slot);
  });
  setU(P, 'uShoalA', shoalA); setU(P, 'uShoalB', shoalB); setU(P, 'uShoalC', shoalC);
  setU(P, 'uShoalTile', shoalTile); setU(P, 'uShoalN', sites.length);
  bindTexture(P, 'uShoalMap0', maps[0]); bindTexture(P, 'uShoalMap1', maps[1]);
}
// image: shade into the image copyOceanSurface draws into the scene. Without one (an 8-bit WebGL2 scene, targets.js) the
// sea is drawn into the scene and cuts the hull itself.
function drawOceanSurface(mirrorVP, lightVP, lanternPos, weatherVeil, timer, image) {
  const W = Weather.cur;
  const templeX = Globe.dx(templeSite.x-Waves.originX), templeZ = templeSite.z-Waves.originZ;
  const templeVis = 1-smooth(150,230,Math.hypot(Cam.pos[0]-templeX,Cam.pos[2]-templeZ));
  timer?.begin('ocean');
  const P = PR.ocean; common(P);
  bindTexture(P,'uSwimmerMap',StarTide.tex || seaFilm);
  setU(P,'uSwimmerArea',[StarTide.cx-Waves.originX,StarTide.cz-Waves.originZ,1/StarTide.span,StarTide.visible]);
  SeaRegions.relativeBounds(Waves.originX,Waves.originZ);
  setU(P,'uInkBasin',[Globe.dx(inkSeaMark.x-Waves.originX),inkSeaMark.z-Waves.originZ,
    1/inkSeaMark.along,1/inkSeaMark.across]);
  setU(P,'uSeaArea',nearSeaBounds);
  setU(P,'uFarSeaArea',distantSeaBounds);
  setU(P,'uSeaShape',SeaRegions.shapes.subarray(0,P.u.uFarSeaArea?32:16));
  bindTexture(P,'uSeaFilm',seaFilm); bindTexture(P,'uWaveDetail',waveDetail); bindRipples(P); setU(P,'uRippleBake',1);
  bindTexture(P,'uBoatShadow',shadowTex);
  bindTexture(P,'uVesselReflection',RT.vesselTex);
  bindTexture(P,'uSceneReflection',MirrorView.tex); setU(P,'uReflectionVP',mirrorVP);
  setU(P,'uTrenchDay',templeDaylight()); setU(P,'uElderWeather',weatherVeil);
  setU(P, 'uTempleVis', templeVis); setU(P, 'uTempleXZ', [templeX,templeZ]);
  setU(P, 'uLightVP', lightVP); setU(P,'uWorksLightVP',worksLightVP); setU(P,'uWorksReady',worksReady); setU(P,'uWorksTexel',worksTexel); setU(P,'uWorksDepth',worksDepth);
  setU(P, 'uWindDir', [Math.sin(Waves.windAng),Math.cos(Waves.windAng)]);
  oceanGridCenter[0]=Math.round(Cam.pos[0]/.4)*.4; oceanGridCenter[1]=Math.round(Cam.pos[2]/.4)*.4;
  setU(P, 'uBioCol', BIO); setU(P, 'uShallow', W.shallow);
  setU(P, 'uLanternPos', lanternPos); setU(P, 'uLanternCol', scale3([1.0, 0.6, 0.26], 1.3 * S.lanternOn * S.lampPower * S.lampPower));
  const beacon=nearestBeacon(Cam.pos), turn=beamHeading();
  setU(P,'uBeacon',beacon ? [beacon[0],beacon[1],beacon[2],beacon[3]] : [0,0,0,0]); setU(P,'uBeaconTurn',[Math.sin(turn),Math.cos(turn)]);
  const breakingWind = Waves.breakingWind;
  const fogSea=Sky.bankCloud*smooth(7.0,11.8,breakingWind);
  const spilling=smooth(7.0,13.8,breakingWind)*smooth(1.3,3.1,Waves.Hs)*smooth(.20,.78,W.storm);
  const shoalBreak=Sky.mythBank*smooth(.60,1.75,Waves.Hs)*smooth(1.5,6.4,breakingWind);
  galeSea[0]=Math.max(smooth(8,16.5,breakingWind),fogSea*.92,spilling,shoalBreak*.90);
  // Wind alone makes a gale sea, rain or not: from force 6 a developed sea turns rough and grey and loses its
  // clarity, and from force 7 the foam lies in streaks along the wind, as in the westerlies. Force 8 has it all.
  const galeWind=smooth(9.5,17.5,W.wind)*smooth(.8,2.2,Waves.windSeaHeight);
  galeSea[1]=Math.max(smooth(.20,.90,W.storm),fogSea*.83,shoalBreak*.66,galeWind);
  setU(P, 'uWaterCol', galeGrey(W.water,galeWind)); setU(P, 'uSSSCol', galeGrey(W.sss,galeWind));
  // Interpolate between adjacent wind bearings. Integer cycles per
  // 256 m keep the combed foam in place through floating-origin shifts.
  const storm=smooth(.27,.63,W.storm)*smooth(2.3,5.3,Waves.Hs);
  const sector=Waves.windAng*8/Math.PI, first=Math.floor(sector);
  const bearing=i=>[Math.round(13*Math.sin(i*Math.PI/8))/256,Math.round(13*Math.cos(i*Math.PI/8))/256];
  setU(P,'uCombAxes',[...bearing(first),...bearing(first+1)]);
  setU(P,'uWesterly',Math.max(W.westerly*smooth(3.5,8.2,breakingWind),smooth(.4,.95,galeWind)));
  setU(P,'uCombSea',[storm,smooth(0,1,sector-first)]);
  const daySea=daySeaLight(W);
  setU(P,'uDaySea',[daySea,smooth(.55,6.9,W.wind),smooth(.43,.92,W.cloud)]);
  gustWater[0]=Waves.originX%512-S.gust.shiftX; gustWater[1]=Waves.originZ%512-S.gust.shiftZ;
  gustWater[2]=W.storm; gustWater[3]=smooth(.8,4.2,W.wind)*(1-.43*smooth(11,24,W.wind));
  placeSea(P); setU(P,'uSeaImage',+image);
  setU(P, 'uDetail', 1); setU(P, 'uFoamAmt', Waves.whitecapAmount);
  setU(P, 'uStreak', smooth(11, 20, W.wind)); setU(P, 'uBio', W.bio * smooth(-0.02, -0.12, Sky.sunDir[1])); setU(P, 'uRain', W.rain);
  setU(P, 'uWaveH', Math.max(Waves.Hs * 0.5, 0.05)); setU(P, 'uRough', seaRoughness(W)); setU(P, 'uMirrorBlur', [mirrorBlurLevels(W), MirrorView.level]);
  setU(P, 'uMirror', smooth(0.5, 0.12, Waves.Hs) * 0.85); setU(P, 'uFineTurn', fineTurn(W)); setU(P, 'uWorldT', S.simT); setU(P, 'uWindTravel', [S.windTravel[0]%4096,S.windTravel[1]%4096]);
  if(Boat.ship.hullOffset) setU(P,'uBridgeDeck',vessel.sprayPlatform);
  setU(P, 'uSchool', Schools.u);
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
  oceanMesh.draw(templeVis>0 && templeReady ? PR.oceanTemple : P,State.opaque,oceanGridCenter[0],oceanGridCenter[1],Cam);
  timer?.end();
}
// The sea's depth alone, with the uniforms drawOceanSurface left: keeps the bed beneath it out of the shaded image. WebGL2
// has no depth-only entry (programs.js); there the bed is shaded and hidden by the copied sea.
function drawOceanDepth() {
  if (PR.oceanDepth) oceanMesh.draw(PR.oceanDepth,State.depthOnly,oceanGridCenter[0],oceanGridCenter[1],Cam);
}
// Draw the image drawn by drawOceanSurface into the scene, with its depth and, in a multisampled scene, its coverage. A
// smaller sea image is sampled at uSeaScale of each pixel's position.
function copyOceanSurface() {
  const P = PR.oceanResolve;
  placeSea(P); setU(P,'uCamPos',Cam.pos); bindTexture(P,'uShaded',RT.seaTex || RT.shadedTex);
  setU(P,'uSeaScale',RT.seaTex ? [RT.seaTex.width/RT.w,RT.seaTex.height/RT.h] : [1,1]);
  oceanMesh.draw(P,State.opaque,oceanGridCenter[0],oceanGridCenter[1],Cam);
}

export { copyOceanSurface, drawOceanDepth, drawOceanSurface, mirrorBlurLevels, oceanGridCenter };
