'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');

const {createDeckWater}=require('../src/vessels/deck-water.js');

test("deck water balance",()=>{
  const mass=wash=>wash.water.reduce((total,value)=>total+value,0);
  const check=(wash,across,along,dt)=>{
    const before=mass(wash)+wash.influx.reduce((total,value)=>total+value,0);
    const shed=wash.advance(across,along,dt,9);
    assert.ok(Math.abs(before-mass(wash)-shed)<1e-10,'deck balance must conserve water');
    wash.influx.fill(0);
    return shed;
  };
  const level=createDeckWater();
  check(level,0,0,.02);
  assert.equal(mass(level),0);
  assert.equal(level.visible,false);
  const port=createDeckWater(), starboard=createDeckWater();
  port.influx[4]=1.4; starboard.influx[5]=1.4;
  assert.ok(check(port,.32,.24,.02)>.4,'excess water spills over a full cell');
  check(starboard,-.32,.24,.02);
  assert.ok(port.water[4]>port.water[5] && port.water[5]>0 && port.water[2]>0);
  assert.ok(port.water[2]>port.water[0],'bow water must reach the waist before the stern');
  for(let i=0;i<6;i++) assert.ok(Math.abs(port.water[i]-starboard.water[i^1])<1e-10);
  const whole=createDeckWater(), split=createDeckWater();
  whole.water[3]=split.water[3]=.5;
  check(whole,.25,.18,.04);
  for(let i=0;i<2;i++) check(split,.25,.18,.02);
  for(let i=0;i<6;i++) assert.ok(Math.abs(whole.water[i]-split.water[i])<.001);
  for(let i=0;i<700;i++) check(port,0,0,.02);
  assert.ok(mass(port)<.001 && port.wood.some(damp=>damp>.08),'water drains before soaked boards dry');
});
