import { ExtrudeGeometry, Shape, Vector3 } from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { lerp, scale3, smooth } from '../../core/math.js';
import { vesselMaterial } from '../materials.js';
import { bevelledBeam, shapedTimber } from './timber.js';
import { addSpar, agedCord, boardCut, chance, sawn, wander } from './aged-timber.js';
import { roundStock } from './fittings.js';
import { sloopStock } from './sloop-hull.js';
import { addGeometry } from './to-mesh.js';

const white=[1,1,1], {rust}=sloopStock;
export const companion=-.36;
const front=1.66, floor=.637, sill=.831, lintel=1.054;
const lights=[[-.10,.19],[.32,.61],[.77,1.06]];
const roofSection=[[-.5,-.054],[.5,-.054],[.5,-.016],[.472,-.014],[.462,-.004],[.42,0],[-.42,0],[-.462,-.004],[-.472,-.014],[-.5,-.016]];
const runnerSection=[[.211,0],[.264,0],[.264,.045],[.259,.05],[.244,.05],[.239,.045],[.239,.006],[.211,.006]];
const hatchSection=[[-.055,-.034],[.055,-.034],[.055,-.005],[.050,0],[-.050,0],[-.055,-.005]];
const halfBeam=z=>lerp(.555,.489,(z-companion)/(front-companion));
export const roof=(x,z=0)=>1.245+.050*z-.103*(x/halfBeam(z))**2;
export const hatch=(x,z,h=0)=>[x,1.325+.047*z-.029*(x/.237)**2+h,z];

function joinery(panel,thickness) {
  const bevel=.008;
  return new ExtrudeGeometry(panel,{depth:thickness-2*bevel,bevelSize:bevel,bevelThickness:bevel,
    bevelOffset:-bevel,bevelSegments:1,curveSegments:4}).translate(0,0,bevel);
}

// One board of the house in lead paint. It is worked square, then `place` sets it on the leaning, cambered house.
function houseBoard(mesh,{size:[width,height,length],bevel=.005,...finish},place,material=vesselMaterial.agedPaint) {
  const board=sawn(bevelledBeam({width,height,length,bevel}),finish), p=board.attributes.position;
  for(let i=0;i<p.count;i++)p.setXYZ(i,...place(p.getX(i),p.getY(i),p.getZ(i)));
  addGeometry(mesh,board,white,material);
}

// Boards nailed to a frame, with a casing round each light. No face is cut from a sheet, so every joint has
// two edges and every sill a thickness.
function sideWall(mesh,side) {
  const aft=companion+.04,bow=front-.04, scar=side>0?0:60;
  // from/to along the keel, lo/hi above the hull origin, proud of the wall line; all in metres.
  const board=(seed,from,to,lo,hi,proud,{thick=.044,grain='z',coat=.60,rub=0,stock=.15,lean=0,material}={})=>{
    const mid=(from+to)/2, out=proud+.0025*wander(seed*.77,3);
    houseBoard(mesh,{size:[thick,hi-lo,to-from],seed:6000+scar+seed,grain,coat:coat+.16*wander(seed*1.3,8),rub,stock},(x,y,z)=>
      [side*(halfBeam(mid+z)-thick/2+out-(lean&&side*x>0&&y>0?lean:0))+x,(lo+hi)/2+y+(hi>1.12&&y>0?.05*(mid+z):0),mid+z],material);
  };
  board(1,aft,bow,floor,.733,.003,{coat:.72,rub:-.12});
  board(2,aft,bow,.735,sill,0,{coat:.60});
  board(3,aft,bow,lintel,1.139,.001,{coat:.68});
  const posts=[aft,...lights.flat(),bow];
  for(let k=0;k<posts.length;k+=2)board(5+k,posts[k],posts[k+1],sill,lintel,-.001,{grain:'y',stock:side>0&&k===2?.84:.15,coat:side>0&&k===2?.12:.58});
  lights.forEach(([from,to],k)=>{
    const seed=20+k*9;
    // A sloped sill throws the drip clear of the wall. Heads, sills and jambs have shrunk apart at the corners.
    board(seed,from-.034,to+.036,sill-.026,sill+.004,.030,{thick:.078,rub:.34,coat:.34,lean:.010,bevel:.004});
    board(seed+1,from-.036,to+.031,lintel-.003,lintel+.030,.018,{thick:.062,coat:.5,rub:.05});
    board(seed+2,from-.028,from+.003,sill+.004,lintel-.003,.012,{thick:.056,grain:'y',coat:.52,rub:.06});
    board(seed+3,to-.003,to+.029,sill+.004,lintel-.003,.014,{thick:.056,grain:'y',coat:.45,rub:.06});
  });
  // A batten closes the joint between the wall and the deck; spray keeps it black.
  board(50,aft-.02,bow+.03,floor-.012,floor+.028,.020,{thick:.03,coat:.3,rub:-.4,material:vesselMaterial.agedTimber});
}

