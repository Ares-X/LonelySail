// Seas striking rock: reefs, headlands and harbour stone throw white water up the face (#260).
// Rays from the camera find the nearest waterline in each direction. Where it is steep, the
// shoaled sea a few metres off the face is watched, and each crest that arrives throws spray
// sized by that local wave. The strongest recent strikes go to the island shader for runoff and backwash.
import { TAU, clamp } from '../core/math.js';
import { Spray } from '../vessels/sailing.js';
import { Islands } from './coastlines.js';
import { ShorePropagation } from './shore-propagation.js';
import { Waves } from './waves.js';
import { Tide } from './tide.js';

const RAYS = 64, RAYS_PER_SURVEY = 8, SURVEY_EVERY = 1 / 30, REACH = 260, STEP = 2;
const SPLASHES = 8, SPLASH_LIFE = 7;
// The spray of the shore, off the rock and under a falling lip, shares the drop buffer with whales, birds and the fishing line.
const DROP_SHARE = 1500;
const aloft = [];
// How many of the wanted drops there is room for; they count until they have fallen.
export function shoreDrops(wanted, life, t) {
  while (aloft.length && aloft[0].until <= t) aloft.shift();
  const count = Math.max(0, Math.min(wanted, DROP_SHARE - aloft.reduce((sum, b) => sum + b.n, 0)));
  if (count) aloft.push({until: t + 1.4 * life, n: count});
  return count;
}
// Wave records are kept per 4 m of coast, so a face that slides along the shore as the camera moves keeps its history.
const CELL = 4;
const random = (() => { let s = 0x2f6e2b1; return () => (s = Math.imul(s ^ s >>> 15, 0x2c1b3c6d) + 0x9e3779b9 >>> 0) / 4294967296; })();

// Where the ray from (cx, cz) along (ux, uz) first crosses the waterline, or null.
function waterline(cx, cz, ux, uz) {
  let prev = Islands.heightAt(cx, cz) - Tide.level;
  for (let r = STEP; r <= REACH; r += STEP) {
    const h = Islands.heightAt(cx + ux * r, cz + uz * r) - Tide.level;
    if ((h >= 0) !== (prev >= 0)) {
      let lo = r - STEP, hi = r;
      for (let k = 0; k < 5; k++) {
        const mid = .5 * (lo + hi);
        if ((Islands.heightAt(cx + ux * mid, cz + uz * mid) >= Tide.level) === (h >= 0)) hi = mid; else lo = mid;
      }
      return .5 * (lo + hi);
    }
    prev = h;
  }
  return null;
}

// A rock shore at the waterline, its seaward normal, and a point off it in water deep enough
// to carry the shoaled sea (Waves.height already shrinks it there). Sand climbs a few
// centimetres a metre; the lip of a ledge climbs a fifth, a cliff or quay a third or more within a few metres.
// Ice fronts calve and grind rather than throw spray.
function rockFace(x, z, spacing) {
  const coast = Islands.nearestShore(x, z).I;
  if (coast?.iceCap || coast?.glacier) return null;
  const e = 3, gx = (Islands.heightAt(x + e, z) - Islands.heightAt(x - e, z)) / (2 * e);
  const gz = (Islands.heightAt(x, z + e) - Islands.heightAt(x, z - e)) / (2 * e), g = Math.hypot(gx, gz);
  if (g < 1e-3) return null;
  const nx = -gx / g, nz = -gz / g;
  let climb = 0;
  for (const d of [1.5, 3, 6]) climb = Math.max(climb, (Islands.heightAt(x - nx * d, z - nz * d) - Tide.level) / d);
  if (climb < .2) return null;
  let off = 1;
  while (off < 8 && Islands.heightAt(x + nx * off, z + nz * off) > Tide.level - 1.5) off += 1;
  const ax = x + Waves.originX, az = z + Waves.originZ;
  return {x: ax, z: az, key: Math.floor(ax / CELL) + ',' + Math.floor(az / CELL), nx, nz, off,
    steep: clamp((climb - .3) / 1.2, 0, 1), span: Math.min(8, .5 * spacing + .5), open: ShorePropagation.running(x + nx * off, z + nz * off)};
}

