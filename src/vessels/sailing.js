import { Activity } from '../voyage/activity.js';
import { M4, TAU, clamp, lerp, mix3, scale3, smooth } from '../core/math.js';
import { State, bindTexture, draw, fullscreen, setU } from '../render/gpu.js';
import { NW, SURGE_WAVE } from '../shaders/sky.js';
import { Foam } from '../world/foam.js';
import { bowHead } from '../shaders/ocean.js';
import { CLAW_OPENING } from '../shaders/vessels.js';
import { BOW_SHEET_VERTS } from '../shaders/weather.js';
import { Waves } from '../world/waves.js';
import { Sky } from '../world/sky.js';
import { hullData } from './hull-data.js';
import { hullWaterlineAt } from './geometry.js';
import { floatHull, gravity, keelDraft, sampleHullFlow, seaDensity, waterplanes } from './hull-dynamics.js';
import { shipFit, sailArea } from './shipyard.js';
import { Weather } from '../world/weather.js';
import { Islands, islHeightJ } from '../world/coastlines.js';
import { harbourContact } from '../world/landmarks.js';
import { dagonFootContact } from '../world/dagon-foot.js';
import { DeckWash } from './deck-wash.js';
import { RigStrain } from './rig-strain.js';
import { PR } from '../render/programs.js';
import { vessel } from '../render/scene-resources.js';
import { reflectionTex } from '../render/static-targets.js';
import { Cam } from '../voyage/camera.js';
import { Boat, maxBrace, stayAngle, yardAngle } from './boat-state.js';
import { crewSheets } from './crew-sheets.js';
import { S, underway } from '../voyage/state.js';
import { voyageRandom } from '../core/voyage-seed.js';
import { Snd, Fishing, Freight, FogVoyage, Anchorage, VoyageSurvival, HomeBay, keyHalyard, FishingStation, strikeGrounding } from '../voyage/aboard.js';

/* ---------------- Boat: sail aerodynamics + hull hydrodynamics ---------------- */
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
    const yaw=square?yardAngle(boat,s):stays?stayAngle(boat,s):boat.boom;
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
      // A braced yard presents an inclined foil to the apparent wind.
      // Project lift and drag along the yard as well as normal to the cloth.
      // Running square or taken aback the canvas acts as a drag plate.
      const braced=inc>0 ? smooth(.35,.85,Math.abs(yardAngle(boat,s)))*(1-smooth(.50,.90,angle)) : 0;
      const [lift,drag]=sailCoef(angle);
      normal=lerp(1.6*inc*Math.abs(inc),lift*Math.abs(chord)+drag*inc,braced);
      tangent=lerp(.035*chord,drag*chord-lift*inc*Math.sign(chord),braced);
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
// The strike timer is for damage and sound. Even a slow drift can leave the
// keel resting on sand without a strike. Follow the downslope normal until
// there is room under the whole hull, including the stern after a swing.
function pushOff(boat,hit,dt,pushing) {
  if (hit && !boat.shoal) boat.shoal={time:0,clear:0};
  const pole=boat.shoal;
  if (!pole) return;
  if (hit) {
    pole.clear=0;
    pole.nx=hit.nx; pole.nz=hit.nz;
  } else if (pole.clear>=Math.max(6,boat.ship.length*.8)) {
    boat.shoal=null;
    return;
  }
  pole.working=pushing;
  if (!pushing) return;
  if (Snd.ready && pole.time%1.6<dt) {
    const pan=Snd.directionPan(pole.nx,pole.nz);
    Snd.thud(.26,hit ? 2.3 : .5,pan);
  }
  pole.time+=dt;
}

