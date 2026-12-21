import { CircleGeometry, CylinderGeometry } from 'three';
import { addGeometry } from './to-mesh.js';

// Height of the line eye above the flat toe, in metres.
export const leadEyeHeight=.083;
const sides=10, metal=3, castLead=[.19,.22,.21], burnished=[.29,.31,.28];
// Each band connects two [depth below the eye, radius] pairs in metres.
const shoulder=[.022,.005], waist=[.046,.020], belly=[.068,.023], heel=[.078,.017];
const neck=[.012,.002], toe=[leadEyeHeight,.004];
const bands=[
  [neck,shoulder,castLead], [shoulder,waist,castLead], [waist,belly,burnished],
  [belly,heel,castLead], [heel,toe,castLead],
];

function castBand([upperDepth,upperRadius],[lowerDepth,lowerRadius]) {
  const geometry=new CylinderGeometry(upperRadius,lowerRadius,lowerDepth-upperDepth,sides,1,true);
  const {position,normal}=geometry.attributes;
  // Keep the original radial normals and change tint only at the cast bands.
  for(let i=0;i<position.count;i++){
    const x=position.getX(i),z=position.getZ(i),r=Math.hypot(x,z);
    normal.setXYZ(i,x/r,0,z/r);
  }
  return geometry.translate(0,-(upperDepth+lowerDepth)/2,0);
}

/** Bake only the rigid pear body; its brass eye and sounding motion stay with the rig. */
export function addSoundingLeadBody(mesh) {
  for(const [upper,lower,tint] of bands) addGeometry(mesh,castBand(upper,lower),tint,metal);
  // Cap the exposed neck and toe, not the four shared cross-sections.
  for(const [[depth,radius],turn] of [[neck,-1],[toe,1]]) {
    const cap=new CircleGeometry(radius,sides,Math.PI/2).rotateX(turn*Math.PI/2).translate(0,-depth,0);
    addGeometry(mesh,cap,castLead,metal);
  }
}
