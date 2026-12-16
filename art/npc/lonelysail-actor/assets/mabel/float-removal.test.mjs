import assert from 'node:assert/strict';
import test from 'node:test';
import {poseAt as oldMend, netNode, sheetZ} from './pose.mjs';
import {createFloatFixture,createFloatRemovalCue,poseAt,fixture,glass,beat,duration} from './float-removal.mjs';

const eps=1e-8;
const add=(a,b)=>a.map((v,i)=>v+b[i]), sub=(a,b)=>a.map((v,i)=>v-b[i]);
const scale=(p,s)=>p.map(v=>v*s);
const norm=v=>Math.hypot(...v), near=(a,b,e=eps)=>assert.ok(Math.abs(a-b)<=e,`${a} != ${b}`);
const between=(a,b,u)=>add(a,scale(sub(b,a),u));
const chord=(a,b)=>norm(sub(a,b));
const sample=[];for(let i=0;i<=1660;i++)sample.push(poseAt(i/400));
const t0=1e-6, approx=(f,t,h)=>((f(t+h)-f(t))/h);
const len=points=>points.slice(1).reduce((n,p,i)=>n+chord(p,points[i]),0);
const tubeCenterDistance=([x,y,z])=>Math.hypot(x,Math.hypot(y,z)-(fixture.ring.inner+fixture.ring.tube));
const insideGlass=(p,{center})=>norm(sub(p,center).map((v,i)=>v/glass.radii[i]));
const pointsAt=(points,N)=>points.slice(1).flatMap((p,i)=>
 Array.from({length:N+1},(_,j)=>between(points[i],p,j/N)));

test('actual authored knot, unchanged tools, published glass proportions and resting toggle bears on ring',()=>{
 assert.deepEqual(fixture.netKnot,netNode(2,-1)); assert.equal(fixture.netKnot[2],sheetZ);
 assert.equal((2-1)%2,1); near(glass.radii[1]/glass.radii[0],.49/.67);
 near(glass.neckRadius,(.67+.021)*17/.67*Math.cos(1.30));
 near(glass.braidPoint(0,1,0)[1],-(.49+.016)*17/.67*Math.sin(-1.13));
 const p=poseAt(0),restCross=add(p.toggle.center,[0,0,fixture.ring.inner+fixture.ring.tube]);
 near(tubeCenterDistance(sub(restCross,p.eye)),fixture.ring.tube+fixture.toggle.radius);
 assert.ok(oldMend(2.5).holdingFront&&oldMend(2.5).holdingRear);
 assert.notEqual(oldMend(2.5).needle.tip[0],p.toggle.center[0]);
});

test('one unchanged lashing and bar, same real knot and collar; available length is never created by a cut',()=>{
 const first=poseAt(0),last=poseAt(duration);
 assert.deepEqual(first.tether.points[0],last.tether.points[0]);
 for(const p of sample){
  assert.equal(p.toggle.id,first.toggle.id);
  assert.equal(p.tether.id,first.tether.id);
  assert.equal(p.tether.length,first.tether.length);
  assert.deepEqual(p.tether.points[0],fixture.netKnot);
  assert.deepEqual(p.tether.points.at(-1),p.toggle.center);
  near(len(p.tether.points),fixture.ropeLength);
  assert.deepEqual(p.bridle[0][1],p.bridle[1][1]);
  near(p.bridle[0][0][1]-p.center[1],glass.neckElevation);
 }
 assert.ok(last.center[2]>first.center[2]&&last.toggle.center[0]<first.toggle.center[0]);
});

