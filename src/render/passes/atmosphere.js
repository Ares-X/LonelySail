import { Boat } from '../../vessels/boat-state.js';
import { Globe, pineIsland, sleeperBank, tabletSite } from '../../world/geography.js';
import { HAS_FLOAT, gl, setStorageRange, storageScale } from '../context.js';
import { add3, dot3, lerp, mix3, scale3, smooth } from '../../core/math.js';
import { setU } from '../webgl.js';
import { SHOWER_HEIGHT, SHOWER_STRIPS, SHOWER_WIDTH } from '../../shaders/sky.js';
import { Waves } from '../../world/waves.js';
import { Sky } from '../../world/sky.js';
import { NightMeteors } from '../../world/night-meteors.js';
import { Weather } from '../../world/weather.js';
import { SPRAY_N, Spray } from '../../vessels/sailing.js';
import { Fish } from '../../wildlife/flying-fish.js';
import { Whales } from '../../wildlife/whales.js';
import { PR } from '../programs.js';
import { emptyVAO } from '../scene-resources.js';
import {
  pineShadowFBO, pineShadowSize, pineShadowTex, reflectionFBO, reflectionH, reflectionTex, reflectionW,
  showerCapture, showerFBO
} from '../static-targets.js';
import { RT } from '../targets.js';
import { Storm } from '../../world/trail-and-storm.js';
import { Cam } from '../../voyage/camera.js';
import { Cabin } from '../../voyage/cabin.js';
import { CampLife } from '../../camping/life.js';
import { BIO, common } from '../voyage-uniforms.js';
import { S } from '../../voyage/state.js';
import { drawFS, resolveSea } from './composite.js';

let pineShadowSun=[0,0,0];
// Render the sky radiance field independently of display resolution or camera rotation.
const skyCapture = { time: -Infinity, x: 0, z: 0, sun: new Float64Array(3), cloud: 0 };
function updateShowerAtlas(){
  const cache=showerCapture;
  if(Weather.nearestShower>=32000 || Weather.skyMix[2]>.998 || Sky.squall>.999){
    if(cache.ready) skyCapture.time=-Infinity;
    cache.ready=false; return;
  }
  const x=Cam.pos[0]+Waves.originX,z=Cam.pos[2]+Waves.originZ;
  const age=S.t-cache.time;
  const relocated=Math.hypot(Globe.dx(x-cache.x),z-cache.z,Cam.pos[1]-cache.y)>48;
  const refresh=!cache.ready || S.t<cache.presentedAt || age>1.2 || relocated || dot3(Sky.sunDir,cache.sun)<.9995;
  cache.presentedAt=S.t;
  // Natural motion is a few metres between strips. A new voyage, a jump in
  // the clock, or a changed eye position rebuilds all bearings immediately.
  const width=SHOWER_WIDTH/SHOWER_STRIPS;
  if(refresh || age>=.045){
    const strip=cache.strip, layer=refresh?0:1-cache.layer[strip];
    gl.bindFramebuffer(gl.FRAMEBUFFER,showerFBO[layer]);
    gl.viewport(0,0,SHOWER_WIDTH,SHOWER_HEIGHT);
    if(!refresh){gl.enable(gl.SCISSOR_TEST);gl.scissor(strip*width,0,width,SHOWER_HEIGHT);}
    const P=PR.shower; gl.useProgram(P.p); common(P); drawFS();
    gl.disable(gl.SCISSOR_TEST);
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    if(refresh){
      skyCapture.time=-Infinity;
      cache.layer.fill(0);
      cache.changed.fill(-Infinity);
    } else {
      cache.layer[strip]=layer;
      cache.changed[strip]=S.t;
    }
    Object.assign(cache,{time:S.t,x,z,y:Cam.pos[1],sun:Sky.sunDir.slice(),strip:refresh?0:(strip+1)%SHOWER_STRIPS,ready:true});
  }
  // The fade finishes before the strip's shortest possible refresh cycle
  // (.045 s × 16). Presentation reads the two captures directly.
  for(let strip=0;strip<SHOWER_STRIPS;strip++){
    const progress=smooth(0,.32,S.t-cache.changed[strip]);
    cache.blend[strip]=cache.layer[strip]?progress:1-progress;
  }
}
function updateSkyReflection(timer) {
  const x = Cam.pos[0] + Waves.originX, z = Cam.pos[2] + Waves.originZ;
  const age = S.t - skyCapture.time;
  if (age >= 0 && age < 1/12 && dot3(Sky.sunDir, skyCapture.sun) > .999998 && Math.abs(Weather.cur.cloud - skyCapture.cloud) < .015 &&
      Math.hypot(x - skyCapture.x, z - skyCapture.z) < 12) return;
  timer?.begin('skyReflection');
  // The probe is cached between frames. Decode its RGB with its last captured range.
  if (!HAS_FLOAT) setStorageRange(storageScale[1], storageScale[1]);
  gl.bindFramebuffer(gl.FRAMEBUFFER, reflectionFBO); gl.viewport(0,0,reflectionW,reflectionH);
  gl.useProgram(PR.reflection.p); common(PR.reflection); drawFS();
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, reflectionTex); gl.generateMipmap(gl.TEXTURE_2D);
  skyCapture.sun.set(Sky.sunDir);
  Object.assign(skyCapture, {time:S.t, x, z, cloud:Weather.cur.cloud});
  timer?.end();
}

