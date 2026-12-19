import { vesselMaterial } from '../materials.js';
import { roundStock } from './fittings.js';
import { addGeometry } from './to-mesh.js';

// Dimensions in metres, relative to the top of either harbour deck.
const upright={height:.39,footRadius:.12,headRadius:.14};
const crossbar={height:.37,halfLength:.24,radius:.086};
const sides=8;

/** Bake a fixed cast-iron mooring post into the berth mesh at its deck anchor. */
export function addHarbourMooringPost(mesh,{x,deck,z,iron}) {
  const post=roundStock({from:[0,0,0],to:[0,upright.height,0],
    radius:upright.footRadius,tip:upright.headRadius,sides}).rotateY(Math.PI);
  const {position,normal}=post.attributes;
  // The established tapered shaft shades as round stock, not as a sloping face.
  for(let i=0;i<normal.count;i++)if(Math.abs(normal.getY(i))<.9){
    const px=position.getX(i),pz=position.getZ(i),r=Math.hypot(px,pz);
    normal.setXYZ(i,px/r,0,pz/r);
  }
  const head=roundStock({from:[0,0,-crossbar.halfLength],to:[0,0,crossbar.halfLength],
    radius:crossbar.radius,sides}).rotateZ(-Math.PI/2);
  addGeometry(mesh,post.translate(x,deck,z),iron,vesselMaterial.forgedIron);
  addGeometry(mesh,head.translate(x,deck+crossbar.height,z),iron,vesselMaterial.forgedIron);
}
