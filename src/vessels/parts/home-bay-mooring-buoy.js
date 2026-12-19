import { vesselMaterial } from '../materials.js';
import { roundStock } from './fittings.js';
import { addGeometry } from './to-mesh.js';

// Metres above the buoy's wave-following origin, not above the fixed pier.
const barrel={bottom:-.28,top:.36,radius:.46,tip:.36,sides:10};
const hoopThickness=.052;
const hoops=[{bottom:-.13,radius:.441},{bottom:.20,radius:.393}];
const pin={bottom:.34,top:.57,radius:.08,sides:8};

/** One mooring buoy: a wooden barrel, two open iron hoops, and a capped pin. */
export function addHomeBayMooringBuoy(mesh,{wood,iron}) {
  const shape=({bottom,top,radius,tip,sides,open})=>
    roundStock({from:[0,bottom,0],to:[0,top,0],radius,tip,sides,open}).rotateY(Math.PI);
  const woodBody=shape(barrel), normals=woodBody.attributes.normal;
  // The old barrel lights as straight staves even though it tapers.
  // Keep their radial normals and the end grain facing up and down.
  for(let i=0;i<normals.count;i++){
    const x=normals.getX(i),z=normals.getZ(i),radial=Math.hypot(x,z);
    if(radial) normals.setXYZ(i,x/radial,0,z/radial);
  }
  addGeometry(mesh,woodBody,wood,vesselMaterial.planking);
  for(const hoop of hoops){
    addGeometry(mesh,shape({...hoop,top:hoop.bottom+hoopThickness,sides:barrel.sides,open:true}),
      iron,vesselMaterial.forgedIron);
  }
  addGeometry(mesh,shape(pin),iron,2);
}
