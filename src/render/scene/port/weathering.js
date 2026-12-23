import { Color } from 'three';
import { seeded } from './kit.js';

// Timber from many years of repairs: salt-silvered, brown, tarred, and the odd replacement board.
// The wood scan is brown, so silver has to lean blue here to come out grey once the two are multiplied.
const luma = (c) => 0.24 * c.r + 0.62 * c.g + 0.14 * c.b;
const silver = [0.72, 1.02, 1.4], drift = [0.9, 0.98, 1.12], tarred = [0.86, 0.99, 1.16];
const quay = { silver: 0.5, drift: 0.24, brown: 0.13, tar: 0.11 };
// Neighbours were built, tarred and re-boarded in different years. light scales the whole house.
export const silverHouse = { mix: { silver: 0.68, drift: 0.16, brown: 0.05, tar: 0.09 }, light: 1 };
export const houses = [
  { mix: { silver: 0.2, drift: 0.38, brown: 0.29, tar: 0.1 }, light: 1.3 },
  { mix: { silver: 0.15, drift: 0.27, brown: 0.16, tar: 0.39 }, light: 0.85 },
  { mix: quay, light: 1 },
  { mix: { silver: 0.74, drift: 0.15, brown: 0.03, tar: 0.05 }, light: 1.65 },
  { mix: { silver: 0.34, drift: 0.4, brown: 0.19, tar: 0.04 }, light: 1.1 },
];

// The colour that a house of the near town takes on once its boards are too small to see.
export function distantTimber(hex, { mix, light }) {
  const c = new Color(hex), value = luma(c), painted = c.g > 1.45 * c.r && c.b < 1.2 * c.g;
  const grey = new Color(value * (1.26 - 0.2 * mix.silver), value, value * (0.62 + 0.28 * mix.silver));
  return c.lerp(grey, painted ? 0.42 : 0.88).multiplyScalar((0.44 - 0.42 * mix.tar) * Math.sqrt(light)).getHex();
}

// Limewash keeps a hint of its old colour over the stone.
const bareStone = new Color(0x8b8474);
export const limewash = (hex) => new Color(hex).lerp(bareStone, 0.76).getHex();

export function saltAir(seed, { mix, light } = { mix: quay, light: 1 }) {
  const rand = seeded(seed), loads = new WeakMap();
  function state(paint) {
    let u = rand();
    if (paint) return u < 0.72 ? 'paint' : u < 0.9 ? 'chalk' : 'silver';
    for (const key in mix) if ((u -= mix[key]) < 0) return key;
    return 'patch';
  }
  // The pieces of one crate or window share most of their history. Siding hangs straight on the
  // house, where each board has its own.
  function tint(group, hex, single) {
    const c = new Color(hex), paint = c.g > 1.45 * c.r && c.b < 1.2 * c.g;
    let key = state(paint);
    if (!paint && !single && rand() < 0.72) {
      if (!loads.has(group)) loads.set(group, key);
      key = loads.get(group);
    }
    const value = luma(c);
    if (key === 'silver' || key === 'drift' || key === 'tar') {
      const [r, g, b] = key === 'silver' ? silver : key === 'drift' ? drift : tarred;
      const l = key === 'tar' ? 0.07 + 0.25 * value : (key === 'silver' ? 0.13 : 0.06) + 0.72 * value;
      return c.setRGB(r * l, g * l, b * l).multiplyScalar(light * rand(0.72, 1.16));
    }
    if (key === 'chalk') return c.lerp(new Color(0.33, 0.47, 0.44), 0.36).multiplyScalar(rand(0.8, 1.12));
    if (key === 'paint') return c.lerp(new Color(value, value, value), 0.24).multiplyScalar(rand(0.6, 1));
    // A board nailed on last winter has not greyed yet.
    if (key === 'patch') return c.lerp(new Color(0.74, 0.62, 0.43), 0.45);
    return c.multiplyScalar(light * rand(0.52, 0.86));
  }
  // Tarred, sun-bleached and new line end up in the same coil.
  function rope(hex) {
    const c = new Color(hex), l = luma(c);
    return c.lerp(new Color(l * 1.12, l, l * 0.8), 0.62).multiplyScalar(rand(0.55, 1.15));
  }
  return { tint, rope, rand };
}
