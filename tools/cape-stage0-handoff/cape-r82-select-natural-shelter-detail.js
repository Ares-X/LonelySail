// Independent opt-in prototype, never changes the original R81 game route.
// Drop every other *interior across-slope row* only. Preserve each authored
// side-edge knot (with transition triangles), roof and sewn skirt boundaries,
// all 28 length intervals, 6mm closed shell and source P/N/UV at retained knots.
const SIDE=29, ROWS=24, SURFACE=SIDE*ROWS, PANEL=2*SURFACE;
const TOP_ROWS=18, HEM_ROWS=4, FACE_PER_ROW=28*2;
const SKIN_FACES=(TOP_ROWS+HEM_ROWS)*FACE_PER_ROW;
const PANEL_FACES=2*SKIN_FACES+156;
const MAX_PATCH_HEIGHT_ERROR=.00245; // independent conservative fitting goal; higher-level gates are not relaxed
function cells(a,b,c,d,l,r,left,right){
 if(left&&right)return [[a,l,c],[c,l,r],[l,b,r],[r,b,d]];
 if(left)return [[a,l,c],[l,b,c],[c,b,d]];
 if(right)return [[a,b,c],[c,b,r],[r,b,d]];
 return [[a,b,c],[c,b,d]];
}
function heightAt([a,b,c],x,z){
 const d=(b[2]-c[2])*(a[0]-c[0])+(c[0]-b[0])*(a[2]-c[2]);
 if(Math.abs(d)<1e-11)return null;
 const u=((b[2]-c[2])*(x-c[0])+(c[0]-b[0])*(z-c[2]))/d;
 const v=((c[2]-a[2])*(x-c[0])+(a[0]-c[0])*(z-c[2]))/d;
 const w=1-u-v;
 return Math.min(u,v,w)>=-1e-8?u*a[1]+v*b[1]+w*c[1]:null;
}
function intersectXZ(a,b,c,d){
 const ux=b[0]-a[0], uz=b[2]-a[2],vx=d[0]-c[0],vz=d[2]-c[2];
 const den=ux*vz-uz*vx;if(Math.abs(den)<1e-10)return null;
 const x=c[0]-a[0],z=c[2]-a[2],s=(x*vz-z*vx)/den,t=(x*uz-z*ux)/den;
 if(Math.min(s,t)<-1e-8||Math.max(s,t)>1+1e-8)return null;
 return [a[0]+s*ux,a[2]+s*uz];
}
function pairError(A,B){
 let err=0;
 const check=(x,z)=>{const u=heightAt(A,x,z),v=heightAt(B,x,z);if(u!==null&&v!==null)err=Math.max(err,Math.abs(u-v));};
 for(const [x,,z] of [...A,...B])check(x,z);
 for(let i=0;i<3;i++)for(let j=0;j<3;j++){
  const q=intersectXZ(A[i],A[(i+1)%3],B[j],B[(j+1)%3]);if(q)check(...q);
 }
 return err;
}
function railContacts(s,T){
 const V=(...p)=>new T.Vector3(...p),ray=new T.Raycaster(),out=[];
 s.mount.updateMatrixWorld(true);
 const local=new T.Matrix4().copy(s.sail.matrixWorld).invert();
 for(const o of s.rails.filter(o=>o.name.includes('Rebated'))){
  const [a,b]=o.userData.endpoints.map(p=>V(...p));
  for(let i=1;i<11;i++){
   const p=a.clone().lerp(b,i/11);ray.set(V(p.x,3.6,p.z),V(0,-1,0));
   const wood=ray.intersectObject(o,false)[0],cloth=ray.intersectObject(s.sail,false)[0];
   if(!wood||!cloth)continue;
   const z=cloth.point.clone().applyMatrix4(local),y=wood.point.clone().applyMatrix4(local);
   if(Math.abs(z.y-y.y-.006)<.010)out.push([z.x,z.z,y.y]);
  }
 }
 if(out.length!==27)throw Error('Original established beam-to-cloth contacts not found');
 return out;
}
function planStrip(at,source,j,contacts){
 const p=i=>[source.getX(i),source.getY(i),source.getZ(i)];
 // Extrema of the difference of planar triangle heights occur at corners
 // of the actual overlap polygons. Test all corner/edge intersections.
 const steps=[];let before=[Infinity,0];
 for(let i=0;i<28;i++){
  const v=[at(j,i),at(j+2,i),at(j,i+1),at(j+2,i+1),at(j+1,i),at(j+1,i+1)].map(p);
  const originals=cells(...v,true,true),
  actualSeat=contacts.filter(([x,z])=>originals.some(o=>heightAt(o,x,z)!==null)),after=[Infinity,Infinity],parents=[-1,-1];
  for(let right=0;right<=1;right++)for(let left=0;left<=1;left++){
   if(!Number.isFinite(before[left])||i===27&&right===0)continue;
   let error=0;
   const fitted=cells(...v,left,right);
   if(!left||!right)for(const a of originals)for(const b of fitted)
     error=Math.max(error,pairError(a,b));
   if(error>MAX_PATCH_HEIGHT_ERROR||actualSeat.some(([x,z,y])=>!fitted.some(o=>{const h=heightAt(o,x,z);return h!==null&&Math.abs(h-y-.006)<.010;})))continue;
   const cost=before[left]+2+left+right;
   if(cost<after[right]){after[right]=cost;parents[right]=left;}
  }
  steps.push(parents);before=after;
 }
 const marks=[1];
 for(const paths of steps.reverse())marks.unshift(paths[marks[0]]);
 if(marks.length!==29||marks[0]!==1||marks.some(x=>x!==1&&x!==0))throw Error('Could not retain the original closed canopy boundaries');
 return marks;
}
const CANONICAL=Object.freeze({vertices:2*PANEL,triangles:2*PANEL_FACES,highLengthStations:28,highSlopeRows:18,
 lowSlopeIntervals:9,weldedPhysicalSides:true,oldHemRows:4});
