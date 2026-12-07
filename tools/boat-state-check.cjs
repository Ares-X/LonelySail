'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');

test('boat position and cast-off heading are available without a renderer or browser',async()=>{
  const {Boat}=await import('../src/vessels/boat-state.js');
  assert.deepEqual(Boat.fwd(),[0,1]);
  assert.equal(Boat.sailLoads,undefined);
  Boat.u=-1; Boat.v=2; Boat.rudder=.1; Boat.yawRate=.2;
  assert.equal(Boat.backing,true);
  Boat.castOff(90);
  assert.deepEqual([Boat.u,Boat.v,Boat.rudder,Boat.yawRate],[1,0,0,0]);
  assert.equal(Boat.backing,false);
  const [x,z]=Boat.fwd();
  assert.ok(Math.abs(x+1)<1e-12 && Math.abs(z)<1e-12);
});
