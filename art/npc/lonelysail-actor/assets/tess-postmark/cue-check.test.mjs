import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {createTessCue} from './tess-cue-sheet.mjs';
const root=process.env.TESS_DIAG_CHECKOUT??process.cwd();
const src=name=>import(pathToFileURL(path.join(root,'art/npc/lonelysail-actor/assets/tess-postmark',name)));
const core={...await src('pose.mjs'),...await src('affect.mjs'),...await src('handoff.mjs')};
const T=createTessCue(core),p=T.schedule;

function support(v){
 if(v.stage!=='handoff')return;
 const b=v.pose.bag;
 assert.ok(Math.abs(core.deskDepth(b.supported[0],b.depth)-b.supported[1]-b.elevation)<1e-9);
 if(b.elevation>1e-7)assert.deepEqual(v.pose.left,b.handle);
 assert.equal(v.transfer,false);
}
test('absolute beats look/hesitate/decide before any stamp motion, no new story or sound',()=>{
 for(const [t,who]of [[.49,'observe'],[1.03,'hesitate'],[1.53,'decide']]){
  const s=T.sample(t);
  assert.equal(s.phase,'appraise');assert.equal(s.offset,0);
  assert.ok(s.face[who]>.8);assert.ok(!s.stampCommitted);
  assert.deepEqual(s.pose.foot,core.guardSample(0).foot);
 }
 assert.deepEqual(T.authorScore,{tess_dispatch:{length:p.end,beats:[]}});
 assert.deepEqual(T.requestTransfer(null),{accepted:false,reason:'recipient-required'});
 assert.deepEqual(T.requestTransfer('placeholder'),{accepted:false,reason:'recipient-handoff-unimplemented'});
 assert.equal(T.sample(p.offer).transfer,false);
});
test('actual stamp anchor, impact, impression, and bag endpoints remain the authored action',()=>{
 const past=T.sample(p.hitAt-1e-5),now=T.sample(p.hitAt);
 assert.equal(past.pose.press,false);assert.equal(now.pose.press,true);
 assert.deepEqual(now.pose.feet,[[266,267],[290,267]]);
 assert.equal(now.inkVisible,false);
 assert.equal(T.sample(p.postmarkAt+2.48).inkVisible,true);
 assert.ok(T.sample(p.handoffAt).inkVisible&&T.sample(p.end).inkVisible);
 const b=T.sample(p.handoffAt),tail=T.sample(p.end);
 assert.deepEqual(b.pose.stamp.foot,core.guardSample(3.6).foot);
 assert.deepEqual(b.pose.right,core.guardSample(3.6).right);
 assert.deepEqual(b.pose.left,core.guardSample(3.6).left);
 assert.deepEqual(b.pose.bag.anchor,tail.pose.bag.anchor);
 assert.equal(tail.pose.bag.elevation,0);
 assert.equal(tail.pose.gripped,false);
 for(let i=0;i<=1200;i++)support(T.sample(p.handoffAt+(p.end-p.handoffAt)*i/1200));
});
test('editor seek is silent and deterministic; one crossing per take, replay deliberately resets',()=>{
 const session=T.session(),near=p.hitAt-.01;
 assert.deepEqual(session.seek(p.offer).events,[]);
 const before=session.seek(near).view;
 assert.deepEqual(before,T.sample(near));
 assert.deepEqual(session.forward(p.hitAt).events,[{at:p.hitAt,cue:'postmarkWoodContact',kind:'author-contact-only'}]);
 assert.deepEqual(session.forward(p.hitAt).events,[]);
 assert.deepEqual(session.forward(p.end).events,[]);
 assert.deepEqual(session.seek(near).view,before);
 assert.deepEqual(session.forward(p.end).events,[]);
 assert.deepEqual(session.replay().view,T.sample(0));
 assert.equal(session.forward(p.end).events.length,1);
 assert.throws(()=>session.forward(p.postmarkAt),/Use seek/);
});
for(const [label,at,goal,committed]of [
 ['observation',.82,0,false],
 ['raise',p.hitAt-.08,0,false],
 ['contact',p.hitAt,p.holdAt,true],
 ['park',p.handoffAt+.29,p.holdAt,true],
 ['left-grasp',p.grasp,p.holdAt,true],
 ['outbound-lift',p.lift+.34,p.holdAt,true],
 ['no-receiver-offer',p.offer,p.end,true],
 ['at-release',p.release,p.end,true],
 ['already-settled',p.end,p.end,true],
]){
 test('cancel '+label+' is continuous, retains every executed stamp and blocks delayed playback',()=>{
  const session=T.session();
  session.forward(at);
  const initial=session.state().view;
  const a=session.cancel();
  assert.deepEqual(a.view,initial);assert.deepEqual(a.events,[]);
  assert.deepEqual(session.seek(p.end).view,initial);
  assert.deepEqual(session.forward(p.end).events,[]);
  for(let i=1;i<=101;i++){
   const s=session.recover(Math.abs(goal-at)*i/101);
   assert.deepEqual(s.events,[]);assert.equal(s.view.stampCommitted,committed);
   support(s.view);
  }
  const finished=session.recover(20);
  assert.equal(finished.mode,'settled');assert.equal(finished.view.t,goal);
  assert.deepEqual(session.cancel(),finished);
  assert.deepEqual(session.recover(80),finished);
  if(committed)assert.ok(finished.view.inkVisible&&finished.view.pose.bag.elevation===0);
  else assert.ok(!finished.view.inkVisible);
  assert.deepEqual(session.replay().view,T.sample(0));
 });
}
