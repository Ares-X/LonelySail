'use strict';
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { registerHooks } = require('node:module');
const { test } = require('node:test');
const { pathToFileURL } = require('node:url');
const path = require('node:path');

const src = pathToFileURL(path.resolve(__dirname, '../src') + path.sep).href;
const grounds = src + 'fishing/grounds-and-gear.js';
const clock = { samples: [], draws: 0 };
// Keep the real CPU particle emitter without loading the renderer and boat integrator.
const sailing = readFileSync(new URL('vessels/sailing.js', src), 'utf8');
const sprayBuffer = sailing.slice(sailing.indexOf('const SPRAY_N'), sailing.indexOf('  get firstPoint()'));
const sprayEmit = sailing.match(/^  emit\(pos, vel,[\s\S]*?^  },/m)[0];
// Load the real fishing station, release clock, chart and angling loop without a GPU
// or a saved voyage. External render/UI owners are not allowed to run in this test.
const surfaces = {
  'render/scene-resources.js': `import { fishingHand } from '../vessels/hull-geometry.js';
    import { sloopSpecification } from '../vessels/sloop-geometry.js';
    export const vessel={attach:{'fishing.hand':fishingHand(sloopSpecification,-.32,1.06,1.42)}};`,
  'world/waves.js': 'export const Waves={originX:0,originZ:0,windAng:0,height:()=>0};',
  'startup/cover-state.js': 'export const bootQuery=new URLSearchParams();',
  'core/voyage-seed.js': `import {mulberry32} from './math.js';
    export const sideRandom=mulberry32, voyageRandom=()=>{
      const probe=globalThis.__seasonProbe;
      probe.draws++;
      if (!probe.random) throw Error('test attempted a voyage draw');
      return probe.random();
    };`,
  'ui/dom.js': 'toast byId', 'render/gpu.js': 'bindTexture linear makeIndex makeMesh makeTexture setU writeTexture',
  'shaders/undersea.js': 'sleeperEye sleeperNeck sleeperSight', 'shaders/vessels.js': 'coastMaterial',
  'shaders/sky.js': 'SHOWER_INV_WIDTH', 'world/sky.js': 'Sky', 'world/shore-propagation.js': 'ShorePropagation',
  'world/landmarks.js': 'addCliffFall addQuayArmour addShoreBoulder buildDagonTablet harbourContact placeShoreRocks', 'vessels/geometry.js': 'MeshBuilder',
  'vessels/helmsman-geometry.js': 'addSeatedHelmsman', 'vessels/sail-plan.js': 'measureCanvas',
  'vessels/sailing.js': `import { voyageRandom } from '../core/voyage-seed.js';
    ${sprayBuffer}${sprayEmit}};export {Spray};`,
  'wildlife/flying-fish.js': 'Fish', 'wildlife/schools.js': 'export const Schools={list:[]};',
  'journal/voyage-log.js': 'VoyageLog', 'fishing/school-ecology.js': 'FishingEcology',
  'harbour/fish-market.js': 'FishMarket', 'fishing/tackle-renderer.js': 'FishingRodMotion FishingVisual',
  'fishing/catch-journal.js': 'FishGuide FishingHUD FishingLead', 'storage/ledger.js': 'Ledger',
  'audio/soundscape.js': 'Snd', 'render/targets.js': 'RT', 'voyage/camera.js': 'Cam', 'voyage/cabin.js': 'Cabin',
  'voyage/temple-view.js': 'TempleView', 'navigation/pilotage.js': 'PassagePilot SailTrial', 'input/helm.js': 'resetInput',
  'journal/naturalist.js': 'Naturalist', 'voyage/aboard.js': 'setSail UI Anchorage FogVoyage HomeBay workedWaterNear',
  'story/events.js': 'StoryEvents', 'fishing/first-bite-lesson.js': 'FirstBiteLesson',
  'storage/keys.js': 'export const voyageSlot=\'preview\', voyageProgressPrefix=()=>\'test.\', localKeys={}, parseJSON=JSON.parse, readLocal=()=>null;'
};
function loadFixture(url, context, nextLoad) {
  if (url === grounds) {
    // Observe the actual selection closure, but do not choose/force a specimen.
    return {format:'module', shortCircuit:true, source:`
      export * from '${grounds}?source';
      export function pickFeedingFish(weight, random, pool) {
        globalThis.__seasonProbe.samples.push(Object.fromEntries(pool.map(fish=>[fish.id,weight(fish)])));
        return null;
      }`};
  }
  const stub = surfaces[url.slice(src.length)];
  if (stub === undefined) return nextLoad(url, context);
  const source = /^(export|import) /.test(stub) ? stub : stub.split(' ').map(name =>
    `export function ${name}(){throw Error("unexpected headless dependency: ${name}");}`).join('\n');
  return {format:'module', shortCircuit:true, source};
}

