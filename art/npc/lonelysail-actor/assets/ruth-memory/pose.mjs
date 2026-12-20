import {ease,channel} from '../amos/film/timeline.js';
export const duration=3.6;
// No triggering a memory or advancing story; caller gives a clock.
const ring=.43;
const bail=Object.freeze([864,176]);
const guard=Object.freeze([815.5714,290]); // original table.lantern straight pipe at y=-30
const sounds=Object.freeze([[1.39,'shipLanternLoop']]);
export {bail,sounds};
export function samplePose(seconds,{yaw}={}){
 if(!Number.isFinite(seconds))throw Error('Ruth audition requires a finite story-clock sample');
 if(yaw!==undefined&&!Number.isFinite(yaw))throw Error('Ruth audition requires a finite yaw in degrees');
 const t=Math.max(0,Math.min(duration,seconds)),rise=ease(t,1.08,1.75),look=ease(t,.72,1.34);
 const breath=Math.sin(t*1.92)*.84;
 const shift=channel(t,[[0,0],[.65,-1.1],[1.4,-2.2],[2.05,.9],[3.6,1.5]]);
 const palm=[164+shift+rise*4,180+breath-9.2*rise];
 const pivot=.034*Math.sin(2.7*t)*rise;
 const resolve=([x,y])=>[palm[0]+ring*((x-bail[0])*Math.cos(pivot)-(y-bail[1])*Math.sin(pivot)),
  palm[1]+ring*((x-bail[0])*Math.sin(pivot)+(y-bail[1])*Math.cos(pivot))];
 const second=resolve(guard);
 const lantern={anchor:palm,rotation:pivot,scale:ring,grip:palm,bail:[...bail],guard:[...guard]};
 const blink=Math.max(0,1-Math.abs(t-.57)/.115,1-Math.abs(t-2.68)/.10);
 const head=[139+shift,66+breath-.65*look],tilt=.027-.055*look;
 let headYaw=(yaw??-23+look*45)/180*Math.PI;
 let pitch=-.105+.162*look,gaze=-.68+2.7*look,gazeY=1.85-2.13*look;
 if(yaw===undefined&&t<1.34){
  // Aim the opening glance at the stock lamp's painted flame core.
  // This is a screen-space cue with an authored nod, not a 3D eyeline.
  const core=resolve([864,324]);
  const lampYaw=Math.atan2(core[0]-head[0],core[1]-head[1]);
  const turn=ease(t,.66,1.34),eye=ease(t,.47,1.17);
  headYaw=lampYaw+(22/180*Math.PI-lampYaw)*turn;
  pitch=.22+(-.163)*turn;
  gaze=1.28+(.74)*eye;
  gazeY=3.18-3.46*eye;
 }
 // Child throat follows the mandible; its lower insertion follows the shoulder jacket.
 const neck={jaw:[head[0]+2.15*Math.sin(headYaw)-16.6*Math.sin(tilt),head[1]+16.6],
     collar:[139+.51*shift,105+.42*breath],jawHalfWidth:6.35,collarHalfWidth:7.6};
 return {t,breath,palm,second,lantern,head,neck,hip:[140+shift*.36,204],
     feet:[[129,283],[157,283]],modelYaw:headYaw,tilt,pitch,blink,
     gaze,gazeY,snap:0,light:{power:.68+.12*Math.sin(t*4.44)},
     face:{alert:.31+.10*look,lower:.54-.29*look,press:.92-.22*rise,slant:.09-.24*look}};
}
export function contactCues(previous,next,{playing=true}={}){
 if(!playing||!Number.isFinite(previous)||!Number.isFinite(next)||next<previous)return [];
 return sounds.filter(([t])=>previous<t&&next>=t).map(([t,cue])=>({t,cue}));
}
