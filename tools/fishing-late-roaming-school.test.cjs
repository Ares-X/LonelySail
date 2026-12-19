'use strict';
const assert = require('node:assert/strict');
const { registerHooks } = require('node:module');
const { test } = require('node:test');
const { pathToFileURL } = require('node:url');
const path = require('node:path');

const src = pathToFileURL(path.resolve(__dirname, '../src') + path.sep).href;
const grounds = src + 'fishing/grounds-and-gear.js';
const key = Symbol.for('lonelysail.adjacent-school-test');
const probe = { draws: 0, roll: null, weights: null, pick: false, waterPoint: null };
const context = "globalThis[Symbol.for('lonelysail.adjacent-school-test')]";
// Ship, sea surface and output owners provide headless fixture inputs; the chart,
// legal pool, random picker, hook action and pressure stores run the game code.
const surfaces = {
  'startup/cover-state.js': 'export const bootQuery=new URLSearchParams();',
  'core/voyage-seed.js': `import {mulberry32} from './math.js';
    export const sideRandom=mulberry32, voyageRandom=()=>{
      const p=${context};
      if (p.random) return p.random();
      const roll=p.draws++===0 ? p.roll : .4;
      if (roll===null) throw Error('unexpected voyage draw');
      return roll;
    };`,
  'ui/dom.js': 'export const byId=id=>globalThis.__floatTargetNodes.get(id),closeDeckTools=()=>{},settle=()=>{},toast=()=>{};', 'render/gpu.js': 'export const State={}, destroyAfterSubmit=()=>{throw Error("unexpected GPU destruction during ecology fixture");}, makeMesh=()=>({}), vertexLayout=()=>{throw Error("unexpected GPU layout during ecology fixture");}, bindTexture=()=>{}, linear=()=>{}, makeIndex=()=>{}, makeTexture=()=>{}, setU=()=>{}, writeTexture=()=>{}, draw=()=>{}, beginPass=()=>{}, bindBlock=()=>{}, endPass=()=>{}, generateMips=()=>{}, makeBuffer=()=>{}, makeTarget=()=>{}, textureView=()=>{}, trilinear=()=>{}, updateBuffer=()=>{};',
  'shaders/undersea.js': 'sleeperEye sleeperNeck sleeperSight', 'shaders/vessels.js': 'coastMaterial farPierLens pearlFinish shoreCanvas',
  'shaders/sky.js': `const SWELL_BANDS = 3, WIND_SET_END = 12, SURGE_WAVE = 16, NW = SURGE_WAVE + 1, ND = 16; // surface waves, then normal-only detail
const BAKED_RIPPLES = 12, RIPPLE_TILE = 32;
const SHOWER_INV_WIDTH=.435;
export {BAKED_RIPPLES, ND, NW, RIPPLE_TILE, SURGE_WAVE, SWELL_BANDS, WIND_SET_END, SHOWER_INV_WIDTH};`, 'shaders/ocean.js': `const PASSAGE_FRONTS=6, PASSAGE_WAVE_SPEED=17.5;
const STORM_WAVE_TRAINS=2, STORM_WAVE_SPACING=216, STORM_WAVE_WIDTH=14, STORM_WAVE_SPEED=11.6;
export {PASSAGE_FRONTS,PASSAGE_WAVE_SPEED,STORM_WAVE_SPACING,STORM_WAVE_SPEED,STORM_WAVE_TRAINS,STORM_WAVE_WIDTH};`, 'world/sky.js': 'export const Sky={sunDir:[0,1,0]};', 'world/shore-propagation.js': 'export const ShorePropagation={correction:()=>0};',
  'vessels/geometry.js': 'MeshBuilder',
  'vessels/helmsman-geometry.js': 'addSeatedHelmsman', 'vessels/sail-plan.js': 'measureCanvas',
  'vessels/sailing.js': 'export const Spray={emit(){}}, splash=()=>{};',
  'wildlife/flying-fish.js': 'export const Fish={surfaceRing(){}};',
  'wildlife/seabirds.js': `export const Birds={spawnHunters(s){${context}.hunters?.push(s);}};`,
  'journal/voyage-log.js': 'VoyageLog', 'harbour/fish-market.js': 'FishMarket',
  'render/programs.js':'PR','render/static-targets.js':'reflectionTex','render/scene-resources.js':`import { fishingHand } from '../vessels/hull-geometry.js';
    import { sloopSpecification } from '../vessels/sloop-geometry.js';
    export const vessel={attach:{'fishing.hand':fishingHand(sloopSpecification,-.32,1.06,1.42)}};`,'render/mirror-target.js':'MirrorView',
  'storage/ledger.js': 'Ledger',
  'audio/soundscape.js': 'export const Snd={ready:false};',
  'render/targets.js': 'export function RT(){throw Error("unexpected render target during ecology fixture");} export const renderProfiles=new Proxy({},{get(){throw Error("unexpected render quality during ecology fixture");}});', 'voyage/camera.js': 'export const Cam={pos:[0,2,0]};', 'voyage/cabin.js': 'Cabin',
  'voyage/temple-view.js': 'TempleView', 'navigation/pilotage.js': 'PassagePilot SailTrial', 'input/helm.js': 'resetInput shipClock', 'audio/voyage-audio.js': 'unfoldPaper', 'navigation/chart.js': 'Chart bearingText speedReading',
  'journal/naturalist.js': 'Naturalist', 'voyage/aboard.js': `export const setSail=()=>{}, UI={}, Anchorage={}, FogVoyage={}, HomeBay={};
    export {Fishing} from '../fishing/angling.js';
    export {FishingVisual} from '../fishing/tackle-renderer.js';
    export {feedingCell,feedingTurn,fishingGroundAt,permitsShoalFeedingSign,schoolProfile} from '../fishing/grounds-and-gear.js';
    export {FishingEcology} from '../fishing/school-ecology.js';`,
  'story/events.js': 'StoryEvents', 'fishing/first-bite-lesson.js': 'export const FirstBiteLesson={committed(){}};',
  'storage/keys.js': 'export const voyageSlot=\'preview\', voyageProgressPrefix=()=>\'test.\', localKeys={}, parseJSON=JSON.parse, readLocal=()=>null, writeLocal=()=>true, removeLocal=()=>true;'
};
function loadFixture(url, ctx, next) {
  if (url === grounds) return {format:'module', shortCircuit:true, source:`
    export * from '${grounds}?source';
    import {pickFeedingFish as originalPick} from '${grounds}?source';
    export function pickFeedingFish(weight, random, pool) {
      const p=${context};
      if (p.weights!==null) throw Error('unexpected second picker call');
      const weights=pool.map(fish=>[fish.id,weight(fish)]);
      p.weights=Object.fromEntries(weights);
      return p.pick ? originalPick(weight,random,pool) : null;
    }`};
  const stub=surfaces[url.slice(src.length)];
  if (stub===undefined) return next(url,ctx);
  const source=/^(export|import|const) /.test(stub) ? stub : stub.split(' ').map(name =>
    `export function ${name}(){throw Error("unexpected headless dependency: ${name}");}`).join('\n');
  return {format:'module', shortCircuit:true, source};
}

