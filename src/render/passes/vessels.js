import { Activity } from '../../voyage/activity.js';
import { Boat, stayAngle, yardAngle } from '../../vessels/boat-state.js';
import { CrewMotion } from '../../vessels/crew-motion.js';
import { helmsmanAt } from '../../vessels/standing-crew.js';
import { restingHands } from '../../vessels/wheel-hands.js';
import { swimmerParts } from '../../vessels/swimmer.js';
import { M4, TAU, add3, cross3, dot3, mix3, norm3, scale3, smooth } from '../../core/math.js';
import { State, beginPass, bindTexture, draw, endPass, setU } from '../gpu.js';
import { rigSpanMesh } from '../../vessels/vessel-mesh.js';
import { vesselMaterial } from '../../vessels/materials.js';
import { bindShoreWind } from '../voyage-uniforms.js';
import { Islands, groveStilts, nearTreeMeshes, nearbyScenery } from '../../world/coastlines.js';
import { cardStand, drawNearTrees, nearTreesReady } from './near-trees.js';
import { Globe } from '../../world/geography.js';
import { Waves } from '../../world/waves.js';
import { Sky } from '../../world/sky.js';
import { MeshBuilder } from '../../vessels/geometry.js';
import { CabinFittings } from '../../vessels/cabin-fitout.js';
import { shipFit, sailDyes, prepareRunningRig, gaffHeadShift, sailArea } from '../../vessels/shipyard.js';
import { Spray } from '../../vessels/sailing.js';
import { DeckWash } from '../../vessels/deck-wash.js';
import { RigStrain } from '../../vessels/rig-strain.js';
import { waterplanes } from '../../vessels/hull-dynamics.js';
import { PR } from '../programs.js';
import { vessel } from '../scene-resources.js';
import { lanternShadowFBO, reflectionTex, shadowFBO, shadowSize, shadowTex, worksFBO } from '../static-targets.js';
import { RT } from '../targets.js';
import { Storm } from '../../world/storm.js';
import { Cam } from '../../voyage/camera.js';
import { HelmWatch } from '../helm-watch.js';
import { S } from '../../voyage/state.js';
import { drawHarbourShadow, harbourCargoCasters } from '../harbour-pass.js';
import { FishingVisual, VoyageSurvival, drawDeckCargo, drawKeepsakes } from '../../voyage/aboard.js';

// The pennant's two rates are 8.1 and 18.63 rad/s. The lamp and water
// glints use tenths of a radian/s. Their shared phase repeats at 100 turns.
function vesselAnimationTime(seconds){
  return seconds%(100*TAU);
}

