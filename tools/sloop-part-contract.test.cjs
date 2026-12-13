'use strict';

const assert = require('node:assert/strict');
const {test} = require('node:test');

test('sloop exposes 6 independent addressable parts with stable mount IDs, bounds, orientation, and material channels', async () => {
  const {buildSloopGeometry, sloopSpecification} = await import('../src/vessels/sloop-geometry.js');
  const {SLOOP_PART_IDS, buildPartPlaceholderGeometry, measurePartGeometry, sanitizePartOverrides} = await import('../src/vessels/part-contract.js');

  const built = buildSloopGeometry(sloopSpecification);
  assert.ok(built.partContract, 'sloop must publish partContract');
  assert.deepEqual(Object.keys(built.partContract), [...SLOOP_PART_IDS]);
  assert.deepEqual(built.staticParts.map(p => p.id), ['deck', 'cabin', 'tackle']);

  const mountIds = new Set();
  const channels = new Set();
  for (const id of SLOOP_PART_IDS) {
    const spec = built.partContract[id];
    assert.equal(spec.id, id);
    assert.equal(spec.shipId, 'sloop');
    assert.equal(spec.mountId, `sloop.${id}`);
    assert.ok(!mountIds.has(spec.mountId), `duplicate mountId ${spec.mountId}`);
    mountIds.add(spec.mountId);
    assert.ok(!channels.has(spec.materialChannel), `duplicate materialChannel ${spec.materialChannel}`);
    channels.add(spec.materialChannel);
    assert.deepEqual(spec.orientation.forward, [0, 0, 1]);
    assert.deepEqual(spec.orientation.up, [0, 1, 0]);
    assert.ok(spec.triangles > 0, `${id} must contain triangles`);
    assert.match(spec.hash, /^[0-9a-f]{8}$/);
    assert.equal(spec.size.length, 3);
    assert.ok(spec.size.some(v => v > 0.05), `${id} must have non-degenerate dimensions`);
  }

  // Replacing one part with a placeholder produces a different hash and valid geometry without touching the other 5.
  const baseHashes = Object.fromEntries(SLOOP_PART_IDS.map(id => [id, built.partContract[id].hash]));
  for (const id of SLOOP_PART_IDS) {
    const placeholder = buildPartPlaceholderGeometry(built.partContract[id]);
    const metrics = measurePartGeometry(placeholder);
    assert.ok(metrics.triangles > 0, `placeholder for ${id} must have triangles`);
    assert.notEqual(metrics.hash, baseHashes[id], `placeholder hash for ${id} should differ from original`);
    for (const other of SLOOP_PART_IDS) {
      if (other !== id) assert.equal(built.partContract[other].hash, baseHashes[other]);
    }
  }

  // Sail plan & rudder pivot remain driven by the procedural sailing contract.
  assert.equal(built.sails.length, 1);
  assert.ok(built.sails[0].plan.area > 1, 'sloop sail plan area must remain intact');
  assert.equal(built.helmParts.length, 1);
  assert.equal(built.helmParts[0].axis, 'rudder');
  assert.equal(built.helmParts[0].gain, -1);

  // Corrupt or unknown part override payloads degrade safely.
  assert.deepEqual(sanitizePartOverrides(null, built.partContract), {});
  assert.deepEqual(sanitizePartOverrides(['bad'], built.partContract), {});
  assert.deepEqual(
    sanitizePartOverrides({hull: 'placeholder', unknown: 'placeholder', sail: 123, rudder: 'bogus', deck: 'default'}, built.partContract),
    {hull: 'placeholder', deck: 'default'}
  );
});

test('other fleet hulls are unaffected by the sloop staticParts split', async () => {
  const {buildJunkGeometry} = await import('../src/vessels/junk-geometry.js');
  const junk = buildJunkGeometry();
  assert.equal(junk.staticParts, undefined);
  assert.ok(junk.hull.p.length > 0);
});
