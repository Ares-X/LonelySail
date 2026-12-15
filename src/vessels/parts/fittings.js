import { BufferAttribute, CatmullRomCurve3, CylinderGeometry, Quaternion, TubeGeometry, Vector3 } from 'three';
import { pearlCordMaterial } from '../materials.js';
import { addGeometry } from './to-mesh.js';

const axis=new Vector3(0,1,0);

/** Round stock on a named axis, with optional taper. Endpoints and radii in metres. */
export function roundStock({from,to,radius,tip=radius,sides=8,open=false}) {
  const start=new Vector3(...from),end=new Vector3(...to);
  const direction=end.clone().sub(start);
  const shape=new CylinderGeometry(tip,radius,direction.length(),sides,1,open);
  const centre=start.lerp(end,.5);
  return shape.applyQuaternion(new Quaternion().setFromUnitVectors(axis,direction.normalize()))
    .translate(centre.x,centre.y,centre.z);
}

/** Cord running along a fair curve through the given centres. Positions and radius in metres. */
export function layCord(mesh,{points,radius,segments,tone,sides=6}) {
  const path=new CatmullRomCurve3(points);
  const line=new TubeGeometry(path,segments,radius,sides);
  // The cord shader takes radial phase, longitudinal turns and hemp tone.
  const fibre=new BufferAttribute(new Float32Array(line.attributes.position.count*3),3);
  const turns=path.getLength()/(4*radius);
  for(let i=0;i<=segments;i++)for(let j=0;j<=sides;j++){
    fibre.setXYZ(i*(sides+1)+j,j/sides,turns*i/segments,tone);
  }
  line.setAttribute('color',fibre);
  addGeometry(mesh,line,[1,1,1],pearlCordMaterial);
}
