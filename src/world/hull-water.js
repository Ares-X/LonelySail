import { NW } from '../shaders/sky.js';
import { Boat } from '../vessels/boat-state.js';
import { Waves } from './waves.js';

// The water the hull is moving through: where the hull was at each step of the voyage, for the window of sea that is
// solved around it (src/render/passes/hull-water.js). The window follows the hull; its water stays where it is.
const texels = 512;
export const HullWater = {
  texels, poses:[], resetId:0, ship:null, span:41, at:[0,0],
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
    const x = Boat.x + Waves.originX, z = Boat.z + Waves.originZ, aft = .2*this.span;
    // A restored voyage, a new port or the far side of the globe: other water.
    if (Math.abs(x - this.at[0]) + Math.abs(z - this.at[1]) > 8) this.reset();
    this.at[0] = x; this.at[1] = z;
    // Waves much longer than the hull lift her with them; of the shorter ones she feels the water's own speed.
    let pull = 0, stirred = 0;
    for (let i = 0; i < NW; i++) {
      pull += Math.abs(Waves.Q[i]*Waves.A[i]);
      const short = Waves.k[i]*ship.length;
      stirred += (Waves.A[i]*Waves.om[i]*short/(1 + short))**2;
    }
    this.poses.push({dt, t, x, z, wind, inv:Boat.inv.slice(), originX:Waves.originX, originZ:Waves.originZ,
      centreX:x - aft*fx, centreZ:z - aft*fz, reach:.56*ship.length + ship.hullOffset + .3 + pull, way:Math.hypot(Boat.u, Boat.v), stir:Math.sqrt(stirred), afloat:Boat.waterborne});
    // Nothing was drawn for a while: the next frame starts from still water.
    if (this.poses.length > 64) this.poses.shift();
  }
};
