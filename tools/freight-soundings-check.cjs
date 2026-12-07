'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const boat={u:0,v:0,ground:0,ship:{id:'black-pearl',grade:4}};
const context=vm.createContext({
  assert,structuredClone,crypto,URLSearchParams,location:{search:''},bootQuery:new URLSearchParams(),
  graphicsRecoveryMode:false,bootRoot:{toggleAttribute(){}},Waves:{originX:0,originZ:0},Boat:boat,
  Shipyard:{requireVoyage(){}},VoyageSurvival:{recordBerth(){}},
  courseTo:point=>({range:Math.hypot(boat.x-point.x,boat.z-point.z)})
});
for (const section of ['core/math','world/weather','world/coastlines','camping/site','world/landmarks','wildlife/sea-turtle',
  'voyage/routes','fishing/grounds-and-gear','harbour/treasury','harbour/freight']) {
  const file=path.resolve(__dirname,'../src',section+'.js');
  vm.runInContext(fs.readFileSync(file,'utf8'),context,{filename:file});
}

async function check() {
  const cape=HARBOURS.find(port=>port.id==='cape');
  globalThis.PortOffice={atPort:()=>Math.hypot(Boat.x-cape.x,Boat.z-cape.z)<cape.radius?cape:null,mark(){}};
  const unmeasured={x:-277335.00289,z:52280.93347,depth:999};
  const oldReading={x:-277373,z:52198,depth:53};
  const cargo={id:'chart',owner:Freight.owner,kind:'survey',destination:'cape',condition:1,station:unmeasured};
  globalThis.Ledger={state:{coins:120,finance:Treasury.fresh(),freight:{cargo,completed:0,voyages:{}}},
    async change(edit) {
      const draft=structuredClone(this.state);
      const result=edit(draft);
      this.state=draft;
      return result;
    }};
  assert.equal(fishingBedAt(unmeasured,0).kind,'deep');
  assert.equal(Freight.nextMark(cargo),rlyehSurveyMark);
  assert.equal(Freight.hasStation({...cargo,station:oldReading}),true,'genuine sounding from the former mark');
  assert.equal(Freight.hasStation({...cargo,station:{...oldReading,depth:oldReading.depth+1}}),false);
  assert.equal(Freight.hasStation({...cargo,station:{x:Infinity,z:0,depth:18}}),false);
  const coast=glassLagoon,other={x:coast.x,z:coast.z,depth:Math.round(fishingBedAt(coast,0).depth)};
  assert.equal(Freight.hasStation({...cargo,station:other}),false,'a depth from another coast');

  Object.assign(Boat,{x:cape.x,z:cape.z});
  await assert.rejects(Freight.deliver(cargo.id),/完成海上这一站/);
  assert.equal(Ledger.state.coins,120);
  assert.equal(Ledger.state.freight.cargo.station.depth,999);
  Object.assign(Boat,{x:rlyehSurveyMark.x,z:rlyehSurveyMark.z,u:2});
  await assert.rejects(Freight.recordWaypoint(cargo),/减速/);
  Boat.u=0;
  Boat.ground=1;
  await assert.rejects(Freight.recordWaypoint(cargo),/贴着礁岸/);
  Boat.ground=0;
  await Freight.recordWaypoint(cargo);
  const expected=Math.round(fishingBedAt(Boat,0).depth);
  assert.equal(Ledger.state.freight.cargo.station.depth,expected);
  assert.equal(Freight.nextMark(Ledger.state.freight.cargo),cape);
  Object.assign(Boat,{x:cape.x,z:cape.z});
  await Freight.deliver(cargo.id);
  assert.equal(Ledger.state.freight.voyages.survey.depth,expected);
  await assert.rejects(Freight.deliver(cargo.id),/再交/);
  assert.equal(Ledger.state.coins,430);
  assert.equal(Ledger.state.freight.completed,1);
}

vm.runInContext('('+check.toString()+')()',context)
  .then(()=>console.log('原海床验证通过，合法旧测绘可交，无底及错数可重测，返港只结算一次。'))
  .catch(error=>{console.error(error);process.exitCode=1;});
