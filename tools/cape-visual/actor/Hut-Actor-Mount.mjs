// Fixed screen mount for the existing actor, not a bone/contact rewrite.
// Inputs are in the room painter's internal viewport pixels.
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const pt=(p)=>{if(!Array.isArray(p)||p.length<2||!p.slice(0,2).every(Number.isFinite))throw TypeError('Expected screen point');return p.slice(0,2);};
const oldLanding=[449,415], footEdge=16, pushFrom=520;
export function fitBrothMount({deskCorners,landing,along,maxScale=.25,minScale=.17,padding=1.5}){
 if(deskCorners?.length!==4||!(maxScale>=minScale&&minScale>0&&padding>=0))throw TypeError('A real desk quad and positive scale bounds are required');
 const q=deskCorners.map(pt),o=pt(landing),b=pt(along), dx=b[0]-o[0], slope=(b[1]-o[1])/dx;
 if(Math.abs(dx)<1e-5||!Number.isFinite(slope)||Math.abs(slope)>.60)throw Error('Desk direction cannot support this camera mount');
 const winding=Math.sign(q.reduce((s,[x,y],i)=>{const [u,v]=q[(i+1)%4];return s+x*v-y*u;},0));
 if(!winding||q.some((p,i)=>dist(p,q[(i+1)%4])<1e-5))throw Error('Degenerate desk projection');
 const sides=q.map(([x,y],i)=>{
  const c=q[(i+1)%4],k=dist([x,y],c);
  return {x,y,n:[-winding*(c[1]-y)/k,winding*(c[0]-x)/k]};
 });
 const nearest=([x,y])=>Math.min(...sides.map(e=>(x-e.x)*e.n[0]+(y-e.y)*e.n[1]));
 if(q.some(p=>nearest(p)<-1e-5))throw Error('Nonconvex desk projection cannot be mounted');
 if(nearest(o)<padding)throw Error('Bowl contact is outside the usable desktop');
 let scale=maxScale;
 for(const {x,y,n} of sides){
  const a=(o[0]-x)*n[0]+(o[1]-y)*n[1]-padding;
  for(const u of [-footEdge,pushFrom-oldLanding[0]+footEdge]){
   const c=u*(n[0]+slope*n[1]);if(c<0)scale=Math.min(scale,a/-c);
  }
 }
 if(scale<minScale)throw Error('This desk/camera cannot fit the original serving sweep without shrinking Amos too far');
 const trace=(x,y)=>[o[0]+scale*(x-oldLanding[0]),o[1]+scale*(y-oldLanding[1]+slope*(x-oldLanding[0]))];
 const support=[trace(oldLanding[0]-footEdge,415),trace(pushFrom+footEdge,415)];
 const minimumKerb=Math.min(...support.map(nearest));
 if(minimumKerb+1e-8<padding)throw Error('Support band escaped desk');
 return Object.freeze({scale,slope,landing:Object.freeze(o),supportBand:Object.freeze(support.map(Object.freeze)),
  desktop:Object.freeze(q.map(Object.freeze)),fixed:Object.freeze({
   setFoot:Object.freeze(trace(520,415)),serveFoot:Object.freeze(trace(449,415)),
   setLip:Object.freeze(trace(520,363)),serveLip:Object.freeze(trace(449,363)),
  }),minimumKerb,trace});
}
