'use strict';

const assert = require('node:assert/strict');
const {test} = require('node:test');
const {CampfireSimulation, createFireIllumination} = require('../src/camping/campfire.js');

function stepFire(fire, duration, steps) {
  for (let step = 1; step <= steps; step++) fire.advance(duration / steps, step * duration / steps);
  return fire.snapshot(duration);
}

test('anchorage preserves live fuel and transients, banked and roaring fires age through rest', () => {
  const fire = new CampfireSimulation('roaring');
  fire.addWood(8);
  fire.advance(2,10);
  const saved=fire.checkpoint();
  const resumed=CampfireSimulation.restore(saved,10);
  assert.deepEqual(resumed.checkpoint(),saved);
  for (const invalid of [undefined, {...saved,fuel:Infinity}, {...saved,state:'fake'}, {...saved,feedTime:11}]) {
    assert.equal(CampfireSimulation.restore(invalid,10),null);
  }
  resumed.rest(8*3600,10);
  const cold=resumed.snapshot(10);
  assert.equal(cold.state,'out');
  assert.equal(cold.fuel,0);
  assert.ok(cold.smoke<.001);
  assert.equal(cold.feedAge,8*3600+2);
  assert.deepEqual(CampfireSimulation.restore(resumed.checkpoint(),10).snapshot(10).smoke,cold.smoke);
  fire.setState('embers',10);
  fire.rest(8*3600,10);
  const banked=fire.snapshot(10);
  assert.equal(banked.state,'embers');
  assert.ok(banked.fuel>0 && banked.fuel<saved.fuel);
});

test('a cold hearth caps logs and fuel, rejects further wood and stays unlit', () => {
  const fire = new CampfireSimulation('out');
  assert.equal(fire.snapshot(0).smoke, 0);
  for (let log = 0; log < 4; log++) assert.equal(fire.addWood(1), true);
  const full = fire.snapshot(1);
  assert.equal(full.state, 'out');
  assert.equal(full.addedLogs, 4);
  assert.equal(full.feedId, 4);
  assert.equal(full.fuel, 1);
  assert.deepEqual([full.flame, full.heat, full.embers, full.smoke], [0, 0, 0, 0]);
  for (let attempt = 0; attempt < 32; attempt++) assert.equal(fire.addWood(1), false);
  assert.deepEqual(fire.snapshot(1), full);
  fire.setState('small', 1, true);
  fire.advance(150, 151);
  assert.equal(fire.addWood(151), true);
  assert.equal(fire.snapshot(151).addedLogs, 4);
  assert.equal(fire.snapshot(151).feedId, 5);
});

test('feeding embers rekindles a flame, and cooling and reset clear luminous state and feed history', () => {
  const fire = new CampfireSimulation();
  fire.setState('embers', 2);
  assert.equal(fire.snapshot(2).flame, 0);
  assert.ok(fire.snapshot(2).embers > 0);
  assert.equal(fire.addWood(2), true);
  const rekindled = fire.snapshot(2);
  assert.equal(rekindled.state, 'small');
  assert.equal(rekindled.feedAge, 0);
  fire.advance(4, 6);
  assert.ok(fire.snapshot(6).flame > rekindled.flame);
  assert.ok(fire.snapshot(6).smoke < rekindled.smoke);
  fire.setState('out', 6);
  const dying = fire.snapshot(6);
  assert.deepEqual([dying.flame, dying.heat, dying.embers], [0, 0, 0]);
  assert.ok(dying.smoke > fire.snapshot(12).smoke);
  fire.setState('out', 12);
  assert.ok(fire.snapshot(12).smoke < dying.smoke);
  const revision = fire.snapshot(12).revision;
  fire.reset();
  const reset = fire.snapshot(0);
  assert.deepEqual(
    [reset.state, reset.fuel, reset.addedLogs, reset.feedId, reset.feedAge, reset.revision],
    ['steady', .66, 0, 0, null, revision + 1],
  );
});

test('caller seconds produce matching live fire at 30 and 120 fps and hold on pause', () => {
  const slow = new CampfireSimulation();
  const fast = new CampfireSimulation();
  for (const fire of [slow, fast]) {
    fire.setState('roaring', 0);
    fire.addWood(0);
  }
  const a = stepFire(slow, 9, 270);
  const b = stepFire(fast, 9, 1080);
  for (const field of ['fuel', 'flame', 'heat', 'embers', 'smoke']) {
    assert.ok(Math.abs(a[field] - b[field]) < 1e-9, field);
  }
  const unchanged = fast.snapshot(9);
  for (let frame = 0; frame < 90; frame++) {
    fast.advance(0, 9);
    assert.deepEqual(fast.snapshot(9), unchanged);
  }
});

