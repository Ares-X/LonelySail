// #833 Stage 0 only. No canvas, clock, light, save, or target allocation.
import { Box3, BoxGeometry, BufferAttribute, BufferGeometry, Float32BufferAttribute, Group, MathUtils, Matrix4, Mesh, Raycaster, Uint16BufferAttribute, Vector3 } from 'three';
const T={Box3,BoxGeometry,BufferAttribute,BufferGeometry,Float32BufferAttribute,Group,MathUtils,Matrix4,Mesh,Raycaster,Uint16BufferAttribute,Vector3};
import {shopAssert as A} from './cape-shelter-invariant.js';
import {prepareRebatedFishShop} from './cape-r81-r80-exact-joinery.js';
import {selectShelterDetail} from './cape-r82-select-natural-shelter-detail.js';
const ok=A.ok;
const triCount=g=>(g.index?.count??g.getAttribute('position').count)/3;
export function mountRebatedOriginalFishShop(root,board,material,selected,detail='high',fixtures){
 if(!selected)return null;
 const {role,chart,createKit}=fixtures;
 const c=prepareRebatedFishShop(root,T,{enabled:true,createKit});
 ok(board?.groups?.[role]?.triangles===1808&&board.rest?.get(c.cloth)?.size===1808,'Original fish-shop canvas owner was not resolved once');
 ok(material?.source===chart.source&&material?.pixelSize.join('/')==='512/256','Original fish-shop canvas asset is not the verified chart');
 ok(c.archive.length===6&&new Set(c.archive).size===6&&c.archive.every(o=>o.parent===c.sourceFacade));
 const oldStock=c.archive.map(o=>({name:o.name,ownerParent:o.parent.name,role:o.userData.materialRole,triangles:triCount(o.geometry)}));
 const removedStandardTriangles=oldStock.reduce((z,o)=>z+o.triangles,0)-1808;
 let targetTriangles=0;
 c.wood.updateMatrixWorld(true);c.wood.traverse(o=>{if(o.isMesh){ok(o!==c.sail&&o.userData.materialRole!=='cloth');targetTriangles+=triCount(o.geometry);}});
 const geo=selectShelterDetail(c.sail.geometry,T,detail,c), pos=geo.getAttribute('position'),normal=geo.getAttribute('normal'),uv=geo.getAttribute('uv'),idx=geo.getIndex();
 const physical={p:[],n:[],uv:[],area:0,triangles:triCount(geo)},P=[0,1,2].map(()=>new T.Vector3()),dx=new T.Vector3(),dy=new T.Vector3();
 let remappedClosedSeamFaces=0, remappedSeamAreaM2=0;
 const seamU=chart.closedHemM*(chart.frame.u[1]-chart.frame.u[0])/(chart.physicalMetres[0]*chart.pixels[0]);
 const uvArea=([[u,v],[m,n],[x,y]])=>Math.abs((m-u)*(y-v)-(n-v)*(x-u));
 for(let k=0;k<idx.count;k+=3){
  const tc=[];
  for(let i=0;i<3;i++){
   const src=idx.getX(k+i), p=P[i].fromBufferAttribute(pos,src).applyMatrix4(c.sail.matrixWorld);
   const u=uv.getX(src),v=1-uv.getY(src);
   ok(u>0&&u<1&&v>0&&v<1,'Physical cloth cannot sample beyond the old canvas chart');
   physical.p.push(...p.toArray());physical.n.push(normal.getX(src),normal.getY(src),normal.getZ(src));
   tc.push([u,v]);
  }
  const area=dx.subVectors(P[1],P[0]).cross(dy.subVectors(P[2],P[0])).length()/2;
  ok(Number.isFinite(area)&&area>1e-9,'Original measured canvas model has a flattened physical face');
  physical.area+=area;
  if(uvArea(tc)<1e-11){
   // Two true vertical selvages. The original chart's upper & lower V
   // coordinates sum to 1. Read these faces from the same upper strip,
   // pull U across six physical millimetres and do not fill the gap
   // between islands with a segment. New faces/texture/shader are zero.
   ok(P.every(p=>Math.abs(p.x-P[0].x)<1e-7)&&tc.every(([u])=>u===tc[0][0]));
   const sign=P[0].x<c.sail.geometry.boundingBox.getCenter(new T.Vector3()).x?-1:1;
   for(const q of tc)if(q[1]>.5){q[0]+=sign*seamU;q[1]=1-q[1];}
   ok(uvArea(tc)>1e-8&&tc.every(([u,v])=>u>0&&u<1&&v>0&&v<1));
   ++remappedClosedSeamFaces;remappedSeamAreaM2+=area;
  }
  physical.uv.push(...tc.flat());
 }
 ok(remappedClosedSeamFaces===16&&remappedSeamAreaM2<.001,'Changed physical cloth seam ownership');
 // Scope is limited to the newly rebuilt in-memory reference root. Generic
 // packSector traverses invisible items too; remove exactly six objects by
 // validated identity, not by generic filtering or hidden flags.
 for(const o of c.archive)o.removeFromParent();
 board.rest.delete(c.cloth);
 c.wood.removeFromParent();root.add(c.wood);root.updateMatrixWorld(true);
 // Never add c.sail to the standard root. Its real indexed triangles have one
 // explicit PBR owner and the same exact existing material host already used
 // by R28 for the photos. All standard geometry & other PBR groups are untouched.
 board.groups[role]=physical;
 board.proof.originalArea[role]=physical.area;
 board.proof.conservedArea[role]=physical.area;
 board.proof.supportTriangles[role]=physical.triangles;
 return {mode:'rebated-r80',...(detail==='high'?{}:{detail}),oldStock,oldPbrTriangles:1808,removedStandardTriangles,
   nativeWoodSector:c.wood.name,nativeWoodTriangles:targetTriangles,
   oneCanvasPbrOwner:role,canvasPbrTriangles:physical.triangles,canvasStandardTriangles:0,
   newMaterialBytes:0,canvasPbrVertexBytes:physical.triangles*3*8*4,remappedClosedSeamFaces,remappedSeamAreaM2,degenerateUV:0};
}
