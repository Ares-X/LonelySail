'use strict';
// Who may use a device's GPU. Measuring time needs it alone: acquireGpuLock. Everything else (smokes, playtests,
// screenshots, recordings) shares it: acquireGpuSlot, up to `capacity` browsers at once. Each device has its own:
// this Mac ('mac') and every LAN test-lab device ('razer', 'iphone', …).
// The lock is a directory holding owner.json, stale when the owner is gone. Only hand-made locks without an owner
// expire after 20 minutes. A slot is a file in <lock>-slots named after its process, holding its browser count.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {randomUUID} = require('node:crypto');

const staleMs = 20 * 60 * 1000;
const capacity = 6;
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

const alive = pid => { try { process.kill(pid, 0); return true; } catch (error) { return error.code !== 'ESRCH'; } };

// Browsers now sharing the device. Slots of processes that are gone are cleared.
function browsersRunning(device) {
  const dir = lockDir(device) + '-slots';
  let sum = 0;
  for (const name of fs.existsSync(dir) ? fs.readdirSync(dir) : []) {
    const file = path.join(dir, name);
    if (!alive(+name.split('-')[0])) fs.rmSync(file, {force:true});
    else try { sum += JSON.parse(fs.readFileSync(file, 'utf8')).browsers; } catch { sum++; }
  }
  return sum;
}

// Takes the device for this process alone without waiting, or returns null when anyone else is using it.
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
  // Checked after taking the directory, as a slot checks the directory after adding itself: one of the two backs off.
  if (browsersRunning(device)) { release(); return null; }
  return {touch, release};
}

// Joins the jobs sharing the device without waiting, or returns null when someone is timing or it is full.
function tryGpuSlot(label, browsers = 1, device = 'mac') {
  const lock = lockDir(device), dir = lock + '-slots', file = path.join(dir, `${process.pid}-${randomUUID()}`);
  const timing = () => fs.existsSync(lock) && !stale(lock);
  const running = browsersRunning(device);
  if (timing() || running && running + browsers > capacity) return null;
  fs.mkdirSync(dir, {recursive:true});
  fs.writeFileSync(file, JSON.stringify({label, browsers, since:new Date().toISOString()}));
  const release = () => { fs.rmSync(file, {force:true}); process.off('exit', release); };
  process.on('exit', release);
  if (timing()) { release(); return null; }
  return {touch(){}, release};
}

// Whoever has waited longest goes first: a job that frees the lock and wants it back queues behind the others.
// Every waiter holds a file named after its start time and process; those of processes that are gone are cleared.
function firstInLine(queue, ticket) {
  for (const name of fs.readdirSync(queue).sort()) {
    if (name === ticket) return true;
    if (alive(+name.split('-')[1])) return false;
    fs.rmSync(path.join(queue, name), {force:true});
  }
  return true;
}

// Blocks until take() succeeds. label names the session or tool in the queue and in the wait message.
function wait(label, device, onSignal, take) {
  const queue = lockDir(device) + '-queue', ticket = `${Date.now()}-${process.pid}`;
  fs.mkdirSync(queue, {recursive:true});
  fs.writeFileSync(path.join(queue, ticket), label);
  let told = false, held;
  while (!(held = firstInLine(queue, ticket) && take())) {
    if (!told) {
      const owner = path.join(lockDir(device), 'owner.json');
      console.log(`GPU（${device}）${fs.existsSync(owner) ? '正在计时 ' + fs.readFileSync(owner, 'utf8') : `共用中，${browsersRunning(device)}/${capacity} 个浏览器`}，等待。`);
    }
    told = true;
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 5000);
  }
  fs.rmSync(path.join(queue, ticket), {force:true});
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, onSignal);
  return held;
}

const exit = () => process.exit(1);
// For measuring time: waits until the device is ours alone.
const acquireGpuLock = (label, device = 'mac', onSignal = exit) => wait(label, device, onSignal, () => tryGpuLock(label, device));
// For everything else: waits for room for this many browsers beside the others.
const acquireGpuSlot = (label, browsers = 1, device = 'mac', onSignal = exit) => wait(label, device, onSignal, () => tryGpuSlot(label, browsers, device));

module.exports = {acquireGpuLock, acquireGpuSlot, tryGpuLock, tryGpuSlot};
