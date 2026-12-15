import * as T from 'three';
import { pi, V } from './kit.js';
export function profile(K, g, c, rows, n = 10, crease = 0) {
  const xyz = [],
    uv = [],
    indices = [];
  for (let j = 0; j < rows.length; j++) {
    const [y, w, d = w, z = 0] = rows[j];
    for (let i = 0; i < n; i++) {
      const a = (2 * pi * i) / n,
        fold =
          1 +
          crease *
            (n === 36
              ? Math.cos(a * 9 + j * 0.22) + 0.35 * Math.sin(a * 14 - j * 0.73)
              : 0.72 * Math.sin(a * 4 + j * 1.34) + 0.51 * Math.cos(a * 7 - j * 0.71));
      xyz.push(w * fold * Math.sin(a), y, z + d * fold * Math.cos(a));
      uv.push(i / n, j / (rows.length - 1));
      const k = j * n + i,
        b = j * n + ((i + 1) % n);
      if (j) indices.push(k - n, b - n, k, k, b - n, b);
      if (i > 0 && i < n - 1) {
        if (j === 0) indices.push(0, b, k);
        if (j === rows.length - 1) indices.push(j * n, k, b);
      }
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(xyz, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const item = K.mesh(g, geo, 'plain', c);
  const col = geo.attributes.color;
  for (let i = 0; i < col.count; i++) {
    const row = Math.floor(i / n),
      a = (2 * pi * (i % n)) / n;
    const ridge = n === 36 ? Math.cos(a * 9 + row * 0.22) : Math.sin(a * 4 + row * 1.34);
    const v = 0.94 + crease * (2.97 * ridge + 1.79 * Math.sin(7.81 * i) - 1.65 * Math.cos(row * 2.83));
    col.setXYZ(i, col.getX(i) * v, col.getY(i) * v, col.getZ(i) * v);
  }
  return item;
}
export function limb(K, g, c, a, b, radii) {
  const delta = V(...b).sub(V(...a)),
    length = delta.length();
  const m = profile(
    K,
    g,
    c,
    radii.map((r, i) => [(i * length) / (radii.length - 1), r]),
    8,
    0.053,
  );
  m.position.set(...a);
  m.quaternion.setFromUnitVectors(V(0, 1, 0), delta.normalize());
  return m;
}

// Taper a strip around a curved surface. Each section has two edges.
export function panel(K, g, color, sections) {
  const p = [],
    uv = [],
    idx = [];
  for (const [j, [a, b]] of sections.entries()) {
    const i = 2 * j;
    p.push(...a, ...b);
    uv.push(0, j / (sections.length - 1), 1, j / (sections.length - 1));
    if (j) idx.push(i - 2, i - 1, i, i, i - 1, i + 1);
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return K.mesh(g, geo, 'plain', color);
}
export function cord(K, g, c, points, r = 0.004, steps = 5) {
  return K.rope(g, c, points, r, steps, 'plain', 4);
}
export function soften(K, g, c, x, y, z, a, b, d, angle = 0) {
  const item = K.orb(g, 'plain', c, x, y, z, a, b, d, 7);
  item.rotation.z = angle;
  return item;
}

// A single sleeve from the shoulder cap to the crook of the elbow.
// Keep the local ring frame parallel while the centreline bends down.
export function sleeve(K, g, coat, s, a, b) {
  const steps = [
    [1.466, 0.036, 0],
    [1.449, 0.069, 0.07],
    [1.42, 0.091, 0.15],
    [1.383, 0.104, 0.24],
    [1.34, 0.102, 0.39],
    [1.285, 0.095, 0.55],
    [1.267, 0.104, 0.62],
    [1.245, 0.092, 0.68],
    [1.195, 0.087, 0.82],
    [1.18, 0.096, 0.84],
    [1.163, 0.088, 0.88],
    [b[1] + 0.008, 0.084, 0.98],
    [b[1] - 0.023, 0.072, 1],
    [b[1] - 0.044, 0.052, 1],
  ];
  const rows = steps.map(([y, r, t]) => [y, r, r * 1.05, a[2] + (b[2] - a[2]) * t]).reverse();
  const cloth = profile(K, g, coat, rows, 14, 0.064);
  const p = cloth.geometry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [y, , t] = steps[steps.length - 1 - Math.floor(i / 14)];
    const pleat = 0.023 * Math.sin((2 * Math.PI * i) / 14 + 2 * t) * s;
    p.setX(i, p.getX(i) + a[0] + (b[0] - a[0]) * t);
    p.setY(i, y + pleat);
  }
  cloth.geometry.computeVertexNormals();
}
