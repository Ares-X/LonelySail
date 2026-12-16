// Private author cue; no renderer, story, actor host or sound.
import {ease} from '../amos/film/timeline.js';
import {mix, netNode, offset, sheetZ} from './pose.mjs';

const xAxis=Object.freeze([1,0,0]), zAxis=[0,0,1], down=[0,1,0];
const scale=(v,f)=>v.map(x=>x*f);
const sub=(a,b)=>offset(a,scale(b,-1));
const dot=(a,b)=>a.reduce((v,x,i)=>v+x*b[i],0);
const norm=v=>Math.hypot(...v);
const len=(a,b)=>norm(sub(a,b));

// Same ellipsoid/neck proportions and hemp collar as shore-salvage.js:216–246.
// MeshBuilder's up axis is down in the author stage. This is a new hanging
// assembly; the wooden toggle and BridleEye are not existing gameplay props.
const S=17/.67;
const section=(az,lat,r=0)=>[
 (.67+r)*S*Math.cos(lat)*Math.cos(az),
 -(.49+r)*S*Math.sin(lat),
 (.67+r)*S*Math.cos(lat)*Math.sin(az)
];
export const glass=Object.freeze({
 radii:Object.freeze([.67*S,.49*S,.67*S]), seaTint:Object.freeze([.10,.59,.45]),
 neckElevation:section(0,1.30,.021)[1], neckRadius:section(0,1.30,.021)[0],
 hempRadius:.018*S, neckCordRadius:.027*S,
 shellPoint:section,
 braidPoint(i,twist,t){return section(2*Math.PI*i/7+twist*(t-.5)*.95,-1.13+2.44*t,.016);}
});
export const action='mabel_remove_net_float', duration=4.15;
export const beat=Object.freeze({
 support:.82,lifted:1.25,backed:1.48,aligned:1.75,feed:1.92,pinchOff:1.97,ropeGrip:2.24,
 release:2.58,catch:2.755,braked:2.945,stowed:3.8
});
const inner=2.45,tube=.55,half=4.2,pinR=.58,entryBack=2.0,clearPad=.095;
const fullyClear=half+pinR+tube+clearPad,restX=tube+pinR;
const netKnot=Object.freeze(netNode(2,-1));
const eyeRest=Object.freeze(offset(netKnot,[17,27,28]));
const eyeToBody=Object.freeze([0,19.5,0]);
const palmDir=[-.29,Math.sqrt(1-.29**2-.15**2),.15];
const palmOn=palmDir.map((p,i)=>p*glass.radii[i]);
const graspOnAxis=2.6, ropeGripOffset=16;
const leftPark=[315,229,21],rightPark=[379,200,48];
const g=260; // author units / s², NOT metres or a measured mass.
const step=beat.catch-beat.release, brake=beat.braked-beat.catch;
const restSpan=(eye,dx)=>len(netKnot,offset(eye,[-entryBack,0,0]))+Math.max(0,dx+entryBack);
const restLength=restSpan(eyeRest,restX);
const rightPinch=(p,d)=>offset(p,scale(d,graspOnAxis));
const liftAt=(t,h)=>-h*ease(t,beat.support,beat.lifted);

// Fixed length, analytic sag in the vertical plane of the first edge. The
// approach stops just outside the ring so the only edge across the bore is
// coaxial. As the toggle retreats past that same mouth the chain has exactly
// the same limiting profile with or without the zero-length last segment.
function makeTether(eye,dx,end,L){
 const entry=offset(eye,[-entryBack,0,0]), via=dx>-entryBack, mouth=via?entry:end;
 const remaining=L-(via?len(mouth,end):0);
 const chord=sub(mouth,netKnot),distance=norm(chord),axis=scale(chord,1/distance);
 const vertical=sub(down,scale(axis,dot(down,axis)));
 const sag=Math.sqrt(Math.max(0,(remaining/2)**2-(distance/2)**2));
 const bend=offset(mix(netKnot,mouth,.5),scale(vertical,sag/norm(vertical)));
 return via?[netKnot,bend,mouth,end]:[netKnot,bend,end];
}

function atLength(points,d){
 for(let i=1;i<points.length;i++){
  const a=points[i-1],b=points[i],l=len(a,b);
  if(d<=l)return mix(a,b,d/l);
  d-=l;
 }
 return points.at(-1);
}

