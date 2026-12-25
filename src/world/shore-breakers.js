// The seas that go over on a surveyed shore. Every ray of the survey (shore-rays.js) carries each crest in at the time the
// drawn swell reaches it; how high the crest stands there, where it goes over and whether it throws a lip follow from the
// height of the sea, the depth along the ray and the slope of the bed. None of that is random or depends on the
// camera, so a wave that is out of view goes on where it was. The pass (render/passes/shore-breakers.js) gives them shape.
import { TAU, clamp, lerp, mulberry32, smooth } from '../core/math.js';
import { Spray } from '../vessels/sailing.js';
import { shoreDrops } from './rock-surf.js';
import { RAY_GAP, RAY_STEP } from './shore-rays.js';
import { ShorePropagation } from './shore-propagation.js';
import { Waves } from './waves.js';
import { Tide } from './tide.js';

const G = 9.81;
// Floats a section, as Section in shore-breaker.vert.wgsl: place and heading, form, time and motion, place along the crest.
const SECTION = 16;
// A crest goes over where it stands this share of the depth.
const BREAKING = .78;
// Rays that have run apart this far no longer share a crest.
const PARTED = 9;
// The shorter waves that still lift or lower a crest as it goes over.
const OFFSHORE_LENGTH = 9;
const SPRAY_REACH = 90;
const random = mulberry32(0x5b3a);
// The lip comes down in lobes some metres wide, one after another within this many seconds.
const LOBES = .45;
const lobe = ray => {
  const at = ray / 2.2, i = Math.floor(at), f = smooth(0, 1, at - i), hash = n => { const h = Math.sin(n * 127.1 + 11.7) * 43758.5453; return h - Math.floor(h); };
  return lerp(hash(i), hash(i + 1), f);
};

// Height of the breaking sea for its offshore height and period (Komar and Gaughan).
function breakerHeight(height, period) {
  return .39 * G ** .2 * (period * height * height) ** .4;
}

