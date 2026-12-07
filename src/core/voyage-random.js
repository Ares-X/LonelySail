import { mulberry32 } from './math.js';

// Incidental engine draws (such as Three.js UUIDs) leave seeded voyages reproducible.
export function createVoyageRandom(query) {
  const seed = query.get('seed');
  if (seed !== null && /^\d{1,10}$/.test(seed) && Number(seed) <= 0xffffffff) {
    return mulberry32(Number(seed));
  }
  return () => Math.random();
}
