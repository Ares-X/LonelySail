import { BoxGeometry, CylinderGeometry, LatheGeometry, Vector2 } from 'three';
import { clamp, lerp, smooth } from '../../core/math.js';
import { vesselMaterial } from '../materials.js';
import { bothSides } from './carving.js';
import { addBoard, bentPole, chance, grown, ochre, sawn, smoked, wander } from './aged-timber.js';
import { layDeck, runPlank } from './planking.js';
import { bronze, iron } from './ship-gear.js';
import { bevelledBeam } from './timber.js';
import { addGeometry } from './to-mesh.js';

const white=[1,1,1];
const {agedPlanking,agedPaint,agedTimber,agedBronze,rustedIron}=vesselMaterial;
/** Tarred oak. At newness 1 it is fir, bought in a hurry and never given its tar. */
export const oak=newness=>grown(smoked,newness);
export const fir=oak(.97);

const levels=[0,.14,.27,.38,.48,.57,.65,.72,.785,.845,.90,.95,1];
const plank=[[-.022,0],[.002,0],[.011,.07],[.014,.5],[.011,.93],[.002,1],[-.022,1]];
const sunken=[[-.022,0],[.001,0],[.006,.08],[.006,.92],[.001,1],[-.022,1]];
const wale=[[-.004,0],[.034,.08],[.048,.32],[.048,.68],[.034,.92],[-.004,1]];
const wall=[[-.100,0],[-.022,0],[-.002,0],[.010,.08],[.010,.92],[-.002,1],[-.022,1],[-.100,1]];
const cap=[[-.148,0],[.030,0],[.040,.35],[.028,.92],[.010,1],[-.126,1],[-.148,.7]];

/** Height of the bulwark's cap above the sheer. */
export const railHeight=z=>.51+.69*smooth(2.9,4.2,-z)+.24*smooth(3.1,5,z);
// The painted streak keeps its width along the ports; whatever the rail rises above that is tarred.
const seam=(z,k)=>{ const h=railHeight(z), streak=.17+.05*(h-.51); return k<3?streak*k:lerp(2*streak,h,(k-2)/2); };
/** A point on the bulwark h metres above the sheer. */
export const board=(hull,z,h,out=0)=>[Math.max(0,hull.halfBeam(z)*.994+out),hull.deck(z)+h,z];
const lie=(hull,z)=>Math.atan((hull.halfBeam(z+.1)-hull.halfBeam(z-.1))/.2);
/** Set a piece against the starboard side: its x points outboard, its z lies along the planks. */
const against=(mesh,geometry,hull,z,h,out,material)=>addGeometry(mesh,geometry.rotateY(lie(hull,z)).translate(...board(hull,z,h,out)),white,material);

function strakes(mesh,hull,half,side) {
  const fine=z=>smooth(0,.5,hull.halfBeam(z));
  for(let band=0;band<levels.length-1;band++){
    const deep=band<4, jog=.45*wander(band*2.7,side+3);
    const cuts=[-half,...(band%2?[-3.4+jog,.2-jog,3.3+jog]:[-1.9+jog,1.7-jog]),half-.01];
    for(let k=0;k<cuts.length-1;k++){
      const seed=16000+13*(band*5+k)+(band*5+k*4+(side>0?7:0))%13+(side>0?1300:0), replaced=band>4 && chance(seed*.83+2)>.86;
      const tar=clamp((deep?1:.80-.045*(band-4))+.18*wander(seed*.71,2),0,1), sprung=.003*wander(seed*.37,5);
      runPlank(mesh,deep?sunken:plank,{from:cuts[k],to:cuts[k+1],side:1,seed,spacing:deep?.8:.42,butts:[k>0,k<cuts.length-2]},(offset,f,z)=>{
        const s=lerp(levels[band],levels[band+1],f), corner=f===0||f===1?.75:0;
        const knocked=.40*smooth(.05,.7,wander(z*.8,seed+4))+.25*smooth(3,5.5,z)*smooth(7,11,band);
        return {point:hull.section(0,z,s,1,(offset+(offset>0?sprung+.004*wander(z*1.4,seed+2):0))*fine(z)),
          history:[replaced?.12:tar,knocked*(1-corner)-corner,replaced?fir:oak(.04+.30*chance(seed))]};
      });
    }
  }
  for(const [level,girth] of [[.755,.048],[.93,.042]])for(const [k,[from,to]] of [[-half,-1.2+side],[-1.2+side,half-.05]].entries()){
    const seed=17600+k*17+Math.round(level*400)+(side>0?52:0);
    runPlank(mesh,wale,{from,to,side:1,seed,spacing:.30,butts:[k>0,k<1]},(proud,f,z)=>{
      const nose=smooth(.026,.046,proud), bite=nose*(.016*smooth(.2,.9,wander(z*1.7,seed))+.004*wander(z*6.1,seed+1));
      return {point:hull.section(0,z,level+(f-.5)*girth,1,(proud-bite)*fine(z)),history:[.96-.45*nose,nose*(.36+.4*wander(z*1.3,seed+3))-(f<.05||f>.95?.7:0),oak(.1)]};
    });
  }
}

