// What is left of a boat the sea kept: the yard's own hull, dismasted, stove in, weed to the waterline.
import { M4, add3, clamp, lerp, mix3, scale3, smooth } from '../core/math.js';
import { MeshBuilder } from './geometry.js';
import { hullData } from './hull-data.js';
import { pearlCordMaterial, vesselMaterial } from './materials.js';
import { boardCut, chance, sawn, wander } from './parts/aged-timber.js';
import { looseEnd, rag, rope, spar } from './parts/old-rigging.js';
import { bevelledBeam, shapedTimber } from './parts/timber.js';
import { addGeometry } from './parts/to-mesh.js';
import { pearlGlass } from '../shaders/vessels.js';

const white=[1,1,1], weed=[.030,.040,.018], pitchDark=[.010,.009,.008];
// She lies over to starboard with her head down, so the stern, its name board and the port side stay out of the water.
// cut: the height the masts went at, and its rise per metre forward. holes: [z, height, half-length, half-height] in the port side.
// fallen: a spar from the stump it broke from to where its end trails, with the canvas still bent to it.
const plans={
  junk:{pitch:.14,roll:-.44,sink:.90,cut:[3.3,-.42],stumps:[-.46,2.72],holes:[[-.55,.42,.75,.24],[-2.7,.30,.45,.16]],
    fallen:{mast:-.46,to:[4.6,2.7,-2.3],cloth:[[.30,.17,.10],[.14,.085,.055]],drop:1.9,battens:5},
    loot:{board:[-.68,1.30,-4.78],crate:[-.70,1.08,-.35],purse:[-.30,.98,-1.25]}},
  corsair:{pitch:.12,roll:-.44,sink:1.20,cut:[3.7,0],stumps:[-2.51,1.57],holes:[[.75,.42,1.0,.30],[-2.9,.25,.6,.2]],
    fallen:{mast:1.57,to:[5.7,3.7,-.6],cloth:[[.285,.254,.194],[.118,.096,.066]],drop:2.6,battens:0},
    loot:{board:[0,2.50,-5.80],crate:[-.85,1.3,.1],purse:[-.95,1.12,-1.75]}},
  catamaran:{pitch:.05,roll:-.27,sink:.76,cut:[2.7,0],stumps:[.42],holes:[[.9,.28,.6,.13]],
    fallen:{mast:.42,to:[3.9,2.1,-1.7],cloth:[[.27,.205,.115],[.12,.09,.05]],drop:1.7,battens:0},
    loot:{board:[0,1.02,-3.25],crate:[-.35,1.1,-.2],purse:[-.45,1.1,-2.0]}},
  'black-pearl':{pitch:.13,roll:-.42,sink:3.1,cut:[7.4,-.22],stumps:[-7.25,-1.3,7.15],holes:[[1.2,1.0,2.0,.6],[-5.0,.7,1.2,.45]],
    fallen:{mast:-1.3,to:[11.0,7.6,-4.9],cloth:[[.055,.052,.048],[.022,.020,.018]],drop:5.2,battens:0},
    loot:{board:[0,1.91,-14.05],crate:[-2.2,2.75,-3.0],purse:[-1.25,4.76,-7.05]}}
};
export const wreckPlan=ship=>plans[ship.id];
const wreckPose=({pitch,roll})=>M4.trs([0,0,0],0,pitch,roll);

const glass=new Set([3,vesselMaterial.cabinPane,vesselMaterial.cabinLens,vesselMaterial.cabinWick,vesselMaterial.parcelGlass,...Object.values(pearlGlass)]);
const readsHistory=m=>m>=vesselMaterial.agedPlanking && m<=vesselMaterial.rustedIron || m===vesselMaterial.agedBronze || m===vesselMaterial.agedCarving;

