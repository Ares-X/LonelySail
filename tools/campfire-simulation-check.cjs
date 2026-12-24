'use strict';

const assert = require('node:assert/strict');
const {test} = require('node:test');
const {CampfireSimulation, HEARTH_BILLETS, createFireIllumination} = require('../src/camping/campfire.js');

function stepFire(fire, duration, steps) {
  for (let step = 1; step <= steps; step++) fire.advance(duration / steps, step * duration / steps);
  return fire.snapshot(duration);
}

const lit = (billets, at = 0) => {
  const fire = new CampfireSimulation();
  for (let n = 0; n < billets; n++) fire.addWood(at);
  fire.ignite();
  return fire;
};

test('the fire is its wood: none, no flame; a full hearth takes no more until some has burned', () => {
  const fire = new CampfireSimulation();
  assert.equal(fire.ignite(), false, 'nothing to light');
  for (let billet = 0; billet < HEARTH_BILLETS; billet++) assert.equal(fire.addWood(1), true);
  const laid = fire.snapshot(1);
  assert.deepEqual([laid.state, laid.billets, laid.full, laid.feedId], ['out', 5, true, 5]);
  assert.deepEqual([laid.flame, laid.heat, laid.embers, laid.smoke], [0, 0, 0, 0]);
  assert.equal(fire.addWood(1), false);
  assert.equal(fire.ignite(), true);
  assert.equal(fire.ignite(), false);
  fire.advance(60, 61);
  assert.equal(fire.addWood(61), true);
  assert.equal(fire.snapshot(61).feedId, 6);
});

test('three billets see the evening out, a full hearth lasts into the small hours, and both sink as they burn', () => {
  // A second at sea is a minute ashore.
  const burning = billets => {
    const fire = lit(billets), flames = [];
    let minutes = 0;
    while (fire.snapshot(minutes).state !== 'embers') { fire.advance(5, minutes += 5); flames.push(fire.snapshot(minutes).flame); }
    const settled = flames.slice(5);
    assert.ok(settled.every((flame, i) => !i || flame <= settled[i - 1] + 1e-9), 'the flame only sinks');
    return minutes / 60;
  };
  const evening = burning(3), night = burning(HEARTH_BILLETS);
  assert.ok(evening > 3 && evening < 6 && night > evening + 1 && night < 9, evening + ' and ' + night + ' hours');
});

test('wood on the coals brings the flame back', () => {
  const fire = lit(1);
  fire.advance(200, 200);
  const coals = fire.snapshot(200);
  assert.deepEqual([coals.state, coals.flame, coals.billets], ['embers', 0, 0]);
  assert.ok(coals.heat > 0 && coals.embers > 0);
  fire.addWood(200);
  assert.equal(fire.snapshot(200).feedAge, 0);
  fire.advance(4, 204);
  const flaming = fire.snapshot(204);
  assert.equal(flaming.state, 'burning');
  assert.ok(flaming.flame > .1 && flaming.heat > coals.heat);
});

test('caller seconds produce matching live fire at 30 and 120 fps, in one step of a night, and hold on pause', () => {
  const slow = lit(4), fast = lit(4);
  const a = stepFire(slow, 9, 270), b = stepFire(fast, 9, 1080);
  for (const field of ['fuel', 'flame', 'heat', 'embers', 'smoke']) assert.ok(Math.abs(a[field] - b[field]) < 1e-4, field);
  const unchanged = fast.snapshot(9);
  for (let frame = 0; frame < 90; frame++) {
    fast.advance(0, 9);
    assert.deepEqual(fast.snapshot(9), unchanged);
  }
  const whole = stepFire(lit(4), 400, 1), minutes = stepFire(lit(4), 400, 4000);
  assert.ok(Math.abs(whole.fuel - minutes.fuel) < 1e-9);
});

test('the last coals go out within a large step and leave a thread of smoke that ages', () => {
  const single = lit(2), stepped = lit(2);
  const a = stepFire(single, 1200, 1), b = stepFire(stepped, 1200, 12000);
  assert.deepEqual([a.state, a.fuel, a.flame, a.heat, a.embers], ['out', 0, 0, 0, 0]);
  assert.ok(Math.abs(a.smoke - b.smoke) < 1e-6);
  assert.ok(single.snapshot(1300).smoke <= a.smoke);
  assert.equal(single.ignite(), false);
});

test('a saved fire comes back as it was, and a night asleep burns what sitting up would have', () => {
  const fire = lit(HEARTH_BILLETS);
  fire.advance(2, 10);
  const saved = fire.checkpoint();
  const resumed = CampfireSimulation.restore(saved, 10);
  assert.deepEqual(resumed.checkpoint(), saved);
  for (const invalid of [undefined, {...saved, fuel:Infinity}, {...saved, lit:'yes'}, {...saved, feedTime:11}, {...saved, feedId:-1}]) {
    assert.equal(CampfireSimulation.restore(invalid, 10), null);
  }
  const awake = CampfireSimulation.restore(saved, 10);
  resumed.rest(480, 10);
  for (let minute = 1; minute <= 480; minute++) awake.advance(1, 10 + minute);
  const morning = resumed.snapshot(10);
  assert.ok(Math.abs(morning.fuel - awake.snapshot(490).fuel) < 1e-9);
  // The voyage clock has not moved, so neither the fresh wood nor the smoke plays again at dawn.
  assert.equal(morning.feedAge, 490);
  assert.deepEqual(CampfireSimulation.restore(resumed.checkpoint(), 10).snapshot(10), morning);
});

test('invalid timing leaves the fire as it was', () => {
  const fire = lit(2);
  const before = fire.snapshot(1);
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
  const fire = CampfireSimulation.burning(.66);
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
    assert.ok(intensity > 5 && intensity < 12);
    assert.ok(Math.abs(localX) < .06 && Math.abs(localZ) < .05 && localY > .48 && localY < .7);
    assert.ok(red > green && green > blue);
    lowest = Math.min(lowest, intensity);
    highest = Math.max(highest, intensity);
    first.update(elapsed + .001, 100, -100, snapshot);
    assert.ok(Math.abs(output.intensity - intensity) < .03);
  }
  assert.ok(highest - lowest > 1);
});

test('one illumination sample distinguishes cold, coals and a flame that grows with the wood', () => {
  const light = createFireIllumination('pines');
  const sample = fire => {
    light.update(5, 0, 0, fire.snapshot(5));
    return {...light.state};
  };
  const cold = sample(new CampfireSimulation());
  assert.deepEqual([cold.intensity, cold.height, cold.coalHeat, cold.smoke], [0, 0, 0, 0]);
  const coals = sample(CampfireSimulation.burning(.1));
  assert.equal(coals.intensity, 0);
  assert.ok(coals.coalHeat > 0);
  let previous = coals;
  for (const fuel of [.3, .6, 1]) {
    const now = sample(CampfireSimulation.burning(fuel));
    assert.ok(now.intensity > previous.intensity && now.height > previous.height);
    previous = now;
  }
});
