// Gear common to the old square riggers: blocks, deadeyes, pin rails, the capstan and coiled rope. wood(newness) is the ship's own timber.
import { CylinderGeometry, ExtrudeGeometry, LatheGeometry, Path, Quaternion, Shape, Vector2, Vector3 } from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { TAU, lerp } from '../../core/math.js';
import { vesselMaterial } from '../materials.js';
import { MeshGeometry } from '../mesh-geometry.js';
import { finished } from './carving.js';
import { addBoard, addSpar, agedCord, chance, sawn, wander } from './aged-timber.js';
import { bevelledBeam } from './timber.js';
import { addGeometry, padCuts } from './to-mesh.js';

const white=[1,1,1];
const {agedTimber,agedBronze,rustedIron}=vesselMaterial;
/** Bronze keeps its history too: [rubbed bright, verdigris, 0]. */
export const bronze=(bright,green)=>[bright,green,0];
export const iron=[.050,.036,.027];
export const tarred=[.052,.043,.032], manila=[.118,.090,.056];


/** A turned piece from rows of [radius, height]. */
export const turned=(mesh,rows,at,finish,material=agedTimber,sides=12)=>{
  const body=new LatheGeometry(rows.map(([r,y])=>new Vector2(r,y)),sides);
  addGeometry(mesh,(material===agedBronze || material===rustedIron?finished(toCreasedNormals(body,.6),finish):sawn(body,{grain:'y',...finish})).translate(...at),white,material);
};
export const rope=(mesh,points,radius,tint=manila,segments=10)=>agedCord(mesh,{points,radius,segments,sides:5,tint});

/** A two-cheeked block in its rope strop. */
export function block(mesh,[x,y,z],r,wood) {
  for(const side of [-1,1])addGeometry(mesh,sawn(new CylinderGeometry(r,r,r*.36,11).rotateZ(Math.PI/2).scale(1,1.32,1),{seed:10500+side+Math.round(z*9),grain:'y',coat:.35,rub:.35,stock:wood(.25)}).translate(x+side*r*.36,y,z),white,agedTimber);
  mesh.cyl([x-r*.62,y,z],[x+r*.62,y,z],r*.20,r*.20,7,iron,rustedIron,true);
  agedCord(mesh,{points:Array.from({length:8},(_,i)=>[x,y+r*1.40*Math.cos(i*TAU/8),z+r*1.08*Math.sin(i*TAU/8)]),radius:r*.16,segments:12,sides:4,tint:tarred,closed:true});
}

/** Rope laid down in flat turns. */
export function coil(mesh,[x,y,z],r,turns,thick) {
  const steps=turns*9;
  agedCord(mesh,{points:Array.from({length:steps+1},(_,i)=>{ const t=i/9, a=TAU*t, q=r*(1-.10*(t%4))+.02*wander(t*1.7,x*9); return [x+q*Math.cos(a),y+thick*(1+1.7*Math.floor(t/4)+.3*wander(t*2.3,3)),z+q*Math.sin(a)]; }),radius:thick,segments:steps,sides:5,tint:manila});
}

/** A rail of belaying pins with their hanks. */
export function fifeRail(mesh,y,z,reach,seed,wood) {
  for(const side of [-1,1])addBoard(mesh,[side*reach-.075,y-.01,z-.075],[side*reach+.075,y+1.02,z+.075],{seed:seed+side,grain:'y',coat:.45,rub:.25,stock:wood(.2),bevel:.02});
  addBoard(mesh,[-reach-.18,y+.70,z-.095],[reach+.18,y+.80,z+.095],{seed:seed+4,grain:'x',coat:.25,rub:.6,stock:wood(.25),bevel:.016});
  for(let k=0;k<7;k++){
    const x=lerp(-reach+.18,reach-.18,k/6);
    turned(mesh,[[.001,-.18],[.014,-.17],[.017,.10],[.030,.12],[.030,.15],[.019,.18],[.024,.30],[.001,.33]],[x,y+.70,z],{seed:seed+20+k*3,coat:.1,rub:.7,stock:wood(.4)},agedTimber,7);
    if(chance(seed+k*3.3)<.28)continue;
    const drop=.36+.16*chance(seed+k);
    for(const [dz,s] of [[.10,1],[.125,.86]])agedCord(mesh,{points:Array.from({length:9},(_,i)=>{ const a=TAU*i/9; return [x+.075*s*Math.sin(a),y+.80-drop*.5*(1-Math.cos(a))*s,z+dz*(.6+.4*Math.sin(a/2))]; }),radius:.013,segments:14,sides:4,tint:k%3?manila:tarred,closed:true});
  }
}

