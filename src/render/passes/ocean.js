import { Activity } from '../../voyage/activity.js';
import { Boat } from '../../vessels/boat-state.js';
import { Globe, distantSeaBounds, inkSeaMark, templeSite } from '../../world/geography.js';
import { clamp, scale3, smooth } from '../../core/math.js';
import { State, bindTexture, setU } from '../gpu.js';
import { HullWater } from '../../world/hull-water.js';
import { Strand } from '../../world/strand.js';
import { Waves } from '../../world/waves.js';
import { Weather } from '../../world/weather.js';
import { Schools, StarTide } from '../../wildlife/schools.js';
import { PR } from '../programs.js';
import { currentOceanMesh, vessel } from '../scene-resources.js';
import { seaFilm, shadowTex } from '../static-targets.js';
import { RT } from '../targets.js';
import { Cam } from '../../voyage/camera.js';
import { BIO } from '../voyage-uniforms.js';
import { S } from '../../voyage/state.js';
import { templeDaylight } from './apparitions.js';
import { bindHullWater } from './hull-water.js';
import { worksDepth, worksLightVP, worksReady, worksTexel } from './vessels.js';
import { DeepShadow, FishingVisual, Whales, FreeSeaEncounters } from '../../voyage/aboard.js';
import { galeSea, galeStrength, gustWater, lightSea, readWind } from '../sea-light.js';
import { beamHeading, nearestBeacon } from '../lighthouse-beacons.js';
import { templeReady } from '../startup.js';

const NO_POD=new Float32Array(20);

const oceanGridCenter=[0,0];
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
}

