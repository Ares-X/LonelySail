import assert from 'node:assert/strict';
import test from 'node:test';
import {duration,marks,paper,well,pen,inkSample,inkTrace,paperAt,authorScore} from './ink-pose.mjs';
const step=Array.from({length:793},(_,i)=>i*.005);
test('independent absolute time with a blank return and zero registered beats',()=>{
 assert.deepEqual(authorScore,{eli_dip_touch_lift:{length:3.96,beats:[]}});
 assert.deepEqual(inkSample(-1),inkSample(0));assert.deepEqual(inkSample(9),inkSample(duration));
 assert.throws(()=>inkSample(NaN),/finite/);
 for(const t of [3.8,1.1,2.06,1.52,2.91,0,.68,3.28]){
  const later=inkSample(t);inkSample(.07);assert.deepEqual(later,inkSample(t));
 }
});
test('actual tip crosses the narrow lip through its aperture and touches ink only inside',()=>{
 const a=inkSample(marks.firstInk),b=inkSample(marks.firstInk-1e-5),c=inkSample(marks.inkHold+1e-4);
 assert.equal(a.tip[1],well.ink);assert.equal(a.touch.inkGap,0);assert.ok(a.touch.inInk);
 assert.ok(!b.touch.inInk&&!c.touch.inInk);
 let dipped=0;
 for(const t of step){
  const p=inkSample(t);
  if(p.touch.inInk)dipped++;
  if(p.tip[1]<=well.rim&&Math.hypot(p.tip[0]-well.x,p.tip[2]-well.z)<well.foot){
   assert.ok(p.touch.withinMouth);assert.ok(p.touch.rimClearance>=3.3);
   assert.ok(p.tip[1]>=well.ink-1e-9);
  }
 }
 assert.ok(dipped>=30);
});
test('point stays tangent to paper, never cuts down into the sheet, exits and leaves no phantom mark',()=>{
 let contact=0;
 for(const t of step){
  const s=inkSample(t);
  if(t<marks.firstPaper)assert.equal(s.trace.length,0);
  if(s.touch.onPaper){
   contact++;
   assert.equal(s.tip[1],paper.origin[1]);
   assert.ok(s.touch.paperUV[0]>10&&s.touch.paperUV[0]<paper.width-10);
   assert.ok(s.touch.paperUV[1]>10&&s.touch.paperUV[1]<paper.depth-10);
  }
  assert.ok(s.touch.paperGap>=0);
 }
 assert.ok(contact>=169);
 assert.equal(inkSample(marks.firstPaper).trace.length,1);
 assert.ok(!inkSample(marks.clearPaper).touch.onPaper);
 assert.deepEqual(inkTrace(marks.endDraw),inkTrace(marks.settled));
 const [start,...tail]=inkTrace(marks.endDraw),end=tail.at(-1);
 assert.ok(tail.length>40&&Math.hypot(end[0]-start[0],end[2]-start[2])>15);
});
test('real empty well deposits no trace even with identical hand motion and paper contact',()=>{
 for(const t of [0,.68,.80,2.06,2.51,2.91,3.96]){
  const a=inkSample(t),b=inkSample(t,{inkPresent:false});
  assert.deepEqual(a.tip,b.tip);assert.deepEqual(a.grip,b.grip);assert.equal(a.touch.onPaper,b.touch.onPaper);
  assert.equal(b.inkLoaded,false);assert.equal(b.touch.inInk,false);assert.equal(b.trace.length,0);
 }
});
test('rigid nib length, fixed pinch on the shaft, clear wrist and paper hold',()=>{
 for(const t of step){
  const s=inkSample(t),norm=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
  assert.ok(Math.abs(norm(s.tip,s.tail)-pen.length)<1e-10);
  assert.ok(Math.abs(norm(s.tip,s.grip)-pen.gripDistance)<1e-10);
  assert.ok(s.wrist[1]-paper.origin[1]>10&&s.grip[1]>s.tip[1]+10);
  assert.deepEqual(s.brace,paperAt(6,35,.20));
 }
});
test('all transition seams use the same continuous hand and pen approach',()=>{
 for(const t of Object.values(marks)){
  const a=inkSample(t-1e-5),b=inkSample(t+1e-5);
  assert.ok(Math.hypot(...a.tip.map((x,i)=>x-b.tip[i]))<.019);
  assert.ok(Math.hypot(...a.grip.map((x,i)=>x-b.grip[i]))<.019);
 }
});
