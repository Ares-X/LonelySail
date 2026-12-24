import * as T from 'three';
import { pi, V } from './kit.js';
import { bollard, cargo, dark, hemp, iron, lantern, tar, timber } from './fittings.js';
import { fishBox } from './harvest.js';
import { patch } from './decay.js';

// What lies about a working quay, by the trade that left it there. Y is the surface it stands on.

function lobsterPot(K, parent, x, y, z, yaw, roll = 0) {
  const g = K.group(parent, 'lobster-pot', x, y, z, yaw);
  g.rotation.z = roll;
  const l = 0.76, r = 0.25;
  for (const u of [-1, 0, 1]) {
    K.box(g, 'oak', dark, u * l * 0.46, 0.022, 0, 0.045, 0.044, 0.53);
    K.rope(g, 0x5d4a37, Array.from({ length: 9 }, (_, i) => {
      const a = (i / 8) * pi;
      return [u * l * 0.46, 0.05 + 0.36 * Math.sin(a) ** 0.8, r * Math.cos(a)];
    }), 0.014, 10, 'plain', 4);
  }
  for (let i = 0; i < 9; i++) {
    if (K.aged.rand() < 0.08) continue;
    const a = ((i + 0.5) / 9) * pi;
    K.box(g, 'oak', timber, K.aged.rand(-0.02, 0.02), 0.055 + 0.37 * Math.sin(a) ** 0.8, (r + 0.012) * Math.cos(a), l + 0.04, 0.036, 0.013, [pi / 2 - a, 0, 0]);
  }
  for (const s of [-1, 1]) for (let i = -3; i <= 3; i++) {
    const v = i * 0.066, h = 0.36 * Math.sqrt(Math.max(0, 1 - (v / r) ** 2));
    K.rope(g, 0x6b5a45, [[s * l * 0.46, 0.05, v], [s * l * 0.42, 0.05 + h * 0.5, v * 0.7], [s * l * 0.46, 0.05 + h, v]], 0.005, 3, 'plain', 3);
  }
  return g;
}

// A net thrown down wet: folds first, then the mesh and its cork line over them.
function netHeap(K, parent, x, y, z, yaw, w, d, h) {
  const g = K.group(parent, 'net-heap', x, y, z, yaw);
  const top = (u, v) => {
    const r = Math.hypot(u, v);
    return h * Math.max(0, 1 - r ** 2.4) * (0.78 + 0.22 * Math.sin(7 * u + 3 * v) * Math.cos(6 * v - 2 * u)) + 0.02;
  };
  const geo = new T.PlaneGeometry(2, 2, 14, 12).rotateX(-pi / 2), p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const a = p.getX(i), b = p.getZ(i), k = Math.max(Math.abs(a), Math.abs(b)) / (Math.hypot(a, b) || 1);
    p.setXYZ(i, a * k * w, top(a * k, b * k) - 0.03, b * k * d);
  }
  geo.computeVertexNormals();
  K.mesh(g, geo, 'cloth', 0x3b3226);
  for (const way of [0, 1]) for (let i = -8; i <= 8; i++) {
    const c = i / 8.6, span = Math.sqrt(1 - c * c), path = [];
    for (let j = 0; j <= 9; j++) {
      const t = (j / 4.5 - 1) * span, bend = 0.09 * Math.sin(5 * t + i);
      const [u, v] = way ? [c * 0.9 + 0.43 * t + bend, t * 0.9 - 0.43 * c] : [t * 0.9 - 0.43 * c, c * 0.9 + 0.43 * t + bend];
      path.push([u * w, top(u, v) + 0.004, v * d]);
    }
    K.rope(g, i % 3 ? 0x7a664a : 0x94815f, path, 0.0065, 9, 'plain', 3);
  }
  const line = Array.from({ length: 15 }, (_, i) => {
    const a = 0.5 + i * 0.36, r = 0.8 - 0.026 * i;
    return [r * w * Math.cos(a), top(r * Math.cos(a), r * Math.sin(a)) + 0.026, r * d * Math.sin(a)];
  });
  K.rope(g, hemp, line, 0.014, 40);
  for (let i = 1; i < 14; i++) {
    const cork = K.cyl(g, 'plain', i % 4 ? 0x9b7a52 : 0x9a4a30, ...line[i], 0.046, 0.05, 0.1, 8);
    cork.rotation.set(pi / 2, 0, 0.5 + i * 0.36, 'YXZ');
  }
  return g;
}

