import * as T from 'three';
import { hangingCoil, streetLamp } from './stores.js';
import { dark, hemp, timber } from './fittings.js';

// The turns of the cape stairs, just outside the handrail.
export function lampSpots({ tower, walks }) {
  if (!tower) return [];
  const { points, width } = walks[1];
  return [1, 2, 4, 5].map((i) => {
    const [x, y, z] = points[i];
    return [x + (i === 1 || i === 4 ? -1 : 1) * (width * 0.5 + 0.2), y, z];
  });
}

// A tread is two or three odd stones. Boots have hollowed the lip, and frost has moved the ends.
// Level flags sit slightly apart in height, because the stretches overlap where the path turns.
function course(K, path, width, top, z, run, climbing) {
  const { rand } = K.aged, cuts = [-width / 2];
  while (width / 2 - cuts.at(-1) > 1.7) cuts.push(cuts.at(-1) + rand(0.62, 1.25));
  cuts.push(width / 2);
  for (let i = 1; i < cuts.length; i++) {
    const w = cuts[i] - cuts[i - 1], x = (cuts[i] + cuts[i - 1]) / 2;
    const geo = new T.BoxGeometry(w - rand(0.008, climbing ? 0.022 : 0.05), 0.5, climbing ? run + 0.01 : run - rand(0.01, 0.05), 3, 1, 1), p = geo.attributes.position;
    const chip = [0, 1, 2, 3].map(() => rand(0.004, 0.034));
    for (let j = 0; climbing && j < p.count; j++) {
      if (p.getY(j) < 0 || p.getZ(j) > 0) continue;
      const u = p.getX(j), bite = chip[Math.max(0, Math.min(3, Math.round((u / w + 0.5) * 3)))];
      const worn = 0.022 * Math.max(0, 1 - ((x + u) / (width * 0.42)) ** 2);
      p.setY(j, p.getY(j) - worn - bite * 0.7);
      p.setZ(j, p.getZ(j) + bite);
    }
    geo.computeVertexNormals();
    K.mesh(path, geo, 'rock', [0xb1a896, 0x9c9484, 0xa39c8e][Math.floor(rand(0, 3))], x, top - 0.25 - (climbing ? rand(0, 0.018) : 0), z,
      climbing ? [rand(-0.008, 0.008), rand(-0.012, 0.012), rand(-0.011, 0.011)] : null, rand(0.7, 1.12)).userData.slab = true;
  }
}

function handrail(K, path, x, length, rise) {
  const { rand } = K.aged, bays = Math.ceil(length / 2.3);
  let last;
  for (let j = 0; j <= bays; j++) {
    const t = j / bays, z = t * length, y = rise * t, lean = rand(-0.035, 0.035);
    const head = [x + lean, y + 0.93 + rand(-0.035, 0.03), z];
    // The last post belongs to the next stretch of the path.
    if (j < bays) K.box(path, 'oak', dark, x + lean * 0.4, y + 0.33, z, 0.125, 1.36, 0.12, [0, rand(-0.12, 0.12), -lean * 0.8]);
    if (last) {
      const u = rand(), mid = last.map((v, i) => (v + head[i]) / 2);
      if (u < 0.1) K.rope(path, hemp, [last, [mid[0], mid[1] - 0.2, mid[2]], head], 0.021, 10);
      else K.beam(path, timber, last, head, 0.088, 0.075);
      if (u > 0.84) {
        // A sound length bolted beside a cracked one.
        const near = last.map((v, i) => v + (head[i] - v) * 0.2), far = last.map((v, i) => v + (head[i] - v) * 0.76);
        K.beam(path, timber, [near[0] + 0.07, near[1] - 0.03, near[2]], [far[0] + 0.07, far[1] - 0.015, far[2]], 0.045, 0.12);
      }
      if (u > 0.4 && u < 0.62) K.beam(path, dark, [last[0], last[1] - 0.43, last[2]], [head[0], head[1] - 0.4, head[2]], 0.06);
      if (u > 0.62 && u < 0.72) for (let i = 0; i < 4; i++) K.hoop(path, 'plain', hemp, last[0], last[1] - 0.05 - i * 0.03, last[2], 0.088, 0.015, undefined, 8);
    }
    last = head;
  }
}

// Paths between the landing, the houses and the hill. The boarded piers are laid in boards.js.
export function waysides(K, g, plan) {
  for (const { points, width, flight } of plan.walks.slice(1)) for (let i = 1; i < points.length; i++) {
    if (points[i] === flight?.end) continue;
    const [x, y, z] = points[i - 1], [a, b, c] = points[i];
    const length = Math.hypot(a - x, c - z), rise = b - y;
    const path = K.group(g, 'path', x, y, z, Math.atan2(a - x, c - z));
    const steps = Math.ceil(Math.max(length / 1.32, rise / 0.17)), run = length / steps;
    for (let j = 0; j < steps; j++) course(K, path, width, (rise * (j + 1)) / steps + (rise ? 0.08 : 0.055 + 0.02 * (i % 2)), (j + 0.5) * run, run, rise > 0);
    if (rise) for (const s of [-1, 1]) handrail(K, path, s * (width / 2 - 0.13), length, rise);
  }
  for (const [x, y, z] of lampSpots(plan)) {
    streetLamp(K, g, x, y, z);
    hangingCoil(K, g, x, y + 1.5, z + 0.12, 0.17);
  }
}