function drawVoyageSky(timer) {
  gl.depthMask(false);
  timer?.begin('sky');
  const sky = PR.sky;
  gl.useProgram(sky.p);
  common(sky);
  gl.uniform4fv(sky.u.uMeteorHead, NightMeteors.head);
  gl.uniform4fv(sky.u.uMeteorTail, NightMeteors.tail);
  setU(sky, 'uInvVP', Cam.invVProt);
  setU(sky, 'uCamPos', [0,0,0]);
  drawFS();
  timer?.end();
}

function drawSpindrift(W, timer) {
  const dryWind=smooth(7.8,14.3,W.wind);
  const stormWind=smooth(6.8,11.25,W.wind)*Math.max(smooth(.16,.61,W.rain),smooth(.36,.75,W.storm),smooth(.33,.65,W.fogA));
  const saltation=Math.max(.035*smooth(6.3,8.8,W.wind)+.965*dryWind*dryWind,stormWind);
  const strength=saltation*smooth(.46,1.80,Waves.windSeaHeight);
  if (strength < .008) return;
  timer?.begin('spindrift');
  const P = PR.spindrift;
  gl.useProgram(P.p); Waves.bind(P);
  setU(P,'uVP',Cam.vp); setU(P,'uCamPos',Cam.pos);
  // Keep sub-metre release positions precise even far from the departure port.
  const gridX=Math.floor(Waves.originX/15), gridZ=Math.floor(Waves.originZ/15);
  setU(P,'uOrigin',[Waves.originX-gridX*15,Waves.originZ-gridZ*15]);
  setU(P,'uGridId',[gridX%131072,gridZ%131072]);
  setU(P,'uWind',[Math.sin(Waves.windAng),Math.cos(Waves.windAng)]);
  setU(P,'uT',S.simT); setU(P,'uSeaHeight',Waves.Hs); setU(P,'uWindSpeed',W.wind);
  setU(P,'uStrength',strength); setU(P,'uFocal',.5*RT.h/Math.tan(.5*Cam.fov)); setU(P,'uAspect',RT.w/RT.h);
  const tint=add3(scale3(Sky.ambTop,2.25),scale3(add3(Sky.sunCol,Sky.moonCol),.60));
  setU(P,'uTint',add3(tint,scale3([.66,.74,.86],Storm.flash)));
  gl.uniform1i(P.u.uCloudNoise,7); gl.bindVertexArray(emptyVAO);
  gl.enable(gl.BLEND); gl.depthMask(false); gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
  const small=RT.w<700, aerosolLimit=small?30:48;
  const aerosolCount=Math.min(aerosolLimit,RT.profile.aerosol);
  const drops=Math.min(small?72:132,RT.profile.drops);
  setU(P,'uAerosolCount',aerosolCount); setU(P,'uDropStart',aerosolLimit);
  gl.drawArraysInstanced(gl.POINTS,0,aerosolCount+drops,21*21*2);
  timer?.end();
}

