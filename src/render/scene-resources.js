import { spectatorMode } from '../startup/page-mode.js';
import { Boat } from '../vessels/boat-state.js';
import { gl } from './context.js';
import { voyage } from '../voyage/catalog.js';
import { TAU, smooth } from '../core/math.js';
import { makeVAO, setU } from './webgl.js';
import { Waves } from '../world/waves.js';
import { buildOcean } from './ocean-mesh.js';
import { MeshBuilder } from '../vessels/geometry.js';
import { FLEET } from '../vessels/junk-and-catamaran.js';
import {
  Islands, buildAtollGrove, buildIslandMesh, coastalRadius, coastalSurvey, finishScenery, islShapeJ,
  islandMeshRows, outerSkerries, requestScenery
} from '../world/coastlines.js';
import {
  addShoreRocks, buildCapeScenery, buildCoastalPines, buildDagonTablet, buildHarbourWorks,
  buildLighthouse, buildReefRemains, buildStoneArch, buildWhale, harbourWorks
} from '../world/landmarks.js';
import { ReefSwimmers } from '../wildlife/ice-and-reef.js';
import { recoveredVoyage } from '../voyage/routes.js';
import { HarbourScene } from './harbour-scene.js';
import { RT } from './targets.js';
import { inView } from './passes/surface-objects.js';

let emptyVAO, vessel, islHi, islLo, islHorizon, mainlandCoast, reliefMesh, whaleMesh, lightMesh;
let sceneResourcesReady=false;
const oceanMeshes = new Map();
function currentOceanMesh() {
  const profile=RT.profile;
  let mesh=oceanMeshes.get(profile);
  if(!mesh){
    mesh=buildOcean(profile.sectors,profile.farSpacing);
    oceanMeshes.set(profile,mesh);
  }
  return mesh;
}
const oceanMesh={draw(cx,cz,camera){currentOceanMesh().draw(cx,cz,camera);}};
const fleetMeshes = new Map();
function vesselMeshes(ship) {
  if (!fleetMeshes.has(ship)) {
    const parts=ship.build(ship);
    for(const sail of parts.sails) sail.cutSize=sail.clothSize || [sail.plan.chord,sail.plan.high-sail.plan.low];
    fleetMeshes.set(ship,parts);
  }
  return fleetMeshes.get(ship);
}
function selectVesselMesh(ship) {
  vessel=vesselMeshes(ship);
}
// Every vertex lands on the height lattice (or a power-of-two subset).
// Cull mainland patches individually so a near cape never refines its far side.
function buildReliefMesh(cells){
  const pos=[],indices=[];
  for(let z=0;z<=cells;z++)for(let x=0;x<=cells;x++)pos.push(x/cells,z/cells);
  for(let z=0;z<cells;z++)for(let x=0;x<cells;x++){
    const a=z*(cells+1)+x,b=a+1,c=a+cells+1,d=c+1;
    // With this parity every parent diagonal is also a chain of fine
    // edges. The finer mesh can exactly reproduce its parent's two planes.
    if(((x+z)&1)===0)indices.push(a,c,d,a,d,b);else indices.push(a,c,b,b,c,d);
  }
  return {...makeVAO([{loc:0,size:2,data:new Float32Array(pos)}],new Uint32Array(indices)),count:indices.length};
}
const horizonReliefMeshes=new Map();

