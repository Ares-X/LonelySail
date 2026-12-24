import sceneLabels from '../../../core/scene-identifiers.js';
import { paintedFront } from './facade.js';
import { repairs } from './repairs.js';
import { pane } from './glazing.js';
import { roofGrowth, leanTo } from './patina.js';
import { fishRack, markerFloats } from './harvest.js';
import { linen } from './awning.js';
import { pi } from './kit.js';
import { clapboards, hallShakes, laps, mossBanks, patch, shakes, tearCanvas, uprights } from './decay.js';
import { shelfStock, shopWall } from './stores.js';
import { timber, dark, tar, hemp, iron, lantern, cargo } from './fittings.js';

export function windowBay(K, wall, x, y, w, h, lit = true, bars = 4, shutters = false) {
  const { group, box, rand } = K;
  const f = group(wall, sceneLabels["latticed-window"], x, y, 0.014);
  box(f, 'oak', tar, 0, 0, 0.014, w + 0.25, h + 0.25, 0.17);
  const color = lit ? 0xffc386 : 0x4e5759;
  for (let i = 0; i < bars; i++)
    for (let j = 0; j < 3; j++) {
      // The frame masks all four sides and the backing closes the rear.
      K.mesh(
        f,
        pane(w, h, bars, i, j, lit),
        lit ? 'pane' : 'iron',
        color,
        ((i + 0.5) / bars - 0.5) * w,
        ((j - 1) * h) / 3,
        0.1225,
        null,
        rand(0.58, 1.14) * (i === 0 ? 0.74 : 1),
      );
    }
  for (const s of [-1, 1]) {
    box(f, 'oak', timber, s * (w / 2 + 0.05), 0, 0.172, 0.107, h + 0.17, 0.142);
    box(f, 'oak', s === 1 ? dark : timber, 0, s * (h / 2 + 0.05), 0.177, w + 0.32, 0.103, 0.24);
    if (shutters) {
      const d = s * (w / 2 + 0.345);
      for (let i = -1; i <= 1; i++) box(f, 'oak', 0x78988e, d + i * 0.137, 0, 0.114, 0.133, h, 0.053);
      for (const j of [-1, 1]) box(f, 'iron', iron, d, j * h * 0.36, 0.153, 0.43, 0.046, 0.04);
    }
  }
  for (let j = 1; j < bars; j++) box(f, 'oak', dark, (j / bars - 0.5) * w, 0, 0.147, 0.042, h, 0.048);
  for (let i of [-1, 1]) box(f, 'oak', timber, 0, (i * h) / 6, 0.153, w, 0.039, 0.04);
  if (lit)
    for (let i = 0; i < 4; i++) {
      const v = rand(0.07, 0.27);
      box(
        f,
        'plain',
        0x382d24,
        rand(-0.39, 0.39) * w,
        -h * 0.5 + v * 0.5,
        0.139,
        rand(0.066, 0.16),
        v,
        0.029,
      );
    }
}
export function door(K, g, x, w, h, y = 0, z = 0.07) {
  const { box, beam, anchor } = K;
  for (let j = 0; j < 7; j++)
    box(
      g,
      'oak',
      timber,
      x + w * ((j + 0.5) / 7 - 0.5),
      y + h / 2,
      z,
      w / 7 - 0.009,
      h,
      0.09,
      null,
      0.82 + 0.2 * Math.sin(j * 7),
    );
  for (const s of [-1, 1]) {
    box(g, 'oak', dark, x + (s * w) / 2, y + h / 2, z + 0.035, 0.136, h + 0.06, 0.16);
    box(g, 'oak', dark, x, y + h * (0.5 + s * 0.34), z + 0.072, w, 0.12, 0.08);
  }
  beam(
    g,
    dark,
    [x - w * 0.39, y + 0.32, z + 0.071],
    [x + w * 0.39, y + h - 0.33, z + 0.071],
    0.089,
    0.063,
  );
  box(g, 'oak', timber, x, y + h, z + 0.02, w + 0.31, 0.177, 0.194);
  anchor(g, sceneLabels["threshold"], x, y, z + 0.15);
}
function roof(K, g, w, d, h, rise, detail, style, close) {
  const { box, beam, rand, group } = K;
  const pitch = Math.atan2(rise, w * 0.5),
    span = (w * 0.5 + 0.37) / Math.cos(pitch);
  const ridge = h + rise;
  // Settlement follows the span between the two gables. Keep all roof
  // pieces in the same vertical field, including slates on the tilted faces.
  const sag = Math.min(.19, .019*d) * (.86 + .25*Math.sin(w*7));
  const halfSpan = d*.5+.44;
  const settle = z => sag * Math.max(0, 1 - (z/halfSpan)**2);
  const bend = (member, angle = 0) => {
    const geo = member.geometry, p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const drop = settle(p.getZ(i));
      p.setX(i, p.getX(i) - Math.sin(angle)*drop);
      p.setY(i, p.getY(i) - Math.cos(angle)*drop);
    }
    geo.computeVertexNormals();
  };
  for (const side of [-1, 1]) {
    const face = group(g, sceneLabels["tiled-roof-slope"], 0, ridge, -d / 2);
    face.rotation.z = -side * pitch;
    bend(box(face, 'oak', tar, side * span * .5, 0, 0, span, .153, d + .83, null, 1, true), face.rotation.z);
    const { aged } = K, split = aged && (detail || close);
    face.userData.siding = !!aged;
    if (split) {
      const end = (d + 0.8) / 2;
      shakes(K, face, side, { from: 0, to: span + 0.05, back: -end, front: end, lift: 0.075, tint: dark, shade: 0.72 });
      mossBanks(K, face, side, span * 0.3, span - 0.35, 0.5 - end, end - 0.5, 0.1, 6, 401 + Math.round(span * 53));
    }
    const rows = split ? 0 : Math.ceil(span / (detail ? 0.265 : 0.46)),
      step = span / rows;
    for (let i = 0; i < rows; i++) {
      const along = (i + 0.5) * step;
      const end = (d + 0.8) / 2;
      let pos = -end;
      while (pos < end - 0.01) {
        let len = Math.min(end - pos, detail ? rand(0.25, 0.48) : aged ? rand(0.42, 1.3) : rand(1.25, 2.33));
        const luck = aged ? aged.rand() : 1;
        if (luck < 0.02) { pos += len; continue; }
        const slid = luck < 0.08 ? 0.13 : 0;
        const slate = box(
          face,
          'oak',
          style,
          side * (along + slid + rand(-0.036, 0.036)),
          0.105 + rand(-0.014, 0.016),
          pos + len / 2,
          step + 0.084,
          0.047,
          len - 0.009,
          [
            rand(-0.036, 0.036),
            0.041 * Math.sin(76 * pos) + slid * 0.6,
            (0.114 + 0.042 * Math.cos(39 * pos)) * side,
          ],
          rand(0.64, 1.28),
        );
        // Decking seals the underside. Keep the exposed lip and the edge at each gable.
        const geo = slate.geometry;
        const keep = [2, side === 1 ? 0 : 1];
        if (pos + len >= end - 0.011) keep.push(4);
        if (pos === -end) keep.push(5);
        const idx = geo.index.array;
        geo.setIndex(keep.flatMap((face) => Array.from(idx.subarray(face * 6, face * 6 + 6))));
        pos += len;
      }
    }
    if (detail && !aged) roofGrowth(K, face, side, span, d);
    for (const tile of face.children.slice(1)) {
      const z = tile.position.z, drop = settle(z);
      tile.position.x -= Math.sin(face.rotation.z)*drop;
      tile.position.y -= Math.cos(face.rotation.z)*drop;
      tile.rotation.x -= 2*sag*z/(halfSpan**2)*Math.cos(pitch);
    }
    for (const z of [0.44, -d - 0.44]) {
      const toe = [side * (w / 2 + 0.42), h - 0.42 * Math.tan(pitch), z];
      const peak = [0, ridge + 0.028, z];
      beam(g, timber, toe, peak, 0.175, 0.157);
      if (z > 0) K.runoff?.(g, toe, peak);
      beam(
        g,
        dark,
        [side * (w / 2 + 0.43), h - 0.42 * Math.tan(pitch) + 0.12, z + 0.04],
        [0, ridge + 0.155, z + 0.04],
        0.063,
        0.167,
      );
    }
    for (let i = 0; i <= d; i += 0.65)
      box(g, 'oak', dark, side * (w * 0.5 + 0.128), h - 0.23 - settle(i-d/2), -i, 0.61, 0.115, 0.103, [
        0,
        0,
        -side * pitch,
      ]);
  }
  if (detail) {
    // Overlapping ridge shoes break up the straight peaks.
    for (let i = 0; i < 12; i++) {
      const u = (i + 0.5) / 12;
      box(
        g,
        'oak',
        style,
        0,
        ridge + 0.25 + 0.018 * Math.sin(19 * u) - settle((.5-u)*(d+1.06)),
        0.53 - u * (d + 1.06),
        0.27,
        0.062,
        (d + 1.06) / 12 + 0.041,
        [0.058, 0.024 * Math.sin(i), 0.045 * Math.cos(i)],
      );
    }
  }
  bend(box(g, 'oak', dark, 0, ridge + .146, -d / 2, .236, .196, d + 1.12, null, 1, true));
}
function chimney(K, g, x, h, z) {
  const { box, anchor } = K;
  box(g, 'rock', 0xb1aa9c, x, h - 0.22, z, 0.56, 2.05, 0.59);
  for (let j of [0, 0.24]) box(g, 'rock', 0xb5aa91, x, h + 0.75 + j, z, 0.71, 0.126, 0.72);
  box(g, 'plain', 0x3d3b37, x, h + 0.87, z, 0.55, 0.16, 0.58);
  anchor(g, sceneLabels["flue"], x, h + 1, z);
}
function awning(K, g, w) {
  const { box, mesh, beam } = K,
    depth = 1.59;
  const canvas = mesh(g, linen(w, depth), 'cloth', 0xffdfae, 0, 0, 0.14);
  if (K.aged) tearCanvas(K, canvas, w, depth);
  K.runoff?.(canvas, ...canvas.geometry.userData.hem);
  box(g, 'oak', dark, 0, 2.926, 0.1, w, 0.122, 0.16);
  beam(
    g,
    dark,
    [-w * 0.5, 2.37 + w * 0.016, depth + 0.055],
    [w * 0.5, 2.37 - w * 0.016, depth + 0.055],
    0.068,
    0.069,
  );
  for (const x of [-w * 0.46, w * 0.202, w * 0.46]) {
    const y = 2.37 - x * 0.032;
    beam(g, timber, [x, 2.8, 0.14], [x, y - 0.082, depth + 0.14], 0.074, 0.074);
    beam(g, dark, [x, 1.94, 0.14], [x, y - 0.09, depth + 0.14], 0.085, 0.09);
    box(g, 'oak', timber, x, 1.44, 0.137, 0.12, 2.88, 0.17);
  }
}

