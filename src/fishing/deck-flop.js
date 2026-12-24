import { M4, TAU, clamp, lerp, mulberry32, smooth } from '../core/math.js';
import { hullData } from '../vessels/hull-data.js';
import { Boat } from '../vessels/boat-state.js';
import { vessel } from '../render/scene-resources.js';
import { S } from '../voyage/state.js';

/* A fish on the planks. It bends itself into a bow, lets go, and the slap throws it up; it comes down
   somewhere else, as often as not on its other side. The whole bout is laid out when the fish comes
   aboard and then read by time, in the hull's own frame, so camera, hands and sound agree on it. */
const G=9.81;

/** Clear planking inboard of the angler and a step forward, on every hull. */
export function deckSpot() {
  const [x,,z]=vessel.attach['fishing.hand'].at;
  // On the catamaran that is the platform between the hulls, clear of the helmsman's seat.
  if(Boat.ship.id==='catamaran')return [x-1.55,vessel.sprayPlatform[1]-.02,z+1.15];
  return [x-1.32,hullData(Boat.ship).walkable(x-1.32,z+.50),z+.50];
}

/** Hops until `seconds` have gone by. `from` is {x,z,yaw,side}, the side it lies on being 1 or -1. */
function deckBout(random,weight,spot,from,seconds,vigour) {
  const light=1-smooth(.15,5,weight), hops=[];
  let t=0, {x,z,yaw,side}=from;
  while(t<seconds) {
    const rest=lerp(.20,.42,random())+.40*(1-vigour), height=lerp(.030,.215,light)*vigour*lerp(.6,1.2,random());
    const air=2*Math.sqrt(2*height/G), stray=Math.hypot(spot[0]-x,spot[2]-z);
    // It goes any way at all, but the planks slope back to the scuppers and keep it by the angler's feet.
    const way=Math.atan2(spot[0]-x,spot[2]-z)+(random()-.5)*TAU*(1-smooth(.05,.30,stray)), go=vigour*lerp(.07,.25,random());
    const turn=(random()<.5?-1:1)*lerp(.3,1.7,random())*vigour, flips=random()<.58;
    const to=[x+Math.sin(way)*go,z+Math.cos(way)*go];
    hops.push({at:t,rest,air,height,from:[x,z],to,yaw,turn,side,flips,spin:random()<.5?-1:1,bend:lerp(.72,.46,smooth(.2,4,weight))*lerp(.6,1,vigour)});
    t+=rest+air; [x,z]=to; yaw+=turn; if(flips)side=-side;
    vigour*=.88;
  }
  return {hops,seconds:t,end:{x,z,yaw,side}};
}

const SETTLE=.13, DRAW=.15;
/** The fish `t` seconds into a bout: place on the planks, angles and body bend. */
export function boutPose({hops,seconds,end},t,{half,length,flat,weight}) {
  const hop=t<seconds ? hops.findLast(h=>h.at<=Math.max(0,t)) : null, i=hops.indexOf(hop);
  const before=hop ? hops[i-1] : hops.at(-1), rate=lerp(24,13,smooth(.1,4,weight));
  const lying=side=>flat ? (side>0?0:Math.PI) : side*Math.PI/2;
  let {x,z,yaw}=hop ? {x:hop.from[0],z:hop.from[1],yaw:hop.yaw} : end;
  const side=hop ? hop.side : end.side, u=hop ? t-hop.at : t-seconds;
  let roll=lying(side), amplitude, phase, rise=0;
  if(!hop || u<hop.rest) {
    const fading=before ? 1-smooth(0,SETTLE,u) : 0, drawn=hop ? smooth(hop.rest-DRAW,hop.rest,u) : 0;
    if(fading>0) { amplitude=before.bend*.7*fading; phase=before.side*Math.PI/2+rate*(before.air+u); }
    else if(drawn>0) { amplitude=hop.bend*drawn; phase=side*Math.PI/2; }
    // Between hops only the tail drums and the gills work.
    else { const beat=Math.sin(Math.PI*clamp((u-SETTLE)/((hop?hop.rest:1.4)-DRAW-SETTLE),0,1)); amplitude=.10*beat; phase=1.4*rate*u; }
    roll+=.05*Math.sin(9*u)*(1-drawn);
  } else {
    const v=(u-hop.rest)/hop.air, k=v*(1.6-.6*v);
    x=lerp(x,hop.to[0],k); z=lerp(z,hop.to[1],k); yaw+=hop.turn*v;
    rise=4*hop.height*v*(1-v);
    roll+=(hop.flips ? Math.PI*smooth(.04,.96,v) : .5*Math.sin(Math.PI*v))*hop.spin;
    amplitude=hop.bend*lerp(1,.7,v); phase=side*Math.PI/2+rate*(u-hop.rest);
  }
  // Rest whatever part of the bent body hangs lowest on the wood.
  const bend=amplitude*Math.sin(phase)*(flat?Math.cos(roll):Math.sin(roll));
  const reach=flat ? Math.abs(Math.cos(roll))*half[1]+Math.abs(Math.sin(roll))*half[0]
    : Math.abs(Math.sin(roll))*half[0]+Math.abs(Math.cos(roll))*half[1];
  return {x,z,yaw,roll,amplitude,phase,lift:rise+reach+length*Math.max(.17*bend,-.33*bend)};
}

