// Optional author-only score assembled through the Mabel stage painter.
import {drawMabel,createHempSound,project} from './actor.js';
import {poseAt as mendPose,cameraSpace,netNode,sheetZ,offset,mix} from './pose.mjs';
import {glass,fixture,poseAt,beat,duration as floatDuration} from './float-removal.mjs';
import {stroke,ramp} from '../amos/film/paint.js';
import {ease} from '../amos/film/timeline.js';
export {drawMabel,createHempSound,floatDuration};
export {duration} from './pose.mjs';

const sub=(a,b)=>a.map((v,i)=>v-b[i]);
const delta=sub(netNode(-3,-2),fixture.netKnot);
const put=p=>offset(p,delta);
const mag=p=>Math.hypot(...p);
const scale=(p,s)=>p.map(v=>v*s);
// These are points inside the existing pinch path, not centers of the props.
// Adjust the display anchor relative to the fixed contact point and wrist axis.
const palmPatch=[-5,2.8],pinchPatch=[1,2.4];
export function handPoints(wrist,contact,patch){
 const d=sub(contact,wrist),n=scale(d,1/mag(d)),side=[-n[1],n[0]];
 const m=offset(scale(n,patch[0]),scale(side,patch[1]));
 return {wrist:sub(wrist,m),grip:sub(contact,m),contact,patch,axis:n};
}

export function performanceAt(seconds,yaw=0){
 const float=poseAt(seconds), base=mendPose(float.t,{loadNet:false}), P=p=>project(p,yaw);
 // One rigid translation onto the actor's reachable existing knot;
 // no re-target of any relative lashing, toggle or float contact.
 const left=put(float.left),right=put(float.right);
 const leftW=offset(left,[-11,6,-5]),rightW=offset(right,[-13,7,8]);
 const leftGrip=.45+.55*ease(float.t,.62,beat.support)-.36*ease(float.t,beat.release,beat.release+.055)*(1-ease(float.t,beat.catch-.035,beat.catch));
 const rightGrip=.45+.50*ease(float.t,beat.lifted-.13,beat.lifted)*(1-ease(float.t,beat.pinchOff,beat.pinchOff+.08))
  +.42*ease(float.t,beat.ropeGrip-.09,beat.ropeGrip);
 const near={anchor:right,wrist:rightW,grip:rightGrip,draw:handPoints(P(rightW),P(right),pinchPatch)};
 const far={anchor:left,wrist:leftW,grip:leftGrip,draw:handPoints(P(leftW),P(left),palmPatch)};
 return {float,base,left:far,right:near,
  arms:[clipArm(base.shoulders.rear,[257+10*base.lean,211,-18],far,true,yaw),
   clipArm(base.shoulders.front,[211,233,33],near,false,yaw)],
  prop:{center:put(float.center),eye:put(float.eye),bridle:float.bridle.map(set=>set.map(put)),
   tether:float.tether.points.map(put),toggle:put(float.toggle.center),axis:float.toggle.axis}};
}

export function sleeveCut(shoulder,elbow,wrist,yaw,drawWrist=project(wrist,yaw)){
 const s=project(shoulder,yaw),e=project(elbow,yaw);
 const q=t=>mix(mix(shoulder,elbow,t),mix(elbow,wrist,t),t)[2];
 const p=t=>mix(mix(s,e,t),mix(e,drawWrist,t),t);
 let a=0,b=1;
 for(let i=0;i<36;i++){const m=(a+b)/2;if(q(m)<sheetZ)a=m;else b=m;}
 const t=(a+b)/2,center=p(t),tangent=sub(p(t+.0001),p(t-.0001));
 const n=scale(tangent,1/mag(tangent));
 return {t,center,n};
}
function clipArm(shoulder,elbow,hand,far,yaw){
 const {center,n}=sleeveCut(shoulder,elbow,hand.wrist,yaw,hand.draw.wrist),across=[-n[1],n[0]];
 const side=s=>[[0,-1250],[0,1250],[1250,1250],[1250,-1250]].map(([u,v])=>
  offset(center,offset(scale(n,s*u),scale(across,v))));
 return {shoulder:project(shoulder,yaw),elbow:project(elbow,yaw),hand:hand.draw,
  grip:hand.grip,far,clip:{rear:side(-1),front:side(1)}};
}

