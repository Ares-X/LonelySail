import { CylinderGeometry } from 'three';
import { TAU, clamp, lerp, mix3 } from '../../core/math.js';
import { MeshBuilder } from '../geometry.js';
import { addPennant } from '../hull-geometry.js';
import { pearlCordMaterial, vesselMaterial } from '../materials.js';
import { measureCanvas } from '../sail-plan.js';
import { bothSides } from './carving.js';
import { addBoard, addSpar, agedCord, chance, lashing, sawn, wander } from './aged-timber.js';
import { fir, oak, railHeight } from './night-crow-hull.js';
import { block, capstan, coil, deadeye, fifeRail, iron, manila, scaled, tarred, turned } from './ship-gear.js';
import { addGeometry } from './to-mesh.js';

const white=[1,1,1];
const {agedTimber,rustedIron}=vesselMaterial;
const standing=[.062,.054,.043], braid=[.150,.127,.094];
const line=(mesh,a,b,r,tone=standing)=>mesh.stay(a,b,r,r*.92,6,tone,pearlCordMaterial);
const worked=(seed,coat)=>t=>[clamp(coat+.35*wander(t*5,seed),0,1),.18+.35*wander(t*8,seed+2),oak(.18)];

function mast(mesh,m,deck,hull) {
  const {z,h,lowerY}=m, seed=25000+Math.round(z*9), radius=y=>lerp(.134,.056,(y-deck)/(h-deck));
  addSpar(mesh,{from:[0,deck-.05,z],to:[0,lowerY+.9,z],radius:t=>radius(lerp(deck,lowerY+.9,t)),seed,sides:14,steps:14,crook:.008,finish:worked(seed,.50)});
  addSpar(mesh,{from:[0,lowerY+.2,z+.02],to:[0,h,z],radius:t=>radius(lerp(lowerY+.2,h,t))*.96,seed:seed+4,sides:12,steps:10,crook:.008,finish:worked(seed+4,.30)});
  addSpar(mesh,{from:[0,deck-.02,z],to:[0,deck+.13,z],radius:t=>lerp(.23,.15,t),seed:seed+8,sides:14,steps:2,crook:0,finish:()=>[1,-.1,oak(0)]});
  if(z<0){
    // The mizzen was shot half through and fished with battens of fir, frapped hard with rope.
    for(let k=0;k<6;k++){
      const a=k*TAU/6+.2, r=radius(deck+2)+.022, p=(y,s=1)=>[r*s*Math.sin(a),y,z+r*s*Math.cos(a)];
      addSpar(mesh,{from:p(deck+1.72+.10*wander(k,3)),to:p(deck+3.32+.10*wander(k,7),.97),radius:t=>.030*(1-.35*Math.abs(2*t-1)**4),seed:seed+20+k,sides:7,steps:5,finish:()=>[.08,.15,fir]});
    }
    for(const y of [1.92,2.52,3.12])lashing(mesh,{at:[0,deck+y,z],along:[0,1,0],radius:radius(deck+y)+.046,turns:6,rope:.013,tint:manila,round:11});
  }else for(const y of [1.15,2.35,3.55])lashing(mesh,{at:[0,deck+y,z],along:[0,1,0],radius:radius(deck+y),turns:5,rope:.013,tint:tarred,round:10});
  for(const y of [lowerY-.12,lowerY+.62,lowerY+.84])mesh.cyl([0,y,z],[0,y+.05,z],radius(y)+.012,radius(y)+.012,12,iron,rustedIron,true);
  // A small top: trestles, a round of boards, and a rim to keep a foot from sliding off.
  const top=lowerY+.36;
  for(const e of [-1,1])addBoard(mesh,[e*.10-.028,top-.09,z-.36],[e*.10+.028,top,z+.36],{seed:seed+40+e,grain:'z',coat:.6,rub:.2,stock:oak(.2),bevel:.008});
  for(let k=0;k<7;k++){
    const x=lerp(-.37,.37,(k+.5)/7), reach=Math.sqrt(Math.max(.02,.39**2-x*x));
    addBoard(mesh,[x-.050,top,z-reach],[x+.050,top+.032,z+reach],{seed:seed+50+k*3,grain:'z',coat:.35,rub:.35,stock:k===2?fir:oak(.25),bevel:.006});
  }
  addSpar(mesh,{from:[-.52,lowerY+.41,z],to:[.52,lowerY+.41,z],radius:()=>.042,seed:seed+80,sides:8,steps:3,finish:()=>[.5,.2,oak(.2)]});
  bothSides(mesh,(part,side)=>{
    const half=hull.halfBeam(z), foot=hull.deck(z)+.32, head=lowerY+.24, x=half+.13;
    addBoard(part,[half-.02,foot-.225,z-.74],[x+.065,foot-.150,z+.72],{seed:seed+90+side,grain:'z',coat:.6,rub:.3,stock:side>0?oak(.2):fir,bevel:.012});
    const offsets=[-.55,0,.55], lower=dz=>[x,foot+.30,z+dz], upper=dz=>[.18,head,z+dz*.15];
    for(const [k,dz] of offsets.entries()){
      const plate=hull.section(0,z+dz,.90,1,.02);
      part.cyl(plate,[x,foot-.17,z+dz],.020,.018,6,iron,rustedIron);
      const low=deadeye(part,[x,foot-.055,z+dz],1,seed+100+k*4,oak,.078), high=deadeye(part,[x,foot+.215,z+dz],-1,seed+120+k*4,oak,.078);
      for(let j=0;j<3;j++){
        line(part,low[j].map((v,q)=>q?v:v+.024),high[j].map((v,q)=>q?v:v+.024),.0085,braid);
        if(j<2)line(part,high[j].map((v,q)=>q?v:v-.024),low[j+1].map((v,q)=>q?v:v-.024),.0085,braid);
      }
      line(part,lower(dz),upper(dz),.023);
      lashing(part,{at:mix3(lower(dz),upper(dz),.035),along:upper(dz).map((v,i)=>v-lower(dz)[i]),radius:.022,turns:3,rope:.006,tint:manila,round:7});
    }
    for(let rung=1;rung<=14;rung++){
      const t=rung/15.5, luck=chance(rung*3.3+seed+side), on=k=>mix3(lower(offsets[k]),upper(offsets[k]),t);
      if(luck<.05)continue;
      for(let k=0;k<2;k++){
        const a=on(k), b=on(k+1), mid=mix3(a,b,.5); mid[1]-=.018;
        if(luck<.14&&k){ line(part,a,[a[0],a[1]-.20,a[2]+.03],.009,braid); continue; }
        line(part,a,mid,.009,braid); line(part,mid,b,.009,braid);
      }
    }
    line(part,[.46,lowerY+.43,z],[0,h-.36,z],.014);
  });
}

