'use strict';
const assert = require('node:assert/strict');
const { registerHooks } = require('node:module');
const { test } = require('node:test');
const { loadStub } = require('./headless-fishing.cjs');

registerHooks({load:loadStub});
const { currentAt, seaCurrent } = require('../src/world/currents.js');
const { Globe, HARBOURS, SeaRegions } = require('../src/world/geography.js');
const { Islands, islShapeJ } = require('../src/world/coastlines.js');
const { northernTowers } = require('../src/world/northern-lighthouse-sites.js');

const bearing=([x,z])=>(Math.atan2(-x,z)*180/Math.PI+360)%360;

test('each named sea runs the way its pilot note says',()=>{
  for (const sea of SeaRegions.places) {
    const said=seaCurrent(sea.id), here=currentAt(sea.x,sea.z);
    assert.ok(said,sea.id);
    if (said.turns) {
      // Clockwise seen from above with north up: west of the middle the water runs north, and east of it south.
      const reach=.5*sea.R;
      assert.ok(currentAt(sea.x+reach,sea.z)[1]>.4 && currentAt(sea.x-reach,sea.z)[1]<-.4,sea.id);
    } else if (sea.id!=='verdant-atoll') {
      // The ring of islets around the atoll's heart shelters it.
      const off=Math.abs((bearing(here)-said.bearing+540)%360-180);
      assert.ok(off<12 && Math.abs(Math.hypot(...here)-said.rate)<.08,`${sea.id}: ${bearing(here)} ${Math.hypot(...here)}`);
    }
  }
});

test('the stream is continuous everywhere, across the date line and over the poles',()=>{
  let most=0;
  for (let i=0;i<9000;i++) {
    const x=(i*.61803398875%1-.5)*Globe.width, z=Globe.zMin+(i*.75487766625%1)*Globe.zSpan, a=currentAt(x,z);
    most=Math.max(most,Math.hypot(...a));
    for (const [dx,dz] of [[4,0],[0,4]]) {
      const b=currentAt(x+dx,z+dz);
      assert.ok(Math.hypot(a[0]-b[0],a[1]-b[1])<.03,`${x} ${z}`);
    }
  }
  assert.ok(most>.7 && most<=.9);
  for (let z=Globe.zMin;z<=Globe.zMax;z+=600) {
    const a=currentAt(1000,z), b=currentAt(1000+Globe.width,z);
    assert.ok(Math.hypot(a[0]-b[0],a[1]-b[1])<1e-6);
  }
  for (const z of [Globe.zMin,Globe.zMax]) for (let i=0;i<16;i++) assert.ok(Math.hypot(...currentAt(i*Globe.width/16,z))<1e-6);
});

test('no stream runs into a coast, and quays and tower landings lie in slack water',()=>{
  for (const {id,x,z} of HARBOURS) assert.ok(Math.hypot(...currentAt(x,z))<.03,id);
  for (const {sea,berth,water} of northernTowers) assert.ok(Math.hypot(...currentAt(...(berth ?? water)))<.12,`${sea} ${Math.hypot(...currentAt(...(berth ?? water)))}`);
  for (const site of Islands.allSites) for (let i=0;i<24;i++) {
    const a=i*Math.PI/12, shore=site.R*islShapeJ(site,a);
    const [vx,vz]=currentAt(site.x+(shore+140)*Math.cos(a),site.z+(shore+140)*Math.sin(a));
    assert.ok(vx*Math.cos(a)+vz*Math.sin(a)>-.05,`${site.id ?? site.name} ${i}`);
    assert.ok(Math.hypot(...currentAt(site.x+(shore+30)*Math.cos(a),site.z+(shore+30)*Math.sin(a)))<1e-6);
  }
});
