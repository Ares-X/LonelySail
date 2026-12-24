import { TAU, add3, cross3, dot3, scale3 } from '../core/math.js';
import { vesselMaterial } from '../vessels/materials.js';
import { boardCut, chance } from '../vessels/parts/aged-timber.js';
import { padCuts } from '../vessels/parts/to-mesh.js';

// What the old lights are made of. Metres, y up, the mesh's own y axis runs up the middle of the shaft.
const {agedTimber,rustedIron}=vesselMaterial;
export const stoneKinds={sandstone:0, basalt:1, coral:2};
export const limewash=[.70,.655,.555], ironColour=[.05,.05,.05];

/** Old wall (aged-masonry.wgsl). stone is one of stoneKinds, gone 0–.875 the share of limewash the weather has taken. */
export const masonry=(stone,gone,flat=false)=>54+2*stone+(flat?1:0)+Math.min(7,Math.round(gone*8))/8;

// Six faces of a slanted box: a corner and its three edges. paint(corner points, face normal) adds each triangle.
function solid(o,u,v,w,paint) {
  const at=(i,j,k)=>add3(o,add3(scale3(u,i),add3(scale3(v,j),scale3(w,k))));
  const faces=[[[0,0,1],[1,0,1],[1,1,1],[0,1,1],w,1],[[0,0,0],[1,0,0],[1,1,0],[0,1,0],w,-1],
    [[0,1,0],[1,1,0],[1,1,1],[0,1,1],v,1],[[0,0,0],[1,0,0],[1,0,1],[0,0,1],v,-1],
    [[1,0,0],[1,1,0],[1,1,1],[1,0,1],u,1],[[0,0,0],[0,1,0],[0,1,1],[0,0,1],u,-1]];
  for(const [a,b,c,d,axis,way] of faces) {
    const ring=[a,b,c,d], [p,q,r]=ring.map(k=>at(...k));
    const front=dot3(cross3(add3(q,scale3(p,-1)),add3(r,scale3(p,-1))),scale3(axis,way))>0;
    for(const t of front ? [[0,1,2],[0,2,3]] : [[0,2,1],[0,3,2]]) paint(t.map(k=>at(...ring[k])),t.map(k=>ring[k]),axis);
  }
}

/** A dressed stone, a plate or a bar: corner o and edges u, v and w. */
export function block(B,o,u,v,w,colour,material) { solid(o,u,v,w,points=>B.tri(...points,colour,material)); }

/** A sawn board: u along the grain, v across it, w through it. The history is that of aged-timber.js. */
export function board(B,o,u,v,w,{seed,coat=0,rub=0,stock=.12,material=agedTimber}) {
  const length=Math.hypot(...u), depth=Math.hypot(...w);
  solid(o,u,v,w,(points,corners,axis)=>{
    const end=axis===u, side=axis===v;
    B.tri(...points,corners.map(([i])=>[coat,end ? -.35 : side ? rub-.1 : rub+.05*(i-.5),stock]),material);
    padCuts(B,B.count-3);
    for(const [i,j,k] of corners) B.cut.push(...boardCut(seed+(side?3:end?5:0),end ? .3*k*depth : i*length,side ? k : j));
  });
}

/** An upright, square or nearly so, with a little lean of its own. */
export function post(B,x,y0,z,y1,size,seed,history={}) {
  const lean=.03*(chance(seed)-.5), twist=.03*(chance(seed+3)-.5);
  board(B,[x-size/2,y0,z-size/2],[lean,y1-y0,twist],[size,0,0],[0,0,size],{seed,...history});
}

/** A round shaft in lifts of one paint each: [top, colour]. taper is the radius lost with every metre. */
export function shaft(B,{radius,taper,foot=-1,lifts,material,sides=36}) {
  let low=foot;
  for(const [top,colour] of lifts) {
    B.cyl([0,low,0],[0,top,0],radius-taper*low,radius-taper*top,sides,colour,material);
    low=top;
  }
}

/** A stone ring round the shaft, its upper edge weathered back. */
export function course(B,y0,y1,radius,stone,gone=.875,sides=36) {
  const slope=Math.min(.09,.4*(y1-y0)), m=masonry(stone,gone);
  B.cyl([0,y0,0],[0,y1-slope,0],radius,radius,sides,limewash,m);
  B.cyl([0,y1-slope,0],[0,y1,0],radius,radius-.8*slope-.05,sides,limewash,m);
  ring(B,y1,radius-.8*slope-.05,radius-.5,sides,limewash,masonry(stone,gone,true));
}

/** One hewn block of sandstone, with a tone of its own from 0 to 1. */
export const hewnStone=tone=>60+.98*tone;

/** A flat annulus facing up. */
export function ring(B,y,outer,inner,sides,colour,material) {
  for(let i=0;i<sides;i++) {
    const at=(k,r)=>[r*Math.cos(k*TAU/sides),y,r*Math.sin(k*TAU/sides)];
    B.quad(at(i,outer),at(i,inner),at(i+1,inner),at(i+1,outer),colour,material);
  }
}

