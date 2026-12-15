'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {affectsGlsl} = require('./wgsl-glsl.cjs');

test('the WebGL2 compile check is skipped only for changes outside its inputs', () => {
  for (const file of ['src/shaders/wgsl/boat.frag.wgsl', 'src/shaders/wgsl/lean-dissolve.wgsl', 'src/shaders/wgsl/index.js',
    'tools/wgsl-sources.cjs', 'tools/minify-wgsl.cjs', 'src/render/wgsl-reflect.js', 'tools/browser.cjs',
    '.github/actions/naga/action.yml', 'package-lock.json', 'tools/check.cjs'])
    assert.ok(affectsGlsl(['README.md', file]), file);
  assert.equal(affectsGlsl(['src/vessels/sailing.js', 'tools/castoff-smoke.cjs', 'website/index.html']), false);
});

test('every //!include part resolves inside the gated WGSL directory', () => {
  const dir = path.join(__dirname, '../src/shaders/wgsl');
  for (const file of fs.readdirSync(dir).filter(name => name.endsWith('.wgsl')))
    for (const [, part] of fs.readFileSync(path.join(dir, file), 'utf8').matchAll(/^\/\/!include (\S+)$/gm))
      assert.ok(!part.includes('/') && fs.existsSync(path.join(dir, part)), file + ' includes ' + part);
});
