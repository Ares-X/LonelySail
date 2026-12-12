import { inView, smooth, TAU } from '../core/math.js';
import { Islands } from '../world/coastlines.js';
import { Waves } from '../world/waves.js';
import { lighthouseLensY } from '../world/landmarks.js';
import { rainLighthouseTrial } from '../voyage/catalog.js';
import { S } from '../voyage/state.js';

// Every beacon in the requested view. The glow, the tower mesh and its shadow
// all start from this one list.
function lighthouseBeacons(eye,vp) {
  const lights=[];
  for (const I of Islands.active) {
    if (!I.light) continue;
    const lx=I.x-Waves.originX, lz=I.z-Waves.originZ;
    if (vp && !inView(vp,lx,lz,I.R*1.65+5,I.H*1.9+100)) continue;
    // The island's own light record is the stable instance key of its tower.
    // On the trial approach a different light lies beyond the ridge. Keep
    // the real tower in the opaque, reflected and shadow passes, unlit.
    const guide=rainLighthouseTrial && I.kind==='lighthouse' ? [lx-175,42,lz+160] : null;
    lights.push({key:I.light,guide,p:[lx+I.light.lx,I.light.h,lz+I.light.lz],ph:I.light.ph,d:Math.hypot(lx-eye[0],lz-eye[2])});
  }
  return lights;
}

// Three soft flashes separated by a dark interval. The simulation clock
// keeps the phase through a pause, a camera turn and a world-origin shift.
function guideFlash(time) {
  const cycle=(time+3.2)%5.4, phase=cycle%.9;
  return cycle<2.7 ? smooth(0,.11,phase)*(1-smooth(.42,.68,phase)) : 0;
}

// The heading of a lighthouse's two opposed beams, which turn once every 12 s of simulation time.
// The visible beam (drawNavigationLights) and the water it lights (the ocean pass) both read it.
const beamHeading = () => S.simT*TAU/12;

// The nearest lit lighthouse within reach of its beam, for the sea: lens position and strength, or null.
function nearestBeacon(eye) {
  let best=null;
  for (const beacon of lighthouseBeacons(eye)) if (!beacon.guide && beacon.d<2600 && (!best || beacon.d<best.d)) best=beacon;
  return best && [best.p[0],best.p[1]+lighthouseLensY,best.p[2],S.lanternOn];
}

export { beamHeading, guideFlash, lighthouseBeacons, nearestBeacon };
