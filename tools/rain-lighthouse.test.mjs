import test from 'node:test';
import assert from 'node:assert/strict';
import { isRainLighthousePractice, chooseRainStart, rainApproachHeading, rainCue, rainWords } from '../src/voyage/rain-lighthouse.js';

const cape={x:-275862,z:54090,radius:40};
const base={range:480,inPort:false,speed:2,area:.58,roll:0,heading:0,windSeaAngle:0,danger:false,arrived:false};
const cue=(v={})=>rainCue({...base,...v});

test('only explicit isolated practice enables this scene',()=>{
  const q=(practice,scene)=>new Map([['practice',practice],['scene',scene]]);
  for (const values of [[null,'rain-lighthouse'],['1','rain-lighthouse'],['prologue','04'],[null,'04'],[null,null]])
    assert.equal(isRainLighthousePractice(q(...values)),false);
  assert.equal(isRainLighthousePractice(q('prologue','rain-lighthouse')),true);
});
test('select a real accepted corridor ending within berth radius',()=>{
  let calls=0;
  const start=chooseRainStart(cape,()=>++calls===3);
  assert.equal(calls,3);
  assert.equal(start.distance,480);
  assert.ok(Math.abs(Math.hypot(start.x-cape.x,start.z-cape.z)-480)<1e-8);
  assert.ok(Math.hypot(start.endX-cape.x,start.endZ-cape.z)<cape.radius);
  assert.ok(Math.abs(rainApproachHeading(start.x,start.z,cape)+Math.PI/2)<1e-8);
});
test('reject unsafe candidates; bounded search returns no corridor',()=>{
  let calls=0;
  assert.equal(chooseRainStart(cape,()=>{calls++;return false}),null);
  assert.equal(calls,16);
  calls=0;
  assert.equal(chooseRainStart(cape,()=>++calls===9).distance,360);
});
test('beam hint needs both roll and wind-sea orientation',()=>{
  assert.equal(cue({roll:.4,heading:Math.PI/2}),'beam');
  assert.equal(cue({roll:.4,heading:0}),'light');
  assert.equal(cue({roll:.04,heading:Math.PI/2}),'light');
});
test('reef and raise respond to physical state, not key counts',()=>{
  assert.equal(cue({roll:.23,area:.8}),'reef');
  assert.equal(cue({speed:.25,area:.2}),'raise');
  assert.equal(cue({speed:.25,area:.8}),'light');
});
test('slow approach has priority over general sail hints',()=>{
  assert.equal(cue({range:80,speed:1.4,area:.1}),'slow');
  assert.equal(cue({range:80,speed:.2,area:.1}),'berth');
  assert.equal(cue({range:50,speed:.2,area:.8}),'slow');
});
test('arrival requires actual cape port, reduced sail and low speed',()=>{
  assert.equal(cue({range:20,inPort:false,speed:.2,area:.1}),'berth');
  assert.equal(cue({range:20,inPort:true,speed:1.2,area:.1}),'slow');
  assert.equal(cue({range:20,inPort:true,speed:.8,area:.31}),'slow');
  assert.equal(cue({range:20,inPort:true,speed:.8,area:.3}),'arrived');
  assert.equal(cue({arrived:true}),'arrived');
});
test('existing danger warning precedes completion; every cue has text',()=>{
  assert.equal(cue({danger:true,range:20,inPort:true,speed:.2,area:0}),'danger');
  for (const id of ['danger','slow','berth','beam','reef','raise','light','arrived']) assert.ok(rainWords[id]);
});