// Project a native survey cell onto the screen. Between levels the new
// vertices rise continuously from the triangles already on screen.
function coastalDetail(cellPixels){
  return smooth(.48,.95,cellPixels)+smooth(1.15,2.05,cellPixels);
}
function drawReliefPatches(P,I,lx,lz,vp,detail){
  const s=coastalSurvey(I),level=Math.ceil(detail),lod=2-level;
  const cells=s.cells>>lod, count=lod===2?1:cells/32, width=s.span/count;
  let m=reliefMesh;
  if(count===1){
    m=horizonReliefMeshes.get(cells);
    if(!m){m=buildReliefMesh(cells);horizonReliefMeshes.set(cells,m);}
  }
  gl.bindVertexArray(m.vao);
  setU(P,'uReliefMesh',[s.span/cells,s.span*.5,level-detail]);
  if(count===1){
    setU(P,'uReliefPatch',[-width*.5,-width*.5,width]);
    gl.drawElements(gl.TRIANGLES,m.count,gl.UNSIGNED_INT,0);
    return;
  }
  s.patches ||= [];
  if(!s.patches[lod]){
    const patches=s.patches[lod]=[];
    // Rasterize the actual sea outline to conservatively include partial
    // squares on capes and in bays. Squares entirely inland pass the centre test.
    const rim=new Set();
    for(let i=0;i<1024;i++){
      const t=i*TAU/1024,r=coastalRadius(s,i)*I.R;
      const u=Math.floor((Math.cos(t)*r/s.span+.5)*count),v=Math.floor((Math.sin(t)*r/s.span+.5)*count);
      for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++)rim.add((v+dz)*count+u+dx);
    }
    for(let z=0;z<count;z++)for(let x=0;x<count;x++){
      const cx=(x+.5-count/2)*width,cz=(z+.5-count/2)*width;
      if(rim.has(z*count+x) || Math.hypot(cx,cz)<I.R*islShapeJ(I,Math.atan2(cz,cx)))patches.push([cx,cz]);
    }
  }
  for(const [cx,cz] of s.patches[lod]){
    if(!inView(vp,lx+cx,lz+cz,width*.5,I.H*1.9+25))continue;
    setU(P,'uReliefPatch',[cx-width*.5,cz-width*.5,width]);
    gl.drawElements(gl.TRIANGLES,m.count,gl.UNSIGNED_INT,0);
  }
}
const polarShelfMeshLevels=[[640,[28,12,2]],[224,[16,8,2]],[80,[10,5,2]]];
const glacierMeshLevels=[[608,[48,25,2]],[272,[28,18,2]],[96,[15,9,2]]];
function buildScenery() {
  for (const I of outerSkerries) {
    const b = new MeshBuilder();
    addShoreRocks(b,I,[.077,.084,.078],Math.round(I.R*29),180);
    I.scenery=b.build();
  }
  const islHi = buildIslandMesh(220, [56, 70, 8]), islLo = buildIslandMesh(100, [24, 30, 4]);
  const islHorizon = buildIslandMesh(48, [13, 14, 3]);
  const mainlandCoast=buildIslandMesh(112,[30,26,3]);
  for(const I of Islands.worldLand){
    if(I.grove) I.scenery=buildAtollGrove(I);
    // Keep the actual ice front visible while its view-dependent rings stream.
    if(I.iceCap) I.iceHorizon=finishScenery(islandMeshRows(24,[4,2,1],I,null,true));
  }
  const whaleMesh = buildWhale(), lightMesh = buildLighthouse();
  for (const I of Islands.landmarks) {
    if (I.kind === 'arch') I.scenery = buildStoneArch(I);
    if (I.kind === 'dagon-tablet') {
      I.scenery=finishScenery(buildDagonTablet(I,false));
      if(voyage?.mythSite===I) requestScenery(I.id,I.x,I.z,2600,buildDagonTablet(I,true),true);
    }
    if (I.kind === 'devil-reef') {
      const ledges=new MeshBuilder();
      addShoreRocks(ledges,I,[.115,.135,.137],733,62,.44);
      I.scenery=ledges.build();
      if(voyage?.mythSite===I) requestScenery(I.id,I.x,I.z,1100,ReefSwimmers.modelRows(),true);
    }
    if (I.kind === 'pines') I.scenery = buildCoastalPines(I);
    if (I.kind === 'rlyeh' || I.kind === 'dagon') I.scenery = buildReefRemains(I);
    if (I.kind === 'needles') I.needleHorizon=buildIslandMesh(56,[27,5,2],I);
    if (I.kind === 'needles' || I.kind === 'lighthouse') I.scenery=buildCapeScenery(I);
  }
  return {islHi,islLo,islHorizon,mainlandCoast,reliefMesh:buildReliefMesh(32),whaleMesh,lightMesh};
}

function initializeSceneResources() {
  if (sceneResourcesReady) return;
  gl.flush();
  emptyVAO=gl.createVertexArray();
  if (spectatorMode) {
    Boat.ship=FLEET.find(ship=>ship.id==='black-pearl');
  } else if (voyage || recoveredVoyage) {
    Boat.ship=FLEET.find(ship=>ship.id===(recoveredVoyage?.ship || voyage?.ship)) || FLEET[0];
  }
  selectVesselMesh(Boat.ship);
  // The port mesh and the hull collision fenders share the same authored layout.
  for (const id of Object.keys(harbourWorks)) Object.assign(harbourWorks[id],buildHarbourWorks(id));
  ({islHi,islLo,islHorizon,mainlandCoast,reliefMesh,whaleMesh,lightMesh}=buildScenery());
  Waves.init(20261204);
  HarbourScene.initializePorts();
  sceneResourcesReady=true;
}

export {
  coastalDetail, drawReliefPatches, emptyVAO, glacierMeshLevels, initializeSceneResources, islHi,
  islHorizon, islLo, lightMesh, mainlandCoast, oceanMesh, polarShelfMeshLevels, selectVesselMesh,
  vessel, vesselMeshes, whaleMesh
};
