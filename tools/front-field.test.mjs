import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { compileFunction } from 'node:vm';
import test from 'node:test';
import { transformSync } from 'esbuild';
import { mulberry32, smooth } from '../src/core/math.js';
import * as ocean from '../src/shaders/ocean.js';
import { fillRogue, rogueChance, vortexStrength, wallAt } from '../src/world/front-field.js';

test('one rare trial per rough minute, none in ordinary seas',()=>{
  const roll=mulberry32(93);
  for(const hs of [0,1.6,3,3.8])assert.equal(rogueChance(hs),0);
  assert.ok(rogueChance(4.5)<rogueChance(6));
  let groups=0;
  for(let i=0;i<100000;i++)if(roll()<rogueChance(7))groups++;
  assert.ok(groups>3300 && groups<3700);
  assert.equal(rogueChance(20),rogueChance(7));
});

test('a front changes the wind continuously, with a leading swell and a rough wake',()=>{
  const cell=t=>smooth(0,24,t)*(1-smooth(332,360,t));
  const before=wallAt(cell,-28), middle=wallAt(cell,90),after=wallAt(cell,385);
  assert.ok(before.swell>0 && before.pressure<1015 && before.pressure>middle.pressure);
  assert.ok(middle.turn-before.turn>1 && after.swell>0 && after.pressure>middle.pressure);
  let prev=wallAt(cell,-80);
  for(let t=-79.9;t<440;t+=.1){
    const now=wallAt(cell,t);
    assert.ok(Math.abs(now.turn-prev.turn)<.04 && Math.abs(now.gust-prev.gust)<.15);
    prev=now;
  }
  assert.deepEqual(prev,wallAt(()=>0,0));
});

test('a waterspout needs a charged cloud, warm water and light or moderate wind',()=>{
  assert.equal(vortexStrength(1,28,4),1);
  for(const args of [[.5,28,5],[1,20,5],[1,28,12],[1,28,0]])assert.equal(vortexStrength(...args),0);
});

const src=file=>readFileSync(new URL('../src/'+file,import.meta.url),'utf8');
test('the CPU hull and the ocean vertex shader sample the same six detached packets',()=>{
  // Run the production height sampler and capture the actual uniform upload.
  const uploads={},mod={};
  const host={...ocean,smooth,NW:17,ND:12,ShorePropagation:{bind(){}},Islands:{bindShoals(){}},Tide:{level:0},setU:(_,key,value)=>uploads[key]=value};
  compileFunction(transformSync(src('world/waves.js'),{format:'cjs'}).code,['module','require'])(mod,()=>host);
  const {Waves:w}=mod.exports;
  const wgsl=src('shaders/wgsl/sea-displacement.wgsl');
  assert.match(src('shaders/wgsl/ocean.vert.wgsl'),/include sea-displacement/);
  // Evaluate the scalar part of the shipped WGSL, as in shoaling.test.
  const profile=wgsl.split('fn passageProfile')[1].split('{')[1].split('}')[0]
    .replace(/return vec2<f32>\(([^,]+),.*/, 'return $1;');
  const loop=wgsl.split('let radius: f32 = front.z')[1].split('let slope_1:')[0]
    .replace('let dist: f32 = sqrt(dot(d, d) + 16f);','let dist = Math.hypot(x,z,4);')
    .replace('continue;', 'return 0;').replace(/let radial:[\s\S]*?dot\(radial, axis\);/,'let facing=(x*ax+z*az)/dist;');
  const sample=compileFunction(('function passageProfile(a){'+profile+'}\nlet age=0;let radius=front.z'+loop+
    'return profile_3*amplitude_1;').replace(/: (f32|vec2<f32>)/g,'').replace(/(\d)f\b/g,'$1').replace(/\bmax\(/g,'Math.max('),
    ['x','z','ax','az','front']);
  for(const age of [0,8,32,42,52,81]){
    fillRogue(w,{x:5,z:3,angle:.3,amplitude:9,id:9},age);
    w.bind({});
    const f=uploads.uPassageFront,axis=uploads.uPassageAxis;
    assert.equal(f.length,24);
    assert.equal(uploads.uPassageHull[2],0);
    for(let z=-110;z<=120;z+=5)for(const x of [-160,5,45]){
      let y=0;
      for(let i=0;i<6;i++){
        const j=i*4;
        y+=sample(x-f[j],z-f[j+1],axis[i*2],axis[i*2+1],{z:f[j+2],w:f[j+3]});
      }
      assert.ok(Math.abs(y-w.passageHeight(x,z))<1e-9);
    }
    if([32,42,52].includes(age))assert.ok(w.passageHeight(5,3)>5);
    else assert.equal(w.passageHeight(5,3),0);
  }
});
