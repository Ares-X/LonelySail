import { M4, TAU, add3, angWrap, clamp, cross3, dot3, lerp, mix3, mulberry32, norm3, scale3, smooth } from '../core/math.js';
import { Boat } from '../vessels/boat-state.js';
import { Spray } from '../vessels/sailing.js';
import { vesselMesh } from '../vessels/vessel-mesh.js';
import { updateBuffer } from '../render/gpu.js';
import { RT } from '../render/targets.js';
import { S } from '../voyage/state.js';

/* From the water to the hand. A small fish comes in on the rod or in the net, and either way
   ends up held in front of the angler. Positions along the way are kept in the hull's frame. */
const minus=(a,b)=>a.map((v,i)=>v-b[i]);
const dropRandom=mulberry32(0x6e657464);

// Heaviest fish each rod will swing clear of the water, in kilograms.
export const swingLimit={shore:.9,spinning:.75,boat:2.6,surf:1.4,deep:3.2};
export const canSwing=(rodId,fish)=>fish.weight<=swingLimit[rodId] && fish.length<=.75;
/** Chance that the hook gives way between the water and the hand. */
export function swingRisk(rodId,fish,{hookWear,hookTear},sea) {
  return clamp(.015+.30*smooth(.42,1,fish.weight/swingLimit[rodId])+.45*hookWear+.50*hookTear+.10*smooth(.5,1.6,sea),0,.8);
}

/** The place in front of the angler's chest where a catch is held up, with the axes to hold it in. */
export function holdFrame(grip,bearing,length) {
  const aspect=RT.w/RT.h, narrow=1-smooth(.60,1.18,aspect);
  const fore=[Math.sin(bearing),0,Math.cos(bearing)], right=[-fore[2],0,fore[0]];
  const eye=add3(add3(grip,scale3(fore,-.90)),scale3(right,-.31+.18*narrow));
  eye[1]=grip[1]+.36;
  const reach=clamp(.30+.66*length,.40,1.06)*(1+.55*narrow);
  // The catch slip has the lower left of a wide screen. Hold the fish clear of it.
  const at=add3(add3(eye,scale3(fore,reach)),scale3(right,.085*reach*(1-narrow)));
  at[1]-=.035+.05*reach;
  return {eye,at,fore,right,reach,narrow};
}

// Bursts of kicking that come further apart as the fish tires.
function kicks(t,weight) {
  const beat=t<.9?0:Math.floor(Math.sqrt((t-.9)/.42)), since=t<.9?t:t-.9-.42*beat*beat;
  const force=1/(1+.55*beat)*lerp(1,.72,smooth(0,4,weight));
  return {force:force*smooth(0,.05,since)*Math.exp(-since*3.1),since};
}

/** Body wave of a fish in the air: [amplitude, phase] for the whole-body bend. */
export function flopStroke(t,weight,curl=0) {
  const {force,since}=kicks(t,weight);
  const strength=clamp(.62*force+curl+.022,0,.72), rate=lerp(27,15,smooth(.1,3,weight));
  // A curled fish swings about its bend, a free one about straight.
  const lean=curl/(strength||1);
  return [strength,Math.asin(clamp(lean,-1,1))+(1-lean)*.95*Math.sin(rate*since+.4)];
}

