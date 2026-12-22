import { DeckWash } from '../../vessels/deck-wash.js';
import { Boat } from '../../vessels/boat-state.js';
import { Globe, pineIsland, sleeperBank, tabletSite } from '../../world/geography.js';
import { add3, dot3, lerp, mix3, scale3, smooth } from '../../core/math.js';
import { State, beginPass, bindTexture, draw, drawFS as drawFullscreen, drawPointInstances, drawPoints, endPass, generateMips, setU, stripQuad } from '../gpu.js';
import { SHOWER_STRIPS } from '../../shaders/sky.js';
import { coastalSurvey } from '../../world/coastlines.js';
import { drawSpray } from './hull-spray.js';
import { Waves } from '../../world/waves.js';
import { Sky } from '../../world/sky.js';
import { NightMeteors } from '../../world/night-meteors.js';
import { Weather } from '../../world/weather.js';
import { SPRAY_N, Spray } from '../../vessels/sailing.js';
import { railOverflowMesh, sprayPointMesh } from '../../vessels/vessel-mesh.js';
import { Fish } from '../../wildlife/flying-fish.js';
import { Whales } from '../../wildlife/whales.js';
import { PR } from '../programs.js';
import {
  cloudNoise, pineShadowFBO, pineShadowTex, reflectionFBO, reflectionTex,
  shadowTex, showerCapture, showerFBO, showerLight
} from '../static-targets.js';
import { RT } from '../targets.js';
import { Storm } from '../../world/storm.js';
import { Cam } from '../../voyage/camera.js';
import { BIO, common } from '../voyage-uniforms.js';
import { S } from '../../voyage/state.js';
import { CampLife, Cabin, drawFrontSpray } from '../../voyage/aboard.js';
import { beamHeading, nearestBeacon } from '../lighthouse-beacons.js';

let pineShadowSun=[0,0,0];
// Render the sky radiance field independently of display resolution or camera rotation.
const skyCapture = { time: -Infinity, x: 0, z: 0, sun: new Float64Array(3), cloud: 0 };
const showerFade=.32;
const capturedCells=new Float32Array(Weather.showers.length);

function updateShowerAtlas(){
  const cache=showerCapture;
  if(Weather.nearestShower>=32000 || Weather.skyMix[2]>.998 || Sky.squall>.999){
    if(cache.ready) skyCapture.time=-Infinity;
    cache.ready=false; return;
  }
  const x=Cam.pos[0]+Waves.originX,z=Cam.pos[2]+Waves.originZ;
  const age=S.t-cache.time;
  const relocated=Math.hypot(Globe.dx(x-cache.x),z-cache.z,Cam.pos[1]-cache.y)>48;
  // Radius seeds the cell's noise. A slot swap, a new weather window
  // or a whole fade elapsed between captures invalidates ALL bearings.
  const changed=Weather.showers.some((v,i)=>i%4===2 ? v!==capturedCells[i] :
    i%4<2 && Math.abs(v-capturedCells[i])>100);
  const refresh=!cache.ready || changed || S.t<cache.presentedAt || age>=showerFade || relocated || dot3(Sky.sunDir,cache.sun)<.9995;
  cache.presentedAt=S.t;
  // Natural motion is a few metres between strips. A new voyage, a jump in
  // the clock, or a changed eye position rebuilds all bearings immediately.
  const budget=RT.profile.shower;
  if(refresh || age>=budget.interval){
    const width=showerLight.width/SHOWER_STRIPS;
    const strip=cache.strip, layer=refresh?0:1-cache.layer[strip];
    // A strip redraws alone into its layer; a refresh redraws the whole layer.
    const P=PR.shower; common(P); setU(P,'uMarchSteps',budget.steps);
    beginPass(showerFBO[layer],{label:'shower atlas',scissor:refresh?undefined:[strip*width,0,width,showerLight.height]}); drawFullscreen(P); endPass();
    if(refresh){
      skyCapture.time=-Infinity;
      capturedCells.set(Weather.showers);
      cache.layer.fill(0);
      cache.changed.fill(-Infinity);
    } else {
      cache.layer[strip]=layer;
      cache.changed[strip]=S.t;
    }
    Object.assign(cache,{time:S.t,x,z,y:Cam.pos[1],sun:Sky.sunDir.slice(),strip:refresh?0:(strip+1)%SHOWER_STRIPS,ready:true});
  }
  // The fade finishes before the strip's shortest possible refresh cycle
  // (at least .045 s × 16). Presentation reads the two captures directly.
  for(let strip=0;strip<SHOWER_STRIPS;strip++){
    const progress=smooth(0,showerFade,S.t-cache.changed[strip]);
    cache.blend[strip]=cache.layer[strip]?progress:1-progress;
  }
}
function updateSkyReflection(timer) {
  const x = Cam.pos[0] + Waves.originX, z = Cam.pos[2] + Waves.originZ;
  const age = S.t - skyCapture.time;
  if (age >= 0 && age < 1/12 && dot3(Sky.sunDir, skyCapture.sun) > .999998 && Math.abs(Weather.cur.cloud - skyCapture.cloud) < .015 &&
      Math.hypot(x - skyCapture.x, z - skyCapture.z) < 12) return;
  timer?.begin('skyReflection');
  common(PR.reflection);
  beginPass(reflectionFBO,{label:'sky probe'}); drawFullscreen(PR.reflection); endPass();
  generateMips(reflectionTex,'sky probe mips');
  skyCapture.sun.set(Sky.sunDir);
  Object.assign(skyCapture, {time:S.t, x, z, cloud:Weather.cur.cloud});
  timer?.end();
}

