import { TAU, clamp, lerp, smooth } from '../core/math.js';
import { hullData } from './hull-data.js';

/* Hull hydrostatics and wave loads. `sea` supplies the instantaneous surface:
   height(x,z,null,bands), prepareHeightBands() and per-band A, nearBand, dir, k, om, ph. */
// Longitudinal strips and vertical columns integrate the enclosed hull shell.
// Twin canoes have separate columns, so the deck between them displaces no sea.
const seaDensity = 1025, gravity = 9.81;
// A shallow wet column bears only part of the water's resistance to moving through it.
const immersion=(ship,depth)=>smooth(0,.54*ship.depth,depth);
function hullHydrostatics(ship, sections) {
  const rows=[], waterline=.02+ship.loadDraft;
  const stations=[-.5,-.45,-.3375,-.225,-.1125,0,.1125,.225,.3375,.45,.5];
  let designM3=0, waterplaneM2=0, dampedM2=0, wetLength=0, firstZ=0, firstY=0;
  for(let i=0;i<stations.length;i++){
    const fraction=stations[i], z=ship.length*fraction, half=hullData(ship).halfBeam(z);
    if(half<.0001) continue;
    const dz=ship.length*((stations[i+1]??fraction)-(stations[i-1]??fraction))*.5;
    const section=sections.findIndex(s=>Math.abs(s.z-z)<.0001);
    const index=fraction>.16?0:fraction<-.16?2:1;
    const row={z,section,index,support:ship.hullOffset||half*.60,columns:[],port:0,star:0,portV:0,starV:0,portFrom:[0,0],starFrom:[0,0]};
    const columns=ship.hullOffset?5:9;
    for(const centre of (ship.hullOffset?[-ship.hullOffset,ship.hullOffset]:[0])){
      for(let j=0;j<columns;j++){
        const offset=2*(j+.5)/columns-1;
        const s=2/Math.PI*Math.asin(Math.abs(offset)**(1/.6));
        const [x,bottom]=hullData(ship).section(centre,z,s,Math.sign(offset),0);
        const top=hullData(ship).deck(z), area=2*half*dz/columns;
        const depth=clamp(waterline-bottom,0,top-bottom), volume=area*depth;
        designM3+=volume; firstZ+=volume*z; firstY+=volume*(bottom+.5*depth);
        if(depth>0) waterplaneM2+=area;
        dampedM2+=area*immersion(ship,depth);
        row.columns.push({x,bottom,top,area});
      }
    }
    if(row.columns.some(c=>c.bottom<waterline)) wetLength+=dz;
    rows.push(row);
  }
  // Resolve grazing contact on the render mesh's 44 station spans. At other
  // displacements the cheaper strips above carry the load. A sharp stem and a
  // gunwale get their adjacent half-cell's area for a small wet wedge.
  const skin=[];
  for(let i=0;i<=44;i++){
    const z=ship.length*(i/44-.5), dz=ship.length/44*(i===0||i===44?.5:1);
    const nearest=rows.reduce((a,b)=>Math.abs(a.z-z)<=Math.abs(b.z-z)?a:b);
    const half=hullData(ship).halfBeam(z), top=hullData(ship).deck(z);
    const cellHalf=half || hullData(ship).halfBeam(z-.25*ship.length/44);
    const index=z>ship.length*.16?0:z<-.16*ship.length?2:1;
    const row={z,index,nearest,columns:[]};
    const outerBottom=hullData(ship).section(0,z,7.5/8,1,0)[1];
    for(const centre of (ship.hullOffset?[-ship.hullOffset,ship.hullOffset]:[0])){
      for(let j=-8;j<=8;j++){
        const [x,bottom]=hullData(ship).section(centre,z,Math.abs(j)/8,Math.sign(j),0);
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
  // Heave and pitch are damped by the waves the hull makes. A section of beam B and
  // mean draft T heaving at k=ω²/g sends out waves of about kB·e^(-kT) its own
  // amplitude (Haskind with the Froude–Krylov load), so the fraction of critical
  // damping is (kB/2)·e^(-2kT): about a third for these small open hulls. Twin hulls
  // far closer than a wavelength radiate in phase, so B is their combined waterplane beam.
  const k=(TAU/ship.motion.heave)**2/gravity, draft=designM3/waterplaneM2;
  const beam=waterplaneM2/wetLength, heaveDamping=k*beam/2*Math.exp(-2*k*draft);
  const pitchAdded=Math.max(0,pitchK*(ship.motion.pitch/TAU)**2-dryMassKg*pitchRg2);
  const rollAdded=Math.max(0,rollK*(ship.motion.roll/TAU)**2-dryMassKg*rollRg2);
  return {rows,skin,designM3,dryMassKg,waterplaneM2,sectionVolume,cgZ,cgY,pitchK,rollK,pitchRg2,rollRg2,
    heaveAdded:Math.max(0,hm-dryMassKg),pitchAdded,rollAdded,
    // Spread over the area that bears it at rest, so the hull floats with this damping
    // and the water it carries is pushed by the passing sea as the hull's own would be.
    dragPerArea:2*heaveDamping*Math.sqrt(Math.max(hm,dryMassKg)*seaDensity*gravity*waterplaneM2)/dampedM2,
    entrainedPerArea:Math.max(0,hm-dryMassKg)/dampedM2};
}
function floatHull(boat,sections,sea,mass,dt,sinH,cosH,sameHull,sailMoment,linePitch,lineRoll,verticalLoad,steady=1){
  // Drift first so samples and contact events refer to the rendered end pose.
  boat.y+=boat.vy*dt; boat.pitch+=boat.pv*dt; boat.roll+=boat.rv*dt;
  const h=sections.hydro, ship=boat.ship;
  const sp=Math.sin(boat.pitch),cp=Math.cos(boat.pitch),sr=Math.sin(boat.roll),cr=Math.cos(boat.roll);
  const vertical=cp*cr, dryTime=boat.airTime, invStep=sameHull&&dt>0?1/dt:0;
  let volume=0,lift=0,pitchMoment=0,rollMoment=0;
  let hitWeight=0,hitX=0,hitZ=0,hitY=0,hitSide=0,hitSpeed=0;
  const entering=sameHull && (dryTime>=.05 || boat.reentryAge>=0);
  boat.sectionWet.fill(0);
  function addWater(row,col,depth,middle,seaY,waterVelocity,waterAcceleration,surfaceY){
    if(depth<=0) return;
    const displaced=col.area*depth;
    volume+=displaced; boat.sectionWet[row.index]+=displaced;
    // Virtual work of a world-up force for Ry(heading) Rx(pitch) Rz(roll).
    const armP=-cp*(row.z-h.cgZ)-sp*(sr*col.x+cr*(middle-h.cgY));
    const armR=cp*(cr*col.x-sr*(middle-h.cgY));
    const closing=waterVelocity-boat.vy-armP*boat.pv-armR*boat.rv;
    // The hull loses its own motion to the waves it makes, and the passing sea pushes on
    // it as on the water it displaces: by that water's velocity through the damping and,
    // in heave and pitch, by its acceleration through the entrained mass (relative-motion
    // strip theory). A light open hull sheds little of its own roll, so it builds up in a
    // steep beam sea.
    const drag=h.dragPerArea*immersion(ship,depth)*(closing+(1-ship.motion.rollDamping)*armR*boat.rv);
    const carried=col.area*h.entrainedPerArea*immersion(ship,depth)*waterAcceleration;
    lift+=carried; pitchMoment+=armP*carried;
    const impact=.52*seaDensity*smooth(0,.12*ship.depth,depth)*
      (1-smooth(.28*ship.depth,.92*ship.depth,depth))*Math.max(0,closing)**2;
    const force=seaDensity*gravity*displaced+col.area*(drag+impact);
    lift+=force; pitchMoment+=armP*force; rollMoment+=armR*force;
    if(entering && impact>0){
      const w=col.area*impact;
      hitWeight+=w; hitSide+=w*col.x; hitY+=w*seaY; hitSpeed+=w*closing;
      hitX+=w*(cr*col.x-sr*surfaceY);
      hitZ+=w*(cp*row.z+sp*(sr*col.x+cr*surfaceY));
    }
  }
  const bands=sea.prepareHeightBands();
  for(const row of h.rows){
    // Sample the displaced sea beneath both sides of this tilted section.
    const half=row.support, rz=cp*row.z, dx=cr*half, dz=sp*sr*half;
    const midX=boat.x+sinH*rz, midZ=boat.z+cosH*rz;
    const offX=cosH*dx+sinH*dz, offZ=-sinH*dx+cosH*dz;
    const port=sea.height(midX+offX,midZ+offZ,row.portFrom,bands),star=sea.height(midX-offX,midZ-offZ,row.starFrom,bands);
    const portV=clamp((port-row.port)*invStep,-20,20),starV=clamp((star-row.star)*invStep,-20,20);
    row.portA=(portV-row.portV)*invStep; row.starA=(starV-row.starV)*invStep;
    row.port=port; row.star=star; row.portV=portV; row.starV=starV;
    if(row.section>=0){
      const i=row.section, mean=(port+star)*.5;
      if(i<3){boat.hullSea[i*2]=port; boat.hullSea[i*2+1]=star;}
      if(i===0){boat.hb=mean;}
      if(i===2) boat.hs=mean;
    }
    for(const col of row.columns){
      const across=.5+.5*col.x/half;
      const seaY=lerp(star,port,across), base=boat.y+cp*sr*col.x-sp*row.z;
      const reach=Math.abs(vertical)>.00001 ? (seaY-base)/vertical : ((seaY>=base)===(vertical>=0)?col.top:col.bottom);
      const cut=clamp(reach,col.bottom,col.top);
      const depth=vertical>=0 ? cut-col.bottom : col.top-cut;
      const middle=vertical>=0 ? col.bottom+.5*depth : col.top-.5*depth;
      addWater(row,col,depth,middle,seaY,lerp(starV,portV,across),lerp(row.starA,row.portA,across),cut);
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
        const sea0=sea.height(wx,wz,null,bands), localHeight=col.top-col.bottom;
        const gap0=boat.y+cp*sr*col.x-sp*row.z+vertical*col.bottom-sea0;
        const dx=-sr*localHeight,dz=sp*cr*localHeight;
        const sea1=localHeight>0 ? sea.height(wx+cosH*dx+sinH*dz,wz-sinH*dx+cosH*dz,null,bands) : sea0;
        const gap1=gap0+vertical*localHeight+sea0-sea1;
        if(gap0>=0 && gap1>=0) continue;
        const fromBottom=gap0<=gap1;
        const fraction=Math.max(gap0,gap1)<=0 ? 1 : -Math.min(gap0,gap1)/Math.abs(gap1-gap0);
        const depth=localHeight>0 ? fraction*localHeight : Math.min(col.edgeDepth,-gap0);
        const cut=fromBottom?col.bottom+depth:col.top-depth;
        const middle=fromBottom?col.bottom+depth*.5:col.top-depth*.5;
        const seaY=lerp(sea0,sea1,fromBottom?fraction:1-fraction);
        const across=.5+.5*col.x/n.support;
        addWater(row,col,depth,middle,seaY,lerp(n.starV,n.portV,across),lerp(n.starA,n.portA,across),cut);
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
  const rollDrag=steady*ship.motion.rollDamping*seaDensity*volume*(ship.hullOffset+.5*ship.beam)**2*
    (1.5*Math.abs(boat.rv)+1.4*sr*sr)*boat.rv;
  boat.rv+=(rollMoment-rollDrag+(h.rollK*Math.sin(lineRoll)-sailMoment)*cr)/(mass*h.rollRg2+h.rollAdded*wet)*dt;
  boat.waterShip=ship;
}
// Bow, midships and stern also measure the wash. Two extra sections keep a
// narrow passing crest from lifting the full length of a long hull.
const waterplanes=new Map();
function initializeWaterplanes(fleet){
  for(const ship of fleet){
  const sections = [.45, 0, -.45, .225, -.225].map(station => {
    const z = ship.length * station, halfBeam = hullData(ship).halfBeam(z);
    return {z, support: ship.hullOffset || halfBeam * .60, edge: ship.hullOffset + halfBeam * .80,
      draft: -hullData(ship).keelAtStation(station), weight: halfBeam * (Math.abs(station) === .45 ? .1625 : .225)};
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
    s.halfBeam=hullData(ship).halfBeam(s.flowZ);
    s.flowDraft=Math.max(.10,-hullData(ship).keelAtStation(centre)+ship.loadDraft);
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
function sampleHullFlow(state, sections, sinH, cosH, sea, count) {
  const flow=state.waterFlow, accel=state.waterAcceleration;
  flow.fill(0); accel.fill(0);
  let waveResistance=0;
  for(let i=0;i<count;i++){
    const a=sea.A[i]*sea.nearBand[i];
    if(a<.00001) continue;
    const d=sea.dir[i], k=sea.k[i], omega=sea.om[i];
    const side=d[0]*cosH-d[1]*sinH, fore=d[0]*sinH+d[1]*cosH;
    const phase=k*(d[0]*state.x+d[1]*state.z)+sea.ph[i];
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
// The surface's own velocity over the sea at a parcel's resting place, to port and ahead of the hull.
function surfaceFlow([x,z],bands,om,sinH,cosH,out){
  let east=0,north=0;
  for(let i=0;i<bands.length;i++){
    const band=bands[i]; if(!band.amplitude) continue;
    const speed=om[i]*Math.sin(band.k*(band.dx*x+band.dz*z)+band.phase);
    east+=band.offsetX*speed; north+=band.offsetZ*speed;
  }
  out[0]=east*cosH-north*sinH; out[1]=east*sinH+north*cosH;
}
// How hard the sea is thrown off the shell, summed along both sides of it. spray-evolve.frag.wgsl draws the white water
// from the same blow: the speed at which each plate meets water it has not yet moved.
const blow={power:0,x:0,y:0,z:0,side:0,entry:0}, portFlow=[0,0], starFlow=[0,0];
function seaOnShell(boat,{hydro:{rows}},sea,sinH,cosH){
  const {ship}=boat, hull=hullData(ship), streamSide=boat.streamAcross(), streamAhead=boat.streamAhead();
  const sp=Math.sin(boat.pitch),cp=Math.cos(boat.pitch),sr=Math.sin(boat.roll),cr=Math.cos(boat.roll);
  const lanes=ship.hullOffset ? [-ship.hullOffset,ship.hullOffset] : [0], e=.03;
  Object.assign(blow,{power:0,x:0,y:0,z:0,side:0,entry:0});
  function plate(row,z,length,mean,across,along,lane,side){
    // Where the open sea stands on this plate.
    const bottom=hull.keel(z), top=hull.deck(z);
    let y=0,x=0;
    for(let turn=0;turn<3;turn++){
      x=lane+side*hull.breadthAt(z,y);
      if(turn<2) y=clamp((mean-boat.y+sp*z+(across*cr-cp*sr)*x)/Math.max(.2,cp*cr+across*sr),bottom,top);
    }
    if(y<=bottom+.01) return;
    const flare=(hull.breadthAt(z,y+e)-hull.breadthAt(z,y-e))/(2*e), taper=(hull.breadthAt(z+e,y)-hull.breadthAt(z-e,y))/(2*e);
    const size=Math.hypot(1,flare,taper), lx=side/size, ly=-flare/size, lz=-taper/size;
    const up=sr*lx+cr*ly, nx=cr*lx-sr*ly, ny=cp*up-sp*lz, nz=sp*up+cp*lz;
    const wide=cr*x-sr*y, high=sr*x+cr*y, ahead=cp*z+sp*high, toPort=.5+.5*x/row.support;
    // The plate's velocity over the water, to port, up and ahead. The surface was sampled at a point moving with the
    // hull, so its rise also holds what the hull gained by running up the slope.
    const runSide=boat.v+boat.yawRate*z-boat.rv*high-streamSide-lerp(starFlow[0],portFlow[0],toPort);
    const runAhead=boat.u-boat.yawRate*x+boat.pv*(cp*high-sp*z)-streamAhead-lerp(starFlow[1],portFlow[1],toPort);
    const rise=boat.vy-boat.pv*ahead+boat.rv*cp*wide-lerp(row.starV,row.portV,toPort)+runSide*across+runAhead*along;
    const closing=runSide*nx+rise*ny+runAhead*nz;
    if(closing<=0) return;
    const pound=smooth(.35,1.9,-rise), plunge=Math.max(0,-rise)*smooth(0,.3,-ny);
    const run=Math.min(closing*Math.max(0,-ny)/Math.max(.3,Math.sqrt(1-ny*ny)),Math.hypot(runSide,rise,runAhead));
    const force=Math.min(12,(closing**2+.6*run**2)*lerp(.12,1,pound)+.5*plunge**2-1.6);
    if(force<=0) return;
    const power=length*force*lerp(.05,1,pound);
    blow.power+=power; blow.entry+=power*closing; blow.side+=power*side;
    blow.x+=power*wide; blow.y+=power*(boat.y+cp*high-sp*z); blow.z+=power*ahead;
  }
  for(let i=0;i<rows.length;i++){
    const row=rows[i], before=rows[Math.max(0,i-1)], after=rows[Math.min(rows.length-1,i+1)];
    const length=.5*(after.z-before.z), mean=.5*(row.port+row.star), across=(row.port-row.star)/(2*row.support*cr);
    const along=.5*(after.port+after.star-before.port-before.star)/((after.z-before.z)*cp);
    surfaceFlow(row.portFrom,sea.heightBands,sea.om,sinH,cosH,portFlow); surfaceFlow(row.starFrom,sea.heightBands,sea.om,sinH,cosH,starFlow);
    for(const lane of lanes) for(const side of [-1,1]){
      plate(row,row.z,length,mean,across,along,lane,side);
      // The entrance beside the stem, ahead of the last station.
      if(after===row) plate(row,row.z+.035*ship.length,.03*ship.length,mean+.035*ship.length*cp*along,across,along,lane,side);
    }
  }
  if(blow.power>0){
    for(const key of ['entry','side','x','y','z']) blow[key]/=blow.power;
    const {x,z}=blow;
    blow.x=boat.x+cosH*x+sinH*z; blow.z=boat.z-sinH*x+cosH*z;
  }
  return blow;
}
// A sea that stays on the shell is one strike, at the height of its blow. The next has to come up out of a lull and beat
// what is left of the last. Returns its strength, or 0.
function seaStrike(boat,sections,sea,dt,sinH,cosH,sameHull){
  const state=boat.seaBlow;
  if(!sameHull){ state.force=state.low=state.high=state.last=0; return 0; }
  const now=seaOnShell(boat,sections,sea,sinH,cosH);
  state.force+=(now.power/boat.ship.length-state.force)*-Math.expm1(-dt/.15);
  const {force}=state;
  state.last+=(.4*force-state.last)*-Math.expm1(-dt/2); state.age+=dt;
  if(force<state.low) state.low=state.high=force;
  if(force>state.high){
    state.high=force; state.age=0;
    if(now.power>0) Object.assign(boat.seaHit,{side:now.side,entry:now.entry,x:now.x,y:now.y,z:now.z});
  }
  const {high}=state, climbing=state.age<.1 && force>.85*high;
  if(climbing || high<1.4*state.last+.3 || high-state.low<Math.max(.15,.12*high)) return 0;
  state.last=high; state.low=state.high=force;
  return boat.seaHit.strength=Math.min(3,.9*Math.sqrt(high));
}
function keelDraft(ship) { return 1.3*ship.depth+ship.loadDraft; }

export { floatHull, gravity, initializeWaterplanes, keelDraft, sampleHullFlow, seaDensity, seaStrike, waterplanes };
