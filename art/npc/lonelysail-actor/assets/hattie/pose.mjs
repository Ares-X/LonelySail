import {ease,channel} from '../amos/film/timeline.js';
export const duration=4.42,action='hattie_photo_glance';
export const RAD=Math.PI/180;
export const counterY=224;
const freeze=v=>Object.freeze(v);
export const frame=freeze({c:freeze([372,108,45]),u:freeze([.56,0,Math.sqrt(1-.56**2)]),
 normal:freeze([-Math.sqrt(1-.56**2),0,.56]),halfW:34,halfH:26});
export const hand=freeze({palm:freeze([252,219.5,25]),index:freeze([259,counterY,31]),
 middle:freeze([249,counterY,34.3]),ring:freeze([242,counterY,32.0])});
export const key=freeze([.68,-.362,.638]);
export const rest=[176,89,-7];
export const cue=freeze({eyeStart:.40,headStart:.72,shoulderStart:.92,onPhoto:1.66,away:2.74});
const dprod=(x,y)=>x.reduce((z,v,i)=>z+v*y[i],0);
const diff=(x,y)=>x.map((v,i)=>v-y[i]);
export function atFrame(u,v,front=0){return frame.c.map((p,i)=>p+u*frame.u[i]+front*frame.normal[i]+(i===1?v:0));}
export function project([x,y,z],view=0){
 const a=view*RAD,c=Math.cos(a),s=Math.sin(a);
 return [238+(x-238)*c+z*s,y+.214*(z*c-(x-238)*s)];
}
export function gazeTarget(head,axis){
 const denom=dprod(axis,frame.normal);
 if(denom>=-1e-7)return null;
 const rayT=dprod(diff(frame.c,head),frame.normal)/denom;
 if(rayT<=0)return null;
 const where=head.map((x,i)=>x+rayT*axis[i]),from=diff(where,frame.c);
 return {where,distance:rayT,u:dprod(from,frame.u),v:from[1]};
}
const shoulderFullAt=1.93;
const shoulderAt=t=>ease(t,cue.shoulderStart,shoulderFullAt)*(1-ease(t,2.97,4.10));
export function sample(seconds){
 if(!Number.isFinite(seconds))throw RangeError('Hattie preview needs a finite time');
 const t=Math.max(0,Math.min(duration,seconds));
 const eyes=ease(t,cue.eyeStart,1.12)*(1-ease(t,2.68,3.35));
 const turn=ease(t,cue.headStart,cue.onPhoto)*(1-ease(t,cue.away,3.91));
 const shoulder=shoulderAt(t);
 const head=[rest[0]+3.5*shoulder,rest[1]+.85*Math.sin(t*2.47)+1.7*shoulder,rest[2]+1.4*shoulder];
 const photo=diff(frame.c,head),theta=Math.atan2(photo[0],photo[2]),vert=Math.atan2(photo[1],Math.hypot(photo[0],photo[2]));
 const eyeYaw=.111*eyes,headYaw=.10+(theta-.111-.10)*turn;
 const yaw=headYaw+eyeYaw,headPitch=.032+(vert-.032)*turn;
 const axis=[Math.sin(yaw)*Math.cos(headPitch),Math.sin(headPitch),Math.cos(yaw)*Math.cos(headPitch)];
 const intercept=gazeTarget(head,axis);
 const looks=!!intercept&&Math.abs(intercept.u)<=frame.halfW-3&&Math.abs(intercept.v)<=frame.halfH-3;
 const blink=channel(t,[[0,0],[.20,0],[.253,.92],[.309,0],[2.62,0],[2.681,.81],[2.742,0],[4.42,0]]);
 return {t,head,headYaw,headPitch,eyeYaw,axis,shoulder,blink,looks,intercept,hand,
  phase:t<cue.eyeStart?'rest':t<cue.headStart?'eyes':t<cue.onPhoto?'turn':t<cue.away?'look':'return'};
}

// Only the working sleeve moves: shoulder and elbow pull against the wrist
// already resting on the counter. This is the same arm the shot paints.
export const armAt=s=>[[225+3.2*s,155+1.9*s,3],[248+7*s,199,24],[242.75,218.2,23]];
const span=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
const length=s=>{const [a,b,c]=armAt(s);return span(a,b)+span(b,c);};
const base=length(0),stroke=length(1)-base;
const drawAt=t=>(length(shoulderAt(t))-base)/stroke;
export function clothRub(t){
 if(t<=cue.shoulderStart||t>=shoulderFullAt)return 0;
 const strain=drawAt(t);
 // The loose sleeve gathers before sliding. Only the outward draw rubs;
 // falling tension as she returns is deliberately silent.
 if(strain<=.16||strain>=.54)return 0;
 const rate=(drawAt(t+.0025)-drawAt(t-.0025))/.005;
 if(rate<=0)return 0;
 return ease(strain,.16,.28)*(1-ease(strain,.34,.54))*Math.min(1,rate/1.6);
}