// On the high and medium tiers the view sky is drawn in two layers. Its clouds, air and light change slowly across the screen and are drawn at half
// resolution, before the scene pass, with the weight of what they cover in alpha; the moon's and sun's disks, the stars and
// the meteors are drawn at full resolution in the scene pass (sky.frag uSkyLayer).
function setViewSky(layer) {
  const sky = PR.sky;
  common(sky);
  setU(sky, 'uMeteorHead', NightMeteors.head);
  setU(sky, 'uMeteorTail', NightMeteors.tail);
  setU(sky, 'uInvVP', Cam.invVProt);
  setU(sky, 'uCamPos', [0,0,0]);
  setU(sky, 'uSkyLayer', layer);
  return sky;
}
// Call outside a pass, before the scene pass.
function drawSkyBase(timer) {
  if (!RT.skyHalf) return;
  timer?.begin('sky');
  beginPass(RT.skyHalfFBO, {label:'half sky'}); drawFullscreen(setViewSky(1)); endPass();
  timer?.end();
}
// The sky sits on the far plane: opaque depth leaves it only where nothing else was drawn.
function drawVoyageSky() {
  if (!RT.skyHalf) {
    drawFullscreen(setViewSky(0), State.behind);
    return;
  }
  bindTexture(PR.skyUpsample, 'uSky', RT.skyHalf);
  drawFullscreen(PR.skyUpsample, State.behind);
  drawFullscreen(setViewSky(2), State.skySharp);
}

function drawSpindrift(W, timer, shore) {
  const dryWind=smooth(7.8,14.3,W.wind);
  const stormWind=smooth(6.8,11.25,W.wind)*Math.max(smooth(.16,.61,W.rain),smooth(.36,.75,W.storm),smooth(.33,.65,W.fogA));
  const saltation=Math.max(.035*smooth(6.3,8.8,W.wind)+.965*dryWind*dryWind,stormWind);
  const strength=saltation*smooth(.46,1.80,Waves.windSeaHeight);
  if (strength < .008) return;
  timer?.begin('spindrift');
  const P = PR.spindrift;
  // Use the resident island survey. This pass never requests new coast tiles.
  const island=shore && shore.island;
  const bed=island && coastalSurvey(island);
  const tile=bed && bed.active;
  bindTexture(P,'uPortBed',tile ? tile.texture : reflectionTex);
  setU(P,'uPortSurvey',tile ? [Globe.dx(island.x-Waves.originX),island.z-Waves.originZ,tile.uv,-bed.floor/bed.range] : [0,0,0,0]);
  Waves.bind(P);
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
  bindTexture(P,'uCloudNoise',cloudNoise);
  const small=RT.w<700, aerosolLimit=small?30:48;
  const aerosolCount=Math.min(aerosolLimit,RT.profile.aerosol);
  const drops=Math.min(small?72:132,RT.profile.drops);
  setU(P,'uAerosolCount',aerosolCount); setU(P,'uDropStart',aerosolLimit);
  drawPointInstances(P,State.blended,aerosolCount+drops,21*21*2);
  timer?.end();
}

