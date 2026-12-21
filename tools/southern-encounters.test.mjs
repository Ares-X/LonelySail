import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { compileFunction } from 'node:vm';
import { transformSync } from 'esbuild';
import { mulberry32, smooth, TAU } from '../src/core/math.js';
import { DEPARTURE, Globe, SeaRegions } from '../src/world/geography.js';
import { makeSeaEncounterDirector } from '../src/world/sea-encounter-director.js';

const source=readFileSync(new URL('../src/voyage/free-sea-encounters.js',import.meta.url),'utf8');
const entry=compileFunction(transformSync(source,{format:'cjs'}).code,['module','require','document']);
const regions=new Map(SeaRegions.places.map(sea=>[sea.id,sea]));
const south=[
  ['south-coral',['bow-dolphins','flying-fish-pass']],
  ['copper-current',['feeding-terns','unmoored-lantern']],
  ['roaring-westerlies',['drift-wreck','passing-shower']],
  ['south-polar-drift',['drift-wreck','passing-whale']]
];

function fixture(id, {lamp='auto', snow=0, storm=.12, seed=155, begin=()=>true}={}){
  let sea=regions.get(id);
  const W={storm,snow,fish:.72,warm:.66,fogA:.64,rain:0,wind:9}, S={simT:0};
  const tried=[], started=[], Boat={area:.8,u:2,x:0,z:0}, DriftLantern={mode:lamp}, sheet={hidden:false};
  const host={
    bootQuery:new URLSearchParams('seed=155'),voyage:null,fromRlyeh:false,voyageSlot:'free',underway:true,
    Boat,S,DriftLantern,DEPARTURE,Globe,SeaRegions,mulberry32,smooth,TAU,
    Activity:{survival:'aboard'},MailRelay:{},Anchorage:{},HomeBay:{},FogVoyage:{},CampShore:{},
    Weather:{absX:()=>sea.x,absZ:()=>sea.z,ovr:-1,F:{whale:.5}},Sky:{sunDir:[0,1,0]},
    makeSeaEncounterDirector(kinds,random,_handlers,saved) {
      // Scheduling and eligibility are production. The actor host can accept
      // or reject an actor; this is not a draw, sighting or sea trial.
      return makeSeaEncounterDirector(kinds,random,{
        begin(kind,sample){
          tried.push(kind);
          if(!begin(kind))return null;
          started.push([kind,sample.simT]);
          return {id:kind==='tern-chase'?'feeding-terns':kind==='whale-pair'?'passing-whale':kind};
        },
        progress(_event,_sample,age){return age<80;}, finish(){}
      },saved);
    }
  };
  const launch=save=>{
    const module={exports:{}};
    entry(module,()=>host,sheet);
    module.exports.FreeSeaEncounters.restore(save);
    return module.exports.FreeSeaEncounters;
  };
  let live=launch({elapsed:0,next:56,last:[],randomState:seed^0x53456131});
  return {tried,started,Boat,
    enter(next){sea=regions.get(next);},
    step(seconds,paused=false){sheet.hidden=paused;S.simT+=seconds;return live.update(W,seconds);},
    save(){return live.checkpoint().freeSea;},
    reload(){live=launch(live.checkpoint().freeSea);}
  };
}

test('four actual southern chart regions choose only their two authored encounters',()=>{
  for(const [id,expected] of south){
    const f=fixture(id);
    for(let t=0;t<1649;t++)f.step(1);
    assert.deepEqual([...new Set(f.started.map(([kind])=>kind))].sort(),expected.sort(),id);
    assert.equal(f.started.length,6,id);
    for(const kind of expected){
      const times=f.started.filter(([k])=>k===kind).map(([,t])=>t);
      assert.ok(times.slice(1).every((time,i)=>time-times[i]>=600),id);
    }
  }
});

test('southern filters neither override weather and lamp gates nor leak elsewhere when actors decline',()=>{
  const storm=fixture('roaring-westerlies',{snow:.84,storm:.23});
  const lanternOff=fixture('copper-current',{lamp:'off',begin:()=>false});
  for(let t=0;t<800;t++){storm.step(1);lanternOff.step(1);}
  assert.deepEqual([...new Set(storm.tried)],['drift-wreck']);
  assert.deepEqual([...new Set(lanternOff.tried)],['feeding-terns']);
  assert.deepEqual(lanternOff.started,[]);
  const north=fixture('cloud-mirror');
  for(let t=0;t<2200;t++)north.step(1);
  assert.ok(north.tried.includes('passing-packet') && north.tried.includes('drift-crate'));
});

test('moving between southern waters keeps the live sighting and its saved sailing clock',()=>{
  const f=fixture('roaring-westerlies',{snow:.84});
  let open;
  for(let t=0;t<62;t++)open=f.step(1);
  assert.equal(open?.id,'drift-wreck');
  f.enter('south-polar-drift');
  assert.equal(f.step(1),open);
  f.step(200,true);
  assert.equal(f.save().elapsed,63);
  f.reload();
  assert.deepEqual(f.save().last,[['drift-wreck',56]]);
  for(let t=0;t<670;t++)f.step(1);
  const wreck=f.started.filter(([id])=>id==='drift-wreck').map(([,t])=>t);
  assert.ok(wreck.length>1 && wreck[1]-wreck[0]-200>=600);
  assert.ok(f.started.some(([id])=>id==='passing-whale'));
});

for(const seed of [155,1649,5987,7812])test('different open ocean watches, seed '+seed,()=>{
  const f=fixture('cloud-mirror',{seed});
  for(let t=0;t<5400;t++){
    f.step(1);
    if(t===2450 || t===3780)f.reload();
  }
  const watches=[1,2].map(index=>f.started.filter(([,time])=>Math.floor(time/1800)===index));
  const [forage,cross]=watches.map(w=>new Set(w.map(([kind])=>kind)));
  assert.ok(forage.has('tern-chase') && cross.has('whale-pair'));
  for(const kind of forage)assert.ok(!cross.has(kind),kind);
  for(const watch of watches){
    assert.ok(watch.length>=6,JSON.stringify(watch));
    for(let i=1;i<watch.length;i++)assert.ok(watch[i][1]-watch[i-1][1]<=300,JSON.stringify(watch));
  }
});
