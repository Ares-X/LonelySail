import { Activity } from '../../voyage/activity.js';
import { Boat, stayAngle, yardAngle } from '../../vessels/boat-state.js';
import { CrewMotion } from '../../vessels/crew-motion.js';
import { M4, TAU, add3, cross3, dot3, mix3, norm3, scale3, smooth } from '../../core/math.js';
import { State, beginPass, bindTexture, draw, endPass, setU } from '../gpu.js';
import { rigSpanMesh } from '../../vessels/vessel-mesh.js';
import { pearlFinish } from '../../shaders/vessels.js';
import { vesselMaterial } from '../../vessels/materials.js';
import { bindShoreWind } from '../voyage-uniforms.js';
import { Islands, nearbyScenery } from '../../world/coastlines.js';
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
import { S } from '../../voyage/state.js';
import { drawHarbourShadow, harbourCargoCasters } from '../harbour-pass.js';
import { Ledger, Freight, VoyageSurvival } from '../../voyage/aboard.js';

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
  setU(P, 'uBillow', 0); setU(P, 'uLuff', 0); setU(P, 'uBend', 0); setU(P, 'uFluke', 0);
  setU(P,'uWorksLightVP',worksLightVP); setU(P,'uWorksReady',worksReady); setU(P,'uWorksTexel',worksTexel); setU(P,'uWorksDepth',worksDepth);
}
const dryWash=new Float32Array(5*4).fill(-8), plainCanvas=[0,0];
// Freight is loaded into the hull model's local frame. One immutable mesh per
// parcel serves the water reflection, the sun shadow and the player's boat.
const freightMeshes=new Map();
function deckParcel(kind) {
  if (freightMeshes.has(kind)) return freightMeshes.get(kind);
  const b=new MeshBuilder(), wood=[.28,.14,.06], end=[.18,.082,.032];
  const rope=[.39,.28,.14], brass=[.36,.222,.078], rim=[.165,.113,.058];
  const cord=(a,c,r=.012)=>b.cyl(a,c,r,r,6,rope,0);
  // A lathed rim can turn inwards across the lip. Its slope supplies the
  // normals for the metal rims and the curved shoulders of a float.
  const stave=(y0,y1,r0,r1,color,mat=pearlFinish.bronze)=>{
    for (let j=0;j<32;j++) {
      const a=j*TAU/32,c=(j+1)*TAU/32;
      const point=(angle,y,r)=>[r*Math.cos(angle),y,r*Math.sin(angle)];
      const normal=angle=>norm3([(y1-y0)*Math.cos(angle),r0-r1,(y1-y0)*Math.sin(angle)]);
      const p=point(a,y0,r0),q=point(c,y0,r0),u=point(a,y1,r1),v=point(c,y1,r1),n=normal(a),m=normal(c);
      b.tri(p,u,v,color,mat,[n,n,m]); b.tri(p,v,q,color,mat,[n,m,m]);
    }
  };
  if (kind==='mail') {
    // Waxed chart case with a rolled seam, two tie straps and a sealed docket.
    b.box(-.25,0,-.16,.25,.115,.16,[.33,.125,.046],vesselMaterial.oilskin);
    b.box(-.26,.095,-.157,.26,.128,.045,[.50,.236,.075],vesselMaterial.oilskin);
    b.box(-.09,.128,-.072,.099,.136,.12,[.74,.64,.43],0);
    b.cyl([.04,.136,.078],[.04,.146,.078],.031,.027,12,[.38,.03,.018],0,true);
    for (const x of [-.17,.17]) {
      cord([x,.014,-.166],[x,.135,-.151]); cord([x,.135,-.151],[x,.130,.156]); cord([x,.130,.156],[x,.014,.163]);
    }
  } else {
    // Open-sided wooden carrier: the glass is visible between the uprights.
    b.box(-.30,.005,-.28,.30,.075,.28,wood,15);
    for (const x of [-.27,.27]) for (const z of [-.25,.25]) {
      b.box(x-.025,.014,z-.025,x+.025,.345,z+.025,end,15);
    }
    for (const z of [-.253,.253]) b.box(-.29,.158,z-.023,.29,.219,z+.023,wood,15);
    for (const x of [-.271,.271]) b.box(x-.024,.105,-.275,x+.024,.167,.275,wood,15);
    if (kind==='lens') {
      stave(.075,.154,.195,.230,rim); stave(.154,.184,.233,.235,brass);
      const glass=[.33,.62,.46], corner=.149;
      const panes=[[-corner,-corner],[corner,-corner],[corner,corner],[-corner,corner]];
      for (let i=0;i<panes.length;i++) {
        const [x,z]=panes[i], [a,c]=panes[(i+1)%panes.length];
        b.quad([x,.188,z],[a,.188,c],[a,.501,c],[x,.501,z],glass,vesselMaterial.parcelGlass);
        b.cyl([x,.174,z],[x,.519,z],.018,.017,7,brass,pearlFinish.bronze);
      }
      stave(.501,.529,.221,.231,brass);
      stave(.529,.589,.231,.122,rim);
      b.cyl([0,.589,0],[0,.616,0],.122,.109,14,brass,pearlFinish.bronze,true);
      for (let i=0;i<14;i++) {
        const bail=a=>[.04,.548+.147*Math.sin(a),.20*Math.cos(a)];
        b.cyl(bail(i*Math.PI/14),bail((i+1)*Math.PI/14),.011,.011,7,rim,pearlFinish.bronze);
      }
    } else {
      const radius=.222, middle=.298;
      const at=(lat,lon,r=radius)=>[r*Math.cos(lat)*Math.cos(lon),middle+r*Math.sin(lat),r*Math.cos(lat)*Math.sin(lon)];
      for (let i=0;i<12;i++) {
        const a=(i/12-.5)*Math.PI,c=((i+1)/12-.5)*Math.PI;
        stave(middle+radius*Math.sin(a),middle+radius*Math.sin(c),radius*Math.cos(a),radius*Math.cos(c),[.11,.54,.37],vesselMaterial.parcelGlass);
      }
      // Knotted diamond net hugs the sphere down to its supporting tray.
      for (let band=0;band<4;band++) for (let j=0;j<8;j++) {
        const a=(band-2)*.55,angle=(j+(band%2)*.5)*TAU/8;
        for (const sign of [-1,1]) {
          const to=angle+sign*TAU/16, half=at(a+.275,(angle+to)/2,radius+.007);
          cord(at(a,angle,radius+.007),half,.0075); cord(half,at(a+.55,to,radius+.007),.0075);
        }
      }
      stave(.512,.536,.053,.044,[.10,.29,.20],4);
    }
    for (const z of [-.24,.24]) {
      cord([-.325,.006,z],[0,.160,z+.03]); cord([0,.160,z+.03],[.325,.006,z]);
    }
  }
  const mesh=b.build(); freightMeshes.set(kind,mesh); return mesh;
}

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
// render: the render state of the pass, as for gpu.js draw.
function drawVessel(P, parts = vessel, state = Boat, filtered = false, render = State.opaque) {
  setU(P,'uHullWash',state.hullWash || dryWash);
  setU(P,'uWashStation',1/waterplanes.get(state.ship)[0].z);
  const model = state.model, apparent = state.apparent, mastCount=bindRigFlex(P,state,parts);
  setU(P, 'uModel', model); setU(P, 'uApparent', apparent); setU(P, 'uRigKind', -1);
  const deckWet=P.u.uDeckWash && state===Boat && DeckWash.ship===state.ship && DeckWash.visible;
  if(deckWet) setU(P,'uDeckWash',DeckWash.packed);
  const rig=prepareRunningRig(parts,state);
  const hullCount=filtered ? parts.hull.solidCount : parts.hull.count;
  const emptySeat=state===Boat && Activity.survival!=='aboard';
  const pushing=state===Boat && (state.shoal?.working || state.poleOut) && !emptySeat;
  const phase=pushing ? TAU*(state.shoal?.time ?? state.poleOut)/1.6 : 0;
  // In his own eyes the body stays under the view; everyone else sees him work.
  const motion=state===Boat && !pushing && !Cam.atCrewEye ? CrewMotion : undefined;
  const crew=!emptySeat && parts.hull.pose?.(pushing ? .28+.27*Math.sin(phase) : state.rudder,motion);
  const span=emptySeat?parts.crewSpan:filtered && state===Boat && Cam.atCrewEye?parts.headSpan:null;
  // Keep the helmsman out of the cockpit after a fall and its face out of the deck camera.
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
  if(pushing) drawPole(P,state,crew,phase,render);
  if (mastCount) setU(P,'uRigFlexTransform',rigidSpars);
  if(state.ship.id==='junk') CabinFittings.draw(P,state,render);
  const cargo=state===Boat && Ledger.state?.freight.cargo;
  if (cargo && cargo.id!==Freight.lostCargoId && cargo.owner===Freight.owner && Activity.survival!=='wrecked') {
    const parcel=deckParcel(cargo.kind==='mail' || cargo.kind==='survey'?'mail':cargo.origin==='home'?'lens':'float');
    setU(P,'uModel',M4.mul(model,M4.trs(parts.attach['cargo.bed'].at,0,0,0)));
    draw(P,parcel,render);
  }
  for (const part of parts.helmParts) {
    const angle = state.rudder * part.gain;
    const [x,y,z] = part.pivot;
    const pivot = part.axis === 'link'
      ? [x + Math.sin(angle)*part.arm, y, z + (Math.cos(angle)-1)*part.arm] : part.pivot;
    const helm = M4.trs(pivot, part.axis === 'rudder' ? angle : 0, 0, part.axis === 'wheel' ? angle : 0);
    setU(P, 'uModel', M4.mul(model, helm));
    if(part.sleeve && !emptySeat) part.mesh.pose(angle,helm,crew,motion?.version);
    draw(P,part.mesh,render,0,emptySeat && part.hand ? part.hand.first : part.mesh.count);
  }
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
    setU(P, 'uLuff', (load?.luff ?? (jib ? state.jibLuff : state.luff)) * area);
    setU(P, 'uSailFlow', load ? [load.twist*area,load.phase,load.crossFlow] : [0,0,0]);
    if(sail.gaskets) setU(P,'uGaskets',sail.gaskets);
    setU(P, 'uSailSize', sail.cutSize);
    setU(P, 'uCanvasMetres', sail.clothSize || plainCanvas);
    setU(P, 'uCanvasColor', (jib ? dye.jib : dye.cloth) || sail.color);
    setU(P, 'uClothSeed', sail.z*.91+sail.footY*.67);
    const spars=sail.mast?.range.spars;
    draw(P,sail.mesh,render,0,spars ? spars.first+spars.count : sail.mesh.count);
  }
  setU(P, 'uRigKind', -1); setU(P, 'uModel', model);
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
  if (lightDir[1] > 0) {
    timer?.begin('vesselShadow');
    beginPass(shadowFBO,{depth:1,label:'vessel shadow'});
    const caster=PR.shadow;
    setU(caster,'uVP',lightVP); setU(caster,'uCamXZ',[Boat.x,Boat.z]); setU(caster,'uT',vesselAnimationTime(S.t));
    drawVessel(caster,vessel,Boat,false,State.caster);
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

let overboardBody;
function drawOverboardSailor(P) {
  const crew=VoyageSurvival.swimmer;
  if (!crew) return;
  if (!overboardBody) {
    const mesh=new MeshBuilder(), coat=[.27,.135,.07], skin=[.36,.18,.11], hair=[.08,.054,.031];
    mesh.cyl([0,-.33,-.27],[0,.02,-.07],.16,.215,16,coat,7,true);
    for (const side of [-1,1]) {
      mesh.cyl([side*.12,.01,-.1],[side*.28,-.04,.03],.075,.06,12,coat,7,true);
      mesh.cyl([side*.28,-.04,.03],[side*.35,-.10,.22],.059,.036,10,skin,vesselMaterial.skin,true);
    }
    mesh.cyl([0,.04,.08],[0,.117,.12],.064,.105,14,skin,vesselMaterial.skin,true);
    mesh.cyl([0,.117,.12],[0,.237,.105],.105,.10,14,skin,vesselMaterial.skin,true);
    mesh.cyl([0,.20,.10],[0,.258,.088],.106,.072,14,hair,7,true);
    mesh.cyl([0,.258,.088],[0,.28,.084],.072,.014,14,hair,7,true);
    overboardBody=mesh.build();
  }
  const y=Waves.height(crew.x,crew.z)+.022*Math.sin(S.simT*5.2);
  setU(P,'uModel',M4.trs([crew.x,y,crew.z],crew.heading,-.14,.14*Math.sin(S.simT*5.2)));
  draw(P,overboardBody,State.opaque);
}

export { boatCommon, drawLanternShadow, drawWorksShadow, drawFilteredRigging, drawOverboardSailor, drawVessel, drawVesselShadow, dryWash, vesselAnimationTime };

// The harbour works and lighthouses near the camera take the second shadow
// layer. The fit follows the nearest group and holds the vessel while it lies
// alongside; it reaches far enough for a tall tower to lay its shadow on the
// shore. Open water leaves the layer empty, and every shader then skips it.
let worksLightVP=M4.ident(), worksReady=0, worksTexel=0, worksDepth=0, worksAnchorKey=null, worksAboard=false;
// The works stand still, so the layer keeps its depth and fit until the light
// turns by a fraction of a texel, the world origin shifts, the berth cargo in the cast changes, or the fit has to grow or move to keep
// a vessel alongside.
const worksFit={target:null,cargo:0,light:[0,0,0],centre:[0,0,0],radius:0,originX:0,originZ:0};
export { worksDepth, worksFit, worksLightVP, worksReady, worksTexel };
function drawWorksShadow(timer, works) {
  const lightDir = Sky.sunDir[1] >= Sky.moonDir[1] ? Sky.sunDir : Sky.moonDir;
  let wood, grove, x, z, pines, nearest=Infinity;
  for(const island of Islands.active){
    const dx=island.x-Waves.originX, dz=island.z-Waves.originZ;
    const edge=Math.hypot(dx-Cam.pos[0],dz-Cam.pos[2])-island.R;
    if(edge>=nearest || edge>=(island.kind==='pines'?320:90))continue;
    const mesh=island.scenery??nearbyScenery.get(island.s)?.mesh;
    if(!mesh?.woodland)continue;
    pines=island.kind==='pines';
    nearest=edge; x=dx; z=dz; wood=mesh; grove=island.groveWood;
  }
  if ((!works?.length && !wood) || lightDir[1] <= 0) { worksReady=0; return; }
  const eye=Cam.pos;
  // Keep the existing foot-scale fit in the clearing. From sea, frame the
  // trees instead of the empty water around the eye, using the same layer.
  const offshore=pines?smooth(0,48,nearest):0;
  const centreOfStand=offshore ? mix3(eye,[x,12,z],offshore) : eye;
  const canopy={key:'canopy',mesh:{bounds:{c:centreOfStand,r:29+55*offshore,h:11}},model:M4.ident()};
  const focus=wood ? [canopy,...(works??[])] : works;
  const solids=focus.map(object=>{
    const {c,r,h=0}=object.mesh.bounds || {c:[0,0,0],r:0};
    const p=M4.xform(object.model,c);
    return {object,r,h,p,d:Math.hypot(p[0]-eye[0],p[2]-eye[2])};
  }).sort((a,b)=>a.d-b.d);
  // Keep the current group until another is clearly the nearer.
  let anchor=solids.find(s=>s.object.key===worksAnchorKey);
  if (!anchor || anchor.d>solids[0].d*.8) { anchor=solids[0]; worksAnchorKey=anchor.object.key; }
  if (anchor.d>700) { worksReady=0; return; }
  const group=solids.filter(s=>Math.hypot(s.p[0]-anchor.p[0],s.p[2]-anchor.p[2])<70);
  const target=[Boat.x,Boat.y+Boat.ship.length*.48,Boat.z], span=Math.max(10,Boat.ship.length*1.2);
  const mooring=Math.hypot(target[0]-anchor.p[0],target[2]-anchor.p[2]);
  worksAboard=mooring<(worksAboard?24:18)+span*.5;
  const held=group.map(({p,r})=>({p,r}));
  if (worksAboard) held.push({p:target,r:span});
  const lo=[Infinity,Infinity,Infinity], hi=[-Infinity,-Infinity,-Infinity];
  for (const {p,r} of held) for (let a=0;a<3;a++){ lo[a]=Math.min(lo[a],p[a]-r); hi[a]=Math.max(hi[a],p[a]+r); }
  const centre=[(lo[0]+hi[0])*.5,(lo[1]+hi[1])*.5,(lo[2]+hi[2])*.5];
  const right=norm3(cross3([0,1,0],lightDir)), up=cross3(lightDir,right);
  let radius=12, along=0;
  for (const {p,r} of held) {
    const d=add3(p,scale3(centre,-1));
    radius=Math.max(radius,Math.abs(dot3(d,right))+r,Math.abs(dot3(d,up))+r);
    along=Math.max(along,Math.abs(dot3(d,lightDir))+r);
  }
  // A tall tower lays its shadow away from the light; the fit follows it there.
  const tall=Math.max(0,...group.map(s=>s.h));
  const flat=Math.max(.02,Math.hypot(lightDir[0],lightDir[2]));
  const reach=Math.min(56,tall*.5/Math.max(.1,lightDir[1]/flat));
  centre[0]-=lightDir[0]/flat*reach*.42; centre[2]-=lightDir[2]/flat*reach*.42;
  radius+=reach*.5;
  const dist=Math.max(35,along+4+reach*.6), range=Math.max(180,dist+along+reach);
  const cargo=harbourCargoCasters();
  if (!wood && !worksFit.wood && worksReady && worksFit.target===worksFBO && worksFit.cargo===cargo && worksFit.originX===Waves.originX && worksFit.originZ===Waves.originZ &&
    dot3(lightDir,worksFit.light)>1-2e-7 && radius<=worksFit.radius &&
    Math.hypot(centre[0]-worksFit.centre[0],centre[2]-worksFit.centre[2])<worksFit.radius-radius+.05*radius) return;
  // The fit keeps a margin so a vessel working at its moorings stays inside it.
  radius*=1.05;
  Object.assign(worksFit,{target:worksFBO,cargo,wood:!!wood,light:[...lightDir],centre,radius,originX:Waves.originX,originZ:Waves.originZ});
  const lightProj=M4.ident();
  lightProj[0]=lightProj[5]=1/radius; lightProj[10]=-2/range; lightProj[14]=-1;
  worksLightVP=M4.mul(lightProj,M4.lookAt(add3(centre,scale3(lightDir,dist)),centre,[0,1,0]));
  worksTexel=2*radius/shadowSize; worksDepth=1/range;
  timer?.begin('worksShadow');
  beginPass(worksFBO,{depth:1,label:'works shadow'});
  if(wood){
    const p=PR.woodShadow, model=M4.ident();
    model[12]=x;model[14]=z;
    setU(p,'uModel',model);setU(p,'uVP',worksLightVP);setU(p,'uCamXZ',[eye[0],eye[2]]);
    bindShoreWind(p,Cam.shoreTime??0);
    draw(p,wood,State.caster);
    if(grove)draw(p,grove,State.caster);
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
