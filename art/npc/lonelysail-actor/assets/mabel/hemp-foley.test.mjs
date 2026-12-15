import test from 'node:test';
import assert from 'node:assert/strict';
import {poseAt,duration,cues} from './pose.mjs';
import {hempTrack,hempLevel,createHempSound} from './hemp-foley.mjs';
test('dry rope sounds only once while it is physically sliding against the one tensioned knot',()=>{
 for(const rate of [44100,48000]){
  const pcm=hempTrack(rate),a=pcm.findIndex(v=>v!==0),b=pcm.findLastIndex(v=>v!==0);
  assert.ok(a/rate>4.46&&b/rate<4.68&&(b-a)/rate>.14);
  let rms=0,peak=0;
  for(let i=a;i<=b;i++){
   const s=poseAt(i/rate),t=poseAt((i+1)/rate);
   assert.ok(s.needle.tail[2]<14&&s.tension>0&&t.tension>=s.tension&&s.guide);
   assert.ok(Math.hypot(...s.knot.map((x,j)=>x-s.guide[j]))<2.05);
   rms+=pcm[i]*pcm[i];peak=Math.max(peak,Math.abs(pcm[i]));
  }
  assert.ok(Math.sqrt(rms/(b-a+1))>.001&&peak<.065);
  assert.deepEqual(pcm,hempTrack(rate));
 }
 for(const t of [.20,cues.acquire,cues.give,cues.drawEnd,4.38,4.68,cues.tight,duration])assert.equal(hempLevel(t),0);
});
test('leaving during audio setup discards the old context before replay',async()=>{
 let release;
 const pending=new Promise(done=>{release=done;});
 const first={state:'suspended',sampleRate:22050,createBuffer(){return {copyToChannel(){}};},
  resume(){if(this.state==='closed')throw Error('stale context');return pending;},
  close(){this.state='closed';}};
 const next={...first,state:'running'};
 let made=0;
 const sound=createHempSound(()=>++made===1?first:next);
 const setup=sound.prepare();await sound.close();assert.equal(first.state,'closed');
 await sound.prepare();assert.equal(made,2);
 release();await assert.rejects(setup,/did not start/);
 await sound.close();assert.equal(next.state,'closed');
});