const ShoreBreakers = {
  crests: [], count: 0,
  // One entry a crest on its way in: its sections in the order of the rays.
  crest(index, rays) {
    const crest = this.crests[index] ??= {at:new Float32Array(0), over:new Float32Array(0), size:0};
    if (crest.at.length < rays * SECTION) { crest.at = new Float32Array(rays * SECTION); crest.over = new Float32Array(rays); }
    crest.size = rays;
    return crest;
  },
  // Local coordinates of the camera, how far from it a shore is still looked after, and the time of the sea.
  update(cx, cz, reach, t) {
    this.count = 0;
    ShorePropagation.locate();
    const period = TAU / Waves.om[0], [dx, dz] = Waves.dir[0];
    for (const site of ShorePropagation.sites) {
      if (!site?.ready || Math.hypot(site.localX - cx, site.localZ - cz) > reach + .5 * site.span) continue;
      // The crest stands a quarter turn into its phase. Which steps of the rays it has reached, one turn apart:
      const rays = site.rays, centre = Waves.k[0] * (dx * site.localX + dz * site.localZ) + Waves.ph[0];
      const phase = (.25 * TAU - centre - rays.first) / TAU;
      for (let n = Math.ceil(-phase); ; n++) {
        const step = (phase + n) * TAU / rays.turn;
        if (step >= rays.used) break;
        const crest = this.crest(this.count++, rays.count);
        this.sections(site, step, period, crest);
        this.land(site, crest, cx, cz, t);
      }
    }
  },
  // The offshore height of the sea that meets this crest on this ray: the longer waves that ride with it raise it or take
  // from it, so along one crest it stands higher here and lower there.
  offshoreHeight(x, z, age) {
    let rise = 0;
    for (let i = 1; Waves.L[i] > OFFSHORE_LENGTH; i++) {
      const [dx, dz] = Waves.dir[i];
      rise += Waves.A[i] * Math.sin(Waves.k[i] * (dx * x + dz * z) + Waves.ph[i] + Waves.om[i] * age);
    }
    return clamp(.8 * Waves.Hs + rise, .45 * Waves.Hs, 1.3 * Waves.Hs);
  },
  sections(site, step, period, crest) {
    const {count, steps, points} = site.rays, [dx, dz] = Waves.dir[0], {at, over} = crest;
    const span = 4 * steps;
    // Where each ray's crest goes over, in steps; the bed's grid is evened out along the crest.
    for (let ray = 0; ray < count; ray++) {
      const p = ray * span, x = site.localX + dx * points[p] + dz * points[p + 1], z = site.localZ + dz * points[p] - dx * points[p + 1];
      const height = breakerHeight(this.offshoreHeight(x, z, step * RAY_STEP), period);
      at[ray * SECTION + 4] = height;
      let j = 0, before = 0;
      for (; j < steps - 1; j++) {
        const depth = points[p + 4 * j + 2] + Tide.level, ratio = depth > 0 ? height * points[p + 4 * j + 3] / (BREAKING * depth) : 2;
        if (ratio >= 1) { j -= j ? (ratio - 1) / Math.max(ratio - before, 1e-3) : 0; break; }
        before = ratio;
      }
      over[ray] = j;
    }
    for (let pass = 0; pass < 6; pass++) for (let ray = 1, last = over[0]; ray < count - 1; ray++) {
      const here = over[ray], next = over[ray + 1];
      over[ray] = Math.abs(last - next) < 12 ? .25 * last + .5 * here + .25 * next : here;
      last = here;
    }
    const k = Math.min(Math.floor(step), steps - 2), f = step - k;
    let along = 0;
    for (let ray = 0; ray < count; ray++) {
      const p = ray * span, q = p + 4 * k, o = ray * SECTION, full = at[o + 4];
      const a = lerp(points[q], points[q + 4], f), b = lerp(points[q + 1], points[q + 5], f);
      const depth = lerp(points[q + 2], points[q + 6], f) + Tide.level, share = lerp(points[q + 3], points[q + 7], f);
      // Heading and speed from the steps either side; a ray that has landed keeps those it came in with.
      let j = k;
      while (j > 0 && !(points[p + 4 * j + 6] > 0)) j--;
      const ax = points[p + 4 * j + 4] - points[p + 4 * j], az = points[p + 4 * j + 5] - points[p + 4 * j + 1], run = Math.hypot(ax, az) || 1;
      const speed = run / RAY_STEP;
      at[o] = site.localX + dx * a + dz * b; at[o + 1] = site.localZ + dz * a - dx * b;
      at[o + 2] = (dx * ax + dz * az) / run; at[o + 3] = (dz * ax - dx * az) / run;
      const age = (step - over[ray]) * RAY_STEP - LOBES * lobe(ray), broke = Math.floor(over[ray]);
      // The slope of the bed over a breaker's length either side of the place, for the surf similarity number.
      const near = p + 4 * Math.max(0, broke - 5), far = p + 4 * Math.min(steps - 1, broke + 5);
      const rise = Math.hypot(points[far] - points[near], points[far + 1] - points[near + 1]);
      const slope = rise > .5 ? (points[near + 2] - points[far + 2]) / rise : 1;
      const offshore = (full / (.39 * G ** .2 * period ** .4)) ** 1.25, similarity = slope / Math.sqrt(offshore / Waves.L[0]);
      const plunge = smooth(.4, .7, similarity) * (1 - smooth(2.7, 3.5, similarity)), surge = smooth(2.7, 3.5, similarity);
      let height = full * share;
      const steep = depth > 0 ? smooth(.4, 1, height / (BREAKING * depth)) : 1;
      if (age > 0) {
        // Once over, it sheds height until it stands no higher than the depth carries.
        for (let i = Math.max(0, broke); i < k; i++) {
          const water = Math.max(.15, points[p + 4 * i + 2] + Tide.level);
          height -= Math.max(0, height - .42 * water) * Math.min(.5, .16 * speed * RAY_STEP / water);
        }
      }
      if (ray) along += Math.min(PARTED, Math.hypot(at[o] - at[o - SECTION], at[o + 1] - at[o + 1 - SECTION]));
      // The drawn sea already stands part of the way up under the crest.
      const stand = .74 * height * steep * smooth(0, .3 * full, depth);
      at[o + 4] = stand; at[o + 5] = steep * (1 - .5 * surge); at[o + 6] = plunge; at[o + 7] = 1.5;
      at[o + 8] = age; at[o + 9] = Math.sqrt(2 * .74 * full * share / G); at[o + 10] = .5 * Math.sqrt(G * (depth + stand)); at[o + 11] = speed;
      at[o + 12] = along; at[o + 13] = 1; at[o + 14] = surge; at[o + 15] = full * share;
    }
    this.even(crest);
    this.taper(crest);
  },
  // Where a lip comes down it throws up the water it hits, in a few bursts of heavy drops and mist while it falls in; after
  // that the front of the bore keeps tossing up a little of both.
  land(site, {at, size}, cx, cz, t) {
    const thrown = site.thrown ??= new Float64Array(size).fill(-Infinity);
    for (let ray = 0; ray < size; ray++) {
      const o = ray * SECTION, late = at[o + 8] - at[o + 9], height = at[o + 4] * at[o + 13], plunge = at[o + 6], falling = late < .4;
      if (late < -.06 || late > 3.5 || height * plunge < .3 || t >= thrown[ray] && t - thrown[ray] < (falling ? .1 : .3 + .3 * random())) continue;
      const ahead = at[o + 10] * plunge * at[o + 9] * (falling ? 1 : .5) + (falling ? .25 : 1) * height, x = at[o] + at[o + 2] * ahead, z = at[o + 1] + at[o + 3] * ahead;
      const off = Math.hypot(x - cx, z - cz);
      if (off > SPRAY_REACH) continue;
      thrown[ray] = t;
      // Few drops, each standing for several, will do far off. The nearest lip would otherwise find the shared buffer full.
      const share = 1 / (1 + (off / 28) ** 2);
      const up = Math.sqrt(2 * G * (falling ? .95 : .3) * height), life = 2 * up / G + .4, y = Waves.height(x, z);
      const count = shoreDrops(Math.round((falling ? 10 : 2) * height ** 1.2 * plunge * share + random()), life, t);
      // It flies ahead of the wave, which would swallow anything slower.
      for (let i = 0; i < count; i++) {
        const mist = random() < .3, along = (random() - .5) * 2 * RAY_GAP, rise = up * (.35 + .75 * random()), on = at[o + 11] * (.85 + .5 * random());
        Spray.emit([x + at[o + 3] * along, y + .15 * height, z - at[o + 2] * along], [at[o + 2] * on, rise, at[o + 3] * on], .5 + .5 * height,
          mist ? 1.2 * life : life, mist ? .45 : 1, mist ? (.5 + .7 * random()) * Math.min(1.4, height) : (.05 + .13 * random()) / Math.sqrt(share), random);
      }
    }
  },
  // The bed changes from ray to ray; a crest goes over in the same way for some metres along.
  even({at, size}) {
    for (const way of [1, -1]) for (let i = 1, ray = way > 0 ? 1 : size - 2; i < size; i++, ray += way) {
      const o = ray * SECTION, last = o - way * SECTION, keep = .75 * (1 - smooth(.5 * PARTED, PARTED, Math.hypot(at[o] - at[last], at[o + 1] - at[last + 1])));
      for (const k of [6, 14]) at[o + k] = lerp(at[o + k], at[last + k], keep);
    }
  },
  // A crest ends in a shoulder that runs down to the sea, wherever its rays end or part.
  taper(crest) {
    const {at, size} = crest;
    const gap = ray => Math.hypot(at[ray * SECTION] - at[(ray - 1) * SECTION], at[ray * SECTION + 1] - at[(ray - 1) * SECTION + 1]);
    for (const way of [1, -1]) {
      let reach = 0;
      for (let i = 0, ray = way > 0 ? 0 : size - 1; i < size; i++, ray += way) {
        if (i) { const width = gap(way > 0 ? ray : ray + 1); reach = reach * (1 - smooth(.5 * PARTED, PARTED, width)) + Math.min(width, PARTED); }
        at[ray * SECTION + 13] *= smooth(0, 14, reach);
      }
    }
  }
};

export { PARTED, SECTION, ShoreBreakers };
