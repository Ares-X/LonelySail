import sceneLabels from '../../../core/scene-identifiers.js';
import * as T from 'three';
import { pi, seeded } from './kit.js';
import { timber, dark, iron, hemp } from './fittings.js';

// Axis from tail to nose. Paint the back, belly and gill directly on the rings.
function herring(K, g, x, y, z, yaw, scale) {
  const body = K.group(g, sceneLabels["herring"], x, y, z, yaw);
  body.rotation.x = 0.86;
  body.rotation.order = 'YXZ';
  body.scale.setScalar(scale);
  const geo = new T.SphereGeometry(1, 8, 6);
  geo.rotateZ(-pi / 2);
  const p = geo.attributes.position;
  const skin = K.mesh(body, geo, 'plain', 0xffffff);
  const tones = [0xc9cbbf, 0x8d9da0, 0x3d4d53, 0x20292f].map((c) => new T.Color(c));
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i),
      v = p.getY(i);
    const r = 0.83 + 0.36 * u;
    p.setXYZ(i, u * 0.245, v * 0.081 * r, p.getZ(i) * 0.055 * r + 0.034 * u * u);
    const tint = tones[v > 0.65 ? 3 : v > 0.22 ? 2 : v > -0.36 ? 1 : 0];
    skin.geometry.attributes.color.setXYZ(i, tint.r, tint.g, tint.b);
  }
  geo.computeVertexNormals();
  for (const s of [-1, 1]) {
    K.mesh(
      body,
      new T.OctahedronGeometry(1).scale(0.068, 0.032, 0.011),
      'plain',
      0x627687,
      -0.257,
      s * 0.024,
      0.035,
      [0, 0, -s * 0.48],
    );
    K.cyl(body, 'iron', 0x151e24, 0.194, 0.014, 0.022 + s * 0.036, 0.009, 0.009, 0.007, 6, [
      pi / 2,
      0,
      0,
    ]);
  }
  K.mesh(
    body,
    new T.OctahedronGeometry(1).scale(0.063, 0.025, 0.01),
    'plain',
    0x455969,
    0.016,
    0.067,
    0,
    [0, 0, -0.36],
  );
  return body;
}

export function fishRack(K, parent, x, y, z) {
  const { box, group, rope, rand } = K;
  const g = group(parent, sceneLabels["fish-drying-rack"], x, y, z);
  for (const i of [-1, 1]) box(g, 'oak', timber, i * 0.94, 0.99, 0, 0.09, 2.05, 0.09);
  box(g, 'oak', timber, 0, 1.83, 0, 2.15, 0.073, 0.07);
  for (let i = -3; i <= 3; i++) {
    const u = i * 0.24,
      v = rand(1.14, 1.36);
    rope(
      g,
      hemp,
      [
        [u, 1.85, -0.04],
        [u, 1.84, 0.05],
        [u, v + 0.215, 0.05],
      ],
      0.009,
      4,
    );
    const fish = herring(K, g, u, v, .053, rand(-.66,.66) * (K.aged ? 2 : 1), rand(.82,1.06) * (K.aged && i % 3 === 0 ? .74 : 1));
    fish.rotation.set(rand(-.13,.13),fish.rotation.y,-pi/2+rand(-.18,.18),'YXZ');
  }
  return g;
}

export function fishBox(K, parent, x, y, z, angle = 0) {
  const g = K.group(parent, sceneLabels["fish-market-todays-catch"], x, y, z, angle);
  const rng = seeded(408);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const h = 0.079 + i * 0.147;
      K.box(g, 'oak', timber, 0, h, s * 0.354, 1.164, 0.136, 0.033, null, rng(0.77, 1.24));
      K.box(g, 'oak', timber, s * 0.56, h, 0, 0.044, 0.136, 0.68, null, rng(0.77, 1.24));
      for (const end of [-1, 1])
        K.cyl(g, 'iron', iron, end * 0.515, h, s * 0.372, 0.012, 0.012, 0.013, 6, [pi / 2, 0, 0]);
    }
    for (const end of [-1, 1])
      K.box(g, 'oak', dark, end * 0.508, 0.316, s * 0.303, 0.065, 0.632, 0.064);
    K.box(g, 'oak', 0xffe7b9, 0, 0.598, s * 0.355, 1.17, 0.023, 0.046);
  }
  K.box(g, 'oak', dark, 0, 0.475, 0, 1.13, 0.048, 0.68);
  for (let j = 0; j < 2; j++)
    for (let i = 0; i < 5; i++)
      herring(
        K,
        g,
        (j - 0.5) * 0.49 + rng(-0.033, 0.033),
        0.548 + rng(0, 0.03),
        -0.232 + i * 0.118,
        ((i + j) % 2) * pi + rng(-0.38, 0.38),
        rng(0.74, 0.96),
      );
  for (let i = 0; i < 3; i++)
    herring(K, g, -0.307 + i * 0.305, 0.635, rng(-0.12, 0.1), rng(0.62, 1.76), 0.87);
  return g;
}

