import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {pack,unpack}=require('../amos/film/mesh.cjs');

// Author-space Y down, +Z to camera. Adult candidate made from measured
// landmarks on these editable rings, not from a transferred actor/bitmap.
export const profile=[
 [-55,2,6,2,0],[-52,15,16,17,0],[-46,25,22,29,-1],[-38,30,26,36,-1],
 [-25,33,29,39,-1],[-12,32,31,37,0],[0,30.5,32,34,0],[9,31,34,32,.1],
 [18,28.4,32,30,.2],[28,23,29,24,1],[36,18.5,26,18,1.2],[43,9.5,21,13,1.35],[45,1.5,11,1.2,.7]
];
export const eyes=[[-15.75,-.6],[14.6,0.4]];
const saturate=a=>Math.max(0,Math.min(1,a));
const blend=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*saturate(t));
const bump=(a,b,w,h)=>Math.exp(-((a/w)**2+(b/h)**2));
const step=(a,b,v)=>{const t=saturate((v-a)/(b-a));return t*t*(3-2*t)};
function section(y){
 const i=Math.max(1,profile.findIndex(p=>p[0]>=y));
 const [a,b]=[profile[i-1],profile[i]];
 return blend(a.slice(1),b.slice(1),(y-a[0])/(b[0]-a[0]));
}

function pigment(x,y,z,theta,volume){
 const front=saturate(Math.cos(theta)),s=Math.abs(Math.sin(theta)),turn=Math.cos(theta+.59);
 const faceDir=.48+.52*turn;
 let c=blend(blend([65,63,75],[135,84,73],step(.14,.61,faceDir)),[221,171,134],step(.41,1,faceDir));
 c=blend(c,[207,124,102],.51*front*bump(Math.abs(x)-20,y-12,10,8));
 c=blend(c,[77,62,69],.41*front*bump(Math.abs(x)-15,y+2,10,7));
 c=blend(c,[232,184,148],.6*front*bump(x-1,y-10,3.4,9.0));
 c=blend(c,[105,67,65],.55*front*bump(Math.abs(x)-4.4,y-17,3.7,1.4));
 c=blend(c,[182,113,100],.6*front*bump(x-1,y-29,9.6,2.5));
 c=blend(c,[83,48,53],.71*front*bump(x-1,y-29.5,10,.7));
 for(const [ex,ey] of eyes){
  const [u,v]=[x-ex,y-ey-.07*(x-ex)];
  const lim=1-(u/8.0)**2-(v/2.7)**2,show=step(.53,.86,front);
  c=blend(c,[63,47,51],.82*show*step(-.15,.35,lim));
  if(lim>.06&&show>.001){
   c=blend(c,[182,167,149],show*step(.04,.36,lim));
   c=blend(c,[68,69,59],show*(1-step(4.7,8.6,(u-1.15)**2+v*v)));
   c=blend(c,[33,35,37],.92*show*(1-step(1.1,4,(u-1.15)**2+v*v)));
   c=blend(c,[218,194,164],.51*show*bump(u+.1,v+.71,.61,.61));
  }
  c=blend(c,[70,45,46],.89*front*bump(u+1.2,y+7.7+u*.03,8.25,1.17));
 }
 if(volume&&lowerFaceMask(x,y)>0)c=lowerFacePigment(c,x,y,front,faceDir);
 const ear=bump(s-1,y-7,.12,8.4)*bump(Math.cos(theta)-.057,0,.145,1);
 c=blend(c,[168,111,93],.65*ear);
 c=blend(c,[84,58,62],.52*ear*bump(y-7,Math.cos(theta)-.042,5.4,.068));
 const hairline=-17.7+32*(1-front)-7*s-2.7*Math.sin(theta*3+.4)+3.1*Math.sin(theta*5+y*.035)-9*ear;
 const hair=1-step(hairline-1.4,hairline+2,y);
 const wave=.48+.28*Math.sin(15*theta+y*.248)+.12*Math.cos(24*theta+y*.30-x*.15);
 let h=blend([28,28,34],[89,67,63],.25*faceDir+.55*step(.4,.94,wave));
 h=blend(h,[128,96,76],.26*bump(x+14,y+33,7,11)*front);
 c=blend(c,h,hair);
 const grain=Math.sin(1.83*x+.9*y+.185*z)*Math.sin(1.12*x-1.4*y)*1.6;
 return c.map((v,i)=>v+grain*(i?.67:1));
}