/** Stone corbels under a gallery. */
export function corbels(B,{y,inner,outer,count,stone,gone=.75,height=.42,width=.20}) {
  const m=masonry(stone,gone,true);
  for(let i=0;i<count;i++) {
    const a=(i+.5)*TAU/count, out=[Math.cos(a),0,Math.sin(a)], side=[-out[2]*width,0,out[0]*width];
    const from=add3(scale3(out,inner-.12),scale3(side,-.5));
    block(B,add3(from,[0,y-height,0]),scale3(out,.55*(outer-inner)+.12),side,[0,height*.55,0],limewash,m);
    block(B,add3(from,[0,y-height*.45,0]),scale3(out,outer-inner+.12),side,[0,height*.45,0],limewash,m);
  }
}

/** A narrow stair window: a dark slot in a stone frame, at bearing a on a wall of that radius. */
export function slit(B,a,y,radius,stone,{height=.74,width=.24}={}) {
  const out=[Math.cos(a),0,Math.sin(a)], side=[-out[2],0,out[0]], m=masonry(stone,.875,true);
  const at=(s,h,d)=>add3(scale3(out,radius+d),add3(scale3(side,s),[0,y+h,0]));
  const piece=(s0,h0,s1,h1,proud)=>block(B,at(s0,h0,-.22),scale3(side,s1-s0),[0,h1-h0,0],scale3(out,.22+proud),limewash,m);
  const w=width/2, jamb=.15;
  piece(-w-jamb,-.16,w+jamb,0,.075); piece(-w-jamb-.05,height,w+jamb+.04,height+.21,.05);
  piece(-w-jamb,0,-w,height,.035); piece(w,0,w+jamb,height,.035);
  B.quad(at(w,0,.012),at(-w,0,.012),at(-w,height,.012),at(w,height,.012),[.006,.007,.008],0);
  block(B,at(-.013,0,.014),scale3(side,.026),[0,height,0],scale3(out,.02),ironColour,rustedIron);
}

/** Split shingles laid in rows on one slope: from the eave corner, along the eave, up to the ridge. */
export function shingles(B,{eave,along,up,seed,stock=.1,row=.36,wide=.24,missing=.05}) {
  const rise=Math.hypot(...up), run=Math.hypot(...along), rows=Math.ceil(rise/row), count=Math.round(run/wide);
  const lift=cross3(along,up), n=scale3(lift,(lift[1]<0?-1:1)/Math.hypot(...lift));
  const h=scale3(up,1/rise), a=scale3(along,1/run);
  // The bare battens show where a shingle has blown off.
  block(B,add3(eave,scale3(n,-.05)),along,up,scale3(n,.045),[.016,.014,.012],0);
  for(let j=0;j<rows;j++) for(let i=0;i<count;i++) {
    const s=seed+j*41+i*7, r=chance(s);
    if(chance(s+.37)<missing) continue;
    const x=(i+(j%2)*.5-.25+.12*(r-.5))*run/count, w=run/count*(.90+.12*chance(s+5));
    const low=j*row-.06+.055*(chance(s+2)-.5), long=Math.min(row*1.45,rise-low);
    if(x+w<.02 || x>run-.02) continue;
    const start=Math.max(0,x), end=Math.min(run,x+w);
    const foot=add3(eave,add3(scale3(a,start),add3(scale3(h,low),scale3(n,.034+.012*r))));
    board(B,foot,add3(scale3(h,long),scale3(n,-.036)),scale3(a,end-start),scale3(n,.019),{seed:s,rub:.10*r,stock:stock+.16*chance(s+9)*(r>.8?2:1)});
  }
}

/** Quoins up the corner of a flat-walled house. sx and sz point out of the walls, which may lean in by taper metres a metre. */
export function quoins(B,{x:x0,z:z0,y0,y1,sx,sz,stone,gone=.875,taper=0}) {
  const m=masonry(stone,gone,true);
  let y=y0;
  for(let i=0;y<y1-.05;i++) {
    const x=x0-sx*taper*y, z=z0-sz*taper*y;
    const h=Math.min(.27+.09*chance(x0*7+z0*3+i),y1-y), long=i%2 ? .56 : .32, short=i%2 ? .30 : .52, proud=.028+.016*chance(i+z);
    block(B,[x+sx*proud,y+.008,z+sz*proud],[-sx*long,0,0],[0,h-.016,0],[0,0,-sz*short],limewash,m);
    y+=h;
  }
}

