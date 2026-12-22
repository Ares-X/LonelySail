'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const { solveShoreField, shoreWaveNumber } = require('../src/world/shore-wave-field.js');
const { registerHooks } = require('node:module');
const { traceShoreRays } = require('../src/world/shore-rays.js');
// The breakers read the sea and throw spray; only their own arithmetic is wanted here, without the renderer behind those.
const surfaces = {
  'world/waves.js': 'export const Waves={Hs:1.7,L:[156,0],dir:[[1,0]]};',
  'world/shore-propagation.js': 'export const ShorePropagation={};',
  'world/rock-surf.js': 'export const shoreDrops=()=>0;',
  'vessels/sailing.js': 'export const Spray={};',
};
registerHooks({load(url,context,next){
  const name=Object.keys(surfaces).find(name=>url.endsWith('/src/'+name));
  return name?{format:'module',source:surfaces[name],shortCircuit:true}:next(url,context);
}});
const { SECTION, ShoreBreakers } = require('../src/world/shore-breakers.js');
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

// The middle section of a crest of a 1.7 m sea just after it goes over, on a bed that rises evenly out of 12 m.
function breaker(slope){
  const depthAt=x=>Math.min(12,(40-x)*slope), depth=new Float32Array(n*n), field=new Float32Array(4*n*n);
  for(let i=0;i<n*n;i++)depth[i]=depthAt((i%n-31.5)*step);
  const finish=job=>{let r;while(!(r=job.next()).done){}return r.value;};
  finish(solveShoreField(depth,n,step,kDeep,field));
  const rays=finish(traceShoreRays(depthAt,field,n,step,kDeep)), site={localX:0,localZ:0,rays};
  const crest=ShoreBreakers.crest(0,rays.count), ray=rays.count>>1, at=step=>{
    ShoreBreakers.sections(site,step,10,crest);
    return Array.from(crest.at.subarray(ray*SECTION,(ray+1)*SECTION));
  };
  at(1);
  const over=crest.over[ray];
  return {depthAt,before:at(over-5),here:at(over+1),later:at(Math.min(rays.used-1,over+12))};
}

test('a crest goes over where it stands .78 of the depth, steepens before and wears down after',()=>{
  const {depthAt,before,here,later}=breaker(.1), depth=depthAt(here[0]);
  assert.ok(Math.abs(here[15]/depth-.78)<.12,`${here[15]} m in ${depth} m`);
  assert.ok(before[5]<here[5] && before[8]<0 && here[8]>0);
  assert.ok(later[4]<here[4]);
});

test('a ledge makes a plunging breaker, a flat sand beach only a spilling one',()=>{
  assert.ok(breaker(.15).here[6]>.95);
  assert.equal(breaker(.03).here[6],0);
});
