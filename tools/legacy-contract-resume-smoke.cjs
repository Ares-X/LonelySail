'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// Two old-style, paused contracts can refer to different ships. Publish each committed
// draft as Ledger.write does, so the actual epoch restore and boat placement run too.
const FLEET = [{id:'sloop',capacityKg:20},{id:'junk',capacityKg:45}];
const Boat = {ship:FLEET[0],x:10,z:12};
const noop = () => {};
const world = {
  assert,structuredClone,performance,FLEET,Boat,OVR:['clear'],isVoyagePreview:()=>false,
  resumeVoyage:null,Weather:{hour:8,hourTgt:null,ovr:-1,absX:()=>Boat.x,absZ:()=>Boat.z},
  S:{dist:1031,wt:416,simT:78},VoyageLog:{id:'old-log',started:123},
  Anchorage:{raise:noop},HomeBay:{},CampShore:{},Fishing:{phase:'off'},Naturalist:{},TempleView:{},SailTrial:{},
  Freight:{owner:'new-tab'},FishMarket:{holdKg:market=>market.kg},FogWater:{routes:{}},
  Chart:{},PassagePilot:{},PortOffice:{panel:{open:false}},setSail:noop,resetInput:noop,
  UI:{toast:noop,board:ship=>{Boat.ship=ship;}},Globe:{dx:x=>x},Waves:{originX:0,originZ:0},
  Spray:{p:new Float32Array(1),deckBursts:[]},Fish:{list:[],rings:[]},Schools:{list:[]},
  Birds:{list:[],flocked:new Set()},Whales:{list:[]},Cam:{},Trail:{reset:noop},Islands:{update:noop}
};
const context = vm.createContext(world);
for (const file of ['voyage/position','voyage/survival','vessels/shipyard','harbour/fog-voyage','harbour/offshore-mail']) {
  const filename = path.resolve(__dirname,'../src',file+'.js');
  vm.runInContext(fs.readFileSync(filename,'utf8'),context,{filename});
}

async function exercise() {
  const snapshot = (ship,x,z) => ({ship,x,z,heading:.6,u:.2,v:0,area:.5,sheet:.8,autoTrim:true,hour:8,hourTgt:null});
  const fog = {id:'fog',owner:'old-a',rest:true,seq:7,stage:'out',atSea:5,boat:snapshot('junk',180,230),
    crew:{x:2,z:3,speed:0,heading:.5},log:{player:[],follower:[],mark:null}};
  const mail = {id:'mail',owner:'old-b',rest:true,seq:2,stage:'search',route:'mirror',boat:snapshot('sloop',740,800)};
  const original = {fleet:{active:'sloop',owned:{sloop:true,junk:true}},coins:231,shipyard:{junk:{name:'丹霞',dye:'indigo'}},
    navigation:VoyageSurvival.fresh(),freight:{cargo:null},fishMarket:{kg:4},fogVoyage:{active:fog},offshoreMail:{active:mail}};
  let durable;
  globalThis.Ledger = {async change(edit) {
    const draft=structuredClone(durable);
    const result=edit(draft);
    durable=structuredClone(draft);
    this.state=draft;
    if (draft.navigation.epoch!==VoyageSurvival.epoch) VoyageSurvival.restore();
    return result;
  }};
  function reset() {
    durable=structuredClone(original);
    Ledger.state=structuredClone(durable);
    Boat.ship=FLEET[0];
    Object.assign(VoyageSurvival,{loaded:true,phase:'aboard',epoch:0,flood:0,swimmer:null,refresh:()=>{}});
    FogVoyage.trip=OffshoreMail.trip=null;
    FogVoyage.mark=()=>{};
  }
  reset();
  await FogVoyage.act('resume');
  assert.equal(durable.fleet.active,'junk');
  assert.equal(durable.fogVoyage.active.owner,Freight.owner);
  assert.equal(durable.fogVoyage.active.seq,8);
  assert.deepEqual(durable.offshoreMail.active,structuredClone(mail));
  assert.deepEqual([Boat.ship.id,Boat.x,Boat.z,VoyageSurvival.epoch],['junk',180,230,1]);
  const inUse=structuredClone(durable);
  await assert.rejects(OffshoreMail.resume(),/当前的运单/);
  assert.deepEqual(durable,inUse);
  VoyageSurvival.flood=.24;
  await FogVoyage.act('rest');
  const resting=structuredClone(durable.fogVoyage.active);
  assert.equal(resting.boat.flood,.24);
  await OffshoreMail.resume();
  assert.equal(durable.offshoreMail.active.seq,3);
  assert.equal(durable.offshoreMail.active.owner,Freight.owner);
  assert.equal(durable.navigation.position.ship,'sloop');
  assert.deepEqual([Boat.ship.id,Boat.x,Boat.z,VoyageSurvival.epoch],['sloop',740,800,2]);
  assert.equal(VoyageSurvival.flood,0);
  assert.deepEqual(durable.fogVoyage.active,resting);
  assert.equal(durable.coins,original.coins);
  assert.deepEqual(durable.fleet.owned,structuredClone(original.fleet.owned));
  assert.deepEqual(durable.shipyard,structuredClone(original.shipyard));
  for (const [change,resume,reason] of [
    [d=>d.fogVoyage.active.owner='other-tab',()=>FogVoyage.act('resume'),/另一处更新/],
    [d=>d.offshoreMail.active.seq++,()=>OffshoreMail.resume(),/另一处更新/],
    [d=>delete d.fleet.owned.junk,()=>FogVoyage.act('resume'),/原船不在船队/],
    [d=>d.offshoreMail.active.boat.x=NaN,()=>OffshoreMail.resume(),/完整的船位/],
    [d=>d.fishMarket.kg=60,()=>FogVoyage.act('resume'),/超过原船载重/],
    [d=>d.navigation.position={swimmer:{id:'rescue'}},()=>OffshoreMail.resume(),/先回到船上/]
  ]) {
    reset();
    change(durable);
    const before=structuredClone(durable);
    await assert.rejects(resume(),reason);
    assert.deepEqual(structuredClone(durable),before);
    assert.equal(VoyageSurvival.epoch,0);
    assert.equal(Boat.ship.id,'sloop');
  }
}

vm.runInContext('('+exercise.toString()+')()',context)
  .then(()=>console.log('旧航簿与邮艇分别续接原船；占用、过期、未拥有、坏船位与超载均完整回滚。'))
  .catch(error=>{console.error(error);process.exitCode=1;});