test('one seasonal weight at the northern glacier sand station, not eligibility', () => {
  globalThis.__seasonProbe = clock;
  const hook=registerHooks({load:loadFixture});
  try {
    const { Fishing }=require('../src/fishing/angling.js');
    const { FishingStation }=require('../src/fishing/station-and-sound.js');
    const { fishingBedAt, fishingConditions, fishingGroundAt }=require('../src/fishing/grounds-and-gear.js');
    const { Islands }=require('../src/world/coastlines.js');
    const { NATURAL_PREVIEW, Weather }=require('../src/world/weather.js');
    const { Globe, SeaRegions, chartedWorldLand }=require('../src/world/geography.js');
    const { Waves }=require('../src/world/waves.js');
    const { Boat }=require('../src/vessels/boat-state.js');
    const { sloopSpecification }=require('../src/vessels/sloop-geometry.js');
    const { M4 }=require('../src/core/math.js');
    const { S }=require('../src/voyage/state.js');
    const { OVR }=require('../src/world/weather-presets.js');

    const day=1440, cycle=48*day, id='european-plaice';
    const glacier=chartedWorldLand.find(site=>site.id==='charted-twin-ridge-glacier');
    // The authored sand-to-rock seam stays fixed on the ice tongue, not on the old chart position.
    const point={x:glacier.x-421.14721306655,z:glacier.z-1571.74279663038};
    const heading=5.515240436302081, hour=12;
    const region=SeaRegions.sample(point.x,point.z,new Float32Array(SeaRegions.places.length));
    const preset={...NATURAL_PREVIEW,...OVR.find(p=>p.name==='阴天').f,amount:1};
    const natural=Weather.naturalAt(point.x,point.z,12*day,region);
    Weather.hour=hour;
    Weather.cur=Weather.conditions(Weather.mixField(natural,region,preset,[0,0,0,0]),region,preset,hour,0,false);
    assert.deepEqual(fishingConditions(),{period:'day',weather:'cloud'});
    Islands.prepareChart();
    const chartDepth=Islands.chartDepth;
    let reads=0;
    Islands.chartDepth=function(...args){reads++;return chartDepth.apply(this,args);};

    function rig(target, method='bottom') {
      const fish=Object.create(Fishing);
      Object.assign(fish,{phase:'wait',age:0,method,rodId:'shore',baitId:'clam',sinkerGrams:45,floatDepth:1.5,castRangeSetting:12});
      Object.assign(Boat,{heading,ship:sloopSpecification,model:M4.trs([0,0,0],heading,0,0)});
      Object.assign(Waves,{originX:target.x,originZ:target.z,windAng:FishingStation.bearing});
      const offset=fish.castPoint();
      Waves.originX+=target.x-offset.x; Waves.originZ+=target.z-offset.z;
      const actual=fish.castPoint();
      assert.ok(Math.hypot(actual.x-target.x,actual.z-target.z)<1e-7, 'real 12 m predicted point');
      fish.target=actual;
      const chart={}, bedY=Islands.chartDepth(actual.x,actual.z,chart);
      const bed=fishingBedAt(actual);
      assert.equal(fishingGroundAt(actual).id,'polar-drift');
      assert.ok(fish.overWater(actual) && chartDepth.call(Islands,Waves.originX,Waves.originZ)<-.5);
      assert.ok(fish.baitFits(fish.bait,fish.method));
      Object.assign(fish,{
        bottomState:fish.canReachBed(actual,bed)?'holding':'short',
        sinkerY:fish.canReachBed(actual,bed)?bedY:-fish.bottomReach(actual)
      });
      return {fish,bed,site:chart.site?.id};
    }
    function inspect(fish, when) {
      S.wt=when;
      clock.samples.length=0;
      fish.advanceFeed=()=>{
        const start=reads;
        fish.beginBite();
        assert.equal(reads-start,1,'one chart query during selection');
      };
      if (fish.method==='bottom') fish.updateBottom(1/60);
      else fish.advanceFeed();
      assert.equal(clock.samples.length,1,'one original selection call');
      assert.equal(clock.draws,0);
      assert.equal(fish.take,null);
      return clock.samples[0];
    }

    const sand=rig(point);
    assert.equal(sand.site,'charted-twin-ridge-glacier');
    assert.equal(sand.bed.kind,'sand');
    assert.ok(sand.bed.depth>5 && sand.bed.depth<6);
    const equal=inspect(sand.fish,0);
    const feed=sand.fish.currentFeed;
    const warm=inspect(sand.fish,12*day), cold=inspect(sand.fish,36*day);
    assert.equal(sand.fish.bottomState,'holding');
    assert.equal(sand.fish.currentFeed,feed,'do not rebuild the eligibility cache on season change');
    assert.ok(equal[id]>0 && equal['rock-sole']>0,'both flatfish genuinely feed here');
    for (const row of [warm,cold]) {
      assert.deepEqual(Object.keys(row),Object.keys(equal));
      for (const species of Object.keys(equal)) if(species!==id) assert.equal(row[species],equal[species]);
    }
    const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,`${a} should be close to ${b}`);
    near(warm[id]/equal[id],1.15); near(cold[id]/equal[id],.85);
    assert.deepEqual(inspect(sand.fish,NaN),equal);
    assert.deepEqual(inspect(sand.fish,cycle),equal);
    const before=inspect(sand.fish,cycle-1)[id], after=inspect(sand.fish,cycle+1)[id];
    assert.ok(before<equal[id] && after>equal[id] && after-before<.001,'smooth wrap of the 48-day clock');
    assert.deepEqual(inspect(rig({x:point.x+Globe.width,z:point.z}).fish,12*day),warm);

    const rock=rig({x:point.x,z:point.z+4});
    assert.equal(rock.site,sand.site);
    assert.equal(rock.bed.kind,'rock');
    const rockEqual=inspect(rock.fish,0);
    assert.ok(rockEqual[id]>0);
    assert.deepEqual(inspect(rock.fish,12*day),rockEqual);
    const floating=rig(point,'float').fish;
    const floatEqual=inspect(floating,0);
    assert.ok(floatEqual[id]>0);
    assert.deepEqual(inspect(floating,12*day),floatEqual);

    const offshore=SeaRegions.places.find(place=>place.id==='polar-drift');
    const short=rig(offshore).fish;
    short.advanceFeed=()=>assert.fail('short line reached the picker');
    short.updateBottom(1/60);
    assert.equal(short.bottomState,'short');
  } finally {
    hook.deregister();
    delete globalThis.__seasonProbe;
  }
});

