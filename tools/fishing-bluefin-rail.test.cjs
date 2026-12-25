'use strict';
const assert=require('node:assert/strict');
const {registerHooks}=require('node:module');
const {test}=require('node:test');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const src=pathToFileURL(path.resolve(__dirname,'../src')+path.sep).href;
const probe=Symbol.for('lonelysail.bluefin-rail-test');
const host="globalThis[Symbol.for('lonelysail.bluefin-rail-test')]";
const stubs={
  'render/gpu.js': `export const State={}; export function makeMesh(attributes,index,stream){
      const p=${host}; if(p) p.uploads.push({attributes,index,stream});
      return {attributes,index,stream,buffers:attributes.map(a=>a.data),count:index?.length??attributes[0]?.data?.length/3};}
    export const vertexLayout=()=>({}); export const bindTexture=()=>{}, draw=()=>{}, setU=()=>{}, destroyAfterSubmit=()=>{};
    export function updateBuffer(buffer,data,length,first,at){
      buffer.set(data.subarray(first,first+length),at); ${host}.writes++;
    }
    export const fullscreen=()=>{}, makeTexture=()=>{}, linear=()=>{}, makeIndex=()=>{}, writeTexture=()=>{};`,
  'render/scene-resources.js': "export const vessel={attach:{'fishing.hand':{at:[0,1,0],yaw:.74}}};",
  'render/programs.js': 'PR', 'render/static-targets.js':'reflectionTex shadowTex', 'render/targets.js':'RT renderProfiles',
  'render/mirror-target.js':'MirrorView', 'vessels/tiller-sleeve.js':'poseSeatedCrew uploadTillerSleeve weldCrew',
  'vessels/shipyard.js':'Shipyard shipFit sailArea', 'vessels/deck-wash.js':'DeckWash railTop', 'vessels/rig-strain.js':'RigStrain',
  'world/landmarks.js':'harbourContact addCliffFall addQuayArmour addShoreBoulder buildDagonTablet placeShoreRocks',
  'world/sky.js':'Sky', 'world/coastlines.js': 'export const Islands={shoalDepth:()=>999}, SleeperPassage={strength:0}, islHeightJ=()=>0;',
  'world/shore-propagation.js':'export const ShorePropagation={correction:()=>0};',
  'wildlife/schools.js':'export const Schools={list:[]};', 'startup/cover-state.js':'export const bootQuery=new URLSearchParams();',
  'core/voyage-seed.js':`import {mulberry32} from './math.js'; export const sideRandom=mulberry32, voyageRandom=()=>{
    const p=${host}; p.draws++; return p.rng(); };`,
  'wildlife/whales.js': 'export const Whales={burst(){}};',
  'voyage/aboard.js': 'Snd Fishing Freight FogVoyage Anchorage VoyageSurvival HomeBay keyHalyard FishingStation UI setSail strikeGrounding',
  'audio/soundscape.js':'export const Snd={ready:false};',
  'fishing/catch-journal.js':'export const FishGuide={},FishingHUD={update(){}},FishingLead={};', 'storage/ledger.js':'Ledger',
  'voyage/camera.js':'Cam','voyage/cabin.js':'Cabin','voyage/temple-view.js':'TempleView','navigation/pilotage.js':'PassagePilot SailTrial',
  'input/helm.js':'resetInput','journal/naturalist.js':'Naturalist','journal/voyage-log.js':'VoyageLog','harbour/fish-market.js':'FishMarket',
  'story/events.js':'StoryEvents','fishing/first-bite-lesson.js':'FirstBiteLesson','ui/dom.js':'toast byId',
  'storage/keys.js':`export const voyageSlot='preview', voyageProgressPrefix=()=> 'test.', localKeys={}, parseJSON=JSON.parse;
    export const readLocal=()=>null, writeLocal=()=>{throw Error('unexpected save in rail fixture');};`
};
function loadFixture(url,context,next) {
  const stub=stubs[url.slice(src.length)];
  if(stub===undefined)return next(url,context);
  const source=/^(export|import) /.test(stub)?stub:stub.split(' ').map(name=>`export const ${name}={};`).join('\n');
  return {format:'module',shortCircuit:true,source};
}

