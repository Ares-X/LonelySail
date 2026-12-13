// Cape diagnostic shore contract; coordinates in metres relative to the actual fixed quay.
// No world save/mission/asset loader, no browser input listener, no generated terrain.
// Existing owner gates anchoring and hull lifecycle. Do not substitute this module for it.
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const lerp=(a,b,t)=>a+(b-a)*t;
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const finite=p=>Number.isFinite(p?.x)&&Number.isFinite(p?.z);
const points=(x,z)=>({x,z});
const EPS=1e-9;
const STAIR_RISE=.165, originalTreads=10;
function containsPolygon(poly,x,z){
 let sign=0;
 for(let i=0;i<poly.length;i++){
  const a=poly[i],b=poly[(i+1)%poly.length],d=(b.x-a.x)*(z-a.z)-(b.z-a.z)*(x-a.x);
  if(Math.abs(d)<EPS)continue;
  if(sign && Math.sign(d)!==sign)return false;
  sign=Math.sign(d);
 }
 return true;
}
function nearestOf(path,x,z) {
 let near=null;
 for(let i=1;i<path.length;i++){
  const a=path[i-1],b=path[i],ax=b.x-a.x,az=b.z-a.z,l=ax*ax+az*az;
  if(l<=EPS)continue;
  const t=clamp(((x-a.x)*ax+(z-a.z)*az)/l,0,1);
  const d=Math.hypot(x-lerp(a.x,b.x,t),z-lerp(a.z,b.z,t));
  if(!near||near.d>d)near={d,a,b,t,i};
 }
 return near;
}
function lowShoulder(bed,land,limit,z,h){
 let x=land;
 while(x> -limit && bed(x,z)<h)x-=.20;
 const y0=bed(x+.20,z),y1=bed(x,z),rise=y1-y0;
 return rise>.001?x+.20*(1-clamp((h-y0)/rise,0,1)):x;
}
// From real buildHarbourWorks('cape') in #788 release. Extracted same
// measured-edge math; proof cross-checks actual stock triangles, not a new pier.
export function capeDeck({port,work,bed}) {
 const {halfWidth:w,halfLength:l,deck,gangway}=work;
 let land=-w;
 while(land>-gangway&&bed(land,0)<.12)land-=.25;
 if(land<=-gangway)throw Error('Cape dry shoulder not found');
 function corner(i,t){
  const z=-.095*i+(2*t-1)*(1.13-.023*i);
  return points(i===0?land:lowShoulder(bed,land,gangway,z,deck+STAIR_RISE*(i-1)-.21),z);
 }
 const solid=[];
 for(let i=0;i<originalTreads;i++){
  solid.push({centerA:corner(i,.5),centerB:corner(i+1,.5),y:deck+STAIR_RISE*i,
   poly:[corner(i,.09),corner(i+1,.09),corner(i+1,.91),corner(i,.91)]});
 }
 const top=corner(originalTreads,.5),first=points(w-.69,0);
 const exit={...top,y:bed(top.x,top.z)};
 const foot=(x,z)=>{
  if(x>=-w+.14 && x<=w-.15 && Math.abs(z)<=l-.14) {
   // The actual positive-Z winch/jib stands at (-1.32, 1.85). A short
   // path to the half-room bends around it; this does not move the mesh.
   if (Math.hypot(x+1.32,z-1.85)<.29) return null;
   return {y:deck,part:'dock'};
  }
  if(x>=land && x<-w+.15 && Math.abs(z)<=.81)return {y:deck,part:'gangway'};
  let y=-Infinity;
  for(const tread of solid)if(containsPolygon(tread.poly,x,z))y=Math.max(y,tread.y);
  return Number.isFinite(y)?{y,part:'stock-step'}:null;
 };
 return {origin:points(port.x+work.x,port.z+work.z),land,exit,first:{...first,y:deck},
  foot,treads:solid,gangway:{a:{x:-w,z:0,y:deck},b:{x:land,z:0,y:deck}},
  dimensions:{w,l,deck},berth:port};
}
const maxDockStep=.205; // 16.5cm true riser plus narrow tolerance for stock cap/shore fit.
export function capeSite({deck,bed,groundPath=[],house=null,halfWidth=.72}) {
 const base=deck.origin;
 const world=(u,v)=>points(base.x+u,base.z+v),local=(x,z)=>points(x-base.x,z-base.z);
 const path=groundPath.length?groundPath:[deck.exit];
 const face=house?{...house}:null;
 function toHouse(x,z) {
  if(!face)return null;
  const dx=x-face.x,dz=z-face.z;
  const cs=Math.cos(face.yaw),sn=Math.sin(face.yaw);
  return {u:dx*cs-dz*sn,v:dx*sn+dz*cs};
 }
 function foot(x,z,open=false){
  const u=toHouse(x,z);
  if(u) {
   const {u:a,v:b}=u;
   if(Math.abs(a)<face.width*.5+.19 && b>-.135 && b<face.depth+.19){
    // No ghost collision at the visual approach and offset reveal. A swaying
    // door blocks until the shared accepted opening state is true.
    if(b<.19)
     return open&&Math.abs(a)<face.doorHalf-.16?{part:'door',y:face.y}:null;
    if(Math.abs(a)>=face.width*.5-.19||b>=face.depth-.19)return null;
    const table=face.table;
    if(table&&a>=table.l-.17&&a<=table.r+.17&&b>=table.a-.17&&b<=table.b+.17)return null;
    return {part:'house',y:face.y};
   }
  }
  const stock=deck.foot(x,z);
  if(stock)return stock;
  const near=nearestOf(path,x,z);
  const h=bed(x,z);
  if(!near && Math.hypot(x-deck.exit.x,z-deck.exit.z)<=.26 && h>=.9)return {y:h,part:'dry-shoulder'};
  if(!near || near.d>halfWidth || h<.9)return null;
  // Use terrain as the walking reference. If later paving is added, both player
  // and mesh must read a shared authored tread value, never a flat offset.
  return {y:h,part:'dry-path'};
 }
 function step(from,dx,dz,open){
  const prev=foot(from.x,from.z,open);
  const tries=[points(from.x+dx,from.z+dz),points(from.x+dx,from.z),points(from.x,from.z+dz)];
  if(!prev)return from;
  for(const p of tries){
   const next=foot(p.x,p.z,open);
   if(next&&Math.abs(next.y-prev.y)<=maxDockStep)return {...p,...next};
  }
  return from;
 }
 function canReturn(from,transitionBusy=false) {
  return !transitionBusy && finite(from) && distance(from,deck.first)<=.90;
 }
 return {world,local,deck,route:path,house:face,foot,step,canReturn,id:'cape-shore',toHouse};
}
