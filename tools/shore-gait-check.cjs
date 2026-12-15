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
  const {blocksCampPostStep}=await import('../src/camping/controls.js');
  // Windcut Pines canopy footprint, in camp-local metres.
  const roof=Object.freeze({uMin:-3.7,uMax:-.5,vMin:1.85,vMax:4.65});
  const a={u:-.90,v:1.91}, b={u:-.20,v:1.91};
  assert.equal(blocksCampPostStep(roof,a,a),false,'the first endpoint is clear');
  assert.equal(blocksCampPostStep(roof,b,b),false,'the other endpoint is clear');
  assert.equal(blocksCampPostStep(roof,a,b),true,'the right-front post blocks the full step');
  assert.equal(blocksCampPostStep(roof,b,a),true,'the reverse step is blocked too');
  assert.equal(blocksCampPostStep(roof,{u:-2.60,v:1.45},{u:-2.60,v:3.20}),false,'the middle remains walkable');
});

test('oblique input can skirt a canopy post without clipping or moving head-on',async()=>{
  const {blocksCampPostStep,slideCampPostStep}=await import('../src/camping/controls.js');
  const roof=Object.freeze({uMin:-3.7,uMax:-.5,vMin:1.85,vMax:4.65});
  const from={u:-.53,v:1.665},toward={u:-.52,v:1.692};
  assert.equal(blocksCampPostStep(roof,from,toward),true);
  const side=slideCampPostStep(roof,from,toward);
  assert.ok(side && side.u>from.u);
  assert.equal(blocksCampPostStep(roof,from,side),false);
  assert.equal(slideCampPostStep(roof,{u:-.5,v:1.665},{u:-.5,v:1.694}),null);
  assert.equal(slideCampPostStep(roof,{u:-.5,v:1.85},{u:-.5,v:1.85}),null);
  const open={u:-2.6,v:1.7};
  assert.equal(slideCampPostStep(roof,{u:-2.6,v:1.65},open),open);
});

test('shore touch cancellation only retires the owned button or visit',async t=>{
  const {bindShoreButtonTouches}=await import('../src/camping/controls.js');
  const handlers=new Map(), trace=[];
  const panel={addEventListener:(type,fn)=>handlers.set(type,fn)};
  const button={
    disabled:false,closest(){return this;},contains(target){return target===this;},
    focus(){trace.push('focus');},click(){trace.push('click');}
  };
  const otherButton={};
  const previousDocument=globalThis.document;
  globalThis.document={elementFromPoint:()=>button};
  t.after(()=>{
    if(previousDocument===undefined)delete globalThis.document;
    else globalThis.document=previousDocument;
  });
  const cancel=bindShoreButtonTouches(panel);
  const point={identifier:7,clientX:24,clientY:24};
  const press=()=>handlers.get('touchstart')({
    target:button,touches:[point],changedTouches:[point],cancelable:true,
    preventDefault(){trace.push('own');}
  });
  const release=()=>handlers.get('touchend')({touches:[],changedTouches:[point]});
  press(); cancel(otherButton); release();
  assert.deepEqual(trace.splice(0),['own','focus','click'],'hiding a different action must not eat this tap');
  press(); cancel(button); release();
  assert.deepEqual(trace.splice(0),['own'],'a changed action must discard its old tap even on the same DOM target');
  press(); cancel(); release();
  assert.deepEqual(trace.splice(0),['own'],'returning to the boat must clear the old visit tap');
  press(); release(); release();
  assert.deepEqual(trace,['own','focus','click'],'a fresh visit can tap once');
});

test('the camp bench blocks normal walks and pole slides',async()=>{
  const {blocksCampPostStep,slideCampPostStep}=await import('../src/camping/controls.js');
  const roof=Object.freeze({uMin:-3.7,uMax:-.5,vMin:1.85,vMax:4.65});
  const before={u:-1.3,v:1.82}, after={u:-1.3,v:2.64};
  assert.equal(slideCampPostStep(roof,before,after),null,'cannot skip across both boards');
  assert.equal(slideCampPostStep(roof,after,before),null,'cannot cross in reverse');
  assert.equal(slideCampPostStep(roof,{u:-1.3,v:1.89},{u:-1.3,v:1.94}),null,'blocks a short step inward');
  const bypass={u:-2.6,v:2.64};
  assert.equal(slideCampPostStep(roof,{u:-2.6,v:1.82},bypass),bypass);
  const fromPost={u:-.3525,v:1.9175}, intoPost={u:-.3731239477846076,v:1.9381239477846077};
  assert.ok(blocksCampPostStep(roof,fromPost,intoPost),'the original pole still requires a tangent slide');
  assert.equal(slideCampPostStep(roof,fromPost,intoPost),null,'the pole tangent would enter the seat');
});

test('standing can leave across the seat, but cannot walk along its timbers',async()=>{
  const {slideCampPostStep}=await import('../src/camping/controls.js');
  const {campBenchSeat:{u,v,boards}}=await import('../src/world/camp-canopy-layout.js');
  const roof=Object.freeze({uMin:-3.7,uMax:-.5,vMin:1.85,vMax:4.65});
  const a=boards[0], x=a.endU-a.u,z=a.endV-a.v, length=Math.hypot(x,z);
  for (const hz of [60,120]) {
    const step=1.75/hz, alongU=x/length*step, alongV=z/length*step;
    const sit={u,v};
    for (const sign of [1,-1]) {
      assert.equal(slideCampPostStep(roof,sit,{u:u+sign*alongU,v:v+sign*alongV}),null,'no stride along the occupied seat');
      let p=sit;
      for (let frame=0;frame<hz/2;frame++) {
        const to={u:p.u-sign*alongV,v:p.v+sign*alongU};
        p=slideCampPostStep(roof,p,to);
        assert.ok(p,'can leave through either side');
        assert.ok(Math.hypot(p.u-to.u,p.v-to.v)<1e-10,'keep the normal displacement');
      }
      const along={u:p.u+alongU,v:p.v+alongV};
      assert.equal(slideCampPostStep(roof,p,along),along,'moves freely along dry ground again');
    }
  }
});
