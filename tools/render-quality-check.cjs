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
    resolution.observe(interval(level,frame),cpu(level,frame),frame%30===0?gpu(level,frame):null);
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


const spectatorCode=transformSync(fs.readFileSync(path.join(__dirname,'../src/startup/spectator.js'),'utf8'),{format:'cjs'}).code;
async function observerClock(hz) {
  let callback=null, id=0, frame=0, now=0;
  const draws=[], steps=[], handlers={}, frames=[], notices=[];
  let resizeObserver, requested=[1600,900], cameraSize;
  const RT={w:1600,h:900,settleUntil:0};
  const resize=()=>{if(now>=RT.settleUntil) [RT.w,RT.h]=requested;};
  const frameCamera=()=>{cameraSize=[RT.w,RT.h];};
  const parent={postMessage:m=>{if(m.type==='lonelysail:presented') notices.push(m.id);}}, window={}, location={origin:'https://observer.example'};
  const document={hidden:false,addEventListener:(type,fn)=>handlers[type]=fn};
  const resolution=controller(true);
  const imports={
    '../core/math.js':{clamp:(v,a,b)=>Math.min(b,Math.max(a,v))},
    '../render/coordinator.js':{initializeHarbourRenderer(){}},
    '../render/context.js':{canvas:{addEventListener(){}},gl:{isContextLost:()=>false}},
    '../render/frame.js':{drawVoyageFrame(){resize();draws.push(now);frames.push({target:[RT.w,RT.h],camera:cameraSize});return true;}},
    '../render/scene-resources.js':{initializeSceneResources(){}},
    '../render/startup.js':{startGameWebGL:fn=>fn()},
    '../render/static-targets.js':{coastMaterials:{prepared:Promise.resolve()},initializeStaticTargets(){}},
    '../render/targets.js':{RT,RenderResolution:resolution,resize},
    '../vessels/sailing.js':{initializeWaterplanes(){},Spray:{init(){}}},
    '../vessels/boat-state.js':{Boat:{}},
    '../vessels/junk-and-catamaran.js':{FLEET:[{id:'black-pearl'}]},
    '../voyage/observer-scene.js':{createObserverScene:()=>({present:frameCamera,reframe:frameCamera,tick(dt){steps.push(dt);frameCamera();}})},
    '../wildlife/flying-fish.js':{Fish:{init(){}}},
    '../wildlife/seabirds.js':{Birds:{init(){}}},
    '../world/weather.js':{WMap:{init(){}}},
    './cover-state.js':{bootRoot:{dataset:{}}},
    './runtime-status.js':{runtimeHalted:false,haltVoyage(message,detail){throw Error(message+detail);}}
  };
  const module={exports:{}};
  vm.runInNewContext(spectatorCode,{
    module,exports:module.exports,require:name=>{
      assert.ok(Object.hasOwn(imports,name),'Unexpected spectator dependency '+name);
      return imports[name];
    },
    parent,window,location,document,performance:{now:()=>now},
    requestAnimationFrame(fn){callback=fn;return ++id;},
    cancelAnimationFrame(){callback=null;},
    ResizeObserver:class{constructor(fn){resizeObserver=fn;} observe(){}},
    addEventListener(type,fn){handlers[type]=fn;}
  });
  module.exports.startSpectator({a:{},b:{}});
  const send=data=>handlers.message({source:parent,origin:location.origin,data});
  const motion=running=>send({type:'lonelysail:motion',running});
  const scene=id=>send({type:'lonelysail:scene',id,hour:1,weather:0,phase:0});
  const run=count=>{
    for(let i=0;i<count;i++){
      now=++frame*1000/hz;
      const fn=callback;callback=null;if(fn)fn(now);
    }
  };
  scene('a');motion(true);
  // Wait for the asynchronous coast asset gate, not a wall-clock sleep.
  await new Promise(resolve=>setImmediate(resolve));
  const viewport=(w,h)=>{requested=[w,h];RT.settleUntil=now+120;resolution.observe(0);resizeObserver?.();};
  return {run,motion,scene,draws,steps,resolution,document,handlers,frames,notices,viewport};
}

