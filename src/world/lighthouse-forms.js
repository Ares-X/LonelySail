import { TAU, add3, scale3 } from '../core/math.js';
import { chance } from '../vessels/parts/aged-timber.js';
import { vesselMaterial } from '../vessels/materials.js';
import { addGallery, addGlazing, addLantern, addShoreOilBurner, buildLighthouse } from './lighthouse-mesh.js';
import {
  block, board, course, ironColour, keep, limewash, masonry, plankDoor, post, quoins, roundShingles, shaft, shingles, slit, stoneKinds
} from './lighthouse-parts.js';

// The towers a captain can mend, by sea. Each is its own building, and says where a visitor can stand.
// Metres from the tower's axis. u points at the landing unless `turn` fixes it, v is to the right of someone looking
// out to sea along u, y is up from the mesh's foot, which lies .35 m below the ground beside it.
//   turn     bearing of u in the world's x–z plane
//   landing  where the boat's crew steps ashore
//   gallery  height of the walk round the lamp, ring its inner and outer radius, lens the height of the flame
//   door     where a visitor stands at it, bench the seat, solid(u,v,r) what stops a visitor of radius r
//   build    (B, {done, lit, ground}): done lists the finished steps of the repair, ground(u,v) is the height of the turf
const {rustedIron,cabinWick,cabinBrass,agedPaint}=vesselMaterial;
const floor=.35;
const inside=(x0,x1,z0,z1)=>(u,v,r)=>u>x0-r && u<x1+r && v>z0-r && v<z1+r;
const round=(x,z,radius)=>(u,v,r)=>Math.hypot(u-x,v-z)<radius+r;
const any=(...shapes)=>(u,v,r)=>shapes.some(shape=>shape(u,v,r));

const burner=(B,lens,lit)=>addShoreOilBurner(B,0,lens,0,.36,lit?cabinWick:rustedIron);
// The last can of oil, empty, on its side behind the burner.
function emptyCan(B,up) {
  const tin=[.21,.19,.155];
  B.cyl([-.62,18.86+up,-.66],[-.29,18.86+up,-.87],.115,.115,12,tin,2,true);
  B.cyl([-.29,18.86+up,-.87],[-.21,18.86+up,-.92],.034,.026,8,tin,2,true);
}

// Stones somebody limewashed and stacked, so the keeper could walk down to the boat in the dark.
function cairns(B,ground,path) {
  const cairn=masonry(stoneKinds.sandstone,.25,true);
  for(const [i,[x,z]] of path.entries()) {
    const y=ground(x,z), turn=i*1.9;
    for(const [low,high,wide,narrow,shift] of [[-.35,.24,.39,.30,0],[.22,.43,.27,.20,.045],[.41,.56,.165,.085,-.03]]) {
      const dx=shift*Math.cos(turn), dz=shift*Math.sin(turn);
      B.cyl([x+dx,y+low,z+dz],[x+dx,y+high,z+dz],wide,narrow,9,scale3(limewash,.90+.05*(i%3)),cairn,true);
    }
  }
}

function plankBench(B,{x0,x1,z0,z1},yard,seed) {
  for(let i=0;i<2;i++) board(B,[x0+.205*i,yard+.415,z0-.02*i],[0,0,z1-z0+.03*i],[.195,0,0],[0,.045,0],{seed:seed+i,rub:.45,stock:.25});
  for(const z of [z0+.12,z1-.18]) board(B,[x0+.03,yard-.3,z],[0,.715,0],[x1-x0-.06,0,0],[0,0,.055],{seed:seed+5+z,rub:.05});
}

/* ---------------- Turnsail Basin: the banded sandstone tower with a lodge and a porch ---------------- */

const [offX,offZ]=[184/Math.hypot(184,220),220/Math.hypot(184,220)];
const roseAlong=(metres,aside=0)=>[offX*metres+offZ*aside,offZ*metres-offX*aside];
const roseBench={x0:5.62,x1:6.02,z0:.36,z1:1.32}, rosePosts=[[6.95,-1.32],[6.95,1.32]];

