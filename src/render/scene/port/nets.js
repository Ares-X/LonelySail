import * as T from 'three';
import { pi } from './kit.js';
import { dark } from './fittings.js';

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
