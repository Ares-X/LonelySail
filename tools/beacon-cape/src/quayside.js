import * as T from 'three';
import { dark, hemp, tar, timber, iron } from '../../../src/render/scene/port/fittings.js';
import { house } from '../../../src/render/scene/port/houses.js';
import { layDeck } from '../../../src/render/scene/port/boards.js';
import { seeded } from './kit.js';

// A storm fly tied to the lamp post. Both end battens follow the slope.
export function tarpaulin(K, lamp, shift = 0) {
  const { box, beam, mesh, rope } = K;
  const depth = 2.85,
    w = 1.63;
  box(lamp, 'oak', dark, shift, 1.77, depth, 0.143, 3.59, 0.142);
  for (const z of [0, depth])
    beam(lamp, dark, [(shift * z) / depth, 3.55, z], [w + (shift * z) / depth, 4.38, z], 0.069);
  beam(lamp, timber, [w, 4.38, 0], [w + shift, 4.38, depth], 0.067);
  const geo = new T.PlaneGeometry(1, 1, 32, 9),
    p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) + 0.5,
      v = p.getY(i) + 0.5;
    const fold = 0.046 * Math.sin(17 * u + v) + 0.023 * Math.sin(47 * u - 2 * v);
    const scallop = 0.194 + 0.081 * Math.sin(13 * u) + 0.038 * Math.sin(78 * u);
    const drop = v === 0 ? scallop : 0;
    p.setXYZ(
      i,
      w * u + shift * v,
      3.601 + 0.83 * u - 0.19 * Math.sin(Math.PI * v) + fold - drop,
      v === 0 ? -0.028 : v * depth,
    );
  }
  geo.computeVertexNormals();
  mesh(lamp, geo, 'cloth', 0x806d55);
  rope(
    lamp,
    hemp,
    [
      [0, 3.48, 0],
      [0.27, 3.48, 0],
      [0.39, 3.72, 0],
    ],
    0.012,
    6,
  );
}

