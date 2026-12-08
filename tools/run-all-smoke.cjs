'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync, spawn } = require('node:child_process');

// These two review tools also exercise the game without producing a gallery.
const reviews = new Set(['capture-scene-review.cjs', 'light-cycle-review.cjs']);
const filters = process.argv.slice(2);
const tools = fs.readdirSync(__dirname)
  .filter(name => name !== 'run-all-smoke.cjs' && (/-(smoke|check)\.cjs$/.test(name) || reviews.has(name)))
  .filter(name => !filters.length || filters.some(word => name.includes(word)))
  .sort();
if (!tools.length) {
  console.error('没有匹配的检查。');
  process.exit(2);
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

const jobs = Number(process.env.SMOKE_JOBS || 1);
if (!Number.isSafeInteger(jobs) || jobs < 1) {
  console.error('SMOKE_JOBS 应为正整数。');
  process.exit(2);
}

const logDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lonely-sail-smoke-'));
let failures = 0;
console.log(`运行 ${tools.length} 项本地检查。`);

function report(name, log, started, result) {
  const seconds = ((Date.now() - started) / 1000).toFixed(1);
  if (result.status === 0 && !result.error) {
    console.log(`${name.padEnd(38)}通过（${seconds} 秒）`);
    fs.unlinkSync(log);
    return;
  }
  failures++;
  const reason = result.error?.message || result.signal || `退出码 ${result.status}`;
  console.error(`${name.padEnd(38)}失败（${seconds} 秒，${reason}）\n${log}`);
  console.error(fs.readFileSync(log, 'utf8').trimEnd().split('\n').slice(-25).join('\n'));
}

function runOne(name) {
  const args = [path.join(__dirname, name)];
  if (reviews.has(name)) args.push('--check');
  const log = path.join(logDir, name + '.log');
  const fd = fs.openSync(log, 'w');
  const started = Date.now();
  return new Promise(resolve => {
    const child = spawn(process.execPath, args, { stdio: ['ignore', fd, fd] });
    let timedOut = false;
    let settled = false;
    let killTimer;
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill('SIGTERM');
      // Like the serial path, do not let a child that ignores SIGTERM block the pool.
      killTimer = setTimeout(() => child.kill('SIGKILL'), 1000);
    }, timeout);
    const done = result => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      clearTimeout(killTimer);
      fs.closeSync(fd);
      resolve({ name, log, started, result });
    };
    child.on('error', error => done({ status: null, error }));
    child.on('close', (status, signal) => {
      const error = timedOut ? new Error(`超过 ${timeout} 毫秒`) : undefined;
      done({ status, signal, error });
    });
  });
}

async function runPool() {
  let next = 0;
  async function worker() {
    while (next < tools.length) {
      const name = tools[next++];
      const outcome = await runOne(name);
      report(outcome.name, outcome.log, outcome.started, outcome.result);
    }
  }
  await Promise.all(Array.from({ length: Math.min(jobs, tools.length) }, worker));
}

if (jobs > 1) {
  runPool().then(finish).catch(error => {
    console.error(error);
    process.exitCode = 1;
  });
} else {
for (const name of tools) {
  const args = [path.join(__dirname, name)];
  if (reviews.has(name)) args.push('--check');
  const log = path.join(logDir, name + '.log');
  const fd = fs.openSync(log, 'w');
  const started = Date.now();
  process.stdout.write(name.padEnd(38));
  let result;
  try {
    // spawnSync waits for exit even after its timeout. A child may ignore SIGTERM.
    result = spawnSync(process.execPath, args, { timeout, killSignal:'SIGKILL', stdio: ['ignore', fd, fd] });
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
finish();
}

function finish() {
  if (failures === 0) fs.rmdirSync(logDir);
  console.log(`通过 ${tools.length - failures} 项，失败 ${failures} 项。`);
  process.exitCode = failures ? 1 : 0;
}
