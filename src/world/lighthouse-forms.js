import { TAU, add3, scale3 } from '../core/math.js';
import { MeshBuilder } from '../vessels/geometry.js';
import { Globe } from './geography.js';
import { oldMole } from './old-mole.js';
import { addSpar, chance, lashing } from '../vessels/parts/aged-timber.js';
import { vesselMaterial } from '../vessels/materials.js';
import { addGallery, addGlazing, addLantern, addRail, addRuin, addShoreOilBurner, buildLighthouse, shaftAt } from './lighthouse-mesh.js';
import {
  block, board, course, hewnStone, ironColour, keep, limewash, masonry, plankDoor, post, quoins, ring, roundShingles, shaft, shingles, slit, stoneKinds
} from './lighthouse-parts.js';
import { buildLodgeRoom, lodgeRoom, lodgeWorks } from './lodge-room.js';

// The towers a captain can mend, by sea. Each is its own building, and says where a visitor can stand.
// Metres from the tower's axis. u points at the landing unless `turn` fixes it, v is to the right of someone looking
// out to sea along u, y is up from the mesh's foot, which lies .35 m below the ground beside it.
//   turn     bearing of u in the world's x–z plane
//   landing  where the boat's crew steps ashore
//   gallery  height of the walk round the lamp, ring its inner and outer radius, lens the height of the flame
//   door     where a visitor stands at it, bench the seat, solid(u,v,r) what stops a visitor of radius r
//   outwork  what belongs to the tower but stands off it: the pier a hull runs into (else its mooring posts), and
//            build(ground, shore, keeper, done) in the island's own metres with y from the sea
//   room     the keeper's room, if a visitor can go in: its floor, where things are in it, solid(u,v,r), build(B, works)
//   build    (B, {done, lit, ground, works}): done lists the finished steps of the repair, works those of the fittings,
//            ground(u,v) is the height of the turf
const {rustedIron,cabinWick,cabinBrass,agedPaint}=vesselMaterial;
const floor=.35;
const inside=(x0,x1,z0,z1)=>(u,v,r)=>u>x0-r && u<x1+r && v>z0-r && v<z1+r;
const round=(x,z,radius)=>(u,v,r)=>Math.hypot(u-x,v-z)<radius+r;
const any=(...shapes)=>(u,v,r)=>shapes.some(shape=>shape(u,v,r));

// One old block by its middle, turned by yaw and tipped by up to `tumble` either way. size is [along, up, across]. Its
// corners were never square, and feet and water have taken the edge off the top.
function slab(B,x,y,z,yaw,[l,h,d],s,tumble) {
  const c=Math.cos(yaw), n=Math.sin(yaw), p=tumble*(chance(s+3)-.5), q=tumble*(chance(s+4)-.5), stone=hewnStone(chance(s+13));
  const u=[c,p,n], w=[-n,q,c], v=[-p*c+q*n,1,-p*n-q*c], worn=Math.min(.055,.2*h);
  const at=(a,b,e)=>add3([x,y,z],add3(scale3(u,a),add3(scale3(v,b),scale3(w,e))));
  const rings=[[-h/2,0],[h/2-worn,0],[h/2,worn]].map(([up,inset],level)=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j],k)=>{
    const off=n=>.045*(chance(s+20+4*Math.min(level,1)+k+9*n)-.5);
    return at(i*(l/2-inset)+off(1),up+(level ? .4*off(2) : 0),j*(d/2-inset)+off(3));
  }));
  for(let level=0;level<2;level++) for(let k=0;k<4;k++) { const j=(k+1)%4; B.quad(rings[level][k],rings[level+1][k],rings[level+1][j],rings[level][j],limewash,stone); }
  const [e,f,g,o]=rings[2]; B.quad(e,o,g,f,limewash,stone);
}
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

// A deep stone doorway, just wide enough for one person with a can in each hand.
function doorway(B,{stone,gone,reach,yard,seed,coat}) {
  const bare=masonry(stone,.875,true);
  block(B,[1.3,-.6,-1.12],[reach-1.3,0,0],[0,3.28,0],[0,0,1.66],limewash,masonry(stone,gone,true));
  block(B,[1.3,2.66,-1.20],[reach-1.2,0,0],[0,.17,0],[0,0,1.82],limewash,bare);
  block(B,[reach-.06,yard-.4,-.98],[.60,0,0],[0,.4+floor+.06-yard,0],[0,0,1.36],limewash,bare);
  plankDoor(B,{x:reach+.01,sill:floor+.07,z:-.42,seed,coat});
}

