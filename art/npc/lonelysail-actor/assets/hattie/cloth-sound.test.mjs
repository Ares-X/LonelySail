import assert from 'node:assert/strict';
import test from 'node:test';
import {duration,armAt,clothRub,sample} from './pose.mjs';
import {clothTrack,createClothSound} from './cloth-sound.mjs';
const dist=(a,b)=>Math.hypot(...a.map((x,i)=>x-b[i]));
test('while shoulder draws away from stationary wrist, rub means rising physical strain',()=>{
 let first=null,last=null;
 for(let i=0;i<=442;i++){
  const t=i/100,[a,b,c]=armAt(sample(t).shoulder),[q,r,s]=armAt(sample(t+.003).shoulder);
  assert.deepEqual(c,s);
  if(clothRub(t)>0){assert.ok(dist(q,r)+dist(r,s)>dist(a,b)+dist(b,c));first??=t;last=t;}
 }
 assert.ok(first>=1.22&&first<=1.25&&last>=1.49&&last<1.54);
 for(const t of [.62,1.11,1.73,1.94,2.65,3.17,3.38,4.25])assert.equal(clothRub(t),0);
});
test('mono render has exactly one connected quiet cloth rub, deterministic with silent rest',()=>{
 const rate=44100,track=clothTrack(rate);assert.deepEqual(track,clothTrack(rate));
 assert.equal(track.length,Math.ceil(rate*duration));
 let first=-1,last=-1,peak=0,outside=0,sum=0,n=0;
 for(let i=0;i<track.length;i++){
  const t=i/rate,x=track[i];
  if(!clothRub(t))outside+=Math.abs(x);
  if(x!==0){if(first<0)first=i;last=i;n++;}peak=Math.max(peak,Math.abs(x));sum+=x*x;
 }
 assert.equal(outside,0);assert.equal(last-first+1,n);
 assert.ok(first/rate>=1.22&&first/rate<1.24&&last/rate>1.50&&last/rate<1.53);
 assert.ok(peak>.027&&peak<.12,peak);assert.ok(Math.sqrt(sum/n)>.004);
 assert.throws(()=>clothTrack(12000),/sample rate/);
});
test('sound is prepared only on command; no old node survives a replay or stop',async()=>{
 let n=0;const live=new Set(),starts=[];
 const ctx={state:'suspended',sampleRate:22050,currentTime:2,destination:{},resume(){this.state='running';},close(){this.state='closed';},
  createBuffer(){return {copyToChannel(){}};},createBufferSource(){
   return {connect(){},disconnect(){},start(t,offset,span){starts.push([t,offset,span]);live.add(this);},
    stop(){live.delete(this);this.onended?.();}};
  }};
 const sound=createClothSound(()=>{n++;return ctx;});
 assert.equal(n,0);assert.equal(sound.start(1.32),null);await sound.prepare();
 assert.equal(live.size,0);const now=sound.start(1.26);
 assert.equal(now(),1.26);ctx.currentTime+=.214;assert.ok(Math.abs(now()-1.46)<1e-9);
 sound.start(2.1);assert.equal(live.size,1);assert.equal(starts[1][1],2.1);
 sound.stop();assert.equal(live.size,0);assert.equal(sound.start(duration),null);
 await sound.close();assert.equal(ctx.state,'closed');
});
test('leaving during audio setup discards the old context before replay',async()=>{
 let release;
 const pending=new Promise(done=>{release=done;});
 const first={state:'suspended',sampleRate:22050,createBuffer(){return {copyToChannel(){}};},
  resume(){if(this.state==='closed')throw Error('stale context');return pending;},
  close(){this.state='closed';}};
 const next={...first,state:'running'};
 let made=0;
 const sound=createClothSound(()=>++made===1?first:next);
 const setup=sound.prepare();await sound.close();assert.equal(first.state,'closed');
 await sound.prepare();assert.equal(made,2);
 release();await assert.rejects(setup,/did not start/);
 await sound.close();assert.equal(next.state,'closed');
});
