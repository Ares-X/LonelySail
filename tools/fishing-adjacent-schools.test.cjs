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
  'render/scene-resources.js': `import { fishingHand } from '../vessels/hull-geometry.js';
    import { sloopSpecification } from '../vessels/sloop-geometry.js';
    export const vessel={attach:{'fishing.hand':fishingHand(sloopSpecification,-.32,1.06,1.42)}};`,
  'world/waves.js': 'export const Waves={originX:0,originZ:0,windAng:0,height:()=>0};',
  'vessels/boat-state.js': 'export const Boat={x:0,z:0};',
  'startup/cover-state.js': 'export const bootQuery=new URLSearchParams();',
  'core/voyage-seed.js': `import {mulberry32} from './math.js'; const p=${context};
    export const sideRandom=mulberry32, voyageRandom=()=>{
      const roll=p.draws++===0 ? p.roll : .4;
      if (roll===null) throw Error('unexpected voyage draw');
      return roll;
    };`,
  'ui/dom.js': 'toast byId', 'render/gpu.js': 'bindTexture linear makeIndex makeMesh makeTexture setU writeTexture',
  'shaders/undersea.js': 'sleeperEye sleeperNeck sleeperSight', 'shaders/vessels.js': 'coastMaterial',
  'shaders/sky.js': 'SHOWER_INV_WIDTH', 'world/sky.js': 'Sky', 'world/shore-propagation.js': 'ShorePropagation',
  'world/landmarks.js': 'addShoreBoulder buildDagonTablet harbourContact placeShoreRocks', 'vessels/geometry.js': 'MeshBuilder',
  'vessels/helmsman-geometry.js': 'addSeatedHelmsman', 'vessels/sail-plan.js': 'measureCanvas',
  'vessels/sailing.js': 'export const Spray={emit(){}};',
  'wildlife/flying-fish.js': 'export const Fish={surfaceRing(){}};',
  'wildlife/schools.js': 'export const Schools={list:[]};',
  'journal/voyage-log.js': 'VoyageLog', 'harbour/fish-market.js': 'FishMarket',
  'fishing/tackle-renderer.js': `export const FishingRodMotion={waterPoint:()=>${context}.waterPoint}, FishingVisual={};`,
  'fishing/catch-journal.js': 'FishGuide FishingHUD FishingLead', 'storage/ledger.js': 'Ledger',
  'audio/soundscape.js': 'export const Snd={ready:false};',
  'render/targets.js': 'RT', 'voyage/camera.js': 'Cam', 'voyage/cabin.js': 'Cabin',
  'voyage/temple-view.js': 'TempleView', 'navigation/pilotage.js': 'PassagePilot SailTrial', 'input/helm.js': 'resetInput',
  'journal/naturalist.js': 'Naturalist', 'voyage/aboard.js': 'setSail UI Anchorage FogVoyage HomeBay',
  'story/events.js': 'StoryEvents', 'fishing/first-bite-lesson.js': 'export const FirstBiteLesson={committed(){}};',
  'storage/keys.js': `export const voyageSlot='preview', voyageProgressPrefix=()=> 'test.', localKeys={}, parseJSON=JSON.parse;
    const probe=${context};
    export const readLocal=key=>probe.storage?.get(key) ?? null;
    export const writeLocal=(key,value)=>{if(!probe.storage) throw Error('unexpected save'); return probe.storage.set(key,value);};`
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
  const source=/^(export|import) /.test(stub) ? stub : stub.split(' ').map(name =>
    `export function ${name}(){throw Error("unexpected headless dependency: ${name}");}`).join('\n');
  return {format:'module', shortCircuit:true, source};
}
const close=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-9,`${actual} != ${expected}`);

