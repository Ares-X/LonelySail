import { Boat } from '../vessels/boat-state.js';
import { PassagePilot, reefedArea } from '../navigation/pilotage.js';
import { readLocalJSON, writeLocal } from '../storage/keys.js';
import { input, keyHalyard } from './helm.js';

// The assist presets only decide who works the sheet, the halyard and the
// tiller between orders. Every hull still answers through the same physics.
export const ASSIST_PRESETS = {
  casual: { trim: true, reef: true, hold: true },
  standard: { trim: true, reef: false, hold: false },
  pro: { trim: false, reef: false, hold: false },
};
const storageKey = 'lone-sail.sail-assist';
// A profile from before the presets has none saved and keeps the standard behaviour.
const saved = readLocalJSON(storageKey);
const stored = Object.fromEntries(['trim', 'reef', 'hold'].filter(key => typeof saved?.[key] === 'boolean').map(key => [key, saved[key]]));

export const HelmAssist = {
  ...ASSIST_PRESETS.standard, ...stored,
  canvas: 1, expect: null, goal: null, wind: 0, steered: false,
  set(key, on) {
    this[key] = on;
    // The passage pilot works the sheet until it hands back the player's choice.
    if (key === 'hold' && !on) PassagePilot.departureHeading = null;
    if (key === 'trim') { if (PassagePilot.target) PassagePilot.savedTrim = on; else Boat.autoTrim = on; }
    writeLocal(storageKey, JSON.stringify({ trim: this.trim, reef: this.reef, hold: this.hold }));
  },
  preset() {
    return Object.keys(ASSIST_PRESETS).find(id => ['trim', 'reef', 'hold'].every(key => ASSIST_PRESETS[id][key] === this[key])) || 'custom';
  },
  // Runs after the player's orders are sampled and before the pilot steers.
  apply(dt) {
    // Gusts pass in seconds; the reef answers the settled apparent wind.
    this.wind += (Boat.aws - this.wind) * -Math.expm1(-dt / 3);
    // Canvas set or furled by anything but the reef (orders, fishing, anchoring, a new voyage)
    // becomes the level it may later shake back out to. It never makes sail on its own.
    if (this.expect === null || Math.abs(Boat.area - this.expect) > .005) this.canvas = Boat.area;
    if (input.sail || !this.reef || PassagePilot.target || input.spill) {
      this.goal = null;
      if (input.sail) this.canvas = keyHalyard.target ?? Boat.area;
    } else {
      // Reef past the line in a freshening wind; shake out only once it has eased well below.
      const keep = Math.min(this.canvas, reefedArea(this.wind));
      // A shake-out follows the easing wind up to the set canvas; a reef stops at the line.
      const travel = dt * keyHalyard.rate;
      if (Boat.area > keep + .02) this.goal = 'reef';
      else if (Boat.area < keep - .1) this.goal = 'shake';
      if (this.goal) input.sail = Math.max(-1, Math.min(1, (keep - Boat.area) / travel));
      if (Math.abs(keep - Boat.area) <= travel && (this.goal === 'reef' || keep >= this.canvas)) this.goal = null;
    }
    this.expect = Math.min(1, Math.max(0, Boat.area + input.sail * dt * keyHalyard.rate));
    // Hold the bow where the player let go of the tiller, allowing for the swing still in the hull.
    if (this.hold && this.steered && !input.steer && PassagePilot.departureHeading === null && !PassagePilot.target) {
      PassagePilot.departureHeading = Boat.heading + .6 * Boat.yawRate;
      PassagePilot.turningOut = false;
    }
    this.steered = !!input.steer;
  },
};
