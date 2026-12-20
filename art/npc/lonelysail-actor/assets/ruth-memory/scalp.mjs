import {createRequire} from 'node:module';
import {sections,eyeTargets,seam} from './likeness.mjs';
const require=createRequire(import.meta.url);
const {pack,unpack}=require('../amos/film/mesh.cjs');
const c=(t)=>Math.max(0,Math.min(1,t));
const blend=(a,b,x)=>a.map((v,i)=>v+(b[i]-v)*c(x));
const b=(a,d,x)=>{const t=c((x-a)/(d-a));return t*t*(3-2*t);};
const G=(x,y,sx,sy)=>Math.exp(-((x/sx)**2+(y/sy)**2));
export const rings=120;
function cross(y){
 const i=Math.min(sections.length-2,sections.findIndex(s=>s[0]>=y)-1);
 const a=sections[Math.max(0,i)],d=sections[Math.max(0,i)+1];
 const u=(y-a[0])/(d[0]-a[0]);
 return a.slice(1).map((v,j)=>v+(d[j+1]-v)*u);
}
function pigments(x,y,forward,theta){
 const side=Math.abs(Math.sin(theta)),f=c(forward);
 const cool=[80,58,64],burnt=[111,72,57],base=[192,135,105],light=[229,176,132];
 const diffuse=(Math.cos(theta+.43)*.52+.48)*(.90+.10*Math.cos((y+9)/34));
 let skin=blend(blend(cool,burnt,b(.01,.35,diffuse)),blend(base,light,b(.53,.98,diffuse)),b(.29,.73,diffuse));
 skin=blend(skin,[200,115,99],.31*f*G(Math.abs(x)-22,y-13,10,11));
 skin=blend(skin,[161,92,74],.27*f*G(x-2,y-14,8,8));
 skin=blend(skin,[100,78,70],.46*f*G(Math.abs(x)-13,y+5,10,7));
 skin=blend(skin,[234,181,145],.62*f*G(x-2,y-9,3.6,9));
 skin=blend(skin,[95,54,53],.53*f*G(Math.abs(x)-4,y-16,3.2,1.4));
 skin=blend(skin,[191,107,99],.74*f*G(x,y-seam.mouthY,10.2,2.8));
 skin=blend(skin,[79,48,50],.77*f*G(x,y-seam.mouthY+.35,10.4,.61));
 skin=blend(skin,[219,151,127],.45*f*G(x,y-28,7.7,1.1));
 for(const [X,Y] of eyeTargets){
  const dx=x-X,dy=y-Y+.038*dx, opening=1-(dx/8.3)**2-(dy/3.4)**2;
  if(f>.40){
   skin=blend(skin,[56,38,41],.83*b(0,.43,opening+.12)*b(.49,.79,f));
   if(opening>.07){
     const sclera=blend([122,102,103],[197,177,157],b(.1,1,opening));
     skin=blend(skin,sclera, b(.04,.29,opening)*b(.5,.83,f));
     const iris=(dx-.85)**2+dy**2;
     skin=blend(skin,[83,71,54],(1-b(8,12,iris))*.98);
     skin=blend(skin,[30,27,28],(1-b(1.6,4.3,iris))*.94);
     skin=blend(skin,[226,201,171],.73*G(dx+.88,dy+.94,.63,.58));
   }
   skin=blend(skin,[40,29,33],.83*f*G(dx,dy+2.62-(dx/8.3)**2*1.31,8.45,.83));
   skin=blend(skin,[61,42,43],.82*f*G(dx-.35,y-seam.browY+.065*dx+1.6*(1-(dx/10)**2),9.9,1.15));
  }
 }
 // The crown, an open temple and an independent nape are real pigments on
 // the rotating surface. No beard or adult texture from the base module.
 const ear=G(side-1,y-6,.18,8.1)*G(forward-.04,0,.22,1);
 skin=blend(skin,[191,117,98],.58*ear);
 skin=blend(skin,[103,65,64],.74*ear*G(y-7,forward-.029,4.25,.071));
 const back=b(-.3,-.93,forward);
 const breaks=back*(3.1*Math.sin(theta*15+.25)+1.7*Math.sin(theta*27+.4));
 const hairLine=-22.4+9.0*side+(1-f)*34.0+3.9*Math.sin(theta*2+.55)
     +back*(7.0+breaks)-7.8*G(side-1,y-7,.11,8.5)*G(forward-.02,0,.18,1);
 const hair=1-b(hairLine-1.6,hairLine+1.5,y);
 const sweep=.48+.30*Math.sin(theta*13.5-y*.185)+.12*Math.sin(theta*24.4+y*.28);
 const strand=b(.56,.95,sweep)*b(.09,.88,diffuse);
 const hairColor=blend(blend([32,28,34],[81,55,46],.38+.48*diffuse),[123,82,60],strand*.75);
 const sep=Math.abs(x-(-8+.28*(y+31)));
 const part=.32*G(sep,y+36,1.35,12)*f*hair;
 const grain=(Math.sin(x*2.193+y*1.27)*Math.cos(x*.855-y*1.92))*1.5;
 return blend(blend(skin,hairColor,hair),[169,111,77],part).map((v,i)=>v+grain*(i?.62:1));
}
export function createRuthHead(){
 const pos=[],counts=[],d=[],palette=[],colors=new Map();
 function index(rgb){
  const a=rgb.map(v=>Math.max(0,Math.min(255,Math.round(v/3)*3)));const k=a.join(',');
  if(!colors.has(k)){colors.set(k,palette.length/3);palette.push(...a);}
  return colors.get(k);
 }
 for(let y=-55;y<=42;y++){
  const [width,front,back,centre]=cross(y);
  for(let j=0;j<rings;j++){
   const th=-Math.PI/2+j*Math.PI*2/rings,F=Math.max(0,Math.cos(th)),Z=Math.cos(th);
   const side=Math.sin(th);
   const ear=G(Math.cos(th)-.017,y-6.4,.135,7.1);
   const x=centre+width*side+side*3.45*ear;
   const z=(front*F-back*Math.min(0,Z))*Math.abs(Z)
     +F*(5.7*G(x-.35,y-seam.noseY,4.6,6.5)+2.8*G(x,y-5,5,10)
       -2.1*G(Math.abs(x)-15.4,y+.25,7.7,4.9)+1.3*G(x,y-26,7.2,4.1));
   pos.push(Math.round(x*64),y*64,Math.round(z*64),index(pigments(x,y,F,th)));
   d.push([x,y,z]);
  }
  counts.push([rings,rings/2+1,0]);
 }
 const [coords,bands]=pack(pos,counts);
 if(!Array.from(unpack(coords,bands,counts)).every((v,i)=>v===pos[i]))throw new Error('Ruth head mesh round-trip changed a point');
 const b64=a=>Buffer.from(a).toString('base64');
 return {data:{count:counts,palette:b64(palette),positions:b64(coords),colors:b64(bands)},stats:{vertices:d.length,triangleCount:2*rings*(counts.length-1),colorCount:palette.length/3},bounds:{x:[Math.min(...d.map(v=>v[0])),Math.max(...d.map(v=>v[0]))],y:[-55,42]}};
}
