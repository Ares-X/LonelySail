import {cutPasses,duration,planingContact} from './pose.mjs';

// Author-only mono wood scrape. Reuse the deterministic LCG and RBJ
// band-pass method in the pinned Amos make-foley.mjs (402f6cc9,
// blob 8dbaa84865e3c459c4eac2d5f82ed5faf3bb87de); different resonances,
// motion, and source. No runtime copy of other cues or source recordings.
const TAU=2*Math.PI,unit=x=>Math.max(0,Math.min(1,x));
const env=(x,w)=>{const t=unit(x/w);return t*t*(3-2*t);};
function band(rate,hz,q){
 const phase=TAU*hz/rate, alpha=Math.sin(phase)/(2*q);
 const c=Math.sqrt(alpha/(1+alpha)),a=2*Math.cos(phase)/(1+alpha),b=(1-alpha)/(1+alpha);
 let x1=0,x2=0,y1=0,y2=0;
 return x=>{const y=c*(x-x2)+a*y1-b*y2;x2=x1;x1=x;y2=y1;y1=y;return y;};
}
export function planingTrack(rate=48000){
 if(!Number.isInteger(rate)||rate<22050||rate>96000)throw RangeError('Unsupported author audio sample rate');
 const pcm=new Float32Array(Math.ceil(rate*duration));
 for(const [i,[on,off]] of cutPasses.entries()){
  let seed=0x419ad73d+i*396395,grain=0,pressed=0,held=0;
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const ranges=[[145,.79,.19],[321,1.21,.50],[863,1.15,.51],[1780,1.68,.32],[3570,1.70,.125],[5520,1.18,.057]];
  const modes=ranges.map(([f,q,a])=>[band(rate,f*(i===0?1:.932),q),a]);
  const bite=band(rate,2180,2.15),body=band(rate,397,.8);
  for(let n=Math.ceil(on*rate);n<Math.ceil(off*rate);n++){
   const t=n/rate,u=(t-on)/(off-on);
   const contact=planingContact(t);
   if(!contact)continue;
   const v=unit(contact.speed/129),x=contact.x;
   // Irregular grain along travel, unrelated to the animation frame rate.
   const ridges=.64+.26*Math.sin(x*.143+.54*Math.sin(x*.298))+.10*Math.sin(x*.49+1.3);
   const air=2*random()-1;
   grain=.86*grain+.14*air;
   if(random()<.0035+.0058*v){pressed=.25+.51*random();held=random()-.5;}
   pressed*=Math.exp(-1/(rate*.0014));
   let wood=0;
   for(const [resonance,gain] of modes)wood+=resonance(air+pressed*held*.72)*gain;
   const f=env(t-on,.095)*env(off-t,.067)*(.42+.58*contact.load)*v**.40;
   const rasp=wood*(.49+.40*ridges)+grain*.27+pressed*(bite(air)*.17+body(held)*.18);
   pcm[n]=(i===0?.103:.093)*f*(.90+.11*Math.sin(38*u+.38))*rasp;
  }
 }
 return pcm;
}

export function createPlaneSound(makeContext=()=>new AudioContext()){
 let ctx, buffer, active=null, clock;
 function stop(){
  if(!active)return;
  const node=active;active=null;clock=null;
  node.stop();node.disconnect();
 }
 return {
   async prepare(){
    if(!ctx){
     ctx=makeContext();
     const pcm=planingTrack(ctx.sampleRate);
     buffer=ctx.createBuffer(1,pcm.length,ctx.sampleRate);buffer.copyToChannel(pcm,0);
    }
    const preparing=ctx;
    if(preparing.state!=='running')await preparing.resume();
    if(preparing!==ctx||preparing.state!=='running')throw Error('Author audio did not start');
   },
   start(offset){
    if(!Number.isFinite(offset)||offset<0||offset>=duration||ctx?.state!=='running')return null;
    stop();
    const node=ctx.createBufferSource();
    node.buffer=buffer;node.connect(ctx.destination);
    // One disposable source for the whole 5.62 s track, silent gaps included.
    // Picture and sound share this origin including the first render quantum.
    const origin=ctx.currentTime+.014;
    clock=()=>Math.min(duration,offset+Math.max(0,ctx.currentTime-origin));
    active=node;
    node.onended=()=>{if(active===node){active=null;clock=null;}node.disconnect();};
    node.start(origin,offset,duration-offset);
    return clock;
   },
   stop,
   close(){
    stop();
    const closing=ctx;ctx=buffer=undefined;
    if(closing&&closing.state!=='closed')return closing.close();
   }
 };
}
