'use strict';
const assert = require('node:assert/strict');
const { registerHooks } = require('node:module');
const { test } = require('node:test');
const { loadStub } = require('./headless-fishing.cjs');

registerHooks({load:loadStub});
const { DEPARTURE, Globe, SeaRegions } = require('../src/world/geography.js');
const { OPEN_PLAIN, seabedAt, seamounts } = require('../src/world/seabed.js');
const { fishingSpecies } = require('../src/fishing/species.js');

const LINE=400;

test('every seamount stands inside its own sea, within reach of the deep line',()=>{
  for (const mount of seamounts) {
    assert.equal(SeaRegions.at(mount.x,mount.z)?.id,mount.sea);
    const crown=seabedAt(mount.x,mount.z).depth;
    assert.ok(crown>60 && crown<220,`${mount.sea}: ${crown}`);
  }
});

test('off the coast the bottom runs on without cliffs',()=>{
  const {x,z}=DEPARTURE;
  for (const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]) {
    let last=seabedAt(x+dx*300,z+dz*300).depth;
    for (let i=301;i<3000;i++) {
      const {depth}=seabedAt(x+dx*i,z+dz*i);
      if (Math.min(depth,last)>30 && Math.min(depth,last)<LINE) assert.ok(Math.abs(depth-last)<9,`${i} m ${dx},${dz}: ${last} to ${depth}`);
      last=depth;
    }
  }
});

test('the bed is the same from either side of the date line',()=>{
  for (const {x,z} of seamounts) assert.ok(Math.abs(seabedAt(x+Globe.width,z).depth-seabedAt(x,z).depth)<.01);
  assert.equal(OPEN_PLAIN>LINE*2,true);
});

test('each sea with a seamount feeds a fish that keeps to the deep',()=>{
  for (const {sea,x,z} of seamounts)
    assert.ok(fishingSpecies.some(fish=>fish.grounds[sea] && fish.depths?.[0]>=60 && fish.depths[1]>seabedAt(x,z).depth),sea);
});
