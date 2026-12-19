import { M4, add3, angWrap, clamp, lerp, cross3, dot3, mix3, norm3, scale3, smooth } from '../core/math.js';
import { hullData } from '../vessels/hull-data.js';
import { buildSloopGeometry } from '../vessels/sloop-geometry.js';
import { MeshGeometry } from '../vessels/mesh-geometry.js';
import { addFishingFloat } from '../vessels/parts/rod-float.js';
import { liftRig, liftRigStep, liftFloatFrame } from './rod-lift-rig.js';
import { sloopRodBrace, braceSloopRod,sloopRodArms } from './sloop-rod-brace.js';
import { buildFightingWhiting } from './sand-whiting-visual.js';
import { sampleBracedRod } from './rod-blank.js';

const minus=(a,b)=>a.map((v,i)=>v-b[i]), norm=v=>Math.hypot(...v);
const armLengthLimit=.627;
const deckPoint=[.36,.46,-2.318], windSpeed=1.32;
const moments=[0,2.465,4.1325,6.3075];
let floatVertices;
function stockFloatVertices(){
  if(!floatVertices){
    const mesh=new MeshGeometry();
    addFishingFloat(mesh);
    const vertices=new Map();
    for(let i=0;i<mesh.p.length;i+=3){
      const point=mesh.p.slice(i,i+3),key=point.map(x=>Math.round(x*1e8)).join('/');
      vertices.set(key,point);
    }
    floatVertices=[...vertices.values()];
  }
  return floatVertices;
}
const bounds=(a,b)=>[a.map((v,i)=>Math.min(v,b[i])),a.map((v,i)=>Math.max(v,b[i]))];
const overlaps=(a,b)=>a[0].every((v,i)=>v<=b[1][i] && a[1][i]>=b[0][i]);

const cellSize=.21;
const bucket=p=>p.map(v=>Math.floor(v/cellSize));
function inCells(box,run){
  const [from,to]=box.map(bucket);
  for(let x=from[0];x<=to[0];x++)for(let y=from[1];y<=to[1];y++)for(let z=from[2];z<=to[2];z++)
    run(x+(y+20)*64+(z+24)*4096);
}

function hullContacts(hull,model,rudder,boom) {
  const deck=model.attach['sloop.deck'], I=M4.ident();
  const heel=model.crewPose(rudder), crew=model.crewSpan;
  const main=[{mesh:model.hull,matrix:(i)=>i>=crew[0]&&i<crew[1]?heel:I},
    ...model.staticParts.map(part=>({mesh:part.mesh,matrix:()=>I,deck:part===deck})),
    ...model.helmParts.map(part=>({mesh:part.mesh,matrix:()=>I})),
    ...model.sails.flatMap(sail=>[sail.mesh,sail.mast.mesh.spars].map(mesh=>
      ({mesh,matrix:()=>M4.trs([0,0,sail.z],boom,0,0)})))];
  const zone=[[-.85,-.7,-3.28],[3.35,4.2,-1.52]];
  const triangles=main.flatMap(({mesh,matrix,deck:isDeck})=>{
    const faces=[];
    for(let i=0;i<mesh.p.length;i+=9) {
      const T=matrix(i/3),[a,b,c]=[0,3,6].map(k=>M4.xform(T,mesh.p.slice(i+k,i+k+3)));
      const box=bounds(a,b);
      for(let d=0;d<3;d++){
        box[0][d]=Math.min(box[0][d],c[d]); box[1][d]=Math.max(box[1][d],c[d]);
      }
      if(!overlaps(box,zone))continue;
      const e=minus(b,a),f=minus(c,a);
      const sole=isDeck && Math.abs(norm3(cross3(e,f))[1])>.85 && Math.abs(a[1]-hull.cockpit.sole(a[2]))<.005;
      faces.push({a,e,f,box,sole});
    }
    return faces;
  });
  const cells=new Map();
  for(const face of triangles)inCells(face.box,index=>{
    let bin=cells.get(index);
    if(!bin){bin=[];cells.set(index,bin);}
    bin.push(face);
  });
  return cells;
}

