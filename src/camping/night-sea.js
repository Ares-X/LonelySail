import { mulberry32, smooth } from '../core/math.js';
import { S } from '../voyage/state.js';
import { Globe } from '../world/geography.js';
import { Sky } from '../world/sky.js';
import { Weather } from '../world/weather.js';
import { campBeaches } from './beaches.js';
import { dawns } from './firewood.js';

// On most nights there is only the dark out there. On some a fishing boat's lamp goes along the horizon, or the swell
// itself is alight. Nobody is told: it is there for whoever happens to be looking up from the fire.
const warm=['pine','palm','mangrove'];
export function outAtSea(beach,night) {
  const random=mulberry32(Math.imul(night+313,0xc2b2ae35)^beach.name.charCodeAt(0)*3571), draw=random();
  const from=19.8+2.4*random(), side=random()<.5 ? -1 : 1, range=820+430*random();
  if (draw<.2) return {kind:'lamp',from,hours:4,side,range};
  if (draw>.86 && warm.includes(beach.name)) return {kind:'glow',from,hours:5};
  return null;
}

// The hours since six in the evening, so that a night does not break at midnight.
const evening=hour=>(hour+6)%24;
/** What is there now, within sight of a camping beach: how strongly, and for a lamp where in the scene's own metres. */
export function nightSea() {
  const W=Weather.cur, dark=smooth(-.05,-.16,Sky.sunDir[1]);
  if (dark<=0) return null;
  const x=Weather.absX(), z=Weather.absZ();
  const beach=campBeaches.find(({landingWater:w})=>Math.abs(z-w.z)<600 && Math.abs(Globe.dx(x-w.x))<600), seen=beach && outAtSea(beach,dawns());
  if (!seen) return null;
  const {kind,from,hours}=seen, on=evening(Weather.hour)-evening(from);
  if (on<0 || on>hours) return null;
  const strength=dark*smooth(0,.4,on)*(1-smooth(hours-.4,hours,on));
  if (kind==='glow') {
    const w=beach.landingWater, away=Math.hypot(Globe.dx(x-w.x),z-w.z);
    return {kind,strength:strength*(1-smooth(300,600,away))*(1-smooth(9,14,W.wind))};
  }
  // It goes at walking pace, and drops behind the seas between.
  const {side,range}=seen, at=beach.world(side*(-.34+.68*on/hours)*range,-range);
  return {kind,strength:strength*(1-smooth(.1,.4,W.rain))*(1-smooth(.1,.5,W.fogA)),x:at.x,z:at.z,
    y:2.3+.4*W.swell*Math.sin(S.simT*.83)+.2*W.swell*Math.sin(S.simT*1.37+1)};
}
