import assert from 'node:assert/strict';
import test from 'node:test';
import {duration,frame,cue,hand,counterY,atFrame,sample,gazeTarget,project,RAD} from './pose.mjs';

const dist=(a,b)=>Math.hypot(...a.map((n,i)=>n-b[i]));
test('eyes lead head, body follows, no premature target hold',()=>{
 const rest=sample(.3),intent=sample(.64),turn=sample(.87);
 assert.equal(intent.headYaw,rest.headYaw);assert.ok(intent.eyeYaw>.02);assert.equal(intent.shoulder,0);
 assert.ok(turn.headYaw>intent.headYaw);assert.equal(turn.shoulder,0);
 assert.ok(sample(1.11).shoulder>0);assert.equal(intent.looks,false);assert.equal(turn.looks,false);
 assert.equal(cue.eyeStart<cue.headStart&&cue.headStart<cue.shoulderStart,true);
});
test('the gaze actually crosses the plane of the independent wall prop, front-facing',()=>{
 for(const t of [1.66,1.9,2.18,2.45,2.61]){
  const s=sample(t);assert.ok(s.looks);
  assert.ok(dist(s.intercept.where,frame.c)<.0001);assert.ok(s.intercept.distance>155);
 }
 assert.ok(Math.abs(dist(frame.c,atFrame(frame.halfW,0))-frame.halfW)<1e-8);
 for(const a of [-18,0,18]){
  const v=[-Math.sin(a*RAD),0,Math.cos(a*RAD)];
  assert.ok(v[0]*frame.normal[0]+v[2]*frame.normal[2]>.24);
 }
 assert.equal(gazeTarget(frame.c,frame.normal),null);
 assert.equal(sample(4.25).looks,false);
});
test('palm and fingertips are supported by same bench and retain no drag while head turns',()=>{
 const pose=sample(0);
 for(let j=0;j<=443;j++){
  const s=sample(j/100);
  assert.equal(s.hand,pose.hand);assert.ok(hand.palm[1]<counterY);
  for(const k of ['index','middle','ring']){
   assert.equal(s.hand[k][1],counterY);assert.ok(s.hand[k][2]>-19&&s.hand[k][2]<74);
   for(const yaw of [-18,0,18])assert.equal(dist(project(s.hand[k],yaw),project(pose.hand[k],yaw)),0);
  }
 }
 assert.ok(dist(project(hand.index,-18),project(hand.index,18))>12);
});
test('absolute-time playback and direct seek are deterministic, invalid clocks reject',()=>{
 const start=JSON.stringify(sample(0)),photo=JSON.stringify(sample(2.18));
 for(const t of [3.4,1.75,2.01,1.01,0,4.4,.66])sample(t);
 assert.equal(JSON.stringify(sample(2.18)),photo);assert.equal(JSON.stringify(sample(0)),start);
 assert.deepEqual(sample(-1),sample(0));assert.deepEqual(sample(20),sample(duration));
 assert.throws(()=>sample(Infinity),/finite/);
});
