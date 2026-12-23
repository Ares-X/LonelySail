import { Color } from 'three';
import { dressedBox } from './timber.js';
import { thrift } from './patina.js';
import { dark, iron, timber } from './fittings.js';

// Keep the faces of a plain box that can be seen, numbered as Three.js builds them.
function outward({ geometry }, faces) {
  if (geometry.index.count !== 36) return;
  geometry.setIndex(faces.flatMap((f) => Array.from(geometry.index.array.subarray(f * 6, f * 6 + 6))));
}

// A sawn board whose ends have rotted and split. lo and hi are how far each end may have gone, in metres.
function tornBoard(K, g, tint, x, y, z, w, h, d, { lo = 0, hi = 0, rot = null, shade = 1 } = {}) {
  const { rand } = K.aged, grain = w > h ? 0 : 1, cross = 1 - grain, size = [w, h];
  const geo = dressedBox(w, h, d, rand(), Math.floor(rand(1, 13)) / 13, true, 4);
  const p = geo.attributes.position, bite = Array.from({ length: 10 }, () => rand() ** 1.7);
  const slant = [rand(-0.4, 0.4), rand(-0.4, 0.4)];
  for (let i = 0; i < p.count; i++) {
    const along = geo.attributes.along.getX(i);
    if (along !== 0 && along !== 1) continue;
    const across = p.getComponent(i, cross) / size[cross] + 0.5;
    const n = Math.max(0, Math.min(4, Math.round(across * 4)));
    const loss = (along ? hi : lo) * Math.max(0, bite[n + 5 * along] + slant[along] * (across - 0.5));
    p.setComponent(i, grain, p.getComponent(i, grain) + (along ? -loss : loss));
  }
  geo.deleteAttribute('along');
  // The side against the sheathing comes last.
  const { widthSegments: a, heightSegments: b } = geo.parameters;
  geo.setIndex(Array.from(geo.index.array.subarray(0, geo.index.count - 6 * a * b)));
  geo.computeVertexNormals();
  return K.mesh(g, geo, 'oak', tint, x, y, z, rot, shade);
}

function nail(K, g, x, y, z) {
  K.cyl(g, 'iron', iron, x, y, z, 0.011, 0.013, 0.012, 5, [Math.PI / 2, 0, 0]);
}

// Clapboards run from one nailing strip to the next. Some have slipped a nail, split away at the
// butt or gone, leaving the tarred sheathing behind them open to the weather.
export function clapboards(K, g, tint, y, z, w, h, shade) {
  const { rand } = K.aged;
  const cuts = [-w / 2];
  while (w / 2 - cuts.at(-1) > 3.1) cuts.push(cuts.at(-1) + rand(1.35, 2.75));
  cuts.push(w / 2);
  for (let i = 1; i < cuts.length; i++) {
    const a = cuts[i - 1], b = cuts[i], length = b - a, u = rand();
    if (u < 0.035 && length < 2.8) continue;
    const slipped = u > 0.9, broken = u > 0.72;
    tornBoard(K, g, tint, (a + b) / 2, y - (slipped ? 0.022 : 0), z, length - 0.012, h, 0.05, {
      lo: broken && rand() < 0.6 ? 0.34 : 0.018, hi: broken ? 0.3 : 0.018, shade: shade * rand(0.74, 1.24),
      rot: [-0.13 - rand(0, 0.05), 0, slipped ? rand(-0.026, 0.026) : rand(-0.003, 0.003)],
    });
  }
}

// The same wall from across the valley: boards that change colour along their length, and gaps.
export function laps(K, g, tint, y, z, w, h, shade) {
  const { rand } = K.aged;
  for (let a = -w / 2; a < w / 2 - 0.01;) {
    const left = w / 2 - a, length = left < 2.6 ? left : rand(1.1, left - 1.1), u = rand();
    if (u > 0.022) {
      const board = K.box(g, 'oak', tint, a + length / 2, y - (u > 0.94 ? 0.03 : 0), z, length - 0.008, h, 0.07,
        [-0.1, 0, u > 0.94 ? rand(-0.02, 0.02) : 0], shade * rand(0.74, 1.24));
      outward(board, [2, 3, 4]);
    }
    a += length;
  }
}

