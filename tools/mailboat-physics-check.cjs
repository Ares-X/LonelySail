'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const {MailboatWater} = require('../src/vessels/mailboat.js');

test('a recovered mailboat resumes at the logged cable length and reacts on the towing boat', () => {
  const hull = MailboatWater.spawn('mirror',42);
  const tug = {heading:0,ship:{length:8,beam:3},massKg:9000,u:2,v:0,yawRate:0};
  const water = {wind:.3,waveHeight:1,tugX:hull.x,tugZ:hull.z+35,depthAt:()=>-4};
  const order = {stage:'tow',line:'long'};
  MailboatWater.step(hull,.02,order,tug,water);
  assert.equal(hull.lineOut,MailboatWater.ropeLength('long'));
  assert.ok(tug.u<2);
  assert.ok(hull.vz>0);
  const resumedHull=structuredClone(hull), resumedTug=structuredClone(tug);
  order.line='short';
  for(let tick=0; tick<120; tick++) {
    const live=MailboatWater.step(hull,.02,order,tug,water);
    assert.deepEqual(MailboatWater.step(resumedHull,.02,order,resumedTug,water),live);
  }
  assert.deepEqual(resumedHull,hull);
  assert.deepEqual(resumedTug,tug);
  assert.ok(hull.lineOut>MailboatWater.ropeLength('short'));
  const {x,z}=hull;
  water.depthAt=()=>-.5;
  MailboatWater.step(hull,.02,order,tug,water);
  assert.deepEqual([hull.x,hull.z,hull.vx,hull.vz],[x,z,0,0]);
});

test('a slack tow slides alongside without swinging its bow through the tug', () => {
  const tug={heading:0,ship:{length:8,beam:3},massKg:9000,u:0,v:0,yawRate:0};
  const order={stage:'tow',line:'short'};
  for (const angle of [0,Math.PI/2]) {
    const h=MailboatWater.spawn('mirror',42);
    const water={wind:0,waveHeight:0,tugX:h.x-3,tugZ:h.z,depthAt:()=>-10};
    Object.assign(h,{heading:angle,vx:-1,vz:.4});
    MailboatWater.step(h,.02,order,tug,water);
    const extent=angle===0?MailboatWater.ship.beam:MailboatWater.ship.length;
    assert.ok(h.x-water.tugX>=(tug.ship.beam+extent)*.5-1e-8);
    assert.ok(h.vz>0);
    if (angle!==0) assert.ok(h.vx>=0);
  }
});
