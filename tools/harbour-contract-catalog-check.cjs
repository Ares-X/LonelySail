'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');

test('a new harbour commission supplies its own station, save section, chart and voyage hooks',async()=>{
  const {createHarbourContracts}=await import('../src/harbour/contract-catalog.js');
  const seen=[], mark={x:18,z:42};
  const charter={
    section:'islandCharter',
    station:{tab:'island-charter',group:'quay',label:'岛间委托',short:'委托',icon:'post'},
    fresh() { return {active:null,receipts:[]}; },
    validate(book) { if (!Array.isArray(book.receipts)) throw Error('回执格式无效'); },
    office(desk) { desk.push(this.station.label); },
    chartMarks() { return [mark]; },
    init() { seen.push('init'); },
    update(dt) { seen.push(dt); },
    checkpoint() { seen.push('checkpoint'); }
  };
  const existing={section:'oldCharter',station:{tab:'old-charter'},fresh:()=>({active:null}),live:true};
  const registrations=[existing,charter];
  const catalogue=createHarbourContracts(()=>registrations);
  assert.equal(catalogue.entries.length,2);
  registrations.length=0;
  const oldReceipt={id:'crossing-12',coins:4};
  const account=catalogue.addSections({coins:184});
  const restored={...account,islandCharter:{active:{id:'crossing-13',owner:'old-tab'},receipts:[oldReceipt]}};
  const clean=catalogue.addSections({});
  assert.deepEqual(clean,{oldCharter:{active:null},islandCharter:{active:null,receipts:[]}});
  assert.notEqual(clean.islandCharter,account.islandCharter);
  catalogue.validate(restored);
  assert.throws(()=>catalogue.validate({...restored,islandCharter:{receipts:null}}),/回执格式无效/);
  catalogue.releaseOwners(restored,'imported-archive');
  assert.deepEqual(restored.islandCharter,{active:{id:'crossing-13',owner:'imported-archive'},receipts:[oldReceipt]});
  assert.equal(restored.coins,184);
  const desk=[];
  catalogue.forTab('island-charter').office(desk);
  assert.deepEqual(desk,['岛间委托']);
  assert.deepEqual(catalogue.chartMarks(),[mark]);
  assert.equal(catalogue.sailing,true);
  assert.equal(catalogue.towing,false);
  const quiet={section:'deskNote',fresh:()=>({active:null})};
  const mixed=createHarbourContracts(()=>[quiet,charter]);
  assert.deepEqual(mixed.entries,[charter]);
  assert.deepEqual(mixed.addSections({}).deskNote,{active:null});
  catalogue.init();
  catalogue.update(.02);
  catalogue.checkpoint();
  assert.deepEqual(seen,['init',.02,'checkpoint']);
  assert.throws(()=>createHarbourContracts(()=>[charter,{...charter,section:'other'}]).entries,/重复/);
  assert.throws(()=>createHarbourContracts(()=>[charter,{...charter,station:{tab:'other'}}]).entries,/重复/);
  assert.throws(()=>catalogue.addSections({islandCharter:{active:'old-record'}}),/重复/);
});
