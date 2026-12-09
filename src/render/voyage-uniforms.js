import { Boat } from '../vessels/boat-state.js';
import {
  Globe, SeaRegions, devilReef, distantSeaWeights, nearSeaWeights, sleeperBank, tabletSite
} from '../world/geography.js';
import { gl } from './context.js';
import { smooth } from '../core/math.js';
import { setU } from './webgl.js';
import { Waves } from '../world/waves.js';
import { Sky } from '../world/sky.js';
import { Field, WMap, Weather } from '../world/weather.js';
import { PR } from './programs.js';
import { showerCapture } from './static-targets.js';
import { RT } from './targets.js';
import { Storm } from '../world/trail-and-storm.js';
import { Cam } from '../voyage/camera.js';
import { windPatch } from '../voyage/sea-state.js';
import { S } from '../voyage/state.js';

/* ---------- uniforms ---------- */
const cloudStreetAxes=[[0,1],[1,1],[1,0],[1,-1]];
const inactiveStrike=new Float32Array(4);
function common(P, eye=Cam.pos) {
  const W = Weather.cur;
  setU(P,'uSeaRegion',nearSeaWeights);
  setU(P,'uFarSeaRegion',distantSeaWeights);
  if(P.u.uMirrorSkyCenter){
    const sea=SeaRegions.places[0];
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
  setU(P, 'uStratus', Sky.stratus); setU(P,'uPineDawn',Sky.pineDawn);
  if(P.u.uShower) gl.uniform4fv(P.u.uShower,Weather.showers);
  if(P.u.uShowerLight){
    gl.uniform1i(P.u.uShowerLight,12); gl.uniform1i(P.u.uShowerDepth,13);
    gl.uniform1fv(P.u.uShowerBlend,showerCapture.blend);
    setU(P,'uShowerReady',+showerCapture.ready);
    const offset=Math.hypot(eye[0]-Boat.x,eye[2]-Boat.z);
    setU(P,'uNearestShower',Math.max(0,(Weather.nearestShower??32000)-offset));
  }
  setU(P, 'uAurora', Sky.aurora);
  setU(P, 'uCloudBase', Sky.cloudBase); setU(P, 'uCloudWind', [Math.sin(Waves.windAng)*W.wind/16,Math.cos(Waves.windAng)*W.wind/16]);
  setU(P, 'uTime', S.t); setU(P, 'uSunDir', Sky.sunDir); setU(P, 'uMoonDir', Sky.moonDir); setU(P, 'uSunCol', Sky.sunCol); setU(P, 'uSunDisk', Sky.sunDisk);
  setU(P, 'uMoonCol', Sky.moonCol); setU(P, 'uMoonDisk', Sky.moonDisk); setU(P, 'uZenith', Sky.zen); setU(P, 'uHorizon', Sky.hor); setU(P, 'uHorAnti', Sky.horAnti); setU(P, 'uGlowCol', Sky.glow);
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
  setU(P, 'uCoastalBank', [Globe.dx(sleeperBank.x-ax),sleeperBank.z-az,Sky.bankCloud,Sky.fogReach]);
  setU(P, 'uCamMap', [ax-drift[0]-WMap.cx, az-drift[1]-WMap.cz]); setU(P, 'uMapSize', WMap.size);
  setU(P, 'uWeatherMix', Weather.skyMix); setU(P, 'uWeatherEye', [eye[0]-Boat.x, eye[1], eye[2]-Boat.z]);
  const PER = 32 * 1024; setU(P, 'uCloudOrigin', [((ax % PER) + PER) % PER, ((az % PER) + PER) % PER]);
  if (P.u.uWMap) gl.uniform1i(P.u.uWMap, 3);
  if (P.u.uSkyReflection) gl.uniform1i(P.u.uSkyReflection, 4);
  if (P.u.uCloudNoise) gl.uniform1i(P.u.uCloudNoise, 7);
}

const BIO = [0.15, 0.75, 1.0];

function bindWindPatches(programs){
  const field=new Uint32Array(64*64);
  for(let z=0;z<64;z++) for(let x=0;x<64;x++){
    const {base,shear}=windPatch(8*x,8*z,0);
    field[64*z+x]=(Math.round(32767*base)&65535)|(Math.round(32767*shear)<<16);
  }
  const buffer=gl.createBuffer();
  gl.bindBuffer(gl.UNIFORM_BUFFER,buffer);
  gl.bufferData(gl.UNIFORM_BUFFER,field,gl.STATIC_DRAW);
  for(const {p} of programs)gl.uniformBlockBinding(p,gl.getUniformBlockIndex(p,'WindPatches'),4);
  gl.bindBufferBase(gl.UNIFORM_BUFFER,4,buffer);
  gl.bindBuffer(gl.UNIFORM_BUFFER,null);
}

export { BIO, bindWindPatches, common, inactiveStrike };
