import { M4, TAU, smooth } from '../core/math.js';
import { updateBuffer } from '../render/gpu.js';
import { vesselMesh } from './vessel-mesh.js';
import { vesselMaterial } from './materials.js';

// Keep the seated figure in the hull batch. Only its position and normal
// ranges change, once per rudder angle and body movement for all shadow, reflection and colour passes.
export function poseSeatedCrew({hull,crewSpan:[start,end],headSpan,crewPose,attach},mesh) {
  const rest=[hull.p,hull.n].map(a=>new Float32Array(a.slice(start*3,end*3)));
  const data=new Float32Array(rest[0].length), count=end-start;
  // Keep both boots on the sole. The knees take up the change in seat position.
  const knee=new Float32Array(count), spine=new Float32Array(count), nape=new Float32Array(count);
  const neck=attach['crew.neck'].at, hip=[neck[0],neck[1]-.60,neck[2]-.05], still=M4.ident(), origin=[0,0,0];
  for(let i=0;i<count;i++) {
    const y=rest[0][3*i+1];
    knee[i]=smooth(.7,.97,y);
    // The coat bends over the hips; the hand on the knee and the lap stay put.
    spine[i]=smooth(hip[1]+.06,neck[1]-.10,y);
    if(start+i>=headSpan[0] && start+i<headSpan[1]) nape[i]=smooth(neck[1]+.01,neck[1]+.10,y);
  }
  let current=0, version=0, body=crewPose(0);
  return function(rudder,motion) {
    const next=motion?.version ?? 0;
    if(current===rudder && version===next) return body;
    current=rudder; version=next;
    const pose=crewPose(rudder), head=motion?.head ?? still, torso=motion?.torso ?? still;
    const [h0,h1,h2,,h4,h5,h6,,h8,h9,h10]=head, [b0,b1,b2,,b4,b5,b6,,b8,b9,b10]=torso, [p0,p1,,,p4,p5]=pose;
    for(let j=0;j<2;j++){
      const from=rest[j], [nx,ny,nz]=j?origin:neck, [hx,hy,hz]=j?origin:hip, dx=j?0:pose[12], dy=j?0:pose[13];
      for(let i=0,n=0;n<count;i+=3,n++){
        let x=from[i], y=from[i+1], z=from[i+2];
        if(motion) {
          let w=nape[n];
          if(w) {
            const u=x-nx, v=y-ny, q=z-nz;
            x+=w*((h0-1)*u+h4*v+h8*q); y+=w*(h1*u+(h5-1)*v+h9*q); z+=w*(h2*u+h6*v+(h10-1)*q);
          }
          w=spine[n];
          if(w) {
            const u=x-hx, v=y-hy, q=z-hz;
            x+=w*((b0-1)*u+b4*v+b8*q); y+=w*(b1*u+(b5-1)*v+b9*q); z+=w*(b2*u+b6*v+(b10-1)*q);
          }
        }
        const weight=knee[n];
        data[i]=x+weight*((p0-1)*x+p4*y+dx);
        data[i+1]=y+weight*(p1*x+(p5-1)*y+dy);
        data[i+2]=z;
      }
      updateBuffer(mesh.buffers[j],data,data.length,0,start*3);
    }
    // The steering arm hangs from the moved shoulder.
    return body=motion ? M4.mul(pose,M4.mul(M4.trs(hip,0,0,0),M4.mul(torso,M4.trs(hip.map(n=>-n),0,0,0)))) : pose;
  };
}

// The hand and wrist are fixed to the tiller. Express the shoulder and the
// elbow's preferred bend in that same frame, then stream just the sleeve.
export function uploadTillerSleeve({shoulder, wrist, oilskin, upper, lower}, baseGeometry) {
  const rings = [[0,.066],[.08,.091],[.28,.096],[.48,.083],[.61,.079],[.68,.071],
    [.77,.080],[.92,.070],[1,.072],[1.14,.066],[1.20,.071],[1.32,.064],[1.58,.055],
    [1.69,.057],[1.77,.049],[1.82,.053],[1.87,.052],[1.88,.043],[2,.039]];
  const sides=14, size=sides*rings.length*3;
  const positions=new Float32Array(size), normals=new Float32Array(size), colors=new Float32Array(size);
  const first=baseGeometry.count, indices=Array.from({length:first},(_,i)=>i);
  const uv=new Float32Array(2*(first+size/3));
  uv.set(baseGeometry.cut ?? []);
  const ca=new Float32Array(sides), sa=new Float32Array(sides);
  for(let j=0;j<sides;j++){ca[j]=Math.cos(TAU*j/sides);sa[j]=Math.sin(TAU*j/sides);}
  for(let i=0;i<rings.length;i++) for(let j=0;j<sides;j++){
    const v=first+i*sides+j, next=first+i*sides+(j+1)%sides;
    if(i+1<rings.length) indices.push(v,next,next+sides,v,next+sides,v+sides);
    const tint=(rings[i][0]>1.85?.56:1)*(.94+.075*ca[j]+.04*Math.cos(i*1.65+j*.45));
    colors.set(oilskin.map(c=>c*tint), (v-first)*3);
    uv[v*2]=.077*(sa[j]+.38*ca[j]); uv[v*2+1]=.012+.323*rings[i][0];
  }
  const stream=(base, tail)=>{
    const data=new Float32Array(base.length+tail.length);
    data.set(base); data.set(tail,base.length);
    return data;
  };
  const mesh=vesselMesh([{loc:0,size:3,data:stream(baseGeometry.p,positions)},
    {loc:1,size:3,data:stream(baseGeometry.n,normals)},{loc:2,size:3,data:stream(baseGeometry.c,colors)},
    {loc:3,size:1,data:stream(baseGeometry.m,new Float32Array(size/3).fill(vesselMaterial.oilskin))},
    {loc:4,size:2,data:uv}],new Uint16Array(indices));
  const taper=rings.map((r,i)=>{
    const a=rings[Math.max(0,i-1)], b=rings[Math.min(i+1,rings.length-1)];
    return (b[1]-a[1])/((b[0]-a[0])*(r[0]<=1?upper:lower));
  });
  let posed=NaN, still=NaN;
  return {...mesh,count:indices.length,pose(angle,helm,crew,version=0){
    if(angle===posed && still===version) return;
    posed=angle; still=version;
    const [wx,wy,wz]=wrist;
    const arm=crew ? M4.xform(crew,shoulder) : shoulder;
    const x=arm[0]-helm[12], z=arm[2]-helm[14];
    const sx=helm[0]*x+helm[2]*z, sy=arm[1]-helm[13], sz=helm[8]*x+helm[10]*z;
    const dx=wx-sx, dy=wy-sy, dz=wz-sz, reach=Math.hypot(dx,dy,dz);
    const ax=dx/reach, ay=dy/reach, az=dz/reach;
    // The bent elbow points outboard and aft, clearing the fisher's back.
    const side=.36*helm[0]-helm[2], down=-.27, aft=.36*helm[8]-helm[10], dot=ax*side+ay*down+az*aft;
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
    updateBuffer(mesh.buffers[0],positions,size,0,first*3);
    updateBuffer(mesh.buffers[1],normals,size,0,first*3);
  }};
}