// The wall origin is the centre of the front sill. Local +Z faces the quay.
export function house(
  K,
  parent,
  {
    name,
    at,
    yaw = 0,
    width: w = 5,
    depth: d = 5,
    eaves: h = 3.5,
    rise = 2,
    paint = 0xc0b5a0,
    kind = 'home',
    style = 0x746f71,
    streetX = at[0],
    canopy = false,
    lit = true,
    route = 'mix',
    shell = false,
    stone = false,
    close = false,
    trim = null,
  },
) {
  const { box, beam, model, group, rand, anchor, aged } = K;
  const g = group(parent, name, ...at, yaw),
    shop = kind === 'shop',
    shed = kind === 'shed',
    detail = shop || shed;
  g.userData.siding = true;
  const half = w / 2,
    openings = shed ? 1.01 : 0;
  const wall = (x, y, z, width, height, depth, shade = 1) =>
    box(g, stone ? 'rock' : 'oak', aged && !stone ? tar : paint, x, y, z, width, height, depth, null, aged && !stone ? shade * .4 : shade);
  // Torn boards where the lane or the landing passes the wall, plain lengths farther off.
  const near = detail || close, courses = near ? clapboards : laps;
  // Split the workshop facade around a genuinely recessed entry.
  if (shed) {
    for (const s of [-1, 1])
      wall(s * (half + openings) * 0.5, 1.29, -0.087, half - openings, 2.58, 0.156);
    wall(0, (h + 2.58) * 0.5, -0.087, w, h - 2.58, 0.16);
    box(g, 'oak', dark, 0, 1.5, -2.4, w, 3, 0.12);
    box(g, 'oak', timber, 0, 0.04, -1.15, w, 0.083, 2.46);
    for (let i = 0; i < 3; i++) {
      box(g, 'oak', timber, 0, 0.75 + i * 0.49, -2.08, 3.8, 0.088, 0.41);
      for (let j = -4; j <= 4; j++) {
        if (rand() < 0.22) continue;
        const b = rand(0.12, 0.371);
        if (aged) { shelfStock(K, g, j * 0.327, 0.795 + i * 0.49, -2.04, i * 9 + j); continue; }
        K.cyl(
          g,
          'plain',
          j % 2 ? 0xa67c49 : 0x824a30,
          j * 0.327,
          0.8 + i * 0.49 + b / 2,
          -2.058,
          0.051,
          rand(0.055, 0.143),
          b,
          9,
        );
      }
    }
    box(g, 'oak', timber, 0, 0.82, -1.22, 1.9, 0.12, 0.62);
    if (aged) for (const [u, n] of [[-0.66, 2], [-0.3, 5], [0.12, 6], [0.62, 4]]) shelfStock(K, g, u, 0.88, -1.1, n);
    else for (const u of [-0.57, -0.41, -0.24, 0.41, 0.62])
      K.cyl(g, 'plain', 0x996142, u, 1, -1.02, 0.064, 0.094, 0.24, 9);
    for (let s of [-1, 1]) {
      box(g, 'oak', dark, 0.79 * s, 0.42, -1.2, 0.13, 0.82, 0.18);
      const leaf = group(g, sceneLabels["open-doorway"], s * 1.01, 0, 0.048, -s * 0.487);
      door(K, leaf, s * 0.444, 0.888, 2.29);
    }
    anchor(g, sceneLabels["threshold"], 0, 0.09, 0);
    beam(g, iron, [0.497, 2.25, -0.711], [0.497, 3.44, -0.711], 0.023, 0.023, 'iron');
    lantern(K, g, 0.497, 1.99, -0.711, 0.69, 5.33);
  } else wall(0, h / 2, -0.151, w, h, 0.18);
  if (!shell) wall(0, h / 2, -d, w, h, 0.2);
  for (let s of [-1, 1]) {
    if (shell) {
      box(g, 'oak', timber, half * s, h * .5, 0, .21, h + .1, .23);
      continue;
    }
    wall(half * s, h / 2, -d / 2, 0.18, h, d);
    const side = group(g, sceneLabels["side-wall"], half * s, 0, 0, (s * pi) / 2);
    side.userData.siding = true;
    if (detail || !stone) {
      const horizontal = !shed;
      const n = horizontal ? Math.ceil(h / (detail ? .193 : .257)) : Math.ceil(d / .201);
      const run = aged && group(side, 'boards', s * d * .5, 0, 0);
      if (aged) run.userData.siding = true;
      for (let j = 0; j < n; j++) {
        const u = (j + 0.5) / n;
        const tone = 0.92 + 0.2 * Math.sin(j * 17.67 + s);
        if (aged) {
          if (horizontal) courses(K, run, paint, h * u, 0.103, d, h / n + 0.014, tone);
          else uprights(K, run, paint, d * (u - .5), 0.103, d / n, 0.02, h, tone);
          continue;
        }
        box(
          side,
          'oak',
          paint,
          s * d * (horizontal ? 0.5 : u),
          h * (horizontal ? u : 0.5),
          0.103,
          horizontal ? d : d / n - 0.007,
          horizontal ? h / n - 0.005 : h,
          0.042,
          horizontal ? [-0.061, 0, 0] : null,
          tone,
          detail,
        );
      }
    }
    for (let i = 0; i < Math.floor(d / 2.5); i++)
      windowBay(K, side, s * (1.24 + i * 2.52), 1.57, 1.03, 1.12, lit && i === 0, 3);
    for (let z of [0, -d]) box(g, 'oak', timber, half * s, h * 0.5, z, 0.211, h + 0.1, 0.226);
    box(g, 'oak', dark, half * s, h - 0.14, -d * 0.5, 0.22, 0.25, d);
    if (shop)
      for (let j = 0; j < 2; j++) windowBay(K, side, s * (1.7 + j * 2.87), 4.19, 1.1, 1.16, j === 0, 3);
  }
  if (!detail) {
    const back = group(g, sceneLabels["back-eaves"], 0, 0, -d - 0.077, pi);
    windowBay(K, back, stone ? 0.43 : -0.37, h - 1.13, 0.86, 0.91, false, 2);
    if (h > 4.6) {
      for (const s of [-1, 1]) {
        const flank = group(g, sceneLabels["side-wing"], s * half, 0, -d * 0.56, (s * pi) / 2);
        windowBay(K, flank, 0, h - 1.34, 1.14, 1.19, s * streetX > 0, 3, true);
        box(flank, 'oak', dark, 0, 2.56, 0, d * 0.84, 0.155, 0.24);
      }
    }
  }
  const boards = Math.ceil(w / 0.194),
    bw = w / boards;
  for (const front of shell ? [true] : [true, false]) {
    const z = front ? 0 : -d;
    if (shop) {
      const rows = Math.ceil(rise / 0.193);
      if (aged && front) box(g, 'oak', tar, 0, h + rise * .24, z - .06, w * .5, rise * .5, .04, null, .4);
      for (let i = 0; i < rows; i++)
        if (aged && front) clapboards(K, g, paint, h + ((i + 0.5) * rise) / rows, z, w * (1 - (i + 0.25) / rows), rise / rows + 0.02, 1);
        else box(
          g,
          'oak',
          paint,
          0,
          h + ((i + 0.5) * rise) / rows,
          z,
          w * (1 - (i + 0.25) / rows),
          rise / rows - 0.003,
          0.129,
          [-0.082, 0, 0],
          rand(0.87, 1.43),
          true,
        );
    } else
      for (let i = 0; i < boards; i++) {
        const x = (i - (boards - 1) / 2) * bw,
          dh = rise * (1 - Math.abs(x) / half);
        if (aged && front && near) {
          uprights(K, g, timber, x, z + .04, bw, h - .05, h + dh + .05, .8, false);
          box(g, 'oak', tar, x, h + dh * .5 - .05, z - .06, bw, dh + .1, .04, null, .4);
        } else box(
          g,
          'oak',
          shop ? paint : timber,
          x,
          h + dh * 0.5 - 0.05,
          z,
          bw - 0.005,
          dh + 0.13,
          0.142,
          null,
          rand(0.63, 0.97),
          detail,
        );
      }
    box(g, 'oak', dark, 0, h - 0.06, z, w + 0.35, 0.186, 0.25);
  }
  if (detail) {
    if (shop) {
      for (let i = 0; i < Math.ceil(h / 0.193); i++)
        if (aged) clapboards(K, g, paint, 0.097 + i * 0.193, 0.004, w, 0.207, 1);
        else box(
          g,
          'oak',
          paint,
          0,
          0.097 + i * 0.193,
          0,
          w,
          0.19,
          0.096,
          [-0.087, 0, 0],
          rand(0.8, 1.32),
          true,
        );
    } else
      for (let j = 0; j < boards; j++) {
        let x = (j - (boards - 1) / 2) * bw;
        if (Math.abs(x) < openings + 0.05) {
          if (aged) uprights(K, g, paint, x, 0.03, bw, 2.56, h, 1, false);
          continue;
        }
        if (aged) uprights(K, g, paint, x, 0.03, bw, 0.02, h, 1);
        else box(g, 'oak', paint, x, h * 0.5, 0.008, bw - 0.008, h, 0.093, null, rand(0.7, 1.36), true);
      }
  } else {
    if (!stone) {
      const rows = Math.ceil(h/.245);
      for (let i = 0; i < rows; i++) {
        if (aged) courses(K, g, paint, (i+.5)*h/rows, -.032, w, h/rows+.014, 1);
        else box(g, 'oak', paint, 0, (i+.5)*h/rows, -.032, w, h/rows-.006, .087,
          [-.085,0,0], rand(.81,1.13));
      }
      if (h > 4.6) box(g, 'oak', dark, 0, 2.63, .022, w, .167, .157);
    }
    door(K, g, -0.21 * w, 1.06, 2.1);
    if (canopy) {
      const porch = group(g, sceneLabels["porch"], -0.21*w, 0, 0);
      awning(K, porch, 2.79);
      lantern(K, porch, 1.08, 2.02, 1.56, .81, 0);
      cargo(K, porch, -1.17, .09, .62, .08, 'code');
    }
    windowBay(K, g, 0.204 * w, 1.56, 1.18, 1.07, lit, 3, stone);
    if (h > 4.6)
      for (let s of [-1, 1])
        windowBay(K, g, 0.218 * w * s, h - 1.08, 1.07, 1, lit && (s > 0 || Math.abs(streetX) < 6), 3);
    if (rise > 1.59) windowBay(K, g, 0, h + rise * 0.29, 0.72, 0.77, lit, 2);
    if (trim && !stone) {
      const windows = [[0.204 * w, 1.56, 1.18, 1.07]];
      if (h > 4.6) for (const s of [-1, 1]) windows.push([0.218 * w * s, h - 1.08, 1.07, 1]);
      if (rise > 1.59) windows.push([0, h + rise * 0.29, 0.72, 0.77]);
      paintedFront(K, g, { width: w, eaves: h, rise, seed: 77 + Math.round(at[0] * 13 - at[2]), paint: trim, windows, door: [-0.21 * w, 1.06, 2.1], canopy });
    }
    box(g, 'rock', 0x9d998f, 0, 0.039, -d / 2, w + 0.22, 0.23, d + 0.28);
  }
  if (shop) {
    leanTo(K, g, half);
    box(g, 'oak', dark, 0, 3.02, 0.067, w, 0.236, 0.236);
    for (let x of [-half + 0.1, -0.22, half - 0.1])
      box(g, 'oak', timber, x, h / 2, 0.07, 0.157, h, 0.18);
    windowBay(K, g, -1.59, 4.23, 1.32, 1.23, true, 4, true);
    windowBay(K, g, 1.43, 4.23, 1.61, 1.36, true, 5, true);
    if (route === 'kit') {
      for (let x of [-1.27, 1.27]) {
        model(g, 'shopfront_bay_a', x, 0, 0.19, 0.93, pi);
        model(g, 'awning_cloth_a', x, 2.97, 0.26, 1.04, pi, false);
      }
    } else {
      door(K, g, 2.08, 1.3, 2.28);
      windowBay(K, g, -0.734, 1.49, 3.52, 1.31, true, 9);
      // Vary the counter silhouette behind the light.
      for (const [x, r, h] of [
        [-2.09, 0.09, 0.31],
        [-1.79, 0.13, 0.39],
        [-0.75, 0.086, 0.21],
        [0.09, 0.15, 0.37],
        [0.49, 0.074, 0.23],
      ]) {
        K.cyl(g, 'plain', 0x36271f, x, 0.846 + h / 2, 0.196, 0.76 * r, r, h, 8);
        K.cyl(g, 'plain', 0x48342a, x, 0.874 + h, 0.196, 0.49 * r, 0.46 * r, 0.105, 8);
      }
      awning(K, g, w - 0.29);
    }
    box(g, 'oak', dark, half, 3.76, 0.72, 0.092, 0.116, 1.7);
    beam(g, iron, [half, 3.26, 0.12], [half, 3.74, 1.17], 0.044, 0.044, 'iron');
    const sign = group(g, sceneLabels["fish-shop-sign"], half + 0.356, 3.632, 0.864, 0.143);
    box(sign, 'oak', timber, 0, 0, 0, 1.017, 0.482, 0.079);
    for (const s of [-1, 1]) {
      box(sign, 'oak', dark, 0, s * 0.22, 0.049, 1.093, 0.046, 0.038);
      box(sign, 'iron', iron, s * 0.416, 0.284, 0, 0.024, 0.203, 0.029);
    }
    box(g, 'oak', dark, half + 0.31, 3.96, 0.86, 1.24, 0.078, 0.087);
    if (route === 'kit') model(sign, 'sign_trade_fish_a', 0, 0.39, 0.044, 0.949, pi, false);
    else {
      K.orb(sign, 'plain', 0x8a6846, -0.05, 0, 0.06, 0.297, 0.099, 0.031, 10);
      for (const s of [-1, 1])
        K.box(sign, 'plain', 0xad8659, 0.291, s * 0.048, 0.058, 0.18, 0.071, 0.042, [0, 0, s * 0.52]);
      K.cyl(sign, 'iron', iron, -0.234, 0.018, 0.089, 0.021, 0.021, 0.007, 6, [pi / 2, 0, 0]);
    }
    beam(g, iron, [half - 0.21, 2.42, 0.13], [half - 0.21, 2.42, 0.397], 0.031, 0.029, 'iron');
    lantern(K, g, half - 0.21, 2.09, 0.39, 0.88, 2.8);
    fishRack(K, g, -2.36, 0, 1.86);
    K.lightPoints.push({ at: anchor(g, sceneLabels["fish-shop-window"], -0.69, 1.61, 0.39), energy: 8.72 });
  } else if (shed) {
    for (const s of [-1, 1]) {
      windowBay(K, g, 1.78 * s, 1.62, 0.89, 1.04, true, 3);
      box(g, 'oak', dark, s * 1.051, 1.28, 0.034, 0.184, 2.56, 0.23);
      box(g, 'oak', timber, s * (half - 0.261), 1.29, 1.37, 0.152, 2.58, 0.151);
      beam(g, timber, [s * (half - 0.26), 1.77, 1.37], [s * (half - 0.86), 2.48, 1.37], 0.104);
      beam(g, timber, [s * (half - 0.26), 1.89, 1.37], [s * (half - 0.26), 2.82, 0.066], 0.12);
    }
    box(g, 'oak', dark, 0, 2.495, 1.37, w + 0.21, 0.178, 0.166);
    if (aged) {
      const porch = group(g, 'porch-roof', 0, 2.98, 0.03, -pi / 2);
      porch.rotation.order = 'YXZ';
      porch.rotation.z = -.257;
      box(porch, 'oak', tar, .9, -.03, 0, 1.8, .03, w + .4, null, .5);
      porch.userData.siding = true;
      shakes(K, porch, 1, { from: 0, to: 1.79, back: -half - .27, front: half + .27, lift: -.005, course: .27, gone: .02, shade: .8 });
      mossBanks(K, porch, 1, .1, 1.3, -half, half, .03, 6, 512);
    } else for (let j = 0; j < 6; j++)
      for (let i = 0; i < 17; i++)
        box(
          g,
          'oak',
          style,
          ((i - 8) * (w + 0.53)) / 17,
          2.964 - 0.072 * j,
          0.153 + j * 0.274,
          (w + 0.53) / 17 - 0.005,
          0.08,
          0.36,
          [0.19, 0, 0],
          rand(0.66, 1.32),
        );
    K.runoff?.(g, [-half-.265,2.53,1.7], [half+.265,2.53,1.7]);
    box(g, 'oak', tar, 0, h + 0.62, 0.058, 1.13, 1.016, 0.12);
    for (let i = 0; i < 9; i++)
      box(g, 'oak', dark, 0, h + 0.17 + i * 0.107, 0.154, 0.943, 0.085, 0.109, [-0.34, 0, 0]);
    for (let s of [-1, 1]) box(g, 'oak', timber, s * 0.537, h + 0.61, 0.14, 0.081, 1.09, 0.14);
    beam(g, iron, [-1.21, 2.31, 0.061], [-1.21, 2.31, 0.44], 0.031, 0.031, 'iron');
    lantern(K, g, -1.21, 1.982, 0.439, 0.81, 4.57);
    box(g, 'iron', iron, -half + 0.31, 2.085, 1.449, 0.028, 0.042, 0.326);
    for (let j = 0; j < 4; j++)
      K.hoop(
        g,
        'plain',
        hemp,
        -half + 0.31,
        1.73,
        1.48 + j * 0.039,
        0.318 + j * 0.01,
        0.022,
        [0, 0, 0],
      );
    markerFloats(K, g, half - 0.79, 2.41, 1.488);
    cargo(K, g, -1.577, 0.01, 1.77, 0.29, route);
  }
  if (detail) repairs(K, g, half, shop);
  if (aged && close && !detail) {
    const top = h > 4.6 ? 3.1 : h - .5;
    if (!stone) {
      patch(K, g, -.02 * w, top, .05, .92, .19, .06);
      patch(K, g, .41 * w, .74, .05, .58, .24, -.09);
    }
    patch(K, g, -.4 * w, h + .3, .1, .66, .17, .1, true);
  }
  if (aged && shell) {
    // The hall's own stone wall crosses the chandler's doorway. Show a lit shop there instead.
    if (shed) K.mesh(g, pane(1.96, 2.5, 1, 0, 1, true, 2.5), 'pane', 0xffc386, 0, 1.3, -0.015);
    hallShakes(K, g, { width: w, depth: d, eaves: h }, rise, shop ? 301 : 604);
    shopWall(K, g, half, shop);
    if (shop) {
      patch(K, g, -2.93, 5.14, .07, .74, .17, .07);
      patch(K, g, 2.86, 3.66, .07, .52, .33, -.05, true);
      patch(K, g, -.32, 6.42, .07, .9, .15, -.12);
      patch(K, g, 3.12, .52, .07, .68, .2, .09);
    } else {
      patch(K, g, -2.93, 3.42, .075, 1.12, .16, .08);
      patch(K, g, 2.62, 4.46, .09, .86, .19, -.11);
      patch(K, g, 2.94, .5, .075, .7, .19, .05);
      patch(K, g, 1.3, 3.16, .075, .41, .3, -.04, true);
    }
  }
  if (shell) return g;
  roof(K, g, w, d, h, rise, detail, style, close);
  chimney(K, g, w * (shop ? -0.24 : shed ? 0.237 : -0.19), h + rise, -d * (shop ? 0.32 : 0.58));
  return g;
}
