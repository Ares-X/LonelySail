import { TURF_REACH } from '../../world/shore-turf.js';
import { Activity } from '../../voyage/activity.js';
import { Boat } from '../../vessels/boat-state.js';
import { Globe, tabletSite } from '../../world/geography.js';
import { inView, M4, TAU, add3, clamp, lerp, mulberry32, norm3, scale3, smooth } from '../../core/math.js';
import { State, bindTexture, draw, drawPoints, fullscreen, setU } from '../gpu.js';
import { Waves } from '../../world/waves.js';
import { Tide } from '../../world/tide.js';
import { Strand } from '../../world/strand.js';
import { ShorePropagation } from '../../world/shore-propagation.js';
import { RockSurf } from '../../world/rock-surf.js';
import { Sky } from '../../world/sky.js';
import { MeshBuilder } from '../../vessels/geometry.js';
import { CabinFittings } from '../../vessels/cabin-fitout.js';
import { Weather } from '../../world/weather.js';
import {
  Islands, bindCoastalSurvey, buildScrubMesh, coastalSurvey, collectMainlandBanks, collectShoreTurf, groveStilts, nearbyScenery, noRelief,
  nearTreeMeshes, needleSurveyMesh, polarSceneryView, prepareGroveWood, requestScenery
} from '../../world/coastlines.js';
import { Fish } from '../../wildlife/flying-fish.js';
import { ReefSwimmers } from '../../wildlife/ice-and-reef.js';
import { Schools } from '../../wildlife/schools.js';
import { Birds } from '../../wildlife/seabirds.js';
import { Whales } from '../../wildlife/whales.js';
import { PR } from '../programs.js';
import {
  drawReliefPatches, islHi, islHorizon, islLo, mainlandCoast, vessel, whaleMesh
} from '../scene-resources.js';
import { bubbleRaft, coastMaterials, reflectionTex, shadowTex } from '../static-targets.js';
import { RT } from '../targets.js';
import { MirrorView } from '../mirror-target.js';
import { Cam } from '../../voyage/camera.js';
import { bindShoreWind, common } from '../voyage-uniforms.js';
import { S } from '../../voyage/state.js';
import { boatCommon, drawOverboardSailor, drawVessel, vesselAnimationTime, worksDepth, worksLightVP, worksReady, worksTexel } from './vessels.js';
import { drawHarbourObjects } from '../harbour-pass.js';
import { beamHeading, lighthouseBeacons } from '../lighthouse-beacons.js';
import { MailboatRenderer } from './mailboat.js';
import { cardStand, drawNearTrees, nearTreesReady } from './near-trees.js';
import { FreeSeaEncounters, FogShip, FogWater, CampLife, CampShore, FogVoyage, Cabin, FishingVisual, SailTrial, EncounterVessel, OldWrecks, ShoreSalvage, MailRelay, Anchorage, OffshoreMail, drawAdrift, windowLamps } from '../../voyage/aboard.js';

