import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { radialDepth, shoalKeep, shoalKind, surveyBed } from '../src/world/shoaling.js';

// The shader's functions, read from shoaling.wgsl and run as JavaScript.
const wgsl = readFileSync(new URL('../src/shaders/wgsl/shoaling.wgsl', import.meta.url), 'utf8');
const smoothstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const library = {atan2: Math.atan2, sin: Math.sin, sqrt: Math.sqrt, min: Math.min, max: Math.max, smoothstep,
  inverseSqrt: x => 1 / Math.sqrt(x), length: v => Math.hypot(v.x, v.y)};
function shader(name, params) {
  const body = wgsl.match(new RegExp(`fn ${name}\\((.*)\\) -> f32 \\{([^}]*)\\}`))[2]
    .replace(/(\d)f\b/g, '$1').replace(/\blet\b/g, 'const').replace(/\.(\d)/g, '0.$1').replace(/(\w)0\.(\d)/g, '$1.$2');
  return new Function(...Object.keys(library), ...params, body).bind(null, ...Object.values(library));
}
const shaderKeep = shader('shoalKeep', ['y', 'depth']);
const shaderRadial = shader('radialDepth', ['d', 'R', 'a', 'p']);
const shaderBed = shader('surveyBed', ['height', 'floor', 'bed']);
const vec = ([x, y, z, w]) => ({x, y, z, w});

const sandy = {R: 260, a: [.18, .12, .075, .035], p: [.4, 2.1, 5.2, 1.3]};
const rock = {R: 900, bedrock: [1, 0, 0], a: [.14, .09, .04, .02], p: [3.1, .2, 4.4, 2.8]};
const shelf = {R: 4000, iceCap: true, a: [.1, .05, .03, .02], p: [0, 1, 2, 3]};

test('the sea reads a rock coast by its survey, other coasts by their radial bed, and no bed under an ice shelf', () => {
  assert.equal(shoalKind(rock), 2);
  assert.equal(shoalKind(sandy), 1);
  assert.equal(shoalKind(shelf), 0);
  assert.equal(shoalKind({...shelf, glacier: true}), 1);
});

test('ocean.vert and the CPU sea height read the same radial bed around any coast', () => {
  for (const I of [sandy, rock]) {
    for (const [dx, dz] of [[1.05, 0], [0, -1.2], [-.8, .9], [1.5, 1.5], [-.3, -2.4], [.2, .1]]) {
      const x = dx * I.R, z = dz * I.R;
      const cpu = radialDepth(x, z, I.R, I.a, I.p), gpu = shaderRadial({x, y: z}, I.R, vec(I.a), vec(I.p));
      assert.ok(Math.abs(cpu - gpu) < 1e-6 * Math.max(1, Math.abs(cpu)), `${dx},${dz}: ${cpu} ${gpu}`);
    }
  }
});

test('below a survey floor the bed keeps deepening on both sides, and above it the survey holds', () => {
  const floor = -6 + 4000 / 65535;
  for (const [height, bed] of [[floor, -40], [floor, -6.5], [floor + .4, -20], [floor + 2, -3], [-2.5, -1], [12, -30]]) {
    assert.ok(Math.abs(surveyBed(height, floor, bed) - shaderBed(height, floor, bed)) < 1e-9);
  }
  assert.equal(surveyBed(floor, floor, -40), -40);
  assert.equal(surveyBed(-2.5, floor, -30), -2.5);
});

test('ocean.vert and the CPU sea height keep the same share of a wave over the same depth', () => {
  for (const depth of [-1, 0, .3, 1, 2.5, 6, 20, 999]) {
    for (const y of [-4, -1, -.2, 0, .1, .6, 2, 7]) {
      assert.ok(Math.abs(shoalKeep(y, depth) - shaderKeep(y, depth)) < 1e-6, `y ${y}, depth ${depth}`);
    }
  }
});

test('open sea is untouched; knee-deep water stands no higher than about 0.4 of its depth', () => {
  assert.ok(shoalKeep(7, 999) > .9999);
  // At the edge of a coast's reach the bed is about 100 m deep: an 8 m crest loses well under a centimetre.
  assert.ok(8 * (1 - shoalKeep(8, 101)) < .005);
  for (const depth of [.5, 1, 2]) {
    for (const y of [.5, 1, 3, 6]) assert.ok(Math.abs(y * shoalKeep(y, depth)) <= .4 * depth + .015 + 1e-9);
  }
  assert.ok(shoalKeep(.05, 2) > .999);
});