// A cross-laid cord cage following a float's latitude circles.
export function glassFloat(K, parent, x, y, z, r = 0.22) {
  const g = K.group(parent, sceneLabels["glass-net-float"], x, y, z);
  K.orb(g, 'iron', K.aged ? 0x35665a : 0x499894, 0, 0, 0, r, r, r, 14);
  for (const sign of [-1, 1])
    for (let i = 0; i < 8; i++) {
      const path = [];
      for (let j = 0; j <= 12; j++) {
        const a = pi * (0.08 + (0.84 * j) / 12),
          b = (i * pi) / 4 + sign * a * 1.09;
        const radius = (r + 0.007) * Math.sin(a);
        path.push([Math.cos(b) * radius, (r + 0.007) * Math.cos(a), Math.sin(b) * radius]);
      }
      K.rope(g, 0xc8af86, path, 0.009, 12, 'plain', 3);
    }
  K.hoop(g, 'plain', hemp, 0, r, 0, r * 0.26, 0.018);
  K.hoop(g, 'plain', hemp, 0, r + 0.052, 0, 0.052, 0.013, [0, 0, 0]);
}
export function markerFloats(K, parent, x, y, z) {
  const g = K.group(parent, sceneLabels["net-marker-float"], x, y, z);
  for (let i = 0; i < 3; i++) {
    const px = 0.168 * i,
      h = -0.67 - 0.27 * Math.sin(1.87 * i);
    K.rope(
      g,
      hemp,
      [
        [0.03, 0, 0],
        [px * 0.49, h * 0.5, 0.042],
        [px, h, 0],
      ],
      0.013,
      5,
    );
    K.cyl(g, 'plain', 0xe2d6b4, px, h, 0, 0.032, 0.096, 0.19, 9);
    K.cyl(g, 'plain', 0xb54326, px, h - 0.134, 0, 0.096, 0.087, 0.078, 9);
    K.cyl(g, 'plain', 0xd3c5aa, px, h - 0.211, 0, 0.087, 0.052, 0.08, 9);
  }
}

export function gull(K, parent, x, y, z) {
  const g = K.group(parent, sceneLabels["black-tailed-gull"], x, y, z, -0.38);
  for (const s of [-1, 1]) {
    K.beam(g, 0xd29b50, [0, 0.014, s * 0.044], [-0.017, 0.131, s * 0.037], 0.014, 0.012, 'plain');
    K.beam(g, 0xd29b50, [0, 0.014, s * 0.044], [-0.064, 0.007, s * 0.051], 0.015, 0.014, 'plain');
  }
  K.orb(g, 'plain', 0xf0eadd, 0, 0.185, 0, 0.212, 0.108, 0.097);
  K.orb(g, 'plain', 0xfffbef, -0.152, 0.296, 0, 0.088, 0.089, 0.082);
  K.cyl(g, 'plain', 0xe7a24e, -0.282, 0.286, 0, 0.007, 0.028, 0.12, 7, [0, 0, pi / 2]);
  for (const s of [-1, 1]) {
    K.orb(g, 'plain', 0x18171a, -0.183, 0.309, s * 0.075, 0.012, 0.012, 0.009, 5);
    K.orb(g, 'plain', 0x758597, 0.069, 0.212, s * 0.066, 0.206, 0.066, 0.045).rotation.z = 0.12;
    K.mesh(
      g,
      new T.OctahedronGeometry(1).scale(0.132, 0.022, 0.038),
      'plain',
      0x2c3946,
      0.253,
      0.236,
      s * 0.043,
      [0, 0, 0.12],
    );
  }
  return g;
}
