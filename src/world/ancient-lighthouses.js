import { Globe } from './geography.js';
import { towerState } from './northern-lighthouse-sites.js';
import { islHeightJ } from './coastlines.js';
import { keepersTowers } from './keepers-tower.js';
import { Sky } from './sky.js';

// Keep the original group timing, with the dark interval before it repeats.
function towerFlash(tower,time) {
  if(towerState(tower)!=='relit') return 0;
  let remaining=time%tower.period;
  for(const flash of tower.signal) {
    const duration=flash==='S'?.65:1.85;
    if(remaining<duration) return Math.min(1,remaining/.1,(duration-remaining)/.1);
    remaining-=duration+.60;
    if(remaining<0) return 0;
  }
  return 0;
}

// Only a playing voyage needs the extra coastal models and placements.
function installNorthernLighthouses() {
  for(const keeper of keepersTowers) {
    const {tower,shore}=keeper, lx=Globe.dx(tower.x-shore.x), lz=tower.z-shore.z;
    shore.light={lx,lz,h:islHeightJ(shore,lx,lz)-.35,ph:0};
    keeper.install(shore.light,time=>Math.min(1,Sky.night*1.1)*towerFlash(tower,time));
  }
}

export { installNorthernLighthouses };