test('European plaice feeds in the northern sea, not the Rose Swell Basin', () => {
  const hook=registerHooks({load:loadFixture});
  try {
    const { fishingSpecies }=require('../src/fishing/species.js');
    const { feedingWeight, fishingGroundAt }=require('../src/fishing/grounds-and-gear.js');
    const { placePoint }=require('../src/world/layout.js');
    const plaice=fishingSpecies.find(fish=>fish.id==='european-plaice');
    const conditions={period:'day',weather:'cloud'};
    const feeding=['rose-swell','polar-drift'].map(place=>{
      const water=fishingGroundAt(placePoint(place)).id;
      return [water,feedingWeight(plaice,water,conditions)];
    });
    assert.deepEqual(feeding,[['rose-swell',0],['polar-drift',1]]);
  } finally {
    hook.deregister();
  }
});

test('northern fishing grounds match the sea guide without changing tackle', () => {
  const hook=registerHooks({load:loadFixture});
  try {
    const { fishingSpecies, fishingBaits }=require('../src/fishing/species.js');
    const { feedingWeight, fishingGroundAt }=require('../src/fishing/grounds-and-gear.js');
    const { placePoint }=require('../src/world/layout.js');
    const fish=id=>fishingSpecies.find(f=>f.id===id);
    const water=id=>fishingGroundAt(placePoint(id));
    const squall=water('squall-passage'), warmCurrent=water('flying-fish'), polar=water('polar-drift');
    assert.deepEqual([squall.id,warmCurrent.id,polar.id],['squall-passage','flying-fish','polar-drift']);
    const feed=(id,ground,weather,period='day')=>feedingWeight(fish(id),ground, {weather,period});
    assert.ok(feed('bluefin',squall.id,'wind')>0 && feed('bluefin',squall.id,'cloud','dawn')>0);
    assert.ok(feed('bluefin',squall.id,'clear')>0);
    assert.deepEqual(['rain','storm'].map(w=>feed('bluefin',squall.id,w)),[0,0]);
    assert.equal(feed('bluefin',squall.id,'wind','dusk'),0);
    assert.equal(feed('bluefin','offshore','cloud'),.26);
    assert.equal(feed('yellowfin',squall.id,'wind'),0);
    assert.equal(feed('yellowfin',warmCurrent.id,'clear'),.52);
    assert.deepEqual(squall.hunters,['bluefin']);
    assert.match(squall.hint,/蓝鳍金枪鱼/);
    assert.doesNotMatch(squall.hint,/黄鳍金枪鱼/);
    assert.deepEqual(polar.forage,['capelin','mackerel']);
    assert.equal(feed('sardine',polar.id,'cloud'),0);
    assert.equal(feed('sardine','offshore','clear'),3);
    assert.ok(fishingBaits.some(bait=>bait.id==='sardine' && bait.method==='float'));
    assert.ok(fish('bluefin').food.includes('sardine') && fish('yellowfin').food.includes('sardine'));
  } finally {
    hook.deregister();
  }
});