function contact(from,to,cells) {
  let hit=null;
  for(let i=0;i<from.length;i++) {
    const a=from[i],d=minus(to[i],a),box=bounds(a,to[i]);
    inCells(box,index=>{
      const candidates=cells.get(index);
      if(!candidates)return;
      for(const t of candidates) {
        if(!overlaps(t.box,box))continue;
        const p=cross3(d,t.f),det=dot3(t.e,p);
        if(Math.abs(det)<1e-12)continue;
        const v=minus(a,t.a),u=dot3(v,p)/det;
        if(u<0 || u>1)continue;
        const q=cross3(v,t.e),w=dot3(d,q)/det;
        if(w<0 || w+u>1)continue;
        const s=dot3(t.f,q)/det;
        if(s<0 || s>1)continue;
        // At a shared edge, an obstruction wins a simultaneous sole hit.
        if(!hit || s<hit.s-1e-7 || (Math.abs(s-hit.s)<=1e-7 && hit.sole && !t.sole))
          hit={s,sole:t.sole,point:add3(a,scale3(d,s))};
      }
    });
  }
  return hit;
}

function motionAt(path,t) {
  const next=moments.findIndex(x=>x>t),i=next<0?2:next-1;
  const span=moments[i+1]-moments[i],k=clamp((t-moments[i])/span,0,1),delta=minus(path[i+1],path[i]);
  return {pos:add3(path[i],scale3(delta,k**3*(10+k*(-15+6*k)))),
    speed:scale3(delta,30*k*k*(k-1)**2/span),acc:scale3(delta,60*k*(1-k)*(1-2*k)/span**2)};
}

// Find the real tip on the line of pull. Current bend, butt position and
// clockwise rod bearings are the same ones passed to the draw.
function tipAlong(sample,ref,axis,angles) {
  const [u,v]=[norm3(cross3(axis,[0,0,1])),norm3(cross3(axis,cross3(axis,[0,0,1])))];
  const residual=(a,b)=>{
    const delta=minus(sample(a,b).tip,ref);
    return [dot3(delta,u),dot3(delta,v)];
  };
  const a=[...angles],h=.0004;
  for(let i=0;i<12;i++) {
    const [x,y]=residual(...a);
    if(Math.hypot(x,y)<.00001)break;
    const p=residual(a[0]+h,a[1]),q=residual(a[0],a[1]+h);
    const [aa,bb,cc,dd]=[(p[0]-x)/h,(q[0]-x)/h,(p[1]-y)/h,(q[1]-y)/h];
    const det=aa*dd-bb*cc;
    if(Math.abs(det)<1e-8)break;
    a[0]-=clamp((dd*x-bb*y)/det,-.35,.35);
    a[1]-=clamp((aa*y-cc*x)/det,-.35,.35);
  }
  const rod=sample(...a),line=minus(rod.tip,ref),along=dot3(line,axis);
  return along>0 && norm(cross3(line,axis))<.01 ? {rod,along,angles:a} : null;
}

function bodySurface(lift,rig,up,time) {
  const side=norm3(cross3([0,0,1],up)),back=cross3(up,side);
  return lift.fishModels.map(model=>{
    const swim=time*7;
    model.pose(swim,.07,model.poseSurface({stamina:.12,burst:.05,tailPhase:time*8,strikeBlend:0,looseLine:0,rail:null},swim,.07));
    const p=model.mouth.positions,m=model.mouth.vertices[0]*3;
    return Array.from({length:p.length/3},(_,i)=>{
      const j=3*i;
      return rig.mouth.map((v,d)=>v+lift.size*((p[j]-p[m])*side[d]+(p[j+1]-p[m+1])*back[d]+(p[j+2]-p[m+2])*up[d]));
    });
  });
}

