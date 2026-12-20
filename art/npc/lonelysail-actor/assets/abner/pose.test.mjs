import assert from 'node:assert/strict';
import test from 'node:test';
import {sample,shaving,gripsAt,bladeAt,project,woodY,mark,benchY,ribEnds,duration,touchAt,camera} from './pose.mjs';

const samples=Array.from({length:563},(_,i)=>sample(i/100));
const dist=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
test('the two passes have actual cutter contact; return has neither contact nor generated cut',()=>{
 const runs=[];
 for(const s of samples){
  if(s.cut){assert.equal(s.blade[1],woodY(s.blade[0]));assert.ok(s.load<=1+1e-9);assert.ok(s.plane.center+29<286);
   if(!runs.length||s.t-runs.at(-1).at(-1)>.011)runs.push([]);
   runs.at(-1).push(s.t);
  }
  assert.ok(s.blade[0]>ribEnds[0]&&s.blade[0]<ribEnds[1]);assert.ok(s.blade[1]<=woodY(s.blade[0])+1e-9);
 }
 assert.equal(runs.length,2);
 assert.ok(sample(1.64).blade[1]+8.9<woodY(sample(1.64).blade[0])&&!sample(1.64).cut);
 assert.equal(shaving(1.94).length,0);
 for(const s of samples)for(const x of shaving(s.t)){assert.equal(sample(x.cutAt).cut,true);assert.ok(x.y<=woodY(x.x)+.0001);}
});
test('shoe parks on same single rib contact; grip anchors do not cut into stock',()=>{
 for(const s of samples) {
  assert.deepEqual(s.blade,bladeAt(s.plane));
  assert.deepEqual(s.grips,gripsAt(s.plane));
  assert.equal(dist(s.rear,s.grips[0]),0);
  if(s.t<=3.64)assert.equal(dist(s.wrist,s.grips[1]),0);
  assert.ok(s.grips.every(([x,y,z])=>y<woodY(x)-14&&z>=-39&&z<=30));
 }
 const end=sample(duration);assert.equal(end.blade[1],woodY(end.blade[0]));assert.ok(end.blade[1]<benchY);
 assert.deepEqual(end.plane,sample(4).plane);
});
test('only the index arrives at the real groove after the tool parks; stays until close',()=>{
 for(const s of samples) {
  assert.ok(s.index[1]<=woodY(s.index[0])+.0001);
  if(s.t<touchAt)assert.ok(dist(s.index,mark)>0);
  else {assert.ok(dist(s.index,mark)<.0001);assert.ok(s.wrist[1]<=mark[1]-7.7+.0001);}
 }
 assert.ok(sample(3.56).gaze>0&&!sample(3.56).cut);
 assert.ok(dist(sample(3.70).index,mark)>20);
});
test('fixed and opposite oblique cameras preserve physical contact, not screen coordinates',()=>{
 for(const view of [-21,0,21]){
  const t=sample(touchAt),m=project(mark,view),i=project(t.index,view);
  assert.ok(dist(m,i)<1e-6);
  assert.ok(dist(project(sample(3.8).index,view),m)>11);
  assert.ok(dist(project(t.rear,view),m)>60);
 }
 assert.notDeepEqual(project(mark,21),project(mark,-21));
 assert.throws(()=>camera(90),/between/);
});
test('absolute-time seek has no accumulated strokes, ghost shavings or state drift',()=>{
 const at=4.50,b=JSON.stringify(sample(at)),zero=JSON.stringify(sample(0));
 for(const t of [5.62,1.15,2.62,3.9,.2,8,-1,0,at]){sample(t);shaving(t);}
 assert.equal(JSON.stringify(sample(at)),b);assert.equal(JSON.stringify(sample(0)),zero);
 assert.deepEqual(sample(-1),sample(0));assert.deepEqual(sample(7),sample(duration));
 assert.throws(()=>sample(NaN),/finite/);assert.throws(()=>sample(Infinity),/finite/);
});