function sack(K, g, x, y, z, yaw, lean = 0) {
  const geo = new T.SphereGeometry(1, 12, 8), p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [a, b, c] = [p.getX(i), p.getY(i), p.getZ(i)];
    const square = (v) => Math.sign(v) * Math.abs(v) ** 0.72;
    p.setXYZ(i, square(a) * 0.33 + 0.014 * Math.sin(9 * c), Math.max(-0.1, square(b) * 0.13 + 0.012 * Math.sin(8 * a + 5 * c)), square(c) * 0.21);
  }
  geo.computeVertexNormals();
  const bag = K.group(g, 'sack', x, y + 0.1, z, yaw);
  bag.rotation.z = lean;
  K.mesh(bag, geo, 'cloth', 0xb7a480, 0, 0, 0, null, K.aged.rand(0.7, 1.05));
  // Gathered mouth with its tie, and the seam along the top.
  K.cyl(bag, 'cloth', 0xbfad8a, 0.37, 0.03, 0, 0.085, 0.035, 0.13, 8, [0, 0, -pi / 2 + 0.2]);
  K.hoop(bag, 'plain', hemp, 0.325, 0.02, 0, 0.042, 0.012, [0, pi / 2, 0], 8);
  K.rope(bag, 0x5f503b, [[-0.3, 0.07, 0.02], [-0.12, 0.135, 0.03], [0.1, 0.14, 0.015], [0.28, 0.08, 0]], 0.006, 8, 'plain', 3);
}

export function hangingCoil(K, g, x, y, z, r = 0.21, yaw = 0) {
  const coil = K.group(g, 'hanging-coil', x, y, z, yaw);
  for (let i = 0; i < 5; i++) {
    const s = r * (0.82 + 0.05 * i), a = K.aged.rand(-0.12, 0.12);
    K.rope(coil, i % 2 ? hemp : 0x7d6448, Array.from({ length: 13 }, (_, j) => {
      const t = (j / 12) * 2 * pi;
      return [s * 0.72 * Math.sin(t) + a * 0.1 * Math.cos(t), -s * (1.22 - 1.22 * Math.cos(t)), 0.014 * i + 0.012 * Math.sin(2 * t + i)];
    }), 0.0145, 16);
  }
  K.rope(coil, 0xa08259, [[-0.05, -0.05, 0.08], [0.03, -0.13, 0.095], [0.09, -0.08, 0.02]], 0.015, 5);
}

function oar(K, g, from, to) {
  const a = V(...from), b = V(...to), o = K.group(g, 'oar', 0, 0, 0), l = a.distanceTo(b);
  o.position.copy(a);
  o.quaternion.setFromUnitVectors(V(0, 1, 0), b.sub(a).normalize());
  K.cyl(o, 'oak', timber, 0, l * 0.4, 0, 0.022, 0.03, l * 0.8, 7);
  K.box(o, 'oak', timber, 0, l * 0.87, 0, 0.14, l * 0.27, 0.024);
}

function ladder(K, g, x, y, z, h, yaw, lean) {
  const l = K.group(g, 'ladder', x, y, z, yaw);
  l.rotation.order = 'YXZ';
  l.rotation.x = lean;
  for (const s of [-1, 1]) K.box(l, 'oak', timber, s * 0.21, h / 2, 0, 0.055, h, 0.075);
  for (let i = 0; i < h / 0.3 - 1; i++) {
    if (i === 3) continue;
    K.box(l, 'oak', dark, 0, 0.28 + i * 0.3, 0, 0.43, 0.042, 0.036, [0, 0, i === 5 ? 0.13 : 0]);
  }
}