function endWalls(mesh) {
  // Boards across the house, trimmed under the camber of the roof.
  const across=(z,seed,x0,x1,lo,hi,{thick=.044,grain='x',proud=0,coat=.6,rub=0,stock=.15,material}={})=>{
    const mid=(x0+x1)/2, inward=z===front?-1:1;
    houseBoard(mesh,{size:[x1-x0,hi-lo,thick],seed:6200+seed,grain,coat:coat+.14*wander(seed*1.7,4),rub,stock},(x,y,d)=>{
      const at=mid+x;
      return [at,Math.min((lo+hi)/2+y,roof(at,z)+(hi>1.2?-.002:0)),z+inward*(thick/2-proud-.0015*wander(seed*.9,2))+d];
    },material);
  };
  // The topmost board follows the camber, so it needs stations of its own.
  const crown=(z,seed,lo,depth)=>{
    const inward=z===front?-1:1, w=halfBeam(z)-.004;
    const head=shapedTimber({section:[[-.022,0],[.022,0],[.022,.96],[.018,1],[-.018,1],[-.022,.96]],steps:10,frame:(d,h,t)=>{
      const x=lerp(w,-w,t),top=roof(x,z);
      return {point:[x,lerp(Math.min(lo,top-depth),top,h),z+inward*.022+d],tint:[.55,h>.9?-.4:h<.1?-.25:0,.12],cut:boardCut(6190+seed,x,.1+.8*h)};
    }});
    addGeometry(mesh,head,white,vesselMaterial.agedPaint);
  };
  const w=halfBeam(front)-.003;
  [.735,.852,.968,1.090].forEach((hi,k,all)=>across(front,10+k,-w,w,k?all[k-1]+.002:floor,hi,{coat:.52,rub:.06,stock:k===2?.7:.12}));
  crown(front,1,1.092,.12);
  const v=halfBeam(companion)-.003;
  for(const side of [-1,1]){
    const span=(a,b)=>side>0?[a,b]:[-b,-a], n=side>0?40:60;
    across(companion,n,...span(.252,v),floor,.745,{coat:.6,rub:-.1});
    across(companion,n+1,...span(.252,v),.747,.856,{coat:.55});
    across(companion,n+2,...span(.482,v),.858,1.094,{grain:'y',coat:.55});
    // The hand always lands on the same door post.
    across(companion,n+3,...span(.205,.250),floor,1.245,{grain:'y',thick:.056,proud:.010,coat:side>0?.08:.4,rub:side>0?.72:.2});
    across(companion,n+4,...span(.246,.488),.834,.860,{thick:.07,proud:.024,coat:.3,rub:.3});
    across(companion,n+5,...span(.246,.488),1.092,1.118,{thick:.06,proud:.014,coat:.5});
    const latch=roundStock({from:[side*.474,.765,companion],to:[side*.474,.765,companion-.028],radius:.023,tip:.019});
    addGeometry(mesh,latch,rust,vesselMaterial.rustedIron);
  }
  crown(companion,2,1.12,.038);
  across(companion,80,-.205,.205,floor,.659,{coat:.1,rub:.7,thick:.06,proud:.008,material:vesselMaterial.agedTimber});
}

