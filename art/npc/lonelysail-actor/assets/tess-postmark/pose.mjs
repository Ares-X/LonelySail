import {ease} from '../amos/film/timeline.js';

export const duration=3.60;
export const surfaceY=267;
export const cast={id:'tess-wren',name:'Tess Wren',phase:'adult design candidate',gesture:'postmark one dispatch'};
export const hitTime=1.52;
export const stampShape=Object.freeze({
 footHalfWidth:12,
 knob:[0,-29],
 guard:[[-12,0],[12,0]],
});

export function guardSample(t,{yaw}={}){
 if(!Number.isFinite(t)||(yaw!==undefined&&!Number.isFinite(yaw)))throw Error('Finite story time and head yaw are required');
 t=Math.min(duration,Math.max(0,t));
 const sight=ease(t,.14,.67),press=ease(t,.76,hitTime),release=ease(t,1.86,2.45),back=ease(t,2.42,3.26);
 const bearing=press*(1-release),breath=Math.sin(t*2.45)*.35;
 const angle=-.16*(1-press)+.135*release;
 const foot=[278-11*(1-press)+8*release,surfaceY-(1-bearing)*25];
 const transform=([x,y])=>[foot[0]+x*Math.cos(angle)-y*Math.sin(angle),foot[1]+x*Math.sin(angle)+y*Math.cos(angle)];
 const right=transform(stampShape.knob);
 const left=[243,265],eye=-6+21*sight-19*back;
 const blink=Math.max(0,1-Math.abs(t-.52)/.095,1-Math.abs(t-2.87)/.15);
 return {
  t, bearing, angle, feet:stampShape.guard.map(transform), right, left, foot,
  mark:t>=hitTime, impressionVisible:t>=hitTime&&surfaceY-foot[1]>3.6, press: t>=hitTime&&t<=1.86,
  head:[211+8*bearing-2*back,100+8*sight+4*bearing+breath-6*back],
  shoulder:[224+7.8*bearing,146+9*sight+5*bearing+breath-6*back],
  expression:{
   modelYaw:(yaw??eye)*Math.PI/180,pitch:.045+.265*sight-.19*back,tilt:-.045+.082*bearing,
   blink, gaze:.18+2.1*sight-2*back,gazeY:.15+1.55*sight-1.25*back,
   snap:.22,light:{power:.56},face:{alert:.25+.12*sight,lower:.64-.21*sight,press:.83-.15*bearing,slant:-.16+.24*sight}
  },
 };
}

export function stampContact(previous,t,{playing=true}={}){
 if(!playing||!Number.isFinite(previous)||!Number.isFinite(t)||t<previous)return [];
 return previous<hitTime&&t>=hitTime?[{t:hitTime,cue:'postmarkWoodContact'}]:[];
}

const add=([x,y],[a,b])=>[x+a,y+b];
const sub=([x,y],[a,b])=>[x-a,y-b];
const mul=([x,y],w)=>[x*w,y*w];
const unit=([x,y])=>{const l=Math.hypot(x,y);return [x/l,y/l]};
const orth=([x,y])=>[-y,x];
const mix=(a,b,t)=>add(mul(a,1-t),mul(b,t));
const side=(m,n,w)=>add(m,mul(n,w));

function cubic(ps,t){
 const [a,b,c,d]=ps, u=1-t;
 const centre=add(add(mul(a,u**3),mul(b,3*u*u*t)),add(mul(c,3*u*t*t),mul(d,t**3)));
 const tangent=unit(add(add(mul(sub(b,a),u*u),mul(sub(c,b),2*u*t)),mul(sub(d,c),t*t)));
 return [centre,tangent,orth(tangent)];
}

// One continuous seam around the cloth, evaluated in stage units. The
// elbow shares a tangent on both segments; the cuff ends at the wrist,
// then the skin joins that opening to the original stock prop anchor.
export function sleeveShape(shoulder,elbow,hand,right){
 const upper=unit(sub(elbow,shoulder)),fore=unit(sub(hand,elbow)),bend=unit(add(upper,fore));
 const joint=side(hand,fore,right?-4.5:-4.1);
 const top=side(shoulder,upper,-5.6);
 const len=Math.hypot(...sub(elbow,top)),lower=Math.hypot(...sub(joint,elbow));
 const elbowR=Math.min(19,len*.44,lower*.62);
 const curves=[
  [top,side(top,upper,len*.36),side(elbow,bend,-elbowR),elbow],
  [elbow,side(elbow,bend,elbowR),side(joint,fore,-lower*.35),joint],
 ];
 const sections=(part,t)=>{
  const [c,v,n]=cubic(curves[part],t);
  const w=part===0?((right?13.3:12.4)-2.9*t):((right?10.4:9.5)-(right?4.9:4.6)*t);
  return {c,v,n,w,left:side(c,n,-w),right:side(c,n,w)};
 };
 const rows=[...Array.from({length:17},(_,i)=>sections(0,i/16)),...Array.from({length:16},(_,i)=>sections(1,(i+1)/16))];
 return {rows,sections,fore,joint,cuff:rows.at(-1),hand,fold:orth(bend),shoulder};
}
export const offset=side,mid=mix;
