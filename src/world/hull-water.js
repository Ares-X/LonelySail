import { NW } from '../shaders/sky.js';
import { Boat } from '../vessels/boat-state.js';
import { Waves } from './waves.js';

// The water the hull is moving through: where the hull was at each step of the voyage, for the window of sea that is
// solved around it (src/render/passes/hull-water.js). The window follows the hull; its water goes
// with the current, so every place here is measured from a mark drifting along with it.
const texels = 512;
export const HullWater = {
  texels, poses:[], resetId:0, ship:null, span:41, at:[0,0], drift:[0,0],
  get originX() { return Waves.originX - this.drift[0]; },
  get originZ() { return Waves.originZ - this.drift[1]; },
  reset() { this.resetId++; this.poses.length = 0; },
  update(dt, t, wind) {
    const ship = Boat.ship, [fx, fz] = Boat.fwd();
    if (this.ship !== ship) {
      this.ship = ship;
      // Eight centimetres a texel beside the small hulls; a frigate needs a wider window.
      this.span = Math.max(40.96, 3.1*ship.length);
      this.reset();
    }
    // More of the window lies astern. Positions are absolute: the floating origin can move between two steps.
    const aft = .2*this.span, placeX = Boat.x + Waves.originX, placeZ = Boat.z + Waves.originZ;
    // A restored voyage, a new port or the far side of the globe: other water.
    if (Math.abs(placeX - this.at[0]) + Math.abs(placeZ - this.at[1]) > 8) this.reset();
    this.at[0] = placeX; this.at[1] = placeZ;
    this.drift[0] += Boat.stream[0]*dt; this.drift[1] += Boat.stream[1]*dt;
    const x = Boat.x + this.originX, z = Boat.z + this.originZ;
    // Waves much longer than the hull lift her with them; of the shorter ones she feels the water's own speed.
    let pull = 0, stirred = 0;
    for (let i = 0; i < NW; i++) {
      pull += Math.abs(Waves.Q[i]*Waves.A[i]);
      const short = Waves.k[i]*ship.length;
      stirred += (Waves.A[i]*Waves.om[i]*short/(1 + short))**2;
    }
    this.poses.push({dt, t, x, z, wind, inv:Boat.inv.slice(), originX:this.originX, originZ:this.originZ,
      centreX:x - aft*fx, centreZ:z - aft*fz, reach:.56*ship.length + ship.hullOffset + .3 + pull, way:Math.hypot(Boat.u - Boat.streamAhead(), Boat.v - Boat.streamAcross()), stir:Math.sqrt(stirred), afloat:Boat.waterborne});
    // Nothing was drawn for a while: the next frame starts from still water.
    if (this.poses.length > 64) this.poses.shift();
  }
};
