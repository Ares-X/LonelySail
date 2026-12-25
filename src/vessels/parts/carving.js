// Work of the ship carver: swept limbs, scrolls, mouldings bent round a corner, and one side mirrored to the other.
import { BufferAttribute } from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { TAU, add3, cross3, dot3, norm3, scale3 } from '../../core/math.js';
import { MeshGeometry } from '../mesh-geometry.js';
import { padCuts } from './to-mesh.js';

const minus=(a,b)=>a.map((v,i)=>v-b[i]);
const spline=(p,a,b,q,t)=>a.map((v,k)=>(2*v+(b[k]-p[k])*t+(2*p[k]-5*v+4*b[k]-q[k])*t*t+(3*v-p[k]-3*b[k]+q[k])*t*t*t)/2);

/** The course of a limb through rows of [x, y, z, half-width, half-height]: at(t) gives its centre, its size and the frame its width lies in. */
export function swept(rows,across=[1,0,0]) {
  const spans=rows.length-1, on=t=>{ const s=Math.min(1,Math.max(0,t))*spans, i=Math.min(spans-1,Math.floor(s)); return spline(rows[Math.max(0,i-1)],rows[i],rows[i+1],rows[Math.min(spans,i+2)],s-i); };
  return (t,step=.25/spans)=>{
    const [x,y,z,w,h]=on(t), along=norm3(minus(on(t+step).slice(0,3),on(t-step).slice(0,3)));
    const u=norm3(minus(across,scale3(along,dot3(across,along))));
    return {centre:[x,y,z],w:Math.max(w,.001),h:Math.max(h,.001),along,u,v:cross3(along,u)};
  };
}

/**
 * A limb of round section swept through such rows, its width along `across`.
 * tint(t,a) returns the vertex colour; t runs along the limb, a round it from `across`.
 */
export function loft(mesh,rows,{sides=10,steps=4,across=[1,0,0],material,tint,place=p=>p}) {
  const at=swept(rows,across), last=(rows.length-1)*steps, points=[],colors=[];
  for(let i=0;i<=last;i++){
    const {centre,w,h,u,v}=at(i/last,1/last), ring=j=>TAU*(j%sides)/sides;
    points.push(Array.from({length:sides+1},(_,j)=>place(add3(centre,add3(scale3(u,w*Math.cos(ring(j))),scale3(v,h*Math.sin(ring(j))))))));
    colors.push(Array.from({length:sides+1},(_,j)=>tint(i/last,ring(j))));
  }
  mesh.grid(points,colors,material,true);
  for(const [i,out] of [[0,-1],[last,1]]){
    const ring=points[i], centre=scale3(ring.slice(0,sides).reduce(add3),1/sides);
    for(let j=0;j<sides;j++)mesh.tri(centre,ring[out>0?j:j+1],ring[out>0?j+1:j],colors[i][j],material);
  }
}

/** Points of a scroll: a stem that curls up on itself. at is where it springs from, heading and hand its first direction and the way it turns. */
export function volute({at:[x,y],heading,hand,length,turns=1.35,tight=.78,steps=16}) {
  const points=[[x,y]];
  let a=heading;
  for(let i=1;i<=steps;i++){
    const t=i/steps, step=length*(1-tight*t)/(steps*(1-.5*tight));
    a+=hand*TAU*turns*(.35+1.3*t)/steps;
    points.push([points[i-1][0]+step*Math.cos(a),points[i-1][1]+step*Math.sin(a)]);
  }
  return points;
}

/** Move a finished geometry by a mapping of its points, and take its light again from the new shape. */
export function bent(geometry,map) {
  const p=geometry.attributes.position;
  for(let i=0;i<p.count;i++)p.setXYZ(i,...map(p.getX(i),p.getY(i),p.getZ(i)));
  geometry.deleteAttribute('normal');
  if(geometry.attributes.uv)geometry.deleteAttribute('uv');
  geometry.computeVertexNormals();
  return toCreasedNormals(geometry,Math.PI/6);
}

/** Give a plain geometry one history all over. */
export function finished(geometry,history) {
  const flat=geometry.index?geometry.toNonIndexed():geometry, colors=new Float32Array(flat.attributes.position.count*3);
  for(let i=0;i<colors.length;i+=3)colors.set(history,i);
  flat.setAttribute('color',new BufferAttribute(colors,3));
  return flat;
}

/** Build for starboard (x>0) and again for port. side is 1 or -1 and only names the boards: the port copy is reflected here. */
export function bothSides(mesh,build) {
  build(mesh,1);
  const port=new MeshGeometry();
  build(port,-1);
  const first=mesh.count, flip=i=>i%3===1?i+1:i%3===2?i-1:i;
  for(let i=0;i<port.count;i++){
    const j=3*flip(i);
    mesh.p.push(-port.p[j],port.p[j+1],port.p[j+2]);
    mesh.n.push(-port.n[j],port.n[j+1],port.n[j+2]);
    mesh.c.push(port.c[j],port.c[j+1],port.c[j+2]);
    mesh.m.push(port.m[flip(i)]);
  }
  if(port.cut){
    padCuts(mesh,first);
    padCuts(port);
    for(let i=0;i<port.count;i++)mesh.cut.push(port.cut[2*flip(i)],port.cut[2*flip(i)+1]);
  }
  for(const [a,b,...rest] of port.stays||[])mesh.stay([-a[0],a[1],a[2]],[-b[0],b[1],b[2]],...rest);
}
