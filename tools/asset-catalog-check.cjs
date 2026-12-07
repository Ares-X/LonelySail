'use strict';

const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const {renderBuild} = require('./build-game.cjs');
const catalog = require('../assets/catalog.json');

// The same bytes must reach the browser from both entry points. A GLB with an
// external image or buffer can work over HTTP while silently breaking file://.
const online = renderBuild(true);
const [[, offline]] = renderBuild(false);
for (const asset of catalog) {
  const bytes = fs.readFileSync(path.join(__dirname, '../assets', asset.file));
  const hash = createHash('sha256').update(bytes).digest('hex');
  assert.equal(hash, asset.sha256, asset.id);
  assert.equal(bytes.length, asset.bytes, asset.id);
  assert.equal(bytes.toString('ascii', 0, 4), 'glTF', asset.id);
  assert.equal(bytes.readUInt32LE(4), 2, asset.id);
  assert.equal(bytes.readUInt32LE(8), bytes.length, asset.id);
  assert.equal(bytes.toString('ascii', 16, 20), 'JSON', asset.id);
  const data = JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12)));
  for (const buffer of data.buffers) assert.equal(buffer.uri, undefined, asset.id);
  for (const image of data.images || []) assert.ok(Number.isInteger(image.bufferView), asset.id);
  const primitives = data.meshes.flatMap(mesh => mesh.primitives);
  const triangles = primitives.reduce((sum, primitive) => {
    assert.equal(primitive.mode ?? 4, 4, asset.id);
    return sum + data.accessors[primitive.indices ?? primitive.attributes.POSITION].count / 3;
  }, 0);
  assert.equal(triangles, asset.triangles, asset.id);
  assert.equal(primitives.length, asset.materialPrimitives, asset.id);

  const webPath = 'assets/' + asset.file.replace(/\.glb$/, '.' + hash.slice(0, 16) + '.glb');
  assert.deepEqual(online.get(webPath), bytes, 'Missing web model ' + asset.id);
  assert.ok(offline.includes('data:model/gltf-binary;base64,' + bytes.toString('base64')), 'Missing offline model ' + asset.id);
}
console.log('Verified ' + catalog.length + ' catalogued GLB asset(s) and matching self-contained web/offline builds.');