function tackleSurface(lift,command,rig,blank) {
  const rods=[command.grip,...Array.from({length:17},(_,i)=>M4.xform(command.model,blank.subarray(i*3,i*3+3)))];
  const eye=liftFloatFrame(rig,command.tip),r=norm3(cross3(eye.up,[0,0,1])),b=cross3(r,eye.up);
  const floatFrame=[...r,0,...eye.up,0,...b,0,...eye.centre,1];
  const hull=lift.contacts;
  const float=stockFloatVertices().map(p=>M4.xform(floatFrame,p));
  const arms=command.arms,shafts=[...rods.slice(0,-1),command.tip,rig.eye],ends=[...rods.slice(1),rig.eye,rig.mouth];
  if(arms) {
    for(let i=0;i<2;i++)if(norm(minus(arms.shoulders[i],arms.wrists[i]))>=armLengthLimit)return null;
    for(let arm=0;arm<2;arm++)for(let k=0;k<2;k++){
      const a=k?arms.elbows[arm]:arms.shoulders[arm],b=k?arms.wrists[arm]:arms.elbows[arm];
      const d=norm3(minus(b,a)),side=norm3(cross3(d,[0,0,1])),up=cross3(d,side);
      // Sweep the displayed sleeve radius too, not only its bone.
      for(let n=0;n<8;n++){
        const u=n*Math.PI*.25,radial=add3(scale3(side,Math.cos(u)),scale3(up,Math.sin(u)));
        shafts.push(add3(a,scale3(radial,.071))); ends.push(add3(b,scale3(radial,.049)));
      }
      shafts.push(a); ends.push(b);
    }
  }
  if(contact(shafts,ends,hull))return null;
  return {points:[...shafts,...ends,...float],floatFrame};
}

function calmForRodLift(boat,waveHeight,wind) {
  // This action plants the angler's feet for a short overhand transfer.
  // Allow roughly six degrees of present or near-future deck movement;
  // in choppy water the player can still use the original net.
  const deckTilt=Math.hypot(boat.pitch,boat.roll)+.72*Math.hypot(boat.pv,boat.rv);
  return boat.waterborne && !boat.ground && waveHeight<=.5 && wind<6 && deckTilt<Math.PI/30;
}

function startSloopLift({ship,bearing,position,eye,rod,water,size,weight,rodLength,boom,rudder,leader,crank}) {
  if(position[0]<1.16 || position[0]>1.43 || position[2]<-2.46 || position[2]>-1.89 ||
      position[1]-water(position)<-.20 || position[1]-water(position)>.04)return null;
  const hull=hullData(ship), path=[position,[position[0],1.16,deckPoint[2]],[deckPoint[0],1.16,deckPoint[2]],deckPoint];
  const paid=norm(minus(rod.tip,eye))+norm(minus(eye,position));
  if(paid<leader+.35 || paid>4)return null;
  return {size, rodLength, path, paid, startPaid:paid, crank, original:position, model:buildSloopGeometry(ship),
    hull, bearing, brace:sloopRodBrace(hull), rig:liftRig(position,eye,weight), leader, time:0, settled:false,
    rod, water, boom,rudder, warm:-.72, angles:[-2.407,-2.148], up:[0,1,0], air:false,
    fishModels:[buildFightingWhiting(true,true),buildFightingWhiting(false,true)]};
}