function walls(mesh) {
  for(const side of [-1,1])sideWall(mesh,side);
  endWalls(mesh);
  const berth=sawn(bevelledBeam({width:.96,height:.04,length:front-companion-.08,bevel:.006}),{seed:6320,coat:.5});
  addGeometry(mesh,berth.translate(0,.645,(front+companion)/2),white,vesselMaterial.agedTimber);
  // Drop boards for the doorway. One was lost overboard and made again.
  for(let j=0;j<3;j++){
    const drop=sawn(bevelledBeam({width:.40,height:.097,length:.042,bevel:.006}),{seed:6340+j*7,grain:'x',coat:j===1?.05:.5,rub:.12,stock:j===1?.9:.15});
    addGeometry(mesh,drop.translate(.004*(j-1),.695+j*.102,companion+.033+.002*j),white,vesselMaterial.agedPaint);
  }
}

function grabRail(mesh) {
  // A single sawn strip with two hand spaces and three feet.
  const profile=new Shape(),length=1.43,depth=.054;
  profile.moveTo(0,0);profile.lineTo(0,.035);
  profile.quadraticCurveTo(.032,.12,.14,.12);profile.lineTo(length-.14,.12);
  profile.quadraticCurveTo(length-.032,.12,length,.035);profile.lineTo(length,0);
  for(const start of [.78,.065]){
    const end=start+.59;
    profile.lineTo(end,0);profile.quadraticCurveTo(end,.074,end-.075,.074);
    profile.lineTo(start+.075,.074);profile.quadraticCurveTo(start,.074,start,0);
  }
  const handle=sawn(joinery(profile,depth),{seed:6400,grain:'x',coat:.05,rub:.12,stock:.72,wear:(x,y)=>.6*smooth(.085,.115,y)}),p=handle.attributes.position;
  for(let i=0;i<p.count;i++){
    const z=-.255+p.getX(i),x=-.361+.016*p.getX(i)/length+depth/2-p.getZ(i);
    p.setXYZ(i,x,roof(x,z)+.031+p.getY(i),z);
  }
  addGeometry(mesh,toCreasedNormals(handle),white,vesselMaterial.agedTimber);
}

/** Crown boards and companionway of the Egret. All stations in metres. */
export function buildCuddy(mesh) {
  walls(mesh);
  for(let i=0;i<7;i++){
    const seed=6420+i*8, fresh=i===5, overhang=.012*wander(i*1.9,1);
    const board=shapedTimber({section:roofSection,steps:10,frame:(f,depth,t)=>{
      const z=lerp(companion-.09-overhang,front+.06+.7*overhang,t);
      const edge=Math.abs(f)>.4?.018*wander(z*3.1,seed+(f>0?1:2)):0;
      const x=(halfBeam(z)+.045)*(2*(i+.5+f+edge)/7-1);
      const seam=depth<-.01&&depth>-.02, under=depth<-.05;
      const rub=.18*wander(z*2,seed)+(depth===0&&Math.abs(f)>.4?.2:0)+.3*smooth(.9,1.35,z);
      return {point:[x,roof(x,z)+.032+depth+(fresh?.003:0)+.0015*wander(seed,z>1?6:7),z],
        tint:[fresh?.08:.42+.2*wander(seed,9),seam?-.75:under?-.5:rub,fresh?.86:.08+.2*chance(seed)],cut:boardCut(seed,z,f+.5+(f>0?3:-3)*depth,.3*depth)};
    }});
    addGeometry(mesh,board,white,vesselMaterial.agedTimber);
  }
  grabRail(mesh);
}