function anchor(K, g, x, y, z, yaw, lean) {
  const a = K.group(g, 'anchor', x, y, z, yaw);
  a.rotation.order = 'YXZ';
  a.rotation.x = lean;
  K.cyl(a, 'iron', iron, 0, 0.62, 0, 0.034, 0.05, 1.24, 8);
  K.rope(a, iron, [[-0.45, 0.4, 0], [-0.31, 0.16, 0], [0, 0.03, 0], [0.31, 0.16, 0], [0.45, 0.4, 0]], 0.043, 12, 'iron', 6);
  for (const s of [-1, 1]) K.box(a, 'iron', iron, s * 0.41, 0.37, 0, 0.17, 0.035, 0.16, [0, 0, s * 0.95]);
  K.box(a, 'oak', dark, 0, 1.08, 0, 0.1, 0.11, 1.12);
  K.hoop(a, 'iron', iron, 0, 1.3, 0, 0.082, 0.016, [0, pi / 2, 0], 12);
}

function pile(K, g, x, y, z, yaw, rows) {
  const p = K.group(g, 'crates', x, y, z, yaw);
  for (const [u, h, v, a, style = 'crate', size = 1] of rows)
    cargo(K, p, u, h, v, a, 'code', style).scale.multiplyScalar(size);
  return p;
}

function barrelOnSide(K, g, x, y, z, yaw) {
  const b = cargo(K, g, x, y, z, 0, 'code', 'barrel');
  b.rotation.set(pi / 2, 0, yaw, 'YXZ');
  b.rotation.y = yaw;
}

// Loose planks laid over the mud between a door and the paved quay.
function duckboards(K, g, x, y, from, to, w) {
  const { rand } = K.aged, path = K.group(g, 'duckboards', x, y, 0);
  path.userData.siding = true;
  for (const s of [-1, 1]) K.box(path, 'oak', tar, s * w * 0.32, 0.03, (from + to) / 2, 0.1, 0.07, Math.abs(to - from));
  for (let z = Math.min(from, to) + 0.1; z < Math.max(from, to); z += 0.215) {
    if (rand() < 0.05) continue;
    K.box(path, 'oak', timber, rand(-0.05, 0.05), 0.08, z, w + rand(-0.12, 0.1), 0.036, 0.19, [rand(-0.02, 0.02), rand(-0.03, 0.03), rand(-0.012, 0.012)]);
  }
}

function mendingPlace(K, g, x, y, z) {
  netHeap(K, g, x, y, z, 0.3, 0.86, 0.6, 0.42);
  // The stool, with the twine and the needle left where the mender stopped.
  const stool = K.group(g, 'mending-stool', x - 1.02, y, z - 0.28, 0.4);
  K.box(stool, 'oak', timber, 0, 0.4, 0, 0.4, 0.05, 0.3);
  for (const u of [-1, 1]) for (const v of [-1, 1]) K.beam(stool, dark, [u * 0.18, 0, v * 0.13], [u * 0.13, 0.39, v * 0.09], 0.042);
  K.cyl(stool, 'plain', 0xa58a5d, -0.07, 0.48, 0, 0.055, 0.06, 0.11, 9);
  K.box(stool, 'plain', 0xb59a6b, 0.1, 0.43, 0.05, 0.18, 0.012, 0.025, [0, 0.5, 0]);
}

// Along the bridge and the edge of the quay. X is measured from the centre line of the bridge.
export function bridgeStores(K, deck) {
  lobsterPot(K, deck, 1.06, 0.015, -52.25, 0.12);
  lobsterPot(K, deck, 1.09, 0.43, -52.28, -0.1, 0.04);
  // The posts nearest the landing carry spare line. An old split is held with iron.
  for (const [x, z, yaw] of [[1.29, -46.58, -pi / 2], [-1.3, -50.34, pi / 2], [1.3, -53.1, -pi / 2]]) hangingCoil(K, deck, x, 0.86, z, 0.2, yaw);
  for (const y of [0.16, 0.66]) K.cyl(deck, 'iron', 0x5c4131, 1.44, y, -47.65, 0.166, 0.17, 0.05, 10);
  // Half of the old handrail is left on the seaward side.
  K.beam(deck, timber, [-1.56, 0.5, -50.34], [-1.53, 0.42, -52.02], 0.05, 0.12);
  K.beam(deck, dark, [1.56, 0.4, -53.1], [1.56, 0.47, -55.67], 0.05, 0.12);
  // Rust-streaked strap and spikes on the lamp post.
  for (const y of [0.42, 2.12]) K.box(deck, 'iron', 0x5a4436, -1.46, y, -46.5, 0.18, 0.075, 0.18);
}

