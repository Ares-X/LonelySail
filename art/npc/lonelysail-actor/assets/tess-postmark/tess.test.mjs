import test from 'node:test';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {cast,guardSample,duration,stampContact,hitTime,stampShape,surfaceY,sleeveShape} from './pose.mjs';
import {tessHead} from './head.mjs';
import {compileTess} from './compile.mjs';
import {tessFaceWeights,mixTessFace,tessAffects} from './affect.mjs';

test('a distinct postal-carrier candidate, not a story entry or imported face',async()=>{
 assert.equal(cast.id,'tess-wren');
 const a=tessHead();
 assert.deepEqual(tessHead(),a);
 assert.equal(a.stats.vertices,10908);
 assert.equal(a.stats.triangles,21600);
 const b=await compileTess();
 assert.ok(b.source.length>40000&&b.source.length<130000);
 assert.ok(!b.inputs.some(k=>k.startsWith('../ruth-')));
});

test('stamp sole cannot go below the tag; flat contact holds without drifting',()=>{
 for(let i=0;i<=360;i++){
  const s=guardSample(i*.01);
  for(const [,y] of s.feet)assert.ok(y<=surfaceY+1e-10);
  assert.equal(s.mark,i*.01>=hitTime);
  if(s.press)assert.equal(s.impressionVisible,false);
  if(i<152)assert.equal(s.impressionVisible,false);
  if(s.press){
   assert.equal(s.angle,0);
   assert.deepEqual(s.feet,[[266,surfaceY],[290,surfaceY]]);
  }
 }
 assert.ok(guardSample(.4).foot[1]<surfaceY-10);
 assert.ok(guardSample(2.8).foot[1]<surfaceY-10);
 assert.ok(guardSample(2.8).impressionVisible);
});

test('the stock right wrist follows the real stamp handle; left support never crosses onto the stamp',()=>{
 for(let i=0;i<=180;i++){
  const s=guardSample(i*duration/180);
  const delta=[s.right[0]-s.foot[0],s.right[1]-s.foot[1]];
  assert.ok(Math.abs(delta[0]+stampShape.knob[1]*Math.sin(s.angle))<1e-10);
  assert.ok(Math.abs(delta[1]-stampShape.knob[1]*Math.cos(s.angle))<1e-10);
  assert.deepEqual(s.left,[243,265]);
  assert.ok(s.left[0]+14<Math.min(...s.feet.map(p=>p[0]))||!s.press);
  const [cx,cy]=s.shoulder;
  for(const [a,e,w,right] of [
   [[cx-46,cy+4],[cx-53,211],[s.left[0]-5,s.left[1]-4],false],
   [[cx+44,cy+3],[cx+66+5*s.bearing,185+10*s.bearing],s.right,true],
  ]){
   const seam=sleeveShape(a,e,w,right);
   const [hi,lo]=[seam.sections(0,1),seam.sections(1,0)];
   assert.deepEqual(hi.c,lo.c);
   assert.ok(Math.hypot(hi.v[0]-lo.v[0],hi.v[1]-lo.v[1])<1e-10);
   assert.ok(Math.abs(Math.hypot(w[0]-seam.joint[0],w[1]-seam.joint[1])-(right?4.5:4.1))<1e-10);
   assert.ok(seam.rows.every(q=>q.w>4&&[...q.left,...q.right].every(Number.isFinite)));
  }
 }
});

test('looks before moving stamp; cue only on a forward playing crossing',()=>{
 const first=guardSample(0),look=guardSample(.64);
 assert.deepEqual(first.foot,look.foot);
 assert.ok(look.expression.gaze>first.expression.gaze+1);
 assert.deepEqual(stampContact(1.48,1.53),[{t:hitTime,cue:'postmarkWoodContact'}]);
 for(const trial of [[1.53,2.2],[2.2,1.4],[1.4,1.6,{playing:false}],[NaN,2]])assert.deepEqual(stampContact(...trial),[]);
 assert.throws(()=>guardSample(1,{yaw:NaN}),/Finite/);
});

