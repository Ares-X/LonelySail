// Hattie Lyle, #322 top right ("林婆"). The head & hair are locally
// authored; do not load raster portraits or an existing actor's geometry.
import {createRequire} from 'node:module';
import path from 'node:path';

const sections=[
 [-52,1.5,2,4,-1.6],[-50,13,11,15,-1.6],[-46,21,19,24,-.6],[-39,28,25,30,-.3],
 [-29,31,29,34,0],[-20,32.6,32,35,0],[-12,33.3,32,36,-.45],
 [-3,33.2,31.8,36,-.05],[5,33.4,30,34,.15],[14,34.4,30,31,.43],
 [21,33.1,29,29,.36],[29,30.4,27,26,.32],[36,24.7,26.6,20,.66],
 [42,17.6,25.0,16,.97],[47,10.4,22.3,9,1.14],[50,1.3,15.2,4,1.14]
];
const clamp=v=>Math.min(1,Math.max(0,v));
const mix=(a,b,t)=>a.map((x,i)=>x+(b[i]-x)*clamp(t));
const g=(x,y,w,h)=>Math.exp(-((x/w)**2+(y/h)**2));
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t);};
const fold=a=>Math.atan2(Math.sin(a),Math.cos(a));
function section(y){
 y=Math.max(-52,Math.min(50,y));
 const j=sections.findIndex(l=>l[0]>=y),a=sections[Math.max(0,j-1)],b=sections[j];
 return a.slice(1).map((n,i)=>n+(b[i+1]-n)*(y-a[0])/(b[0]-a[0]||1));
}
function hair(phi,y,c,ear){
 const wing=.78*Math.sin(phi*3.0+.034*y)+.28*Math.sin(phi*6.9-.044*y);
 const hairline=-24.8+46*(1-Math.max(c,0))+2.9*wing+4.45*g(phi+.4,0,.45,1)-16.3*ear;
 const cover=1-smooth(hairline-1.0,hairline+.45,y);
 const sweep=fold(phi+.19+.017*(y+31)+.21*Math.sin(phi*1.6+.049*y));
 const drift=sweep+.053*Math.sin(sweep*17.9+y*.105);
 const twist=.5+.21*Math.cos(drift*12.19+.97*Math.sin(drift*3.6-y*.11))+
  .12*Math.sin(drift*27.2+.031*y)+.081*Math.cos(drift*37.1-.12*y);
 const ribbons=[[-1.24,.103,15],[-.98,.08,11],[-.56,.134,18],[-.21,.088,18],[.46,.15,10],[.89,.095,20],[1.32,.109,19],[1.84,.10,11]];
 const gray=ribbons.reduce((n,[k,w,h])=>n+.68*g(fold(drift-k),y+29,w,h),0);
 const thread=.52+.32*Math.cos(drift*31+y*.1)+.13*Math.sin(drift*47+y*.17);
 const silver=clamp(.19+.44*gray+.21*twist+.29*g(Math.abs(phi)-1.25,y+15,.72,10)*thread);
 const paint=mix(mix([38,35,40],[95,86,86],twist),[154,144,133],silver);
 const bulk=cover*(.83+1.76*twist+1.59*g(drift+.42,y+31,.43,14)+.67*gray)*smooth(-52,-46,y);
 return {cover,paint,bulk};
}
function surface(y,phi){
 const [w,fr,ba,cx]=section(y),c=Math.cos(phi),s=Math.sin(phi),v=Math.max(0,c);
 const ear=g(c+.045,y-9.1,.11,7.5),helix=g(c+.074,y-8.1,.055,5.5),bowl=g(c+.037,y-10.1,.032,3.1);
 const h=hair(phi,y,c,ear);
 const x=cx+(w+h.bulk+4.17*ear+1.14*helix-.88*bowl)*s;
 const cheek=2.74*g(Math.abs(x)-22.3,y-11.25,6.75,5.9)+1.63*g(Math.abs(x)-21.1,y-29.4,6.8,5.1);
 const z=c*(c>0?fr:ba)+c*h.bulk+v*(
   3.69*g(x+.4,y-1.18,4.72,11.8)+8.61*g(x-1.2,y-11.6,4.7,7.1)
   +2.41*g(x+4.2,y-15.2,2.4,2.9)+2.24*g(x-5.8,y-14.5,2.4,2.8)
   -2.85*g(Math.abs(x)-15.35,y+.02,7.2,5.4)+cheek+1.73*g(Math.abs(x)-15.15,y+8.6,7.36,3.8)
   +.96*g(Math.abs(x)-15.2,y-5.24,7.6,1.61)-.81*g(Math.abs(x)-14.3,y-8.1,6.1,1.95)
   -.71*g(Math.abs(x)-18.6,y-10.45,6.76,2.22)
   -.87*g(Math.abs(x)-(9.64+.46*(y-18)),y-23.1,1.82,7.7)
   +1.71*g(x-1.2,y-38.3,11,7.2));
 return {x,z,v,c,ear,helix,bowl,h};
}
function point(y,phi){
 const a=surface(y,phi),u=surface(y,phi-.014),v=surface(y,phi+.014),b=surface(y-.65,phi),d=surface(y+.65,phi);
 const {x,z,v:f,ear,helix,bowl,h}=a;
 const dx=v.x-u.x,dz=v.z-u.z;
 const nx=-dz,ny=(dz*(d.x-b.x)-dx*(d.z-b.z))/1.3,nz=dx,len=Math.hypot(nx,ny,nz)||1;
 const normal=[nx/len,ny/len,nz/len];
 let c=mix([146,99,74],[209,159,117],.53+.27*f+.14*Math.cos(phi-.8));
 c=mix(c,[174,105,82],f*.37*g(Math.abs(x)-23,y-15,8.9,8.2));
 c=mix(c,[118,77,67],f*.43*g(Math.abs(x)-16.3,y-1.12,8.6,6.3));
 c=mix(c,[160,102,78],f*.38*g(Math.abs(x)-22.6,y-23.9,7.1,4.7));
 c=mix(c,[201,147,108],f*.40*g(Math.abs(x)-24.6,y-12.2,6.6,2.4));
 c=mix(c,[149,94,76],f*.29*g(Math.abs(x)-17.5,y-32.5,5.5,5.8));
 c=mix(c,[171,107,81],f*.69*g(Math.abs(x)-5.16,y-16.9,2.04,1.2));
 c=mix(c,[225,174,125],f*.40*g(x-1,y-9.3,3.1,8.4));
 for(const side of [-1,1]){
  const u=x-side*14.65,w=y+.74+side*u*.070;
  const inner=1-(u/7.2)**2-(w/1.82)**2,skin=smooth(.56,.88,f);
  c=mix(c,[66,44,40],.94*skin*smooth(-.25,.34,inner));
  c=mix(c,[170,148,119],.95*skin*smooth(.06,.59,inner));
  c=mix(c,[71,59,40],skin*g(u-side*.24,w,2.38,1.70));
  c=mix(c,[35,27,24],skin*g(u-side*.24,w,1.22,1.32));
  c=mix(c,[226,198,153],.52*skin*g(u-.5,w+.55,.59,.52));
  c=mix(c,[101,72,59],f*.77*g(u,y+7.45+side*u*.107,7.05,1.26));
  c=mix(c,[148,95,74],f*.44*g(u+side*1.1,y-4.93+side*u*.051,7.8,1.03));
  c=mix(c,[134,86,69],f*.29*g(side*u-8.4,y-2.30-(side*u-7)*.28,3.43,.63));
  c=mix(c,[142,94,75],f*.29*g(side*u-9.31,y+.09+(side*u-7)*.21,3.4,.74));
  c=mix(c,[204,146,106],f*.39*g(u+side*.7,y-5.55,7.3,.77));
  c=mix(c,[133,76,65],f*.29*g(x-side*(13.2+.28*(y-20)),y-26.1,1.81,6.2));
 }
 c=mix(c,[155,83,74],f*.69*g(x-1.05,y-29.2,9.9,2.0));
 c=mix(c,[100,49,48],.83*f*g(x-.72,y-29.43+.022*(x-.72)**2,10.6,.72));
 c=mix(c,[205,144,113],.57*f*g(x-.55,y-32.2,7.64,1.42));
 c=mix(c,[129,75,66],.35*f*g(x-.65,y-34.37,6.2,1.62));
 c=mix(c,[122,77,65],.56*bowl);
 c=mix(c,[190,129,92],.46*helix+.21*ear);
 c=mix(c,h.paint,h.cover);
 const grit=.72*Math.sin(1.07*x+.77*y)*Math.cos(z*1.65-y*.51);
 return {x,z,color:c.map((z,i)=>z+grit*(i===0?1:.78)),normal};
}
export function hattieHead(root){
 const req=createRequire(path.join(root,'package.json'));
 const {pack,unpack}=req('./art/npc/lonelysail-actor/assets/amos/film/mesh.cjs');
 const palette=[],known=new Map(),vertices=[],count=[],normals=[],B=112;
 const put=(x,y,z,c,n)=>{
  const rgb=c.map(x=>2*Math.round(Math.max(0,Math.min(x,254))/2)),key=rgb.join(',');
  if(!known.has(key)){known.set(key,palette.length/3);palette.push(...rgb);}
  vertices.push(Math.round(x*64),Math.round(y*64),Math.round(z*64),known.get(key));
  normals.push(...n.map(v=>Math.round(127+126*Math.min(1,Math.max(-1,v)))));
 };
 for(let y=-52;y<=50;y++){
  count.push([B,57,0]);
  for(let j=0;j<B;j++){
   const {x,z,color,normal}=point(y,(j/B)*2*Math.PI-Math.PI/2);
   put(x,y,z,color,normal);
  }
 }
 // Real separate rear knot, sewn to the back of the head. Its silhouette
 // comes from the same depth buffer, not a screen-space accessory.
 for(let i=0;i<=27;i++){
  const y=-48+2*i,t=(i-13.5)/13.5,r=Math.sqrt(Math.max(.002,1-t*t)),knot=48;
  count.push([knot,25,i===0?1:0]);
  for(let j=0;j<knot;j++){
   const a=j*2*Math.PI/knot-Math.PI/2,k=Math.sin(a),v=Math.cos(a);
   const curl=.55+.27*Math.sin(7.5*a+.144*y)+.12*Math.cos(13*a-.08*y);
   const x=-6.9+15.45*r*k,z=-34.6+12.7*r*v;
   const color=mix([43,37,42],[135,123,116],.29+.36*curl+.12*Math.sin(a*23.0-y*.287));
   put(x,y,z,color,[k*r,t,v*r]);
  }
 }
 const [positions,colors]=pack(vertices,count);
 if(!unpack(positions,colors,count).every((v,i)=>v===vertices[i]))throw Error('Hattie mesh packed values drifted');
 return {headVertices:vertices.length/4,triangles:count.reduce((n,row,i)=>n+(i&&!row[2]?row[0]+count[i-1][0]:0),0),
  model:{count,palette:Buffer.from(palette).toString('base64'),positions:Buffer.from(positions).toString('base64'),colors:Buffer.from(colors).toString('base64'),normals:Buffer.from(normals).toString('base64')},ref:'f8957d22e38d7173d015eeba986ebb2db61b1840'};
}