function buildTrialBuoy(port) {
  const b = new MeshBuilder(), iron = [.105,.091,.072], oak = [.32,.193,.09];
  const paint = port ? [.69,.104,.038] : [.85,.76,.52];
  const barrel = [[-.83,.42],[-.50,.65],[.09,.73],[.57,.66],[.82,.50]];
  // Curved staves have individual faces and a narrow dark seam at each joint.
  function stavePoint(angle, ring) {
    return [ring[1]*Math.cos(angle),ring[0],ring[1]*Math.sin(angle)];
  }
  for (let i=0; i<16; i++) {
    const a=i*TAU/16, end=(i+1)*TAU/16;
    const shade=.80+.19*Math.sin(i*2.39);
    for (let j=1; j<barrel.length; j++) {
      const lo=barrel[j-1], hi=barrel[j], seam=end-.019;
      const color=scale3(j<3 ? oak : paint,shade*(j===1?.54:1));
      b.quad(stavePoint(a,lo),stavePoint(a,hi),stavePoint(seam,hi),stavePoint(seam,lo),color,15);
      b.quad(stavePoint(seam,lo),stavePoint(seam,hi),stavePoint(end,hi),stavePoint(end,lo),iron,0);
    }
  }
  const ring=(y0,y1,r0,r1,col,mat=0)=>b.cyl([0,y0,0],[0,y1,0],r0,r1,16,col,mat,true);
  ring(-.25,-.15,.70,.71,iron);
  ring(.49,.56,.681,.671,iron);
  ring(.80,.84,.517,.497,oak,15);
  ring(.84,3.86,.115,.057,oak,15);
  ring(1.32,1.83,.108,.099,paint);
  if (port) {
    // The red mark carries the bronze passage bell below its lamp.
    const bronze=[.48,.30,.105];
    b.cyl([0,1.70,0],[.39,1.70,0],.045,.045,6,iron,0);
    b.cyl([.34,1.64,0],[.34,1.48,0],.06,.12,9,bronze,2);
    b.cyl([.34,1.48,0],[.34,1.40,0],.12,.19,9,bronze,2);
    b.cyl([.34,1.46,0],[.34,1.36,0],.025,.035,6,iron,0);
  }
  // A caged oil light below the halyard keeps the entrance legible at night.
  ring(1.96,2.04,.20,.235,iron);
  ring(2.04,2.35,.19,.16,[.63,.45,.21],3);
  ring(2.35,2.45,.24,.13,iron);
  for (let i=0;i<6;i++) {
    const a=i*TAU/6, x=Math.cos(a), z=Math.sin(a);
    b.cyl([.20*x,2.03,.20*z],[.175*x,2.35,.175*z],.014,.014,5,iron,0);
  }
  for (const y of [2.70,3.78]) ring(y,y+.054,.085,.085,[.41,.31,.17],2);
  // The free tip and both hems use the vessel pennant's wind deformation.
  const length=2.05, top=3.80, hoist=1.05;
  const vertex=(t,hem)=>[0,top-hoist*(.47*t+hem*(1-t)),-length*t];
  for (let j=0;j<16;j++) {
    const a=j/16, c=(j+1)/16, color=j===2 || j===3 ? (port?[.88,.74,.46]:[.51,.104,.038]) : paint;
    b.tri(vertex(a,0),vertex(c,0),vertex(a,1),color,14,[[a,length,0],[c,length,0],[a,length,1]]);
    if (j<15) b.tri(vertex(c,0),vertex(c,1),vertex(a,1),color,14,[[c,length,0],[c,length,1],[a,length,1]]);
  }
  return b.build();
}
const trialBuoys = {
  prepare() {
    if (!this.meshes) this.meshes=[buildTrialBuoy(true),buildTrialBuoy(false)];
  },
  draw(P, gate, lanternPos) {
    if (!gate) return;
    if (this.gate!==gate || this.time!==S.simT) {
      this.gate=gate; this.time=S.simT;
      const centerX=Boat.x + Globe.dx(gate.x - (Waves.originX+Boat.x)), centerZ=gate.z-Waves.originZ;
      this.models=[1,-1].map(side=>{
        const x=centerX + side*gate.dz*gate.half, z=centerZ - side*gate.dx*gate.half;
        // Sample across the barrel footprint so short wavelets do not flick its mast.
        const l=Waves.height(x-.64,z), r=Waves.height(x+.64,z), f=Waves.height(x,z+.64), a=Waves.height(x,z-.64);
        return M4.trs([x,(l+r+f+a)*.25,z],0,-.68*Math.atan2(f-a,1.28),.68*Math.atan2(r-l,1.28));
      });
    }
    setU(P,'uApparent',Boat.tw);
    for (let i=0;i<2;i++) {
      const m=this.meshes[i];
      setU(P,'uT',vesselAnimationTime(S.t+i*.37));
      setU(P,'uModel',this.models[i]);
      setU(P,'uLanternPos',M4.xform(this.models[i],[0,2.18,0]));
      draw(P,m,State.opaque);
    }
    setU(P,'uT',vesselAnimationTime(S.t)); setU(P,'uApparent',Boat.apparent); setU(P,'uLanternPos',lanternPos);
  }
};