test('fuel depletion extinguishes within a large step and ages the leftover smoke', () => {
  const single = new CampfireSimulation('roaring');
  const stepped = new CampfireSimulation('roaring');
  const a = stepFire(single, 2110, 1);
  const b = stepFire(stepped, 2110, 2110);
  assert.deepEqual([a.state, a.fuel, a.flame, a.heat, a.embers], ['out', 0, 0, 0, 0]);
  assert.ok(a.smoke > 0 && a.smoke < .03);
  assert.ok(Math.abs(a.smoke - b.smoke) < 1e-10);
  assert.equal(a.revision, 1);
  assert.equal(b.revision, a.revision);
  single.setState('small', 2110, true);
  assert.ok(single.snapshot(2110).fuel > 0);
  assert.ok(single.snapshot(2110).flame > 0);
});

test('invalid state and timing inputs leave fuel and the last feed intact', () => {
  const fire = new CampfireSimulation();
  const before = fire.snapshot(1);
  for (const state of ['unknown', 'constructor', '__proto__', ['small']]) {
    assert.equal(fire.setState(state, 1), false);
  }
  assert.throws(() => fire.advance(-1, 1), {name: 'RangeError'});
  assert.throws(() => fire.advance(1, Infinity), {name: 'RangeError'});
  assert.throws(() => fire.addWood(NaN), {name: 'RangeError'});
  assert.deepEqual(fire.snapshot(1), before);
});

test('fire illumination is continuous, seeded, seekable and reuses one object', () => {
  const first = createFireIllumination('pines');
  const second = createFireIllumination('pines');
  const other = createFireIllumination('another-hearth');
  const output = first.state;
  const fire = new CampfireSimulation();
  const snapshot = fire.snapshot(12.5);
  first.update(12.5, 1.5, -1, snapshot);
  const saved = { ...output };
  first.update(45.8, 0, 0, snapshot);
  first.update(12.5, 1.5, -1, snapshot);
  second.update(12.5, 1.5, -1, snapshot);
  other.update(12.5, 1.5, -1, snapshot);
  assert.equal(first.state, output);
  assert.deepEqual({ ...output }, saved);
  assert.deepEqual(output, second.state);
  assert.notDeepEqual(output, other.state);

  let lowest = Infinity;
  let highest = -Infinity;
  for (let frame = 0; frame < 600; frame++) {
    const elapsed = frame * .05;
    first.update(elapsed, 100, -100, snapshot);
    const {intensity, localX, localY, localZ, red, green, blue} = output;
    assert.ok(Object.values(output).every(Number.isFinite));
    assert.ok(intensity > 4 && intensity < 10);
    assert.ok(Math.abs(localX) < .06 && Math.abs(localZ) < .05 && localY > .48 && localY < .65);
    assert.ok(red > green && green > blue);
    lowest = Math.min(lowest, intensity);
    highest = Math.max(highest, intensity);
    first.update(elapsed + .001, 100, -100, snapshot);
    assert.ok(Math.abs(output.intensity - intensity) < .03);
  }
  assert.ok(highest - lowest > 1);
});

test('one illumination sample distinguishes cold, embers and all three flame levels', () => {
  const fire = new CampfireSimulation('out');
  const light = createFireIllumination('pines');
  const sample = () => {
    light.update(5, 0, 0, fire.snapshot(5));
    return light.state;
  };

  assert.deepEqual([sample().intensity, light.state.height, light.state.coalHeat, light.state.smoke], [0, 0, 0, 0]);
  fire.setState('embers', 5);
  assert.equal(sample().intensity, 0);
  assert.ok(light.state.coalHeat > 0);
  let previousIntensity = 0;
  let previousHeight = 0;
  for (const state of ['small', 'steady', 'roaring']) {
    fire.setState(state, 5, true);
    const {intensity, height} = sample();
    assert.ok(intensity > previousIntensity);
    assert.ok(height > previousHeight);
    previousIntensity = intensity;
    previousHeight = height;
  }
  fire.setState('out', 5);
  assert.deepEqual([sample().intensity, light.state.height, light.state.coalHeat], [0, 0, 0]);
  assert.ok(light.state.smoke > 0);
});
