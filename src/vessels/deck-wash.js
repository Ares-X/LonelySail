import { clamp } from '../core/math.js';
import { junkDeckWashSpan } from '../shaders/vessels.js';
import { Waves } from '../world/waves.js';
import { fleetDeck, fleetHalfBeam } from './hull-geometry.js';
import { junkBulwarkHeight } from './junk-geometry.js';

import { createDeckWater } from './deck-water.js';

/* Water over the junk's rails. Three local stations, positive-X side first. */
const DeckWash = {
  ...createDeckWater(),
  rails:null,
  prepare(ship) {
    this.rails=[];
    for(const z of [-junkDeckWashSpan,0,junkDeckWashSpan]){
      const x=fleetHalfBeam(ship,z)*1.015, y=fleetDeck(ship,z)-.04+junkBulwarkHeight(z)+.032;
      this.rails.push([x,y,z],[-x,y,z]);
    }
  },
  update(boat, dt, wind) {
    if(!(dt>0) || boat.ship.id!=='junk') return;
    if(!this.rails) this.prepare(boat.ship);
    this.influx.fill(0);
    const m=boat.model;
    if(boat.waterborne) {
      // Probe the actual outside edge of the bulwark on the same displaced
      // wave surface as the hull, including any regional crest correction.
      for(let i=0;i<this.rails.length;i++){
        const [x,y,z]=this.rails[i], railY=m[13]+m[1]*x+m[5]*y+m[9]*z;
        const waterY=Waves.height(m[12]+m[0]*x+m[4]*y+m[8]*z,m[14]+m[2]*x+m[6]*y+m[10]*z);
        const head=Math.max(0,waterY-railY);
        const entry=clamp((head-this.head[i])/dt,0,3);
        this.head[i]=head;
        // Free film uses a bounded reservoir per cell. A rising crest
        // admits water faster while a steady submerged rail keeps feeding.
        this.influx[i]=Math.min(4,3.1*head*Math.sqrt(head)*(1+.17*entry))*dt;
      }
    } else this.head.fill(0);
    this.advance(m[1],m[9],dt,wind);
  },
};

export { DeckWash };
