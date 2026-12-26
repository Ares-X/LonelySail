import { M4, TAU, clamp, lerp, mulberry32, smooth } from '../core/math.js';
import { Boat } from '../vessels/boat-state.js';
import { Spray } from '../vessels/sailing.js';
import { Waves } from '../world/waves.js';
import { Islands } from '../world/coastlines.js';
import { Snd } from '../voyage/aboard.js';
import { drawDolphins } from '../render/passes/dolphins.js';
import { airborne, bodyPoint, newBody, setSpine } from './whale-body.js';
import { Whales } from './whales.js';

// Short-beaked common dolphins, the ones that come to a bow. They swim with the whales' spine at a seventh of its size, and
// keep their places in the boat's frame, so a shift of the floating origin never turns a swimmer.
const METRES=2.1/15, GRAVITY=9.81;
const BLOWHOLE=[0,.95,4.7], SNOUT=[0,-.4,6.6], TAIL=[0,0,-7.6];
const SIZES=[1,.94,1.06,.98,.76];

export function dolphinPod(side,now,seed) {
  const random=mulberry32(seed), out=Math.sign(side);
  const animals=SIZES.map((size,i)=>({
    size, scale:METRES*size, self:random(), body:newBody(), rider:i<2, act:null, wait:.4+i*.55+random(),
    side:side+out*i*1.3, fore:Boat.ship.length*.5-5-i*1.7, sideways:0, ahead:0, yaw:0, roll:0, out:0,
    y:-1.6, rise:0, level:null, p:[Boat.x,-9,Boat.z], clearance:-9, place:null, stay:0
  }));
  return {animals,side,at:now,age:0,play:1,leaving:0,random,
    // What the sea shows of them from above (ocean.frag.wgsl).
    below:new Float32Array(4*animals.length), poses:new Float32Array(4*animals.length),
    draw(vp,eye,mirrored,omit) { drawDolphins(animals,vp,eye,mirrored,omit); }};
}

// A dolphin follows one curve through the water and the air, height against the distance swum, and its back takes the bend
// of the curve where each part of it is. In the air the curve is the one any thrown body flies.
function leapCurve(height,depth,speed) {
  const fall=GRAVITY/(2*speed*speed), reach=Math.sqrt((height+.12)/fall), slope=2*fall*reach, deep=Math.max(depth-.12,.15), ease=deep/slope;
  const past=s=>Math.max(0,Math.abs(s)-reach);
  return {reach, start:-reach-ease*Math.log(deep/.02),
    y:s=>past(s) ? -.12-deep*(1-Math.exp(-past(s)/ease)) : height-fall*s*s,
    slope:s=>past(s) ? -Math.sign(s)*slope*Math.exp(-past(s)/ease) : -2*fall*s};
}
// To breathe it only rolls through the surface: the crown, the fin, the arched tail stock.
function breathCurve(depth) {
  const width=1.35, high=depth+.03;
  return {reach:0, start:-width*Math.sqrt(Math.log(high/.02)),
    y:s=>high*Math.exp(-s*s/(width*width))-depth, slope:s=>-2*s/(width*width)*high*Math.exp(-s*s/(width*width))};
}
function begin(d,pod,leap) {
  const {random}=pod, u=Math.max(Boat.u,0), depth=clamp(-d.y,.35,1.4);
  const speed=leap ? Math.max(u+.7,4.3+1.7*random()) : Math.max(u+.35,2.4);
  const curve=leap ? leapCurve(d.size*lerp(.26,1.12,random()**1.4),depth,speed) : breathCurve(depth);
  d.act={...curve,speed,leap,s:curve.start,blown:false,twist:leap && random()<.3 ? (random()-.5)*1.5 : (random()-.5)*.3};
}
// Riders hang in the push of the stem; the rest keep off the bows and cross only well ahead of it.
function newPlace(d,{random}) {
  const bow=Boat.ship.length*.5, hand=Math.sign(d.side || 1);
  d.place=d.rider
    ? {fore:bow+1.3+1.6*random(),side:(d.fore>bow+1.1 && random()<.5 ? -hand : hand)*(.45+1.25*random())}
    : {fore:bow-2.6+6*random(),side:hand*(Boat.ship.beam*.5+1.7+4.2*random())};
  d.stay=4+6*random();
}

function burst(d,at,strength,lift,froth=0) {
  const [x,,z]=bodyPoint(d,at), course=Boat.heading+d.yaw;
  Whales.burst(x,z,course,.07+.10*strength*d.size,.6+.6*strength,lift);
  if (froth) Whales.froth(x,z,froth*d.size);
}
function droplets(d,pod,count,at,throwUp) {
  const {random}=pod, course=Boat.heading+d.yaw, speed=.55*(d.act?.speed ?? 0);
  for (let i=0;i<count;i++) {
    const p=bodyPoint(d,typeof at==='function' ? at() : at);
    Spray.emit(p,[speed*Math.sin(course),throwUp*(.4+random())+.5*d.rise,speed*Math.cos(course)],.9,.7,1,.012+.022*random(),random);
  }
}

