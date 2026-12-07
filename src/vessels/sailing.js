import { gl } from '../render/context.js';
import { M4, TAU, clamp, lerp, mix3, scale3, smooth } from '../core/math.js';
import { makeVAO, setU } from '../render/webgl.js';
import { NW, SURGE_WAVE } from '../shaders/sky.js';
import { bowHead } from '../shaders/ocean.js';
import { CLAW_OPENING } from '../shaders/vessels.js';
import { BOW_SHEET_VERTS } from '../shaders/weather.js';
import { Waves } from '../world/waves.js';
import { Sky } from '../world/sky.js';
import { HULL, fleetDeck, fleetHalfBeam, fleetHullSection, hullWaterlineAt } from './geometry.js';
import { FLEET } from './junk-and-catamaran.js';
import { Shipyard, sailArea } from './shipyard.js';
import { Weather } from '../world/weather.js';
import { Islands, islHeightJ } from '../world/coastlines.js';
import { harbourContact } from '../world/landmarks.js';
import { DeckWash } from './deck-wash.js';
import { RigStrain } from './rig-strain.js';
import { Snd } from '../audio/soundscape.js';
import { underway } from '../voyage/routes.js';
import { PR } from '../render/programs.js';
import { emptyVAO, vessel } from '../render/scene-resources.js';
import { Cam } from '../voyage/camera.js';
import { HomeBay } from '../voyage/home-bay.js';
import { radiansPerDegree } from '../navigation/chart.js';
import { keyHalyard } from '../input/helm.js';
import { Fishing } from '../fishing/angling.js';
import { FishingStation } from '../fishing/station-and-sound.js';
import { VoyageSurvival } from '../voyage/survival.js';
import { S } from '../voyage/simulation.js';
import { Freight } from '../harbour/freight.js';
import { Anchorage } from '../voyage/anchorage.js';
import { FogVoyage } from '../harbour/fog-voyage.js';
import { voyageRandom } from '../core/voyage-seed.js';

