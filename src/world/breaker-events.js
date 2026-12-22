import { Boat } from '../vessels/boat-state.js';
import { Globe } from './geography.js';
import { TAU, smooth } from '../core/math.js';
import { SWELL_BANDS } from '../shaders/sky.js';
import { Waves } from './waves.js';
import { ihash } from '../core/noise.js';
import { Weather } from './weather.js';
import { Islands } from './coastlines.js';

/* ---------- Local storm crest events ---------- */
const BREAKER_LIMIT = 12, BREAKER_RIBS = 32, BREAKER_ROWS = 8;
const BREAKER_CELL = 40, BREAKER_LIFE = 2.7;
const BreakerEvents = {
  events: [], cells:[], count:0,
  buildCells(col,row,dir,k,omega) {
    this.cells.length=0;
    this.col=col; this.row=row; this.direction=dir;
    const ncol=Globe.width/BREAKER_CELL;
    for(let j=row-4;j<=row+4;j++)for(let i=col-4;i<=col+4;i++){
      const key=(i%ncol+ncol)%ncol,seed=ihash(key,j,8071);
      if(seed<.30)continue;
      const x=(i+.16+.68*ihash(key,j,9713))*BREAKER_CELL;
      const z=(j+.16+.68*ihash(key,j,4621))*BREAKER_CELL;
      const phase=(k*(dir[0]*x+dir[1]*z)+Waves.phi0[SWELL_BANDS]-1.84)/omega;
      this.cells.push({key,j,x,z,seed,phase});
    }
  },
  collect(w, time) {
    this.count=0;
    const strength=smooth(7.5,12.7,w.wind)*smooth(.26,.55,w.storm)*smooth(1.4,3.4,Waves.Hs);
    if (strength < .01) return;

    // The longest wind-sea band gives every front a continuous position and
    // release time. The whole resolved spectrum still shapes its root.
    const band=SWELL_BANDS, dir=Waves.dir[band], k=Waves.k[band], omega=Waves.om[band];
    const speed=omega/k, period=TAU/omega;
    const px=Weather.absX(), pz=Weather.absZ(), col=Math.floor(px/BREAKER_CELL), row=Math.floor(pz/BREAKER_CELL);
    const safe=Math.max(16,Boat.ship.length*.75+7);
    if(this.col!==col || this.row!==row || this.direction!==dir)this.buildCells(col,row,dir,k,omega);
    for (const {key,j,x,z,seed,phase} of this.cells) {
      // Cross the front just after the unsharpened sine crest. Evaluating
      // this at the fixed birth site avoids triggering waves by panning.
      const cycle=Math.floor((time-phase)/period);
      const born=phase+cycle*period, age=time-born;
      if (age < 0 || age > BREAKER_LIFE) continue;
      const cx=x+dir[0]*speed*age, cz=z+dir[1]*speed*age;
      const range=Math.hypot(cx-px,cz-pz);
      const halfSpan=3.7+6.4*seed;
      const fade=smooth(safe+halfSpan,safe+halfSpan+12,range)*(1-smooth(101,126,range));
      if (fade < .02) continue;
      const lx=cx-Waves.originX, lz=cz-Waves.originZ;
      let clearance=1;
      for (let rib=-1;rib<=1;rib++) {
        const offset=halfSpan*rib;
        const depth=Islands.heightAt(lx+dir[1]*offset,lz-dir[0]*offset);
        clearance=Math.min(clearance,1-smooth(-13,-5,depth));
      }
      if (clearance < .02) continue;
      const event=this.events[this.count] ||= {};
      this.count++;
      event.x=x; event.z=z; event.born=born; event.cycle=cycle;
      event.col=key; event.row=j; event.speed=speed; event.seed=seed;
      event.dx=dir[0]; event.dz=dir[1]; event.halfSpan=halfSpan;
      event.strength=strength*fade*clearance;
      if(this.count===BREAKER_LIMIT)break;
    }
  },
  // Match crestPeelTime in the lip and droplet vertex stages. A front
  // peels from one end, so its sections hit the water at different times.
  sectionAge(event, along, time) {
    const peel=event.seed>=.69 ? 1-along : along;
    return time-event.born-(.2+.89*peel+.11*Math.sin(12*along+TAU*event.seed));
  },
  // World-space material coordinate at any instant, including a section's
  // actual release instant for future particle and whitewater consumers.
  section(event, along, time, out) {
    const travel=event.speed*(time-event.born), across=(2*along-1)*event.halfSpan;
    const meander=.58*Math.sin(TAU*along+TAU*event.seed)*Math.sin(Math.PI*along);
    out[0]=event.x+event.dx*(travel+meander)+event.dz*across;
    out[1]=event.z+event.dz*(travel+meander)-event.dx*across;
  }
};

export { BREAKER_LIMIT, BREAKER_RIBS, BREAKER_ROWS, BreakerEvents };
