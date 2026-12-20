import {createRequire} from 'node:module';
import path from 'node:path';
// First independent sculpture for Maud; no raster input or other actor's face.
// Long narrow worn jaw, low nose bridge and broad porcelain-faded headcloth.
const sections=[
 [-54,1,1,2,.5],[-52,12,10,16,.0],[-48,22,18,23,-1],[-43,28,23,28,-2],
 [-34,31,28,32,-2],[-23,31.6,30,33.2,-1.8],[-14,31.2,30.4,34.7,-1.7],
 [-7,30.8,30.4,34,-1.1],[1,30.3,30.8,32.3,-.65],[10,29.5,29.5,31,-.44],
 [17,29.1,29,29,-.4],[24,27.8,26.2,24,-.3],[32,23.3,23.7,20,-.3],
 [39,17.3,21.6,13.6,-.32],[45,10.4,20,7.0,-.45],[48,1,15.6,2,-.7]
];
const cl=v=>Math.max(0,Math.min(1,v));
const mix=(a,b,t)=>a.map((x,i)=>x+(b[i]-x)*cl(t));
const s=(a,b,x)=>{const t=cl((x-a)/(b-a));return t*t*(3-2*t);};
const g=(x,y,a,b)=>Math.exp(-((x/a)**2+(y/b)**2));
function section(y){
 y=Math.max(-54,Math.min(48,y));
 const j=sections.findIndex(l=>l[0]>=y),a=sections[Math.max(0,j-1)],b=sections[j];
 return a.slice(1).map((n,i)=>n+(b[i+1]-n)*(y-a[0])/(b[0]-a[0]||1));
}
function surface(y,phi){
 const c=Math.cos(phi),si=Math.sin(phi),f=Math.max(c,0),[w,front,back,shift]=section(y);
 const far=Math.abs(phi),temple=g(c+.02,y-4,.14,7.3),helix=g(c-.024,y-1,.092,5.25);
 const clothLine=-32+31*(1-f)+2.7*Math.sin(2.2*phi)+1.4*Math.sin(phi*6);
 const hem=clothLine+5.7,cloth=1-s(hem-.55,hem+.55,y);
 const hair=(1-s(hem+2.2,hem+7+(c<.6?3:0),y))*(1-cloth);
 const wrap=.68+.17*Math.sin((y-clothLine)*.81+.47*phi)+.026*Math.cos(phi*15+y*.12);
 const over=cloth*(1.42+wrap*1.74)*s(-54,-45,y);
 const x=shift+si*(w+over+3.64*temple+1.49*helix);
 const ax=Math.abs(x);
 const z=c*(c>0?front:back)+c*over+f*(
  2.20*g(x+1,y+5.5,5.2,10.3)+9.25*g(x-1.45,y-12.5,5,7.2)+1.96*g(x+6.4,y-13,2.4,2.1)+2.23*g(x-6.2,y-13.6,2.6,2)-
  3.85*g(ax-16.3,y-.85,7.9,5.9)+2.87*g(ax-19,y+7.9,6.42,3.2)+3.34*g(ax-21.2,y-9.95,7.7,5.1)-
  1.58*g(ax-18.2,y-22.5,5.2,6)+.92*g(ax-19.1,y-26.2,6.5,5.2)+2.85*g(x+1.1,y-38.4,8.5,6.45));
 return {x,z,f,hem,cloth,hair,wrap,c,far,temple,helix};
}
function point(y,phi){
 const a=surface(y,phi),u=surface(y,phi-.014),v=surface(y,phi+.014),b=surface(y-.63,phi),d=surface(y+.63,phi);
 const {x,z,f,hem,cloth,hair,wrap,temple,helix}=a,ax=Math.abs(x),dx=v.x-u.x,dz=v.z-u.z;
 const nx=-dz,ny=(dz*(d.x-b.x)-dx*(d.z-b.z))/1.26,nz=dx,len=Math.hypot(nx,ny,nz)||1;
 let c=mix([130,89,76],[196,152,123],.50+.32*f+.11*Math.cos(phi+.18));
 c=mix(c,[194,128,106],.38*f*g(ax-22.6,y-13,6.3,6.0));
 c=mix(c,[116,81,75],.57*f*g(ax-15.9,y-.95,7.5,5.6));
 c=mix(c,[215,165,130],.48*f*g(ax-20.2,y-8.6,8.7,2.6));
 c=mix(c,[142,93,80],.43*f*g(ax-21,y-23.2,6.8,5.8));
 c=mix(c,[174,111,91],.60*f*g(ax-5.8,y-15.8,2.2,1.7));
 c=mix(c,[215,161,128],.39*f*g(x-.65,y-10.8,2.45,8.1));
 c=mix(c,[103,68,64],.43*f*g(ax-7.4,y-25,1.56,5.6));
 for(const i of [-1,1]){
  const u=x-15.3*i,v=y-1.03+i*u*.103,eye=1-(u/6.3)**2-(v/1.31)**2,skin=s(.55,.85,f);
  c=mix(c,[60,47,44],.93*skin*s(-.27,.35,eye));
  c=mix(c,[160,145,123],.90*skin*s(.08,.56,eye));
  c=mix(c,[68,61,48],.94*skin*g(u-.24*i,v,2.12,1.32));
  c=mix(c,[39,32,29],skin*g(u-.24*i,v,1.25,.89));
  c=mix(c,[208,191,145],.52*skin*g(u-.77,v+.53,.66,.47));
  c=mix(c,[109,94,83],.65*f*g(u+.42,y+6.75+i*u*.068,7.6,1.14));
  c=mix(c,[157,106,87],.62*f*g(u+.72*i,y-5.32+i*u*.075,7.5,1.10));
  c=mix(c,[130,87,78],.46*f*g(i*u-7.42,y-4.7-(i*u-4)*.41,3.4,1.22));
  c=mix(c,[125,84,80],.42*f*g(i*u-7.80,y-.43+(i*u-5.2)*.38,3.27,.83));
  c=mix(c,[149,96,80],.44*f*g(x-i*(10.6+.39*(y-20)),y-24.0,1.46,6.2));
 }
 c=mix(c,[157,100,93],.67*f*g(x+.40,y-29,8.6,1.53));
 c=mix(c,[87,54,53],.79*f*g(x+.16,y-29.83+.016*(x+.12)**2,9.9,.67));
 c=mix(c,[188,131,116],.58*f*g(x+.38,y-32.2,7.4,1.16));
 c=mix(c,[104,74,71],.31*f*g(x+.56,y-36,6.4,2.31));
 c=mix(c,[180,117,99],.38*helix+.28*temple);
 const strand=.5+.3*Math.cos(phi*25-.318*y)+.156*Math.sin(phi*53+y*.41);
 c=mix(c,mix([87,86,83],[178,170,149],.38+.55*strand),hair);
 // Only folds attached to the wrap's cut; no dot overlay on the face.
 const seam=g(y-hem+.69,0,.58,1),ribs=.57+.12*Math.cos(phi*18.9+(y-hem)*.15)+.05*Math.sin(phi*32-y*.242);
 c=mix(c,mix([78,87,85],[168,164,138],.36*wrap+.40*ribs+.14*seam),cloth);
 return [x,z,c,[nx/len,ny/len,nz/len]];
}
export function maudHead(root){
 const req=createRequire(path.join(root,'package.json'));
 const {pack,unpack}=req('./art/npc/lonelysail-actor/assets/amos/film/mesh.cjs');
 const P=[],index=new Map(),V=[],N=[],count=[],steps=112;
 for(let y=-54;y<=48;y++){
  count.push([steps,57,0]);
  for(let i=0;i<steps;i++){
   const [x,z,color,n]=point(y,i*2*Math.PI/steps-Math.PI/2);
   const rgb=color.map(v=>2*Math.round(Math.max(0,Math.min(254,v))/2)),key=rgb.join(',');
   if(!index.has(key)){index.set(key,P.length/3);P.push(...rgb);}
   V.push(Math.round(x*64),Math.round(y*64),Math.round(z*64),index.get(key));
   N.push(...n.map(v=>Math.round(127+126*Math.max(-1,Math.min(1,v)))));
  }
 }
 const [positions,colors]=pack(V,count);
 if(!unpack(positions,colors,count).every((v,i)=>v===V[i]))throw Error('Maud sculpt packing changed');
 return {vertices:V.length/4,triangles:(count.length-1)*steps*2,model:{count,palette:Buffer.from(P).toString('base64'),positions:Buffer.from(positions).toString('base64'),colors:Buffer.from(colors).toString('base64'),normals:Buffer.from(N).toString('base64')}};
}
