'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');

// These two review tools also exercise the game without producing a gallery.
const reviews = new Set(['capture-scene-review.cjs', 'light-cycle-review.cjs']);
const args = process.argv.slice(2);
const changedOnly = args.includes('--changed');
const filters = args.filter(arg => !arg.startsWith('--'));
const root = path.join(__dirname, '..');
const deadline = Date.now() + 10 * 60 * 1000;

// Committed, uncommitted and new files since this branch left release/next.
function changedFiles() {
  const git = (...command) => execFileSync('git', command, {cwd:root, encoding:'utf8'});
  const base = (process.env.SMOKE_BASE || git('merge-base', 'origin/release/next', 'HEAD')).trim();
  const files = (git('diff', '--name-only', '--no-renames', '-z', base) +
    git('ls-files', '--others', '--exclude-standard', '-z')).split('\0').filter(Boolean);
  if (!files.includes('package.json')) return files;
  const before = git('show', base + ':package.json');
  const after = fs.readFileSync(path.join(root, 'package.json'), 'utf8');
  return require('./smoke-selection.cjs').changedCheckPaths(files, before, after);
}

let runs;
if (changedOnly) {
  const {run, skipped} = require('./smoke-selection.cjs').pickSmokes(changedFiles());
  runs = run.map(({name, group}) => ({name:name + '-smoke.cjs', group}))
    .filter(({name}) => !filters.length || filters.some(filter => name.includes(filter)));
  for (const {name} of runs) {
    if (!fs.existsSync(path.join(__dirname, name))) throw Error('Missing selected smoke script: ' + name);
  }
  if (skipped.length) console.log(`其余用例需另跑；正式发布矩阵会运行其中已登记的用例：${skipped.join('、')}`);
  if (!runs.length) {
    console.log('这些改动没有对应的浏览器冒烟。');
    process.exit(0);
  }
  if (args.includes('--list')) {
    for (const {name, group} of runs) console.log(group ? `${name}（${group}）` : name);
    process.exit(0);
  }
} else {
  runs = fs.readdirSync(__dirname)
    .filter(name => name !== 'run-all-smoke.cjs' && (/-(smoke|check)\.cjs$/.test(name) || reviews.has(name)))
    .filter(name => !filters.length || filters.some(word => name.includes(word)))
    .sort().map(name => ({name}));
  if (!runs.length) {
    console.error('没有匹配的检查。');
    process.exit(2);
  }
}

if (!process.env.PLAYWRIGHT_PATH) {
  try {
    process.env.PLAYWRIGHT_PATH = require.resolve('playwright-core');
  } catch {
    console.error('请先运行 npm ci，或通过 PLAYWRIGHT_PATH 指定已安装的 Playwright。');
    process.exit(2);
  }
}

const timeout = Number(process.env.SMOKE_TIMEOUT_MS || 15 * 60 * 1000);
if (!Number.isSafeInteger(timeout) || timeout <= 0) {
  console.error('SMOKE_TIMEOUT_MS 应为正整数毫秒。');
  process.exit(2);
}

const logDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lonely-sail-smoke-'));
let failures = 0;
// Wiki only needs its own build and a DOM/media browser, never the game or GPU lock.
let gpu;

console.log(`运行 ${runs.length} 项本地检查。`);
for (const {name, group} of runs) {
  if (changedOnly && name !== 'wiki-smoke.cjs' && !gpu) {
    gpu = require('./gpu-lock.cjs').acquireGpuLock('smoke:changed ' + path.basename(root));
    execFileSync(process.execPath, [path.join(__dirname, 'build-game.cjs')], {cwd:root, stdio:'inherit'});
  }
  if (gpu) gpu.touch();
  const args = [path.join(__dirname, name)];
  if (reviews.has(name)) args.push('--check');
  const log = path.join(logDir, [name, group].filter(Boolean).join('.') + '.log');
  const fd = fs.openSync(log, 'w');
  const started = Date.now();
  process.stdout.write((group ? `${name} ${group}` : name).padEnd(38));
  let result;
  try {
    // spawnSync waits for exit even after its timeout. A child may ignore SIGTERM.
    result = spawnSync(process.execPath, args, { timeout: gpu ? Math.max(1000, Math.min(timeout, deadline - Date.now())) : timeout, killSignal:'SIGKILL', stdio: ['ignore', fd, fd],
      env: group ? {...process.env, SMOKE_GROUP:group} : process.env });
  } finally {
    fs.closeSync(fd);
  }
  const seconds = ((Date.now() - started) / 1000).toFixed(1);
  if (result.status === 0 && !result.error) {
    console.log(`通过（${seconds} 秒）`);
    fs.unlinkSync(log);
    continue;
  }
  failures++;
  const reason = result.error?.message || result.signal || `退出码 ${result.status}`;
  console.error(`失败（${seconds} 秒，${reason}）\n${log}`);
  console.error(fs.readFileSync(log, 'utf8').trimEnd().split('\n').slice(-25).join('\n'));
}

if (failures === 0) fs.rmdirSync(logDir);
console.log(`通过 ${runs.length - failures} 项，失败 ${failures} 项。`);
process.exitCode = failures ? 1 : 0;