export function selectShelterDetail(geo,T,detail='high',originalShelter){
 if(detail==='high')return geo;
 if(detail!=='low-physical-curvature')throw Error('Unknown static optional fish-shop detail '+detail);
 const ind=geo.index,src=ind.array,P=geo.getAttribute('position');
 if(!ind||src.length!==CANONICAL.triangles*3||P.count!==CANONICAL.vertices||
    !['normal','uv'].every(k=>geo.getAttribute(k)?.count===P.count))
  throw Error('Not the exact original R79/80 cloth triangulation');
 const idx=[],keptSourceTriangles=[],skinRanges=[],preservedCurvedKnots=[],contacts=railContacts(originalShelter,T);
 function put(a,b,c,flip=false){idx.push(a,flip?c:b,flip?b:c);}
 function copy(start,end){for(let k=start;k<end;k++){idx.push(...src.subarray(3*k,3*k+3));keptSourceTriangles.push(k);}}
 for(let panel=0;panel<2;panel++){
  const start=panel*PANEL_FACES,vertex=(t,j,i)=>panel*PANEL+t*SURFACE+j*SIDE+i;
  const marks=Array.from({length:9},(_,k)=>planStrip((y,x)=>vertex(0,y,x),P,2*k,contacts));
  preservedCurvedKnots.push(...marks.map(m=>m.filter(Boolean).length-2));
  for(let s=0;s<2;s++){
   const at=(y,x)=>vertex(s,y,x);
   const flip=s===1,o=start+s*SKIN_FACES,first=idx.length/3;
   for(let j=0;j<18;j+=2)for(let i=0;i<28;i++){
    const faces=cells(at(j,i),at(j+2,i),at(j,i+1),at(j+2,i+1),
     at(j+1,i),at(j+1,i+1),marks[j/2][i],marks[j/2][i+1]);
    for(const f of faces)put(...f,flip);
   }
   skinRanges.push({start:first,mainTriangles:idx.length/3-first});
   // Preserve the actual gently hanging four-strip hem exactly.
   copy(o+TOP_ROWS*FACE_PER_ROW,o+SKIN_FACES);
  }
  // Keeps all cap/seams/lateral selvage triangulation and its atlas
  // boundaries in the original order. Future R81 native proof still remaps
  // its 16 orthogonal little selvage UVs by physical width, with same shader.
  copy(start+2*SKIN_FACES,start+PANEL_FACES);
 }
 const order=[], used=new Map(),out=idx.map(n=>{if(!used.has(n)){used.set(n,order.length);order.push(n);}return used.get(n);});
 const result=new T.BufferGeometry();
 for(const k of ['position','normal','uv']){
  const a=geo.getAttribute(k),v=new Float32Array(order.length*a.itemSize);
  order.forEach((s,i)=>v.set(a.array.subarray(s*a.itemSize,(s+1)*a.itemSize),i*a.itemSize));
  result.setAttribute(k,new T.BufferAttribute(v,a.itemSize,a.normalized));
 }
 result.setIndex(new T.Uint16BufferAttribute(out,1));result.computeBoundingBox();
 result.userData={canonicalDetail:CANONICAL,oldIndexForNewVertex:order,exactSkirtAndClosureSourceTriangles:keptSourceTriangles,skinRanges,preservedCurvedKnots,physicalFitLimitM:MAX_PATCH_HEIGHT_ERROR,originalRailContactsPreserved:contacts.length};
 return result;
}