function move(d,pod,dt,t) {
  const {random}=pod, u=Boat.u, bow=Boat.ship.length*.5, gone=pod.leaving;
  if (!d.place || (d.stay-=dt)<0 && !d.act) newPlace(d,pod);
  const target=gone ? {fore:d.fore-3,side:d.side+Math.sign(d.side || 1)*5} : d.place;
  let bend, pitch, beat, pace=1.25+.22*Math.max(u,0);
  if (d.act) {
    const act=d.act, before=d.y;
    const aim=clamp(Math.atan2(target.side-d.side,7),-.22,.22);
    d.yaw+=(aim-d.yaw)*(1-Math.exp(-dt*2));
    act.s+=act.speed*dt;
    d.fore+=(act.speed*Math.cos(d.yaw)-u)*dt; d.side+=act.speed*Math.sin(d.yaw)*dt;
    d.ahead=act.speed-u; d.sideways=act.speed*d.yaw;
    d.y=act.y(act.s); d.rise=dt ? (d.y-before)/dt : 0;
    pitch=Math.atan(act.slope(act.s));
    bend=z=>Math.atan(act.slope(act.s+z*d.scale))-pitch;
    const flying=act.leap && Math.abs(act.s)<act.reach;
    // It drives hard up to the surface, then only the fluke still flexes; the fall is all glide.
    beat=flying ? .05 : act.s<0 ? .34 : .10; if (act.leap && act.s<0) pace=2.7;
    d.roll+=(act.twist*smooth(-act.reach,act.reach,act.s)-d.roll)*(1-Math.exp(-dt*5));
    if (act.s>-act.start) {
      d.act=null; d.wait=lerp(2.4,8.5,random())*(d.rider ? 1.25 : 1); d.keep=.5+.45*random();
    }
  } else {
    d.wait-=dt*(.65+.14*Math.max(u,0));
    d.ahead+=(clamp((target.fore-d.fore)*.7,-1.7,1.5)-d.ahead)*(1-Math.exp(-dt*1.4));
    d.sideways+=(clamp((target.side-d.side)*.6,-1.1,1.1)-d.sideways)*(1-Math.exp(-dt*1.6));
    d.fore+=d.ahead*dt; d.side+=d.sideways*dt;
    d.yaw+=(Math.atan2(d.sideways,Math.max(u+d.ahead,1.5))-d.yaw)*(1-Math.exp(-dt*3));
    const deep=gone ? .7+gone*.9 : (d.keep ?? .8)+.10*Math.sin(t*.9+d.self*TAU);
    const want=clamp((-deep-d.y)*1.6,-1.1,1.1);
    d.rise+=(want-d.rise)*(1-Math.exp(-dt*3)); d.y+=d.rise*dt;
    pitch=Math.atan2(d.rise,Math.max(u+d.ahead,1.8)); bend=()=>0; beat=d.rider && !gone ? .13 : .24;
    // Riders lie over on one side now and then to look up at the ship.
    const lean=d.rider ? .95*Math.sin(.31*t+d.self*TAU)**5 : .22*Math.sin(.6*t+d.self*TAU);
    d.roll+=(lean-.35*d.yaw-d.roll)*(1-Math.exp(-dt*2));
    if (d.wait<=0 && !gone) begin(d,pod,u>1.6 && random()<(d.rider ? .34 : .62));
    // One that leaps draws its neighbour after it.
    if (d.act?.leap) {
      const near=pod.animals.find(o=>o!==d && !o.act && Math.hypot(o.fore-d.fore,o.side-d.side)<3.4);
      if (near && random()<.5) near.wait=Math.min(near.wait,.55+1.1*random());
    }
  }
  // They swim close but not through one another.
  for (const o of pod.animals) {
    const gap=d.side-o.side;
    if (o!==d && Math.abs(d.fore-o.fore)<2.5 && Math.abs(gap)<.95) d.side+=(gap<0 || gap===0 && d.self<o.self ? -1 : 1)*(.95-Math.abs(gap))*2.2*dt;
  }
  const hull=Boat.ship.beam*.5+.85;
  if (d.fore<bow+.75 && Math.abs(d.side)<hull) d.side+=(Math.sign(d.side || 1)*hull-d.side)*(1-Math.exp(-dt*6));
  return {bend,pitch,beat,pace};
}