export function capstan(mesh,y,z,wood) {
  turned(mesh,[[.001,0],[.44,0],[.44,.07],[.33,.10],[.33,.12]],[0,y,z],{seed:10600,coat:.5,rub:.1,stock:wood(.2)},agedTimber,16);
  turned(mesh,[[.20,.10],[.17,.45],[.21,.66]],[0,y,z],{seed:10610,coat:.4,rub:.3,stock:wood(.2)},agedTimber,14);
  for(let i=0;i<7;i++){
    const a=TAU*i/7, whelp=sawn(bevelledBeam({width:.10,height:.54,length:.12,bevel:.016}),{seed:10620+i*3,grain:'y',coat:.15,rub:.65,stock:wood(.25)});
    addGeometry(mesh,whelp.rotateX(-.07).translate(0,y+.40,.23).applyQuaternion(new Quaternion().setFromAxisAngle(new Vector3(0,1,0),a)).translate(0,0,z),white,agedTimber);
  }
  turned(mesh,[[.001,.64],[.31,.64],[.36,.67],[.36,.80],[.31,.83],[.001,.86]],[0,y,z],{seed:10650,coat:.3,rub:.5,stock:wood(.2)},agedTimber,18);
  turned(mesh,[[.362,.69],[.375,.70],[.375,.77],[.362,.78]],[0,y,z],bronze(.6,.35),agedBronze,18);
  turned(mesh,[[.001,.86],[.10,.86],[.09,.89],[.001,.91]],[0,y,z],bronze(.75,.3),agedBronze,14);
  for(const a of [.5,2.3])addSpar(mesh,{from:[.30*Math.cos(a),y+.735,z+.30*Math.sin(a)],to:[1.02*Math.cos(a),y+.735,z+1.02*Math.sin(a)],radius:t=>.036-.008*t,seed:10660+Math.round(a*3),sides:8,steps:3,finish:t=>[.1,.5+.3*t,wood(.3+.4*t)]});
}

/** A deadeye r in radius lying in the fore-and-aft plane. Returns where its three holes are. */
export function deadeye(mesh,[x,y,z],flip,seed,wood,r=.150) {
  const face=new Shape();
  face.absarc(0,0,r,0,TAU,false);
  const holes=[0,1,2].map(k=>{ const a=-Math.PI/2+k*TAU/3; return [r*7/15*Math.cos(a),r*7/15*Math.sin(a)*flip]; });
  for(const [u,v] of holes){ const hole=new Path(); hole.absarc(u,v,r*.22,0,TAU,true); face.holes.push(hole); }
  const disc=new ExtrudeGeometry(face,{depth:r*.052/.15,curveSegments:5,bevelSize:.012,bevelOffset:-.012,bevelThickness:.018,bevelSegments:1}).translate(0,0,-r*.026/.15);
  addGeometry(mesh,sawn(disc,{seed,grain:'y',coat:.55,rub:.20,stock:wood(.3)}).rotateY(Math.PI/2).translate(x,y,z),white,agedTimber);
  // After the turn the drawing's own right-hand side looks aft.
  return holes.map(([u,v])=>[x,y+v,z-u]);
}

/** Build a piece at the origin and set it down smaller: a small ship's fittings are cut to the same patterns. */
export function scaled(mesh,[x,y,z],size,build) {
  const part=new MeshGeometry();
  build(part);
  padCuts(part); padCuts(mesh);
  for(let i=0;i<part.p.length;i+=3)mesh.p.push(x+size*part.p[i],y+size*part.p[i+1],z+size*part.p[i+2]);
  for(const k of ['n','c','m','cut'])for(const v of part[k])mesh[k].push(v);
}
