'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');

// Two crossing wave trains in a storm sea, read in either order.
// crest: metres from the hull, reach: hull half-length on the crest's line,
// speed: closing speed (m/s), height: crest height (m).
async function lookout(crests){
  const {readStormCrest}=await import('../src/world/crest-lookout.js');
  const read=list=>{
    const result={};let found=false;
    for(const c of list) found=readStormCrest(result,found,c.id,0,1,c.crest,c.reach ?? 6,c.speed ?? 10,c.height);
    return found ? result : null;
  };
  const forward=read(crests), reverse=read([...crests].reverse());
  assert.deepEqual(forward,reverse,'the train order must not change the warning');
  return forward;
}

test('a low crest just ahead does not hide a higher crest close behind it',async()=>{
  // Measured at Polar Drift on the circuit: a 1.8 m crest one second out masked
  // a 5.4 m crest from the other train, which was then called 1.1 s before it broke.
  const r=await lookout([{id:'low',crest:16,height:1.8},{id:'high',crest:126,height:5.4}]);
  assert.equal(r.id,'high');
  assert.ok(Math.abs(r.seconds-12)<1e-9 && !r.impact);
});

test('a crest breaking aboard comes first, and the higher of two breaking crests',async()=>{
  assert.equal((await lookout([{id:'aboard',crest:3,height:1.8},{id:'coming',crest:60,height:5.4}])).id,'aboard');
  const r=await lookout([{id:'a',crest:0,height:2.4},{id:'b',crest:-1,height:3.1}]);
  assert.ok(r.impact && r.id==='b');
});

test('of two equal crests the sooner is called',async()=>{
  assert.equal((await lookout([{id:'later',crest:90,height:3},{id:'sooner',crest:40,height:3}])).id,'sooner');
});

test('crests past the hull or beyond thirteen seconds are not called',async()=>{
  assert.equal(await lookout([{id:'past',crest:-2.5,height:6},{id:'far',crest:6+10*13.5,height:6}]),null);
});
