import test from 'node:test';
import assert from 'node:assert/strict';
import { Eclipse, nextEclipse, visibleTotality } from '../src/world/eclipse.js';

const notice=hours=>nextEclipse(hours*60,hours%24);
const clear={sunDir:[0,1,0],moonDir:[0,.3,-.95],moonDisk:[1,1,1]};
const facing=()=>true;

test('almanac counts local midnights, including a lunar peak outside its season',()=>{
  const {moon}=Eclipse.season(40);
  assert.ok(moon.peak<40*24*24);
  assert.equal(notice(moon.peak-144),null);
  const note=notice(moon.peak-1);
  assert.equal(note.peak,moon.peak);
  assert.equal(note.kind,'lunar');
  assert.equal(note.days,1);
  assert.equal(notice(moon.peak-.01).days,0);
  assert.notEqual(notice(moon.peak+.01)?.peak,moon.peak);
});

test('a partial lunar eclipse is announced but never logged as total',()=>{
  const {moon}=Eclipse.season(2);
  assert.equal(notice(moon.peak-1).kind,'partial');
  Eclipse.update(moon.peak*60,moon.peak%24,0);
  assert.equal(visibleTotality(clear,facing),undefined);
});

test('totality depends on the sight line, sky transmission and solar band',()=>{
  const {sun,moon}=Eclipse.season(8);
  const note=notice(sun.peak-54);
  assert.equal(note.band,sun.band);
  for(const latitude of [sun.band,sun.band+5]){
    Eclipse.update(sun.peak*60,sun.peak%24,latitude/90);
    assert.equal(visibleTotality(clear,()=>false),undefined);
    assert.equal(visibleTotality(clear,facing),latitude===sun.band?'solarTotality':undefined);
    Eclipse.dim([1,1,1],[1,1,1],[1,1,1],1,.05);
    assert.equal(visibleTotality(clear,facing),undefined);
  }
  Eclipse.update(moon.peak*60,moon.peak%24,0);
  assert.equal(visibleTotality({...clear,moonDisk:[0,0,0]},facing),undefined);
  assert.equal(visibleTotality({...clear,moonDir:[0,-.2,0]},facing),undefined);
  assert.equal(visibleTotality(clear,facing),'lunarTotality');
});
