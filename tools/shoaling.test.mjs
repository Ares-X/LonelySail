import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { shoalKeep } from '../src/world/shoaling.js';

// The shader's shoalKeep, read from ocean.vert and run as JavaScript.
const wgsl = readFileSync(new URL('../src/shaders/wgsl/ocean.vert.wgsl', import.meta.url), 'utf8');
const body = wgsl.match(/fn shoalKeep\(y: f32, depth: f32\) -> f32 \{([^}]*)\}/)[1]
  .replace(/(\d)f\b/g, '$1').replace(/\blet\b/g, 'const')
  .replace(/\bsqrt\(/g, 'Math.sqrt(').replace(/inverseSqrt\(/g, '1/Math.sqrt(').replace(/\bmax\(/g, 'Math.max(');
const shaderKeep = new Function('y', 'depth', body);

test('the CPU sea height and ocean.vert keep the same share of a wave over the same depth', () => {
  for (const depth of [-1, 0, .3, 1, 2.5, 6, 20, 999]) {
    for (const y of [-4, -1, -.2, 0, .1, .6, 2, 7]) {
      assert.ok(Math.abs(shoalKeep(y, depth) - shaderKeep(y, depth)) < 1e-6, `y ${y}, depth ${depth}`);
    }
  }
});

test('open sea is untouched; knee-deep water stands no higher than about 0.4 of its depth', () => {
  assert.ok(shoalKeep(7, 999) > .9999);
  for (const depth of [.5, 1, 2]) {
    for (const y of [.5, 1, 3, 6]) assert.ok(Math.abs(y * shoalKeep(y, depth)) <= .4 * depth + .015 + 1e-9);
  }
  assert.ok(shoalKeep(.05, 2) > .999);
});
