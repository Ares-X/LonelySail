import * as T from 'three';
import { seeded, pi } from './kit.js';
import { house } from '../../../src/render/scene/port/houses.js';
import { lantern, timber, dark } from '../../../src/render/scene/port/fittings.js';
import { thrift } from '../../../src/render/scene/port/patina.js';

// d runs inland along -Z. Each plot describes the centre of the actual building,
// not a grid cell. Yaw is measured from the downhill (+Z) direction.
export const plots = [
  // name, x, d, sill, yaw, width, depth, eaves, rise, wall, stone
  ['盐仓', -11.91, 8.92, 0.62, 0.63, 3.62, 3.49, 2.76, 1.12, 0x90958d, true],
  ['网匠宅', -5.88, 11.34, 1.66, 0.39, 4.28, 3.86, 5.13, 1.95, 0x789294, false],
  ['船东宅', 5.39, 10.91, 1.27, -0.52, 4.92, 3.93, 4.78, 1.79, 0xc3b194, true],
  ['染帆作坊', -11.44, 15.23, 3.11, 1.02, 5.12, 3.74, 3.19, 1.72, 0x976952, false],
  ['小酒馆', -2.74, 17.68, 3.63, 0.68, 4.06, 4.45, 4.88, 1.55, 0xcaa681, true],
  ['望海楼', 8.24, 17.91, 3.88, -1.06, 4.38, 4.19, 5.54, 2.26, 0xb7afa0, true],
  ['灰石居', 14.42, 21.25, 3.05, -0.23, 3.48, 3.14, 2.89, 1.37, 0x84968a, false],
  ['坡顶小屋', -7.71, 23.66, 5.14, 0.31, 4.27, 3.29, 3.13, 1.9, 0xcac3ae, true],
  ['旧驿站', 3.27, 24.13, 5.63, -0.72, 4.4, 3.65, 3.52, 1.81, 0x9b735d, false],
  ['守塔人小屋', -5.54, 29.37, 6.98, 1.05, 3.23, 3.73, 2.71, 1.41, 0xc7bca9, true],
].map(([name, x, d, y, yaw, w, l, h, r, paint, stone]) => ({
  name,
  x,
  d,
  y,
  yaw,
  w,
  l,
  h,
  r,
  paint,
  stone,
  c: Math.cos(yaw),
  s: Math.sin(yaw),
}));
const smooth = (a, b, x) => T.MathUtils.smoothstep(x, a, b);
export function plotDistance(p, x, d) {
  const u = x - p.x,
    v = d - p.d;
  return Math.max(Math.abs(u * p.c + v * p.s) - p.w * 0.5, Math.abs(v * p.c - u * p.s) - p.l * 0.5);
}
const first = 4.714,
  run = 0.402;
const landings = [
  [8, 11],
  [18, 22],
  [30, 33],
  [41, 45],
  [54, 57],
  [62, 65],
];
const treads = Array.from({ length: 65 }, (_, i) => {
  const steps =
    i + 1 - landings.reduce((sum, [lo, hi]) => sum + Math.max(0, Math.min(i + 1, hi) - lo), 0);
  return steps * 0.17;
});
export function lane(d) {
  const x =
    -1.12 * smooth(6.1, 10.4, d) +
    3.37 * smooth(10.4, 17.1, d) -
    4.06 * smooth(17.1, 24.45, d) +
    1.02 * smooth(25, 31, d);
  const width = 1.44 - 0.42 * smooth(6, 23, d) + 0.135 * Math.sin(0.88 * d + 2.37);
  const i = Math.min(treads.length - 1, Math.max(0, Math.floor((d - first) / run)));
  return { x, width, y: d < first ? 0 : treads[i] };
}

