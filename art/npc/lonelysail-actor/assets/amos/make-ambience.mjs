// Beacon Cape. Original mono procedural rain and embers. Node + ffmpeg (libmp3lame).
// Write one full period with all events folded across the seam, including reflections.
import {execFileSync} from 'node:child_process';
import {strict as assert} from 'node:assert';
const rate=44100, duration=10, count=rate*duration, turn=2*Math.PI;
const track=new Float64Array(count);
let seed=41896;
const random=()=>(seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296;
const range=(lo,hi)=>lo+(hi-lo)*random();
function emit(start,seconds,sample) {
  const begin=Math.round(start*rate), n=Math.round(seconds*rate);
  for (let i=0; i<n; i++) track[(begin+i)%count]+=sample(i/rate,i/n);
}
// A full warm-up period leaves the digital filters in their periodic steady state.
const air=Float64Array.from(track,()=>range(-1,1));
function breeze(cutoff,level,cycle,shift) {
  const alpha=1-Math.exp(-turn*cutoff/rate);
  let out=0;
  for (let i=0;i<2*count;i++) {
    const j=i%count;
    out+=alpha*(air[j]-out);
    if (i>=count) track[j]+=out*level*(1+.13*Math.sin(turn*cycle*j/count+shift)+.053*Math.sin(turn*7*j/count));
  }
}
// Rain behind wood and glass. No deep rumble, notched high frequencies indoors.
breeze(86,-1.63,2,0);
breeze(356,1.31,2,0);
breeze(1426,.415,3,1.2);
breeze(4850,.114,1,.5);
breeze(78,-.21,1,1.1);
for (let i=0;i<2450;i++) {
  const start=duration*random(), damp=range(.002,.013), pitch=range(820,2970);
  const gain=range(.016,.132)*(.93+.22*Math.sin(turn*start/5));
  emit(start,6*damp,t=>gain*(1-Math.exp(-t*5300))*Math.exp(-t/damp)*
    (Math.sin(turn*pitch*t)+.31*Math.sin(turn*pitch*1.61*t)+range(-.51,.51)));
}
// A handful of larger drops on the wooden sill and faint drips on the glass.
for (let i=0;i<109;i++) {
  const at=duration*random(), pitch=range(.75,1.49), amp=range(.021,.206), life=range(.007,.023);
  for (const [hz,weight,tau] of [[396,.68,1],[638,.83,.69],[1217,.53,.46],[2480,.32,.19]]) {
    emit(at,6*life*tau,t=>amp*weight*Math.sin(turn*pitch*hz*t)*Math.exp(-t/(life*tau)));
  }
}
// Low fire breath and occasional paired pops. Separate rhythms from the rain.
const flame=Float64Array.from(air,()=>range(-1,1));
let low=0,mid=0;
for(let i=0;i<count*2;i++) {
  const j=i%count;
  low+=.018*(flame[j]-low); mid+=.069*(flame[j]-mid);
  if(i>=count) track[j]+=.9*(mid-low)*(.65+.21*Math.sin(turn*5*j/count)+.14*Math.cos(turn*11*j/count));
}
for (let i=0;i<43;i++) {
  const at=duration*random(), gain=range(.11,1.01);
  for (let j=0;j<1+i%4;j++) {
    const amp=gain/(j+1), hz=range(700,2770), length=range(.011,.056);
    emit(at+j*range(.009,.059),length,(t,u)=>amp*Math.exp(-7*u)*(1-Math.exp(-90*u))*
      (range(-1.1,1.1)+.71*Math.sin(turn*hz*t)+.61*Math.sin(turn*hz*.47*t)));
  }
}
const dry=track.slice();
for(const [seconds,amount] of [[.007,.134],[.016,.083],[.038,.046],[.069,.03]]) {
  const delay=Math.round(seconds*rate);
  for(let i=0;i<count;i++) track[i]+=amount*dry[(i+count-delay)%count];
}
const rms=arr=>Math.sqrt(arr.reduce((s,v)=>s+v*v,0)/arr.length);
const db=v=>+(20*Math.log10(v)).toFixed(2);
const scale=.027/rms(track);
// A very short raised-cosine edge keeps MP3 pre-echo below the rain at the loop point.
const wave=Float32Array.from(track,(v,i)=>v*scale*Math.sin(Math.PI/2*Math.max(0,Math.min(1,(count-41-i)/112,(i-40)/112)))**2);
const raw=['-f','f32le','-ar',String(rate),'-ac','1'], file='hut-ambience.mp3';
execFileSync('ffmpeg',['-v','error','-y',...raw,'-i','pipe:0','-c:a','libmp3lame','-b:a','96k','-write_xing','1',file],{input:Buffer.from(wave.buffer)});
const bytes=execFileSync('ffmpeg',['-v','error','-i',file,...raw,'pipe:1'],{maxBuffer:4<<20});
const audio=new Float32Array(bytes.buffer,bytes.byteOffset,bytes.byteLength/4);
const edge=Math.abs(audio[0]-audio[count-1]), peak=audio.reduce((v,x)=>Math.max(v,Math.abs(x)),0);
const levels=Array.from({length:10},(_,i)=>db(rms(audio.subarray(i*rate,(i+1)*rate))));
console.log({seconds:audio.length/rate,samples:audio.length,rms:db(rms(audio)),peak:db(peak),seam:db(edge),levels});
assert(audio.length===count && peak<.42 && edge<.002 && Math.max(...levels)-Math.min(...levels)<5);