/** Copies a part of the sound ship into the wreck, less whatever stood above the break or has rotted out. */
function salvagePart(mesh,part,{plan,pose,at=[0,0,0],lost}) {
  const [base,rise]=plan.cut, above=v=>v.p[1]-base-rise*v.p[2], cuts=part.cut, broken=[];
  const vertex=i=>{
    const p=[part.p[3*i]+at[0],part.p[3*i+1]+at[1],part.p[3*i+2]+at[2]];
    return {p,n:part.n.slice(3*i,3*i+3),c:part.c.slice(3*i,3*i+3),uv:cuts && 2*i<cuts.length ? cuts.slice(2*i,2*i+2) : [0,0]};
  };
  const between=(a,b,t)=>({p:mix3(a.p,b.p,t),n:mix3(a.n,b.n,t),c:mix3(a.c,b.c,t),uv:[lerp(a.uv[0],b.uv[0],t),lerp(a.uv[1],b.uv[1],t)]});
  const put=(v,m)=>{
    mesh.p.push(...v.p); mesh.n.push(...v.n); mesh.cut.push(...v.uv);
    if (glass.has(m)) { mesh.c.push(...pitchDark); mesh.m.push(0); return; }
    if (readsHistory(m) || m===pearlCordMaterial) { mesh.c.push(...v.c); mesh.m.push(m); return; }
    const [x,y,z]=v.p, height=M4.xform(pose,v.p)[1]-plan.sink;
    const grey=scale3([1.03,.98,.88],.30*v.c[0]+.59*v.c[1]+.11*v.c[2]);
    const dry=scale3(mix3(v.c,grey,.55),.74+.22*wander(1.3*z+x,3)+.12*wander(4.1*z+3*y,9));
    const grown=smooth(.42,-.30,height+.22*wander(1.7*z+2*x,17));
    mesh.c.push(...mix3(dry,weed,.86*grown)); mesh.m.push(m);
  };
  for(let i=0;i<part.m.length;i+=3){
    const corners=[vertex(i),vertex(i+1),vertex(i+2)], heights=corners.map(above);
    if(heights.every(h=>h>=0) || lost(corners))continue;
    const kept=[];
    for(let k=0;k<3;k++){
      const a=corners[k],b=corners[(k+1)%3],ha=heights[k],hb=heights[(k+1)%3];
      if(ha<0)kept.push(a);
      if(ha<0!==hb<0){ const v=between(a,b,ha/(ha-hb)); kept.push(v); broken.push(v.p); }
    }
    for(let k=2;k<kept.length;k++)for(const v of [kept[0],kept[k-1],kept[k]])put(v,part.m[i]);
  }
  return broken;
}

/** A frame of the hull standing bare in the hole, over the dark of the hold. */
function bareRibs(mesh,ship,centre,[z,,reach],seed) {
  const lines=hullData(ship), stock=clamp(ship.depth*.055,.045,.12), side=-1;
  const lining=[];
  for(let i=0;i<=10;i++){
    const zz=lerp(z-reach-.25,z+reach+.25,i/10);
    lining.push(Array.from({length:13},(_,k)=>lines.section(centre,zz,k/12,side,-3.2*stock)));
  }
  mesh.grid(lining,lining.map(row=>row.map(()=>pitchDark)),0,false); mesh.grid(lining,lining.map(row=>row.map(()=>pitchDark)),0,true);
  const count=Math.max(3,Math.round(2*reach/(5*stock)));
  for(let i=0;i<=count;i++){
    const at=lerp(z-reach,z+reach,i/count)+.3*stock*wander(i*1.9,seed), broken=chance(seed+i)>.72?.72:1;
    addGeometry(mesh,shapedTimber({section:[[-stock,-stock],[stock,-stock],[stock,stock],[-stock,stock]],steps:9,frame:(o,h,t)=>{
      const s=lerp(.12,broken,1-t), p=lines.section(centre,at+o,s,side,h-1.1*stock);
      return {point:p,tint:[.12,.2*wander(4*s,seed+i),.08],cut:boardCut(seed+i,ship.depth*s,(o+stock)/(2*stock),h)};
    }}),white,vesselMaterial.agedTimber);
  }
}