// Artist-editable source-space shape. Restrict to the nose base and
// mouth/chin front; the brow, eyes, temples, skull and hair are untouched.
function lowerFaceMask(x,y){
 return (1-step(16,22,Math.abs(x-1)))*step(6,10,y)*(1-step(39,44,y));
}
function features(x,y){
 const u=x-1,s=Math.abs(u),cornerY=y-(29.65+(u>0?.27:-.29));
 return {
  wing:bump(s-4.8,y-14.0,2.41,2.65), alarFold:bump(s-7.75,y-15.1,1.54,3.2),
  nostril:bump(s-3.1,y-16.8,1.32,1.17), column:bump(s-1.8,y-21.6,1.06,3.05),
  upper:bump(s-3.3,y-27.8,3.0,1.47), lipSeam:bump(u,cornerY,9.1,.65),
  lower:bump(u,y-31.18,7.1,1.59), corners:bump(s-8.6,cornerY,1.42,1.32),
  labial:bump(u,y-34.0,6.6,1.66), chin:bump(u-.25,y-37.1,9.35,3.52),
 };
}
function lowerFaceDepth(x,y,front){
 const hold=lowerFaceMask(x,y)*front**.74;
 if(!hold)return 0;
 const f=features(x,y);
 return hold*(2.45*f.wing-.84*f.alarFold-.70*f.nostril+.83*f.column+
   1.02*f.upper-.40*f.lipSeam+1.45*f.lower-.74*f.corners-.94*f.labial+.87*f.chin);
}
function lowerFacePigment(c,x,y,front,dir){
 const f=features(x,y),w=lowerFaceMask(x,y)*front**.86;
 // Restrained material pigment follows the anatomical ridges. Polished
 // or chromatic values never cover the whole mouth or authoring view.
 const illuminated=.18+.82*dir;
 c=blend(c,[218,162,128],.25*w*f.wing*illuminated);
 c=blend(c,[118,76,67],w*(.13*f.alarFold+.29*f.nostril));
 c=blend(c,[214,161,132],.16*w*f.column*illuminated);
 c=blend(c,[160,100,94],.18*w*f.upper);
 c=blend(c,[87,50,55],w*(.17*f.lipSeam+.27*f.corners));
 c=blend(c,[201,137,116],.38*w*f.lower*illuminated);
 c=blend(c,[134,91,82],.25*w*f.labial);
 c=blend(c,[208,157,121],.31*w*f.chin*illuminated);
 return c;
}

export function tessHead({detail='stock'}={}){
 if(detail!=='stock'&&detail!=='lower-face-volume')throw Error('Unknown Tess head detail '+detail);
 const volume=detail==='lower-face-volume';
 const count=[],vertices=[],palette=[],known=new Map(),n=108;
 const at=c=>{
  const v=c.map(a=>Math.min(255,Math.max(0,Math.round(a/3)*3)));
  const key=v.join('.');
  if(!known.has(key)){known.set(key,palette.length/3);palette.push(...v);}
  return known.get(key);
 };
 for(let y=-55;y<=45;y++){
  const [width,front,back,cx]=section(y);
  for(let i=0;i<n;i++){
   const angle=-Math.PI/2+i/n*Math.PI*2,v=Math.cos(angle),s=Math.sin(angle);
   const x=cx+(width+2.8*bump(v-.055,y-6,.135,8))*s;
   const zBase=Math.abs(v)**1.08*(v<0?-back:front)+Math.max(0,v)*
       (9.3*bump(x-1,y-10.9,4.0,6.7)+3.15*bump(x-1,y-2,4.7,10.1)
          -3.0*bump(Math.abs(x)-15,y-.4,7,4.2)+2.3*bump(x-1,y-32,7,5.8));
   const z=zBase+(volume?lowerFaceDepth(x,y,Math.max(0,v)):0);
   // Existing surface grain stays tied to the original head, not a new noise pass.
   vertices.push(Math.round(x*64),y*64,Math.round(z*64),at(pigment(x,y,zBase,angle,volume)));
  }
  count.push([n,n/2+1,0]);
 }
 const [packed,colors]=pack(vertices,count);
 if(!Array.from(unpack(packed,colors,count)).every((v,i)=>v===vertices[i]))throw Error('Tess ring roundtrip changed');
 const b=a=>Buffer.from(a).toString('base64');
 return {mesh:{count,palette:b(palette),positions:b(packed),colors:b(colors)},stats:{vertices:vertices.length/4,triangles:(count.length-1)*n*2,colors:palette.length/3}};
}
