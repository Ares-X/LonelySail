'use strict';
// The real account schema, imported without a page or a GPU.
const assert=require('node:assert/strict');
const {beforeEach,test}=require('node:test');

// Existing Chinese error assertions run in a fixed game language, like the browser smokes.
beforeEach(async()=>{
  const {setLanguage}=await import('../src/i18n/language.js');
  setLanguage('zh');
});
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
    [a=>{a.provisions.repairKit=13;},/库存(记录无效|超过)/],
    [a=>{a.provisions.repairKit=-1;},/库存(记录无效|超过)/],
    [a=>{a.provisions.firestarter=1.5;},/库存(记录无效|超过)/],
    [a=>{a.provisions.meals=Array.from({length:4},()=>({fish:'scad',kg:1,kind:'camp-roast'}));},/热食/],
    [a=>{a.provisions.meals=[{fish:'scad',kg:-1,kind:'camp-roast'}];},/热食/],
  ]) {
    const broken=schema.fresh();
    damage(broken);
    assert.throws(()=>schema.readAccount(broken),message);
  }
});

test('nights ashore: finds, combed mornings and rest round-trip, damage is refused',async()=>{
  const schema=await load();
  const camped=schema.fresh();
  assert.equal(schema.readAccount(camped).camp,undefined);
  camped.camp={hearths:{'palm-cay':{u:1.5,v:-2}},combed:{'palm-cay':12},kept:['whelk','float'],fed:900,slept:1260.5};
  assert.deepEqual(schema.readAccount(camped).camp,camped.camp);
  for (const damage of [{kept:['whelk','whelk']},{kept:'whelk'},{combed:{'palm-cay':1.5}},{fed:null},{slept:'long'},{hearths:{'palm-cay':{u:1}}}]) {
    const broken=schema.fresh();
    broken.camp={...camped.camp,...damage};
    assert.throws(()=>schema.readAccount(broken),JSON.stringify(damage));
  }
});

test('switching save language affects validation wording, not record acceptance or the stored IDs',async()=>{
  const schema=await load();
  const {setLanguage,t}=await import('../src/i18n/language.js');
  const {PROVISIONS_ITEMS}=await import('../src/storage/provisions-record.js');
  const valid=schema.fresh();
  valid.coins=478;
  valid.provisions.repairKit=1;
  const damaged=structuredClone(valid);
  damaged.provisions.repairKit=-1;
  const old=structuredClone(valid);
  old.navigation.chartLayout=2;
  const before=structuredClone(damaged), oldBefore=structuredClone(old);
  const details='quota {native detail}';
  const localeCases=[
    ['zh','堵漏修补包的库存记录无效。','这个版本读不了旧存档。','账本打不开 · '+details],
    ['en','The leak repair kit stock record is invalid.','This version cannot read older saves.','Could not open the harbor ledger: '+details]
  ];
  for(const [locale,damageMessage,oldMessage,diagnostic] of localeCases){
    setLanguage(locale);
    assert.deepEqual(schema.readAccount(structuredClone(valid)),valid);
    assert.throws(()=>schema.readAccount(damaged),{message:damageMessage});
    assert.throws(()=>schema.readAccount(old),{message:oldMessage});
    assert.equal(t('storage','ledgerOpenFailed',{detail:details}),diagnostic);
    assert.deepEqual(damaged,before);
    assert.deepEqual(old,oldBefore);
    assert.equal(PROVISIONS_ITEMS.repairKit.name,'堵漏修补包','current harbour ledger description remains canonical');
    for(const term of ['1.5 m/s','8','22','75%']) assert.ok(PROVISIONS_ITEMS.repairKit.note.includes(term));
  }
});

test('Japanese old-save recovery still applies before a locale is explicitly selected',async()=>{
  const {setLanguage}=await import('../src/i18n/language.js');
  const {saveMessage,SaveVersionError}=await import('../src/storage/save-messages.js');
  let preference=null;
  const original=Object.fromEntries(['navigator','localStorage'].map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)]));
  try {
    Object.defineProperty(globalThis,'navigator',{configurable:true,value:{language:'ja-JP'}});
    Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
      getItem:key=>key==='lone-sail.language'?preference:null
    }});
    setLanguage('en');
    assert.equal(new SaveVersionError().message,saveMessage('version','ja-JP'));
    assert.equal(saveMessage('versionRecovery'),saveMessage('versionRecovery','ja-JP'));
    preference='en';
    assert.equal(new SaveVersionError().message,'This version cannot read older saves.');
    preference='zh';
    setLanguage('zh');
    assert.equal(new SaveVersionError().message,'这个版本读不了旧存档。');
  } finally {
    for(const [key,descriptor] of Object.entries(original)) {
      if (descriptor) Object.defineProperty(globalThis,key,descriptor);
      else delete globalThis[key];
    }
  }
});
