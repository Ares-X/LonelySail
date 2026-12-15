import test from 'node:test';
import assert from 'node:assert/strict';
import {inkSample,inkReleaseSample,inkReleaseDuration,marks,paper,well,pen} from './ink-pose.mjs';

const near=(got,want)=>assert.ok(Math.abs(got-want)<1e-10);
const distance=(from,to)=>Math.hypot(...to.map((v,i)=>v-from[i]));

test('switching to release preserves the exact stopped pose, before, during and after contact',()=>{
 for(const t of [0,marks.firstInk,marks.hover,marks.firstPaper,2.42,marks.clearPaper,marks.settled]){
  for(const inkPresent of [true,false])
   assert.deepEqual(inkReleaseSample(t,0,{inkPresent}),inkSample(t,{inkPresent}));
 }
});

test('a stopped mid-stroke pen lifts without another mark or a hand/shaft slide',()=>{
 const at=2.42,start=inkSample(at);
 assert.ok(start.touch.onPaper&&start.trace.length>1);
 // Real old sample is the negative control: normal forward time deposits more ink.
 assert.ok(inkSample(at+inkReleaseDuration).trace.length>start.trace.length);
 let y=start.tip[1];
 for(let i=1;i<=100;i++){
  const f=inkReleaseSample(at,inkReleaseDuration*i/100);
  assert.equal(f.t,at);
  assert.deepEqual(f.trace,start.trace);
  assert.deepEqual(f.brace,start.brace);
  assert.deepEqual(f.axis,start.axis);
  assert.equal(f.tip[0],start.tip[0]);assert.equal(f.tip[2],start.tip[2]);
  assert.ok(f.tip[1]>=y);y=f.tip[1];
  near(distance(f.tip,f.grip),pen.gripDistance);
  near(distance(f.tip,f.tail),pen.length);
  near(distance(f.tip,f.wrist),distance(start.tip,start.wrist));
  assert.equal(f.touch.onPaper,false);
 }
 near(y,paper.origin[1]+12);
});

test('at first paper contact the dot stays; before contact and with an empty well no dot appears',()=>{
 for(const at of [marks.hover,marks.firstPaper,2.42])
  for(const inkPresent of [true,false]){
   const start=inkSample(at,{inkPresent}),released=inkReleaseSample(at,.28,{inkPresent});
   assert.deepEqual(released.trace,start.trace);
   assert.equal(released.touch.onPaper,false);
   if(at===marks.firstPaper&&inkPresent)assert.equal(released.trace.length,1);
   if(at===marks.hover||!inkPresent)assert.equal(released.trace.length,0);
  }
});

test('cancel inside the bottle withdraws through the same mouth without hitting the rim',()=>{
 for(const at of [marks.atRim,marks.firstInk,marks.inkHold]){
  const start=inkSample(at);
  assert.equal(start.touch.withinMouth,true);
  for(let i=1;i<=100;i++){
   const f=inkReleaseSample(at,.28*i/100);
   assert.equal(f.tip[0],well.x);assert.equal(f.tip[2],well.z);
   if(f.tip[1]<=well.rim){
    assert.equal(f.touch.withinMouth,true);
    assert.ok(f.touch.rimClearance>0);
   }
   assert.equal(f.trace.length,0);
  }
  assert.equal(inkReleaseSample(at,.28).touch.withinMouth,false);
  near(inkReleaseSample(at,.28).tip[1],well.rim+8);
 }
});

test('already-clear poses do not move and recovery scrubs deterministically; invalid time rejects',()=>{
 for(const t of [0,marks.clearPaper,marks.settled])
  assert.deepEqual(inkReleaseSample(t,99),inkSample(t));
 const t=2.42,middle=inkReleaseSample(t,.11),end=inkReleaseSample(t,.28);
 assert.deepEqual(inkReleaseSample(t,1),end);
 assert.deepEqual(inkReleaseSample(t,.11),middle);
 assert.deepEqual(inkReleaseSample(t,-.1),inkSample(t));
 assert.throws(()=>inkReleaseSample(t,NaN),/finite/);
 assert.throws(()=>inkReleaseSample(Infinity,.11),/finite/);
});