/** A sheet of metal hammered over a sprung seam, tacked all round. */
function tingle(mesh,hull,[z0,z1],[s0,s1],material,history,seed) {
  const n=6, points=[],colors=[];
  for(let i=0;i<=n;i++){
    points.push([]);colors.push([]);
    for(let j=0;j<=n;j++){
      const rim=i===0||j===0||i===n||j===n, u=clamp((i-1)/(n-2),0,1), v=clamp((j-1)/(n-2),0,1);
      const z=lerp(z0,z1,u)+.012*wander(v*3,seed), s=lerp(s0,s1,v)+.004*wander(u*4,seed+1);
      points[i].push(hull.section(0,z,s,1,rim?.004:.021+.004*wander(3*u+5*v,seed+2)));
      colors[i].push(history(u,v));
    }
  }
  mesh.grid(points,colors,material,false);
  for(let k=0;k<12;k++){
    const t=(k%3+.5)/3, [u,v]=k<3?[t,.04]:k<6?[t,.96]:k<9?[.04,t]:[.96,t], [x,y,z]=hull.section(0,lerp(z0,z1,u),lerp(s0,s1,v),1,.026);
    addGeometry(mesh,new BoxGeometry(.012,.018,.018).translate(x,y,z),iron,rustedIron);
  }
}

function repairs(mesh,hull,side) {
  const copper=seed=>(u,v)=>bronze(clamp(.35+.5*wander(3*u+2*v,seed),0,1),clamp(.60+.5*wander(2*u+4*v,seed+4),0,1)), rust=()=>iron;
  if(side>0){
    tingle(mesh,hull,[2.55,3.10],[.80,.89],rustedIron,rust,21); tingle(mesh,hull,[-1.45,-1.12],[.955,.995],agedBronze,copper(25),25);
  }else{
    tingle(mesh,hull,[-3.55,-3.05],[.79,.90],agedBronze,copper(31),31); tingle(mesh,hull,[3.55,3.90],[.86,.92],rustedIron,rust,35);
  }
  // Round shot went through her here. Each hole was driven full with a plug of fir and sawn off.
  for(const [z,s] of side>0?[[-.35,.875],[.72,.815],[-3.9,.89]]:[[1.15,.88],[-1.0,.82],[4.4,.90]]){
    const [x,y]=hull.section(0,z,s,1,.012);
    addGeometry(mesh,sawn(new CylinderGeometry(.050,.053,.05,11).rotateZ(Math.PI/2),{seed:17900+Math.round(z*9),grain:'x',coat:.45,rub:-.1,stock:fir}).rotateY(lie(hull,z)).translate(x,y,z),white,agedTimber);
  }
}

