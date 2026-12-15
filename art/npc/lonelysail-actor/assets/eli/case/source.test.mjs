import test from 'node:test';
import assert from 'node:assert/strict';
import {eliHead} from './head.mjs';
import {compileEli} from './compile.mjs';
import {action,casePlan,caseLid,eliSample,project,duration} from './pose.mjs';
const root=process.env.ELI_V7_CHECKOUT??process.cwd();
const range=(n,f)=>Array.from({length:n},(_,i)=>f(i));
test('independent editable Eli mesh: face positions separate from the 10 frame components',()=>{
 const a=eliHead(root),b=eliHead(root,{frames:false});
 assert.equal(a.faceVertexCount,b.vertices);
 assert.equal(a.owner.length,10);
 const valid=a.owner.every((t,i)=>t.size>0&&t.start>=a.faceVertexCount&&(!i||t.start===a.owner[i-1].start+a.owner[i-1].size));
 assert.ok(valid);
 assert.equal(a.model.count.filter(x=>x[2]).length,10);
 assert.deepEqual(eliHead(root),a);
 assert.ok(a.vertices>b.vertices&&a.triangles>b.triangles);
});
test('a deterministic 4.28s stand-alone case/hand movement with no new cue or state',()=>{
 const a=eliSample(0),b=eliSample(duration);
 assert.deepEqual(a.right,b.right);assert.deepEqual(a.left,b.left);assert.deepEqual(a.grip,b.grip);
 assert.equal(a.angle,b.angle);
 assert.ok(!a.engaged&&!b.engaged);
 const crossed=range(429,i=>eliSample(i*.01)).filter(s=>s.angle>0);
 assert.ok(crossed.length>260);
 assert.ok(crossed.every(s=>s.engaged&&s.right.every((x,i)=>Math.abs(x-s.grip[i])<1e-10)));
 assert.equal(eliSample(action.held).angle,casePlan.heldAngle);
 assert.deepEqual(eliSample(1.92),eliSample(1.92));
 assert.throws(()=>eliSample(NaN),/Finite/);
});
test('moving part is a real 3D hinge projection, with a flat exterior supported side',()=>{
 const x1=-casePlan.half,x2=casePlan.half,z=casePlan.depth;
 const base0=project(x1,0,0),base1=project(x2,0,z);
 assert.ok(base1[1]>base0[1]);
 for(const a of range(120,i=>i*casePlan.heldAngle/119)){
  for(const x of [x1,x2]){
   assert.deepEqual(caseLid(x,0,a),project(x,casePlan.height,0));
   assert.ok(caseLid(x,z,a)[1]<=caseLid(x,z,0)[1]);
  }
 }
 assert.deepEqual(eliSample(3.22,{yaw:-43}).grip,eliSample(3.22,{yaw:43}).grip);
});
test('candidate uses the existing software head/paint renderer but not another character or image',async()=>{
 const a=await compileEli(root);
 assert.ok(a.inputs.some(x=>x.endsWith('/amos/film/sculpt.js')));
 assert.ok(a.inputs.some(x=>x.endsWith('/amos/film/paint.js')));
 assert.ok(!a.inputs.some(x=>/(head-geometry\.json|ruth-memory|tess-postmark|images|\.mp3|\.png)/.test(x)));
});

test('face-following optical frames stay clear of the skin except intentional nose and ear support',()=>{
 const {fitting}=eliHead(root);
 assert.ok(fitting.rimClearance[0]>.32&&fitting.rimClearance[1]<3.5);
 assert.ok(fitting.templeClearance.every(v=>v.minX>22.9&&v.start[2]>15&&v.end[2]<-5));
 const parts=[...new Set(fitting.contacts.map(c=>c.id))];
 assert.equal(parts.length,4);
 const nose=fitting.contacts.filter(c=>c.axis==='z'),hooks=fitting.contacts.filter(c=>c.axis==='x');
 assert.equal(nose.length,2);assert.equal(hooks.length,8);
 for(const c of fitting.contacts){
  assert.ok(c.edgeGap>=-.05&&c.edgeGap<.03);
  const [a,b]=[c.surface,c.center];
  if(c.axis==='x')assert.ok(a[1]>5&&a[2]<-4&&Math.abs(b[0])>Math.abs(a[0]));
  else assert.ok(Math.abs(a[0])<5&&b[2]>a[2]);
 }
});
test('closed load, continuous acceleration/deceleration and unbroken clearance at settle',()=>{
 const a=eliSample(action.touch),b=eliSample(action.open);
 assert.equal(a.angle,0);assert.equal(b.angle,0);
 assert.ok(a.engaged&&b.engaged&&b.load>.99);
 assert.deepEqual(a.right,b.right);
 assert.ok(b.shoulder[1]-a.shoulder[1]>3.65);
 const d=.003,diff=(t)=>((eliSample(t+d).angle-eliSample(t-d).angle)/(2*d));
 const acc=t=>(eliSample(t+d).angle+eliSample(t-d).angle-2*eliSample(t).angle)/(d*d);
 const mid=(action.open+action.held)/2;
 assert.ok(diff(action.open)<.0003&&diff(mid)>2.0&&diff(action.held)<.0003);
 assert.ok(acc(action.open+.12)>3&&acc(action.held-.12)<-3);
 assert.ok(acc(action.close+.14)<-3&&acc(action.shut-.14)>3);
 assert.ok(Math.abs(diff(action.shut))<.0005);
 assert.equal(eliSample(action.shut).angle,0);
 assert.deepEqual(eliSample(action.shut).right,eliSample(action.release).right);
});
