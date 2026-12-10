'use strict';

const assert = require('node:assert/strict');
const {execFileSync} = require('node:child_process');
const {createHash} = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const {renderBuild} = require('./build-game.cjs');
const {preparedManifest} = require('./prepare-assets.cjs');
const catalog = require('../assets/catalog.json');

// The same bytes must reach the browser from both entry points. A GLB with an
// external image or buffer can work over HTTP while silently breaking file://.
const online = renderBuild(true);
const [[, offline]] = renderBuild(false);
// Every shipped model is catalogued with enough provenance to redistribute it.
const formal = preparedManifest(path.join(__dirname, '..'));
const shipped = formal
  ? formal.filter(file => file.path.endsWith('.glb')).map(file => file.path.slice('assets/'.length))
  : execFileSync('git', ['ls-files', '*.glb'], {cwd: path.join(__dirname, '../assets'), encoding: 'utf8'}).split('\n').filter(Boolean);
assert.deepEqual(shipped.sort(), catalog.map(asset => asset.file).sort(), 'Each GLB under assets/ needs one entry in assets/catalog.json');
for (const asset of catalog) {
  for (const field of ['usage', 'source', 'author', 'license', 'licenseURL', 'changes']) {
    assert.ok(asset[field], `${asset.id}: record ${field} in the LonelySail-Assets catalog`);
  }
  assert.doesNotMatch(asset.license, /NC|ND/, `${asset.id}: non-commercial or no-derivatives licences cannot ship`);
  assert.equal(asset.attributionRequired, /^CC-BY/.test(asset.license), `${asset.id}: CC BY assets must be credited`);
}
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
  const served = online.get(webPath);
  assert.ok(served && served.equals(bytes), (served ? 'Web model differs from the source: ' : 'Missing web model: ') + asset.id + ' (' + webPath + ')');
  assert.ok(offline.includes('data:model/gltf-binary;base64,' + bytes.toString('base64')), 'Missing offline model ' + asset.id);
}
console.log('Verified ' + catalog.length + ' catalogued GLB asset(s) and matching self-contained web/offline builds.');
