import assert from 'node:assert/strict';
import test from 'node:test';
import {anchors,cradleContacts,deskY,duration,poseAt,project,R,rest,wiped,wipePath,createMaudWipeCue} from './pose.mjs';
const dist=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
const near=(a,b,t=1e-8)=>assert.ok(Math.abs(a-b)<=t,a+' != '+b);
const samples=Array.from({length:1033},(_,i)=>poseAt(i/200));
test('rest bears on three noncollinear original placement contacts over the desk',()=>{
 for(const v of cradleContacts){near(dist(v,rest),R);assert.ok(v[1]<deskY);}
 const center=cradleContacts.map(a=>[a[0]-rest[0],a[2]-rest[2]]);
 const a=center[0],b=center[1],c=center[2],cross=([x,y],[u,v])=>x*v-y*u;
 assert.ok(cross(a,b)>0&&cross(b,c)>0&&cross(c,a)>0);
 for(const v of [poseAt(0),poseAt(anchors.seated),poseAt(duration)])assert.deepEqual(v.center,rest);
});
test('left hand already supports the lower hemisphere before movement and after reseating',()=>{
 for(const s of samples){
  assert.ok(s.center[1]+R<deskY);
  if(!s.seated){assert.ok(s.held);near(dist(s.left,s.center),R);near(dist(s.left,s.bearing),0);assert.ok(s.left[1]>s.center[1]);}
 }
 near(dist(poseAt(anchors.seated).left,poseAt(anchors.seated).bearing),0);
 assert.ok(dist(poseAt(duration).left,poseAt(duration).bearing)>15);
 near(rest[1]-poseAt(1.78).center[1],29);
});
test('only a rag pressed against the sphere increases the amount wiped',()=>{
 const [x,y]=wipePath(.72);
 let u=0,w=0;
 for(const s of samples){
  assert.ok(s.u>=u);if(s.u!==u)assert.ok(s.rubContact);
  if(s.rubContact){near(dist(s.center,s.ragP),R);near(dist(s.ragP,s.clothContact),0);}
  const a=wiped(x,y,s.u);assert.ok(a>=w-1e-8);u=s.u;w=a;
 }
 assert.equal(wiped(x,y,poseAt(anchors.stroke).u),0);
 assert.equal(wiped(x,y,poseAt(anchors.wiped).u),1);
 assert.equal(wiped(0,.79,1),0);
 assert.ok(dist(poseAt(2.98).ragP,poseAt(2.98).clothContact)>15);
});
test('rest-to-action trajectory is continuous at authored transitions, also in the view',()=>{
 const boundaries=[.28,.60,2.99,3.60,4.83,...Object.values(anchors)];
 for(const at of boundaries){
  const a=poseAt(at-1e-6),b=poseAt(at+1e-6);
  for(const field of ['center','left','right','ragP']){assert.ok(dist(a[field],b[field])<.002,at+' '+field);for(const yaw of [-20,0,20])assert.ok(dist(project(a[field],yaw),project(b[field],yaw))<.002);}
 }
});
test('absolute-time author cue, backward seek and replay retain the same support/cleaning state',()=>{
 const score=createMaudWipeCue({at:11.25});
 assert.equal(score.length,duration);assert.deepEqual(score.beats,[]);assert.deepEqual(score.sample(0),poseAt(0));
 assert.deepEqual(score.sample(11.25+1.86),poseAt(11.25+1.86-11.25));
 const x=score.sample(14.12);score.sample(16);score.sample(11.6);assert.deepEqual(score.sample(14.12),x);
 assert.deepEqual(score.sample(99),poseAt(duration));assert.throws(()=>createMaudWipeCue({at:-.1}),/finite/);assert.throws(()=>score.sample(NaN),/finite/);
});