function settleOnSole(lift,dt) {
  const rest=lift.rest;
  rest.time+=dt;
  const k=smooth(0,.34,rest.time),axis=norm3(mix3(rest.up,[.12,.05,.992],k));
  // Let the body tip away from the point that really touched. Keep both
  // render profiles on the cockpit sole while the hands follow the fish.
  let mouth=add3(rest.contact,scale3(axis,rest.length));
  let rig={...lift.rig,mouth};
  const body=bodySurface(lift,rig,axis,lift.time+dt);
  let needed=-Infinity;
  for(const profile of body)for(const p of profile){
    const beam=lift.hull.halfBeam(p[2])*lift.hull.cockpit.width;
    if(Math.abs(p[0])>beam || p[2]<lift.hull.cockpit.from || p[2]>lift.hull.cockpit.to){lift.failure='floor edge';return 'blocked';}
    needed=Math.max(needed,lift.hull.cockpit.sole(p[2])-p[1]);
  }
  mouth=add3(mouth,[0,needed,0]);
  // Once the deck takes the weight, follow the rolling fish with the tip,
  // pivoting at the handle. Translating the entire rod by the mouth offset
  // instead can pull the crank beyond the second wrist.
  const rod=rest.rod,grip=rod.grip,blank=new Float32Array(51);
  const unloaded=sampleBracedRod(lift.rodLength,grip,rod.yaw,rod.pitch,rod.roll,lerp(rod.bend,-.065,k),blank);
  const shaft=minus(unloaded.tip,grip),from=norm3(shaft),span=minus(mouth,grip);
  const line=lerp(norm(minus(rod.tip,rest.mouth)),lift.paid,k);
  const along=(dot3(shaft,shaft)+dot3(span,span)-line*line)/(2*norm(span));
  if(Math.abs(along)>norm(shaft)){lift.failure='line beyond reach';return 'blocked';}
  const unit=norm3(span),across=norm3(minus(shaft,scale3(unit,dot3(unit,shaft))));
  const arm=add3(scale3(unit,along),scale3(across,Math.sqrt(dot3(shaft,shaft)-along*along)));
  const tip=add3(grip,arm),to=norm3(arm);
  const axisTurn=cross3(from,to),inv=1/(1+dot3(from,to));
  const model=rod.model.slice();
  for(let i=0;i<12;i+=4){
    const v=model.slice(i,i+3),turn=cross3(axisTurn,v);
    model.set(add3(add3(v,turn),scale3(cross3(axisTurn,turn),inv)),i);
  }

  const command={...rod,grip,tip,model,blank};
  command.arms=sloopRodArms(lift.brace,command.model,command.crank);
  if(!command.arms){lift.failure='wrist reach';return 'blocked';}
  rig={...rig,mouth,eye:mix3(mouth,tip,lift.leader/line),load:rest.load*(1-k)};
  const surfaces=body.map(profile=>profile.map(p=>add3(p,[0,needed,0])));
  const obstacleOnly=rest.obstacles;
  const tackle=tackleSurface(lift,command,rig,command.blank);
  if(!tackle || surfaces.some((pts,i)=>contact(lift.bodies[i],pts,obstacleOnly))){lift.failure='fish on sole hit obstacle';return 'blocked';}
  if(contact(lift.tackle.points,tackle.points,lift.contacts)){lift.failure='deck tackle hit obstacle';return 'blocked';}
  lift.time+=dt; lift.rig=rig; lift.up=axis; lift.command=command; lift.tackle=tackle; lift.bodies=surfaces;
  if(rest.time>=.34){
    lift.settled=true;
    return 'deck';
  }
  return 'moving';
}