// A gallery of planks laid round the lamp. The ones listed in rotten are missing until someone lays new ones.
function plankDeck(B,{y,rotten,sound,seed}) {
  for(let i=0;i<34;i++) {
    const old=!rotten.includes(i);
    if(!old && !sound) continue;
    const a=i*TAU/34, b=a+TAU/34*.94, out=[Math.cos((a+b)/2),0,Math.sin((a+b)/2)], side=[-out[2],0,out[0]], w=2*2.24*Math.sin(TAU/68)*.96;
    board(B,add3([0,y-.045,0],add3(scale3(out,.92),scale3(side,-w/2))),scale3(out,1.32),scale3(side,w),[0,.045,0],{seed:seed+i,rub:.2,stock:old ? .12 : .95});
  }
}
function timberRail(B,{y,gone=[],seed}) {
  for(let k=0;k<8;k++) {
    const p=(q,h)=>[2.14*Math.cos(q*TAU/8),h,2.14*Math.sin(q*TAU/8)], [x,,z]=p(k,0);
    post(B,x,y-.16,z,y+1.0,.075,seed+k,{coat:.3,rub:.15});
    if(gone.includes(k)) continue;
    for(const h of [y+.94,y+.48]) { const a=p(k,h), u=add3(p(k+1,h),scale3(a,-1)); board(B,a,u,[0,.075,0],scale3([Math.cos((k+.5)*TAU/8),0,Math.sin((k+.5)*TAU/8)],.03),{seed:seed+20+k+h,coat:.25,rub:.4}); }
  }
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

// The stones of the boat steps: a low quay from the top of the beach, level at first, then down into the water.
const roseQuay={from:164,length:29.4,aside:1,turn:.22,step:1.05,half:1.35,top:1.42,fall:21,rise:.275};
function roseQuayTop(s) {
  const {top,rise,step,fall}=roseQuay;
  return s<fall ? top-.20*Math.max(0,2-Math.floor(s/step)) : top-rise*Math.ceil((s-fall)/step);
}
// Metres along the quay and across it, to and from the tower's u and v.
const roseQuayAt=(s,t)=>{ const c=Math.cos(roseQuay.turn), n=Math.sin(roseQuay.turn); return roseAlong(roseQuay.from+c*s-n*t,roseQuay.aside+n*s+c*t); };
function roseQuayFind(u,v) {
  const c=Math.cos(roseQuay.turn), n=Math.sin(roseQuay.turn), a=offX*u+offZ*v-roseQuay.from, b=offZ*u-offX*v-roseQuay.aside;
  return [c*a+n*b,c*b-n*a];
}

function boatSteps(B,at,ground,laid) {
  const {step,half,length,fall}=roseQuay, course=.42, [ax,az]=at(0,0), [bx,bz]=at(1,0), yaw=Math.atan2(bz-az,bx-ax);
  for(let from=0,row=0;from<length-.1;row++) {
    // Rows keep to the steps where there are any, and are as long as the stones were in between.
    const steps=from<2*step-.01 || from>fall-1.6, long=steps ? (from>2*step && from<fall-.01 ? fall-from : step) : .8+.62*chance(8100+row);
    const along=from+long/2, top=roseQuayTop(along), wide=chance(8160+row)<.4 ? [.52,.48] : [.30+.09*chance(8170+row),.36];
    if(wide.length<3 && wide[0]+wide[1]<.99) wide.push(1-wide[0]-wide[1]);
    let edge=-half;
    for(const [k,share] of wide.entries()) {
      const across=edge+share*half, [x,z]=at(along,across), bed=ground(x,z)-.2; edge+=2*share*half;
      for(let n=0,y=top;y>bed && n<7;n++,y-=course) {
        const s=8200+row*61+k*17+n*7, loose=!laid && (n===0 ? chance(s)<.62 : n===1 && chance(s)<.22);
        const size=[long-.012-.03*chance(s+1),course-.006,2*share*half-.012-.03*chance(s+2)];
        if(!loose) { slab(B,x,y-course/2-(n ? 0 : .03*chance(s+5)),z,yaw+.03*(chance(s+6)-.5),size,s,laid ? .035 : .15); continue; }
        // Fallen to one side or the other, and half buried where it stopped.
        const side=chance(s+8)<.5 ? -1 : 1, [fx,fz]=at(along+1.4*(chance(s+9)-.5),side*(half+.6+1.5*chance(s+10)));
        slab(B,fx,ground(fx,fz)+.02+.1*chance(s+11),fz,yaw+3*chance(s+12),size,s,.75);
      }
    }
    from+=long;
  }
  // Broken pieces nobody could use again lie along its foot.
  for(let i=0;i<26;i++) {
    const s=9900+i*37, side=i%2 ? 1 : -1, [x,z]=at(2+chance(s+30)*(length-3),side*(half+.12+.5*chance(s+31)**2)), l=.20+.34*chance(s+32);
    slab(B,x,ground(x,z)+.05*l,z,TAU*chance(s+33),[l,.6*l,.75*l],s,.8);
  }
}

// One mooring post. The old head has rotted to a stump; new oak is scarfed onto it, hooped, ringed and capped.
function mooringPost(B,[x,z],bed,seed,sound) {
  const lean=[.030*(chance(seed)-.5),.030*(chance(seed+1)-.5)], at=y=>[x+lean[0]*(y-bed),y,z+lean[1]*(y-bed)];
  const radius=y=>.245-.007*(y-bed), rot=.72+.55*chance(seed+2), head=2.95, weed=[.040,.051,.031];
  const timber=(from,to,r,finish,n)=>addSpar(B,{from:at(from),to:at(to),radius:r,seed:seed+n,finish,sides:14,steps:8,crook:.012},vesselMaterial.agedTimber);
  // Weed as high as the neap tides leave it wet.
  B.cyl(at(bed-1),at(-.32),radius(bed)+.012,radius(-.32)+.012,12,weed,15);
  timber(-.40,sound ? .95 : rot,t=>radius(0)*(sound ? 1 : 1-.42*t**3),t=>[0,-.25+.3*t,.05],1);
  // A second pile rakes in from the side away from the berth.
  const rake=1.05*(chance(seed+4)<.5 ? -1 : 1);
  addSpar(B,{from:[x+rake,bed-.4,z+.5*rake],to:add3(at(sound ? .92 : .55),[.24*Math.sign(rake),0,.12*Math.sign(rake)]),radius:t=>.185-.03*t,seed:seed+9,finish:()=>[0,-.2,.05],sides:12,steps:8},vesselMaterial.agedTimber);
  if(!sound) {
    // What is left of the head: splinters round a hollow, and one hoop that slipped.
    for(let i=0;i<9;i++) { const a=i*TAU/9+chance(seed+i), r=.10+.05*chance(seed+20+i), h=.10+.30*chance(seed+30+i), [px,,pz]=at(rot);
      board(B,[px+r*Math.cos(a)-.03,rot-.12,pz+r*Math.sin(a)-.025],[.05*(chance(seed+40+i)-.5),h,.05*(chance(seed+50+i)-.5)],[.055,0,0],[0,0,.045],{seed:seed+60+i,rub:-.3,stock:.05}); }
    B.cyl(at(.16),at(.23),radius(0)+.028,radius(0)+.026,14,ironColour,rustedIron);
    return;
  }
  timber(.80,head,()=>.238,t=>[.12*t,.25,.92],2);
  for(const y of [.55,.93,1.62,2.56]) B.cyl(at(y),at(y+.075),.272,.270,16,ironColour,rustedIron,true);
  // A tarred cap sheds the rain off the end grain.
  B.cyl(at(head-.02),at(head+.05),.305,.30,14,[.035,.030,.027],2,true); B.cyl(at(head+.05),at(head+.17),.30,.04,14,[.035,.030,.027],2,true);
  // The ring hangs from an eyebolt through the hoop, and the spare line is made up above it.
  for(const side of [-1,1]) {
    const [px,,pz]=at(1.62), a=side*1.57+.5, out=[Math.cos(a),0,Math.sin(a)], along=[-out[2],0,out[0]];
    B.cyl([px+.24*out[0],1.66,pz+.24*out[2]],[px+.36*out[0],1.66,pz+.36*out[2]],.024,.024,7,ironColour,rustedIron,true);
    for(let i=0;i<14;i++) { const ringAt=k=>{ const q=k*TAU/14; return add3([px+.35*out[0],1.52+.135*Math.cos(q),pz+.35*out[2]],scale3(along,.135*Math.sin(q))); }; B.cyl(ringAt(i),ringAt(i+1),.018,.018,6,ironColour,rustedIron); }
  }
  lashing(B,{at:at(2.0),along:[lean[0],1,lean[1]],radius:.262,turns:7,rope:.022,tint:[.42,.33,.20]});
}

function roseLanding(ground,shore,keeper,done) {
  const B=new MeshBuilder(), island=({x,z})=>[Globe.dx(x-shore.x),z-shore.z];
  boatSteps(B,(s,t)=>island(keeper.world(...roseQuayAt(s,t))),ground,done.includes('steps'));
  for(const [i,end] of keeper.posts.ends.entries()) { const at=island(end); mooringPost(B,at,ground(...at),8800+i*131,done.includes('heads')); }
  return B.build();
}

const rose={
  outwork:{build:roseLanding},
  // Height of the laid stones, for someone walking on them.
  quay(u,v) { const [s,t]=roseQuayFind(u,v); return s>-.2 && s<roseQuay.length && Math.abs(t)<roseQuay.half ? roseQuayTop(s) : -Infinity; },
  // Where each fitting is worked on, and where the boat puts in once the steps are laid.
  sites:{mooring:{at:roseQuayAt(3.5,-2.4),h:.9},hearth:{at:[2.82,.62],h:.75,indoors:true},watch:{at:lodgeRoom.window,h:1.45,indoors:true}},
  room:{...lodgeRoom,build:(B,works)=>buildLodgeRoom(B,{shaft:shaftAt,stone:stoneKinds.sandstone,works})},
  stairs:roseQuayAt(roseQuay.fall-1,0),
  // Where the tide leaves wood, beside the steps: metres along the water and up from the tide line, to u and v.
  strand:{count:4,from:-17,to:-4,top:14,bottom:-12,at:(along,up)=>roseAlong(174-up,along)},
  turn:0, landing:roseAlong(166), watch:roseAlong(27,7), lens:19.4, gallery:18.4, ring:[1.52,1.84],
  door:[6.35,-.4], bench:roseBench, wake:[6.45,.9], faces:roseAlong(400),
  solid:any(round(0,0,2.56),inside(1.5,5.5,-1.4,1.4),inside(roseBench.x0,roseBench.x1,roseBench.z0,roseBench.z1),...rosePosts.map(([x,z])=>round(x,z,.06))),
  build:(B,{done,lit,ground,works})=>buildLighthouse({on:B,works:lodgeWorks(works),furnish() {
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
    doorway(B,{stone,gone:.375,reach:2.66,yard:ground(3,-.3),seed:6200,coat:.58});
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
    plankDeck(B,{y:deck,rotten:[2,3,9,17,18,26],sound:done.includes('deck'),seed:7700});
    timberRail(B,{y:deck,seed:7800});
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

/* ---------------- Longisle Channel: a short wide drum of coral rock, buttressed against the trade-wind sea ---------------- */

const drumUp=-11.73, drumTop=6.6, drumAt=y=>3.5-.09*y, drumBench={x0:4.02,x1:4.44,z0:-2.95,z1:-1.65};
const seaGreen=[.20,.335,.345], buttresses=[1,2,3,4,5].map(k=>k*TAU/6);

function flyingFish(B,at,turn,size,flat=1) {
  const f=[Math.cos(turn),0,Math.sin(turn)], s=[-f[2],0,f[0]], p=(a,b,h)=>add3(at,add3(add3(scale3(f,a*size),scale3(s,b*size)),[0,h*size,0]));
  const back=[.055,.085,.105], belly=[.38,.37,.33], wing=[.21,.22,.21];
  for(const [a,b,r0,r1] of [[-.5,-.12,.018,.062],[-.12,.30,.062,.055],[.30,.50,.055,.012]]) B.cyl(p(a,0,.05),p(b,0,.05),r0*size,r1*size,7,a>.2 ? belly : back,2,true);
  const sheet=(a,b,c)=>{ B.tri(a,b,c,wing,2); B.tri(a,c,b,wing,2); };
  for(const way of [1,-1]) { sheet(p(.24,.03*way,.06),p(-.20,.46*way*flat,.03),p(-.02,.03*way,.06)); sheet(p(-.46,0,.05),p(-.68,.12*way,.05+.10*(1-flat)),p(-.56,0,.05)); }
}

// Salt and scales dried on the panes: a crust along the bottom, spatter above it, streaks where water has run down.
function saltCrust(B,up) {
  for(let bay=0;bay<8;bay++) for(let i=0;i<70;i++) {
    const s=bay*97+i, streak=i%9===0, climb=chance(s+1)**2.3, t=.05+.90*chance(s), y=18.70+up+1.62*climb;
    const w=(streak ? .010 : .012+.055*(1-climb)*chance(s+2)), h=streak ? .10+.16*chance(s+3) : w*(.6+.7*chance(s+3)), a=bay*TAU/8, b=a+TAU/8, r=1.285;
    const q=(t,y)=>[r*(Math.cos(a)*(1-t)+Math.cos(b)*t),y,r*(Math.sin(a)*(1-t)+Math.sin(b)*t)], pale=scale3([.34,.325,.28],.75+.4*chance(s+4));
    const ring=Array.from({length:8},(_,k)=>{ const g=.62+.5*chance(s+k*3); return q(t+w*Math.cos(k*TAU/8)*g,Math.max(18.68+up,y+h*Math.sin(k*TAU/8)*g)); });
    for(let k=1;k<7;k++) { B.tri(ring[0],ring[k],ring[k+1],pale,2); B.tri(ring[0],ring[k+1],ring[k],pale,2); }
  }
}

const reefDrum={
  turn:Math.atan2(-400,15), landing:[400,0], watch:[24,-9], lens:19.4+drumUp, gallery:drumTop, ring:[1.55,2.45],
  door:[4.75,-.1], bench:drumBench, wake:[5.0,-2.2], faces:[0,-400],
  solid:any(round(0,0,3.75),inside(drumBench.x0,drumBench.x1,drumBench.z0,drumBench.z1),...buttresses.map(a=>round(4.35*Math.cos(a),4.35*Math.sin(a),.62)),round(7.2,2.6,.06),round(7.9,5.3,.06)),
  build(B,{done,lit,ground}) {
    const stone=stoneKinds.coral, bare=masonry(stone,.875,true);
    shaft(B,{radius:drumAt(0),taper:.09,foot:-3,lifts:[[2.1,limewash],[4.1,seaGreen],[drumTop-.3,limewash]],material:masonry(stone,.5)});
    course(B,-3,.42,3.74,stone); course(B,drumTop-.52,drumTop-.02,drumAt(drumTop)+.26,stone);
    B.cyl([0,drumTop-.05,0],[0,drumTop,0],3.02,3.02,36,limewash,masonry(stone,.75,true),true);
    addRail(B,{y:drumTop,r:2.78,count:18});
    // Each buttress takes the weight in three steps. No two were built to the same line.
    for(const [n,a] of buttresses.entries()) {
      const out=[Math.cos(a),0,Math.sin(a)], side=[-out[2],0,out[0]], wide=.92+.12*chance(n);
      for(const [r,low,high] of [[5.05,-3,1.35],[4.55,1.3,2.9],[4.05,2.85,4.55+.3*chance(n+3)]])
        block(B,add3(scale3(out,2.5),add3([0,low,0],scale3(side,-wide/2))),scale3(out,r-2.5-.05*chance(n+r)),scale3(side,wide),add3([0,high-low,0],scale3(out,-.10)),limewash,bare);
    }
    for(const [a,y] of [[TAU*.25,4.6],[TAU*.58,4.5],[-.35,4.75]]) slit(B,a,y,drumAt(y+.3),stone,{height:.55,width:.26});
    addLantern(B,{up:drumUp}); addGlazing(B,{up:drumUp,broken:done.includes('glass') ? [] : [5,6]});
    burner(B,19.4+drumUp,lit);
    if(!done.includes('salt')) {
      saltCrust(B,drumUp);
      for(let i=0;i<13;i++) { const a=-2.1+.27*i+.2*chance(i), r=1.6+.9*chance(i+5); flyingFish(B,[r*Math.cos(a),drumTop,r*Math.sin(a)],TAU*chance(i+9),.26+.08*chance(i+2)); }
      flyingFish(B,[.62,18.72+drumUp,.55],2.2,.30);
    }
    const yard=ground(4,0);
    for(const [x,h] of [[3.2,.06],[3.62,-.10]]) block(B,[x,yard-.4,-.92],[.62,0,0],[0,.4+floor+h-yard,0],[.01,0,1.36],limewash,bare);
    plankDoor(B,{x:drumAt(1.2)+.04,sill:floor+.08,z:-.30,seed:9200,coat:.3});
    plankBench(B,drumBench,ground(4.2,-2.3),9300);
    // Fish still hang on the drying line by the door.
    const poles=[[7.2,2.6],[7.9,5.3]], tops=poles.map(([x,z],i)=>{ const y=ground(x,z); post(B,x,y-.5,z,y+1.75,.085,9400+i,{rub:.2}); return [x,y+1.66,z]; });
    let last=tops[0];
    for(let i=1;i<=10;i++) {
      const t=i/10, p=add3(add3(scale3(tops[0],1-t),scale3(tops[1],t)),[0,-.16*4*t*(1-t),0]);
      B.cyl(last,p,.007,.007,5,[.19,.15,.09],2); last=p;
      if(i===4 || i===10) continue;
      // Hung by the tail, wings folded.
      const long=.24+.07*chance(i+20);
      for(const [a,b,r0,r1] of [[0,.7,.007,.024],[.7,1,.024,.004]]) B.cyl(add3(p,[0,-a*long,0]),add3(p,[.015*b,-b*long,0]),r0,r1,6,[.17,.13,.085],2,true);
    }
    // Whale ribs set on end show the way along the shore and over the rise.
    for(let i=0;i<13;i++) {
      const x=26+29*i, side=i%2 ? 1 : -1, z=1.9*side, y=ground(x,z), tall=1.7+.7*chance(i+30);
      let from=[x,y-.5,z];
      for(let k=1;k<=6;k++) { const t=k/6, to=[x+.1*Math.sin(3*t+i),y-.5+(tall+.5)*t,z-side*.55*tall*t*t]; B.cyl(from,to,.085-.045*(t-1/6),.085-.045*t,7,[.44,.41,.33],2,true); from=to; }
    }
  }
};

/* ---------------- Storm Strait: the stump of a tower like the others, with a lamp hut of ship's timber on its broken rim ---------------- */

const hutUp=-7.38, hutDeck=18.33+hutUp, stumpBench={x0:3.5,x1:3.95,z0:1.5,z1:2.7};

// Dressed blocks as heavy as the tower's own, tipped into the sea in a curve and never finished, or finished and then broken.
function buildMole(ground,shore) {
  const B=new MeshBuilder(), stone=masonry(stoneKinds.basalt,.875,true);
  const ox=Globe.dx(oldMole.x-shore.x), oz=oldMole.z-shore.z, step=1.22, turn=TAU/360, length=oldMole.radius*(oldMole.to-oldMole.from)*turn, stations=Math.round(length/step);
  const lay=(x,y,z,yaw,[l,h,d],s,tumble)=>{
    const c=Math.cos(yaw), n=Math.sin(yaw), p=tumble*(chance(s+3)-.5), q=tumble*(chance(s+4)-.5);
    const u=[c*l,p*l,n*l], w=[-n*d,q*d,c*d], v=[(-p*c+q*n)*h,h,(-p*n-q*c)*h];
    block(B,add3([x,y,z],scale3(add3(u,add3(v,w)),-.5)),u,v,w,limewash,stone);
  };
  for(let i=0;i<=stations;i++) {
    const b=(oldMole.from+(oldMole.to-oldMole.from)*i/stations)*turn, out=[Math.sin(b),Math.cos(b)], end=Math.min(1,(stations-i)/5);
    const put=(r,y,size,s,tumble)=>lay(ox+r*out[0],y,oz+r*out[1],-b+.12*tumble*(chance(s+7)-.5),size,s,tumble);
    // Laid courses, narrowing upwards. The sea has taken some of the top one, and most of the head.
    for(const [row,[y,half]] of [[.15,2.6],[1.25,2.2],[2.35,1.75],[3.45,1.2]].entries()) {
      const across=Math.max(2,4-row);
      for(let k=0;k<across;k++) {
        const s=i*53+row*11+k;
        if(chance(s)>(row===3 ? .80 : .97)*Math.min(1,end+.45*(3-row)/3)) continue;
        put(oldMole.radius+half*((k+.5)/across*2-1),y+.05*(chance(s+1)-.5),[step*(.93+.05*chance(s+2)),1.08,2*half/across-.05],s,.05+.07*(row===3));
      }
    }
    // Loose stone down both faces to the bed, as far as anyone can see through the water.
    for(const side of [-1,1]) for(let k=0;k<3;k++) {
      const s=i*71+k*13+side*5+400;
      put(oldMole.radius+side*(2.7+1.05*k+.5*chance(s)),.35-1.15*k+.5*chance(s+1),[1.0+.7*chance(s+2),.75+.4*chance(s+5),.9+.5*chance(s+6)],s,1.1);
    }
  }
  // A causeway of the same blocks led ashore over the flat. Every other one has sunk.
  const root=oldMole.from*turn, x0=ox+oldMole.radius*Math.sin(root), z0=oz+oldMole.radius*Math.cos(root);
  for(let i=1;i<44;i++) {
    const s=i*19+900, x=x0+3*Math.sin(i*.09)+.5*chance(s), z=z0+1.75*i, bed=ground(x,z);
    if(chance(s+1)<.22 || bed>1.1) continue;
    lay(x,Math.max(bed,-1.2)+.32+.16*(chance(s+2)-.5),z,.25*(chance(s+3)-.5),[1.9,1.0,1.55],s,.16);
  }
  return B.build();
}

const stump={
  landing:[82,0], watch:[25,8], lens:19.4+hutUp, gallery:hutDeck, ring:[1.22,1.86],
  door:[3.75,-.35], bench:stumpBench, wake:[4.4,2.1], faces:[400,0], outwork:{pier:oldMole,build:buildMole},
  solid:any(round(0,0,2.6),inside(1.4,2.98,-1.12,.55),inside(stumpBench.x0,stumpBench.x1,stumpBench.z0,stumpBench.z1)),
  build(B,{done,lit,ground}) {
    const stone=stoneKinds.basalt, mended=done.includes('roof');
    addRuin(B);
    doorway(B,{stone,gone:.875,reach:2.92,yard:ground(3.2,-.3),seed:9600,coat:.4});
    slit(B,.9,5.2,2.3-.0467*5.5,stone); slit(B,-1.2,3.4,2.3-.0467*3.7,stone);
    // Spars of some wreck, footed on the broken wall and wedged with stone.
    for(let k=0;k<8;k++) {
      const a=(k+.5)*TAU/8, out=[Math.cos(a),0,Math.sin(a)], side=[-out[2],0,out[0]];
      post(B,1.52*out[0],8.6,1.52*out[2],hutDeck-.16,.17,9700+k,{coat:.35});
      board(B,add3([0,9.35,0],add3(scale3(out,1.78),scale3(side,-.05))),add3(scale3(out,.38),[0,hutDeck-9.55,0]),scale3(side,.11),scale3(out,-.10),{seed:9710+k,coat:.3});
      board(B,add3([0,hutDeck-.18,0],add3(scale3(out,.9),scale3(side,-.07))),scale3(out,1.32),scale3(side,.14),[0,.13,0],{seed:9720+k,coat:.3});
    }
    plankDeck(B,{y:hutDeck,rotten:[],sound:true,seed:9730});
    timberRail(B,{y:hutDeck,gone:mended ? [] : [4,5],seed:9770});
    addLantern(B,{up:hutUp,k:.80,roof(up,k) {
      const eave=20.47+up, peak=21.62+up;
      for(let i=0;i<8;i++) { const a=(i+.25)*TAU/8, out=[Math.cos(a),0,Math.sin(a)], side=[-out[2]*.07,0,out[0]*.07]; board(B,add3(scale3(out,1.95*k),[0,eave-.09,0]),add3(scale3(out,-1.82*k),[0,peak-eave,0]),side,[0,.07,0],{seed:9810+i,coat:.2}); }
      roundShingles(B,{y0:eave,r0:1.98*k,y1:peak,r1:.15,seed:9820,missing:mended ? .02 : .52,stock:mended ? .55 : .1,lining:mended});
    }});
    addGlazing(B,{up:hutUp,k:.80,broken:done.includes('glass') ? [] : [2,3,4,5]});
    burner(B,19.4+hutUp,lit);
    if(!lit) emptyCan(B,hutUp);
    // A block that came down with the top of the tower makes the seat. More of them lie where they fell.
    const low=ground(3.7,2.1);
    block(B,[stumpBench.x0-.04,low-.25,stumpBench.z0],[.52,.02,.05],[0,.70,0],[-.05,0,1.2],limewash,masonry(stone,.875,true));
    for(let i=0;i<16;i++) {
      const a=1.35+.27*i+.2*chance(i), r=3.6+3.4*chance(i+40)**1.5, x=r*Math.cos(a), z=r*Math.sin(a), t=TAU*chance(i+8), l=.55+.5*chance(i+2), d=.45+.3*chance(i+3);
      block(B,[x,ground(x,z)-.34,z],[l*Math.cos(t),.55*(chance(i+5)-.5),l*Math.sin(t)],[.3*(chance(i+9)-.5),.42+.2*chance(i+6),.3*(chance(i+11)-.5)],[-d*Math.sin(t),.45*(chance(i+7)-.5),d*Math.cos(t)],limewash,masonry(stone,.875,true));
    }
  }
};

/* ---------------- Northcrown ice edge: a cone of bolted iron plates, painted red to be found against the snow ---------------- */

const plateUp=-8.43, plateTop=9.9, plateAt=y=>2.28-.083*y, plateBench={x0:2.55,x1:2.95,z0:1.35,z1:2.45};
const redLead=[.285,.052,.034], snow=[.60,.655,.73], ice=[.40,.50,.57];

function snowBank(B,ground) {
  const rows=[], tones=[];
  for(let i=0;i<=40;i++) {
    const a=i*TAU/40, lee=.5-.5*Math.cos(a-.35), deep=(.12+1.75*lee**1.6)*(1+.10*Math.sin(3*a+1)+.06*Math.sin(5*a)), wide=.7+3.1*lee;
    const row=[], tone=[];
    for(let j=0;j<=6;j++) {
      const t=j/6, r=2.12+wide*t, x=r*Math.cos(a), z=r*Math.sin(a);
      row.push([x,ground(x,z)-.06+deep*(1-t)**1.7+(j===6 ? -.1 : 0),z]); tone.push(scale3(snow,.93+.07*t));
    }
    rows.push(row); tones.push(tone);
  }
  B.grid(rows,tones,0,false);
}
function icicles(B,{y,r,count,long,seed}) {
  for(let i=0;i<count;i++) { const a=i*TAU/count+.1*chance(seed+i), l=long*(.25+.75*chance(seed+i+.5)**2), x=r*Math.cos(a), z=r*Math.sin(a); B.cyl([x,y,z],[x,y-l,z],.012+.03*l,.002,5,ice,2); }
}

const plates={
  turn:Math.atan2(106,-98), landing:[144,0], watch:[23,-8], lens:19.4+plateUp, gallery:plateTop, ring:[1.40,1.72],
  door:[3.35,-.15], bench:plateBench, wake:[3.6,1.95], faces:[295,-200],
  solid:any(round(0,0,2.42),inside(plateBench.x0,plateBench.x1,plateBench.z0,plateBench.z1)),
  build(B,{done,lit,ground}) {
    const lift=1.58, thawed=done.includes('thaw');
    shaft(B,{radius:plateAt(0),taper:.083,foot:-1.4,lifts:[[plateTop-.3,redLead]],material:rustedIron,sides:24});
    course(B,-1.6,.34,2.52,stoneKinds.basalt);
    // The flanges where the plates are bolted together: a ring to every lift, twelve ribs up the cone.
    for(let i=1;i<6;i++) {
      const y=.36+i*lift, r=plateAt(y);
      B.cyl([0,y-.055,0],[0,y+.055,0],r+.055,r+.05,24,redLead,rustedIron);
      ring(B,y+.055,r+.05,r-.1,24,redLead,rustedIron);
      for(let k=0;k<36;k++) { const a=(k+.5)*TAU/36, x=(r+.035)*Math.cos(a), z=(r+.035)*Math.sin(a); B.cyl([x,y+.05,z],[x,y+.085,z],.018,.015,6,ironColour,rustedIron,true); }
    }
    for(let k=0;k<12;k++) {
      const a=(k+.5)*TAU/12, out=[Math.cos(a),0,Math.sin(a)], side=[-out[2]*.075,0,out[0]*.075], from=add3(scale3(out,plateAt(.3)-.03),[0,.3,0]), to=add3(scale3(out,plateAt(plateTop-.3)-.03),[0,plateTop-.3,0]);
      block(B,add3(from,scale3(side,-.5)),add3(to,scale3(from,-1)),side,scale3(out,.075),redLead,rustedIron);
    }
    for(const [a,y] of [[.52,4.3],[2.62,6.6],[4.7,3.0]]) {
      const r=plateAt(y), out=[Math.cos(a),0,Math.sin(a)], port=d=>add3(scale3(out,r+d),[0,y,0]);
      B.cyl(port(-.1),port(.07),.20,.19,16,ironColour,rustedIron,true); B.cyl(port(.05),port(.078),.135,.135,16,[.012,.014,.016],0,true);
    }
    addGallery(B,{stone:stoneKinds.basalt,up:plateUp,k:.88,inner:plateAt(plateTop-.4)});
    addLantern(B,{up:plateUp,k:.88}); addGlazing(B,{up:plateUp,k:.88});
    burner(B,19.4+plateUp,lit);
    // Snow lies where the wind drops it: round the lee of the foot, on the roof, along one side of the gallery.
    snowBank(B,ground);
    B.cyl([0,20.56+plateUp,0],[0,21.17+plateUp,0],1.32,.68,24,snow,0); B.cyl([0,21.17+plateUp,0],[0,21.56+plateUp,0],.68,.19,24,scale3(snow,1.04),0);
    icicles(B,{y:17.99+plateUp,r:1.90,count:44,long:.9,seed:41}); icicles(B,{y:20.44+plateUp,r:1.34,count:30,long:thawed ? .12 : .55,seed:97});
    if(!thawed) {
      // Frost has grown over the burner and down from the ceiling.
      B.cyl([0,18.72+plateUp,0],[0,18.92+plateUp,0],.74,.58,13,ice,2); B.cyl([0,18.92+plateUp,0],[0,19.24+plateUp,0],.55,.37,11,scale3(ice,1.12),2); B.cyl([0,19.24+plateUp,0],[0,19.34+plateUp,0],.37,.10,11,scale3(ice,1.2),2);
      icicles(B,{y:20.5+plateUp,r:.55,count:13,long:.8,seed:151}); icicles(B,{y:20.5+plateUp,r:.95,count:19,long:.7,seed:173});
    }
    const yard=ground(2.9,-.1);
    block(B,[2.02,yard-.4,-.86],[.95,0,0],[0,.4+floor+.05-yard,0],[0,0,1.4],limewash,masonry(stoneKinds.basalt,.875,true));
    B.box(1.7,floor,-.82,2.27,floor+2.32,.46,redLead,rustedIron);
    plankDoor(B,{x:2.29,sill:floor+.06,z:-.18,seed:10200,coat:.5});
    plankBench(B,plateBench,ground(2.7,1.9),10300);
    // Iron stakes and a rope lead down to the landing, for days when nobody can see the door.
    let last=null;
    for(let i=0;i<15;i++) {
      const x=5.2+9.6*i, z=1.45+.4*(chance(i)-.5), y=ground(x,z), lean=.22*(chance(i+3)-.5), head=[x+lean,y+1.02,z];
      B.cyl([x,y-.5,z],[x+lean,y+1.08,z],.024,.02,6,ironColour,rustedIron,true);
      if(last && i!==9) {
        let from=last;
        for(let k=1;k<=8;k++) {
          const t=k/8, to=add3(add3(scale3(last,1-t),scale3(head,t)),[0,-1.5*t*(1-t),0]);
          to[1]=Math.max(to[1],ground(to[0],to[2])+.03); B.cyl(from,to,.014,.014,5,[.20,.165,.11],2); from=to;
        }
      }
      last=head;
    }
  }
};

export const lighthouseForms={'rose-swell':rose,'star-tide':star,'squall-passage':stump,'lantern-gyre':gyre,'flying-fish':reefDrum,'verdant-atoll':grove,'polar-drift':plates};
