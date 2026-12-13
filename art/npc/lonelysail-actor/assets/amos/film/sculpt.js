import {unpack} from './mesh.cjs';
import {locks} from './locks.js';
import data from './head-geometry.json';
const bytes=s=>Uint8Array.from(atob(s),v=>v.charCodeAt(0));
const palette=bytes(data.palette);
const model=data.positions?unpack(bytes(data.positions),bytes(data.colors),data.count):new Int16Array(bytes(data.vertices).buffer),n=model.length/4;
const sideColors=data.side?new Uint16Array(bytes(data.side).buffer):null;
const rearColors=data.rear?new Uint16Array(bytes(data.rear).buffer):null;
const tris=[];
let base=0;
for(let j=0;j+1<data.count.length;j++){
  const [n1,f1]=data.count[j],[n2,f2]=data.count[j+1];
  if(data.count[j+1][2]){base+=n1;continue}
  // Stitch front-to-front and back-to-back. Never stretch a triangle across the head.
  function strip(k,l,a,b){
    let i=0,h=0;
    const u=()=>base+(i+k)%n1,v=()=>base+n1+(h+l)%n2;
    while(i<a||h<b){
      const x=u(),y=v();
      if(i<a&&(h===b||(i+1)*b<=(h+1)*a)){i++;tris.push(x,y,u())}
      else {h++;tris.push(x,y,v())}
    }
  }
  strip(0,0,f1-1,f2-1);
  strip(f1-1,f2-1,n1-f1+1,n2-f2+1);
  base+=n1;
}
const faces=(n>65535?Uint32Array:Uint16Array).from(tris);
const clamp=t=>Math.min(1,Math.max(0,t));
const radial=(x,y,a,b)=>Math.max(0,1-(x/a)**2-(y/b)**2)**2;
const size=320,px=2,mid=size/2;
const xx=new Float32Array(n),yy=new Float32Array(n),zz=new Float32Array(n);
const cr=new Float32Array(n),cg=new Float32Array(n),cb=new Float32Array(n);
const eye=new Float32Array(n),iris=new Float32Array(n),brow=new Float32Array(n),lip=new Float32Array(n);
const cheek=new Float32Array(n);
const pixels=new Uint8ClampedArray(size*size*4),depth=new Float32Array(size*size);
for(let i=0;i<n;i++){
 const x=model[i*4]/64,y=model[i*4+1]/64,z=model[i*4+2]/64;
 if(z<19)continue;
 const dx=Math.abs(x)-15.4;
 eye[i]=clamp((1-(dx/9.2)**2-(y/6)**2)*1.5);
 iris[i]=clamp(2.1*(1-(dx/6.4)**2-(y/4.65)**2));
 brow[i]=radial(dx,y+8,16,10);
 lip[i]=radial(x-2,y-36,22,10);
 cheek[i]=radial(dx,y-6,12,6);
}
let buffer,bitmap;
function fill(i,j,k,flat){
 const x=xx[i],y=yy[i],ax=xx[j]-x,ay=yy[j]-y,bx=xx[k]-x,by=yy[k]-y;
 const det=ax*by-bx*ay;
 if(Math.abs(det)<1e-6)return;
 const lo=Math.ceil(Math.min(x,xx[j],xx[k])),hi=Math.floor(Math.max(x,xx[j],xx[k]));
 const top=Math.ceil(Math.min(y,yy[j],yy[k])),bottom=Math.floor(Math.max(y,yy[j],yy[k]));
 const inv=1/det;
 for(let v=top;v<=bottom;v++){
   for(let u=lo;u<=hi;u++){
     const w1=((u-x)*by-(v-y)*bx)*inv,w2=((v-y)*ax-(u-x)*ay)*inv,w0=1-w1-w2;
     if(w0<-.0001||w1<-.0001||w2<-.0001)continue;
     const at=v*size+u,d=w0*zz[i]+w1*zz[j]+w2*zz[k];
     if(d<=depth[at])continue;
     depth[at]=d;
     const q=at*4;
     if(!flat){
       pixels[q]=w0*cr[i]+w1*cr[j]+w2*cr[k];
       pixels[q+1]=w0*cg[i]+w1*cg[j]+w2*cg[k];
       pixels[q+2]=w0*cb[i]+w1*cb[j]+w2*cb[k];
     }
     pixels[q+3]=255;
   }
 }
}
// Inspect the actual geometry under a neutral, raking key light.
function shadeShape(){
 for(let i=size+1;i<depth.length-size-1;i++){
   const d=depth[i];if(d===-200)continue;
   const slope=step=>{
     const a=depth[i-step],b=depth[i+step];
     return (a===-200?d:a)-(b===-200?d:b);
   };
   const x=slope(1),y=slope(size),inv=1/Math.sqrt(1+x*x+y*y);
   const key=clamp((.54-.67*x-.51*y)*inv);
   const amount=48+141*key+.45*d+22*(1-inv);
   const q=i*4;
   pixels[q]=amount;pixels[q+1]=.925*amount;pixels[q+2]=.83*amount;
 }
}
export function sculpt(p,x,y,s){
 if(!buffer){
  const c=document.createElement('canvas');c.width=c.height=size;
  buffer=c.getContext('2d');bitmap=new ImageData(pixels,size,size);
 }
 const yaw=s.modelYaw??(s.yaw<0?s.yaw*1.36:s.yaw*1.28);
 const sy=Math.sin(yaw),cy=Math.cos(yaw),roll=s.tilt;
 const blink=s.blink,slant=s.face.slant||0,subtle=1-s.snap,light=s.light?.power??.65;
 const pitch=s.pitch??(.12*subtle+.07*(s.lookRight||0)),sp=Math.sin(pitch),cp=Math.cos(pitch);
 const glanceX=(s.gaze+1.58)*.49,glanceY=(s.gazeY-.29)*.93;
 const heat=clamp((187-(s.lampY??67))/120);
 const smooth=(a,b)=>{const t=clamp((yaw-a)/(b-a));return t*t*(3-2*t)};
 const earBlend=sideColors?smooth(.045,.56)*(1-smooth(1.98,2.7)):0;
 const profile=sideColors?smooth(.47,1.46)*(1-smooth(1.86,2.78)):0;
 const back=rearColors?smooth(1.91,2.92):0;
 const sideFace=smooth(1.19,1.54);
 const ca=Math.cos(roll),sa=Math.sin(roll);
 for(let i=0;i<n;i++){
   const off=i*4,q=model[off+3]*3;
   let a=model[off]/64,b=model[off+1]/64,c=model[off+2]/64;
   let red=palette[q],green=palette[q+1],blue=palette[q+2];
   if(earBlend>0||profile>0){
     const edge=clamp((Math.abs(a)-23)/12);
     const j=3*sideColors[i];
     const temple=clamp((Math.abs(a)-28)/8)*clamp((32-c)/11);
     const u=Math.max(profile*(edge+(1-edge)*sideFace),temple*earBlend);
     red+=(palette[j]-red)*u;green+=(palette[j+1]-green)*u;blue+=(palette[j+2]-blue)*u;
   }
   if(back>0){
     const j=3*rearColors[i];
     red+=(palette[j]-red)*back;green+=(palette[j+1]-green)*back;blue+=(palette[j+2]-blue)*back;
   }
   if(eye[i]>0){
     const dy=b;
     const lid=eye[i]*blink;
     b+=iris[i]*(1-blink)*glanceY+lid*(.7-dy)*.85;
     a+=iris[i]*(1-blink)*glanceX;
     b+=dy*eye[i]*(s.face.alert-.36)*.34;
     // The lash line travels with the upper lid. The skin gathers above it.
     const fold=clamp((dy+5)/5),dark=clamp(lid*2)*clamp(1-Math.abs(dy)*.28);
     const skin=blink*eye[i]*clamp((-dy-.8)*.57);
     red+=skin*(118+32*fold-red);green+=skin*(62+16*fold-green);blue+=skin*(43+11*fold-blue);
     red+=dark*(49-red);green+=dark*(22-green);blue+=dark*(23-blue);
   }
   b-=brow[i]*(1.61*(s.face.alert-.36)+.88*subtle+slant*(a<0?1:-.55));
   b+=cheek[i]*(.62*(1-s.face.lower)-.28*blink);
   b+=lip[i]*((.91-s.face.press)*(.54*(b-36)+.74+.75*clamp((Math.abs(a)-4)/9)));
   // Rigid turn in head space with a pitch around the ear line.
   const side=a*cy+c*sy,dt=c*cy-a*sy;
   const up=b*cp+dt*sp,forward=dt*cp-b*sp;
   xx[i]=mid+(side*ca-up*sa)*px;
   yy[i]=mid+(side*sa+up*ca)*px;
   zz[i]=forward;
   const warm=(light-.62)*.21+(.06*heat-.05);
   const rim=clamp((side-17)/36)*clamp(yaw)*(1-back)*(.6+.45*light);
   const temple=clamp((-a-13)/24)*clamp(yaw);
   const lumen=.89+.105*heat+warm*clamp(.58-a/65)+rim*.21-temple*.08;
   cr[i]=red*lumen+16*rim;
   cg[i]=green*lumen+10*rim;
   cb[i]=blue*(lumen-.16*rim)+6*(1-heat);
 }
 depth.fill(-200);pixels.fill(0);
 for(let j=0;j<faces.length;j+=3)fill(faces[j],faces[j+1],faces[j+2],s.clay);
 if(s.clay)shadeShape();
 buffer.putImageData(bitmap,0,0);
 if(!s.clay){
   buffer.save();buffer.translate(mid,mid);buffer.scale(px,px);
   locks(buffer,yaw,pitch,roll,!!sideColors);
   buffer.restore();
 }
 p.save();p.imageSmoothingEnabled=false;
 p.drawImage(buffer.canvas,x-mid/px,y-mid/px,size/px,size/px);
 p.restore();
}
export const stats={vertices:n,triangles:faces.length/3,colors:palette.length/3};
