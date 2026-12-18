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
  'render/programs.js': 'PR', 'render/static-targets.js':'reflectionTex', 'render/targets.js':'RT renderProfiles',
  'render/mirror-target.js':'MirrorView', 'vessels/tiller-sleeve.js':'poseSeatedCrew uploadTillerSleeve',
  'vessels/shipyard.js':'Shipyard shipFit sailArea', 'vessels/deck-wash.js':'DeckWash', 'vessels/rig-strain.js':'RigStrain',
  'world/foam.js':'Foam', 'world/landmarks.js':'harbourContact addShoreBoulder buildDagonTablet placeShoreRocks',
  'world/sky.js':'Sky', 'world/coastlines.js': 'export const Islands={}, SleeperPassage={strength:0}, islHeightJ=()=>0;',
  'world/shore-propagation.js':'export const ShorePropagation={correction:()=>0};',
  'wildlife/schools.js':'export const Schools={list:[]};', 'startup/cover-state.js':'export const bootQuery=new URLSearchParams();',
  'core/voyage-seed.js':`import {mulberry32} from './math.js'; export const sideRandom=mulberry32, voyageRandom=()=>{
    const p=${host}; p.draws++; return p.rng(); };`,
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


// Keep the original N entry and native net sweep. A declined probe never supplies a landing transition.
test('native net remains available from the original wet fight after a declined direct-lift preview',()=>{
  const loader=registerHooks({load:loadFixture});
  try {
    const {Fishing}=require('../src/fishing/angling.js');
    const {Waves}=require('../src/world/waves.js');
    Waves.originX=Waves.originZ=0;
    const specimen={species:Fishing.species.find(f=>f.id==='sand-whiting'),length:.28,weight:.193};
    function hooked(depth){
      return Object.assign(Object.create(Fishing),{phase:'fight',fishDepth:depth,catchFish:specimen,
        target:{x:1.25,z:-2.10},distance:1.10,tension:.36,looseLine:.12,leap:0,
        rail:{stage:'settle',netAge:Infinity,roll:.5,sign:1,strong:false,age:.6},
        finishLanding(){assert.fail('this net boundary must not reach accounting');}});
    }
    const f=hooked(.12), state=()=>[f.phase,f.catchFish,f.rail.stage,f.rail.netAge,f.fishDepth,f.target.x,f.target.z];
    const expected=['fight',specimen,'settle',Infinity,.12,1.25,-2.10];
    assert.deepEqual(state(),expected);
    assert.equal(f.tryLand(),true);
    assert.equal(f.tryLand(),false);
    f.rail.netAge=.21; f.checkNetContact(f.rail,1/120);
    assert.deepEqual(state(),['fight',specimen,'scoop',.21,.12,1.25,-2.10]);
    assert.equal(specimen.voyageReceipt,undefined);
    const missed=hooked(.58);
    assert.equal(missed.tryLand(),true);
    missed.rail.netAge=.325;missed.checkNetContact(missed.rail,1/120);
    assert.equal(missed.rail.missed,true);
    missed.rail.netAge=.851;missed.checkNetContact(missed.rail,1/120);
    assert.equal(missed.rail.netAge,Infinity);
    assert.equal(missed.phase,'fight');
    assert.equal(missed.catchFish,specimen);
    assert.equal(missed.fishDepth,.58);
    assert.equal(specimen.voyageReceipt,undefined);
  } finally { loader.deregister(); }
});
