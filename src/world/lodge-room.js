import { TAU, add3, scale3 } from '../core/math.js';
import { addSpar, chance } from '../vessels/parts/aged-timber.js';
import { vesselMaterial } from '../vessels/materials.js';
import { block, board, hewnStone, ironColour, limewash, masonry } from './lighthouse-parts.js';
import { chimney, eaves, half, leaf, ridge, shuttered, windowStones, x0, x1 } from './lighthouse-lodge.js';

// The keeper's house once somebody means to live in it: the wide window that looks out to sea, and the room behind it for a visitor.
const {agedPaint,agedTimber,cabinBrass,cabinPane,hearthCoal,rustedIron}=vesselMaterial;
const wide={x:3.44,y:1.44,w:1.02,h:1.02};

// The bars of the wide window, on the plane z.
function windowBars(B,z,through) {
  const {x,y,w,h}=wide, bar=(o,u,v,seed)=>board(B,o,u,v,[0,0,through],{seed,coat:.72,material:agedPaint});
  bar([x+w/2-.021,y,z],[0,h,0],[.042,0,0],1501); bar([x,y+.56*h,z],[w,0,0],[0,.036,0],1502);
  for(const [o,u,v] of [[[x,y,z],[w,0,0],[0,.05,0]],[[x,y+h-.05,z],[w,0,0],[0,.05,0]],[[x,y,z],[0,h,0],[.05,0,0]],[[x+w-.05,y,z],[0,h,0],[.05,0,0]]]) bar(o,u,v,1503+o[0]);
}
// A new pot on the old stack.
function chimneyPot(B) {
  B.cyl(add3(chimney,[.26,1.60,.23]),add3(chimney,[.26,1.96,.23]),.150,.118,12,[.30,.135,.072],2,true);
}

function seaWindow(B,stone) {
  const {x,y,w,h}=wide, z=half+.012;
  windowStones(B,wide,stone);
  for(let row=0;row<2;row++) for(let col=0;col<2;col++) {
    const across=[x+col*w/2,x+(col+1)*w/2], up=[y+h*(row ? .56 : 0),y+h*(row ? 1 : .56)];
    const corner=(i,j)=>[across[i],up[j],z], pane=(i,j)=>[(col+i)/2,(row+j)/2,.80+.08*chance(row*3+col)];
    B.tri(corner(0,0),corner(1,0),corner(1,1),[pane(0,0),pane(1,0),pane(1,1)],cabinPane);
    B.tri(corner(0,0),corner(1,1),corner(0,1),[pane(0,0),pane(1,1),pane(0,1)],cabinPane);
  }
  windowBars(B,z,.03);
  // Both leaves hooked back against the wall.
  leaf(B,[x-.60,y+.01,half+.02],[.51,0,0],0,h,151); leaf(B,[x+w+.09,y+.01,half+.02],[.51,0,0],0,h,161);
}

const floor=.50, thick=.26, inner=half-thick, gable=x1-thick;
const hearth={x0:2.38,x1:3.26,z:.50,top:floor+.40}, bunk={x0:2.62,x1:4.50,z:-.54}, stairX=2.30;

// The wood in the hearth, both ends in plan from the middle of the fire.
const billets=[[-.17,-.05,.2],[-.15,.09,-.25],[-.16,.02,.75]].map(([u,v,turn])=>({u,v,endU:u+.34*Math.cos(turn),endV:v+.34*Math.sin(turn)}));

