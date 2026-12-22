// The seas that go over in open water. A crest breaks where the water at its top all but keeps up with the crest itself:
// both speeds follow from the drawn waves, so it is the highest and steepest crests that go, wherever they stand, and none
// of it is random or looks at the camera. Most of them spill; a crest that is still gathering fast as it goes throws a
// short lip. Each is kept as sections side by side along its ridge, in the form of shore-breakers.js.
import { clamp, mulberry32, smooth } from '../core/math.js';
import { STORM_WAVE_SPACING, STORM_WAVE_SPEED, STORM_WAVE_TRAINS, STORM_WAVE_WIDTH } from '../shaders/ocean.js';
import { Spray } from '../vessels/sailing.js';
import { Globe } from './geography.js';
import { Islands } from './coastlines.js';
import { shoreDrops } from './rock-surf.js';
import { Waves } from './waves.js';
import { SECTION, ShoreBreakers } from './shore-breakers.js';

const G = 9.81;
// Shorter waves ride on a crest without making it break.
const SHORTEST = 17;
// The speed of the water over that of the crest where a crest goes over, and where it has settled again. The sum of the
// waves leaves out what steepens a real crest at the last, so it goes over short of 1.
const OVER = .54, SETTLED = .41;
const REACH = 260, MOST = 40;
// Metres between the sections, how many there are to each side of the first, and seconds the break takes from one to the next.
const GAP = 2, WING = 15, SECTIONS = 2 * WING + 1, SPREAD = .13;
// The water is searched for new breakers on a grid of this many metres, all of it once in so many seconds.
const GRID = 9, SEARCH = .5, SLICES = 10;
// Seconds the foam lies where a crest has settled.
const LEFT = 5;
const SPRAY_REACH = 110, random = mulberry32(0x7c41);

// The sea at a place, so many seconds from now: its height, the slope of it, how that bends and how it changes, and the
// speed of the water.
const sea = {};
function seaAt(x, z, ahead) {
  let y = 0, gx = 0, gz = 0, xx = 0, xz = 0, zz = 0, tx = 0, tz = 0, ux = 0, uz = 0;
  const add = (dx, dz, k, speed, height, slope, bend, flow) => {
    const s = k * slope, b = k * k * bend;
    y += height; gx += dx * s; gz += dz * s; xx += dx * dx * b; xz += dx * dz * b; zz += dz * dz * b;
    tx -= dx * speed * b; tz -= dz * speed * b; ux += dx * flow; uz += dz * flow;
  };
  for (let i = 0; Waves.L[i] > SHORTEST; i++) {
    const a = Waves.A[i];
    if (!a) continue;
    const [dx, dz] = Waves.dir[i], k = Waves.k[i], om = Waves.om[i], lean = a * Waves.shape[i];
    const phase = k * (dx * x + dz * z) + Waves.ph[i] - om * ahead, s = Math.sin(phase), c = Math.cos(phase);
    const even = c * c - s * s, odd = 2 * s * c;
    add(dx, dz, k, om / k, a * s - lean * (.82 * even + .68 * odd), a * c + lean * (1.64 * odd - 1.36 * even),
      -a * s + lean * (3.28 * even + 2.72 * odd), a * om * s);
  }
  for (let i = 0; i < 4 * STORM_WAVE_TRAINS; i += 4) {
    const [dx, dz, , a] = Waves.stormSwell.subarray(i, i + 4);
    if (!a) continue;
    const phase = Waves.stormPhase(i, x, z) - STORM_WAVE_SPEED * ahead;
    const at = (phase - STORM_WAVE_SPACING * Math.floor(phase / STORM_WAVE_SPACING + .5)) / STORM_WAVE_WIDTH;
    if (at > 1 || at < -3) continue;
    // Waves.passageProfile and how it changes; its crest is as round as that of a wave of 2.45 to its width.
    const b = (at + 1.35) * .64, lip = Math.max(0, 1 - at * at), lee = Math.max(0, 1 - b * b), height = a * Waves.passageProfile(at);
    add(dx, dz, 1 / STORM_WAVE_WIDTH, STORM_WAVE_SPEED, height, a * (2.2656 * b * lee * lee - 6 * at * lip * lip),
      a * (1.45 * lee * (lee - 4 * b * b) - 6 * lip * (lip - 4 * at * at)), 2.45 / STORM_WAVE_WIDTH * STORM_WAVE_SPEED * height);
  }
  return Object.assign(sea, {y, gx, gz, xx, xz, zz, tx, tz, ux, uz});
}
// Along a heading: metres to the crest, the crest's speed, and that of its water as a share of it. Null where no crest is near.
function crestAt(x, z, hx, hz, ahead = 0) {
  const s = seaAt(x, z, ahead), bend = s.xx * hx * hx + 2 * s.xz * hx * hz + s.zz * hz * hz;
  if (bend > -1e-4) return null;
  const speed = -(s.tx * hx + s.tz * hz) / bend;
  return {off: -(s.gx * hx + s.gz * hz) / bend, y: s.y, speed, gain: speed > 1 ? (s.ux * hx + s.uz * hz) / speed : 0};
}