test('bluefin rail splash follows the stock tail and does not advance the casting stream',()=>{
  const loader=registerHooks({load:loadFixture});
  try {
    const {Fishing:f}=require('../src/fishing/angling.js');
    const {FishingRodMotion:rod,FishingVisual:visual}=require('../src/fishing/tackle-renderer.js');
    const {FishingSound}=require('../src/fishing/station-and-sound.js');
    const {Waves:w}=require('../src/world/waves.js');
    const {S}=require('../src/voyage/state.js');
    const {Fish}=require('../src/wildlife/flying-fish.js');
    const {createVoyageRandom}=require('../src/core/voyage-random.js');
    const {voyageRandom}=require('../src/core/voyage-seed.js');
    const species=f.species.find(fish=>fish.id==='bluefin');
    const original=FishingSound.contact;
    // At 60 Hz this hooked specimen enters at k=12. The old unanchored proxy
    // skipped that frame, even though the bent lip-anchored mesh was already wet.
    function replay(depth,depthStep,{slot=0,railOn=true,draw=true}={}){
      const p=globalThis[probe]={uploads:[],draws:0,rng:createVoyageRandom(new URLSearchParams({seed:'154'}))};
      w.init(154); w.aim(1.17); w.setSea(7.4,.62,.49,.6);
      w.originX=10458; w.originZ=15590;
      visual.models.delete(species.id);
      assert.ok(!visual.bluefinSource);
      Fish.rings.length=0;
      const hits=[],sounds=[],gaps=[];
      FishingSound.contact=(...args)=>sounds.push(args[0]);
      const rail={stage:'turn',roll:-.42};
      rod.waterRail=null;
      for(let k=0;k<21;k++){
        S.t=S.simT=1.75+k/60; w.update(S.t);
        Object.assign(f,{phase:'fight',target:{x:w.originX+.47,z:w.originZ-.83},method:'lure',
          catchFish:{species,length:1.73,weight:50,visualMouthSlot:slot},
          rail:railOn?rail:null,age:1.75,hookAttitude:null,fishDepth:depth+k*depthStep,leap:0,
          tailPhase:2.3+k*.09,burst:.46,runHeading:.9,angle:.74,linePull:.64});
        Object.assign(rod,{lastPhase:'fight',swimYaw:.74,swimPitch:.18,rigSide:0});
        const previous=Fish.rings.length;
        if(railOn)rod.railWater(1/60,null);
        gaps.push(railOn?rod.tailSample.gap:null);
        if(Fish.rings.length!==previous)hits.push(k);
        if(draw && railOn && k===12){
          assert.equal(p.uploads.length,0,'contact cannot allocate GPU geometry');
          assert.equal(p.draws,0,'first mesh preparation must not change gameplay randomness');
          const mesh=visual.fish(species);
          assert.equal(visual.fish(species),mesh);
          assert.equal(p.uploads.length,1,'the normal draw cache uploads the same source once');
          assert.ok(!visual.bluefinSource,'draw must not retain duplicate CPU geometry');
        }
      }
      assert.equal(p.draws,0,'tail water/spray consumed gameplay randomness');
      const next={rod:{length:2.7,range:15},transition(){}};
      f.beginCast.call(next,{angle:.74,point:{x:.47,z:-.83},range:12,startLoad:.6,quick:true});
      return {gaps,hits,sounds,next:[next.threshold,...Array.from({length:16},voyageRandom)]};
    }
    try{
      const hit=replay(.128,.004), right=replay(.128,.004,{slot:1});
      assert.deepEqual(hit.hits,[12]); assert.deepEqual(hit.sounds,['rail-slap']);
      assert.ok(hit.gaps[11]>.012 && hit.gaps[12]<0 && hit.gaps[12]>-.002);
      assert.deepEqual(right.hits,[13]); assert.deepEqual(right.sounds,['rail-slap']);
      const controls=[replay(1.2,.004),replay(-1.2,.004),replay(.43,-.055),replay(.128,.004,{railOn:false})];
      assert.ok(controls[0].gaps.every(gap=>gap<0)); assert.ok(controls[1].gaps.every(gap=>gap>.012));
      assert.ok(controls[2].gaps[0]<0 && controls[2].gaps.at(-1)>0);
      for(const c of controls){assert.deepEqual(c.hits,[]);assert.deepEqual(c.sounds,[]);}
      for(const c of [...controls,right])assert.deepEqual(c.next,hit.next);
      assert.deepEqual(replay(.128,.004,{draw:false}).hits,[12]);
      f.phase='off'; rod.step(0);
      assert.ok(!visual.bluefinSource,'leaving before the first draw must release the pending source');
      assert.equal(globalThis[probe].uploads.length,0);
    }finally{ FishingSound.contact=original; }
  }finally{ delete globalThis[probe]; loader.deregister(); }
});

test('bluefin shoulders sit under the skin; banking moves only the hooked pair',async()=>{
  const {Ray,Vector3}=await import('three');
  const loader=registerHooks({load:loadFixture});
  try{
    const p=globalThis[probe]={uploads:[],writes:0};
    const {FishingVisual:visual}=require('../src/fishing/tackle-renderer.js');
    const {fishingSpecies}=require('../src/fishing/species.js');
    const species=fishingSpecies.find(s=>s.id==='bluefin');
    const source=visual.buildFish(species),stock=visual.fish(species),rest=stock.buffers[0].slice();
    const posed=visual.posePectorals(species,.14,.03);
    assert.equal(visual.posePectorals(species,.14,.03),posed);
    assert.equal(p.writes,4,'the mirror must reuse the four position/normal ranges');
    assert.equal(posed.mouth,stock.mouth);
    assert.equal(source.pectoralBands.length,2);
    const vertex=i=>new Vector3().fromArray(rest,3*i);
    for(const {first,end,root,side} of source.pectoralBands){
      const ray=new Ray(new Vector3(...root),new Vector3(side,0,0)),hit=new Vector3();
      let seated=false;
      for(let i=0;i<source.m.length;i+=3){
        if(source.m[i]===1 && ray.intersectTriangle(vertex(i),vertex(i+1),vertex(i+2),false,hit)){
          seated=true;break;
        }
      }
      assert.ok(seated,'fin root outside the flank');
      assert.deepEqual(posed.buffers[0].slice(first,first+3),rest.slice(first,first+3));
      assert.notDeepEqual(posed.buffers[0].slice(first,end),rest.slice(first,end));
    }
    assert.deepEqual(stock.buffers[0],rest,'a swimmer of the same species must not move');
  }finally{delete globalThis[probe];loader.deregister();}
});