test('south-crown catches use hook temperature and keep the same chart and record ground', () => {
  const hook=registerHooks({load:loadFixture});
  try {
    const { Fishing }=require('../src/fishing/angling.js');
    const { fishingGrounds, schoolProfile }=require('../src/fishing/grounds-and-gear.js');
    const { DEPARTURE, Globe, SeaRegions }=require('../src/world/geography.js');
    const { seaClimateAt }=require('../src/world/climate.js');
    const { Weather }=require('../src/world/weather.js');
    const { Islands }=require('../src/world/coastlines.js');
    const { Waves }=require('../src/world/waves.js');
    const { S }=require('../src/voyage/state.js');
    const ice='south-polar-drift', open='south-polar-open-water', day=1440;
    S.wt=28*day;Weather.hour=12;
    const cold={x:-274862,z:19546}, warm={x:cold.x,z:cold.z+10};
    Object.assign(Waves,{originX:cold.x,originZ:cold.z+5});
    Weather.cur=Weather.forecastAt(Waves.originX,Waves.originZ,S.wt,Weather.hour);
    const boatWeather=Weather.cur;
    for (const point of [cold,warm]) {
      assert.equal(SeaRegions.at(point.x,point.z).id,ice);
      const depth=Islands.chartDepth(point.x,point.z);
      assert.ok(depth<-4 && depth>-999);
    }
    assert.ok(seaClimateAt(cold.x,cold.z,S.wt).waterC<3.8);
    assert.ok(seaClimateAt(warm.x,warm.z,S.wt).waterC>3.8);
    const fish=Object.assign(Object.create(Fishing),{age:0,method:'float',baitId:'shrimp'});
    const one=fish.feedingWindow(null,cold), two=fish.feedingWindow(null,warm);
    assert.equal(Weather.cur,boatWeather);
    assert.deepEqual([one.ground,two.ground],[ice,open]);
    assert.ok(one.pool.some(f=>f.id==='bald-notothen'));
    assert.deepEqual(two.pool,[]);
    assert.equal(schoolProfile(open,33,true).species,null);
    assert.equal(schoolProfile(open,33,true).predator,null);
    const reopened=fish.feedingWindow(null,{x:cold.x+Globe.width,z:cold.z});
    assert.notEqual(reopened,two);
    assert.deepEqual(reopened.pool,one.pool);
    S.wt=36*day;
    assert.equal(fish.feedingWindow(null,cold).ground,open);
    S.wt=12*day;
    assert.equal(fish.feedingWindow(null,cold).ground,ice);
    assert.equal(fishingGrounds[open].berth,ice);
    assert.ok(!Object.keys(fishingGrounds).includes(open));
    assert.equal(SeaRegions.at(DEPARTURE.x,DEPARTURE.z).id,'cloud-mirror');
  } finally {
    hook.deregister();
  }
});

