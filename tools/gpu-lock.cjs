'use strict';
// One browser/GPU job at a time on this Mac. The lock is a directory holding owner.json.
// A lock is stale when its owner pid is gone or nothing touched it for 20 minutes (hand-made locks have no owner).
const fs = require('node:fs');
const path = require('node:path');

const dir = '/tmp/lonelysail-gpu-quiet';
const staleMs = 20 * 60 * 1000;

function stale() {
  const stat = fs.statSync(dir, {throwIfNoEntry:false});
  if (!stat) return false;
  let owner;
  try { owner = JSON.parse(fs.readFileSync(path.join(dir, 'owner.json'), 'utf8')); } catch {}
  if (owner) try { process.kill(owner.pid, 0); } catch (error) { if (error.code === 'ESRCH') return true; }
  return Date.now() - stat.mtimeMs > staleMs;
}

// Blocks until the lock is ours. label names the session or tool in owner.json and in the wait message.
function acquireGpuLock(label) {
  let told = false;
  for (;;) {
    try {
      fs.mkdirSync(dir);
      fs.writeFileSync(path.join(dir, 'owner.json'), JSON.stringify({label, pid:process.pid, since:new Date().toISOString()}));
      break;
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
      if (stale()) { fs.rmSync(dir, {recursive:true, force:true}); continue; }
      if (!told) console.log(`GPU 被占用（${fs.existsSync(path.join(dir, 'owner.json')) ? fs.readFileSync(path.join(dir, 'owner.json'), 'utf8') : '手动创建'}），等待。`);
      told = true;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 5000);
    }
  }
  const touch = () => fs.utimesSync(dir, new Date(), new Date());
  const release = () => fs.rmSync(dir, {recursive:true, force:true});
  process.on('exit', release);
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => process.exit(1));
  return {touch, release};
}

module.exports = {acquireGpuLock};
