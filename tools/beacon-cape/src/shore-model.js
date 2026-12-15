import * as T from 'three';
import { createKit } from './kit.js';
import { pine, upperStreet } from '../../../src/render/scene/port/upper-street.js';
import { house } from '../../../src/render/scene/port/houses.js';
import { lantern, bollard, cargo, winch, timber, dark } from '../../../src/render/scene/port/fittings.js';
import { fishBox } from '../../../src/render/scene/port/harvest.js';
import { shores, ground } from './shores.js';

function terrain(id, maps) {
  const home = id === 'home';
  const g = new T.PlaneGeometry(home ? 440 : 162, home ? 266 : 162, home ? 440 : 162, home ? 266 : 162);
  g.rotateX(-Math.PI / 2);
  g.translate(...(home ? [0, 0, -173] : shores.cape.tower.map((v, i) => (i === 1 ? 0 : v))));
  const p = g.attributes.position,
    colors = [],
    c = new T.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i),
      y = ground(id, x, z);
    p.setY(i, y);
    const slope = Math.hypot(ground(id, x + 0.5, z) - y, ground(id, x, z + 0.5) - y);
    c.set(y < 2.2 ? 0x9b927d : slope > 0.22 ? 0x817c73 : 0x78805a);
    c.multiplyScalar(
      0.88 +
        0.045 * Math.sin(x * 0.53 + z * 0.22) +
        0.1 * Math.cos(x * 0.19 - z * 0.13) +
        0.08 * Math.sin(z * 0.07 + x * 0.039),
    );
    colors.push(c.r, c.g, c.b);
  }
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  g.computeVertexNormals();
  // UVs in metres keep the same rock grain on either shore.
  const uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 6, p.getZ(i) / 6);
  const surface = new T.Mesh(
    g,
    new T.MeshStandardMaterial({
      vertexColors: true,
      map: maps['bedrock-albedo'],
      color: new T.Color(2.1, 2.1, 2.1),
    }),
  );
  surface.receiveShadow = true;
  return surface;
}

function path(K, root, { name, points, width, flight }, wood) {
  const g = K.group(root, name);
  for (let i = 1; i < points.length; i++) {
    if(points[i]===flight?.end) {
      upperStreet(K,g,flight);
      continue;
    }
    const [x, y, z] = points[i - 1],
      [a, b, c] = points[i];
    const len = Math.hypot(a - x, c - z);
    const run = K.group(g, '路段', x, y, z, Math.atan2(a - x, c - z));
    const count = wood ? Math.ceil(len / 0.29) : b === y ? Math.ceil(len / 1.3) : Math.round((b - y) / 0.166);
    const step = len / count,
      rise = (b - y) / count;
    for (let j = 0; j < count; j++) {
      const depth = wood ? 0.17 : 0.47;
      K.box(
        run,
        wood ? 'oak' : 'rock',
        wood ? timber : 0xb6a997,
        0,
        (j + 1) * rise - depth / 2 + 0.035,
        (j + 0.5) * step,
        width,
        depth,
        step + (wood ? -0.009 : 0.018),
        null,
        K.rand(0.8, 1.12),
      );
    }
    if (wood || b - y > 2) {
      for (const side of [-1, 1]) {
        const edge = side * (width / 2 - 0.1),
          spans = Math.ceil(len / 3.1);
        for (let j = 0; j <= spans; j++) {
          if (name === '固定栈桥' && side === 1 && Math.abs((len * j) / spans - 37) < 1.1) continue;
          const h = wood ? 4.5 : 1.35;
          K.cyl(
            run,
            'oak',
            dark,
            edge,
            ((b - y) * j) / spans + 1 - h / 2,
            (len * j) / spans,
            0.09,
            0.112,
            h,
            8,
          );
        }
        // Leave a two-metre opening in the shore-side rail for the boathouse.
        if (name === '固定栈桥' && side === 1) {
          for (const [start, end] of [
            [0, 35.9],
            [38.1, len],
          ])
            K.beam(run, timber, [edge, 0.89, start], [edge, 0.89, end], 0.105, 0.1);
        } else K.beam(run, timber, [edge, 0.89, 0], [edge, 0.89 + b - y, len], 0.105, 0.1);
      }
    }
  }
}

