import { gl } from '../render/context.js';
import { TAU, smooth } from '../core/math.js';
import { makeVAO } from '../render/webgl.js';
import { vesselMaterial } from './materials.js';

// Two bones guide a continuous, creased sleeve. The shoulder lives in hull space;
// the wrist is bolted to the same moving tiller mesh as the hand.
export function uploadTillerSleeve({shoulder, wrist, oilskin}) {
  const rings = [[0,.066],[.08,.091],[.28,.096],[.48,.083],[.61,.079],[.68,.071],
    [.77,.080],[.92,.070],[1,.072],[1.14,.066],[1.20,.071],[1.32,.064],[1.58,.055],
    [1.69,.057],[1.77,.049],[1.82,.053],[1.87,.052],[1.88,.043],[2,.039]];
  const sides=14, size=sides*rings.length*3;
  const positions=new Float32Array(size), normals=new Float32Array(size), colors=new Float32Array(size);
  const materials=new Float32Array(size/3).fill(vesselMaterial.oilskin), uv=new Float32Array(2*size/3), indices=[];
  const ca=new Float32Array(sides), sa=new Float32Array(sides);
  for(let j=0;j<sides;j++){ca[j]=Math.cos(TAU*j/sides);sa[j]=Math.sin(TAU*j/sides);}
  for(let i=0;i<rings.length;i++) for(let j=0;j<sides;j++){
    const v=i*sides+j, next=i*sides+(j+1)%sides;
    if(i+1<rings.length) indices.push(v,next,next+sides,v,next+sides,v+sides);
    const tint=(rings[i][0]>1.85?.56:1)*(.94+.075*ca[j]+.04*Math.cos(i*1.65+j*.45));
    colors[v*3]=oilskin[0]*tint; colors[v*3+1]=oilskin[1]*tint; colors[v*3+2]=oilskin[2]*tint;
    uv[v*2]=.077*(sa[j]+.38*ca[j]); uv[v*2+1]=.012+.323*rings[i][0];
  }
  const mesh=makeVAO([{loc:0,size:3,data:positions,usage:gl.DYNAMIC_DRAW},
    {loc:1,size:3,data:normals,usage:gl.DYNAMIC_DRAW},{loc:2,size:3,data:colors},
    {loc:3,size:1,data:materials},{loc:4,size:2,data:uv}],new Uint16Array(indices));
  const upper=.337, lower=.310;
  const taper=rings.map((r,i)=>{
    const a=rings[Math.max(0,i-1)], b=rings[Math.min(i+1,rings.length-1)];
    return (b[1]-a[1])/((b[0]-a[0])*(r[0]<=1?upper:lower));
  });
  let posed=NaN;
  return {vao:mesh.vao,count:indices.length,pose(angle,helm){
    if(angle===posed) return;
    posed=angle;
    const wx=helm[12]+helm[0]*wrist[0]+helm[8]*wrist[2], wy=helm[13]+wrist[1];
    const wz=helm[14]+helm[2]*wrist[0]+helm[10]*wrist[2];
    const sx=shoulder[0], sy=shoulder[1], sz=shoulder[2];
    const dx=wx-sx, dy=wy-sy, dz=wz-sz, reach=Math.hypot(dx,dy,dz);
    const ax=dx/reach, ay=dy/reach, az=dz/reach;
    // The bent elbow points outboard and aft, clearing the fisher's back.
    const side=.36, down=-.27, aft=-1, dot=ax*side+ay*down+az*aft;
    let px=side-dot*ax, py=down-dot*ay, pz=aft-dot*az;
    const invPole=1/Math.hypot(px,py,pz);px*=invPole;py*=invPole;pz*=invPole;
    const along=(reach*reach+upper*upper-lower*lower)/(2*reach);
    const bend=Math.sqrt(Math.max(0,upper*upper-along*along));
    const ex=sx+ax*along+px*bend, ey=sy+ay*along+py*bend, ez=sz+az*along+pz*bend;
    const bx=ay*pz-az*py, by=az*px-ax*pz, bz=ax*py-ay*px;
    for(let i=0;i<rings.length;i++){
      const t=rings[i][0], radius=rings[i][1], f=Math.max(0,t-1), h=Math.min(t,1);
      const cx=sx+(ex-sx)*h+(wx-ex)*f, cy=sy+(ey-sy)*h+(wy-ey)*f, cz=sz+(ez-sz)*h+(wz-ez)*f;
      const mix=smooth(.78,1.22,t);
      let tx=(ex-sx)*(1-mix)/upper+(wx-ex)*mix/lower, ty=(ey-sy)*(1-mix)/upper+(wy-ey)*mix/lower;
      let tz=(ez-sz)*(1-mix)/upper+(wz-ez)*mix/lower;
      const inv=1/Math.hypot(tx,ty,tz); tx*=inv;ty*=inv;tz*=inv;
      const ux=ty*bz-tz*by, uy=tz*bx-tx*bz, uz=tx*by-ty*bx;
      const dr=taper[i], invN=1/Math.sqrt(1+dr*dr), wrinkle=.075*Math.sin(i*.69);
      for(let j=0;j<sides;j++){
        const k=3*(i*sides+j), nx=bx*ca[j]+ux*sa[j], ny=by*ca[j]+uy*sa[j], nz=bz*ca[j]+uz*sa[j];
        const drape=radius*(1-wrinkle*sa[j]);
        positions[k]=cx+nx*drape;positions[k+1]=cy+ny*drape;positions[k+2]=cz+nz*drape;
        normals[k]=(nx-dr*tx)*invN;normals[k+1]=(ny-dr*ty)*invN;normals[k+2]=(nz-dr*tz)*invN;
      }
    }
    gl.bindBuffer(gl.ARRAY_BUFFER,mesh.bufs[0]);gl.bufferSubData(gl.ARRAY_BUFFER,0,positions);
    gl.bindBuffer(gl.ARRAY_BUFFER,mesh.bufs[1]);gl.bufferSubData(gl.ARRAY_BUFFER,0,normals);
  }};
}
