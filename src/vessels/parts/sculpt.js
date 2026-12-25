// Modelling in blended fields: rounded bones and hollows run into one another as flesh does, and cloth gathers where a limb bends.
import { TAU, add3, clamp, cross3, dot3, lerp, norm3, scale3, smooth } from '../../core/math.js';

/** A distance union that fillets over k metres. carve() cuts one field out of another with the same fillet. */
export const blend=(a,b,k)=>{ const h=Math.max(k-Math.abs(a-b),0)/k; return Math.min(a,b)-h*h*k*.25; };
export const carve=(a,b,k)=>-blend(-a,b,k);
// These two run hundreds of thousands of times for one figure: plain roots, no unpacking.
export function bone(x,y,z,shape) {
  const a=shape[0],b=shape[1],r0=shape[2],r1=shape[3] ?? r0;
  const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2],px=x-a[0],py=y-a[1],pz=z-a[2];
  const t=clamp((px*dx+py*dy+pz*dz)/(dx*dx+dy*dy+dz*dz||1),0,1);
  const u=px-t*dx,v=py-t*dy,w=pz-t*dz;
  return Math.sqrt(u*u+v*v+w*w)-lerp(r0,r1,t);
}
export function egg(x,y,z,c,r) {
  const u=(x-c[0])/r[0],v=(y-c[1])/r[1],w=(z-c[2])/r[2], k=Math.sqrt(u*u+v*v+w*w), a=u/r[0],b=v/r[1],d=w/r[2];
  return k<1e-6 ? -Math.min(...r) : k*(k-1)/Math.sqrt(a*a+b*b+d*d);
}

const lattice=(x,y,z)=>{ const v=Math.sin(x*127.1+y*311.7+z*74.7)*43758.5453; return v-Math.floor(v); };
/** Fixed value noise, 0–1, one draw per unit. */
export function mottle(x,y,z=0) {
  const i=Math.floor(x),j=Math.floor(y),k=Math.floor(z), u=smooth(0,1,x-i),v=smooth(0,1,y-j),w=smooth(0,1,z-k);
  const row=(b,c)=>lerp(lattice(i,b,c),lattice(i+1,b,c),u), sheet=c=>lerp(row(j,c),row(j+1,c),v);
  return lerp(sheet(k),sheet(k+1),w);
}

/** Naive surface nets over the box lo–hi. Normals come from the field itself. */
export function meshField(field,lo,hi,cell) {
  const [nx,ny,nz]=lo.map((v,i)=>Math.ceil((hi[i]-v)/cell)+1);
  const grid=new Float32Array(nx*ny*nz), at=(i,j,k)=>i+nx*(j+ny*k);
  // A block whose middle is further from the skin than its corners holds none of it.
  const span=4;
  for(let k0=0;k0<nz;k0+=span)for(let j0=0;j0<ny;j0+=span)for(let i0=0;i0<nx;i0+=span){
    const far=field(...[i0,j0,k0].map((q,d)=>lo[d]+(q+(span-1)/2)*cell)), empty=Math.abs(far)>span*cell;
    for(let k=k0;k<Math.min(nz,k0+span);k++)for(let j=j0;j<Math.min(ny,j0+span);j++)for(let i=i0;i<Math.min(nx,i0+span);i++)
      grid[at(i,j,k)]=empty?far:field(lo[0]+i*cell,lo[1]+j*cell,lo[2]+k*cell);
  }
  const slot=new Int32Array(nx*ny*nz).fill(-1), points=[], normals=[], faces=[];
  for(let k=0;k<nz-1;k++)for(let j=0;j<ny-1;j++)for(let i=0;i<nx-1;i++){
    const here=at(i,j,k), row=here+nx, sheet=here+nx*ny, inner=grid[here]>0;
    if(grid[here+1]>0===inner && grid[row]>0===inner && grid[row+1]>0===inner && grid[sheet]>0===inner && grid[sheet+1]>0===inner &&
      grid[sheet+nx]>0===inner && grid[sheet+nx+1]>0===inner)continue;
    const sum=[0,0,0]; let count=0;
    for(let a=0;a<8;a++)for(const bit of [1,2,4]){
      const b=a|bit;
      if(b===a)continue;
      const va=grid[at(i+(a&1),j+(a>>1&1),k+(a>>2))], vb=grid[at(i+(b&1),j+(b>>1&1),k+(b>>2))];
      if(va>0===vb>0)continue;
      const t=va/(va-vb);
      sum[0]+=lerp(a&1,b&1,t); sum[1]+=lerp(a>>1&1,b>>1&1,t); sum[2]+=lerp(a>>2,b>>2,t); count++;
    }
    slot[here]=points.length;
    const p=[i,j,k].map((q,d)=>lo[d]+(q+sum[d]/count)*cell), h=.0011, slope=[0,0,0];
    points.push(p);
    for(const way of [[1,-1,-1],[-1,-1,1],[-1,1,-1],[1,1,1]]){
      const d=field(...p.map((v,a)=>v+h*way[a]));
      for(let a=0;a<3;a++)slope[a]+=way[a]*d;
    }
    normals.push(norm3(slope));
  }
  for(let k=1;k<nz-1;k++)for(let j=1;j<ny-1;j++)for(let i=1;i<nx-1;i++){
    const inside=grid[at(i,j,k)]<=0;
    for(let axis=0;axis<3;axis++){
      const step=[0,0,0]; step[axis]=1;
      if(grid[at(i+step[0],j+step[1],k+step[2])]<=0===inside)continue;
      const u=(axis+1)%3,v=(axis+2)%3;
      const ring=[[0,0],[1,0],[1,1],[0,1]].map(([a,b])=>{ const q=[i,j,k]; q[u]-=a; q[v]-=b; return slot[at(...q)]; });
      faces.push(inside?ring:ring.reverse());
    }
  }
  return {points,normals,faces};
}