test('fishing splash particles do not shift the next cast or its seeded voyage stream', () => {
  const hook=registerHooks({load:loadFixture});
  const previous=globalThis.__seasonProbe;
  const probe={draws:0};
  globalThis.__seasonProbe=probe;
  const { Fish }=require('../src/wildlife/flying-fish.js');
  const { FishingHUD }=require('../src/fishing/catch-journal.js');
  Fish.surfaceRing=()=>{};
  FishingHUD.update=()=>{};
  try {
    const { fishingSplash }=require('../src/fishing/station-and-sound.js');
    const { Fishing }=require('../src/fishing/angling.js');
    const { Spray }=require('../src/vessels/sailing.js');
    const { createVoyageRandom }=require('../src/core/voyage-random.js');
    const { voyageRandom }=require('../src/core/voyage-seed.js');
    const { Boat }=require('../src/vessels/boat-state.js');
    const { M4 }=require('../src/core/math.js');
    Boat.model=M4.trs([0,0,0],0,0,0);

    function nextCast(strength) {
      probe.random=createVoyageRandom(new URLSearchParams({seed:'154'}));
      for (let i=0;i<17;i++)voyageRandom(); // Same preceding voyage in all three cases.
      const before=probe.draws, first=Spray.next;
      if (strength) fishingSplash(.47,-.83,strength,'tail',.74);
      const particles=Spray.next-first, visualDraws=probe.draws-before;
      const cast=Object.create(Fishing);
      cast.transition=()=>{}; // Only the real throw and its randomness, not the UI state change.
      cast.beginCast({angle:.74,range:12,startLoad:.6,point:{x:3,z:6},quick:true});
      return {particles,visualDraws,threshold:cast.threshold,following:Array.from({length:16},voyageRandom)};
    }

    const [none,small,large]=[0,.652,.695].map(nextCast);
    assert.deepEqual([none.particles,small.particles,large.particles],[0,13,14]);
    assert.deepEqual([none.visualDraws,small.visualDraws,large.visualDraws],[0,0,0]);
    for (const cast of [small,large]) {
      assert.equal(cast.threshold,none.threshold);
      assert.deepEqual(cast.following,none.following);
    }
  } finally {
    delete Fish.surfaceRing;
    delete FishingHUD.update;
    globalThis.__seasonProbe=previous;
    hook.deregister();
  }
});