function updateBoat(boat, dt, input, W, gust, helmDt=dt, harbourCircuit=false, observer=false) {
  const f = boat.fwd(), sx = [Math.cos(boat.heading), -Math.sin(boat.heading)]; // sx = port (+x local)
  // wind (air velocity)
  const wa = Waves.windAng + gust.dir, ws = W.wind * gust.k;
  const tw = [Math.sin(wa) * ws, Math.cos(wa) * ws]; boat.tw = tw;
  const ap = boat.apparent; // air velocity relative to the hull, port and forward in m/s
  ap[0] = tw[0] * sx[0] + tw[1] * sx[1] - boat.v;
  ap[1] = tw[0] * f[0] + tw[1] * f[1] - boat.u;
  const aws = boat.aws = Math.hypot(ap[0], ap[1]);
  const uF = [ap[0] / (aws || 1), ap[1] / (aws || 1)];
  const awa = boat.awa = aws ? Math.atan2(Math.abs(ap[0]), -ap[1]) : 0;
  if (Math.abs(ap[0]) > .14) {
    const newLee = Math.sign(ap[0]);
    if (newLee !== boat.lee && ap[1] > .6 && boat.area > .1) boat.gybe = 1;
    boat.lee = newLee;
  }
  const lee = boat.lee, ship = boat.ship, fit=shipFit(ship.id), anchored=!!Anchorage.point;
  const sections = waterplanes.get(ship), sameHull = boat.waterShip === ship;
  const waterKg = VoyageSurvival.flood*sections.hydro.dryMassKg*.30;
  const cargoKg = Freight.cargoKg+waterKg;
  const massKg = boat.massKg = sections.hydro.dryMassKg + cargoKg;
  // Horizontal force coefficients are calibrated at the design displacement.
  const massRatio = sections.hydro.dryMassKg / massKg;
  // controls
  boat.sheet = clamp(boat.sheet + input.sheet * helmDt * 0.55, 0.14, 1.45);
  // While boxing off, a held order is a request to turn the bow. Reverse
  // the helm with the flow at the blade, keeping the backed sail on one side.
  const helm=input.boxOff && boat.u<boat.waterFlow[5] ? -input.steer : input.steer;
  const {turn, letRun} = crewSheets(boat, awa, helm);
  // Once the yards are braced to their stops, hauling harder only
  // flattens the jib. Give its sheet enough travel for the lift peak.
  const sheet = ship.squareRig ? Math.max(awa * .62 - .38, Math.min(Math.PI/2-maxBrace, awa-.34)) : awa-.34;
  boat.ideal = lerp(clamp(sheet, .14, 1.45), 1.45, letRun);
  if (boat.autoTrim) boat.sheet += (boat.ideal - boat.sheet) * (1 - Math.exp(-dt * 1.5));
  boat.area = anchored ? 0 : clamp(boat.area + input.sail * helmDt * keyHalyard.rate, 0, 1);
  // boom: pushed to leeward, limited by sheet and by the wind itself
  // Ease from the belayed sheet mark. Keep the jib drawing through the puff.
  // On square rigs the crew works the course clewlines, with a longer haul.
  const spillTarget = input.spill ? 1 : 0;
  const spillRate = ship.squareRig ? (input.spill ? .52 : .36)/Math.sqrt(ship.inertia) : input.spill ? 3 : 1.25;
  boat.spill += clamp(spillTarget-boat.spill, -dt*spillRate, dt*spillRate);
  const workingSheet = ship.squareRig ? boat.sheet : lerp(boat.sheet,1.57,boat.spill);
  // The crew hauls in as the backed sail fills on its new side.
  const reach=input.boxOff ? Math.min(boat.ideal,workingSheet) : workingSheet;
  const bFree = Math.min(reach, Math.max(awa - 0.02, 0.0));
  // A boom held aback on one side turns the bow toward the other.
  const backedBoom=input.boxOff ? Math.PI/2 : Math.min(workingSheet,1);
  const bT = boat.aback ? -turn * backedBoom : -lee * bFree;
  const swing = Math.abs(bT - boat.boom) > 0.6;
  boat.boom += (bT - boat.boom) * (1 - Math.exp(-dt * (swing ? 2.6 : 4)));
  // Hold the headsails across the wind while easing the mizzen opposite.
  // On a shoal the keel cannot pivot freely. Keep the yards opposed to
  // gather sternway off the bank before bracing round for the turn.
  const boxing = boat.aback && ship.squareRig && !boat.ground;
  const jibSheet = ship.squareRig && boat.autoTrim && !boat.aback ? awa-.34 : boat.sheet*.72;
  const jT = boxing ? turn * Math.min(.45, boat.sheet * .72) : -lee * clamp(jibSheet, 0, Math.min(Math.max(awa-.05,0),.85));
  boat.jib += (jT - boat.jib) * (1 - Math.exp(-dt * 3));
  if(ship.squareRig) {
    const tack=smooth(.014,.10,Math.abs(uF[0]));
    boat.backMizzen += ((boxing ? -turn * Math.min(workingSheet, 1) : 0) - boat.backMizzen) * -Math.expm1(-dt * 3);
    // As the bow falls off, brace the head yards further round and square the
    // after yards to keep the pressure on opposite sides of the hull.
    const backed = Math.PI / 2 - 1;
    const yard = boat.aback ? turn * Math.max(0, backed - (boxing ? .4 * awa : 0))
      : lee * tack * clamp(Math.PI / 2 - bFree, 0, maxBrace);
    const head = boxing ? -turn * Math.min(maxBrace, backed + .6 * awa) : boat.aback ? -yard : yard;
    const haul = -Math.expm1(-dt * 1.9);
    boat.yard += (yard - boat.yard) * haul;
    boat.headYard += (head - boat.headYard) * haul;
  }
  const rigForce=sailForces(boat,vessel.sails,tw[0]*sx[0]+tw[1]*sx[1],tw[0]*f[0]+tw[1]*f[1],dt,vessel.flexMasts);
  const windage=.0011*aws*aws;
  const propulsion=(1+.12*fit.rig)*(1-.003*Math.max(0,70-fit.condition));
  const Fx=rigForce.side+windage*uF[0], Fz=rigForce.drive*propulsion+windage*uF[1];
  const heel=1.02*Math.tanh(.27*ship.heel*rigForce.heel/1.02);
  boat.heel=Math.abs(heel); boat.drive=Fz;
  const trimDelta=boat.sheet-boat.ideal;
  boat.trimErr=boat.area<.02||aws<.35?0:trimDelta<-.22?-1:trimDelta>.20&&boat.alpha<.19?1:0;
  const towing=Activity.fishing==='fight' && Fishing.fightClass!=='small';
  let lineSide=0, lineFore=0, lineYaw=0, lineRoll=0, linePitch=0, lineDown=0;
  if (towing) {
    const grip=FishingStation.grip;
    const horizontal=Math.sqrt(Math.max(0,1-Fishing.lineSlope**2));
    const bearing=Fishing.angle-boat.heading;
    const breadth=ship.beam+2*ship.hullOffset;
    const displacement=(ship.length/7)**1.45*(breadth/2.24)**.65;
    const pull=(.75+6.2*(1-Math.exp(-(Fishing.catchFish.weight-12)/85)))*Fishing.towLoad/displacement;
    lineSide=pull*horizontal*Math.sin(bearing); lineFore=pull*horizontal*Math.cos(bearing);
    lineDown=pull*Fishing.lineSlope;
    const armY=grip[1]-boat.y;
    const armX=(grip[0]-boat.x)*sx[0]+(grip[2]-boat.z)*sx[1];
    const armZ=(grip[0]-boat.x)*f[0]+(grip[2]-boat.z)*f[1];
    // A slack line must not add to the hull's ordinary yaw damping.
    lineYaw=armZ*lineSide-armX*lineFore;
    if(pull>0) lineYaw-=boat.yawRate*ship.length**2*(.11+.035*Math.abs(boat.v));
    lineRoll=-.70*Math.tanh((armY*lineSide+armX*lineDown)*.23*ship.heel/breadth);
    linePitch=.27*Math.tanh((armY*lineFore+armZ*lineDown)*.45/ship.length);
  }
  const waveResistance=sampleHullFlow(boat,sections,f[0],f[1],Waves,Waves.surge?NW:SURGE_WAVE);
  const flow=boat.waterFlow, accel=boat.waterAcceleration;
  // The stern moves sideways as the hull yaws. Water pressure normal to the
  // blade both turns the boat and takes speed off when the helm is put over.
  // Put the tiller hard over only at anchor departure, before gathering way.
  boat.rudder += (helm * (input.boxOff ? .87 : .6) - boat.rudder) * (1 - Math.exp(-dt * 4));
  const lever = .44 * ship.length, breadth = ship.beam + 2 * ship.hullOffset;
  const yawInertia = (ship.length ** 2 + breadth ** 2) / 12;
  const sternSide = boat.v - lever * boat.yawRate - flow[4];
  const sternAhead = boat.u - flow[5];
  const rs = Math.sin(boat.rudder), rc = Math.cos(boat.rudder);
  const bladeWet=sameHull?boat.sectionWet[2]:1;
  const rudderLoad = -.19 * ship.helm * (1 + .22 * fit.helm) * bladeWet * Math.hypot(sternAhead, sternSide) * (sternAhead * rs + sternSide * rc);
  const rudderSide = rudderLoad * rc;
  // Waterline drag rises sharply above each hull's displacement speed.
  const u = boat.u, hullSpeed=ship.hullSpeed*(1+.05*fit.rig);
  let drag=0, surge=0, sway=0, waterMoment=0, meanAhead=0, wetHull=0;
  for(let i=0;i<3;i++){
    const s=sections[i], w=s.massFraction, wet=sameHull?boat.sectionWet[i]:1, ahead=u-flow[2*i+1];
    wetHull+=w*wet; meanAhead+=w*flow[2*i+1];
    const lateral=boat.v+boat.yawRate*s.flowArm-flow[2*i];
    // First-order pressure integrates over the mean displaced volume.
    // Drag acts on the actually wetted section and opposes relative slip.
    surge+=w*wet*.78*accel[2*i+1];
    const crossforce=wet*(.56*accel[2*i]-(.58+.40*Math.abs(lateral)/s.flowDraft)*lateral/ship.inertia);
    sway+=w*crossforce;
    waterMoment+=w*s.flowArm*crossforce;
    drag+=w*wet*(.055*ahead*Math.abs(ahead)+(.015+waveResistance)*ahead+
             .55*Math.max(0,ahead-hullSpeed)**2);
  }
  // Leaving the harbour circle, the pilot keeps steerage through the eye of
  // the wind for one turn. Request pace from true wind, and force from speed through the water.
  // The sails already contribute Fz. Rudder drag and cargo still act.
  let aheadForce=0;
  if (input.ahead && wetHull>0 && !input.spill) {
    const following=.5+.5*(tw[0]*f[0]+tw[1]*f[1])/Math.max(ws,.01);
    const windLoad=-Math.expm1(-.38*ws);
    const pace=hullSpeed*(.44+windLoad*(.17+1.24*following));
    const demand=(pace-(u-meanAhead))*1.2+drag-Fz;
    aheadForce=clamp(demand,0,1.8*Math.sqrt(ship.inertia))*Math.min(wetHull,1)*(1-boat.spill);
  }
  boat.u += massRatio*((Fz + aheadForce + lineFore + rudderLoad * rs - drag) / ship.inertia + surge) * dt;
  boat.u = lerp(boat.u, meanAhead+clamp(boat.u-meanAhead,-1.2,8), Math.min(1,wetHull));
  // The keel's lift acts near midships; the two ends can meet entirely
  // different crossflows when a crest strikes the quarter.
  const keelAhead=u-flow[3], keelSide=(boat.v-flow[2])*(sameHull?boat.sectionWet[1]:1);
  boat.v += massRatio*((Fx*.55+lineSide+rudderSide-keelSide*(.32+2.4*Math.min(Math.abs(keelAhead),3)))/ship.inertia+sway)*dt;
  const rigMoment=rigForce.yaw;
  const weatherMoment = -.13 * wetHull * heel * Math.abs(heel) * Math.max(u, 0) ** 2;
  const yawDamping = wetHull*(.21+.20*Math.abs(keelAhead)+.08*lever*Math.abs(boat.yawRate))*boat.yawRate;
  boat.yawRate += massRatio*(((rigMoment+weatherMoment+lineYaw-lever*rudderSide)/yawInertia-yawDamping)/ship.inertia+
                   waterMoment/yawInertia)*dt;
  // The unattended helm sails a small circle in the fair water southwest of the pier.
  // Its tangent and headway carry into free sailing, with the same rig, buoyancy and wake.
  if (harbourCircuit) {
    boat.u=1.65; boat.v=0; boat.yawRate=-boat.u/16;
  }
  const moored=(!underway && !harbourCircuit && !observer) || HomeBay.held || (!anchored && !towing && FogVoyage.holding);
  if (anchored || (boat===Boat && Anchorage.weighing)) Anchorage.restrain(boat,dt,f[0],f[1]);
  if (input.warpRate!=null) { boat.u=boat.v=0; boat.yawRate=input.warpRate; }
  if (moored) { boat.u = 0; boat.v = 0; boat.yawRate = 0; }
  // Preserve earth-frame momentum through the turn. The keel then arrests
  // the lateral slip and gradually bends the track into the new heading.
  boat.heading += boat.yawRate * dt;
  const sinH = Math.sin(boat.heading), cosH = Math.cos(boat.heading);
  let vx = f[0] * boat.u + sx[0] * boat.v, vz = f[1] * boat.u + sx[1] * boat.v;
  boat.poleOut=input.offing!=null ? S.simT : 0;
  const pole=boat.shoal;
  if (((pole && input.pole) || input.offing!=null) && !moored && !anchored) {
    // Haul on the planted pole, then recover it. Keep wind and surf acting
    // between strokes, and resolve both the shoal and pier on every substep.
    const stroke=.5-.5*Math.cos(TAU*(pole?.time ?? S.simT)/1.6);
    const dx=pole ? -pole.nx : Math.sin(input.offing);
    const dz=pole ? -pole.nz : Math.cos(input.offing);
    const pace=(.51+.72*stroke)/(1+.3*Math.min(3,Waves.Hs));
    const pull=-Math.expm1(-dt*(3+4*stroke));
    vx=lerp(vx,dx*pace,pull);
    vz=lerp(vz,dz*pace,pull);
    // Bring the bow around while pushing the stern clear of the bank.
    const angle=Math.atan2(dx,dz)-boat.heading;
    const swing=input.offing!=null ? clamp(Math.atan2(Math.sin(angle),Math.cos(angle)),-.10,.10) : 0;
    boat.yawRate=lerp(boat.yawRate,swing,pull);
  }
  let nx = boat.x + vx * dt, nz = boat.z + vz * dt;
  boat.ground = Math.max(0, boat.ground - dt);
  // Test rigid structures after grounding correction at the corrected position.
  for(let surface=0;!moored && surface<2;surface++) {
    const hit=surface===0 ?
      keelContact(nx,nz,sinH,cosH,ship,sections,cargoKg/(seaDensity*sections.hydro.waterplaneM2)) :
      harbourContact(nx+Waves.originX,nz+Waves.originZ,sinH,cosH,ship.length*.48,sections[1].edge) ??
      dagonFootContact(nx+Waves.originX,nz+Waves.originZ,sinH,cosH,ship);
    if (surface===0 && boat===Boat && !observer && underway) pushOff(boat,hit,dt,input.pole);
    if(!hit)continue;
    const stepReach = (Math.hypot(vx, vz) + Math.abs(boat.yawRate) * ship.length + .7) * dt;
    const closing = vx * hit.nx + vz * hit.nz + boat.yawRate * hit.lever;
    // A heavy sea can pound a resting keel even on a slow approach.
    const pounding=surface===0 && !observer && boat.shoal && !boat.shoal.struck && Waves.Hs>2.3;
    if (boat.ground <= 0 && (closing > .4 || pounding)) {
      const impact=pounding ? Math.max(closing,.45*Waves.Hs) : closing;
      if (impact>1 && fit.condition>0 && !observer) strikeGrounding(ship.id,impact);
      if (surface===0 && boat.shoal) boat.shoal.struck=true;
      if (Snd.ready) Snd.thud(Math.min(impact / 3, 1), Math.abs(vx*hit.nz-vz*hit.nx),
        Snd.directionPan(hit.nx, hit.nz));
      boat.ground = 1.2;
    } else if (boat.ground > 0) boat.ground = Math.max(boat.ground, 2 * dt); // still ploughing: one strike
    // A keel driven onto a sloping bed ploughs to a stop: the bed takes a share of the
    // weight as the hull rides in, and that share drags every motion, so sail or helm can
    // still work her off slowly. Only bed above the whole hull depth, and harbour
    // structures, stand as a wall the hull is pushed back from.
    const wall = surface===1 ? hit.depth : Math.max(0, hit.burial-ship.depth)*hit.depth/hit.burial;
    if (wall > 0 && closing > 0) {
      const impulse = closing / (1 + hit.lever * hit.lever / yawInertia);
      vx -= hit.nx * impulse; vz -= hit.nz * impulse;
      boat.yawRate -= hit.lever * impulse / yawInertia;
    }
    if (surface===0) {
      // The bed takes a share of her weight as the keel rides in and that share ploughs,
      // but she can still swing about the keel. Backing down the slope lifts the keel clear.
      const plough = Math.exp(-3 * Math.min(hit.burial / ship.depth, 1) * dt);
      const out = Math.min(0, vx * hit.nx + vz * hit.nz);
      vx = (vx - out * hit.nx) * plough + out * hit.nx; vz = (vz - out * hit.nz) * plough + out * hit.nz;
    }
    // A newly exchanged, larger hull can already straddle a shoal.
    // Recover steadily while allowing motion along or away from the bank.
    nx -= hit.nx * Math.min(wall, stepReach); nz -= hit.nz * Math.min(wall, stepReach);
  }
  // Report travel toward a real horizontal tow. Slack line, vertical load
  // and cross-drift do not add distance to the fishing readout.
  if (lineSide || lineFore) {
    const dx=nx-boat.x, dz=nz-boat.z;
    const side=dx*sx[0]+dz*sx[1], forward=dx*f[0]+dz*f[1];
    Fishing.towedMetres+=Math.max(0,(side*lineSide+forward*lineFore)/Math.hypot(lineSide,lineFore));
  }
  if (boat.shoal) {
    const {nx:mx,nz:mz}=boat.shoal;
    boat.shoal.clear-=mx*(nx-boat.x)+mz*(nz-boat.z);
  }
  boat.x = nx; boat.z = nz;
  boat.u = vx * sinH + vz * cosH; boat.v = vx * cosH - vz * sinH;
  boat.speed = boat.u;

  const rigLever=boat.airRig.height/ship.inertia;
  const maxHeelLever=.17*ship.beam+.25*ship.hullOffset;
  const sailMoment=sections.hydro.dryMassKg*gravity*maxHeelLever*
    Math.tanh(rigForce.heel*rigLever/(gravity*maxHeelLever));
  floatHull(boat,sections,Waves,massKg,dt,sinH,cosH,sameHull,sailMoment,linePitch,lineRoll,rigForce.vertical/ship.inertia-lineDown);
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
  const bow = sections[0], bowY = boat.y - Math.sin(boat.pitch) * bow.z;
  const bowHeel = Math.cos(boat.pitch) * Math.sin(boat.roll) * bow.support;
  const previousDepth = (boat.bowImmersion[0] + boat.bowImmersion[1]) * .5;
  for (let i = 0; i < 2; i++) {
    const immersion = boat.bowWater[i] - (bowY + (i === 0 ? bowHeel : -bowHeel));
    const wet = boat.waterborne ? smooth(-bow.draft, -.88 * bow.draft, immersion) : 0;
    boat.bowEntry[i] = Math.max(0,(immersion-boat.bowImmersion[i])*invStep)*wet;
    boat.bowWet[i] = wet; boat.bowImmersion[i] = immersion;
  }
  const [port, starboard] = boat.bowImmersion, depth = (port + starboard) * .5;
  // A rail can dip from heel alone. A deck-breaking impact needs the bow
  // to enter a rising crest, and a new trough before it can strike again.
  const flooded = depth + Math.min(Math.abs(port - starboard) * .23, .22 * ship.depth) - .15 * ship.depth;
  if (!sameHull) { boat.slamCD = 0; boat.bowArmed = false; }
  if (flooded < -.07 * ship.depth) boat.bowArmed = true;
  boat.slamCD = Math.max(0, boat.slamCD - dt);
  let slamI = 0;
  if (sameHull && boat.waterborne && boat.bowArmed && boat.slamCD === 0 && flooded > .015 * ship.depth) {
    const [portRate, starRate] = boat.bowEntry;
    const entry = (depth-previousDepth)*invStep + .20*Math.abs(portRate-starRate);
    const headSea = smooth(.012, .18, alongSlope) * clamp(alongSlope / Math.max(.04, Math.hypot(alongSlope, crossSlope)), 0, 1);
    if (entry > lerp(.96, .68, headSea)) {
      slamI = clamp(((entry - .32) * (.70 + .58 * headSea) + .62 * flooded) *
        (1 + .055 * Math.max(boat.u, 0) * headSea), .12, 3);
      const bias = clamp((port - starboard) / (.46 * ship.depth) + .14 * (portRate - starRate), -1, 1);
      const half = bias < 0 ? -1 : 1;
      const side = ship.hullOffset ? half * Math.max(.04, Math.abs(bias)) : bias;
      const offset = (ship.hullOffset ? half : side) * bow.support;
      Object.assign(boat.bowHit, {strength: slamI, side, entry,
        x: boat.x + sinH * bow.z + cosH * offset, z: boat.z + cosH * bow.z - sinH * offset,
        y: lerp(boat.bowWater[1], boat.bowWater[0], .5 + .5 * offset / bow.support)});
      boat.bowArmed = false; boat.slamCD = .40;
    }
  }
  boat.wet = clamp(boat.wet + W.rain * .8 * dt - dt * .03, 0, 1);
  boat.model = M4.trs([boat.x, boat.y, boat.z], boat.heading, boat.pitch, boat.roll);
  boat.inv = M4.inv(boat.model);
  DeckWash.update(boat,dt,W.wind);
  // The buoyancy probes already have water height and vertical velocity.
  // Keep the highest soaked fibres longer than the free film draining below.
  for(const row of sections.hydro.rows){
    if(row.section<0) continue;
    const section=sections[row.section];
    const mid=(row.port+row.star)*.5-boat.y-boat.model[9]*row.z;
    const across=(row.port-row.star)*.5*section.edge/row.support-boat.model[1]*section.edge;
    const station=Math.round(2+2*row.z/sections[0].z);
    const bowWeight=Math.max(0,row.z/sections[0].z), rail=hullData(ship).deck(row.z)+.08;
    for(let side=0;side<2;side++){
      const sign=side?-1:1, index=4*station+2*side;
      const water=(mid+sign*across)/Math.max(.28,boat.model[5]);
      // A rising crest and the head of water at a moving bow throw wash
      // above the still waterline. An airborne hull receives no spray.
      const closing=(side?row.starV:row.portV)-boat.vy+boat.pv*row.z-sign*boat.rv*section.edge;
      const head=(.62*Math.max(0,closing)**2+.32*bowWeight*Math.max(0,boat.u)**2)/(2*gravity);
      const splash=boat.waterborne?smooth(-section.draft,0,water)*Math.min(.62*ship.depth,head):0;
      const level=clamp(water+splash,-ship.depth,rail);
      const wash=boat.hullWash;
      wash[index]=sameHull?Math.max(level,wash[index]-dt*(.008+.0012*W.wind)):level;
      wash[index+1]=sameHull?Math.max(level,wash[index+1]-dt*(.058+.016*ship.depth)):level;
    }
  }
  return slamI;
}

