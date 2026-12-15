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
  const grazing=make();
  for(let i=0;i<12;i++)advance(grazing,1.75*.05,.05);
  let maxBob=0;
  for(let i=0;i<80;i++){
    advance(grazing,i%2?.0002:0,.05);
    if(i>=40)maxBob=Math.max(maxBob,Math.abs(grazing.bob));
  }
  check(maxBob<.0001,"tiny accepted surface slide must not keep a full gait envelope");
  const partial=make();
  advance(partial,.05,.1);
  check(Math.abs(partial.stride-.21)<1e-12,"partial collision uses accepted distance rather than intended speed");
  return {blockedAfterOneSecond:moving.bob,frameRateDifference:Math.abs(fast.bob-slow.bob),referenceStride:slow.stride};
}

test('shore gait follows accepted movement, settles at obstacles and respects reduced motion',async()=>{
  const {advanceShoreGait}=await import('../src/camping/controls.js');
  runGaitChecks(advanceShoreGait,(condition,message)=>assert.ok(condition,message));
});

test('shore walking cannot cross a canopy post and the middle stays open',async()=>{
  const {campPostStepBlocker}=await import('../src/camping/controls.js');
  // Windcut Pines canopy footprint, in camp-local metres.
  const roof=Object.freeze({uMin:-3.7,uMax:-.5,vMin:1.85,vMax:4.65});
  const a={u:-.90,v:1.91}, b={u:-.20,v:1.91};
  assert.equal(!!campPostStepBlocker(roof,a,a),false,'the first endpoint is clear');
  assert.equal(!!campPostStepBlocker(roof,b,b),false,'the other endpoint is clear');
  assert.equal(!!campPostStepBlocker(roof,a,b),true,'the right-front post blocks the full step');
  assert.equal(!!campPostStepBlocker(roof,b,a),true,'the reverse step is blocked too');
  assert.equal(!!campPostStepBlocker(roof,{u:-2.60,v:1.45},{u:-2.60,v:3.20}),false,'the middle remains walkable');
});

test('oblique input can skirt a canopy post without clipping or moving head-on',async()=>{
  const {campPostStepBlocker,slideCampStep}=await import('../src/camping/controls.js');
  const roof=Object.freeze({uMin:-3.7,uMax:-.5,vMin:1.85,vMax:4.65});
  const from={u:-.53,v:1.665},toward={u:-.52,v:1.692};
  assert.equal(!!campPostStepBlocker(roof,from,toward),true);
  const side=slideCampStep(roof,from,toward);
  assert.ok(side && side.u>from.u);
  assert.equal(!!campPostStepBlocker(roof,from,side),false);
  assert.equal(slideCampStep(roof,{u:-.5,v:1.665},{u:-.5,v:1.694}),null);
  assert.equal(slideCampStep(roof,{u:-.5,v:1.85},{u:-.5,v:1.85}),null);
  const open={u:-2.6,v:1.7};
  assert.equal(slideCampStep(roof,{u:-2.6,v:1.65},open),open);
});

test('the camp bench blocks normal walks and pole slides',async()=>{
  const {campPostStepBlocker,slideCampStep}=await import('../src/camping/controls.js');
  const roof=Object.freeze({uMin:-3.7,uMax:-.5,vMin:1.85,vMax:4.65});
  const before={u:-1.3,v:1.82}, after={u:-1.3,v:2.64};
  assert.equal(slideCampStep(roof,before,after),null,'cannot skip across both boards');
  assert.equal(slideCampStep(roof,after,before),null,'cannot cross in reverse');
  assert.equal(slideCampStep(roof,{u:-1.3,v:1.89},{u:-1.3,v:1.94}),null,'blocks a short step inward');
  const bypass={u:-2.6,v:2.64};
  assert.equal(slideCampStep(roof,{u:-2.6,v:1.82},bypass),bypass);
  const fromPost={u:-.3525,v:1.9175}, intoPost={u:-.3731239477846076,v:1.9381239477846077};
  assert.ok(campPostStepBlocker(roof,fromPost,intoPost),'the original pole still requires a tangent slide');
  assert.equal(slideCampStep(roof,fromPost,intoPost),null,'the pole tangent would enter the seat');
});

test('all four canopy poles reject sweeps in either direction and allow escape',async()=>{
  const {campPostStepBlocker,slideCampStep}=await import('../src/camping/controls.js');
  const {campCanopyPosts}=await import('../src/world/camp-canopy-layout.js');
  const roof=Object.freeze({uMin:-3.7,uMax:-.5,vMin:1.85,vMax:4.65});
  const posts=campCanopyPosts(roof);
  assert.equal(posts.length,4);
  for (const post of posts) {
    const {u,v}=post;
    for (const sign of [-1,1]) {
      assert.equal(campPostStepBlocker(roof,{u:u+.4*sign,v},{u:u-.4*sign,v}),post);
      assert.equal(campPostStepBlocker(roof,{u,v:v+.4*sign},{u,v:v-.4*sign}),post);
    }
    const exit={u,v:v-.2};
    assert.equal(slideCampStep(roof,{u,v},exit),exit);
  }
});

test('the canopy ceiling follows the four surveyed corners and the low ridge',async()=>{
  const {campCanvasHeight}=await import('../src/world/camp-canopy-layout.js');
  const roof={uMin:-3.7,uMax:-.5,vMin:1.85,vMax:4.65,frontHeight:2.05,backHeight:1.22};
  const ground=(u,v)=>2+.14*u+.17*v;
  const height=campCanvasHeight(roof,ground);
  for(const u of [0,1]) for(const v of [0,1]) {
    const y=ground(u?roof.uMax:roof.uMin,v?roof.vMax:roof.vMin);
    assert.ok(Math.abs(height(u,v)-y-(v?roof.backHeight:roof.frontHeight))<1e-8);
  }
  const centre=(height(0,0)+height(0,1)+height(1,0)+height(1,1))*.25;
  assert.ok(Math.abs(height(.5,.5)-(centre-.305))<1e-8);
});
