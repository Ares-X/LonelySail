import { TAU } from '../core/math.js';
import { MeshBuilder } from '../vessels/geometry.js';
import { pearlFinish } from '../shaders/vessels.js';
import { vesselMaterial } from '../vessels/materials.js';
import {
  corbels, course, ironColour, limewash, masonry, ring, shaft, slit, stoneKinds
} from './lighthouse-parts.js';
import { addLodge } from './lighthouse-lodge.js';

const lighthouseLensY=19.4;
const {rustedIron}=vesselMaterial;

function addShoreOilBurner(mesh,x,y,z,radius,wickMaterial=3){
  const brass=[.33,.211,.093], soot=[.093,.062,.034];
  mesh.cyl([x,y-radius*1.26,z],[x,y-radius*.74,z],radius,radius*.86,10,brass,pearlFinish.bronze,true);
  mesh.cyl([x,y-radius*.74,z],[x,y-radius*.28,z],radius*.37,radius*.29,8,soot,2,true);
  mesh.cyl([x,y-radius*.28,z],[x,y+radius*.52,z],radius*.19,radius*.075,7,[.84,.56,.24],wickMaterial,true);
}

// The red band was mixed from ochre and has faded under eighty summers.
const redBand=[.335,.100,.058];
const shaftShape={radius:2.3,taper:.0467,foot:-1.2};
export const shaftAt=y=>shaftShape.radius-shaftShape.taper*y;

function addTowerFoot(B,stone) {
  course(B,-1.2,.62,2.56,stone);
  course(B,.60,.86,2.42,stone);
}

function addRuin(B){
  const stone=stoneKinds.basalt, wall=masonry(stone,.875);
  shaft(B,{...shaftShape,material:wall,lifts:[[3,limewash],[6,limewash],[9,limewash]]});
  addTowerFoot(B,stone);
  // Broken masonry, no room left for a lantern or its iron balcony.
  const rim=[9,9,9.4,10.1,10.7,10.4,9.8,9.2,9,9,9,9,9,9.5,10.2,10.5,10,9.6,9.25,9];
  for(let i=0;i<rim.length;i++){
    const k=(i+1)%rim.length;
    if(rim[i]===9 && rim[k]===9) continue;
    const at=(j,r,y)=>[r*Math.cos(j*TAU/rim.length),y,r*Math.sin(j*TAU/rim.length)];
    const a=at(i,1.88,rim[i]), b=at(k,1.88,rim[k]);
    const innerA=at(i,1.44,Math.max(9,rim[i]-.2)),innerB=at(k,1.44,Math.max(9,rim[k]-.2));
    B.quad(at(i,1.88,9),a,b,at(k,1.88,9),limewash,wall);
    B.quad(a,innerA,innerB,b,limewash,wall);
    B.quad(at(i,1.44,9),at(k,1.44,9),innerB,innerA,limewash,wall);
  }
}

// The iron gallery and lantern room of the open-shore lights, moved up by `up` and scaled about the axis by `k`.
export function addGallery(B,{stone,up=0,k=1,inner=shaftAt(17.8)}) {
  corbels(B,{y:18+up,inner,outer:2.12*k,count:14,stone});
  B.cyl([0,17.98+up,0],[0,18.33+up,0],2.2*k,2.2*k,28,ironColour,rustedIron);
  ring(B,18.33+up,2.2*k,1.1*k,28,ironColour,rustedIron);
  B.cyl([0,17.98+up,0],[0,17.985+up,0],1.2*k,2.2*k,28,ironColour,rustedIron);
  addRail(B,{y:18.28+up,r:2.09*k,count:16});
}

export function addRail(B,{y,r,count}) {
  const turn=(i,radius,h)=>[radius*Math.cos(i/count*TAU),h,radius*Math.sin(i/count*TAU)];
  for(let i=0;i<count;i++) {
    const foot=turn(i,r,y), head=turn(i,r-.03,y+1);
    B.cyl(foot,head,.024,.021,6,ironColour,rustedIron);
    B.cyl(head,turn(i+1,r-.03,y+1),.030,.030,6,ironColour,rustedIron);
    B.cyl(turn(i,r-.015,y+.52),turn(i+1,r-.015,y+.52),.015,.015,5,ironColour,rustedIron);
  }
}

