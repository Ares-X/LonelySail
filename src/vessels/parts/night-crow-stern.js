import { BoxGeometry, ExtrudeGeometry, LatheGeometry, Path, Shape, Vector2 } from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { TAU, clamp, lerp } from '../../core/math.js';
import { vesselMaterial } from '../materials.js';
import { bent, finished, loft } from './carving.js';
import { addBoard, addSpar, bentPole, chance, charred, grown, lampblack, ochre, sawn, wander } from './aged-timber.js';
import { fir, oak, railHeight } from './night-crow-hull.js';
import { layDeck, runPlank } from './planking.js';
import { bronze, iron, turned } from './ship-gear.js';
import { bevelledBeam } from './timber.js';
import { addGeometry } from './to-mesh.js';

const white=[1,1,1];
const side=[[-.03,0],[.004,0],[.014,.06],[.014,.94],[.004,1],[-.03,1]];
const {agedPlanking,agedPaint,agedTimber,agedBronze,rustedIron,cabinPane}=vesselMaterial;
export const aft=-5.78, front=-3.62;
const points=rows=>rows.map(([x,y])=>new Vector2(x,y));

// Below the windows: planks across the transom, then a counter flaring out to carry the gallery sill.
function transom(mesh,hull,beam,sill) {
  const cuts=[0,.20,.38,.54,.68,.80,.90,1], edge=s=>{ const [x,y]=hull.section(0,-5.8,s,1,.008); return new Vector2(x,y); };
  for(let i=1;i<cuts.length;i++){
    const side=[cuts[i-1],(cuts[i-1]+cuts[i])/2,cuts[i]].map(edge), outline=new Shape([...side,...side.map(({x,y})=>new Vector2(-x,y)).reverse()]);
    const plank=new ExtrudeGeometry(outline,{depth:.035,bevelSize:.007,bevelOffset:-.007,bevelThickness:.008,bevelSegments:1});
    addGeometry(mesh,sawn(toCreasedNormals(plank.translate(0,0,-5.835-.004*(i%2))),{seed:22000+i*17,grain:'x',coat:.92,rub:.08,stock:i===5?fir:oak(.15)}),white,agedPlanking);
  }
  const skin=(u,t,d)=>[u*beam*lerp(.71,1.036,t),lerp(.12,sill-.08,t)-.6*d,aft-.035-.225*t-.06*(1-u*u)-d];
  for(let row=0;row<4;row++)for(let k=0;k<2;k++){
    const joint=.25*wander(row*3.1,5), [a,b]=k?[joint,1]:[-1,joint];
    const board=sawn(bevelledBeam({width:b-a,height:.243,length:.03,bevel:.006}).translate((a+b)/2,(row+.5)/4,0),{seed:22200+row*9+k*4,grain:'x',coat:.85,rub:.12,stock:row===2&&k?fir:oak(.2)});
    // Cut in ten so that the plank can follow the round of the stern.
    addGeometry(mesh,bent(split(board,a,b,10),(x,y,z)=>skin(x,y,-z)),white,agedPlanking);
  }
  for(let k=-2;k<=2;k++)bentPole(mesh,{points:[skin(k*.42,.34,.03),skin(k*.42,.72,.06),[k*beam*.43,sill-.09,aft-.27]],radius:t=>.040+.022*t,seed:22300+k*3,history:[.6,.25,oak(.2)],sides:7,spacing:.15});
  addSpar(mesh,{from:[0,-.35,aft-.05],to:[0,.72,aft-.13],radius:()=>.075,seed:22350,sides:8,steps:5,crook:0,finish:()=>[.95,.05,oak(.1)]});
}
// Slice every triangle's long run in x so a flat board can be bent.
function split(geometry,a,b,n) {
  const g=geometry.toNonIndexed?.()??geometry, names=['position','color','cut'], src=names.map(k=>g.attributes[k]), out=names.map(()=>[]);
  const at=i=>names.map((_,k)=>Array.from({length:src[k].itemSize},(_,j)=>src[k].array[i*src[k].itemSize+j])), mix=(p,q,t)=>p.map((v,k)=>v.map((x,j)=>lerp(x,q[k][j],t)));
  for(let i=0;i<src[0].count;i+=3)for(let s=0;s<n;s++){
    let poly=[at(i),at(i+1),at(i+2)];
    for(const [x,sign] of [[lerp(a,b,s/n),1],[lerp(a,b,(s+1)/n),-1]]){
      const inside=v=>sign*(v[0][0]-x)+1e-7, kept=[];
      poly.forEach((p,j)=>{ const q=poly[(j+1)%poly.length], d=inside(p), e=inside(q); if(d>=0)kept.push(p); if(d>=0!==e>=0)kept.push(mix(p,q,d/(d-e))); });
      poly=kept;
      if(poly.length<3)break;
    }
    for(let j=2;j<poly.length;j++)for(const v of [poly[0],poly[j-1],poly[j]])v.forEach((x,k)=>out[k].push(...x));
  }
  names.forEach((name,k)=>g.setAttribute(name,new src[k].constructor(new Float32Array(out[k]),src[k].itemSize)));
  return g;
}

