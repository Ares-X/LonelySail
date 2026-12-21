import sceneLabels from '../../../core/scene-identifiers.js';
import { seeded, pi } from './kit.js';
import { dark, timber, iron, hemp, lantern } from './fittings.js';

// Threshold, patched apron boards and hand-forged hardware, in facade space.
export function repairs(K, g, half, shop) {
  const { box, beam, cyl } = K;
  const rand = seeded(shop ? 341 : 964);
  const x = shop ? 2.08 : 0,
    w = shop ? 1.31 : 2.08;
  box(g, 'oak', timber, x, 0.064, 0.164, w + 0.24, 0.121, 0.42, [0.027, 0, 0.007]);
  if (shop) {
    for (const y of [0.38, 1.91]) {
      box(g, 'iron', iron, x + 0.443, y, 0.195, 0.434, 0.066, 0.025, [0, 0, rand(-0.052, 0.052)]);
      cyl(g, 'iron', iron, x + 0.631, y, 0.211, 0.025, 0.029, 0.157, 7);
      for (const u of [0.286, 0.532])
        cyl(g, 'iron', 0x83634a, x + u, y, 0.213, 0.014, 0.018, 0.022, 6, [pi / 2, 0, 0]);
    }
    box(g, 'iron', iron, x - 0.435, 1.053, 0.193, 0.12, 0.217, 0.025);
    K.hoop(g, 'iron', 0xb18348, x - 0.435, 1.023, 0.239, 0.059, 0.013, [0.19, 0, 0], 10);
    cyl(g, 'iron', 0x926b45, x - 0.435, 1.084, 0.22, 0.022, 0.022, 0.069, 8, [pi / 2, 0, 0]);
    // A timber splice and lapped flashings catch rain above the fascia.
    box(g, 'oak', 0xb9a183, -0.914, 3.096, 0.198, 1.19, 0.137, 0.061, [0, 0, -0.024]);
    for (let j = 0; j < 7; j++)
      box(
        g,
        'iron',
        0x565951,
        -half + ((j + 0.5) * half * 2) / 7,
        3.162,
        0.139,
        (half * 2) / 7 + 0.02,
        0.034,
        0.239,
        [0.163, 0, rand(-0.019, 0.019)],
      );
    for (const x of [-2.48, -1.3, -0.31, 1.21, 2.61]) {
      box(g, 'iron', iron, x, 3.038, 0.237, 0.081, 0.252, 0.045);
      for (const sign of [-1, 1])
        cyl(g, 'iron', 0xa67e5a, x, 3.038 + sign * 0.071, 0.267, 0.015, 0.019, 0.019, 7, [
          pi / 2,
          0,
          0,
        ]);
    }
    for (const u of [-0.445, 0.445]) {
      const tie = K.group(g, sceneLabels["canopy-tie"], u * half * 1.91, 2.39 - u * 0.19, 1.731);
      for (let j = 0; j < 4; j++)
        K.hoop(tie, 'plain', hemp, j * 0.021, 0, 0, 0.068, 0.012, [0, pi / 2, 0.045], 8);
      K.rope(
        tie,
        hemp,
        [
          [0.036, 0.02, 0.071],
          [0.057, -0.132, 0.078],
          [0.026, -0.159, 0.091],
          [0.046, -0.262, 0.068],
        ],
        0.011,
        6,
      );
    }
  } else {
    const side = K.group(g, sceneLabels["west-wall-guide-lamp"], -half, 0, -0.38, -pi / 2);
    box(side, 'oak', dark, 0, 2.388, 0.146, 0.178, 0.739, 0.094);
    box(side, 'oak', timber, 0, 2.595, 0.395, 0.098, 0.093, 0.677);
    beam(side, dark, [0, 2.291, 0.19], [0, 2.586, 0.478], 0.062);
    cyl(side, 'iron', iron, 0, 2.514, 0.618, 0.018, 0.018, 0.174, 7);
    lantern(K, side, 0, 2.119, 0.618, 0.815, 3.45);
    for (const s of [-1, 1]) {
      const u = s * (half - 0.268);
      for (let j = 0; j < 2; j++)
        box(g, 'iron', 0x634f39, u, 0.23 + j * 0.115, 1.37, 0.166, 0.045, 0.181);
      box(g, 'oak', 0xac987c, u, 1.003, 1.446, 0.116, 1.213, 0.039, [0.003, 0, s * 0.037]);
      for (let j = 0; j < 3; j++)
        cyl(g, 'iron', iron, u, 0.524 + j * 0.464, 1.478, 0.018, 0.018, 0.018, 6, [pi / 2, 0, 0]);
    }
  }
}