function drawSeaMist(W, timer) {
  const fogBank=smooth(.12,.76,W.fogA), rainAir=smooth(.12,.94,W.rain);
  const moisture=Math.max(fogBank,rainAir);
  const humid=smooth(.02,.46,moisture);
  const reefSpray=Sky.mythBank*(1-Sky.mythReef)*smooth(.45,1.35,Waves.Hs);
  const spray=smooth(lerp(10.5,5.3,humid),lerp(20,16,humid),W.wind)*smooth(.6,2.8,Waves.Hs);
  if (spray*.6+moisture+reefSpray < .045) return false;
  timer?.begin('seaMist');
  resolveSea(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  gl.disable(gl.DEPTH_TEST); gl.depthMask(false); gl.disable(gl.BLEND);
  // A turn only moves the eye. Update the island's projected skyline when
  // the sun has moved by about one metre at the far edge of its shadow.
  if(Sky.pineDawn>.001 && dot3(Sky.sunDir,pineShadowSun)<.999994){
    gl.bindFramebuffer(gl.FRAMEBUFFER,pineShadowFBO); gl.viewport(0,0,pineShadowSize,pineShadowSize);
    const bake=PR.pineShadow; gl.useProgram(bake.p); setU(bake,'uLight',Sky.sunDir);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D,pineIsland.mistHeights);
    gl.uniform1i(bake.u.uPineHeights,2); drawFS(); pineShadowSun=Sky.sunDir.slice();
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER,RT.mistFBO); gl.viewport(0,0,RT.mistW,RT.mistH);
  let P=PR.mist; gl.useProgram(P.p);
  setU(P,'uFogBank',[Globe.dx(sleeperBank.x-Waves.originX),sleeperBank.z-Waves.originZ,Sky.bankCloud,Sky.fogReach]);
  setU(P,'uTabletSpray',[Globe.dx(tabletSite.x-Waves.originX),tabletSite.z-Waves.originZ,reefSpray]);
  gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,RT.sceneDepth);gl.uniform1i(P.u.uDepth,0);
  gl.uniform1i(P.u.uNoise,7);
  const pineX=Globe.dx(pineIsland.x-Waves.originX), pineZ=pineIsland.z-Waves.originZ;
  setU(P,'uPineMist',[pineX,pineZ,Sky.pineDawn]);
  gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D,pineShadowTex); gl.uniform1i(P.u.uPineShadow,2);
  const clip=[Cam.proj[10],Cam.proj[14]];
  setU(P,'uProjZ',clip);setU(P,'uInvRotationVP',Cam.invVProt);setU(P,'uEye',Cam.pos);setU(P,'uForward',Cam.dir);
  setU(P,'uWorldOrigin',[Waves.originX%147456,Waves.originZ%147456]); setU(P,'uTravel',S.windTravel);
  setU(P,'uWind',[Math.sin(Waves.windAng),Math.cos(Waves.windAng)]);
  const stillFog=smooth(.43,.82,W.fogA)*(1-smooth(.08,.42,W.rain))*(1-smooth(6,12,W.wind));
  setU(P,'uMist',[spray,fogBank,rainAir,Math.min(3.,W.wind*.56/6.)]);
  setU(P,'uCoastalFog',[Sky.bankCloud,stillFog]);setU(P,'uSea',Waves.Hs);
  for(let i=0;i<3;i++)setU(P,'uSwell'+i,Waves.uW.subarray(i*4,i*4+4));
  setU(P,'uPhase',[Waves.ph[0],Waves.ph[1],Waves.ph[2]]);
  const amb=Sky.ambTop, fog=Sky.fogCol;
  setU(P,'uSunDir',Sky.sunDir); setU(P,'uMoonDir',Sky.moonDir); setU(P,'uCloudBase',Sky.cloudBase);
  setU(P,'uSunCol',Sky.sunCol); setU(P,'uMoonCol',Sky.moonCol);
  gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D,reflectionTex); gl.uniform1i(P.u.uSkyReflection,4);
  setU(P,'uShade',add3(scale3(fog,.28),scale3(amb,.27)));
  setU(P,'uLit',add3(scale3(fog,.91),scale3(amb,1.05)));
  setU(P,'uStrike',Storm.light);
  drawFS();
  gl.bindFramebuffer(gl.FRAMEBUFFER,RT.mistComposite);gl.viewport(0,0,RT.w,RT.h);
  P=PR.mistUp;gl.useProgram(P.p);gl.uniform1i(P.u.uDepth,0);setU(P,'uProjZ',clip);
  gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,RT.mistTex);gl.uniform1i(P.u.uMistImage,1);
  gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);drawFS();
  gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,null);
  gl.bindFramebuffer(gl.FRAMEBUFFER,RT.sceneFBO);gl.enable(gl.DEPTH_TEST);gl.disable(gl.BLEND);
  timer?.end();
  return true;
}

