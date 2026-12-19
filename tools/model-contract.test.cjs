'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const {test} = require('node:test');
const {contractDiff, loadFleet, takeSnapshot} = require('./model-contract.cjs');

test('real playable fleet retains its attachment and rig contracts outside GPU uploads', async () => {
  const fleet = await loadFleet(path.join(__dirname, '..'));
  assert.deepEqual(Array.from(fleet, ship => ship.id), ['sloop', 'corsair', 'junk', 'catamaran', 'black-pearl']);
  for (const ship of fleet) {
    const built = ship.build(ship);
    const before = takeSnapshot(built);
    const repeated = takeSnapshot(ship.build(ship));
    assert.deepEqual(repeated, before, ship.id);
    assert.ok(before.meshes.hull.triangles > 0);
    assert.ok(before.meshes.hull.localBounds.max[2] > before.meshes.hull.localBounds.min[2]);
    assert.ok(before.contract.attach['lamp.stern'].at.length === 3);
    assert.ok(before.contract.sails[0].plan.area > 0);
    assert.ok(before.contract.helmParts.length > 0);
    if (ship.id !== 'sloop') continue;
    assert.equal(before.contract.partContract.lanternCover.mountId, 'sloop.lanternCover');
    assert.ok(before.contract.lanternCover[0][1] > before.contract.lanternCover[0][0]);
    assert.ok(before.contract.sails[0].sheetLeads.length > 0);
    const at = built.attach['fishing.hand'].at, z = at[2];
    at[2] += .12; // A misplaced real attachment, with the original uploaded mesh unchanged.
    const moved = takeSnapshot(built);
    assert.deepEqual(contractDiff(before.contract, moved.contract), [
      {path: 'attach/fishing.hand/at/2', base: z, candidate: z + .12}
    ]);
    assert.deepEqual(moved.meshes, before.meshes);
  }
});
