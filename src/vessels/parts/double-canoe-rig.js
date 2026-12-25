// The claw rig: a mast stepped on the platform, a sail of sewn mats between two spars, and the long sweep she is steered with.
import { ExtrudeGeometry, Shape, Vector2 } from 'three';
import { TAU, add3, clamp, cross3, lerp, mix3, norm3, scale3 } from '../../core/math.js';
import { CLAW_OPENING } from '../../shaders/vessels.js';
import { MeshBuilder } from '../geometry.js';
import { pearlCordMaterial, vesselMaterial } from '../materials.js';
import { MeshGeometry } from '../mesh-geometry.js';
import { measureCanvas } from '../sail-plan.js';
import { addBoard, addSpar, agedCord, lashing, sawn, wander } from './aged-timber.js';
import { drift, dulled, sennit } from './double-canoe-hulls.js';
import { beams } from './double-canoe-platform.js';
import { addGeometry, padCuts } from './to-mesh.js';

const white=[1,1,1];
const mastZ=.42, tackZ=1.22, footY=1.46, headZ=-2.30, headY=4.70, slingY=footY+headY*tackZ/-headZ;
const worn=(seed,rub=.25)=>t=>[0,clamp(rub+.4*wander(t*7,seed),0,1),drift(.18)];

function mast(mesh,hull,{width,beamY}) {
  const [,middle,fore]=beams, seat=beamY+.222;
  addBoard(mesh,[-.16,beamY+.038,middle-.08],[.16,beamY+.172,fore+.08],{seed:32000,grain:'z',coat:0,rub:.25,stock:drift(.15),bevel:.020});
  addBoard(mesh,[-.275,seat-.047,mastZ-.29],[.275,seat+.028,mastZ+.28],{seed:32010,grain:'x',coat:0,rub:.4,stock:drift(.2),bevel:.016});
  for(const side of [-1,1]){
    const knee=new Shape([[.100,.020],[.245,.020],[.235,.055],[.150,.090],[.118,.215],[.100,.215]].map(([x,y])=>new Vector2(side*x,y)));
    addGeometry(mesh,sawn(new ExtrudeGeometry(knee,{depth:.32,bevelSize:.008,bevelOffset:-.008,bevelThickness:.010,bevelSegments:1}).translate(0,seat,mastZ-.16),{seed:32020+side*3,grain:'y',coat:0,rub:.3,stock:drift(.3)}),white,vesselMaterial.agedTimber);
    // Twin stays of heavy sennit, one down to each canoe.
    mesh.stay([side*.045,slingY-.08,mastZ],[side*width,hull.canoeRim(-1.11),-1.11],.021,.020,6,[.150,.130,.120],pearlCordMaterial);
    lashing(mesh,{at:[side*width,hull.canoeRim(-1.11)-.02,-1.11],along:[-side*(width-.045),slingY-hull.canoeRim(-1.11),1.53],radius:.024,turns:5,rope:.010,tint:sennit,round:8});
  }
  addSpar(mesh,{from:[0,beamY+.19,mastZ],to:[0,slingY+.19,mastZ],radius:t=>lerp(.115,.073,t),seed:32030,sides:14,steps:14,crook:.018,finish:worked(32030)});
  addSpar(mesh,{from:[-.43,beamY+.23,mastZ-.29],to:[-.035,slingY-.29,mastZ],radius:t=>lerp(.062,.041,t),seed:32040,sides:10,steps:10,crook:.020,finish:worked(32040)});
  lashing(mesh,{at:[0,seat+.255,mastZ],along:[0,1,0],radius:.112,turns:6,rope:.017,tint:sennit,round:14});
  for(const e of [-1,1])agedCord(mesh,{points:[[e*.10,seat+.22,mastZ-.05],[e*.25,seat+.07,mastZ-.12],[e*.29,seat-.02,mastZ-.10]],radius:.016,segments:6,sides:5,tint:dulled});
  for(const [y,r,turns] of [[1.35,.097,4],[2.15,.088,4],[slingY-beamY-.30,.080,5],[slingY-beamY-.02,.082,7]])lashing(mesh,{at:[0,beamY+y,mastZ],along:[0,1,0],radius:r,turns,rope:.013,tint:turns>4?sennit:dulled,round:12});
}
const worked=seed=>worn(seed,.30);

