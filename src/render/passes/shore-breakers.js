import { TAU, inView, smooth } from '../../core/math.js';
import { State, draw, makeMesh, setU } from '../gpu.js';
import { PARTED, SECTION, ShoreBreakers } from '../../world/shore-breakers.js';
import { StormBreakers } from '../../world/storm-breakers.js';
import { Boat } from '../../vessels/boat-state.js';
import { Waves } from '../../world/waves.js';
import { PR } from '../programs.js';
import { lightSea } from '../sea-light.js';
import { RT } from '../targets.js';
import { Cam } from '../../voyage/camera.js';
import { S } from '../../voyage/state.js';

// Points over the outline of a wave (outline() in shore-breaker.vert.wgsl): the back, the lip's top and underside, the face
// and the water ahead.
const OUTLINE = [9, 14, 10, 18, 8], RIBS = 6;
const REACH = 520, MOST = 700;

export const breakerStrip = [[{loc:0, size:2}], Array.from({length:8}, (_, i) => ({loc:i + 1, size:4}))];
// The strip at four sizes, [ribs, points] left out between two that stay: the water is dear to light and a triangle under a
// few pixels lights the pixels round it as well, so a wave far off is made of fewer.
const DETAIL = [[1, 1], [2, 2], [3, 4], [6, 8]];
// Points stand about this many metres apart over the outline, and are to be this many pixels apart on the screen.
const SPACING = .14, PIXELS = 8;
// The parts in the order that puts what lies behind first: half-covered edges are laid over the water already drawn and
// still leave their depth for what comes after. Looking out from the shore every back is drawn before any front, looking in
// from the sea the other way round, since a line of sight along a crest leaves by another strip than it came in.
const FROM_SHORE = [[0], [3, 2, 1, 4]], FROM_SEA = [[4, 3, 2, 1], [0]];

function stripMesh() {
  const rows = OUTLINE.flatMap((n, part) => Array.from({length:n}, (_, i) => part + i / n)).concat(5);
  const vertices = [], indices = [], stride = rows.length, spans = [];
  for (let i = 0; i <= RIBS; i++) for (const v of rows) vertices.push(i / RIBS, v);
  const kept = skip => rows.map((v, j) => j).filter(j => j % skip === 0 || Number.isInteger(rows[j]));
  DETAIL.forEach(([step, skip], detail) => {
    const points = kept(skip), finer = kept(DETAIL[Math.max(0, detail - 1)][1]);
    // Beside a strip of the next finer size this one takes that one's points along the ray they share, or a gap opens
    // between them: 1 at its first ray, 2 at its last.
    for (const beside of [0, 1, 2, 3]) for (const order of [FROM_SHORE, FROM_SEA]) spans.push(order.map(parts => {
      const first = indices.length;
      for (const part of parts) {
        const pairs = points.slice(0, -1).map((j, k) => [j, points[k + 1]]).filter(([j]) => Math.floor(rows[j]) === part);
        for (const [j, next] of order === FROM_SEA ? pairs.reverse() : pairs) for (let i = 0; i < RIBS; i += step) {
          const near = i * stride, far = (i + step) * stride, between = finer.filter(k => k >= j && k <= next);
          const here = i === 0 && beside & 1 ? between : [j, next], there = i + step === RIBS && beside & 2 ? between : [j, next];
          for (let k = 1; k < here.length; k++) indices.push(near + here[k - 1], far + j, near + here[k]);
          for (let k = 1; k < there.length; k++) indices.push(near + next, far + there[k - 1], far + there[k]);
        }
      }
      return [first, indices.length - first];
    }));
  });
  const [attributes, stream] = breakerStrip;
  return Object.assign(makeMesh([{...attributes[0], data:new Float32Array(vertices)}], new Uint16Array(indices), stream), {spans});
}
const mesh = stripMesh();
// The strips by size, by the finer neighbours they have, and seen from the shore or from the sea.
const lists = mesh.spans.map(() => ({data:new Float32Array(MOST * 2 * SECTION), length:0})), strips = [];

// The sea opens round the hull: a crest runs down into a plain swell before it meets the shell, too low to go over, and
// stands up again behind it. It does so at one slope, a high one over some tens of metres.
function clearOfHull(x, z, height) {
  const ship = Boat.ship, along = Boat.fwd(), dx = x - Boat.x, dz = z - Boat.z;
  const ahead = Math.max(0, Math.abs(dx * along[0] + dz * along[1]) - .5 * ship.length), abeam = Math.max(0, Math.abs(dx * along[1] - dz * along[0]) - .5 * ship.beam - (ship.hullOffset || 0));
  return smooth(4, 6 + 15 * height, Math.hypot(ahead, abeam));
}

