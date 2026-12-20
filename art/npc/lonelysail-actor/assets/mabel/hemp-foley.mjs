import {ease} from '../amos/film/timeline.js';
import {duration,poseAt} from './pose.mjs';

// Dry, seeded hemp rasp; the old knot is the only source. No glass clink,
// wet cloth or recorded audio is used. Undo stops making friction.
export function hempLevel(t){
 if(t<=3.44||t>=4.68)return 0;
 const a=poseAt(t),b=poseAt(t+.001);
 if(!a.guide||a.tension===0||b.tension<=a.tension||b.drawSlack>=a.drawSlack)return 0;
 const gap=Math.hypot(...a.knot.map((v,i)=>v-a.guide[i]));
 const pressure=ease(2.05-gap,0,.26),travel=ease((b.tension-a.tension)*1000,.045,.61);
 return pressure*travel;
}
export function hempTrack(hz=48000){
 if(!Number.isInteger(hz)||hz<22050||hz>96000)throw new RangeError('Author sample rate out of range');
 const result=new Float32Array(Math.ceil(duration*hz));
 let prng=1020393,lo=0,lo2=0;
 const slow=1-Math.exp(-2*Math.PI*430/hz),fast=1-Math.exp(-2*Math.PI*3150/hz);
 for(let i=Math.ceil(4.4*hz);i<Math.ceil(4.68*hz);i++){
  const t=i/hz,k=hempLevel(t);
  if(!k)continue;
  const noise=((prng=(Math.imul(1664525,prng)+1013904223)>>>0)/2147483648)-1;
  lo+=slow*(noise-lo);lo2+=fast*(noise-lo2);
  const strands=.87+.12*Math.cos(571*t+1.1*Math.sin(69*t))+.096*Math.sin(337*t);
  result[i]=.061*k*((lo2-lo)*.87+lo*.33)*strands;
 }
 return result;
}
export function createHempSound(makeContext=()=>new AudioContext()){
 let ctx,buffer,active;
 function stop(){
  if(!active)return;
  const old=active;active=null;old.stop();old.disconnect();
 }
 return {
  async prepare(){
   if(!ctx){
    ctx=makeContext();const pcm=hempTrack(ctx.sampleRate);
    buffer=ctx.createBuffer(1,pcm.length,ctx.sampleRate);buffer.copyToChannel(pcm,0);
   }
   const preparing=ctx;
   if(preparing.state!=='running')await preparing.resume();
   if(preparing!==ctx||preparing.state!=='running')throw Error('Author audio context did not start');
  },
  start(t){
   if(!Number.isFinite(t)||t<0||t>=duration||ctx?.state!=='running')return null;
   stop();
   const node=ctx.createBufferSource(),start=ctx.currentTime+.014;
   node.buffer=buffer;node.connect(ctx.destination);active=node;
   node.onended=()=>{if(active===node)active=null;node.disconnect();};
   node.start(start,t,duration-t);
   return ()=>Math.min(duration,t+Math.max(0,ctx.currentTime-start));
  },
  stop,
  close(){
   stop();
   const closing=ctx;ctx=buffer=undefined;
   if(closing&&closing.state!=='closed')return closing.close();
  }
 };
}
