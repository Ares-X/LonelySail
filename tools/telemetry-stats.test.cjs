'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
const {pathToFileURL} = require('node:url');

const load = () => import(pathToFileURL(path.join(__dirname, '..', 'src', 'diagnostics', 'stats.js')).href);

test('percentiles use the nearest rank', async () => {
  const {percentile} = await load();
  const hundred = Float32Array.from({length:100}, (_, i) => i + 1);
  assert.equal(percentile(hundred, 100, .5), 50);
  assert.equal(percentile(hundred, 100, .95), 95);
  assert.equal(percentile(hundred, 100, .99), 99);
  assert.equal(percentile(Float32Array.of(7), 1, .99), 7);
  assert.equal(percentile(hundred, 0, .5), null);
});

test('a ring keeps the newest samples across wrap-around and cuts the window by time', async () => {
  const {Ring, summarize} = await load();
  const ring = new Ring(4);
  for (let i = 1; i <= 6; i++) ring.push(i * 1000, i);
  assert.equal(ring.size, 4);
  const all = summarize(ring, 0);
  assert.equal(all.count, 4);
  assert.equal(all.max, 6);
  assert.equal(all.p50, 4);   // 3 4 5 6: the second of four
  assert.equal(summarize(ring, 5000).count, 2);
  assert.equal(summarize(ring, 7000).count, 0);
  ring.clear();
  assert.equal(summarize(ring, 0).count, 0);
});

test('an empty window has no figures, only zero counts', async () => {
  const {Ring, summarize} = await load();
  assert.deepEqual(summarize(new Ring(8), 0),
    {count:0, p50:null, p95:null, p99:null, mean:null, max:null, onePercentLow:null, over40:0, over100:0});
});

test('1% low averages the slowest 1% and long frames are counted', async () => {
  const {Ring, summarize} = await load();
  const ring = new Ring(7200);
  // 198 frames of 16 ms, then 100 ms and 200 ms: n = 200, the slowest 2 average 150 ms.
  let t = 0;
  for (let i = 0; i < 198; i++) ring.push(t += 16, 16);
  ring.push(t += 100, 100);
  ring.push(t += 200, 200);
  const s = summarize(ring, 0);
  assert.equal(s.count, 200);
  assert.ok(Math.abs(s.onePercentLow - 1000 / 150) < 1e-6);
  assert.equal(s.over40, 2);
  assert.equal(s.over100, 1);   // strictly longer than 100 ms
  assert.equal(s.p50, 16);
  assert.equal(s.p99, 16);   // rank ceil(.99 * 200) = 198 is still a 16 ms frame; the 1% low is what sees the tail
  assert.equal(s.max, 200);
  const one = new Ring(4);
  one.push(1, 20);
  assert.ok(Math.abs(summarize(one, 0).onePercentLow - 50) < 1e-9);
});

test('summaries do not reorder the stored samples', async () => {
  const {Ring, summarize} = await load();
  const ring = new Ring(8);
  for (const v of [30, 10, 20]) ring.push(ring.size, v);
  summarize(ring, 0);
  assert.deepEqual([...ring.values.subarray(0, 3)], [30, 10, 20]);
});