// Board and batten: a rotten foot, a few boards pulled short, daylight between others.
export function uprights(K, g, tint, x, z, w, lo, hi, shade, foot = true) {
  const { rand } = K.aged, u = rand();
  if (u < 0.03) return;
  const short = u > 0.9, h = hi - lo;
  tornBoard(K, g, tint, x, (lo + hi) / 2, z + rand(-0.006, 0.014), w - rand(0.004, 0.026), h, 0.042, {
    lo: foot ? (short ? 0.62 : 0.2) : 0.03, hi: 0.02, shade: shade * rand(0.66, 1.3), rot: [0, 0, rand(-0.0045, 0.0045)],
  });
}

// An odd length of plank or sheet iron over a hole, held by whatever nails were to hand.
export function patch(K, g, x, y, z, w, h, roll = 0, metal = false) {
  if (metal) K.box(g, 'iron', 0x3a2f28, x, y, z, w, h, 0.012, [0, 0, roll]);
  else tornBoard(K, g, timber, x, y, z, w, h, 0.032, { lo: 0.05, hi: 0.05, rot: [0, 0, roll] });
  const c = Math.cos(roll), s = Math.sin(roll);
  for (const u of [-1, 1]) for (const v of [-0.3, 0.3]) {
    const a = u * (w / 2 - 0.07), b = v * h;
    nail(K, g, x + a * c - b * s, y + a * s + b * c, z + 0.022);
  }
}

// Split shakes on a pitch. The face's local X runs down the slope and Y stands off the roof.
// Each keeps the faces that can be seen from outside. On a hipped roof head is the ridge's share of the eave.
export function shakes(K, face, side, { from, to, back, front, lift = 0, tint = dark, course = 0.21, head = 1, gone = 0.03, shade = 1 }) {
  const { rand } = K.aged;
  const rows = Math.ceil((to - from) / course), step = (to - from) / rows;
  for (let i = 0; i < rows; i++) {
    const reach = head + (1 - head) * (i + 1) / rows, edge = front * reach;
    let z = back * reach - rand(0, 0.12);
    while (z < edge - 0.03) {
      const verge = z + 0.32 > edge;
      const w = Math.min(rand(0.1, 0.27), edge + 0.05 - z), u = rand();
      if (u > gone * (verge ? 3 : 1)) {
        const slid = u > 0.95 ? rand(0.05, 0.2) : 0, length = step * rand(1.55, 2.05), t = rand(0.016, 0.034);
        const at = from + (i + 1) * step - length / 2 + rand(-0.03, 0.035) + slid;
        const curl = 0.085 + rand(-0.02, 0.05) + (u > 0.88 ? rand(0.03, 0.11) : 0);
        const shake = K.box(face, 'oak', tint, side * at, lift + 0.028 + rand(0, 0.014), z + w / 2 + (verge ? rand(-0.02, 0.06) : 0),
          length, t, w - rand(0.004, 0.02), [rand(-0.05, 0.05), rand(-0.045, 0.045) + slid * 0.7, side * curl], shade * rand(0.5, 1.35));
        outward(shake, [2, side > 0 ? 0 : 1, 4, 5]);
      }
      z += w;
    }
  }
}

// Moss takes hold in the damp courses and spreads along them.
export function mossBanks(K, face, side, from, to, back, front, lift, banks, seed) {
  const { rand } = K.aged;
  for (let i = 0; i < banks; i++) {
    const at = rand(from, to), z = rand(back, front), n = Math.round(rand(3, 8));
    for (let j = 0; j < n; j++)
      thrift(K, face, side * (at + rand(-0.11, 0.11)), lift + 0.045, z + (j - n / 2) * rand(0.1, 0.19), rand(0.09, 0.21), seed + 17 * i + j);
  }
}

