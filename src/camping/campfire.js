import { clamp, lerp } from '../core/math.js';

// Adapted from YunYanJi's CampfireSimulation and fireIllumination at 01acc695.
const CAMPFIRE_LEVELS = {
  out: { flame: 0, embers: 0, heat: 0 },
  embers: { flame: 0, embers: .58, heat: .23 },
  small: { flame: .27, embers: .52, heat: .40 },
  steady: { flame: .62, embers: .78, heat: .70 },
  roaring: { flame: .98, embers: 1, heat: 1 },
};
const CAMPFIRE_FUEL_PER_LOG = .18;
export const CAMPFIRE_LOG_SLOTS = 4;

function checkCampfireTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) {
    throw new RangeError('Campfire time must be finite, nonnegative seconds');
  }
}

export class CampfireSimulation {
  #initialState;
  #state;
  #fuel;
  #flame;
  #heat;
  #embers;
  #addedLogs;
  #feedId;
  #feedTime;
  #extinguishedAt;
  #revision = -1;

  constructor(initialState = 'steady') {
    if (typeof initialState !== 'string' || !Object.hasOwn(CAMPFIRE_LEVELS, initialState)) {
      throw new RangeError('Unknown campfire state');
    }
    this.#initialState = initialState;
    this.reset();
  }