/** One square sail and the yard it is bent to. Its cut is the plan the ship sails by. */
function squareSail(m,index,upper,hull) {
  const mesh=new MeshBuilder(), P=[],C=[], seed=26000+index*60+(upper?30:0);
  const top=upper?m.h-1.03:m.lowerY, width=m.w*(upper?.78:1), height=upper?top-m.lowerY-.22:top-(index===0?2.83:2.11);
  addSpar(mesh,{from:[-(width+.20),top+.045,.105],to:[width+.20,top+.045,.105],radius:t=>lerp(.100,.042,Math.abs(2*t-1)**1.3),seed,sides:11,steps:14,crook:.014,finish:worked(seed,.45)});
  // One yard was sprung at the quarter and is held with a splint.
  if(!upper&&index===1){
    addSpar(mesh,{from:[.55,top+.13,.105],to:[1.75,top+.105,.105],radius:t=>.034*(1-.4*Math.abs(2*t-1)**4),seed:seed+3,sides:8,steps:5,finish:()=>[.05,.15,fir]});
    for(const x of [.72,1.15,1.58])lashing(mesh,{at:[x,top+.065,.105],along:[1,0,0],radius:.112-.012*x,turns:4,rope:.011,tint:manila,round:10});
  }
  for(const e of [-1,1]){
    agedCord(mesh,{points:[[0,upper?m.h-.14:top+1.75,0],[e*(width+.07),top+.07,.105]],radius:.014,segments:2,sides:5,tint:tarred});
    const horse=t=>[e*width*t,top-.08-.31*Math.sin(Math.PI*t),-.035];
    agedCord(mesh,{points:Array.from({length:7},(_,i)=>horse(i/6)),radius:.012,segments:12,sides:5,tint:manila});
    for(const t of [.33,.67])agedCord(mesh,{points:[[horse(t)[0],top+.02,.10],horse(t)],radius:.009,segments:1,sides:4,tint:tarred});
    for(const f of [.12,.93])mesh.cyl([e*width*f,top+.045,.105],[e*(width*f+.05),top+.045,.105],lerp(.106,.058,f),lerp(.105,.056,f),10,iron,rustedIron,true);
  }
  // Robands: short lengths of whatever line was left, one to each eyelet along the head.
  for(let k=1;k<14;k++){
    const x=(2*k/14-1)*width, r=lerp(.100,.042,Math.abs(x/(width+.2))**1.3)+.012;
    agedCord(mesh,{points:Array.from({length:7},(_,i)=>{ const a=TAU*i/7; return [x+.02*Math.sin(a),top+.045+r*Math.cos(a)-(Math.cos(a)<0?.03:0),.105+r*Math.sin(a)]; }),radius:.008,segments:9,sides:4,tint:k%4?manila:tarred,closed:true});
  }
  for(let i=0;i<=28;i++){
    P[i]=[];C[i]=[];
    for(let j=0;j<=18;j++){
      const u=i/28, v=j/18, centre=Math.sin(Math.PI*u), leech=Math.sin(Math.PI*v);
      const x=(2*u-1)*width*(lerp(upper?1.12:1.055,1,v)-.046*leech);
      const y=top-height*(1-v)+height*(.145*centre+.009*Math.sin(24*u+index)*centre)*(1-v);
      // The strongest creases run toward the taut clews, and leave the wind-filled belly smooth.
      const corner=Math.abs(2*u-1)*(1-v), fold=(.012+.021*corner)*Math.sin(27*u+(2.1-v)*v+index)*centre*(leech+.35*(1-v));
      P[i][j]=[x,y,.105+fold];C[i][j]=[u,v,width];
    }
  }
  mesh.grid(P,C,1,false);
  const braceZ=index===0?-4.72:-.78, leadZ=braceZ+.52, sheetLeads=upper?[]:[-1,1].map(e=>({
    spars:[[e*(width+.13),top+.045,.105]],deck:[e*hull.halfBeam(braceZ)*.994,hull.deck(braceZ)+railHeight(braceZ),braceZ]}));
  // The courses are sheeted to the rail, the topsail to the yard below.
  for(const e of [-1,1])sheetLeads.push({squareClew:true,toYard:upper,spars:[[e*width*(upper?1.12:1.055),top-height,.105]],
    deck:upper?[e*(m.w-.09),m.lowerY+.045,.105]:[e*(hull.halfBeam(leadZ)-.06),hull.deck(leadZ)+railHeight(leadZ)-.10,leadZ]});
  return {mesh,plan:measureCanvas(true,mesh),z:m.z,footY:top,rig:'square',sheetLeads,reefBand:upper?[.72,1]:[0,.72],color:upper?[.094,.071,.050]:index===0?[.078,.057,.039]:[.086,.063,.043]};
}