/* ---------------- Boat: sail aerodynamics + hull hydrodynamics ---------------- */
// Integrate the cut canvas once, before the CPU mesh is released. Spars, holes
// and fittings carry no sail area. A differently dyed repair can share this plan.
function measureCanvas(square,...pieces) {
  let area=0, yMoment=0, zMoment=0, low=Infinity, high=-Infinity;
  for(const {p,m} of pieces) for(let i=0;i<m.length;i+=3) {
    if(m[i]!==1) continue;
    const a=i*3, b=a+3, c=a+6, k=square?0:2;
    const tri=.5*Math.abs((p[b+k]-p[a+k])*(p[c+1]-p[a+1])-(p[c+k]-p[a+k])*(p[b+1]-p[a+1]));
    area+=tri;
    yMoment+=tri*(p[a+1]+p[b+1]+p[c+1])/3;
    zMoment+=tri*(p[a+2]+p[b+2]+p[c+2])/3;
    low=Math.min(low,p[a+1],p[b+1],p[c+1]); high=Math.max(high,p[a+1],p[b+1],p[c+1]);
  }
  return {area,y:yMoment/area,z:zMoment/area,low,high,chord:area/(high-low)};
}
function rigAirState(sails, ship, mastPlan) {
  const panels=[], byPlan=new Map();
  let area=0,height=0,balanceZ=0;
  const loads=sails.map(sail=>{
    const p=sail.plan;
    if(byPlan.has(p)) return byPlan.get(p);
    const panel={sail,plan:p,pressure:0,billow:0,luff:0,twist:0,phase:panels.length*2.4};
    panels.push(panel); byPlan.set(p,panel);
    area+=p.area; height+=p.area*p.y; balanceZ+=p.area*(sail.z+p.z);
    return panel;
  });
  return {sails,panels,loads,area,height:height/area,balanceZ:balanceZ/area,
    strain:RigStrain.create(mastPlan,panels,ship,area)};
}
function sailCoef(a) {
  // a: angle of attack (rad, 0..PI). returns [CL, CD]
  let CL;
  if (a < 0.32) CL = 1.5 * Math.sin(a / 0.32 * Math.PI / 2);
  else if (a < 0.6) CL = lerp(1.5, 0.93, (a - 0.32) / 0.28);
  else CL = Math.sin(2 * a) * 0.93 / Math.sin(1.2);
  const sa = Math.sin(a);
  return [CL, 0.06 + 0.15 * CL * CL + 1.25 * sa * sa];
}
function sailForces(boat,sails,windX,windZ,dt,mastPlan) {
  if(boat.airRig?.sails!==sails) boat.airRig=rigAirState(sails,boat.ship,mastPlan);
  const rig=boat.airRig, ship=boat.ship, strain=RigStrain.enabled?rig.strain:null;
  if (strain) RigStrain.begin(strain);
  const cr=Math.cos(boat.roll),sr=Math.sin(boat.roll),cp=Math.cos(boat.pitch),sp=Math.sin(boat.pitch);
  // Angular velocity in the rotating hull frame, for Ry(heading) Rx(pitch) Rz(roll).
  const wx=boat.pv*cr+boat.yawRate*cp*sr, wy=-boat.pv*sr+boat.yawRate*cp*cr, wz=boat.rv-boat.yawRate*sp;
  for(const p of rig.panels) {
    const s=p.sail, cut=p.plan, square=s.rig==='square', stays=s.rig==='jib'||s.rig==='lateen';
    const yaw=square?boat.yard:stays?boat.jib*(s.sheetTravel??1):boat.boom;
    const cy=Math.cos(yaw), sy=Math.sin(yaw), area=sailArea(s,boat);
    let arm=cut.z, stayZ=0;
    // A jib gathers to its sloping stay, unlike a square sail hoisted to its yard.
    if(stays){
      stayZ=s.headZ*(cut.y-s.footY)/(s.headY-s.footY);
      arm=(cut.z-stayZ)*area;
    }
    p.open=area;
    p.y=stays?cut.y:lerp(s.footY,cut.y,area);
    p.low=stays?cut.low:lerp(s.footY,cut.low,area);
    p.high=stays?cut.high:lerp(s.footY,cut.high,area);
    if(s.rig==='claw'){
      // The two yards scissor together around the tack. The fan loses
      // opening angle while its centre stays aloft between the rigid spars.
      const turn=.5*CLAW_OPENING*(1-area), dy=cut.y-s.footY, dz=cut.z-s.tackZ;
      p.y=s.footY+Math.cos(turn)*dy-Math.sin(turn)*dz;
      arm=s.tackZ+Math.sin(turn)*dy+Math.cos(turn)*dz;
      p.low=cut.low; p.high=cut.high;
    }
    p.x=arm*sy; p.z=s.z+stayZ+arm*cy;
    p.nx=square?sy:cy; p.nz=square?cy:-sy;
    p.cx=square?cy:-sy; p.cz=square?-sy:-cy;
    // Wind is specified ten metres above sea level. Subtract translational
    // and rotational velocity at the centre of this particular exposed panel.
    const worldHeight=(p.x*sr+p.y*cr)*cp-p.z*sp;
    const gradient=Math.pow(Math.max(.35,worldHeight)/10,.12);
    const ax=windX*gradient-boat.v, az=windZ*gradient-boat.u, ay=-boat.vy;
    const fx=cr*ax+sr*(cp*ay+sp*az)-(wy*p.z-wz*p.y);
    const fz=cp*az-sp*ay-(wx*p.y-wy*p.x);
    p.appSpeed=Math.hypot(fx,fz);
    p.ux=fx/Math.max(.001,p.appSpeed); p.uz=fz/Math.max(.001,p.appSpeed);
    p.incidence=clamp(p.nx*p.ux+p.nz*p.uz,-1,1);
    p.crossFlow=clamp(p.cx*p.ux+p.cz*p.uz,-1,1);
  }
  let side=0,drive=0,vertical=0,heel=0,yaw=0,billow=0,luff=0,alpha=0,jibBillow=0,jibLuff=0,jibArea=0,openArea=0;
  for(const p of rig.panels) {
    const s=p.sail, cut=p.plan;
    // A windward sail takes momentum out of the air reaching a second sail.
    // Intersect their projected widths and vertical spans; a topsail can clear
    // the wake of a course, and abeam the wake largely misses the next mast.
    let windFactor=1;
    for(const q of rig.panels) {
      if(p===q || q.open<.001) continue;
      const dx=p.x-q.x,dz=p.z-q.z,down=dx*p.ux+dz*p.uz;
      if(down<=0) continue;
      const overlap=Math.max(0,Math.min(p.high,q.high)-Math.max(p.low,q.low))/Math.max(.01,p.high-p.low);
      const offset=Math.abs(dx*p.uz-dz*p.ux);
      const breadth=.5*(q.plan.chord*Math.abs(q.incidence)+cut.chord*Math.abs(p.incidence))+.14*down;
      const wake=smooth(0,.25*q.plan.chord,down)*Math.exp(-down/(1.65*q.plan.chord))*
        (1-smooth(.20*breadth,breadth+.01,offset))*overlap;
      windFactor*=1-.36*q.open*Math.abs(q.incidence)*wake;
    }
    p.windFactor=windFactor;
    const speed=p.appSpeed*windFactor, qAir=.5*1.225*speed*speed;
    const inc=p.incidence, chord=p.crossFlow;
    const angle=Math.asin(Math.abs(inc));
    let normal,tangent;
    if(s.rig==='square') {
      normal=1.6*inc*Math.abs(inc); tangent=.035*chord;
    } else {
      const [cl,cd]=sailCoef(Math.acos(chord));
      normal=cl*chord*Math.sign(inc)+cd*inc;
      tangent=-cl*Math.abs(inc)+cd*chord;
    }
    const target=p.open>.002?qAir*normal:0;
    // A backed membrane spills its old load before drawing on the other face.
    // The fill time scales with the distance the air has to cross.
    const backing=p.pressure*target<0;
    const snap=backing ? smooth(2,32,Math.min(Math.abs(target),Math.abs(p.pressure))) : 0;
    const unloading=backing || Math.abs(target)<Math.abs(p.pressure);
    const transit=cut.chord/Math.max(2,speed);
    const lag=unloading ? .07+.14*transit : .13+.48*transit;
    p.pressure+=(target-p.pressure)*-Math.expm1(-dt/lag);
    const loose=Math.max(.86*snap,1-smooth(.026,.24,angle))*smooth(.22,3.2,speed)*smooth(0,.07,p.open);
    p.luff+=(loose-p.luff)*-Math.expm1(-dt*7);
    p.billow=1.65*p.pressure/(125+Math.abs(p.pressure))*(1-.85*p.luff);
    p.twist=-.34*p.pressure/(45+Math.abs(p.pressure))*(s.rig==='square'?chord:.72+.28*chord);
    p.phase+=TAU*dt*Math.min(8.5,speed/(.8+.52*cut.chord));
    // FLEET.drive calibrates sail area per unit displacement. Pressure in Pa
    // is integrated once per physical sail, including its exposed fraction.
    const areaShare=cut.area*p.open/rig.area, scale=areaShare*ship.drive*(.011/.6125);
    const fx=scale*(p.pressure*p.nx+qAir*tangent*p.cx), fz=scale*(p.pressure*p.nz+qAir*tangent*p.cz);
    if (strain) RigStrain.load(p,fx,fz);
    side+=cr*fx; drive+=cp*fz+sr*sp*fx; vertical+=cp*sr*fx-sp*fz;
    heel+=fx*p.y/rig.height;
    yaw+=(p.z-rig.balanceZ-.018*ship.length)*fx-p.x*fz;
    openArea+=areaShare;
    billow+=areaShare*p.billow; luff+=areaShare*p.luff; alpha+=areaShare*angle;
    if(s.rig==='jib'||s.rig==='lateen') {
      jibArea+=areaShare; jibBillow+=areaShare*p.billow; jibLuff+=areaShare*p.luff;
    }
  }
  if (strain) RigStrain.finish(strain,dt);
  boat.billow=billow/Math.max(.001,openArea); boat.luff=luff/Math.max(.001,openArea);
  boat.jibBillow=jibBillow/Math.max(.001,jibArea); boat.jibLuff=jibLuff/Math.max(.001,jibArea);
  boat.alpha=alpha/Math.max(.001,openArea); boat.sailLoadRevision++;
  return {side,drive,vertical,heel,yaw};
}
// Longitudinal strips and vertical columns integrate the enclosed hull shell.
// Twin canoes have separate columns, so the deck between them displaces no sea.
const seaDensity = 1025, gravity = 9.81;
function hullHydrostatics(ship, sections) {
  const rows=[], waterline=.02+ship.loadDraft;
  const stations=[-.5,-.45,-.3375,-.225,-.1125,0,.1125,.225,.3375,.45,.5];
  let designM3=0, waterplaneM2=0, firstZ=0, firstY=0;
  for(let i=0;i<stations.length;i++){
    const fraction=stations[i], z=ship.length*fraction, half=fleetHalfBeam(ship,z);
    if(half<.0001) continue;
    const dz=ship.length*((stations[i+1]??fraction)-(stations[i-1]??fraction))*.5;
    const section=sections.findIndex(s=>Math.abs(s.z-z)<.0001);
    const index=fraction>.16?0:fraction<-.16?2:1;
    const row={z,section,index,support:ship.hullOffset||half*.60,columns:[],port:0,star:0};
    const columns=ship.hullOffset?5:9;
    for(const centre of (ship.hullOffset?[-ship.hullOffset,ship.hullOffset]:[0])){
      for(let j=0;j<columns;j++){
        const offset=2*(j+.5)/columns-1;
        const s=2/Math.PI*Math.asin(Math.abs(offset)**(1/.6));
        const [x,bottom]=fleetHullSection(ship,centre,z,s,Math.sign(offset),0);
        const top=fleetDeck(ship,z), area=2*half*dz/columns;
        const depth=clamp(waterline-bottom,0,top-bottom), volume=area*depth;
        designM3+=volume; firstZ+=volume*z; firstY+=volume*(bottom+.5*depth);
        if(depth>0) waterplaneM2+=area;
        row.columns.push({x,bottom,top,area});
      }
    }
    rows.push(row);
  }
  // Resolve grazing contact on the render mesh's 44 station spans. At other
  // displacements the cheaper strips above carry the load. A sharp stem and a
  // gunwale get their adjacent half-cell's area for a small wet wedge.
  const skin=[];
  for(let i=0;i<=44;i++){
    const z=ship.length*(i/44-.5), dz=ship.length/44*(i===0||i===44?.5:1);
    const nearest=rows.reduce((a,b)=>Math.abs(a.z-z)<=Math.abs(b.z-z)?a:b);
    const half=fleetHalfBeam(ship,z), top=fleetDeck(ship,z);
    const cellHalf=half || fleetHalfBeam(ship,z-.25*ship.length/44);
    const index=z>ship.length*.16?0:z<-.16*ship.length?2:1;
    const row={z,index,nearest,columns:[]};
    const outerBottom=fleetHullSection(ship,0,z,7.5/8,1,0)[1];
    for(const centre of (ship.hullOffset?[-ship.hullOffset,ship.hullOffset]:[0])){
      for(let j=-8;j<=8;j++){
        const [x,bottom]=fleetHullSection(ship,centre,z,Math.abs(j)/8,Math.sign(j),0);
        const sideX=k=>Math.sign(k)*Math.sin(Math.abs(k)*Math.PI/16)**.6;
        const dx=.5*(sideX(Math.min(8,j+1))-sideX(Math.max(-8,j-1)));
        row.columns.push({x,bottom,top,area:dz*cellHalf*dx,edgeDepth:Math.abs(j)===8?top-outerBottom:0});
      }
    }
    skin.push(row);
  }
  const dryMassKg=seaDensity*designM3, cgZ=firstZ/designM3;
  // Low ballast provides a righting arm when most of the deck is underwater.
  const cbY=firstY/designM3, cgY=cbY-.34*ship.depth;
  let pitchAreaMoment=0, rollAreaMoment=0;
  const sectionVolume=[0,0,0];
  for(const row of rows) for(const col of row.columns){
    if(col.bottom>=waterline) continue;
    sectionVolume[row.index]+=col.area*(waterline-col.bottom);
    pitchAreaMoment+=col.area*(row.z-cgZ)**2;
    rollAreaMoment+=col.area*col.x**2;
  }
  const pitchK=seaDensity*gravity*(pitchAreaMoment+designM3*(cbY-cgY));
  const rollK=seaDensity*gravity*(rollAreaMoment+designM3*(cbY-cgY));
  // Use the measured design-line stiffness and the hull's natural periods
  // to calibrate entrained water inertia. These terms disappear out of water.
  const pitchRg2=(.26*ship.length)**2+(.35*ship.depth)**2;
  const rollRg2=(.32*(ship.beam+2*ship.hullOffset))**2+(.38*ship.depth)**2;
  const hm=seaDensity*gravity*waterplaneM2*(ship.motion.heave/TAU)**2;
  const pitchAdded=Math.max(0,pitchK*(ship.motion.pitch/TAU)**2-dryMassKg*pitchRg2);
  const rollAdded=Math.max(0,rollK*(ship.motion.roll/TAU)**2-dryMassKg*rollRg2);
  return {rows,skin,designM3,dryMassKg,waterplaneM2,sectionVolume,cgZ,cgY,pitchK,rollK,pitchRg2,rollRg2,
    heaveAdded:Math.max(0,hm-dryMassKg),pitchAdded,rollAdded,
    dragPerArea:2*ship.motion.damping*Math.sqrt(Math.max(hm,dryMassKg)*seaDensity*gravity*waterplaneM2)/waterplaneM2};
}
function floatHull(boat,sections,mass,dt,sinH,cosH,sameHull,sailMoment,linePitch,lineRoll,verticalLoad){
  // Drift first so samples and contact events refer to the rendered end pose.
  boat.y+=boat.vy*dt; boat.pitch+=boat.pv*dt; boat.roll+=boat.rv*dt;
  const h=sections.hydro, ship=boat.ship;
  const sp=Math.sin(boat.pitch),cp=Math.cos(boat.pitch),sr=Math.sin(boat.roll),cr=Math.cos(boat.roll);
  const vertical=cp*cr, dryTime=boat.airTime, invStep=sameHull&&dt>0?1/dt:0;
  let volume=0,lift=0,pitchMoment=0,rollMoment=0;
  let hitWeight=0,hitX=0,hitZ=0,hitY=0,hitSide=0,hitSpeed=0;
  const entering=sameHull && (dryTime>=.05 || boat.reentryAge>=0);
  boat.sectionWet.fill(0);
  function addWater(row,col,depth,middle,sea,waterVelocity,surfaceY){
    if(depth<=0) return;
    const displaced=col.area*depth;
    volume+=displaced; boat.sectionWet[row.index]+=displaced;
    // Virtual work of a world-up force for Ry(heading) Rx(pitch) Rz(roll).
    const armP=-cp*(row.z-h.cgZ)-sp*(sr*col.x+cr*(middle-h.cgY));
    const armR=cp*(cr*col.x-sr*(middle-h.cgY));
    const closing=waterVelocity-boat.vy-armP*boat.pv-armR*boat.rv;
    const immersed=smooth(0,.54*ship.depth,depth);
    const drag=h.dragPerArea*immersed*closing;
    const impact=.52*seaDensity*smooth(0,.12*ship.depth,depth)*
      (1-smooth(.28*ship.depth,.92*ship.depth,depth))*Math.max(0,closing)**2;
    const force=seaDensity*gravity*displaced+col.area*(drag+impact);
    lift+=force; pitchMoment+=armP*force; rollMoment+=armR*force;
    if(entering && impact>0){
      const w=col.area*impact;
      hitWeight+=w; hitSide+=w*col.x; hitY+=w*sea; hitSpeed+=w*closing;
      hitX+=w*(cr*col.x-sr*surfaceY);
      hitZ+=w*(cp*row.z+sp*(sr*col.x+cr*surfaceY));
    }
  }
  for(const row of h.rows){
    // Sample the displaced sea beneath both sides of this tilted section.
    const half=row.support, rz=cp*row.z, dx=cr*half, dz=sp*sr*half;
    const midX=boat.x+sinH*rz, midZ=boat.z+cosH*rz;
    const offX=cosH*dx+sinH*dz, offZ=-sinH*dx+cosH*dz;
    const port=Waves.height(midX+offX,midZ+offZ),star=Waves.height(midX-offX,midZ-offZ);
    const portV=clamp((port-row.port)*invStep,-20,20),starV=clamp((star-row.star)*invStep,-20,20);
    row.port=port; row.star=star; row.portV=portV; row.starV=starV;
    if(row.section>=0){
      const i=row.section, mean=(port+star)*.5;
      if(i<3){boat.hullSea[i*2]=port; boat.hullSea[i*2+1]=star;}
      if(i===0){boat.bowWater[0]=port;boat.bowWater[1]=star;boat.hb=mean;}
      if(i===2) boat.hs=mean;
    }
    for(const col of row.columns){
      const across=.5+.5*col.x/half;
      const sea=lerp(star,port,across), base=boat.y+cp*sr*col.x-sp*row.z;
      const reach=Math.abs(vertical)>.00001 ? (sea-base)/vertical : ((sea>=base)===(vertical>=0)?col.top:col.bottom);
      const cut=clamp(reach,col.bottom,col.top);
      const depth=vertical>=0 ? cut-col.bottom : col.top-cut;
      const middle=vertical>=0 ? col.bottom+.5*depth : col.top-.5*depth;
      addWater(row,col,depth,middle,sea,lerp(starV,portV,across),cut);
    }
  }
  if(volume<.035*h.designM3){
    // Near departure or first impact, sample the actual rotated skin and deck
    // at both ends of each column. The sailing grid can miss the last touch
    // on a pointed stem, a heeled rail or a short crest under the keel.
    volume=lift=pitchMoment=rollMoment=hitWeight=hitX=hitZ=hitSide=hitY=hitSpeed=0;
    boat.sectionWet.fill(0);
    for(const row of h.skin){
      const n=row.nearest;
      for(const col of row.columns){
        const bx=cr*col.x-sr*col.bottom,bz=cp*row.z+sp*(sr*col.x+cr*col.bottom);
        const wx=boat.x+cosH*bx+sinH*bz,wz=boat.z-sinH*bx+cosH*bz;
        const sea0=Waves.height(wx,wz), localHeight=col.top-col.bottom;
        const gap0=boat.y+cp*sr*col.x-sp*row.z+vertical*col.bottom-sea0;
        const dx=-sr*localHeight,dz=sp*cr*localHeight;
        const sea1=localHeight>0 ? Waves.height(wx+cosH*dx+sinH*dz,wz-sinH*dx+cosH*dz) : sea0;
        const gap1=gap0+vertical*localHeight+sea0-sea1;
        if(gap0>=0 && gap1>=0) continue;
        const fromBottom=gap0<=gap1;
        const fraction=Math.max(gap0,gap1)<=0 ? 1 : -Math.min(gap0,gap1)/Math.abs(gap1-gap0);
        const depth=localHeight>0 ? fraction*localHeight : Math.min(col.edgeDepth,-gap0);
        const cut=fromBottom?col.bottom+depth:col.top-depth;
        const middle=fromBottom?col.bottom+depth*.5:col.top-depth*.5;
        const sea=lerp(sea0,sea1,fromBottom?fraction:1-fraction);
        const across=.5+.5*col.x/n.support;
        addWater(row,col,depth,middle,sea,lerp(n.starV,n.portV,across),cut);
      }
    }
  }
  const wet=clamp(volume/h.designM3,0,1.5);
  for(let i=0;i<3;i++) boat.sectionWet[i]=clamp(boat.sectionWet[i]/h.sectionVolume[i],0,1);
  boat.displacedM3=volume; boat.waterborne=volume>0;
  boat.entryImpact=0;
  // A transom corner brushing spray has very little momentum to transfer.
  // Keep the first contact briefly armed until a finite footprint takes load.
  boat.reentryAge=entering && boat.waterborne ? Math.max(0,boat.reentryAge)+dt : -1;
  if(boat.reentryAge>=0 && wet>=.018 && hitWeight>0){
    const entry=hitSpeed/hitWeight;
    if(entry>.5){
      const x=hitX/hitWeight,z=hitZ/hitWeight;
      const p=boat.entryPoint;
      p.x=boat.x+cosH*x+sinH*z;p.z=boat.z-sinH*x+cosH*z;p.y=hitY/hitWeight;
      p.side=clamp(hitSide/hitWeight/(ship.hullOffset+ship.beam*.5),-1,1);p.entry=entry;
      boat.entryImpact=clamp(.42*(entry-.35)*Math.sqrt(mass/h.dryMassKg),0,3);
    }
    boat.reentryAge=-1;
  }
  if(boat.reentryAge>.4) boat.reentryAge=-1;
  boat.airTime=boat.waterborne?0:(sameHull?dryTime:0)+dt;
  // With the keel clear there is no buoyant righting moment. The canvas
  // still feels the wind, and the exposed hull has air drag during flight.
  const airDrag=.5*1.225*h.waterplaneM2*(1-Math.min(1,wet))*boat.vy*Math.abs(boat.vy);
  boat.vy+=(lift-mass*gravity+h.dryMassKg*verticalLoad-airDrag)/(mass+h.heaveAdded*wet)*dt;
  const trim=-.018*smooth(0,ship.hullSpeed,boat.u)*Math.min(1,wet);
  boat.pv+=(pitchMoment+h.pitchK*Math.sin(linePitch+trim))/(mass*h.pitchRg2+h.pitchAdded*wet)*dt;
  // Sail pressure acts at its own centre of effort. A wide twin hull has
  // greater righting leverage without increasing the force from its sails.
  const rollDrag=seaDensity*volume*(ship.hullOffset+.5*ship.beam)**2*
    (1.5*Math.abs(boat.rv)+1.4*sr*sr)*boat.rv;
  boat.rv+=(rollMoment-rollDrag+(h.rollK*Math.sin(lineRoll)-sailMoment)*cr)/(mass*h.rollRg2+h.rollAdded*wet)*dt;
  boat.waterShip=ship;
}
// Bow, midships and stern also measure the wash. Two extra sections keep a
// narrow passing crest from lifting the full length of a long hull.
const waterplanes=new Map();
function initializeWaterplanes(){
  for(const ship of FLEET){
  const sections = [.45, 0, -.45, .225, -.225].map(station => {
    const z = ship.length * station, halfBeam = fleetHalfBeam(ship, z);
    return {z, support: ship.hullOffset || halfBeam * .60, edge: ship.hullOffset + halfBeam * .80,
      draft: -HULL.keel(7 * station) * ship.depth, weight: halfBeam * (Math.abs(station) === .45 ? .1625 : .225)};
  });
  // Weighted best-fit plane through the actual sea heights. A narrow bow
  // contributes less rolling moment than the beamier midships section.
  const sum = sections.reduce((total, s) => total + s.weight, 0);
  const centre = sections.reduce((total, s) => total + s.weight * s.z, 0) / sum;
  const pitchMoment = sections.reduce((total, s) => total + s.weight * (s.z - centre) ** 2, 0);
  const rollMoment = sections.reduce((total, s) => total + s.weight * s.support ** 2, 0);
  for (const s of sections) {
    s.pitchWeight = s.weight * (s.z - centre) / pitchMoment;
    s.rollWeight = .5 * s.weight * s.support / rollMoment;
  }
  // For horizontal pressure and crossflow integrate three wetted sections.
  // Their centroids lie inside the end probes. In twin hulls each strip
  // covers two narrow floats separated by open water.
  let volume=0, firstMoment=0;
  for(let i=0;i<3;i++){
    const s=sections[i], centre=i===1?0:i===0?.3625:-.3625;
    s.flowZ=centre*ship.length;
    s.halfSpan=(i===1?.225:.1375)*ship.length;
    s.halfBeam=fleetHalfBeam(ship,s.flowZ);
    s.flowDraft=Math.max(.10,-HULL.keel(7*centre)*ship.depth+ship.loadDraft);
    s.massFraction=s.halfSpan*s.halfBeam*s.flowDraft;
    volume+=s.massFraction; firstMoment+=s.massFraction*s.flowZ;
  }
  for(let i=0;i<3;i++){
    const s=sections[i];
    s.massFraction/=volume;
    s.flowArm=s.flowZ-firstMoment/volume;
  }
  sections.hydro=hullHydrostatics(ship,sections);
    waterplanes.set(ship,sections);
  }
}

