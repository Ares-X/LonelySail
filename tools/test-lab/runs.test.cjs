'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {createRun, nextPass, start, settle, expire, cancel, complete, offlineMs} = require('./runs.cjs');

const run = (id = 'r1') => createRun({id, devices:['razer', 'iphone'], scenarios:['calm', 'storm'], backends:['webgpu', 'webgl2'],
  seconds:10, build:null, now:0});

test('each device runs one pass at a time, in order, while other devices run in parallel', () => {
  const r = run();
  assert.equal(r.passes.length, 8);
  const a = nextPass([r], 'razer'), b = nextPass([r], 'iphone');
  assert.deepEqual([a.run.passes[a.index].device, b.run.passes[b.index].device], ['razer', 'iphone']);
  start(a.run.passes[a.index], 0);
  assert.equal(nextPass([r], 'razer'), null);
  settle(a.run.passes[a.index], 'pass', {}, 1);
  const c = nextPass([r], 'razer');
  assert.deepEqual([c.run.passes[c.index].scenario, c.run.passes[c.index].backend], ['calm', 'webgl2']);
});

test('a pass that never reports times out, and a silent device goes offline; neither counts as success', () => {
  const r = run(), seen = new Map([['razer', 0], ['iphone', 0]]);
  const a = nextPass([r], 'razer');
  start(a.run.passes[a.index], 0);
  seen.set('razer', 1e6);
  expire([r], seen, 1e6);
  assert.equal(a.run.passes[a.index].status, 'timeout');
  assert.ok(r.passes.filter(p => p.device === 'iphone').every(p => p.status === 'offline'));
  assert.ok(r.passes.filter(p => p.device === 'razer' && p !== a.run.passes[a.index]).every(p => p.status === 'queued'));
  assert.ok(!complete(r));
});

test('a late report cannot overwrite a timeout or cancellation', () => {
  const r = run(), seen = new Map([['razer', 0], ['iphone', 0]]);
  const pass = r.passes[0];
  start(pass, 0);
  assert.equal(cancel(r, 5).length, 8);
  assert.equal(settle(pass, 'pass', {}, 6), false);
  assert.equal(pass.status, 'cancelled');
  assert.equal(expire([r], seen, offlineMs * 10).length, 0);
  assert.ok(complete(r));
});
