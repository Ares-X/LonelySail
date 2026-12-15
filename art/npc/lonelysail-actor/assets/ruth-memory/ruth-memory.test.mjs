import test from 'node:test';
import assert from 'node:assert/strict';
import {createRuthHead,rings} from './scalp.mjs';
import {compileRuth} from './compile-ruth.mjs';
import {identity} from './likeness.mjs';
import {samplePose,contactCues,duration} from './pose.mjs';

test('one five-year memory candidate, not an adult recolor or story entry',()=>{
 assert.equal(identity.id,'ruth-memory-05');
 assert.equal(identity.age,5);
 assert.ok(identity.headM/identity.heightM>.19&&identity.headM/identity.heightM<.22);
 assert.notEqual(samplePose(0).modelYaw,samplePose(duration).modelYaw);
 assert.equal(samplePose(.5,{yaw:-90}).modelYaw,-Math.PI/2);
 assert.equal(samplePose(.5,{yaw:180}).modelYaw,Math.PI);
 assert.throws(()=>samplePose(.5,{yaw:NaN}),/finite yaw/);
 assert.throws(()=>samplePose(Infinity),/finite story-clock/);
 assert.equal(samplePose(-1).t,0);
 assert.equal(samplePose(100).t,duration);
});

test('the full editable head ring mesh round trips deterministically',()=>{
 const m=createRuthHead(),r=createRuthHead();
 assert.deepEqual(r,m);
 assert.equal(m.stats.vertices,m.data.count.length*rings);
 assert.equal(m.stats.triangleCount,2*rings*(m.data.count.length-1));
 assert.ok(m.stats.colorCount>120);
 assert.ok(m.bounds.x[0]<-34&&m.bounds.x[1]>34);
 assert.equal(m.bounds.y[0],-55);
 assert.equal(m.bounds.y[1],42);
});

test('181 samples keep both authored hands on the original stock lamp and boots fixed',()=>{
 for(let i=0;i<=180;i++){
  const s=samplePose(duration*i/180),h=s.lantern;
  assert.deepEqual(s.feet,[[129,283],[157,283]]);
  assert.deepEqual(s.palm,h.anchor);
  assert.deepEqual(h.bail,[864,176]);
  const x=(h.guard[0]-h.bail[0])*h.scale,y=(h.guard[1]-h.bail[1])*h.scale;
  assert.ok(Math.hypot(s.second[0]-h.anchor[0]-x*Math.cos(h.rotation)+y*Math.sin(h.rotation),
   s.second[1]-h.anchor[1]-x*Math.sin(h.rotation)-y*Math.cos(h.rotation))<1e-10);
  assert.ok(h.scale>0&&h.scale<.5);
  assert.ok(s.neck.jawHalfWidth<s.neck.collarHalfWidth);
  assert.ok(s.neck.jaw[1]-s.head[1]>16&&s.neck.jaw[1]<s.neck.collar[1]-18);
  assert.ok(Math.abs(s.neck.collar[0]-s.neck.jaw[0])<3);
  assert.ok(Object.values(s.face).every(Number.isFinite));
 }
});

test('the contact marker fires only on a forward playing crossing',()=>{
 assert.deepEqual(contactCues(1.38,1.39),[{t:1.39,cue:'shipLanternLoop'}]);
 for(const t of [[1.39,1.49],[1.50,1.39],[NaN,1.49],[1.38,1.45,{playing:false}]])
  assert.deepEqual(contactCues(...t),[]);
 assert.equal(samplePose(.57).blink,1);
 assert.equal(samplePose(1.87).blink,0);
});

test('author bundle imports the stock actor raster, hand and lamp without adult head or reference pixels',async()=>{
 const a=await compileRuth(),b=await compileRuth();
 assert.equal(a.source,b.source);
 for(const k of ['sculpt.js','hands.js','table.js','mesh.cjs','light.js'])
  assert.ok(a.inputs.includes('../amos/film/'+k),k);
 assert.ok(!a.inputs.some(k=>k.endsWith('.png')||k.endsWith('.mp3')||k.endsWith('head-geometry.json')));
 assert.ok(a.source.length>50000&&a.source.length<130000);
 assert.ok(a.source.includes('shipLanternLoop'));
});

test('the default early glance aims down at the actual carried flame, then the eyes lead the turn',()=>{
 for(const t of [0,.16,.34,.47,.57]){
  const s=samplePose(t),h=s.lantern;
  const y=(324-h.bail[1])*h.scale;
  const flame=[h.anchor[0]-y*Math.sin(h.rotation),h.anchor[1]+y*Math.cos(h.rotation)];
  assert.ok(flame[1]-s.head[1]>100&&flame[0]>s.head[0]);
  assert.ok(Math.abs(s.modelYaw-Math.atan2(flame[0]-s.head[0],flame[1]-s.head[1]))<1e-10);
  assert.ok(s.pitch>.15&&s.gazeY>2.9);
 }
 const before=samplePose(.47),anticipation=samplePose(.62);
 assert.equal(anticipation.modelYaw,before.modelYaw); // eyes leave before the neck turns
 assert.equal(anticipation.pitch,before.pitch);
 assert.ok(anticipation.gazeY<before.gazeY);
 assert.equal(samplePose(.57).blink,1);
 const endOffset=1.34,early=samplePose(endOffset-1e-6),end=samplePose(endOffset);
 for(const k of ['modelYaw','pitch','gaze','gazeY'])assert.ok(Math.abs(early[k]-end[k])<1e-8,k);
 const manual=samplePose(.34,{yaw:-43});
 assert.equal(manual.modelYaw,-43/180*Math.PI);
 assert.equal(manual.pitch,-.105);assert.equal(manual.gazeY,1.85);
});