// image: shade into the image copyOceanSurface draws into the scene. Without one (an 8-bit WebGL2 scene, targets.js) the
// sea is drawn into the scene and cuts the hull itself.
function drawOceanSurface(mirrorVP, lightVP, lanternPos, weatherVeil, timer, image) {
  const W = Weather.cur;
  const templeX = Globe.dx(templeSite.x-Waves.originX), templeZ = templeSite.z-Waves.originZ;
  const templeVis = 1-smooth(150,230,Math.hypot(Cam.pos[0]-templeX,Cam.pos[2]-templeZ));
  timer?.begin('ocean');
  const P = PR.ocean;
  readWind(W); lightSea(P, W, mirrorVP);
  bindTexture(P,'uSwimmerMap',StarTide.tex || seaFilm);
  setU(P,'uSwimmerArea',[StarTide.cx-Waves.originX,StarTide.cz-Waves.originZ,1/StarTide.span,StarTide.visible]);
  setU(P,'uInkBasin',[Globe.dx(inkSeaMark.x-Waves.originX),inkSeaMark.z-Waves.originZ,
    1/inkSeaMark.along,1/inkSeaMark.across]);
  setU(P,'uFarSeaArea',distantSeaBounds);
  bindTexture(P,'uBoatShadow',shadowTex);
  bindTexture(P,'uVesselReflection',RT.vesselTex);
  setU(P,'uTrenchDay',templeDaylight()); setU(P,'uElderWeather',weatherVeil);
  setU(P, 'uTempleVis', templeVis); setU(P, 'uTempleXZ', [templeX,templeZ]);
  setU(P, 'uLightVP', lightVP); setU(P,'uWorksLightVP',worksLightVP); setU(P,'uWorksReady',worksReady); setU(P,'uWorksTexel',worksTexel); setU(P,'uWorksDepth',worksDepth);
  oceanGridCenter[0]=Math.round(Cam.pos[0]/.4)*.4; oceanGridCenter[1]=Math.round(Cam.pos[2]/.4)*.4;
  setU(P, 'uBioCol', BIO);
  setU(P, 'uLanternPos', lanternPos); setU(P, 'uLanternCol', scale3([1.0, 0.6, 0.26], 1.3 * S.lanternOn * S.lampPower * S.lampPower));
  const beacon=nearestBeacon(Cam.pos), turn=beamHeading();
  setU(P,'uBeacon',beacon ? [beacon[0],beacon[1],beacon[2],beacon[3]] : [0,0,0,0]); setU(P,'uBeaconTurn',[Math.sin(turn),Math.cos(turn)]);
  const breakingWind=Waves.breakingWind, galeWind=galeStrength(W);
  // Interpolate between adjacent wind bearings. Integer cycles per
  // 256 m keep the combed foam in place through floating-origin shifts.
  const sector=Waves.windAng*8/Math.PI, first=Math.floor(sector);
  const bearing=(i,cycles=13)=>[Math.round(cycles*Math.sin(i*Math.PI/8))/256,Math.round(cycles*Math.cos(i*Math.PI/8))/256];
  setU(P,'uCombAxes',[...bearing(first),...bearing(first+1)]);
  // The same holds for the lanes a current draws on the water. Wind and breaking seas rub them out.
  const [setX,setZ]=Boat.stream, run=Math.hypot(setX,setZ), way=Math.atan2(setX,setZ)*8/Math.PI, course=Math.floor(way);
  setU(P,'uStreamAxes',[...bearing(course,4),...bearing(course+1,4)]);
  setU(P,'uStream',[HullWater.drift[0]%256,HullWater.drift[1]%256,smooth(.2,.8,run)*(1-smooth(6,12,W.wind)),way-course]);
  setU(P,'uWesterly',Math.max(W.westerly*smooth(3.5,8.2,breakingWind),smooth(.4,.95,galeWind)));
  Strand.bind(P);
  placeSea(P); setU(P,'uSeaImage',+image);
  setU(P, 'uFoamAmt', Waves.whitecapAmount); 
  if(Boat.ship.hullOffset) setU(P,'uBridgeDeck',vessel.sprayPlatform);
  setU(P, 'uSchool', Schools.u);
  const swimmer=FishingVisual.waterAnimal();
  if(swimmer){
    const shape=swimmer.species.shape,width=FishingVisual.form(swimmer.species)[0];
    setU(P,'uSwimmerLight',[swimmer.visibility ?? 1,swimmer.swim===undefined?0:
      clamp(1.35*swimmer.roll+.22*Math.sin(swimmer.swim),-1,1)]);
    setU(P,'uHookFish',[...swimmer.p,swimmer.length]);
    setU(P,'uHookHeading',[Math.sin(swimmer.yaw),Math.cos(swimmer.yaw),width,
      shape==='eel' ? -(swimmer.amplitude ?? (Activity.fishing==='landed'?.08:.14))
        : Number(shape==='marlin'||shape==='swordfish'||shape==='needle')]);
  }else setU(P,'uHookFish',[0,0,0,0]);
  const below=DeepShadow.active;
  setU(P,'uDeep',below ? [...DeepShadow.local(),below.heading,DeepShadow.strength()] : [0,0,0,0]);
  if (below) setU(P,'uDeepSwim',[below.depth,below.swim]);
  const whale=Whales.shadow();
  setU(P,'uWhale',whale.place); setU(P,'uWhalePose',whale.pose); setU(P,'uWhaleWash',Whales.wash);
  const pod=FreeSeaEncounters.active?.pod;
  setU(P,'uPod',pod?.below ?? NO_POD); if (pod) setU(P,'uPodPose',pod.poses);
  setU(P,'uWhaleGlow',Whales.nearGlow);setU(P,'uWhaleImpact',Whales.impact);
  currentOceanMesh().draw(templeVis>0 && templeReady ? PR.oceanTemple : P,State.opaque,oceanGridCenter[0],oceanGridCenter[1]);
  timer?.end();
}
// The sea's depth alone, with the uniforms drawOceanSurface left: keeps the bed beneath it out of the shaded image. WebGL2
// has no depth-only entry (programs.js); there the bed is shaded and hidden by the copied sea.
function drawOceanDepth() {
  if (PR.oceanDepth) currentOceanMesh().draw(PR.oceanDepth,State.depthOnly,oceanGridCenter[0],oceanGridCenter[1]);
}
// Draw the image drawn by drawOceanSurface into the scene, with its depth and, in a multisampled scene, its coverage. A
// smaller sea image is sampled at uSeaScale of each pixel's position.
function copyOceanSurface() {
  const P = PR.oceanResolve;
  placeSea(P); Strand.bind(P); setU(P,'uCamPos',Cam.pos); bindTexture(P,'uShaded',RT.seaTex || RT.shadedTex);
  setU(P,'uSeaScale',RT.seaTex ? [RT.seaTex.width/RT.w,RT.seaTex.height/RT.h] : [1,1]);
  currentOceanMesh().draw(P,State.opaque,oceanGridCenter[0],oceanGridCenter[1]);
}

export { copyOceanSurface, drawOceanDepth, drawOceanSurface, oceanGridCenter };
