// Run every smoke and check tool in this directory one after another, so the GPU and
// the audio clock serve a single browser at a time. Each tool's output goes to a log;
// the summary names the failures and the process exits non-zero when any tool failed.
//
//   npm test                       everything
//   node tools/run-all-smoke.cjs fish market      only the tools whose name contains a word
'use strict';
const { readdirSync, mkdirSync, createWriteStream, readFileSync, statSync, existsSync } = require('node:fs');
const { spawn } = require('node:child_process');
const os = require('node:os');
const path = require('node:path');

const root = path.join(__dirname, '..');
const toolsDir = __dirname;
const isTool = name => /-(smoke|check)\.cjs$/.test(name) || name === 'check-crew-return.cjs';
const words = process.argv.slice(2);
const tools = readdirSync(toolsDir).filter(name => name.endsWith('.cjs') && isTool(name) && name !== 'run-all-smoke.cjs')
  .filter(name => !words.length || words.some(word => name.includes(word))).sort();
if (!tools.length) { console.error('没有匹配的工具。'); process.exit(2); }

// The tools take the Playwright package from PLAYWRIGHT_PATH and default to "playwright".
// Resolve what this checkout installed before handing over.
if (!process.env.PLAYWRIGHT_PATH) {
  for (const name of ['playwright', 'playwright-core']) {
    try { process.env.PLAYWRIGHT_PATH = require.resolve(name, { paths: [root] }); break; } catch {}
  }
}
if (!process.env.PLAYWRIGHT_PATH) {
  console.error('没有找到 Playwright。先运行 npm install，或用 PLAYWRIGHT_PATH 指定它的包路径。');
  process.exit(2);
}

const timeoutMs = Number(process.env.SMOKE_TIMEOUT_MS) || 15 * 60 * 1000;
const logDir = path.join(os.tmpdir(), 'lonely-sail-smoke');
mkdirSync(logDir, { recursive: true });

function run(name) {
  return new Promise(resolve => {
    const started = Date.now();
    const log = path.join(logDir, name.replace(/\.cjs$/, '') + '.log');
    const out = createWriteStream(log);
    const child = spawn(process.execPath, [path.join(toolsDir, name)], { env: process.env, stdio: ['ignore', 'pipe', 'pipe'] });
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; child.kill('SIGKILL'); }, timeoutMs);
    child.stdout.pipe(out, { end: false }); child.stderr.pipe(out, { end: false });
    child.on('close', code => {
      clearTimeout(timer);
      out.end(() => resolve({ name, code: timedOut ? 'timeout' : code, seconds: Math.round((Date.now() - started) / 1000), log }));
    });
  });
}

(async () => {
  console.log(`Playwright: ${path.relative(root, process.env.PLAYWRIGHT_PATH) || process.env.PLAYWRIGHT_PATH}`);
  console.log(`源码: ${statSync(path.join(root, 'lone_sail_v2.html')).size.toLocaleString('en-US')} 字节 · ${tools.length} 个工具\n`);
  const results = [];
  for (const name of tools) {
    process.stdout.write(name.padEnd(36));
    const result = await run(name);
    results.push(result);
    console.log(result.code === 0 ? `通过 (${result.seconds}s)` : `失败 rc=${result.code} (${result.seconds}s)`);
  }
  const failed = results.filter(r => r.code !== 0);
  console.log(`\n${results.length} 个工具，${results.length - failed.length} 个通过，${failed.length} 个失败。`);
  for (const { name, code, log } of failed) {
    console.log(`\n--- ${name} rc=${code} · ${log}`);
    if (existsSync(log)) console.log(readFileSync(log, 'utf8').trimEnd().split('\n').slice(-25).join('\n'));
  }
  process.exitCode = failed.length ? 1 : 0;
})();
