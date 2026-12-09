import { Boat } from '../vessels/boat-state.js';
import { HAS_FLOAT, canvas, colorStorageBinding, gl, storageScale } from './context.js';
import { Globe } from '../world/geography.js';
import { inView, M4 } from '../core/math.js';
import { loadUniformLocations, sceneFragmentSource, setU } from './webgl.js';
import { FS_BOAT, VS_BOAT } from '../shaders/vessels.js';
import { PREC } from '../shaders/sky.js';
import { Waves } from '../world/waves.js';
import { Islands } from '../world/coastlines.js';
import { Sky } from '../world/sky.js';
import { WMap, Weather } from '../world/weather.js';
import { lighthouseLensY } from '../world/landmarks.js';
import { waterplanes } from '../vessels/sailing.js';
import { SeaTurtle } from '../wildlife/sea-turtle.js';
import { lightMesh } from './scene-resources.js';
import { HarbourScene, visibleHarbourPort, worldPropCollectors } from './harbour-scene.js';
import { coastMaterials, reflectionTex, shadowSize, shadowTex } from './static-targets.js';
import { RT } from './targets.js';
import { MirrorView } from './mirror-target.js';
import { Storm } from '../world/trail-and-storm.js';
import { Cam } from '../voyage/camera.js';
import { FogWater } from '../harbour/fog-water.js';
import { CampLife } from '../camping/life.js';
import { S } from '../voyage/state.js';
import { boatCommon, dryWash, vesselLightVP, worksDepth, worksLightVP, worksReady, worksTexel } from './passes/vessels.js';
import { mirrorProjectionScale } from './frame.js';
import { Ledger } from '../storage/ledger.js';
import { Freight } from '../harbour/freight.js';
import { FogVoyage } from '../harbour/fog-voyage.js';
import { harbourRenderer } from './coordinator.js';

// Berths, cargo and lighthouses share the vessel material. Their colour and
// depth go straight into the voyage's opaque pass and its water reflection.
function harbourRendererOptions() {
  return {
    canvas, gl, vertexShader:VS_BOAT, fragmentShader:sceneFragmentSource(FS_BOAT),
    depthFragmentShader:PREC + 'void main(){}',
    meshes:[...HarbourScene.ports.map(port=>port.mesh),lightMesh],
    cargoShadows:cargoShadowUniforms,
    // The prefiltered sky the voyage draws each frame, its storage scale and the clouds.
    skyProbe:()=>[reflectionTex,HAS_FLOAT?1:storageScale[2],Sky],
    initializeProgram(p) {
      const u=loadUniformLocations(p);
      if (!HAS_FLOAT) gl.uniformBlockBinding(p,gl.getUniformBlockIndex(p,'ColorStorage'),colorStorageBinding);
      gl.useProgram(p);
      gl.uniform1i(u.uSkyReflection,4);
      gl.uniform1i(u.uBoatShadow,5);
      gl.uniform1i(u.uCoastSurface,6);
      gl.uniform1i(u.uIslandReliefMap,14);
      gl.uniform1i(u.uLastReliefMap,15);
      return {p,u};
    },
    // The depth stream only takes the fitted light, the clock and each pose.
    initializeDepthProgram(p) {
      return {p,u:loadUniformLocations(p)};
    }
  };
}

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
  gl.uniform1i(P.u.uSurfaceReady,+coastMaterials.ready);
}

function drawHarbourPass(P,objects,pass) {
  const sample=CampLife.sample();
  const campFrame=sample && {sample,site:CampLife.site,roof:CampLife.roof,sky:Sky,storageScale:storageScale[0]};
  const berth=HarbourScene.ports[0], {port,work}=berth;
  const berthX=Globe.dx(port.x-Waves.originX)+work.x, berthZ=port.z-Waves.originZ+work.z;
  const closeToCargo=Math.hypot(berthX-pass.eye[0],berthZ-pass.eye[2])<115;
  const cargoFrame=closeToCargo && {berth,visible:objects.includes(berth),sky:Sky,weather:Weather.cur,
    flash:Storm.flash,storageScale:storageScale[0]};
  const texturedProps=harbourRenderer.drawPass({
    objects,campFrame,cargoFrame,turtleFrame:SeaTurtle.frame(pass),
    camera:Cam,mirrored:pass.mirrored,projectionScale:mirrorProjectionScale,
    framebuffer:pass.framebuffer,width:pass.width,height:pass.height,
    writePassUniforms:program=>bindHarbourPass(program,pass),
    writeObjectUniforms:bindHarbourObject
  });
  if (texturedProps) {
    // Three uploads model material maps on its low texture units. Restore
    // the voyage's atmosphere, reflection and shadow inputs on units 3–5.
    gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,WMap.tex);
    gl.activeTexture(gl.TEXTURE4);gl.bindTexture(gl.TEXTURE_2D,reflectionTex);
    gl.activeTexture(gl.TEXTURE5);gl.bindTexture(gl.TEXTURE_2D_ARRAY,shadowTex);
    gl.activeTexture(gl.TEXTURE0);
  }
  if (objects.length || texturedProps) gl.useProgram(P.p);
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

function drawHarbourObjects(P,pass,lights) {
  const {vp,eye,frameTime,mirrored}=pass;
  pass.framebuffer=mirrored ? MirrorView.fbo : RT.ms || RT.sceneFBO;
  pass.width=mirrored ? MirrorView.w : RT.w;
  pass.height=mirrored ? MirrorView.h : RT.h;
  const objects=collectHarbourObjects(eye,vp,frameTime,lights,mirrored);
  for (const collect of worldPropCollectors) collect(pass,objects,lights);
  drawHarbourPass(P,objects,pass);
}

// The berth cargo the works' shadow layer last cast, or would cast now.
function harbourCargoCasters() { return harbourRenderer.cargoCasters; }

export { collectHarbourObjects, drawHarbourShadow, harbourCargoCasters, drawHarbourObjects, lighthouseBeacons, harbourRendererOptions, unlitSecondLamp, unlitWorldProp };

// The Three materials that shade the cargo on the berth read the same two layers.
function cargoShadowUniforms() {
  return {shadow:shadowTex, vessel:vesselLightVP, works:worksLightVP, ready:worksReady, texel:worksTexel, depth:worksDepth};
}

// The same berth meshes stand in the sun's depth map. Only the vertex stream
// matters here, so the depth program receives the fitted light, the clock and
// the apparent wind that pose the pennants.
function drawHarbourShadow(framebuffer, lightVP, objects) {
  if (!objects.length) return;
  harbourRenderer.drawShadow({
    objects,lightVP,framebuffer,width:shadowSize,height:shadowSize,
    writePassUniforms(P){
      setU(P,'uVP',lightVP); setU(P,'uCamXZ',[Boat.x,Boat.z]); setU(P,'uT',S.t); setU(P,'uApparent',Boat.apparent);
    },
    writeObjectUniforms:(P,object)=>setU(P,'uModel',object.model)
  });
}
