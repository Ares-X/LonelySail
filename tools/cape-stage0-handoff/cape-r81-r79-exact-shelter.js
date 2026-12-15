// Optional whole existing storefront + low shelter module. Requires the
// stock original walls, real uninterrupted ledger and three named posts.
// Never move a window, a lamp, a stair, the old roof or the whole house.
import {shopAssert as A} from './cape-shelter-invariant.js';
export const SHOP=Object.freeze({
 old:'Deep teal fish loft',oldCanopy:676,oldRear:651,oldFront:681,
 omit:[676,677,678,679,680,681],
 xFront:[-7.430,-1.235],xRear:[-7.255,-1.365],zRear:-5.038,zFront:-3.3464352739,
 thickness:.006,staticBody:1.81,
 supports:[
   {id:296,x:-7.141,y:2.184,z:-5.136},
   {id:652,x:-3.016,y:2.153,z:-5.096},
   {id:578,x:-1.409,y:2.385,z:-5.143,upperSuspension:true},
 ],
});
const oldRoles=['cloth','tar','black','tar','black','board'];
export function prepareWholeLeftFishShop(root,T,{enabled=false}={}){
 if(!enabled)return null;
 const a=SHOP,V=(...v)=>new T.Vector3(...v),Q=(...x)=>new T.Box3(...x),h=root.getObjectByName(a.old);
 A.ok(h);const archive=a.omit.map(i=>h.children[i]);
 A.deepEqual(archive.map(o=>o.userData.materialRole),oldRoles);
 const parent=h.parent;A.equal(parent.name,'left-main-facade');
 const cloth=h.children[a.oldCanopy],ledger=h.children[a.oldRear],rail=h.children[a.oldFront];
 A.equal(cloth.name,'Left fish-shop woven canopy');A.equal(ledger.userData.materialRole,'black');A.equal(rail.userData.materialRole,'board');
 A.ok(Q().setFromObject(rail).getSize(V()).x>4.68&&Q().setFromObject(ledger).getSize(V()).x>6);
 const third=h.children[578];A.ok(third.userData.materialRole==='tar'&&Q().setFromObject(third).getSize(V()).y>4.4,'verified full-height east corner post');
 const mount=new T.Group();mount.name='R79 complete supported sloping fish shop shelter';const wood=new T.Group();wood.name='Retained original ledger with three real double-anchor cantilevers';mount.add(wood);
 const lerp=T.MathUtils.lerp;
 // Two original-sized straight splices, not a bent decorative ribbon.
 const points=[V(-7.43,2.482,a.zFront), V(-3.10,2.340,a.zFront), V(-1.235,2.274,a.zFront)];
 function railY(x){const i=x<=points[1].x?0:1,[p,q]=points.slice(i,i+2);return lerp(p.y,q.y,(x-p.x)/(q.x-p.x));}
 function part(g,n,p,q,w,d,role,o){
  const e=q.clone().sub(p),l=e.length();A.ok(l>.01);
  const b=new T.Mesh(new T.BoxGeometry(w,l,d),o.material);b.position.copy(p.clone().lerp(q,.5));
  b.quaternion.setFromUnitVectors(V(0,1,0),e.normalize());b.name=n;b.userData.materialRole=role;
  b.userData.endpoints=[p.toArray(),q.toArray()];g.add(b);return b;
 }
 const rails=[part(wood,'Front west fascia / lapped source board',points[0],points[1].clone().addScaledVector(points[1].clone().sub(points[0]).normalize(),.073),.146,.121,'board',rail),
  part(wood,'Front east fascia / equal-metre same board',points[1].clone().addScaledVector(points[0].clone().sub(points[1]).normalize(),.062),points[2],.146,.121,'board',rail)];
 const seats=[];
 for(const [i,j] of a.supports.entries()){
  const old=h.children[j.id],low=V(j.x,j.y,j.z),high=V(j.x,2.929,a.zRear),front=V(j.x,railY(j.x),a.zFront);
  A.ok(Q().setFromObject(old).containsPoint(low)&&Q().setFromObject(ledger).containsPoint(high));
  // The east lower brace belongs on the solid trade-room corner column
  // high above the near steps and independent lamp. Its actual raised
  // three-point bracket terminates in a single short suspended fascia
  // spindle; no fabricated wall seat in open path space.
  const nose=j.upperSuspension?front.clone().add(V(0,.235,0)):front;
  A.ok(nose.y>low.y+.11);
  const p=part(wood,'Supporting knee bearing in original column '+j.id,low,nose.clone().add(V(0,.019,.016)),.089,.084,'board',rail);
  const q=part(wood,'Upper rigid tie seated at old rear ledger '+j.id,high,nose.clone().add(V(0,-.014,.014)),.081,.075,'black',ledger);
  const g=j.upperSuspension?
   part(wood,'Continuous true east spindle holding lower fascia',front.clone().add(V(0,-.03,0)),nose.clone().add(V(0,.035,0)),.071,.089,'tar',old):
   part(wood,'Short lap peg through true fascia splice zone '+j.id,front.clone().add(V(0,-.036,.031)),front.clone().add(V(0,.037,.031)),.019,.018,'tar',old);
  seats.push({old,oldId:j.id,low,high,front,nose,suspended:!!j.upperSuspension,p,q,g,shares:rails[i===0?0:1]});
 }
 wood.updateMatrixWorld(true);
 // A single complete shelter surface, two real sewn chart spans occupying
 // the source old linen card without changing its world metre density.
 // Each material island is fed the same actual no-light original map.
 const Pos=[],uv=[],ix=[],vertex=(p,q)=>{const n=Pos.length/3;Pos.push(...p.toArray());uv.push(...q);return n;},edges=[];
 const spans=[[0,.49],[.49,1]];
 function point(U,v,bottom=0){
  const frontX=lerp(...a.xFront,U),rearX=lerp(...a.xRear,U);
  const z=lerp(a.zRear,a.zFront,v);
  const h0=2.925+.01*Math.cos(U*4.8),h1=railY(frontX)+.059;
  const panelSag=(.080+.031*Math.sin(Math.PI*U)**2)*Math.sin(Math.PI*v)**1.12;
  const creases=(.012*Math.sin(U*81+.8*v)+.010*Math.sin(U*31-2.1*v)+.007*Math.sin(U*118))*Math.sin(Math.PI*v);
  return V(lerp(rearX,frontX,v),lerp(h0,h1,v)-panelSag+creases-bottom,z);
 }
 const edgeFall=u=>{
  const x=u*Math.PI,stretch=.153+.105*Math.exp(-(((u-.81)/.18)**2))+.013*Math.sin(u*31)+.013*Math.sin(u*81)+.011*Math.sin(u*147);
  const between=Math.max(0,Math.min(1,(u-.711)/.26)),
    hangingBetweenOriginalSupports=.072*Math.sin(Math.PI*between)**1.25;
  return stretch+hangingBetweenOriginalSupports-.088*(Math.max(0,(u-.91)/.09))**.8+.02*Math.sin(x);
 };
 const physicalUv=(where,U,v,sideIndex,panel,hemFraction,edgeIsland)=>{
  const f=lerp(...a.xFront,spans[panel][0]),metresX=where.x-f+.28;
  // Same physically measured old cloth, separate UV islands at the genuinely
  // sewn long cuff. No stretching the map into another atlas region.
  const distance=edgeIsland? .55+edgeFall(U)*hemFraction :
   Math.hypot(a.zFront-a.zRear,point(U,1).y-point(U,0).y)*v;
  A.ok(distance>=0&&distance<=1.995);
  const x=(14+484*metresX/4.548)/512;
  const vSpan=sideIndex===0?(144+98*(1-distance/2.04))/256:(14+98*distance/2.04)/256;
  A.ok(x>=.014&&x<=.969&&vSpan>=.04&&vSpan<=.963,[U,v,sideIndex,panel,hemFraction,x,vSpan].join());
  return [x,vSpan];
 };
 const nx=28,nv=18,nh=4;
 // Top, underside, selvage and front skirt meet exactly on duplicated UV seams.
 // Edge parity is verified by welded metre coordinates in the standalone proof.
 for(const [panel,span] of spans.entries()){
  const layers=Array.from({length:2},()=>[]);
  for(let t=0;t<2;t++)for(let j=0;j<=nv+nh+1;j++){
   const row=[];
   for(let i=0;i<=nx;i++){
    const U=lerp(...span,i/nx),v=Math.min(j/nv,1),w=Math.max(0,j-nv-1)/nh, p=point(U,v,t*a.thickness);
    const fall=(!w?0:edgeFall(U)*w);if(w){
      p.z+=.014*w+.027*Math.sin(U*49+.33)*w*w+(t?.006*Math.sin(w*Math.PI/2):0);
      p.y-=fall;
    }
    row.push(vertex(p,physicalUv(p,U,v,t,panel,w,j>nv)));
    if(!t&&j===nv+nh+1)edges.push(p.toArray());
   }layers[t].push(row);
  }
  const trig=(a,b,c,reverse=false)=>ix.push(...(reverse?[a,c,b]:[a,b,c]));
  const grid=(L,flip)=>{for(let j=0;j<nv+nh+1;j++)for(let i=0;i<nx;i++){if(j===nv)continue;
    trig(L[j][i],L[j+1][i],L[j][i+1],flip);
    trig(L[j][i+1],L[j+1][i],L[j+1][i+1],flip);
  }};
  grid(layers[0],false);grid(layers[1],true);
  function join(aa,bb,rev=false){
   for(let m=0;m<aa.length-1;m++){if(aa.length===nv+nh+2&&m===nv)continue;trig(aa[m],bb[m],aa[m+1],rev);trig(aa[m+1],bb[m],bb[m+1],rev);}
  }
  join(layers[0][0],layers[1][0],true);
  join(layers[0].at(-1),layers[1].at(-1));
  if(!panel)join(layers[0].map(q=>q[0]),layers[1].map(q=>q[0]));
  if(panel)join(layers[0].map(q=>q.at(-1)),layers[1].map(q=>q.at(-1)),true);
 }
 const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(Pos,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 geo.setIndex(ix);geo.computeVertexNormals();geo.computeBoundingBox();
 const sail=new T.Mesh(geo,cloth.material);sail.name='Whole low tarpaulin with layered sewn panels and real draped lip';sail.userData={materialRole:'cloth',oldPhysicalChart:true,sourceCloth:'fish-shop-canvas-v3'};
 mount.add(sail);mount.updateMatrixWorld(true);
 return {mount,wood,sail,edges,archive,sourceFacade:h,ledger,cloth,rail,rails,seats,stageUnit:'metre',scope:'entire optional shelter plus unshifted original storefront; no wrapped exposure, old fixture or ceiling/road updates'};
}
