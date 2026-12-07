'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const test=require('node:test');
const vm=require('node:vm');
const {transformSync}=require('esbuild');

// Execute the production controller with only its browser/GL boundary stubbed.
// Timing comes from repeatable frame and occasional asynchronous GPU samples.
const source=fs.readFileSync(path.join(__dirname,'../src/render/targets.js'),'utf8');
const {code}=transformSync(source,{format:'cjs'});
function controller(eco=false,level=6) {
  const module={exports:{}};
  const imports={
    '../startup/cover-state.js':{graphicsRecoveryMode:false},
    './context.js':{canvas:{clientWidth:1920,clientHeight:1080},gl:{getExtension:()=>null}},
    '../startup/runtime-status.js':{}, './webgl.js':{}
  };
  vm.runInNewContext(code,{
    module,exports:module.exports,require:name=>{
      assert.ok(Object.hasOwn(imports,name),'Unexpected controller dependency '+name);
      return imports[name];
    },
    window:{devicePixelRatio:1},ResizeObserver:class {observe(){}},performance
  });
  const resolution=module.exports.RenderResolution;
  resolution.eco=eco;resolution.level=level;
  return resolution;
}
function run(resolution,{interval,gpu=()=>null,cpu=()=>.001,frames=1800}) {
  const levels=[resolution.level];
  for(let frame=0;frame<frames;frame++) {
    const level=resolution.level;
    resolution.observe(interval(level),cpu(level),frame%30===0?gpu(level):null);
    if(levels.at(-1)!==resolution.level) levels.push(resolution.level);
  }
  return levels;
}
const vsyncPlateau={
  interval:level=>level===4?1/60:1/30,
  gpu:level=>({6:.030,5:.020,4:.012})[level]
};

test('GPU-bound tiers cross a VSync plateau before judging a lower tier ineffective',()=>{
  const resolution=controller(),levels=run(resolution,vsyncPlateau);
  assert.deepEqual(levels.slice(0,3),[6,5,4]);
  assert.equal(resolution.level,4);
  assert.equal(resolution.unhelpfulCadence,0);
  assert.ok(!levels.slice(1).includes(6),'Do not return to the overloaded high tier');
});

test('late GPU evidence clears an earlier cadence-only rejection',()=>{
  const resolution=controller();
  assert.deepEqual(run(resolution,{interval:()=>1/30}),[6,5,6]);
  assert.ok(resolution.unhelpfulCadence>0);
  const levels=run(resolution,vsyncPlateau);
  assert.deepEqual(levels.slice(0,3),[6,5,4]);
  assert.equal(resolution.level,4);
});

test('native 30 Hz and unavailable timers preserve their existing quality choices',()=>{
  assert.deepEqual(run(controller(),{interval:()=>1/30,gpu:()=>.009}),[6]);
  assert.deepEqual(run(controller(),{interval:()=>1/30}),[6,5,6]);
});

test('simulation-bound cadence does not lower render quality',()=>{
  assert.deepEqual(run(controller(),{interval:()=>.040,cpu:()=>.030,gpu:()=>.025}),[6]);
});

test('eco mode crosses its own plateau only while GPU work exceeds its 30 FPS budget',()=>{
  const resolution=controller(true);
  const levels=run(resolution,{
    interval:level=>level===4?1/30:1/15,
    gpu:level=>({6:.070,5:.045,4:.025})[level]
  });
  assert.deepEqual(levels,[6,5,4]);
  assert.deepEqual(run(controller(true),{interval:()=>1/30,gpu:()=>.020}),[6]);
  assert.deepEqual(run(controller(true),{interval:()=>1/30}),[6]);
});

test('normal and eco quality can recover after GPU headroom returns',()=>{
  for(const eco of [false,true]) {
    const resolution=controller(eco,4);
    const levels=run(resolution,{interval:()=>eco?1/30:1/60,gpu:()=>.006});
    assert.deepEqual(levels,[4,5,6]);
  }
});