// The mist's weather inputs, or null when this frame draws none. frame.js ends the scene pass before the mist when it
// is not null, because the mist reads the resolved scene depth.
function seaMistWeather(W,forest=0) {
  const fogBank=smooth(.12,.76,W.fogA), rainAir=smooth(.12,.94,W.rain);
  const moisture=Math.max(fogBank,rainAir);
  const humid=smooth(.02,.46,moisture);
  const reefSpray=Sky.mythBank*(1-Sky.mythReef)*smooth(.45,1.35,Waves.Hs);
  const spray=smooth(lerp(10.5,5.3,humid),lerp(20,16,humid),W.wind)*smooth(.6,2.8,Waves.Hs);
  const marine=spray*.6+moisture+reefSpray>=.045;
  const camp=CampLife.sample();
  let dawn=0, pools=0, glow=0;
  if(camp || forest){
    const still=1-smooth(5,12,W.wind);
    dawn=smooth(.006,.066,Sky.sunDir[1])*(1-smooth(.18,.48,Sky.sunDir[1]))*
      (1-smooth(8,12,Weather.hour))*(1-rainAir)*still;
    if(camp){
      pools=camp.weather.wetOpen*(1-smooth(.02,.38,W.rain))*still;
      glow=Sky.night*camp.light.intensity*(.25+.75*Math.max(rainAir,fogBank,pools));
    }else{
      dawn*=forest*.58;
      pools=forest*fogBank*(1-rainAir)*still*.36;
    }
  }
  if(!marine && Math.max(dawn,pools,glow)<.002)return null;
  return {fogBank,rainAir,reefSpray,spray,marine,camp,dawn,pools,glow};
}

// Call after the scene pass has ended and resolved. Draws the pine island's sunlight (when the sun moved), the
// low-resolution mist, and its depth-aware composite onto the scene colour.
// The light a lamp's surroundings scatter per metre while the lamps burn: fog droplets, from where they are thick
// enough for a glow to show.
const lampFog = W => S.lanternOn*W.mist*smooth(.001,.002,W.mist);

// lanternVP: the lantern's view of the vessel (drawLanternShadow), when lampFog is above zero.
function drawSeaMist(W, {fogBank,rainAir,reefSpray,spray,marine,camp,dawn,pools,glow}, lanternPos, lanternVP, worksLightVP, worksReady, timer) {
  timer?.begin('seaMist');
  const droplets=lampFog(W), lantern=[...lanternPos,droplets];
  // A turn only moves the eye. Update the island's projected skyline when
  // the sun has moved by about one metre at the far edge of its shadow.
  if(Sky.pineDawn>.001 && dot3(Sky.sunDir,pineShadowSun)<.999994){
    const bake=PR.pineShadow; setU(bake,'uLight',Sky.sunDir);
    bindTexture(bake,'uPineHeights',pineIsland.mistHeights);
    beginPass(pineShadowFBO,{label:'pine sunlight'}); drawFullscreen(bake); endPass();
    pineShadowSun=Sky.sunDir.slice();
  }
  let P=PR.mist;
  setU(P,'uFogBank',[Globe.dx(sleeperBank.x-Waves.originX),sleeperBank.z-Waves.originZ,Sky.bankCloud,Sky.fogReach]);
  setU(P,'uTabletSpray',[Globe.dx(tabletSite.x-Waves.originX),tabletSite.z-Waves.originZ,reefSpray]);
  bindTexture(P,'uDepth',RT.sceneDepth); bindTexture(P,'uNoise',cloudNoise);
  const pineX=Globe.dx(pineIsland.x-Waves.originX), pineZ=pineIsland.z-Waves.originZ;
  setU(P,'uPineMist',[pineX,pineZ,Sky.pineDawn]);
  bindTexture(P,'uPineShadow',pineShadowTex);
  bindTexture(P,'uPineHeights',pineIsland.mistHeights);
  bindTexture(P,'uBoatShadow',shadowTex);
  setU(P,'uWorksLightVP',worksLightVP);
  setU(P,'uForest',[dawn*worksReady,pools,marine?1:0,camp?1:0]);
  const fire=camp?.firePoint, flame=camp?.light;
  setU(P,'uHearth',glow>0 ? [fire[0]+flame.localX,fire[1]+flame.localY,fire[2]+flame.localZ,glow] : [0,0,0,0]);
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
  bindTexture(P,'uSkyReflection',reflectionTex);
  setU(P,'uShade',add3(scale3(fog,.28),scale3(amb,.27)));
  setU(P,'uLit',add3(scale3(fog,.91),scale3(amb,1.05)));
  setU(P,'uStrike',Storm.light);
  setU(P,'uLantern',lantern);
  const beacon=nearestBeacon(Cam.pos);
  setU(P,'uBeacon',beacon ? [beacon[0],beacon[1],beacon[2],droplets] : [0,0,0,0]);
  beginPass(RT.mistFBO,{label:'sea mist'}); drawFullscreen(P); endPass();
  P=PR.mistUp; bindTexture(P,'uDepth',RT.sceneDepth); setU(P,'uProjZ',clip); bindTexture(P,'uMistImage',RT.mistTex);
  beginPass(RT.mistComposite,{label:'sea mist composite'}); drawFullscreen(P,State.blended);
  if(droplets>0){
    P=PR.lanternFog; bindTexture(P,'uDepth',RT.sceneDepth); bindTexture(P,'uBoatShadow',shadowTex); bindTexture(P,'uNoise',cloudNoise);
    setU(P,'uProjZ',clip); setU(P,'uInvRotationVP',Cam.invVProt); setU(P,'uEye',Cam.pos); setU(P,'uForward',Cam.dir);
    setU(P,'uLantern',lantern); setU(P,'uLanternVP',lanternVP);
    setU(P,'uDrift',[(Waves.originX%147456-S.windTravel[0])*.25,S.t*.03,(Waves.originZ%147456-S.windTravel[1])*.25]);
    drawFullscreen(P,State.additive);
  }
  endPass();
  timer?.end();
}