const ports=[-2.6,-1.1,.4,1.9];
function bulwarks(mesh,hull,half,side) {
  const fine=z=>smooth(0,.35,hull.halfBeam(z));
  const row=(band,from,to,joints)=>{
    const cuts=[from,...joints,to], buff=band<2;
    for(let k=0;k<cuts.length-1;k++){
      const seed=18200+13*(band*6+k)+(from>0?300:0)+(side>0?600:0), replaced=chance(seed*.47)>.84;
      runPlank(mesh,wall,{from:cuts[k],to:cuts[k+1],side:1,seed,spacing:.36,butts:[k>0,k<cuts.length-2]},(offset,f,z)=>{
        const inboard=offset<-.05, edge=f===0||f===1?.6:0;
        // The buff streak along her guns has gone in flakes. Tar shows under it, and bare wood under that.
        const left=replaced?0:buff?(inboard?0:clamp(.62+.42*wander(z*.9,seed+1)+.18*wander(z*4.7,seed)-.30*smooth(3.2,5.2,Math.abs(z)),0,1)):inboard?.35:.86;
        return {point:board(hull,z,lerp(seam(z,band),seam(z,band+1),f)-.015*(1-f)*(band===0),offset*(offset<0?fine(z):1)),
          history:[left,(.30*smooth(.1,.8,wander(z*.8,seed+5))-(inboard?.25*(1-f):0))*(1-edge)-edge,replaced?fir:buff?grown(ochre,.06+.3*chance(seed)):oak(.06+.3*chance(seed))]};
      },buff&&!replaced?agedPaint:agedPlanking);
    }
  };
  const jog=.4*side;
  row(0,-half,half-.02,[-3.2+jog,-.1-jog,3.0+jog]); row(1,-half,half-.02,[-1.8-jog,1.2+jog,4.0]);
  for(const band of [2,3]){ row(band,-half,-3.42-.35*(band-2),[]); row(band,3.50+.25*(band-2),half-.02,[]); }
  for(const [k,[a,b]] of [[-half,-.6+side],[-.6+side,half+.01]].entries())runPlank(mesh,cap,{from:a,to:b,side:1,seed:19400+13*k+(side>0?39:0),spacing:.26,butts:[k>0,k<1]},(offset,rise,at)=>{
    const z=Math.min(at,half-.004), [x,y]=board(hull,z,railHeight(z)), bite=offset>.02?.014*Math.max(0,wander(z*2.9,3+side)):0;
    return {point:[Math.max(0,x+(offset<0?offset*Math.min(1,x/.2):offset)-bite),y-.052+.056*rise,at],history:[.40,rise<.1?-.6:.35+.4*smooth(.1,.8,wander(z*1.2,40+k)),oak(.2)],across:clamp((offset+.148)/.19,0,1)};
  });
  // Frame heads stand bare inside; in the waist they alone carry the rail.
  for(let i=0;i<19;i++){
    const z=-5.05+i*.545, h=railHeight(z), low=board(hull,z,-.01,-.15), high=board(hull,z,h-.05,-.075);
    if(low[0]<.35)continue;
    const back=chance(i*2.3+side)>.88?fir:oak(.2);
    addBoard(mesh,[low[0]-.052,low[1],z-.052],[low[0]+.052,high[1],z+.052],{seed:19600+i*7+(side>0?3:0),grain:'y',coat:.45,rub:.18,stock:back,bevel:.014,skew:-(high[0]-low[0])/h});
    bentPole(mesh,{points:[[low[0]-.30,low[1]+.035,z],[low[0]-.13,low[1]+.07,z],[low[0]-.045,low[1]+.24,z]],radius:t=>.040-.008*t,seed:19750+i,history:[.4,.25,oak(.2)],sides:7,spacing:.12,bend:[0,0,1]});
  }
}