function boatCommon(P, W, lanternPos) {
  // The hull and island receive the same diffuse sky. Keep the warmer local
  // bounce for reflections, lamps and translucent details.
  setU(P,'uDiffuseTop',Sky.ambTop);
  setU(P,'uHorizonBias',Sky.horizonBias); setU(P,'uStrike',Storm.light);
  setU(P,'uSecondLamp',[0,0,0,0]);
  setU(P, 'uWaterCol',W.water); setU(P, 'uCloudBase', Sky.cloudBase); setU(P,'uPineDawn',Sky.pineDawn);
  setU(P, 'uSunDir', Sky.sunDir); setU(P, 'uMoonDir', Sky.moonDir);
  setU(P, 'uCamPos', Cam.pos); setU(P, 'uCamXZ', [Cam.pos[0], Cam.pos[2]]); setU(P, 'uSunCol', Sky.sunCol); setU(P, 'uMoonCol', Sky.moonCol); setU(P, 'uAmbTop', Sky.solidSky); setU(P, 'uAmbBot', Sky.ambBot);
  setU(P, 'uFogCol', Sky.fogCol); setU(P, 'uFogDen', W.fog); setU(P, 'uLanternPos', lanternPos); setU(P, 'uLanternCol', scale3([1.0, 0.6, 0.26], S.lampPower));
  setU(P, 'uLanternOn', S.lanternOn); setU(P, 'uWet', Boat.wet); setU(P, 'uVP', Cam.vp); setU(P, 'uT', vesselAnimationTime(S.t));
  setU(P, 'uBillow', 0); setU(P, 'uLuff', 0);
  setU(P,'uWorksLightVP',worksLightVP); setU(P,'uWorksReady',worksReady); setU(P,'uWorksTexel',worksTexel); setU(P,'uWorksDepth',worksDepth);
}
const dryWash=new Float32Array(5*4).fill(-8), plainCanvas=[0,0];
// The pole is planted outboard, beside the helmsman's free hand. Rotate
// around the grip as the crew leans in and lifts for the next stroke.
let settingPole;
function drawPole(P,state,crew,phase,render) {
  if(!settingPole) {
    const b=new MeshBuilder();
    b.cyl([0,0,-.13],[0,0,.99],.034,.025,9,[.44,.245,.092],0,true);
    b.cyl([0,0,.96],[0,0,1],.028,.024,9,[.08,.07,.05],vesselMaterial.forgedIron,true);
    for(let i=-4;i<=4;i++)b.cyl([0,0,i*.008],[0,0,i*.008+.007],.038,.038,8,[.245,.161,.073],0);
    settingPole=b.build();
  }
  const s=state.ship, sweep=Math.sin(phase);
  const grip=crew ? M4.xform(crew,[-.47,1.065,-2.39]) : [-s.beam*.42,s.depth+.47,-s.length*.3];
  const pole=M4.trs(grip,-Math.PI/2+.3*sweep,.89+.14*Math.cos(phase),0);
  const length=Math.max(4.6,2.7*s.depth);
  for(let i=8;i<=10;i++) pole[i]*=length;
  setU(P,'uModel',M4.mul(state.model,pole));
  draw(P,settingPole,render);
}