// Door walks join each other before entering the main stair. Heights at
// intermediate bends keep the cross streets from dropping into gullies.
const walks = {
  盐仓: [
    [-10.2, 5.48, 0.31],
    [-9.74, 4.58, 0],
  ],
  网匠宅: [
    [-4.4, 8.42, 1.19],
    [-2.74, 8.73, 1.36],
  ],
  船东宅: [
    [2.22, 8.39, 0.93],
    [0.66, 8.6, 1.36],
  ],
  染帆作坊: [
    [-9.33, 14.36, 2.58],
    [-7.64, 14.98, 2.67],
    [-5.85, 14.73, 2.86],
    [-4.21, 14.06, 2.94],
    [-2.06, 14.32, 3.07],
    [-0.12, 14.84, 3.23],
  ],
  小酒馆: [[-2.06, 14.32, 3.07]],
  望海楼: [
    [4.67, 16.73, 3.64],
    [3.42, 16.4, 3.74],
  ],
  灰石居: [
    [12.31, 18.51, 2.94],
    [11.53, 16.12, 2.66],
    [10.17, 14.83, 2.97],
    [7.85, 14.54, 3.13],
    [6.11, 14.82, 3.28],
    [4.67, 16.73, 3.64],
  ],
  坡顶小屋: [
    [-5.63, 20.83, 4.92],
    [-3.21, 21.52, 5.26],
    [-1.16, 20.73, 5.1],
  ],
  旧驿站: [
    [0.55, 22.32, 5.44],
    [-0.42, 22.62, 5.44],
  ],
  守塔人小屋: [[-2.37, 27.53, 6.8]],
};
const paths = plots.flatMap((p) => {
  const u = -0.21 * p.w,
    v = p.l * 0.5 + 0.73;
  const points = [[p.x + u * p.c + v * p.s, p.d + u * p.s - v * p.c, p.y - 0.29], ...walks[p.name]];
  return points.slice(1).map(([x, d, y], i) => {
    const [a, b, h] = points[i];
    const dx = x - a,
      dd = d - b;
    return { a, b, h, dx, dd, dy: y - h, length: Math.hypot(dx, dd) };
  });
});
function footpath(x, d) {
  let dist = 1.19,
    bed = 0;
  for (const { a, b, h, dx, dd, dy, length } of paths) {
    if (Math.abs(x - a) > length + dist || Math.abs(d - b) > length + dist) continue;
    const t = T.MathUtils.clamp(((x - a) * dx + (d - b) * dd) / (length * length), 0, 1);
    const r = Math.hypot(x - a - t * dx, d - b - t * dd);
    if (r < dist) {
      dist = r;
      bed = h + t * dy;
    }
  }
  return { dist, bed };
}
function steppingStones(K, g) {
  const rand = seeded(5589);
  for (const { a, b, h, dx, dd, dy, length } of paths) {
    const count = Math.ceil(length / 0.44);
    for (let i = 0; i < count; i++) {
      const t = (i + 0.5) / count;
      const x = a + dx * t,
        d = b + dd * t;
      const r = lane(d);
      if (Math.abs(x - r.x) < r.width + 0.24 || d < 4.75) continue;
      K.box(
        g,
        'rock',
        0xbbac91,
        x + rand(-0.047, 0.048),
        h + dy * t - 0.174,
        -d,
        rand(0.68, 1.04),
        0.402,
        length / count - 0.014,
        [0, Math.atan2(-dx, dd) + rand(-0.064, 0.064), rand(-0.047, 0.047)],
        rand(0.79, 1.25),
      );
    }
  }
}
// Overlapping headlands with two eroded inlets. The signed field also drives
// the coastal foam so the water does not assume a round island.
const lobes = [
  [-6, 11.8, 10.3, 9],
  [2.6, 11.31, 9.66, 7.77],
  [-13.89, 14.72, 6.36, 7.14],
  [-1.7, 19.1, 13.9, 10.24],
  [11.4, 21.51, 9.62, 6.75],
  [18.89, 24.6, 4.87, 4.14],
  [-4.05, 26.4, 9.83, 8.65],
  [2.4, 29.25, 8.34, 6.44],
  [-1.64, 33.87, 6.35, 5.94],
  [-15.55, 6.1, 2.38, 4.4],
  [-11.17, 30.79, 3.66, 3.65],
];
export function shore(x, d) {
  let edge = -99;
  const u = x + 0.71 * Math.sin(0.61 * d) + 0.27 * Math.sin(1.76 * d + 0.52 * x);
  const v = d + 0.54 * Math.sin(0.83 * x - 0.31 * d) + 0.29 * Math.cos(2.1 * x + d);
  for (const [cx, cd, w, l] of lobes)
    edge = Math.max(edge, (1 - Math.sqrt(((u - cx) / w) ** 2 + ((v - cd) / l) ** 2)) * Math.min(w, l));
  return edge + 0.14 * Math.sin(3 * x + 1.75 * d) + 0.086 * Math.sin(2.55 * d - 5 * x);
}
// Sample once per viewer. Values in metres, positive inland.
export function coastalField(size = 192) {
  const data = new Uint8Array(size * size);
  for (let i = 0; i < data.length; i++) {
    const x = (((i % size) + 0.5) * 52) / size - 26,
      d = ((Math.floor(i / size) + 0.5) * 52) / size - 4;
    data[i] = Math.round(255 * T.MathUtils.clamp(0.5 + shore(x, d) / 10, 0, 1));
  }
  const tex = new T.DataTexture(data, size, size, T.RedFormat);
  tex.magFilter = tex.minFilter = T.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}