test('three editor-owned facial channels mix independently of the stamp',()=>{
 const base=guardSample(1.52,{yaw:73}).expression;
 assert.deepEqual(Object.keys(tessAffects),['observe','hesitate','decide']);
 assert.equal(mixTessFace(base),base);
 const waiting=mixTessFace(base,{hesitate:1});
 const focus=mixTessFace(base,{decide:1});
 const both=mixTessFace(base,{hesitate:.5,decide:.5});
 assert.ok(waiting.gaze<0&&focus.gaze>0&&both.gaze===(waiting.gaze+focus.gaze)*.5);
 assert.deepEqual(waiting.modelYaw,base.modelYaw);
 assert.deepEqual(waiting.pitch,base.pitch);
 assert.deepEqual(waiting.tilt,base.tilt);
 assert.equal(mixTessFace(base,{observe:.5,hesitate:.5},1).blink,1);
 const noPeek=mixTessFace({...base,blink:1},{decide:1});
 assert.equal(noPeek.blink,1);
 assert.notEqual(focus.face,base.face);
 assert.throws(()=>mixTessFace(base,{typo:.4}),/Invalid/);
 assert.throws(()=>mixTessFace(base,{observe:NaN}),/Invalid/);
});
test('absolute face cues ease in, crossfade and ease out while preserving unrelated pose state',()=>{
 const a={name:'observe',at:.1,attack:.4,hold:.65,release:.4};
 const b={name:'hesitate',at:1.04,attack:.4,hold:.36,release:.44};
 const c={name:'decide',at:1.93,attack:.39,hold:.64,release:.5};
 const cues=[a,b,c];
 assert.deepEqual(tessFaceWeights(0,cues),{});
 assert.deepEqual(tessFaceWeights(.75,cues),{observe:1});
 const x=tessFaceWeights(1.29,cues);
 assert.ok(x.observe>0&&x.hesitate>0);
 assert.deepEqual(tessFaceWeights(2.50,cues),{decide:1});
 assert.deepEqual(tessFaceWeights(4,cues),{});
 assert.deepEqual(tessFaceWeights(1.29,cues),x);
 for(const c of cues){
  const tol=1e-8;
  for(const k of [c.at,c.at+c.attack,c.at+c.attack+c.hold,c.at+c.attack+c.hold+c.release]){
   const l=tessFaceWeights(k-1e-5,cues)[c.name]||0,r=tessFaceWeights(k+1e-5,cues)[c.name]||0;
   assert.ok(Math.abs(l-r)<tol);
  }
 }
 assert.throws(()=>tessFaceWeights(.5,[{...a,attack:0}]),/Invalid/);
 assert.deepEqual(guardSample(1.52).feet,[[266,267],[290,267]]);
});

test('optional Tess lower-face study changes only front anatomy and keeps topology',()=>{
 const require=createRequire(import.meta.url);
 const {unpack}=require('../amos/film/mesh.cjs');
 const a=tessHead(),b=tessHead({detail:'lower-face-volume'});
 assert.deepEqual(a.mesh.count,b.mesh.count);
 assert.equal(a.stats.vertices,b.stats.vertices);
 assert.equal(a.stats.triangles,b.stats.triangles);
 const decode=x=>{
  const mesh=x.mesh;
  return [unpack(Buffer.from(mesh.positions,'base64'),Buffer.from(mesh.colors,'base64'),mesh.count),Buffer.from(mesh.palette,'base64')];
 };
 const [ap,ac]=decode(a),[bp,bc]=decode(b);
 let moved=0,pigmented=0,max=0;
 for(let i=0;i<ap.length;i+=4){
  assert.deepEqual([ap[i],ap[i+1]],[bp[i],bp[i+1]]);
  const z=Math.abs(ap[i+2]-bp[i+2]),paint=!ac.subarray(ap[i+3]*3,ap[i+3]*3+3).equals(bc.subarray(bp[i+3]*3,bp[i+3]*3+3));
  if(!z&&!paint)continue;
  const [x,y,face]=[ap[i]/64,ap[i+1]/64,ap[i+2]/64];
  assert.ok(x> -21&&x<23&&y>6&&y<44&&face>0);
  if(z){moved++;max=Math.max(max,z);}
  if(paint)pigmented++;
 }
 assert.ok(moved>100&&pigmented>70&&max>20&&max<192);
 assert.throws(()=>tessHead({detail:'all-new'}),/Unknown Tess head detail/);
});

