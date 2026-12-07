'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');

function runGaitChecks(advance,check) {
  const make=()=>({stride:0,gaitAmount:0,bob:0});
  const moving=make();
  advance(moving,.3,.2);
  check(moving.stride>0 && moving.bob>0,"accepted movement advances the gait");
  const initial=moving.bob, phase=moving.stride;
  advance(moving,0,1/60);
  check(moving.stride===phase && moving.bob<initial && moving.bob>0,"blocked input freezes phase and settles smoothly");
  for(let i=0;i<60;i++)advance(moving,0,1/60);
  check(moving.stride===phase && Math.abs(moving.bob)<1e-6,"standing still removes bob");
  const fast=make(), slow=make();
  for(let i=0;i<120;i++)advance(fast,1.75/120,1/120);
  for(let i=0;i<30;i++)advance(slow,1.75/30,1/30);
  check(Math.abs(fast.stride-slow.stride)<1e-12 && Math.abs(fast.bob-slow.bob)<1e-12,"equal movement at 30/120Hz gives matching gait");
  const before={...fast};
  advance(fast,0,0);
  check(fast.bob===before.bob && fast.stride===before.stride && fast.gaitAmount===before.gaitAmount,"paused gait does not advance");
  advance(fast,.2,.1,true);
  check(fast.bob===0 && fast.stride>before.stride,"reduced motion disables bob without disabling movement phase");
  const partial=make();
  advance(partial,.05,.1);
  check(Math.abs(partial.stride-.21)<1e-12,"partial collision uses accepted distance rather than intended speed");
  return {blockedAfterOneSecond:moving.bob,frameRateDifference:Math.abs(fast.bob-slow.bob),referenceStride:slow.stride};
}

test('shore gait follows accepted movement, settles at obstacles and respects reduced motion',async()=>{
  const {advanceShoreGait}=await import('../src/camping/controls.js');
  runGaitChecks(advanceShoreGait,(condition,message)=>assert.ok(condition,message));
});
