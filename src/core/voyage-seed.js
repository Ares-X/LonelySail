import { bootQuery } from '../startup/cover-state.js';
import { createVoyageRandom } from './voyage-random.js';

export const voyageRandom = createVoyageRandom(bootQuery);