function rosePorch(B,ground) {
  // The ground falls away a little from the shaft to the porch.
  const yard=ground(6.3,.8), stone=masonry(stoneKinds.sandstone,.875,true);
  // Two flags for a step, the outer one sunk.
  block(B,[5.5,yard-.3,-1.02],[.44,0,0],[0,floor+.07-yard+.3,0],[0,0,1.24],limewash,stone);
  block(B,[5.95,yard-.32,-1.06],[.40,-.012,0],[.01,floor+.03-yard+.3,0],[0,0,1.30],limewash,stone);
  plankDoor(B,{x:5.50,sill:floor+.07,seed:200});
  // Lean-to roof on two posts, over the step and the bench.
  const eave=2.50, ridge=2.90, out=7.12, half=1.56;
  for(const [i,[x,z]] of rosePosts.entries()) {
    post(B,x,yard-.4,z,eave-.03,.115,241+i,{coat:.12,rub:.12});
    // A brace from each post to the plate.
    board(B,[x-.03,eave-.60,z-.01*Math.sign(z)],[0,.50,-.46*Math.sign(z)],[.06,0,0],[0,.05,.05*Math.sign(z)],{seed:245+i});
  }
  board(B,[6.89,eave-.06,-half-.06],[0,0,2*half+.12],[.12,0,0],[0,.12,0],{seed:250,rub:.05});
  for(const [i,z] of [-1.42,-.72,0,.72,1.42].entries()) board(B,[5.44,ridge-.09,z-.03],[out-5.42,eave-ridge+.02,0],[0,0,.06],[0,.085,0],{seed:255+i});
  shingles(B,{eave:[out+.07,eave+.03,-half-.05],along:[0,0,2*half+.10],up:[5.47-out-.07,ridge-eave+.02,0],seed:3301,row:.34,missing:.09});
  plankBench(B,roseBench,yard,270);
  // A broom nobody came back for.
  board(B,[5.56,yard-.02,1.36],[.05,1.36,.06],[.028,0,0],[0,0,.028],{seed:281,rub:.5});
}

const rose={
  turn:0, landing:roseAlong(166), watch:roseAlong(27,7), lens:19.4, gallery:18.4, ring:[1.52,1.84],
  door:[6.35,-.4], bench:roseBench, wake:[6.45,.9], faces:roseAlong(400),
  solid:any(round(0,0,2.56),inside(1.5,5.5,-1.4,1.4),inside(roseBench.x0,roseBench.x1,roseBench.z0,roseBench.z1),...rosePosts.map(([x,z])=>round(x,z,.06))),
  build:(B,{done,lit,ground})=>buildLighthouse({on:B,furnish() {
    rosePorch(B,ground); cairns(B,ground,Array.from({length:8},(_,i)=>roseAlong(16+19.5*i,i%2?1.7:-1.7)));
    // The two lights that face the open sea are broken until the captain sets new ones.
    addGlazing(B,{broken:done.includes('glass') ? [] : [0,1]});
    burner(B,19.4,lit);
    if(!lit) emptyCan(B,0);
  }})
};

/* ---------------- Startide Sea: a squat keep of dark basalt with a pale lamp room on its roof ---------------- */

const keepUp=-7.62, keepTop=9.86, keepHalf=y=>2.62-.052*y;
const keepBench={x0:2.62,x1:3.04,z0:1.05,z1:2.15};

function gullNests(B) {
  // Weed, straw and a few quills, piled against the burner and in two of the window bays.
  for(const [n,[x,z,r,high]] of [[.05,.10,.62,.66],[.70,.50,.36,.27],[-.72,.40,.36,.24],[.10,.86,.30,.20]].entries()) for(let i=0;i<(n ? 120 : 300);i++) {
    const s=n*997+i, a=TAU*chance(s), d=r*Math.sqrt(chance(s+1)), y=18.74+keepUp+.02+high*(1-(d/r)**2)*Math.sqrt(chance(s+2)), turn=TAU*chance(s+3), long=.10+.16*chance(s+4);
    const dx=.5*long*Math.cos(turn), dz=.5*long*Math.sin(turn), at=[x+d*Math.cos(a),y,z+d*Math.sin(a)];
    const straw=chance(s+6)>.95 ? [.40,.39,.36] : scale3([.105,.076,.034],.45+1.1*chance(s+5));
    B.cyl([at[0]-dx,at[1]-.02,at[2]-dz],[at[0]+dx,at[1]+.05*chance(s+7),at[2]+dz],.0055,.003,3,straw,0);
  }
}