function drawRainAndSpray(W, omit, lanternPos, shore) {
  if (W.rain > .001 || W.snow > .001) {
    const P=PR.rain;setU(P,'uVP',Cam.vp);setU(P,'uCamPos',Cam.pos);
    const camp=CampLife.sample(),sheltered=Boat.ship.id==='junk' && (Cabin.active || Cabin.shift);
    setU(P,'uSheltered',camp?2:+!!sheltered);
    if(camp){
      const r=CampLife.roof;
      setU(P,'uCampOrigin',[camp.firePoint[0],camp.firePoint[2]]);setU(P,'uCampAxes',camp.roofAxes);
      setU(P,'uCampHeights',camp.roofHeights);setU(P,'uCampBounds',[r.uMin,r.uMax,r.vMin,r.vMax]);
    } else if(sheltered) setU(P,'uShelterFromWorld',Boat.inv);
    setU(P,'uT',(Cam.shoreTime??S.simT)%256);
    setU(P,'uViewport',[RT.w,RT.h]);setU(P,'uFocal',.5*RT.h/Math.tan(.5*Cam.fov));
    setU(P,'uTravel',[(S.windTravel[0]%4096)*4,(S.windTravel[1]%4096)*4]);
    setU(P,'uWindV',[Boat.tw[0]*.56,Boat.tw[1]*.56]);
    Waves.bind(P);
    setU(P,'uCol',scale3(mix3(Sky.ambTop,Sky.fogCol,.55),1.22));
    setU(P,'uRainKey',mix3(Sky.sunDir,Sky.moonDir,Sky.night));
    setU(P,'uRainDirect',add3(Sky.sunCol,Sky.moonCol));
    setU(P,'uStrike',Storm.light);
    // Drops near the boat catch its lantern, drops inside a lighthouse beam catch the beam.
    setU(P,'uLantern',[...lanternPos,S.lanternOn]);
    const beacon=nearestBeacon(Cam.pos), turn=beamHeading();
    setU(P,'uBeacon',beacon ?? [0,0,0,0]); setU(P,'uBeaconTurn',[Math.sin(turn),Math.cos(turn)]);
    if (!shore && W.rain > .001) {
      const count=13200*Math.pow(W.rain,.82)*RT.profile.rain;
      setU(P,'uSnow',0); setU(P,'uRain',W.rain); setU(P,'uCount',count);
      draw(P,stripQuad,State.blended,0,4,576+Math.ceil(count));
    }
    if (W.snow > .001) {
      const count=7200*Math.pow(W.snow,.82)*RT.profile.rain;
      setU(P,'uSnow',1); setU(P,'uRain',W.snow); setU(P,'uCount',count);
      draw(P,stripQuad,State.blended,0,4,Math.ceil(count));
    }
  }
  const bio = W.bio * smooth(-0.02, -0.12, Sky.sunDir[1]);
  const sprayDirect=scale3(add3(Sky.sunCol,Sky.moonCol),1-bio);
  const diffuse=add3(scale3(Sky.ambTop,1.1*(1-bio)),scale3(BIO,bio*2.5));
  const sprayAmbient=add3(add3(diffuse,scale3(Sky.fogCol,.14+2.2*W.storm)),scale3([.58,.68,.85],Storm.flash));
  // Airborne white water scatters the whole sky and the bright haze round it, not the sun alone.
  const airborne=add3(sprayAmbient,scale3(sprayDirect,.5));
  // The bow spray is a few metres from the lantern and takes its warm light.
  const sprayLight=add3(airborne,scale3([1,.6,.26],.045*S.lanternOn));
  if (!shore) drawSpray(sprayLight,sprayDirect,Sky.moonCol[0]>Sky.sunCol[0]?Sky.moonDir:Sky.sunDir,W.water);
  const sheets=DeckWash.sheets(Boat);
  if (sheets) {
    const P = PR.railOverflow; setU(P, 'uVP', Cam.vp); setU(P, 'uCol', sprayLight);
    const m=Boat.model;
    setU(P,'uDeckUp',[m[4],m[5],m[6],S.t]);
    setU(P,'uWater',mix3(scale3(Sky.ambTop,.40),W.water,.35));
    draw(P,railOverflowMesh,State.blended,0,20 * 7 * 6,sheets,{data:DeckWash.overflow,length:sheets * 16});
  }
  Fish.drawRings(sprayLight);
  drawFrontSpray(W,sprayAmbient);
  Whales.drawBreaths(omit);
  if (Spray.pointSpan) {
    const P = PR.pts; setU(P, 'uVP', Cam.vp); setU(P, 'uCamPos', Cam.pos); setU(P, 'uPixH', RT.h / (2 * Math.tan(Cam.fov / 2)));
    setU(P,'uWhaleImpact',Whales.impact);
    setU(P, 'uViewport', [RT.w, RT.h]);
    setU(P, 'uCol', airborne);
    const first=Spray.pointSpan===SPRAY_N ? 0 : Spray.firstPoint;
    const end=first+Spray.pointSpan;
    // Draw wrapped slots in ascending vertex-ID order, preserving their
    // deterministic shapes and the original transparent blending order.
    if (end>SPRAY_N) drawSprayRange(P,0,end-SPRAY_N);
    drawSprayRange(P,first, Math.min(end,SPRAY_N)-first);
  }
}

