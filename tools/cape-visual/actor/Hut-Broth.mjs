// #549 / #805. One optional A/B performance. No scene script, player portrait, or second clock.
import {sample,score} from './film/score.js';
import {keeper,palm} from './film/keeper-serving-review.mjs';
import {lightAt} from './film/light.js';
import {ginger} from './film/film-broth-export.mjs';
import {actorDesk} from './Actor-Desk.mjs';
const move=score.amos_broth;
const clamp=(a,b,x)=>Math.min(b,Math.max(a,x));
export const authored=Object.freeze({prelude:3,sourceStart:1.89,action:move.length-1.89,total:3+move.length-1.89,tableScale:.38,
 // Actual final original painted bowl foot: s.bowlY=363, source ellipse 45+7.
 oldLanding:Object.freeze([449,415]), oldImpact:3.35,pourImpact:.69});
export function sampleHut(roomSeconds,{reduced=false}={}){
 if(!Number.isFinite(roomSeconds))throw new TypeError('Hut time must be finite');
 const time=clamp(0,authored.total,roomSeconds), t=reduced?move.length:clamp(authored.sourceStart,move.length,time-authored.prelude+authored.sourceStart);
 const actor=sample('amos_broth',t,t);
 return {roomTime:time,t,actor,reduced};
}
export function authoredCues(a,b){
 return move.beats.flatMap(([t,id])=>{
  const at=authored.prelude+(t-authored.sourceStart);
  return t>=authored.sourceStart&&a<at&&b>=at?[{id,at,origin:'amos'}]:[];
 });
}
export function paintBrothLayers(frame,{scale=authored.tableScale,landing,slope=0}={}){
 let cuff=null;
 const matrix=(p,q)=>{
  const b=landing??q.bowl,[x,y]=Array.isArray(b)?b:[b.x,b.y];
  if(!(scale>0&&Number.isFinite(x)&&Number.isFinite(y)&&Number.isFinite(slope)))throw new TypeError('Actual bowl screen anchor is required');
  p.save();p.transform(scale,scale*slope,0,scale,x-scale*authored.oldLanding[0],
   y-scale*(authored.oldLanding[1]+slope*authored.oldLanding[0]));
 };
 return {
  behindWorktop(p,anchors){
   matrix(p,anchors);
   try{cuff=keeper(p,{...frame.actor,light:lightAt(frame.roomTime),reviewNoStove:true});}finally{p.restore();}
  },
  atWorktop(p,anchors){
   if(!Number.isFinite(cuff))throw Error('Keeper layer must precede the worktop layer');
   matrix(p,anchors);
   try{palm(p,frame.actor,cuff);ginger(p,frame.actor,frame.t);}finally{p.restore();}
  },
 };
}
export function roomMix(seconds,reduced=false){
 const q=reduced?1:clamp(0,1,seconds/authored.prelude);
 return q===1?{exteriorMultiplier:0,interiorGain:1}:q===0?{exteriorMultiplier:1,interiorGain:0}
    :{exteriorMultiplier:Math.cos(q*Math.PI/2),interiorGain:Math.sin(q*Math.PI/2)};
}
// Canvas must belong to the hut overlay, never the shared main engine canvas.
// The passed stage performs its existing (background, actor behind, worktop,
// actor props, foreground) composite. Do not keep the stock static bowl in it.
export function createHutBrothSession({overlayCanvas,stage,audio}){
 if(!overlayCanvas||typeof stage?.paint!=='function')throw new TypeError('An owned Canvas2D stage is required');
 let slot=null;const seen=new WeakSet(), notReady=Symbol('room did not composite');
 function display(held,frame){
  const layers=paintBrothLayers(frame,stage.actorPlacement);
  const receipt=stage.paint(overlayCanvas.getContext('2d'),held.snapshot,frame,layers);
  if(receipt===false)throw notReady;
  held.frame=frame;return frame;
 }
 function leave(){
  if(!slot)return;
  const old=slot;slot=null;
  try{old.desk.release();}finally{old.bed?.close?.();}
 }
 function mix(s){s.bed?.mix?.(roomMix(s.elapsed,s.reduced));}
 function enter(input){
  const reduced=!!input.reducedMotion;
  const h={clock:input.clockS,elapsed:0,reduced,snapshot:input.snapshot,paused:false};
  h.desk=actorDesk(overlayCanvas,{reduced,playFoley:c=>audio?.playFoley?.(c)});
  slot=h;
  try{
   const first=h.desk.use({id:'amos-pell',bind:()=>({paint:t=>display(h,sampleHut(t,{reduced})),cues:authoredCues,
    release(){overlayCanvas.getContext('2d').setTransform(1,0,0,1,0,0);}})});
   if(!first){leave();return false;}
   h.bed=audio?.openBed?.({interior:'hut-ambience',exterior:'inherit'});
   mix(h);
   return first;
  }catch(err){leave();if(err===notReady)return false;throw err;}
 }
 function presented(input){
  const {scene,transfer,clockS,paused=false}=input;
  if(scene!=='room'){leave();return;}
  if(!Number.isFinite(clockS))throw new TypeError('Host frame seconds must be finite');
  if(!slot){
   if(!transfer||transfer.portal!=='door'||seen.has(transfer))return;
   const first=enter(input);if(first)seen.add(transfer);return first;
  }
  const h=slot,dt=clockS-h.clock;
  if(dt<0)throw new RangeError('Host clock is monotonic');
  h.clock=clockS;h.snapshot=input.snapshot;
  if(paused){
   if(!h.paused){h.desk.pause();h.paused=true;}
   return h.frame;
  }
  if(h.paused){h.desk.resume();h.paused=false;return h.frame;}
  const next=clamp(0,authored.total,h.elapsed+dt);
  if(next===h.elapsed)return h.frame;
  h.elapsed=next;
  return drawWithLease(h,()=>h.desk.advance(next));
 }
 function drawWithLease(h,paint){
  try{const out=paint();mix(h);return out;}
  catch(err){leave();if(err===notReady)return false;throw err;}
 }
 function seek(seconds){
  if(!slot)return;
  const h=slot;h.elapsed=sampleHut(seconds).roomTime;
  return drawWithLease(h,()=>h.desk.seek(h.elapsed));
 }
 function replay(){
  if(!slot)return;
  const h=slot;h.elapsed=0;h.paused=false;
  return drawWithLease(h,()=>h.desk.replay());
 }
 return {presented,seek,replay,leave};
}
