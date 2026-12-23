import sceneLabels from '../../../core/scene-identifiers.js';
import * as T from 'three';
import {first,run,treads,lane} from '../../../world/port-steps.js';
import {seeded} from './kit.js';
import {thrift} from './patina.js';
import {saltAir} from './weathering.js';
import {hemp,dark,timber,lantern} from './fittings.js';

export function pine(K, g, x, d, h, rand, y) {
  const lean = h * rand(0.09, 0.22);
  const trunk = K.group(g, sceneLabels["coastal-pine"], x, y - 0.24, -d, rand(-0.43, 0.48));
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
// Share the edges of neighbouring wedge-shaped treads. Paths can turn
// without opening triangular cracks between the steps.
export function stairStreet(K, g, thickness = 0.842) {
  const rand = seeded(73), growth = seeded(183),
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
      // Keep the courses interlocked below the surface. At the lip, years
      // of foot traffic round the corners and hollow out the centre.
      const geo = new T.BoxGeometry(1, thickness, run + .004, 3, 2, 1);
      const stone = K.mesh(g, geo, 'rock', 0xb8b09f, 0, top - thickness/2, -mid, null, rand(.78, 1.14));
      stone.userData.slab = true;
      const {position: p, color} = geo.attributes;
      const tilt = growth(-.013, .013), chip = growth(.013, .037);
      for (let v = 0; v < p.count; v++) {
        const u = p.getX(v), front = p.getZ(v) > 0, cap = p.getY(v) > 0;
        const inset = cap ? chip : .002;
        const t = cuts[j-1] + (u+.5)*(cuts[j]-cuts[j-1]) - 2*u*inset;
        const wear = front ? .013 * (1-t*t) : 0;
        p.setX(v, point(front ? a : b, t));
        if (cap) {
          p.setY(v, thickness/2 + tilt*u - wear);
          p.setZ(v, p.getZ(v) - (front ? chip+wear : -.008));
        } else {
          if (p.getY(v) === 0) p.setY(v, thickness/2 - chip - wear);
          const shade = p.getY(v) < 0 ? .31 : .81;
          color.setXYZ(v, color.getX(v)*shade, color.getY(v)*shade, color.getZ(v)*shade);
        }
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
        curb.userData.slab = true;
        curb.rotation.z = growth(-.063, .063);
        const p = curb.geometry.attributes.position;
        for (let j = 0; j < p.count; j++) p.setX(j, p.getX(j) + point(p.getZ(j) > 0 ? a : b, s) - x);
        curb.geometry.computeVertexNormals();
      }
      if (growth() < .35) {
        const r = growth(.12, .31), offset = x + s * (.12 + r*.42);
        const stone = new T.DodecahedronGeometry(1).scale(r, r*.68, r*1.16);
        K.mesh(g, stone, 'rock', 0x817969, offset, y-.04, -mid, [0,i,.18*s]).userData.slab = true;
        thrift(K, g, offset, y+r*.44, -mid, r*.75, 113*i+side);
        thrift(K, g, x-s*.13, y+.009, -mid, r*.51, 71*i+side);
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

// Attach the top row to the very same catenary that holds the pegs.
// Use the packed range so the washing can catch the wind without a draw per sheet.
export function washingLine(K, g) {
  const pins = [
    [-1.67, 4.57, -6.46],
    [0.03, 4.11, -6.77],
    [1.67, 4.29, -6.91],
  ];
  const cord = new T.CatmullRomCurve3(pins.map((p) => new T.Vector3(...p)));
  K.rope(g, hemp, pins, 0.016, 24);
  for (const [x, h, z] of [pins[0], pins[2]])
    K.box(g, 'oak', dark, x, (h + 0.88) / 2, z, 0.085, h - 0.68, 0.085);
  const dyes = [0x7f4d3d, 0xb9ae93, 0x693d30, 0x57666a, 0xa89f88];
  dyes.forEach((dye, j) => {
    const panel = new T.PlaneGeometry(1, 1, 9, 5);
    const p = panel.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i),
        v = 0.5 - p.getY(i);
      const pin = cord.getPoint(0.5 + (j - 2) * 0.167 + 0.146 * u);
      const fold = Math.sin(13 * u + j + v) * 0.046;
      p.setXYZ(
        i,
        pin.x + 0.117 * v,
        pin.y - v * (0.75 + 0.19 * Math.sin(j * 2) + fold),
        pin.z + v * (0.125 + fold) + fold * 0.22,
      );
    }
    // Washed thin: ragged hems, and a square of other cloth let into two of them.
    for (let i = 50; i < 60; i++) p.setY(i, p.getY(i) + K.aged.rand(0, .11));
    panel.computeVertexNormals();
    const cloth = K.mesh(g, panel, 'cloth', dye);
    cloth.userData.washing=true;
    const {color} = panel.attributes;
    for (let i = 0; i < color.count; i++) {
      const row = Math.floor(i / 10), sewn = j % 3 === 1 && row > 1 && row < 4 && i % 10 > 5 && i % 10 < 9;
      const k = (sewn ? .55 : K.aged.rand(.8, 1.06)) * (1 - .05 * row);
      color.setXYZ(i, color.getX(i) * k, color.getY(i) * k, color.getZ(i) * k);
    }
    if (K.onPack) K.onPack.set(cloth, (packed, start, n) => {
      const { position, uv } = packed.attributes;
      const rest = position.array.slice(3 * start, 3 * (start + n));
      K.animated.push((time) => {
        for (let i = 0; i < n; i++) {
          const v = 1 - uv.getY(i + start),
            x = rest[3 * i];
          position.setZ(
            i + start,
            rest[3 * i + 2] + 0.106 * v * v * Math.sin(time * 2.5 + x * 2.8 - v),
          );
        }
        position.addUpdateRange(3 * start, 3 * n);
        position.needsUpdate = true;
      });
    });
  });
}

export function upperStreet(K,parent,{origin,scale}) {
  K.weather(saltAir(835));
  const row=K.group(parent,sceneLabels["upper-street"],...origin);
  row.scale.set(...scale);
  // A deeper skirt closes the risers against the game's 1.4 m terrain grid.
  stairStreet(K,row,1.68);
  washingLine(K,row);
  return row;
}