const star={
  landing:[66,0], watch:[25,9], lens:19.4+keepUp, gallery:keepTop, ring:[1.40,1.86],
  door:[5.75,0], bench:keepBench, wake:[3.75,1.6], faces:[400,0],
  solid:any(inside(-2.62,2.62,-2.62,2.62),inside(2.5,4.95,-.72,.72),inside(keepBench.x0,keepBench.x1,keepBench.z0,keepBench.z1),
    (u,v,r)=>{ const d=Math.hypot(u,v), a=Math.abs(Math.atan2(v,u)); return a>.95 && d>9.2-r && d<9.9+r; }),
  build(B,{done,lit,ground}) {
    const stone=stoneKinds.basalt, bare=masonry(stone,.875,true), wall=masonry(stone,.75,true);
    keep(B,{half:keepHalf(0),taper:.052,lifts:[[3.2,limewash],[6.4,limewash],[keepTop-.25,limewash]],material:wall});
    for(const [sx,sz] of [[1,1],[1,-1],[-1,1],[-1,-1]]) quoins(B,{x:sx*keepHalf(0),z:sz*keepHalf(0),y0:-.5,y1:keepTop-.5,sx,sz,stone,taper:.052});
    // A plinth, and a parapet carried out on plain stone brackets.
    const f=keepHalf(0)+.16, t=keepHalf(keepTop)+.20;
    block(B,[-f,-1.2,-f],[2*f,0,0],[0,1.72,0],[0,0,2*f],limewash,bare);
    for(const side of [0,1,2,3]) for(let i=-2;i<=2;i++) {
      const c=[1,0,-1,0][side], s=[0,1,0,-1][side], at=(o,w,y)=>[c*o-s*w,y,s*o+c*w], r=keepHalf(keepTop)-.1;
      const u=at(t-r,0,0), w=at(0,.26,0);
      block(B,at(r,i*.88-.13,keepTop-.74),u,[0,.44,0],w,limewash,bare);
    }
    block(B,[-t,keepTop-.32,-t],[2*t,0,0],[0,.32,0],[0,0,2*t],limewash,bare);
    for(const [x,z,dx,dz] of [[-t,-t,2*t,.24],[-t,t-.24,2*t,.24],[-t,-t+.24,.24,2*t-.48],[t-.24,-t+.24,.24,2*t-.48]]) {
      block(B,[x,keepTop,z],[dx,0,0],[0,.66,0],[0,0,dz],limewash,wall);
      block(B,[x-.03,keepTop+.66,z-.03],[dx+.06,0,0],[0,.09,0],[0,0,dz+.06],limewash,bare);
    }
    for(const [a,y] of [[0,5.1],[TAU/4,3.6],[TAU/4,7.1],[TAU/2,5.4],[-TAU/4,6.6]]) slit(B,a,y,keepHalf(y+.4)+.01,stone,{height:.62,width:.20});
    // The lamp room stands on a drum of pale rock that came from somewhere else.
    B.cyl([0,keepTop,0],[0,18.36+keepUp,0],1.27,1.24,28,limewash,masonry(stoneKinds.coral,.375));
    addLantern(B,{up:keepUp,k:.93}); addGlazing(B,{up:keepUp,k:.93});
    burner(B,19.4+keepUp,lit);
    if(!done.includes('nests')) gullNests(B);
    // Seven steps up to a door set above the reach of the winter sea.
    const yard=ground(4.6,0), rise=(1.72-yard)/7;
    for(let i=0;i<7;i++) block(B,[2.55,yard-.4,-.70+.012*(i%3)],[2.42-.33*i,0,0],[0,.4+rise*(i+1),0],[.01,0,1.38],limewash,bare);
    plankDoor(B,{x:keepHalf(2.6)+.03,sill:1.73,z:-.15,seed:5200,coat:.42});
    // Dressed stone does for a bench.
    const low=ground(2.9,1.6);
    block(B,[keepBench.x0-.1,low+.34,keepBench.z0],[.52,0,0],[0,.13,0],[0,0,1.1],limewash,bare);
    for(const z of [1.12,1.84]) block(B,[keepBench.x0-.08,low-.3,z],[.42,0,0],[0,.65,0],[0,0,.24],limewash,bare);
    // A dry wall of cleft basalt against the wind, open towards the landing.
    for(let i=0;i<150;i++) {
      const a=1.02+(TAU-2.04)*(i+.5)/150, tall=.95-.5*(chance(Math.floor(i/11)+.3)>.62)-.3*chance(i>>3);
      let y=ground(9.55*Math.cos(a),9.55*Math.sin(a))-.25;
      for(let j=0;y<ground(9.55*Math.cos(a),9.55*Math.sin(a))+tall;j++) {
        const s=i*13+j, h=.17+.13*chance(s), r=9.55+.12*(chance(s+1)-.5), wide=.40+.10*chance(s+2), deep=.46-.10*j*.4+.1*chance(s+3), b=a+.012*(j%2)+.01*(chance(s+4)-.5);
        const out=[Math.cos(b),.06*(chance(s+5)-.5),Math.sin(b)], along=[-Math.sin(b),.10*(chance(s+6)-.5),Math.cos(b)];
        block(B,add3([r*out[0],y,r*out[2]],add3(scale3(out,-deep/2),scale3(along,-wide/2))),scale3(out,deep),scale3(along,wide),[0,h-.01,0],limewash,bare);
        y+=h;
      }
    }
  }
};