test('adjacent fish schools distinguish feeding from the physical nearest school', async t=>{
  globalThis[key]=probe;
  const loader=registerHooks({load:loadFixture});
  try {
    const {Fishing}=require('../src/fishing/angling.js');
    const {FishingStation}=require('../src/fishing/station-and-sound.js');
    const {FishingEcology}=require('../src/fishing/school-ecology.js');
    const {Islands}=require('../src/world/coastlines.js');
    const {Weather}=require('../src/world/weather.js');
    const {Waves}=require('../src/world/waves.js');
    const {Boat}=require('../src/vessels/boat-state.js');
    const {sloopSpecification}=require('../src/vessels/sloop-geometry.js');
    const {M4}=require('../src/core/math.js');
    const {S}=require('../src/voyage/state.js');
    const {fishingConditions,fishingGroundAt}=require('../src/fishing/grounds-and-gear.js');

    // White Sand lagoon, in the ordinary coastal world. Only locally generated
    // schools, fixed noon cloud and still surface; no live voyage or real cast.
    const x=-277418,z=60319,heading=297.5*Math.PI/180;
    Object.assign(Boat,{heading,ship:sloopSpecification,model:M4.trs([0,0,0],heading,0,0)});
    Object.assign(Waves,{originX:x,originZ:z,windAng:.7});
    S.wt=200;
    Weather.hour=13.3; Weather.cur=Weather.forecastAt(x,z,S.wt,Weather.hour);
    assert.deepEqual(fishingConditions(),{period:'day',weather:'cloud'});
    Islands.prepareChart();

    Object.assign(Fishing,{phase:'ready',rodId:'shore',method:'float',baitId:'clam',floatDepth:.5,age:0});
    Fishing.setRange(9);
    Fishing.residentSchools=require('./fishing-lagoon-fixture.cjs');
    Fishing.findSchool();
    FishingStation.adjustAim(.614);
    const hook=Fishing.castPoint(), surveyed=Fishing.shoals;
    assert.equal(Fishing.plannedRange,9);
    assert.ok(Fishing.baitFits(Fishing.bait,Fishing.method) && Fishing.overWater(hook));
    assert.equal(fishingGroundAt(hook).id,'coast');
    const {x:ox,z:oz}=FishingStation.origin;
    Object.assign(Fishing,{phase:'wait',target:hook,angle:Math.atan2(hook.x-ox,hook.z-oz)});
    assert.ok(Fishing.waterColumn>4 && Fishing.waterColumn<5);
    const first=Fishing.closestSchool(hook.x,hook.z);
    const second=surveyed.find(s=>s.predator?.id==='red-bream');
    assert.equal(first.species.id,'sardine');
    assert.equal(second.species.id,'sand-lance');
    const fishId=second.predator.id, distance=s=>Math.hypot(s.x-hook.x,s.z-hook.z);
    assert.ok(distance(first)<distance(second) && distance(second)<second.radius*2.5);
    const originalPool=Fishing.feedingWindow().pool;
    assert.ok(!originalPool.includes(first.species) && originalPool.includes(second.predator));

    function measure(physical=first, shoals=surveyed) {
      Object.assign(Fishing,{phase:'wait',target:hook,school:physical,shoals,take:null});
      Object.assign(probe,{pick:false,roll:null,draws:0,weights:null});
      Fishing.beginBite();
      assert.equal(probe.draws,0); assert.equal(Fishing.take,null);
      return probe.weights;
    }

    await t.test('only the matching in-range school restores its existing relative weight',()=>{
      const unassisted=measure(null), primary=measure(second), overlap=measure();
      assert.deepEqual(Object.keys(overlap),Object.keys(unassisted));
      assert.equal(Object.keys(overlap).length,6);
      assert.ok(unassisted[fishId]>0 && primary[fishId]>unassisted[fishId]);
      for (const id of Object.keys(overlap)) if(id!==fishId) assert.equal(overlap[id],unassisted[id]);
      const distant={...second,x:hook.x+2.5*second.radius+.001,z:hook.z};
      assert.deepEqual(measure(first,[first,distant]),unassisted);
      assert.deepEqual(measure(first,[first]),unassisted);
      Fishing.shoals=surveyed;
      assert.equal(Fishing.closestSchool(hook.x,hook.z),first,'physical nearest stays put');
      assert.deepEqual(overlap,primary);
    });

    await t.test('an edible nearest school keeps priority even at full pressure',()=>{
      Fishing.baitId='shrimp'; first.pressure=1;
      const nearby=measure(), solo=measure(first,[first]);
      assert.ok(Fishing.currentFeed.pool.includes(first.species) && Fishing.currentFeed.pool.includes(second.predator));
      assert.deepEqual(nearby,solo);
      assert.equal(first.pressure,1);
      first.pressure=0; Fishing.baitId='clam';
    });

    await t.test('equally near schools of one species retain survey order',()=>{
      // The tie is deliberately controlled; both alternatives are the same species.
      const a={...second,x:hook.x+4,z:hook.z}, b={...second,x:hook.x-4,z:hook.z,alarm:.4};
      assert.ok(distance(first)<distance(a) && distance(a)===distance(b));
      Fishing.shoals=[a,b]; assert.equal(Fishing.closestSchool(hook.x,hook.z),a);
      Fishing.shoals=[b,a]; assert.equal(Fishing.closestSchool(hook.x,hook.z),b);
      assert.deepEqual(measure(first,[first,a,b]),measure(a,[first,a]));
      assert.deepEqual(measure(first,[first,b,a]),measure(b,[first,b]));
      assert.notEqual(measure(first,[first,a,b])[fishId],measure(first,[first,b,a])[fishId]);
    });

    await t.test('actual take and strike disturb the nearest school only, preserving a live feeding source for landing',()=>{
      function strike(sourceState='live') {
        FishingEcology.records=new Map();
        first.pressure=0; second.pressure=0;
        const weights=measure();
        // Deterministically select the real eligible red bream inside the
        // original picker. This is not an observed natural catch.
        const ids=Object.keys(weights), before=ids.slice(0,ids.indexOf(fishId)).reduce((v,id)=>v+weights[id],0);
        const total=Object.values(weights).reduce((a,b)=>a+b,0);
        Object.assign(probe,{pick:true,roll:(before+weights[fishId]/2)/total,draws:0,weights:null,
          waterPoint:[hook.x-Waves.originX,0,hook.z-Waves.originZ]});
        Fishing.beginBite();
        assert.equal(Fishing.take.species,second.predator);
        const selectionDraws=probe.draws;
        assert.equal(selectionDraws,3,'original selection, length and mass; side is geometric in this setup');
        Fishing.take.elapsed=Fishing.take.duration;
        Fishing.commitTake();
        assert.equal(Fishing.phase,'bite');
        if (sourceState==='gone') Fishing.shoals=surveyed.filter(s=>s!==second);
        const sourceX=second.x;
        if (sourceState==='far') second.x=hook.x+second.radius*2.5+.01;
        try { Fishing.actionDown(); } finally { second.x=sourceX; }
        assert.equal(Fishing.phase,'fight');
        assert.equal(probe.draws-selectionDraws,4,'original first-strike random consumption');
        assert.equal(Fishing.school,first);
        assert.equal(FishingEcology.records.size,1);
        close(FishingEcology.records.get(first.schoolId).pressure,.4*Fishing.nearness(first));
        assert.equal(second.pressure,0);
        assert.equal(FishingEcology.records.has(second.schoolId),false,'no landing pressure before a landing');
        return Fishing.catchFish.school;
      }
      assert.equal(strike('gone'),null,'a retired school does not inherit the last catch');
      assert.equal(strike('far'),null,'a school that swam away does not inherit the last catch');
      assert.equal(strike(),second);
    });

    await t.test('cooling a saved school cannot recreate a removed receipt',()=>{
      const key='lone-sail.school-pressure', other='lone-sail.free.school-pressure';
      const schoolId=first.schoolId, written=Date.now()-1000, simT=S.simT;
      const free=JSON.stringify([[schoolId,.28,written]]), entries=new Map([[other,free]]);
      probe.storage={get:key=>entries.get(key),set(key,value){entries.set(key,value);return true;}};
      function checkpoint(remove) {
        entries.set(key,JSON.stringify([[schoolId,.60,written]]));
        const ecology={...FishingEcology,storageKey:key,persists:true,records:null};
        S.simT=100;
        const school={schoolId};
        ecology.attach(school);
        assert.equal(school.pressure,.60);
        S.simT=110;
        if (remove) entries.delete(key);
        ecology.checkpoint(); // The same operation the game runs on pagehide.
      }
      try {
        checkpoint(false);
        const [id,pressure,revision]=JSON.parse(entries.get(key))[0];
        assert.equal(id,schoolId);
        close(pressure,.56);
        assert.equal(revision,written,'cooling does not create a new disturbance');
        checkpoint(true);
        assert.equal(entries.get(key),undefined,'a passive exit must not restore the old .56 receipt');
        assert.equal(entries.get(other),free);
      } finally {
        delete probe.storage;
        S.simT=simT;
      }
    });

    await t.test('splash still disturbs the physical school, not a feeding substitute',()=>{
      FishingEcology.records=new Map();
      Object.assign(Fishing,{target:hook,shoals:surveyed}); first.pressure=0;
      Fishing.splashSchool(1);
      assert.equal(FishingEcology.records.size,0,'this overlap lies outside the physical splash range');
      Fishing.target={x:first.x,z:first.z};
      Fishing.splashSchool(1);
      assert.deepEqual([...FishingEcology.records.keys()],[first.schoolId]);
      close(FishingEcology.records.get(first.schoolId).pressure,.32);
    });
  } finally {
    loader.deregister();
    delete globalThis[key];
  }
});