/** The one room, for someone standing in it. solid(u,v,r) says where they cannot, the rest where things are. */
export const lodgeRoom={
  floor,
  door:[gable-.05,-.42], enter:[4.72,-.18], stair:[stairX,-.10], foot:[2.86,-.02],
  fire:[2.82,hearth.top+.055,.82], billets, creel:[3.50,.80], bunk:[3.55,-.84], leak:[3.9,.1], window:[wide.x+wide.w/2,inner], watch:[wide.x+wide.w/2,.62],
  // Lying down with the head by the door, the window and the fire both in sight.
  bed:{u:4.18,v:-.80,rise:.78}, bedLook:[2.9,.62], facing:[3.0,.35],
  lamp:[wide.x+wide.w-.10,wide.y+.29,inner+.06], glass:[wide.x+wide.w/2,wide.y+.5,half+.05], flue:add3(chimney,[.26,1.96,.23]),
  under:{uMin:x0,uMax:x1+.2,vMin:-half-.2,vMax:half+.2,height:ridge},
  solid(u,v,r) {
    return u>gable-r || Math.abs(v)>inner-r || Math.hypot(u,v)<2.27+r || u<hearth.x1+r && v>hearth.z-r ||
      u>bunk.x0-r && u<bunk.x1+r && v<bunk.z+r;
  }
};

// The outside of the house after so much of the mending (addLodge). A new roof is laid whole and has not greyed yet. The old one has let
// go of a shingle in six.
export const lodgeWorks=works=>({
  ...works.includes('roof') ? {roof:{missing:0,stock:.72},trim:.8} : {roof:{missing:.17}},
  chimney:works.includes('stove') && chimneyPot, window:works.includes('window') && seaWindow
});

// The room from inside. `works` lists the steps of the mending that are done.
export function buildLodgeRoom(B,{shaft,stone,works}) {
  const [roofed,stove,window,glass]=['roof','stove','window','barometer'].map(step=>works.includes(step));
  const plaster=masonry(stone,.375,true), bare=masonry(stone,.875,true);
  const piece=(xa,ya,za,xb,yb,zb,material=plaster)=>block(B,[xa,ya,za],[xb-xa,0,0],[0,yb-ya,0],[0,0,zb-za],limewash,material);
  // Boards worn pale down the middle, laid on the rubble.
  for(let i=0;i<10;i++) board(B,[1.9,floor-.05,-inner+i*2*inner/10],[gable-1.9,0,0],[0,0,2*inner/10-.012],[0,.05-.006*chance(i),0],{seed:1210+i,rub:i>2 && i<7 ? .62 : .25,stock:.14});
  piece(1.6,.2,-half,x1,eaves+.02,-inner);
  const opening=window ? wide : null;
  if(opening) {
    const {x,y,w,h}=opening;
    piece(1.6,.2,inner,x,eaves+.02,half); piece(x+w,.2,inner,x1,eaves+.02,half);
    piece(x,.2,inner,x+w,y,half); piece(x,y+h,inner,x+w,eaves+.02,half);
    windowBars(B,half-.05,.045);
    board(B,[x-.06,y-.02,inner-.09],[w+.12,0,0],[0,0,thick+.02],[0,.035,0],{seed:1520,rub:.5});
  } else {
    piece(1.6,.2,inner,x1,eaves+.02,half);
    // Daylight where the dropped shutter does not meet the other.
    const {x,y,w,h}=shuttered; board(B,[x,y,inner-.03],[0,h,0],[w*.47,0,0],[0,0,.03],{seed:151,coat:.4}); board(B,[x+w*.53,y-.02,inner-.03],[-.02,h,0],[w*.47,0,0],[0,0,.03],{seed:161,coat:.4});
  }
  // The gable, with the door in it.
  const door={z0:-.90,z1:.06,top:2.44};
  piece(gable,.2,-half,x1,eaves+.02,door.z0); piece(gable,.2,door.z1,x1,eaves+.02,half); piece(gable,door.top,door.z0,x1,eaves+.02,door.z1);
  B.tri([gable,eaves,-half],[gable,eaves,half],[gable,ridge,0],limewash,plaster); B.tri([gable,eaves,half],[gable,eaves,-half],[gable,ridge,0],limewash,plaster);
  for(let i=0;i<5;i++) board(B,[x1-.06,floor,door.z0+i*.192],[0,door.top-floor,0],[0,0,.186],[.04,0,0],{seed:210+i,coat:.3,rub:.2,material:agedPaint});
  for(const up of [.32,1.42]) board(B,[x1-.09,floor+up,door.z0+.03],[0,0,.90],[0,.13,0],[.03,0,0],{seed:220+up*10,coat:.25,rub:.3,material:agedPaint});
  block(B,[x1-.13,floor+.90,door.z1-.16],[.05,0,0],[0,.035,0],[0,0,.13],ironColour,rustedIron);
  roofInside(B,roofed);
  // The outside of the shaft is the end wall, and the way up opens in it.
  B.cyl([0,.2,0],[0,ridge+.2,0],shaft(.2),shaft(ridge+.2),36,limewash,masonry(stone,.25));
  const face=shaft(floor)+.03, dark=[.010,.010,.011];
  B.quad([face,floor,.30],[face,floor,-.50],[face,floor+1.86,-.50],[face,floor+1.86,.30],dark,0);
  for(const z of [-.60,.30]) piece(face-.22,floor-.1,z,face+.07,floor+1.90,z+.10,bare);
  piece(face-.22,floor+1.86,-.64,face+.09,floor+2.06,.44,bare); piece(face-.3,floor-.1,-.50,face+.13,floor+.10,.30,bare);
  hearthCorner(B,stone,stove);
  bunkCorner(B,stove);
  if(window) windowSeat(B,glass);
  // Whoever left hung the oilskin by the door and never came back for it.
  for(const [z,seed] of [[.30,1601],[.52,1602],[.74,1603]]) addSpar(B,{from:[gable+.02,2.28,z],to:[gable-.10,2.33,z],radius:()=>.014,seed,finish:()=>[0,.3,.2],sides:6,steps:2},agedTimber);
  oilskin(B,[gable-.03,2.27,.52]);
}

