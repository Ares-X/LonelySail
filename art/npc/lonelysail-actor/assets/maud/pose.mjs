import {ease} from '../amos/film/timeline.js';
export const duration=5.16,action='maud_net_float_wipe';
export const R=20,deskY=238,scaleAngle=.198;
export const rest=Object.freeze([279,214,28]);
export const anchors=Object.freeze({lift:.96,raised:1.46,ragOn:1.54,stroke:1.67,wiped:2.56,ragOff:2.69,lower:3.31,seated:4.00,released:4.23});
const mix=(a,b,t)=>a.map((x,i)=>x+(b[i]-x)*t);
export const offset=(a,b)=>a.map((x,i)=>x+b[i]);
const rot=([x,y,z],a)=>[x*Math.cos(a)+z*Math.sin(a),y,z*Math.cos(a)-x*Math.sin(a)];
export const lens=degrees=>[Math.cos(degrees*Math.PI/180),Math.sin(degrees*Math.PI/180)];
export function cameraVector([x,y,z],yaw=0){
 const [c,s]=lens(yaw),a=z*c-x*s;
 return [x*c+z*s,y*Math.cos(scaleAngle)+a*Math.sin(scaleAngle),a*Math.cos(scaleAngle)-y*Math.sin(scaleAngle)];
}
export function project([x,y,z],view=0){
 const p=cameraVector([x-236,y-155,z],view);
 return [236+p[0],155+p[1]];
}
export const wipePath=u=>{
 const x=-.50+1.03*u,y=-.17+.26*u+.082*Math.sin(u*Math.PI);
 return [x,y,Math.sqrt(1-x*x-y*y)];
};
const initialAngle=-.35,finalAngle=.22;
export const cradleContacts=Object.freeze([[-9,8.2],[0,-10.04],[9,8.2]].map(([x,z])=>Object.freeze([
 rest[0]+x,rest[1]+Math.sqrt(R*R-x*x-z*z),rest[2]+z
])));
export const poseAt=seconds=>{
 if(!Number.isFinite(seconds))throw RangeError('Maud needs finite authored seconds');
 const t=Math.max(0,Math.min(duration,seconds)),a=anchors;
 const held=t>=a.lift&&t<=a.released;
 const lift=ease(t,a.lift,a.raised)*(1-ease(t,a.lower,a.seated));
 const center=offset(rest,[-9*lift,-29*lift,3.2*lift]);
 const turn=initialAngle+(finalAngle-initialAngle)*ease(t,a.raised,2.60);
 const u=ease(t,a.stroke,a.wiped),ragPatch=rot(wipePath(u),turn);
 const shell=(unit,extra=0)=>offset(center,unit.map(v=>v*(R+extra)));
 // Hook the lower hemisphere throughout the lift. A second hand approaches
 // the forward glass surface with a cloth, never substitutes for its support.
 const cradle=[-.75,.56,Math.sqrt(1-.75**2-.56**2)];
 const bearing=shell(cradle),clothContact=shell(ragPatch);
 const supportPark=[218,232,15],ragPark=[341,233,25];
 const grip=ease(t,.28,a.lift)*(1-ease(t,a.released,4.83));
 const rubContact=t>=a.ragOn&&t<=a.ragOff;
 const wipeApproach=ease(t,.60,a.ragOn)*(1-ease(t,a.ragOff,3.36));
 const freeClothEnd=t<a.ragOn?clothContact:offset(clothContact,[11,-12,4]);
 const ragP=t<=a.ragOn||rubContact?mix(ragPark,clothContact,wipeApproach):
  t<2.99?mix(clothContact,freeClothEnd,ease(t,a.ragOff,2.99)):
  mix(freeClothEnd,ragPark,ease(t,2.99,3.60));
 const right=offset(ragP,[3,-4,6.5]),left=mix(supportPark,bearing,grip);
 const lean=ease(t,.51,1.58)*(1-ease(t,3.24,4.60));
 const head=[169+9*lean,90+8.75*lean,-19+3*lean];
 return {t,head,lean,center,turn,u,held,left,bearing,right,ragP,clothContact,rubContact,
  dirtyFrom:t<=a.stroke,contaminated:t<a.wiped,seated:lift===0,
  phase:t<a.lift?'approach':t<a.raised?'lift':t<a.stroke?'lay-rag':t<a.wiped?'wipe':t<a.lower?'inspect':t<a.seated?'lower':t<a.released?'settle':'rest'};
};
// Contact progresses in material space; geometry-only controls and clean
// side frames cannot spontaneously remove haze. There is no image input.
export function wiped(x,y,u){
 if(u<=0)return 0;
 const dx=x+.5,h=Math.max(0,Math.min(dx/1.03,u));
 const [px,py]=wipePath(h),distance=Math.hypot(x-px,y-py);
 return (1-ease(distance,.158,.375))*ease(u,0,.045);
}

// Externally authored absolute time. No story trigger, callback, mutable
// delivery state, emitted events or dependency on a specific actor host.
export function createMaudWipeCue({at=0}={}){
 if(!Number.isFinite(at)||at<0)throw RangeError('Maud cue needs a finite nonnegative start');
 return Object.freeze({at,length:duration,beats:Object.freeze([]),sample(hostSeconds){
  if(!Number.isFinite(hostSeconds))throw RangeError('Maud cue needs a finite host time');
  return poseAt(hostSeconds-at);
 }});
}

// Optional end-of-gesture sleeve articulation. Wrist is the renderer's
// existing cuff origin; neither skin contact nor the prop depends on this.
export function rightSleeve(s){
 const shoulder=[205+8*s.lean,153,-12],wrist=offset(s.right,[13,1,-.9]);
 const oldBend=[249+(s.right[0]-280)*.59,216+(s.right[1]-201)*.48,18];
 const weight=ease(s.t,3.63,4.45);
 if(weight===0)return {shoulder,wrist,oldBend,weight,joint:null};
 const delta=wrist.map((v,i)=>v-shoulder[i]),length=Math.hypot(...delta);
 const a=94,b=97;
 if(!(length>Math.abs(a-b)&&length<a+b))throw RangeError('Maud elbow cannot reach the preserved wrist');
 const n=delta.map(v=>v/length),dir=[0,.94,-.34],p=dir.reduce((v,q,i)=>v+q*n[i],0);
 const orth=dir.map((v,i)=>v-p*n[i]),axis=Math.hypot(...orth);
 const x=(a*a-b*b+length*length)/(2*length),y=Math.sqrt(a*a-x*x);
 const joint=shoulder.map((v,i)=>v+x*n[i]+y*orth[i]/axis);
 return {shoulder,wrist,oldBend,weight,joint};
}