function windows(mesh,beam,sill,top) {
  const wall=new Shape(points([[-beam,sill],[beam,sill],[beam,top],[-beam,top]])), lights=[];
  for(let i=-2;i<=2;i++){
    const x=i*beam*.375, w=beam*.149, crown=top-.185-.014*i*i;
    lights.push({i,x,w,crown,foot:sill+.037});
    wall.holes.push(new Path(points([[x-w,sill+.037],[x-w,crown],[x+w,crown],[x+w,sill+.037]])));
  }
  addGeometry(mesh,sawn(new ExtrudeGeometry(wall,{depth:.13,bevelEnabled:false}).translate(0,0,aft),{seed:22500,grain:'x',coat:.86,rub:.1,stock:oak(.15)}),white,agedPlanking);
  const strip=(x0,x1,y0,y1,z0,z1,seed,grain,stock=oak(.2))=>addBoard(mesh,[x0,y0,z0],[x1,y1,z1],{seed,grain,coat:.45,rub:.3,stock,bevel:.006});
  for(const {i,x,w,crown,foot} of lights){
    const z=aft+.054, seed=22600+i*20;
    strip(x-w-.034,x+w+.034,crown-.010,crown+.042,aft-.032,aft+.05,seed,'x');
    for(const e of [-1,1])strip(x+e*(w+.014)-.017,x+e*(w+.014)+.017,foot-.01,crown,aft-.024,aft+.05,seed+3+e,'y');
    for(let row=0;row<2;row++)for(let col=0;col<2;col++){
      const xs=[lerp(x-w,x+w,col/2),lerp(x-w,x+w,(col+1)/2)], ys=[lerp(foot,crown,row/2),lerp(foot,crown,(row+1)/2)], lit=.80+.06*row+.09*Math.sin(i*4.7+col);
      const p=(a,b)=>[xs[a],ys[b],z], c=(a,b)=>[(col+a)*.5,(row+b)*.5,lit];
      mesh.tri(p(0,0),p(1,1),p(1,0),[c(0,0),c(1,1),c(1,0)],cabinPane); mesh.tri(p(0,0),p(0,1),p(1,1),[c(0,0),c(0,1),c(1,1)],cabinPane);
    }
    strip(x-.013,x+.013,foot,crown,z-.026,z+.006,seed+7,'y'); strip(x-w,x+w,(foot+crown)/2-.012,(foot+crown)/2+.012,z-.022,z+.004,seed+9,'x');
  }
  // One light was stove in on some passage, and two boards have done instead of glass ever since.
  const {x,w,crown,foot}=lights[3];
  for(const [k,lean] of [.10,-.05].entries()){
    const plank=sawn(bevelledBeam({width:2*w+.17,height:.115,length:.024,bevel:.005}),{seed:22800+k*5,grain:'x',coat:.05,rub:.15,stock:fir});
    addGeometry(mesh,plank.rotateZ(lean).translate(x+.01*k,lerp(foot,crown,.27+.46*k),aft-.034-.004*k),white,agedTimber);
  }
}

