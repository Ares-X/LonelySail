import { M4, TAU, lerp, mix3, scale3, smooth } from '../core/math.js';
import { updateBuffer } from '../render/gpu.js';
import { vesselMesh } from './vessel-mesh.js';
import { vesselMaterial } from './materials.js';
import { gather, mottle } from './parts/sculpt.js';
import { padCuts } from './parts/to-mesh.js';

const salt=[.300,.285,.250];

// The figure's triangles share most of their corners. Keep each corner once, at the start of his stretch of the hull.
// dealt lists the corner of each of his vertices in turn, so the hull's index list keeps its vertex ranges.
export function weldCrew({hull,crewSpan:[start,end],headSpan}) {
  padCuts(hull);
  const streams=[[hull.p,3],[hull.n,3],[hull.c,3],[hull.m,1],[hull.cut,2]], words=13, total=end-start;
  // Two corners are one when the graphics card would read the same numbers, and both turn with the head or neither does.
  const read=new Float32Array(total*words), bits=new Uint32Array(read.buffer);
  for(let i=0;i<total;i++) {
    let at=i*words;
    for(const [a,n] of streams) for(let k=0;k<n;k++) read[at++]=a[n*(start+i)+k]+0;
    read[at]=+(start+i>=headSpan[0] && start+i<headSpan[1]);
  }
  let room=1;
  while(room<2*total) room*=2;
  const dealt=new Uint32Array(total), head=[0,0], table=new Int32Array(room).fill(-1), first=new Uint32Array(total);
  let count=0;
  for(let i=0;i<total;i++) {
    const turn=headSpan.indexOf(start+i), at=i*words;
    if(turn>=0) head[turn]=start+count;
    let hash=0;
    for(let k=0;k<words;k++) hash=Math.imul(hash^bits[at+k],0x9e3779b1)^hash>>>15;
    for(let place=(hash^hash>>>13)&room-1;;place=place+1&room-1) {
      const slot=table[place];
      if(slot<0) {
        table[place]=count; first[count]=i; dealt[i]=start+count;
        for(const [a,n] of streams) for(let k=0;k<n;k++) a[n*(start+count)+k]=a[n*(start+i)+k];
        count++;
        break;
      }
      const other=first[slot]*words;
      let k=0;
      while(k<words && bits[at+k]===bits[other+k]) k++;
      if(k===words) { dealt[i]=start+slot; break; }
    }
  }
  return {start,dealt,end:start+count,head};
}

