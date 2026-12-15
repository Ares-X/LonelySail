// Eli: adult naturalist, working character candidate. The source
// #322 plate guides hair, face proportions and clothes; no raster input.
import {createRequire} from 'node:module';
import path from 'node:path';
export const skull=[
 [-55,1.6,2,3,-1],[-52,11,11,14,-1],[-46,20,20,25,-1.2],[-36,27,25,31,-1],
 [-24,29,28,33,-1.5],[-12,28,29,34,-.8],[-2,28,30,32,0],[8,28.5,30,30,.3],
 [16,26.5,28,28,1],[25,23,25,24,1.65],[34,19.2,24,19,1.6],[42,12,23,15,1.1],
 [47,7.7,22,10,1.3],[48,1.2,16,4,1.4],
];
const pupils=[[-13.9,-.65],[13.85,.38]];
const clamp=x=>Math.max(0,Math.min(1,x));
const smooth=(l,h,x)=>{const t=clamp((x-l)/(h-l));return t*t*(3-2*t)};
const g=(x,y,a,b)=>Math.exp(-((x/a)**2+(y/b)**2));
const mix=(a,b,t)=>a.map((x,i)=>x+(b[i]-x)*clamp(t));
const turn=a=>Math.atan2(Math.sin(a),Math.cos(a));
function curve(y){
 const j=Math.max(1,skull.findIndex(row=>row[0]>=y)),a=skull[j-1],b=skull[j],t=clamp((y-a[0])/(b[0]-a[0]));
 return a.slice(1).map((x,i)=>x+(b[i+1]-x)*t);
}
function depth(x,y,v,fr,back){
 return Math.abs(v)**1.02*(v<0?-back:fr)+Math.max(0,v)*(
  10.7*g(x-1.3,y-12,3.8,7.2)+4.4*g(x-.9,y+1.2,3.8,10.8)
  -2.2*g(Math.abs(x)-14,y-.6,6.4,4.5)-1.8*g(Math.abs(x)-19,y-20,5.6,6.8)
  +2.7*g(x-1.4,y-37,7.4,6.1));
}
function hair(theta,y,ear){
 const c=Math.max(0,Math.cos(theta)),r=turn(theta+.30);
 const w=.10*Math.sin(theta*3.1+y*.099)+.12*Math.cos(theta*2.39-y*.077);
 const sweep=10.7*r+Math.sin(r*2.22)*2.54+(y+32)*(.17+.084*Math.cos(r*1.87))+.55*Math.sin(4.8*r-y*.061);
 const crest=smooth(.07,.88,.43+.31*Math.cos(sweep)+.12*Math.cos(2.48*sweep)+w);
 const tip=5.15*g(r+.36,y+18,.30,14)+3.25*g(r-.70,y+15,.29,11);
 const line=-17.4+34*(1-c)-6.8*Math.abs(Math.sin(theta))+
  3.2*Math.sin(theta*2.4+.18)+3.6*Math.sin(theta*4.3+.59+y*.031)+tip-12*ear;
 const cover=1-smooth(line-.8,line+1.6,y);
 const mass=cover*(1.1+2.5*crest+3.1*g(r+.69,y+34,.27,9)+2.2*g(r-.83,y+28,.22,10))*smooth(-55,-45,y)*(1-.52*smooth(-25,-6,y));
 const drift=.14+.35*crest+.17*g(r+.48,y+27,1.14,14);
 const color=mix([22,23,28],[76,57,49],drift);
 return {mass,cover,color:mix(color,[115,89,68],.33*crest*g(r+.76,y+28,.75,17))};
}
function pigment(x,y,z,theta,h,ear){
 const front=Math.max(0,Math.cos(theta)),face=.46+.54*Math.cos(theta+.64);
 let c=mix(mix([65,58,67],[151,105,88],smooth(.07,.69,face)),[221,176,140],smooth(.39,1,face));
 c=mix(c,[165,93,80],.48*front*g(Math.abs(x)-18,y-11,6.9,8.3));
 c=mix(c,[89,63,64],.57*front*g(Math.abs(x)-14,y-5.2,8,6.1));
 c=mix(c,[234,196,154],.49*front*g(x-1.5,y-7.5,2.9,9.7));
 c=mix(c,[111,71,68],.60*front*g(Math.abs(x)-4.1,y-18.4,2.8,1.35));
 c=mix(c,[113,75,73],.46*front*g(Math.abs(x)-5.2,y-26.7,4.25,3.9));
 c=mix(c,[140,85,76],.60*front*g(x-1.1,y-29.3,7.8,2.2));
 c=mix(c,[70,45,47],.74*front*g(x-1.1,y-29.7,8,.79));
 c=mix(c,[200,147,119],.33*front*g(x-1.6,y-32,6.1,1.35));
 c=mix(c,[91,70,71],.28*front*g(x-1,y-35,8.8,2.6));
 c=mix(c,[95,78,75],.19*front*g(Math.abs(x)-10.6,y-37.1,8.1,9.7));
 for(const [px,py]of pupils){
  const u=x-px,v=y-py+.072*u,open=1-(u/7.7)**2-(v/2.65)**2;
  const show=smooth(.62,.88,front);
  c=mix(c,[64,48,51],.91*show*smooth(-.16,.30,open));
  c=mix(c,[174,158,142],show*smooth(.07,.42,open));
  c=mix(c,[70,60,49],show*smooth(.04,.29,open)*(1-smooth(2.4,8.3,(u-.7)**2+v*v)));
  c=mix(c,[23,24,27],.96*show*smooth(.06,.39,open)*(1-smooth(.85,3.4,(u-.65)**2+v*v)));
  c=mix(c,[211,187,158],.48*show*g(u+.1,v+.77,.69,.58));
  c=mix(c,[57,42,42],.89*front*g(u+.92,y+8.1+.083*u,7.2,1.40));
 }
 c=mix(c,[155,97,86],.70*ear);
 c=mix(c,[90,58,61],.54*ear*g(y-5,Math.cos(theta)-.018,5.9,.084));
 c=mix(c,h.color,h.cover);
 const brush=.8*Math.sin(x*1.26+y*.61)*Math.sin(z*1.45-y*.48);
 return c.map(v=>v+brush);
}

