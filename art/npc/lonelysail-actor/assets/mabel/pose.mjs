import {ease} from '../amos/film/timeline.js';
export const duration=5.76,action='mabel_net_shuttle';
export const sheetZ=14;
export const hole=Object.freeze([307,193,sheetZ]);
export const meshStep=Object.freeze([18,19]);
export const cues=Object.freeze({offer:.60,acquire:2.41,give:2.66,drawEnd:3.62,tight:4.74});
const add=(a,b)=>a.map((x,i)=>x+b[i]);
export const offset=add;
export const mix=(a,b,u)=>a.map((x,i)=>x+(b[i]-x)*u);
export const needleLength=37;
export const needleAxis=Object.freeze([.603,-.107,-Math.sqrt(1-.603*.603-.107*.107)]);
const needleAt=d=>add(hole,needleAxis.map(v=>v*d));
const scaled=yaw=>yaw*Math.PI/180;
export function cameraSpace([x,y,z],yaw=0){
 const a=scaled(yaw),c=Math.cos(a),s=Math.sin(a),q=z*c-x*s;
 return [x*c+z*s,y*Math.cos(.115)+q*Math.sin(.115),q*Math.cos(.115)-y*Math.sin(.115)];
}
export function project([x,y,z],yaw=0){const [a,b]=cameraSpace([x-240,y-156,z],yaw);return [240+a,156+b];}
export const anchor=Object.freeze([hole[0],hole[1]-meshStep[1],sheetZ]);
export const meshInside=(x,y)=>(Math.abs(x-hole[0])/meshStep[0]+Math.abs(y-hole[1])/meshStep[1]);
export const topSuspension=Object.freeze([-2,0,2,4].map(i=>Object.freeze([hole[0]+i*meshStep[0]+.2,111,sheetZ+1.6])));
export const oldKnot=Object.freeze([hole[0],hole[1]+meshStep[1],sheetZ]);
export function netNode(i,j,load=0){
 const a=[hole[0]+i*meshStep[0],hole[1]+j*meshStep[1],sheetZ];
 return i===0&&j===1?offset(a,[1.60*load,-4.40*load,0]):a;
}
export function poseAt(seconds,{loadNet=true}={}){
 if(!Number.isFinite(seconds))throw RangeError('Mabel needs finite authored seconds');
 const t=Math.min(duration,Math.max(0,seconds));
 const d=-21+46*ease(t,cues.offer,2.44)+44*ease(t,cues.give,cues.drawEnd)-2.60*ease(t,5.04,5.61);
 const needle={d,tip:needleAt(d),tail:needleAt(d-needleLength),eye:needleAt(d-15.05),
  rearHold:needleAt(d-10.25),frontHold:needleAt(d-31.2)};
 const frontRelease=needleAt(25-31.2);
 const frontPhase=ease(t,cues.give,3.54),frontEnd=ease(t,4.38,5.45);
 const inspect=offset(hole,[-12,15,8]);
 const target=offset(inspect,[-13,18,5]);
 const front=t<=cues.give?needle.frontHold:t<3.54?mix(frontRelease,inspect,frontPhase):mix(inspect,target,frontEnd);
 const pin=[289,195,6],rear=t>=cues.acquire?needle.rearHold:mix(pin,needle.rearHold,ease(t,2.05,cues.acquire));
 const holdingFront=t<=cues.give,holdingRear=t>=cues.acquire;
 const shape=ease(t,2.75,cues.tight);
 const drawSlack=(1-shape)*20.1;
 // The patch bears on one old knot only after the shuttle clears the mesh.
 // All incident old filaments read that single point. The top stays fixed.
 const tension=loadNet?ease(t,3.44,4.68):0;
 const knot=netNode(0,1,tension),parkedGuide=offset(hole,[2.7,12.35,0]);
 const seatedGuide=mix(parkedGuide,offset(knot,[1.05,-1.05,0]),tension);
 const guide=needle.eye[2]<sheetZ?mix(hole,seatedGuide,shape):null;
 // The exposed cord always starts at the old tied node and ends at the
 // same eye on the shuttle. It may sag; the guide stays within this cell.
 const frontA=offset(anchor,[0,0,1.10]);
 const bow=(a,b,dy,z)=>offset(mix(a,b,.53),[0,dy,z]);
 const rearDepth=guide?Math.min(1,(sheetZ-needle.eye[2])/12):0;
 const path=guide?
  [{from:frontA,bend:bow(frontA,guide,drawSlack*.72,5),to:guide,side:'front'},
   {from:guide,bend:bow(guide,needle.eye,drawSlack*.43*rearDepth,(-5-drawSlack*.12)*rearDepth),to:needle.eye,side:'rear'}]:
  [{from:frontA,bend:bow(frontA,needle.eye,drawSlack*.72,5),to:needle.eye,side:'front'}];
 const lean=ease(t,.45,2.27)*(1-.67*ease(t,4.75,5.53));
 const head=[181+11.5*lean,101+10.0*lean,1.7+3.25*lean];
 const shoulders={front:[145+7.6*lean,160+6.5*lean,4.0+4.2*lean],rear:[224+7*lean,155+6*lean,-12+1.2*lean]};
 // Wrist positions are independent axes of the palm, not new tool positions.
 const frontGrip=1-ease(t,cues.give,cues.give+.21);
 const rearGrip=ease(t,cues.acquire-.16,cues.acquire);
 const frontW=offset(front,mix([-12,9,5],[-13,7,8],frontGrip));
 const rearW=offset(rear,mix([-8,7,-4],[-11,6,-5],rearGrip));
 return {t,head,lean,shoulders,needle,front,rear,frontW,rearW,frontGrip,rearGrip,holdingFront,holdingRear,guide,path,shape,drawSlack,tension,knot,
  phase:t<1.25?'offer':t<cues.acquire?'pass':t<cues.give?'transfer':t<cues.drawEnd?'draw':t<cues.tight?'seat':'hold'};
}
export function createMendCue({at=0}={}){
 if(!Number.isFinite(at)||at<0)throw RangeError('Invalid authored cue start');
 return Object.freeze({at,length:duration,beats:Object.freeze([]),sample(hostSeconds){
  if(!Number.isFinite(hostSeconds))throw RangeError('Invalid authored host clock');
  return poseAt(hostSeconds-at);
 }});
}
