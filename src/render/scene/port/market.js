import { pi } from './kit.js';
import { mossBanks, patch, shakes } from './decay.js';
import { cargo, dark, hemp, timber } from './fittings.js';
import { fishBox } from './harvest.js';

// The open shed over the fish tables. shore-buildings.js puts the dark underside of the roof in place.
export function fishMarket(K, g, { width: w, depth: d, eaves: h }) {
  const { rand } = K.aged, across = w + 0.84, deep = d + 0.86, rise = 1.8, ridge = 0.18 * deep;
  for (const [turn, run, eave, head, z] of [[0, across / 2, deep, 0.36, 0], [pi, across / 2, deep, 0.36, 0],
    [-pi / 2, deep / 2 - ridge, across, 0, ridge], [pi / 2, deep / 2 - ridge, across, 0, -ridge]]) {
    const face = K.group(g, 'shakes', 0, h + rise, z - d / 2);
    face.rotation.set(0, turn, -Math.atan2(rise, run), 'YXZ');
    face.userData.siding = true;
    const span = Math.hypot(rise, run);
    shakes(K, face, 1, { from: 0, to: span + 0.05, back: -eave / 2, front: eave / 2, head, course: 0.25, lift: 0.02, gone: 0.035, shade: 0.8 });
    mossBanks(K, face, 1, span * 0.6, span - 0.3, -eave * 0.28, eave * 0.28, 0.06, 5, 611 + Math.round(turn * 9 + run * 31));
  }
  const frame = K.group(g, 'frame');
  frame.userData.siding = true;
  for (const u of [-1, 0, 1]) for (const z of [-0.32, 0.32 - d]) {
    const x = u * (w / 2 - 0.27);
    K.box(frame, 'oak', dark, x, h / 2, z, 0.25, h, 0.25, [rand(-0.012, 0.012), rand(-0.1, 0.1), rand(-0.014, 0.014)], 1, true);
    K.box(frame, 'rock', 0x877f70, x, 0.1, z, 0.46, 0.34, 0.45).userData.slab = true;
    for (const s of [-1, 1]) K.beam(frame, timber, [x + s * 0.12, h - 0.98, z], [x + s * 0.7, h - 0.16, z], 0.11);
  }
  for (const z of [-0.32, 0.32 - d]) K.box(frame, 'oak', dark, 0, h - 0.1, z, w + 0.2, 0.24, 0.24, null, 1, true);
  patch(K, frame, 1.7, h - 0.1, -0.18, 0.9, 0.21, 0.02);
  // Tables scrubbed pale, one leg propped on a stone.
  for (const [i, x] of [-3, 0, 3].entries()) {
    const table = K.group(g, 'table', x, 0, -1.05, rand(-0.04, 0.04));
    table.userData.siding = true;
    for (let j = 0; j < 5; j++) K.box(table, 'oak', timber, rand(-0.04, 0.04), 0.82, (j - 2) * 0.27, 2.6, 0.06, 0.262, null, rand(0.8, 1.3));
    for (const s of [-1, 1]) {
      for (const v of [-1, 1]) K.beam(table, dark, [s * 1.08, 0, v * 0.55], [s * 0.98, 0.8, v * 0.42], 0.1);
      K.box(table, 'oak', dark, s * 1.02, 0.34, 0, 0.07, 0.11, 1);
    }
    fishBox(K, table, [-0.45, 0.5, -0.2][i], 0.85, 0.05, [0.1, -0.14, 0.05][i]).scale.setScalar(0.8);
  }
  cargo(K, g, 0.55, 0, -4.9, 0.3, 'code', 'barrel');
  cargo(K, g, -0.35, 0, -5.1, 0.1, 'code');
  cargo(K, g, -4.6, 0, -4.7, -0.2, 'code').scale.setScalar(1.15);
  cargo(K, g, 3.9, 0, -4.8, 0.2, 'code', 'bucket');
  K.rope(g, hemp, [[-5.1, h - 0.25, -0.32], [-4.95, 1.5, -0.2], [-4.7, h - 0.7, -0.32]], 0.018, 14);
}