/** Lays a meshed field into a vessel mesh. frame maps a point, turn a direction; a mirrored frame turns the faces over. */
export function castField(mesh,{points,normals,faces},{frame,turn,shade,mat,mirrored=false}) {
  const p=points.map(frame), n=normals.map(turn), c=points.map((q,i)=>shade(q,normals[i]));
  for(const face of faces){
    const [a,b,d,e]=mirrored?[...face].reverse():face;
    mesh.tri(p[a],p[b],p[d],[c[a],c[b],c[d]],mat,[n[a],n[b],n[d]]);
    mesh.tri(p[a],p[d],p[e],[c[a],c[d],c[e]],mat,[n[a],n[d],n[e]]);
  }
}

const spline=(points,t)=>{
  const at=clamp(t,0,1)*(points.length-1), i=Math.min(points.length-2,Math.floor(at)), f=at-i;
  const [a,b,c,d]=[points[Math.max(0,i-1)],points[i],points[i+1],points[Math.min(points.length-1,i+2)]];
  return b.map((v,k)=>.5*(2*v+(c[k]-a[k])*f+(2*a[k]-5*v+4*c[k]-d[k])*f*f+(3*v-a[k]-3*c[k]+d[k])*f*f*f));
};

/**
 * A limb or a sleeve through [x,y,z,radius] stations, bent as one piece.
 * dress({t,s,a,out,crook}) returns [lift, colour]: t 0–1 and s metres along the limb, a the angle round it, out the
 * direction it faces, crook how far inside a bend it lies (negative on the outside of the elbow).
 */
export function limb(mesh,at,stations,{rings=24,sides=20,mat,dress,seed=[1,0,0]}) {
  const line=Array.from({length:rings+1},(_,i)=>spline(stations,i/rings)), P=[],C=[];
  let run=0,last=seed; const frames=line.map((p,i)=>{
    const a=line[Math.max(0,i-1)],b=line[Math.min(rings,i+1)], dir=norm3([b[0]-a[0],b[1]-a[1],b[2]-a[2]]);
    if(i)run+=Math.hypot(p[0]-a[0],p[1]-a[1],p[2]-a[2]);
    const side=norm3(add3(last,scale3(dir,-dot3(last,dir)))); last=side;
    return {p,dir,side,up:cross3(dir,side),run};
  });
  const bends=frames.map((f,i)=>{
    const a=frames[Math.max(0,i-2)],b=frames[Math.min(rings,i+2)], long=Math.max(.02,b.run-a.run);
    return [0,1,2].map(k=>(b.dir[k]-a.dir[k])/long);
  });
  for(let j=0;j<=sides;j++){
    const angle=TAU*(j%sides)/sides, c=Math.cos(angle), s=Math.sin(angle);
    const column=[], tones=[];
    for(const [i,f] of frames.entries()){
      const out=[0,1,2].map(k=>c*f.side[k]+s*f.up[k]);
      const [lift,colour]=dress({t:i/rings,s:f.run,a:angle,out,crook:dot3(out,bends[i])*f.p[3],p:f.p});
      column.push(at(...[0,1,2].map(k=>f.p[k]+out[k]*(f.p[3]+lift)))); tones.push(colour);
    }
    P.push(column); C.push(tones);
  }
  mesh.grid(P,C,mat);
  return frames;
}

/** Sharp-crested gathers: cloth folds stand narrow and leave broad valleys. Mean about zero. */
export const gather=x=>(.5+.5*Math.sin(x))**3.4-.28;
