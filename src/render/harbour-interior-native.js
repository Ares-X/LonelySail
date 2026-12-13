import { M4 } from '../core/math.js';
import { room, doorAngle, sceneKey, watchroomDoorOpenness, watchroomPlacement } from '../camping/watchroom.js';
import { MeshBuilder } from '../vessels/geometry.js';
import { Globe } from '../world/geography.js';
import { Waves } from '../world/waves.js';

const oak=[.198,.126,.077], tar=[.082,.079,.068], iron=[.11,.113,.102], brass=[.53,.30,.11];
const slate=[.16,.208,.218], bench=[.226,.144,.097], amber=[.87,.44,.155];
const damp=[.145,.154,.119], plaster=[.32,.309,.255];
const {halfWidth:w,depth:d,wall:t,doorHalf:h,doorHeight:dh,height,desk,rampLength:l,rampHalf:r}=room;
const tint=(c,s)=>c.map(v=>v*s);
function newRoomMesh(placement) {
  const b=new MeshBuilder(), door=new MeshBuilder();
  const box=(x0,y0,z0,x1,y1,z1,c=oak,finish=15)=>b.box(x0,y0,z0,x1,y1,z1,c,finish);
  const ledge=(x0,x1,z0,z1)=>box(x0,-.17,z0,x1,-.015,z1,tar);
  const rampY=z=>(placement.rampY-placement.y)*(-z/l);
  // Buildable native solids, no projection over a moving aperture. Every
  // planked surface is shared by the native main, reflection and sun caster.
  for (let i=0;i<14;i++) {
    const z0=d*i/14, z1=d*(i+1)/14-.008;
    box(-w,-.095,z0,w,0,z1,tint(oak,.77+.22*Math.sin(i*1.8)**2));
  }
  ledge(-w,w,0,t); ledge(-w,w,d-t,d);
  for (const x of [-w+.16,0,w-.16]) for (const z of [.19,1.86,d-.17]) {
    const y=placement.foundationY-placement.y;
    box(x-.094,y,z-.094,x+.094,-.086,z+.094,tar);
  }
  for (let i=0;i<12;i++) {
    const z0=-l+l*i/12,z1=-l+l*(i+1)/12-.008,y0=rampY(z0),y1=rampY(z1);
    const c=tint(oak,.72+.24*Math.cos(i*2.2)**2);
    b.quad([-r,y0,z0],[-r,y1,z1],[r,y1,z1],[r,y0,z0],c,15);
    b.quad([-r,y0-.08,z0],[r,y0-.08,z0],[r,y0,z0],[-r,y0,z0],tar,15);
    for (const side of [-1,1]) b.quad([side*r,y0,z0],[side*r,y1,z1],[side*r,y1-.08,z1],[side*r,y0-.08,z0],tar,15);
  }
  for (const x of [-r,r]) {
    for (const z of [-2.70,-1.38,-.14]) box(x-.044,rampY(z)-.10,z-.043,x+.044,rampY(z)+.80,z+.043,tar);
    b.cyl([x,rampY(-2.74)+.71,-2.74],[x,rampY(-.05)+.71,-.05],.043,.043,8,oak,15,true);
  }
  // Infill boards enclose the room. The front left aperture is genuinely
  // empty and separately framed, as is the window to its right.
  const fw=(x0,x1,y0,y1,i)=>box(x0+.004,y0,0,x1-.004,y1,t,tint(oak,.81+.22*Math.sin(i*1.3)**2));
  const window=[1.03,1.91,1.14,1.97];
  for (const [lo,hi] of [[-w,-h],[h,window[0]],[window[0],window[1]],[window[1],w],[-h,h]]) {
    const n=Math.max(1,Math.ceil((hi-lo)/.24));
    for (let i=0;i<n;i++) {
      const a=lo+(hi-lo)*i/n, c=lo+(hi-lo)*(i+1)/n;
      if (lo===-h) fw(a,c,dh,height,i);
      else if (lo===window[0]) {fw(a,c,0,window[2],i); fw(a,c,window[3],height,i+3);}
      else fw(a,c,0,height,i);
    }
  }
  for (const side of [-1,1]) for (let i=0;i<14;i++) {
    const z0=t+(d-t)*i/14,z1=t+(d-t)*(i+1)/14-.006;
    box(side<0?-w:w-t,0,z0,side<0?-w+t:w,height,z1,tint(oak,.71+.19*Math.sin(i)**2));
  }
  for (let i=0;i<19;i++) {
    const x0=-w+2*w*i/19,x1=-w+2*w*(i+1)/19-.006;
    box(x0,0,d-t,x1,height,d,tint(plaster,.70+.14*Math.sin(i)**2),0);
  }
  for (const x of [-w,w,-h,h]) box(x-.046,-.016,-.064,x+.046,(Math.abs(x)===h?dh+.065:height),.176,tar);
  box(-h-.055,dh,-.085,h+.055,dh+.095,.182,tar);
  const [x0,x1,y0,y1]=window;
  for (const x of [x0,x1,(x0+x1)*.5]) box(x-.036,y0,-.057,x+.036,y1,.128,tar);
  for (const y of [y0,y1,(y0+y1)*.5]) box(x0-.05,y-.032,-.06,x1+.05,y+.032,.134,tar);
  box(x0-.063,y0-.043,-.147,x1+.063,y0+.012,.19,damp);
  box(x0+.025,y0+.028,.109,x1-.025,y1-.033,.136,tint(slate,.67),0);
  for(const x of [-w,w]) box(x-.11,0,-.12,x+.11,.31,d+.07,damp,0);
  for(let i=0;i<15;i++) {
    const z0=-.27+(d+.54)*i/15,z1=-.27+(d+.54)*(i+1)/15-.008;
    const taper=x=>height+.36-.13*Math.abs(x);
    for(const [x0,x1] of [[-w-.22,0],[0,w+.22]]) {
      const a=[x0,taper(x0),z0], b0=[x1,taper(x1),z0], c=[x1,taper(x1),z1], e=[x0,taper(x0),z1];
      const tone=tint(slate,.79+.18*Math.sin(i*2.17)**2);
      b.quad(a,e,c,b0,tone,0); b.quad(a,b0,c,e,tone,0);
    }
  }
  // Raised ledger table, native lamp, low shelves and wall detail.
  const [dx0,dz0,dx1,dz1]=desk;
  for (const x of [dx0+.10,dx1-.10]) for (const z of [dz0+.09,dz1-.09])
    box(x-.041,0,z-.041,x+.041,.769,z+.041,tar);
  box(dx0,.74,dz0,dx1,.815,dz1,bench);
  box(-.27,.816,2.18,.21,.843,2.46,[.47,.38,.28],0);
  box(-.24,.844,2.21,.18,.851,2.43,[.69,.60,.43],0);
  const [lx,ly,lz]=room.lamp;
  b.cyl([lx,.817,lz],[lx,.878,lz],.092,.073,12,brass,2,true);
  b.cyl([lx,.878,lz],[lx,ly+.09,lz],.042,.034,10,amber,0,true);
  b.cyl([lx,ly+.079,lz],[lx,ly+.115,lz],.117,.061,12,brass,2,true);
  for (const y of [.52,1.02,1.52]) box(-2.16,y,3.43,-1.21,y+.052,3.64,tar);
  for (const x of [-2.12,-1.87,-1.46]) box(x,.576,3.46,x+.118,.706,3.58,bench);
  for (let i=0;i<7;i++) {
    const x0=2*h*i/7+.006, x1=2*h*(i+1)/7-.005;
    door.box(x0,.016,-room.doorThickness*.5,x1,dh-.021,room.doorThickness*.5,
      tint(bench,.76+.21*Math.sin(i*1.12)**2),15);
  }
  for (const y of [.32,1.82]) {
    door.box(.033,y-.035,-.047,2*h-.035,y+.035,.048,tar,15);
    door.box(-.024,y-.028,-.063,.21,y+.028,-.048,iron,2);
  }
  door.cyl([.92,1.04,-.071],[.92,1.04,.077],.033,.033,8,brass,2,true);
  return [b.build(),door.build()];
}

let meshes;
const warm=[1,.59,.25], none=[0,0,0,0];
function collectWatchroom(eye,objects) {
  const a=watchroomPlacement();
  if (!a) return;
  const x=Globe.dx(a.x-Waves.originX),z=a.z-Waves.originZ;
  if (Math.hypot(x-eye[0],z-eye[2])>145) return;
  meshes??=newRoomMesh(a);
  const model=M4.trs([x,a.y,z],a.heading,0,0);
  const openness=watchroomDoorOpenness();
  const hinge=M4.mul(model,M4.trs([-h,0,0],doorAngle(openness),0,0));
  const light={colour:warm,lamp:M4.xform(model,room.lamp),intensity:1.03,secondLamp:none};
  objects.push({key:sceneKey,name:'风剪松岛 · 值班室（试验）',model,mesh:meshes[0],light},
    {key:sceneKey+'-door',name:'值班室木门',model:hinge,mesh:meshes[1],light,shadowRevision:openness+1});
}

export { collectWatchroom };
