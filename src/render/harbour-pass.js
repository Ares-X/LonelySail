import { Boat } from '../vessels/boat-state.js';
import { storageScale } from './context.js';
import { Globe } from '../world/geography.js';
import { inView, M4, TAU } from '../core/math.js';
import { State, bindTexture, draw, setU } from './gpu.js';
import { PR } from './programs.js';
import { Waves } from '../world/waves.js';
import { Islands } from '../world/coastlines.js';
import { Sky } from '../world/sky.js';
import { SeaTurtle } from '../wildlife/sea-turtle.js';
import { Weather } from '../world/weather.js';
import { lighthouseLensY } from '../world/landmarks.js';
import { waterplanes } from '../vessels/hull-dynamics.js';
import { lightMesh } from './scene-resources.js';
import { HarbourScene, visibleHarbourPort, worldPropCollectors } from './harbour-scene.js';
import { coastMaterials, reflectionTex, shadowTex } from './static-targets.js';
import { Storm } from '../world/trail-and-storm.js';
import { Cam } from '../voyage/camera.js';
import { S } from '../voyage/state.js';
import { boatCommon, dryWash, vesselLightVP, worksDepth, worksLightVP, worksReady, worksTexel } from './passes/vessels.js';
import { noRelief } from './passes/surface-objects.js';
import { mirrorProjectionScale } from './frame.js';
import { harbourRenderer } from './coordinator.js';
import { FogWater, CampLife, Ledger, Freight, FogVoyage } from '../voyage/aboard.js';

const warmHarbourLight=[1,.59,.22], greenHarbourLight=[.19,1,.60], towerLight=[1,.79,.48];
const unlitSecondLamp=[0,0,0,0];
const unlitWorldProp={colour:towerLight,lamp:[0,0,0],intensity:0,secondLamp:unlitSecondLamp};

function lightHarbourPort(object) {
  const floating=object.port.id==='home', fitted=!!Ledger.state?.freight?.lensInstalled;
  const escort=FogVoyage.live;
  // Before the signal lamps are fitted the escort can earn a single guiding oil wick.
  const wick=!floating && !fitted && escort?.stage==='escort' && escort.leg===FogWater.routes[escort.route].length-1;
  const light=object.light;
  light.colour=floating||wick ? warmHarbourLight : greenHarbourLight;
  const signal=fitted&&!floating ? Freight.lampSignal() : 0;
  light.intensity=floating || fitted ? S.lanternOn+signal : (wick ? .72*S.lanternOn : 0);
  const second=object.lamps[1];
  if (second) {
    for (let axis=0;axis<3;axis++) light.secondLamp[axis]=second[axis];
    light.secondLamp[3]=fitted ? light.intensity : 0;
  }
}

function bindHarbourObject(P,object) {
  const {model,light}=object;
  const wet=object.wet ?? Weather.cur.rain*.65;
  if (P.propWet!==wet) { setU(P,'uWet',wet); P.propWet=wet; }
  setU(P,'uModel',model); setU(P,'uLanternCol',light.colour);
  setU(P,'uLanternOn',light.intensity); setU(P,'uLanternPos',light.lamp);
  setU(P,'uSecondLamp',light.secondLamp);
}

function bindHarbourPass(P,pass) {
  // The harbour shader samples the same sky, coastal materials and shadow map
  // as the vessel shader. The scene renderer binds its program before this call.
  const W=Weather.cur;
  boatCommon(P,W,pass.lanternPos);
  setU(P,'uVP',pass.vp); setU(P,'uCamPos',pass.eye);
  setU(P,'uLightVP',pass.lightVP); setU(P,'uReflectionPass',+pass.mirrored);
  setU(P,'uApparent',Boat.apparent); setU(P,'uRigKind',-1);
  setU(P,'uWashStation',1/waterplanes.get(Boat.ship)[0].z);
  setU(P,'uHullWash',Boat.hullWash || dryWash);
  setU(P,'uBreakerReach',.36+.65*Math.min(Waves.Hs,3.8));
  P.propWet=null;
  setU(P,'uSurfaceReady',+coastMaterials.ready);
  bindTexture(P,'uBoatShadow',shadowTex); bindTexture(P,'uSkyReflection',reflectionTex); bindTexture(P,'uCoastSurface',coastMaterials.texture);
  bindTexture(P,'uIslandReliefMap',noRelief); bindTexture(P,'uLastReliefMap',noRelief);
}