const rigidSpars=[1,0,0,0];
function bindRigFlex(P,state,parts) {
  const strain=RigStrain.enabled ? state.airRig?.strain : null;
  const count=strain && strain.plan===parts.flexMasts ? strain.masts.length : 0;
  if (count) {
    setU(P,'uRigMastFrame',strain.field);
    setU(P,'uRigMastBend',strain.bend);
  }
  setU(P,'uRigFlexTransform',count?[1,0,0,count]:rigidSpars);
  return count;
}
// The skipper on his feet, on the ships where he is not part of the hull. How much of him is seen goes from 0 to 1.
const standing=new WeakMap();
function drawHelmsman(P,parts,state,model,render) {
  const own=state===Boat, seen=own ? HelmWatch.away ? 0 : HelmWatch.shown : +(state.manned!==false);
  if(!seen || (!P.u.uVeil && seen<.5)) return;
  if(!standing.has(parts)) standing.set(parts,helmsmanAt(parts.helmsman));
  if(seen<1) setU(P,'uVeil',1-seen);
  const pose=standing.get(parts), wheel=parts.helmParts.find(part=>part.axis==='wheel');
  for(const [mesh,place] of own ? pose(state.rudder,CrewMotion,CrewMotion.hands) : pose(state.rudder,undefined,wheel && restingHands(state.rudder*wheel.gain))) {
    setU(P,'uModel',M4.mul(model,place)); draw(P,mesh,render);
  }
  if(seen<1) setU(P,'uVeil',0);
}
const noCatch=[0,0,0,0];
let catchOnDeck;
// render: the render state of the pass, as for gpu.js draw.
function drawVessel(P, parts = vessel, state = Boat, filtered = false, render = State.opaque) {
  setU(P,'uHullWash',state.hullWash || dryWash);
  setU(P,'uWashStation',1/waterplanes.get(state.ship)[0].z);
  const model = state.model, apparent = state.apparent, mastCount=bindRigFlex(P,state,parts);
  setU(P, 'uModel', model); setU(P, 'uApparent', apparent); setU(P, 'uRigKind', -1);
  const deckWet=P.u.uDeckWash && state===Boat && DeckWash.ship===state.ship && DeckWash.visible;
  if(deckWet) setU(P,'uDeckWash',DeckWash.packed);
  const marked=catchOnDeck && P.u.uStain && state===Boat;
  if(marked) { const {place,body,stains}=catchOnDeck; setU(P,'uCatch',place); setU(P,'uCatchBody',body); setU(P,'uStain',stains); }
  const rig=prepareRunningRig(parts,state);
  const hullCount=filtered ? parts.hull.solidCount : parts.hull.count;
  const emptySeat=state===Boat && (Activity.survival!=='aboard' || Cam.aboard && !Cam.atCrewEye);
  const pushing=state===Boat && (state.shoal?.working || state.poleOut) && !emptySeat;
  const phase=pushing ? TAU*(state.shoal?.time ?? state.poleOut)/1.6 : 0;
  // In his own eyes the body stays under the view; everyone else sees him work.
  const motion=state===Boat && !pushing && !Cam.atCrewEye ? CrewMotion : undefined;
  const crew=!emptySeat && parts.hull.pose?.(pushing ? .28+.27*Math.sin(phase) : state.rudder,motion);
  const span=emptySeat?parts.crewSpan:filtered && state===Boat && Cam.atCrewEye?parts.headSpan:null;
  // Keep the helmsman out of the cockpit after a fall or away along the deck, and his face out of the deck camera.
  const fit=shipFit(state.ship.id);
  const coverOff=(state===Boat ? fit.sternLanternCover : state.sternLanternCover)===false;
  const cover=coverOff ? parts.lanternCover : null;
  if (!span && !cover) draw(P,parts.hull,render,0,hullCount);
  else {
    let first=0;
    const omitted=span && cover ? [span,...cover].sort((a,b)=>a[0]-b[0]) : cover || [span];
    for (const [start,end] of omitted) {
      if (first<start) draw(P,parts.hull,render,first,start-first);
      first=end;
    }
    if (first<hullCount) draw(P,parts.hull,render,first,hullCount-first);
  }
  if(deckWet) setU(P,'uDeckWash',DeckWash.dry);
  if(marked) setU(P,'uCatchBody',noCatch);
  if(pushing) drawPole(P,state,crew,phase,render);
  if (mastCount) setU(P,'uRigFlexTransform',rigidSpars);
  if(state.ship.id==='junk') CabinFittings.draw(P,state,render);
  if (state===Boat) { drawDeckCargo(P,parts,render); drawKeepsakes(P,state,render); }
  for (const part of parts.helmParts) {
    const angle = state===Boat && part.axis==='wheel' ? CrewMotion.hands.turn : state.rudder * part.gain;
    const [x,y,z] = part.pivot;
    const pivot = part.axis === 'link'
      ? [x + Math.sin(angle)*part.arm, y, z + (Math.cos(angle)-1)*part.arm] : part.pivot;
    const helm = M4.trs(pivot, part.axis === 'rudder' ? angle : 0, 0, part.axis === 'wheel' ? angle : 0);
    setU(P, 'uModel', M4.mul(model, helm));
    if(part.sleeve && !emptySeat) part.mesh.pose(angle,helm,crew,motion?.version);
    draw(P,part.mesh,render,0,emptySeat && part.hand ? part.hand.first : part.mesh.count);
  }
  if(parts.helmsman) drawHelmsman(P,parts,state,model,render);
  if (P.u.uSailSpray) {
    // Delay contact until the bow jet reaches the canvas. Keep the previous
    // strike draining while the next one is still in the air.
    const contacts=[0,0,0,0];
    if (state===Boat) {
      let n=0;
      for(let i=Spray.strikes.length-1;i>=0 && n<4;i--){
        const strike=Spray.strikes[i], age=S.simT-strike.born;
        if (age<.2 || age>=1.95) continue;
        contacts[n++]=age-.2;
        contacts[n++]=strike.strength;
      }
    }
    setU(P,'uSailSpray',contacts);
  }
  const torn=state===Boat ? state.torn : null;
  const dye=state.canvasDye || sailDyes[fit.dye];
  for (const [i,sail] of parts.sails.entries()) {
    // Take the upper canvas in first, leaving the courses drawing in a rising wind.
    const area = sailArea(sail,state);
    const load = state.sailLoads?.[i];
    const jib = sail.rig === 'jib' || sail.rig === 'lateen', square = sail.rig === 'square';
    const yaw = square ? yardAngle(state, sail) : jib ? 0 : state.boom;
    const mast = M4.trs([0, 0, sail.z], yaw, 0, 0);
    if (mastCount) setU(P,'uRigFlexTransform',[mast[0],mast[8],sail.z,mastCount]);
    setU(P, 'uModel', M4.mul(model,mast));
    setU(P, 'uRigKind', square ? 2 : jib ? 1 : sail.rig === 'claw' ? 4 : sail.rig === 'gaff' ? 5 : state.ship.id === 'junk' ? 3 : 0);
    setU(P, 'uReef', [sail.footY, area]);
    if (sail.rig === 'gaff') {
      setU(P, 'uGaffFoot', sail.foot); setU(P, 'uGaffHead', sail.head);
      setU(P, 'uGaffShift', gaffHeadShift(sail, area));
    }
    setU(P, 'uJib', jib ? [stayAngle(state, sail), sail.headZ, sail.headY] : [sail.tackZ || 0,0,0]);
    setU(P, 'uBillow', (load?.billow ?? (jib ? state.jibBillow : state.billow)) * area);
    setU(P, 'uLuff', (load?.luff ?? (jib ? state.jibLuff : state.luff)) * area
      // Overdriven canvas shakes at the leech well before it parts.
      + .5*area*RigStrain.warning(load?.mast));
    setU(P, 'uSailFlow', load ? [load.twist*area,load.phase,load.crossFlow] : [0,0,0]);
    if(sail.gaskets) setU(P,'uGaskets',sail.gaskets);
    setU(P, 'uSailSize', sail.cutSize);
    setU(P, 'uRent', torn?.mended && torn.sail===i ? [0,torn.size] : [load?.tear || 0,0]);
    setU(P, 'uCanvasMetres', sail.clothSize || plainCanvas);
    setU(P, 'uCanvasColor', (jib ? dye.jib : dye.cloth) || sail.color);
    setU(P, 'uClothSeed', sail.z*.91+sail.footY*.67);
    const spars=sail.mast?.range.spars;
    draw(P,sail.mesh,render,0,spars ? spars.first+spars.count : sail.mesh.count);
  }
  setU(P, 'uRigKind', -1); setU(P, 'uModel', model); setU(P, 'uRent', plainCanvas);
  if (mastCount) setU(P,'uRigFlexTransform',[1,0,0,mastCount]);
  if (!filtered && rig.mesh!==parts.hull) draw(P,rig.mesh,render);
  if (mastCount) setU(P,'uRigFlexTransform',rigidSpars);
}