const LIFT=.60, INBOARD=1.12, IN_HAND=1.72, CAUGHT=.50;
/** Where the fish and the net are, `t` seconds after the catch is certain. */
export function heldPose(fish,start,t,{grip,bearing,swung}) {
  const frame=holdFrame(grip,bearing,fish.length), {at,fore,right,narrow}=frame, flat=fish.species.shape==='flatfish';
  const from=M4.xform(Boat.model,start.local), L=fish.length;
  const yaw=bearing+Math.PI/2, roll=flat?-1.02:.20;
  const {force}=kicks(t,fish.weight);
  // Turn the flank to the light now and then, as anyone does with a good one.
  const show=smooth(IN_HAND,IN_HAND+1,t);
  const pose={frame,yaw:yaw+show*.16*Math.sin(.62*(t-IN_HAND))+.05*force*Math.sin(31*t),
    pitch:-.035+.03*Math.sin(1.1*t)-.05*force*Math.sin(23*t),roll:roll+show*.10*Math.sin(.9*(t-IN_HAND))};
  const at1=add3(at,[0,.006*Math.sin(1.7*t)-.02*force,0]);
  if(swung){
    const k=smooth(0,CAUGHT,t), sy=Boat.heading+start.yaw;
    pose.p=mix3(from,at1,k); pose.yaw=sy+angWrap(pose.yaw-sy)*k;
    pose.pitch=lerp(start.pitch,pose.pitch,k); pose.roll=lerp(start.roll,pose.roll,k);
    pose.hands=smooth(.04,.40,t); pose.net=0; pose.held=k;
    return pose;
  }
  const net=add3(add3(at,scale3(fore,.30+.20*L)),scale3(right,.10+.06*narrow)); net[1]-=.20+.22*L;
  const up=smooth(0,LIFT,t), over=smooth(.34,INBOARD,t), take=smooth(INBOARD-.12,IN_HAND,t);
  const clear=[from[0],Math.max(from[1]+.35,net[1]+.12),from[2]];
  const carried=mix3(mix3(from,clear,up),net,over);
  pose.p=mix3(carried,at1,take); pose.p[1]+=.16*Math.sin(Math.PI*take);
  const sy=Boat.heading+start.yaw, lying=smooth(0,.6,t), bag=yaw+.55;
  const inBag=[sy+angWrap(bag-sy)*over,lerp(start.pitch,.18,lying),lerp(start.roll,flat?-.9:.85,lying)];
  pose.yaw=inBag[0]+angWrap(pose.yaw-inBag[0])*take;
  pose.pitch=lerp(inBag[1],pose.pitch,take); pose.roll=lerp(inBag[2],pose.roll,take);
  // Hands go down into the bag for it, and the empty net drops away.
  pose.hands=smooth(INBOARD-.25,INBOARD+.25,t);
  pose.net=1-smooth(INBOARD-.05,IN_HAND+.05,t); pose.curl=.42*(1-take); pose.held=take; pose.carried=carried;
  return pose;
}

/** Seconds until the fish is in the hand. */
export const swingSeconds=(from,to,weight)=>.92+.13*Math.max(0,to[1]-from[1])+.10*Math.sqrt(weight);
/** Path of the lip while the rod swings the fish in: up the line first, then inboard on its own weight. */
export function swingPath(from,to,u) {
  const e=u*u*(3-2*u), over=[lerp(from[0],to[0],.10),Math.max(to[1],from[1])+.42,lerp(from[2],to[2],.10)];
  const a=mix3(from,over,e), b=mix3(over,to,e);
  return mix3(a,b,e);
}
/** The body trails from the lip, along whatever weight it feels. */
export function swingPose(lift,t,bearing) {
  const {from,to,seconds}=lift, h=.02, at=k=>swingPath(from,to,clamp(k/seconds,0,1));
  const mouth=at(t), a=at(t-h), b=at(t+h);
  const pull=mouth.map((v,i)=>(a[i]+b[i]-2*v)/(h*h));
  const head=norm3([.55*pull[0],Math.max(2.5,9.8+.55*pull[1]),.55*pull[2]]);
  const world=M4.xdir(Boat.model,head);
  // Lie flat into the hand over the last of the swing.
  const down=smooth(.70,1,t/seconds), side=bearing+Math.PI/2;
  const dir=norm3(mix3(world,[Math.sin(side),.10,Math.cos(side)],down));
  const spin=1.9*t*(1-down);
  return {mouth:M4.xform(Boat.model,mouth),velocity:M4.xdir(Boat.model,minus(b,a).map(v=>v/(2*h))),
    yaw:Math.atan2(dir[0],dir[2]),pitch:-Math.asin(clamp(dir[1],-.9995,.9995)),roll:lerp(.35+spin,.2,down)};
}

/** Water running off the fish and the bag. */
export function shedWater(p,size,t,dt) {
  const rate=42*Math.exp(-t*1.25)*clamp(size/.35,.6,2.2)+(t<6?1.6:0);
  let n=rate*dt; n=Math.floor(n)+(dropRandom()<n%1?1:0);
  for(let i=0;i<n;i++){
    const spread=()=>(dropRandom()-.5)*.55*size;
    Spray.emit([p[0]+spread(),p[1]-.10*size-.03,p[2]+spread()],[0,-.15,0],.10,.55,1,.010+.011*dropRandom(),dropRandom);
  }
}

