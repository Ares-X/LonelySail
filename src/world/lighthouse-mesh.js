import { TAU, add3, scale3 } from '../core/math.js';
import { MeshBuilder } from '../vessels/geometry.js';
import { pearlFinish } from '../shaders/vessels.js';
import { vesselMaterial } from '../vessels/materials.js';
import { block, board, corbels, course, ironColour, limewash, masonry, quoins, ring, shaft, shingles, slit, stoneKinds } from './lighthouse-parts.js';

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
const shaftAt=y=>shaftShape.radius-shaftShape.taper*y;

function addTowerFoot(B,stone) {
  course(B,-1.2,.62,2.56,stone);
  course(B,.60,.86,2.42,stone);
}

function buildLighthouseRuin(){
  const B=new MeshBuilder(), stone=stoneKinds.basalt, wall=masonry(stone,.875);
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
  return B.build();
}

function addGallery(B,stone) {
  corbels(B,{y:18,inner:shaftAt(17.8),outer:2.12,count:14,stone});
  B.cyl([0,17.98,0],[0,18.33,0],2.2,2.2,28,ironColour,rustedIron);
  ring(B,18.33,2.2,1.1,28,ironColour,rustedIron);
  B.cyl([0,17.98,0],[0,17.985,0],1.2,2.2,28,ironColour,rustedIron);
  const turn=(i,r,y)=>[r*Math.cos(i/16*TAU),y,r*Math.sin(i/16*TAU)];
  for(let i=0;i<16;i++) {
    const foot=turn(i,2.09,18.28), head=turn(i,2.06,19.28);
    B.cyl(foot,head,.024,.021,6,ironColour,rustedIron);
    B.cyl(head,turn(i+1,2.06,19.28),.030,.030,6,ironColour,rustedIron);
    B.cyl(turn(i,2.075,18.80),turn(i+1,2.075,18.80),.015,.015,5,ironColour,rustedIron);
  }
}

function addLantern(B) {
  B.cyl([0,18.30,0],[0,18.71,0],1.30,1.27,24,ironColour,rustedIron);
  ring(B,18.71,1.27,0,24,ironColour,rustedIron);
  B.cyl([0,18.70,0],[0,18.94,0],.30,.34,12,ironColour,rustedIron,true);
  // A brass backplate reflects the oil flame through the seaward opening.
  B.cyl([0,19.39,-.47],[0,19.39,-.34],.48,.56,18,[.38,.25,.116],pearlFinish.bronze,true);
  for(let i=0;i<8;i++) {
    const phi=i/8*TAU, x=1.255*Math.cos(phi), z=1.255*Math.sin(phi);
    B.cyl([x,18.6,z],[x,20.5,z],.058,.052,8,ironColour,rustedIron);
    B.cyl([1.5*Math.cos(phi),20.44,1.5*Math.sin(phi)],[.16*Math.cos(phi),21.56,.16*Math.sin(phi)],.026,.022,5,ironColour,rustedIron);
  }
  B.cyl([0,20.44,0],[0,20.53,0],1.42,1.56,24,ironColour,rustedIron);
  B.cyl([0,20.53,0],[0,20.42,0],1.40,1.56,24,ironColour,rustedIron);
  B.cyl([0,20.53,0],[0,21.12,0],1.53,.74,24,ironColour,rustedIron);
  B.cyl([0,21.12,0],[0,21.52,0],.74,.17,24,ironColour,rustedIron);
  B.cyl([0,21.50,0],[0,21.72,0],.15,.24,12,ironColour,rustedIron);
  B.cyl([0,21.72,0],[0,21.92,0],.24,.05,12,ironColour,rustedIron,true);
  B.cyl([0,21.90,0],[0,22.75,0],.022,.010,6,ironColour,rustedIron);
}

