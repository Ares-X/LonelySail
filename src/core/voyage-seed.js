import { bootQuery } from '../startup/cover-state.js';
import { createVoyageRandom } from './voyage-random.js';
import { mulberry32 } from './math.js';

const voyageSeed = bootQuery.get('seed');
export const voyageRandom = createVoyageRandom(bootQuery);
// Sound and surface detail draw from side streams, leaving the voyage sequence where it was.
export const sideRandom = salt => mulberry32(
  (voyageSeed === null ? Math.random()*0x100000000 : Number(voyageSeed)) ^ salt
);
