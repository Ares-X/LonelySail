import sceneLabels from '../../../core/scene-identifiers.js';
import { pi } from './kit.js';
export const timber = 0xe2c8a6,
  dark = 0x867465,
  tar = 0x504a4a,
  brass = 0xad8147,
  iron = 0x393638,
  hemp = 0x92724e;

// A hanging and a standing fitting share the same cage and emitting origin.
export function lantern(K, parent, x, y, z, s = 1, energy = 1) {
  const { group, cyl, hoop, beam, lightPoints, anchor } = K;
  const g = group(parent, sceneLabels["brass-storm-lantern"], x, y, z);
  g.scale.setScalar(s);
  cyl(g, 'fire', 0x85958d, 0, 0, 0, 0.118, 0.117, 0.29, 18);
  for (const sign of [-1, 1]) {
    cyl(g, 'iron', iron, 0, 0.17 * sign, 0, 0.154, 0.158, 0.045);
    hoop(g, 'iron', brass, 0, 0.075 * sign, 0, 0.136, 0.011);
  }
  for (let i = 0; i < 6; i++) {
    let a = (pi * i) / 3,
      u = 0.136 * Math.cos(a),
      v = 0.136 * Math.sin(a);
    beam(g, iron, [u, -0.174, v], [u, 0.18, v], 0.019, 0.021, 'iron');
  }
  cyl(g, 'iron', brass, 0, 0.235, 0, 0.071, 0.195, 0.084);
  if (s >= 1) {
    for (const [y, r] of [
      [0.194, 0.194],
      [0.28, 0.072],
      [-0.2, 0.154],
    ])
      hoop(g, 'iron', 0x674b37, 0, y, 0, r, 0.008);
    cyl(g, 'iron', 0x675342, 0, 0.352, 0, 0.038, 0.092, 0.032, 12);
    for (let j = 0; j < 8; j++) {
      const a = j * pi * 0.25;
      cyl(
        g,
        'iron',
        0x453a30,
        0.156 * Math.sin(a),
        -0.174,
        0.156 * Math.cos(a),
        0.009,
        0.009,
        0.014,
        5,
        [pi / 2, a, 0, 'YXZ'],
      );
    }
  }
  cyl(g, 'iron', iron, 0, 0.305, 0, 0.055, 0.074, 0.075);
  cyl(g, 'iron', iron, 0, -0.22, 0, 0.153, 0.102, 0.059);
  hoop(g, 'iron', iron, 0, 0.401, 0, 0.068, 0.012, [0, 0, 0]);
  cyl(g, 'iron', brass, 0, -.116, 0, .042, .097, .072);
  cyl(g, 'iron', iron, 0, -.067, 0, .028, .034, .041);
  cyl(g, 'plain', 0x271d17, 0, -.022, 0, .012, .017, .057, 7);
  if (energy) lightPoints.push({ at: anchor(g, sceneLabels["wick"], 0, 0, 0), energy });
  return g;
}
export function bollard(K, g, x, z, top = 1.03, wrap = true) {
  const { cyl, hoop, box } = K;
  cyl(g, 'oak', dark, x, (top - 2.6) / 2, z, 0.131, 0.158, top + 2.6, 10);
  cyl(g, 'iron', iron, x, top - 0.06, z, 0.14, 0.14, 0.085, 10);
  cyl(g, 'plain', 0x735f4b, x, top, z, 0.119, 0.119, 0.01, 10);
  if (wrap)
    for (let i = 0; i < 4; i++)
      hoop(
        g,
        'plain',
        i % 2 ? hemp : 0xa48660,
        x,
        top - 0.17 - i * 0.034,
        z,
        0.145,
        0.023,
        [pi / 2 + 0.03, 0, 0.022],
        11,
      );
  box(g, 'iron', iron, x, top - 0.06, z + 0.14, 0.026, 0.027, 0.018);
}
export function winch(K, parent, x, y, z, angle = 0) {
  const { group, box, beam, cyl, hoop, rope, anchor } = K;
  const g = group(parent, sceneLabels["quayside-crane"], x, y, z, angle);
  box(g, 'oak', dark, 0, 2.21, 0, 0.24, 4.7, 0.25);
  box(g, 'oak', timber, -0.82, 4.24, 0, 2.6, 0.23, 0.21, [0, 0, 0.035]);
  beam(g, dark, [0, 2.72, 0], [-1.39, 4.17, 0], 0.16, 0.18);
  for (const u of [-1, 1]) beam(g, dark, [0, 1.1, 0], [0, 0, u * 0.7], 0.15, 0.15);
  for (const j of [0.52, 1.25, 4.02, 4.46]) box(g, 'iron', iron, 0, j, 0, 0.265, 0.107, 0.271);
  for (const j of [-1.91, -1.55, -0.22, 0.29])
    box(g, 'iron', iron, j, 4.24 + j * 0.035, 0, 0.093, 0.25, 0.236);
  for (let i = 0; i < 2; i++) {
    cyl(g, 'iron', dark, -1.59, 3.61, 0.063 - i * 0.126, 0.165, 0.165, 0.058, 12, [pi / 2, 0, 0]);
    cyl(g, 'iron', brass, -1.59, 3.61, 0.095 - i * 0.19, 0.047, 0.047, 0.02, 9, [pi / 2, 0, 0]);
  }
  rope(
    g,
    tar,
    [
      [-1.62, 4.24, 0],
      [-1.59, 3.59, 0],
      [-1.59, 3.3, 0],
    ],
    0.024,
    5,
  );
  rope(
    g,
    iron,
    [
      [-1.59, 3.38, 0],
      [-1.54, 3.28, 0],
      [-1.6, 3.17, 0],
      [-1.68, 3.21, 0],
      [-1.68, 3.28, 0],
    ],
    0.024,
  );
  rope(
    g,
    tar,
    [
      [-0.14, 0.76, 0],
      [-1.85, 4.04, 0],
      [-1.91, 4.29, 0],
      [-1.33, 4.4, 0],
      [-0.28, 4.35, 0],
    ],
    0.021,
    15,
  );
  hoop(g, 'iron', iron, -0.01, 0.86, 0.28, 0.32, 0.039, [0, 0, 0]);
  for (let i = 0; i < 4; i++)
    box(g, 'iron', iron, 0, 0.86, 0.28, 0.634, 0.032, 0.03, [0, 0, (pi * i) / 4]);
  cyl(g, 'oak', dark, 0, 0.86, 0, 0.155, 0.155, 0.62, 10, [pi / 2, 0, 0]);
  anchor(g, sceneLabels["lower-pulley-attachment"], -1.6, 3.17, 0);
  return g;
}
export function fishRack(K, parent, x, y, z) {
  const { box, group, rope, orb, rand } = K;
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
        [u, v + 0.14, 0.05],
      ],
      0.009,
      4,
    );
    const f = group(g, sceneLabels["silver-fish"], u, v, 0.05);
    f.rotation.z = rand(-0.15, 0.15);
    orb(f, 'iron', 0x879698, 0, 0, 0, 0.068, 0.237, 0.044);
    orb(f, 'plain', 0xd1bf99, 0.033, -0.02, 0.013, 0.036, 0.186, 0.031);
    orb(f, 'plain', 0x131719, -0.009, -0.15, 0.034, 0.012, 0.012, 0.01, 6);
    for (let side of [-1, 1])
      orb(f, 'plain', 0x677171, 0.029 * side, 0.25, 0, 0.029, 0.086, 0.017, 6).rotation.z =
        -side * 0.43;
  }
  return g;
}
export function cargo(K, parent, x, y, z, yaw, route, style = 'barrel') {
  const { group, model, cyl, box, rand } = K;
  const g = group(parent, style, x, y, z, yaw);
  if (route !== 'code') {
    const id =
      route === 'kit'
        ? { barrel: 'barrel_a', crate: 'crate_a', bucket: 'creels_a', coil: 'rope_coil_a' }
        : {
            barrel: 'oak-barrel',
            crate: 'delivery-crate',
            bucket: 'old-oak-bucket',
            coil: 'coiled-rope',
          };
    const o = model(g, id[style], 0, 0, 0, 1);
    return o;
  }
  if (style === 'coil') {
    // A loose line coiled on itself, including the tail falling over the turns.
    const turns = Array.from({length: 91}, (_,i) => {
      const a = i*pi/8, r = .23-.008*Math.sin(.47*a)-.017*Math.sin(.13*a);
      return [Math.cos(a)*r+.014*Math.sin(a*.34),.024+.042*i/16,.83*r*Math.sin(a)];
    });
    turns.push([-.056,.24,-.244],[.115,.052,-.265],[.288,.027,-.193]);
    K.rope(g, hemp, turns, .022, 124);
  } else if (style === 'crate') {
    for (const s of [-1, 1])
      for (let j = 0; j < 4; j++) {
        box(g, 'oak', timber, 0, 0.063 + j * 0.114, s * 0.283, 0.86, 0.103, 0.036);
        box(g, 'oak', timber, s * 0.41, 0.063 + j * 0.114, 0, 0.04, 0.103, 0.53);
        box(g, 'oak', dark, s * 0.371, 0.234, s * 0.24, 0.06, 0.47, 0.06);
      }
    box(g, 'oak', dark, 0, 0.04, 0, 0.78, 0.07, 0.54);
  } else {
    if (style === 'bucket') g.scale.setScalar(0.55);
    for (let i = 0; i < 14; i++) {
      const a = (pi * 2 * i) / 14;
      for (const s of [-1, 1])
        box(
          g,
          'oak',
          timber,
          0.31 * Math.sin(a),
          0.45 + s * 0.22,
          0.31 * Math.cos(a),
          0.143,
          0.45,
          0.042,
          [s * -0.135, a, 0, 'YXZ'],
          rand(0.63, 1.13),
        );
    }
    for (let j of [0.09, 0.31, 0.62, 0.81])
      cyl(
        g,
        'iron',
        iron,
        0,
        j,
        0,
        j < 0.2 || j > 0.69 ? 0.329 : 0.36,
        j < 0.2 || j > 0.69 ? 0.329 : 0.36,
        0.055,
        14,
      );
    cyl(g, 'oak', dark, 0, 0.884, 0, 0.301, 0.301, 0.025, 14);
  }
  return g;
}
