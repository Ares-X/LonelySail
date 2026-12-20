// Author sample; coordinates are scene units (+y down, +z near camera).
import {ease,channel} from '../amos/film/timeline.js';
export const duration=5.62,followupAt=3.40,touchAt=4.38;
export const action='abner_rib_mark';
export const benchY=226;
export const woodY=x=>207-21*ease(x,286,436);
export const mark=[320,woodY(320),16];
export const ribEnds=[106,431];
export const cutPasses=Object.freeze([Object.freeze([.3,1.10]),Object.freeze([2.15,2.94])]);
const strokes=[[183,248],[181,249]];
const move=(a,b,u)=>a.map((v,i)=>v+(b[i]-v)*u);
export function project(point,yaw=0){
 const [x,y,z]=point,rad=yaw*Math.PI/180;
 return [245+(x-245)*Math.cos(rad)+z*Math.sin(rad),y+(z*Math.cos(rad)-(x-245)*Math.sin(rad))*.25];
}
export const bladeAt=s=>[s.center+4,207-s.lift,s.z];
export const gripsAt=s=>[[s.center-15,186-s.lift,s.z+2],[s.center+19,190-s.lift,s.z-1]];
const pick=(clock,track)=>channel(clock,track);
const centerKeys=[[0,183],[.25,183],[1.10,248],[1.28,251],[2.01,181],[2.15,181],[2.94,249],[3.10,258],[3.35,257],[5.62,257]];
const liftKeys=[[0,0],[1.10,0],[1.36,9],[1.96,9],[2.15,0],[2.94,0],[3.09,7],[3.32,7],[3.40,0],[5.62,0]];
const loadAt=t=>cutPasses.reduce((v,[start,end])=>v+Math.sin(Math.PI*ease(t,start,end))**.8,0);
function track(t){
 return {center:pick(t,centerKeys),lift:pick(t,liftKeys),
   z:pick(t,[[0,-6],[3.0,-6],[3.40,-25],[5.62,-25]])};
}
export function sample(seconds){
 if(!Number.isFinite(seconds))throw RangeError('Author clock must be finite');
 const t=Math.max(0,Math.min(duration,seconds)),plane=track(t),blade=bladeAt(plane);
 const [rear,front]=gripsAt(plane),release=ease(t,3.43,3.67);
 // The leading index is 12 scene units long. The wrist never enters the wood.
 const reach=ease(t,3.64,touchAt);
 const target=[mark[0]-12,mark[1]-7.7,mark[2]+.05];
 const wrist=move(front,target,reach);
 const index=move([wrist[0]+4,wrist[1]+4,wrist[2]],[wrist[0]+12,wrist[1]+7.7,wrist[2]-.05],release);
 const load=loadAt(t);
 const bend=pick(t,[[0,.05],[.25,.05],[.72,.48],[1.12,.75],[1.62,.43],[2.15,.26],[2.66,.6],[2.95,.77],[3.4,.56],[4.11,.81],[4.38,.81],[5.62,.81]]);
 const gaze=ease(t,3.42,3.80),liftEye=ease(t,4.43,4.91);
 return {t,plane,blade,grips:[rear,front],rear,wrist,index,release,load,bend,gaze,liftEye,cut:load>1e-8,phase:t<.30?'brace':t<1.10?'push-1':t<2.15?'return':t<2.94?'push-2':t<followupAt?'park':t<touchAt?'find-mark':'hold'};
}
export function shaving(t,after=.0){
 // Strand emerges only from a cutting pass, trails the throat and falls.
 return cutPasses.flatMap(([start,end],i)=>Array.from({length:4},(_,j)=>{
  const at=start+(end-start)*(.28+.16*j),life=t-at+after;
  if(life<0||life>.59)return null;
  const p=track(at),blade=bladeAt(p);
  return {age:life,x:blade[0]-2.1-15.0*life,y:Math.min(woodY(blade[0]),blade[1]-5.3-(12+j*1.9)*life+47*life*life),
   z:blade[2]+(j-1.5)*(2+2*life),id:i*4+j,cutAt:at};
 }).filter(Boolean));
}
export function camera(value){
 if(!Number.isFinite(value)||Math.abs(value)>30)throw RangeError('Use a workshop camera between -30° and +30°');
 return value;
}

// The instantaneous scrape state reads the same blade/load curves as the
// full pose, but skips emitting arm/face state tens of thousands of times.
export function planingContact(t){
 const pass=cutPasses.find(([on,off])=>t>=on&&t<off);
 if(!pass||pick(t,liftKeys)!==0)return null;
 const load=loadAt(t);
 if(load<=1e-8)return null;
 const [on,off]=pass,lead=.003;
 const speed=(pick(Math.min(t+lead,off),centerKeys)-pick(Math.max(t-lead,on),centerKeys))/(2*lead);
 return speed>0?{x:pick(t,centerKeys)+4,load,speed}:null;
}
