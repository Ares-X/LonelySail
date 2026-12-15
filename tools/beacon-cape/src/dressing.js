import * as T from 'three';
import { pi } from './kit.js';
import { hemp, dark, timber } from './fittings.js';

// Knotted nets: two diagonal sets of cords constrained to the same sag surface.
export function hangingNet(K, g, x, y, z, w, h) {
  const { rope } = K;
  function knot(u, v) {
    return [x + w * u, y - h * v - 0.36 * Math.sin(pi * u), z + 0.074 * Math.cos(u * 6 + v * 2)];
  }
  for (let sign of [-1, 1])
    for (let i = -9; i <= 20; i++) {
      const points = [];
      for (let j = 0; j <= 9; j++) {
        let u = (i + j) / 20;
        if (u >= 0 && u <= 1) points.push(knot(sign > 0 ? u : 1 - u, j / 9));
      }
      if (points.length > 1) rope(g, 0x614f3e, points, 0.005, points.length - 1, 'plain', 3);
    }
  for (let v of [0, 1])
    rope(
      g,
      0x715c41,
      Array.from({ length: 10 }, (_, i) => knot(i / 9, v)),
      0.014,
    );
}
export function canvasLoad(K, g, x, y, z) {
  const { box, mesh } = K;
  box(g, 'oak', dark, x, y + 0.32, z, 1.14, 0.621, 0.73);
  const sheet = new T.PlaneGeometry(1, 1, 30, 26);
  const p = sheet.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i),
      v = p.getY(i);
    const over = Math.max(0, Math.abs(u) - 0.29) * 2.19 + Math.max(0, Math.abs(v) - 0.242) * 1.93;
    const crease = Math.sin(u * 44 + v * 3) * 0.021 + Math.cos(v * 31 + u * 7) * 0.016;
    p.setXYZ(
      i,
      Math.tanh(u * 4.17) * 0.694 + crease,
      0.715 - over + crease,
      Math.tanh(v * 5) * 0.501 + crease,
    );
  }
  sheet.computeVertexNormals();
  mesh(g, sheet, 'cloth', 0xad946a, x, y, z);
}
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

// Attach the top row to the very same catenary that holds the pegs.
// Use the packed range so the washing can catch the wind without a draw per sheet.
export function washingLine(K, g) {
  const pins = [
    [-1.67, 4.57, -6.46],
    [0.03, 4.11, -6.77],
    [1.67, 4.29, -6.91],
  ];
  const cord = new T.CatmullRomCurve3(pins.map((p) => new T.Vector3(...p)));
  K.rope(g, hemp, pins, 0.016, 24);
  for (const [x, h, z] of [pins[0], pins[2]])
    K.box(g, 'oak', dark, x, (h + 0.88) / 2, z, 0.085, h - 0.68, 0.085);
  const dyes = [0xa8553c, 0xffefcf, 0x853d29, 0x697e85, 0xede5cb];
  dyes.forEach((dye, j) => {
    const panel = new T.PlaneGeometry(1, 1, 9, 5);
    const p = panel.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i),
        v = 0.5 - p.getY(i);
      const pin = cord.getPoint(0.5 + (j - 2) * 0.167 + 0.146 * u);
      const fold = Math.sin(13 * u + j + v) * 0.046;
      p.setXYZ(
        i,
        pin.x + 0.117 * v,
        pin.y - v * (0.75 + 0.19 * Math.sin(j * 2) + fold),
        pin.z + v * (0.125 + fold) + fold * 0.22,
      );
    }
    panel.computeVertexNormals();
    const cloth = K.mesh(g, panel, 'cloth', dye);
    K.onPack.set(cloth, (packed, start, n) => {
      const { position, uv } = packed.attributes;
      const rest = position.array.slice(3 * start, 3 * (start + n));
      K.animated.push((time) => {
        for (let i = 0; i < n; i++) {
          const v = 1 - uv.getY(i + start),
            x = rest[3 * i];
          position.setZ(
            i + start,
            rest[3 * i + 2] + 0.106 * v * v * Math.sin(time * 2.5 + x * 2.8 - v),
          );
        }
        position.addUpdateRange(3 * start, 3 * n);
        position.needsUpdate = true;
      });
    });
  });
}