// A long coat on its peg, falling in folds from the shoulders.
function oilskin(B,[x,y,z]) {
  const rows=8, columns=14, long=1.18;
  const at=(i,j)=>{
    const t=j/rows, q=2*i/columns-1, wide=t<.16 ? .05+.95*t : .20+.05*(t-.16), fold=.020*Math.sin(5.3*q*(1+.15*t)+1.1)+.012*Math.sin(11*q+3*t);
    return [x-.035-.085*(1-q*q)**.6*Math.min(1,3*t)-fold*t,y-long*t-.045*q*q*(1-t),z+wide*q+.02*Math.sin(4*t)];
  };
  for(let j=0;j<rows;j++) for(let i=0;i<columns;i++) B.quad(at(i,j),at(i,j+1),at(i+1,j+1),at(i+1,j),[.105,.086,.040],0);
}

function roofInside(B,sound) {
  const rise=ridge-eaves, slope=Math.hypot(rise,inner), rows=7;
  for(const side of [1,-1]) {
    // Under new shingles no sky shows between the boards, nor where they stop short of the shaft and the wall head.
    if(sound) block(B,[1.2,eaves-.02,side*(half+.02)],[x1-1.2,0,0],[0,rise+.04,-side*(half+.02)],[0,.03,side*.026],[.016,.014,.012],0);
    for(let i=0;i<rows;i++) for(let n=0;n<3;n++) {
      const seed=1300+i*13+n*5+(side>0 ? 0 : 97);
      // Where the shingles went, the battens rotted after them.
      if(!sound && chance(seed)<.20) continue;
      const a=i/rows, b=(i+.93)/rows, xa=2.0+n*1.12;
      board(B,[xa,eaves+rise*a,side*half*(1-a)],[Math.min(1.10,gable+.02-xa),0,0],[0,rise*(b-a),-side*half*(b-a)],[0,-.02,-side*.012],{seed,rub:.05,stock:sound && chance(seed+2)<.5 ? .85 : .1});
    }
    for(const x of [2.75,3.65,4.55]) board(B,[x,eaves-.04,side*(half-.08)],[0,rise-.02,-side*(half-.08)],[.09,0,0],[0,-.11*inner/slope,-side*.11*rise/slope],{seed:1400+x*10+side,rub:.1,stock:.1});
  }
  for(const x of [2.75,4.55]) board(B,[x-.02,eaves-.13,-half+.1],[0,0,2*half-.2],[.10,0,0],[0,.13,0],{seed:1440+x*3,rub:.2,stock:.1});
}

