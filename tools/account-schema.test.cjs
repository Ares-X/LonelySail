'use strict';
// The real account schema, imported without a page or a GPU.
const assert=require('node:assert/strict');
const {test}=require('node:test');
const load=async()=>(await import('../src/storage/account-schema.js')).AccountSchema;

test('a blank account reads back unchanged and takes a legacy ship preference',async()=>{
  const schema=await load();
  assert.deepEqual(schema.readAccount(schema.fresh()),schema.fresh());
  assert.deepEqual(schema.readAccount(undefined),schema.fresh());
  const veteran=schema.readAccount(undefined,'junk');
  assert.equal(veteran.fleet.active,'junk');
  assert.deepEqual(Object.keys(veteran.fleet.owned),['sloop','corsair','junk','catamaran','black-pearl']);
});

test('sections and fields added later are filled into an old account',async()=>{
  const schema=await load(), old=schema.fresh();
  old.coins=420; old.freight.completed=9;
  old.fishMarket.hold={sardine:{count:4,value:16}};
  for (const key of ['finance','fogVoyage','mailRelay','weatherSurvey','homeBay']) delete old[key];
  delete old.fleet.salvage; delete old.navigation.wrecks;
  const account=schema.readAccount(old);
  assert.equal(account.coins,420);
  assert.equal(account.finance.turn,9);
  assert.deepEqual(account.fishMarket.hold.sardine,{count:4,value:16,kg:.25});
  assert.deepEqual([account.fleet.salvage,account.navigation.wrecks,account.mailRelay],[{},[],{done:{},active:null}]);
});

test('a ledger from before #732 follows the cape across the bay',async()=>{
  const schema=await load(), geo=await import('../src/world/geography.js'), records=await import('../src/storage/account-records.js');
  const {DEPARTURE:D,HARBOURS,chartedLandmarks}=geo, cape=HARBOURS.find(p=>p.id==='cape');
  const light=chartedLandmarks.find(I=>I.kind==='lighthouse');
  const old=schema.fresh();
  delete old.navigation.chartLayout;
  old.navigation.berth='cape';
  // Moored at the old cape berth, 150 m east of the departure quay.
  old.navigation.position={ship:'sloop',x:D.x-150,z:D.z+74,heading:1,u:0,v:0,area:0,sheet:.8,hour:12,weatherTime:5,waveTime:5,flood:0};
  old.navigation.wrecks=[
    {id:'on-new-cape',ship:'junk',name:'丹霞',reason:'触礁',x:light.x+20,z:light.z},
    {id:'home-water',ship:'junk',name:'丹霞',reason:'倾覆',x:D.x+60,z:D.z-200}];
  const cells=new Uint8Array(records.surveyBytes);
  old.exploration={cells:Buffer.from(cells).toString('base64'),places:{'charted-lighthouse':true}};
  const account=schema.readAccount(structuredClone(old));
  assert.equal(account.navigation.chartLayout,1);
  const p=account.navigation.position;
  assert.ok(Math.hypot(p.x-cape.x,p.z-cape.z)<1e-6,'a ship moored at the old cape is still at its berth');
  const [caught,home]=account.navigation.wrecks;
  assert.ok(Math.hypot(caught.x-light.x,caught.z-light.z)>=2.5*light.R-1e-6,'a wreck is set off the new headland');
  assert.deepEqual([home.x,home.z],[D.x+60,D.z-200]);
  const revealed=Buffer.from(account.exploration.cells,'base64');
  const id=records.surveyRecord.row(light.z)*records.surveyColumns+records.surveyRecord.column(light.x);
  assert.ok(revealed[id>>3]&(1<<(id&7)),'the known cape stays charted at its new place');
  // Reading the migrated ledger again moves nothing.
  assert.deepEqual(schema.readAccount(structuredClone(account)),account);
});

test('damaged records are refused',async()=>{
  const schema=await load();
  for (const [damage,message] of [
    [a=>{a.coins=-1;},/银币/],
    [a=>{a.fleet.owned.raft=true;},/船队/],
    [a=>{a.navigation.berth='nowhere';},/航程/],
    [a=>{a.homeBay.lit=true;},/归帆湾/],
    [a=>{a.weatherSurvey.version=2;},/测候/],
    [a=>{a.logbook.voyages=[{id:'x'}];},/航程日志/]
  ]) {
    const account=schema.fresh();
    damage(account);
    assert.throws(()=>schema.readAccount(account),message);
  }
});

test('restoring an archive hands unfinished work to the new owner',async()=>{
  const schema=await load(), account=schema.fresh();
  account.freight.cargo={id:'crate',owner:'old-tab'};
  account.mailRelay.active={id:'bag',owner:'old-tab'};
  schema.releaseOwners(account,'restored');
  assert.deepEqual([account.freight.cargo.owner,account.mailRelay.active.owner,account.fogVoyage.active],['restored','restored',null]);
});

test('stern lantern covers retain only an explicit removal on supported hulls',async()=>{
  const schema=await load(), old=schema.fresh();
  old.shipyard={
    sloop:{rig:2,dye:'indigo',sternLanternCover:false},
    junk:{hull:1,dye:'madder',sternLanternCover:'missing'},
    'black-pearl':{rig:1,sternLanternCover:false}
  };
  const restored=schema.readAccount(old);
  assert.deepEqual(restored.shipyard,{
    sloop:{rig:2,dye:'indigo',sternLanternCover:false},
    junk:{hull:1,dye:'madder'},
    'black-pearl':{rig:1}
  });
});
