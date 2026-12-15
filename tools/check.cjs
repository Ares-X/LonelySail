'use strict';
// npm run check: the steps of `check:steps` in package.json, run side by side. Each step only reads the tree, so the
// order there is just how they are listed; the formal assets that several of them read are restored once first.
// Output is held per step and printed whole when it finishes, so parallel logs do not interleave.
const path = require('node:path');
const {execFileSync, spawn} = require('node:child_process');
const {prepareAssets} = require('./prepare-assets.cjs');

const root = path.join(__dirname, '..');
let steps = require('../package.json').scripts['check:steps'].split(' && ');
// A pull request in CI names its base (CHECK_BASE). The WebGL2 compile check is then left out when none of its inputs
// changed: its result is the base's, which passed on release/next, where every push runs it in full.
const base = process.env.CHECK_BASE;
if (base) {
  const changed = execFileSync('git', ['diff', '--name-only', base, 'HEAD'], {cwd:root, encoding:'utf8'}).split('\n').filter(Boolean);
  if (!require('./wgsl-glsl.cjs').affectsGlsl(changed)) {
    steps = steps.filter(step => step !== 'node tools/wgsl-glsl.cjs');
    console.log('跳过 WGSL→GLSL 编译检查：本 PR 没有改动它的任何输入（见 tools/wgsl-glsl.cjs 的 inputs），结果与基准相同。');
  }
}

function run(command) {
  const started = Date.now();
  return new Promise(resolve => {
    const child = spawn(command, {cwd:root, shell:true, stdio:['ignore', 'pipe', 'pipe']});
    let output = '';
    child.stdout.on('data', chunk => { output += chunk; });
    child.stderr.on('data', chunk => { output += chunk; });
    child.on('close', code => {
      const seconds = ((Date.now() - started) / 1000).toFixed(1);
      console.log(`\n${code === 0 ? '通过' : '失败'}（${seconds} 秒）${command.length > 100 ? command.slice(0, 100) + '…' : command}`);
      if (output.trim()) console.log(output.trimEnd());
      resolve(code === 0);
    });
  });
}

(async () => {
  await prepareAssets(root);
  const passed = await Promise.all(steps.map(run));
  const failed = passed.filter(ok => !ok).length;
  console.log(`\n检查通过 ${steps.length - failed} 项，失败 ${failed} 项。`);
  process.exitCode = failed ? 1 : 0;
})();