export function eliHead(root,{frames=true}={}){
 const req=createRequire(path.join(root,'package.json'));
 const {pack,unpack}=req('./art/npc/lonelysail-actor/assets/amos/film/mesh.cjs');
 const palette=[],known=new Map(),vertices=[],count=[];
 const paint=rgb=>{
  const c=rgb.map(v=>Math.min(255,Math.max(0,Math.round(v/3)*3))),key=c.join(',');
  if(!known.has(key)){known.set(key,palette.length/3);palette.push(...c);}
  return known.get(key);
 };
 const append=(x,y,z,c)=>vertices.push(Math.round(x*64),Math.round(y*64),Math.round(z*64),paint(c));
 for(let y=-55;y<=48;y++){
  const [w,fr,back,cx]=curve(y);
  for(let i=0;i<112;i++){
   const theta=-Math.PI/2+i*Math.PI/56,v=Math.cos(theta),s=Math.sin(theta);
   const ear=g(v-.037,y-5,.14,8),h=hair(theta,y,ear);
   const x=cx+(w+2.75*ear+h.mass)*s;
   const z=depth(x,y,v,fr,back)+v*h.mass;
   append(x,y,z,pigment(x,y,z,theta,h,ear));
  }
  count.push([112,57,0]);
 }
 const faceVertexCount=vertices.length/4,owner=[],contacts=[],templeClearance=[];
 const toMesh=(row,i)=>vertices.slice((row*112+(i+112)%112)*4,(row*112+(i+112)%112)*4+3).map(v=>v/64);
 const lerp=(p,q,t)=>p.map((v,i)=>v+(q[i]-v)*t);
 // Read the actual head triangles, including their diagonal split and
 // source packing quantization. No analytic sphere is used for fit.
 function rings(y,i){
  const row=Math.floor(y)+55,f=y-Math.floor(y);
  const [a,b,c,d]=[toMesh(row,i),toMesh(row,i+1),toMesh(row+1,i),toMesh(row+1,i+1)];
  return [lerp(a,c,f),lerp(b,c,f),lerp(b,d,f),f];
 }
 function faceZ(x,y){
  for(let i=0;i<56;i++){
   const [a,b,c]=rings(y,i);
   for(const [u,v]of [[a,b],[b,c]])if(x>=u[0]&&x<=v[0]&&v[0]-u[0]>1e-8)return lerp(u,v,(x-u[0])/(v[0]-u[0]))[2];
  }
  throw Error('Eli frame has no face under X/Y '+[x,y].join(','));
 }
 function earPoint(theta,y){
  const u=(theta+Math.PI/2)*56/Math.PI,j=Math.floor(u),p=u-j;
  const [a,b,c,f]=rings(y,j),f0=1-f;
  return p<=f0?lerp(a,b,p/f0):lerp(b,c,(p-f0)/f);
 }
 const wire=(name,ys,center,radii,shade=.8)=>{
  const start=vertices.length/4;
  for(const [i,y]of ys.entries()){
   const [x,z]=center(y,i),[w,h]=radii(y,i);
   for(let j=0;j<12;j++){
    const a=-Math.PI/2+j*Math.PI/6;
    const light=shade*(.22+.61*clamp(Math.cos(a+.75)));
    append(x+w*Math.sin(a),y,z+h*Math.cos(a),mix([32,24,25],[153,133,101],light));
   }
   count.push([12,7,i===0?1:0]);
  }
  owner.push({name,start,size:vertices.length/4-start});
 };
 if(frames){
  const rimX=([cx,cy],side,y)=>cx+side*9.86*Math.sqrt(Math.max(0,1-((y-cy)/7.55)**2));
  const frameZ=(x,y)=>faceZ(x,y)+1.55;
  for(const [index,[,cy]]of pupils.entries())for(const side of [-1,1]){
   const ys=Array.from({length:31},(_,i)=>cy-7.55+i*15.1/30);
   wire('rim-'+index+'-'+side,ys,y=>{
    const x=rimX(pupils[index],side,y);
    return [x,frameZ(x,y)];
   },()=>[.62,.63],.78);
  }
  for(const [index,side] of [[0,-1],[1,1]]){
   const eye=pupils[index],inner=-side,bridgeY=eye[1]-2.0,outerY=eye[1]-.85;
   const bridgeX=rimX(eye,inner,bridgeY),outerX=rimX(eye,side,outerY),outerZ=frameZ(outerX,outerY);
   wire('bridge-'+side,Array.from({length:10},(_,i)=>-4.75+(bridgeY+4.75)*i/9),(y,i)=>{
    const x=bridgeX*i/9;
    return [x,frameZ(x,y)];
   },()=>[.61,.64],.69);
   // The soft pad bends back from the inner rim to the actual side
   // of the nose. Its longitudinal edge meets the skin, not the eye.
   const padDepth=.68;
   const padRows=Array.from({length:13},(_,i)=>bridgeY+(3.10-bridgeY)*i/12);
   wire('nose-pad-'+side,padRows,(y,i)=>{
    const u=i/12,x=bridgeX+(side*4.78-bridgeX)*u;
    const offset=1.55+(.64-1.55)*u;
    const z=faceZ(x,y)+offset;
    if(i===12)contacts.push({id:'nose-pad-'+side,axis:'z',surface:[x,y,faceZ(x,y)],center:[x,y,z],edgeGap:offset-padDepth});
    return [x,z];
   },(_,i)=>[.48+.17*Math.sin(i*Math.PI/12),padDepth],.53);
   const meet=1.66,first=earPoint(side*1.42,meet),hookBase=[first[0]+side*.73,first[2]];
   const leg=Array.from({length:23},(_,i)=>{
    const u=i/22,v=u*u*(3-2*u),y=outerY+(meet-outerY)*u;
    const [x,z]=lerp([outerX,outerZ],hookBase,v);
    return {y,x,z};
   });
   const hook=Array.from({length:18},(_,i)=>{
    const u=(i+1)/18,y=meet+5.37*u;
    const surface=earPoint(side*(1.42+.39*u),y);
    const offset=.73-.14*u,radius=.63,center=[surface[0]+side*offset,y,surface[2]];
    if(i>=14)contacts.push({id:'ear-hook-'+side,axis:'x',surface,center,edgeGap:offset-radius});
    return {y,x:center[0],z:center[2]};
   });
   const arc=[...leg,...hook];
   templeClearance.push({id:'temple-'+side,minX:Math.min(...arc.map(v=>Math.abs(v.x)-.63)),
    start:[outerX,outerY,outerZ],end:[arc.at(-1).x,arc.at(-1).y,arc.at(-1).z]});
   wire('temple-hook-'+side,arc.map(v=>v.y),(_,i)=>[arc[i].x,arc[i].z],()=>[.63,.63],.64);
  }
 }
 let rimMin=Infinity,rimMax=-Infinity;
 for(const r of owner.filter(x=>x.name.startsWith('rim-'))){
  for(let i=r.start;i<r.start+r.size;i++){
   const [x,y,z]=vertices.slice(i*4,i*4+3).map(v=>v/64),gap=z-faceZ(x,y);
   rimMin=Math.min(rimMin,gap);rimMax=Math.max(rimMax,gap);
  }
 }
 const fitting={contacts,templeClearance,rimClearance:frames?[rimMin,rimMax]:null};
 const [positions,colors]=pack(vertices,count);
 if(!Array.from(unpack(positions,colors,count)).every((v,i)=>v===vertices[i]))throw Error('Eli packing drift');
 const b=x=>Buffer.from(x).toString('base64');
 return {model:{count,palette:b(palette),positions:b(positions),colors:b(colors),faceVertexCount},owner,vertices:vertices.length/4,
  faceVertexCount,fitting,triangles:count.reduce((sum,[n,,restart],row)=>sum+(row&&!restart?n+count[row-1][0]:0),0)};
}
