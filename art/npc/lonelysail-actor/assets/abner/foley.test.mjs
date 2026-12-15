import assert from 'node:assert/strict';
import test from 'node:test';
import {planingTrack,createPlaneSound} from './foley.mjs';
import {cutPasses,duration,sample,planingContact} from './pose.mjs';

const mod=Float64Array.of(.30,1.10,2.15,2.94);
const blocks=pcm=>pcm.map(x=>x*x).reduce((a,b)=>a+b,0);
test('pass windows come from the immutable continuous blade, not independent sound times',()=>{
 assert.deepEqual(cutPasses.flat(),Array.from(mod));assert.ok(Object.isFrozen(cutPasses[0]));
 for(const [a,b] of cutPasses){
  assert.equal(sample(a-.0001).cut,false);assert.equal(sample(b+.0001).cut,false);
  assert.equal(planingContact(a-.0001),null);assert.equal(planingContact(b+.0001),null);
  for(let t=a+.002;t<b-.001;t+=.005){
   const x=sample(t);assert.equal(x.cut,true);assert.equal(x.plane.lift,0);
   const contact=planingContact(t);
   assert.equal(contact.x,x.blade[0]);assert.equal(contact.load,x.load);assert.ok(contact.speed>0&&sample(t+.001).blade[0]>x.blade[0]);
  }
 }
});
test('real PCM deterministic at 44.1 kHz; two distinct sounds and bipolar samples',()=>{
 const rate=44100, a=planingTrack(rate), b=planingTrack(rate);
 assert.deepEqual(a,b);assert.equal(a.length,Math.ceil(duration*rate));
 const score=cutPasses.map(([l,r])=>a.slice(Math.ceil(l*rate),Math.ceil(r*rate)));
 for(const x of score){
  let peak=0,low=0,hi=0;
  for(const v of x){peak=Math.max(peak,Math.abs(v));if(v<0)low++;if(v>0)hi++;}
  assert.ok(low>x.length*.4&&hi>x.length*.4);
  assert.ok(peak>.05&&peak<.4,peak);
  assert.ok(blocks(x)/x.length>.00012);
 }
 assert.notDeepEqual(score[0].slice(0,24500),score[1].slice(0,24500));
});
test('48 kHz texture strictly zero before, between passes, in the contact hold and at close',()=>{
 const rate=48000,a=planingTrack(rate);
 const n=cutPasses.map(([lo,hi])=>[Math.ceil(lo*rate),Math.ceil(hi*rate)]);
 let active=0;
 for(let i=0;i<a.length;i++){
  const allowed=n.some(([l,h])=>i>=l&&i<h);
  if(!allowed)assert.equal(a[i],0);
  if(a[i]!==0)active++;
 }
 assert.ok(active>rate*1.5&&active<=rate*1.59);
 assert.equal(blocks(a.slice(rate*4.38)),0);
 assert.equal(a[Math.ceil(.3*rate)],0);
 assert.throws(()=>planingTrack(8000),/sample rate/);
});
test('clock, resume seek, cancellation and cleanup do not queue obsolete clips',async()=>{
 const live=[],calls=[];
 const ctx={state:'suspended',sampleRate:22050,currentTime:8,destination:{},
  async resume(){this.state='running';},async close(){this.state='closed';},
  createBuffer(_channels,n,rate){return {n,rate,copyToChannel(x){assert.equal(x.length,n);}};},
  createBufferSource(){
   return {connect(){},disconnect(){},start(at,off,span){live.push(this);calls.push([at,off,span]);},
    stop(){live.splice(live.indexOf(this),1);this.onended?.();}};
  }};
 let made=0;
 const s=createPlaneSound(()=>{made++;return ctx;});
 assert.equal(s.start(0),null);
 await s.prepare();assert.equal(made,1);assert.equal(live.length,0);
 const clock=s.start(.6);assert.equal(clock(),.6);
 assert.equal(live.length,1);ctx.currentTime+=.214;assert.ok(Math.abs(clock()-.8)<1e-10);
 const replay=s.start(2.35);assert.equal(live.length,1);assert.equal(replay(),2.35);
 assert.equal(calls[1][1],2.35);assert.equal(calls[1][2],duration-2.35);
 s.stop();s.stop();assert.equal(live.length,0);
 assert.equal(s.start(duration),null);assert.equal(s.start(NaN),null);
 await s.close();assert.equal(ctx.state,'closed');
});
test('leaving during audio setup discards the old context before replay',async()=>{
 let release;
 const pending=new Promise(done=>{release=done;});
 const first={state:'suspended',sampleRate:22050,createBuffer(){return {copyToChannel(){}};},
  resume(){if(this.state==='closed')throw Error('stale context');return pending;},
  close(){this.state='closed';}};
 const next={...first,state:'running'};
 let made=0;
 const sound=createPlaneSound(()=>++made===1?first:next);
 const setup=sound.prepare();await sound.close();assert.equal(first.state,'closed');
 await sound.prepare();assert.equal(made,2);
 release();await assert.rejects(setup,/did not start/);
 await sound.close();assert.equal(next.state,'closed');
});