export function elevation(x, d) {
  const bank = shore(x, d);
  const path = lane(d);
  const grit =
    0.54 * Math.sin(0.71 * x + 0.43 * d) +
    0.38 * Math.sin(1.127 * d - 0.29 * x) +
    0.22 * Math.sin(1.35 * x + d * 1.42) +
    0.11 * Math.cos(4 * x - 0.17 * d);
  const dome = (cx, cd, w, l) => Math.exp(-(((x - cx) / w) ** 2 + ((d - cd) / l) ** 2));
  let y =
    0.306 * (d - 5) -
    0.011 * x * x +
    grit +
    2.24 * dome(-13, 18, 6, 6) +
    2.55 * dome(11, 23, 7, 6) +
    1.94 * dome(-2, 33, 6, 5);
  y = Math.max(0.07 + 0.39 * grit, y);
  // Cut small level strips only under sills, blend back into the hillside.
  for (const p of plots) {
    const r = plotDistance(p, x, d);
    if (r < 1.68)
      y = T.MathUtils.lerp(p.y - 0.108 + Math.max(0, r) * 0.05 * grit, y, smooth(0.19, 1.68, r));
  }
  y = T.MathUtils.lerp(7.43 + 0.052 * grit, y, smooth(2.05, 4.08, Math.hypot(x + 0.79, d - 32.51)));
  const walk = footpath(x, d);
  if (walk.dist < 1.19) y = T.MathUtils.lerp(walk.bed - 0.064, y, smooth(0.36, 1.19, walk.dist));
  if (d < 31.34)
    y = T.MathUtils.lerp(
      path.y - 0.25,
      y,
      smooth(path.width - 0.02, path.width + 1.27, Math.abs(x - path.x)),
    );
  const lower = smooth(7.48, 9.51, d);
  if (d < 9.51 && Math.abs(x) < 10.3)
    y = Math.min(y, -0.096 + lower * 3.4 + smooth(7.93, 10.3, Math.abs(x)) * 1.21);
  if (d < 5.23) y = Math.min(y, -0.19 + smooth(4.7, 5.23, d));
  return T.MathUtils.lerp(-2.41, y, smooth(-0.37, 1.01 + 0.5 * Math.sin(x * 0.57), bank));
}
// Project each steep triangle across the dominant plane, keeping the
// world-space grain continuous across adjacent faces of the same aspect.
function cliffUV(geo) {
  const { position: p, uv } = geo.attributes;
  const a = new T.Vector3(),
    b = a.clone(),
    c = a.clone();
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i);
    b.fromBufferAttribute(p, i + 1);
    c.fromBufferAttribute(p, i + 2);
    const n = b.sub(a).cross(c.sub(a)).normalize();
    const side = Math.abs(n.x) > Math.abs(n.z);
    for (let j = i; j < i + 3; j++) {
      const x = p.getX(j),
        y = p.getY(j),
        z = p.getZ(j);
      const u = side ? z : x;
      if (Math.abs(n.y) < 0.64) uv.setXY(j, u * 0.346 + y * 0.058, y * 0.372 - u * 0.037);
      else uv.setXY(j, x * 0.28, -z * 0.28);
    }
  }
  return geo;
}
function bedrock(K, g) {
  const rand = seeded(9413),
    points = [],
    uv = [],
    index = [];
  const nx = 85,
    nd = 69,
    step = 0.6;
  for (let j = 0; j <= nd; j++)
    for (let i = 0; i <= nx; i++) {
      const x = -24 + i * step + rand(-0.118, 0.118),
        d = 0.4 + j * step + rand(-0.118, 0.118);
      const y = elevation(x, d);
      points.push(x, y, -d);
      uv.push(0.239 * x + 0.087 * y, 0.239 * d + 0.128 * y);
      if (i && j) {
        const a = j * (nx + 1) + i,
          b = a - nx - 1;
        if (Math.max(...[b - 1, b, a, a - 1].map((k) => points[3 * k + 1])) > -1.65)
          index.push(b - 1, b, a, b - 1, a, a - 1);
      }
    }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  const terrain = cliffUV(geo.toNonIndexed());
  K.mesh(g, terrain, 'rock', 0xffffff);
  const { color, normal, position } = terrain.attributes;
  const rock = new T.Color(0xa1978b),
    green = new T.Color(0xa2ac62),
    ochre = new T.Color(0xdbc495);
  for (let i = 0; i < color.count; i++) {
    const x = position.getX(i),
      y = position.getY(i),
      z = position.getZ(i);
    const vegetation = smooth(0.46, 0.91, normal.getY(i)) * smooth(-0.06, 0.8, y);
    const road = lane(-z);
    const dirt =
      1 -
      Math.min(smooth(0.4, 1.16, footpath(x, -z).dist), smooth(road.width, 3.26, Math.abs(x - road.x)));
    const tone = rock
      .clone()
      .lerp(green, vegetation)
      .lerp(ochre, dirt * 0.58)
      .multiplyScalar(0.92 + 0.119 * Math.sin(x * 1.79 + z));
    color.setXYZ(i, tone.r, tone.g, tone.b);
  }
}

