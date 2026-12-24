import * as T from 'three';
import { seeded } from './kit.js';

// Every household paints its door and window boards from whatever the chandler had that year: lime, ochre, oxblood, slate, sea green.
const paints = [
  { frame: 0xd9d3c0, leaf: 0x7d3b2c }, { frame: 0xcfc7ae, leaf: 0x40606b }, { frame: 0xb99a5e, leaf: 0x55483a },
  { frame: 0xdcd8ca, leaf: 0x53705a }, { frame: 0xa9b4b0, leaf: 0x8a6a35 },
];
export const housePaint = ([x, , z]) => paints[Math.abs(Math.round(x * 3 + z * 7)) % paints.length];

// Paint keeps its own colour where bare timber would grey, chalking a little differently on each board.
// The wood scan under it is brown and dark, so the tint leans blue and bright to come out as mixed.
const overWood = new T.Color(1.25, 1.75, 2.45);
function painted(piece, hex, rand) {
  const c = new T.Color(hex), grey = 0.3 * c.r + 0.6 * c.g + 0.1 * c.b;
  c.lerp(new T.Color(grey, grey, grey), rand(0.1, 0.4)).multiply(overWood).multiplyScalar(rand(0.55, 1));
  const { color } = piece.geometry.attributes;
  for (let i = 0; i < color.count; i++) color.setXYZ(i, c.r, c.g, c.b);
  return piece;
}

/** Painted boards, a pent over the door and years of drip under the sills, over the plain front of a dwelling. */
export function paintedFront(K, g, { width: w, eaves: h, rise, seed, paint, windows, door, canopy }) {
  const rand = seeded(seed), board = (...form) => painted(K.box(g, 'oak', 0xffffff, ...form), paint.frame, rand);
  const drips = [], stain = (x, y, spread, reach, n) => {
    for (let i = 0; i < n; i++) {
      const at = x + rand(-0.5, 0.5) * spread, half = rand(0.014, 0.05), long = reach * rand(0.3, 1), skew = rand(-0.02, 0.02);
      drips.push(at - half, y, 0.026, at + skew, y - long, 0.026, at + half, y, 0.026);
    }
  };
  for (const [x, y, a, b] of windows) {
    // Architraves butt under a drip board; one in five has been lost.
    for (const s of [-1, 1]) if (rand() > 0.1) board(x + s * (a / 2 + 0.17), y, 0.10, 0.135, b + 0.24, 0.05, [0, 0, rand(-0.012, 0.012)]);
    board(x, y + b / 2 + 0.17, 0.15, a + 0.56, 0.12, 0.17, [0.12, 0, rand(-0.01, 0.01)]);
    board(x, y - b / 2 - 0.13, 0.17, a + 0.5, 0.085, 0.24, [0.08, 0, rand(-0.012, 0.012)]);
    stain(x, y - b / 2 - 0.16, a + 0.4, 0.95, 9);
  }
  // Barge boards close the gable. Rain runs off their feet and down the corners.
  const pitch = Math.atan2(rise, w / 2);
  for (const s of [-1, 1]) {
    const toe = [s * (w / 2 + 0.40), h - 0.40 * Math.tan(pitch), 0.55], peak = [s * 0.03, h + rise + 0.01, 0.55];
    const barge = K.beam(g, 0xffffff, toe, peak, 0.20, 0.045);
    painted(barge, paint.frame, rand);
    stain(s * (w / 2 - 0.35), h - 0.12, 0.5, 1.7, 5);
  }
  stain(0, h - 0.12, w * 0.8, 0.7, 14);
  if (door) {
    const [x, a, b] = door;
    for (let j = 0; j < 7; j++) painted(K.box(g, 'oak', 0xffffff, x + a * ((j + 0.5) / 7 - 0.5), b / 2, 0.128, a / 7 - 0.012, b - 0.1, 0.03), paint.leaf, rand);
    for (const s of [-1, 1]) board(x + s * (a / 2 + 0.05), b / 2, 0.15, 0.15, b + 0.06, 0.12);
    K.orb(g, 'iron', 0x393638, x + a * 0.34, 1.02, 0.17, 0.035, 0.035, 0.03, 6);
    if (!canopy) {
      const roof = K.group(g, 'pent', x, b + 0.36, 0.05);
      for (let i = 0; i < 3; i++) K.box(roof, 'oak', 0x867465, 0, 0.09 - i * 0.1, 0.14 + i * 0.2, a + 0.72, 0.035, 0.25, [0.46, 0, rand(-0.015, 0.015)], rand(0.6, 0.95));
      for (const s of [-1, 1]) K.beam(roof, 0x867465, [s * (a / 2 + 0.2), -0.62, 0.04], [s * (a / 2 + 0.2), -0.16, 0.5], 0.07);
      stain(x, b + 0.2, a, 0.25, 4);
    }
  }
  const streaks = new T.BufferGeometry();
  streaks.setAttribute('position', new T.Float32BufferAttribute(drips, 3));
  streaks.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(drips.length / 3 * 2), 2));
  streaks.setIndex(Array.from({ length: drips.length / 3 }, (_, i) => i));
  streaks.computeVertexNormals();
  K.mesh(g, streaks, 'plain', 0x2a2723);
}

