import assert from 'node:assert/strict';
import test from 'node:test';
import { M4 } from '../src/core/math.js';
import { BLOWHOLE, FLUKES, STATIONS, airborne, bendBody, bodyPoint, newBody, setSpine } from '../src/wildlife/whale-body.js';

const whale=(y,pitch=0,scale=1)=>{
  const w={scale,body:newBody(),model:M4.trs([40,y,-12],.7,-pitch,0)};
  for(let j=0;j<12;j++)w.model[j]*=scale;
  setSpine(w.body,0);
  return w;
};
const station=(w,i)=>Array.from(w.body.spine.subarray(i*8,i*8+3));

test('a body at rest leaves every point of the sculpt where it was',()=>{
  const w=whale(3);
  for(const p of [BLOWHOLE,FLUKES,[1.7,-.6,1.8],[0,.3,7.6]]) {
    const moved=bodyPoint(w,p), rest=M4.xform(w.model,p);
    for(let i=0;i<3;i++)assert.ok(Math.abs(moved[i]-rest[i])<1e-4,`${p}: ${moved} is not ${rest}`);
  }
});

test('bending neither stretches the spine nor moves the middle of the body',()=>{
  const w=whale(0);
  for(let n=0;n<200;n++)bendBody(w.body,z=>-.09*z,.05,1/60,5);
  w.body.phase=1.3; setSpine(w.body,.4);
  assert.deepEqual(station(w,8),[0,0,0]);
  for(let i=1;i<STATIONS;i++) {
    const a=station(w,i-1), b=station(w,i), step=Math.hypot(...a.map((v,k)=>v-b[k]));
    assert.ok(Math.abs(step-1)<1e-5,`Stations ${i-1} and ${i} are ${step} m apart`);
  }
  // A back rounded for the dive carries both the head and the flukes below the middle.
  assert.ok(station(w,0)[1]<-1 && station(w,STATIONS-1)[1]<-1);
});

test('the share of her out of the water follows her depth, her angle and her size',()=>{
  assert.equal(airborne(whale(-4),0),0);
  assert.equal(airborne(whale(4),0),1);
  assert.ok(Math.abs(airborne(whale(0),0)-.5)<1e-6);
  const standing=airborne(whale(0,1.14),0);
  assert.ok(standing>.45 && standing<.8,`Standing in the water she shows ${standing}`);
  assert.ok(airborne(whale(1,0,1.38),0)<airborne(whale(1),0));
});