// Broken strata lean together into the prevailing wind. Flat faces and
// uneven ledges keep cliff silhouettes legible from the far side.
function outcrop(K, g, x, d, foot, height, r, rand) {
  const p = [],
    uv = [],
    idx = [],
    n = 7;
  const radii = Array.from({ length: n }, () => rand(0.73, 1.21));
  const angle = rand(0, pi),
    lean = rand(0.09, 0.41) * r;
  for (const [j, [y, w]] of [
    [0, 0.94],
    [0.56, 1.02],
    [0.91, 0.77],
    [1, 0.49],
  ].entries()) {
    for (let i = 0; i < n; i++) {
      const a = (i * pi * 2) / n + angle + 0.06 * j;
      const u = Math.sin(a) * radii[i] * w,
        v = Math.cos(a) * radii[i] * w;
      const Y = y * height + u * r * 0.215 + rand(-0.08, 0.08) * r;
      p.push(u * r + lean * y, Y, v * r * 0.784);
      uv.push((u + v * 0.48) * r * 0.39, Y * 0.395 + v * 0.19);
      const k = j * n + i,
        b = j * n + ((i + 1) % n);
      if (j) idx.push(k - n, b - n, k, k, b - n, b);
      if (j === 3 && i > 0 && i < n - 1) idx.push(j * n, k, b);
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  const flat = cliffUV(geo.toNonIndexed());
  flat.computeVertexNormals();
  K.mesh(g, flat, 'rock', 0x98918a, x, foot, -d, null, rand(0.72, 1.38));
}
function foreshore(K, g) {
  const rand = seeded(17321);
  for (let i = 0; i < 1550; i++) {
    const x = rand(-22, 25),
      d = rand(1, 41),
      bank = shore(x, d);
    if (Math.abs(bank) > 0.9 || (d < 5 && Math.abs(x) < 14)) continue;
    const y = elevation(x, d),
      r = rand(0.45, 1.48) + Math.max(0, y) * 0.124;
    const height = Math.max(1.77, y * rand(0.59, 0.94) + 2.44) + rand(-0.195, 0.62);
    outcrop(K, g, x, d, -2.58, height, r, rand);
    if (y > 3.1)
      outcrop(K, g, x + 0.73 * r, d + 0.41 * r, -2.2, height * rand(0.39, 0.79), r * 0.91, rand);
  }
}
export function pine(K, g, x, d, h, rand, y = elevation(x, d)) {
  const lean = h * rand(0.09, 0.22);
  const trunk = K.group(g, '海松', x, y - 0.24, -d, rand(-0.43, 0.48));
  K.beam(trunk, 0x574534, [0, 0, 0], [lean, h, 0], 0.047 * h, 0.039 * h);
  for (let i = 0; i < 10; i++) {
    const t = 0.49 + 0.054 * i,
      a = i * 2.4;
    const r = h * (1.37 - t) * rand(0.19, 0.45),
      u = lean * t + Math.cos(a) * r,
      v = Math.sin(a) * r;
    if (i % 2 === 0) K.beam(trunk, dark, [lean * t, h * (t - 0.12), 0], [u, h * t, v], 0.037);
    const crown = new T.IcosahedronGeometry(1, 0).scale(r * 0.94 + 0.14, h * 0.093, r * 0.79 + 0.122);
    K.mesh(
      trunk,
      crown,
      'moss',
      i < 5 ? 0x4d765d : 0x89a780,
      u,
      t * h,
      v,
      [0, a, rand(-0.31, 0.19)],
      1.6,
    );
  }
}
function vegetation(K, g) {
  const rand = seeded(8256);
  for (const [x, d, h] of [
    [-15, 12, 3.27],
    [-15.82, 13.3, 2.4],
    [-8.91, 18.73, 4.21],
    [-9.87, 19.1, 2.25],
    [11.82, 24.21, 3.54],
    [12.66, 24.78, 2.37],
    [7.46, 29.17, 4.65],
    [5.76, 29.83, 2.53],
    [-3.96, 34.18, 2.42],
    [-12.73, 26.25, 3.79],
    [9.75, 9.8, 2.95],
  ])
    pine(K, g, x, d, h, rand);
  for (let j = 0; j < 198; j++) {
    const x = rand(-17, 20),
      d = rand(5, 37),
      y = elevation(x, d);
    if (
      y < 0.21 ||
      footpath(x, d).dist < 0.78 ||
      shore(x, d) < 1.51 ||
      plots.some((p) => plotDistance(p, x, d) < 0.55) ||
      Math.abs(x - lane(d).x) < 1.92
    )
      continue;
    thrift(K, g, x, y - 0.043, -d, rand(0.285, 0.89), j * 53);
  }
}
export function island(K, g) {
  bedrock(K, g);
  foreshore(K, g);
  vegetation(K, g);
  steppingStones(K, g);
  const rand = seeded(834);
  for (const p of plots) {
    const home = house(K, g, {
      name: p.name,
      at: [p.x + p.s * p.l * 0.5, p.y, -p.d + p.c * p.l * 0.5],
      yaw: p.yaw,
      width: p.w,
      depth: p.l,
      eaves: p.h,
      rise: p.r,
      stone: p.stone,
      paint: p.paint,
      style: p.stone ? 0x817976 : 0x6c716b,
    });
    K.box(home, 'rock', 0x989082, 0, -0.85, -p.l / 2, p.w + 0.079, 1.7, p.l + 0.07);
    for (let i = 0; i < 2; i++)
      K.box(home, 'rock', 0xb6a99a, -p.w * 0.21, -0.178 - i * 0.14, 0.27 + i * 0.28, 1.43, 0.185, 0.31);
    // A short rail follows the downhill edge of the plot, easing into the slope.
    let previous;
    for (let j = 0; j <= 4; j++) {
      const u = p.w * (0.54 - 0.168 * j),
        v = p.l * 0.5 + 1.02 + 0.24 * Math.sin(j * 1.31);
      const x = p.x + p.c * u + p.s * v,
        d = p.d + p.s * u - p.c * v;
      if (Math.abs(x - lane(d).x) < lane(d).width + 0.35 || shore(x, d) < 1.3) break;
      if (footpath(x, d).dist < 0.49) break;
      const y = elevation(x, d);
      K.box(g, 'oak', dark, x, y + 0.218, -d, 0.096, 1.21, 0.104, [0, p.yaw, rand(-0.06, 0.06)]);
      const next = [x, y + 0.747, -d];
      if (previous) K.beam(g, timber, previous, next, 0.087);
      previous = next;
    }
  }
}

// Share the edges of neighbouring wedge-shaped treads. Paths can turn
// without opening triangular cracks between the steps.
export function stairStreet(K, g) {
  const rand = seeded(73),
    rail = [null, null];
  const point = (d, t) => lane(d).x + lane(d).width * t;
  for (const [i, y] of treads.entries()) {
    const a = first + i * run,
      b = a + run,
      mid = (a + b) / 2;
    const cuts =
      i < 16
        ? [-1, rand(-0.59, -0.32), rand(-0.15, 0.15), rand(0.37, 0.63), 1]
        : [-1, rand(-0.34, 0.33), 1];
    for (let j = 1; j < cuts.length; j++) {
      const top = y + rand(-0.006, 0.006);
      const stone = K.box(
        g,
        'rock',
        0xc5bcac,
        0,
        top - 0.421,
        -mid,
        1,
        0.842,
        run + 0.004,
        null,
        rand(0.68, 1.18),
      );
      const geo = stone.geometry,
        p = geo.attributes.position;
      for (let v = 0; v < p.count; v++) {
        const d = p.getZ(v) > 0 ? a : b;
        p.setX(v, point(d, p.getX(v) > 0 ? cuts[j] - 0.003 : cuts[j - 1] + 0.003));
      }
      geo.computeVertexNormals();
    }
    for (const s of [-1, 1]) {
      const x = point(mid, s),
        side = (s + 1) / 2;
      if (i < 12 || i > 43 || (s < 0 && i < 24)) {
        const curb = K.box(
          g,
          'rock',
          0x9a907d,
          x,
          y - 0.181,
          -mid,
          0.251,
          0.726,
          0.42,
          null,
          rand(0.75, 1.21),
        );
        const p = curb.geometry.attributes.position;
        for (let j = 0; j < p.count; j++) p.setX(j, p.getX(j) + point(p.getZ(j) > 0 ? a : b, s) - x);
        curb.geometry.computeVertexNormals();
      }
      if ((i === 1 && s === 1) || (i === 14 && s === -1))
        lantern(K, g, x, y + 0.346, -mid, 0.663, i === 1 ? 1.69 : 1.26);
      if (i % 4 === 0 || i === 11 || i === 23 || i === 43) {
        if (i > 11 && i < 43 && !(s === -1 && i <= 23)) {
          rail[side] = null;
          continue;
        }
        const post = [x, y + 0.963, -mid];
        K.box(g, 'oak', dark, x, y + 0.36, -mid, 0.105, 1.25, 0.113);
        if (rail[side]) K.beam(g, timber, rail[side], post, 0.098);
        rail[side] = post;
      }
    }
  }
  for (const [i, d] of [5.93, 13.19, 21.74].entries()) {
    const s = i === 1 ? 1 : -1,
      { x, width, y } = lane(d);
    const post = x + s * (width + 0.103);
    K.box(g, 'oak', dark, post, y + 1.238, -d, 0.122, 2.99, 0.122);
    K.box(g, 'oak', timber, post - s * 0.257, y + 2.525, -d, 0.754, 0.093, 0.091);
    lantern(K, g, post - s * 0.537, y + 2.201, -d, 0.76, [3.94, 8.2, 0][i]);
  }
}
