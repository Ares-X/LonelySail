import { inView, TAU } from '../core/math.js';
import { Islands } from '../world/coastlines.js';
import { capeRotationSeconds, towerFlash } from '../world/layout.js';
import { Sky } from '../world/sky.js';
import { Waves } from '../world/waves.js';
import { lighthouseLensY } from '../world/landmarks.js';
import { S } from '../voyage/state.js';

// Every beacon in the requested view. The glow, the tower mesh and its shadow
// all start from this one list.
function lighthouseBeacons(eye,vp) {
  const lights=[];
  for (const I of Islands.active) {
    const light=I.light;
    if (!light) continue;
    const lx=I.x-Waves.originX, lz=I.z-Waves.originZ;
    const x=lx+light.lx, y=light.h, z=lz+light.lz, tower=light.tower;
    if (vp && !inView(vp,lx,lz,I.R*1.65+5,I.H*1.9+100)) continue;
    // Keep the old harbour light identical. New towers use their foot, not a continent's centre.
    const d=tower ? Math.hypot(x-eye[0],z-eye[2]) : Math.hypot(lx-eye[0],lz-eye[2]);
    const power=tower ? Math.min(1,Sky.night*1.1)*towerFlash(tower,S.simT) : S.lanternOn;
    const flame=1+.048*Math.sin(S.t*6.3+light.ph)+.019*Math.sin(S.t*10.7+light.ph);
    lights.push({key:light,p:[x,y,z],tower,d,power,flame});
  }
  return lights;
}

// The heading of a lighthouse's two opposed beams, which turn once every 12 s of simulation time.
// The visible beam (drawNavigationLights) and the water it lights (the ocean pass) both read it.
const beamHeading = () => S.simT*TAU/capeRotationSeconds;

// The nearest lit lighthouse within reach of its beam, for the sea: lens position and strength, or null.
function nearestBeacon(eye) {
  let best=null;
  for (const beacon of lighthouseBeacons(eye)) {
    if (beacon.d<2600 && (!beacon.tower || beacon.power>0) && (!best || beacon.d<best.d)) best=beacon;
  }
  return best && [best.p[0],best.p[1]+lighthouseLensY,best.p[2],best.power];
}

export { beamHeading, lighthouseBeacons, nearestBeacon };
