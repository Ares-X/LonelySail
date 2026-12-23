import { Globe } from './geography.js';
import { northernTowers, towerState } from './northern-lighthouse-sites.js';
import { Islands, islHeightJ } from './coastlines.js';
import { buildLighthouse, buildLighthouseRuin } from './lighthouse-mesh.js';
import { keepersTowers } from './keepers-tower.js';
import { Sky } from './sky.js';
import { S } from '../voyage/state.js';

// Keep the original group timing, with the dark interval before it repeats.
function towerFlash(tower,time) {
  if(!['lit','relit'].includes(towerState(tower))) return 0;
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
  const closed=buildLighthouse(), ruin=buildLighthouseRuin();
  for(const tower of northernTowers) {
    const shore=Islands.worldLand.find(I=>I.id===tower.owner);
    const lx=Globe.dx(tower.x-shore.x), lz=tower.z-shore.z;
    shore.light={lx,lz,h:islHeightJ(shore,lx,lz)-.35,ph:0,
      mesh:tower.state==='ruin'?ruin:closed, power:()=>Math.min(1,Sky.night*1.1)*towerFlash(tower,S.simT)};
    keepersTowers.find(keeper=>keeper.tower===tower)?.install(shore.light,time=>Math.min(1,Sky.night*1.1)*towerFlash(tower,time));
  }
}

export { installNorthernLighthouses };
