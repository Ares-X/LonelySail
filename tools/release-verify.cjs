// The release matrix on this machine's GPU: every job the CI selector picks for main, several at a time.
// Usage: npm run release:verify [<sha>] [-- --workers=4]. With a sha, the result is recorded on that commit.
'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {execFileSync, spawn} = require('node:child_process');

const root = path.join(__dirname, '..');
const quiet = '/tmp/lonelysail-gpu-quiet';
const context = 'Release matrix (local)';
const workers = Number(process.argv.find(arg => arg.startsWith('--workers='))?.slice(10) || 4);
const wanted = process.argv.slice(2).find(arg => !arg.startsWith('--'));
const run = (command, args, options) => execFileSync(command, args, {cwd:root, encoding:'utf8', ...options});

const sha = run('git', ['rev-parse', 'HEAD']).trim();
if (wanted && (run('git', ['rev-parse', wanted + '^{commit}']).trim() !== sha || run('git', ['status', '--porcelain']).trim())) {
  console.error(`只能为当前检出且没有改动的提交记录结果。先 git checkout ${wanted}。`);
  process.exit(2);
}
const jobs = JSON.parse(run(process.execPath, ['.github/ci/select-gameplay.cjs', 'main'], {input:''})).include;

function runScript(name, group, log) {
  return new Promise(resolve => {
    const child = spawn(process.execPath, [path.join(__dirname, name + '-smoke.cjs')], {
      cwd:root, stdio:['ignore', log, log], timeout:15 * 60 * 1000, killSignal:'SIGKILL',
      env:{...process.env, PLAYWRIGHT_PATH:require.resolve('playwright-core'), SMOKE:name, SMOKE_GROUP:group || ''}
    });
    child.on('close', code => resolve(code === 0));
  });
}

async function main() {
  // The marker keeps other sessions' GPU work and timing off the machine while this runs.
  for (;;) {
    try { fs.mkdirSync(quiet); break; } catch {
      if (Date.now() - fs.statSync(quiet).mtimeMs > 30 * 60 * 1000) fs.rmdirSync(quiet);
      else await new Promise(resolve => setTimeout(resolve, 15000));
    }
  }
  const heartbeat = setInterval(() => fs.utimesSync(quiet, new Date(), new Date()), 60000);
  const logs = fs.mkdtempSync(path.join(os.tmpdir(), 'lonelysail-release-'));
  const failed = [];
  const started = Date.now();
  try {
    run(process.execPath, ['tools/build-game.cjs'], {stdio:'inherit'});
    const queue = [...jobs];
    await Promise.all(Array.from({length:workers}, async () => {
      for (let job; (job = queue.shift());) {
        const file = path.join(logs, job.label.replace(/\W+/g, '-') + '.log');
        const log = fs.openSync(file, 'w');
        const from = Date.now();
        let passed = true;
        for (const name of job.check.split(' ')) passed = passed && await runScript(name, job.group, log);
        fs.closeSync(log);
        if (!passed) failed.push(job.label);
        console.log(`${passed ? '通过' : '失败'} ${Math.round((Date.now() - from) / 1000)} 秒 ${job.label}${passed ? '' : ' ' + file}`);
      }
    }));
  } finally {
    clearInterval(heartbeat);
    fs.rmdirSync(quiet);
  }
  const summary = `${jobs.length - failed.length}/${jobs.length} 通过，${Math.round((Date.now() - started) / 1000)} 秒，${workers} 并行`;
  console.log(summary);
  if (wanted) {
    run('gh', ['api', `repos/{owner}/{repo}/statuses/${sha}`, '-f', 'state=' + (failed.length ? 'failure' : 'success'),
      '-f', 'context=' + context, '-f', 'description=' + summary], {stdio:'ignore'});
    console.log(`已写入提交状态 ${context}：${sha.slice(0, 7)}`);
  }
  if (!failed.length) fs.rmSync(logs, {recursive:true});
  process.exitCode = failed.length ? 1 : 0;
}

main();