/* ---------------- Capricorn Basin: a tall slim shaft in black and white, whose flash is made by turning shutters ---------------- */

const gyreUp=3.02, gyreAt=y=>2.08-.0435*y, gyreBench={x0:3.30,x1:3.70,z0:2.62,z1:3.78};
const charcoal=[.050,.051,.053];

function dome(B,y,r) {
  for(let i=0;i<6;i++) {
    const a=i*TAU/24, b=a+TAU/24;
    B.cyl([0,y+1.02*Math.sin(a),0],[0,y+1.02*Math.sin(b),0],r*Math.cos(a),Math.max(.12,r*Math.cos(b)),24,ironColour,rustedIron);
  }
}

// Brass-edged iron leaves on a ring. They are what gives the light its long and its short.
function shutters(B,freed) {
  const y0=18.86+gyreUp, y1=19.98+gyreUp, tilt=freed ? 0 : .075, r=.80;
  const at=(a,y)=>[r*Math.cos(a),y+tilt*Math.cos(a-.6),r*Math.sin(a)];
  for(const y of [y0,y1]) for(let i=0;i<28;i++) B.cyl(at(i*TAU/28,y),at((i+1)*TAU/28,y),.018,.018,5,[.33,.211,.093],cabinBrass);
  for(const [from,to] of [[1.95,2.95],[3.65,4.25],[5.1,6.2]]) for(let i=0;i<6;i++) {
    const a=from+(to-from)*i/6, b=from+(to-from)*(i+1)/6;
    B.quad(at(a,y0),at(a,y1),at(b,y1),at(b,y0),ironColour,rustedIron); B.quad(at(a,y0),at(b,y0),at(b,y1),at(a,y1),ironColour,rustedIron);
  }
  // The driving wheel under it, and the weight's chain down the middle of the stair.
  B.cyl([.45,18.76+gyreUp,.45],[.45,18.83+gyreUp,.45],.21,.21,14,ironColour,rustedIron,true);
  for(let i=0;i<14;i++) { const a=i*TAU/14; block(B,[.45+.20*Math.cos(a)-.018,18.765+gyreUp,.45+.20*Math.sin(a)-.018],[.036,0,0],[0,.06,0],[0,0,.036],ironColour,rustedIron); }
}