const sceneryBatches=[];
const noSteps=new Float32Array(8*4);
function bindCampGround(P) {
  // The clearing and its litter are visible from sea, even before a visit.
  const clearing=CampShore.camp;
  if(!clearing)return; // The website observer has no campsite.
  setU(P,'uClearing',[Globe.dx(clearing.fire.x-Waves.originX),clearing.fire.z-Waves.originZ]);
  setU(P,'uClearingAxes',clearing.axes);
  // The ground of the other beaches is drawn as fine as the boat's nearest one allows, from the water on.
  const {beach}=CampShore.place, kind=beach ? ['palm','basalt','mangrove','ice'].indexOf(beach.name)+1 : 0;
  setU(P,'uBeach',beach ? [Globe.dx(beach.fire.x-Waves.originX),0,beach.fire.z-Waves.originZ,kind] : [0,0,0,0]);
  if(beach)setU(P,'uBeachAxes',beach.axes);
  const sample=CampLife.sample(), ashore=CampShore.active && CampShore.place, {site}=CampLife;
  setU(P,'uHandLamp',sample?.lantern || ashore && ashore.lantern || [0,0,0,0]);
  setU(P,'uNightSight',ashore ? ashore.nightSight : 0);
  // The stones and the soot of an old fire show without the camp that made them.
  setU(P,'uCampSite',sample ? [Globe.dx(site.fire.x-Waves.originX),0,site.fire.z-Waves.originZ,CampLife.up?1:CampLife.hearth?.5:.1] : [0,0,0,0]);
  setU(P,'uFootsteps',sample ? sample.steps : noSteps);
  if(!sample)return;
  setU(P,'uCampAxes',site.axes);
  const {firePoint:p,weather,light}=sample,roof=CampLife.roof;
  setU(P,'uCampRoof',[roof.uMin,roof.uMax,roof.vMin,roof.vMax]); setU(P,'uCampRoofY',sample.roofHeights);
  setU(P,'uCampRain',[weather.wetOpen,weather.wetCovered,weather.rain,sample.elapsed]);
  setU(P,'uCampFire',[p[0]+light.localX,p[1]+light.localY,p[2]+light.localZ,light.intensity]);
  setU(P,'uCampGlow',[light.red,light.green,light.blue,light.coalHeat]);
}
// terrain selects what the land contributes to this draw:
//   undefined  shaded land, then every object standing on the sea or shore
//   'depth'    land depth only
//   'shade'    shaded land only, with its distance from the eye in alpha
//   'resolve'  land only, copying the pixels shaded by 'shade'
//   'objects'  the objects alone, over land already in the target
function drawPlayerShip(P,mirrored){
  const shelter=Boat.ship.id==='junk';
  if(shelter) {
    const wick=M4.xform(Boat.model,CabinFittings.wick);
    setU(P,'uShelterLight',[...wick,1]);
    if(Cabin.lit){
      const flame=1+.055*Math.sin(S.t*7.1)+.029*Math.sin(S.t*14.6);
      setU(P,'uSecondLamp',[...wick,flame*lerp(.35,.36,Sky.night)]);
    }
  }
  drawVessel(P,vessel,Boat,!mirrored);
  if(shelter){
    setU(P,'uSecondLamp',[0,0,0,0]);
    setU(P,'uShelterLight',[0,0,0,0]);
  }
}

function breakingReach(){return .36+.65*Math.min(Waves.Hs,3.8);}

function bindScenery(program,vp,eye,lightVP,lanternPos,mirrored) {
  boatCommon(program,Weather.cur,lanternPos);
  bindTexture(program,'uCoastSurface',coastMaterials.texture); bindTexture(program,'uWood',coastMaterials.wood); setU(program,'uSurfaceReady',+coastMaterials.ready);
  setU(program,'uBreakerReach',breakingReach());
  setU(program,'uVP',vp); setU(program,'uCamPos',eye);
  // What lies under the sea leaves the mirror. The main view passes a plane that cuts nothing.
  setU(program,'uMirrorPlane',mirrored?[0,1,0,-Tide.level]:[0,0,0,0]);
  bindTexture(program,'uBoatShadow',shadowTex); bindTexture(program,'uSkyReflection',reflectionTex); setU(program,'uLightVP',lightVP);
  // Read only where a coast has a survey, which binds its own tiles.
  bindTexture(program,'uIslandReliefMap',noRelief()); bindTexture(program,'uLastReliefMap',noRelief());
}

export function drawPlayerMirror(vp,eye,lightVP,lanternPos){
  const P=PR.boat;
  bindScenery(P,vp,eye,lightVP,lanternPos,true);
  // The ship rides the swell, so she is cut a little below her own waterline. Cut at
  // the mean sea level, her lower strakes vanished in a trough and she seemed to hover.
  const M=Boat.model, up=[M[4],M[5],M[6]];
  setU(P,'uMirrorPlane',[...up,.12-up[0]*M[12]-up[1]*M[13]-up[2]*M[14]]);
  drawPlayerShip(P,true);
}

