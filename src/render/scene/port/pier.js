import * as T from 'three';
import { layDeck } from './boards.js';
import { dark, hemp, iron, timber } from './fittings.js';

// What the sea has left on each trunk. The heights are absolute: the water ranges 0.75 m either side of zero
// (world/tide.js), so weed holds below the middle of the range, barnacles above it, and splash darkens the rest.
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const ramp = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function tidemark(y, a, seed) {
  const ragged = y + 0.10 * Math.sin(a * 2 + seed) + 0.05 * Math.sin(a * 5 - seed * 2);
  let tone = mix([0.13, 0.165, 0.085], [0.46, 0.45, 0.37], ramp(-0.12, 0.22, ragged));
  tone = mix(tone, [0.33, 0.31, 0.27], ramp(0.28, 0.5, ragged));
  return mix(tone, [1, 1, 1], ramp(0.72, 1.3, ragged));
}

// A driven trunk: fluted, eaten thin where it dries and floods twice a day, its head split by the maul.
function pile(K, g, x, z, foot, head, radius, lean = [0, 0], shade = 1) {
  const { rand } = K.aged, sides = 9, length = head - foot, seed = rand(0, 6.28);
  const geo = new T.CylinderGeometry(1, 1, length, sides, 9), { position: p, normal, uv } = geo.attributes;
  const tone = [], offset = rand();
  for (let i = 0; i < p.count; i++) {
    const cap = Math.abs(normal.getY(i)) > 0.99, a = Math.atan2(p.getZ(i), p.getX(i)), y = p.getY(i) + (head + foot) / 2;
    const waist = 1 - 0.17 * Math.exp(-(((y - 0.15) / 0.5) ** 2)), flute = 1 + 0.05 * Math.sin(3 * a + seed) + 0.03 * Math.sin(7 * a - seed);
    const r = radius * waist * flute * (1.08 - 0.12 * (y - foot) / length), top = y > head - 0.01;
    const up = y - head;
    p.setXYZ(i, p.getX(i) * r * (top ? 0.93 : 1) + lean[0] * up, y + (top && !cap ? -0.018 * Math.abs(Math.sin(2.5 * a + seed)) : 0), p.getZ(i) * r * (top ? 0.93 : 1) + lean[1] * up);
    uv.setXY(i, offset + (cap ? p.getX(i) : y) / 3.7, (1 + Math.floor(12 * offset)) / 13 + (cap ? p.getZ(i) : (uv.getX(i) - 0.5) * 6.28 * radius) * 0.069);
    tone.push(cap ? [0.62, 0.6, 0.56] : tidemark(y, a, seed));
  }
  geo.computeVertexNormals();
  const trunk = K.mesh(g, geo, 'oak', timber, x, 0, z, null, shade * rand(0.72, 1.12)), { color } = geo.attributes;
  tone.forEach(([r, gr, b], i) => color.setXYZ(i, color.getX(i) * r, color.getY(i) * gr, color.getZ(i) * b));
  return trunk;
}

// Braces reach down into the tide and carry the same marks as the trunks they are bolted to.
function brace(K, g, a, b, width, depth) {
  const beam = K.beam(g, timber, a, b, width, depth), { position: p, color } = beam.geometry.attributes, at = new T.Vector3();
  beam.updateMatrix();
  for (let i = 0; i < p.count; i++) {
    at.fromBufferAttribute(p, i).applyMatrix4(beam.matrix);
    const [r, gr, bl] = tidemark(at.y, at.x * 5, a[0] * 3 + a[2]);
    color.setXYZ(i, color.getX(i) * r * 0.8, color.getY(i) * gr * 0.8, color.getZ(i) * bl * 0.8);
  }
}