test('bar and lashing fit the eye, do not cross the glass or mesh, and disengage on the anchor side',()=>{
 let minBar=Infinity,minTether=Infinity,minNearClear=Infinity;
 for(const p of sample){
  const bar=pointsAt([-1,1].map(s=>add(p.toggle.center,scale(p.toggle.axis,s*fixture.toggle.half))),40);
  for(const v of bar){
   minBar=Math.min(minBar,tubeCenterDistance(sub(v,p.eye))-fixture.ring.tube-fixture.toggle.radius);
   assert.ok(v[2]-fixture.toggle.radius>sheetZ);
   assert.ok(insideGlass(v,p)>1.1);
   if(p.t>=beat.aligned&&!p.unhooked&&Math.abs(v[0]-p.eye[0])<=fixture.ring.tube+fixture.toggle.radius){
    const radial=Math.hypot(v[1]-p.eye[1],v[2]-p.eye[2]);
    minNearClear=Math.min(minNearClear,fixture.ring.inner-radial-fixture.toggle.radius);
   }
  }
  for(const v of pointsAt(p.tether.points,40)){
   minTether=Math.min(minTether,tubeCenterDistance(sub(v,p.eye))-fixture.ring.tube-glass.hempRadius);
   if(chord(v,fixture.netKnot)>1)assert.ok(v[2]>sheetZ);
   assert.ok(insideGlass(v,p)>1.06);
  }
  assert.ok(p.center[2]-glass.radii[2]-glass.hempRadius>sheetZ);
 }
 assert.ok(minBar>=-eps); assert.ok(minTether>.25); assert.ok(minNearClear>1.8);
 const crossing=sample.find(p=>Math.abs(p.toggle.center[0]-p.eye[0])<.08);
 assert.ok(crossing);assert.deepEqual(crossing.toggle.axis.slice(0,2),[1,0]);
 for(const p of sample.filter(p=>p.unhooked&&p.t<=beat.braked))
  assert.ok(p.toggle.center[0]+fixture.toggle.half+fixture.toggle.radius<p.eye[0]-fixture.ring.tube);
 const t=beat.release,p=poseAt(t),last=poseAt(t-1e-5);
 assert.equal(last.unhooked,false); assert.equal(p.unhooked,true);
 assert.ok(p.toggle.center[0]+fixture.toggle.half+fixture.toggle.radius<p.eye[0]-fixture.ring.tube);
 assert.ok(p.tether.points.every(v=>v[0]<p.eye[0]-fixture.ring.tube));
 console.log(JSON.stringify({barToEyeMin:minBar,ropeToEyeMin:minTether,eyeInteriorMargin:minNearClear}));
});

test('two hands support and pinch physically; the transfer goes around the eye',()=>{
 let leftSurface=Infinity,offAnchor=0,toGate=Infinity;
 for(const p of sample){
  leftSurface=Math.min(leftSurface,insideGlass(p.left,p));
  if(p.leftContact)offAnchor=Math.max(offAnchor,chord(p.left,p.bearing));
  if(p.rightContact==='toggle')assert.deepEqual(p.right,p.toggle.grip);
  if(p.rightContact==='tether'){
   assert.deepEqual(p.right,p.tether.grip);
   let offset=0, reaches=0;
   for(let i=1;i<p.tether.points.length;i++){
    const a=p.tether.points[i-1],b=p.tether.points[i],l=chord(a,b);
    const al=chord(a,p.right),bl=chord(p.right,b);
    if(Math.abs(al+bl-l)<=eps){near(offset+al,fixture.ropeLength-16);reaches++;}
    offset+=l;
   }
   assert.ok(reaches>=1);
   assert.ok(p.right[0]<p.eye[0]-fixture.ring.tube||p.caught);
  }
  if(p.t>beat.pinchOff&&p.t<beat.ropeGrip)toGate=Math.min(toGate,tubeCenterDistance(sub(p.right,p.eye)));
  assert.ok(p.left[2]>sheetZ&&p.right[2]>sheetZ);
  assert.ok(insideGlass(p.right,p)>1);
 }
 assert.ok(leftSurface>=1-eps); near(offAnchor,0);
 assert.ok(toGate>1.8); assert.equal(poseAt(1.50).leftContact,true);
 assert.equal(poseAt(1.50).rightContact,'toggle');
 assert.equal(poseAt(2.30).rightContact,'tether');
 console.log(JSON.stringify({minLeftEllipsoid:leftSurface,maxSupportingError:offAnchor,minRightTransferToEyeCenterline:toGate}));
});

