import {ease} from '../amos/film/timeline.js';
import {anchors,duration,poseAt,wipePath} from './pose.mjs';

// A single soft wet-linen pass. Author-only, no imported audio: seeded
// noise with damped RBJ bands as in the baseline Amos Foley generator.
const TAU=2*Math.PI;
export function wetRubGain(seconds){
 if(seconds<=anchors.stroke||seconds>=anchors.wiped)return 0;
 const s=poseAt(seconds);
 if(!s.rubContact||s.u<=.245||s.u>=.758)return 0;
 const before=poseAt(seconds-.0015).u,after=poseAt(seconds+.0015).u;
 if(after<=before)return 0;
 const p=wipePath(before),q=wipePath(after);
 const speed=Math.hypot(...p.map((x,i)=>x-q[i]))/.003;
 return ease(s.u,.245,.39)*(1-ease(s.u,.58,.758))*Math.min(1,speed/1.88);
}
function band(rate,hz,q){
 const w=TAU*hz/rate,a=Math.sin(w)/(2*q),b=2*Math.cos(w)/(1+a),c=(1-a)/(1+a),k=Math.sqrt(a/(1+a));
 let x0=0,x1=0,y0=0,y1=0;
 return x=>{const y=k*(x-x1)+b*y0-c*y1;x1=x0;x0=x;y1=y0;y0=y;return y;};
}
export function wetRubTrack(rate=48000){
 if(!Number.isInteger(rate)||rate<22050||rate>96000)throw RangeError('Unsupported author sample rate');
 const pcm=new Float32Array(Math.ceil(duration*rate));
 const bank=[[245,1.19,.28],[526,1.16,.52],[880,.92,.49],[1570,1.4,.24],[2600,1.10,.09]].map(([f,q,g])=>[band(rate,f,q),g]);
 let rng=1186172,smooth=0,drag=0;
 // Narrow generation loop; outside contact PCM is allocated zero.
 for(let i=Math.ceil(anchors.stroke*rate);i<Math.floor(anchors.wiped*rate);i++){
  const t=i/rate,g=wetRubGain(t);
  if(!g)continue;
  const w=((rng=(Math.imul(1664525,rng)+1013904223)>>>0)/2147483648)-1;
  smooth=.68*smooth+.32*w;drag=.979*drag+.021*w;
  const fabric=bank.reduce((v,[f,m])=>v+m*f(w*.64+smooth*.77),0);
  pcm[i]=.021*g*(.92+.07*Math.sin(t*83.5)+.05*Math.sin(t*199.6+.53*Math.cos(t*25)))*(fabric+drag*.30);
 }
 return pcm;
}
export function createWetRub(makeContext=()=>new AudioContext()){
 let ctx,buffer,active;
 function stop(){
  if(!active)return;
  const old=active;active=null;old.stop();old.disconnect();
 }
 return {
  async prepare(){
   if(!ctx){
    ctx=makeContext();const pcm=wetRubTrack(ctx.sampleRate);
    buffer=ctx.createBuffer(1,pcm.length,ctx.sampleRate);buffer.copyToChannel(pcm,0);
   }
   const preparing=ctx;
   if(preparing.state!=='running')await preparing.resume();
   if(ctx!==preparing||preparing.state!=='running')throw Error('Author audio context did not start');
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
   const closing=ctx; ctx=buffer=undefined;
   if(closing&&closing.state!=='closed')return closing.close();
  }
 };
}
