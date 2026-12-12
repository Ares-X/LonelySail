'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {fixedRender, renderMismatch, createRun, nextPass, start, settle, expire, cancel, complete, offlineMs} = require('./runs.cjs');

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

test('fixed resolution defaults to high, and invalid sizes or presets cannot queue', () => {
  assert.equal(fixedRender(undefined, undefined), undefined);
  assert.deepEqual(fixedRender(undefined, '3840x2160'), {profile:'high', scale:1, size:[3840, 2160]});
  assert.deepEqual(fixedRender('medium'), {profile:'medium', scale:.9});
  assert.throws(() => fixedRender('auto'), /quality/);
  assert.throws(() => fixedRender('high', '3840x0'), /dimensions/);
  assert.throws(() => fixedRender('high', '4K'), /WIDTHxHEIGHT/);
});

test('a fixed run detects lower targets and any drawn frame using other settings', () => {
  const request = fixedRender('high', '2560x1440');
  const render = {quality:'manual:1', profile:'high', canvas:[2560, 1440], targets:[2560, 1440]};
  const sampled = {draws:1, width:2560, height:1440, quality:'manual:1'};
  assert.deepEqual(renderMismatch(undefined, undefined, []), []);
  assert.deepEqual(renderMismatch(request, render, [sampled]), []);
  assert.match(renderMismatch(request, {...render, targets:[1280, 720]}, [sampled])[0], /targets were 1280×720/);
  assert.match(renderMismatch(request, render, [sampled, {...sampled, width:1280}])[0], /during frame capture/);
  assert.match(renderMismatch(request, {...render, profile:'low'}, [sampled])[0], /manual:1 \/ low/);
  assert.match(renderMismatch(request, undefined, [])[0], /not reported/);
});