/** Two masts, their yards and rigging, the bowsprit and its salt-white jib. */
export function rigNightCrow(mesh,hull,{beam,top,aft}) {
  const masts=[{z:-2.51,h:9.34,lowerY:7.22,w:2.67},{z:1.57,h:11.70,lowerY:6.61,w:3.32}], [mizzen,main]=masts;
  for(const m of masts)mast(mesh,m,hull.deck(m.z),hull);
  const sails=[squareSail(mizzen,0,false,hull),squareSail(main,1,false,hull),squareSail(main,1,true,hull)];
  const tip=[0,2.85,7.95], heel=[0,hull.deck(4.3),4.3], sprit=t=>mix3(heel,tip,t), along=tip.map((v,i)=>v-heel[i]);
  const aftHead=[0,mizzen.h-.12,mizzen.z], mainHead=[0,main.h-.35,main.z], jibHead=[0,main.lowerY+.20,main.z+.05];
  addSpar(mesh,{from:heel,to:tip,radius:t=>lerp(.16,.052,t),seed:26500,sides:13,steps:14,crook:.012,finish:worked(26500,.55)});
  for(const [t,turns,tint] of [[.19,5,manila],[.27,4,tarred],[.415,7,manila],[.72,4,tarred],[.90,4,manila]])lashing(mesh,{at:sprit(t),along,radius:lerp(.16,.052,t),turns,rope:.014,tint,round:11});
  for(const e of [-1,1]){
    addBoard(mesh,[e*.20-.05,hull.deck(4.35)-.02,4.28],[e*.20+.05,hull.deck(4.35)+.42,4.42],{seed:26540+e,grain:'y',coat:.4,rub:.35,stock:oak(.2),bevel:.012});
    line(mesh,[e*hull.halfBeam(4.18),hull.deck(4.18)+.20,4.18],sprit(.88),.020);
    line(mesh,aftHead,[e*beam,top,aft+.17],.021);
  }
  line(mesh,[0,.44,5.93],tip,.024);
  line(mesh,aftHead,mainHead,.017); line(mesh,mainHead,sprit(.72),.020); line(mesh,jibHead,tip,.023);
  block(mesh,[0,main.lowerY+.02,main.z+.23],.052,oak); block(mesh,[0,mizzen.lowerY+.02,mizzen.z+.21],.048,oak);
  // Salt has bleached the staysail nearly white. It is the one sail she did not steal.
  const jib=new MeshBuilder(), P=[],UV=[];
  for(let i=0;i<=10;i++){
    P[i]=[];UV[i]=[];
    for(let j=0;j<=10;j++){
      const u=i/10, v=j/10;
      P[i][j]=[.16*Math.sin(Math.PI*u)*(1-v),lerp(tip[1]+u*.32,jibHead[1],v),lerp(-u*4.16,jibHead[2]-tip[2],v)];
      UV[i][j]=[u,v,0];
    }
  }
  jib.grid(P,UV,1,false);
  sails.push({mesh:jib,plan:measureCanvas(false,jib),z:tip[2],footY:tip[1],rig:'jib',headZ:jibHead[2]-tip[2],headY:jibHead[1],color:[.56,.52,.44]});
  addPennant(mesh,main.z,main.h,.98,.17,[.120,.040,.028],.36);
  return sails;
}

