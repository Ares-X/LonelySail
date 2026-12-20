import path from 'node:path';
import {pathToFileURL} from 'node:url';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createEliCaseCue} from './case-cue.mjs';
const src=process.env.ELI_SOURCE;
if(!src)throw Error('ELI_SOURCE points to the frozen playable author-study source (V2 or compatible)');
const api=await import(pathToFileURL(path.resolve(src,'pose.mjs')).href);
const calls=[],stub={...api,drawEli(...v){calls.push(v);}};
const cue=createEliCaseCue(stub,{at:3.25});
const to=t=>t+cue.schedule.start;
const offsets={touch:.61,open:.84,held:1.79,look:1.96,close:2.81,shut:3.59,release:3.73};
assert.deepEqual(api.action,offsets,'Must wrap the already-reviewed V2 timing');

test('fixed source boundaries port without rounding, no story or sound registration',()=>{
 assert.deepEqual(cue.authorScore,{eli_inspect_specimen:{length:4.28,beats:[]}});
 assert.equal(cue.schedule.end,to(4.28));
 for(const [name,t] of Object.entries(offsets)){
  assert.equal(cue.schedule[name],to(t));
  assert.equal(cue.sample(cue.schedule[name]).local,t);
  assert.deepEqual(cue.sample(cue.schedule[name]).pose,api.eliSample(t));
 }
 assert.equal(cue.sample(cue.schedule.look).phase,'inspect');
 assert.equal(cue.sample(cue.schedule.shut).phase,'seated');
 assert.equal(cue.sample(cue.schedule.release).phase,'return');
});
test('advance emits each observational marker once and seek emits nothing',()=>{
 const s=cue.session(),obs=[];
 for(const m of cue.marks){
  obs.push(...s.advance(m.at).markers);
  assert.deepEqual(s.advance(m.at).markers,[]);
 }
 assert.deepEqual(obs,cue.marks);
 assert.deepEqual(s.seek(cue.schedule.open).markers,[]);
 assert.deepEqual(s.advance(cue.schedule.end).markers,[]);
 assert.deepEqual(s.replay().markers,[]);
 assert.deepEqual(s.advance(cue.schedule.touch).markers,[cue.marks[0]]);
});
test('random-order seek matches original closed, lifting, held and settled poses',()=>{
 const s=cue.session();
 for(const t of [3.59,.82,0,1.22,1.96,3.18,4.28,.61,.84,4.28]){
  const {frame,markers}=s.seek(to(t));
  assert.deepEqual(frame.pose,api.eliSample(frame.local)); assert.deepEqual(markers,[]);
  assert.equal(frame.caseSupport,'table');
  if(frame.lidAngle>0)assert.deepEqual(frame.pose.right,frame.pose.grip);
 }
});
test('cancel while the case is shut never lifts, repeats rest',()=>{
 const s=cue.session({yaw:-43});
 s.seek(to(.82));const old=s.state().frame;
 const cancel=s.cancel();assert.deepEqual(cancel.frame,old);
 s.recover(0);
 for(let i=1;i<=82;i++){
  const v=s.recover(i/100);
  assert.equal(v.frame.lidAngle,0);assert.deepEqual(v.markers,[]);
 }
 assert.equal(s.recover(cancel.recoveryDuration).mode,'settled');
 assert.deepEqual(s.state().frame.pose,api.eliSample(0,{yaw:-43}));
});
test('cancel after lift keeps the same initial frame and real active grip until seated',()=>{
 for(const t of [1.07,1.96,3.21]){
  const s=cue.session();s.seek(to(t));const old=s.state().frame;
  assert.deepEqual(s.cancel().frame,old);assert.deepEqual(s.recover(0).frame,old);
  for(let i=1;i<=445;i++){
   const v=s.recover(i/100);
   assert.equal(v.frame.caseSupport,'table'); assert.deepEqual(v.markers,[]);
   if(v.frame.lidAngle>0)assert.deepEqual(v.frame.pose.right,v.frame.pose.grip);
   assert.deepEqual(v.frame.pose,api.eliSample(v.frame.local));
  }
  assert.equal(s.state().mode,'settled');assert.deepEqual(s.state().frame.pose,api.eliSample(api.duration));
 }
});
test('sample and session pass the actual fixed host canvas and local pose to existing renderer',()=>{
 const obj=Object.freeze({testCanvas:true});
 const q=cue.draw(obj,cue.schedule.look,{yaw:43,scene:false});assert.deepEqual(calls.at(-1),[obj,q.local,{yaw:43,scene:false}]);
 const s=cue.session({yaw:-43});s.seek(cue.schedule.open);
 assert.deepEqual(s.draw(obj,{scene:false}).frame.pose,api.eliSample(api.action.open,{yaw:-43}));
 assert.deepEqual(calls.at(-1),[obj,api.action.open,{yaw:-43,scene:false}]);
});
test('invalid input, out-of-range seeking and stale recovery do not change active case',()=>{
 assert.throws(()=>createEliCaseCue(stub,{at:1e100}),/unrepresentable/);
 assert.throws(()=>createEliCaseCue(stub,{at:-1}),/start/);
 const s=cue.session();assert.throws(()=>s.seek(NaN),/finite/);
 s.seek(cue.schedule.look);assert.throws(()=>s.advance(cue.schedule.touch),/seek/);
 s.cancel();s.recover(.2);assert.throws(()=>s.recover(.19),/backwards/);
 assert.equal(s.seek(cue.schedule.shut).elapsed,.2);
 assert.equal(cue.sample(-5).local,0);assert.equal(cue.sample(1004).local,4.28);
});