function market(K, g) {
  for (const x of [-5, 0, 5]) for (const z of [0, -6]) K.box(g, 'oak', dark, x, 1.7, z, 0.22, 3.4, 0.22);
  for (const s of [-1, 1])
    K.box(g, 'oak', 0x544f4a, 0, 3.77, -3 + s * 1.7, 11.6, 0.21, 3.74, [s * 0.35, 0, 0]);
  for (let i = -1; i <= 1; i++) {
    K.box(g, 'oak', timber, i * 3, 0.5, -1, 2, 0.96, 0.83);
    fishBox(K, g, i * 3, 0.98, -1, 0.08 * i);
  }
}
function bench(K, g, x, y, z) {
  K.box(g, 'oak', timber, x, y + 0.49, z, 2.5, 0.105, 0.52);
  for (const s of [-1, 1]) K.box(g, 'oak', dark, x + s * 0.91, y + 0.24, z, 0.18, 0.48, 0.48);
}
function south(K, g) {
  const { box, cyl, beam } = K;
  for (let i = -20; i < 20; i++) box(g, 'rock', 0xa39a89, i * 3 + 1.5, -0.49, -55.32, 2.98, 4.98, 0.88);
  for (const lot of shores.home.lots.slice(0, 5)) {
    const [x, , z] = lot.at;
    for (let j = -60; j > z; j--) box(g, 'rock', 0xa99a80, x, 1.92, j, 2.15, 0.21, 0.97);
  }
  const quay = K.group(g, '系船桩', 0, 2, 0);
  for (const [i, x] of [-53, -32, 20, 29, 39, 54].entries()) {
    const cleat = K.group(quay, '系船桩 ' + (i + 1), x, 0, -56);
    bollard(K, cleat, 0, 0);
  }
  for (const x of [-54, -31, -15, 1, 17, 29, 43, 56]) {
    const z = -57, y = 2;
    cyl(g, 'oak', dark, x, y + 1.31, z, 0.082, 0.13, 2.62);
    lantern(K, g, x, y + 2.89, z);
  }
  box(g, 'oak', dark, -11.3, 3.5, -68.62, 1.5, 1.25, 0.16);
  box(g, 'plain', 0xceb987, -11.34, 3.5, -68.5, 0.76, 0.82, 0.04);
  box(g, 'oak', 0xb5ac9c, -8, 11, -72, 2.6, 3.12, 2.6);
  box(g, 'oak', dark, -8, 12.61, -72, 3, 0.27, 3);
  cyl(g, 'oak', timber, -8, 14, -72, 0.055, 0.071, 3.24);
  box(g, 'cloth', 0xa64c36, -7.13, 14.83, -72, 1.67, 0.82, 0.05);
  bench(K, g, 18.3, 2, -64);
  cargo(K, g, 21, 2, -64, 0, 'mix');
  for (const dx of [-1, 1]) {
    beam(g, dark, [54 + dx * 0.79, 2, -64], [54 + dx * 0.79, 3, -64], 0.17, 0.17);
    beam(g, timber, [54, 2.2, -64], [54 + dx, 3, -64], 0.17, 0.17);
    box(g, 'oak', dark, 55 + dx * 1.3, 1.05, -54, 0.29, 0.21, 11, [0.25, 0, 0]);
  }
  K.model(g, 'dock_boat_row_a', 54, 3, -64, 1.03, 0);
  winch(K, g, 44, 2, -60, 0);
  // The existing lighter and the fixed quay are separate surfaces.
  box(g, 'oak', dark, 24, 0.55, 19, 4.9, 1.1, 16.4);
  for (let i = 0; i < 20; i++) {
    const x = -76 + (i % 5) * 2,
      z = -179 - Math.floor(i / 5) * 2.5;
    box(g, 'rock', 0xaaa99c, x, 26.5, z, 0.72, 1.19, 0.23, [0, 0, 0.12 * Math.sin(i * 1.9)]);
  }
  for (const [x, z, y] of [
    [-41, -90, 5.6],
    [47, -94, 5.6],
    [-12, -124, 14],
    [45, -125, 14],
  ]) {
    for (let i = 0; i < 4; i++) box(g, 'plain', 0x5d6740, x + i * 1.38, y + 0.14, z, 1.1, 0.29, 5);
  }
  for (const x of [-79, -62]) box(g, 'rock', 0x89887f, x, 26.42, -182, 0.53, 0.86, 17);
  box(g, 'rock', 0x858278, -70.5, 26.42, -190, 17, 0.86, 0.53);
  bench(K, g, -73, 26, -176);
  pine(K, g, -65, 184, 6.1, K.rand, 26);
}
function headland(K, g) {
  const { box, cyl } = K;
  const [x, y, z] = shores.cape.tower;
  // Unlit silhouette only. In the game the existing lighthouse owns its lens.
  for (let i = 0; i < 6; i++)
    cyl(
      g,
      'plain',
      i === 3 || i === 4 ? 0x974331 : 0xd4ccad,
      x,
      y + 1.5 + i * 3,
      z,
      2.16 - i * 0.14,
      2.3 - i * 0.14,
      3,
      20,
    );
  cyl(g, 'iron', 0x383737, x, y + 18.22, z, 2.2, 2.2, 0.44, 20);
  cyl(g, 'iron', 0x374956, x, y + 19.5, z, 1.28, 1.28, 2.12, 12);
  cyl(g, 'iron', 0x493533, x, y + 21.12, z, 0.16, 1.63, 1.16, 12);
  box(g, 'oak', dark, x, y + 1.28, z - 2.22, 1.47, 2.56, 0.26);
  box(g, 'iron', 0x504740, x - 21, y + 1.12, z + 1.82, 1.25, 2.19, 0.19);
  box(g, 'oak', timber, -22, 1.52, 16, 6.2, 0.48, 18.8);
  for (const dx of [-2.78, 2.78]) for (const dz of [-8, 0, 8]) bollard(K, g, -22 + dx, 16 + dz, 2.71);
  box(g, 'oak', dark, -28, 3.16, 14.84, 0.16, 2.83, 0.16);
  box(g, 'oak', timber, -28, 4.53, 15.16, 0.15, 0.17, 0.81);
  lantern(K, g, -28, 4.09, 15.28, 1.17);
  bench(K, g, x - 11.5, y, z - 1.3);
  cargo(K, g, x - 7.5, y, z - 1.45, 0.18, 'mix');
  for (let i = 0; i < 12; i++)
    cyl(
      g,
      'oak',
      timber,
      x - 12.87,
      y + 0.1 + 0.2 * Math.floor(i / 4),
      z - 0.9 - (i % 4) * 0.22,
      0.102,
      0.102,
      0.93,
      7,
      [0, 0, Math.PI / 2],
    );
  for (let i = 0; i < 20; i++) box(g, 'oak', timber, -48, 1.697, 17.28 + 0.29 * i, 2.12, 0.18, 0.28);
  for (const dx of [-0.93, 0.93]) cyl(g, 'oak', dark, -48 + dx, -0.22, 19, 0.115, 0.15, 4.47);
  for (const dx of [-1, 1]) K.beam(g, dark, [-48, 2, 24], [-48 + dx, 2.8, 24], 0.14, 0.17);
}
export function buildShore(assets, id) {
  const plan = shores[id],
    K = createKit(assets),
    root = K.group(null, plan.title);
  for (const [i, lot] of plan.lots.entries()) {
    if (lot.kind === 'market') market(K, K.group(root, lot.name, ...lot.at));
    else house(K, root, { ...lot, stone: id === 'cape' || lot.stone || lot.name==='港务处', rise: lot.eaves > 5 ? 2.41 : 1.64 });
  }
  for (const [i, walk] of plan.walks.entries()) path(K, root, walk, i === 0);
  if (id === 'home') south(K, root);
  else headland(K, root);
  const groves =
    id === 'home'
      ? [
          [-88, -119],
          [-63, -112],
          [-5, -119],
          [12, -152],
          [48, -112],
          [84, -153],
          [-102, -162],
          [98, -106],
          [-35, -193],
          [52, -190],
          [76, -200],
          [-114, -98],
          [0, -198],
        ]
      : [
          [-104, 59],
          [-101, 84],
          [-65, 53],
          [-96, 42],
          [-51, 54],
          [-70, 90],
        ];
  for (const [a, b] of groves)
    for (let j = 0; j < 7; j++) {
      const x = a + K.rand(-4, 4),
        z = b + K.rand(-3, 3);
      pine(K, root, x, -z, K.rand(3.7, 8.6), K.rand, ground(id, x, z));
    }
  K.batch(root);
  root.add(terrain(id, assets.maps));
  return { root, K };
}