/** The sail, its two spars and their lacing. clew is where the steersman holds her sheet. */
function clawSail(width,beamY,clew) {
  const sail=new MeshBuilder(), upperLength=Math.hypot(headZ,headY), lowerLength=3.06, alpha=Math.atan2(-headZ,headY);
  // The spars meet above the forebeam. The unsupported leech is scalloped by the mats between their tips.
  const onSail=(u,v)=>{
    const a=alpha+CLAW_OPENING*u, len=v*(lerp(upperLength,lowerLength,u)+.48*Math.sin(Math.PI*u));
    return [0,footY+len*Math.cos(a),tackZ-len*Math.sin(a)];
  };
  const patch=(a,b,c)=>sail.tri(onSail(...a),onSail(...b),onSail(...c),[a,b,c].map(([u,v])=>[u,v,0]),1);
  for(let i=0;i<26;i++)for(let j=0;j<30;j++){
    const u=i/26, v=.018+.982*j/30, du=1/26, dv=.982/30, q=[[u,v],[u+du,v],[u+du,v+dv],[u,v+dv]];
    // Worn corners of two outer mats have lost a few crossed strips. The openings are in the mesh, so sea, sky and shadow agree through them.
    const fray=(i>4&&i<10&&j>18&&j<28)||(i>17&&i<23&&j>24);
    if(fray && (i*19+j*13)%11<2){
      const bits=[[.43,.38],[.65,.36],[.58,.66],[.37,.60]].map(([x,y])=>[u+x*du,v+y*dv]);
      for(let k=0;k<4;k++){ const n=(k+1)%4; patch(q[k],q[n],bits[n]); patch(q[k],bits[n],bits[k]); }
    }else{ patch(q[0],q[1],q[2]); patch(q[0],q[2],q[3]); }
  }
  const plan=measureCanvas(false,sail), swing=Array(sail.count).fill(0);
  for(const u of [0,1]){
    const from=onSail(u,-.030), to=onSail(u,1.045), along=to.map((v,i)=>v-from[i]), radius=t=>lerp(.062,.032,t);
    addSpar(sail,{from,to,radius,seed:32100+u*9,sides:10,steps:18,crook:.022,finish:worn(32100+u,.35)});
    // Two lengths fished together: no straight tree of that size grew on the island she came from.
    for(const t of [.47,.56])lashing(sail,{at:mix3(from,to,t),along,radius:radius(t)+.003,turns:6,rope:.010,tint:t<.5?sennit:dulled,round:10});
    // The lacing runs in one line along the spar, a hitch at every eyelet.
    const n=26, normal=norm3(cross3([1,0,0],along));
    agedCord(sail,{points:Array.from({length:4*n+1},(_,i)=>{ const t=.02+.95*i/(4*n), a=TAU*i/4+.6, r=radius(t)+.012; return add3(mix3(from,to,t),[r*Math.cos(a),...scale3(normal,r*Math.sin(a)).slice(1)]); }),radius:.0072,segments:8*n,sides:4,tint:dulled});
    // Split pandanus tied to the horns. It shows him the wind.
    for(let k=0;k<3;k++){ const b=onSail(u,1.040), r=.30+.09*k; agedCord(sail,{points:[b,[.05+.03*k,b[1]-.10-.05*k,b[2]-.10],[.13+.05*k,b[1]-r,b[2]-.13-.05*k]],radius:.006,segments:5,sides:3,tint:sennit}); }
    while(swing.length<sail.count)swing.push(u);
  }
  // The lower spar closes toward the upper as she reefs, and all that is tied to it goes along (vessel-shadow.vert.wgsl).
  sail.battens=new Float32Array(sail.count*2);
  swing.forEach((u,i)=>{ sail.battens[2*i]=u; });
  return {mesh:sail,plan,z:mastZ,footY,rig:'claw',tackZ,headZ,headY,color:[.470,.268,.092],sheetLeads:[
    {spars:[onSail(1,.86)],deck:clew},{spars:[onSail(1,.86)],deck:[width,beamY+.10,beams[1]]},
    {spars:[onSail(0,.006)],deck:[0,beamY+.235,beams[2]],clawSpar:0}]};
}

/** Mast and sail. */
export function rigClaw(mesh,hull,{width,beamY,clew}) {
  mast(mesh,hull,{width,beamY});
  return [clawSail(width,beamY,clew)];
}

/** The sweep, about its pivot. Returns its mesh and the frame at(u,v,w) that runs along the loom. */
export function buildSweep() {
  const loom=norm3([.51,.62,.60]), across=norm3(cross3([0,1,0],loom)), over=cross3(loom,across);
  const at=(u,v,w)=>[0,1,2].map(i=>across[i]*u+over[i]*v+loom[i]*w), part=new MeshGeometry(), blade=new MeshBuilder();
  addSpar(part,{from:[0,0,-2.40],to:[0,0,.43],radius:t=>t<.24?lerp(.012,.052,t/.24):lerp(.054,.033,(t-.24)/.76),seed:32200,sides:11,steps:16,crook:.006,finish:t=>[0,t>.70?.95:.30,drift(t>.70?.75:.3)]});
  const half=[[-1.60,.030],[-1.72,.062],[-1.90,.098],[-2.17,.145],[-2.50,.160],[-2.72,.135],[-2.88,.085],[-2.97,.020]];
  const outline=new Shape([...half.map(([w,x])=>new Vector2(x,w)),...half.slice().reverse().map(([w,x])=>new Vector2(-x,w))]);
  const leaf=new ExtrudeGeometry(outline,{depth:.014,bevelSize:.026,bevelOffset:-.026,bevelThickness:.008,bevelSegments:2}).translate(0,0,-.007).rotateX(Math.PI/2);
  addGeometry(part,sawn(leaf,{seed:32220,grain:'z',coat:.30,rub:.30,stock:drift(.25)}),white,vesselMaterial.agedTimber);
  for(const [w,turns] of [[-1.66,6],[-.20,8]])lashing(part,{at:[0,0,w],along:[0,0,1],radius:w<-1?.050:.045,turns,rope:.009,tint:w<-1?dulled:sennit,round:11});
  padCuts(part);
  for(const k of ['p','n'])for(let i=0;i<part[k].length;i+=3)blade[k].push(...at(part[k][i],part[k][i+1],part[k][i+2]));
  blade.c.push(...part.c); blade.m.push(...part.m); blade.cut=part.cut;
  return {blade,at};
}