/** The harbour's wooden pier from the hinge of the lighter's gangway to the railed end at the wall. */
export function pier(K, g, { points, width, hinge, posts }) {
  const { rand } = K.aged, [x, y, landward] = points[1], [, end, seaward] = hinge, edge = width / 2 - 0.13;
  const top = (z) => (z < landward ? y : y + (end - y) * (z - landward) / (seaward - landward)) + 0.025;
  // The outer length falls a hand's breadth to the hinge.
  const outer = K.group(g, 'pier', x, y + 0.025, landward);
  outer.rotation.x = Math.atan2(y - end, seaward - landward);
  layDeck(K, outer, 0, (seaward - landward) / 2, width, seaward - landward, false, true);

  const bents = [seaward - 0.22];
  while (bents.at(-1) - posts[0] > 4.3) bents.push(bents.at(-1) - rand(2.75, 3.35));
  bents.push(posts[0] + 0.02);
  const heads = { '-1': [], 1: [] };
  for (const [i, z] of bents.entries()) {
    const deck = top(z), last = i === bents.length - 1;
    for (const s of [-1, 1]) {
      const tall = i === 0 ? 1.28 : 0.98 + rand(-0.06, 0.07), lean = [rand(-0.022, 0.022) - 0.03 * s, rand(-0.02, 0.02)];
      if (last) continue; // port/fittings.js's bollard stands here.
      pile(K, g, x + s * edge, z, -3.4, deck + tall, i === 0 ? 0.175 : rand(0.118, 0.146), lean, i % 5 === 3 ? 1.35 : 1);
      heads[s].push([x + s * edge, deck + 0.90 + rand(-0.03, 0.03), z]);
      if (i === 0) {
        for (let k = 0; k < 5; k++) K.hoop(g, 'plain', hemp, x + s * edge, deck + 0.72 + k * 0.045, z, 0.186, 0.023, [Math.PI / 2 + 0.03, 0, 0.03], 12);
        K.cyl(g, 'iron', iron, x + s * edge, deck + 1.19, z, 0.18, 0.182, 0.05, 10);
      }
    }
    // Cap, a second cap beside the worst of them, and the cross braces under the walk.
    K.box(g, 'oak', dark, x + rand(-0.05, 0.05), deck - 0.40, z + 0.17, width + rand(0.12, 0.34), 0.24, 0.17, [0, 0, rand(-0.008, 0.008)], 0.8);
    if (i % 4 === 2) K.box(g, 'oak', timber, x, deck - 0.41, z - 0.18, width + 0.1, 0.2, 0.12, null, 0.9);
    if (!last) {
      const s = i % 2 ? 1 : -1;
      brace(K, g, [x - s * edge, deck - 0.5, z + 0.09], [x + s * edge, -0.95, z + 0.09], 0.09, 0.14);
      if (i % 3) brace(K, g, [x + s * edge, deck - 0.55, z - 0.09], [x - s * edge, -0.75, z - 0.09], 0.08, 0.13);
    }
    if (!i) continue;
    // Stringers run from cap to cap, and a long brace stiffens every other bay.
    const back = bents[i - 1], from = top(back);
    for (const s of [-1, 0, 1]) K.beam(g, dark, [x + s * (edge - 0.06), from - 0.215, back], [x + s * (edge - 0.06), deck - 0.215, z], 0.12, 0.17);
    if (i % 2 && !last) for (const s of [-1, 1]) if (rand() > 0.2) brace(K, g, [x + s * (edge + 0.13), from - 0.55, back], [x + s * (edge + 0.13), -0.35, z], 0.07, 0.15);
  }
  for (const s of [-1, 1]) {
    heads[s].push([x + s * 1.44, y + 0.88, posts[0]]);
    for (let i = 1; i < heads[s].length; i++) {
      const a = heads[s][i - 1], b = heads[s][i], u = rand();
      const mid = a.map((v, k) => (v + b[k]) / 2);
      // Split rails have been replaced by whatever was lying about, or by a rope.
      if (u < 0.14) K.rope(g, hemp, [a, [mid[0], mid[1] - 0.24, mid[2]], b], 0.024, 10);
      else K.beam(g, u > 0.8 ? timber : dark, a, b, 0.075, 0.10 + rand(-0.01, 0.02));
      if (u > 0.3) K.beam(g, dark, [a[0], a[1] - 0.43, a[2]], [b[0], b[1] - 0.44 + rand(-0.04, 0.04), b[2]], 0.055, 0.08);
      if (u > 0.62 && u < 0.8) K.beam(g, timber, [a[0] - s * 0.07, a[1] - 0.02, a[2] - 0.4], [b[0] - s * 0.07, b[1] - 0.03, b[2] + 0.7], 0.04, 0.13);
    }
    // Curbs keep barrows on the boards.
    K.beam(g, dark, [x + s * (edge - 0.14), top(seaward) + 0.05, seaward - 0.5], [x + s * (edge - 0.14), y + 0.075, landward], 0.09, 0.10);
  }
  // The hinge: a doubled end beam and its straps.
  K.box(g, 'oak', timber, x, top(seaward) - 0.14, seaward + 0.05, width - 0.28, 0.24, 0.14, null, 0.8);
  for (const s of [-1, 1]) K.box(g, 'iron', iron, x + s * 0.65, top(seaward) - 0.03, seaward + 0.02, 0.09, 0.05, 0.34);
  // A ladder for small boats. At low water its weeded feet stand clear.
  const side = x - width / 2 - 0.09, rung = seaward - 2.1;
  for (const s of [-1, 1]) brace(K, g, [side - 0.02, top(rung) + 0.62, rung + 0.21 * s], [side + 0.06, -1.7, rung + 0.21 * s], 0.075, 0.06);
  for (let k = 0; k < 11; k++) if (k !== 6) {
    const h = top(rung) - 0.06 - k * 0.29;
    brace(K, g, [side, h, rung - 0.22], [side, h - (k === 4 ? 0.07 : 0), rung + 0.22], 0.045, 0.05);
  }
  // Old rope and a net left over the rail to dry.
  K.rope(g, hemp, [[x + edge - 0.1, top(-3) + 0.92, -3], [x + edge + 0.16, top(-3) + 0.5, -3.1], [x + edge + 0.15, 1.2, -3.2], [x + edge + 0.12, 0.2, -3.15]], 0.02, 12);
}
