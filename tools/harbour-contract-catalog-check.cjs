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
  assert.throws(()=>createHarbourContracts(()=>[charter,{...charter,section:'other'}]).entries,{message:'Duplicate harbor station or account section: island-charter/other'});
  assert.throws(()=>createHarbourContracts(()=>[charter,{...charter,station:{tab:'other'}}]).entries,{message:'Duplicate harbor station or account section: other/islandCharter'});
});