  // delta and elapsed come from the same caller-owned clock. elapsed is the end of this step.
  advance(delta, elapsed) {
    checkCampfireTime(delta);
    checkCampfireTime(elapsed);
    if (delta === 0) return;

    if (this.#state !== 'out') {
      const burnRate = this.#state === 'embers' ? .000025 : .00008 + CAMPFIRE_LEVELS[this.#state].flame * .00024;
      const secondsLeft = this.#fuel / burnRate;
      this.#fuel = Math.max(0, this.#fuel - delta * burnRate);
      if (this.#fuel === 0) {
        this.#state = 'out';
        this.#extinguishedAt = Math.max(0, elapsed - (delta - secondsLeft));
        this.#revision += 1;
      }
    }

    const level = CAMPFIRE_LEVELS[this.#state];
    const fuelResponse = Math.min(1, this.#fuel / CAMPFIRE_FUEL_PER_LOG);
    const approach = -Math.expm1(-delta / 1.35);
    this.#flame = lerp(this.#flame, level.flame * fuelResponse, approach);
    this.#heat = lerp(this.#heat, level.heat * fuelResponse, approach);
    this.#embers = lerp(this.#embers, level.embers * fuelResponse, approach);
  }

  // Rest advances only the fire. Rebase the two transient effects onto the
  // unchanged voyage clock so smoke and fresh wood don't replay at dawn.
  rest(seconds, elapsed) {
    this.advance(seconds, elapsed + seconds);
    if (this.#feedTime !== null) this.#feedTime -= seconds;
    if (this.#extinguishedAt !== null) this.#extinguishedAt -= seconds;
  }

  checkpoint() {
    return {state:this.#state, fuel:this.#fuel, addedLogs:this.#addedLogs, feedId:this.#feedId,
      flame:this.#flame, heat:this.#heat, embers:this.#embers,
      feedTime:this.#feedTime, extinguishedAt:this.#extinguishedAt};
  }

  static restore(saved, elapsed) {
    if (!saved || typeof saved.state !== 'string' || !Object.hasOwn(CAMPFIRE_LEVELS, saved.state) ||
        ![saved.fuel,saved.flame,saved.heat,saved.embers].every(v=>Number.isFinite(v) && v>=0 && v<=1) ||
        !Number.isInteger(saved.addedLogs) || saved.addedLogs<0 || saved.addedLogs>CAMPFIRE_LOG_SLOTS ||
        !Number.isSafeInteger(saved.feedId) || saved.feedId<saved.addedLogs ||
        ![saved.feedTime,saved.extinguishedAt].every(t=>t===null || (Number.isFinite(t) && t<=elapsed))) return null;
    const fire=new CampfireSimulation(saved.state);
    fire.#fuel=saved.fuel; fire.#addedLogs=saved.addedLogs; fire.#feedId=saved.feedId;
    fire.#flame=saved.flame; fire.#heat=saved.heat; fire.#embers=saved.embers;
    fire.#feedTime=saved.feedTime; fire.#extinguishedAt=saved.extinguishedAt;
    return fire;
  }

  setState(state, elapsed, immediate = false) {
    if (typeof state !== 'string' || !Object.hasOwn(CAMPFIRE_LEVELS, state)) return false;
    checkCampfireTime(elapsed);
    if (state === 'out' && this.#state !== 'out') this.#extinguishedAt = elapsed;
    this.#state = state;
    this.#revision += 1;
    if (state !== 'out') this.#fuel = Math.max(this.#fuel, .12);
    if (immediate || state === 'out' || state === 'embers') {
      const level = CAMPFIRE_LEVELS[state];
      this.#flame = level.flame;
      this.#heat = level.heat;
      this.#embers = level.embers;
    }
    return true;
  }

  addWood(elapsed) {
    checkCampfireTime(elapsed);
    if (this.#fuel >= .98 && this.#addedLogs >= CAMPFIRE_LOG_SLOTS) return false;
    this.#fuel = Math.min(1, this.#fuel + CAMPFIRE_FUEL_PER_LOG);
    this.#addedLogs = Math.min(CAMPFIRE_LOG_SLOTS, this.#addedLogs + 1);
    this.#feedTime = elapsed;
    this.#feedId += 1;
    this.#revision += 1;
    if (this.#state === 'embers') this.#state = 'small';
    return true;
  }

  reset() {
    this.#state = this.#initialState;
    this.#fuel = .66;
    const level = CAMPFIRE_LEVELS[this.#state];
    this.#flame = level.flame;
    this.#heat = level.heat;
    this.#embers = level.embers;
    this.#addedLogs = 0;
    this.#feedId = 0;
    this.#feedTime = null;
    this.#extinguishedAt = null;
    this.#revision += 1;
  }

  snapshot(elapsed) {
    checkCampfireTime(elapsed);
    const feedAge = this.#feedTime === null ? null : Math.max(0, elapsed - this.#feedTime);
    const catching = feedAge !== null && feedAge < 24
      ? -Math.expm1(-feedAge * .65) * Math.exp(-feedAge / 9) : 0;
    const smoulder = feedAge !== null && feedAge < 16 ? Math.exp(-feedAge / 4) : 0;
    const burning = this.#state !== 'out' && this.#state !== 'embers';
    const flame = burning ? clamp(this.#flame + catching * .22, 0, 1) : 0;
    const cold = this.#state === 'out';
    const smoke = cold
      ? (this.#extinguishedAt === null ? 0 : .16 * Math.exp(-Math.max(0, elapsed - this.#extinguishedAt) / 5))
      : clamp(.08 + flame * .24 + smoulder * .3, 0, 1);
    return {
      state: this.#state, fuel: this.#fuel,
      heat: cold ? 0 : clamp(this.#heat + catching * .1, 0, 1),
      flame, embers: cold ? 0 : this.#embers, smoke,
      addedLogs: this.#addedLogs, feedId: this.#feedId, feedAge, revision: this.#revision,
    };
  }
}

function campfireLattice(index, seed) {
  let value = Math.imul(index ^ seed, 0x45d9f3b);
  value = Math.imul(value ^ (value >>> 16), 0x45d9f3b);
  return ((value ^ (value >>> 16)) >>> 0) / 0xffffffff * 2 - 1;
}

function campfireDrift(time, seed) {
  const index = Math.floor(time);
  const fraction = time - index;
  const weight = fraction ** 3 * (fraction * (fraction * 6 - 15) + 10);
  return lerp(campfireLattice(index, seed), campfireLattice(index + 1, seed), weight);
}

// The returned sample is reused. Offsets are hearth-local metres and colours are linear RGB.
// intensity is flame light. coalHeat supplies the independent ember glow on the same sample.
export function createFireIllumination(seed) {
  const key = `${seed}/combustion`;
  let identity = 2166136261;
  for (let i = 0; i < key.length; i++) {
    identity = Math.imul(identity ^ key.charCodeAt(i), 16777619);
  }

  const state = {};
  function update(elapsed, windX, windZ, fire) {
    const fuel = campfireDrift(elapsed * .47 + 13.1, identity);
    const draft = campfireDrift(elapsed * 1.83 + 29.4, identity ^ 0x792d);
    const eddy = campfireDrift(elapsed * 6.7 + 7.2, identity ^ 0x39a1);
    const burst = Math.max(0, campfireDrift(elapsed * .89 + 83.6, identity ^ 0x6f25) - .27);
    const bank = campfireDrift(elapsed * .16 + 31.7, identity ^ 0x5b97);
    const heat = .96 + fuel * .12 + draft * .08 + eddy * .025 + burst ** 2 * .15;
    const flame = clamp((fire?.flame ?? .62) / .62, 0, 1.65);
    const ember = clamp((fire?.embers ?? .78) / .78, 0, 1.3);
    const smoke = clamp((fire?.smoke ?? .229) / .229, 0, 2.5);
    state.heat = heat * flame;
    state.height = (.84 + fuel * .075 + draft * .055 + burst ** 2 * .13) * flame ** .68;
    state.coalHeat = (.97 + bank * .10 + fuel * .045) * ember;
    state.smoke = (.96 - fuel * .16 - burst * .10 + bank * .08) * smoke;
    state.localX = campfireDrift(elapsed * .73 + 47.1, identity ^ 0x134f) * .024 + clamp(windX, -1.5, 1.5) * .018;
    state.localZ = campfireDrift(elapsed * .61 + 59.3, identity ^ 0x2c71) * .022 + clamp(windZ, -1, 1) * .018;
    state.localY = .55 + (state.height - .84) * .32 + draft * .010 * Math.min(flame, 1);
    state.intensity = 6.8 * heat * flame ** 1.22;
    state.red = 1;
    state.green = .42 + (heat - .96) * .15;
    state.blue = .145 + (heat - .96) * .07;
  }

  update(0, .45, .12);
  return { state, update };
}
