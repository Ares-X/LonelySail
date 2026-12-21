import { roundStock } from './fittings.js';
import { addGeometry } from './to-mesh.js';

// Lamp-local metres. Each open end sits inside the iron base or crown.
const cage={x:.12,z:-.12,foot:.95,crown:1.26,footOffset:.19,crownScale:.76};
const leg={radius:.024,tip:.022,sides:6,open:true};
const sides=[[-1,0],[1,0],[0,-1],[0,1]];

/** Iron legs hold the lantern cage. The bulb, crown and light mount are separate. */
export function addDriftLanternCage(mesh,iron) {
  const {x,z,foot,crown,footOffset,crownScale}=cage;
  for (const [sideX,sideZ] of sides) {
    const dx=footOffset*sideX,dz=footOffset*sideZ;
    const from=[x+dx,foot,z+dz],to=[x+crownScale*dx,crown,z+crownScale*dz];
    addGeometry(mesh,roundStock({...leg,from,to}),iron,0);
  }
}