export function swim(pod,now) {
  const t=now-pod.at, dt=t-pod.age, [fx,fz]=Boat.fwd();
  pod.age=t;
  pod.play-=dt/(26+12*clamp(Boat.u,0,6));
  if (pod.leaving || pod.play<=0 || Boat.area<.16 || Boat.u<.4) pod.leaving+=dt;
  if (pod.leaving>5.5) return false;
  for (const [n,d] of pod.animals.entries()) {
    const {bend,pitch,beat,pace}=move(d,pod,dt,t), {body}=d;
    const x=Boat.x+fx*d.fore+fz*d.side, z=Boat.z+fz*d.fore-fx*d.side, sea=Waves.height(x,z);
    if (Islands.heightAt(x,z)>-1.3) return false;
    // In the water it rides the swell; once out of it nothing lifts it but its own way.
    const free=d.act?.leap && Math.abs(d.act.s)<d.act.reach;
    d.level=d.level===null ? sea : d.level+(sea-d.level)*(1-Math.exp(-dt*(free ? .7 : 7)));
    const y=d.level+d.y, clearance=y-sea, was=d.clearance;
    d.p=[x,y,z]; d.clearance=clearance;
    pod.below.set([x,y,z,d.scale],4*n);
    pod.poses.set([Math.sin(Boat.heading+d.yaw),Math.cos(Boat.heading+d.yaw),Math.cos(pitch),Math.abs(Math.sin(d.roll))],4*n);
    d.model=M4.trs(d.p,Boat.heading+d.yaw,-pitch,d.roll);
    for (let i=0;i<12;i++) d.model[i]*=d.scale;
    body.phase+=dt*TAU*pace;
    const ease=1-Math.exp(-dt*14);
    for (let i=0;i<16;i++) {
      body.pitch[i]+=(bend(i-8)-body.pitch[i])*ease;
      body.yaw[i]+=(clamp(d.sideways*.02,-.03,.03)*(i-8)-body.yaw[i])*(1-Math.exp(-dt*3));
    }
    setSpine(body,beat);
    const {fins}=body, spread=free ? .28 : -.06, back=free ? .10 : .42, soft=1-Math.exp(-dt*5);
    fins[0]+=(spread+.3*d.roll-fins[0])*soft; fins[1]+=(spread-.3*d.roll-fins[1])*soft; fins[2]+=(back-fins[2])*soft; fins[3]=1;

    const above=airborne(d,sea);
    body.run=above>d.out+1e-4 ? Math.min(1,body.run+dt*7) : body.run*Math.exp(-dt*1.5);
    d.out=above;
    breakSurface(d,pod,was,dt);
  }
  return true;
}

function breakSurface(d,pod,was,dt) {
  const {act}=d, {random}=pod;
  if (!act || was<-5) return;
  const speed=Math.abs(d.rise);
  const [hx,hy,hz]=bodyPoint(d,BLOWHOLE);
  if (!act.blown && hy>Waves.height(hx,hz)+.03) {
    act.blown=true;
    if (Snd.ready) Snd.dolphinBlow(hx,hy,hz,d.size);
    for (let i=0;i<9;i++) Spray.emit([hx,hy,hz],[.6*act.speed*Math.sin(Boat.heading),1.5+1.3*random(),.6*act.speed*Math.cos(Boat.heading)],.5,.55,.35,.03+.05*random(),random);
  }
  if (!act.leap) return;
  const head=bodyPoint(d,SNOUT), tail=bodyPoint(d,TAIL);
  const headOut=head[1]>Waves.height(head[0],head[2]), tailOut=tail[1]>Waves.height(tail[0],tail[2]);
  if (headOut && !act.headOut) {
    burst(d,SNOUT,.25+.12*speed,.42);
    if (Snd.ready) Snd.dolphinRise(...head,speed);
  }
  // The tail drags a sheet of water after it; the head goes in clean and the thick of the body throws the splash.
  if (tailOut && !act.tailOut) { burst(d,TAIL,.35+.13*speed,.6,.09); droplets(d,pod,14,TAIL,1.4); }
  if (act.headOut && was>0 && d.clearance<=0) {
    burst(d,[0,0,2],.55+.19*speed,.72,.13); droplets(d,pod,22,()=>[(random()-.5)*2,0,1+3*random()],1.9);
    if (Snd.ready) Snd.ripple(d.p[0],d.p[1],d.p[2],.8+.25*speed,1.6+.5*speed);
  }
  if (act.tailOut && !tailOut && act.s>0) burst(d,TAIL,.3+.08*speed,.5);
  if (headOut && d.body.run>.35 && random()<dt*60) droplets(d,pod,1,()=>[(random()-.5)*1.4,-1,-6+11*random()],0);
  act.headOut||=headOut; act.tailOut=tailOut;
}
