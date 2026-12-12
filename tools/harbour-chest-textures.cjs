'use strict';

const jpeg = require('jpeg-js');

// Derive the web and embedded editions from the same locked Poly Haven CC0 GLB.
// Keep its base colour, UVs and geometry bytes verbatim, including the painted letters.
const chestPath = 'assets/harbour/rope-handled-chest.glb';
const detailPaths = ['assets/harbour/chest-detail-normal.jpg', 'assets/harbour/chest-detail-surface.jpg'];
const alignment = Buffer.alloc(3);

function quarterImage(bytes) {
  const {data, width, height} = jpeg.decode(bytes);
  if (width !== 320 || height !== 320) throw Error('Expected a 320 px harbour chest map');
  const size = 80, low = Buffer.alloc(size * size * 4), sums = [0,0,0];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const pixel = (y * size + x) * 4;
    for (let dy = 0; dy < 4; dy++) for (let dx = 0; dx < 4; dx++) {
      const source = ((y * 4 + dy) * width + x * 4 + dx) * 4;
      for (let channel = 0; channel < 3; channel++) {
        sums[channel] += data[source + channel];
      }
    }
    for (let channel = 0; channel < 3; channel++) low[pixel + channel] = Math.round(sums[channel] / 16);
    low[pixel + 3] = 255;
    sums.fill(0);
  }
  return jpeg.encode({data:low,width:size,height:size}, 93).data;
}

function chestTextures(glb) {
  const jsonLength = glb.readUInt32LE(12), binStart = 28 + jsonLength;
  const model = JSON.parse(glb.subarray(20, 20 + jsonLength));
  const [material] = model.materials;
  const byTexture = info => model.images[model.textures[info.index].source];
  const images = [byTexture(material.normalTexture), byTexture(material.pbrMetallicRoughness.metallicRoughnessTexture)];
  const detail = new Map(images.map((image, index) => [image.bufferView, detailPaths[index]]));
  const result = new Map(), parts = [];
  let offset = 0;
  for (const [index, view] of model.bufferViews.entries()) {
    let bytes = glb.subarray(binStart + view.byteOffset, binStart + view.byteOffset + view.byteLength);
    if (detail.has(index)) {
      result.set(detail.get(index), bytes);
      bytes = quarterImage(bytes);
    }
    const pad = (4 - bytes.length % 4) % 4;
    Object.assign(view, {byteOffset:offset, byteLength:bytes.length});
    parts.push(bytes, alignment.subarray(0,pad));
    offset += bytes.length + pad;
  }
  model.buffers[0].byteLength = offset;
  const encoded = Buffer.from(JSON.stringify(model)), jsonPad = Buffer.alloc((4 - encoded.length % 4) % 4, ' ');
  const header = Buffer.from(glb.subarray(0,20)), binHeader = Buffer.from(glb.subarray(20+jsonLength,binStart));
  header.writeUInt32LE(28+encoded.length+jsonPad.length+offset,8);
  header.writeUInt32LE(encoded.length+jsonPad.length,12);
  binHeader.writeUInt32LE(offset,0);
  result.set(chestPath, Buffer.concat([header,encoded,jsonPad,binHeader,...parts]));
  return result;
}

function readChestAssets(read) {
  let chest;
  return name => {
    if (name!==chestPath && !detailPaths.includes(name)) return read(name);
    chest ??= chestTextures(read(chestPath));
    return chest.get(name);
  };
}

module.exports = {chestPath, detailPaths, chestTextures, readChestAssets};