function drawSurfaceObjects(vp, eye, lightVP, lanternPos, frameTime, mirrored, omit, terrain) {
  const W = Weather.cur, lights = [];
  let batchCount=0;
  const depthOnly=terrain==='depth' || terrain==='resolve', landOnly=depthOnly || terrain==='shade';
  const drawLand=terrain!=='objects';
  let P = terrain==='depth' ? PR.islDepth : terrain==='resolve' ? PR.islResolve : PR.isl;
  // The land's depth pass writes no colour. Relief patches cull their back faces in the main view; the mirror sees both sides.
  const flat=terrain==='depth' ? State.depthOnly : State.opaque;
  const sloped=mirrored ? flat : terrain==='depth' ? State.depthOnlyCulled : State.opaqueCulled;
  // Read only where a coast has a survey, which binds its own tiles.
  bindTexture(P,'uIslandReliefMap',noRelief()); bindTexture(P,'uLastReliefMap',noRelief());
  const breakerReach=breakingReach();
  if(!depthOnly){
    common(P,eye); bindCampGround(P);
    bindTexture(P,'uCoastSurface',coastMaterials.texture); setU(P,'uSurfaceReady',+coastMaterials.ready);
    setU(P,'uHorizonBias',Sky.horizonBias); setU(P,'uBreakerReach',breakerReach); setU(P,'uWet',W.rain);
    setU(P,'uShallow',W.shallow); ShorePropagation.bind(P);
    bindTexture(P,'uBubbleRaft',bubbleRaft);
    setU(P,'uRockSplash',RockSurf.uniforms()); setU(P,'uRockFace',RockSurf.face);
    // The shore under the vessel, a lighthouse or a pier takes their shadow from the same depth array.
    bindTexture(P,'uBoatShadow',shadowTex); setU(P,'uLightVP',lightVP);
    setU(P,'uWorksLightVP',worksLightVP); setU(P,'uWorksReady',worksReady); setU(P,'uWorksTexel',worksTexel); setU(P,'uWorksDepth',worksDepth);
    setU(P,'uLandRange',terrain==='shade' ? 1 : 0);
  }else if(terrain==='resolve'){
    bindTexture(P,'uShaded',RT.shadedTex);
  }
  Strand.bind(P); setU(P,'uCamPos',eye);
  setU(P,'uVP',vp); setU(P,'uCamXZ',[eye[0],eye[2]]); setU(P,'uReflectionPass',+mirrored); setU(P,'uTide',[Tide.level,Tide.wetMark]);
  const viewScale=.5/Math.tan(Cam.fov/2);
  const mainFocalPixels=RT.h*viewScale, focalPixels=mirrored?MirrorView.h*.84*viewScale:mainFocalPixels;
  for (const I of Islands.active) {
    const lx=I.x-Waves.originX, lz=I.z-Waves.originZ;
    // For a polar shelf, bound the radial mesh rather than the empty corners
    // of a kilometre-wide box. Even the coarsest grid has a ring at 1.18 R.
    // Beyond it polarShelfHeight is below the -2.5 m cut in all land passes.
    const shelf=I.iceCap && !I.glacier;
    const radius=shelf ? 1.18*I.R*(1+I.a.reduce((sum,a)=>sum+Math.abs(a),0)) : I.R*1.65;
    if (!inView(vp,lx,lz,radius+5,I.H*1.9+100,0,shelf)) continue;
    const d=Math.hypot(lx-eye[0],lz-eye[2]);
    setU(P,'uSilt',I.silt ? 1 : 0);
    setU(P,'uSandCay',I.sandCay ? 1 : 0);
    setU(P,'uLimestone',I.kind === 'arch' ? 1 : 0);
    setU(P,'uKeeperCape',I.kind === 'lighthouse' || I.kind === 'setsail' ? 1 : 0);
    setU(P,'uNeedleCoast',I.kind === 'needles' ? 1 : 0);
    setU(P,'uPineCoast',I.kind === 'pines' ? 1 : 0);
    setU(P,'uWorldCoast',I.glacier?3:I.iceCap?(I.landGroup==='south-ice'?2.25:2):I.grove?1:0);
    setU(P,'uBedrock',I.bedrock || [0,0,0]);
    setU(P,'uIsl',[lx,lz,I.R,I.H]); setU(P,'uIslA2',I.a); setU(P,'uIslP',I.p);
    setU(P,'uIslS',I.s); setU(P,'uIslType',I.type); setU(P,'uWarm',I.warm);
    const angularRadius=I.R/Math.max(d-I.R,1);
    const radiusPixels=angularRadius*focalPixels;
    const lod=radiusPixels<36 ? 2 : radiusPixels<210 || mirrored ? 1 : 0;
    const mainPixels=angularRadius*mainFocalPixels;
    const ice=I.iceCap && polarSceneryView(I,mainPixels,frameTime);
    setU(P,'uIceParentMix',ice?ice.parentMix:0);
    // The fixed pine roots and rock feet straddle the generic 210 px cut.
    // Keep their one small island on the same surface in depth, colour and mirror.
    let m=I.kind==='pines' ? islHi : ice ? ice.mesh : I.needleHorizon ? needleSurveyMesh(I,lod,mainPixels) :
      lod===2 ? islHorizon : lod===1 ? islLo : islHi;
    let surveyLevel=0, hasSurvey=false;
    if(I.bedrock){
      const survey=coastalSurvey(I), nearEdge=Math.max(d-I.R*1.35,I.R*.35);
      const mainCellPixels=survey.span/survey.cells*mainFocalPixels/nearEdge;
      // Begin filling the next survey before new vertices become visible.
      surveyLevel=mainCellPixels<.38?2:mainCellPixels<1.?1:0;
      hasSurvey=bindCoastalSurvey(P,I,surveyLevel,frameTime);
      if(hasSurvey){
        // In the mirror the eye is below the waterline and sees both sides
        // of clipped shoreline triangles. The main view sees the upward face.
        if(drawLand)drawReliefPatches(P,sloped,I,lx,lz,vp,eye,focalPixels);
      }else m=islHorizon;
    }else{
      bindCoastalSurvey(P,I,0,frameTime);
    }
    if(I.landGroup && !I.bedrock && !I.grove && !I.iceCap){
      const coastDistance=d-I.R*1.42;
      m=coastDistance>5200 ? islHorizon : coastDistance>1600 || mirrored ? islLo : mainlandCoast;
    }
    if(!hasSurvey && drawLand)draw(P,m,flat);
    if(landOnly)continue;
    const batch=sceneryBatches[batchCount] ||= {meshes:[], model:M4.ident()};
    const props=batch.meshes;
    props.length=0;
    if(I.landGroup && I.bedrock && I.R>1250 && d<I.R*1.65+1800)
      collectMainlandBanks(I,lx,lz,eye,vp,props);
    if(hasSurvey && !mirrored && !I.sandCay && !I.scenery && d<I.R*1.6+TURF_REACH)collectShoreTurf(I,lx,lz,eye,vp,props);
    // Mangrove foliage changes the skyline well beyond the range at which
    // the thin roots resolve. Keep the same crowns in both colour passes.
    if(I.grove && d<2300){
      if(!I.groveWood)prepareGroveWood(I,true);
      props.push(I.groveWood);
      const stilts=d<I.R+900 && groveStilts(I,d<I.R+300);
      if(stilts)props.push(...stilts);
    }
    const sceneryRange=I.grove?Math.min(24000,32*focalPixels+I.R):8000;
    if (I.scenery && d<sceneryRange) {
      const relief=I.kind===tabletSite.kind && d<900 && nearbyScenery.get(tabletSite.id)?.mesh;
      props.push(relief || I.scenery);
    }
    if(I.outwork && d<8000)props.push(...I.outwork);
    if(!I.scenery && I.bedrock && I.R<=1250 && (I.sandCay?d<I.R+970:I.H>10 && d<I.R+3400)){
      if(!nearbyScenery.has(I.s))nearTreeMeshes(I);
      const scrub=nearbyScenery.get(I.s) ||
        requestScenery(I.s,I.x,I.z,I.R+(I.sandCay?1800:4500),buildScrubMesh(I));
      if(scrub.mesh?.count)props.push(scrub.mesh);
    }
    if(props.length){
      batch.island=I;batch.surveyLevel=surveyLevel;
      batch.model[12]=lx;batch.model[14]=lz;batchCount++;
    }
  }
  if(landOnly)return;
  const beacons=lighthouseBeacons(eye,vp);
  lights.push(...beacons,...mirrored ? [] : windowLamps(beacons,eye));
  P=PR.boat; bindScenery(P,vp,eye,lightVP,lanternPos,mirrored);
  if(!mirrored)drawPlayerShip(P,false);
  Anchorage.draw(P);
  drawOverboardSailor(P); drawAdrift(P);
  const convoyLamp=FogWater.draw(P,vp,eye,FogVoyage.companion,!mirrored);
  if (convoyLamp) {
    if (!mirrored && convoyLamp.intensity>.05) lights.push(convoyLamp);
    setU(P,'uLanternPos',lanternPos); setU(P,'uLanternOn',S.lanternOn); setU(P,'uLanternCol',[1,.6,.26]);
  }
  const mailLamp=MailboatRenderer.draw(P,vp,eye,typeof OffshoreMail==='undefined'?null:OffshoreMail.live);
  if (mailLamp) {
    if (!mirrored) lights.push(mailLamp);
    setU(P,'uLanternPos',lanternPos); setU(P,'uLanternOn',S.lanternOn); setU(P,'uLanternCol',[1,.6,.26]);
  }
  trialBuoys.draw(P,SailTrial.currentGate,lanternPos);
  const passing=FreeSeaEncounters.active?.packet;
  const packetLamp=passing ? MailboatRenderer.drawPacket(P,vp,eye,passing) : MailRelay.draw(P,vp,eye);
  if (packetLamp) {
    if (!mirrored && packetLamp.intensity>.05) lights.push(packetLamp);
    setU(P,'uLanternPos',lanternPos); setU(P,'uLanternOn',S.lanternOn); setU(P,'uLanternCol',[1,.6,.26]);
  }
  const fogLamp=FogShip.draw(P,vp,eye);
  if (fogLamp) {
    if (!mirrored && fogLamp.intensity>.01) lights.push(fogLamp);
    setU(P,'uLanternPos',lanternPos); setU(P,'uLanternOn',S.lanternOn); setU(P,'uLanternCol',[1,.6,.26]); setU(P,'uWet',Boat.wet);
  }
  drawKelp(P,vp);
  ShoreSalvage.draw(P); OldWrecks.draw(P,vp);
  FreeSeaEncounters.active?.pod?.draw(P,omit);
  EncounterVessel.draw(P,vp,eye,frameTime,mirrored);
  setU(P,'uModel',M4.ident()); setU(P,'uWet',W.rain*.55);
  if (Birds.soup.count && omit!==Birds) draw(P,Birds.soup.mesh,State.opaque,0,Birds.soup.count);
  setU(P,'uWet',1);
  if (Activity.fishing !== 'off' || Schools.surfacing.length || Schools.leap || Boat.lashed) {
    setU(PR.tackle,'uTide',Tide.level);
    FishingVisual.draw(mirrored,vp,eye,lightVP);
  }
  if(Fish.count && omit!==Fish)Fish.draw(vp,eye,mirrored);
  if(ReefSwimmers.bodies.length)ReefSwimmers.draw(vp,eye,mirrored);
  for (const whale of Whales.list) {
    if (whale===omit) continue;
    setU(P,'uWhaleGlow',whale.glow || 0);
    setU(P,'uModel',whale.model); setU(P,'uBend',whale.bend); setU(P,'uFluke',whale.fluke);
    draw(P,whaleMesh,State.opaque);
  }
  setU(P,'uBend',0); setU(P,'uFluke',0); setU(P,'uWet',W.rain*.65);
  function bindTrees(program){
    bindScenery(program,vp,eye,lightVP,lanternPos,mirrored);
    bindShoreWind(program,Cam.shoreTime??0);
    setU(program,'uWet',W.rain*.65);
    setU(program,'uPineClose',CampLife.sample()?1:0);
    // The lantern in the sailor's hand reaches the trunks as it does their roots and the ground (hand-lamp.wgsl).
    setU(program,'uSecondLamp',CampLife.sample()?.lantern ?? (CampShore.active && CampShore.place.lantern || [0,0,0,0]));
  }
  let trees=false;
  for(let i=0;i<batchCount;i++){
    const batch=sceneryBatches[i], [,,,,,,,,,,,,ix,,iz]=batch.model;
    const grown=Math.hypot(ix-eye[0],iz-eye[2])<batch.island.R+1200 ? nearTreeMeshes(batch.island) : null, near=!mirrored && nearTreesReady(grown,frameTime);
    let bound;
    for(const mesh of batch.meshes){
      const program=mesh.woodland ? PR.woodland : P;
      if(mesh.woodland && !trees){
        bindTrees(program);
        trees=true;
      }
      if(bound!==program){
        bindCoastalSurvey(program,batch.island,batch.surveyLevel,frameTime);
        setU(program,'uModel',batch.model);
        if(mesh.woodland){ setU(program,'uStand',cardStand(near)); setU(program,'uTideMark',Tide.wetMark); }
        bound=program;
      }
      draw(program,mesh,State.opaque);
    }
    if(near){
      bindTrees(PR.nearTree);
      bindCoastalSurvey(PR.nearTree,batch.island,batch.surveyLevel,frameTime);
      setU(PR.nearTree,'uModel',batch.model); setU(PR.nearTree,'uTideMark',Tide.wetMark);
      drawNearTrees(PR.nearTree,State.opaque,grown,batch.meshes,batch.model,eye,(x,z,h,y)=>inView(vp,x,z,1.4*h+1,y+h+1));
    }
    batch.meshes.length=0;
  }
  setU(P,'uReliefSurvey',[0,0,0,0]);
  drawHarbourObjects({vp,eye,lightVP,lanternPos,frameTime,mirrored,omit},lights);
  return lights;
}

