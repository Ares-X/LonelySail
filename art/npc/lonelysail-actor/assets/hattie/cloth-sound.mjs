import {duration,clothRub} from './pose.mjs';

// Author-only linen rub. Existing actor Foley convention: seeded broadband
// noise with a few RBJ filter bands (Amos make-foley.mjs at 402f6cc9).
// No other recording, built media, vocal or picture-frame sound.
const TAU=2*Math.PI;
function band(rate,hz,q){
 const p=TAU*hz/rate,a=Math.sin(p)/(2*q),b=2*Math.cos(p)/(1+a),c=(1-a)/(1+a),k=Math.sqrt(a/(1+a));
 let x0=0,x1=0,y0=0,y1=0;
 return x=>{const y=k*(x-x1)+b*y0-c*y1;x1=x0;x0=x;y1=y0;y0=y;return y;};
}
export function clothTrack(rate=48000){
 if(!Number.isInteger(rate)||rate<22050||rate>96000)throw new RangeError('Unsupported author audio sample rate');
 const track=new Float32Array(Math.ceil(rate*duration));
 const modes=[[262,1.22,.29],[682,1.50,.63],[1510,1.16,.45],[3130,1.58,.15],[5030,1.14,.055]];
 const bank=modes.map(([f,q,g])=>[band(rate,f,q),g]);
 let seed=376129,grain=0,fleck=0;
 for(let n=0;n<track.length;n++){
  const t=n/rate;const pressure=clothRub(t);
  if(!pressure)continue;
  const white=((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/2147483648)-1;
  grain=.87*grain+.13*white;fleck=.98*fleck+.02*white;
  const cloth=bank.reduce((sum,[res,gain])=>sum+res(white+.55*grain)*gain,0);
  track[n]=.042*pressure*(.80+.12*Math.sin(t*61.7)+.11*Math.sin(t*129+.5*Math.cos(t*36)))*(cloth+.22*fleck);
 }
 return track;
}

export function createClothSound(makeContext=()=>new AudioContext()){
 let ctx,buffer,active;
 function stop(){
  if(!active)return;
  const node=active;active=null;node.stop();node.disconnect();
 }
 return {
  async prepare(){
   if(!ctx){
    ctx=makeContext();
    const samples=clothTrack(ctx.sampleRate);
    buffer=ctx.createBuffer(1,samples.length,ctx.sampleRate);buffer.copyToChannel(samples,0);
   }
   const preparing=ctx;
   if(preparing.state!=='running')await preparing.resume();
   if(preparing!==ctx||preparing.state!=='running')throw Error('Author audio did not start');
  },
  start(offset){
   if(!Number.isFinite(offset)||offset<0||offset>=duration||ctx?.state!=='running')return null;
   stop();
   const node=ctx.createBufferSource();node.buffer=buffer;node.connect(ctx.destination);
   const origin=ctx.currentTime+.014;
   active=node;
   node.onended=()=>{if(active===node)active=null;node.disconnect();};
   node.start(origin,offset,duration-offset);
   return ()=>Math.min(duration,offset+Math.max(0,ctx.currentTime-origin));
  },
  stop,
  close(){
   stop();
   const closing=ctx;ctx=buffer=undefined;
   if(closing&&closing.state!=='closed')return closing.close();
  }
 };
}
