'use strict';
const assert = require('node:assert/strict');
const {execFileSync} = require('node:child_process');
const {mkdtempSync, rmSync, writeFileSync} = require('node:fs');
const {tmpdir} = require('node:os');
const path = require('node:path');
const test = require('node:test');
const {buildSync} = require('esbuild');
const {minify} = require('./minify-wgsl.cjs');
const {shippedPrograms, stageShaders} = require('./wgsl-sources.cjs');

test('division by a dereferenced pointer stays division in shipped WGSL', () => {
  const source = `fn ratio(n: f32, d: ptr<function, f32>) -> f32 {
  return n / /* divisor */ *d;
}
@fragment
fn main() -> @location(0) f32 {
  var divisor = 2.0;
  return ratio(4.0, &divisor);
}`;
  const shipped = minify(source);
  assert.ok(!shipped.includes('/*'), shipped);
  const dir = mkdtempSync(path.join(tmpdir(), 'wgsl-comment-boundary-'));
  try {
    const file = path.join(dir, 'ratio.wgsl');
    writeFileSync(file, shipped);
    execFileSync('naga', [file], {stdio:'pipe'});
  } finally { rmSync(dir, {recursive:true, force:true}); }
});

test('the staged index gives back every module whose shared lines ship once', () => {
  const source = path.join(__dirname, '../src/shaders/wgsl'), dir = mkdtempSync(path.join(tmpdir(), 'wgsl-staged-'));
  try {
    stageShaders(source, dir);
    const {outputFiles:[bundle]} = buildSync({entryPoints:[path.join(dir, 'index.js')], bundle:true, write:false, format:'cjs', loader:{'.wgsl':'text'}});
    const staged = {exports:{}};
    new Function('module', 'exports', bundle.text)(staged, staged.exports);
    const {modules, programs} = shippedPrograms(source);
    assert.ok(programs.length > 0);
    const [first] = programs, alone = shippedPrograms(source, [first.id]).modules;
    assert.deepEqual(alone, {[first.vert]:modules[first.vert], [first.frag]:modules[first.frag]}, 'A module reads the same whatever ships beside it');
    for (const {id, vert, frag} of programs) assert.deepEqual(staged.exports.WGSL[id], {id, vert:modules[vert], frag:modules[frag]}, id);
  } finally { rmSync(dir, {recursive:true, force:true}); }
});
