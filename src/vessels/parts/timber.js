import { BufferAttribute, ExtrudeGeometry, Shape, Vector2 } from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * Sweep a closed timber section through a series of stations.
 * The section drawing supplies (x,y), t runs 0–1 from end to end.
 * frame(x,y,t) returns a point in hull metres and a linear-light vertex tint, and for aged stock its cut
 * (metres along the grain, board number + fraction across: see aged-timber.js).
 */
export function shapedTimber({section,steps,frame}) {
  const shape=new Shape(section.map(([x,y])=>new Vector2(x,y)));
  const geometry=new ExtrudeGeometry(shape,{depth:1,steps,bevelEnabled:false});
  const p=geometry.attributes.position;
  const colors=new BufferAttribute(new Float32Array(p.count*3),3), cuts=new BufferAttribute(new Float32Array(p.count*2),2);
  let sawn=false;
  for(let i=0;i<p.count;i++){
    const {point,tint,cut}=frame(p.getX(i),p.getY(i),p.getZ(i));
    p.setXYZ(i,...point);
    colors.setXYZ(i,...tint);
    if(cut){ cuts.setXY(i,...cut); sawn=true; }
  }
  geometry.setAttribute('color',colors);
  if(sawn)geometry.setAttribute('cut',cuts);
  // Crease after bending. A broad face follows the sheer continuously but
  // its light stops at the chamfer and never leaks onto the plank below.
  return toCreasedNormals(geometry,Math.PI/6);
}

/** A sawn beam centred on the origin. Width X, height Y, length Z and bevel in metres. */
export function bevelledBeam({width,height,length,bevel}) {
  const x=width/2-bevel,y=height/2-bevel,depth=length-2*bevel;
  const outline=new Shape();
  outline.moveTo(-x,-y);outline.lineTo(x,-y);outline.lineTo(x,y);outline.lineTo(-x,y);
  outline.closePath();
  return new ExtrudeGeometry(outline,{depth,bevelSegments:1,bevelSize:bevel,bevelThickness:bevel})
    .translate(0,0,-depth/2);
}