// The oil store: a low stone house under the hull of a boat somebody turned over.
function hullRoof(B,{x,z,length,width,y,seed}) {
  const stations=9, strakes=8;
  const at=(i,j)=>{
    const s=2*i/stations-1, full=1-.62*Math.abs(s)**2.6, a=Math.PI*j/(2*strakes);
    return [x+s*length/2*(1-.05*Math.sin(a)),y+width*.78*Math.sin(a)*(.93+.07*full)+.12*s*s,full*width*Math.cos(a)];
  };
  for(const side of [1,-1]) for(let j=0;j<strakes;j++) for(let i=0;i<stations;i++) {
    if(j===2 && side>0 && i===6) continue; // The hole that ended her sailing.
    const put=p=>[p[0],p[1],z+side*p[2]], a=put(at(i,j)), b=put(at(i+1,j)), c=put(at(i,j+1)), d=put(at(i+1,j+1));
    const u=add3(b,scale3(a,-1)), v=scale3(add3(add3(c,scale3(a,-1)),add3(d,scale3(b,-1))),.53);
    const n=[0,.026*Math.sin(Math.PI*(j+.5)/(2*strakes))+.004,side*.026*Math.cos(Math.PI*(j+.5)/(2*strakes))];
    board(B,add3(a,scale3(n,.3*(strakes-j)/strakes)),u,v,n,{seed:seed+j*17+(side>0?0:400),coat:.34+.2*chance(j+side),stock:.08});
  }
  for(let i=0;i<stations;i++) { const a=at(i,strakes), b=at(i+1,strakes); board(B,[a[0],a[1]+.0,z-.045],[b[0]-a[0],b[1]-a[1],0],[0,0,.09],[0,.10,0],{seed:seed+903,coat:.2,rub:.2}); }
}

const gyre={
  landing:[138,0], watch:[29,8], lens:19.4+gyreUp, gallery:18.4+gyreUp, ring:[1.30,1.60],
  door:[3.55,-.35], bench:gyreBench, wake:[4.35,3.2], faces:[400,0],
  solid:any(round(0,0,2.42),inside(1.4,2.72,-1.12,.55),inside(-1.75,3.0,2.45,4.95),inside(gyreBench.x0,gyreBench.x1,gyreBench.z0,gyreBench.z1)),
  build(B,{done,lit,ground}) {
    const stone=stoneKinds.sandstone, top=17.75+gyreUp;
    shaft(B,{radius:gyreAt(0),taper:.0435,foot:-1.2,lifts:[[3.5,limewash],[6.9,charcoal],[10.3,limewash],[13.7,charcoal],[17.1,limewash],[top,charcoal]],material:masonry(stone,.25)});
    course(B,-1.2,.55,2.42,stone); course(B,.53,.80,2.24,stone);
    course(B,top-.42,top-.14,gyreAt(top)+.09,stone);
    for(let i=0;i<5;i++) slit(B,2.2+i*1.79,3.5+3.4*i,gyreAt(3.8+3.4*i),stone);
    addGallery(B,{stone,up:gyreUp,k:.87,inner:gyreAt(top)});
    addLantern(B,{up:gyreUp,k:.87,roof:(up,k)=>dome(B,20.53+up,1.44*k)}); addGlazing(B,{up:gyreUp,k:.87});
    burner(B,19.4+gyreUp,lit);
    shutters(B,done.includes('gear'));
    // A deep stone doorway, just wide enough for one person with a can in each hand.
    const m=masonry(stone,.375,true), bare=masonry(stone,.875,true), yard=ground(3,-.3);
    block(B,[1.3,-.6,-1.12],[1.36,0,0],[0,3.28,0],[0,0,1.66],limewash,m);
    block(B,[1.3,2.66,-1.20],[1.46,0,0],[0,.17,0],[0,0,1.82],limewash,bare);
    block(B,[2.6,yard-.4,-.98],[.60,0,0],[0,.4+floor+.06-yard,0],[0,0,1.36],limewash,bare);
    plankDoor(B,{x:2.67,sill:floor+.07,z:-.42,seed:6200,coat:.58});
    const base=Math.min(ground(-1.7,4.9),ground(3,4.9),ground(-1.7,2.5),ground(3,2.5));
    B.box(-1.70,base-.5,2.50,2.96,1.98,4.90,limewash,masonry(stone,.625,true));
    for(const [x,sx] of [[2.96,1],[-1.70,-1]]) for(const [z,sz] of [[4.90,1],[2.50,-1]]) quoins(B,{x,z,y0:base-.1,y1:1.95,sx,sz,stone});
    hullRoof(B,{x:.63,z:3.70,length:5.9,width:1.46,y:1.93,seed:6400});
    plankBench(B,gyreBench,ground(3.5,3.2),6300);
    // Ship's timbers set on end mark the way over the flats, each with a cap of tin.
    for(let i=0;i<9;i++) {
      const x=17+18.5*i, z=i%2 ? 1.6 : -1.6, y=ground(x,z), tall=1.25+.35*chance(i+.4), lean=.20*(chance(i)-.5);
      board(B,[x-.07,y-.6,z-.07],[lean,tall+.6,.16*(chance(i+9)-.5)],[.14,0,0],[0,0,.14],{seed:6500+i,coat:.15,rub:.2});
      B.cyl([x+lean,y+tall-.02,z],[x+lean,y+tall+.07,z],.125,.02,8,[.5,.5,.47],2,true);
    }
  }
};

