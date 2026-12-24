'use strict';
const assert = require('node:assert/strict');
const { registerHooks } = require('node:module');
const { test } = require('node:test');
const { loadStub } = require('./headless-fishing.cjs');

registerHooks({load:loadStub});
const { Tide, highestTide, lowestTide } = require('../src/world/tide.js');
const { S } = require('../src/voyage/state.js');
const { HARBOURS, homeBayBerth } = require('../src/world/geography.js');
const { Islands } = require('../src/world/coastlines.js');
const { northernTowers } = require('../src/world/northern-lighthouse-sites.js');
const { FLEET_SPECS } = require('../src/vessels/fleet-catalog.js');
const { keelDraft } = require('../src/vessels/hull-dynamics.js');

const at=time=>{S.wt=time;return Tide.level;};

test('the water rises and falls twice a day, slowly, and most a fortnight apart',()=>{
  const ranges=[];
  for (let day=0;day<30;day++) {
    const turns=Tide.turns(4,day*1440);
    turns.forEach((turn,i)=>{
      assert.ok(turn.high===(turn.level>0) && (!i || (turn.high!==turns[i-1].high)));
      if (i) assert.ok(Math.abs(turn.hours-turns[i-1].hours-6.2)<.5);
      assert.ok(Math.abs(at(day*1440+60*turn.hours)-turn.level)<1e-9);
    });
    ranges.push(Math.abs(turns[1].level-turns[0].level));
  }
  assert.ok(Math.max(...ranges)>1.45 && Math.min(...ranges)<.9);
  for (let t=0;t<50000;t+=7) {
    const level=at(t);
    assert.ok(level<=highestTide && level>=lowestTide && Tide.wetMark>=level);
    assert.ok(Math.abs(at(t+1)-level)<.008,'less than half a metre in a ship’s hour');
  }
});

test('the lowest water of a stay is the lowest the stay will see',()=>{
  for (const from of [0,300,5000,21400]) for (const hours of [2,13,25]) {
    let low=9;
    for (let t=0;t<=60*hours;t++) low=Math.min(low,at(from+t));
    assert.ok(Math.abs(Tide.lowest(hours,from)-low)<.002);
  }
});

test('every quay and lighthouse berth floats the deepest ship at the lowest tide',()=>{
  const deepest=Math.max(...FLEET_SPECS.map(keelDraft));
  const berths=[...HARBOURS,homeBayBerth,...northernTowers.map(({sea,berth,water})=>({id:sea,x:(berth||water)[0],z:(berth||water)[1]}))];
  assert.equal(berths.length,10);
  for (const {id,x,z} of berths) assert.ok(-Islands.chartDepth(x,z)+lowestTide>deepest+.55,id);
});