// The twenty faces of a lump of broken charcoal, before it is knocked out of true.
const lump=(()=>{
  const t=(1+Math.sqrt(5))/2, n=1/Math.hypot(1,t);
  const at=[[-1,t,0],[1,t,0],[-1,-t,0],[1,-t,0],[0,-1,t],[0,1,t],[0,-1,-t],[0,1,-t],[t,0,-1],[t,0,1],[-t,0,-1],[-t,0,1]].map(p=>scale3(p,n));
  return [[0,11,5],[0,5,1],[0,1,7],[0,7,10],[0,10,11],[1,5,9],[5,11,4],[11,10,2],[10,7,6],[7,1,8],[3,9,4],[3,4,2],[3,2,6],[3,6,8],[3,8,9],[4,9,5],[2,4,11],[6,2,10],[8,6,7],[9,8,1]].map(f=>f.map(i=>[...at[i],i]));
})();
// One coal. Its colour channels say where on the lump a point is and which lump: hearthCoal in boat.frag.wgsl reads the ash and the heat from them.
function coal(B,at,size,seed) {
  const skew=.5*(chance(seed)-.5), high=.60+.32*chance(seed+1), deep=.64+.40*chance(seed+2), turn=TAU*chance(seed+3), c=Math.cos(turn), s=Math.sin(turn), which=1+8*chance(seed+4);
  const point=([a,b,d,i])=>{ const r=.72+.5*chance(seed+5+i), u=a*r, h=b*r, v=d*r, x=size*(u*(1.25+skew)+h*skew), z=size*deep*v; return [at[0]+x*c-z*s,at[1]+size*high*h,at[2]+x*s+z*c]; };
  for(const face of lump) B.tri(...face.map(point),face.map(([u,h])=>[u,h,which]),hearthCoal);
}

