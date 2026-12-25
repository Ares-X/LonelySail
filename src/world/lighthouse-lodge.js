import { add3, scale3 } from '../core/math.js';
import { vesselMaterial } from '../vessels/materials.js';
import { block, board, limewash, masonry, quoins, shingles } from './lighthouse-parts.js';

// The keeper's house against the shaft of an open-shore light: a rubble box under a shingled roof, with one window. Metres in
// the tower's own mesh. `works` says what has been done to make it fit to live in (lodge-room.js). Without it the house is just an old one.
const {agedPaint}=vesselMaterial;
export const x0=1.5, x1=5.5, half=1.4, eaves=3.12, ridge=4.34;
export const chimney=[2.55,3.35,.50], shuttered={x:3.35,y:1.32,w:.62,h:.78};

export function addLodge(B,stone,gone,works) {
  const wall=masonry(stone,gone,true);
  B.box(x0,-1.1,-half,x1,eaves,half,limewash,wall);
  const gable=(x,out)=>out ? B.tri([x,eaves,half],[x,eaves,-half],[x,ridge-.05,0],limewash,wall) : B.tri([x,eaves,-half],[x,eaves,half],[x,ridge-.05,0],limewash,wall);
  gable(x1,true); gable(2.2,false);
  for(const sz of [1,-1]) quoins(B,{x:x1,z:sz*half,y0:-.2,y1:eaves-.04,sx:1,sz,stone});
  const over=.27, x=[1.62,x1+.26], drop=(ridge-eaves)/half*over;
  for(const [sz,seed] of [[1,811],[-1,1913]])
    shingles(B,{eave:[x[0],eaves-drop,sz*(half+over)],along:[x[1]-x[0],0,0],up:[0,ridge-eaves+drop+.05,-sz*(half+over)],seed,...works?.roof});
  // Barge boards and a ridge board, all from different years.
  const rake=[0,ridge-eaves+drop+.03,0];
  for(const sz of [1,-1]) board(B,[x[1]-.01,eaves-drop-.13,sz*(half+over)],[0,rake[1],-sz*(half+over)],[0,.17,0],[.032,0,0],{seed:71+sz,coat:.25,stock:works?.trim ?? .1});
  for(const sz of [1,-1]) board(B,[x[0],ridge-.045,sz*.15],[x[1]-x[0]+.03,0,0],[0,.115,-sz*.145],[0,.022,sz*.018],{seed:88+sz,rub:.1,stock:works?.trim ?? .2});
  // A squat chimney on the lee side.
  block(B,chimney,[.52,0,0],[0,1.55,0],[0,0,.46],limewash,masonry(stone,.75,true));
  block(B,add3(chimney,[-.05,1.50,-.05]),[.62,0,0],[0,.10,0],[0,0,.56],limewash,masonry(stone,.875,true));
  if(works?.chimney) works.chimney(B);
  (works?.window || shutteredWindow)(B,stone);
}

// Two boards of a shutter with their battens, from its lower corner.
export function leaf(B,o,across,tilt,h,seed) {
  for(let i=0;i<2;i++) board(B,add3(o,scale3(across,i*.5+.01)),[tilt,h-.03,0],scale3(across,.47),[0,0,.026],{seed:seed+i,coat:.62,stock:.1,material:agedPaint});
  for(const up of [.15*h,.72*h]) board(B,add3(o,[tilt*up,up,.026]),scale3(across,.98),[0,.075,0],[0,0,.022],{seed:seed+4+up,coat:.5,material:agedPaint});
}
export function windowStones(B,{x,y,w,h},stone) {
  const m=masonry(stone,.875,true), z=half;
  block(B,[x-.13,y-.13,z-.1],[w+.26,0,0],[0,.13,0],[0,0,.18],limewash,m);
  block(B,[x-.16,y+h,z-.1],[w+.32,0,0],[0,.20,0],[0,0,.145],limewash,m);
  for(const sx of [x-.05,x+w-.01]) board(B,[sx,y,z-.02],[0,h,0],[.06,0,0],[0,0,.055],{seed:141+sx,coat:.3});
}

function shutteredWindow(B,stone) {
  const {x,y,w,h}=shuttered, z=half;
  B.quad([x,y,z+.012],[x+w,y,z+.012],[x+w,y+h,z+.012],[x,y+h,z+.012],[.006,.007,.008],0);
  windowStones(B,shuttered,stone);
  // One leaf is shut. The other has dropped on its lower hinge.
  leaf(B,[x,y+.01,z+.03],[w/2,0,0],0,h,151);
  leaf(B,[x+w+.02,y-.02,z+.045],[w/2,-.02,0],-.045,h,161);
}