/* ---------------- the landing net ---------------- */
const AROUND=44, DOWN=13, RIM=[.34,.57];
const hoop=a=>[RIM[0]*Math.cos(a),.10,RIM[1]*Math.sin(a)];
/** A knotted bag on the hoop. It hangs from the rim, trails when it is moved and takes the shape of what lies in it. */
export class NetBag {
  constructor() {
    const n=(AROUND+1)*(DOWN+1), index=[], uv=new Float32Array(n*3);
    this.p=new Float32Array(n*3); this.n=new Float32Array(n*3);
    for(let j=0;j<=DOWN;j++)for(let i=0;i<=AROUND;i++){
      // The mesh pattern is laid out in metres of twine along the bag, not across the hole.
      const k=3*(j*(AROUND+1)+i), v=j/DOWN;
      uv[k]=i/AROUND*66; uv[k+1]=26*v; uv[k+2]=v;
      if(j<DOWN && i<AROUND){const a=j*(AROUND+1)+i,b=a+AROUND+1;index.push(a,b,b+1,a,b+1,a+1);}
    }
    this.mesh=vesselMesh([{loc:0,size:3,data:this.p},{loc:1,size:3,data:this.n},{loc:2,size:3,data:uv},
      {loc:3,size:1,data:new Float32Array(n).fill(5)}],new Uint16Array(index));
    this.swing=[0,0,0]; this.speed=[0,0,0]; this.last=null; this.stamp=null;
  }
  /** Follow the rim for a step. The bag lags behind and swings through. */
  step(rim,dt,wet) {
    if(!this.last || dt<=0 || Math.hypot(...minus(rim,this.last))>1){this.last=rim;this.swing.fill(0);this.speed.fill(0);return;}
    const moved=minus(rim,this.last); this.last=rim;
    const stiff=wet?16:52, damp=wet?6:3.6;
    for(let i=0;i<3;i++){
      this.swing[i]=clamp(this.swing[i]-moved[i]*(wet?1:.8),-.34,.34);
      this.speed[i]+=dt*(-stiff*this.swing[i]-damp*this.speed[i]);
      this.swing[i]+=dt*this.speed[i];
    }
  }
  /** Shape the bag in the hoop's own frame. `load` is {at,axis,half} of the fish in world space, or null. */
  shape(model,scale,load,wet) {
    if(this.stamp===S.simT && this.scale===scale && this.model?.every((v,i)=>v===model[i]))return this.mesh;
    this.stamp=S.simT; this.scale=scale; this.model=model.slice();
    const inv=M4.inv(model), toLocal=v=>scale3(M4.xdir(inv,v),1/scale);
    const down=toLocal([0,-1,0]), depth=wet?.30:.44;
    const hang=add3(scale3(down,depth),toLocal(this.swing));
    let centre,axes;
    if(load){
      centre=scale3(M4.xform(inv,load.at),1/scale);
      const f=norm3(toLocal(load.axis)), s=norm3(cross3(Math.abs(f[1])>.9?[1,0,0]:[0,1,0],f)), u=cross3(f,s);
      axes=[[f,load.half[2]/scale],[u,load.half[1]/scale],[s,load.half[0]/scale]];
    }
    const under=load ? add3(centre,scale3(down,Math.max(load.half[0],load.half[1])/scale*.9)) : hang;
    const bottom=load ? under : hang, {p,n}=this;
    for(let j=0;j<=DOWN;j++){
      const v=j/DOWN, keep=Math.sqrt(Math.max(0,1-v**2.3)), sink=1-(1-v)**1.55;
      for(let i=0;i<=AROUND;i++){
        const a=TAU*i/AROUND, rim=hoop(a), k=3*(j*(AROUND+1)+i);
        // Slack twine hangs in shallow scallops between the lashings.
        const slack=.012*Math.sin(Math.PI*v)*Math.cos(11*a+4*v);
        let q=[lerp(bottom[0],rim[0],keep)*(1+slack),lerp(rim[1],bottom[1],sink),lerp(bottom[2],rim[2],keep)*(1+slack)];
        q=add3(q,scale3(toLocal(this.swing),.45*Math.sin(Math.PI*v)*(load?.5:0)));
        if(load && j){
          const r=minus(q,centre), c=axes.map(([d,h])=>dot3(r,d)/h), m=Math.hypot(...c);
          if(m<1.05){
            const out=1.05/Math.max(m,.02);
            q=axes.reduce((sum,[d,h],x)=>add3(sum,scale3(d,c[x]*h*out)),centre);
          }
        }
        p[k]=q[0];p[k+1]=q[1];p[k+2]=q[2];
      }
    }
    for(let j=0;j<=DOWN;j++)for(let i=0;i<=AROUND;i++){
      const at=(r,c)=>{const k=3*(clamp(r,0,DOWN)*(AROUND+1)+(c+AROUND)%AROUND);return [p[k],p[k+1],p[k+2]];};
      const normal=norm3(cross3(minus(at(j,i+1),at(j,i-1)),minus(at(j+1,i),at(j-1,i)))), k=3*(j*(AROUND+1)+i);
      n[k]=normal[0];n[k+1]=normal[1];n[k+2]=normal[2];
    }
    updateBuffer(this.mesh.buffers[0],p); updateBuffer(this.mesh.buffers[1],n);
    return this.mesh;
  }
}
export { RIM as netRim, hoop as netHoop };
