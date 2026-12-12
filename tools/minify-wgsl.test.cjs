'use strict';
const assert = require('node:assert/strict');
const {execFileSync} = require('node:child_process');
const {mkdtempSync, rmSync, writeFileSync} = require('node:fs');
const {tmpdir} = require('node:os');
const path = require('node:path');
const test = require('node:test');
const {minify} = require('./minify-wgsl.cjs');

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