function brokenStump(mesh,ship,points,z,seed) {
  const round=points.filter(p=>Math.abs(p[2]-z)<.9 && Math.abs(p[0])<.6);
  if(!round.length)return null;
  const centre=scale3(round.reduce(add3),1/round.length);
  const radius=clamp(Math.max(...round.map(p=>Math.hypot(p[0]-centre[0],p[2]-centre[2]))),.05,.01+.0125*ship.length);
  for(let i=0;i<11;i++){
    const a=i*2.4, r=radius*(.15+.6*chance(seed+i)), tall=radius*(.4+2.6*chance(seed+3*i)**2);
    const foot=add3(centre,[r*Math.cos(a),-radius,r*Math.sin(a)]);
    spar(mesh,foot,add3(foot,[.12*tall*Math.cos(a),radius+tall,.12*tall*Math.sin(a)]),radius*.40,radius*.12,seed+i,.55);
  }
  return {centre,radius};
}

function fallenRig(mesh,ship,pose,{centre,radius},{to,cloth,drop,battens}) {
  const head=add3(centre,[.1,-.35*radius,0]), size=ship.length/10;
  spar(mesh,head,to,radius*.95,radius*.5,4100,.35);
  // The cloth hangs plumb, whichever way the deck slopes.
  const along=u=>mix3(head,to,u), down=v=>scale3([pose[1],pose[5],pose[9]],-v*drop);
  const point=(u,v)=>add3(along(lerp(.12,.95,u)),add3([0,-radius*.7,0],down(v)));
  const cloths=[[0,.17,.92,.5],[.18,.36,.55,.2],[.38,.60,1,.45],[.62,.78,.7,.3],[.79,1,.95,.5]];
  cloths.forEach(([a,b,end,held],i)=>rag(mesh,point,a,b,end,4200+7*i,held,cloth));
  for(let i=1;i<=battens;i++){
    const v=i/(battens+.6), short=i%2?.96:.70;
    spar(mesh,add3(point(.02,v),[.02,0,0]),add3(point(short,v),[.05,-.05*i,.06*wander(i,3)]),.026,.017,4300+i,.35);
  }
  for(const u of [.3,.62,.9])rope(mesh,along(u),[.25*wander(9*u,2),hullData(ship).deck(centre[2]-2*size*u)+.05,centre[2]-3*size*u],.013*Math.sqrt(size),.05);
  looseEnd(mesh,centre,.7*(centre[1]-hullData(ship).deck(centre[2])),4400);
  looseEnd(mesh,along(.55),1.1*size,4410);
}