/* ---------------- Jadefloat Atoll: an eight-sided timber tower, tall enough to see over the trees, with creeper to the lamp ---------------- */

const groveUp=3.2, groveTop=20.7, groveAt=y=>2.90-.062*y, groveBench={x0:3.16,x1:3.56,z0:.98,z1:2.04};
const leafTones=[[.050,.092,.026],[.072,.118,.032],[.036,.071,.024],[.105,.128,.038]];

// One face of the octagon: its middle bearing, and points on it across (-1…1), up, and out from the wall.
const face=k=>{
  const a=k*TAU/8, out=[Math.cos(a),0,Math.sin(a)], side=[-out[2],0,out[0]];
  return {out,side,at:(s,y,d=0)=>{ const r=groveAt(y); return add3(scale3(out,r*Math.cos(TAU/16)+d),add3(scale3(side,s*r*Math.sin(TAU/16)),[0,y,0])); }};
};

function clapboards(B,y0,y1) {
  for(let k=0;k<8;k++) {
    const {at,out}=face(k), lines=Math.round((y1-y0)/.232), step=(y1-y0)/lines;
    // The dark inside, far enough back that it never shows through whole boards from out at sea.
    B.quad(at(-1,y0,-.34),at(-1,y1,-.34),at(1,y1,-.34),at(1,y0,-.34),[.012,.011,.010],0);
    for(let j=0;j<lines;j++) {
      const s=7100+k*131+j*3, y=y0+j*step;
      if(chance(s+.2)<.028) continue;
      // Some boards were too short, and a few hang by one nail.
      const cut=chance(s+.6)<.4 ? .1+.6*chance(s+.7) : 1, droop=chance(s+.9)<.05 ? -.13 : 0;
      for(const [from,to,n] of cut<1 ? [[-1,cut-.006,0],[cut,1,1]] : [[-1,1,0]]) {
        const a=at(from,y,.012), b=at(to,y,.012), u=add3(b,scale3(a,-1));
        u[1]+=droop*(n || cut===1);
        board(B,a,u,add3(at(from,y+step*1.14,-.012),scale3(a,-1)),scale3(out,.021),{seed:s+n*57,coat:.68-.45*chance(s+4)*(1-.3*y/y1),rub:.05,stock:.10+(chance(s+8)>.95 ? .5 : 0),material:agedPaint});
      }
    }
  }
  for(let k=0;k<8;k++) {
    const a=(k+.5)*TAU/8, p=(y,r)=>[(groveAt(y)+r)*Math.cos(a),y,(groveAt(y)+r)*Math.sin(a)], u=add3(p(y1,.02),scale3(p(y0,.02),-1));
    const out=[Math.cos(a),0,Math.sin(a)], side=[-out[2],0,out[0]];
    board(B,add3(p(y0,-.05),scale3(side,-.075)),u,scale3(side,.15),scale3(out,.075),{seed:7900+k,coat:.5,material:agedPaint});
  }
}

