'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const { solveShoreField, shoreWaveNumber } = require('../src/world/shore-wave-field.js');
const n=64,step=2,kDeep=2*Math.PI/156;

function solve(depthAt){
  const depth=Float32Array.from({length:n*n},(_,i)=>depthAt(i%n,Math.floor(i/n)));
  const field=new Float32Array(4*depth.length);
  const job=solveShoreField(depth,n,step,kDeep,field);
  while(!job.next().done){}
  return (x,z,channel)=>field[4*(z*n+x)+channel];
}

test('an incoming crest on a uniform 3 m shelf follows finite-depth dispersion',()=>{
  const at=solve(()=>3);
  const k=kDeep+(at(13,32,0)-at(12,32,0))/step;
  assert.ok(Math.abs(k-shoreWaveNumber(kDeep,3))<1e-5);
  assert.equal(shoreWaveNumber(kDeep,1000),kDeep);
});

test('a shoaling wave retains the lower cap after two parallel banks',()=>{
  const at=solve(x=>x>=11 && x<15?2:x>=25 && x<30?4:100);
  for(const x of [13,20,27,38]){
    assert.ok(Math.abs(at(x,32,2)-.84)<.0001);
  }
});

test('the first arrivals bend around a dry headland and lose direct energy in its lee',()=>{
  const at=solve((x,z)=>x>=24 && x<=29 && z>=25 && z<=38?-2:25);
  assert.ok(at(38,31,0)>at(38,25,0));
  assert.ok(at(38,32,0)>at(38,38,0));
  assert.ok(at(38,32,1)<.6*at(38,51,1));
  assert.equal(at(26,32,2),0);
});

test('a broken sea runs over a low ledge, tires on the way and leaves the lee alone',()=>{
  const at=solve(x=>x>=24 && x<=44?-1:12);
  assert.equal(at(20,32,3),1);
  assert.ok(at(26,32,3)>.5);
  for(let x=25;x<=44;x++)assert.ok(at(x,32,3)<at(x-1,32,3) || at(x,32,3)===0);
  assert.ok(at(47,32,3)<.05);
  // The bore crosses the rock behind the crest, never ahead of it.
  assert.ok(at(30,32,0)>at(26,32,0));
});