// An open hearth raised to the knee, under a hood that leads into the chimney.
function hearthCorner(B,stone,sound) {
  const {x0:a,x1:b,z,top}=hearth, bare=masonry(stone,.875,true), soot=[.052,.045,.039], w=b-a;
  const courses=[[.20,3],[.20,2]];
  let y=floor;
  for(const [row,[h,count]] of courses.entries()) {
    for(let i=0;i<count;i++) block(B,[a+i*w/count+.004,y,z+.01*chance(row*7+i)],[w/count-.010,0,0],[0,h-.008,0],[0,0,inner-z],limewash,hewnStone(chance(row*3+i+40)));
    y+=h;
  }
  // Fire has blackened the back and the cheeks.
  block(B,[a+.13,top,inner-.10],[w-.26,0,0],[0,.72,0],[0,0,.10],soot,0);
  for(const x of [a,b-.13]) block(B,[x,top,z+.12],[.13,0,0],[0,.74,0],[0,0,inner-z-.12],limewash,bare);
  if(!sound) {
    // The hood came down on the hearth, and years of rain and straw on top of it.
    for(let i=0;i<9;i++) { const s=1700+i*9, l=.16+.20*chance(s), at=[a+.14+chance(s+1)*(w-.3),top+.02+.20*chance(s+2)**2,z+.14+.40*chance(s+3)], turn=TAU*chance(s+4), c=Math.cos(turn), n=Math.sin(turn);
      block(B,at,[l*c,.06*(chance(s+5)-.5),l*n],[.03,.6*l,0],[-.7*l*n,0,.7*l*c],limewash,hewnStone(chance(s+6))); }
    for(let i=0;i<7;i++) { const s=1800+i*5, turn=TAU*chance(s); board(B,[3.0+1.3*chance(s+1),floor+.01+.012*i,-.30+.8*chance(s+2)],[.42*Math.cos(turn),.01,.42*Math.sin(turn)],[-.17*Math.sin(turn),.012,.17*Math.cos(turn)],[0,.018,0],{seed:s,rub:.1}); }
    return;
  }
  // The mantel, the hood drawing in above it, and the flue through the roof.
  board(B,[a-.05,top+.72,z+.02],[w+.10,0,0],[0,.13,0],[0,0,.15],{seed:1610,rub:.35,stock:.55});
  const low=top+.85, flue=[chimney[0],chimney[0]+.52,chimney[2]], high=low+.95;
  const ring=(xa,xb,za,h)=>[[xa,h,inner],[xa,h,za],[xb,h,za],[xb,h,inner]], foot=ring(a,b,z+.08,low), neck=ring(flue[0]-.04,flue[1]+.04,flue[2]+.02,high);
  for(let i=0;i<3;i++) B.quad(foot[i],neck[i],neck[i+1],foot[i+1],limewash,masonry(stone,.25,true));
  block(B,[flue[0]-.04,high,flue[2]+.02],[.60,0,0],[0,1.2,0],[0,0,inner-flue[2]-.02],limewash,masonry(stone,.25,true));
  // A bar across the hood with a kettle on it. The grate is the camp's, and comes out only when there is a fish to lay on it.
  B.cyl([a,top+.66,z+.44],[b,top+.66,z+.44],.013,.013,6,ironColour,rustedIron);
  const pot=[b-.24,top+.36,z+.44]; B.cyl(pot,add3(pot,[0,.13,0]),.095,.080,12,[.045,.043,.041],rustedIron,true); B.cyl(add3(pot,[0,.13,0]),add3(pot,[0,.165,0]),.080,.022,12,[.045,.043,.041],rustedIron,true);
  B.cyl(add3(pot,[.08,.07,0]),add3(pot,[.16,.135,0]),.020,.012,6,ironColour,rustedIron,true); B.cyl(add3(pot,[0,.16,0]),add3(pot,[0,.30,0]),.008,.008,5,ironColour,rustedIron);
  // Charred billets, and what glows under them while the fire is in (its light is the second lamp).
  for(const [i,{u,v,endU,endV}] of billets.entries()) addSpar(B,{from:[2.82+u,top+.05+.045*i,.82+v],to:[2.82+endU,top+.055+.045*i,.82+endV],radius:()=>.034,seed:1660+i,finish:()=>[0,-.6,.02],sides:7,steps:3},agedTimber);
  for(let i=0;i<54;i++) { const s=1680+i*20, r=.20*Math.sqrt(chance(s)), q=TAU*chance(s+1), size=.012+.022*chance(s+2)**2; coal(B,[2.82+r*Math.cos(q),top+.4*size,.82+r*Math.sin(q)],size,s+3); }
  // The old roof, split for kindling.
  for(let i=0;i<13;i++) { const row=i<6 ? 0 : i<11 ? 1 : 2, col=i-[0,6,11][row], s=1720+i; addSpar(B,{from:[3.32+col*.098+row*.049,floor+.05+.085*row,inner-.36-.05*chance(s)],to:[3.32+col*.098+row*.049,floor+.05+.085*row,inner-.02],radius:()=>.040+.010*chance(s+2),seed:s,finish:()=>[0,-.1,.3],sides:6,steps:2},agedTimber); }
}