function drawNavigationLights(W, lights, lanternPos) {
  const beacon = S.lanternOn;
  if (beacon > .05 || lights.some(light=>light.harbour || light.vessel || light.power>.05)) {
    const P = PR.glow; setU(P, 'uVP', Cam.vp); setU(P, 'uEye',Cam.pos);
    const haze=Math.max(W.fogA,.7*W.rain), focal=.5*RT.h/Math.tan(Cam.fov*.5);
    setU(P,'uHaze',haze); setU(P,'uFocal',focal); setU(P,'uBeam',[0,0,0]);
    const toEye=Cam.pos.map((v,i)=>v-lanternPos[i]), range=Math.hypot(...toEye);
    // Place the wick at the near face of its glass, still behind any intervening rail or sail.
    setU(P,'uP',add3(lanternPos,scale3(toEye,.12/Math.max(range,.12))));
    setU(P,'uSize',Math.min(.09*RT.h,3.+focal*(.41+.28*haze)/Math.max(1.,range)));
    setU(P,'uCol',scale3([1.,.46,.14],beacon*.44*Math.exp(-range*W.fog)));
    drawPoints(P,fullscreen,State.additiveTested,0,1);
    for (const L of lights) {
      if(L.harbour || L.vessel){
        const delta=Cam.pos.map((value,axis)=>value-L.p[axis]),d=Math.hypot(...delta);
        setU(P,'uP',add3(L.p,scale3(delta,.32/Math.max(1,d))));
        setU(P,'uSize',clamp(4+focal*.86/Math.max(1,d),5,32));
        setU(P,'uCol',scale3(L.colour,L.intensity*2.8*Math.exp(-d*W.fog)));
        drawPoints(P,fullscreen,State.additiveTested,0,1);
        continue;
      }
      if (L.mesh && !L.power) continue;
      const gp=[L.p[0],L.lens,L.p[2]];
      const towardEye=norm3([Cam.pos[0]-gp[0],Cam.pos[1]-gp[1],Cam.pos[2]-gp[2]]);
      // Clear of the eaves and the gallery rail, which would cut the glow to pieces.
      setU(P,'uP',add3(gp,scale3(towardEye,2.7)));
      const wickPixels=RT.h*.45/(Math.tan(Cam.fov*.5)*Math.max(20,L.d));
      setU(P,'uSize',Math.max(2,Math.min(10,wickPixels)+(8.+9.*haze)*RT.h/900));
      setU(P,'uCol',scale3([1,.79,.48],1.65*L.power*L.flame*Math.exp(-L.d*W.fog*.8)));
      drawPoints(P,fullscreen,State.additiveTested,0,1);
      // Two opposed beams (beamHeading), dipping to meet the sea about 1.6 km out.
      // Only rain and haze scatter them into view; the glow shader spreads each into 160 widening puffs (BEAM_PUFFS).
      if (haze>.02) {
        setU(P,'uP',gp);
        setU(P,'uCol',scale3([1,.86,.66],.6*L.power*haze*Math.exp(-L.d*W.fog*.5)));
        for (const side of [0,Math.PI]) {
          const turn=beamHeading()+side;
          setU(P,'uBeam',[Math.sin(turn)*900,-11,Math.cos(turn)*900]);
          drawPoints(P,fullscreen,State.additiveTested,0,160);
        }
        setU(P,'uBeam',[0,0,0]);
      }
    }
  }
}