// Berths and lighthouses draw with the vessel shader, then the camp's, the cargo's and the turtle's props (src/render/props.js) in the same pass.
function drawHarbourPass(objects,pass) {
  if (objects.length) {
    const P=PR.harbour;
    bindHarbourPass(P,pass);
    for (const object of objects) { bindHarbourObject(P,object); draw(P,object.mesh,State.opaque); }
  }
  const sample=CampLife.sample();
  const berth=HarbourScene.ports[0], {port,work}=berth;
  const berthX=Globe.dx(port.x-Waves.originX)+work.x, berthZ=port.z-Waves.originZ+work.z;
  const closeToCargo=Math.hypot(berthX-pass.eye[0],berthZ-pass.eye[2])<115;
  harbourRenderer.draw({
    campFrame:sample && {sample,site:CampLife.site,roof:CampLife.roof,sky:Sky,storageScale:storageScale[0]},
    cargoFrame:closeToCargo && {berth,visible:objects.includes(berth),sky:Sky,weather:Weather.cur,
      flash:Storm.flash,storageScale:storageScale[0],shadows:cargoShadowUniforms},
    turtleFrame:SeaTurtle.frame(pass),
    camera:Cam,mirrored:pass.mirrored,projectionScale:mirrorProjectionScale,
    // The prefiltered sky the voyage draws each frame and the clouds.
    skyProbe:()=>[reflectionTex,1,Sky]
  });
}

// Reused synchronously by both colour passes and the sun shadow. Each record
// has its own model and stable instance key. The signal lamps also illuminate
// the berth's cargo.
const harbourPassObjects=[];
function collectHarbourObjects(eye,vp,frameTime,lights=[],mirrored=true) {
  const objects=harbourPassObjects;
  objects.length=0;
  for (const port of HarbourScene.ports) {
    if (!visibleHarbourPort(port,eye,vp,frameTime)) continue;
    lightHarbourPort(port);
    objects.push(port);
    for (const collect of HarbourScene.propCollectors) collect(port,objects);
    if (!mirrored) for (const [i,p] of port.lamps.entries()) {
      const intensity=i===0 ? port.light.intensity : port.light.secondLamp[3];
      if (intensity>.05) lights.push({harbour:true,p,colour:port.light.colour,intensity});
    }
  }
  for (const beacon of lights) {
    if (beacon.harbour || beacon.vessel) continue;
    const [x,y,z]=beacon.p;
    beacon.flame=1+.048*Math.sin(S.t*6.3+beacon.ph)+.019*Math.sin(S.t*10.7+beacon.ph);
    objects.push({key:beacon.key,name:'灯塔',mesh:lightMesh,model:M4.trs(beacon.p,0,0,0),
      light:{colour:towerLight,lamp:[x,y+lighthouseLensY,z],intensity:1.05*S.lanternOn*beacon.flame,secondLamp:unlitSecondLamp}});
  }
  return objects;
}

// Every beacon in the requested view. The glow, the tower mesh and its shadow
// all start from this one list.
function lighthouseBeacons(eye,vp) {
  const lights=[];
  for (const I of Islands.active) {
    if (!I.light) continue;
    const lx=I.x-Waves.originX, lz=I.z-Waves.originZ;
    if (vp && !inView(vp,lx,lz,I.R*1.65+5,I.H*1.9+100)) continue;
    // The island's own light record is the stable instance key of its tower.
    lights.push({key:I.light,p:[lx+I.light.lx,I.light.h,lz+I.light.lz],ph:I.light.ph,d:Math.hypot(lx-eye[0],lz-eye[2])});
  }
  return lights;
}

// The heading of a lighthouse's two opposed beams, which turn once every 12 s of simulation time.
// The visible beam (drawNavigationLights) and the water it lights (the ocean pass) both read it.
const beamHeading = () => S.simT*TAU/12;

// The nearest lit lighthouse within reach of its beam, for the sea: lens position and strength, or null.
function nearestBeacon(eye) {
  let best=null;
  for (const beacon of lighthouseBeacons(eye)) if (beacon.d<2600 && (!best || beacon.d<best.d)) best=beacon;
  return best && [best.p[0],best.p[1]+lighthouseLensY,best.p[2],S.lanternOn];
}

function drawHarbourObjects(pass,lights) {
  const {vp,eye,frameTime,mirrored}=pass;
  const objects=collectHarbourObjects(eye,vp,frameTime,lights,mirrored);
  for (const collect of worldPropCollectors) collect(pass,objects,lights);
  drawHarbourPass(objects,pass);
}

// The berth cargo the works' shadow layer last cast, or would cast now.
function harbourCargoCasters() { return harbourRenderer.cargoCasters; }

export { beamHeading, collectHarbourObjects, drawHarbourShadow, harbourCargoCasters, drawHarbourObjects, lighthouseBeacons, nearestBeacon, unlitSecondLamp, unlitWorldProp };

// The cargo's materials read the same two layers.
function cargoShadowUniforms() {
  return {shadow:shadowTex, vessel:vesselLightVP, works:worksLightVP, ready:worksReady, texel:worksTexel, depth:worksDepth};
}

// The same berth meshes stand in the sun's depth map, and the cargo on them with a depth stage of its own. Only the vertex stream
// matters here, so the program receives the fitted light, the clock and the apparent wind that pose the pennants.
function drawHarbourShadow(lightVP, objects) {
  if (!objects.length) return;
  const P=PR.worksShadow;
  setU(P,'uVP',lightVP); setU(P,'uCamXZ',[Boat.x,Boat.z]); setU(P,'uT',S.t); setU(P,'uApparent',Boat.apparent);
  for (const object of objects) { setU(P,'uModel',object.model); draw(P,object.mesh,State.caster); }
  harbourRenderer.drawShadow(lightVP);
}