// Where the plain far view and the near one both put things along the edge of the paved quay.
export const quaySpots = {
  bollards: [-53, -32, 20, 29, 39, 54],
  lamps: [-54, -39, -21, -4, 12, 37, 46, 56],
  casks: [-45, -30, -17, 4, 38, 44],
};

export function streetLamp(K, g, x, y, z) {
  const post = K.group(g, 'street-lamp', x, y, z), { rand } = K.aged;
  post.rotation.z = rand(-0.018, 0.018);
  K.box(post, 'oak', timber, 0, 1.6, 0, 0.16, 3.2, 0.16);
  K.box(post, 'oak', tar, 0, 0.16, 0, 0.23, 0.34, 0.22);
  K.box(post, 'oak', timber, 0, 3.12, 0.3, 0.11, 0.13, 0.95);
  K.beam(post, timber, [0, 2.5, 0.05], [0, 3.07, 0.5], 0.07);
  for (const h of [0.55, 2.98]) K.box(post, 'iron', 0x5a4436, 0, h, 0, 0.175, 0.05, 0.175);
  K.rope(post, 0x4a4038, [[0, 3.05, 0.61], [0, 2.94, 0.61]], 0.012, 2, 'iron', 4);
  lantern(K, post, 0, 2.62, 0.61, 1.15, 0);
}

function quayFurniture(K, g) {
  const { rand } = K.aged, stone = 2.05;
  for (const x of quaySpots.bollards) bollard(K, g, x, -55.91, 2.98);
  for (const x of quaySpots.lamps) streetLamp(K, g, x, 2, -61);
  for (const x of quaySpots.casks) for (let j = 0; j < 3; j++) {
    const u = x + j * 0.82, z = -63 + 0.36 * Math.sin(u);
    cargo(K, g, u, stone, z, rand(0, 3), 'code', (x + 2 * j) % 5 === 1 ? 'crate' : 'barrel').scale.setScalar(rand(0.92, 1.1));
  }
}

