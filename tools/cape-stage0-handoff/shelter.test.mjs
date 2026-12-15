import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import {SHOP,prepareWholeLeftFishShop} from './cape-r81-r79-exact-shelter.js';
import {prepareRebatedFishShop} from './cape-r81-r80-exact-joinery.js';
import {mountRebatedOriginalFishShop} from './cape-r81-shelter-owner.js';
import {selectShelterDetail} from './cape-r82-select-natural-shelter-detail.js';

// Generated measurements and plain materials only. No historical picture,
// strips or textures. This is a structural adapter, not an approximate Cape.
const role='test-fabric-not-a-published-image';
const chart={
 source:role, pixels:[512,256], physicalMetres:[4.548,2.04],frame:{u:[14,498]}, closedHemM:.006,
};
function fixture(){
 const root=new T.Group(),fa=new T.Group(),shop=new T.Group(),outside=new T.Group();
 fa.name='left-main-facade';shop.name=SHOP.old;outside.name='unrelated fixture';root.add(fa,outside);fa.add(shop);
 const oldMat=Object.fromEntries(['cloth','tar','black','board'].map(k=>[k,new T.MeshStandardMaterial()]));
 const add=(name,role,g,x=0,y=0,z=0)=>{
  const o=new T.Mesh(g,oldMat[role]);o.name=name;o.userData.materialRole=role;o.position.set(x,y,z);
  return o;
 };
 for(let j=0;j<=SHOP.oldFront+1;j++)shop.add(new T.Object3D());
 function put(i,o){shop.children[i].removeFromParent();shop.add(o);shop.children.pop();shop.children.splice(i,0,o);}
 const oldCloth=add('Left fish-shop woven canopy','cloth',new T.PlaneGeometry(1,1,113,8));
 put(SHOP.oldCanopy,oldCloth);
 for(const [idx,k] of [[677,'tar'],[678,'black'],[679,'tar'],[680,'black']])put(idx,add('old apron timbers '+idx,k,new T.BoxGeometry()));
 put(SHOP.oldFront,add('old fascia','board',new T.BoxGeometry(5,.146,.121)));
 put(SHOP.oldRear,add('unbroken old ledger','black',new T.BoxGeometry(6.45,.22,.22),-4.3,2.92,SHOP.zRear));
 for(const q of SHOP.supports)put(q.id,add('support '+q.id,'tar',new T.BoxGeometry(.30,q.upperSuspension?4.51:.55,.18),q.x,q.y,q.z));
 root.updateMatrixWorld(true);
 function createKit({materials}){
  const box=(dst,k,_x,_z,_y,w,d,l)=>{
   const o=new T.Mesh(new T.BoxGeometry(w,l,d),materials[k]);o.userData.materialRole=k;dst.add(o);
  };
  return {_layout:{box}};
 }
 const board={groups:{[role]:{triangles:1808},sentinel:{unchanged:true}},
  rest:new Map([[oldCloth,{size:1808}],[outside,{size:1}]]),
  proof:{originalArea:{},conservedArea:{},supportTriangles:{}}};
 return {root,fa,shop,outside,oldCloth,board,material:{source:role,pixelSize:chart.pixels},fixtures:{role,chart,createKit}};
}

