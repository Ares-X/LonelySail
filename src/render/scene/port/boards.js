import * as T from 'three';
import { seeded, pi } from './kit.js';
import { timber } from './fittings.js';

// The pile line, bearers, canvas uprights and the ends of each course share this bend.
export const drift = (z) =>
  -0.107 * Math.sin(pi * Math.min(1, Math.max(0, z / 6))) + 0.024 * Math.max(0, z - 6) ** 2;

function course(z, rand, straight) {
  const slope = straight ? 0 : rand(-0.019, 0.019),
    bow = straight ? 0 : rand(-0.031, 0.031);
  return (u) => z + 2.35 * Math.tanh(u / 2.35) * slope + bow * Math.sin(u * 1.86);
}

// Cut across the grain at both ends. Duplicate normals at the edge of
// the walking surface so the square returns don't round off the entire top.
function plank(rand, lo, hi, origin, back, front, detail) {
  const p = [],
    uv = [],
    cut = [],
    index = [];
  const length = hi - lo,
    steps = detail ? Math.max(5, Math.ceil(length / 0.39)) : 2;
  const offset = rand(),
    v = Math.floor(rand(1, 13)) / 13;
  const lift = rand(-0.006, 0.005),
    twist = rand(-0.009, 0.009),
    warp = rand(-0.013, 0.011);
  const cup = rand(-0.008, 0.006),
    roll = rand(-0.005, 0.005);
  const scar = Math.floor(rand(1, steps)),
    split = rand() < 0.48 ? -1 : 1;
  const bite = detail && rand() < 0.52 ? rand(0.013, 0.043) : 0;
  const sections = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps,
      u = lo + t * length;
    const camber = lift + warp * Math.sin(t * pi) + 0.003 * Math.sin(7 * t + offset * 6);
    const section = [];
    for (const s of [-1, 0, 1]) {
      const chip = i === scar && s === split ? bite : 0;
      const x = origin + u + (i === 0 ? 1 : i === steps ? -1 : 0) * rand(0, 0.006);
      const y = camber + s * (twist * (t - 0.5) + roll) + cup * (1 - s * s) - chip * 0.48;
      const z =
        s === 0
          ? (back(u) + front(u)) * 0.5
          : (s < 0 ? back(u) : front(u)) - s * (rand(0.003, 0.006) + chip);
      section.push([x, y, z, t * length, s]);
    }
    sections.push(section);
  }
  function vertex([x, y, z, l, s], down = 0) {
    p.push(x, y - down, z);
    uv.push(offset + l / 3.7 + down * 0.18, v + s * 0.032 - down * 0.35);
    cut.push(l, s, length, offset);
    return p.length / 3 - 1;
  }
  function strip(rows) {
    let last;
    for (const row of rows) {
      if (last)
        for (let j = 1; j < row.length; j++)
          index.push(last[j - 1], last[j], row[j - 1], row[j - 1], last[j], row[j]);
      last = row;
    }
  }
  const h = 0.153;
  // Worn arrises catch the sky as a thin broken line along the wet edges.
  const faces = sections.map(([a, c, b]) => {
    if (!detail) return [a, c, b];
    function bevel(v) {
      const f = rand(0.043, 0.109);
      const inset = v.map((x, i) => x + (c[i] - x) * f);
      v[1] -= 0.004 + f * 0.032;
      return inset;
    }
    return [a, bevel(a), c, bevel(b), b];
  });
  strip(faces.map((row) => row.map((a) => vertex(a))));
  strip(sections.map(([a]) => [vertex(a, h), vertex(a)]));
  strip(sections.map(([, , b]) => [vertex(b), vertex(b, h)]));
  strip(sections.map(([a, , b]) => [vertex(b, h), vertex(a, h)]));
  for (const end of [0, steps]) {
    const row = faces[end];
    const cap = [row.map((a) => vertex(a)), row.map((a) => vertex(a, h))];
    strip(end ? cap : cap.reverse());
  }
  const geo = new T.BufferGeometry();
  for (const [name, values, stride] of [
    ['position', p, 3],
    ['uv', uv, 2],
    ['board', cut, 4],
  ])
    geo.setAttribute(name, new T.Float32BufferAttribute(values, stride));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

export function layDeck(K, deck, x, z, w, l, bend = false, detail = bend) {
  const rand = seeded(4317 + Math.round(z * 173 + x * 331));
  const n = Math.round(l / 0.258),
    widths = Array.from({ length: n }, () => rand(0.76, 1.26));
  const unit = l / widths.reduce((a, b) => a + b);
  let edge = z - l / 2,
    back = course(edge, rand, true);
  for (let i = 0; i < n; i++) {
    const mid = edge + (widths[i] * unit) / 2;
    edge += widths[i] * unit;
    const front = course(edge, rand, i === n - 1);
    const center = x + (bend ? drift(mid) : 0);
    const ends = w / 2;
    const joints = bend
      ? [rand() < 0.18 ? 0 : rand() < 0.5 ? -1.095 : 1.095]
      : Array.from(
          { length: Math.ceil(w / 3.7) - 1 },
          (_, k) => w * ((k + 1) / Math.ceil(w / 3.7) - 0.5) + rand(-0.32, 0.32),
        );
    const cuts = [-ends + rand(-0.038, 0.059), ...joints, ends + rand(-0.059, 0.042)];
    for (let k = 1; k < cuts.length; k++) {
      const geo = plank(rand, cuts[k - 1] + 0.004, cuts[k] - 0.004, center, back, front, detail);
      K.mesh(deck, geo, 'deck', timber, 0, 0, 0, null, rand(0.68, 1.36));
    }
    back = front;
  }
}
