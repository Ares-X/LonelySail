// Exercise MeshBuilder's CPU handoff with the same authoring attributes on
// both backends. No GPU or running voyage is required.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const context = vm.createContext({bootQuery:new URLSearchParams(), useLegacyGraphics:false,
  makeVAO:attributes => ({attributes}),
  PREC:'', BOAT_SHADOW:'', CLOUD_LIGHT:'', COASTAL_STONE:'', SURFACE_LIGHT:'', GLSL_COAST_LIGHT:''});
for (const file of ['core/math.js','shaders/vessels.js','vessels/geometry.js']) {
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../src',file),'utf8'),context,{filename:file});
}
const fixture = vm.runInContext(`(() => {
  const builder=new MeshBuilder(), triangle=[[0,0,0],[1,0,0],[0,1,0]];
  builder.tri(...triangle,[[.2,.8,0],[1.2,2.4,0],[.6,.3,-.64]],vesselMaterial.reedMat);
  builder.tri(...triangle,[.5,37,.15],pearlCordMaterial);
  builder.tri(...triangle,[.75,1,.9],vesselMaterial.cabinPane);
  builder.tri(...triangle,[1,.5,.35],pearlGlass.sash);
  builder.tri(...triangle,[.5,0,4.712],pearlGlass.lantern);
  builder.tri(...triangle,[.27,.15,.07],vesselMaterial.planking);
  const authored=new Float32Array(builder.c);
  const {geometry}=builder.build();
  useLegacyGraphics=true;
  const native=builder.build().attributes;
  return {authored, geometry, native, hemp:pearlHemp};
})()`,context);
const {authored,geometry,native,hemp} = fixture;
const vertex = i => Array.from(geometry.colors.slice(3*i,3*i+3));
const expected = list => list.map(Math.fround);
assert.deepEqual(vertex(0),expected([.225,.153,.077]));
assert.deepEqual(vertex(1),vertex(0),'UV coordinates must not change the reed albedo');
assert.ok(vertex(2).every((value,i) => value < vertex(0)[i]),'Basket ageing darkens the same reed stock');
assert.deepEqual(vertex(3),expected(Array.from(hemp,x => x * Math.fround(.15))));
assert.deepEqual(vertex(6),expected([.061,.073,.069]));
assert.deepEqual(vertex(9),expected([.042,.034,.026]));
assert.deepEqual(vertex(12),expected([.062,.047,.031]));
assert.deepEqual(vertex(15),expected([.27,.15,.07]),'Plank RGB must remain authored');
assert.deepEqual(native[0].data,geometry.positions);
assert.deepEqual(native[1].data,geometry.normals);
assert.deepEqual(native[2].data,authored);
assert.deepEqual(native[3].data,geometry.materials);
console.log('Verified PBR reed, rope and glass albedo, authored timber, and native attributes.');