export function quayStores(K, g) {
  const flat = 2.11, stone = 2.05;
  quayFurniture(K, g);
  quayFacing(K, g);
  // The net over the walk is laced to a pole at its outer end and to the eating-house at the other.
  K.box(g, 'oak', timber, 21.86, flat + 1.36, -62.8, 0.095, 2.75, 0.095);
  for (const y of [4.72, 3.68]) {
    K.hoop(g, 'plain', hemp, 21.86, y, -62.8, 0.07, 0.016, undefined, 10);
    K.rope(g, hemp, [[19.1, y, -62.73], [19.0, y + 0.06, -63.9], [18.94, y + 0.22, -65.05]], 0.012, 6);
  }
  // Landing: boxes come up from the boats beside the bridge and wait for the scales.
  pile(K, g, 19.2, flat, -56.45, 0.08, [[0, 0, 0, 0.05], [0.02, 0.48, 0.03, -0.1], [-0.98, 0, 0.04, 0.12], [-0.9, 0.48, 0, 0.32, 'crate', 0.8]]);
  fishBox(K, g, 19.2, flat + 0.95, -56.42, -0.12).scale.setScalar(0.72);
  cargo(K, g, 17.36, flat, -56.5, 0.3, 'code');
  // Under the eating-house window, empties stacked for the morning boat.
  pile(K, g, 16.05, flat, -64.62, 0.02, [[0, 0, 0, 0.03], [0, 0.48, -0.02, -0.05], [0.9, 0, 0.02, -0.06, 'crate', 0.9]]);
  fishBox(K, g, 16.95, flat + 0.43, -64.6, 0.05).scale.setScalar(0.68);
  mendingPlace(K, g, 29.3, flat, -56.72);
  // Store cargo by the crane, out of the way of the walk.
  pile(K, g, 33.55, flat, -61.1, -0.24, [[0, 0, 0, 0], [0.93, 0, 0.03, 0.06], [0.42, 0.48, 0, -0.07], [-0.2, 0, 0.72, 0.2, 'barrel'], [0.55, 0, 0.7, 0.5, 'barrel']]);
  for (const [x, y, z, yaw, lean] of [[0, 0, 0, 0.1, 0], [0.62, 0, 0.05, -0.1, 0], [0.3, 0.2, 0, 0.05, 0.04], [0.28, 0, 0.42, 1.4, 0]])
    sack(K, g, 36.3 + x, stone + y, -61.6 + z, yaw, lean);
  // Ship chandler: oars, a kedge and pots against the front.
  oar(K, g, [32.75, flat, -65.0], [33.35, flat + 2.35, -65.75]);
  oar(K, g, [32.98, flat, -64.92], [33.42, flat + 2.2, -65.72]);
  for (const [x, y, z, yaw] of [[26.5, flat, -62.5, 0.4], [26.52, flat + 0.415, -62.48, 0.55], [27.36, flat, -62.62, 0.3]]) lobsterPot(K, g, x, y, z, yaw);
  // A ladder goes down to the skiff; tyres of old rope take the rub.
  ladder(K, g, 27.42, -0.2, -54.46, 2.75, 0, -0.06);
  for (const [x, y] of [[26.05, 1.36], [31.54, 1.3], [34.23, 1.4]])
    for (let i = 0; i < 4; i++) K.hoop(g, 'plain', i % 2 ? hemp : 0x665039, x, y - i * 0.052, -54.56, 0.175, 0.032, [pi / 2 + 0.05, 0, 0], 12);
  // Harbour office: moorings and gear held against dues, and a dry way to the door.
  duckboards(K, g, -9.95, stone, -61.0, -68.3, 1.12);
  anchor(K, g, -5.15, stone, -67.9, 0.2, -0.17);
  pile(K, g, -13.35, stone, -67.4, 0.1, [[0, 0, 0, 0, 'barrel'], [0.76, 0, 0.1, 0.4, 'barrel'], [0.1, 0, 0.85, -0.2], [0.12, 0.48, 0.83, 0.05, 'crate', 0.86]]);
  barrelOnSide(K, g, -14.4, stone + 0.36, -66.2, 0.5);
  cargo(K, g, -6.0, stone, -66.6, 0.2, 'code', 'coil').scale.setScalar(1.5);
  netHeap(K, g, -4.75, stone, -65.1, 0.8, 0.9, 0.62, 0.38);
  // Boatyard: an odd stack of offcuts, the pitch pot on its stones.
  const pot = K.group(g, 'pitch-pot', 46.05, stone, -63.4);
  for (let i = 0; i < 3; i++) K.box(pot, 'rock', 0x6f675c, 0.24 * Math.cos(i * 2.1), 0.09, 0.24 * Math.sin(i * 2.1), 0.2, 0.18, 0.16, [0, i, 0]);
  K.cyl(pot, 'iron', iron, 0, 0.36, 0, 0.27, 0.2, 0.36, 12);
  K.cyl(pot, 'plain', 0x0d0c0b, 0, 0.53, 0, 0.245, 0.245, 0.015, 12);
  K.beam(pot, timber, [0.05, 0.5, 0], [0.4, 1.05, 0.1], 0.035);
  for (let i = 0; i < 6; i++)
    K.box(g, 'oak', timber, 47.0 + 0.06 * i, stone + 0.03 + 0.045 * Math.floor(i / 2), -62.2 - 0.17 * (i % 2), 0.9 + 0.14 * (i % 3), 0.042, 0.15, [0, 0.12 * Math.sin(3 * i), 0]);
  bollard(K, g, 16.2, -56.15, stone + 0.95);
}