export function createFloatFixture({liftHeight=10.2, tetherLength=restLength}={}){
 if(!Number.isFinite(liftHeight)||liftHeight<0||liftHeight>16||
  !Number.isFinite(tetherLength)||tetherLength<restLength||tetherLength>restLength+4)
  throw RangeError('Float fixture expects the calibrated net, slack and lift range');
 const liftedEye=offset(eyeRest,[0,-liftHeight,0]);
 // Actual available slack, not a timing-only unhook. Zero lift cannot
 // unload the float even when the author asks for extra cord.
 const backingSlack=tetherLength-restSpan(liftedEye,fullyClear);
 const canUnhook=liftHeight>0&&backingSlack>=0;
 const fixture=Object.freeze({netKnot,sheetZ,ropeLength:tetherLength,restLength,backingSlack,canUnhook,gravity:g,
  ring:Object.freeze({inner,tube,axis:xAxis}),toggle:Object.freeze({half,radius:pinR}),eyeToBody,bodyPalm:Object.freeze(palmOn)});
 function poseAt(seconds){
  if(!Number.isFinite(seconds))throw RangeError('Mabel float needs finite authored seconds');
  const t=Math.max(0,Math.min(duration,seconds));
  const elapsed=Math.max(0,t-beat.release);
  const unhooked=canUnhook&&t>=beat.release;
  const caught=unhooked&&t>=beat.catch;
  const fallDt=Math.min(step,elapsed), decel=Math.max(0,Math.min(brake,t-beat.catch));
  const freeFall=g*fallDt**2/2, settling=g*step*(decel-decel**2/(2*brake));
  const carried=unhooked?ease(t,beat.braked,beat.stowed):0;
  const eye=offset(eyeRest,[0,liftAt(t,liftHeight),0]);
  const bodyEye=unhooked?offset(eye,[-10*carried,freeFall+settling-5.5*carried,8*carried]):eye;
  const center=offset(bodyEye,eyeToBody),bearing=offset(center,palmOn);
  const staged=canUnhook?t:Math.min(t,beat.lifted);
  const backed=ease(staged,beat.lifted,beat.backed),flipped=ease(staged,beat.backed,beat.aligned);
  const fed=ease(staged,beat.aligned,beat.feed),drawn=ease(staged,beat.ropeGrip,beat.release);
  const dx=restX+(fullyClear-restX)*backed-2.2*fed-(2*fullyClear-2.2)*drawn;
  const angle=flipped*Math.PI/2,toggleAxis=offset(scale(xAxis,Math.sin(angle)),scale(zAxis,Math.cos(angle)));
  const end=offset(eye,[dx,0,0]);
  const points=makeTether(eye,dx,end,tetherLength);
  const pin=rightPinch(end,toggleAxis),ropePin=atLength(points,tetherLength-ropeGripOffset);
  const gripChange=ease(t,beat.pinchOff,beat.ropeGrip);
  const detour=offset(mix(pin,ropePin,gripChange),[0,-4*Math.sin(Math.PI*gripChange),10*Math.sin(Math.PI*gripChange)]);
  const right=canUnhook?(t<=beat.pinchOff?mix(rightPark,pin,ease(t,.48,beat.lifted)):
   t<beat.ropeGrip?detour:ropePin):mix(rightPark,pin,ease(t,.48,beat.lifted));
  const left=t<beat.support?mix(leftPark,bearing,ease(t,.28,beat.support)):
   offset(bearing,[0,unhooked&&!caught?Math.sin(Math.PI*fallDt/step)**2:0,0]);
  const eyeFoot=offset(bodyEye,[0,inner+2*tube,0]);
  const bridle=[-1,1].map(side=>[offset(center,[side*glass.neckRadius,glass.neckElevation,0]),eyeFoot]);
  return {t,center,eye:bodyEye,bridle,bearing,left,right,unhooked,caught,
   leftW:offset(left,[-11,6,-5]),rightW:offset(right,[12,7,5]),
   leftContact:t>=beat.support&&(!unhooked||caught),
   rightContact:t<beat.lifted?null:!canUnhook||t<=beat.pinchOff?'toggle':t>=beat.ropeGrip?'tether':null,
   // The first anchor and the last tied point are the same before and after.
   tether:{id:'mabel-net-float-lashing',length:tetherLength,points,grip:ropePin},
   toggle:{id:'mabel-net-float-toggle',center:end,axis:toggleAxis,grip:pin},
   phase:t<beat.support?'approach':t<beat.lifted?'unload':!canUnhook?'loaded':
    t<beat.aligned?'align':t<beat.ropeGrip?'feed-and-pinch':t<beat.release?'withdraw':
     t<beat.catch?'drop':t<beat.braked?'catch':t<beat.stowed?'carry':'hold'};
 }
 return {poseAt,fixture};
}

export const {poseAt,fixture}=createFloatFixture();
export function createFloatRemovalCue({at=0}={}){
 if(!Number.isFinite(at)||at<0)throw RangeError('Invalid authored cue start');
 return Object.freeze({at,length:duration,beats:Object.freeze([]),sample(hostSeconds){return poseAt(hostSeconds-at);}});
}
