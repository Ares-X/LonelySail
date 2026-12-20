'use strict';
// One browser/GPU job at a time per device. Each device has its own lock: this Mac ('mac') and every LAN test-lab
// device ('razer', 'iphone', …) can run in parallel, but two jobs never share one GPU. A lock is a directory holding
// owner.json. It is stale when the owner is gone. Only hand-made locks without an owner expire after 20 minutes.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {randomUUID} = require('node:crypto');

const staleMs = 20 * 60 * 1000;
const tmp = process.platform === 'win32' ? os.tmpdir() : '/tmp';
const lockDir = device => path.join(tmp, device === 'mac' ? 'lonelysail-gpu-quiet' : 'lonelysail-gpu-' + device.replace(/[^\w.-]/g, '_'));

function stale(dir) {
  const stat = fs.statSync(dir, {throwIfNoEntry:false});
  if (!stat) return false;
  let owner;
  try { owner = JSON.parse(fs.readFileSync(path.join(dir, 'owner.json'), 'utf8')); } catch {}
  if (owner) {
    try { process.kill(owner.pid, 0); } catch (error) { return error.code === 'ESRCH'; }
    return false;
  }
  return Date.now() - stat.mtimeMs > staleMs;
}

// Takes the device's lock without waiting, or returns null with the current owner's description.
function tryGpuLock(label, device = 'mac') {
  const dir = lockDir(device), token = randomUUID();
  try {
    fs.mkdirSync(dir);
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    if (!stale(dir)) return null;
    fs.rmSync(dir, {recursive:true, force:true});
    return tryGpuLock(label, device);
  }
  fs.writeFileSync(path.join(dir, 'owner.json'), JSON.stringify({label, device, pid:process.pid, token, since:new Date().toISOString()}));
  const owned = () => { try { return JSON.parse(fs.readFileSync(path.join(dir, 'owner.json'), 'utf8')).token === token; } catch { return false; } };
  const touch = () => { if (owned()) fs.utimesSync(dir, new Date(), new Date()); };
  const release = () => { if (owned()) fs.rmSync(dir, {recursive:true, force:true}); process.off('exit', release); };
  process.on('exit', release);
  return {touch, release};
}

// Whoever has waited longest goes first: a job that frees the lock and wants it back queues behind the others.
// Every waiter holds a file named after its start time and process; those of processes that are gone are cleared.
function firstInLine(queue, ticket) {
  for (const name of fs.readdirSync(queue).sort()) {
    if (name === ticket) return true;
    try { process.kill(+name.split('-')[1], 0); return false; } catch (error) {
      if (error.code !== 'ESRCH') return false;
      fs.rmSync(path.join(queue, name), {force:true});
    }
  }
  return true;
}

// Blocks until the lock is ours. label names the session or tool in owner.json and in the wait message.
function acquireGpuLock(label, device = 'mac', onSignal = () => process.exit(1)) {
  const queue = lockDir(device) + '-queue', ticket = `${Date.now()}-${process.pid}`;
  fs.mkdirSync(queue, {recursive:true});
  fs.writeFileSync(path.join(queue, ticket), label);
  let told = false, lock;
  while (!(lock = firstInLine(queue, ticket) && tryGpuLock(label, device))) {
    if (!told) {
      const owner = path.join(lockDir(device), 'owner.json');
      console.log(`GPU（${device}）被占用（${fs.existsSync(owner) ? fs.readFileSync(owner, 'utf8') : '手动创建'}），等待。`);
    }
    told = true;
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 5000);
  }
  fs.rmSync(path.join(queue, ticket), {force:true});
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, onSignal);
  return lock;
}

module.exports = {acquireGpuLock, tryGpuLock};