function stepSloopLift(lift,dt,windingRequested) {
  if(lift.rest)return settleOnSole(lift,dt);
  const {rig,time,brace,leader}=lift;
  lift.contacts??=hullContacts(lift.hull,lift.model,lift.rudder,lift.boom);
  const ref=motionAt(lift.path,time);
  const wet=smooth(-.09,.06,lift.water(ref.pos)-ref.pos[1]),mass=rig.fishMass+.022;
  const support=add3(add3(ref.acc,[0,9.81,0]),scale3(ref.speed,(.21+.022*1.8+wet*5*rig.fishMass)/mass));
  const axis=norm3(support),force=norm(support)*mass,blank=new Float32Array(51);
  const bend=-.065-.085*force, bearing=lift.bearing;
  const sample=(yaw,pitch)=>{
    const raised=clamp(-pitch-.32,-.25,1.12);
    const side=clamp(Math.atan2(Math.sin(yaw-bearing),Math.cos(yaw-bearing))-.105,-.75,.75);
    const grip=[.87-.20*raised*Math.sin(bearing)+.09*side*Math.cos(bearing),1.53+.16*raised,
      -2.64-.20*raised*Math.cos(bearing)-.09*side*Math.sin(bearing)];
    return sampleBracedRod(lift.rodLength,grip,yaw,pitch,-.085*side,bend,blank);
  };
  const aim=tipAlong(sample,ref.pos,axis,lift.angles);
  if(!aim){lift.failure='guide direction out of reach';return 'blocked';}
  // Lower the guider while steering into the cockpit. The hands may hold
  // the line, but never pay any out during this short-rod move.
  const winding=windingRequested && ref.pos[1]<1.02 && time<moments[1];
  const wanted=aim.along-force/160;
  const paid=winding?Math.max(lift.paid-dt*windSpeed,Math.min(wanted,lift.paid)):lift.paid;
  const crank=lift.crank+(lift.startPaid-paid)*Math.PI*2*1.4;
  const command=braceSloopRod(brace,aim.rod,aim.along,force,lift.warm<0?Math.min(wanted,paid):paid,axis,crank,false,sample);
  if(command && lift.warm<0){
    const old=lift.rod, mix=smooth(-.72,0,lift.warm+dt);
    const yaw=old.yaw+angWrap(command.yaw-old.yaw)*mix;
    const pitch=old.pitch+(command.pitch-old.pitch)*mix,roll=old.roll+(command.roll-old.roll)*mix;
    const pose=sampleBracedRod(lift.rodLength,mix3(old.grip,command.grip,mix),yaw,pitch,roll,old.bend+(bend-old.bend)*mix,blank);
    Object.assign(command,pose);
    command.model=M4.trs(pose.grip,yaw,pitch,roll);
    command.arms=sloopRodArms(brace,command.model,crank);
    if(!command.arms && (lift.planted || mix>=1)){lift.failure='arms cannot reach during brace';return 'blocked';}
  }
  if(!command){lift.failure='arms cannot transfer loaded tip';return 'blocked';}
  if(lift.warm>=0)sample(command.yaw,command.pitch);
  const next={...rig};
  liftRigStep(next,command.tip,paid-leader,leader,lift.water,dt);
  const tackle=tackleSurface(lift,command,next,blank);
  const other=lift.tackle?.points;
  if(!tackle || (other?.length===tackle.points.length && contact(other,tackle.points,lift.contacts))){lift.failure='tackle hit obstacle';return 'blocked';}
  const up=norm3(mix3(lift.up,norm3(minus(next.eye,next.mouth)),-Math.expm1(-dt*7)));
  const bodies=bodySurface(lift,next,up,time+dt);
  const above=bodies.every(body=>body.every(p=>p[1]>lift.water(p)));
  const hits=lift.bodies&&bodies.map((body,i)=>contact(lift.bodies[i],body,lift.contacts));
  if(hits?.some(hit=>hit && !hit.sole)){lift.failure='fish hit obstacle';return 'blocked';}
  const landed=hits?.every(hit=>hit?.sole) && lift.air && next.mouth[0]<lift.hull.halfBeam(next.mouth[2]);
  if(hits?.some(Boolean) && !landed){lift.failure='sole contact not yet coherent';return 'blocked';}
  if(!command.arms && above){lift.failure='fish left water before both wrists held the rod';return 'blocked';}
  lift.planted ||= !!command.arms;
  lift.air ||= above;
  if(lift.warm<0)lift.warm=Math.min(0,lift.warm+dt);
  else lift.time+=dt;
  lift.angles=aim.angles; lift.rig=next; lift.up=up; lift.paid=paid;
  lift.command={...command,blank,crank,bend}; lift.tackle=tackle; lift.bodies=bodies;
  if(landed) {
    const at=hits[0].point,obstacles=new Map([...lift.contacts].map(([key,faces])=>[key,faces.filter(face=>!face.sole)]));
    lift.rest={time:0,contact:at,up:lift.up,length:norm(minus(lift.rig.mouth,at)),rod:lift.command,mouth:lift.rig.mouth,
      load:lift.rig.load,obstacles};
  }
  return time<moments.at(-1) ? 'moving' : 'blocked';
}

