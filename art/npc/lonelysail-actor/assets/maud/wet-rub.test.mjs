import assert from 'node:assert/strict';
import test from 'node:test';
import {anchors,deskY,duration,poseAt,project,rightSleeve} from './pose.mjs';
import {wetRubGain,wetRubTrack,createWetRub} from './wet-rub.mjs';
const dist=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
test('bending changes only the drop late in the gesture, retains the same shoulder and cuff',()=>{
 for(let i=0;i<=516;i++){
  const s=poseAt(i/100),r=rightSleeve(s);
  assert.deepEqual(r.wrist,s.right.map((v,i)=>v+[13,1,-.9][i]));
  if(s.t<=3.63){assert.equal(r.weight,0);assert.equal(r.joint,null);continue;}
  assert.ok(r.weight>0&&r.weight<=1);
  assert.ok(Math.abs(dist(r.shoulder,r.joint)-94)<1e-10&&Math.abs(dist(r.wrist,r.joint)-97)<1e-10);
  assert.ok(r.joint[1]+10<deskY&&r.joint[2]<s.center[2]-10);
 }
 const end=rightSleeve(poseAt(duration));
 assert.equal(end.weight,1);assert.ok(end.joint[1]>209);
 for(const yaw of [-20,0,20]){
  const a=project(end.shoulder,yaw),b=project(end.joint,yaw),c=project(end.wrist,yaw);
  const mid=a.map((p,i)=>.25*p+.50*project(end.oldBend,yaw)[i]+.25*c[i]);
  assert.ok(dist(b,mid)>=9.5);
 }
});
test('PCM has one short damp rub only during moving contact; no events for pool, set-down or release',()=>{
 for(const rate of [44100,48000]){
  const pcm=wetRubTrack(rate),first=pcm.findIndex(v=>v!==0),last=pcm.findLastIndex(v=>v!==0);
  assert.ok(first/rate>anchors.stroke&&last/rate<anchors.wiped);
  assert.ok((last-first)/rate>=.24&&(last-first)/rate<=.37);
  let energy=0,peak=0;
  for(let i=first;i<=last;i++){
   const s=poseAt(i/rate);assert.ok(s.rubContact&&s.u>.245&&s.u<.758);
   energy+=pcm[i]**2;peak=Math.max(peak,Math.abs(pcm[i]));
  }
  const rms=Math.sqrt(energy/(last-first+1));
  assert.ok(rms>.003&&rms<.02);assert.ok(peak>.015&&peak<.10);
  assert.deepEqual(pcm,wetRubTrack(rate));
 }
 for(const t of [0,.9,anchors.ragOn,anchors.stroke,anchors.wiped,anchors.ragOff,anchors.seated,anchors.released,duration])assert.equal(wetRubGain(t),0);
 assert.throws(()=>wetRubTrack(10),/sample rate/);
});
test('audio context requires explicit prepare; overlapping restarts and repeated pause release the old node',async()=>{
 let prepared=0,launched=[];
 const ctx={sampleRate:44100,state:'suspended',currentTime:3,destination:{},
  createBuffer(){return {copyToChannel(){}};},createBufferSource(){
   const f={start(...args){f.args=args;},stop(){assert.ok(!f.stopped);f.stopped=true;},connect(){},disconnect(){f.disconnected=true;}};launched.push(f);return f;
  },async resume(){ctx.state='running';},close(){ctx.state='closed';}};
 const sound=createWetRub(()=>{prepared++;return ctx;});
 assert.equal(prepared,0);assert.equal(sound.start(0),null);
 await sound.prepare();await sound.prepare();assert.equal(prepared,1);
 const a=sound.start(0);assert.equal(a(),0);
 const b=sound.start(2.09);assert.ok(launched[0].stopped&&launched[0].disconnected);
 near(b(),2.09);ctx.currentTime=3.114;near(b(),2.19);
 sound.stop();sound.stop();assert.ok(launched[1].stopped&&launched[1].disconnected);
 await sound.close();assert.equal(ctx.state,'closed');
});
function near(a,b){assert.ok(Math.abs(a-b)<1e-9,a+' != '+b);}