// Her own name in what is left of the paint, read from astern: each row of the drawn letters becomes strips on the board.
export function nameBoard(ship,name) {
  const mesh=new MeshBuilder(), size=shipSize(ship), rows=26;
  const pen=new OffscreenCanvas(1,1).getContext('2d',{willReadFrequently:true}), font='600 '+(rows-4)+'px "Songti SC","Noto Serif SC",Georgia,serif';
  pen.font=font;
  const columns=Math.ceil(pen.measureText(name).width)+4;
  pen.canvas.width=columns; pen.canvas.height=rows;
  pen.font=font; pen.textBaseline='middle'; pen.fillText(name,2,rows/2+1);
  const ink=pen.getImageData(0,0,columns,rows).data, cell=Math.min(.27*size/rows,2.5*size/columns);
  const w=Math.max(1.1*size,(columns+14)*cell), h=.34*size, face=-.034*size;
  addGeometry(mesh,sawn(bevelledBeam({width:w,height:h,length:.055*size,bevel:.008*size}),{seed:4500,grain:'x',coat:.75,rub:.15}),white,vesselMaterial.agedTimber);
  for(const y of [-1,1])addGeometry(mesh,sawn(bevelledBeam({width:w*1.03,height:.035*size,length:.08*size,bevel:.006*size}),{seed:4510+y,grain:'x',coat:.3,rub:.3}).translate(0,y*h*.5,0),white,vesselMaterial.agedTimber);
  for(let y=0;y<rows;y++)for(let x=0;x<columns;x++){
    const from=x;
    while(x<columns && ink[4*(y*columns+x)+3]>110)x++;
    if(x===from || chance(y*31+from*7)<.07)continue;
    const at=(i,j)=>[(columns/2-i)*cell,(rows/2-j)*cell,face];
    mesh.quad(at(from,y+1),at(from,y),at(x,y),at(x,y+1),scale3([.62,.55,.38],.62+.38*chance(y*3+from)),0);
  }
  return mesh.build();
}
function lashedCrate(size) {
  const mesh=new MeshBuilder(), s=.36*size;
  for(let i=0;i<4;i++)for(const [axis,turn] of [[0,0],[1,Math.PI/2]])for(const face of [-1,1])
    addGeometry(mesh,sawn(bevelledBeam({width:1.9*s,height:.40*s,length:.07*s,bevel:.012*s}),{seed:4600+i*4+axis*2+face,grain:'x',coat:.05,rub:.25,stock:.5})
      .translate(0,(i-1.5)*.43*s,face*.95*s).rotateY(turn),white,vesselMaterial.agedTimber);
  addGeometry(mesh,sawn(bevelledBeam({width:2*s,height:.08*s,length:2*s,bevel:.015*s}),{seed:4650,rub:.3,stock:.5}).translate(0,.87*s,0),white,vesselMaterial.agedDeck);
  for(const x of [-.5,.5])for(const f of [-1.03,1.03])rope(mesh,[x*s,-.85*s,f*s],[x*s,.94*s,f*s],.035*s);
  for(const x of [-.5,.5])rope(mesh,[x*s,.95*s,-1.03*s],[x*s,.95*s,1.03*s],.035*s);
  return mesh.build();
}
function seaChest(size) {
  const mesh=new MeshBuilder(), s=.26*size, iron=[.05,.036,.026];
  addGeometry(mesh,sawn(bevelledBeam({width:2.5*s,height:1.1*s,length:1.4*s,bevel:.05*s}),{seed:4700,grain:'x',coat:.35,rub:.2}),white,vesselMaterial.agedTimber);
  addGeometry(mesh,sawn(bevelledBeam({width:2.6*s,height:.35*s,length:1.5*s,bevel:.12*s}),{seed:4710,grain:'x',coat:.3,rub:.3}).translate(0,.72*s,0),white,vesselMaterial.agedTimber);
  for(const x of [-.8,.8])mesh.box((x-.09)*s,-.57*s,-.78*s,(x+.09)*s,.93*s,.78*s,iron,vesselMaterial.rustedIron);
  mesh.box(-.16*s,.30*s,-.80*s,.16*s,.66*s,.80*s,iron,vesselMaterial.rustedIron);
  return mesh.build();
}

const shipSize=ship=>clamp(ship.length/9,.85,1.9);

export function buildWreckedShip(ship) {
  const plan=plans[ship.id], pose=wreckPose(plan), parts=ship.geometry(ship), mesh=new MeshBuilder(), centre=-ship.hullOffset;
  mesh.cut=[];
  // A plank goes between its seams; along its length it tears unevenly.
  const inHole=p=>p[0]<centre+.05 && plan.holes.some(([z,y,l,h],i)=>
    Math.abs(p[2]-z)/l+.28*wander(p[1]*9/ship.depth,40+i)<1 && Math.abs(p[1]-y-.25*h*wander(p[2]*2,50+i))<h && p[1]<hullData(ship).deck(p[2])-.03);
  const crew=parts.crew;
  const lost=corners=>{
    const p=scale3(add3(corners[0].p,add3(corners[1].p,corners[2].p)),1/3);
    return inHole(p) || !!crew && p.every((v,k)=>v>crew[0][k] && v<crew[1][k]);
  };
  const broken=salvagePart(mesh,parts.hull,{plan,pose,lost});
  for(const part of parts.helmParts)if(!part.hand && part.axis!=='link' && ship.id!=='catamaran')
    salvagePart(mesh,part.mesh,{plan,pose,at:part.pivot,lost:()=>false});
  plan.holes.forEach((hole,i)=>bareRibs(mesh,ship,centre,hole,3900+30*i));
  for(const [i,z] of plan.stumps.entries()){
    const stump=brokenStump(mesh,ship,broken,z,4000+20*i);
    if(stump && z===plan.fallen.mast)fallenRig(mesh,ship,pose,stump,plan.fallen);
  }
  let keel=0;
  for(let i=0;i<mesh.p.length;i+=3)keel=Math.min(keel,M4.xform(pose,mesh.p.slice(i,i+3))[1]);
  const size=shipSize(ship);
  return {hull:mesh.build(),keel,loot:{crate:lashedCrate(size),purse:seaChest(size)}};
}
