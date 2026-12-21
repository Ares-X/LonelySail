// Seas striking rock: reefs, headlands and harbour stone throw white water up the face (#260).
// Rays from the camera find the nearest waterline in each direction. Where it is steep, the
// shoaled sea a few metres off the face is watched, and each crest that arrives throws spray
// sized by that local wave. The newest strikes go to the island shader for runoff and backwash.
import { TAU, clamp } from '../core/math.js';
import { Spray } from '../vessels/sailing.js';
import { Islands } from './coastlines.js';
import { Waves } from './waves.js';

const RAYS = 64, RAYS_PER_FRAME = 8, REACH = 260, STEP = 2;
const SPLASHES = 8;
const random = (() => { let s = 0x2f6e2b1; return () => (s = Math.imul(s ^ s >>> 15, 0x2c1b3c6d) + 0x9e3779b9 >>> 0) / 4294967296; })();

// Where the ray from (cx, cz) along (ux, uz) first crosses the waterline, or null.
function waterline(cx, cz, ux, uz) {
  let prev = Islands.heightAt(cx, cz);
  for (let r = STEP; r <= REACH; r += STEP) {
    const h = Islands.heightAt(cx + ux * r, cz + uz * r);
    if ((h >= 0) !== (prev >= 0)) {
      let lo = r - STEP, hi = r;
      for (let k = 0; k < 5; k++) {
        const mid = .5 * (lo + hi);
        if ((Islands.heightAt(cx + ux * mid, cz + uz * mid) >= 0) === (h >= 0)) hi = mid; else lo = mid;
      }
      return .5 * (lo + hi);
    }
    prev = h;
  }
  return null;
}

// A rock shore at the waterline, its seaward normal, and a point off it in water deep enough
// to carry the shoaled sea (Waves.height already shrinks it there). Sand climbs a few
// centimetres a metre; a ledge or quay climbs a third of a metre or more within a few metres.
function rockFace(x, z, spacing) {
  const e = 3, gx = (Islands.heightAt(x + e, z) - Islands.heightAt(x - e, z)) / (2 * e);
  const gz = (Islands.heightAt(x, z + e) - Islands.heightAt(x, z - e)) / (2 * e), g = Math.hypot(gx, gz);
  if (g < 1e-3) return null;
  const nx = -gx / g, nz = -gz / g;
  let climb = 0;
  for (const d of [1.5, 3, 6]) climb = Math.max(climb, Islands.heightAt(x - nx * d, z - nz * d) / d);
  if (climb < .3) return null;
  let off = 1;
  while (off < 8 && Islands.heightAt(x + nx * off, z + nz * off) > -1.5) off += 1;
  return {x: x + Waves.originX, z: z + Waves.originZ, nx, nz, off, steep: clamp((climb - .3) / 1.2, 0, 1),
    span: Math.min(8, .5 * spacing + .5), h: 0, env: 0, armed: false};
}

const RockSurf = {
  faces: new Array(RAYS).fill(null),
  next: 0,
  splash: new Float32Array(SPLASHES * 4),
  face: new Float32Array(SPLASHES * 4),
  local: new Float32Array(SPLASHES * 4),
  slot: 0,
  clear() { this.faces.fill(null); this.splash.fill(0); this.face.fill(0); },
  survey(cx, cz) {
    for (let n = 0; n < RAYS_PER_FRAME; n++) {
      const k = this.next; this.next = (this.next + 1) % RAYS;
      const a = (k + .5) / RAYS * TAU, ux = Math.sin(a), uz = Math.cos(a), r = waterline(cx, cz, ux, uz);
      const old = this.faces[k];
      const face = r === null ? null : rockFace(cx + ux * r, cz + uz * r, r * TAU / RAYS);
      // Keep the wave record of a face that has hardly moved.
      if (face && old && Math.hypot(face.x - old.x, face.z - old.z) < 3) { face.h = old.h; face.env = old.env; face.armed = old.armed; }
      this.faces[k] = face;
    }
  },
  update(dt, cx, cz, t) {
    if (!dt) return;
    this.survey(cx, cz);
    for (const f of this.faces) {
      if (!f) continue;
      const x = f.x - Waves.originX, z = f.z - Waves.originZ;
      const h = Waves.height(x + f.nx * f.off, z + f.nz * f.off), rise = (h - f.h) / dt;
      f.h = h; f.env = Math.max(Math.abs(h), f.env * (1 - .12 * dt));
      if (h < 0) f.armed = true;
      // A local wave under a quarter metre only laps at the stone.
      const wave = 2 * f.env;
      if (!f.armed || h < .3 * f.env || rise <= 0 || wave < .25) continue;
      f.armed = false;
      this.strike(x, z, f, wave, rise, t);
    }
  },
  strike(x, z, f, wave, rise, t) {
    // A bore runs up a wall to about twice its height; a steep face turns it into a jet a few times higher.
    const lift = wave * (1 + 3 * f.steep) * (.6 + .8 * random()) * clamp(.5 + .25 * rise, .5, 1.3);
    const v0 = Math.sqrt(2 * 9.81 * lift), tx = -f.nz, tz = f.nx;
    // About twenty drops a metre of face for a one-metre sea.
    const count = Math.min(200, Math.round(20 * Math.pow(wave, 1.3) * 2 * f.span));
    const life = 2 * v0 / 9.81 + .5, drop = .6 + .4 * Math.min(wave, 3);
    for (let i = 0; i < count; i++) {
      // Half the throw is heavy water, half a soft burst of mist the wind carries off.
      const mist = i % 2 === 0, along = (random() - .5) * 2 * f.span, up = v0 * (.45 + .55 * random()), out = up * (.12 + .3 * random());
      Spray.emit([x + tx * along + f.nx * .4, f.h + .2 * random(), z + tz * along + f.nz * .4],
        [f.nx * out, up, f.nz * out], .3 + .25 * wave, mist ? life * 1.4 : life, mist ? .4 : 1,
        (mist ? .6 + .8 * random() : .25 + .25 * random()) * drop, random);
    }
    const n = this.slot * 4; this.slot = (this.slot + 1) % SPLASHES;
    this.splash[n] = x + Waves.originX; this.splash[n + 1] = z + Waves.originZ; this.splash[n + 2] = t; this.splash[n + 3] = lift;
    this.face[n] = f.nx; this.face[n + 1] = f.nz; this.face[n + 2] = f.span + 1.5; this.face[n + 3] = wave;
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
