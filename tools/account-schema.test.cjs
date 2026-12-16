'use strict';
// The real account schema, imported without a page or a GPU.
const assert=require('node:assert/strict');
const {test}=require('node:test');
const load=async()=>(await import('../src/storage/account-schema.js')).AccountSchema;

test('empty storage starts fresh and a current captain round-trips without filling fields',async()=>{
  const schema=await load(), account=schema.fresh();
  assert.deepEqual(schema.readAccount(undefined),account);
  assert.equal(account.navigation.chartLayout,3);
  const {surveyColumns,surveyRows,surveyBytes,surveyRecord}=await import('../src/storage/account-records.js');
  const {Globe}=await import('../src/world/geography.js');
  assert.deepEqual([surveyColumns,surveyRows,surveyBytes],[224,204,5712]);
  assert.deepEqual([surveyRecord.row(Globe.zMax),surveyRecord.row(Globe.zMin)],[0,203]);
  account.coins=420;
  account.navigation.berth='cape';
  account.fishMarket.hold.sardine={count:4,value:16,kg:.76};
  assert.deepEqual(schema.readAccount(JSON.parse(JSON.stringify(account))),account);
});

test('pre-layout accounts and incomplete current records are refused without modification',async()=>{
  const schema=await load();
  const {SaveVersionError}=await import('../src/storage/save-messages.js');
  const beforeCape=schema.fresh();
  delete beforeCape.navigation.chartLayout;
  const copy=structuredClone(beforeCape);
  assert.throws(()=>schema.readAccount(beforeCape),SaveVersionError);
  assert.deepEqual(beforeCape,copy);
  for (const layout of [1,2]) {
    const oldChart=schema.fresh();
    oldChart.navigation.chartLayout=layout;
    const oldChartCopy=structuredClone(oldChart);
    assert.throws(()=>schema.readAccount(oldChart),SaveVersionError);
    assert.deepEqual(oldChart,oldChartCopy);
  }
  assert.throws(()=>schema.readAccount({revision:3,coins:777}),SaveVersionError);
  for(const mutate of [
    a=>delete a.finance,
    a=>delete a.navigation.wrecks,
    a=>delete a.fleet.salvage,
    a=>delete a.weatherSurvey.version,
    a=>{a.fishMarket.hold.sardine={count:4,value:16};}
  ]) {
    const account=schema.fresh(); mutate(account);
    const unchanged=structuredClone(account);
    assert.throws(()=>schema.readAccount(account),/账本|鱼舱/);
    assert.deepEqual(account,unchanged);
  }
});

test('old and unreadable save actions are localized in all three languages',async()=>{
  const {saveMessage}=await import('../src/storage/save-messages.js');
  const langs=['zh-CN','en-US','ja-JP'];
  assert.deepEqual(langs.map(lang=>saveMessage('version',lang)),[
    '这个版本读不了旧存档。','This version cannot read older saves.','このバージョンでは古いセーブデータを読み込めません。'
  ]);
  for(const key of ['unreadable','restart','start'])
    assert.equal(new Set(langs.map(lang=>saveMessage(key,lang))).size,3);
});

test('damaged records are refused',async()=>{
  const schema=await load();
  for (const [damage,message] of [
    [a=>{a.coins=-1;},/银币/],
    [a=>{a.fleet.owned.raft=true;},/船队/],
    [a=>{a.navigation.berth='nowhere';},/航程/],
    [a=>{a.homeBay.lit=true;},/归帆湾/],
    [a=>{a.weatherSurvey.version=2;},/测候/],
    [a=>{a.logbook.voyages=[{id:'x'}];},/航程日志/],
    [a=>{a.journal.photos=[{id:'old-inline',image:'old JPEG'}];},/航海图册/]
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

test('provisions defaults, weight/slots, and damaged-record rejection',async()=>{
  const schema=await load();
  const {provisionsRecord}=await import('../src/storage/provisions-record.js');
  const fresh=schema.fresh();
  assert.deepEqual(fresh.provisions,{repairKit:0,firestarter:0,meals:[]});

  // Valid provisions round-trip and compute weight & slot caps by ship grade.
  const stocked=schema.fresh();
  stocked.provisions={repairKit:2,firestarter:1,meals:[{fish:'scad',kg:1.25,kind:'camp-roast'}]};
  assert.deepEqual(schema.readAccount(stocked).provisions,stocked.provisions);
  assert.equal(provisionsRecord.slotsUsed(stocked.provisions),3);
  assert.equal(provisionsRecord.weightKg(stocked.provisions),22.25);
  assert.deepEqual([1,2,3,4].map(grade=>provisionsRecord.slotCap({grade})),[4,6,8,12]);

  for (const [damage,message] of [
    [a=>{a.shipyard.sloop={leakSealed:'yes'};},/堵漏/],
    [a=>{a.provisions.repairKit=13;},/补给库存/],
    [a=>{a.provisions.repairKit=-1;},/补给库存/],
    [a=>{a.provisions.firestarter=1.5;},/补给库存/],
    [a=>{a.provisions.meals=Array.from({length:4},()=>({fish:'scad',kg:1,kind:'camp-roast'}));},/热食/],
    [a=>{a.provisions.meals=[{fish:'scad',kg:-1,kind:'camp-roast'}];},/热食/],
  ]) {
    const broken=schema.fresh();
    damage(broken);
    assert.throws(()=>schema.readAccount(broken),message);
  }
});