function glassAxes(P,center){
 const C=P(center),[a,b,c]=glass.radii.map((r,i)=>sub(P(offset(center,[i===0?r:0,i===1?r:0,i===2?r:0])),C));
 const xx=a[0]**2+b[0]**2+c[0]**2, yy=a[1]**2+b[1]**2+c[1]**2, xy=a[0]*a[1]+b[0]*b[1]+c[0]*c[1];
 const gap=Math.hypot(xx-yy,2*xy);
 return {C,rx:Math.sqrt((xx+yy+gap)/2),ry:Math.sqrt((xx+yy-gap)/2),angle:Math.atan2(2*xy,xx-yy)/2};
}
const hempDark='#605039',hempLit='#a99066';
const ringWorld=(center,r,a)=>offset(center,[0,r*Math.cos(a),r*Math.sin(a)]);
function splitCurve(p,local,point,P,wanted,onFront,yaw){
 const putLine=(a,b)=>stroke(p,[P(point(a)),P(point(b))],wanted,wanted===hempDark?1.17:.51);
 const isFront=v=>cameraSpace(v.map((a,i)=>a/glass.radii[i]**2),yaw)[2]>=0;
 for(let i=1;i<local.length;i++){
  const a=local[i-1],b=local[i],fa=isFront(a),fb=isFront(b);
  if(fa===fb){if(fa===onFront)putLine(a,b);continue;}
  const f=v=>cameraSpace(v.map((x,k)=>x/glass.radii[k]**2),yaw)[2];
  const m=mix(a,b,f(a)/(f(a)-f(b)));
  if(fa===onFront)putLine(a,m);else putLine(m,b);
 }
}
function drawGlass(p,P,center,yaw){
 const {C:[x,y],rx,ry,angle}=glassAxes(P,center);
 const shellPoint=p=>offset(center,p);
 const braids=Array.from({length:7},(_,i)=>[-1,1].map(twist=>
  Array.from({length:19},(_,j)=>glass.braidPoint(i,twist,j/18)))).flat();
 const collar=Array.from({length:25},(_,i)=>glass.shellPoint(i*2*Math.PI/24,1.30,.021));
 for(const line of [...braids,collar])splitCurve(p,line,shellPoint,P,hempDark,false,yaw);
 p.beginPath();p.ellipse(x,y,rx,ry,angle,0,2*Math.PI);
 p.fillStyle=ramp(p,x-rx,y-ry,x+rx,y+ry,['#60796cca','#265e55dc','#173d3aeb','#3b6d61e0']);
 p.fill();p.strokeStyle='#2f4644';p.lineWidth=.77;p.stroke();
 for(const line of [...braids,collar]){
  splitCurve(p,line,shellPoint,P,hempDark,true,yaw);
  splitCurve(p,line,shellPoint,P,hempLit,true,yaw);
 }
}
function drawProps(p,P,{prop},yaw,side){
 // Same authored substrate and physical net plane for all prop geometry.
 // Only tether's first point lies on the plane; no part of the detached glass
 // or open fastener is ever routed to the far pass.
 const tether=prop.tether;
 for(let i=1;i<tether.length;i++){
  let a=tether[i-1],b=tether[i];
  if((a[2]<sheetZ)===(b[2]<sheetZ)){
   if((a[2]>=sheetZ)!==(side==='front'))continue;
  }else{
   const split=mix(a,b,(sheetZ-a[2])/(b[2]-a[2]));
   if((a[2]>=sheetZ)===(side==='front'))b=split;else a=split;
  }
  stroke(p,[P(a),P(b)],hempDark,1.45);stroke(p,[P(a),P(b)],hempLit,.61);
 }
 if(side!=='front')return;
 for(const strand of prop.bridle)stroke(p,strand.map(P),hempDark,1.03);
 drawGlass(p,P,prop.center,yaw);
 const ringRadius=fixture.ring.inner+fixture.ring.tube;
 const ring=[false,true].map(front=>Array.from({length:24},(_,i)=>{
  const a=i*Math.PI/12,b=(i+1)*Math.PI/12,mid=ringWorld([0,0,0],ringRadius,(a+b)/2);
  return (cameraSpace(mid,yaw)[2]>=0)===front ?
   [P(ringWorld(prop.eye,ringRadius,a)),P(ringWorld(prop.eye,ringRadius,b))]:null;
 }).filter(Boolean));
 for(const path of ring[0])stroke(p,path,hempDark,1.11);
 const bar=[-fixture.toggle.half,fixture.toggle.half].map(u=>P(offset(prop.toggle,scale(prop.axis,u))));
 stroke(p,bar,'#513826',1.22);stroke(p,bar,'#ad8256',.67);
 for(const path of ring[1])stroke(p,path,hempLit,1.11);
}

const floatCue=Object.freeze({sample:performanceAt,paintProps:drawProps});
export function drawMabelFloat(canvas,seconds,options={}){
 return drawMabel(canvas,seconds,{...options,authorCue:floatCue});
}
