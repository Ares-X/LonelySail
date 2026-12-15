// Abner Shaw ("沈木"), #322 lower left. Authored cross sections and pigments;
// no image pixels, geometry, or locks from the Amos identity.
import {createRequire} from 'node:module';
import path from 'node:path';

export const sections=[
 [-48,1.0,4,3,-3],[-46,13,12,14,-3],[-41,24,22,25,-3],[-34,30,27,31,-2],
 [-25,32,31,35,-1.5],[-16,32.8,32,36,-.7],[-7,32.9,33,35,0],
 [1,32.2,32,34,.2],[9,32.2,32,32,.3],[17,30.7,29,30,.4],
 [24,30,28.4,28,.6],[32,28.4,27,25,.7],[39,24.1,27,19,1.0],
 [44,18.0,25.6,13,1.45],[47,12.0,23,9,1.7],[49,6.4,20,6,2.0],[50,1.1,15,3,2.1]
];
const cap=x=>Math.max(0,Math.min(1,x));
const gm=(x,y,w,h)=>Math.exp(-((x/w)**2+(y/h)**2));
const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*cap(t));
const sm=(l,h,v)=>{const t=cap((v-l)/(h-l));return t*t*(3-2*t);};
function section(y){
 const j=sections.findIndex(v=>v[0]>=y),a=sections[Math.max(0,j-1)],b=sections[j],t=(y-a[0])/(b[0]-a[0]||1);
 return a.slice(1).map((v,i)=>v+(b[i+1]-v)*t);
}
// Non-periodic sources of the swept clumps, against local head rotation.
const clumps=[[-2.62,2.2,.16,8.0],[-1.90,3.4,.16,7.0],[-1.38,1.7,.077,11],[-1.13,4.2,.19,7.1],[-.64,5.5,.23,15],[-.16,3.4,.15,11],[.14,2.2,.104,9],[.31,1.1,.057,8],[.69,4.0,.24,13],[1.37,2.5,.15,9],[1.67,1.7,.078,7],[2.31,2.6,.21,9]];
const turn=a=>Math.atan2(Math.sin(a),Math.cos(a));
function surface(y,phi){
 const [w,fr,back,cx]=section(Math.max(-48,Math.min(50,y)));
 const sin=Math.sin(phi),cos=Math.cos(phi),f=Math.max(0,cos);
 const ear=gm(cos+.025,y-7,.115,7.7);
 const swept=turn(phi+.012*(y+30)+.12*Math.sin(2.1*phi+.062*y));
 const hairline=-22.6+41*(1-f)+4.5*gm(phi+.42,0,.31,1)-13.1*ear+
   1.63*Math.sin(phi*6.4+y*.144)+2.55*Math.sin(phi*3.2+.5);
 const h=1-sm(hairline-.44,hairline+1.02,y);
 let lobes=0, fiber=0;
 for(const [x,height,width,length] of clumps){
  const u=turn(swept-x),v=y+32-.87*height,k=gm(u,v,width,length);
  lobes+=height*k;
  fiber+=k*(.56+.24*Math.sin(38*u-y*.42)+.14*Math.sin(27*u-y*.32+height*1.27))*height*.27;
 }
 const crown=h*(.9+lobes)*sm(-48,-40,y);
 const cheeks=2.7*gm(Math.abs(cx+(w+crown)*sin)-23,y-9.35,6.8,5.1);
 const x=cx+(w+crown+4.25*ear)*sin;
 const z=cos*(cos>=0?fr:back)+cos*crown+f*(
   9.75*gm(x-1.25,y-9.9,5.05,7.35)+4.1*gm(x-1.1,y+.25,4.5,12.0)
   +2.5*gm(x+3.0,y-13.8,2.2,2.8)+3.13*gm(x-5.1,y-13.2,2.4,3.3)
   -3.16*gm(Math.abs(x)-15.16,y+.1,7.4,5.1)+cheeks+
   2.2*gm(Math.abs(x)-16.4,y+7.0,8.4,4.35)
   +1.47*gm(Math.abs(x)-24.2,y-32.3,5.2,7.4)
   -1.18*gm(Math.abs(x)-(9.2+.24*(y-15)),y-22.2,1.95,7.6)
   +3.63*gm(x-.7,y-39.5,9.1,6.35));
 return {x,z,f,h,ear, fiber,swept,phi,cos};
}
function features(y,phi){
 const {x,z,f,h,ear,fiber,swept,cos}=surface(y,phi);
 const a=surface(y,phi-.009),b=surface(y,phi+.009),above=surface(y-.70,phi),below=surface(y+.70,phi);
 const dx=b.x-a.x,dz=b.z-a.z,nx=-dz,ny=(dz*(below.x-above.x)-dx*(below.z-above.z))/1.4,nz=dx;
 const incidence=(nx*-.55+ny*-.42+nz*.723)/(Math.hypot(nx,ny,nz)||1);
 const light=.5+.5*Math.cos(phi+.63);
 let c=mix(mix([91,61,54],[185,126,93],sm(.04,.78,light)),[219,162,114],sm(.52,1,light));
 c=mix(c,[135,75,59],f*.62*gm(Math.abs(x)-20,y-15,9,8)+.22*ear);
 c=mix(c,[106,71,57],f*.63*gm(Math.abs(x)-15.5,y-.2,8.5,7));
 c=mix(c,[148,88,62],f*.43*gm(Math.abs(x)-16.3,y-24.3,6.1,9.9));
 c=mix(c,[206,148,103],f*.49*gm(Math.abs(x)-22.4,y-9.2,7.4,2.95));
 c=mix(c,[153,104,77],f*.41*gm(Math.abs(x)-14.5,y-7.35,6.7,1.25));
 c=mix(c,[223,168,123],f*.60*gm(x-1.6,y-6.0,2.7,7.5));
 c=mix(c,[96,57,48],f*.73*gm(Math.abs(x)-4.7,y-16.2,2.5,1.15));
 for(const side of [-1,1]){
   const u=x-side*15.15,v=y+.42+side*u*.104,inside=1-(u/7.65)**2-(v/2.35)**2;
   const s=sm(.58,.89,f);
   c=mix(c,[51,33,27],s*sm(-.11,.29,inside));
   c=mix(c,[194,165,137],s*.88*sm(.045,.38,inside));
   c=mix(c,[66,49,29],s*sm(.04,.32,inside)*(1-sm(3.4,10,(u-1.2)**2+v*v)));
   c=mix(c,[25,20,16],s*gm(u-1.3,v,1.25,1.6));
   c=mix(c,[236,208,167],s*.66*gm(u-.68,v+.57,.66,.60));
   c=mix(c,[52,38,31],f*.95*gm(u,y+7.8+side*u*.145,8.4,1.83));
   c=mix(c,[124,74,55],f*.40*gm(u-side*6.7,y-4.4,4.8,1.1));
   c=mix(c,[195,135,95],f*.37*gm(u-side*7.6,y-9.2,3.2,1.35));
   c=mix(c,[113,72,56],f*.47*gm(u+side*.85,y-4.6,7.9,1.21));
 }
 const jaw=sm(14.3,21.0,y)*sm(20.5,28.2,Math.abs(x)+.79*(y-19))*sm(-.26,.75,cos);
 const moustache=.97*f*gm(x-.8,y-23.4-.028*(x-.8)**2,12.2,3.25);
 const chin=.84*f*gm(x-1.0,y-41.2,14.2,7.1);
 const whisker=.5+.26*Math.sin(2.37*x+1.73*y)+.15*Math.cos(3.6*x-1.26*y);
 c=mix(c,mix([52,43,40],[105,77,58],whisker),cap(jaw*(.66+whisker*.28)+moustache+chin));
 c=mix(c,[151,95,73],.68*f*gm(x-.95,y-30,9.8,2.2));
 c=mix(c,[74,40,38],.82*f*gm(x-.75,y-29.1-.0035*(x-.75)**2,10.2,.82));
 c=mix(c,[203,139,100],.51*f*gm(x-1.0,y-32.05,6.4,1.0));
 c=mix(c,[103,69,59],.53*ear*gm(cos,y-6.5,.038,5.9));
 // Pale worn edges sit on small, curved groups rather than a uniform shine.
 const mass=cap(.26+fiber*.31+.078*Math.sin(swept*26.9+y*.12)+.078*Math.sin(swept*39+y*.31));
 const hair=mix(mix([27,24,25],[82,65,56],mass),[130,106,89],.18*gm(swept+.72,y+29,.67,13)*cap(fiber));
 const grains=.70*Math.sin(2*x+y*.53)*Math.cos(y*1.71-z*.71);
 const strength=y<-46?0.0:1;
 const occlusion=(.91+.21*sm(-.16,.70,incidence))*strength+1-strength;
 c=c.map((v,i)=>v*occlusion+grains*(i===0?1:.66));
 c=mix(c,hair.map((v,i)=>v*(.92+.17*sm(-.18,.82,incidence))+i*.95),h);
 return {x,z,color:c};
}
export function abnerHead(root){
 const req=createRequire(path.join(root,'package.json'));
 const {pack,unpack}=req('./art/npc/lonelysail-actor/assets/amos/film/mesh.cjs');
 const vertices=[],count=[],palette=[],keys=new Map(),sides=120;
 for(let y=-48;y<=50;y++){
  count.push([sides,61]);
  for(let i=0;i<sides;i++){
   const phi=-Math.PI/2+i*Math.PI*2/sides,{x,z,color}=features(y,phi);
   const rgb=color.map(v=>2*Math.round(Math.max(0,Math.min(v,254))/2)),key=rgb.join(':');
   if(!keys.has(key)){keys.set(key,palette.length/3);palette.push(...rgb);}
   vertices.push(Math.round(64*x),y*64,Math.round(64*z),keys.get(key));
  }
 }
 const [positions,colors]=pack(vertices,count);
 if(!unpack(positions,colors,count).every((v,i)=>v===vertices[i]))throw Error('Abner head round-trip mismatch');
 const b=x=>Buffer.from(x).toString('base64');
 return {model:{count,palette:b(palette),positions:b(positions),colors:b(colors)},vertices:vertices.length/4,
   triangles:(count.length-1)*sides*2, reference:'f8957d22e38d7173d015eeba986ebb2db61b1840'};
}