/** Four leaning walls around the axis: half the width at the foot, less taper for every metre up. */
export function keep(B,{half,taper,foot=-1.2,lifts,material}) {
  let low=foot;
  for(const [top,colour] of lifts) {
    const a=half-taper*low, b=half-taper*top;
    const at=(k,r,y)=>[[r,y,-r],[r,y,r],[-r,y,r],[-r,y,-r]][k%4];
    for(let k=0;k<4;k++) B.quad(at(k,a,low),at(k,b,top),at(k+1,b,top),at(k+1,a,low),colour,material);
    low=top;
  }
}

/** A plank door that faces +x at the plane x, in its frame, with a latch and the watch book on a nail beside it. */
export function plankDoor(B,{x,sill,z=-.40,seed,coat=.66}) {
  const {agedPaint}=vesselMaterial, tall=2.02;
  for(const [dz,k] of [[-.54,1],[.43,2]]) board(B,[x-.04,sill,z+dz],[0,tall+.11,0],[0,0,.11],[.15,0,0],{seed:seed+k,coat:.35,rub:.1});
  board(B,[x-.04,sill+tall+.06,z-.60],[0,0,1.20],[0,.13,0],[.16,0,0],{seed:seed+3,coat:.35});
  for(let i=0;i<5;i++) board(B,[x+.005,sill+.012*(i%3),z-.428+.172*i],[0,tall,0],[0,0,.166],[.036+.004*(i%2),0,0],{seed:seed+10+i,coat:coat-.09*(i%3),rub:.12,material:agedPaint});
  for(const up of [.36,1.48]) {
    board(B,[x+.043,sill+up,z-.40],[0,0,.80],[0,.13,0],[.028,0,0],{seed:seed+20+up*10,coat:coat-.11,rub:.1,material:agedPaint});
    block(B,[x+.071,sill+up+.04,z-.46],[0,0,.60],[0,.052,0],[.010,0,0],ironColour,rustedIron);
  }
  // Ring latch on its plate.
  const latch=z+.337, up=sill+.94;
  block(B,[x+.04,up-.12,latch-.037],[.010,0,0],[0,.18,0],[0,0,.075],ironColour,rustedIron);
  B.cyl([x+.05,up,latch],[x+.10,up,latch],.013,.013,7,ironColour,rustedIron,true);
  for(let i=0;i<10;i++) {
    const at=k=>[x+.095,up-.055+.052*Math.cos(k*TAU/10),latch+.052*Math.sin(k*TAU/10)];
    B.cyl(at(i),at(i+1),.008,.008,5,ironColour,rustedIron);
  }
  // The watch book hangs on a nail, under a little board that keeps the rain off.
  const y=sill+1.35, side=z+.60;
  board(B,[x,y,side],[0,0,.36],[.13,-.03,0],[0,.02,0],{seed:seed+31,rub:.1});
  B.box(x,y-.37,side+.06,x+.045,y-.06,side+.28,[.060,.034,.023],vesselMaterial.cabinLeather);
  B.box(x+.007,y-.362,side+.068,x+.038,y-.068,side+.287,[.36,.31,.22],2);
  B.cyl([x+.022,y-.07,side+.17],[x+.005,y-.005,side+.17],.004,.004,4,ironColour,rustedIron);
}

/** A round roof of split shingles, or a skirt of them: from the eave ring up to a smaller ring. */
export function roundShingles(B,{y0,r0,y1,r1,seed,row=.34,wide=.23,missing=.05,sides=16,stock=.1,lining=true}) {
  const slope=Math.hypot(y1-y0,r0-r1), up=(y1-y0)/slope, back=(r0-r1)/slope, rows=Math.ceil(slope/row);
  if(lining) B.cyl([0,y0-.05*back,0],[0,y1-.05*back,0],r0-.05*up,Math.max(.01,r1-.05*up),sides,[.016,.014,.012],0);
  for(let j=0;j<rows;j++) {
    const low=j*row-.05, r=r0-back*low, count=Math.max(5,Math.round(TAU*r/wide)), long=Math.min(row*1.45,slope-low);
    for(let i=0;i<count;i++) {
      const s=seed+j*41+i*7;
      if(chance(s+.37)<missing) continue;
      const a=(i+(j%2)*.5+.14*(chance(s)-.5))*TAU/count, out=[Math.cos(a),0,Math.sin(a)], w=TAU*r/count*(.90+.10*chance(s+5));
      const side=[-out[2]*w,0,out[0]*w], n=[out[0]*up,back,out[2]*up], h=[-out[0]*back,up,-out[2]*back];
      const foot=add3(scale3(out,r),add3([0,y0+up*(low+.05*(chance(s+2)-.5)),0],add3(scale3(side,-.5),scale3(n,.034+.012*chance(s)))));
      const narrow=Math.min(1,Math.max(.25,(r-back*long)/r));
      board(B,add3(foot,scale3(side,(1-narrow)*.25)),add3(scale3(h,long),scale3(n,-.036)),scale3(side,.5+.5*narrow),scale3(n,.019),{seed:s,rub:.1*chance(s),stock:stock+.16*chance(s+9)});
    }
  }
}
