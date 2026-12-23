import sceneLabels from '../../../core/scene-identifiers.js';
import * as T from 'three';
import { seeded, pi } from './kit.js';
import { dark, timber } from './fittings.js';

// The same clump can sit on a slate or a rock. Use the parent surface's local Y.
export function thrift(K, g, x, y, z, radius, seed) {
  const rand = seeded(seed);
  for (let j = 0; j < 6; j++) {
    const u = rand(-1, 1),
      v = rand(-1, 1) * (1 - u * u);
    const size = radius * rand(0.15, 0.43);
    const tuft = new T.OctahedronGeometry(1).scale(size, size * rand(0.37, 0.84), size * 0.79);
    K.mesh(
      g,
      tuft,
      'moss',
      j % 3 === 1 ? 0xb4ca71 : 0xe0da99,
      x + u * radius,
      y,
      z + v * radius * 0.67,
      [0, rand(0, pi), 0],
      rand(1.24, 2.47) * (K.aged ? 0.5 : 1),
    );
  }
}

// The vertex shader bends the tips relative to soil height in berth space.
export function grassTufts(K, g, y, groundY, count, spot) {
  const {rand} = K, blades = [];
  for (let i = 0; i < count; i++) {
    const point = spot(i);
    if (!point) continue;
    const [x,z] = point;
    const spread = rand(.037, .22), height = rand(.07, .19);
    for (let j = 0; j < 5; j++) {
      const u = x + rand(-spread, spread), v = z + rand(-spread, spread);
      const h = height * rand(.8, 1.27), w = rand(.006, .016);
      blades.push(u-w, .03, v, u+w, .03, v, u + rand(-.058, .12), h, v + rand(-.1, .1));
    }
  }
  const tufts = new T.BufferGeometry();
  tufts.setAttribute('position', new T.Float32BufferAttribute(blades, 3));
  tufts.setAttribute('normal', new T.BufferAttribute(new Float32Array(blades.length), 3));
  K.mesh(g, tufts, 'plain', 0x33371e, 0, y).userData.plant = [groundY+.03,0];
  const tint = new T.Color();
  const colours = tufts.attributes.color;
  for (let i = 2; i < colours.count; i += 3) {
    tint.setHex(rand() < .13 ? 0x96834a : 0x67763b).multiplyScalar(rand(.48, .96));
    colours.setXYZ(i, tint.r, tint.g, tint.b);
    for (let j = i - 2; j <= i; j++) tufts.attributes.normal.setXYZ(j, rand(-.37,.37), rand(.28,.68), rand(.32,.92));
  }
}

export function roofGrowth(K, face, side, span, depth) {
  const rand = seeded(side + Math.round(span * 319));
  for (let i = 0; i < 12; i++) {
    const along = rand(0.5, span - 0.34),
      z = rand(-depth / 2 + 0.25, depth / 2 + 0.14);
    thrift(K, face, side * along, 0.15, z, rand(0.16, 0.36), i + 193);
  }
}

// A lean-to built from sawn braces, overlapping boards and split shingles.
export function leanTo(K, g, half) {
  const hut = K.group(g, sceneLabels["salt-fish-shed"], -half, 0, -0.49);
  const w = 1.49;
  K.box(hut, 'oak', dark, -0.73, 1.09, -1.86, w, 2.18, 3.74);
  for (let i = 0; i < 10; i++)
    K.box(hut, 'oak', timber, -0.076 - i * 0.15, 1.11, 0.032, 0.143, 2.22, 0.084);
  for (const x of [-1.42, -0.1]) {
    K.box(hut, 'oak', dark, x, 1.076, 0.784, 0.117, 2.15, 0.116);
    K.beam(hut, timber, [x, 1.57, 0.784], [x, 2.15, 0.26], 0.084);
  }
  for (let j = 0; j < 8; j++)
    K.box(
      hut,
      'oak',
      0x756c5b,
      -0.14 - j * 0.19,
      2.46 - j * 0.064,
      -1.46,
      0.252,
      0.107,
      5.1,
      [0, 0, 0.27],
    );
  K.beam(hut, timber, [-1.6, 1.994, 1.06], [0, 2.51, 1.06], 0.122);
  K.box(hut, 'oak', timber, -1.51, 1.072, -1.82, 0.107, 2.144, 3.66);
  K.box(hut, 'oak', dark, -0.82, 0.97, 0.106, 0.84, 1.915, 0.089);
  for (let i = 0; i < 4; i++)
    K.box(hut, 'oak', timber, -1.1 + 0.188 * i, 0.969, 0.161, 0.181, 1.91, 0.062);
  for (let j = 0; j < 2; j++) K.box(hut, 'oak', dark, -0.815, 0.26 + 1.32 * j, 0.206, 0.875, 0.1, 0.06);
  K.beam(hut, timber, [-1.136, 0.31, 0.197], [-0.511, 1.569, 0.197], 0.067);
}
