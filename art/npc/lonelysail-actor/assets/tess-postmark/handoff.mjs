import {ease} from '../amos/film/timeline.js';
import {guardSample} from './pose.mjs';

// This is an independent author clock, not a new plot/action event.
export const handoffDuration=4.58;
export const bagContact=Object.freeze({grasp:1.10,lift:1.18,offer:2.43,replace:3.83,release:3.99});
export const bagShape=Object.freeze({
 // Last visible quadratic of the existing authored satchel shell.
 bottom:[[152,267],[111,285],[55,268]],
 pivot:[106,276.25], hinges:[[86,213],[118,212]], handleX:102, foldedY:214, raisedY:197.4,
});
const plus=([x,y],[u,v])=>[x+u,y+v];
const minus=([x,y],[u,v])=>[x-u,y-v];
const times=([x,y],a)=>[x*a,y*a];
const lerp=(a,b,t)=>a+(b-a)*t;
const pointMix=(a,b,t)=>plus(times(a,1-t),times(b,t));

export function deskDepth(x,depth){
 const back=251-(x+10)*4/446,front=299-(x+7)*4/466;
 return lerp(back,front,depth);
}
const restX=bagShape.pivot[0],restDepth=.547,offerDepth=.967;
const deskSlope=depth=>deskDepth(1,depth)-deskDepth(0,depth);
const rotate=([x,y],theta)=>[x*Math.cos(theta)-y*Math.sin(theta),x*Math.sin(theta)+y*Math.cos(theta)];
const stretch=(p,theta,scale)=>times(rotate(minus(p,bagShape.pivot),theta),scale);

// The painted bag's bottom is a quadratic curve. Relative to the actual
// tabletop's projected slope, its low point can lie between control
// points. Compute the extremum, not a center assumption or a floating box.
export function lowestSupport(theta,scale,depth){
 const slope=deskSlope(depth);
 const row=bagShape.bottom.map(p=>stretch(p,theta,scale));
 const height=p=>p[1]-slope*p[0];
 const [a,b,c]=row.map(height);
 const t=Math.max(0,Math.min(1,(a-b)/(a-2*b+c)));
 const v=plus(plus(times(row[0],(1-t)**2),times(row[1],2*(1-t)*t)),times(row[2],t*t));
 const candidates=[[0,row[0]],[t,v],[1,row[2]]];
 return candidates.reduce((q,j)=>height(j[1])>height(q[1])?j:q,candidates[0]);
}

function elbow(shoulder,wrist,left){
 const aim=minus(wrist,shoulder),n=Math.hypot(...aim),v=times(aim,1/n);
 const l1=60,l2=57;
 const middle=(l1*l1-l2*l2+n*n)/(2*n),dip=Math.sqrt(Math.max(0,l1*l1-middle*middle));
 const across=[-v[1],v[0]];
 return plus(plus(shoulder,times(v,middle)),times(across,left?dip:-dip));
}

export function handoffSample(seconds,{fromPostmark=false,yaw}={}){
 if(!Number.isFinite(seconds))throw Error('Finite Tess handoff time required');
 const t=Math.max(0,Math.min(handoffDuration,seconds)),base=guardSample(3.6,{yaw});
 const extend=ease(t,1.47,bagContact.offer)*(1-ease(t,2.74,3.40));
 const lift=ease(t,bagContact.lift,1.60)*(1-ease(t,3.44,bagContact.replace));
 const x=restX+129*extend, depth=lerp(restDepth,offerDepth,extend), scale=1+.145*extend;
 const angle=.083*Math.sin(extend*Math.PI)*lift,elevation=(34+11*extend)*lift;
 const [shoeT,shoe]=lowestSupport(angle,scale,depth);
 const plane=deskDepth(x,depth),anchor=[x,plane-elevation-(shoe[1]-deskSlope(depth)*shoe[0])];
 const localToStage=p=>plus(anchor,stretch(p,angle,scale));
 // The strap rests on the flap until the left hand reaches it. The
 // established load/grasp and release beats stay fixed; fold it while
 // the hand is still on it, after the bag has found the desk.
 const touch=.94,{grasp,replace,release}=bagContact;
 const handleUp=ease(t,touch,grasp)*(1-ease(t,replace,release));
 const handleLocal=[bagShape.handleX,lerp(bagShape.foldedY,bagShape.raisedY,handleUp)];
 const handle=localToStage(handleLocal),supported=plus(anchor,shoe);
 const gripped=t>=grasp&&t<=release;
 const letGo=1-ease(t,release,4.53);
 const reach=ease(t,.43,grasp)*letGo;
 const handReach=ease(t,.43,touch)*letGo;
 const left=pointMix(base.left,handle,handReach);
 const stampToDesk=fromPostmark?ease(t,.01,.43):1;
 const stampFoot=pointMix(base.foot,[321,deskDepth(321,.32)],stampToDesk);
 const stampAngle=base.angle*(1-stampToDesk);
 const stampHand=plus(stampFoot,rotate([0,-29],stampAngle));
 const releaseRight=fromPostmark?ease(t,.43,.76):1;
 const right=pointMix(stampHand,[305,deskDepth(305,.45)-2],releaseRight);
 const lean=reach*(1-extend),head=plus(base.head,[-10*lean+7*extend,4.4*lean-1.9*extend]);
 const shoulder=plus(base.shoulder,[-8*lean+5.5*extend,2*lean]);
 const sl=[shoulder[0]-46,shoulder[1]+4],sr=[shoulder[0]+44,shoulder[1]+3];
 const leftGripping=ease(t,touch,grasp)*(1-ease(t,release,4.12));
 const leftCuff=pointMix([left[0]-5,left[1]-4],left,leftGripping);
 // The active elbow stays below the shoulder. Foreshortening changes
 // projected arm length; do not reflect the elbow into the air behind
 // the actor merely to force a fixed 2D link in a front-painted scene.
 const flex=lift*(1-extend);
 const workingElbow=[sl[0]-26+16*extend,sl[1]+45-11*flex-8*extend];
 const leftElbow=pointMix([base.shoulder[0]-53,211],workingElbow,reach);
 const rightElbow=pointMix([base.shoulder[0]+66,185],elbow(sr,right,false),releaseRight);
 return {t,base,head,shoulder,left,leftCuff,leftElbow,right,rightElbow,leftGripping,gripped,rightGripping:1-releaseRight,
  stamp:{foot:stampFoot,angle:stampAngle},bag:{anchor,scale,angle,depth,elevation,shoeT,supported,handle,handleLocal,handleUp}};
}