test('late roaming groups inform only the next ordinary fish picker',t=>{
 globalThis[key]=probe;
 const mock=new Map();
 for(const id of ['fish-book','fish-target-note','fish-water'])mock.set(id,{open:false,textContent:'',hidden:false});
 globalThis.__floatTargetNodes=mock;
 const loader=registerHooks({load:loadFixture});
 try {
 const {Fishing}=require('../src/fishing/angling.js');
 const {FishingStation}=require('../src/fishing/station-and-sound.js');
 const {Islands}=require('../src/world/coastlines.js');
 const {Weather}=require('../src/world/weather.js');
 const {Waves}=require('../src/world/waves.js');
 const {Boat}=require('../src/vessels/boat-state.js');
 const {sloopSpecification}=require('../src/vessels/sloop-geometry.js');
 const {M4}=require('../src/core/math.js');
 const {S}=require('../src/voyage/state.js');
 const {fishingConditions,fishingGroundAt}=require('../src/fishing/grounds-and-gear.js');

 const {Schools}=require('../src/wildlife/schools.js');
 const {schoolProfile, feedingCell}=require('../src/fishing/grounds-and-gear.js');
 const {FishingEcology}=require('../src/fishing/school-ecology.js');
 const fixed={x:-277418,z:60319};
 const heading=297.5*Math.PI/180;
 Object.assign(Boat,{heading,ship:sloopSpecification,model:M4.trs([0,0,0],heading,0,0)});
 Object.assign(Waves,{originX:fixed.x,originZ:fixed.z});
 Weather.hour=13.3;S.wt=200; Weather.cur=Weather.forecastAt(fixed.x,fixed.z,S.wt,Weather.hour);
 Waves.init(154); Waves.windAng=.7; const W=Weather.cur;
 Waves.setSea(W.wind,W.swell,.45+.5*Math.min(1,W.wind/16),W.ripple);
 S.t=S.simT=15; Waves.update(S.t); Islands.prepareChart();
 Object.assign(Fishing,{phase:'ready',rodId:'shore',method:'float',baitId:'shrimp',floatSetting:.5,floatDepth:.5,age:0,take:null,threshold:100,interest:0});
 FishingStation.aim=0;
 const originalResidents=Fishing.residentSchools;
 t.after(()=>{Fishing.residentSchools=originalResidents;});
 Fishing.residentSchools=require('./fishing-lagoon-fixture.cjs');
 Fishing.findSchool();

 FishingStation.aim=-1.08; Fishing.setRange(5);
 let hook=Fishing.castPoint();
 const hw={x:hook.x,z:hook.z};
 assert.ok(Fishing.overWater(hook));
 Fishing.target=hook;
 assert.equal(Fishing.nearness(Fishing.aimedSchool()),0);
 // Controlled existing roaming school, real local profile, movement and submission.
 // It starts outside the ready pickup arc and progresses with Schools.update.
 const rg={x:hw.x+12.1,z:hw.z+1.32};
 const seed=feedingCell(Math.floor(rg.x),Math.floor(rg.z));
 const profile=schoolProfile(fishingGroundAt(rg).id,seed,false,false);
 assert.ok(profile.species);
 const course=Math.atan2(hw.x-rg.x,hw.z-rg.z);
 const source={...profile,x:rg.x-Waves.originX,z:rg.z-Waves.originZ, R:22.5,t:12,life:220,
      cruise:.56,weave:.23,course,heading:course,vx:0,vz:0,k:1,schoolId:FishingEcology.roamingId(rg.x,rg.z)};
 assert.ok(Fishing.overWater(rg));
 Schools.timer=120; Schools.list=[source];
 assert.equal(Fishing.passingSchool(FishingStation.origin,FishingStation.bearing,fishingConditions()),undefined);
 assert.ok(!Fishing.shoals.some(s=>s.source===source));
 Fishing.transition('wait',''); Fishing.threshold=2.8+.60*2.2;
 Object.assign(probe,{pick:false,roll:null,draws:0,weights:null});
 Object.assign(Fishing,{floatDepth:.5,held:false});
 const feed=Fishing.feedingWindow();
 assert.ok(feed.pool.includes(source.species),'this same species accepts the actual natural bait');
 let pass=null, closest=null, far=null;
 for(let k=1;k<=1200;k++){
   S.t=S.simT=15+k/60; Waves.update(S.t);
   Schools.update(1/60,Weather.cur); Fishing.update(1/60);
   Schools.prepareUniforms();
   const distance=Math.hypot(Fishing.target.x-Waves.originX-source.x,Fishing.target.z-Waves.originZ-source.z);
   const seen={k,distance,t:source.t,kAlpha:source.k,n: Fishing.nearness(),registration: Fishing.shoals.some(s=>s.source===source),
     p:[source.x+Waves.originX,source.z+Waves.originZ],visible:Array.from(Schools.u).filter((_,i)=>i%4===3),
     cell:source.schoolId, actualSight:H()};
   if(!far&&distance>=11.25)far=seen;
   if(distance<11.25&&!pass)pass=seen;
   if(!closest||distance<closest.distance)closest=seen;
   if(probe.weights!==null)break;
 }
 function H(){return fishingGroundAt({x:source.x+Waves.originX,z:source.z+Waves.originZ}).id;}
 assert.ok(closest.distance<9,'at the first real interest clock crossing a moving school is already within hook halo');
 assert.ok(closest.visible[0]>.15,'real packed visible source slot');
 assert.equal(closest.n,0,'original cast never registers it as ecological neighbour');
 const q=probe.weights[source.species.id];
 assert.equal(probe.draws,0);

 const weighted=probe.weights, hookAtPick={...Fishing.target}, matching=source.species.id;
 const savedShoals=Fishing.shoals, savedSchool=Fishing.school, savedWorld=Schools.list.slice();
 function measure(nearby, bait='shrimp'){
   Schools.list=nearby;
   Fishing.baitId=bait; Fishing.pursuit=null; Fishing.take=null;
   Object.assign(probe,{pick:false,roll:null,draws:0,weights:null});
   Fishing.beginBite();
   assert.equal(probe.draws,0); return probe.weights;
 }
 function known(geometry,weights) {
   assert.deepEqual(Object.keys(weights),Object.keys(geometry)); 
 }
 const alone=measure([]), naturallyPassing=measure([source]);
 known(alone,naturallyPassing);
 const relative=Object.fromEntries(Object.keys(alone).filter(id=>alone[id]!==naturallyPassing[id]).map(id=>[id,[alone[id],naturallyPassing[id]]]));
 const absent=measure([source],'clam'), absentBaseline=measure([],'clam'); assert.deepEqual(absent,absentBaseline);
 const hidden={...source,k:.15};
 assert.deepEqual(measure([hidden]),alone);
 const other=Fishing.shoals.find(s=>s.species.id==='sardine').species;
 const getPeer=(species,dx)=>({...source,species,x:hookAtPick.x-Waves.originX+dx,z:hookAtPick.z-Waves.originZ});
 const a=getPeer(source.species,3), b=getPeer(other,-3);
 const tied=[measure([a,b]),measure([b,a])], soloA=measure([a]), soloB=measure([b]);
 assert.deepEqual(tied[0],soloA); assert.deepEqual(tied[1],soloB);
 const olderPhysical=Fishing.shoals.find(s=>s.species===other);
 const s0={...olderPhysical,x:hookAtPick.x-2,z:hookAtPick.z};
 Fishing.shoals=[s0];Fishing.school=s0;
 assert.ok(Fishing.nearness(s0)>0);
 const occupied=measure([a,b]), surveyedBaseline=measure([]);
 assert.deepEqual(occupied,surveyedBaseline);
 Fishing.shoals=savedShoals;Fishing.school=savedSchool; Schools.list=savedWorld;
 Fishing.baitId='shrimp'; Fishing.phase='ready'; Fishing.findSchool();
 const preattached=Fishing.shoals.find(s=>s.source===source);
 assert.ok(preattached,'the original ready search owns the same eligible true source at this point');
 Fishing.setRange(13); const ownedHook=Fishing.castPoint();
 assert.ok(Fishing.overWater(ownedHook));
 Fishing.target=ownedHook; Fishing.transition('wait','');
 Fishing.school=Fishing.closestSchool(ownedHook.x,ownedHook.z);
 assert.equal(Fishing.school,preattached);
 const owned=measure(savedWorld);
 Schools.prepareUniforms();
 assert.equal(Schools.u[3],0,'pre-attached rendering already owned by the fishing survey; not duplicated');
 assert.ok(Schools.u[15]>.15);
 Fishing.shoals=savedShoals;Fishing.school=savedSchool; Schools.list=savedWorld; Fishing.target=hookAtPick; Fishing.setRange(5);
 const vals=Object.values(weighted), names=Object.keys(weighted);
 const acc=vals.slice(0,names.indexOf(matching)).reduce((a,c)=>a+c,0);
 Object.assign(probe,{pick:true,roll:(acc+weighted[matching]/2)/vals.reduce((a,c)=>a+c,0),draws:0,weights:null});
 Fishing.beginBite();
 const existing=Fishing.take, draws=probe.draws, pickReceipt=probe.weights;
 assert.equal(existing.species,source.species);
 assert.equal(existing.feedingSchool,undefined,'do not attach pressure or a new captured-school owner');
 assert.equal(Fishing.school,savedSchool);
 assert.equal(Fishing.shoals,savedShoals);
 S.t=S.simT+=1/60; Waves.update(S.t); Schools.update(1/60,Weather.cur); Fishing.update(1/60);
 assert.equal(Fishing.take,existing); assert.equal(probe.draws,draws); assert.equal(probe.weights,pickReceipt);
 assert.ok(existing.elapsed>0);
 Fishing.take=null;Fishing.threshold=100;Fishing.interest=0;
 let departed=null, within=0;
 for(let k=491;k<=5400;k++){
   const t=15+k/60; S.t=S.simT=t;
   Waves.update(t); Schools.update(1/60,Weather.cur); Fishing.update(1/60);
   const distance=Math.hypot(source.x+Waves.originX-Fishing.target.x,source.z+Waves.originZ-Fishing.target.z);
   if(distance<11.25) within++;
   else {
     assert.ok(Schools.list.includes(source)&&source.k>.15,'actual swimming away, not disappearance');
     departed={k,distance,point:[source.x+Waves.originX,source.z+Waves.originZ], within};
     break;
   }
 }
 assert.ok(departed);
 const afterDeparture=measure(savedWorld), baseAfterDeparture=measure([]);
 assert.deepEqual(afterDeparture,baseAfterDeparture);
 const activation={point:hookAtPick,firstK:closest.k,from:alone[matching],to:naturallyPassing[matching],relative,
   tiedOriginalSardine:alone.sardine,tied:[tied[0][matching],tied[1][matching],tied[0].sardine,tied[1].sardine],
   owned:owned[matching],occupied:occupied[matching],sameClock:getCadence(),existingDraws:draws,departed};
 function getCadence(){return [pass.k,closest.k,existing.elapsed];}
 console.log('LATE '+JSON.stringify({activation,source:matching,seed,range:5,firstAttempt:q,pass,closest,far}));
 assert.deepEqual(Object.keys(relative),[matching]);
 assert.ok(naturallyPassing[matching]>alone[matching]);
 assert.equal(q,naturallyPassing[matching]);
 assert.notDeepEqual(tied[0],tied[1]);
 assert.ok(owned[matching]>alone[matching]);
 
 } finally { loader.deregister();delete globalThis[key];delete globalThis.__floatTargetNodes; }
});

