import test from 'node:test';
import assert from 'node:assert/strict';
import {poseAt,project,createMendCue,anchor,hole,needleAxis,needleLength,sheetZ,meshInside,duration,cues,netNode,oldKnot,topSuspension} from './pose.mjs';
const pts=Array.from({length:1153},(_,i)=>poseAt(i/200));
const dist=(a,b)=>Math.hypot(...a.map((x,i)=>x-b[i]));
test('shuttle has one rigid full pass through one open diamond, not through any rope',()=>{
 let entered=0,left=0;
 for(const s of pts){
  assert.ok(Math.abs(dist(s.needle.tip,s.needle.tail)-needleLength)<1e-10);
  if(s.needle.tip[2]<sheetZ&&s.needle.tail[2]>sheetZ)entered++;
  if(s.needle.tail[2]<sheetZ)left++;
  // Swept rectangular envelope over the tapered blade, wider than its
  // authored profile everywhere; test both transverse edges and centre.
  for(let u=-4.1;u<=4.11;u+=.41){
   const d=(sheetZ-s.needle.tail[2]-.407*u)/needleAxis[2];
   if(d<0||d>needleLength)continue;
   const x=s.needle.tail[0]+needleAxis[0]*d+.9*u,y=s.needle.tail[1]+needleAxis[1]*d+.26*u;
   assert.ok(meshInside(x,y)<.35);
  }
 }
 assert.ok(entered>180&&left>375);
 assert.ok(poseAt(0).needle.tip[2]>sheetZ&&poseAt(duration).needle.tail[2]<sheetZ);
});
test('receiving hand grasps behind before the front hand lets go; at least one real anchor throughout',()=>{
 let shared=0;
 for(const s of pts){
  assert.ok(s.holdingRear||s.holdingFront);
  if(s.holdingFront){assert.equal(dist(s.front,s.needle.frontHold),0);assert.ok(s.front[2]>sheetZ+4.7);}
  if(s.holdingRear){assert.equal(dist(s.rear,s.needle.rearHold),0);assert.ok(s.rear[2]<sheetZ-10.7);}
  assert.ok(s.rearW[2]<sheetZ&&s.frontW[2]>sheetZ);
  if(s.holdingRear&&s.holdingFront){shared++;assert.ok(dist(s.rear,s.front)>20);}
 }
 assert.ok(shared>=49);assert.ok(cues.give>cues.acquire+.20);
});
test('one physical thread attached at net knot and needle eye, tightened only after handover',()=>{
 const from=anchor.map((n,i)=>n+(i===2?1.10:0));let previous=0;
 for(const s of pts){
  assert.deepEqual(s.path[0].from,from);
  assert.deepEqual(s.path.at(-1).to,s.needle.eye);
  assert.ok(s.shape>=previous);previous=s.shape;
  if(s.guide){
   assert.ok(meshInside(s.guide[0],s.guide[1])<.91);
   assert.deepEqual(s.path[0].to,s.path[1].from);
   assert.ok([s.path[0].from,s.path[0].bend].every(p=>p[2]>sheetZ));
   assert.ok([s.path[1].bend,s.path[1].to].every(p=>p[2]<sheetZ));
  }
 }
 assert.equal(poseAt(cues.give).shape,0);assert.equal(poseAt(cues.tight).shape,1);
});
test('regrip, draw and inspection stay continuous at each cue and projected angle',()=>{
 for(const at of [...Object.values(cues),.45,1.25,2.05,2.44,2.75,3.54,4.38,5.04,5.45,5.61]){
  const a=poseAt(at-.000001),b=poseAt(at+.000001);
  for(const field of ['front','rear','frontW','rearW','head'])for(const yaw of [-18,0,18]){
   assert.ok(dist(project(a[field],yaw),project(b[field],yaw))<.002,at+' '+field);
  }
 }
});
test('solid seek and replay: no accumulated stitch state or scripted event',()=>{
 const cue=createMendCue({at:6.2});
 assert.equal(cue.length,duration);assert.deepEqual(cue.beats,[]);
 const f=cue.sample(9.73),g=cue.sample(11);cue.sample(6.2);assert.deepEqual(cue.sample(9.73),f);assert.deepEqual(cue.sample(11),g);
 assert.deepEqual(cue.sample(0),poseAt(0));assert.deepEqual(cue.sample(99),poseAt(duration));
 assert.throws(()=>poseAt(NaN),/finite/);assert.throws(()=>createMendCue({at:-1}),/Invalid/);
});

test('visible load uses the actual repaired knot and nearby branches, not a whole-sheet warp',()=>{
 const loose=poseAt(3.43),tight=poseAt(4.76);
 assert.equal(loose.drawSlack>8,true);assert.equal(loose.tension,0);
 assert.equal(tight.drawSlack,0);assert.equal(tight.tension,1);
 assert.ok(loose.needle.tail[2]<sheetZ);assert.ok(tight.needle.tail[2]<sheetZ);
 assert.deepEqual(loose.knot,oldKnot);
 assert.ok(dist(tight.knot,oldKnot)>4.6);
 assert.ok(dist(tight.knot,tight.guide)<1.52);
 assert.ok(dist(loose.knot,loose.guide)>8);
 for(let y=-4;y<6;y++)for(let i=-5;i<7;i++){
  const a=netNode(i,y,loose.tension),b=netNode(i,y,tight.tension);
  if(i===0&&y===1)continue;
  assert.deepEqual(a,b);
 }
 const anchors=topSuspension.map(v=>[...v]);
 for(const s of pts){
  if(s.tension>0)assert.ok(s.needle.tail[2]<sheetZ);
  assert.deepEqual(topSuspension,anchors);
  const a=poseAt(s.t,{loadNet:false});
  for(const k of ['needle','front','rear','frontW','rearW'])assert.deepEqual(s[k],a[k]);
 }
 const rightTop=netNode(1,0),rightBottom=netNode(1,2);
 const shortened=dist(loose.knot,rightTop)-dist(tight.knot,rightTop);
 const lengthened=dist(tight.knot,rightBottom)-dist(loose.knot,rightBottom);
 assert.ok(shortened>3&&lengthened>2);
});
