// The light and the wind of the sea as sea-light.wgsl reads them.
import { Boat } from '../vessels/boat-state.js';
import { SeaRegions, nearSeaBounds } from '../world/geography.js';
import { lerp, mix3, smooth } from '../core/math.js';
import { bindTexture, setU } from './gpu.js';
import { Waves } from '../world/waves.js';
import { Sky } from '../world/sky.js';
import { Islands } from '../world/coastlines.js';
import { bubbleRaft, seaFilm, shoreSurvey, waveDetail } from './static-targets.js';
import { Cam } from '../voyage/camera.js';
import { common } from './voyage-uniforms.js';
import { S } from '../voyage/state.js';
import { bindRipples } from './passes/ripples.js';
import { MirrorView } from './mirror-target.js';
import { nightSea } from '../voyage/aboard.js';

const galeSea=[0,0], gustWater=[0,0,0,0];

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

// Wind alone makes a gale sea, rain or not: from force 6 a developed sea turns rough and grey and loses its
// clarity, and from force 7 the foam lies in streaks along the wind, as in the westerlies. Force 8 has it all.
const galeStrength = W => smooth(9.5,17.5,W.wind)*smooth(.8,2.2,Waves.windSeaHeight);

// The wind on the water this frame, before anything of the sea is drawn.
function readWind(W) {
  const breakingWind = Waves.breakingWind;
  const fogSea=Sky.bankCloud*smooth(7.0,11.8,breakingWind);
  const spilling=smooth(7.0,13.8,breakingWind)*smooth(1.3,3.1,Waves.Hs)*smooth(.20,.78,W.storm);
  const shoalBreak=Sky.mythBank*smooth(.60,1.75,Waves.Hs)*smooth(1.5,6.4,breakingWind);
  galeSea[0]=Math.max(smooth(8,16.5,breakingWind),fogSea*.92,spilling,shoalBreak*.90);
  galeSea[1]=Math.max(smooth(.20,.90,W.storm),fogSea*.83,shoalBreak*.66,galeStrength(W));
  SeaRegions.relativeBounds(Waves.originX,Waves.originZ);
  gustWater[0]=Waves.originX%512-S.gust.shiftX; gustWater[1]=Waves.originZ%512-S.gust.shiftZ;
  gustWater[2]=W.storm; gustWater[3]=smooth(.8,4.2,W.wind)*(1-.43*smooth(11,24,W.wind));
}

// All that sea-light.wgsl reads: one water, whether it is the sea or a sea that stands up from it by the shore.
function lightSea(P, W, mirrorVP) {
  const galeWind=galeStrength(W);
  common(P);
  bindTexture(P,'uSeaFilm',seaFilm); bindTexture(P,'uWaveDetail',waveDetail); bindTexture(P,'uBubbleRaft',bubbleRaft); bindRipples(P);
  bindTexture(P,'uSceneReflection',MirrorView.tex); setU(P,'uReflectionVP',mirrorVP);
  setU(P, 'uGaleSea', galeSea); setU(P,'uGustWater',gustWater); setU(P, 'uBoatPos', [Boat.x, Boat.y, Boat.z]);
  setU(P, 'uWindDir', [Math.sin(Waves.windAng),Math.cos(Waves.windAng)]); setU(P, 'uWindTravel', [S.windTravel[0]%4096,S.windTravel[1]%4096]);
  setU(P, 'uWaterCol', galeGrey(W.water,galeWind)); setU(P, 'uSSSCol', galeGrey(W.sss,galeWind)); setU(P, 'uShallow', W.shallow);
  setU(P,'uDaySea',[daySeaLight(W),smooth(.55,6.9,W.wind),smooth(.43,.92,W.cloud)]);
  // Between two of the sixteen bearings of the combed foam, and how far a storm combs it.
  const sector=Waves.windAng*8/Math.PI;
  setU(P,'uCombSea',[smooth(.27,.63,W.storm)*smooth(2.3,5.3,Waves.Hs),smooth(0,1,sector-Math.floor(sector))]);
  setU(P, 'uDetail', 1); setU(P, 'uStreak', smooth(11, 20, W.wind)); setU(P, 'uRain', W.rain);
  setU(P, 'uWaveH', Math.max(Waves.Hs * 0.5, 0.05)); setU(P, 'uRough', seaRoughness(W)); setU(P, 'uMirrorBlur', [mirrorBlurLevels(W), MirrorView.level]);
  setU(P, 'uMirror', smooth(0.5, 0.12, Waves.Hs) * 0.85); setU(P, 'uFineTurn', fineTurn(W)); setU(P, 'uWorldT', S.simT);
  setU(P,'uSeaArea',nearSeaBounds); setU(P,'uSeaShape',SeaRegions.shapes.subarray(0,P.u.uFarSeaArea?32:16));
  // Up to 1 what is stirred sparks. Above that, on some nights off a camping beach, the whole of a breaking sea is alight.
  const shore=nightSea();
  setU(P,'uBio',Math.max(W.bio*smooth(-.02,-.12,Sky.sunDir[1]),shore?.kind==='glow' ? 2*shore.strength : 0));
  // The sea's colour takes its shallows from the nearest coasts.
  const IU = Islands.uniforms(Cam.vp);
  bindTexture(P,'uShoreSurvey',shoreSurvey);
  setU(P,'uSurveyLayer',IU.survey);
  setU(P, 'uIslA', IU.A); setU(P, 'uIslB', IU.B); setU(P, 'uIslC', IU.C); setU(P, 'uIslN', IU.n);
}

export { galeSea, galeStrength, gustWater, lightSea, mirrorBlurLevels, readWind };