// The name she sails under: a crow with its wings half up, cut out of one board and blacked.
const crow=[[0,.105],[.045,.150],[.085,.158],[.150,.128],[.100,.112],[.088,.075],[.160,.095],[.300,.165],[.470,.190],[.420,.130],[.455,.105],[.375,.075],[.395,.045],[.300,.025],[.305,-.005],[.180,-.012],[.070,-.045],[.085,-.120],[.030,-.100],[0,-.125],[-.030,-.100],[-.085,-.120],[-.070,-.045],[-.180,-.012],[-.305,-.005],[-.300,.025],[-.395,.045],[-.375,.075],[-.455,.105],[-.420,.130],[-.470,.190],[-.300,.165],[-.160,.095],[-.060,.072]];
function crest(mesh,beam,top) {
  const head=x=>top+.375+.09*(1-(x/beam)**2), edge=Array.from({length:17},(_,i)=>lerp(-beam,beam,i/16));
  const panel=new Shape(points([[-beam,top+.09],[beam,top+.09],...edge.slice().reverse().map(x=>[x,head(x)])]));
  addGeometry(mesh,sawn(new ExtrudeGeometry(panel,{depth:.09,bevelEnabled:false}).translate(0,0,aft+.045),{seed:23000,grain:'x',coat:.80,rub:.12,stock:grown(ochre,.15),wear:(x,y)=>.35*wander(x*2.3,Math.round(y*5))}),white,agedPaint);
  loft(mesh,edge.map(x=>[x,head(x)+.012,aft+.09,.082,.026]),{sides:8,steps:1,across:[0,0,1],material:agedTimber,tint:t=>[.35,.45+.3*wander(t*7,2),oak(.2)]});
  const bird=new ExtrudeGeometry(new Shape(points(crow.map(([x,y])=>[x*1.62,y*1.12]))),{depth:.026,bevelSize:.006,bevelOffset:-.006,bevelThickness:.010,bevelSegments:1});
  addGeometry(mesh,sawn(bird.rotateY(Math.PI).translate(0,top+.255,aft+.045),{seed:23040,grain:'x',coat:1,rub:.12,stock:grown(lampblack,.1)}),white,agedPaint);
  for(const e of [-1,1]){
    addBoard(mesh,[e*beam-.05,top+.09,aft+.14],[e*beam+.05,top+.49,aft+.27],{seed:23060+e,grain:'y',coat:.5,rub:.25,stock:oak(.2),bevel:.012});
    addBoard(mesh,[e*beam-.045,top+.08,-4.86],[e*beam+.045,top+.43,-4.77],{seed:23070+e,grain:'y',coat:.5,rub:.25,stock:oak(.2),bevel:.012});
    addSpar(mesh,{from:[e*beam,top+.48,aft+.22],to:[e*beam,top+.42,-4.78],radius:()=>.038,seed:23080+e,sides:9,steps:5,crook:.006,finish:()=>[.2,.55,e>0?fir:oak(.3)]});
  }
}

function coachFront(mesh,hull,beam,top) {
  const low=hull.deck(front)-.03, count=15;
  for(let k=0;k<count;k++){
    const x=lerp(-beam,beam,k/count)+.003, to=lerp(-beam,beam,(k+1)/count)-.003, door=Math.abs((x+to)/2)<.36;
    addBoard(mesh,[x,low+(door?.06:0),front-.05-(door?.022:0)],[to,top-.02,front+.02-(door?.022:0)],{seed:23200+k*5,grain:'y',coat:door?.35:.62,rub:.2,stock:k===3||k===11?fir:oak(.25*chance(k)),bevel:.007});
  }
  for(const e of [-1,1])addBoard(mesh,[e*.40-.045,low,front-.03],[e*.40+.045,top-.02,front+.045],{seed:23300+e,grain:'y',coat:.4,rub:.35,stock:oak(.2),bevel:.01});
  for(const h of [.30,.92])addGeometry(mesh,new BoxGeometry(.66,.045,.014).translate(0,low+h,front+.006),iron,rustedIron);
  turned(mesh,[[.001,-.03],[.030,-.02],[.034,0],[.030,.02],[.001,.03]],[.27,low+.62,front+.03],bronze(.85,.15),agedBronze,10);
  // A step to climb by on either hand of the door.
  for(const [k,x] of [-.92,.92].entries())for(let j=0;j<3;j++)addBoard(mesh,[x-.22,low+.28+j*.31,front],[x+.22,low+.325+j*.31,front+.20-.03*j],{seed:23340+j*7+k*30,grain:'x',coat:.1,rub:.6,stock:j===1&&k?fir:oak(.25),bevel:.009,skew:.02*wander(j*2.1,k)});
}

