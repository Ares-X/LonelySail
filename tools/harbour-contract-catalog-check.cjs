'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');

test('a new harbour commission supplies its own station, chart and voyage hooks',async()=>{
  const {createHarbourContracts}=await import('../src/harbour/contract-catalog.js');
  const seen=[], mark={x:18,z:42};
  const charter={
    section:'islandCharter',
    station:{tab:'island-charter',group:'quay',label:'岛间委托',short:'委托',icon:'post'},
    office(desk) { desk.push(this.station.label); },
    chartMarks() { return [mark]; },
    init() { seen.push('init'); },
    update(dt) { seen.push(dt); },
    checkpoint() { seen.push('checkpoint'); }
  };
  const existing={section:'oldCharter',station:{tab:'old-charter'},live:true};
  const registrations=[existing,charter];
  const catalogue=createHarbourContracts(()=>registrations);
  assert.equal(catalogue.entries.length,2);
  registrations.length=0;
  const desk=[];
  catalogue.forTab('island-charter').office(desk);
  assert.deepEqual(desk,['岛间委托']);
  assert.deepEqual(catalogue.chartMarks(),[mark]);
  assert.equal(catalogue.sailing,true);
  assert.equal(catalogue.towing,false);
  const quiet={section:'deskNote'};
  const mixed=createHarbourContracts(()=>[quiet,charter]);
  assert.deepEqual(mixed.entries,[charter]);
  catalogue.init();
  catalogue.update(.02);
  catalogue.checkpoint();
  assert.deepEqual(seen,['init',.02,'checkpoint']);
  assert.throws(()=>createHarbourContracts(()=>[charter,{...charter,section:'other'}]).entries,/重复/);
  assert.throws(()=>createHarbourContracts(()=>[charter,{...charter,station:{tab:'other'}}]).entries,/重复/);
});

test('mail follows the surveyed course; an accepted letter keeps the quoted voyage time',async()=>{
  const {Globe,HARBOURS,chartLeg}=await import('../src/world/geography.js');
  const {quoteMailMinutes,dueMailMinutes}=await import('../src/harbour/mail-postage.js');
  const [home,cape]=['home','cape'].map(id=>HARBOURS.find(p=>p.id===id));
  // Model an obstructed crossing, a surveyed detour, and the return passage.
  // A cross-sea after acceptance may delay the boat; the agreed time stays put.
  const passage=Globe.passage, bend={x:home.x-1400,z:home.z+2000};
  try {
    Globe.passage=()=>null;
    assert.equal(quoteMailMinutes('home'),null,'do not sell a letter across a blocked channel');
    Globe.passage=()=>[bend,cape];
    const promised=quoteMailMinutes('home'), letter={mailMinutes:promised};
    assert.equal(promised,Math.round((chartLeg(home.x,home.z,bend.x,bend.z).range+
      chartLeg(bend.x,bend.z,cape.x,cape.z).range)/40));
    Globe.passage=()=>[home];
    assert.equal(quoteMailMinutes('cape'),60);
    assert.ok(promised>60,'going around the obstruction counts');
    assert.equal(dueMailMinutes(JSON.parse(JSON.stringify(letter))),promised);
    assert.equal(dueMailMinutes({elapsed:3599}),60,'the terms of an old letter do not change');
  } finally { if (passage) Globe.passage=passage; else delete Globe.passage; }
});
