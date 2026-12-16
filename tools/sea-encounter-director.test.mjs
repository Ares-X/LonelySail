import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { compileFunction } from 'node:vm';
import { transformSync } from 'esbuild';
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
    if(pause && frame===40*fps) {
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
  assert.ok(baseline.seen.length>=15);
  assert.ok(baseline.seen[0].at<=90);
  for(const [i,item] of baseline.seen.entries()) if(i){
    const interval=item.at-baseline.seen[i-1].at;
    assert.ok(interval>=120 && interval<=240);
  }
  assert.deepEqual(run({fps:30,pause:true}),baseline);
  assert.deepEqual(run({fps:144}),baseline);
  assert.deepEqual(run({rate:3}),baseline);
  assert.notDeepEqual(run({seed:2027}).seen,baseline.seen);
});

test('a failed actor never claims a discovery or spends its 10 minute cooldown',()=>{
  const {seen,attempts,finished}=run({fail:true});
  assert.ok(attempts.length>seen.length);
  assert.ok(attempts.slice(0,4).some(({id})=>id===seen[0].id));
  assert.ok(seen[0].at>=105);
  assert.equal(finished.length,seen.length);
  const last=new Map();
  for(const item of seen) {
    if(last.has(item.id)) assert.ok(item.at-last.get(item.id)>=600);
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

test('a checkpoint preserves encounter cooldown and the following seeded schedule',()=>{
  const chosen=[{id:'lantern',weight:()=>1}];
  function launch(saved,skipped=0) {
    const random=mulberry32(63), seen=[];
    let draws=0;
    const draw=()=>{draws++;return random();};
    // Reload the caller-owned random stream at the same checkpoint.
    for (let i=0;i<skipped;i++) draw();
    const director=makeSeaEncounterDirector(chosen,draw,{
      begin(id,{simT},key) { seen.push({id,at:simT,key});return {}; },
      progress:()=>false,
      finish:()=>{}
    },saved);
    return {director,seen,draws:()=>draws};
  }
  function sail(run,from,to) {
    for (let t=from+.5;t<=to;t+=.5) run.director.update(.5,{simT:t});
  }

  const continuous=launch(), cut=245.5;
  sail(continuous,0,cut);
  const [first]=continuous.seen;
  assert.equal(continuous.seen.length,1);
  const saved=structuredClone(continuous.director.checkpoint());
  assert.equal(saved.elapsed,cut);
  const resumed=launch(saved,continuous.draws());
  sail(resumed,cut,first.at+599.5);
  assert.deepEqual(resumed.seen,[],'a reload cannot restart the 10-minute cooldown');
  sail(resumed,first.at+599.5,3200);
  sail(continuous,cut,3200);
  assert.ok(resumed.seen.length>=2,'the same encounter can return after the cooldown');
  assert.deepEqual(resumed.seen,continuous.seen.slice(1));
});

// Keep the game modules intact. The small headless host supplies only values
// the position install and ledger boundary need, not a second relocation path.
function headless(path, host) {
  const input=readFileSync(new URL('../src/'+path,import.meta.url),'utf8');
  const {code}=transformSync(input,{format:'cjs'});
  const module={exports:{}};
  compileFunction(code,['module','require'],{filename:path})(module,()=>host);
  return module.exports;
}

test('only a committed free-sailing relocation ends the current encounter',async()=>{
  const noop=()=>{}, hull={id:'sloop'}, nextHull={id:'junk'};
  const director=makeSeaEncounterDirector([{id:'flying-fish-pass',weight:()=>1}],()=>.5,{
    begin:()=>({}), progress:()=>true, finish:noop
  });
  const event=director.update(100,{simT:100});
  assert.equal(event?.id,'flying-fish-pass');
  const state={fleet:{owned:{sloop:true},active:hull.id,salvage:{}},navigation:{epoch:1}};
  const host={
    FreeSeaEncounters:{enabled:true,end:director.end},
    UI:{board:noop}, Activity:{survival:'aboard'}, S:{}, Boat:{ship:hull,x:42,z:11},
    FLEET:[hull,nextHull], Shipyard:{active:()=>host.FLEET.find(s=>s.id===state.fleet.active)},
    Waves:{originX:0,originZ:0}, Weather:{}, Globe:{dx:x=>x},
    Anchorage:{raise:noop}, PassagePilot:{}, PortOffice:{panel:{}}, byId:()=>({}),
    bootRoot:{setAttribute:noop}, setUnderway:noop, isVoyagePreview:()=>false, isDeparturePreview:()=>false,
    finishDeparturePreview:noop, syncVoyageAudio:noop, manualPace:{sync:noop}, resetInput:noop,
    Spray:{p:[],deckBursts:[]}, Fish:{list:[{}],rings:[]}, Schools:{list:[]},
    Birds:{list:[],flocked:new Set()}, Whales:{list:[]}, Cam:{}, Trail:{reset:noop}, Islands:{update:noop},
    Fishing:{phase:'off'}, voyageProgressPrefix:()=> 'test.', readLocalJSON:()=>null, seaEncounterText:{}
  };
  Object.assign(host,headless('world/voyage-encounters.js',host),headless('voyage/position.js',host),
    headless('voyage/survival.js',host));
  const {VoyageEncounters,VoyageSurvival,Boat,Fish}=host;
  Object.assign(VoyageSurvival,{clearDeck:noop,refresh:noop,position:()=>({x:Boat.x,z:Boat.z})});
  VoyageEncounters.active=event;
  host.Ledger={state,change:async()=>{throw Error('write rejected');}};
  await assert.rejects(VoyageSurvival.relocate({ship:nextHull.id,x:500,z:50}),/write rejected/);
  assert.equal(VoyageEncounters.active,event);
  assert.equal(state.navigation.epoch,1);
  assert.equal(Boat.x,42);
  assert.equal(Fish.list.length,1);

  host.Ledger.change=async(edit,beforePublish)=>{
    edit(state);
    beforePublish();
    VoyageSurvival.applyPosition(state.navigation.position);
  };
  // Ledger is read after import by the game; supply the same headless store.
  await VoyageSurvival.relocate({ship:nextHull.id,x:500,z:50});
  assert.equal(Boat.x,500);
  assert.equal(state.navigation.epoch,2);
  assert.equal(Fish.list.length,0);
  assert.equal(VoyageEncounters.active,null);
  assert.equal(director.update(0,{simT:100}),null);
  for (let simT=101;simT<700;simT++) assert.equal(director.update(1,{simT}),null);

  host.FreeSeaEncounters.enabled=false;
  VoyageEncounters.active=event;
  host.returnToVoyage({ship:nextHull.id,x:600,z:60});
  assert.equal(Boat.x,600);
  assert.equal(VoyageEncounters.active,event);
});