// The timber hall's roof, front end only: overlapping shakes over the scanned tiles break the ruled
// edge at the gable, and the ridge has settled between the trusses.
export function hallShakes(K, g, { width: w, depth: d, eaves: h }, rise, seed) {
  const s = w / 9.24, knee = [4.78 * s, h], top = [0, h + 0.996 * rise], toe = [5.23 * s, (5.43 * h) / 5.94];
  for (const side of [-1, 1]) {
    for (const [hi, lo] of [[top, knee], [knee, toe]]) {
      const run = lo[0] - hi[0], drop = hi[1] - lo[1], span = Math.hypot(run, drop);
      const face = K.group(g, 'shakes', 0, 0, 0);
      face.userData.siding = true;
      face.position.set(side * hi[0], hi[1], 0);
      face.rotation.z = -side * Math.atan2(drop, run);
      const eave = hi === knee;
      shakes(K, face, side, { from: 0, to: span + (eave ? 0.12 : 0), back: -d * 0.72, front: 0.47, lift: 0.13, shade: 0.62 });
      if (!eave) mossBanks(K, face, side, span * 0.25, span, -d * 0.7, 0.3, 0.15, 7, seed + 90 * side);
    }
  }
  for (let i = 0; i < 13; i++)
    K.box(g, 'oak', dark, 0, top[1] + 0.2 - 0.05 * Math.sin((i / 12) * Math.PI) + K.aged.rand(-0.012, 0.012), 0.4 - i * 0.36,
      0.3, 0.04, 0.4, [K.aged.rand(-0.04, 0.04), K.aged.rand(-0.05, 0.05), K.aged.rand(-0.07, 0.07)], 0.55);
}

// Canvas that has been out in every gale: rips along the hem, holes where it chafed on the rail,
// and squares of newer cloth. The two skins share their holes.
export function tearCanvas(K, canvas, w, depth) {
  const { rand } = K.aged, { position: p, color } = canvas.geometry.attributes, index = canvas.geometry.index.array;
  const holes = Array.from({ length: Math.round(w * 1.1) }, () => [rand(-0.47, 0.47) * w, rand(0.3, 0.96) * depth, rand(0.05, 0.17), rand(0.05, 0.13)]);
  const rips = Array.from({ length: Math.round(w * 1.3) }, () => [rand(-0.5, 0.5) * w, rand(0.06, 0.16)]);
  const sewn = Array.from({ length: Math.round(w * 0.6) }, () => [rand(-0.45, 0.45) * w, rand(0.15, 0.8) * depth, rand(0.16, 0.34), rand(0.14, 0.27), rand(0.6, 1.5)]);
  // The skirt frays into tails between the rips. Both skins of the cloth move together.
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), fall = 2.43 - x * 0.032 - p.getY(i);
    if (z <= depth || fall <= 0) continue;
    let torn = 0.12 + 0.1 * Math.sin(x * 23) + 0.08 * Math.sin(x * 51);
    for (const [at, r] of rips) torn = Math.max(torn, 1.15 - Math.abs(x - at) / (r * 2.1));
    p.setY(i, p.getY(i) + fall * Math.min(0.93, Math.max(0, torn)));
  }
  canvas.geometry.computeVertexNormals();
  const kept = [];
  for (let i = 0; i + 6 <= index.length; i += 6) {
    const quad = Array.from(index.subarray(i, i + 6));
    const mean = (n) => quad.reduce((sum, v) => sum + p.getComponent(v, n), 0) / 6;
    const x = mean(0), z = mean(2);
    if (z < depth && holes.some(([a, b, r, s]) => ((x - a) / r) ** 2 + ((z - b) / s) ** 2 < 1)) continue;
    kept.push(...quad);
  }
  canvas.geometry.setIndex(kept);
  const tint = new Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    tint.setRGB(0.33, 0.29, 0.225);
    for (const [a, b, r, s, k] of sewn) if (Math.abs(x - a) < r && Math.abs(z - b) < s) tint.multiplyScalar(k);
    // Rust from the rail, green where the water stands.
    const damp = 0.5 + 0.5 * Math.sin(x * 5.3 + 1.7 * Math.sin(z * 4 + x * 2));
    tint.multiplyScalar(0.72 + 0.36 * damp);
    if (z > depth * 0.9) { tint.r *= 0.9; tint.g *= 0.78; tint.b *= 0.62; }
    color.setXYZ(i, tint.r, tint.g, tint.b);
  }
}
