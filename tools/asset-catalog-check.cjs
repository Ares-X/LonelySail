'use strict';

const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const {renderBuild} = require('./build-game.cjs');
const {preparedManifest} = require('./prepare-assets.cjs');
const {chestPath,detailPaths,chestTextures} = require('./harbour-chest-textures.cjs');
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const catalog = require('../assets/catalog.json');

// The same bytes must reach the browser from both entry points. A GLB with an
// external image or buffer can work over HTTP while silently breaking file://.
const online = renderBuild(true);
const offline = online.get('download/lonelysail.html');
// The asset repository owns source validation. Check the models the game pins
// and the form in which the online and offline editions ship them.
const formal = preparedManifest(path.join(__dirname, '..'));
const shipped = formal.filter(file => file.path.endsWith('.glb')).map(file => file.path.slice('assets/'.length));
assert.deepEqual(shipped.sort(), catalog.map(asset => asset.file).sort(), 'Each GLB under assets/ needs one entry in assets/catalog.json');
for (const asset of catalog) {
  const bytes = fs.readFileSync(path.join(__dirname, '../assets', asset.file));
  const hash = digest(bytes);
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

  const assetPath = 'assets/' + asset.file;
  let shippedBytes = bytes;
  if (assetPath === chestPath) {
    const chest = chestTextures(bytes);
    shippedBytes = chest.get(chestPath);
    const lowLength = shippedBytes.readUInt32LE(12), low = JSON.parse(shippedBytes.subarray(20,20+lowLength));
    assert.deepEqual(low.meshes,data.meshes);
    assert.deepEqual(low.materials,data.materials);
    const replaced = new Set([data.materials[0].normalTexture,data.materials[0].pbrMetallicRoughness.metallicRoughnessTexture]
      .map(({index})=>data.images[data.textures[index].source].bufferView));
    const slice = (blob,view)=>blob.subarray(28+blob.readUInt32LE(12)+view.byteOffset,28+blob.readUInt32LE(12)+view.byteOffset+view.byteLength);
    for (const [index, view] of data.bufferViews.entries()) if (!replaced.has(index))
      assert.deepEqual(slice(shippedBytes,low.bufferViews[index]),slice(bytes,view));
    for (const [index, detailPath] of detailPaths.entries()) {
      const original = slice(bytes,data.bufferViews[[...replaced][index]]);
      const url = detailPath.replace(/\.jpg$/, '.'+digest(original).slice(0,16)+'.jpg');
      assert.deepEqual(online.get(url),original);
      assert.ok(!online.get('sw.js').includes(url));
      assert.ok(!online.get('index.html').includes(url));
      assert.ok(offline.includes('data:image/jpeg;base64,'+original.toString('base64')));
    }
  }
  const webPath = assetPath.replace(/\.glb$/, '.' + digest(shippedBytes).slice(0, 16) + '.glb');
  const served = online.get(webPath);
  assert.ok(served && served.equals(shippedBytes), (served ? 'Web model differs from the source: ' : 'Missing web model: ') + asset.id + ' (' + webPath + ')');
  assert.ok(offline.includes('data:model/gltf-binary;base64,' + shippedBytes.toString('base64')), 'Missing offline model ' + asset.id);
}
console.log('Verified ' + catalog.length + ' catalogued GLB asset(s) and matching self-contained web/offline builds.');