const StormBreakers = {
  crests: [], slice: 0, last: NaN,
  clear() { this.crests.length = 0; },
  // Local coordinates of the ship, round which the crests are kept whichever way the camera looks, and the time of the sea.
  update(cx, cz, t) {
    const dt = t - this.last;
    this.last = t;
    if (!(dt >= 0 && dt < 1)) this.clear();
    if (dt > 0) for (const crest of this.crests) this.follow(crest, t, dt);
    this.crests = this.crests.filter(crest => crest.sections.some(Boolean) && Math.hypot(this.localX(crest.x) - cx, crest.z - Waves.originZ - cz) < REACH + 60);
    if (Waves.Hs > 1.5 && dt > 0) {
      // Each part of the grid comes up once a search, at the same moments whatever the frame rate.
      const now = Math.floor(t / SEARCH * SLICES), due = Number.isFinite(dt) ? Math.min(SLICES, now - this.slice) : SLICES;
      for (let i = 0; i < due; i++) this.search((now - i) % SLICES, cx, cz, t);
      this.slice = now;
    }
    for (const crest of this.crests) {
      this.shape(crest, cx, cz, t);
      ShoreBreakers.land(crest, crest, cx, cz, t);
      this.blow(crest, cx, cz, t);
    }
  },
  localX(x) { return Globe.dx(x - Waves.originX); },
  search(slice, cx, cz, t) {
    const first = Math.ceil((cz + Waves.originZ - REACH) / GRID), last = Math.floor((cz + Waves.originZ + REACH) / GRID);
    for (let row = first + ((slice - first) % SLICES + SLICES) % SLICES; row <= last; row += SLICES) {
      const z = row * GRID - Waves.originZ, wide = Math.sqrt(Math.max(0, REACH * REACH - (z - cz) ** 2));
      for (let col = Math.ceil((cx + Waves.originX - wide) / GRID); col * GRID - Waves.originX <= cx + wide; col++) {
        if (this.crests.filter(crest => crest.live).length >= MOST) return;
        this.look(col * GRID - Waves.originX, z, t);
      }
    }
  },
  look(x, z, t) {
    const s = seaAt(x, z, 0);
    if (s.y < 0) return;
    // Across the ridge the surface bends the most.
    const turn = .5 * Math.atan2(2 * s.xz, s.xx - s.zz) + Math.PI / 2;
    let hx = Math.cos(turn), hz = Math.sin(turn);
    if (hx * s.ux + hz * s.uz < 0) { hx = -hx; hz = -hz; }
    let crest = crestAt(x, z, hx, hz);
    if (!crest || Math.abs(crest.off) > .7 * GRID) return;
    x += hx * crest.off; z += hz * crest.off;
    crest = crestAt(x, z, hx, hz);
    if (!crest || crest.gain < OVER || Math.abs(crest.off) > 3) return;
    if (this.taken(x, z)) return;
    if (Islands.nearestShore(x, z).d < 60) return;
    const made = {x: x + Waves.originX, z: z + Waves.originZ, hx, hz, sections: Array(SECTIONS).fill(null), at: new Float32Array(SECTIONS * SECTION), size: SECTIONS, live: true};
    made.sections[WING] = this.start(made, WING, crest.off, crest, t);
    this.crests.push(made);
  },
  // Whether a crest is going over here already.
  taken(x, z, but) {
    return this.crests.some(crest => {
      if (crest === but) return false;
      const dx = x - this.localX(crest.x), dz = z + Waves.originZ - crest.z, ahead = dx * crest.hx + dz * crest.hz;
      const lane = Math.round((dx * crest.hz - dz * crest.hx) / GAP) + WING;
      return crest.sections.slice(Math.max(0, lane - 2), Math.max(0, lane + 3)).some(s => s && Math.abs(ahead - s.at) < (s.spent ? 5 : 12));
    });
  },
  // A section goes over: how fast the crest there is still gathering settles whether it throws a lip.
  start(crest, lane, at, now, t) {
    const [x, z] = this.place(crest, lane, at + .6 * now.speed), later = crestAt(x, z, crest.hx, crest.hz, .6);
    return {at, born: t, speed: now.speed, y: now.y, peak: now.gain, plunge: later ? smooth(.68, .74, later.gain) : 0, spent: 0, blown: 0};
  },
  place(crest, lane, at) {
    const side = (lane - WING) * GAP;
    return [this.localX(crest.x) + crest.hx * at + crest.hz * side, crest.z - Waves.originZ + crest.hz * at - crest.hx * side];
  },
  follow(crest, t, dt) {
    const {sections} = crest;
    crest.live = false;
    for (let lane = 0; lane < SECTIONS; lane++) {
      const s = sections[lane];
      if (!s) continue;
      if (!s.spent) {
        s.at += s.speed * dt;
        const [x, z] = this.place(crest, lane, s.at), now = crestAt(x, z, crest.hx, crest.hz);
        if (!now || now.gain < SETTLED || Math.abs(now.off) > 4) s.spent = t;
        else { crest.live = true; s.at += clamp(now.off, -6 * dt, 6 * dt); s.speed = now.speed; s.y = now.y; s.peak = Math.max(s.peak, now.gain); }
      }
      // What has settled falls behind the crest.
      if (s.spent) { s.at += s.speed * Math.exp(-(t - s.spent)) * dt; if (t - s.spent > LEFT) sections[lane] = null; }
      if (!s.spent && t - s.born > SPREAD) for (const next of [lane - 1, lane + 1]) {
        if (next < 0 || next >= SECTIONS || sections[next]) continue;
        const [x, z] = this.place(crest, next, s.at), now = crestAt(x, z, crest.hx, crest.hz);
        if (now && now.gain > OVER && Math.abs(now.off) < 4 && !this.taken(x, z, crest)) sections[next] = this.start(crest, next, s.at + now.off, now, t);
      }
    }
  },
  shape(crest, cx, cz, t) {
    const {at, sections} = crest;
    let near = null;
    for (let lane = 0; lane < SECTIONS; lane++) {
      const o = lane * SECTION, s = sections[lane], held = s || near;
      if (s) near = s;
      const [x, z] = this.place(crest, lane, held ? held.at : 0);
      at.fill(0, o, o + SECTION);
      at[o] = x; at[o + 1] = z; at[o + 12] = lane * GAP;
      if (!s) continue;
      const height = s.y * (.12 + .06 * s.plunge) * (.6 + .4 * smooth(OVER, OVER + .15, s.peak)), age = s.spent ? s.spent - s.born + 1 - Math.exp(s.spent - t) : t - s.born;
      const range = Math.hypot(x - cx, z - cz);
      at[o + 4] = height * smooth(0, 1.2, age); at[o + 5] = .7 + .25 * s.plunge; at[o + 6] = s.plunge; at[o + 7] = 6 - 2.5 * s.plunge;
      at[o + 8] = age - .5; at[o + 9] = Math.sqrt(2 * height / G); at[o + 10] = .5 * Math.sqrt(G * 2.5 * height); at[o + 11] = s.speed;
      at[o + 13] = (1 - smooth(.8 * REACH, REACH, range)) * (s.spent ? 1 - smooth(0, LEFT, t - s.spent) : 1); at[o + 15] = Math.max(height, .4);
    }
    // The ridge bends: every section faces across it. It runs down to the sea at both ends.
    for (let lane = 0; lane < SECTIONS; lane++) {
      const a = Math.max(0, lane - 1) * SECTION, b = Math.min(SECTIONS - 1, lane + 1) * SECTION, o = lane * SECTION;
      const dx = at[b] - at[a], dz = at[b + 1] - at[a + 1], l = Math.hypot(dx, dz) || 1;
      at[o + 2] = -dz / l; at[o + 3] = dx / l;
    }
    at[4] = at[(SECTIONS - 1) * SECTION + 4] = 0;
    for (const way of [1, -1]) for (let i = 1, lane = way > 0 ? 1 : SECTIONS - 2; i < SECTIONS; i++, lane += way) {
      const o = lane * SECTION, last = o - way * SECTION;
      // Sections that have run apart no longer hang together.
      const held = 1 - smooth(3, 6, Math.hypot(at[o] - at[last], at[o + 1] - at[last + 1]));
      at[o + 4] = Math.min(at[o + 4], at[last + 4] + .16 * GAP);
      at[o + 13] = Math.min(at[o + 13], held * at[last + 13] + .12 * GAP);
    }
    ShoreBreakers.even(crest);
  },
  // The wind takes the top off a crest as it breaks: a little fine water and mist, which it carries on ahead of the wave.
  blow({at, sections}, cx, cz, t) {
    for (let lane = 0; lane < SECTIONS; lane++) {
      const s = sections[lane], o = lane * SECTION;
      if (!s || s.spent || t - s.born < .4 || t < s.blown || at[o + 4] < .2 || Math.hypot(at[o] - cx, at[o + 1] - cz) > SPRAY_REACH) continue;
      s.blown = t + .25 + .5 * random();
      const count = shoreDrops(3, 1.6, t), y = Waves.height(at[o], at[o + 1]) + .6 * at[o + 4];
      for (let i = 0; i < count; i++) {
        const mist = i === 0, along = (random() - .5) * GAP, on = s.speed * (1 + .4 * random());
        Spray.emit([at[o] + at[o + 3] * along, y, at[o + 1] - at[o + 2] * along], [at[o + 2] * on, .8 + 1.8 * random(), at[o + 3] * on], .8,
          mist ? 1.6 : 1.1, mist ? .3 : 1, mist ? .5 + .6 * random() : .02 + .03 * random(), random);
      }
    }
  }
};

export { StormBreakers };