// Keep the seated figure in the hull batch. Only its position and normal
// ranges change, once per rudder angle and body movement for all shadow, reflection and colour passes.
export function poseSeatedCrew({hull,crewPose,attach},{start,end,head},mesh) {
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
    if(start+i>=head[0] && start+i<head[1]) nape[i]=smooth(neck[1]+.01,neck[1]+.10,y);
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
export function uploadTillerSleeve({shoulder, wrist, oilskin, rub, wool, upper, lower, pole=[.36,-.27,-1], soaked}, baseGeometry) {
  // Along the arm, 1 at the elbow and 2 at the wrist: cloth radius. A knitted cuff shows below 1.80.
  const cut=[[0,.066],[.08,.090],[.28,.095],[.61,.080],[.92,.073],[1.14,.070],[1.32,.065],[1.58,.057],[1.74,.051],[1.79,.052],[1.80,.044],[1.83,.046],[1.94,.040],[1.98,.039],[2,.030]];
  const rings=[];
  for(let i=1;i<cut.length;i++){ const [a,b]=[cut[i-1],cut[i]], n=Math.max(1,Math.round((b[0]-a[0])/.036)); for(let k=0;k<n;k++)rings.push([lerp(a[0],b[0],k/n),lerp(a[1],b[1],k/n)]); }
  rings.push(cut.at(-1));
  const sides=24, size=sides*rings.length*3;
  const positions=new Float32Array(size), normals=new Float32Array(size), colors=new Float32Array(size);
  const first=baseGeometry.count, indices=Array.from({length:first},(_,i)=>i);
  const uv=new Float32Array(2*(first+size/3));
  uv.set(baseGeometry.cut ?? []);
  const ca=new Float32Array(sides), sa=new Float32Array(sides);
  for(let j=0;j<sides;j++){ca[j]=Math.cos(TAU*j/sides);sa[j]=Math.sin(TAU*j/sides);}
  // The cloth crowds inside the elbow and rides up in rolls above the cuff.
  const folds=new Float32Array(sides*rings.length);
  const fold=(t,j)=>{
    if(t>1.795)return .0012*(j%2?1:-1);
    const inside=smooth(.1,.8,sa[j])*Math.exp(-(((t-1)/.26)**2)), wander=1.5*ca[j]+.8*Math.sin(2*TAU*j/sides+1), near=smooth(0,.12,t), slide=mottle(t*3,1.3*ca[j]+4,1.3*sa[j]+4);
    return near*(inside*(.017*gather(t*52+wander)-.004)+.0100*slide*gather(t*27+1.6*wander+5*slide)+.0060*smooth(1.2,1.6,t)*gather(t*48+wander)+.0055*gather(t*12-2*TAU*j/sides+3*slide));
  };
  for(let i=0;i<rings.length;i++) for(let j=0;j<sides;j++){
    const [t]=rings[i], lift=folds[i*sides+j]=fold(t,j);
    const v=first+i*sides+j, next=first+i*sides+(j+1)%sides;
    if(i+1<rings.length) indices.push(v,next,next+sides,v,next+sides,v+sides);
    const knit=t>1.795, spot=mottle(t*7,3*ca[j]+4,3*sa[j]+4);
    const bald=Math.exp(-(((t-1)/.13)**2))*smooth(.2,.9,-sa[j])*smooth(.3,.7,spot), brine=soaked ? 0 : .40*Math.exp(-(((t-1.70-.05*spot)/.022)**2));
    const cloth=mix3(mix3(oilskin,rub,Math.min(.65,.55*bald+22*Math.max(0,lift))),salt,brine);
    colors.set(scale3(knit?wool:cloth,knit?.88+.24*(j%2):(.76+.42*spot)*(1-.42*smooth(.002,-.006,lift))), (v-first)*3);
    uv[v*2]=.112*(sa[j]+.38*ca[j]); uv[v*2+1]=.02+.468*t;
  }
  const stream=(base, tail)=>{
    const data=new Float32Array(base.length+tail.length);
    data.set(base); data.set(tail,base.length);
    return data;
  };
  const mesh=vesselMesh([{loc:0,size:3,data:stream(baseGeometry.p,positions)},
    {loc:1,size:3,data:stream(baseGeometry.n,normals)},{loc:2,size:3,data:stream(baseGeometry.c,colors)},
    {loc:3,size:1,data:stream(baseGeometry.m,new Float32Array(size/3).fill(vesselMaterial.oilskin))},
    {loc:4,size:2,data:uv}],new Uint32Array(indices));
  let posed=NaN, still=NaN;
  return {...mesh,count:indices.length,pose(angle,helm,crew,version=0){
    if(angle===posed && still===version) return;
    posed=angle; still=version;
    const [wx,wy,wz]=wrist;
    const arm=crew ? M4.xform(crew,shoulder) : shoulder;
    // The shoulder and the way the elbow points, as the hand sees them.
    const x=arm[0]-helm[12], y=arm[1]-helm[13], z=arm[2]-helm[14];
    const sx=helm[0]*x+helm[1]*y+helm[2]*z, sy=helm[4]*x+helm[5]*y+helm[6]*z, sz=helm[8]*x+helm[9]*y+helm[10]*z;
    const dx=wx-sx, dy=wy-sy, dz=wz-sz, reach=Math.hypot(dx,dy,dz);
    const ax=dx/reach, ay=dy/reach, az=dz/reach;
    // The bent elbow points outboard and aft, clearing the fisher's back.
    const [outer,under,behind]=pole, side=outer*helm[0]+under*helm[1]+behind*helm[2], down=outer*helm[4]+under*helm[5]+behind*helm[6], aft=outer*helm[8]+under*helm[9]+behind*helm[10], dot=ax*side+ay*down+az*aft;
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
      for(let j=0;j<sides;j++){
        const k=3*(i*sides+j), nx=bx*ca[j]+ux*sa[j], ny=by*ca[j]+uy*sa[j], nz=bz*ca[j]+uz*sa[j];
        const drape=radius+folds[i*sides+j];
        positions[k]=cx+nx*drape;positions[k+1]=cy+ny*drape;positions[k+2]=cz+nz*drape;
      }
    }
    // Folds need the normals of the cloth as it lies.
    for(let i=0;i<rings.length;i++)for(let j=0;j<sides;j++){
      const above=3*(Math.min(i+1,rings.length-1)*sides+j), below=3*(Math.max(i-1,0)*sides+j), next=3*(i*sides+(j+1)%sides), prev=3*(i*sides+(j+sides-1)%sides), k=3*(i*sides+j);
      const ax=positions[next]-positions[prev], ay=positions[next+1]-positions[prev+1], az=positions[next+2]-positions[prev+2];
      const lx=positions[above]-positions[below], ly=positions[above+1]-positions[below+1], lz=positions[above+2]-positions[below+2];
      const x=ay*lz-az*ly, y=az*lx-ax*lz, z=ax*ly-ay*lx, inv=1/(Math.hypot(x,y,z)||1);
      normals[k]=x*inv;normals[k+1]=y*inv;normals[k+2]=z*inv;
    }
    updateBuffer(mesh.buffers[0],positions,size,0,first*3);
    updateBuffer(mesh.buffers[1],normals,size,0,first*3);
  }};
}
