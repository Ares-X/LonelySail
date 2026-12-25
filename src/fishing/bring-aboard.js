import { M4, add3, angWrap, clamp, cross3, lerp, mix3, mulberry32, norm3, scale3, smooth } from '../core/math.js';
import { Boat } from '../vessels/boat-state.js';
import { Spray } from '../vessels/sailing.js';
import { RT } from '../render/targets.js';
import { boutPose, onDeck } from './deck-flop.js';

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

/** The shoulder behind a pair of eyes that look at a point, on the right for side 1 and the left for -1. */
export function shoulderBehind({eye,look},side) {
  const ahead=norm3(minus(look,eye)), beside=norm3(cross3(ahead,[0,1,0])), above=cross3(beside,ahead);
  return eye.map((v,i)=>v+.29*side*beside[i]-.50*above[i]-.12*ahead[i]);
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

/** Small enough to lie on an open hand. */
export const palmed=fish=>fish.length<.19 && fish.species.shape!=='flatfish';

const LIFT=.62, INBOARD=1.18, TIP=1.28;
/** Where the fish, the hands and the net are, `t` seconds after the catch is certain. */
export function heldPose(fish,start,t,{grip,bearing}) {
  const frame=holdFrame(grip,bearing,fish.length), {at,right}=frame, {spot,body,swung,bouts}=start.plan;
  const world=p=>M4.xform(Boat.model,p), from=world(start.local);
  const now=bouts.findLast(b=>b.land<=t) ?? bouts[0], since=t-now.grab;
  const {force}=kicks(Math.max(0,since),fish.weight);
  const deck=boutPose(now.bout,t-now.land,body), planks=onDeck(deck.yaw,0,deck.roll), deckAt=world([deck.x,spot[1]+deck.lift,deck.z]);
  // In the hand it lies across the chest. Turn the flank to the light now and then, as anyone does with a good one.
  const show=smooth(now.held,now.held+1,t), dropped=t>now.slip ? t-now.slip : 0;
  const hand={yaw:bearing+Math.PI/2+show*.16*Math.sin(.62*since)+.13*force*Math.sin(29*since),
    pitch:-.035+.03*Math.sin(1.1*t)-.12*force*Math.sin(21*since),
    roll:(body.flat?-1.02:palmed(fish)?1.02:.20)+show*.10*Math.sin(.9*since)+.16*force*Math.sin(17*since)};
  const chest=add3(at,[0,.006*Math.sin(1.7*t)-.045*force+.05*force*Math.sin(25*since),0]);
  const take=smooth(now.grab,now.held,t), pose={frame,net:0,tip:0,held:take*(1-smooth(0,.25,dropped))};
  const blend=(a,b,k)=>({yaw:a.yaw+angWrap(b.yaw-a.yaw)*k,pitch:lerp(a.pitch,b.pitch,k),roll:a.roll+angWrap(b.roll-a.roll)*k});
  pose.p=mix3(deckAt,chest,take); Object.assign(pose,blend(planks,hand,take));
  // Down on one knee while there is a fish on the planks, up again with it in the hands.
  const first=now===bouts[0], early=first ? smooth(swung?-.10:.62,now.land+.30,t) : 1;
  pose.kneel=early*(1-smooth(now.grab+.10,now.held+.15,t));
  // The hands go down for it as the bout ends, and open when it kicks free.
  pose.hands=smooth(now.grab-.34,now.grab,t)*(1-smooth(0,.16,dropped));
  const slack=1-take, stroke=flopStroke(Math.max(0,since),fish.weight);
  pose.stroke=t<now.grab ? [deck.amplitude,deck.phase] : [stroke[0]*(1-.8*slack),stroke[1]];
  // Up in the bag, in over the rail, and down until the twine rests on the planks.
  let carried;
  if(!swung && first && t<TIP+.62) {
    const over=world([spot[0],spot[1]+.62,spot[2]]), low=world([spot[0],spot[1]+.10,spot[2]]);
    const clear=[from[0],Math.max(from[1]+.35,over[1]+.35),from[2]];
    carried=mix3(mix3(mix3(from,clear,smooth(0,LIFT,t)),over,smooth(.26,INBOARD,t)),low,smooth(INBOARD-.22,TIP+.06,t));
    // The hoop turns over, the fish slides out, and the empty net goes away behind.
    const away=smooth(TIP+.16,TIP+.62,t);
    pose.tip=smooth(TIP-.04,TIP+.26,t); pose.net=1-away; pose.bagged=t<TIP;
    pose.carried=add3(add3(carried,scale3(right,.9*away)),[0,.34*pose.tip+.5*away,0]);
  }
  if(dropped) {
    // Out of the hands: it falls clear, still working, to where the next bout begins.
    const next=bouts[bouts.indexOf(now)+1], fall=next.land-now.slip, k=clamp(dropped/fall,0,1);
    const down=boutPose(next.bout,0,body), to=world([down.x,spot[1]+down.lift,down.z]);
    pose.p=mix3(chest,to,k*k); pose.p[1]=lerp(chest[1],to[1],k*k)+.62*k*(1-k);
    Object.assign(pose,blend(hand,onDeck(down.yaw,0,down.roll),k));
    pose.stroke=[.62,1.6+22*dropped]; pose.kneel=smooth(.12,fall+.25,dropped);
  } else if(first && t<now.land+.22) {
    const own={yaw:Boat.heading+start.yaw,pitch:start.pitch,roll:start.roll};
    if(swung) {
      const k=clamp(t/now.land,0,1);
      if(k<1){ pose.p=mix3(from,deckAt,k); pose.p[1]=lerp(from[1],deckAt[1],k*k); Object.assign(pose,blend(own,planks,k)); pose.stroke=[.5,1.6+22*t]; }
    } else {
      const out=smooth(TIP,now.land+.20,t);
      pose.p=mix3(carried,deckAt,out);
      Object.assign(pose,blend(blend(own,{yaw:Boat.heading+start.yaw+.5,pitch:.12,roll:body.flat?-.4:.95},smooth(0,.6,t)),planks,out));
      pose.stroke=flopStroke(t,fish.weight,.42*(1-out));
    }
  }
  const knee=world([lerp(spot[0],M4.xform(Boat.inv,frame.eye)[0],.62),spot[1]+1.02,spot[2]-.62]);
  pose.eye=mix3(frame.eye,knee,pose.kneel); pose.startled=+(dropped>0);
  // Picking a long fish up turns its head past the face: the hands keep it an arm's length off.
  const axis=M4.xdir(M4.trs([0,0,0],pose.yaw,pose.pitch,pose.roll),[0,0,1]), off=minus(pose.p,pose.eye), reach=fish.length/2;
  const near=add3(off,scale3(axis,clamp(-off.reduce((sum,v,i)=>sum+v*axis[i],0),-reach,reach))), gap=Math.hypot(...near);
  pose.p=add3(pose.p,scale3(near,Math.max(0,.30+.16*fish.length-gap)/Math.max(gap,.05)));
  // Eyes run ahead of the net to the planks, then stay there more than they chase each hop.
  const wood=world([spot[0],spot[1]+.06,spot[2]]);
  pose.look=mix3(pose.p,wood,dropped ? 0 : t<now.land ? .55*smooth(.2,.9,t) : .55*(1-take));
  return pose;
}

/** Seconds until the fish is in the hand. */
export const swingSeconds=(from,to,weight)=>.92+.13*Math.max(0,to[1]-from[1])+.10*Math.sqrt(weight);
/** Path of the lip while the rod swings the fish in: up the line first, then inboard on its own weight. */
function swingPath(from,to,u) {
  const e=u*u*(3-2*u), over=[lerp(from[0],to[0],.10),Math.max(to[1],from[1])+1.15,lerp(from[2],to[2],.10)];
  const a=mix3(from,over,e), b=mix3(over,to,e);
  return mix3(a,b,e);
}
/** The body trails from the lip, along whatever weight it feels. */
export function swingPose(lift,t) {
  const {from,to,seconds}=lift, h=.02, at=k=>swingPath(from,to,clamp(k/seconds,0,1));
  const mouth=at(t), a=at(t-h), b=at(t+h);
  const pull=mouth.map((v,i)=>(a[i]+b[i]-2*v)/(h*h));
  const head=norm3([.55*pull[0],Math.max(2.5,9.8+.55*pull[1]),.55*pull[2]]);
  const world=M4.xdir(Boat.model,head);
  return {mouth:M4.xform(Boat.model,mouth),velocity:M4.xdir(Boat.model,minus(b,a).map(v=>v/(2*h))),
    yaw:Math.atan2(world[0],world[2]),pitch:-Math.asin(clamp(world[1],-.9995,.9995)),roll:.35+1.9*t};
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

/** A wet body hits the planks. */
export function slapWater(p,size,force) {
  for(let i=0,n=Math.round(9*force*clamp(size/.3,.6,2));i<n;i++){
    const a=dropRandom()*Math.PI*2, v=(.4+.9*dropRandom())*force;
    Spray.emit([p[0]+.3*size*Math.sin(a),p[1],p[2]+.3*size*Math.cos(a)],[v*Math.sin(a),.5+.9*force*dropRandom(),v*Math.cos(a)],.12,.42,1,.007+.009*dropRandom(),dropRandom);
  }
}