/** Cambered sliding hatch and its two runners. The pull sits 41 mm above the boards. */
export function buildHatch(mesh) {
  for(const side of [-1,1]){
    const runner=shapedTimber({section:runnerSection,steps:1,frame:(x,h,t)=>{
      const z=.005+side*.81*(t-.5);
      return {point:[side*x,roof(x,z)+.03+h,z],tint:[.2,h>.044?.6:-.1,.15],cut:boardCut(6500+(side>0?5:0),z,(x-.211)/.053,h)};
    }});
    addGeometry(mesh,runner,white,vesselMaterial.agedTimber);
  }
  for(let i=0;i<5;i++){
    const seed=6520+i*9;
    const cover=shapedTimber({section:hatchSection,steps:6,frame:(offset,depth,t)=>{
      const x=.237*(1-2*t)+.004*wander(i*2.3,1),z=-.17+(i+.5)*.11+offset;
      return {point:hatch(x,z,depth),tint:[.35,depth<-.02?-.6:.1+.35*(i<2?1:0),[.66,.55,.7,.6,.68][i]],cut:boardCut(seed,x,offset/.11+.5+3*depth,.3*depth)};
    }});
    addGeometry(mesh,cover,white,vesselMaterial.agedTimber);
  }
  const at=(x,h)=>hatch(x,-.092,h);
  for(const x of [-.085,.085]){
    addGeometry(mesh,roundStock({from:at(x,0),to:at(x,.041),radius:.014,tip:.012,sides:7,open:true}),rust,vesselMaterial.rustedIron);
  }
  addSpar(mesh,{from:at(-.09,.041),to:at(.09,.041),radius:()=>.016,seed:6570,finish:()=>[0,.8,.2],sides:8,steps:2,crook:0},vesselMaterial.agedTimber);
}

/** A corked seine draped over the roof and a separate coil on the cockpit sole. */
export function buildTackle(mesh,{hemp}) {
  // u runs from the grab rail out over the eave, v along the roof. The meshes have slumped into soft folds.
  function net(a,b){
    const u=a+.050*Math.sin(9*b+4*a),v=b+.035*Math.sin(8*a+7*b);
    const z=.28+1.06*v+.03*Math.sin(9*u+3*v),edge=halfBeam(z)+.048;
    const x=.27+.44*u+.022*Math.sin(v*9.1), spill=Math.max(0,x-edge), fold=.5+.5*Math.sin(7*u+13*v);
    const slack=smooth(0,.05,spill)*.018*Math.sin(15*v+3*u);
    return [x-.80*spill+slack,roof(Math.min(x,edge),z)+.0395+.012*fold*(1-smooth(0,.03,spill))-2.45*spill,z];
  }
  // Twine runs diagonally both ways and is knotted wherever it crosses.
  for(const way of [-1,1])for(let k=-9;k<20;k++){
    const line=[];
    for(let i=0;i<=12;i++){ const u=i/12, v=(k+(way>0?i:9-i)*.75)/19; if(v>=0&&v<=1)line.push(net(u,v)); }
    if(line.length>2)agedCord(mesh,{points:line,radius:.0031,segments:line.length*2,sides:4,tint:scale3(hemp,way>0?1:.62)});
  }
  agedCord(mesh,{points:Array.from({length:21},(_,i)=>net(1,i/20)),radius:.0085,segments:44,sides:6,tint:hemp});
  agedCord(mesh,{points:Array.from({length:21},(_,i)=>net(0,i/20)),radius:.0065,segments:40,sides:6,tint:hemp});
  for(let i=0;i<6;i++){
    const [x,y,z]=net(1,.05+i*.178+.02*wander(i*1.3,2)), tilt=.018*wander(i*2.1,7);
    addSpar(mesh,{from:[x+.012,y-tilt,z-.045],to:[x+.012,y+tilt,z+.045],radius:t=>.010+.023*Math.sqrt(Math.max(0,Math.sin(Math.PI*t))),seed:6600+i,
      finish:()=>[0,.35,.75],sides:10,steps:7,crook:0});
  }
  const points=Array.from({length:51},(_,i)=>{
    const t=i*.43;
    return new Vector3(.36+(.107+.004*t+.010*wander(t*.6,3))*Math.cos(t),.528+.004*t/Math.PI,-1.24+(.185+.012*wander(t*.5,9))*Math.sin(t));
  });
  // The end was dropped where it fell.
  points.push(...[[.115,.522,-1.10],[.085,.519,-.99],[.16,.519,-.90],[.25,.520,-.93],[.32,.521,-.88]].map(at=>new Vector3(...at)));
  agedCord(mesh,{points,radius:.012,segments:300,sides:8,tint:scale3(hemp,1.45),cutEnds:true});
  return net(0,0);
}