function leaf(B,at,along,up,size,tone) {
  const tip=add3(at,scale3(along,size)), l=add3(add3(at,scale3(along,.45*size)),scale3(up,.34*size)), r=add3(add3(at,scale3(along,.45*size)),scale3(up,-.34*size));
  for(const [a,b,c] of [[at,l,tip],[at,tip,l],[at,tip,r],[at,r,tip]]) B.tri(a,b,c,tone,0);
}

// Creeper climbs the corners from the wet side. While nobody has cut it, it closes over the lamp room as well.
function creeper(B,wild) {
  // Twenty-four stems from the ground; sixteen more that have rooted in the gallery and run round the glass.
  for(let n=0;n<(wild ? 40 : 24);n++) {
    let a=n<24 ? 1.6+n*.17+.25*chance(n) : n*TAU/16, y=n<24 ? .2 : groveTop+.4;
    const reach=n>=24 ? groveTop+2.4+1.3*chance(n) : wild ? (n%2 ? 22.9 : 14)*(.74+.30*chance(n+.5)) : 9.5*(.45+.55*chance(n+.5));
    const radius=h=>h<groveTop ? groveAt(h)+.05 : h<groveTop+1.1 ? 1.72 : 1.40-.10*(h-groveTop-1.1);
    let last=[radius(y)*Math.cos(a),y,radius(y)*Math.sin(a)];
    for(let i=0;y<reach;i++) {
      const s=n*211+i;
      y+=.16+.08*chance(s); a+=(n<24 ? .13 : .42)*(chance(s+1)-.48)+.03*Math.sin(i*.4+n);
      const r=radius(y)+.03*chance(s+2), next=[r*Math.cos(a),y,r*Math.sin(a)], thin=.020*(1-.7*y/reach)+.004;
      B.cyl(last,next,thin,thin,4,[.062,.047,.028],2);
      const out=[Math.cos(a),0,Math.sin(a)], side=[-out[2],0,out[0]];
      for(let q=0;q<4;q++) {
        const turn=TAU*chance(s+q*3+5), along=add3(add3(scale3(side,Math.cos(turn)),[0,.75*Math.sin(turn)-.35,0]),scale3(out,.45+.3*chance(s+q)));
        leaf(B,add3(last,scale3(out,.03)),along,add3(scale3(side,-Math.sin(turn)),[0,Math.cos(turn),0]),.13+.12*chance(s+q*7+2),leafTones[Math.floor(4*chance(s+q*11))]);
      }
      last=next;
    }
  }
}

