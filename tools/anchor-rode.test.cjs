'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {holdAnchorRode}=require('../src/vessels/anchor-rode.js');
const ship={length:7,beam:2.24,hullOffset:0};
const bow=.38*ship.length,reach=2.5;
const make=(u=0,v=0,yawRate=0)=>({ship,u,v,yawRate});

test('slack rode does not push, turn or damp a freely moving hull',()=>{
  for(const cx of [-2,0,2]){
    const hull=make(.2,-.3,.1), initial={...hull};
    holdAnchorRode(hull,bow,reach,cx,-bow,0,1,.02);
    assert.deepEqual(hull,initial);
  }
});
test('a taut rode pulls through the bow; motion back toward the seabed anchor can unload it',()=>{
  const port=make(),star=make(),ahead=make(),unloading=make(-2);
  holdAnchorRode(port,bow,reach,-3,-bow,0,1,.02);
  holdAnchorRode(star,bow,reach,3,-bow,0,1,.02);
  holdAnchorRode(ahead,bow,reach,0,reach+.1-bow,0,1,.02);
  holdAnchorRode(unloading,bow,reach,0,reach+.1-bow,0,1,.02);
  assert.ok(port.v>0 && port.yawRate>0);
  assert.equal(port.v,-star.v); assert.equal(port.yawRate,-star.yawRate);
  assert.equal(ahead.yawRate,0); assert.ok(ahead.u<0);
  assert.equal(unloading.u,-2);
});
test('a steady current loads the rope, settles the bow and remains consistent across sailing substeps',()=>{
  const final=[];
  for(const dt of [.02,.01,1/60]){
    const hull=make(.35),accel=.24;
    let z=-bow,peak=0;
    for(let n=0;n<Math.round(30/dt);n++){
      hull.u+=accel*dt;
      holdAnchorRode(hull,bow,reach,0,z,0,1,dt);
      z+=hull.u*dt;peak=Math.max(peak,z+bow);
    }
    final.push(z+bow);
    assert.ok(peak<reach+.21);
    assert.ok(z+bow>reach && z+bow<reach+.02);
    assert.ok(Math.abs(hull.u)<1e-6);
  }
  assert.ok(Math.max(...final)-Math.min(...final)<1e-6);
});