function gunports(mesh,hull,side) {
  for(const [i,z] of ports.entries()){
    const seed=20000+i*31+(side>0?200:0), reach=.24, lo=-.045, hi=.265, piece=(w,h,l,at,finish)=>against(mesh,sawn(bevelledBeam({width:w,height:h,length:l,bevel:.007}),finish).translate(at[0],at[1],at[2]),hull,z,(lo+hi)/2,.014,agedTimber);
    for(const e of [-1,1]){
      piece(.040,hi-lo+.10,.052,[.014,0,e*(reach+.022)],{seed:seed+e,grain:'y',coat:.75,rub:.2,stock:oak(.2)});
      piece(.044,.050,2*reach+.02,[.014,e*((hi-lo)/2+.024),0],{seed:seed+4+e,coat:.75,rub:.25,stock:oak(.2)});
    }
    // One was planked over for good after its gun was sold.
    if(i===(side>0?2:0)){
      for(let k=0;k<3;k++)piece(.030,.098,2*reach+[.10,-.02,.14][k],[.034+.004*k,-.105+k*.104,[.02,-.03,.01][k]],{seed:seed+20+k*5,coat:.05,rub:.15,stock:oak(.97-.1*k)});
      continue;
    }
    const open=i===(side>0?1:2);
    if(open){
      const at=(y,d,out)=>board(hull,z+d,y,out);
      mesh.quad(at(lo,-reach,.016),at(hi,-reach,.016),at(hi,reach,.016),at(lo,reach,.016),[.007,.006,.005],0);
      const gun=new LatheGeometry([[.001,-.10],[.066,-.10],[.064,.10],[.075,.13],[.072,.155],[.044,.158],[.040,.06],[.001,.06]].map(([r,y])=>new Vector2(r,y)),12);
      against(mesh,gun.rotateZ(-Math.PI/2-.05),hull,z,.10,.03,rustedIron);
    }
    const lid=sawn(bevelledBeam({width:.042,height:hi-lo-.01,length:2*reach-.012,bevel:.007}),{seed:seed+9,coat:.72,rub:.18,stock:oak(.15)}).translate(.012,-(hi-lo)/2,0), swing=open?1.18:0;
    against(mesh,lid.rotateZ(swing),hull,z,hi,.022,agedTimber);
    for(const e of [-.13,.13])against(mesh,new BoxGeometry(.014,.25,.034).translate(.038,-.13,e).rotateZ(swing),hull,z,hi,.022,rustedIron);
  }
}

function decks(mesh,hull) {
  const {halfBeam,deckSurface}=hull;
  layDeck(mesh,{from:-3.70,to:5.28,beam:z=>halfBeam(z)*.985,level:deckSurface,lanes:17,seed:20500,spacing:.6,wood:oak,newer:fir,walked:(x,z)=>.95-.55*smooth(3.4,4.8,z)-.35*smooth(.7,1.3,Math.abs(x))});
  // The hold is shut with boards that were cut for some other hatch.
  const y=deckSurface(-1.35), x=.46, a=-1.86, b=-.90;
  for(const side of [-1,1]){
    addBoard(mesh,[side*x-.045,y-.01,a-.06],[side*x+.045,y+.135,b+.06],{seed:21000+side,grain:'z',coat:.5,rub:.35,stock:oak(.2),bevel:.014});
    addBoard(mesh,[-x+.04,y-.01,(side<0?a:b)-.045],[x-.04,y+.13,(side<0?a:b)+.045],{seed:21010+side,grain:'x',coat:.5,rub:.35,stock:oak(.2),bevel:.014});
  }
  for(let k=0;k<5;k++)addBoard(mesh,[-x-.03+.02*wander(k,3),y+.125,lerp(a,b,k/5)-.015],[x+.03+.02*wander(k,7),y+.163,lerp(a,b,(k+1)/5)-.025],{seed:21020+k*5,grain:'x',coat:.15,rub:.4,stock:k===1||k===4?fir:oak(.3),bevel:.008,skew:.012*wander(k,1)});
  for(const z of [a+.26,b-.26])mesh.box(-x-.05,y+.160,z-.025,x+.05,y+.172,z+.025,iron,rustedIron);
}

/** The Night Crow's shell, bulwarks, ports and main deck. */
export function buildNightCrowHull(mesh,hull,{length}) {
  const half=length/2;
  bothSides(mesh,(part,side)=>{ strakes(part,hull,half,side); repairs(part,hull,side); bulwarks(part,hull,half,side); gunports(part,hull,side); });
  decks(mesh,hull);
}