function drawFilteredRigging(W, lightVP, lantern) {
  const p=PR.rigging;
  boatCommon(p,W,lantern); bindRigFlex(p,Boat,vessel);
  if(Boat.ship.id==='black-pearl') setU(p,'uWet',Boat.wet*.19);
  setU(p,'uModel',Boat.model); setU(p,'uLightVP',lightVP);
  bindTexture(p,'uBoatShadow',shadowTex); bindTexture(p,'uSkyReflection',reflectionTex);
  setU(p,'uViewport',[RT.w,RT.h]); setU(p,'uFocalPixels',.5*RT.h/Math.tan(Cam.fov*.5));
  for (const strokes of [vessel.hull.stays,vessel.runningRig.strokes]) {
    if (strokes) draw(p,rigSpanMesh,State.blended,0,6,strokes.count,{data:strokes.data,length:strokes.data.length});
  }
}

// The vessel layer's fit, for the materials that shade the harbour cargo.
let vesselLightVP=M4.ident();
export { vesselLightVP };
function drawVesselShadow(timer) {
  const lightDir = Sky.sunDir[1] >= Sky.moonDir[1] ? Sky.sunDir : Sky.moonDir;
  const lightProj = M4.ident();
  const span = Math.max(10, Boat.ship.length * 1.2);
  lightProj[0]=lightProj[5]=1/span; lightProj[10]=-2/180; lightProj[14]=-1;
  const target=[Boat.x,Boat.y+Boat.ship.length*.48,Boat.z];
  const lightVP=M4.mul(lightProj,M4.lookAt(add3(target,scale3(lightDir,35)),target,[0,1,0]));
  vesselLightVP=lightVP;
  catchOnDeck=FishingVisual.deckMarks();
  if (lightDir[1] > 0) {
    timer?.begin('vesselShadow');
    beginPass(shadowFBO,{depth:1,label:'vessel shadow'});
    const caster=PR.shadow;
    setU(caster,'uVP',lightVP); setU(caster,'uCamXZ',[Boat.x,Boat.z]); setU(caster,'uT',vesselAnimationTime(S.t));
    drawVessel(caster,vessel,Boat,false,State.caster);
    if(catchOnDeck?.model) { setU(caster,'uModel',catchOnDeck.model); draw(caster,catchOnDeck.caster,State.caster); }
    endPass();
    timer?.end();
  }
  return lightVP;
}

