import test from 'node:test';
import assert from 'node:assert/strict';
import {FLEET_SPECS} from '../src/vessels/fleet-catalog.js';
import {initializeWaterplanes,keelDraft,seaDensity,waterplanes} from '../src/vessels/hull-dynamics.js';
import {clearSuggestedHull,loadedDraft} from './dev-chart-water-safety.mjs';

initializeWaterplanes(FLEET_SPECS);
const hull=id=>FLEET_SPECS.find(s=>s.id===id);
const nowhere=()=>null;
function build(ship,{cargoKg=0,flood=0,depth=()=>-12,harbourContact=nowhere,heading=0}={}){
  const sections=waterplanes.get(ship),draft=loadedDraft(keelDraft(ship),sections.hydro,cargoKg,flood,seaDensity);
  return {point:{x:0,z:0},heading,ship,sections,draft,depth,harbourContact};
}
test('the real twin hull reaches a submerged ledge that a single-float beam misses',()=>{
  const twin=hull('catamaran'),edge=waterplanes.get(twin)[1].edge,half=twin.beam/2;
  assert.ok(Math.abs(edge-1.672)<1e-9);
  const ledge=(x,z)=>Math.abs(x-edge)<.06 && Math.abs(z)<.16 ? -.8 : -12;
  assert.equal(ledge(0,0),-12);
  assert.equal(ledge(half,0),-12);
  assert.equal(ledge(16,0),-12);
  assert.equal(clearSuggestedHull(build(twin,{depth:ledge})),false);
  assert.equal(clearSuggestedHull(build(twin)),true);
  const harbourContact=(x,z,sinH,cosH,length,width)=>width>=1.5 ? {depth:width-1.5} : null;
  assert.equal(harbourContact(0,0,0,1,twin.length*.48,half),null);
  assert.equal(clearSuggestedHull(build(twin,{harbourContact})),false);
});
test('a 4.02 m sounding can pass for empty 永夜 and fail for the actual loaded, flooded geometry',()=>{
  const vessel=hull('black-pearl'), water=()=>-4.02;
  const empty=build(vessel,{depth:water});
  const laden=build(vessel,{cargoKg:vessel.capacityKg,flood:.9,depth:water});
  assert.equal(empty.draft,3.72);
  assert.ok(laden.draft>4.02);
  assert.equal(clearSuggestedHull(empty),true);
  assert.equal(clearSuggestedHull(laden),false);
});
test('unmeasured seabed under a single station cannot be a sounding-qualified recommendation',()=>{
  const vessel=hull('sloop'),e=waterplanes.get(vessel)[1].edge;
  const unidentified=(x,z)=>Math.abs(x+e)<1e-9 && z===0 ? -999 : -12;
  assert.equal(clearSuggestedHull(build(vessel,{depth:unidentified})),false);
});