// What a boatyard keeps on its shelves: line, blocks, tar kegs, folded canvas and tools.
export function shelfStock(K, g, x, y, z, n) {
  const { rand } = K.aged, s = K.group(g, 'shelf-stock', x + rand(-0.03, 0.03), y, z, rand(-0.4, 0.4));
  switch (((n % 5) + 5) % 5) {
    case 0:
      for (let i = 0; i < 4; i++) K.hoop(s, 'plain', i % 2 ? hemp : 0x7a6247, 0, 0.025 + i * 0.036, 0, 0.1 - i * 0.004, 0.02, undefined, 12);
      break;
    case 1:
      K.cyl(s, 'oak', timber, 0, 0.12, 0, 0.085, 0.1, 0.24, 10);
      for (const h of [0.05, 0.19]) K.cyl(s, 'iron', 0x4c3a2e, 0, h, 0, 0.099, 0.103, 0.022, 10);
      break;
    case 2:
      // A pair of blocks, one lying against the other.
      for (const [u, a] of [[-0.06, 0], [0.09, 0.7]]) {
        const block = K.group(s, 'block', u, 0.1, 0);
        block.rotation.z = a;
        K.orb(block, 'plain', 0x5b4530, 0, 0, 0, 0.062, 0.095, 0.045, 10);
        K.cyl(block, 'iron', iron, 0, 0, 0, 0.022, 0.022, 0.1, 8, [pi / 2, 0, 0]);
        K.hoop(block, 'plain', hemp, 0, 0.115, 0, 0.026, 0.009, [0, 0, 0], 8);
      }
      break;
    case 3:
      for (let i = 0; i < 3; i++) K.box(s, 'cloth', i % 2 ? 0x7d7258 : 0x968a6c, rand(-0.01, 0.01), 0.03 + i * 0.052, 0, 0.25, 0.048, 0.2, [0, rand(-0.08, 0.08), 0]);
      break;
    default:
      K.cyl(s, 'plain', 0x4a3b2e, -0.05, 0.09, 0, 0.05, 0.062, 0.18, 9);
      K.cyl(s, 'plain', 0x2f3a37, 0.08, 0.075, 0.03, 0.045, 0.05, 0.15, 9);
      K.cyl(s, 'plain', 0x2f3a37, 0.08, 0.18, 0.03, 0.016, 0.022, 0.07, 7);
  }
}

// Dressed blocks face the quay below its coping. Tide and weed have had the lower courses, which step out
// into a footing of heavier stone where the shore falls away.
function quayFacing(K, g) {
  const { rand } = K.aged;
  for (let row = 0; row < 5; row++) {
    const h = 0.44, y = 1.69 - (row + 0.5) * h, foot = Math.max(0, row - 1), out = foot * 0.2;
    for (let x = -60 - rand(0, 0.8); x < 60;) {
      const w = rand(0.72, 1.5) * (foot ? 1.4 : 1), jut = foot ? rand(-0.05, 0.05) : 0;
      if (foot || rand() > 0.03)
        K.box(g, 'rock', [0x8d8576, 0x7b7568, 0x9a917f][Math.floor(rand(0, 3))], x + w / 2, y, -54.86 + (out + jut) / 2, w - 0.022, h - 0.02, 0.17 + out + jut,
          [rand(-0.012, 0.012), rand(-0.02, 0.02) / (1 + foot), 0], rand(0.72, 1.12));
      x += w;
    }
  }
}

// A row of split wood under the eaves, bark side out here and there.
function firewood(K, g, x, y, z, yaw, length, rows) {
  const { rand } = K.aged, s = K.group(g, 'firewood', x, y, z, yaw);
  for (let r = 0; r < rows; r++) for (let u = -length / 2 + 0.07 + (r % 2) * 0.06; u < length / 2 - 0.05 * r;) {
    const a = rand(0.05, 0.085);
    K.cyl(s, 'oak', rand() < 0.4 ? dark : timber, u, 0.07 + r * 0.125, rand(-0.05, 0.05), a, a * 1.06, rand(0.44, 0.62), Math.floor(rand(3, 8)), [pi / 2, 0, rand(-0.06, 0.06)]);
    u += a * 2.02;
  }
}

function oilCan(K, g, x, y, z, h, yaw) {
  const c = K.group(g, 'oil-can', x, y, z, yaw);
  K.cyl(c, 'iron', 0x3d3a35, 0, h / 2, 0, h * 0.3, h * 0.33, h, 10);
  K.cyl(c, 'iron', 0x36332f, 0, h * 1.08, 0, h * 0.08, h * 0.29, h * 0.17, 10);
  K.beam(c, 0x4a382c, [h * 0.3, h * 0.55, 0], [h * 0.62, h * 1.12, 0], h * 0.06, h * 0.06, 'iron');
  K.hoop(c, 'iron', 0x4a382c, 0, h * 1.16, 0, h * 0.17, h * 0.022, [0, 0, 0], 10);
}

