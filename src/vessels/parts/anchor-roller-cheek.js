import { ExtrudeGeometry, Shape } from 'three';
import { vesselMaterial } from '../materials.js';
import { addGeometry } from './to-mesh.js';

const cheekThickness=.024;
// Horizontal run and upstand share this outline. The old separate blocks
// overlapped on both flat sides where the chain stopper meets the rail.
const outline=[
  [-.46,-.079],[-.035,-.079],[-.035,.007],[-.417,.007],
  [-.417,.081],[-.462,.081],[-.462,-.016],[-.46,-.016],
];

/** Bake one roller cheek at its centre plane z (roller-local metres). */
export function addAnchorRollerCheek(mesh,z,colour) {
  const shape=new Shape();
  shape.moveTo(...outline[0]);
  for(const point of outline.slice(1)) shape.lineTo(...point);
  shape.closePath();
  const cheek=new ExtrudeGeometry(shape,{depth:cheekThickness,bevelEnabled:false});
  addGeometry(mesh,cheek.translate(0,0,z-cheekThickness/2),colour,vesselMaterial.forgedIron);
}
