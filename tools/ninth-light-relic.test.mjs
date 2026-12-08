import assert from 'node:assert/strict';
import { test } from 'node:test';
import { relicArea,atRelicArea,chooseRelicSite,alongsideFix,validRelic } from '../src/harbour/ninth-light-relic.js';
test('relic uses first safe sounded position, with no unsafe fallback',()=>{
  assert.equal(chooseRelicSite(()=>false),null);
  const p=chooseRelicSite((x,z)=>x===relicArea.x+90 && z===relicArea.z);
  assert.equal(p.x,relicArea.x+90); assert.equal(atRelicArea(p.x,p.z),true);
  assert.equal(atRelicArea(p.x+76800,p.z),true);
  assert.equal(validRelic({...p,clock:'23:59'}),true);
  assert.equal(validRelic({...p,clock:'24:00'}),false);
});
test('same physical alongside geometry as coastal salvage, including seam and wrong approach',()=>{
  const p={x:0,z:0};
  assert.equal(alongsideFix(p,4,0,0,10,4,1).side,'starboard');
  assert.equal(alongsideFix(p,4,0,0,10,4,1).alongside,true);
  assert.equal(alongsideFix(p,-4,0,0,10,4,1).side,'port');
  assert.equal(alongsideFix(p,0,0,0,10,4,1).alongside,false);
  assert.equal(alongsideFix(p,4,20,0,10,4,1).alongside,false);
  assert.equal(alongsideFix(p,4,0,0,10,4,1.86).slow,false);
  assert.equal(alongsideFix(p,76804,0,0,10,4,1).range,4);
});
