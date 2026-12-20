const ease=(t,a,b)=>{const q=Math.min(1,Math.max(0,(t-a)/(b-a)));return q*q*(3-2*q)};
const lerp=(a,b,u)=>a+(b-a)*u;
const unit=u=>Math.min(1,Math.max(0,u));
const inertia=(t,a,b)=>{const u=unit((t-a)/(b-a));return u**3*(10+u*(-15+6*u));};
const pointMix=(a,b,u)=>a.map((v,i)=>lerp(v,b[i],u));
export const duration=4.28;
export const action=Object.freeze({touch:.61,open:.84,held:1.79,look:1.96,close:2.81,shut:3.59,release:3.73});
export const casePlan=Object.freeze({center:[278,246],half:58,depth:51,height:15,reach:18,heldAngle:1.06});
export function project(x,y,z){
 const [u,v]=casePlan.center;
 return [u+x+.24*z,v-y+.40*z];
}
export function caseLid(x,z,a){
 return project(x,casePlan.height+z*Math.sin(a),z*Math.cos(a));
}
export function eliSample(seconds,{yaw}={}){
 if(!Number.isFinite(seconds)||yaw!==undefined&&!Number.isFinite(yaw))throw Error('Finite author time/angle required');
 const t=Math.min(duration,Math.max(0,seconds));
 const turn=inertia(t,action.open,action.held)-inertia(t,action.close,action.shut);
 const load=ease(t,action.touch,action.open)*(1-ease(t,action.open,1.31));
 const catchLoad=ease(t,3.35,action.shut)*(1-ease(t,action.shut,3.87));
 const attention=ease(t,.13,.78)*(1-ease(t,3.48,4.16));
 const angle=casePlan.heldAngle*turn;
 const grip=caseLid(casePlan.reach,casePlan.depth,angle);
 const right0=[359,254],ready=ease(t,.12,action.touch)*(1-ease(t,action.release,4.08));
 const right=pointMix(right0,grip,ready);
 const left=project(-casePlan.half,7,casePlan.depth*.83);
 const shoulder=[222+4.4*attention+3.15*load+1.3*catchLoad,158+5.2*attention+3.8*load+1.9*catchLoad];
 const head=[226+7.4*attention+1.55*load,105+5.8*attention+2.5*load+1.05*catchLoad];
 return {t,angle,grip,right,left,shoulder,head,ready,load,catchLoad,engaged:t>=action.touch&&t<=action.release,
  expression:{
   yaw:.09,modelYaw:(yaw??(-4+12*attention))*Math.PI/180,
   pitch:.06+.19*attention,tilt:-.047+.07*attention,blink:Math.max(0,1-Math.abs(t-.31)/.078,1-Math.abs(t-2.54)/.092),
   gaze:1.37*attention,gazeY:.64+1.05*attention,snap:.28,light:{power:.53},
   face:{alert:.41-.11*attention,lower:.44+.23*attention,press:.55+.31*attention,slant:.06}
  }};
}