function lowerSloopLift(lift,dt) {
  if(!lift.command)return 'wet';
  lift.returnPose??=lift.command;
  const base=lift.returnPose;
  const mouth=lift.rig.mouth;
  const outside=mouth[0]>lift.hull.halfBeam(mouth[2])+.25;
  if(outside && mouth[1]<lift.water(mouth)-.07 &&
      lift.bodies.every(fish=>fish.every(point=>point[1]<lift.water(point))))return 'wet';
  // First lead the airborne fish over the same gunwale before bringing the
  // guide down and outward. A low guide over the cockpit would drop it on
  // deck after a cancelled lift; it may not settle or write a catch here.
  const headedOut=lift.command.tip[0]>mouth[0]+.08 && lift.rig.fishSpeed[0]>-.05;
  if(!lift.returnStage && outside && headedOut) {
    lift.returnStage=true; lift.returnPose=lift.command; lift.returnTime=0;
  }
  lift.returnTime=(lift.returnTime??0)+dt;
  const lowering=lift.returnStage, now=lift.returnPose, k=smooth(0,lowering?1.5:1.1,lift.returnTime);
  const toGrip=lowering?[.99,1.52,-2.48]:[.77,1.86,-2.55];
  // Keep the guide on whichever side of vertical the player already
  // carries it. Passing through vertical would sweep the tip inwards
  // while the fish still has inward momentum.
  const overhand=now.pitch < -Math.PI/2;
  const targetPitch=lowering?-.34:-1.22;
  const pitch=now.pitch+((overhand?-Math.PI-targetPitch:targetPitch)-now.pitch)*k;
  const yaw=now.yaw+angWrap(1.36-(overhand?Math.PI:0)-now.yaw)*k,roll=now.roll*(1-k),blank=new Float32Array(51);
  const command=sampleBracedRod(lift.rodLength,mix3(now.grip,toGrip,k),yaw,pitch,roll,-.16,blank);
  command.model=M4.trs(command.grip,yaw,pitch,roll);
  command.arms=sloopRodArms(lift.brace,command.model,base.crank);
  if(!command.arms){lift.failure='cannot lower without separating a wrist';return 'blocked';}
  command.blank=blank;command.crank=base.crank;
  const next={...lift.rig},leader=lift.leader;
  liftRigStep(next,command.tip,lift.paid-leader,leader,lift.water,dt);
  const up=norm3(mix3(lift.up,norm3(minus(next.eye,next.mouth)),-Math.expm1(-dt*7)));
  const body=bodySurface(lift,next,up,lift.time+dt);
  const tackle=tackleSurface(lift,command,next,blank);
  if(!tackle || (lift.tackle.points.length===tackle.points.length && contact(lift.tackle.points,tackle.points,lift.contacts)) ||
      body.some((pts,i)=>contact(lift.bodies[i],pts,lift.contacts))) {
    lift.failure='return arc intersects the boat';
    return 'blocked';
  }
  lift.rig=next; lift.up=up; lift.command=command; lift.tackle=tackle; lift.bodies=body; lift.time+=dt;
  if(lift.returnTime>4){lift.failure='held rod never put the fish back in water';return 'blocked';}
  return 'moving';
}

function liftedFishFrame(lift,f) {
  const up=lift.up,right=norm3(cross3([0,0,1],up)),back=cross3(up,right);
  const {mouth}=lift.rig,model=lift.fishModels[f],offset=model.mouth.vertices[0]*3;
  const scale=lift.size;
  const frame=Float32Array.from([...scale3(right,scale),0,...scale3(back,scale),0,...scale3(up,scale),0,...mouth,1]);
  const lip=M4.xdir(frame,model.mouth.positions.slice(offset,offset+3));
  for(let i=0;i<3;i++)frame[12+i]-=lip[i];
  return {frame,model};
}

export { calmForRodLift, startSloopLift, stepSloopLift, lowerSloopLift, liftedFishFrame };