/** World angles for a body whose yaw, pitch and roll are given on the deck. */
export function onDeck(yaw,pitch,roll) {
  const m=M4.mul(Boat.model,M4.trs([0,0,0],yaw,pitch,roll));
  return {yaw:Math.atan2(m[8],m[10]),pitch:Math.asin(clamp(-m[9],-1,1)),roll:Math.atan2(m[1],m[5])};
}

const LAND=1.46;
/** When each thing happens to a fish that has just come over the rail, in seconds. */
export function planAboard(fish,start,{swung,fresh,half}) {
  const random=mulberry32((fish.visualSeed ?? 0)^0x6465636b), spot=deckSpot(), {weight,length}=fish;
  const body={half,length,weight,flat:fish.species.shape==='flatfish'}, knocks=[], bouts=[];
  const lie=yaw=>({x:spot[0],z:spot[2],yaw,side:random()<.5?-1:1});
  const add=(land,from,seconds,vigour)=>{
    const bout=deckBout(random,weight,spot,from,seconds,vigour), grab=land+bout.seconds+.34;
    for(const h of bout.hops)knocks.push({at:land+h.at+h.rest+h.air,force:Math.sqrt(h.height/.2)});
    knocks.push({at:grab,held:true});
    bouts.push({land,bout,grab,held:grab+.72,slip:Infinity});
    return bouts.at(-1);
  };
  // The lip comes in first, so the fish drops from where the swing left it.
  const land=swung ? Math.sqrt(2*Math.max(.05,start.local[1]-spot[1]-half[0])/G) : LAND;
  if(swung)knocks.push({at:land,force:1});
  let last=add(land,lie(start.yaw),fresh?2.1:1.25,1);
  // Now and then one kicks itself out of the hands and has to be picked up again.
  if(random()<lerp(.34,.12,smooth(1,6,weight))) {
    last.slip=last.grab+SLIP_KICK;
    const again=last.slip+SLIP_FALL;
    knocks.push({at:again,force:1.1});
    last=add(again,lie(Math.PI/2),1.0,.8);
  }
  return {spot,body,swung,bouts,knocks};
}
/** Into the third burst of kicking in the hand, see `kicks`. */
const SLIP_KICK=2.66, SLIP_FALL=.66;

/* Wet left where a fish has slapped the wood. It dries over a minute or two. */
const stains=[], packed=new Float32Array(24);
export function stainDeck(world,length,force) {
  const [x,,z]=M4.xform(Boat.inv,world);
  if(stains.length===6)stains.shift();
  stains.push({x,z,size:length*lerp(.46,.74,clamp(force,0,1)),at:S.simT,ship:Boat.ship});
}
/** The stains still to be seen on this ship, four numbers each, or nothing. */
export function deckStains() {
  while(stains.length && (S.simT-stains[0].at>150 || S.simT<stains[0].at || stains[0].ship!==Boat.ship))stains.shift();
  if(!stains.length)return null;
  packed.fill(0);
  stains.forEach(({x,z,size,at},i)=>packed.set([x,z,size,smooth(0,.12,S.simT-at)*(1-smooth(35,150,S.simT-at))],4*i));
  return packed;
}
