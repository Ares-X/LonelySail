import { TAU, inView, smooth } from '../../core/math.js';
import { State, bindTexture, draw, makeMesh, setU } from '../gpu.js';
import { PARTED, SECTION, ShoreBreakers } from '../../world/shore-breakers.js';
import { Boat } from '../../vessels/boat-state.js';
import { Waves } from '../../world/waves.js';
import { Sky } from '../../world/sky.js';
import { PR } from '../programs.js';
import { bubbleRaft, reflectionTex, seaFilm, waveDetail } from '../static-targets.js';
import { RT } from '../targets.js';
import { Cam } from '../../voyage/camera.js';
import { S } from '../../voyage/state.js';

// Points over the outline of a wave (outline() in shore-breaker.vert.wgsl): the back, the lip's top and underside, the face
// and the water ahead.
const OUTLINE = [9, 14, 10, 18, 8], RIBS = 6;
const REACH = 520, MOST = 700;

export const breakerStrip = [[{loc:0, size:2}], Array.from({length:8}, (_, i) => ({loc:i + 1, size:4}))];
// Every rib and point, and after them the same strip from every other one for waves far off and for the lower tiers.
// The parts in the order that puts what lies behind first: half-covered edges are laid over the water already drawn and
// still leave their depth for what comes after. Looking out from the shore every back is drawn before any front, looking in
// from the sea the other way round, since a line of sight along a crest leaves by another strip than it came in.
const FROM_SHORE = [[0], [3, 2, 1, 4]], FROM_SEA = [[4, 3, 2, 1], [0]];

function stripMesh() {
  const rows = OUTLINE.flatMap((n, part) => Array.from({length:n}, (_, i) => part + i / n)).concat(5);
  const vertices = [], indices = [], stride = rows.length, spans = [];
  for (let i = 0; i <= RIBS; i++) for (const v of rows) vertices.push(i / RIBS, v);
  const all = rows.map((v, j) => j), half = all.filter(j => j % 2 === 0 || Number.isInteger(rows[j]));
  for (const [step, points] of [[2, half], [1, all]]) for (const order of [FROM_SHORE, FROM_SEA]) {
    spans.push(order.map(parts => {
      const first = indices.length, c = step * stride;
      for (const part of parts) {
        const pairs = points.slice(0, -1).map((j, k) => [j, points[k + 1]]).filter(([j]) => Math.floor(rows[j]) === part);
        for (const [j, next] of order === FROM_SEA ? pairs.reverse() : pairs) for (let i = 0; i < RIBS; i += step) {
          const a = i * stride + j, b = i * stride + next;
          indices.push(a, a + c, b, b, a + c, b + c);
        }
      }
      return [first, indices.length - first];
    }));
  }
  const [attributes, stream] = breakerStrip;
  return Object.assign(makeMesh([{...attributes[0], data:new Float32Array(vertices)}], new Uint16Array(indices), stream), {spans});
}
const mesh = stripMesh();
// The strips drawn with half the rows, seen from the shore and from the sea, then those with all of them.
const lists = mesh.spans.map(() => ({data:new Float32Array(MOST * 2 * SECTION), length:0})), strips = [];

// The sea opens round the hull: a crest runs down before it meets the shell and stands up again behind it.
function clearOfHull(x, z) {
  const ship = Boat.ship, along = Boat.fwd(), dx = x - Boat.x, dz = z - Boat.z;
  const ahead = Math.max(0, Math.abs(dx * along[0] + dz * along[1]) - .5 * ship.length), abeam = Math.max(0, Math.abs(dx * along[1] - dz * along[0]) - .5 * ship.beam - (ship.hullOffset || 0));
  return smooth(1.5, 16, Math.hypot(ahead, abeam));
}

const shoreBreakers = {
  count:0,
  gather() {
    ShoreBreakers.update(Cam.pos[0], Cam.pos[2], REACH, S.simT);
    strips.length = this.count = 0;
    for (const list of lists) list.length = 0;
    const [ex, , ez] = Cam.pos, fine = RT.profile.sectors >= 192;
    for (let n = 0; n < ShoreBreakers.count; n++) {
      const {at, size} = ShoreBreakers.crests[n];
      for (let ray = 0; ray < size; ray++) {
        const o = ray * SECTION, range = Math.hypot(at[o] - ex, at[o + 1] - ez);
        at[o + 13] *= clearOfHull(at[o], at[o + 1]) * (1 - smooth(.8 * REACH, REACH, range)) * smooth(.12, .4, at[o + 15]);
      }
      for (let ray = 0; ray + 1 < size; ray++) {
        const o = ray * SECTION, next = o + SECTION;
        if (at[o + 4] * at[o + 13] < .04 && at[next + 4] * at[next + 13] < .04) continue;
        if (Math.hypot(at[o] - at[next], at[o + 1] - at[next + 1]) > PARTED || !inView(Cam.vp, at[o], at[o + 1], 16, 8)) continue;
        const x = ex - at[o], z = ez - at[o + 1], range = Math.hypot(x, z);
        strips.push({at, o, range, list:lists[(fine && range < 170 ? 2 : 0) + (x * at[o + 2] + z * at[o + 3] < 0 ? 1 : 0)]});
      }
    }
    // The nearest strips count when there are too many, and the farthest are drawn first.
    strips.sort((a, b) => b.range - a.range);
    for (const {at, o, list} of strips.slice(-MOST)) {
      list.data.set(at.subarray(o, o + 2 * SECTION), list.length);
      list.length += 2 * SECTION; this.count++;
    }
  },
  draw(w, oceanCenter, timer) {
    this.gather();
    if (!this.count) return;
    const P = PR.shoreBreaker;
    timer?.begin('shoreBreakers');
    Waves.bind(P);
    setU(P, 'uVP', Cam.vp); setU(P, 'uCamPos', Cam.pos);
    setU(P, 'uOceanCenter', [oceanCenter[0], oceanCenter[1], Math.max(.034, TAU / RT.profile.sectors)]);
    setU(P, 'uSunDir', Sky.sunDir); setU(P, 'uSunCol', Sky.sunCol); setU(P, 'uMoonDir', Sky.moonDir); setU(P, 'uMoonCol', Sky.moonCol);
    setU(P, 'uAmbTop', Sky.ambTop); setU(P, 'uHorizon', Sky.hor); setU(P, 'uZenith', Sky.zen); setU(P, 'uFogCol', Sky.fogCol);
    setU(P, 'uFogDen', w.fog); setU(P, 'uNight', Sky.night); setU(P, 'uWaterCol', w.water); setU(P, 'uSSSCol', w.sss);
    bindTexture(P, 'uSeaFilm', seaFilm); bindTexture(P, 'uBubbleRaft', bubbleRaft); bindTexture(P, 'uWaveDetail', waveDetail); bindTexture(P, 'uSkyReflection', reflectionTex);
    for (const turn of [0, 1]) for (const pair of [0, 2]) for (const side of [0, 1]) {
      const list = lists[pair + side];
      if (list.length) draw(P, mesh, State.blendedWritten, ...mesh.spans[pair + side][turn], list.length / (2 * SECTION), list);
    }
    timer?.end();
  }
};

export { shoreBreakers };