// Nor does a lip come down on the eye: where a crest overtops it, it passes as a plain swell for the last few metres.
function clearOfEye(range, height) {
  return Math.max(smooth(1, 4, range), smooth(.4, -.2, height - eyeAbove));
}
let eyeAbove = 0;

const shoreBreakers = {
  count:0,
  gather() {
    ShoreBreakers.update(Cam.pos[0], Cam.pos[2], REACH, S.simT);
    StormBreakers.update(Boat.x, Boat.z, S.simT);
    strips.length = this.count = 0;
    for (const list of lists) list.length = 0;
    const [ex, ey, ez] = Cam.pos;
    // The range at which the finest strip has its points as far apart as they need to be; the lower tiers take the next size.
    const near = SPACING * RT.h * .5 * Cam.proj[5] / PIXELS * (RT.profile.sectors >= 192 ? 1 : .5);
    const detailAt = (at, o) => Math.min(DETAIL.length - 1, Math.max(0, Math.ceil(Math.log2(Math.hypot(at[o] - ex, at[o + 1] - ez) / near))));
    eyeAbove = ey - Waves.height(ex, ez);
    for (const {at, size} of [...ShoreBreakers.crests.slice(0, ShoreBreakers.count), ...StormBreakers.crests]) {
      for (let ray = 0; ray < size; ray++) {
        const o = ray * SECTION, range = Math.hypot(at[o] - ex, at[o + 1] - ez);
        const clear = clearOfHull(at[o], at[o + 1], at[o + 4]), eye = clearOfEye(range, at[o + 4]);
        at[o + 5] *= clear * (.4 + .6 * eye); at[o + 6] *= smooth(.3, .8, clear) * eye;
        at[o + 13] *= clear * (1 - smooth(.8 * REACH, REACH, range)) * smooth(.12, .4, at[o + 15]);
      }
      for (let ray = 0; ray + 1 < size; ray++) {
        const o = ray * SECTION, next = o + SECTION;
        if (at[o + 4] * at[o + 13] < .04 && at[next + 4] * at[next + 13] < .04) continue;
        if (Math.hypot(at[o] - at[next], at[o + 1] - at[next + 1]) > PARTED || !inView(Cam.vp, at[o], at[o + 1], 16, 8)) continue;
        const x = ex - at[o], z = ez - at[o + 1], range = Math.hypot(x, z), detail = detailAt(at, o);
        const beside = (ray > 0 && detailAt(at, o - SECTION) < detail ? 1 : 0) + (ray + 2 < size && detailAt(at, next) < detail ? 2 : 0);
        strips.push({at, o, range, list:lists[8 * detail + 2 * beside + (x * at[o + 2] + z * at[o + 3] < 0 ? 1 : 0)]});
      }
    }
    // The nearest strips count when there are too many, and the farthest are drawn first.
    strips.sort((a, b) => b.range - a.range);
    for (const {at, o, list} of strips.slice(-MOST)) {
      list.data.set(at.subarray(o, o + 2 * SECTION), list.length);
      list.length += 2 * SECTION; this.count++;
    }
  },
  draw(w, mirrorVP, oceanCenter, timer) {
    this.gather();
    if (!this.count) return;
    const P = PR.shoreBreaker;
    timer?.begin('shoreBreakers');
    Waves.bind(P);
    lightSea(P, w, mirrorVP);
    setU(P, 'uVP', Cam.vp);
    setU(P, 'uOceanCenter', [oceanCenter[0], oceanCenter[1], Math.max(.034, TAU / RT.profile.sectors)]);
    const drawAll = (program, state) => {
      for (const turn of [0, 1]) for (let detail = DETAIL.length - 1; detail >= 0; detail--) for (let kind = 8 * detail; kind < 8 * detail + 8; kind++) {
        const list = lists[kind];
        if (list.length) draw(program, mesh, state, ...mesh.spans[kind][turn], list.length / (2 * SECTION), list);
      }
    };
    // After the depth pass a half-covered edge leaves no depth of its own, or it would shut out the solid water behind it.
    if (PR.shoreBreakerDepth) drawAll(PR.shoreBreakerDepth, State.depthOnly);
    drawAll(P, PR.shoreBreakerDepth ? State.blended : State.blendedWritten);
    timer?.end();
  }
};

export { shoreBreakers };
