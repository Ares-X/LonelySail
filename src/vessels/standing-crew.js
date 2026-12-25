// The old skipper on his feet at the helm of the three larger ships. He is not part of the hull, so whoever draws the ship decides
// whether anyone stands there. His body is made once for each stance and lent to every ship that uses it.
import { M4, clamp, smooth } from '../core/math.js';
import { updateBuffer } from '../render/gpu.js';
import { MeshBuilder } from './geometry.js';
import { addHoldingArm, addStandingHelmsman } from './helmsman-geometry.js';
import { finish } from './parts/casts.js';
import { uploadTillerSleeve, weldCrew } from './tiller-sleeve.js';
import { restingHands } from './wheel-hands.js';

const grips={wheel:['spoke','spoke'],tiller:['bow','tiller']}, made={};
function* make(stance) {
  const body=new MeshBuilder(), {headSpan,shoulders,neck,hip}=yield* addStandingHelmsman(body,stance);
  const crew=weldCrew({hull:body,crewSpan:[0,body.count],headSpan}), count=crew.end;
  yield;
  const rest=[body.p,body.n].map(a=>new Float32Array(a.slice(0,3*count))), legs=new Float32Array(count), spine=new Float32Array(count), nape=new Float32Array(count);
  for(let i=0;i<count;i++){
    const y=rest[0][3*i+1];
    // The boots stay on the deck and the knees take up the difference.
    legs[i]=smooth(.10,.62,y); spine[i]=smooth(hip[1]+.05,neck[1]-.10,y);
    if(i>=crew.head[0] && i<crew.head[1])nape[i]=smooth(neck[1]+.01,neck[1]+.10,y);
  }
  yield;
  const arms=[];
  for(const [i,side] of [1,-1].entries()){
    const hand=new MeshBuilder(), sleeve=yield* addHoldingArm(hand,grips[stance][i],side,shoulders[i]);
    arms.push({hand,sleeve});
  }
  made[stance]={body,crew,rest,legs,spine,nape,neck,hip,arms};
}
/** The making of him in each stance, to be worked through before such a ship is met. */
export const standingWork={wheel:make('wheel'),tiller:make('tiller')};

const upright={version:0,side:0,fore:0,head:M4.ident()};
/** A man for one ship. pose() puts him at the helm as it stands and returns his meshes with their places in the hull. */
export function helmsmanAt({stance,feet,hub,pivot,bow}) {
  if(!made[stance])finish(standingWork[stance]);
  const {body,crew,rest,legs,spine,nape,neck,hip,arms}=made[stance], count=crew.end, data=new Float32Array(3*count);
  const mesh=body.build(crew), sleeves=arms.map(({hand,sleeve})=>uploadTillerSleeve(sleeve,hand)), stand=M4.trs(feet,0,0,0), origin=[0,0,0];
  const bowPlace=bow && M4.trs(bow,0,0,0);
  let key='';
  return function(rudder,motion=upright,hands=restingHands(0)) {
    // He goes with the tiller from foot to foot, and gives it room when it comes his way. At a wheel he leans after his hands.
    const across=stance==='tiller' ? -.34*Math.sin(rudder) : .05*clamp(hands.hands[0].angle+hands.hands[1].angle,-1.2,1.2);
    const now=[rudder.toFixed(4),motion.version,hands.version].join();
    const sway=M4.trs([0,0,0],0,.42*motion.fore,.62*motion.side), bend=M4.trs([0,0,0],0,.45*motion.fore,.36*motion.side);
    // Shoulders ride on everything below them.
    const chest=M4.mul(M4.trs([across,0,0],0,0,0),M4.mul(sway,M4.mul(M4.trs(hip,0,0,0),M4.mul(bend,M4.trs(hip.map(v=>-v),0,0,0)))));
    if(now!==key){
      key=now;
      const [h0,h1,h2,,h4,h5,h6,,h8,h9,h10]=motion.head, [b0,b1,b2,,b4,b5,b6,,b8,b9,b10]=bend, [s0,s1,s2,,s4,s5,s6,,s8,s9,s10]=sway;
      for(let j=0;j<2;j++){
        const from=rest[j], [nx,ny,nz]=j?origin:neck, [hx,hy,hz]=j?origin:hip, go=j?0:across;
        for(let i=0,n=0;n<count;i+=3,n++){
          let x=from[i], y=from[i+1], z=from[i+2], w=nape[n];
          if(w){ const u=x-nx,v=y-ny,q=z-nz; x+=w*((h0-1)*u+h4*v+h8*q); y+=w*(h1*u+(h5-1)*v+h9*q); z+=w*(h2*u+h6*v+(h10-1)*q); }
          w=spine[n];
          if(w){ const u=x-hx,v=y-hy,q=z-hz; x+=w*((b0-1)*u+b4*v+b8*q); y+=w*(b1*u+(b5-1)*v+b9*q); z+=w*(b2*u+b6*v+(b10-1)*q); }
          w=legs[n];
          data[i]=x+w*((s0-1)*x+s4*y+s8*z+go); data[i+1]=y+w*(s1*x+(s5-1)*y+s9*z); data[i+2]=z+w*(s2*x+s6*y+(s10-1)*z);
        }
        updateBuffer(mesh.buffers[j],data,data.length,0,0);
      }
    }
    const from=M4.mul(stand,chest);
    const places=stance==='tiller' ? [bowPlace,M4.mul(M4.trs(pivot,-rudder,0,0),M4.trs([0,.273,.56],0,0,0))]
      : hands.hands.map(({angle,passing})=>M4.mul(M4.trs(hub,0,0,angle),M4.trs([0,.645,-.055*Math.sin(Math.PI*passing)],0,0,0)));
    return [[mesh,stand],...sleeves.map((sleeve,i)=>{ sleeve.pose(now,places[i],from); return [sleeve,places[i]]; })];
  };
}
