'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, spawn } = require('node:child_process');

// These two review tools also exercise the game without producing a gallery.
const reviews = new Set(['capture-scene-review.cjs', 'light-cycle-review.cjs']);
const args = process.argv.slice(2);
const changedOnly = args.includes('--changed');
const requested = args.filter(arg => !arg.startsWith('--'));
const filters = requested.flatMap(arg => arg.split(/[\s,]+/).filter(Boolean));
const matches = name => !filters.length || filters.some(filter => name.includes(filter));
const root = path.join(__dirname, '..');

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

const available = !changedOnly || requested.length ? fs.readdirSync(__dirname)
  .filter(name => name !== 'run-all-smoke.cjs' && (/-(smoke|check)\.cjs$/.test(name) || reviews.has(name))) : [];
const unknown = filters.filter(filter => !available.some(name => name.includes(filter)));
if (requested.length && (!filters.length || unknown.length)) {
  console.error(unknown.length ? '未知的检查筛选名称：' + unknown.join('、') : '检查筛选项不能为空。');
  process.exit(2);
}

let runs;
if (changedOnly) {
  const {run, skipped} = require('./smoke-selection.cjs').pickSmokes(changedFiles(), matches, file => fs.existsSync(path.join(root, file)));
  runs = run.map(({name, group}) => ({name:name + '-smoke.cjs', group}));
  for (const {name} of runs) {
    if (!fs.existsSync(path.join(__dirname, name))) throw Error('Missing selected smoke script: ' + name);
  }
  if (skipped.length) console.log(`其余用例需另跑；正式发布矩阵会运行其中已登记的用例：${skipped.join('、')}`);
  if (!runs.length) {
    console.log(filters.length ? '未运行：指定的冒烟不适用于这些改动。' : '这些改动没有对应的浏览器冒烟。');
    process.exit(0);
  }
} else {
  runs = available.filter(matches).sort().map(name => ({name}));
  if (!runs.length) {
    console.error('没有匹配的检查。');
    process.exit(2);
  }
}

if (args.includes('--list')) {
  for (const {name, group} of runs) console.log(group ? `${name}（${group}）` : name);
  process.exit(0);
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
// Wiki only needs its own build and a DOM/media browser, never the game or GPU lock. The few smokes picked for a
// change run side by side under one hold of the lock, as release:verify runs its matrix; `npm test` runs one at a time.
const active = new Set(), pending = [];
let gpu = null, deadline, interrupted;
function interrupt(signal) {
  interrupted = signal;
  for (const child of active) child.kill('SIGKILL');
}
if (changedOnly && runs.some(({name}) => name !== 'wiki-smoke.cjs')) {
  gpu = require('./gpu-lock.cjs').acquireGpuSlot('smoke:changed ' + path.basename(root),
    runs.filter(({name}) => name !== 'wiki-smoke.cjs').length, 'mac', interrupt);
  // Ten minutes of holding the lock, build included. Waiting for another session's turn is not ours to count.
  deadline = Date.now() + 10 * 60 * 1000;
  execFileSync(process.execPath, [path.join(__dirname, 'build-game.cjs')], {cwd:root, stdio:'inherit'});
}
const heartbeat = gpu && setInterval(gpu.touch, 60000);

function runSmoke({name, group}) {
  const args = [path.join(__dirname, name)];
  if (reviews.has(name)) args.push('--check');
  const label = group ? `${name} ${group}` : name;
  const log = path.join(logDir, [name, group].filter(Boolean).join('.') + '.log');
  const fd = fs.openSync(log, 'w');
  const started = Date.now();
  const limit = gpu ? Math.max(1000, Math.min(timeout, deadline - started)) : timeout;
  return new Promise(resolve => {
    const env = {...process.env};
    if (group) env.SMOKE_GROUP = group;
    if (gpu) env.SMOKE_BROWSER_IPC = '1';
    const stdio = ['ignore', fd, fd];
    if (gpu) stdio.push('ipc');
    const child = spawn(process.execPath, args, {stdio, env});
    active.add(child);
    const retire = gpu && require('./smoke-browser.cjs').superviseBrowsers(child);
    // A child may ignore SIGTERM.
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; child.kill('SIGKILL'); }, limit);
    child.on('close', async (code, signal) => {
      clearTimeout(timer);
      active.delete(child);
      fs.closeSync(fd);
      let blocked = false;
      if (retire) {
        const browsers = await retire();
        const done = Promise.all(browsers.map(b => b.done));
        pending.push(done);
        let alarm;
        // eslint-disable-next-line no-restricted-syntax -- Deadline to report a stalled cleanup. Only 'done' releases the lock.
        await Promise.race([done, new Promise(resolve => {alarm = setTimeout(resolve, 5000);})]);
        clearTimeout(alarm);
        for (const browser of browsers) if (!browser.cleaned()) {
          blocked = true;
          console.error('等待测试浏览器退出及配置清理，继续持有 GPU 锁。',browser.pid,browser.profile);
        }
      }
      const seconds = ((Date.now() - started) / 1000).toFixed(1);
      if (code === 0 && !blocked && !interrupted && !timedOut) {
        console.log(`${label.padEnd(38)}通过（${seconds} 秒）`);
        fs.unlinkSync(log);
        return resolve(true);
      }
      const reason = interrupted || (blocked ? '浏览器清理受阻' : timedOut ? 'ETIMEDOUT' : signal || `退出码 ${code}`);
      console.log(`${label.padEnd(38)}失败（${seconds} 秒）`);
      console.error(`${label} 失败（${seconds} 秒，${reason}）\n${log}`);
      console.error(fs.readFileSync(log, 'utf8').trimEnd().split('\n').slice(-25).join('\n'));
      resolve(false);
    });
  });
}

(async () => {
  console.log(`运行 ${runs.length} 项本地检查。`);
  const queue = [...runs], results = [];
  await Promise.all(Array.from({length:changedOnly ? runs.length : 1}, async () => {
    for (let run; (run = queue.shift());) results.push(await runSmoke(run));
  }));
  const failures = results.filter(passed => !passed).length;
  if (failures === 0) fs.rmdirSync(logDir);
  console.log(`通过 ${runs.length - failures} 项，失败 ${failures} 项。`);
  process.exitCode = failures || interrupted ? 1 : 0;
  await Promise.all(pending);
  if (heartbeat) clearInterval(heartbeat);
  gpu?.release();
})();
