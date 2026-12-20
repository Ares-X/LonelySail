'use strict';
const {test, after} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {spawnSync} = require('node:child_process');
const {tryGpuLock, tryGpuSlot} = require('./gpu-lock.cjs');

const device = 'test-' + process.pid;
const base = (process.platform === 'win32' ? require('node:os').tmpdir() : '/tmp') + '/lonelysail-gpu-' + device;
after(() => { for (const end of ['', '-slots']) fs.rmSync(base + end, {recursive:true, force:true}); });

test('ordinary browser jobs run side by side up to the limit, and timing gets the device alone', () => {
  const a = tryGpuSlot('smoke', 3, device), b = tryGpuSlot('smoke', 3, device);
  assert.ok(a && b);
  assert.equal(tryGpuSlot('recording', 1, device), null);
  assert.equal(tryGpuLock('timing', device), null);
  a.release();
  const c = tryGpuSlot('recording', 1, device);
  assert.ok(c);
  assert.equal(tryGpuLock('timing', device), null);
  b.release(); c.release();

  const timing = tryGpuLock('timing', device);
  assert.ok(timing);
  assert.equal(tryGpuSlot('smoke', 1, device), null);
  timing.release();
  const large = tryGpuSlot('more than the limit, alone', 9, device);
  assert.ok(large);
  large.release();
});

test('a job that was killed frees its place', () => {
  const gone = spawnSync(process.execPath, ['-e', '']).pid;
  fs.mkdirSync(base + '-slots', {recursive:true});
  fs.writeFileSync(`${base}-slots/${gone}-x`, '{"browsers":6}');
  const timing = tryGpuLock('timing', device);
  assert.ok(timing);
  timing.release();
});
