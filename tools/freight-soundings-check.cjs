'use strict';

const assert = require('node:assert/strict');
const {withContractGame} = require('./contract-game.cjs');

async function check(page) {
  const result=await page.evaluate(async()=>{
    const {Chart,Boat,Weather,Globe,Ledger,UI,FLEET,Freight,HARBOURS,rlyehSurveyMark,glassLagoon,fishingBedAt}=sailQA;
    const cape=HARBOURS.find(port=>port.id==='cape'), ship=FLEET.find(hull=>hull.id==='black-pearl');
    const unmeasured={x:rlyehSurveyMark.x+1500,z:rlyehSurveyMark.z+1500,depth:999};
    const nearby={x:rlyehSurveyMark.x-20,z:rlyehSurveyMark.z};
    const oldReading={...nearby,depth:Math.round(fishingBedAt(nearby,0).depth)};
    const cargo={id:'chart',owner:Freight.owner,kind:'survey',destination:'cape',condition:1,station:unmeasured,elapsed:0};
    Chart.select(cape);
    Chart.select(rlyehSurveyMark);
    const kept=Chart.target===cape;
    await Ledger.change(d=>{
      d.fleet.owned[ship.id]=true; d.fleet.active=ship.id; d.freight.cargo=cargo;
    });
    UI.board(ship);
    Freight.markDestination();
    const compass={kept,marked:Chart.target===rlyehSurveyMark,share:!document.getElementById('chart-share').hidden,
      teleport:!document.getElementById('chart-teleport').hidden};
    const place=point=>{
      Boat.x+=Globe.dx(point.x-Weather.absX()); Boat.z+=point.z-Weather.absZ();
    };
    const rejection=async action=>{
      try { await action(); return null; } catch(error) { return error.message; }
    };
    const station=reading=>Freight.hasStation({...cargo,station:reading});
    const other={x:glassLagoon.x,z:glassLagoon.z,depth:Math.round(fishingBedAt(glassLagoon,0).depth)};
    const readings={beyondLead:fishingBedAt(unmeasured,0).depth>62,usedMark:Freight.nextMark(cargo)===rlyehSurveyMark,
      old:station(oldReading),offByOne:station({...oldReading,depth:oldReading.depth+1}),
      nonFinite:station({...oldReading,x:Infinity}),other:station(other)};
    place(cape);
    const initialCoins=Ledger.state.coins;
    const premature=await rejection(()=>Freight.deliver(cargo.id));
    const beforeRetry={coins:Ledger.state.coins,depth:Ledger.state.freight.cargo.station.depth};
    place(rlyehSurveyMark); Object.assign(Boat,{u:2,v:0,ground:0});
    Chart.updateRoute();
    const arrival=document.getElementById('route').textContent;
    const moving=await rejection(()=>Freight.recordWaypoint(cargo));
    Boat.u=0; Boat.ground=1;
    const grounded=await rejection(()=>Freight.recordWaypoint(cargo));
    Boat.ground=0;
    await Freight.recordWaypoint(cargo);
    const depth=Ledger.state.freight.cargo.station.depth;
    const expected=Math.round(fishingBedAt({x:Weather.absX(),z:Weather.absZ()},0).depth);
    const returning=Chart.target===cape && Freight.nextMark(Ledger.state.freight.cargo)===cape;
    place(cape); await Freight.deliver(cargo.id);
    const repeated=await rejection(()=>Freight.deliver(cargo.id));
    return {compass,arrival,readings,premature,beforeRetry,moving,grounded,depth,expected,returning,repeated,
      receipt:Ledger.state.freight.voyages.survey,completed:Ledger.state.freight.completed,
      initialCoins,coins:Ledger.state.coins};
  });
  assert.deepEqual(result.compass,{kept:true,marked:true,share:false,teleport:false});
  assert.match(result.arrival,/港务.*水深/);
  assert.deepEqual(result.readings,{beyondLead:true,usedMark:true,old:true,offByOne:false,nonFinite:false,other:false});
  assert.equal(result.initialCoins,120);
  assert.match(result.premature,/完成海上这一站/);
  assert.deepEqual(result.beforeRetry,{coins:120,depth:999});
  assert.match(result.moving,/减速/);
  assert.match(result.grounded,/贴着礁岸/);
  assert.equal(result.depth,result.expected);
  assert.ok(result.returning);
  assert.equal(result.receipt.depth,result.depth);
  assert.match(result.repeated,/再交/);
  assert.equal(result.coins,800);
  assert.equal(result.completed,1);
}
withContractGame(check)
  .then(()=>console.log('原海床与航簿验证通过，合法旧测绘可交，无底及错数可重测，返港只结算一次。'))
  .catch(error=>{console.error(error);process.exitCode=1;});