test('disabled never reads or mutates an unavailable host',()=>{
 const unavailable=new Proxy({},{get(){throw Error('disabled touched the fixture');}});
 assert.equal(mountRebatedOriginalFishShop(unavailable,unavailable,unavailable,false),null);
 assert.equal(prepareWholeLeftFishShop(unavailable,T),null);
});
test('high produces actual indexed editable cloth; fit poles, wall, lights and material stay in the caller',()=>{
 const f=fixture(),before=[...f.shop.children],part=prepareRebatedFishShop(f.root,T,{enabled:true,createKit:f.fixtures.createKit});
 const g=part.sail.geometry,t=g.getIndex().count/3;
 assert.equal(t,5240);
 assert.equal(g.getAttribute('position').count,2784);
 assert.equal(part.sail.material,f.oldCloth.material);
 assert.equal(part.seats.length,3);
 assert.ok(part.seats.every(s=>s.signed[0]<0&&s.signed[1]>0));
 assert.ok(part.edges.every(v=>v[1]>1.81));
 assert.equal(f.shop.children.length,before.length);
 assert.ok(before.every((o,i)=>f.shop.children[i]===o));
});
test('high owner retires exactly six through one canvas lane and leaves every stock sibling intact',()=>{
 const f=fixture(),before=[...f.shop.children],q=mountRebatedOriginalFishShop(f.root,f.board,f.material,true,'high',f.fixtures);
 assert.equal(q.oneCanvasPbrOwner,role);
 assert.equal(q.canvasPbrTriangles,5240);
 assert.equal(q.canvasStandardTriangles,0);
 assert.equal(q.newMaterialBytes,0);
 assert.equal(q.degenerateUV,0);
 assert.equal(q.remappedClosedSeamFaces,16);
 assert.equal(f.board.groups[role].p.length,q.canvasPbrTriangles*9);
 assert.equal(f.board.groups[role].uv.length,q.canvasPbrTriangles*6);
 assert.equal(f.board.rest.has(f.oldCloth),false);
 assert.equal(f.board.rest.has(f.outside),true);
 assert.ok(f.board.groups.sentinel.unchanged);
 const removed=new Set(SHOP.omit.map(i=>before[i]));
 assert.equal(removed.size,6);
 assert.deepEqual(f.shop.children,before.filter(o=>!removed.has(o)));
 assert.ok(!f.root.getObjectByName('Whole low tarpaulin with layered sewn panels and real draped lip'));
});
test('wrong role or chart stays separate and leaves input unchanged before rejecting',()=>{
 for(const scenario of ['owner','chart','detail']){
  const f=fixture(),old=[...f.shop.children],lane=f.board.groups[role];
  if(scenario==='owner')f.board.rest.delete(f.oldCloth);
  if(scenario==='chart')f.material.source='another chart';
  assert.throws(()=>mountRebatedOriginalFishShop(f.root,f.board,f.material,true,scenario==='detail'?'middle':'high',f.fixtures));
  assert.deepEqual(f.shop.children,old);
  assert.equal(f.board.groups[role],lane);
  assert.equal(f.outside.parent,f.root);
 }
});
test('low keeps real hem, topology and cloth thickness with no new texture',()=>{
 const f=fixture(),part=prepareRebatedFishShop(f.root,T,{enabled:true,createKit:f.fixtures.createKit});
 const hi=part.sail.geometry;
 assert.equal(selectShelterDetail(hi,T),hi);
 const g=selectShelterDetail(hi,T,'low-physical-curvature',part);
 assert.ok(g.index.count<hi.index.count);
 assert.ok(g.userData.originalRailContactsPreserved===27);
 assert.ok(g.userData.exactSkirtAndClosureSourceTriangles.length>=1000);
 const src=hi.getAttribute('position'),dst=g.getAttribute('position');
 assert.ok(g.userData.oldIndexForNewVertex.every((a,i)=>[0,1,2].every(j=>dst.array[i*3+j]===src.array[a*3+j])));
 assert.throws(()=>selectShelterDetail(new T.BoxGeometry(),T,'low-physical-curvature',part),/exact original/);
});
test('low mounts once through the same owner and conserves all disjoint UV islands',()=>{
 const f=fixture();
 const q=mountRebatedOriginalFishShop(f.root,f.board,f.material,true,'low-physical-curvature',f.fixtures);
 assert.equal(q.detail,'low-physical-curvature');
 assert.equal(q.oneCanvasPbrOwner,role);
 assert.equal(q.canvasStandardTriangles,0);
 assert.ok(q.canvasPbrTriangles>=3500&&q.canvasPbrTriangles<=3800);
 assert.equal(q.canvasPbrVertexBytes,q.canvasPbrTriangles*3*8*4);
 assert.equal(q.newMaterialBytes,0);
 assert.equal(q.degenerateUV,0);
 assert.equal(q.remappedClosedSeamFaces,16);
 assert.ok(f.board.groups[role].uv.every(v=>v>0&&v<1));
 assert.equal(f.board.proof.supportTriangles[role],q.canvasPbrTriangles);
 assert.equal(f.board.rest.has(f.oldCloth),false);
});
