import { CylinderGeometry, Matrix4, Vector3 } from 'three';
import { vesselMaterial } from '../materials.js';
import { addGeometry } from './to-mesh.js';

// Metres in the unloading stage's local frame. Its piles and deck are not part
// of the braces: those still follow the surveyed bed.
const collar={offset:.096,length:.064,radius:.258,sides:12};
const knee={heelY:.41,inset:.92,radius:.124,tip:.122,sides:4};
const bracing={heelY:.32,capGap:.03,radius:.106,sides:4};
const pin={projection:.118,radius:.052,sides:6,capped:true};

function addStock(mesh,{from,to,radius,tip=radius,sides,capped=false},tint,material) {
  const start=new Vector3(...from), end=new Vector3(...to);
  const axis=end.clone().sub(start), length=axis.length();
  axis.divideScalar(length);
  const seam=axis.clone().cross(Math.abs(axis.y)<.9?new Vector3(0,1,0):new Vector3(1,0,0)).normalize();
  const around=axis.clone().cross(seam);
  const shape=new CylinderGeometry(tip,radius,length,sides,1,!capped);
  // Keep the old first facet and radial side lighting, including the very
  // slight taper on a knee. End caps use the CylinderGeometry cap normals.
  const normal=shape.attributes.normal, ring=sides+1;
  for(let i=0;i<2*ring;i++){
    const angle=(i%ring)/sides*2*Math.PI;
    normal.setXYZ(i,Math.sin(angle),0,Math.cos(angle));
  }
  shape.applyMatrix4(new Matrix4().makeBasis(around,axis,seam).setPosition(start.lerp(end,.5)));
  addGeometry(mesh,shape,tint,material);
}

/** Open iron band fitted onto a pile head; positions and deck elevation are metres. */
export function addCapePileCollar(mesh,{x,z,deck,iron}) {
  const y=deck+collar.offset;
  addStock(mesh,{...collar,from:[x,y,z],to:[x,y+collar.length,z]},iron,vesselMaterial.forgedIron);
}

/** Short timber knee links a pile to the underside of a transverse cap. */
export function addCapePileKnee(mesh,{x,z,side,capUnderside,joist,timber}) {
  addStock(mesh,{...knee,from:[x,knee.heelY,z],to:[x-side*knee.inset,capUnderside,z]},joist,timber);
}

/** Alternating outside brace with its two original iron pins. */
export function addCapeCrossBrace(mesh,{x,side,fromZ,toZ,rises,capUnderside,joist,timber,iron}) {
  const high=capUnderside-bracing.capGap, low=bracing.heelY;
  const from=[x,rises?low:high,fromZ], to=[x,rises?high:low,toZ];
  addStock(mesh,{...bracing,from,to},joist,timber);
  for(const [px,y,z] of [from,to])
    addStock(mesh,{...pin,from:[px,y,z],to:[px+side*pin.projection,y,z]},iron,vesselMaterial.forgedIron);
}