// The drops move every frame, so each range goes out with its draw, interleaved as the mesh reads it. A drop's index
// is its instance index (it seeds the drop's shape), so the data is laid out from drop 0.
const sprayStream=new Float32Array(SPRAY_N*8);
function drawSprayRange(P,first,count) {
  const end=first+count;
  for (let i=first;i<end;i++) {
    sprayStream.set(Spray.p.subarray(i*4,i*4+4),i*8); sprayStream[i*8+4]=Spray.sz[i]; sprayStream.set(Spray.v.subarray(i*3,i*3+3),i*8+5);
  }
  drawPoints(P,sprayPointMesh,State.blended,first,count,{data:sprayStream,length:end*8});
}

// Lightning is rendered into both current views, independently of the slower
// cloud radiance probe. Opaque sea, land and rig depth still occlude the bolt.
let drawnStrike=null;
function drawLightning(vp, eye, width, height, mirrored) {
  if(Storm.light[3]<=.001)return;
  const P=PR.lightning;
  common(P,eye);
  setU(P,'uVP',vp); setU(P,'uViewport',[width,height]);
  if(drawnStrike!==Storm.strike){
    setU(P,'uSegments',Storm.segments);
    drawnStrike=Storm.strike;
  }
  draw(P,stripQuad,mirrored?State.blended:State.lightning,0,4,Storm.segmentCount);
}

export {
  drawLightning, drawRainAndSpray, drawSeaMist, drawSkyBase, drawSpindrift, drawVoyageSky, lampFog, seaMistWeather, skyCapture,
  updateShowerAtlas, updateSkyReflection
};