function drawRainAndSpray(W, omit) {
  if (W.rain > .001) {
    gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    const P=PR.rain;gl.useProgram(P.p);setU(P,'uVP',Cam.vp);setU(P,'uCamPos',Cam.pos);
    const camp=CampLife.sample(),sheltered=Boat.ship.id==='junk' && (Cabin.active || Cabin.shift);
    setU(P,'uSheltered',camp?2:+!!sheltered);
    if(camp){
      const r=CampLife.roof;
      setU(P,'uCampOrigin',[camp.firePoint[0],camp.firePoint[2]]);setU(P,'uCampAxes',camp.roofAxes);
      setU(P,'uCampHeights',camp.roofHeights);setU(P,'uCampBounds',[r.uMin,r.uMax,r.vMin,r.vMax]);
    } else if(sheltered) setU(P,'uShelterFromWorld',Boat.inv);
    setU(P,'uT',S.simT%256);setU(P,'uRain',W.rain);
    setU(P,'uViewport',[RT.w,RT.h]);setU(P,'uFocal',.5*RT.h/Math.tan(.5*Cam.fov));
    setU(P,'uTravel',[(S.windTravel[0]%4096)*4,(S.windTravel[1]%4096)*4]);
    setU(P,'uWindV',[Boat.tw[0]*.56,Boat.tw[1]*.56]);
    Waves.bind(P);
    const count=13200*Math.pow(W.rain,.82)*RT.profile.rain;
    setU(P,'uCol',scale3(mix3(Sky.ambTop,Sky.fogCol,.55),1.22));
    setU(P,'uRainKey',mix3(Sky.sunDir,Sky.moonDir,Sky.night));
    setU(P,'uRainDirect',add3(Sky.sunCol,Sky.moonCol));
    setU(P,'uStrike',Storm.light);
    setU(P,'uCount',count);
    gl.bindVertexArray(emptyVAO);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,576+Math.ceil(count));
  }
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  const bio = W.bio * smooth(-0.02, -0.12, Sky.sunDir[1]);
  const sprayDirect=scale3(add3(Sky.sunCol,Sky.moonCol),1-bio);
  const diffuse=add3(scale3(Sky.ambTop,1.1*(1-bio)),scale3(BIO,bio*2.5));
  const sprayAmbient=add3(add3(diffuse,scale3(Sky.fogCol,.14+2.2*W.storm)),scale3([.58,.68,.85],Storm.flash));
  const sprayLight=add3(sprayAmbient,scale3(sprayDirect,.5));
  if (Spray.sheetCount) {
    const P = PR.bowSheets; gl.useProgram(P.p); setU(P, 'uVP', Cam.vp); setU(P, 'uCol', sprayLight);
    setU(P,'uWater',mix3(scale3(Sky.ambTop,.40),W.water,.35));
    gl.bindVertexArray(Spray.sheetVAO); gl.bindBuffer(gl.ARRAY_BUFFER, Spray.sheetBuffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, Spray.sheets, 0, Spray.sheetCount * 16);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 20 * 7 * 6, Spray.sheetCount);
  }
  Fish.drawRings(sprayLight);
  Spray.drawOverBow(sprayAmbient,sprayDirect);
  Whales.drawBreaths(omit);
  if (Spray.pointSpan) {
    const P = PR.pts; gl.useProgram(P.p); setU(P, 'uVP', Cam.vp); setU(P, 'uCamPos', Cam.pos); setU(P, 'uPixH', RT.h / (2 * Math.tan(Cam.fov / 2)));
    setU(P,'uWhaleImpact',Whales.impact);
    setU(P, 'uViewport', [RT.w, RT.h]);
    setU(P, 'uCol', add3(diffuse,scale3(sprayDirect,.5))); setU(P, 'uBowCol', sprayLight);
    gl.bindVertexArray(Spray.mesh.vao);
    const first=Spray.pointSpan===SPRAY_N ? 0 : Spray.firstPoint;
    const end=first+Spray.pointSpan;
    // Draw wrapped slots in ascending vertex-ID order, preserving their
    // deterministic shapes and the original transparent blending order.
    if (end>SPRAY_N) drawSprayRange(0,end-SPRAY_N);
    drawSprayRange(first, Math.min(end,SPRAY_N)-first);
    Spray.pointsDirty=false;
  }
  gl.disable(gl.BLEND); gl.depthMask(true);
}