test('south polar open water does not register an empty school or send hunting birds',()=>{
  const host={hunters:[]};
  globalThis[key]=host;
  const loader=registerHooks({load:loadFixture});
  try {
    const {createVoyageRandom}=require('../src/core/voyage-random.js');
    const {sloopSpecification}=require('../src/vessels/sloop-geometry.js');
    const {Boat}=require('../src/vessels/boat-state.js');
    const {Waves}=require('../src/world/waves.js');
    const {Weather}=require('../src/world/weather.js');
    const {S}=require('../src/voyage/state.js');
    const {fishingGroundAt}=require('../src/fishing/grounds-and-gear.js');
    const {Schools}=require('../src/wildlife/schools.js');
    const point={x:-274212,z:19456}; // A4's existing reachable South Crown station.
    Object.assign(Boat,{x:0,z:0,u:0,v:0,heading:0,ship:sloopSpecification});
    Object.assign(Waves,{originX:point.x,originZ:point.z});
    function firstSchool(day) {
      Weather.hour=12;
      S.wt=(day*24+Weather.hour)*60;
      Weather.cur=Weather.forecastAt(point.x,point.z,S.wt,Weather.hour);
      host.random=createVoyageRandom(new URLSearchParams('seed=6'));
      host.hunters.length=Schools.list.length=0;
      Schools.timer=18;
      for(let step=1;step<=18*60;step++){
        S.t=S.simT=step/60;
        Schools.update(1/60,Weather.cur);
      }
      return {ground:fishingGroundAt(point).id,schools:[...Schools.list],hunters:[...host.hunters]};
    }
    const open=firstSchool(36);
    assert.equal(open.ground,'south-polar-open-water');
    assert.equal(open.schools.length,0,'an empty warm-water profile must not count as a roaming school');
    assert.equal(open.hunters.length,0,'no fishless school for a hunting flock to follow');
    const ice=firstSchool(0);
    assert.equal(ice.ground,'south-polar-drift');
    assert.deepEqual(ice.schools.map(s=>[s.schoolId,s.species.id]),[['roaming:-34279:2438:0','bald-notothen']]);
    assert.deepEqual(ice.hunters,ice.schools);
  } finally {
    loader.deregister();
    delete globalThis[key];
  }
});

