'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');

const sloop={length:7,helm:1,inertia:1,hullSpeed:2.7};
const boat={ship:sloop,heading:Math.PI,u:3.2};

// Two crossing wave trains in a storm sea, read in either order.
// crest: metres from the hull, reach: hull half-length on the crest's line,
// speed: closing speed (m/s), height: crest height (m).
async function lookout(crests){
  const {readStormCrest}=await import('../src/world/crest-lookout.js');
  const read=list=>{
    const result={};let found=false;
    for(const c of list) found=readStormCrest(result,found,c.id,0,1,c.crest,c.reach ?? 6,c.speed ?? 10,c.height,boat,1.65);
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

test('warning includes the helmsman reaction and a turn at the current speed on this hull',async()=>{
  const {crestNotice,readStormCrest}=await import('../src/world/crest-lookout.js');
  const beam=97*Math.PI/180, course={...boat,heading:0};
  const lead=crestNotice(course,beam);
  assert.equal(crestNotice(course,0),2);
  assert.ok(lead>10 && lead<13);
  assert.ok(crestNotice({...course,u:1},beam)>lead);
  const junk={...course,ship:{length:9.4,helm:.86,inertia:1.28,hullSpeed:2.9}};
  const required=crestNotice(junk,beam), result={};
  assert.ok(required>13);
  assert.ok(readStormCrest(result,false,'beam',-Math.sin(beam),-Math.cos(beam),6+10*(required+.3),6,10,3,junk,1.9));
  assert.ok(result.seconds>=required);
});

test('forecast a growing roll inside the turn window but strike only with the observed height',async()=>{
  const {readStormCrest}=await import('../src/world/crest-lookout.js');
  const result={};
  const read=(crest,height,forecast)=>readStormCrest(result,false,'roll',1,0,crest,6,10,height,boat,1.9,forecast);
  assert.equal(read(126,1.4,eta=>eta===12?2.1:0),true);
  assert.equal(result.height,2.1);
  assert.equal(read(6,1.4,()=>2.1),false);
  assert.equal(read(6,2,()=>2.1),true);
  assert.ok(result.impact && result.height===2);
});

test('crossing the eye of the wind costs time on either helm',async()=>{
  const {crestNotice}=await import('../src/world/crest-lookout.js');
  const turn=(side,wind)=>crestNotice({...boat,heading:-.78*side,tw:[0,wind]},.78*side);
  assert.ok(turn(1,-6)>turn(1,6));
  assert.equal(turn(-1,-6),turn(1,-6));
  assert.equal(turn(1,0),turn(1,6));
});