// roof(up, k) builds one of another shape than the usual iron cone.
export function addLantern(B,{up=0,k=1,roof}={}) {
  const at=(r,phi,y)=>[r*k*Math.cos(phi),y+up,r*k*Math.sin(phi)], y=v=>[0,v+up,0];
  B.cyl(y(18.30),y(18.71),1.30*k,1.27*k,24,ironColour,rustedIron);
  ring(B,18.71+up,1.27*k,0,24,ironColour,rustedIron);
  B.cyl(y(18.70),y(18.94),.30,.34,12,ironColour,rustedIron,true);
  // A brass backplate reflects the oil flame through the seaward opening.
  B.cyl([0,19.39+up,-.47],[0,19.39+up,-.34],.48,.56,18,[.38,.25,.116],pearlFinish.bronze,true);
  for(let i=0;i<8;i++) {
    const phi=i/8*TAU;
    B.cyl(at(1.255,phi,18.6),at(1.255,phi,20.5),.058,.052,8,ironColour,rustedIron);
    if(!roof) B.cyl(at(1.5,phi,20.44),at(.16,phi,21.56),.026,.022,5,ironColour,rustedIron);
  }
  B.cyl(y(20.44),y(20.53),1.42*k,1.56*k,24,ironColour,rustedIron);
  B.cyl(y(20.53),y(20.42),1.40*k,1.56*k,24,ironColour,rustedIron);
  if(roof) roof(up,k);
  else {
    B.cyl(y(20.53),y(21.12),1.53*k,.74*k,24,ironColour,rustedIron);
    B.cyl(y(21.12),y(21.52),.74*k,.17,24,ironColour,rustedIron);
  }
  B.cyl(y(21.50),y(21.72),.15,.24,12,ironColour,rustedIron);
  B.cyl(y(21.72),y(21.92),.24,.05,12,ironColour,rustedIron,true);
  B.cyl(y(21.90),y(22.75),.022,.010,6,ironColour,rustedIron);
}

/** Eight lights around the lantern room. The bays listed in broken have lost their glass. */
export function addGlazing(B,{up=0,k=1,broken=[]}) {
  const radius=1.255*k, low=18.72+up, high=20.44+up, at=(bay,t,y,r=radius)=>{
    const a=bay*TAU/8, b=a+TAU/8;
    return [r*(Math.cos(a)*(1-t)+Math.cos(b)*t),y,r*(Math.sin(a)*(1-t)+Math.sin(b)*t)];
  };
  for(let bay=0;bay<8;bay++) {
    for(const y of [low,high]) B.cyl(at(bay,0,y),at(bay,1,y),.022,.022,5,ironColour,rustedIron);
    if(!broken.includes(bay)) {
      for(const t of [.31,.69]) B.cyl(at(bay,t,low),at(bay,t,high),.012,.012,5,ironColour,rustedIron);
      B.cyl(at(bay,0,low+1.25),at(bay,1,low+1.25),.012,.012,5,ironColour,rustedIron);
      continue;
    }
    // Slivers still held by the putty, and the stub of a glazing bar.
    B.cyl(at(bay,.31,low),at(bay,.33,low+.27,radius+.03),.013,.011,5,ironColour,rustedIron,true);
    const pale=[.43,.41,.36], sliver=(a,b,c)=>{ B.tri(a,b,c,pale,pearlFinish.bronze); B.tri(a,c,b,pale,pearlFinish.bronze); };
    for(const [t0,t1,peak,height] of bay%2 ? [[.07,.27,.10,.42],[.31,.47,.42,.17],[.60,.93,.90,.55]] : [[.07,.40,.09,.63],[.55,.70,.61,.15],[.77,.93,.91,.30]])
      sliver(at(bay,t0,low+.02),at(bay,t1,low+.02),at(bay,peak,low+height));
    sliver(at(bay,.66,high-.02),at(bay,.93,high-.02),at(bay,.92,high-.38));
  }
}

/**
 * The lights on the open shores share one shape. gone is the share of their limewash the weather has taken.
 * furnish adds what only one tower has (lighthouse-forms.js) before the mesh is built, works is what has been done to its
 * house (lighthouse-lodge.js). `on` receives the building, unfinished.
 */
function buildLighthouse({burner=false,stone=stoneKinds.sandstone,gone=.25,furnish,works,on}={}) {
  const B=on || new MeshBuilder();
  shaft(B,{...shaftShape,material:masonry(stone,gone),lifts:[[3,limewash],[6,limewash],[9,limewash],[15,redBand],[17.75,limewash]]});
  addTowerFoot(B,stone);
  course(B,17.35,17.62,shaftAt(17.5)+.09,stone);
  for(let i=0;i<4;i++) slit(B,.47+i*1.79,3.1+3.6*i,shaftAt(3.4+3.6*i),stone);
  addGallery(B,{stone});
  addLantern(B);
  // The regional flashes use the shared glow; a closed shutter must not leave a luminous wick mesh.
  if(burner) addShoreOilBurner(B,0,lighthouseLensY,0,.36);
  addLodge(B,stone,Math.min(.875,gone+.125),works);
  furnish?.(B);
  return on || B.build();
}

export { addRuin, addShoreOilBurner, buildLighthouse, lighthouseLensY };