test('a resident South Crown cell follows its ice edge without losing identity or interrupting a fish',()=>{
  const hook=registerHooks({load:loadFixture});
  try {
    const {Fishing}=require('../src/fishing/angling.js');
    const {Waves}=require('../src/world/waves.js'), {Islands}=require('../src/world/coastlines.js');
    const {Weather}=require('../src/world/weather.js'), {S}=require('../src/voyage/state.js');
    const {Boat}=require('../src/vessels/boat-state.js'), {fishingGroundAt}=require('../src/fishing/grounds-and-gear.js');
    const {sloopSpecification}=require('../src/vessels/sloop-geometry.js'), {M4}=require('../src/core/math.js');
    const point={x:-274212,z:19456};
    Object.assign(Boat,{x:0,z:0,heading:0,ship:sloopSpecification,model:M4.trs([0,0,0],0,0,0)});
    Object.assign(Waves,{originX:point.x,originZ:point.z});
    Waves.init(154);Islands.prepareChart();
    const local=Object.create(Fishing);
    Object.assign(local,{shoals:[],take:null,pursuit:null,catchFish:null,surveyOrigin:null});
    local.phase='off';
    function clock(t) {
      S.wt=t;Weather.hour=(t/60)%24;Weather.cur=Weather.forecastAt(point.x,point.z,t,Weather.hour);
    }
    S.simT=S.t=15;
    clock(40623.671875);
    local.findSchool(true);
    const cell=local.shoals.find(s=>s.schoolId==='local:-68551:4861');
    const anchor={x:cell.anchorX,z:cell.anchorZ};
    const shape=()=>[cell.species?.id??null,cell.species?cell.count:0];
    const occupied=['bald-notothen',5],empty=[null,0];
    assert.deepEqual(shape(),occupied);assert.equal(fishingGroundAt(anchor).id,'south-polar-drift');
    const step=()=>{S.simT+=2.01;S.t=S.simT;local.updateShoals(1/60);assert.ok(local.shoals.includes(cell));};
    // Same anchor, around five game-clock seconds across the natural 3.8°C boundary, not a change of sea.
    clock(40623.75);assert.equal(fishingGroundAt(anchor).id,'south-polar-open-water');
    const take={species:cell.species};
    local.take=take;step();assert.deepEqual(shape(),occupied);assert.equal(local.take,take);
    local.take=null;local.pursuit={take};step();assert.deepEqual(shape(),occupied);assert.equal(local.pursuit.take,take);
    local.pursuit=null;local.phase='fight';local.catchFish=take;step();assert.deepEqual(shape(),occupied);assert.equal(local.catchFish,take);
    // The result screen keeps its catch object, but no longer owns a live fish in this cell.
    local.phase='landed';cell.pressure=.42;step();assert.deepEqual(shape(),empty);assert.ok(cell.pressure>.4);
    assert.equal(local.catchFish,take);assert.equal(take.species.id,'bald-notothen');
    clock(63056.25);step();assert.deepEqual(shape(),empty);
    clock(63056.328125);assert.equal(fishingGroundAt(anchor).id,'south-polar-drift');step();assert.deepEqual(shape(),occupied);
    assert.ok(cell.pressure>.4);assert.equal(cell.schoolId,'local:-68551:4861');local.phase='off';
  } finally {hook.deregister();}
});