function lantern(mesh,[x,y,z]) {
  const at=(r,h,a)=>[x+r*Math.sin(a),y+h,z+r*Math.cos(a)];
  const ring=(rows,history)=>addGeometry(mesh,finished(toCreasedNormals(new LatheGeometry(points(rows),8),.6).rotateY(Math.PI/8).translate(x,y,z),history),white,agedBronze);
  for(let i=0;i<8;i++){
    const a=i*TAU/8, b=a+TAU/8;
    mesh.quad(at(.099,-.124,a),at(.099,-.124,b),at(.14,.130,b),at(.14,.130,a),[.50,.39,.23].map(v=>v*(.89+.09*Math.cos(i*2))),3);
    loft(mesh,[[...at(.101,-.13,a),.009,.009],[...at(.143,.135,a),.009,.009]],{sides:5,steps:1,material:agedBronze,tint:()=>bronze(.4,.45)});
  }
  ring([[.001,-.215],[.040,-.205],[.077,-.185],[.124,-.155],[.108,-.124],[.090,-.124]],bronze(.35,.55));
  ring([[.135,.128],[.158,.130],[.164,.148],[.140,.165],[.098,.205],[.060,.225],[.082,.240],[.062,.262],[.020,.272],[.024,.30],[.001,.33]],bronze(.30,.60));
}

function rudder(mesh) {
  const top=z=>z>-.32?lerp(.45,.53,(z+.32)/.365):lerp(-.28,.45,(z+.69)/.37), foot=z=>z>-.18?lerp(-1.43,-.61,(z+.18)/.225):z>-.60?lerp(-1.35,-1.43,(z+.60)/.42):lerp(-.28,-1.35,(z+.69)/.09);
  const seams=[.045,-.18,-.40,-.69];
  for(let k=0;k<3;k++){
    const a=seams[k]-.004, b=seams[k+1]+.004, zs=[0,.25,.5,.75,1].map(t=>lerp(a,b,t)), outline=new Shape(points([...zs.map(z=>[-z,top(z)]),...zs.slice().reverse().map(z=>[-z,foot(z)])]));
    const baulk=new ExtrudeGeometry(outline,{depth:.13,bevelSize:.008,bevelOffset:-.008,bevelThickness:.008,bevelSegments:1}).translate(0,0,-.065);
    addGeometry(mesh,sawn(baulk,{seed:23500+k*13,grain:'y',coat:.9,rub:.1,stock:k===1?fir:oak(.15)}).rotateY(Math.PI/2),white,agedTimber);
  }
  for(const y of [-.24,.27])mesh.box(-.082,y-.035,-.35,.082,y+.035,.012,iron,rustedIron);
}