// The vessel as her lantern sees her, looking from the wick at the rig: what the lit fog reads her shadow from.
function drawLanternShadow(lantern) {
  const rig=[Boat.x,Boat.y+Boat.ship.length*.48,Boat.z];
  const lanternVP=M4.mul(M4.persp(2.2,1,.3,80),M4.lookAt(lantern,rig,[0,1,0]));
  beginPass(lanternShadowFBO,{depth:1,label:'lantern shadow'});
  const caster=PR.shadow;
  setU(caster,'uVP',lanternVP); setU(caster,'uCamXZ',[Boat.x,Boat.z]); setU(caster,'uT',vesselAnimationTime(S.t));
  drawVessel(caster,vessel,Boat,false,State.caster);
  endPass();
  return lanternVP;
}

function drawOverboardSailor(P) {
  const crew=VoyageSurvival.swimmer;
  if (!crew) return;
  const y=Waves.height(crew.x,crew.z)+.022*Math.sin(S.simT*5.2), afloat=M4.trs([crew.x,y,crew.z],crew.heading,0,.05*Math.sin(S.simT*2.6));
  setU(P,'uWet',1);
  for (const [mesh,place] of swimmerParts(S.simT,VoyageSurvival.swimKeys.size>0)) {
    setU(P,'uModel',M4.mul(afloat,place));
    draw(P,mesh,State.opaque);
  }
  setU(P,'uWet',Boat.wet);
}

export { boatCommon, drawLanternShadow, drawWorksShadow, drawFilteredRigging, drawOverboardSailor, drawVessel, drawVesselShadow, vesselAnimationTime };

