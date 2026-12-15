import * as T from 'three';
import { pi } from './kit.js';
import { hemp, dark, timber } from '../../../src/render/scene/port/fittings.js';

export { hangingNet, canvasLoad } from '../../../src/render/scene/port/nets.js';
export function street(K, g) {
  const { box, model, group, beam, rope } = K;
  const quay = group(g, '西侧泊位', -13.24, 0, -2.33, 0.334);
  box(quay, 'oak', dark, 0, -0.15, 0, 5.82, 0.29, 1.69);
  for (const x of [-2.65, -0.02, 2.41]) {
    box(quay, 'oak', dark, x, -0.36, 0.714, 0.164, 3.19, 0.178);
    box(quay, 'fire', 0xffb963, x, 1.32, 0.714, 0.093, 0.187, 0.093);
  }
  const h = 6.47;
  const tender = model(quay, 'dock_boat_row_a', 0, -0.5, 3.12, 1.86, -0.09, false);
  box(tender, 'oak', dark, 0, -0.315, 0, 3.83, 0.071, 1.49);
  K.cyl(quay, 'oak', dark, 0, h * 0.5 - 0.4, 3.12, 0.026, 0.078, h, 8);
  beam(quay, dark, [-1.77, h * 0.63, 3.12], [1.77, h * 0.69, 3.12], 0.071);
  for (let xx of [-2.53, 2.51])
    rope(
      quay,
      hemp,
      [
        [0, h - 0.54, 3.12],
        [xx * 0.68, h * 0.32, 3.12],
        [xx, -0.35, 3.12],
      ],
      0.016,
      6,
      'plain',
      3,
    );
}
// Section-built clinker hull with external strakes and inner frames.
// Local sea at -0.54 m. Mooring lines use the animated boat's local axes.
export function dory(K, g) {
  const { box, beam } = K;
  const section = (u, t, side) => [
    2.27 * u,
    0.145 * Math.pow(u, 4) - 0.843 + t * 0.861,
    side * (0.055 + 0.765 * (1 - Math.pow(Math.abs(u), 2.15))) * (0.334 + 0.666 * Math.pow(t, 0.64)),
  ];
  for (const s of [-1, 1]) {
    for (let i = -7; i < 7; i++) {
      const u = i / 7,
        v = (i + 1) / 7;
      for (let j = 0; j < 5; j++) {
        const t = (j + 0.5) / 5;
        const a = section(u, t, s),
          b = section(v, t, s);
        const [x, y, z] = a;
        const dx = b[0] - x,
          dz = b[2] - z;
        const roll = s * 0.29;
        box(
          g,
          'oak',
          j % 2 ? 0xd6b892 : timber,
          (x + b[0]) / 2,
          (y + b[1]) / 2,
          (z + b[2]) / 2,
          Math.hypot(dx, dz) + 0.056,
          0.191,
          0.067,
          [roll, -Math.atan2(dz, dx), Math.atan2(b[1] - y, dx), 'YZX'],
        );
      }
      beam(g, dark, section(u, 1, s), section(v, 1, s), 0.087, 0.081);
      if (i % 2 === 0) beam(g, dark, section(u, 0.32, s), section(u, 1, s), 0.078, 0.068);
    }
  }
  // Inset watertight lining continues beneath the benches to the stems.
  const floor = new T.PlaneGeometry(1, 1, 28, 10);
  const p = floor.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = 2 * p.getX(i),
      v = 2 * p.getY(i);
    const [x, y, z] = section(u, 0.49, 1);
    p.setXYZ(i, x, y + 0.019 * (1 - v * v), -z * v * 1.01);
  }
  floor.computeVertexNormals();
  K.mesh(g, floor, 'oak', dark);
  for (const s of [-1, 1]) {
    const board = new T.PlaneGeometry(1, 1, 28, 6),
      a = board.attributes.position;
    for (let i = 0; i < a.count; i++) {
      const u = -s * 2 * a.getX(i),
        v = 0.5 + a.getY(i);
      const [x, y, z] = section(u, 0.49 + 0.51 * v, s);
      a.setXYZ(i, x, y, z * 0.984);
    }
    board.computeVertexNormals();
    K.mesh(g, board, 'oak', timber);
  }
  for (let j = -1; j <= 1; j++)
    box(g, 'oak', timber, 1.08 * j, -0.163, 0, 0.288, 0.065, j ? 1.24 : 1.56);
  for (let s of [-1, 1]) {
    box(g, 'oak', dark, 2.266 * s, -0.24, 0, 0.144, 1.05, 0.19);
  }
  for (const s of [-1, 1]) {
    const oar = K.group(g, '木桨', 0.04, -0.083, 0.23 * s, s * 0.138);
    K.cyl(oar, 'oak', timber, 0, 0, 0, 0.02, 0.036, 2.45, 8, [0, 0, pi / 2]);
    K.box(oar, 'oak', timber, 1.405, 0.004, 0, 0.514, 0.043, 0.16, [0.19, 0, 0]);
    K.cyl(oar, 'plain', 0x584433, 0.51, 0, 0, 0.042, 0.042, 0.133, 8, [0, 0, pi / 2]);
  }
  for (let j = 0; j < 6; j++)
    K.hoop(g, 'plain', hemp, -1.1, -0.111 + j * 0.03, 0.13, 0.184 + 0.037 * Math.sin(j), 0.024);
}

export {washingLine} from '../../../src/render/scene/port/upper-street.js';
