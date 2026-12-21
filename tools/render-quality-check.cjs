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
function targets({remembered=null,timeNextFrame,FrameTimingUnavailable} = {}) {
  const module={exports:{}};
  const imports={
    '../core/scene-identifiers.js':require('../src/core/scene-identifiers.js'),
    '../startup/cover-state.js':{graphicsRecoveryMode:false},
    './context.js':{canvas:{clientWidth:1920,clientHeight:1080},gl:{},adapterInfo:{vendor:'test'}},
    '../storage/keys.js':{readLocal:()=>remembered,writeLocal:()=>true},
    '../startup/runtime-status.js':{}, './static-targets.js':{},
    './gpu.js':{canTimeFrames:!!timeNextFrame,timeNextFrame}, './gpu-webgpu.js':{FrameTimingUnavailable}
  };
  vm.runInNewContext(code,{
    module,exports:module.exports,require:name=>{
      assert.ok(Object.hasOwn(imports,name),'Unexpected controller dependency '+name);
      return imports[name];
    },
    window:{devicePixelRatio:1},navigator:{vendor:'Google Inc.'},ResizeObserver:class {observe(){}},performance
  });
  return module.exports;
}
function controller(eco=false,level=6,remembered=null) {
  const resolution=targets({remembered}).RenderResolution;
  resolution.eco=eco;
  if(level!==null)resolution.level=level;
  return resolution;
}
function run(resolution,{interval,gpu=()=>null,cpu=()=>.001,frames=1800}) {
  const levels=[resolution.level];
  for(let frame=0;frame<frames;frame++) {
    const level=resolution.level;
    resolution.observe(interval(level,frame),cpu(level,frame),frame%30===0?gpu(level,frame):null);
    if(levels.at(-1)!==resolution.level) levels.push(resolution.level);
  }
  return levels;
}
const vsyncPlateau={
  interval:level=>level===4?1/60:1/30,
  gpu:level=>({6:.030,5:.020,4:.012})[level]
};

test('discarding an unavailable GPU sample permits the next normal reading',async()=>{
  const {FrameTimingUnavailable}=await import('../src/render/gpu-webgpu.js');
  let reject,resolve,count=0;
  const {seaFrameTimer}=targets({
    FrameTimingUnavailable,
    timeNextFrame:()=>{count++;return new Promise((yes,no)=>{resolve=yes;reject=no;});}
  });
  assert.equal(seaFrameTimer.begin(0),true);
  assert.equal(seaFrameTimer.begin(10),false,'still one read-back in flight');
  reject(new FrameTimingUnavailable('A timed frame has more than 128 passes'));
  await Promise.resolve();
  assert.equal(seaFrameTimer.read(500),null,'no zero or truncated time is passed to the quality controller');
  assert.equal(seaFrameTimer.begin(499),false,'preserve the sample cadence');
  assert.equal(seaFrameTimer.begin(500),true);
  assert.equal(count,2);
  resolve({seconds:.017,passes:[]});
  await Promise.resolve();
  assert.equal(seaFrameTimer.read(1000),.017);
});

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

const fixedCadenceGpu=level=>({6:.030,5:.020,4:.012})[level];

test('fixed 30 Hz rolls back the whole ineffective trial without repeat allocations',()=>{
  for (const gpu of [fixedCadenceGpu, level=>({6:.020,5:.012,4:.008})[level]]) {
    const resolution=controller();
    const levels=run(resolution,{interval:()=>1/30,gpu,frames:3600});
    assert.deepEqual(levels, gpu===fixedCadenceGpu ? [6,5,4,6] : [6,5,6]);
    assert.equal(resolution.level,6);
  }
});

test('nominal 60 and 120 Hz stay at full quality',()=>{
  for (const hz of [60,120]) {
    const resolution=controller();
    assert.deepEqual(run(resolution,{interval:()=>1/hz,gpu:()=>.006,frames:hz*120}),[6]);
  }
});

test('only material new GPU evidence retries an ineffective fixed-cadence trial',()=>{
  const resolution=controller();
  assert.deepEqual(run(resolution,{interval:()=>1/30,gpu:fixedCadenceGpu}),[6,5,4,6]);
  assert.deepEqual(run(resolution,{interval:()=>1/30,gpu:level=>fixedCadenceGpu(level)*1.08}),[6]);
  assert.deepEqual(run(resolution,{interval:()=>1/30,gpu:level=>fixedCadenceGpu(level)*1.28}),[6,5,4,6]);
});

test('resize interrupts an ineffective multi-tier trial without leaving stranded quality',()=>{
  const resolution=controller();
  assert.deepEqual(run(resolution,{interval:()=>1/30,gpu:fixedCadenceGpu,frames:125}),[6,5,4]);
  resolution.observe(0);
  assert.equal(resolution.level,6);
  assert.deepEqual(run(resolution,{interval:()=>1/30,gpu:fixedCadenceGpu}),[6,5,4,6]);
});

test('small timing jitter does not restart an ineffective fixed-cadence trial',()=>{
  assert.deepEqual(run(controller(),{
    interval:(_,frame)=>frame%3===0?.030:.035,
    gpu:(level,frame)=>fixedCadenceGpu(level)*(frame%60===0?.92:1.08),
    frames:3600
  }),[6,5,4,6]);
});

test('reset after an explicit user choice preserves full quality',()=>{
  const resolution=controller(false,5);
  assert.deepEqual(run(resolution,{interval:()=>1/30,gpu:fixedCadenceGpu,frames:65}),[5,4]);
  resolution.level=6;
  resolution.observe(0);
  assert.equal(resolution.level,6);
});

test('a session starts at the level this GPU last settled on, and ignores a damaged value',()=>{
  assert.equal(controller(false,null,'5').level,5);
  assert.equal(controller(false,null,'4').level,4);
  for(const damaged of [null,'3','7','5.5','x'])assert.equal(controller(false,null,damaged).level,6);
});

test('a rejected tier uses its observed GPU cost, including the MSAA transition',()=>{
  const r=controller(false,4);
  const gpu=level=>level===4 ? .009 : .024;
  const interval=level=>level===4?1/60:1/30;
  assert.deepEqual(run(r,{interval,gpu,frames:60*150}),[4,5,4]);
  // A substantially cheaper scene still gets the original quality back.
  assert.deepEqual(run(r,{interval:()=>1/60,gpu:()=>.005,frames:60*90}),[4,5,6]);
});
