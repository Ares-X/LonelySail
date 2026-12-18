import { vesselMaterial } from '../materials.js';
import { roundStock } from './fittings.js';
import { addGeometry } from './to-mesh.js';

const drum={rearOffset:-.049,halfWidth:.08,radius:.048,sides:10};

/** Chain-bearing drum across the two cheeks. Dimensions are roller-local metres. */
export function addAnchorRollerDrum(mesh,colour) {
  const {rearOffset,halfWidth,radius,sides}=drum;
  const stock=roundStock({from:[0,0,-halfWidth],to:[0,0,halfWidth],radius,sides});
  // Keep the original flats beside the cheeks rather than turning the decagon.
  addGeometry(mesh,stock.rotateZ(-Math.PI/2).translate(rearOffset,0,0),colour,vesselMaterial.forgedIron);
}