// The keeper's house against the shaft: a rubble box under a shingled roof, with one shuttered window.
function addLodge(B,stone,gone) {
  const x0=1.5, x1=5.5, half=1.4, eaves=3.12, ridge=4.34, wall=masonry(stone,gone,true);
  B.box(x0,-1.1,-half,x1,eaves,half,limewash,wall);
  const gable=(x,out)=>out ? B.tri([x,eaves,half],[x,eaves,-half],[x,ridge-.05,0],limewash,wall) : B.tri([x,eaves,-half],[x,eaves,half],[x,ridge-.05,0],limewash,wall);
  gable(x1,true); gable(2.2,false);
  for(const sz of [1,-1]) quoins(B,{x:x1,z:sz*half,y0:-.2,y1:eaves-.04,sx:1,sz,stone});
  const over=.27, x=[1.62,x1+.26], drop=(ridge-eaves)/half*over;
  for(const [sz,seed] of [[1,811],[-1,1913]])
    shingles(B,{eave:[x[0],eaves-drop,sz*(half+over)],along:[x[1]-x[0],0,0],up:[0,ridge-eaves+drop+.05,-sz*(half+over)],seed});
  // Barge boards and a ridge board, all from different years.
  const rake=[0,ridge-eaves+drop+.03,0];
  for(const sz of [1,-1]) board(B,[x[1]-.01,eaves-drop-.13,sz*(half+over)],[0,rake[1],-sz*(half+over)],[0,.17,0],[.032,0,0],{seed:71+sz,coat:.25,stock:.1});
  for(const sz of [1,-1]) board(B,[x[0],ridge-.045,sz*.15],[x[1]-x[0]+.03,0,0],[0,.115,-sz*.145],[0,.022,sz*.018],{seed:88+sz,rub:.1,stock:.2});
  // A squat chimney on the lee side.
  const chimney=[2.55,3.35,.50];
  block(B,chimney,[.52,0,0],[0,1.55,0],[0,0,.46],limewash,masonry(stone,.75,true));
  block(B,add3(chimney,[-.05,1.50,-.05]),[.62,0,0],[0,.10,0],[0,0,.56],limewash,masonry(stone,.875,true));
  addShutteredWindow(B,3.35,1.32,half,stone);
}

function addShutteredWindow(B,x,y,z,stone) {
  const w=.62, h=.78, m=masonry(stone,.875,true);
  B.quad([x,y,z+.012],[x+w,y,z+.012],[x+w,y+h,z+.012],[x,y+h,z+.012],[.006,.007,.008],0);
  block(B,[x-.13,y-.13,z-.1],[w+.26,0,0],[0,.13,0],[0,0,.18],limewash,m);
  block(B,[x-.16,y+h,z-.1],[w+.32,0,0],[0,.20,0],[0,0,.145],limewash,m);
  for(const sx of [x-.05,x+w-.01]) board(B,[sx,y,z-.02],[0,h,0],[.06,0,0],[0,0,.055],{seed:141+sx,coat:.3});
  // One leaf is shut. The other has dropped on its lower hinge.
  const leaf=(o,across,tilt,seed)=>{
    for(let i=0;i<2;i++) board(B,add3(o,scale3(across,i*.5+.01)),[tilt,h-.03,0],scale3(across,.47),[0,0,.026],{seed:seed+i,coat:.62,stock:.1,material:vesselMaterial.agedPaint});
    for(const up of [.12,.56]) board(B,add3(o,[tilt*up,up,.026]),scale3(across,.98),[0,.075,0],[0,0,.022],{seed:seed+4+up,coat:.5,material:vesselMaterial.agedPaint});
  };
  leaf([x,y+.01,z+.03],[w/2,0,0],0,151);
  leaf([x+w+.02,y-.02,z+.045],[w/2,-.02,0],-.045,161);
}

/**
 * The lights on the open shores share one shape. gone is the share of their limewash the weather has taken.
 * furnish adds what only one tower has (keepers-tower.js) before the mesh is built.
 */
function buildLighthouse({burner=false,stone=stoneKinds.sandstone,gone=.25,furnish}={}) {
  const B=new MeshBuilder();
  shaft(B,{...shaftShape,material:masonry(stone,gone),lifts:[[3,limewash],[6,limewash],[9,limewash],[15,redBand],[17.75,limewash]]});
  addTowerFoot(B,stone);
  course(B,17.35,17.62,shaftAt(17.5)+.09,stone);
  for(let i=0;i<4;i++) slit(B,.47+i*1.79,3.1+3.6*i,shaftAt(3.4+3.6*i),stone);
  addGallery(B,stone);
  addLantern(B);
  // The regional flashes use the shared glow; a closed shutter must not leave a luminous wick mesh.
  if(burner) addShoreOilBurner(B,0,lighthouseLensY,0,.36);
  addLodge(B,stone,Math.min(.875,gone+.125));
  furnish?.(B);
  return B.build();
}

export { addShoreOilBurner, buildLighthouse, buildLighthouseRuin, lighthouseLensY };