// The harbour works and lighthouses near the camera take the second shadow
// layer. The fit follows the nearest group and holds the vessel while it lies
// alongside; it reaches far enough for a tall tower to lay its shadow on the
// shore. Open water leaves the layer empty, and every shader then skips it.
let worksLightVP=M4.ident(), worksReady=0, worksTexel=0, worksDepth=0, worksAnchorKey=null, worksAboard=false;
// The works stand still, so the layer keeps its depth and fit until the light
// turns by a fraction of a texel, the world origin shifts, the berth cargo in the cast changes, or the fit has to grow or move to keep
// a vessel alongside.
// size: half the layer's extent across the light and up the light's slope, in metres. pin: the work its texels keep to, last at `at`.
const worksFit={target:null,cargo:0,light:[0,0,0],centre:[0,0,0],size:[0,0],pin:null,at:[0,0,0],originX:0,originZ:0};
export { worksDepth, worksFit, worksLightVP, worksReady, worksTexel };
function drawWorksShadow(timer, works) {
  const lightDir = Sky.sunDir[1] >= Sky.moonDir[1] ? Sky.sunDir : Sky.moonDir;
  let wood, grove, standing, x, z, pines, nearest=Infinity;
  for(const island of Islands.active){
    const dx=island.x-Waves.originX, dz=island.z-Waves.originZ;
    const edge=Math.hypot(dx-Cam.pos[0],dz-Cam.pos[2])-island.R;
    if(edge>=nearest || edge>=(island.kind==='pines'?320:90))continue;
    const mesh=island.scenery??nearbyScenery.get(island.s)?.mesh;
    if(!mesh?.woodland)continue;
    pines=island.kind==='pines';
    nearest=edge; x=dx; z=dz; wood=mesh; grove=island.groveWood; standing=island;
  }
  if ((!works?.length && !wood) || lightDir[1] <= 0) { worksReady=0; return; }
  const eye=Cam.pos;
  // Keep the existing foot-scale fit in the clearing. From sea, frame the
  // trees instead of the empty water around the eye, using the same layer.
  const offshore=pines?smooth(0,48,nearest):0;
  const centreOfStand=offshore ? mix3(eye,[x,12,z],offshore) : eye;
  const canopy={key:'canopy',mesh:{bounds:{c:centreOfStand,r:29+55*offshore,h:11,rise:16+34*offshore}},model:M4.ident()};
  const focus=wood ? [canopy,...(works??[])] : works;
  const solids=focus.map(object=>{
    const {c,r,h=0,rise=r}=object.mesh.bounds || {c:[0,0,0],r:0};
    const p=M4.xform(object.model,c);
    return {object,r,h,rise,p,d:Math.hypot(p[0]-eye[0],p[2]-eye[2])};
  }).sort((a,b)=>a.d-b.d);
  // Keep the current group until another is clearly the nearer.
  let anchor=solids.find(s=>s.object.key===worksAnchorKey);
  if (!anchor || anchor.d>solids[0].d*.8) { anchor=solids[0]; worksAnchorKey=anchor.object.key; }
  if (anchor.d>700) { worksReady=0; return; }
  const group=solids.filter(s=>Math.hypot(s.p[0]-anchor.p[0],s.p[2]-anchor.p[2])<70);
  const target=[Boat.x,Boat.y+Boat.ship.length*.48,Boat.z], span=Math.max(10,Boat.ship.length*1.2);
  const mooring=Math.hypot(target[0]-anchor.p[0],target[2]-anchor.p[2]);
  worksAboard=mooring<(worksAboard?24:18)+span*.5;
  const held=group.map(({p,r,rise})=>({p,r,rise}));
  if (worksAboard) held.push({p:target,r:span,rise:span});
  const lo=[Infinity,Infinity,Infinity], hi=[-Infinity,-Infinity,-Infinity];
  for (const {p,r} of held) for (let a=0;a<3;a++){ lo[a]=Math.min(lo[a],p[a]-r); hi[a]=Math.max(hi[a],p[a]+r); }
  const centre=[(lo[0]+hi[0])*.5,(lo[1]+hi[1])*.5,(lo[2]+hi[2])*.5];
  const right=norm3(cross3([0,1,0],lightDir)), up=cross3(lightDir,right);
  const flat=Math.max(.02,Math.hypot(lightDir[0],lightDir[2]));
  // A low sun sees ground and stands edge on: across the light they are as wide as they are, up its slope only as high as they rise.
  let wide=12, high=12, along=0;
  for (const {p,r,rise} of held) {
    const d=add3(p,scale3(centre,-1));
    wide=Math.max(wide,Math.abs(dot3(d,right))+r);
    high=Math.max(high,Math.abs(dot3(d,up))+Math.min(r,r*lightDir[1]+rise*flat));
    along=Math.max(along,Math.abs(dot3(d,lightDir))+r);
  }
  // A tall tower lays its shadow away from the light; the fit follows it there.
  const tall=Math.max(0,...group.map(s=>s.h));
  const reach=Math.min(56,tall*.5/Math.max(.1,lightDir[1]/flat));
  centre[0]-=lightDir[0]/flat*reach*.42; centre[2]-=lightDir[2]/flat*reach*.42;
  high+=reach*.5*lightDir[1];
  const dist=Math.max(35,along+4+reach*.6), range=Math.max(180,dist+along+reach);
  const cargo=harbourCargoCasters();
  // How far the fit has gone since it last stood, whatever the world origin did in between, less what the nearest work itself moved:
  // the home lighter rides the swell, and the texels ride with her.
  const pin=solids.find(s=>s.object!==canopy), at=pin ? pin.p : centre, since=[Globe.dx(worksFit.originX-Waves.originX),0,worksFit.originZ-Waves.originZ];
  const rode=pin && pin.object.key===worksFit.pin ? at.map((v,a)=>v-worksFit.at[a]-since[a]) : [0,0,0];
  const moved=centre.map((v,a)=>v-worksFit.centre[a]-since[a]-rode[a]);
  const need=[wide,high], holds=need.map((half,i)=>half+Math.abs(dot3(moved,i ? up : right))<=worksFit.size[i]);
  if (!wood && !worksFit.wood && worksReady && worksFit.target===worksFBO && worksFit.cargo===cargo && worksFit.originX===Waves.originX && worksFit.originZ===Waves.originZ &&
    dot3(lightDir,worksFit.light)>1-2e-7 && holds[0] && holds[1]) return;
  // The layer fades out over its rim, so the fit keeps a margin that also holds a vessel working at its moorings. It keeps its size
  // while the group still fills it, and moves by whole texels: each plank stays in the texel it fell in. A fit that slid with
  // the eye would light and darken small cargo from one frame to the next.
  const size=need.map((half,i)=>half<=worksFit.size[i] && worksFit.size[i]<=1.4*half ? worksFit.size[i] : 1.16*half);
  const texels=size.map(half=>2*half/shadowSize);
  for (const [i,axis] of [right,up].entries()) {
    const step=dot3(moved,axis), whole=Math.round(step/texels[i])*texels[i];
    for (let a=0;a<3;a++) centre[a]+=axis[a]*(whole-step);
  }
  Object.assign(worksFit,{target:worksFBO,cargo,wood:!!wood,light:[...lightDir],centre,size,pin:pin?.object.key,at:[...at],originX:Waves.originX,originZ:Waves.originZ});
  const lightProj=M4.ident();
  lightProj[0]=1/size[0]; lightProj[5]=1/size[1]; lightProj[10]=-2/range; lightProj[14]=-1;
  worksLightVP=M4.mul(lightProj,M4.lookAt(add3(centre,scale3(lightDir,dist)),centre,[0,1,0]));
  worksTexel=Math.max(...texels); worksDepth=1/range;
  timer?.begin('worksShadow');
  beginPass(worksFBO,{depth:1,label:'works shadow'});
  if(wood){
    const p=PR.woodShadow, model=M4.ident();
    model[12]=x;model[14]=z;
    setU(p,'uModel',model);setU(p,'uVP',worksLightVP);setU(p,'uCamXZ',[eye[0],eye[2]]);
    bindShoreWind(p,Cam.shoreTime??0);
    const grown=nearTreeMeshes(standing), near=nearTreesReady(grown);
    setU(p,'uStand',cardStand(near));
    draw(p,wood,State.caster);
    if(near){
      const q=PR.nearTreeShadow;
      setU(q,'uModel',model);setU(q,'uVP',worksLightVP);setU(q,'uCamXZ',[eye[0],eye[2]]);
      bindShoreWind(q,Cam.shoreTime??0);
      drawNearTrees(q,State.caster,grown,[wood],model,eye,(x,z)=>Math.hypot(x-centre[0],z-centre[2])<wide+reach*.5+12,true);
    }
    if(grove){
      draw(p,grove,State.caster);
      for(const stilts of groveStilts(standing) || [])draw(p,stilts,State.caster);
    }
  }
  const buildings=group.map(s=>s.object).filter(o=>o!==canopy);
  if(buildings.length)drawHarbourShadow(worksLightVP,buildings);
  endPass();
  timer?.end();
  worksReady=pines ? 1-smooth(145,320,nearest) : 1;
  // Fade at the water's edge. Ashore the port or the campsite supplies
  // the ground height and moisture instead of the sea-level approximation.
  if(wood)return 1-smooth(8,64,nearest);
}