const RockSurf = {
  faces: new Array(RAYS).fill(null),
  waves: new Map(),
  next: 0, clock: 0,
  splash: new Float32Array(SPLASHES * 4),
  face: new Float32Array(SPLASHES * 4),
  local: new Float32Array(SPLASHES * 4),
  clear() { this.faces.fill(null); this.waves.clear(); aloft.length = 0; this.splash.fill(0); this.face.fill(0); },
  survey(cx, cz, t) {
    if (Islands.nearestShore(cx, cz).d > REACH) { this.faces.fill(null); this.waves.clear(); return; }
    for (let n = 0; n < RAYS_PER_SURVEY; n++) {
      const k = this.next; this.next = (this.next + 1) % RAYS;
      const a = (k + .5) / RAYS * TAU, ux = Math.sin(a), uz = Math.cos(a), r = waterline(cx, cz, ux, uz);
      const face = r === null ? null : rockFace(cx + ux * r, cz + uz * r, r * TAU / RAYS);
      if (face) {
        face.wave = this.waves.get(face.key) ?? {h: 0, env: 0, armed: false};
        this.waves.set(face.key, face.wave);
        face.wave.seen = t;
      }
      this.faces[k] = face;
    }
    if (this.next === 0) for (const [key, wave] of this.waves) if (t - wave.seen > 5) this.waves.delete(key);
  },
  update(dt, cx, cz, t) {
    if (!dt) return;
    this.clock += dt;
    if (this.clock >= SURVEY_EVERY) { this.clock %= SURVEY_EVERY; this.survey(cx, cz, t); }
    for (const f of this.faces) {
      if (!f) continue;
      if (!f.steep) { this.lap(f, t); continue; }
      const w = f.wave, x = f.x - Waves.originX, z = f.z - Waves.originZ;
      const h = Waves.height(x + f.nx * f.off, z + f.nz * f.off), rise = (h - w.h) / dt;
      w.h = h; w.env = Math.max(Math.abs(h), w.env * (1 - .12 * dt));
      if (h < 0) w.armed = true;
      // A local wave under a quarter metre only laps at the stone.
      const wave = 2 * w.env * f.open;
      if (!w.armed || h < .3 * w.env || rise <= 0 || wave < .25) continue;
      w.armed = false;
      this.strike(x, z, f, h, wave, rise, t, cx, cz);
    }
  },
  // Over a low lip only the long swell throws spray, as its front lands (rockSwash in island.frag). Wind chop just laps.
  lap(f, t) {
    const w = f.wave, x = f.x - Waves.originX, z = f.z - Waves.originZ, [dx, dz, k, turns] = Waves.swash;
    const landed = Math.floor(turns - k * (dx * x + dz * z) - ShorePropagation.delay(x, z) / TAU + .25);
    const before = w.landed, wave = Waves.Hs * f.open;
    w.landed = landed;
    if (before === undefined || landed === before || wave < .8 || -(f.nx * dx + f.nz * dz) < .2) return;
    this.throwUp(x, z, f, .2, wave, .5 * wave, t);
  },
  strike(x, z, f, h, wave, rise, t, cx, cz) {
    // A bore runs up a wall to about twice its height; a steep face turns it into a jet a few times higher.
    const lift = wave * (1 + 3 * f.steep) * (.6 + .8 * random()) * clamp(.5 + .25 * rise, .5, 1.3);
    this.throwUp(x, z, f, h, wave, lift, t);
    // The shader keeps the eight strikes that matter most: strong, recent and near the camera.
    const weight = (strength, age, dx, dz) => strength * Math.max(0, 1 - age / SPLASH_LIFE) / (1 + Math.hypot(dx, dz) / 30);
    let slot = 0, least = Infinity;
    for (let k = 0; k < SPLASHES; k++) {
      const n = k * 4, w = weight(this.splash[n + 3], t - this.splash[n + 2],
        this.splash[n] - Waves.originX - cx, this.splash[n + 1] - Waves.originZ - cz);
      if (w < least) { least = w; slot = k; }
    }
    if (weight(lift, 0, x - cx, z - cz) <= least) return;
    const n = slot * 4;
    this.splash[n] = x + Waves.originX; this.splash[n + 1] = z + Waves.originZ; this.splash[n + 2] = t; this.splash[n + 3] = lift;
    this.face[n] = f.nx; this.face[n + 1] = f.nz; this.face[n + 2] = f.span + 1.5; this.face[n + 3] = wave;
  },
  throwUp(x, z, f, h, wave, lift, t) {
    const v0 = Math.sqrt(2 * 9.81 * lift), tx = -f.nz, tz = f.nx;
    const life = 2 * v0 / 9.81 + .5;
    // A bigger sea throws bigger clouds of mist; the water it lifts still breaks into
    // the same torn clumps, which fall back at once, and fine drops between them.
    const cloud = .6 + .4 * Math.min(wave, 3);
    // About twenty drops a metre of face for a one-metre sea, thinned when the bay is already white.
    const count = shoreDrops(Math.min(200, Math.round(20 * Math.pow(wave, 1.3) * 2 * f.span)), life, t);
    for (let i = 0; i < count; i++) {
      // Off a steep face half the throw is a soft burst of mist the wind carries off. A low lip throws mostly heavy water,
      // and what mist it makes is small and soon gone.
      const mist = i % (f.steep ? 2 : 6) === 0, along = (random() - .5) * 2 * f.span, up = v0 * (.45 + .55 * random()), out = up * (.12 + .3 * random());
      Spray.emit([x + tx * along + f.nx * .4, h + .2 * random(), z + tz * along + f.nz * .4],
        [f.nx * out, up, f.nz * out], .3 + .25 * wave, mist ? life * (f.steep ? 1.4 : .7) : life, mist ? .4 : 1,
        mist ? (f.steep ? 1 : .55) * (.6 + .8 * random()) * cloud : i % 2 ? .02 + .08 * random() : .3 + .4 * random(), random);
    }
  },
  // The island shader reads splashes in the same local frame as its vertices.
  uniforms() {
    const out = this.local;
    out.set(this.splash);
    for (let n = 0; n < out.length; n += 4) { out[n] -= Waves.originX; out[n + 1] -= Waves.originZ; }
    return out;
  }
};

export { RockSurf };
