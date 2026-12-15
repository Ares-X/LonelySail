import {shopAssert as A} from './cape-shelter-invariant.js';
import {prepareWholeLeftFishShop} from './cape-r81-r79-exact-shelter.js';
export const JOINERY=Object.freeze({
  rearward:.119, fasciaDown:.012, setbackEast:.014,
  takeUpFromWest:.0043,takeUpToEast:.019,
  ledgerY:2.868,eastRise:.062,fittingBevel:.0048,
  // These are existing solid timber fascia/brace dimensions, never a visually thinned version.
  fascia:[.146,.121],upperTie:[.081,.075],knee:[.089,.084],hanger:[.071,.089]
});
export function prepareRebatedFishShop(root,T,{enabled=false,createKit}={}){
 const c=prepareWholeLeftFishShop(root,T,{enabled:true});if(!enabled)return c;
 const j=JOINERY,V=(...v)=>new T.Vector3(...v),above=V(0,1,0),newWood=new T.Group();
 newWood.name='R80 original wood profile tucked behind original sewn hem';
 const roleSpec=Object.fromEntries([['board',c.rail],['black',c.ledger],['tar',c.seats[2].old]].map(([k,o])=>[k,o.material]));
 const kit=createKit({materials:roleSpec,seed:154});
 const oldParents=c.mount.children.map(o=>o.name);
 function member(old,n,p,q,dims,bevel=j.fittingBevel){
  const d=q.clone().sub(p),len=d.length();A.ok(len>bevel*2);
  // Author Z-up box maps author h to final local beam length, not depth.
  kit._layout.box(newWood,old.userData.materialRole,0,0,0,dims[0],dims[1],len,bevel);
  const o=newWood.children.at(-1);A.equal(o.material,old.material);
  o.quaternion.setFromUnitVectors(above,d.normalize());o.position.copy(p.clone().lerp(q,.5));
  o.name=n;o.userData.endpoints=[p.toArray(),q.toArray()];o.userData.originalCoreMetres=dims;
  return o;
 }
 // Retain the stock fascia noses and their true interfaces to the wall.
 // A short real inboard lap near each existing end joins full-depth beams;
 // these are continuous wood sections, not bezier screen-space masks.
 const ramps=[-7.10,-6.56,-1.98,-1.63];
 const setback=x=>x<=ramps[0]||x>=ramps[3]?0:
   Math.min(1, (x-ramps[0])/(ramps[1]-ramps[0]),(ramps[3]-x)/(ramps[3]-ramps[2]));
 const shifted=p=>{const s=setback(p.x);return p.add(V(0,s*(-j.fasciaDown+T.MathUtils.lerp(j.takeUpFromWest,j.takeUpToEast,(p.x+7.43)/6.195)),-s*j.rearward));};
 const endpoints=o=>o.userData.endpoints.map(p=>V(...p));
 const rails=[];
 for(const [i,old] of c.rails.entries()){
   const [p,q]=endpoints(old),knots=[p.x,...ramps.filter(x=>x>p.x&&x<q.x),q.x];
   const on=x=>p.clone().lerp(q,(x-p.x)/(q.x-p.x));
   for(let k=1;k<knots.length;k++){
     const u=knots[k-1],v=knots[k], original=setback((u+v)/2)===0;
     const a=shifted(on(u-(k>1?.013:0))),b=shifted(on(v+(k<knots.length-1?.013:0)));
     const member0=member(old,(original?'Retained fascia nose ':'Rebated fascia lap ')+i+'.'+k,a,b,j.fascia,original?0:j.fittingBevel);
     rails.push({o:member0,u,v});
   }
 }
 const seats=[];
 for(const s of c.seats){
   const high=s.high.clone();high.y=j.ledgerY;
   const p=s.low.clone(),front=shifted(s.front.clone());
   const nose=s.suspended?front.clone().add(V(0,j.eastRise,-j.setbackEast)):front.clone();
   // Same old shoulders, cross sections and the true triangular load path.
   const knee=member(s.p,'Under-slope knee on original timber '+s.oldId,p,nose.clone().add(V(0,.014,.015)),j.knee);
   const tie=member(s.q,'Short concealed draw-tie to original ledger '+s.oldId,high,nose.clone().add(V(0,-.010,.020)),j.upperTie);
   const hanger=s.suspended?
    member(s.g,'Sawn flush east spindle through retained fascia',front.clone().add(V(0,-.035,0)),nose.clone().add(V(0,.012,0)),j.hanger):
    member(s.g,'Buried pinned lap on original fascia '+s.oldId,front.clone().add(V(0,-.035,-.009)),front.clone().add(V(0,.034,-.009)),[.019,.018],.0024);
   // Upper member in tension and lower member in compression under a unit
   // vertical load at the outer joint. Geometry check, not a strength rating.
   const ul=p.clone().sub(nose).normalize(),uu=high.clone().sub(nose).normalize(),den=ul.y*uu.z-uu.y*ul.z,
   signed=[uu.z/den,-ul.z/den];
   A.ok(signed[0]<0&&signed[1]>0&&Math.max(...signed.map(Math.abs))<5.2,'invalid triangulated support');
   const own=rails.find(o=>o.u<=s.front.x&&o.v>=s.front.x);A.ok(own);
   seats.push({...s,base:s,low:p,high,front,nose,p:knee,q:tie,g:hanger,shares:own.o,signed});
 }
 c.mount.remove(c.wood);c.mount.add(newWood);c.mount.updateMatrixWorld(true);
 return {...c,wood:newWood,rails:rails.map(x=>x.o),seats,sourceOriginalParents:oldParents};
}