function drawSprayRange(first,count) {
  if (Spray.pointsDirty) {
    gl.bindBuffer(gl.ARRAY_BUFFER, Spray.mesh.bufs[0]);
    gl.bufferSubData(gl.ARRAY_BUFFER, first*16, Spray.p, first*4, count*4);
    gl.bindBuffer(gl.ARRAY_BUFFER, Spray.mesh.bufs[1]);
    gl.bufferSubData(gl.ARRAY_BUFFER, first*4, Spray.sz, first, count);
    gl.bindBuffer(gl.ARRAY_BUFFER, Spray.mesh.bufs[2]);
    gl.bufferSubData(gl.ARRAY_BUFFER, first*12, Spray.v, first*3, count*3);
  }
  gl.drawArrays(gl.POINTS,first,count);
}

// Lightning is rendered into both current views, independently of the slower
// cloud radiance probe. Opaque sea, land and rig depth still occlude the bolt.
let drawnStrike=null;
function drawLightning(vp, eye, width, height, mirrored) {
  if(Storm.light[3]<=.001)return;
  const P=PR.lightning;
  gl.useProgram(P.p); common(P,eye);
  setU(P,'uVP',vp); setU(P,'uViewport',[width,height]);
  if(drawnStrike!==Storm.strike){
    setU(P,'uSegments',Storm.segments);
    drawnStrike=Storm.strike;
  }
  gl.enable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.depthMask(false);
  if(mirrored)gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
  else gl.blendFuncSeparate(gl.ONE,gl.ONE,gl.ZERO,gl.ONE);
  gl.bindVertexArray(emptyVAO);
  gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,Storm.segmentCount);
  gl.disable(gl.BLEND);
}

export {
  drawLightning, drawRainAndSpray, drawSeaMist, drawSpindrift, drawVoyageSky, skyCapture,
  updateShowerAtlas, updateSkyReflection
};
