import { ExtrudeGeometry, Shape, Vector2 } from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { lerp, mix3, smooth } from '../../core/math.js';
import { vesselMaterial } from '../materials.js';
import { addGeometry } from './to-mesh.js';
import { addBoard, addSpar, agedCord, lashing, sawn } from './aged-timber.js';
import { oiled } from './junk-hull.js';

const white=[1,1,1], manila=[.140,.108,.066], rust=[.075,.045,.030];
const {agedTimber,rustedIron}=vesselMaterial;

/** The frame that lifts the rudder clear in shoal water. */
export function buildRudderGantry(mesh,{stern,transomTop,stockZ,gantryY,stockY}) {
  const post=(from,to,r0,r1,seed)=>addSpar(mesh,{from,to,radius:t=>lerp(r0,r1,t),seed,sides:10,steps:5,crook:.010,finish:t=>[.30,.25-.5*smooth(.2,0,t),oiled(.2)]});
  for(const side of [-1,1]){
    const foot=[side*.63,transomTop-.03,stern+.07], head=[side*.46,gantryY,stockZ];
    post(foot,head,.082,.070,5000+side);
    post([side*1.02,transomTop-.015,stern+.052],mix3(foot,head,.69),.056,.048,5010+side);
    // Square lashings bind the gantry to both uprights, renewed over the stumps of the last ones.
    lashing(mesh,{at:[head[0],gantryY,stockZ],along:[1,0,0],radius:.112,turns:4,rope:.015,tint:manila});
    lashing(mesh,{at:mix3(foot,head,.84),along:head.map((v,i)=>v-foot[i]),radius:.074,turns:5,rope:.014,tint:manila});
    lashing(mesh,{at:mix3(foot,head,.68),along:head.map((v,i)=>v-foot[i]),radius:.080,turns:4,rope:.013,tint:manila});
  }
  addBoard(mesh,[-.62,gantryY-.075,stockZ-.076],[.60,gantryY+.075,stockZ+.076],{seed:5030,grain:'x',coat:.25,rub:.25,stock:oiled(.2),bevel:.014,skew:.008});
  // A wooden sheave sits between two cheeks, on a transverse hardwood pin.
  const pulleyY=gantryY-.205;
  for(const side of [-1,1])addBoard(mesh,[side*.082-.023,pulleyY-.089,stockZ-.087],[side*.082+.023,gantryY-.07,stockZ+.087],{seed:5040+side,grain:'y',coat:.4,rub:.1,stock:oiled(.2)});
  addSpar(mesh,{from:[-.054,pulleyY,stockZ],to:[.054,pulleyY,stockZ],radius:()=>.101,seed:5050,sides:14,steps:1,crook:0,finish:()=>[.1,.6,oiled(.4)]});
  addSpar(mesh,{from:[-.127,pulleyY,stockZ],to:[.127,pulleyY,stockZ],radius:()=>.030,seed:5054,sides:8,steps:1,crook:0,finish:()=>[.2,.3,oiled(.3)]});
  // The fall is made fast on the side away from the helmsman.
  const belay=[-.60,transomTop+.125,stern+.12];
  agedCord(mesh,{points:[[0,stockY+.035,stockZ],[0,pulleyY,stockZ-.112],[0,pulleyY+.112,stockZ],[0,pulleyY,stockZ+.112],belay],radius:.021,segments:26,tint:manila});
  addSpar(mesh,{from:[belay[0]-.09,belay[1]-.19,belay[2]],to:[belay[0]+.06,belay[1]+.10,belay[2]],radius:t=>lerp(.031,.039,t),seed:5060,sides:8,steps:2,finish:()=>[.2,.5,oiled(.3)]});
  lashing(mesh,{at:[belay[0]-.005,belay[1]-.03,belay[2]],along:[.15,.29,0],radius:.036,turns:4,rope:.019,tint:manila});
  mesh.cyl([0,transomTop-.53,stern+.04],[0,transomTop-.53,stockZ],.11,.098,10,rust,rustedIron,true);
}

// The part of a convex outline between two fore-and-aft lines.
function between(outline,lo,hi) {
  const clip=(points,keep,at)=>points.flatMap((a,i)=>{
    const b=points[(i+1)%points.length], cut=t=>[lerp(a[0],b[0],t),at];
    return [...(keep(a[1])?[a]:[]),...(keep(a[1])!==keep(b[1])?[cut((at-a[1])/(b[1]-a[1]))]:[])];
  });
  return clip(clip(outline,z=>z>=lo,lo),z=>z<=hi,hi);
}

/** Danxia's hoisting rudder, in the frame of its stock: planks on edge, strapped with iron and raised by two chains of rope. */
export function buildJunkRudder(mesh) {
  // The high plank rudder remains visible above the transom. Its after edge sweeps outwards toward the foot.
  const outline=[[.15,.065],[.12,-.43],[-.44,-.66],[-2.50,-1.22],[-2.92,-1.03],[-2.97,-.47],[-2.60,.065]];
  const seams=[.066,-.23,-.50,-.80,-1.23];
  for(let k=1;k<seams.length;k++){
    const face=between(outline,seams[k]+.004,seams[k-1]-.004), off=.006*(k%2), seed=5100+k*17;
    const board=new ExtrudeGeometry(new Shape(face.map(([y,z])=>new Vector2(-z,y))),{depth:.15,bevelSize:.007,bevelOffset:-.007,bevelThickness:.007,bevelSegments:1});
    const timber=sawn(toCreasedNormals(board,Math.PI/6),{seed,grain:'y',coat:.55,rub:.05,stock:oiled(k===3?.65:.2),
      wear:(_,y)=>.35*smooth(-.5,.1,y)-.35*smooth(-.9,-1.6,y)});
    addGeometry(mesh,timber.translate(0,0,-.075+off).rotateY(Math.PI/2),white,agedTimber);
  }
  addSpar(mesh,{from:[0,-2.63,0],to:[0,.17,0],radius:t=>lerp(.100,.079,t),seed:5200,sides:12,steps:6,crook:0,finish:t=>[.6-.4*t,.3*t,oiled(.2)]});
  for(const side of [-1,1])for(const z of [-.19,-.38])
    agedCord(mesh,{points:[[side*.092,.10,z],[side*.094,-1.3,z-.045],[side*.092,-2.70,z-.095]],radius:.012,segments:12,sides:5,tint:manila});
  for(const [y,tail] of [[-.36,-.54],[-1.27,-.73],[-2.17,-.95]]){
    mesh.box(-.092,y-.034,tail,.092,y+.034,.013,rust,rustedIron);
    for(const z of [-.43,-.13])mesh.cyl([-.102,y,z],[.102,y,z],.021,.017,7,rust,rustedIron,true);
  }
  // The tiller: hands have worn the last arm's length of it dark and smooth.
  addSpar(mesh,{from:[0,-.10,0],to:[0,.30,.6],radius:t=>lerp(.074,.057,t),seed:5210,sides:12,steps:4,finish:()=>[.35,.15,oiled(.3)]});
  addSpar(mesh,{from:[0,.29,.585],to:[0,.32,1.40],radius:t=>lerp(.058,.043,t),seed:5216,sides:12,steps:6,finish:t=>[.15,.35+.6*smooth(.35,.6,t),oiled(.3+.6*smooth(.35,.6,t))]});
  lashing(mesh,{at:[0,.292,.63],along:[0,.035,.8],radius:.060,turns:5,rope:.011,tint:manila});
}