// sin(x)/x is the mean phase factor over a section. It attenuates ripples
// smaller than the footprint, including crests between the two floats.
function meanWavePhase(x) {
  return Math.abs(x)<.001 ? 1-x*x/6 : Math.sin(x)/x;
}
function sampleHullFlow(state, sections, sinH, cosH) {
  const flow=state.waterFlow, accel=state.waterAcceleration;
  flow.fill(0); accel.fill(0);
  let waveResistance=0;
  const count=Waves.surge?NW:SURGE_WAVE;
  for(let i=0;i<count;i++){
    const a=Waves.A[i]*Waves.nearBand[i];
    if(a<.00001) continue;
    const d=Waves.dir[i], k=Waves.k[i], omega=Waves.om[i];
    const side=d[0]*cosH-d[1]*sinH, fore=d[0]*sinH+d[1]*cosH;
    const phase=k*(d[0]*state.x+d[1]*state.z)+Waves.ph[i];
    const across=k*side, along=k*fore;
    const twins=state.ship.hullOffset?Math.cos(across*state.ship.hullOffset):1;
    // Linear deep-water kinematics. Velocity is in phase with elevation;
    // the horizontal pressure gradient leads it by a quarter cycle.
    for(let j=0;j<3;j++){
      const s=sections[j], theta=phase+along*s.flowZ;
      const depth=k*s.flowDraft;
      const depthMean=depth<.001?1-.5*depth:-Math.expm1(-depth)/depth;
      const speed=a*omega*depthMean*twins*meanWavePhase(along*s.halfSpan)*meanWavePhase(across*s.halfBeam);
      const velocity=speed*Math.sin(theta), acceleration=-speed*omega*Math.cos(theta);
      flow[2*j]+=side*velocity; flow[2*j+1]+=fore*velocity;
      accel[2*j]+=side*acceleration; accel[2*j+1]+=fore*acceleration;
    }
    const encounter=1-(state.u*along+state.v*across)/omega;
    waveResistance+=.22*k*a*a*(.15+.85*fore*fore)*Math.min(4,encounter*encounter);
  }
  return waveResistance;
}
function keelDraft(ship) { return 1.3*ship.depth+ship.loadDraft; }
function keelContact(x, z, sinH, cosH, ship, sections, extraDraft=0) {
  const draft = keelDraft(ship)+extraDraft, wx = x + Waves.originX, wz = z + Waves.originZ;
  let floor = -draft, contact = null;
  for (const I of Islands.active) {
    const dx = wx - I.x, dz = wz - I.z, reach = I.R * 1.6 + ship.length;
    if (dx * dx + dz * dz > reach * reach) continue;
    for (let i=0;i<3;i++) {
      const section=sections[i];
      for (let side = -1; side <= 1; side += 2) {
        const rx = sinH * section.z + cosH * side * section.edge;
        const rz = cosH * section.z - sinH * side * section.edge;
        const h = islHeightJ(I, dx + rx, dz + rz);
        if (h <= -draft) continue;
        if (!contact || h > floor + .0001) {
          floor = h; contact = {I, rx, rz, count: 1};
        } else if (I === contact.I && Math.abs(h - floor) <= .0001) {
          // Both bows of a catamaran can touch the same contour together.
          floor = Math.max(floor, h); contact.rx += rx; contact.rz += rz; contact.count++;
        }
      }
    }
  }
  if (!contact) return null;
  const {I, count} = contact, rx = contact.rx / count, rz = contact.rz / count;
  const lx = wx - I.x + rx, lz = wz - I.z + rz;
  const gx = islHeightJ(I, lx + .5, lz) - islHeightJ(I, lx - .5, lz);
  const gz = islHeightJ(I, lx, lz + .5) - islHeightJ(I, lx, lz - .5);
  const slope = Math.max(Math.hypot(gx, gz), .001);
  return {nx: gx / slope, nz: gz / slope, lever: (rz * gx - rx * gz) / slope, depth: (floor + draft) / slope, burial: floor + draft};
}
const Boat = {
  ship: null, yard: 0,
  x: 0, z: 0, y: 0, vy: 0, heading: 0, u: 0, v: 0, speed: 0, yawRate: 0, pitch: 0, pv: 0, roll: 0, rv: 0,
  sheet: 0.7, area: 1, spill: 0, rudder: 0, boom: 0.6, jib: 0.4, billow: 0, luff: 0, jibBillow: 0, jibLuff: 0,
  airRig: null, sailLoadRevision: 0, lee: 1, aws: 0, awa: 0, alpha: 0,
  get sailLoads() { return this.airRig?.loads; },
  heel: 0, trimErr: 0, ideal: 0, wet: 0, slamCD: 0, drive: 0, autoTrim: false, ground: 0, gybe: 0,
  massKg: 0,
  hullSea: new Float32Array(6), hullWash: new Float32Array(5*4),
  waterFlow: new Float64Array(6), waterAcceleration: new Float64Array(6), sectionWet: [1,1,1],
  waterShip: null, displacedM3: 0, waterborne: false, airTime: 0, reentryAge: -1,
  entryImpact: 0, entryPoint: {x:0,y:0,z:0,side:0,entry:0},
  bowArmed: false, bowHit: {strength: 0, side: 0, entry: 0, x: 0, y: 0, z: 0},
  bowWater: [0,0], bowWet: [1,1], bowEntry: [0,0], bowImmersion: [0,0],
  model: M4.ident(), inv: M4.ident(), hb: 0, hs: 0, tw: [0, 0], apparent: [0, 0], twFrom: 0,
  get backing() { return this.u < -.1; },
  castOff(bearing) {
    this.heading=-bearing*radiansPerDegree; this.u=1; this.v=0; this.yawRate=0; this.rudder=0;
  },
  fwd() { return [Math.sin(this.heading), Math.cos(this.heading)]; },
  update(dt, input, W, gust, helmDt=dt) {
    const f = this.fwd(), sx = [Math.cos(this.heading), -Math.sin(this.heading)]; // sx = port (+x local)
    // wind (air velocity)
    const wa = Waves.windAng + gust.dir, ws = W.wind * gust.k;
    const tw = [Math.sin(wa) * ws, Math.cos(wa) * ws]; this.tw = tw;
    const ap = this.apparent; // air velocity relative to the hull, port and forward in m/s
    ap[0] = tw[0] * sx[0] + tw[1] * sx[1] - this.v;
    ap[1] = tw[0] * f[0] + tw[1] * f[1] - this.u;
    const aws = this.aws = Math.hypot(ap[0], ap[1]);
    const uF = [ap[0] / (aws || 1), ap[1] / (aws || 1)];
    const awa = this.awa = aws ? Math.atan2(Math.abs(ap[0]), -ap[1]) : 0;
    if (Math.abs(ap[0]) > .14) {
      const newLee = Math.sign(ap[0]);
      if (newLee !== this.lee && ap[1] > .6 && this.area > .1) this.gybe = 1;
      this.lee = newLee;
    }
    const lee = this.lee, ship = this.ship, fit=Shipyard.fit(ship.id), anchored=!!Anchorage.point;
    const sections = waterplanes.get(ship), sameHull = this.waterShip === ship;
    const waterKg = VoyageSurvival.flood*sections.hydro.dryMassKg*.30;
    const cargoKg = Freight.cargoKg+waterKg;
    const massKg = this.massKg = sections.hydro.dryMassKg + cargoKg;
    // Horizontal force coefficients are calibrated at the design displacement.
    const massRatio = sections.hydro.dryMassKg / massKg;
    // controls
    this.sheet = clamp(this.sheet + input.sheet * helmDt * 0.55, 0.14, 1.45);
    this.ideal = clamp(ship.squareRig ? awa * .62 - .38 : awa - .34, .14, 1.45);
    if (this.autoTrim) this.sheet += (this.ideal - this.sheet) * (1 - Math.exp(-dt * 1.5));
    this.area = anchored ? 0 : clamp(this.area + input.sail * helmDt * keyHalyard.rate, 0, 1);
    // boom: pushed to leeward, limited by sheet and by the wind itself
    // Ease from the belayed sheet mark. Keep the jib drawing through the puff.
    // On square rigs the crew works the course clewlines, with a longer haul.
    const spillTarget = input.spill ? 1 : 0;
    const spillRate = ship.squareRig ? (input.spill ? .52 : .36)/Math.sqrt(ship.inertia) : input.spill ? 3 : 1.25;
    this.spill += clamp(spillTarget-this.spill, -dt*spillRate, dt*spillRate);
    const workingSheet = ship.squareRig ? this.sheet : lerp(this.sheet,1.57,this.spill);
    const bFree = Math.min(workingSheet, Math.max(awa - 0.02, 0.0));
    const bT = -lee * bFree;
    const swing = Math.abs(bT - this.boom) > 0.6;
    this.boom += (bT - this.boom) * (1 - Math.exp(-dt * (swing ? 2.6 : 4)));
    const jT = -lee * Math.min(this.sheet * 0.72, Math.max(awa - 0.05, 0), 0.85);
    this.jib += (jT - this.jib) * (1 - Math.exp(-dt * 3));
    if(ship.squareRig) {
      const tack=smooth(.014,.10,Math.abs(uF[0]));
      const yard=lee*tack*clamp(Math.PI/2-bFree,0,1.04);
      this.yard+=(yard-this.yard)*-Math.expm1(-dt*1.9);
    }
    const rigForce=sailForces(this,vessel.sails,tw[0]*sx[0]+tw[1]*sx[1],tw[0]*f[0]+tw[1]*f[1],dt,vessel.flexMasts);
    const windage=.0011*aws*aws;
    const propulsion=(1+.12*fit.rig)*(1-.003*Math.max(0,70-fit.condition));
    const Fx=rigForce.side+windage*uF[0], Fz=rigForce.drive*propulsion+windage*uF[1];
    const heel=1.02*Math.tanh(.27*ship.heel*rigForce.heel/1.02);
    this.heel=Math.abs(heel); this.drive=Fz;
    const trimDelta=this.sheet-this.ideal;
    this.trimErr=this.area<.02||aws<.35?0:trimDelta<-.22?-1:trimDelta>.20&&this.alpha<.19?1:0;
    const towing=Fishing.phase==='fight' && Fishing.fightClass!=='small';
    let lineSide=0, lineFore=0, lineYaw=0, lineRoll=0, linePitch=0, lineDown=0;
    if (towing) {
      const grip=FishingStation.grip;
      const horizontal=Math.sqrt(Math.max(0,1-Fishing.lineSlope**2));
      const bearing=Fishing.angle-this.heading;
      const breadth=ship.beam+2*ship.hullOffset;
      const displacement=(ship.length/7)**1.45*(breadth/2.24)**.65;
      const pull=(.75+6.2*(1-Math.exp(-(Fishing.catchFish.weight-12)/85)))*Fishing.towLoad/displacement;
      lineSide=pull*horizontal*Math.sin(bearing); lineFore=pull*horizontal*Math.cos(bearing);
      lineDown=pull*Fishing.lineSlope;
      const armY=grip[1]-this.y;
      const armX=(grip[0]-this.x)*sx[0]+(grip[2]-this.z)*sx[1];
      const armZ=(grip[0]-this.x)*f[0]+(grip[2]-this.z)*f[1];
      // The keel resists spinning while the hull is pulled broadside.
      lineYaw=armZ*lineSide-armX*lineFore-this.yawRate*ship.length**2*(.11+.035*Math.abs(this.v));
      lineRoll=-.70*Math.tanh((armY*lineSide+armX*lineDown)*.23*ship.heel/breadth);
      linePitch=.27*Math.tanh((armY*lineFore+armZ*lineDown)*.45/ship.length);
    }
    const waveResistance=sampleHullFlow(this,sections,f[0],f[1]);
    const flow=this.waterFlow, accel=this.waterAcceleration;
    // The stern moves sideways as the hull yaws. Water pressure normal to the
    // blade both turns the boat and takes speed off when the helm is put over.
    this.rudder += (input.steer * .6 - this.rudder) * (1 - Math.exp(-dt * 4));
    const lever = .44 * ship.length, breadth = ship.beam + 2 * ship.hullOffset;
    const yawInertia = (ship.length ** 2 + breadth ** 2) / 12;
    const sternSide = this.v - lever * this.yawRate - flow[4];
    const sternAhead = this.u - flow[5];
    const rs = Math.sin(this.rudder), rc = Math.cos(this.rudder);
    const bladeWet=sameHull?this.sectionWet[2]:1;
    const rudderLoad = -.19 * ship.helm * (1 + .22 * fit.helm) * bladeWet * Math.hypot(sternAhead, sternSide) * (sternAhead * rs + sternSide * rc);
    const rudderSide = rudderLoad * rc;
    // Waterline drag rises sharply above each hull's displacement speed.
    const u = this.u, hullSpeed=ship.hullSpeed*(1+.05*fit.rig);
    let drag=0, surge=0, sway=0, waterMoment=0, meanAhead=0, wetHull=0;
    for(let i=0;i<3;i++){
      const s=sections[i], w=s.massFraction, wet=sameHull?this.sectionWet[i]:1, ahead=u-flow[2*i+1];
      wetHull+=w*wet; meanAhead+=w*flow[2*i+1];
      const lateral=this.v+this.yawRate*s.flowArm-flow[2*i];
      // First-order pressure integrates over the mean displaced volume.
      // Drag acts on the actually wetted section and opposes relative slip.
      surge+=w*wet*.78*accel[2*i+1];
      const crossforce=wet*(.56*accel[2*i]-(.58+.40*Math.abs(lateral)/s.flowDraft)*lateral/ship.inertia);
      sway+=w*crossforce;
      waterMoment+=w*s.flowArm*crossforce;
      drag+=w*wet*(.055*ahead*Math.abs(ahead)+(.015+waveResistance)*ahead+
               .55*Math.max(0,ahead-hullSpeed)**2);
    }
    // Manual headway assist keeps a little steerage directly into wind.
    // Request pace from true wind, and force from speed through the water.
    // The sails already contribute Fz. Rudder drag and cargo still act.
    let aheadForce=0;
    if (input.ahead && wetHull>0 && !input.spill) {
      const following=.5+.5*(tw[0]*f[0]+tw[1]*f[1])/Math.max(ws,.01);
      const windLoad=-Math.expm1(-.38*ws);
      const pace=hullSpeed*(.44+windLoad*(.17+1.24*following));
      const demand=(pace-(u-meanAhead))*1.2+drag-Fz;
      aheadForce=clamp(demand,0,1.8*Math.sqrt(ship.inertia))*Math.min(wetHull,1)*(1-this.spill);
    }
    this.u += massRatio*((Fz + aheadForce + lineFore + rudderLoad * rs - drag) / ship.inertia + surge) * dt;
    this.u = lerp(this.u, meanAhead+clamp(this.u-meanAhead,-1.2,8), Math.min(1,wetHull));
    // The keel's lift acts near midships; the two ends can meet entirely
    // different crossflows when a crest strikes the quarter.
    const keelAhead=u-flow[3], keelSide=(this.v-flow[2])*(sameHull?this.sectionWet[1]:1);
    this.v += massRatio*((Fx*.55+lineSide+rudderSide-keelSide*(.32+2.4*Math.min(Math.abs(keelAhead),3)))/ship.inertia+sway)*dt;
    const rigMoment=rigForce.yaw;
    const weatherMoment = -.13 * wetHull * heel * Math.abs(heel) * Math.max(u, 0) ** 2;
    const yawDamping = wetHull*(.21+.20*Math.abs(keelAhead)+.08*lever*Math.abs(this.yawRate))*this.yawRate;
    this.yawRate += massRatio*(((rigMoment+weatherMoment+lineYaw-lever*rudderSide)/yawInertia-yawDamping)/ship.inertia+
                     waterMoment/yawInertia)*dt;
    // Hold the starting mooring while the sea and the hull continue moving.
    const moored=!underway || HomeBay.held || (!anchored && !towing && (Fishing.phase!=='off' || FogVoyage.holding));
    if (anchored) Anchorage.restrain(this,dt,f[0],f[1]);
    if (moored) { this.u = 0; this.v = 0; this.yawRate = 0; }
    // Preserve earth-frame momentum through the turn. The keel then arrests
    // the lateral slip and gradually bends the track into the new heading.
    this.heading += this.yawRate * dt;
    const sinH = Math.sin(this.heading), cosH = Math.cos(this.heading);
    let vx = f[0] * this.u + sx[0] * this.v, vz = f[1] * this.u + sx[1] * this.v;
    let nx = this.x + vx * dt, nz = this.z + vz * dt;
    this.ground = Math.max(0, this.ground - dt);
    // A grounding correction can carry a hull into the adjacent quay. Test
    // its fenders against that corrected position, even on the same step.
    for(let surface=0;!moored && surface<2;surface++) {
      const hit=surface===0 ?
        keelContact(nx,nz,sinH,cosH,ship,sections,cargoKg/(seaDensity*sections.hydro.waterplaneM2)) :
        harbourContact(nx+Waves.originX,nz+Waves.originZ,sinH,cosH,ship.length*.48,sections[1].edge);
      if(!hit)continue;
      const stepReach = (Math.hypot(vx, vz) + Math.abs(this.yawRate) * ship.length + .7) * dt;
      const closing = vx * hit.nx + vz * hit.nz + this.yawRate * hit.lever;
      if (closing > 0) {
        const impulse = closing / (1 + hit.lever * hit.lever / yawInertia);
        vx -= hit.nx * impulse; vz -= hit.nz * impulse;
        this.yawRate -= hit.lever * impulse / yawInertia;
        if (this.ground <= 0 && closing > .4) {
          if (closing>1 && fit.condition>0) Shipyard.strike(ship.id,closing);
          if (Snd.ready) Snd.thud(Math.min(closing / 3, 1), Math.abs(vx*hit.nz-vz*hit.nx),
            Snd.directionPan(hit.nx, hit.nz));
          this.ground = 1.2;
        }
      }
      if(hit.burial>0) {
        // The fraction of weight borne by the bed arrests tangential slip;
        // with a level bottom the whole horizontal velocity is tangential.
        const load=clamp(hit.burial/ship.depth,0,1);
        const normalSpeed=vx*hit.nx+vz*hit.nz;
        const tx=vx-normalSpeed*hit.nx, tz=vz-normalSpeed*hit.nz;
        const drag=Math.min(1,.48*gravity*load*dt/Math.max(.001,Math.hypot(tx,tz)));
        vx-=tx*drag; vz-=tz*drag;
        this.yawRate*=Math.exp(-3*load*dt);
      }
      // A newly exchanged, larger hull can already straddle a shoal.
      // Recover steadily while allowing motion along or away from the bank.
      const correction = Math.min(hit.depth, stepReach);
      nx -= hit.nx * correction; nz -= hit.nz * correction;
    }
    if (towing) Fishing.towedMetres+=Math.hypot(nx-this.x,nz-this.z);
    this.x = nx; this.z = nz;
    this.u = vx * sinH + vz * cosH; this.v = vx * cosH - vz * sinH;
    this.speed = this.u;

    const rigLever=this.airRig.height/ship.inertia;
    const maxHeelLever=.17*ship.beam+.25*ship.hullOffset;
    const sailMoment=sections.hydro.dryMassKg*gravity*maxHeelLever*
      Math.tanh(rigForce.heel*rigLever/(gravity*maxHeelLever));
    floatHull(this,sections,massKg,dt,sinH,cosH,sameHull,sailMoment,linePitch,lineRoll,rigForce.vertical/ship.inertia-lineDown);
    const invStep=sameHull&&dt>0 ? 1/dt : 0;
    let alongSlope=0,crossSlope=0;
    for(const row of sections.hydro.rows){
      if(row.section<0) continue;
      const s=sections[row.section];
      alongSlope+=.5*(row.port+row.star)*s.pitchWeight;
      crossSlope+=(row.port-row.star)*s.rollWeight;
    }
    // Waterline height uses the same pitch/roll order as the rendered hull.
    // The two floats can enter different crests even when their mean is flat.
    const bow = sections[0], bowY = this.y - Math.sin(this.pitch) * bow.z;
    const bowHeel = Math.cos(this.pitch) * Math.sin(this.roll) * bow.support;
    const previousDepth = (this.bowImmersion[0] + this.bowImmersion[1]) * .5;
    for (let i = 0; i < 2; i++) {
      const immersion = this.bowWater[i] - (bowY + (i === 0 ? bowHeel : -bowHeel));
      const wet = this.waterborne ? smooth(-bow.draft, -.88 * bow.draft, immersion) : 0;
      this.bowEntry[i] = Math.max(0,(immersion-this.bowImmersion[i])*invStep)*wet;
      this.bowWet[i] = wet; this.bowImmersion[i] = immersion;
    }
    const [port, starboard] = this.bowImmersion, depth = (port + starboard) * .5;
    // A rail can dip from heel alone. A deck-breaking impact needs the bow
    // to enter a rising crest, and a new trough before it can strike again.
    const flooded = depth + Math.min(Math.abs(port - starboard) * .23, .22 * ship.depth) - .15 * ship.depth;
    if (!sameHull) { this.slamCD = 0; this.bowArmed = false; }
    if (flooded < -.07 * ship.depth) this.bowArmed = true;
    this.slamCD = Math.max(0, this.slamCD - dt);
    let slamI = 0;
    if (sameHull && this.waterborne && this.bowArmed && this.slamCD === 0 && flooded > .015 * ship.depth) {
      const [portRate, starRate] = this.bowEntry;
      const entry = (depth-previousDepth)*invStep + .20*Math.abs(portRate-starRate);
      const headSea = smooth(.012, .18, alongSlope) * clamp(alongSlope / Math.max(.04, Math.hypot(alongSlope, crossSlope)), 0, 1);
      if (entry > lerp(.96, .68, headSea)) {
        slamI = clamp(((entry - .32) * (.70 + .58 * headSea) + .62 * flooded) *
          (1 + .055 * Math.max(this.u, 0) * headSea), .12, 3);
        const bias = clamp((port - starboard) / (.46 * ship.depth) + .14 * (portRate - starRate), -1, 1);
        const half = bias < 0 ? -1 : 1;
        const side = ship.hullOffset ? half * Math.max(.04, Math.abs(bias)) : bias;
        const offset = (ship.hullOffset ? half : side) * bow.support;
        Object.assign(this.bowHit, {strength: slamI, side, entry,
          x: this.x + sinH * bow.z + cosH * offset, z: this.z + cosH * bow.z - sinH * offset,
          y: lerp(this.bowWater[1], this.bowWater[0], .5 + .5 * offset / bow.support)});
        this.bowArmed = false; this.slamCD = .40;
      }
    }
    this.wet = clamp(this.wet + W.rain * .8 * dt - dt * .03, 0, 1);
    this.model = M4.trs([this.x, this.y, this.z], this.heading, this.pitch, this.roll);
    this.inv = M4.inv(this.model);
    DeckWash.update(this,dt,W.wind);
    // The buoyancy probes already have water height and vertical velocity.
    // Keep the highest soaked fibres longer than the free film draining below.
    for(const row of sections.hydro.rows){
      if(row.section<0) continue;
      const section=sections[row.section];
      const mid=(row.port+row.star)*.5-this.y-this.model[9]*row.z;
      const across=(row.port-row.star)*.5*section.edge/row.support-this.model[1]*section.edge;
      const station=Math.round(2+2*row.z/sections[0].z);
      const bowWeight=Math.max(0,row.z/sections[0].z), rail=fleetDeck(ship,row.z)+.08;
      for(let side=0;side<2;side++){
        const sign=side?-1:1, index=4*station+2*side;
        const water=(mid+sign*across)/Math.max(.28,this.model[5]);
        // A rising crest and the head of water at a moving bow throw wash
        // above the still waterline. An airborne hull receives no spray.
        const closing=(side?row.starV:row.portV)-this.vy+this.pv*row.z-sign*this.rv*section.edge;
        const head=(.62*Math.max(0,closing)**2+.32*bowWeight*Math.max(0,this.u)**2)/(2*gravity);
        const splash=this.waterborne?smooth(-section.draft,0,water)*Math.min(.62*ship.depth,head):0;
        const level=clamp(water+splash,-ship.depth,rail);
        const wash=this.hullWash;
        wash[index]=sameHull?Math.max(level,wash[index]-dt*(.008+.0012*W.wind)):level;
        wash[index+1]=sameHull?Math.max(level,wash[index+1]-dt*(.058+.016*ship.depth)):level;
      }
    }
    return slamI;
  }
};