test('short real fall, catching palm never penetrates and both velocities match at touchdown',()=>{
 const y=t=>poseAt(t).center[1], palm=t=>poseAt(t).left[1];
 const fall=beat.catch-beat.release;
 for(let i=1;i<90;i++){
  const dt=fall*i/90,p=poseAt(beat.release+dt);
  near(p.center[1]-y(beat.release),fixture.gravity*dt**2/2);
  assert.ok(p.left[1]>p.bearing[1]&&!p.leftContact&&p.unhooked&&!p.caught);
 }
 for(const k of [y,palm]){
  near(approx(k,beat.release,-t0),0,.001);near(approx(k,beat.release,t0),0,.001);
  near(approx(k,beat.catch,-t0),fixture.gravity*fall,.001);
  near(approx(k,beat.catch,t0),fixture.gravity*fall,.001);
  near(approx(k,beat.braked,-t0),0,.001);near(approx(k,beat.braked,t0),0,.001);
 }
 near(y(beat.catch)-y(beat.release),3.98125);
 assert.equal(poseAt(beat.catch).leftContact,true);
 assert.equal(poseAt(beat.catch).caught,true);
 console.log(JSON.stringify({travel:fall,distance:y(beat.catch)-y(beat.release),contactVelocity:fixture.gravity*fall,brake:beat.braked-beat.catch}));
});

test('real slack and unload gates: no unload and insufficient slack cannot detach',()=>{
 const open=createFloatFixture(),zero=createFloatFixture({liftHeight:0});
 const partial=createFloatFixture({liftHeight:5});
 const spare=createFloatFixture({liftHeight:5,tetherLength:fixture.ropeLength+3.9});
 assert.ok(open.fixture.backingSlack>0); assert.ok(zero.fixture.backingSlack<0);
 assert.ok(partial.fixture.backingSlack<0); assert.ok(spare.fixture.backingSlack>0);
 for(const f of [zero,partial]){
  assert.equal(f.fixture.canUnhook,false);
  for(const {t} of sample){
   const p=f.poseAt(t);
   assert.equal(p.unhooked,false);assert.equal(p.caught,false);
   near(len(p.tether.points),f.fixture.ropeLength);
  }
  assert.equal(f.poseAt(duration).phase,'loaded');
 }
 assert.equal(spare.poseAt(duration).caught,true);
 assert.throws(()=>createFloatFixture({tetherLength:fixture.ropeLength-.1}),RangeError);
 console.log(JSON.stringify({open:open.fixture.backingSlack,unlifted:zero.fixture.backingSlack,partial:partial.fixture.backingSlack,suppliedSlack:spare.fixture.backingSlack}));
});

test('pause, random access and replay never update state; no discontinuous tether at guide or beat change',()=>{
 const cue=createFloatRemovalCue({at:12}); assert.equal(cue.length,duration);assert.deepEqual(cue.beats,[]);
 const times=[-1,...Array.from({length:53},(_,i)=>(53-i)*.083),0,duration,beat.release,beat.catch];
 const before=times.map(t=>cue.sample(12+t));
 for(const t of times.slice().reverse())cue.sample(t+12);
 assert.deepEqual(before,times.map(t=>cue.sample(12+t)));
 const stations=Array.from({length:65},(_,i)=>i*fixture.ropeLength/64);
 const ropeWorldAt=(p,s)=>{
  for(let i=1;i<p.length;i++){const l=chord(p[i-1],p[i]);if(s<=l)return between(p[i-1],p[i],s/l);s-=l;}
  return p.at(-1);
 };
 let lo=beat.ropeGrip,hi=beat.release;
 assert.equal(poseAt(lo).tether.points.length,4);assert.equal(poseAt(hi).tether.points.length,3);
 for(let i=0;i<40;i++){const mid=(lo+hi)/2;if(poseAt(mid).tether.points.length===4)lo=mid;else hi=mid;}
 const guideBoundary=(hi+lo)/2; assert.ok(guideBoundary<beat.release);
 near(cue.sample(12+beat.release).center[1],poseAt(beat.release).center[1]);
 let max=0;
 for(const k of [...Object.values(beat),guideBoundary]){
  const a=poseAt(k-1e-5),b=poseAt(k+1e-5);
  for(const key of ['center','eye','left','right'])max=Math.max(max,chord(a[key],b[key]));
  for(const d of stations)max=Math.max(max,chord(ropeWorldAt(a.tether.points,d),ropeWorldAt(b.tether.points,d)));
 }
 assert.ok(max<.005);
 assert.throws(()=>cue.sample(Infinity),RangeError);
 console.log(JSON.stringify({timedSamples:sample.length,guideBoundary,maxChangeAcrossBeat:max}));
});
