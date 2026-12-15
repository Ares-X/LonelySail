'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const {execFileSync} = require('node:child_process');
const {affectsGlsl, affectsGlslSince} = require('./wgsl-glsl.cjs');

test('the WebGL2 compile check is skipped only for changes outside its inputs', () => {
  for (const file of ['src/shaders/wgsl/boat.frag.wgsl', 'src/shaders/wgsl/lean-dissolve.wgsl', 'src/shaders/wgsl/index.js',
    'tools/wgsl-sources.cjs', 'tools/minify-wgsl.cjs', 'src/render/wgsl-reflect.js', 'tools/browser.cjs',
    '.github/actions/naga/action.yml', 'package-lock.json', 'tools/check.cjs'])
    assert.ok(affectsGlsl(['README.md', file]), file);
  assert.equal(affectsGlsl(['src/vessels/sailing.js', 'tools/castoff-smoke.cjs', 'website/index.html']), false);
});

test('the PR compile gate keeps renamed input paths and unquoted filenames', () => {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'lonelysail-check-'));
  const git = (...args) => execFileSync('git', ['-c', 'user.name=Source check', '-c', 'user.email=check@example.invalid',
    '-c', 'commit.gpgSign=false', ...args], {cwd, encoding:'utf8'});
  const commit = () => { git('add', '-A'); git('commit', '-qm', 'fixture'); };
  const write = (file, content) => {
    const target = path.join(cwd, file);
    fs.mkdirSync(path.dirname(target), {recursive:true});
    fs.writeFileSync(target, content);
  };
  const rename = (from, to) => {
    git('mv', from, to); commit();
    assert.deepEqual(git('diff', '--name-status', '--find-renames=100%', '-z', 'HEAD^', 'HEAD').split('\0'), ['R100', from, to, '']);
  };
  try {
    const shader = 'src/shaders/wgsl/fixture.frag.wgsl', doc = 'docs/original.md';
    git('init', '-q', '--template=');
    git('config', 'core.quotePath', 'true');
    git('config', 'diff.renames', 'true');
    write(shader, '@fragment fn main() {}'); write(doc, '# Docs'); commit();

    rename(shader, 'docs/shader-notes.md');
    const removedShader = affectsGlslSince('HEAD^', cwd);
    rename(doc, 'docs/航海 图.md');
    const docsOnly = affectsGlslSince('HEAD^', cwd);
    write('src/shaders/wgsl/航海 图.frag.wgsl', '@fragment fn main() {}'); commit();
    const addedShader = affectsGlslSince('HEAD^', cwd), noChange = affectsGlslSince('HEAD', cwd);
    assert.throws(() => affectsGlslSince('missing-fixture-base', cwd), {status:128});
    assert.deepEqual({removedShader, docsOnly, addedShader, noChange},
      {removedShader:true, docsOnly:false, addedShader:true, noChange:false});
  } finally {
    fs.rmSync(cwd, {recursive:true, force:true});
  }
});

test('every //!include part resolves inside the gated WGSL directory', () => {
  const dir = path.join(__dirname, '../src/shaders/wgsl');
  for (const file of fs.readdirSync(dir).filter(name => name.endsWith('.wgsl')))
    for (const [, part] of fs.readFileSync(path.join(dir, file), 'utf8').matchAll(/^\/\/!include (\S+)$/gm))
      assert.ok(!part.includes('/') && fs.existsSync(path.join(dir, part)), file + ' includes ' + part);
});