test('a cast uses the current South Crown source habitat even before the resident survey',()=>{
  globalThis[key]=probe;
  const hook=registerHooks({load:loadFixture});
  try {
    const {Fishing:f}=require('../src/fishing/angling.js');
    const {FishingEcology:ecology}=require('../src/fishing/school-ecology.js');
    const {FishingStation:station}=require('../src/fishing/station-and-sound.js');
    const {FishingHUD}=require('../src/fishing/catch-journal.js');
    const {Waves}=require('../src/world/waves.js'), {Islands}=require('../src/world/coastlines.js');
    const {Weather}=require('../src/world/weather.js'), {S}=require('../src/voyage/state.js');
    const {Boat}=require('../src/vessels/boat-state.js'), {M4}=require('../src/core/math.js');
    const {sloopSpecification}=require('../src/vessels/sloop-geometry.js');
    const {fishingGroundAt}=require('../src/fishing/grounds-and-gear.js');
    const {Fish}=require('../src/wildlife/flying-fish.js');
    const P={x:-274212,z:19456}, id='local:-68551:4861', normal='south-polar-drift', open='south-polar-open-water';
    const hud=FishingHUD.update, ring=Fish.surfaceRing;
    let rings=0;
    FishingHUD.update=()=>{};
    Fish.surfaceRing=()=>{rings++;};
    try {
      Object.assign(Boat,{x:0,z:0,heading:0,ship:sloopSpecification,model:M4.ident()});
      Object.assign(Waves,{originX:P.x,originZ:P.z});
      Waves.init(1); Islands.prepareChart(); probe.random=()=>.4;
      const clock=wt=>{
        S.wt=wt;Weather.hour=(wt/60)%24;Weather.cur=Weather.forecastAt(P.x,P.z,wt,Weather.hour);
      };
      for(const hz of [30,60,120])for(const [start,aim,source,atHook] of [
        [40617,-.947,normal,normal], [40623.16,-.947,open,open],
        [40623.16,-.972,open,normal], [40621.91,-.897,normal,open],
      ]){
        S.t=S.simT=15;clock(start);
        Waves.windAng=Math.PI/2;
        Waves.setSea(Weather.cur.wind,Weather.cur.swell,.45,Weather.cur.ripple);Waves.update(S.t);
        Object.assign(f,{phase:'ready',rodId:'shore',method:'float',baitId:'shrimp',floatSetting:.5,shoals:[],
          surveyOrigin:null,school:null,take:null,pursuit:null,pendingCast:null,age:0});
        f.setRange(13);ecology.records=new Map();rings=0;
        f.findSchool();f.updateShoals(0);station.aim=aim;
        const cell=f.shoals.find(s=>s.schoolId===id), point=f.castPoint();
        const anchor={x:cell.anchorX,z:cell.anchorZ};
        assert.equal(cell.species.id,'bald-notothen');
        assert.ok(f.overWater(point) && Math.abs(aim)<=station.aimLimit);
        ecology.disturb(cell,.23);const prior=ecology.records.get(id);
        f.beginCast({angle:station.bearing,range:13,startLoad:0,point,quick:true},'baited');
        for(let i=1;i<=hz*3 && f.phase==='cast';i++){
          S.t=S.simT=15+i/hz;clock(start+i/hz);Waves.update(S.t);f.update(1/hz);
        }
        assert.equal(f.phase,'wait');
        assert.equal(f.closestSchool(f.target.x,f.target.z),cell);
        assert.ok(S.simT<cell.iceEdge.next,'the normal periodic survey is not due');
        assert.equal(fishingGroundAt(anchor).id,source);
        assert.equal(fishingGroundAt(f.target).id,atHook);
        assert.equal(f.currentFeed.pool.some(s=>s.id==='bald-notothen'),atHook===normal);
        assert.equal(rings,1,'the bait still lands in water');
        const record=ecology.records.get(id);
        if(source===normal) assert.ok(ecology.pressure(record)>ecology.pressure(prior)+.20);
        else {
          assert.equal(record,prior,'the warm source must not gain old-species pressure');
          f.phase='off';
          const advance=()=>{S.simT+=1/hz;S.t=S.simT;f.updateShoals(1/hz);};
          while(S.simT<17.02) advance();
          assert.equal(cell.species,null);
          clock(63056.328125);
          while(S.simT<19.06) advance();
          assert.equal(cell.schoolId,id);assert.equal(cell.species.id,'bald-notothen');
          assert.equal(ecology.records.get(id),prior);
          assert.ok(Math.abs(ecology.pressure(prior)-cell.pressure)<1e-9);
        }
      }
    } finally {
      FishingHUD.update=hud;Fish.surfaceRing=ring;
      delete probe.random;
    }
  } finally {hook.deregister();delete globalThis[key];}
});