// Present only on the skyline. Sparse lamps, shrouds and a suspended catch
// break up the gap between the crane and the workshop.
export function farWharf(K, g) {
  const { group, box, beam, cyl, rope } = K;
  const wharf = group(g, '东侧泊位', 12.71, 0, -2.222, -0.18);
  // A stringer and transverse decking leave a ragged silhouette against the sea.
  const run = group(wharf, '引桥', 0, 0, 0, Math.PI / 2);
  layDeck(K, run, 0, 0, 1.84, 8.2);
  for (const side of [-1, 1]) box(wharf, 'oak', dark, 0, -0.274, side * 0.7, 8.2, 0.29, 0.2);
  for (const x of [-3.77, -0.75, 2.27, 3.78])
    box(wharf, 'oak', dark, x, -0.64, -0.67, 0.175, 1.5, 0.18);
  for (let j = 0; j < 6; j++) {
    let x = -3.77 + j * 1.51;
    box(wharf, 'oak', dark, x, -0.62, 0.782, 0.208, 3.03, 0.208);
    if (j % 2 === 0) {
      box(wharf, 'fire', 0xffad62, x, 1.023, 0.782, 0.116, 0.236, 0.116);
      box(wharf, 'iron', iron, x, 1.173, 0.782, 0.163, 0.054, 0.163);
    }
  }
  const crane = group(wharf, '桅吊', -3.355, 0, 0);
  beam(crane, dark, [0, 0, 0], [0, 4.09, 0], 0.138);
  beam(crane, dark, [0, 2.14, 0], [1.48, 4.46, 0], 0.132);
  beam(crane, tar, [-0.34, 3.97, 0], [1.47, 4.46, 0], 0.071);
  rope(
    crane,
    tar,
    [
      [1.44, 4.46, 0],
      [1.44, 3.42, 0],
      [1.44, 2.829, 0],
    ],
    0.015,
    3,
  );
  for (let sign of [-1, 1])
    beam(crane, hemp, [1.44, 2.85, 0], [1.44 + 0.295 * sign, 2.52, 0], 0.019, 0.015, 'plain');
  cyl(crane, 'oak', timber, 1.44, 2.39, 0, 0.34, 0.207, 0.29, 10);
  const mast = group(wharf, '风帆', -0.18, 0, -1.94);
  cyl(mast, 'oak', tar, 0, 2.275, 0, 0.031, 0.074, 6.29, 8);
  for (const s of [-1, 1]) {
    beam(mast, dark, [0, 4.53, 0], [s * 1.45, 4.56 + s * 0.18, 0], 0.056);
    rope(
      mast,
      tar,
      [
        [0, 5.35, 0],
        [s * 1.04, 2.64, 0],
        [s * 2.21, -0.19, 0.72],
      ],
      0.015,
      6,
    );
    rope(
      mast,
      hemp,
      [
        [s * 1.41, 4.56 + s * 0.18, 0],
        [s * 0.59, 3.72, 0],
        [0, 3.48, 0],
      ],
      0.015,
      5,
    );
  }
  for (const side of [-1, 1]) {
    let last;
    for (let j = -6; j <= 6; j++) {
      const t = j / 6;
      const p = [2.56 * t, -0.136 + 0.24 * t * t, side * (0.07 + 0.729 * (1 - t * t))];
      if (last) {
        beam(mast, timber, last, p, 0.079);
        const dx = p[0] - last[0],
          dz = p[2] - last[2];
        box(
          mast,
          'oak',
          dark,
          (last[0] + p[0]) / 2,
          (last[1] + p[1]) / 2 - 0.421,
          (last[2] + p[2]) / 2 - 0.081 * side,
          Math.hypot(dx, dz) + 0.05,
          0.92,
          0.108,
          [-0.18 * side, -Math.atan2(dz, dx), Math.atan2(p[1] - last[1], dx), 'YZX'],
        );
      }
      last = p;
    }
  }
  for (let i = -5; i <= 5; i++)
    box(mast, 'oak', timber, 0.423 * i, -0.214, 0.0, 0.417, 0.088, 1.38 * (1 - (i / 6) ** 2));
  // Boathouse on piles at the recess of the eastern inlet.
  const shed = group(g, '东湾船坞', 13.51, 0.177, -10.21, -0.39);
  house(K, shed, {
    name: '帆具铺',
    at: [0, 0, 0],
    width: 3.79,
    depth: 3.11,
    eaves: 3.15,
    rise: 1.23,
    paint: 0x799492,
  });
  const path = group(shed, '临水廊', -0.94, 0, -0.95, Math.PI / 2);
  layDeck(K, path, 0, 0, 4.87, 6.55);
  for (const z of [1.25, -0.63, -3.12]) {
    box(shed, 'oak', dark, -0.95, -0.247, z, 6.53, 0.245, 0.21);
    for (const x of [-3.99, -1.75, 0.94, 2.13]) box(shed, 'oak', dark, x, -0.923, z, 0.183, 2.29, 0.18);
  }
  for (const x of [-3.99, -1.67, 0.63, 2.12]) {
    box(shed, 'oak', dark, x, 0.515, 1.25, 0.144, 1.11, 0.142);
    box(shed, 'fire', 0xffca72, x, 1.13, 1.25, 0.121, 0.204, 0.128);
  }
  box(shed, 'oak', timber, -0.94, 0.815, 1.25, 6.31, 0.099, 0.101);
}

// Collect rain at discrete drip edges. The particles follow gravity in world space.
export function gutterRain() {
  const rng = seeded(600),
    vertices = [],
    seeds = [];
  const runs = [
    [[-2.715, 3.37, 6.241], [-1.12, 4.189, 6.241], 44],
    [[-8.217, 2.275, -1.084], [-2.12, 2.064, -0.83], 69],
    [[3.62, 2.528, 0.315], [8.646, 2.528, -1.387], 61],
    [[2.95, 3.311, -1.145], [1.246, 3.311, -6.317], 33],
    [[-8.689, 5.16, -2.375], [-5.067, 7.53, -2.225], 34],
    [[-5.067, 7.53, -2.225], [-1.478, 5.16, -2.083], 39],
    [[3.021, 3.303, -0.736], [5.793, 5.56, -1.646], 26],
    [[5.793, 5.56, -1.646], [8.54, 3.303, -2.577], 27],
    [[-2.77, 3.18, 6.27], [-1.38, 3.18, 6.27], 18],
  ];
  for (const [a, b, count] of runs)
    for (let i = 0; i < count; i++) {
      const t = rng();
      const pt = new T.Vector3(...a).lerp(new T.Vector3(...b), t);
      const phase = rng(),
        speed = rng(0.63, 1.45);
      vertices.push(...pt.toArray(), ...pt.toArray());
      seeds.push(phase, speed, phase, speed);
    }
  return { vertices, seeds };
}