test('observer follows a 30 Hz deadline on non-multiple display refresh rates',async()=>{
  for(const hz of [30,60,75,90,120,144,165,240]){
    const clock=await observerClock(hz);
    clock.run(hz*10);
    assert.ok(Math.abs(clock.draws.length-300)<=1,`${hz} Hz: ${clock.draws.length} draws`);
    assert.ok(clock.steps.reduce((a,b)=>a+b,0)>9.9,'Do not slow the simulation');
    assert.equal(clock.resolution.level,6,'Do not lower quality for scheduler-induced slow cadence');
    const before=clock.draws.length,steps=clock.steps.length;
    clock.motion(false);clock.run(hz*2);
    assert.equal(clock.draws.length,before,'Paused scene does not keep drawing');
    clock.scene('b');clock.run(hz);
    assert.equal(clock.draws.length,before+1,'A new still scene is drawn exactly once');
    assert.equal(clock.steps.length,steps,'A still scene does not advance motion');
    clock.motion(true);clock.run(1);
    assert.equal(clock.steps.length,steps,'First resumed frame does not catch up paused wall time');
    clock.run(hz-1);
    assert.ok(Math.abs(clock.draws.length-before-31)<=1,'Resume starts a new cadence');
    assert.ok(clock.steps.slice(steps).every(dt=>dt<=.12),'No paused wall-time catchup');
    clock.document.hidden=true;clock.handlers.visibilitychange();clock.run(hz);
    const hidden=clock.draws.length;
    clock.run(hz);assert.equal(clock.draws.length,hidden);
    clock.document.hidden=false;clock.handlers.visibilitychange();clock.run(hz);
    assert.ok(Math.abs(clock.draws.length-hidden-30)<=1,'Visibility resumes a new cadence');
  }
});


test('paused observer redraws settled viewport without advancing voyage or duplicating scene acknowledgement',async()=>{
  const clock=await observerClock(60);
  clock.run(60);clock.motion(false);
  const draws=clock.draws.length, steps=clock.steps.length;
  clock.viewport(900,1200);clock.run(3);
  clock.viewport(600,1200);clock.run(6);
  assert.equal(clock.draws.length,draws,'Wait for target settle, including repeated resize');
  clock.run(30);
  assert.equal(clock.draws.length,draws+1);
  assert.deepEqual(clock.frames.at(-1),{target:[600,1200],camera:[600,1200]});
  assert.equal(clock.steps.length,steps);
  assert.deepEqual(clock.notices,['a']);
  clock.document.hidden=true;clock.handlers.visibilitychange();
  clock.viewport(1600,900);clock.run(30);
  assert.equal(clock.draws.length,draws+1);
  clock.document.hidden=false;clock.handlers.visibilitychange();clock.run(30);
  assert.equal(clock.draws.length,draws+2);
  assert.deepEqual(clock.frames.at(-1),{target:[1600,900],camera:[1600,900]});
  clock.viewport(700,1000);clock.scene('b');clock.run(3);
  assert.deepEqual(clock.notices,['a','b']);
  clock.run(30);
  assert.deepEqual(clock.frames.at(-1),{target:[700,1000],camera:[700,1000]});
  assert.deepEqual(clock.notices,['a','b']);
  assert.equal(clock.steps.length,steps);
  const settled=clock.draws.length;
  clock.run(60);assert.equal(clock.draws.length,settled,'No idle GPU work');
  clock.motion(true);clock.run(60);
  assert.ok(Math.abs(clock.draws.length-settled-30)<=1);
});

test('observer reframe recomputes portrait framing without advancing shot time',()=>{
  const source=fs.readFileSync(path.join(__dirname,'../src/voyage/observer-scene.js'),'utf8');
  const {code}=transformSync(source,{format:'cjs'});
  const module={exports:{}}, RT={w:1600,h:900}, calls=[];
  const Cam={update(dt){calls.push({dt,first:this.first});this.first=false;}};
  const imports={
    '../core/math.js':{smooth:(a,b,x)=>{const v=Math.min(1,Math.max(0,(x-a)/(b-a)));return v*v*(3-2*v);},radiansPerDegree:Math.PI/180},
    '../render/targets.js':{RT}, '../vessels/boat-state.js':{Boat:{ship:{}}},
    '../world/waves.js':{Waves:{Hs:5}}, './camera.js':{Cam}, './catalog.js':{voyage:null}
  };
  vm.runInNewContext(code,{module,exports:module.exports,require:name=>imports[name]||{}});
  const director=module.exports.createObserverScene({});
  director.shot={distance:14,pitch:.1,orbit:20};director.phase=2;director.shotTime=7;
  director.reframe();const landscape=Cam.dist;
  RT.w=600;RT.h=1200;director.reframe();
  assert.ok(Cam.dist<landscape,'Use the portrait storm framing');
  assert.ok(Cam.pitch>.1);
  assert.equal(director.shotTime,7);
  assert.deepEqual(calls,[{dt:0,first:true},{dt:0,first:true}]);
});