const grove={
  landing:[42,0], watch:[19,7], lens:19.4+groveUp, gallery:18.4+groveUp, ring:[1.52,1.86],
  door:[4.0,-.35], bench:groveBench, wake:[4.2,1.5], faces:[400,0],
  solid:any(round(0,0,3.05),inside(groveBench.x0,groveBench.x1,groveBench.z0,groveBench.z1)),
  build(B,{done,lit,ground}) {
    const coral=stoneKinds.coral, bare=masonry(coral,.75,true);
    // Coral blocks lift the sills out of the wet.
    for(let k=0;k<8;k++) {
      const a=(k+.5)*TAU/8, b=a+TAU/8, p=(r,q,y)=>[r*Math.cos(q),y,r*Math.sin(q)], low=3.14, high=3.06;
      B.quad(p(low,a,-2.2),p(high,a,.62),p(high,b,.62),p(low,b,-2.2),limewash,bare);
      B.tri(p(high,a,.62),[0,.62,0],p(high,b,.62),limewash,bare);
    }
    clapboards(B,.62,groveTop);
    // Shuttered windows up the stair, one to every other landing.
    for(const [k,y] of [[0,6.4],[7,11.6],[0,16.4],[3,8.8],[4,14.2]]) {
      const {at,out}=face(k), w=.34/(groveAt(y)*Math.sin(TAU/16)), up=add3(at(0,y+.95),scale3(at(0,y),-1));
      const plank=(from,to,low,high,deep,coat,n)=>board(B,at(from,y+low,.02),add3(at(from,y+high,.02),scale3(at(from,y+low,.02),-1)),add3(at(to,y+low,.02),scale3(at(from,y+low,.02),-1)),scale3(out,deep),{seed:7950+k*9+n+y,coat,material:agedPaint});
      for(let i=0;i<4;i++) plank(-w+.5*w*i,-w+.5*w*(i+.94),0,.95,.045,.75-.2*chance(i+y),i);
      for(const [i,s] of [-1,1].entries()) plank(s*w-.05,s*w+.05,-.06,1.01,.08,.35,5+i);
      for(const [i,h] of [-.12,.96].entries()) board(B,at(-1.25*w,y+h,.02),add3(at(1.25*w,y+h,.02),scale3(at(-1.25*w,y+h,.02),-1)),scale3(up,.12),scale3(out,.10),{seed:7990+i+k,coat:.35});
    }
    // Gallery of planks on eight struts.
    const deck=18.33+groveUp;
    for(let k=0;k<8;k++) {
      const {at,out,side}=face(k);
      board(B,add3(at(0,deck-1.05,-.02),scale3(side,-.05)),add3(scale3(out,.62),[0,.86,0]),scale3(side,.10),add3(scale3(out,-.07),[0,.07,0]),{seed:7600+k,coat:.3});
      board(B,add3([0,deck-.17,0],add3(scale3(out,1.0),scale3(side,-.06))),scale3(out,1.22),scale3(side,.12),[0,.13,0],{seed:7610+k,coat:.3});
    }
    for(let i=0;i<34;i++) {
      const a=i*TAU/34, b=a+TAU/34*.94, out=[Math.cos((a+b)/2),0,Math.sin((a+b)/2)], side=[-out[2],0,out[0]], w=2*2.24*Math.sin(TAU/68)*.96;
      const rotten=!done.includes('deck') && [2,3,9,17,18,26].includes(i);
      if(rotten) continue;
      const fresh=[2,3,9,17,18,26].includes(i);
      board(B,add3([0,deck-.045,0],add3(scale3(out,1.02),scale3(side,-w/2))),scale3(out,1.22),scale3(side,w),[0,.045,0],{seed:7700+i,rub:.2,stock:fresh ? .95 : .12});
    }
    for(let k=0;k<8;k++) {
      const p=(q,y,r=2.14)=>[r*Math.cos(q*TAU/8),y,r*Math.sin(q*TAU/8)], [x,,z]=p(k,0);
      post(B,x,deck-.16,z,deck+1.0,.075,7800+k,{coat:.3,rub:.15});
      for(const y of [deck+.94,deck+.48]) { const a=p(k,y), u=add3(p(k+1,y),scale3(a,-1)); board(B,a,u,[0,.075,0],scale3([Math.cos((k+.5)*TAU/8),0,Math.sin((k+.5)*TAU/8)],.03),{seed:7820+k+y,coat:.25,rub:.4}); }
    }
    addLantern(B,{up:groveUp,k:.95,roof:(up,k)=>roundShingles(B,{y0:20.47+up,r0:1.86*k,y1:21.62+up,r1:.15,seed:4703})}); addGlazing(B,{up:groveUp,k:.95});
    burner(B,19.4+groveUp,lit);
    creeper(B,!done.includes('vines'));
    const yard=ground(3.6,-.3), sill=floor+.40;
    for(let i=0;i<2;i++) board(B,[2.76+.30*i,yard-.3,-1.0],[0,0,1.3],[.42,0,0],[0,(sill-yard)*(2-i)/2+.28,0],{seed:7850+i,rub:.3});
    plankDoor(B,{x:2.63,sill,z:-.35,seed:7860,coat:.5});
    plankBench(B,groveBench,ground(3.3,1.5),7880);
    // Logs pegged into the bank, from the beach to the door. Some have gone.
    for(let i=0;i<78;i++) {
      const x=4.6+.50*i, z=.45*Math.sin(x*.12), y=ground(x,z);
      if(chance(i+.33)<.16) continue;
      const skew=.09*(chance(i)-.5), half=.62+.10*chance(i+4);
      board(B,[x,y-.05,z-half],[skew,.05*(chance(i+7)-.5),2*half],[.15,0,0],[0,.10,0],{seed:8000+i,rub:.25});
    }
  }
};

export const lighthouseForms={'rose-swell':rose,'star-tide':star,'lantern-gyre':gyre,'verdant-atoll':grove};
