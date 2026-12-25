import { clamp, lerp } from '../core/math.js';

// Adapted from YunYanJi's CampfireSimulation and fireIllumination at 01acc695.
// The hearth is its fuel. A heap of five billets burns for most of a night, sinks as it goes and ends as coals.
export const HEARTH_BILLETS = 5;
export const BILLET = 1 / HEARTH_BILLETS;
// Below this there is nothing left to flame, only a bed that goes on glowing.
const COALS = .12;
const flameOf = fuel => .98 * clamp((fuel - .1) / .7, 0, 1) ** .8;
const DRAW = .0026, REST = -.285, COAL_BURN = .00035;

function checkCampfireTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) {
    throw new RangeError('Campfire time must be finite, nonnegative seconds');
  }
}

export class CampfireSimulation {
  #fuel = 0;
  #lit = false;
  #flame = 0;
  #heat = 0;
  #embers = 0;
  #feedId = 0;
  #feedTime = null;
  #extinguishedAt = null;

  // A hearth that is already burning evenly, for whoever finds one.
  static burning(fuel) {
    const fire = new CampfireSimulation();
    fire.#fuel = fuel; fire.#lit = fuel > 0;
    fire.#settle(1);
    return fire;
  }

  #settle(approach) {
    const flame = this.#lit ? flameOf(this.#fuel) : 0, bed = this.#lit ? Math.min(1, this.#fuel / .08) : 0;
    this.#flame = lerp(this.#flame, flame, approach);
    this.#heat = lerp(this.#heat, bed * (.2 + .8 * flame), approach);
    this.#embers = lerp(this.#embers, bed * (.5 + .5 * flame), approach);
  }

  // delta and elapsed come from the same caller-owned clock. elapsed is the end of this step.
  advance(delta, elapsed) {
    checkCampfireTime(delta);
    checkCampfireTime(elapsed);
    if (delta === 0) return;
    if (this.#lit) {
      // A tall fire eats its wood faster than a low one. Both parts have a closed form, so one long step
      // over a night burns exactly what its frames would have.
      let left = delta;
      if (this.#fuel > COALS) {
        const flaming = Math.log((this.#fuel - REST) / (COALS - REST)) / DRAW;
        if (left < flaming) { this.#fuel = REST + (this.#fuel - REST) * Math.exp(-DRAW * left); left = 0; }
        else { this.#fuel = COALS; left -= flaming; }
      }
      const coals = this.#fuel / COAL_BURN;
      if (left < coals) this.#fuel -= left * COAL_BURN;
      else {
        this.#fuel = 0; this.#lit = false;
        this.#extinguishedAt = Math.max(0, elapsed - (left - coals));
      }
    }
    this.#settle(-Math.expm1(-delta / 1.35));
  }

  // Rest advances only the fire. Rebase the two transient effects onto the
  // unchanged voyage clock so smoke and fresh wood don't replay at dawn.
  rest(seconds, elapsed) {
    this.advance(seconds, elapsed + seconds);
    if (this.#feedTime !== null) this.#feedTime -= seconds;
    if (this.#extinguishedAt !== null) this.#extinguishedAt -= seconds;
  }

  checkpoint() {
    return {fuel:this.#fuel, lit:this.#lit, feedId:this.#feedId, flame:this.#flame, heat:this.#heat, embers:this.#embers,
      feedTime:this.#feedTime, extinguishedAt:this.#extinguishedAt};
  }

  static restore(saved, elapsed) {
    if (!saved || typeof saved.lit !== 'boolean' ||
        ![saved.fuel,saved.flame,saved.heat,saved.embers].every(v=>Number.isFinite(v) && v>=0 && v<=1) ||
        !Number.isSafeInteger(saved.feedId) || saved.feedId<0 ||
        ![saved.feedTime,saved.extinguishedAt].every(t=>t===null || (Number.isFinite(t) && t<=elapsed))) return null;
    const fire=new CampfireSimulation();
    fire.#fuel=saved.fuel; fire.#lit=saved.lit && saved.fuel>0; fire.#feedId=saved.feedId;
    fire.#flame=saved.flame; fire.#heat=saved.heat; fire.#embers=saved.embers;
    fire.#feedTime=saved.feedTime; fire.#extinguishedAt=saved.extinguishedAt;
    return fire;
  }

  ignite() {
    if (this.#lit || !this.#fuel) return false;
    this.#lit = true;
    return true;
  }

  addWood(elapsed) {
    checkCampfireTime(elapsed);
    if (this.#fuel > 1 - BILLET * .5) return false;
    this.#fuel = Math.min(1, this.#fuel + BILLET);
    this.#feedTime = elapsed;
    this.#feedId += 1;
    return true;
  }

  snapshot(elapsed) {
    checkCampfireTime(elapsed);
    const feedAge = this.#feedTime === null ? null : Math.max(0, elapsed - this.#feedTime);
    const burning = this.#lit && this.#fuel > COALS;
    const catching = this.#lit && feedAge !== null && feedAge < 24
      ? -Math.expm1(-feedAge * .65) * Math.exp(-feedAge / 9) : 0;
    const smoulder = this.#lit && feedAge !== null && feedAge < 16 ? Math.exp(-feedAge / 4) : 0;
    const flame = burning ? clamp(this.#flame + catching * .22, 0, 1) : 0;
    const smoke = !this.#lit
      ? (this.#extinguishedAt === null ? 0 : .16 * Math.exp(-Math.max(0, elapsed - this.#extinguishedAt) / 5))
      : clamp(.05 + flame * .17 + smoulder * .2, 0, 1);
    return {
      state: !this.#lit ? 'out' : burning ? 'burning' : 'embers', fuel: this.#fuel,
      // The billets that still have a shape: the last one goes when only coals are left.
      billets: this.#fuel > COALS ? Math.min(HEARTH_BILLETS, Math.ceil(this.#fuel / BILLET - .35)) : 0,
      full: this.#fuel > 1 - BILLET * .5,
      heat: this.#lit ? clamp(this.#heat + catching * .1, 0, 1) : 0,
      flame, embers: this.#lit ? this.#embers : 0, smoke,
      feedId: this.#feedId, feedAge,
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
    // A fire this size breathes a little over twice a second as its flames close, lift off and start again.
    const puff = campfireDrift(elapsed * 2.3 + 61.7, identity ^ 0x1c83);
    const burst = Math.max(0, campfireDrift(elapsed * .89 + 83.6, identity ^ 0x6f25) - .27);
    const bank = campfireDrift(elapsed * .16 + 31.7, identity ^ 0x5b97);
    const heat = .96 + fuel * .11 + draft * .07 + puff * .07 + eddy * .045 + burst ** 2 * .15;
    const flame = clamp((fire?.flame ?? .62) / .62, 0, 1.65);
    const ember = clamp((fire?.embers ?? .78) / .78, 0, 1.3);
    const smoke = clamp((fire?.smoke ?? .229) / .229, 0, 2.5);
    state.heat = heat * flame;
    state.height = (.84 + fuel * .07 + draft * .05 + puff * .07 + burst ** 2 * .13) * flame ** .68;
    state.coalHeat = (.97 + bank * .10 + fuel * .045) * ember;
    state.smoke = (.96 - fuel * .16 - burst * .10 + bank * .08) * smoke;
    state.localX = campfireDrift(elapsed * .73 + 47.1, identity ^ 0x134f) * .024 + clamp(windX, -1.5, 1.5) * .018;
    state.localZ = campfireDrift(elapsed * .61 + 59.3, identity ^ 0x2c71) * .022 + clamp(windZ, -1, 1) * .018;
    // The middle of the flames: a low fire shines from low down, under whatever lies over it.
    state.localY = Math.min(.55 + (state.height - .84) * .32, .72 * state.height) + draft * .010 * Math.min(flame, 1);
    state.intensity = 6.8 * heat * flame ** 1.22;
    state.red = 1;
    state.green = .385 + (heat - .96) * .15;
    state.blue = .115 + (heat - .96) * .07;
  }

  update(0, .45, .12);
  return { state, update };
}