/* ============================================================
   life: spray, flying fish, fish schools, seabirds, whales
   ============================================================ */
const SPRAY_N = 2400;
const Spray = {
  p: new Float32Array(SPRAY_N * 4), sz: new Float32Array(SPRAY_N).fill(0.15), v: new Float32Array(SPRAY_N * 3), life: new Float32Array(SPRAY_N), g: new Float32Array(SPRAY_N), next: 0, mesh: null,
  // The newest emissions form a circular span. Short-lived drops can expire
  // inside it while an older drop is still airborne.
  pointSpan: 0, pointsDirty: false,
  get firstPoint() { return (this.next - this.pointSpan + SPRAY_N) % SPRAY_N; },
  sheets: new Float32Array(64 * 16), sheetCount: 0, sheetVAO: null, sheetBuffer: null,
  deckBursts: [],
  bowClock: new Float32Array(4), bowShip: null,
  init() {
    this.mesh = makeVAO([{ loc: 0, size: 4, data: this.p, usage: gl.DYNAMIC_DRAW },
      { loc: 1, size: 1, data: this.sz, usage: gl.DYNAMIC_DRAW }, { loc: 2, size: 3, data: this.v, usage: gl.DYNAMIC_DRAW }]);
    this.sheetVAO = gl.createVertexArray(); this.sheetBuffer = gl.createBuffer();
    gl.bindVertexArray(this.sheetVAO); gl.bindBuffer(gl.ARRAY_BUFFER, this.sheetBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, this.sheets.byteLength, gl.DYNAMIC_DRAW);
    for (let i = 0; i < 4; i++) {
      gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 64, i * 16);
      gl.vertexAttribDivisor(i, 1);
    }
    gl.bindVertexArray(null);
  },
  bow(dt, slam) {
    const ship = Boat.ship, m = Boat.model;
    if (this.bowShip !== ship) {
      this.bowShip = ship; this.sheetCount = 0; this.deckBursts.length = 0; this.bowClock.set([.68, .17, .37, .84]);
      bowHead.fill(0);
      for (let i = 0; i < SPRAY_N; i++) if (this.sz[i] < 0) this.p[i * 4 + 3] = 0;
      this.pointsDirty = true;
    }
    if (!Boat.waterborne) { bowHead.fill(0); return; }
    const f = Boat.fwd(), fore = waterplanes.get(ship)[0].z, water=Boat.waterFlow;
    const shoulderZ=.32*ship.length, shoulderX=ship.hullOffset || .66*fleetHalfBeam(ship,shoulderZ);
    const shoulderKeel=HULL.keel(7*shoulderZ/ship.length)*ship.depth;
    const headLimit=.13+.12*ship.beam+.095*ship.depth;
    // Approximate the entry tangent by a secant of the actual hull. The
    // normal component of the relative water velocity supplies the bow head.
    const entrySlope=(fleetHalfBeam(ship,fore-.025*ship.length)-fleetHalfBeam(ship,fore+.025*ship.length))/(.05*ship.length);
    const normalScale=1/Math.hypot(1,entrySlope);
    const contactBeam=.66*fleetHalfBeam(ship,fore);
    const crossSpeed=Boat.v+Boat.yawRate*fore-water[0];
    const lanes = ship.hullOffset ? 4 : 2;
    let shoulderWet=0;
    for (let lane = 0; lane < lanes; lane++) {
      // Port and starboard of a monohull, or outside and inside of each float.
      const sensor = ship.hullOffset ? lane >> 1 : lane, half = sensor ? -1 : 1;
      const inner = ship.hullOffset && (lane % 2 === 1), side = inner ? -half : half;
      const wet = Boat.bowWet[sensor], entry = Math.max(0, Boat.bowEntry[sensor]);
      if(!inner){
        const localWater=hullWaterlineAt(m,half*shoulderX,shoulderZ).localY;
        shoulderWet=smooth(-.04*ship.depth,.19*ship.depth,localWater-shoulderKeel);
      }
      const across=half*ship.hullOffset+side*contactBeam;
      const forward=Boat.u-Boat.yawRate*across-water[1];
      const closing=Math.max(0,(entrySlope*forward+side*crossSpeed)*normalScale);
      const pressure=(Math.max(wet,.89*shoulderWet)*closing*closing + wet*entry*entry)/(2*9.81);
      const head=bowHead[lane]=-headLimit*Math.expm1(-pressure/headLimit);
      const run = smooth(.22, 2.2, closing) * wet;
      const impact = smooth(.55, 3.8, entry) * wet;
      const strength = Math.max(run, impact);
      if (strength < .035) continue;
      this.bowClock[lane] += dt * (2.0 + 10 * strength) * (inner ? .72 : 1);
      const strike = slam > 0 && impact > .12;
      if (!strike && this.bowClock[lane] < 1) continue;
      this.bowClock[lane] = strike ? 0 : this.bowClock[lane] % 1;

      const z = fore - ship.length * (.017 + voyageRandom() * .051), center = half * ship.hullOffset;
      const station = z * 7 / ship.length, keel = HULL.keel(station) * ship.depth;
      const deck = fleetDeck(ship, z), beam = fleetHalfBeam(ship, z);
      // Intersect the heeled hull section with the sampled fore waterplane.
      const nearX = center + side * beam * .8;
      const foreY = (Boat.bowWater[sensor] - m[13] - m[1] * nearX - m[9] * z) / m[5];
      const {waterY,localY}=hullWaterlineAt(m,nearX,z,foreY);
      const section = Math.pow(clamp((localY - keel) / (deck - keel), 0, 1), 1 / .85);
      if (section < .01) continue;
      const x = center + side * (beam * Math.pow(section * (2 - section), .30) + .018 + .26 * head);
      const root = M4.xform(m, [x, localY, z]);
      // Resolve small crests at the actual shoulder, aft of the entry sensor.
      root[1] = waterY + .91 * head + .045;
      const flare = Math.min(1.4, ship.beam / ship.length * 3.3);
      const outward = (.65 + .49 * closing + 1.12 * impact) * (.65 + .48 * flare) * (inner ? .63 : 1);
      const upward = (1.16 + .48 * Math.min(closing, 4) + 2.15 * impact + (strike ? .6 : 0)) * (.86 + .18 * flare);
      const span = ship.length * (.088 + .046 * strength);
      // The detached sheet starts in the incident water and retains part
      // of the hull's impulse. Droplets inherit that same departure velocity.
      const retained=water[1]+.43*forward, lateral=water[0]+.32*crossSpeed;
      const widening = (fleetHalfBeam(ship,z-span)-beam)*.78;
      if (this.sheetCount < this.sheets.length / 16) {
        this.sheets.set([root[0],root[1],root[2],side, f[0],f[1],retained,lateral,
          outward,upward,span,widening,
          0,clamp(.21*upward+.10,.32,1.16),voyageRandom()*TAU,strength], this.sheetCount++ * 16);
      }
      // Each peeled ligament produces a small family of drops sharing a departure point and momentum.
      const bundles=Math.round(1+2*run+3*impact+(strike?2:0));
      for (let j=0;j<bundles;j++) {
        const start=voyageRandom(), lift=.61+.55*voyageRandom(), fan=outward*(.68+.73*voyageRandom());
        const count=3+Math.floor(3*voyageRandom());
        for (let i=0;i<count;i++) {
          const mist=i===0 && (impact>.12 || j===0), along=clamp(start+(voyageRandom()-.5)*.15,0,1);
          const h=side*(along*widening+.018+.065*voyageRandom()), runout=along*span;
          const pos=[root[0]-f[0]*runout+f[1]*h,root[1]+.02,root[2]-f[1]*runout-f[0]*h];
          const drift=lateral+side*fan*(.87+.26*voyageRandom()), vy=upward*lift*(.77+.42*voyageRandom());
          const size=mist ? .18+.11*voyageRandom() : (.014+.039*voyageRandom()**2)*(1+.38*impact);
          this.emit(pos,[f[0]*retained+f[1]*drift,vy,f[1]*retained-f[0]*drift],
            .22,.18*vy+(mist ? .27 : .14),mist ? .43 : 1,-size);
        }
      }
    }
  },
  reentry(hit) {
    const ship = Boat.ship, f = Boat.fwd();
    const volumeScale = Math.cbrt(Boat.massKg / seaDensity);
    const span = Math.min(.22 * ship.length, .75 * volumeScale);
    const surge = .24 * Boat.u + .76 * Boat.waterFlow[1];
    const sway = .24 * Boat.v + .76 * Boat.waterFlow[0];
    const strength = smooth(0, 3, hit.strength);
    // The contact patch grows along the landing station. The first immersed side throws the wider fan.
    for (const side of [-1, 1]) {
      const bias = 1 + .35 * side * hit.side;
      const fan = Math.min(8, hit.entry * .86) * bias, lift = Math.min(7, hit.entry * .72) * Math.sqrt(bias);
      const sx = hit.x + f[0]*span*.5, sz = hit.z + f[1]*span*.5;
      if (this.sheetCount < this.sheets.length / 16) {
        this.sheets.set([sx,hit.y+.03,sz,side, f[0],f[1],surge,sway, fan,lift,span,0,
          0,clamp(2*lift/9.81,.18,1.4),voyageRandom()*TAU,.24+.76*strength],this.sheetCount++*16);
      }
      const drops = Math.round(clamp(span * (2 + hit.entry), 4, 96) * bias);
      for (let j = 0; j < drops; j++) {
        const along = (voyageRandom()-.5)*span;
        const drift = sway + side*fan*(.45+.8*voyageRandom()), vy = lift*(.5+.7*voyageRandom());
        const fore = surge + (voyageRandom()-.5)*.65*fan;
        this.emit([hit.x+f[0]*along,hit.y+.035,hit.z+f[1]*along],
          [f[0]*fore+f[1]*drift,vy,f[1]*fore-f[0]*drift],.15,.10+2*vy/9.81,1,-(.022+.05*voyageRandom()));
      }
    }
  },
  overBow(hit) {
    const m = Boat.model, ship = Boat.ship;
    const pos = [hit.x, hit.y, hit.z], local = M4.xform(Boat.inv, pos);
    const f = Boat.fwd(), seed = (S.simT * .737) % 32;
    const surge=Boat.u-Boat.yawRate*local[0], sway=Boat.v+Boat.yawRate*local[2];
    const waterSurge=Boat.waterFlow[1]-surge, waterSway=Boat.waterFlow[0]-sway;
    if (this.deckBursts.length === 6) this.deckBursts.shift();
    this.deckBursts.push({
      ship, born: S.simT, origin: [...pos, seed], shape: [ship.length, ship.beam, ship.depth, ship.hullOffset],
      side: [m[0], m[1], m[2], local[0]], fore: [m[8], m[9], m[10], local[2]],
      velocity: [f[0]*surge+f[1]*sway, clamp(Boat.vy,-2,2)*.35, f[1]*surge-f[0]*sway],
      slip: [f[0]*waterSurge+f[1]*waterSway, f[1]*waterSurge-f[0]*waterSway],
      waterY: [Boat.bowWater[1], Boat.bowWater[0]], air: [Boat.tw[0], 0, Boat.tw[1]], hit: [0, hit.strength, hit.side, hit.entry],
      drops: Math.round(65 + 185 * Math.sqrt(hit.strength))
    });
  },
  drawOverBow(ambient, direct) {
    while (this.deckBursts.length && S.simT-this.deckBursts[0].born>1.95) this.deckBursts.shift();
    if (!this.deckBursts.length) return;
    const P = PR.overBow, view = Cam.view;
    gl.useProgram(P.p); gl.bindVertexArray(emptyVAO);
    setU(P, 'uVP', Cam.vp); setU(P, 'uInvBoat', Boat.inv);
    setU(P, 'uPlatform', vessel.sprayPlatform || [0,0,0,0]); setU(P, 'uAftTaper', Boat.ship.sternTaper); setU(P,'uWaistRise',Boat.ship.waistRise || 0);
    setU(P, 'uRight', [view[0],view[4],view[8]]); setU(P, 'uUp', [view[1],view[5],view[9]]);
    setU(P, 'uFoam', ambient); setU(P, 'uDirect', direct); setU(P, 'uEye', Cam.pos);
    setU(P, 'uKeyDir', Sky.moonCol[0]>Sky.sunCol[0]?Sky.moonDir:Sky.sunDir);
    setU(P, 'uCloudBase', Sky.cloudBase); gl.uniform1i(P.u.uSkyReflection,4);
    setU(P, 'uWater', mix3(scale3(Sky.ambTop,.26), Weather.cur.water, .32));
    for (const burst of this.deckBursts) {
      if (burst.ship !== Boat.ship) continue;
      burst.hit[0] = S.simT - burst.born;
      setU(P, 'uOrigin', burst.origin); setU(P, 'uShape', burst.shape); setU(P, 'uHit', burst.hit);
      setU(P, 'uSide', burst.side); setU(P, 'uFore', burst.fore);
      setU(P, 'uSlip', burst.slip);
      setU(P, 'uAir', burst.air); setU(P, 'uVelocity', burst.velocity); setU(P, 'uWaterY', burst.waterY);
      gl.drawArrays(gl.TRIANGLES, 0, BOW_SHEET_VERTS + burst.drops * 6);
    }
  },
  emit(pos, vel, spread, life, g = 1, size = 0.15) {
    const i = this.next; this.sz[i] = size; this.next = (this.next + 1) % SPRAY_N;
    this.pointSpan = Math.min(this.pointSpan + 1, SPRAY_N);
    this.pointsDirty = true;
    this.p.set([pos[0], pos[1], pos[2], 1], i * 4);
    this.v[i * 3] = vel[0] + (voyageRandom() - .5) * spread; this.v[i * 3 + 1] = vel[1] + (voyageRandom() - .5) * spread * 0.6; this.v[i * 3 + 2] = vel[2] + (voyageRandom() - .5) * spread;
    this.life[i] = life * (0.7 + voyageRandom() * 0.6); this.g[i] = g;
  },
  update(dt, wind) {
    for (let i = this.sheetCount - 1; i >= 0; i--) {
      const a = i * 16; this.sheets[a + 12] += dt;
      if (this.sheets[a + 12] >= this.sheets[a + 13]) {
        const last = --this.sheetCount * 16;
        this.sheets.copyWithin(a, last, last + 16);
      }
    }
    if (!this.pointSpan) return;
    this.pointsDirty = true;
    const end = this.firstPoint + this.pointSpan;
    for (let slot = this.firstPoint; slot < end; slot++) {
      const i = slot < SPRAY_N ? slot : slot - SPRAY_N;
      if (this.p[i * 4 + 3] <= 0) continue;
      const g = this.g[i];
      this.v[i * 3 + 1] -= 9.81 * g * dt;
      const dr = g < 0.5 ? 1.2 : 0.5;
      this.v[i * 3] += (wind[0] - this.v[i * 3]) * dt * dr; this.v[i * 3 + 2] += (wind[1] - this.v[i * 3 + 2]) * dt * dr;
      if (g < 0.5) this.v[i * 3 + 1] *= 1 - dt * 1.2;
      this.p[i * 4] += this.v[i * 3] * dt; this.p[i * 4 + 1] += this.v[i * 3 + 1] * dt; this.p[i * 4 + 2] += this.v[i * 3 + 2] * dt;
      this.p[i * 4 + 3] = Math.max(0, this.p[i * 4 + 3] - dt / this.life[i]);
    }
    while (this.pointSpan && this.p[this.firstPoint * 4 + 3] <= 0) this.pointSpan--;
  },
  shift(dx, dz) {
    this.pointsDirty = true;
    for (let i = 0; i < SPRAY_N; i++) { this.p[i * 4] -= dx; this.p[i * 4 + 2] -= dz; }
    for (let i = 0; i < this.sheetCount; i++) { this.sheets[i * 16] -= dx; this.sheets[i * 16 + 2] -= dz; }
    for (const burst of this.deckBursts) { burst.origin[0] -= dx; burst.origin[2] -= dz; }
  }
};
function splash(x, z, n, up, spread, life, size = 0.15, school = null) {
  const h = Waves.height(x, z);
  if (Snd.ready) Snd.ripple(x, h, z, spread, up, school);
  for (let i = 0; i < n; i++) Spray.emit([x + (voyageRandom() - .5) * spread, h, z + (voyageRandom() - .5) * spread], [0, up * (0.5 + voyageRandom()), 0], spread, life, 1, size * (0.6 + voyageRandom() * 0.8));
}

export { Boat, SPRAY_N, Spray, initializeWaterplanes, keelDraft, measureCanvas, seaDensity, splash, waterplanes };
