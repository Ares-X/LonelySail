'use strict';
// The frozen WebGL2 baseline of the migration: a detached worktree of that commit under output/,
// with one hook added to program() so tools can see each program's name and final sources.
const fs = require('node:fs'), path = require('node:path');
const {execFileSync} = require('node:child_process');
const root = path.resolve(__dirname, '../..');
const BASELINE = '5d56a383d966a319b7b0bdd0f1c87bae5ffb8678';
const dir = path.join(root, 'output/webgpu/baseline');

function baselineGame() {
  if (!fs.existsSync(path.join(dir, 'src'))) {
    fs.mkdirSync(path.dirname(dir), {recursive:true});
    execFileSync('git', ['worktree', 'add', '--detach', dir, BASELINE], {cwd:root, stdio:'inherit'});
    fs.symlinkSync(fs.realpathSync(path.join(root, 'node_modules')), path.join(dir, 'node_modules'));
  }
  if (execFileSync('git', ['rev-parse', 'HEAD'], {cwd:dir}).toString().trim() !== BASELINE) throw Error('Baseline worktree is not at ' + BASELINE);
  const file = path.join(dir, 'src/render/webgl.js'), source = fs.readFileSync(file, 'utf8');
  const anchor = '  const p=gl.createProgram(), u={};\n', hook = '  window.__programHook?.(name,vs,fs,p);\n';
  if (!source.includes(hook)) {
    if (!source.includes(anchor)) throw Error('program() in the baseline no longer matches the hook anchor');
    fs.writeFileSync(file, source.replace(anchor, anchor + hook));
  }
  const bundler = path.join(dir, 'tools/bundle-game.cjs'), bundle = fs.readFileSync(bundler, 'utf8');
  if (bundle.includes('minify: true')) fs.writeFileSync(bundler, bundle.replace('minify: true', 'minify: !process.env.LONELYSAIL_UNMINIFIED'));
  // The comparison reads these two textures back on both sides.
  const bindings = path.join(dir, 'tools/qa-bindings.cjs'), list = fs.readFileSync(bindings, 'utf8');
  const exposed = '"render/static-targets.js": "cloudNoise coastMaterials ';
  if (!list.includes(exposed + 'reflectionTex seaFilm ')) {
    if (!list.includes(exposed)) throw Error('The diagnostic bindings of the baseline no longer match');
    fs.writeFileSync(bindings, list.replace(exposed, exposed + 'reflectionTex seaFilm '));
  }
  return require(path.join(dir, 'tools/qa-build.cjs')).qaGamePath();
}
// The same diagnostic build with function names intact, for attributing draws to the pass that issues them.
function baselineGameUnminified() {
  baselineGame();
  const file = path.join(root, 'output/webgpu/baseline-unminified.html');
  process.env.LONELYSAIL_UNMINIFIED = '1';
  try { fs.writeFileSync(file, require(path.join(dir, 'tools/build-game.cjs')).renderBuild(false, {diagnostics:true}).get('lonelysail.html')); }
  finally { delete process.env.LONELYSAIL_UNMINIFIED; }
  return file;
}
module.exports = {BASELINE, baselineDir:dir, baselineGame, baselineGameUnminified};
if (require.main === module) console.log(baselineGame());