/** Cabin, windows, crest and quarterdeck. top is the cabin's roof line. Returns the centre of the stern lamp. */
export function buildNightCrowStern(mesh,rudderMesh,hull,{top,beam,pivot}) {
  const sill=top-.77;
  transom(mesh,hull,beam,sill);
  windows(mesh,beam,sill,top);
  addBoard(mesh,[-beam-.105,sill-.08,aft-.29],[beam+.105,sill,aft+.045],{seed:23600,grain:'x',coat:.4,rub:.45,stock:oak(.2),bevel:.016});
  crest(mesh,beam,top);
  coachFront(mesh,hull,beam,top);
  // Closed off behind the windows, so the lamp in the cabin does not show the sea through her.
  mesh.box(-beam+.02,hull.deck(aft)-.02,aft+.17,beam-.02,top-.02,front-.09,[.020,.015,.011],0);
  const inside=z=>Math.min(beam+.05,hull.halfBeam(z)*.985);
  layDeck(mesh,{from:aft+.02,to:front+.05,beam:inside,level:()=>top+.10,lanes:14,seed:23700,spacing:.5,wood:oak,newer:fir,walked:(x,z)=>.95-.4*clamp((-4.9-z)/.6,0,1)});
  // Cabin sides: two boards a side close the gap between the falling rail and the deck above it.
  for(const e of [-1,1])for(let k=0;k<2;k++)runPlank(mesh,side,{from:aft+.06,to:front-.03,side:e,seed:23760+k*13+(e>0?26:0),spacing:.3},(out,f,z)=>{
    const low=Math.min(hull.deck(z)+railHeight(z)-.07,top-.06);
    return {point:[e*(inside(z)-.045+out),lerp(low,top+.065,(k+f)/2),z],history:[.72,f===0||f===1?-.6:.12,k?oak(.2):fir]};
  });
  addBoard(mesh,[-beam-.02,top-.05,front-.01],[beam+.02,top+.108,front+.085],{seed:23800,grain:'x',coat:.35,rub:.55,stock:oak(.2),bevel:.02});
  addBoard(mesh,[-beam-.09,top-.01,aft-.11],[beam+.09,top+.09,aft+.05],{seed:23810,grain:'x',coat:.45,rub:.35,stock:oak(.2),bevel:.018});
  rudder(rudderMesh);
  for(const y of [-.24,.27])mesh.box(-.075,pivot[1]+y-.10,pivot[2]-.02,.075,pivot[1]+y-.04,aft+.02,iron,rustedIron);
  const lamp=[beam,top+.63,aft+.24];
  addSpar(mesh,{from:[beam,top+.40,lamp[2]],to:[beam,lamp[1]-.20,lamp[2]],radius:()=>.030,seed:23850,sides:8,steps:2,crook:0,finish:()=>[.6,.2,oak(.2)]});
  lantern(mesh,lamp);
  return lamp;
}

/** The stem, and the crow's head that leans out from it under the bowsprit. */
export function buildNightCrowHead(mesh,hull) {
  const stem=[[-.72,5.36],[-.20,5.70],[.55,5.86],[1.30,5.86],[1.86,5.84]].map(([y,z])=>[0,y,z]);
  bentPole(mesh,{points:stem,radius:()=>.085,seed:24000,history:[.9,.2,oak(.1)],sides:10,spacing:.22});
  bentPole(mesh,{points:Array.from({length:12},(_,i)=>{ const z=lerp(-5.76,5.42,i/11); return [0,hull.keel(z)-.02,z]; }),radius:()=>.075,seed:23990,history:[.9,0,oak(.1)],sides:8,spacing:.5});
  const black=grown(charred,.2), body=(points,radius,seed,rub)=>bentPole(mesh,{points,radius,seed,history:[.95,rub,black],sides:11,spacing:.05});
  // Neck, brow and throat, then the bill, which has lost its tip.
  body([[0,.66,5.88],[0,.94,5.97],[0,1.17,6.09],[0,1.31,6.25],[0,1.33,6.40]],t=>.075+.075*Math.sin(Math.PI*Math.min(1,.18+.95*t))+(t>.55?.022*Math.sin(Math.PI*(t-.55)/.45):0),24010,.10);
  body([[0,1.335,6.34],[0,1.325,6.50],[0,1.285,6.64],[0,1.245,6.71]],t=>lerp(.080,.022,t**.8),24020,.35);
  body([[0,1.275,6.36],[0,1.255,6.50],[0,1.225,6.60]],t=>lerp(.055,.018,t),24030,.25);
  for(const e of [-1,1]){
    turned(mesh,[[.001,-.012],[.024,-.008],[.028,0],[.020,.010],[.001,.014]],[e*.098,1.375,6.31],bronze(.95,.05),agedBronze,9);
    for(let k=0;k<5;k++)bentPole(mesh,{points:[[e*.10,1.02-.10*k,6.02-.045*k],[e*(.15+.012*k),.93-.10*k,5.88-.08*k],[e*(.13+.03*k),.83-.10*k,5.68-.11*k]],radius:t=>.034*(1-.75*t),seed:24040+k*3+e,history:[.9,.25,black],sides:6,spacing:.08});
  }
  const half=hull.halfBeam(5.3);
  addBoard(mesh,[-half,hull.deck(5.3)-.03,5.12],[half,hull.deck(5.3)+.10,5.30],{seed:24100,grain:'x',coat:.45,rub:.35,stock:oak(.2),bevel:.016});
}
