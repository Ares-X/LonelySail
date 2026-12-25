import { M4, radiansPerDegree } from '../core/math.js';

// Leave room to pick up speed from rest before closing the wind.
export const noGoAngle = ship => ship.squareRig ? .95 : .6;

// Braced hard over, the yard still draws with about ten degrees of incidence.
export const maxBrace = 1.04;
export const drawingAngle = ship => ship.squareRig ? Math.PI/2-maxBrace+.17 : noGoAngle(ship);

// The key that swings the bow off the wind.
export const bearAwaySide = boat => boat.lee > 0 ? 'port' : 'starboard';

// Yards forward of midships are the head yards. Backing out of irons the crew braces them
// round against the after yards, so both ends of the rig swing the bow the same way.
export const yardAngle = (state, sail) => sail.z > 0 ? state.headYard ?? state.yard : state.yard;

// A three-master can back the mizzen against the jibs when boxing off.
// Share the angle between the force calculation, cloth and running rigging.
export function stayAngle(state, sail) {
  const normal = state.jib * (sail.sheetTravel ?? 1);
  if (sail.rig !== 'lateen' || !state.backMizzen) return normal;
  return normal * (1 - Math.abs(state.backMizzen)) + .85 * state.backMizzen;
}

export const Boat = {
  ship: null, yard: 0, headYard: 0, backMizzen: 0,
  x: 0, z: 0, y: 0, vy: 0, heading: 0, u: 0, v: 0, speed: 0, yawRate: 0, pitch: 0, pv: 0, roll: 0, rv: 0,
  sheet: 0.7, area: 1, spill: 0, rudder: 0, boom: 0.6, jib: 0.4, billow: 0, luff: 0, jibBillow: 0, jibLuff: 0,
  airRig: null, torn: null, rent: 0, list: 0, sailLoadRevision: 0, lee: 1, aws: 0, awa: 0, alpha: 0,
  get sailLoads() { return this.airRig?.loads; },
  heel: 0, press: 0, trimErr: 0, ideal: 0, aback: 0, wet: 0, drive: 0, autoTrim: false, ground: 0, shoal: null, struck: null, gybe: 0,
  massKg: 0,
  hullSea: new Float32Array(6), hullWash: new Float32Array(5*4),
  // The current the hull is standing in, over the ground: metres per second west and north.
  stream: [0, 0],
  waterFlow: new Float64Array(6), waterAcceleration: new Float64Array(6), sectionWet: [1,1,1],
  waterShip: null, displacedM3: 0, waterborne: false, airTime: 0, reentryAge: -1,
  entryImpact: 0, entryPoint: {x:0,y:0,z:0,side:0,entry:0},
  // How hard the sea is on the shell, with its last lull, its height since and what is left of the last strike.
  seaBlow: {force: 0, low: 0, high: 0, age: 0, last: 0},
  // Where and how hard it last struck.
  seaHit: {strength: 0, side: 0, entry: 0, x: 0, y: 0, z: 0},
  model: M4.ident(), inv: M4.ident(), hb: 0, hs: 0, tw: [0, 0], apparent: [0, 0], twFrom: 0,
  get backing() { return this.u < -.1; },
  // The stream as the hull meets it: to port, then ahead.
  streamAcross() { return this.stream[0]*Math.cos(this.heading) - this.stream[1]*Math.sin(this.heading); },
  streamAhead() { return this.stream[0]*Math.sin(this.heading) + this.stream[1]*Math.cos(this.heading); },
  castOff(bearing) {
    this.heading=-bearing*radiansPerDegree; this.u=1; this.v=0; this.yawRate=0; this.rudder=0;
  },
  fwd() { return [Math.sin(this.heading), Math.cos(this.heading)]; }
};