export { drawNavigationLights, drawSurfaceObjects, trialBuoys };

// Torn bull kelp rides the long swell in loose rafts. Share one mesh per
// frond shape, but sample the wave separately at each floating holdfast.
const kelpMeshes=[];
function kelpMesh(index){
  if(kelpMeshes[index])return kelpMeshes[index];
  const b=new MeshBuilder(), random=mulberry32(3197+index);
  for(let blade=0;blade<14;blade++){
    const angle=2.8*(random()-.5),length=.6+random()*1.5,phase=TAU*random();
    const tint=[.45+.21*random(),.205+.12*random(),.043];
    const rows=[],inks=[];
    for(let i=0;i<=12;i++){
      const t=i/12, bend=phase+7*t, width=.017+.074*Math.sin(Math.PI*t);
      const y=.051+.065*Math.sin(bend)+.053*Math.sin(t*19+phase)-t**6*.2;
      const u=t*length,v=.13*Math.sin(bend);
      rows.push([-1,0,1].map(k=>[Math.cos(angle)*(v+k*width)+Math.sin(angle)*u,
        y+(k===0?.033:.026*k*Math.sin(t*23)),Math.cos(angle)*u-Math.sin(angle)*(v+k*width)]));
      inks.push([.69,1,.78].map(l=>scale3(tint,l*(1-.28*t))));
    }
    b.grid(rows,inks,0,true);
  }
  b.cyl([0,.08,-.33],[0,.09,.16],.04,.12,8,[.58,.34,.07],0,true);
  b.cyl([0,.09,.16],[0,.04,.29],.12,.035,8,[.48,.28,.05],0,true);
  kelpMeshes[index]=b.build();
  return kelpMeshes[index];
}
function drawKelp(P,vp){
  const coast=Weather.cur.westerly;
  if(!(coast>.05))return;
  const ax=Weather.absX()-S.simT*.26,az=Weather.absZ()+S.simT*.09;
  const pitchMetres=12, cx=Math.floor(ax/pitchMetres),cz=Math.floor(az/pitchMetres);
  for(let i=cx-3;i<=cx+3;i++)for(let j=cz-3;j<=cz+3;j++){
    const r=mulberry32(Math.imul(i,73856093)^Math.imul(j,19349663));
    if(r()>.64)continue;
    const dx=(i+r())*pitchMetres-ax,dz=(j+r())*pitchMetres-az;
    if(!inView(vp,Boat.x+dx,Boat.z+dz,9,6))continue;
    const n=2+Math.floor(r()*4);
    for(let k=0;k<n;k++){
      const x=Boat.x+dx+k*1.86,z=Boat.z+dz+r()*2.3-k*.6;
      const range=Math.hypot(x-Boat.x,z-Boat.z);
      const size=smooth(.05,.86,coast)*(1-smooth(21,31,range))*smooth(Boat.ship.beam*.6,Boat.ship.length*.65,range);
      if(size<.04)continue;
      const pitch=-Math.atan(Waves.height(x,z+.5)-Waves.height(x,z-.5));
      const roll=Math.atan(Waves.height(x+.5,z)-Waves.height(x-.5,z));
      const pose=M4.mul(M4.trs([x,Waves.height(x,z),z],0,pitch,roll),M4.trs([0,0,0],1.8+.4*Math.sin(k+i),0,0));
      for(let a=0;a<12;a++)pose[a]*=size;
      setU(P,'uModel',pose);
      draw(P,kelpMesh(k%3),State.opaque);
    }
  }
}
