'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {test}=require('node:test');
const {transformSync}=require('esbuild');

// Execute production behaviour; only world, device and DOM boundaries are fixtures.
function load(file,imports={},globals={}) {
  const {code}=transformSync(fs.readFileSync(path.join(__dirname,'../src',file),'utf8'),{format:'cjs'});
  const module={exports:{}};
  vm.runInNewContext(code,{module,exports:module.exports,
    require:name=>name==='../core/math.js'?math:imports[name] || {},...globals});
  return module.exports;
}
const math=load('core/math.js');
const plain=value=>JSON.parse(JSON.stringify(value));
function fixture(running) {
  const state={draws:0,sounds:0};
  const Snd={ready:running,ctx:{state:running?'running':'suspended',currentTime:0},
    location:()=>[3,0],fxPan:()=>({disconnect(){}}),
    song:()=>{state.sounds++;},burst:()=>{state.sounds++;return {s:{}};}};
  return {state,Snd,seed:{voyageSeed:'273',voyageRandom:()=>{state.draws++;return .25;}}};
}

test('whale song scheduling does not consume swimming and encounter randomness',()=>{
  const results=[false,true].map(running=>{
    const {state,Snd,seed}=fixture(running);
    const Sky={sunDir:[0,.5,0]};
    const {Whales}=load('wildlife/whales.js',{
      '../audio/soundscape.js':{Snd},'../core/voyage-seed.js':seed,
      '../vessels/boat-state.js':{Boat:{x:0,z:0}},
      '../world/geography.js':{SeaRegions:{places:Array(5).fill({inner:20,R:200}),weights:[],metric:()=>0}},
      '../world/sky.js':{Sky},'../world/waves.js':{Waves:{originX:0,originZ:0}}
    });
    const whale=Whales.newWhale(10,20,[100,0],false,2);
    whale.state='deep'; Whales.list=[whale]; Whales.songT=0;
    Whales.update(.1,{storm:0,rain:0,fogA:0});
    Sky.sunDir[1]=-.2; Whales.songT=0;
    Whales.update(.1,{storm:0,rain:0,fogA:0});
    return {...state,whale:plain(whale)};
  });
  assert.deepEqual(results.map(r=>r.draws),[0,0]);
  assert.equal(results[0].sounds,0);
  assert.ok(results[1].sounds>0,'the fixture must exercise a real song decision');
  assert.deepEqual(results[0].whale,results[1].whale);
});

test('galley sizzling leaves the voyage stream and cooking progress independent of audio',()=>{
  const results=[false,true].map(running=>{
    const {state,Snd,seed}=fixture(running);
    const {Galley}=load('harbour/galley.js',{
      '../audio/soundscape.js':{Snd},'../core/voyage-seed.js':seed,
      '../ui/dom.js':{byId:()=>({open:true})}
    },{document:{hidden:false},performance:{now:()=>1000},requestAnimationFrame:()=>0});
    Galley.round={phase:'cooking',last:900,nextSizzle:0,hot:true,faces:[0,0],side:0,thickness:1,core:0};
    Galley.paint=()=>{};
    Galley.tick();
    return {...state,faces:Galley.round.faces,core:Galley.round.core};
  });
  assert.deepEqual(results.map(r=>r.draws),[0,0]);
  assert.equal(results[0].sounds,0); assert.equal(results[1].sounds,2);
  assert.ok(results[0].core>0);
  assert.deepEqual(results[0].faces,results[1].faces);
  assert.equal(results[0].core,results[1].core);
});

test('audible fish contacts do not change the next visible splash',()=>{
  const results=[false,true].map(running=>{
    const {state,Snd,seed}=fixture(running), particles=[];
    const {fishingSplash}=load('fishing/station-and-sound.js',{
      '../audio/soundscape.js':{Snd},'../core/voyage-seed.js':seed,
      '../world/waves.js':{Waves:{originX:0,originZ:0,height:()=>0}},
      '../vessels/sailing.js':{Spray:{emit:(...args)=>particles.push(args)}},
      '../wildlife/flying-fish.js':{Fish:{surfaceRing(){}}},
      './angling.js':{Fishing:{catchFish:{length:1.2}}},'../voyage/state.js':{S:{simT:0}}
    },{document:{hidden:false}});
    fishingSplash(1,2,1,'tail',0);
    fishingSplash(1,2,1,'tail',0);
    return {...state,particles:plain(particles)};
  });
  assert.deepEqual(results.map(r=>r.draws),[0,0]);
  assert.equal(results[0].sounds,0); assert.ok(results[1].sounds>0);
  assert.ok(results[0].particles.length>0);
  assert.deepEqual(results[0].particles,results[1].particles);
});
