'use strict';

// Compares this tree with another commit of the WebGPU renderer on one frozen frame: are the canvas and
// the scene target the same values, and what does a frame cost on each. For changes that must not alter
// the picture — pass structure, scheduling, resource use.
//   node tools/webgpu/ab.cjs [--ref=<commit>] [--scenes=calm,storm] [--sizes=1280x720,2560x1440] [--quality=high]
//     [--settle=90] [--pairs=16] [--frames=20]
// --ref defaults to the merge base with origin/migrate/webgpu. Results are printed; nothing is written.
const fs = require('node:fs'), path = require('node:path');
const {execFileSync} = require('node:child_process');
const {launchBrowser} = require('../browser.cjs');
const {acquireGpuLock} = require('../gpu-lock.cjs');
const {qaGamePath} = require('../qa-build.cjs');
const {webgpuArgs} = require('./run.cjs');
const {open, installMigration, finishCoastWork, settle, installTimer, installMigrationGpuTimer, digest, captureMigration, fetchGrab, median} = require('./compare.cjs');

const root = path.resolve(__dirname, '../..');
const option = (name, fallback) => { const arg = process.argv.find(arg => arg.startsWith('--' + name + '=')); return arg ? arg.slice(name.length + 3) : fallback; };
const git = (args, cwd = root) => execFileSync('git', args, {cwd}).toString().trim();

// The reference commit's diagnostic build, from a detached worktree under output/.
function referenceGame(commit) {
  const dir = path.join(root, 'output/webgpu/ab-ref');
  if (!fs.existsSync(path.join(dir, 'src'))) {
    fs.mkdirSync(path.dirname(dir), {recursive:true});
    git(['worktree', 'add', '--detach', dir, commit]);
    fs.symlinkSync(fs.realpathSync(path.join(root, 'node_modules')), path.join(dir, 'node_modules'));
  } else if (git(['rev-parse', 'HEAD'], dir) !== commit) git(['checkout', '--detach', commit], dir);
  return require(path.join(dir, 'tools/qa-build.cjs')).qaGamePath();
}
function differing(a, b) {
  let count = 0, max = 0;
  for (let i = 0; i < a.data.length; i++) if (a.data[i] !== b.data[i]) { count++; max = Math.max(max, Math.abs(a.data[i] - b.data[i])); }
  return {differingValues:count, maxDifference:max};
}

async function main() {
  const commit = git(['rev-parse', option('ref', git(['merge-base', 'HEAD', 'origin/migrate/webgpu']))]);
  const sceneNames = option('scenes', 'calm,storm').split(','), sizes = option('sizes', '1280x720,2560x1440').split(',').map(s => s.split('x').map(Number));
  const quality = {high:1, medium:.9, low:.7}[option('quality', 'high')], settleFrames = +option('settle', 90);
  const pairs = +option('pairs', 16), frames = +option('frames', 20);
  const files = [referenceGame(commit), qaGamePath()];
  const lock = acquireGpuLock('webgpu-ab');
  const browser = await launchBrowser({args:webgpuArgs()});
  console.log('reference', commit.slice(0, 7), ' variant', git(['rev-parse', '--short', 'HEAD']) + (git(['status', '--porcelain', 'src']) ? '+changes' : ''));
  try {
    for (const scene of sceneNames) for (const [width, height] of sizes) {
      lock.touch();
      const label = `${scene}-${width}x${height}`, sides = [];
      for (const file of files) sides.push(await open(browser, file, scene, quality, width, height, installMigration));
      for (const {page} of sides) {
        await page.evaluate(finishCoastWork);
        await page.evaluate(settle, settleFrames);
        await page.evaluate(finishCoastWork);
      }
      const states = [];
      for (const {page} of sides) states.push(JSON.stringify(await page.evaluate(digest)));
      const grabs = [];
      for (const {page} of sides) {
        await page.evaluate(captureMigration);
        grabs.push({canvas:await fetchGrab(page, 'canvas'), scene:await fetchGrab(page, 'scene')});
      }
      console.log(label.padEnd(24), states[0] === states[1] ? 'same frame' : 'NOT the same frame',
        ' canvas', JSON.stringify(differing(grabs[0].canvas, grabs[1].canvas)), ' scene', JSON.stringify(differing(grabs[0].scene, grabs[1].scene)));
      for (const {page} of sides) { await page.evaluate(installTimer); await page.evaluate(installMigrationGpuTimer); }
      const wall = [[], []], gpu = [[], []];
      for (let i = 0; i < pairs; i++) {
        // ABBA order cancels a steady drift within each two pairs.
        for (const side of i % 4 === 0 || i % 4 === 3 ? [0, 1] : [1, 0]) {
          wall[side].push(await sides[side].page.evaluate(n => window.__time(n), frames));
          gpu[side].push((await sides[side].page.evaluate(n => window.__gpuTime(n), frames)).ms);
        }
        lock.touch();
      }
      // Other sessions load this GPU. Keep a pair only when its reference batch is near the fastest seen.
      for (const [name, [a, b]] of [['wall', wall], ['GPU ', gpu]]) {
        const fastest = Math.min(...a), kept = a.map((ms, i) => [ms, b[i]]).filter(([ms]) => ms <= fastest * 1.06);
        console.log(label.padEnd(24), name, `reference ${median(kept.map(p => p[0])).toFixed(2)} ms  variant ${median(kept.map(p => p[1])).toFixed(2)} ms  ×${median(kept.map(p => p[1] / p[0])).toFixed(3)}`,
          ` (${kept.length}/${pairs} quiet pairs; all pairs ×${median(a.map((ms, i) => b[i] / ms)).toFixed(3)})`);
      }
      const faults = [];
      for (const {page, errors} of sides) faults.push(...await page.evaluate(() => window.__faults), ...errors);
      if (faults.length) console.log(label, 'faults:', faults.slice(0, 6).join('\n'));
      for (const {context} of sides) await context.close();
    }
  } finally { await browser.close(); lock.release(); }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
