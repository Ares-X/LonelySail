import { Boat } from '../vessels/boat-state.js';
import {
  Globe, SeaRegions, devilReef, distantSeaWeights, nearSeaWeights, sleeperBank, tabletSite
} from '../world/geography.js';
import { smooth } from '../core/math.js';
import { bindBlock, bindTexture, makeBuffer, setU } from './gpu.js';
import { Waves } from '../world/waves.js';
import { Sky } from '../world/sky.js';
import { Eclipse } from '../world/eclipse.js';
import { Field, WMap, Weather } from '../world/weather.js';
import { PR } from './programs.js';
import { cloudNoise, reflectionTex, showerCapture, showerDepth, showerLight } from './static-targets.js';
import { RT } from './targets.js';
import { Storm } from '../world/storm.js';
import { Cam } from '../voyage/camera.js';
import { gustResponse, windPatch } from '../voyage/sea-state.js';
import { S } from '../voyage/state.js';

/* ---------- uniforms ---------- */
const cloudStreetAxes=[[0,1],[1,1],[1,0],[1,-1]];
const inactiveStrike=new Float32Array(4);
function common(P, eye=Cam.pos) {
  const W = Weather.cur;
  const seaView=SeaRegions.prepareRender(Weather.absX(),Weather.absZ());
  setU(P,'uSeaRegion',nearSeaWeights);
  setU(P,'uFarSeaRegion',distantSeaWeights);
  if(P.u.uMirrorSkyCenter){
    const sea=seaView.places[0];
    setU(P,'uMirrorSkyCenter',[Globe.dx(sea.x-Waves.originX-Cam.pos[0]),sea.z-Waves.originZ-Cam.pos[2]]);
  }
  setU(P, 'uSquall', [Sky.squall,Sky.cloudIllumination]);
  if(P.u.uCloudWeather){
    const sector=(Waves.windAng/Math.PI*4%4+4)%4, i=Math.floor(sector);
    const a=cloudStreetAxes[i], b=cloudStreetAxes[(i+1)%4];
    const shear=smooth(7.5,17,W.wind)*(1-.71*smooth(.38,.94,W.rain));
    setU(P,'uCloudWeather',[shear,smooth(.10,.83,W.lightning),smooth(0,1,sector-i),W.rain]);
    setU(P,'uCloudAxes',[a[0],a[1],b[0],b[1]]);
  }
  setU(P,'uPassageRain',W.squallWater*smooth(.38,.84,W.cloud));
  setU(P, 'uStratus', Sky.stratus); setU(P,'uPineDawn',Sky.pineDawn);
  setU(P,'uShower',Weather.showers); setU(P,'uShowerStorm',Weather.showerStorm);
  if(P.u.uShowerBlend){
    bindTexture(P,'uShowerLight',showerLight); bindTexture(P,'uShowerDepth',showerDepth);
    setU(P,'uShowerBlend',showerCapture.blend);
    setU(P,'uShowerReady',+showerCapture.ready);
    const offset=Math.hypot(eye[0]-Boat.x,eye[2]-Boat.z);
    setU(P,'uNearestShower',Math.max(0,(Weather.nearestShower??32000)-offset));
  }
  setU(P, 'uAurora', Sky.aurora);
  setU(P, 'uCloudBase', Sky.cloudBase); setU(P, 'uCloudWind', [Math.sin(Waves.windAng)*W.wind/16,Math.cos(Waves.windAng)*W.wind/16]);
  setU(P, 'uTime', S.t); setU(P, 'uSunDir', Sky.sunDir); setU(P, 'uMoonDir', Sky.moonDir); setU(P, 'uSunCol', Sky.sunCol); setU(P, 'uSunDisk', Sky.sunDisk);
  setU(P, 'uMoonCol', Sky.moonCol); setU(P, 'uMoonDisk', Sky.moonDisk); setU(P, 'uEclipse', Eclipse.sun); setU(P, 'uUmbra', Eclipse.moon); setU(P, 'uZenith', Sky.zen); setU(P, 'uHorizon', Sky.hor); setU(P, 'uHorAnti', Sky.horAnti); setU(P, 'uGlowCol', Sky.glow);
  setU(P, 'uFogCol', Sky.fogCol); setU(P, 'uAmbTop', Sky.ambTop); setU(P, 'uAmbBot', Sky.ambBot);
  setU(P, 'uCirrus', W.cirrus); setU(P, 'uStars', Sky.stars); setU(P,'uStarFrame',Sky.starFrame); setU(P, 'uFogDen', W.fog); setU(P, 'uSkyFog', W.skyFog);
  setU(P, 'uRainbow', W.rainbow * smooth(-0.02, 0.1, Sky.sunDir[1]) * smooth(0.75, 0.4, Sky.sunDir[1])); setU(P, 'uFlash', P===PR.reflection ? 0 : Storm.flash); setU(P, 'uPixAngle', 2 * Math.tan(Cam.fov / 2) / RT.h);
  setU(P, 'uNight', Sky.night); setU(P, 'uCloudOff', S.cloudOff); setU(P, 'uCamPos', Cam.pos);
  setU(P, 'uSkyEye', eye);
  setU(P, 'uStrike', P===PR.reflection ? inactiveStrike : Storm.light);
  const ax = Cam.pos[0] + Waves.originX, az = Cam.pos[2] + Waves.originZ;
  if(P.u.uMythBank || P.u.uMythBearing){
    const reef=Sky.mythReef,site=reef>.5?devilReef:tabletSite;
    setU(P,'uMythBank',[Sky.mythBank,reef,Globe.dx(ax-site.x),az-site.z]);
    setU(P,'uMythBearing',reef>.5?[.32335,-.94628]:[-.55273,-.83336]);
  }
  const drift = Field.drift(S.wt);
  // High and middle cloud ride with the air mass: where the front comes from, and how far the air has moved, wrapped
  // where every pattern of the middle cloud repeats so it never jumps. The cirrus pattern shifts once a day of sailing.
  const [toShield,sinceShield,closing,ux,uz]=WMap.front, wrap=1331200;
  setU(P,'uAirFlow',[ux,uz,drift[0]%wrap,drift[1]%wrap]);
  setU(P,'uFront',[Math.min(toShield,1e4),Math.min(sinceShield,1e4),closing,0]);
  setU(P, 'uCoastalBank', [Globe.dx(sleeperBank.x-ax),sleeperBank.z-az,Sky.bankCloud,Sky.fogReach]);
  setU(P, 'uCamMap', [ax-drift[0]-WMap.cx, az-drift[1]-WMap.cz]); setU(P, 'uMapSize', WMap.size);
  setU(P, 'uFrontShift', [drift[0]-WMap.builtDrift[0], drift[1]-WMap.builtDrift[1]]);
  setU(P, 'uWeatherMix', Weather.skyMix); setU(P, 'uWeatherEye', [eye[0]-Boat.x, eye[1], eye[2]-Boat.z]);
  const PER = 32 * 1024; setU(P, 'uCloudOrigin', [((ax % PER) + PER) % PER, ((az % PER) + PER) % PER]);
  bindTexture(P,'uWMap',WMap.tex); bindTexture(P,'uSkyReflection',reflectionTex); bindTexture(P,'uCloudNoise',cloudNoise);
}

const BIO = [0.15, 0.75, 1.0];

export function bindShoreWind(P,elapsed=0) {
  const w=Weather.cur, angle=Waves.windAng;
  // Port visits freeze voyage time. Continue the same wind from the entry phase.
  const x=w.wind*Math.sin(angle), z=w.wind*Math.cos(angle);
  setU(P,'uShoreAir',[Waves.originX%512-S.gust.shiftX-x*.56*elapsed,
    Waves.originZ%512-S.gust.shiftZ-z*.56*elapsed,x,z]);
  setU(P,'uPulse',[w.storm,gustResponse(w),S.simT+elapsed]);
}

function bindWindPatches(programs){
  const field=new Uint32Array(64*64);
  for(let z=0;z<64;z++) for(let x=0;x<64;x++){
    const {base,shear}=windPatch(8*x,8*z,0);
    field[64*z+x]=(Math.round(32767*base)&65535)|(Math.round(32767*shear)<<16);
  }
  const buffer=makeBuffer(field,'uniform');
  for(const P of programs)bindBlock(P,'WindPatches',buffer);
}

export { BIO, bindWindPatches, common, inactiveStrike };
