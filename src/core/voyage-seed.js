import { bootQuery } from '../startup/cover-state.js';
import { createVoyageRandom } from './voyage-random.js';

export const voyageSeed = bootQuery.get('seed');
export const voyageRandom = createVoyageRandom(bootQuery);