/* ============================================================
   life: spray, flying fish, fish schools, seabirds, whales
   ============================================================ */
const SPRAY_N = 2400;
const Spray = {
  p: new Float32Array(SPRAY_N * 4), sz: new Float32Array(SPRAY_N).fill(0.15), v: new Float32Array(SPRAY_N * 3), life: new Float32Array(SPRAY_N), g: new Float32Array(SPRAY_N), next: 0,
  // The newest emissions form a circular span. Short-lived drops can expire
  // inside it while an older drop is still airborne.
  pointSpan: 0,
  get firstPoint() { return (this.next - this.pointSpan + SPRAY_N) % SPRAY_N; },
  sheets: new Float32Array(64 * 16), sheetCount: 0,
  deckBursts: [],
  landing: [0,0],
  bowClock: new Float32Array(4), bowShip: null,
  bow(dt, slam) {
    const ship = Boat.ship, m = Boat.model;
    if (this.bowShip !== ship) {
      this.bowShip = ship; this.sheetCount = 0; this.deckBursts.length = 0; this.bowClock.set([.68, .17, .37, .84]);
      bowHead.fill(0);
      for (let i = 0; i < SPRAY_N; i++) if (this.sz[i] < 0) this.p[i * 4 + 3] = 0;
    }
    if (!Boat.waterborne) { bowHead.fill(0); return; }
    const f = Boat.fwd(), fore = waterplanes.get(ship)[0].z, water=Boat.waterFlow;
    const shoulderZ=.32*ship.length, shoulderX=ship.hullOffset || .66*hullData(ship).halfBeam(shoulderZ);
    const shoulderKeel=hullData(ship).keel(shoulderZ);
    const headLimit=.13+.12*ship.beam+.095*ship.depth;
    // Approximate the entry tangent by a secant of the actual hull. The
    // normal component of the relative water velocity supplies the bow head.
    const entrySlope=(hullData(ship).halfBeam(fore-.025*ship.length)-hullData(ship).halfBeam(fore+.025*ship.length))/(.05*ship.length);
    const normalScale=1/Math.hypot(1,entrySlope);
    const contactBeam=.66*hullData(ship).halfBeam(fore);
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
      const run = smooth(.23,.86,head/(.095+.12*hullData(ship).halfBeam(0))) * wet;
      const impact = smooth(.55, 3.8, entry) * wet;
      const strength = Math.max(run, impact);
      if (strength < .035) continue;
      this.bowClock[lane] += dt * (2.0 + 10 * strength) * (inner ? .72 : 1);
      const strike = slam > 0 && impact > .12;
      if (!strike && this.bowClock[lane] < 1) continue;
      this.bowClock[lane] = strike ? 0 : this.bowClock[lane] % 1;

      const z = fore - ship.length * (.017 + voyageRandom() * .051), center = half * ship.hullOffset;
      const keel = hullData(ship).keel(z);
      const deck = hullData(ship).deck(z), beam = hullData(ship).halfBeam(z);
      // Intersect the heeled hull section with the sampled fore waterplane.
      const nearX = center + side * beam * .8;
      const foreY = (Boat.bowWater[sensor] - m[13] - m[1] * nearX - m[9] * z) / m[5];
      const {waterY,localY}=hullWaterlineAt(m,nearX,z,foreY);
      const section = Math.pow(clamp((localY - keel) / (deck - keel), 0, 1), 1 / .85);
      if (section < .01) continue;
      const x = center + side * (beam * Math.pow(section * (2 - section), .30) + .018 + .26 * head);
      const root = M4.xform(m, [x, localY, z]);
      // Resolve small crests at the actual shoulder, aft of the entry sensor.
      root[1] = waterY + .87 * head;
      const flare = Math.min(1.4, ship.beam / ship.length * 3.3);
      const outward = (.72 * closing + 1.4 * impact) * (.65 + .48 * flare) * (inner ? .63 : 1);
      const upward = (.76 * Math.sqrt(2*9.81*head) + 2.15 * impact + (strike ? .6 : 0)) * (.86 + .18 * flare);
      const span = ship.length * (.088 + .046 * strength);
      // The detached sheet starts in the incident water and retains part
      // of the hull's impulse. Droplets inherit that same departure velocity.
      const retained=water[1]+.43*forward, lateral=water[0]+.32*crossSpeed;
      const widening = (hullData(ship).halfBeam(z-span)-beam)*.78;
      if (this.sheetCount < this.sheets.length / 16) {
        this.sheets.set([root[0],root[1],root[2],side, f[0],f[1],retained,lateral,
          outward,upward,span,widening,
          0,clamp(.21*upward+.10,.26,.48),voyageRandom()*TAU,strength], this.sheetCount++ * 16);
      }
      // Each peeled ligament produces a small family of drops sharing a departure point and momentum.
      const bundles=Math.round(1+2*run+3*impact+(strike?2:0));
      for (let j=0;j<bundles;j++) {
        const start=voyageRandom(), lift=.61+.55*voyageRandom(), fan=outward*(.68+.73*voyageRandom());
        const count=3+Math.floor(3*voyageRandom());
        for (let i=0;i<count;i++) {
          const mist=i===0 && impact>.12, along=clamp(start+(voyageRandom()-.5)*.15,0,1);
          const h=side*(along*widening+.018+.065*voyageRandom()), runout=along*span;
          const pos=[root[0]-f[0]*runout+f[1]*h,root[1]+.02,root[2]-f[1]*runout-f[0]*h];
          const drift=lateral+side*fan*(.87+.26*voyageRandom()), vy=upward*lift*(.77+.42*voyageRandom());
          const size=mist ? .175+.064*voyageRandom() : (.006+.026*voyageRandom()**2)*(1+.38*impact);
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
          0,clamp(2*lift/9.81,.18,.48),voyageRandom()*TAU,.24+.76*strength],this.sheetCount++*16);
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
      drops: Math.round(115 + 320 * Math.sqrt(hit.strength))
    });
  },
  drawOverBow(ambient, direct) {
    while (this.deckBursts.length && S.simT-this.deckBursts[0].born>1.95) this.deckBursts.shift();
    if (!this.deckBursts.length) return;
    const P = PR.overBow, view = Cam.view;
    setU(P, 'uVP', Cam.vp); setU(P, 'uInvBoat', Boat.inv);
    setU(P, 'uPlatform', vessel.sprayPlatform || [0,0,0,0]); setU(P, 'uAftTaper', Boat.ship.sternTaper); setU(P,'uWaistRise',Boat.ship.waistRise || 0);
    setU(P, 'uRight', [view[0],view[4],view[8]]); setU(P, 'uUp', [view[1],view[5],view[9]]);
    setU(P, 'uFoam', ambient); setU(P, 'uDirect', direct); setU(P, 'uEye', Cam.pos);
    setU(P, 'uKeyDir', Sky.moonCol[0]>Sky.sunCol[0]?Sky.moonDir:Sky.sunDir);
    setU(P, 'uCloudBase', Sky.cloudBase); bindTexture(P, 'uSkyReflection', reflectionTex);
    setU(P, 'uWater', mix3(scale3(Sky.ambTop,.26), Weather.cur.water, .32));
    for (const burst of this.deckBursts) {
      if (burst.ship !== Boat.ship) continue;
      burst.hit[0] = S.simT - burst.born;
      setU(P, 'uOrigin', burst.origin); setU(P, 'uShape', burst.shape); setU(P, 'uHit', burst.hit);
      setU(P, 'uSide', burst.side); setU(P, 'uFore', burst.fore);
      setU(P, 'uSlip', burst.slip);
      setU(P, 'uAir', burst.air); setU(P, 'uVelocity', burst.velocity); setU(P, 'uWaterY', burst.waterY);
      draw(P, fullscreen, State.blended, 0, BOW_SHEET_VERTS + burst.drops * 6);
    }
  },
  emit(pos, vel, spread, life, g = 1, size = 0.15, random = voyageRandom) {
    const i = this.next; this.sz[i] = size; this.next = (this.next + 1) % SPRAY_N;
    this.pointSpan = Math.min(this.pointSpan + 1, SPRAY_N);
    this.p.set([pos[0], pos[1], pos[2], 1], i * 4);
    this.v[i * 3] = vel[0] + (random() - .5) * spread; this.v[i * 3 + 1] = vel[1] + (random() - .5) * spread * 0.6; this.v[i * 3 + 2] = vel[2] + (random() - .5) * spread;
    this.life[i] = life * (0.7 + random() * 0.6); this.g[i] = g;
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
      // Only the descending coarse spray rejoins the water. A droplet
      // stops drawing at the same crossing that feeds the surface film.
      if (this.sz[i]<0 && g>=.5 && this.v[i*3+1]<0) {
        const x=this.p[i*4], z=this.p[i*4+2];
        if(this.p[i*4+1]<=Waves.height(x,z,this.landing)){
          Foam.land(this.landing[0],this.landing[1],-this.sz[i]*2);
          this.p[i*4+3]=0;
          continue;
        }
      }
      this.p[i * 4 + 3] = Math.max(0, this.p[i * 4 + 3] - dt / this.life[i]);
    }
    while (this.pointSpan && this.p[this.firstPoint * 4 + 3] <= 0) this.pointSpan--;
  },
  shift(dx, dz) {
    for (let i = 0; i < SPRAY_N; i++) { this.p[i * 4] -= dx; this.p[i * 4 + 2] -= dz; }
    for (let i = 0; i < this.sheetCount; i++) { this.sheets[i * 16] -= dx; this.sheets[i * 16 + 2] -= dz; }
    for (const burst of this.deckBursts) { burst.origin[0] -= dx; burst.origin[2] -= dz; }
  }
};
function splash(x, z, n, up, spread, life, size = 0.15, school = null, random = voyageRandom) {
  const h = Waves.height(x, z);
  if (Snd.ready) Snd.ripple(x, h, z, spread, up, school);
  for (let i = 0; i < n; i++) Spray.emit([x + (random() - .5) * spread, h, z + (random() - .5) * spread], [0, up * (0.5 + random()), 0], spread, life, 1, size * (0.6 + random() * 0.8), random);
}

export { updateBoat, SPRAY_N, Spray, splash };
