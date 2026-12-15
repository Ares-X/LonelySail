import assert from 'node:assert/strict';
import test from 'node:test';
import { mulberry32 } from '../src/core/math.js';
import { makeSeaEncounterDirector } from '../src/world/sea-encounter-director.js';

const kinds=['whale','terns','fish','lantern'].map(id=>({id,weight:()=>1}));

function run({fps=60,rate=1,pause=false,seed=2026,fail=false}={}) {
  const seen=[], attempts=[], finished=[];
  const director=makeSeaEncounterDirector(kinds,mulberry32(seed),{
    begin(id,{simT},key) {
      attempts.push({id,key});
      return fail && simT<105?null:{key};
    },
    progress(event,sample,age) { return age<156; },
    finish(event) { finished.push(event.id); }
  });
  let visible=null, physical=0;
  for(let frame=0;frame<60*60*fps;frame++) {
    if(pause && frame===70*fps) {
      for(let i=0;i<120;i++) {
        assert.equal(director.update(i===0?Infinity:0,{simT:physical}),null);
      }
    }
    physical+=rate/fps;
    const event=director.update(1/fps,{simT:physical});
    if(event!==visible) {
      if(event) seen.push({id:event.id,at:event.started,key:event.key});
      visible=event;
    }
  }
  director.end();
  return {seen,attempts,finished};
}

test('sailing seconds alone choose the same seeded appearances at 30, 60 and 144 Hz',()=>{
  const baseline=run();
  assert.ok(baseline.seen.length>=10);
  assert.deepEqual(run({fps:30,pause:true}),baseline);
  assert.deepEqual(run({fps:144}),baseline);
  assert.deepEqual(run({rate:3}),baseline);
  assert.notDeepEqual(run({seed:2027}).seen,baseline.seen);
});

test('a failed actor never claims a discovery or spends its 20 minute cooldown',()=>{
  const {seen,attempts,finished}=run({fail:true});
  assert.ok(attempts.length>seen.length);
  assert.ok(attempts.slice(0,4).some(({id})=>id===seen[0].id));
  assert.ok(seen[0].at>=105);
  assert.equal(finished.length,seen.length);
  const last=new Map();
  for(const item of seen) {
    if(last.has(item.id)) assert.ok(item.at-last.get(item.id)>=1200);
    last.set(item.id,item.at);
  }
});

test('actor departure and disposal do not depend on accumulation of more sailing time',()=>{
  let ends=0, culled=false;
  const director=makeSeaEncounterDirector(kinds,mulberry32(101),{
    begin:()=>({actor:{}}), progress:()=>!culled, finish:()=>ends++
  });
  for(let simT=1;simT<=110;simT++) director.update(1,{simT});
  assert.ok(director.update(0,{simT:111}).actor);
  culled=true;
  assert.equal(director.update(0,{simT:112}),null);
  director.end();
  assert.equal(ends,1);
});

test('ending a free encounter leaves its sailing clock and cooldown in place',()=>{
  const starts=[], finished=[];
  const director=makeSeaEncounterDirector([{id:'flying-fish-pass',weight:()=>1}],()=>.5,{
    begin(id,{simT}) { starts.push([id,simT]); return {}; },
    progress:()=>true,
    finish(event) { finished.push(event.started); }
  });
  for (let simT=1;simT<=100;simT++) director.update(1,{simT});
  director.end();
  assert.equal(director.update(0,{simT:100}),null);
  assert.deepEqual(finished,[98]);
  for (let simT=101;simT<1298;simT++) assert.equal(director.update(1,{simT}),null);
  for (let simT=1298;simT<=1320;simT++) director.update(1,{simT});
  assert.deepEqual(starts,[['flying-fish-pass',98],['flying-fish-pass',1301]]);
});