// The mouth of the east lane, where the households put what will not fit indoors.
export function laneStores(K, g) {
  const court = 5.66, wall = 6.43;
  firewood(K, g, -30.95, court, -102.2, 1.86, 1.9, 5);
  lobsterPot(K, g, -23.15, wall, -107.5, 0.15);
  lobsterPot(K, g, -23.2, wall + 0.415, -107.52, 0.3);
  hangingCoil(K, g, -29.42, 6.62, -107.02, 0.19);
  oar(K, g, [-23.75, court, -106.72], [-23.3, court + 2.3, -107.05]);
  pile(K, g, -23.35, court, -105.35, -0.42, [[0, 0, 0, 0], [0.03, 0.48, 0.02, 0.1, 'crate', 0.85], [-0.2, 0, 0.82, 0.3, 'bucket']]);
  netHeap(K, g, -23.6, court, -102.9, 0.4, 0.74, 0.5, 0.34);
  cargo(K, g, -30.7, court, -106.2, 0.4, 'code', 'coil').scale.setScalar(1.25);
}

// Along the fixed pier, before the boathouse and round the keeper's yard.
export function capeStores(K, g, { tower: [tx, y, tz] }) {
  const deck = 1.815;
  lobsterPot(K, g, -30.4, deck, 16.79, 0.08);
  lobsterPot(K, g, -30.36, deck + 0.415, 16.8, -0.08);
  lobsterPot(K, g, -31.4, deck, 16.76, 0.2);
  cargo(K, g, -36.2, deck, 15.24, 0.05, 'code', 'crate').scale.setScalar(0.72);
  cargo(K, g, -37, deck, 15.26, 0, 'code', 'coil');
  hangingCoil(K, g, -28.85, deck + 0.72, 17.13, 0.19, pi);
  hangingCoil(K, g, -40.1, deck + 0.72, 14.87, 0.18);
  // Oil comes up in casks and is carried across the yard to the store.
  const yard = y + 0.05;
  pile(K, g, tx - 14.3, yard, tz - 1.5, 0.3, [[0, 0, 0, 0, 'barrel'], [0.74, 0, 0.12, 0.5, 'barrel'], [0.35, 0, -0.72, 0.2]]);
  for (const [x, z, h] of [[-12.95, -1.55, 0.34], [-12.6, -1.75, 0.27], [-12.72, -1.35, 0.22]]) oilCan(K, g, tx + x, yard, tz + z, h, x * 3);
  barrelOnSide(K, g, tx - 13.4, yard + 0.36, tz - 3, 1.2);
}

// The keeper's own wall. Facade space, clear of the door and the lit window.
export function keeperStores(K, g, width) {
  hangingCoil(K, g, 0.06, 2.12, 0.1, 0.19);
  for (const [x, z, h] of [[-0.2, 0.42, 0.36], [0.12, 0.36, 0.28]]) oilCan(K, g, x, 0.03, z, h, x * 5);
  for (const [i, x] of [-width / 2 + 0.34, -width / 2 + 0.52].entries()) oar(K, g, [x, 0.04, 0.62 + i * 0.05], [x + 0.12, 2.5, 0.12]);
  firewood(K, g, 2.95, 0.03, 0.32, 0, 1.0, 7);
  lobsterPot(K, g, -2.2, 0.03, 1.95, 0.7);
}

// Hung on the walls of the two shops, in facade space.
export function shopWall(K, g, half, shop) {
  if (shop) {
    hangingCoil(K, g, half - 0.62, 2.18, 0.1, 0.2);
    ladder(K, g, half + 0.34, 0.03, 0.5, 3.1, pi / 2, 0.13);
    return;
  }
  hangingCoil(K, g, -half + 0.62, 2.22, 0.12, 0.19);
  hangingCoil(K, g, half - 0.52, 2.12, 0.12, 0.24);
  hangingCoil(K, g, 1.22, 2.02, 0.16, 0.16);
  K.beam(g, timber, [half - 0.3, 0.05, 0.62], [half - 0.18, 2.42, 0.13], 0.034);
  // Boat-hook and gaff on pegs under the eaves.
  for (const [y, l] of [[3.02, 3.2], [3.16, 2.7]]) K.box(g, 'oak', timber, -1.4, y, 0.12, l, 0.035, 0.035, [0, 0, 0.012]);
  for (const x of [-2.6, -0.3]) K.box(g, 'iron', iron, x, 3.09, 0.12, 0.028, 0.24, 0.08);
  patch(K, g, -2.6, 0.62, 0.075, 0.9, 0.2, -0.07);
}