function bunkCorner(B,made) {
  const {x0:a,x1:b,z}=bunk, seat=floor+.42, w=b-a;
  for(const x of [a,b-.07]) board(B,[x,floor,z-.07],[0,.72,0],[.07,0,0],[0,0,.07],{seed:1330+x,rub:.4});
  board(B,[a,seat-.13,z-.05],[w,0,0],[0,.20,0],[0,0,.035],{seed:1340,rub:.55});
  for(let i=0;i<4;i++) if(made || i!==2) board(B,[a,seat-.06,-inner+i*.145],[w,0,0],[0,0,.138],[0,.028,0],{seed:1345+i});
  if(!made) return;
  // A straw tick, a blanket folded back and a pillow of the same sailcloth.
  const cloth=[.44,.40,.32], wool=[.105,.125,.145];
  const pad=(xa,xb,za,zb,y,h,colour)=>{ const r=.05, at=(x,yy,zz)=>[x,yy,zz]; B.box(xa,y,za,xb,y+h-r,zb,colour,0);
    const p=[[xa,za],[xb,za],[xb,zb],[xa,zb]], q=[[xa+r,za+r],[xb-r,za+r],[xb-r,zb-r],[xa+r,zb-r]];
    for(let i=0;i<4;i++) { const j=(i+1)%4; B.quad(at(p[i][0],y+h-r,p[i][1]),at(q[i][0],y+h,q[i][1]),at(q[j][0],y+h,q[j][1]),at(p[j][0],y+h-r,p[j][1]),colour,0); }
    B.quad(at(q[0][0],y+h,q[0][1]),at(q[3][0],y+h,q[3][1]),at(q[2][0],y+h,q[2][1]),at(q[1][0],y+h,q[1][1]),colour,0); };
  pad(a+.02,b-.02,-inner+.02,z-.06,seat-.03,.13,cloth); pad(a+.01,b-.78,-inner+.01,z-.035,seat+.05,.09,wool); pad(b-.42,b-.08,-inner+.06,z-.12,seat+.09,.11,scale3(cloth,1.12));
}

// What the watch needs: a lamp on the sill, a shelf for the book, and the glass on the wall beside the window.
function windowSeat(B,glass) {
  const {x,y,w}=wide, sill=y+.017;
  const at=[lodgeRoom.lamp[0],sill,lodgeRoom.lamp[2]], up=(h,dx=0)=>add3(at,[dx,h,0]);
  B.cyl(up(0),up(.035),.062,.055,14,[.33,.211,.093],cabinBrass,true); B.cyl(up(.035),up(.12),.050,.040,14,[.33,.211,.093],cabinBrass,true);
  B.cyl(up(.12),up(.16),.028,.026,10,[.33,.211,.093],cabinBrass,true); B.cyl(up(.16),up(.235),.013,.004,7,[1,1,1],3,true);
  for(let i=0;i<4;i++) { const q=(i+.5)*TAU/4; B.cyl(add3(at,[.035*Math.cos(q),.13,.035*Math.sin(q)]),add3(at,[.028*Math.cos(q),.32,.028*Math.sin(q)]),.0035,.0035,4,ironColour,rustedIron); }
  B.cyl(up(.31),up(.35),.036,.020,10,[.33,.211,.093],cabinBrass,true);
  if(!glass) return;
  // The glass: a brass case, a pale dial, a mark for every ten hectopascals and two hands.
  const c=[x+w+.28,y+.52,inner-.005], out=(r,q,d)=>[c[0]+r*Math.sin(q),c[1]+r*Math.cos(q),c[2]-d];
  board(B,[c[0]-.17,c[1]-.30,inner-.022],[0,.62,0],[.34,0,0],[0,0,.022],{seed:1550,rub:.2,coat:.1});
  B.cyl([...c.slice(0,2),c[2]-.02],[...c.slice(0,2),c[2]-.085],.145,.140,24,[.33,.211,.093],cabinBrass);
  for(let i=0;i<24;i++) { const p=i*TAU/24, q=p+TAU/24;
    B.tri(out(0,0,.070),out(.126,q,.070),out(.126,p,.070),[.50,.46,.36],2);
    B.quad(out(.126,p,.086),out(.126,q,.086),out(.145,q,.085),out(.145,p,.085),[.33,.211,.093],cabinBrass); }
  const hand=(q,r,wide,d,colour)=>{ const s=q+TAU/4; B.tri(add3(out(r,q,d),[0,0,0]),out(wide,s+TAU/2,d),out(wide,s,d),colour,2); };
  for(let i=-5;i<=5;i++) { const q=i*.42, a=out(.118,q-.02,.072), b=out(.118,q+.02,.072), e=out(.098,q+.02,.072), f=out(.098,q-.02,.072); B.quad(a,f,e,b,[.03,.026,.022],2); }
  hand(.30,.100,.009,.076,[.02,.018,.016]); hand(-.22,.088,.006,.080,[.30,.19,.08]);
}
