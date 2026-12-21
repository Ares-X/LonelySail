import { CylinderGeometry } from 'three';
import { TAU } from '../core/math.js';
import { addGeometry } from '../vessels/parts/to-mesh.js';

const pileSides=7, bedRadius=.16, headRadius=.14, pileHead=1.15;
const pileMaterial=15, pileTint=[.27,.243,.192];

/** Add the uncapped timber pile at local X/Z and the surveyed seabed height (metres). */
export function addHomeBayPile(mesh,x,z,bed) {
  const foot=Math.min(.76,bed-.24); // The top of the buried foot stays below the planks.
  const side=new CylinderGeometry(headRadius,bedRadius,pileHead-foot,pileSides,1,true);
  const {position,normal}=side.attributes;
  const ringSize=pileSides+1;
  for(let i=0;i<position.count;i++){
    const atHead=i<ringSize, radius=atHead?headRadius:bedRadius;
    // Align the old seam and keep radial normals; Three's tapered normals tilt toward the light.
    const angle=(i%ringSize)/pileSides*TAU;
    const nx=0-Math.sin(angle),nz=-Math.cos(angle);
    position.setXYZ(i,x+radius*nx,atHead?pileHead:foot,z+radius*nz);
    normal.setXYZ(i,nx,0,nz);
  }
  addGeometry(mesh,side,pileTint,pileMaterial);
}