/** The same front from across the bay, a dozen boxes to a house. */
export function distantFront({ box }, { at, width: w, eaves: h, wall, trim, rise }) {
  const { frame, leaf } = housePaint(at), tone = (hex, k) => new T.Color(hex).multiplyScalar(k).getHex();
  const rand = seeded(Math.round(at[0] * 31 + at[2] * 17) + 900);
  // Wet foot, bleached middle, soot under the eaves, and lengths of board that do not match.
  box(tone(wall, 0.5), 0, 0.32, 0.02, w + 0.02, 0.64, 0.05);
  box(tone(wall, 0.62), 0, h - 0.2, 0.02, w + 0.02, 0.4, 0.05);
  for (let i = 0; i < 7; i++) {
    const long = rand(0.2, 0.5) * w;
    box(tone(wall, rand(0.68, 1.5)), rand(-0.5, 0.5) * (w - long), rand(0.8, h - 0.5), 0.015, long, rand(0.24, 0.5), 0.045);
  }
  for (let i = 0; i < (h > 5.5 ? 2 : 1); i++) for (const s of [-1, 1]) {
    if (!i && s < 0) continue;
    const x = s * w * 0.21, y = 1.52 + i * 3;
    box(frame, x, y + 0.75, 0.13, 1.55, 0.13, 0.22);
    box(frame, x, y - 0.74, 0.14, 1.5, 0.1, 0.26);
    for (const u of [-1, 1]) box(frame, x + u * 0.63, y, 0.1, 0.14, 1.44, 0.16);
    for (const u of [-0.2, 0.2]) box(trim, x + u, y, 0.19, 0.06, 1.28, 0.05);
    for (const u of [-0.45, 0.05, 0.4]) box(tone(wall, 0.45), x + u, y - 0.8 - 0.3, 0.02, 0.09, rand(0.35, 0.7), 0.05);
  }
  box(leaf, -w * 0.21, 1.05, 0.1, 1.05, 2.1, 0.12);
  for (const s of [-1, 1]) box(frame, -w * 0.21 + s * 0.6, 1.1, 0.12, 0.15, 2.2, 0.16);
  box(trim, -w * 0.21, 2.32, 0.36, 1.8, 0.09, 0.75, 0, 0, 0.4);
  const a = Math.atan2(rise, w / 2);
  for (const s of [-1, 1]) box(frame, s * w / 4, h + rise / 2 - 0.02, 0.46, Math.hypot(w / 2, rise) + 0.6, 0.2, 0.06, -s * a);
}
