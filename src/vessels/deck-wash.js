import { M4, clamp } from '../core/math.js';
import { junkDeckWashSpan } from '../shaders/vessels.js';
import { Waves } from '../world/waves.js';
import { hullData } from './hull-data.js';
import { junkBulwarkHeight } from './junk-geometry.js';

import { createDeckWater } from './deck-water.js';

/** Top of the rail abreast of z, on the positive side: [x,y,z] in the hull's own frame. */
export function railTop(ship,z) {
  const lines=hullData(ship);
  if(ship.hullOffset)return [ship.hullOffset+lines.halfBeam(z),lines.canoeRim(z),z];
  if(ship.id==='sloop')return [lines.halfBeam(z)+.021,lines.deck(z)+ship.coaming,z];
  return [lines.halfBeam(z)*1.015,lines.deck(z)+junkBulwarkHeight(z)-.008,z];
}

/* Three stations matched to the washDeck shader, positive-X side first. */
const DeckWash = {
  ...createDeckWater(),
  rails:null,
  overflow:new Float32Array(16*16),
  prepare(ship) {
    this.reset();
    this.ship=ship;
    this.rails=[];
    for(const z of [-junkDeckWashSpan,0,junkDeckWashSpan]){
      const [x,y]=railTop(ship,z);
      this.rails.push([x,y,z],[-x,y,z]);
    }
  },
  // Fills `overflow` with the stretches that overflow and returns their count. The ribbon follows the actual rail between the six reservoir probes.
  sheets(boat) {
    const data=this.overflow;
    let count=0;
    if(this.ship!==boat.ship || !this.visible)return count;
    const m=boat.model;
    for(let side=0;side<2;side++){
      const sign=side?-1:1;
      for(let i=side;i<4;i+=2){
        const a=this.head[i], b=this.head[i+2];
        const wet=this.water[i], dw=(this.water[i+2]-wet)/4;
        if(Math.max(a,b)<.015 && Math.max(wet,this.water[i+2])<.02)continue;
        let start=M4.xform(m,this.rails[i]);
        for(let j=0;j<4;j++){
          const point=railTop(boat.ship,this.rails[i][2]+(j+1)*junkDeckWashSpan/4);
          point[0]*=sign;
          const end=M4.xform(m,point);
          const step=.25*(b-a);
          data.set([...start,0,...end,a+j*step,-sign*m[0],-sign*m[1],-sign*m[2],a+(j+1)*step,
            wet+j*dw,wet+(j+1)*dw,sign*junkDeckWashSpan/4,sign*point[2]],count++*16);
          start=end;
        }
      }
    }
    return count;
  },
  update(boat, dt, wind) {
    if(!(dt>0) || (boat.ship.id!=='junk' && boat.ship.id!=='sloop' && !boat.ship.hullOffset)) return;
    if(this.ship!==boat.ship) this.prepare(boat.ship);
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
