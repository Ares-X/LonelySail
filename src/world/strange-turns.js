import { ihash } from '../core/noise.js';

// Whether something strange may cross this water in this stretch of the ship's clock. The answer is fixed by the
// clock and the chart alone: reloading, changing the weather or leaving and coming back asks the same question again.
export const strangeWindow=240, strangeCell=6400;

/** salt names the encounter, chance is how many stretches in one hold it. time is the ship's clock in minutes. */
export function strangeTurn({salt,chance},time,x,z) {
  const slot=Math.floor(time/strangeWindow), i=Math.floor(x/strangeCell), j=Math.floor(z/strangeCell);
  return ihash(slot,i*4093+j,salt)<chance ? 1+Math.floor(ihash(slot,i*4093+j,salt+71)*0x7fffffff) : 0;
}
