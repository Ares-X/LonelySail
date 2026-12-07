'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');

const sources=['core/math.js','shaders/shore-propagation.js','world/shore-propagation.js']
  .map(p=>fs.readFileSync(path.join(__dirname,'../src',p),'utf8'));
const {solveShoreField,shoreWaveNumber}=vm.runInNewContext(sources.join('\n')+'\n({solveShoreField,shoreWaveNumber})',{bootQuery:new URLSearchParams()});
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