/** What stands on her deck: capstan, pin rails, and stores wedged where there was room. */
export function stowNightCrow(mesh,hull) {
  const deck=hull.deckSurface;
  scaled(mesh,[0,deck(-.05),-.05],.66,part=>capstan(part,0,0,oak));
  scaled(mesh,[0,deck(2.02),2.02],.60,part=>fifeRail(part,0,0,.62,26700,oak));
  scaled(mesh,[0,deck(-2.14),-2.14],.60,part=>fifeRail(part,0,0,.58,26750,oak));
  coil(mesh,[.62,deck(2.55),2.55],.17,8,.016); coil(mesh,[-.70,deck(-2.75),-2.75],.15,7,.014);
  // Shot garland, short of most of its shot.
  const z=.98, x=hull.halfBeam(z)-.30, y=deck(z);
  addBoard(mesh,[-x-.075,y,z-.34],[-x+.075,y+.05,z+.34],{seed:26800,grain:'z',coat:.3,rub:.3,stock:oak(.3),bevel:.01});
  for(const [k,dz] of [-.25,-.14,.09].entries())turned(mesh,[[.001,-.055],[.032,-.045],[.052,-.018],[.055,0],[.052,.018],[.032,.045],[.001,.055]],[-x+.004*k,y+.085,z+dz],iron,rustedIron,11);
  // A cask on its bilge, and two spare planks of fir lashed along the bulwark for the next hole.
  const cask=sawn(new CylinderGeometry(.17,.17,.50,14,4),{seed:26850,grain:'y',coat:.25,rub:.25,stock:oak(.3)}), p=cask.attributes.position;
  for(let i=0;i<p.count;i++){ const k=1+.17*(1-(p.getY(i)/.25)**2); p.setX(i,p.getX(i)*k); p.setZ(i,p.getZ(i)*k); }
  cask.computeVertexNormals();
  const cz=3.72, cx=.56;
  addGeometry(mesh,cask.rotateX(Math.PI/2).translate(cx,deck(cz)+.205,cz),white,agedTimber);
  for(const dz of [-.21,-.10,.10,.21])mesh.cyl([cx,deck(cz)+.205,cz+dz-.014],[cx,deck(cz)+.205,cz+dz+.014],.176+.022*(1-(dz/.25)**2),.176+.022*(1-(dz/.25)**2),14,iron,rustedIron);
  for(const e of [-1,1])addBoard(mesh,[cx+e*.16-.045,deck(cz),cz-.20],[cx+e*.16+.045,deck(cz)+.09,cz+.20],{seed:26870+e,grain:'z',coat:.1,rub:.2,stock:fir});
  const sx=hull.halfBeam(-1.1)-.32;
  for(let k=0;k<2;k++)addBoard(mesh,[-sx-.10+.03*k,deck(-1.1)+.005+.045*k,-2.35+.12*k],[-sx+.10+.02*k,deck(-1.1)+.045+.045*k,-.15-.1*k],{seed:26900+k*5,grain:'z',coat:0,rub:.1,stock:fir});
}
