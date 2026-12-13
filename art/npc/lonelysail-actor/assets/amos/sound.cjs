const {execFileSync:run}=require('node:child_process');
const rate=44100,raw=['-ar','44100','-ac','1','-f','f32le'];
function read(file) {
 const b=run('ffmpeg',['-loglevel','error','-i',file,...raw,'-'],{maxBuffer:4<<20});
 return new Float32Array(b.buffer,b.byteOffset,b.length/4);
}
const rain=read('hut-ambience.mp3'), poker=read('stirFire.wav');
const out=new Float32Array(rate*10*2);
let state=12671;
const rand=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/2147483648-1);
const TAU=2*Math.PI;
const clamp=x=>Math.max(0,Math.min(1,x));
const env=(t,d)=>t<0||t>=d?0:Math.sin(Math.PI*t/d)**1.3;
function knock(t,f) {
 if(t<0||t>.24)return 0;
 return (.09*Math.sin(TAU*f*t)+.05*Math.sin(2.43*TAU*f*t)+.024*rand())*Math.exp(-t*38)*clamp(t*1400);
}
let phase=0,hiss=0;
for(let i=0;i<out.length/2;i++){
 const t=i/rate,creak=t-.72;
 const bed=1.58-.49*clamp(Math.min((t-3.82)/.18,(6.24-t)/.24));
 const slope=clamp(creak/.49);
 phase+=TAU*(970-258*slope+146*Math.sin(slope*5)+15*Math.sin(87*creak)+rand()*44)/rate;
 const friction=env(creak,.46)*(.45+.36*Math.sin(creak*39)+.19*rand());
 const wire=friction*(.042*Math.sin(phase)+.023*Math.sin(phase*2.014)+rand()*.012)+knock(t-.687,763)*.45;
 const landing=knock(t-190/24,147)+knock(t-7.949,419)*.47;
 const fire=(poker[i-Math.round(rate*9.025)]||0)*.37;
 hiss=.95*hiss+.05*rand();
 const fade=clamp(Math.min(t/.095,(10-t)/.19));
 out[2*i]=fade*(bed*rain[i]+.021*hiss+wire+landing+.57*fire);
 out[2*i+1]=fade*(bed*rain[i]+.021*hiss+.57*(wire+landing)+fire);
}
run('ffmpeg',['-v','error','-y','-ar','44100','-ac','2','-f','f32le','-i','-','-c:a','libmp3lame','-b:a','160k','hut.mp3'],{input:Buffer.from(out.buffer)});
