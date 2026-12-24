import { TAU } from '../core/math.js';
import { S } from '../voyage/state.js';

// The height of the sea above its mean level, the only place it is worked out. It depends on the voyage's clock alone
// (S.wt, 60 to the ship's hour), so the same moment always finds the same water and nothing has to be saved. The land
// never moves: the drawn sea and Waves.height add this level, and depths over the bed are taken from it.
// The moon's tide comes round in 12 h 25 min and the sun's in 12 h; every fortnight they fall together and the range grows.
const MOON = 745.2, SUN = 720, MOON_HEIGHT = .58, SUN_HEIGHT = .17;
export const highestTide = MOON_HEIGHT + SUN_HEIGHT, lowestTide = -highestTide;
const EBB_DRAINS = 100;

function tideAt(time) {
  return MOON_HEIGHT*Math.cos(TAU*(time/MOON - .31)) + SUN_HEIGHT*Math.cos(TAU*(time/SUN - .31));
}

export const Tide = {
  time: NaN, now: 0, mark: 0,
  get level() {
    if (this.time !== S.wt) {
      this.time = S.wt; this.now = tideAt(S.wt);
      // How far up the shore is still wet from the last hours' water.
      this.mark = this.now;
      for (let ago = 20; ago < EBB_DRAINS; ago += 20) this.mark = Math.max(this.mark, this.now + (tideAt(S.wt - ago) - this.now)*(1 - ago/EBB_DRAINS));
    }
    return this.now;
  },
  // How far up a shore the falling tide has left it wet.
  get wetMark() { return this.level, this.mark; },
  // The next turns of the tide: hours from now, the level there, and whether it is high water.
  turns(count, time = S.wt) {
    const found = [], slope = t => tideAt(t + .5) - tideAt(t - .5);
    let from = time, rising = slope(from) > 0;
    while (found.length < count) {
      let to = from + 30;
      if (slope(to) > 0 === rising) { from = to; continue; }
      for (let i = 0; i < 12; i++) { const mid = (from + to)/2; if (slope(mid) > 0 === rising) from = mid; else to = mid; }
      found.push({hours:(to - time)/60, level:tideAt(to), high:rising});
      rising = !rising; from = to + 1;
    }
    return found;
  },
  // The lowest the water will stand within so many hours.
  lowest(hours, time = S.wt) {
    let low = Math.min(tideAt(time), tideAt(time + 60*hours));
    for (const turn of this.turns(Math.ceil(hours/5) + 1, time)) if (turn.hours <= hours) low = Math.min(low, turn.level);
    return low;
  }
};
