import { vesselMaterial } from '../materials.js';
import { roundStock } from './fittings.js';
import { addGeometry } from './to-mesh.js';

// Roller-local metres. The higher pin fits through the first upright chain link.
const stopper={x:-.44,y:.057,halfWidth:.078,radius:.009,sides:7};
const drum={x:-.049,y:0,halfWidth:.08,radius:.048,sides:10};

/** Bake the stopper and chain-bearing drum across the two cheeks. */
export function addAnchorRollerAxles(mesh,colour) {
  for(const {x,y,halfWidth,radius,sides} of [stopper,drum]){
    const stock=roundStock({from:[0,0,-halfWidth],to:[0,0,halfWidth],radius,sides});
    // Keep the old polygon phase at the cheeks and link.
    addGeometry(mesh,stock.rotateZ(-Math.PI/2).translate(x,y,0),colour,vesselMaterial.forgedIron);
  }
}
