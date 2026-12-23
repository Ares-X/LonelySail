import { inView, TAU } from '../core/math.js';
import { Islands } from '../world/coastlines.js';
import { Waves } from '../world/waves.js';
import { lighthouseLensY } from '../world/lighthouse-mesh.js';
import { S } from '../voyage/state.js';

// Every beacon in the requested view. The glow, the tower mesh and its shadow
// all start from this one list.
function lighthouseBeacons(eye,vp) {
  const lights=[];
  for (const I of Islands.active) {
    if (!I.light) continue;
    const lx=I.x-Waves.originX, lz=I.z-Waves.originZ;
    if (vp && !inView(vp,lx,lz,I.R*1.65+5,I.H*1.9+100)) continue;
    const {mesh,ph,h}=I.light,x=lx+I.light.lx,z=lz+I.light.lz;
    // Legacy Cape reach is measured from the headland, not the lamp foot.
    const d=Math.hypot((mesh?x:lx)-eye[0],(mesh?z:lz)-eye[2]);
    lights.push({key:I.light,p:[x,h,z],lens:h+(I.light.lens ?? lighthouseLensY),ph,d,mesh,power:mesh?I.light.power():S.lanternOn,near:I.light.near?.()});
  }
  return lights;
}

// The heading of a lighthouse's two opposed beams, which turn once every 12 s of simulation time.
// The visible beam (drawNavigationLights) and the water it lights (the ocean pass) both read it.
const beamHeading = () => S.simT*TAU/12;

// The nearest lit lighthouse within reach of its beam, for the sea: lens position and strength, or null.
function nearestBeacon(eye) {
  let best=null;
  for (const beacon of lighthouseBeacons(eye)) if (beacon.d<2600 && (!beacon.mesh || beacon.power>0) && (!best || beacon.d<best.d)) best=beacon;
  return best && [best.p[0],best.lens,best.p[2],best.power];
}

export { beamHeading, lighthouseBeacons, nearestBeacon };