test('handoff supports the actual curved bag on the tabletop and keys its grab to the same handle',async()=>{
 const {deskDepth,handoffSample,handoffDuration,bagShape,bagContact}=await import('./handoff.mjs');
 let airborne=0,rest=0;
 for(const flag of [false,true])for(let i=0;i<=458;i++){
  const s=handoffSample(i/100,{fromPostmark:flag}),b=s.bag;
  const f=deskDepth(b.supported[0],b.depth)-b.supported[1];
  assert.ok(Math.abs(f-b.elevation)<1e-9);
  assert.ok(b.depth>.4&&b.depth<.98);
  const top=[s.shoulder[0]-46,s.shoulder[1]+4];
  assert.ok(s.leftElbow[1]>top[1]+24);
  const length=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
  assert.ok(length(top,s.leftElbow)<71&&length(s.leftElbow,s.leftCuff)<88);
  for(let j=0;j<=20;j++){
   const t=j/20,u=1-t;
   const [a,c,d]=bagShape.bottom;
   const x=(a[0]*u*u+2*c[0]*u*t+d[0]*t*t-bagShape.pivot[0])*b.scale;
   const y=(a[1]*u*u+2*c[1]*u*t+d[1]*t*t-bagShape.pivot[1])*b.scale;
   const wx=b.anchor[0]+x*Math.cos(b.angle)-y*Math.sin(b.angle);
   const wy=b.anchor[1]+x*Math.sin(b.angle)+y*Math.cos(b.angle);
   assert.ok(wy<=deskDepth(wx,b.depth)+1e-9,'bag shell cannot go through the table');
  }
  if(b.elevation>1e-7){
   assert.ok(s.gripped);
   assert.deepEqual(s.left,b.handle);
   airborne++;
  }else rest++;
 }
 assert.ok(airborne>400&&rest>300);
 const join=handoffSample(0,{fromPostmark:true}),base=guardSample(3.6);
 assert.deepEqual(join.stamp.foot,base.foot);
 assert.deepEqual(join.right,base.right);
 assert.deepEqual(join.left,base.left);
 assert.equal(handoffSample(bagContact.grasp).bag.elevation,0);
 assert.equal(handoffSample(bagContact.replace).bag.elevation,0);
 const present=handoffSample(bagContact.offer);
 assert.ok(present.bag.depth>.94&&present.bag.scale>1.13&&present.bag.elevation>34&&present.bag.elevation<49);
 assert.deepEqual(handoffSample(0).bag.anchor,handoffSample(handoffDuration).bag.anchor);
 assert.throws(()=>handoffSample(NaN),/Finite/);
});

test('the mailbag loop only rises with the hand on it and folds before the hand leaves',async()=>{
 const {handoffSample,bagContact,bagShape}=await import('./handoff.mjs');
 const {grasp,replace,release}=bagContact;
 for(const fromPostmark of [false,true]){
  const sample=t=>handoffSample(t,{fromPostmark});
  const touch=.94;
  for(const t of [.55,.82,.91,touch-1e-5]) {
   assert.equal(sample(t).bag.handleLocal[1],bagShape.foldedY);
   assert.equal(sample(t).bag.elevation,0);
  }
  assert.deepEqual(sample(touch).left,sample(touch).bag.handle);
  assert.equal(sample(grasp).bag.handleLocal[1],bagShape.raisedY);
  assert.equal(sample(grasp).bag.elevation,0);
  assert.equal(sample(replace).bag.handleUp,1);
  assert.equal(sample(replace).bag.elevation,0);
  assert.equal(sample(release).bag.handleLocal[1],bagShape.foldedY);
  for(let i=0;i<=4580;i++){
   const t=i/1000,s=sample(t);
   if(s.bag.handleUp>0)assert.deepEqual(s.left,s.bag.handle);
   if(t<touch||t>release)assert.equal(s.bag.handleUp,0);
   if(t>=replace)assert.equal(s.bag.elevation,0);
  }
  for(const t of [touch,grasp,replace,release]){
   const one=sample(t-1e-5),two=sample(t+1e-5);
   for(const [a,b] of [[one.left,two.left],[one.bag.handle,two.bag.handle]]){
    assert.ok(Math.hypot(a[0]-b[0],a[1]-b[1])<.01);
   }
  }
 }
});
