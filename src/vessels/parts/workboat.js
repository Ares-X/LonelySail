// A plain decked working boat, the kind every small yard turns out. Whoever runs her decides on her timber, her paint and the state she is in.
import { ExtrudeGeometry, Shape, Vector2 } from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, lerp, smooth } from '../../core/math.js';
import { vesselMaterial } from '../materials.js';
import { addBoard, boardCut, chance, sawn, sweptTimber, wander } from './aged-timber.js';
import { bothSides } from './carving.js';
import { layDeck, runPlank } from './planking.js';
import { shapedTimber } from './timber.js';
import { addGeometry } from './to-mesh.js';

const white=[1,1,1];
const {agedPlanking,agedPaint,agedTimber,agedSpar}=vesselMaterial;
const levels=[0,.17,.32,.45,.56,.655,.74,.82,.90,1], sheerStrake=levels.length-2;
const plank=[[-.024,0],[.002,0],[.010,.07],[.013,.5],[.010,.93],[.002,1],[-.024,1]];
const rub=[[.004,0],[.026,.10],[.036,.50],[.026,.90],[.004,1]];
const wash=[[-.050,-.02],[-.002,-.02],[.004,.09],[-.002,.115],[-.050,.115]];
const cap=[[-.070,.108],[.014,.108],[.021,.120],[.014,.140],[-.066,.142]];
const keelson=[[-.030,-.05],[.030,-.05],[.034,-.03],[.034,.04],[-.034,.04],[-.034,-.03]];

/** What is left of a strake once the gaps are taken out: [from, to, sound at the after end, sound at the forward end]. */
function remains(from,to,gaps) {
  let runs=[[from,to,true,true]];
  for(const [a,b] of gaps)runs=runs.flatMap(([p,q,m,n])=>b<=p||a>=q?[[p,q,m,n]]:[[p,a,m,false],[b,q,false,n]].filter(([u,v])=>v-u>.12));
  return runs;
}

/**
 * wood(newness) is her timber and newer the odd replaced board; tar 0–1 is what is left of the pitch on her topsides.
 * paint is the history of her painted sheer strake, or nothing. gaps are [side, strake, from, to] where planking is gone.
 */
export function buildWorkboat(mesh,hull,{length,wood,newer,seed:first,tar,paint,gaps=[],railGaps=[]}) {
  const half=length/2, size=Math.sqrt(length/7);
  bothSides(mesh,(part,side)=>{
    for(let band=0;band<levels.length-1;band++){
      const jog=.06*wander(band*2.7,side+first), painted=paint!==undefined && band===sheerStrake;
      const joints=[-half,...(band%2?[half*(-.10+jog)]:[half*(-.48+jog),half*(.36-jog)]),half-.006];
      const open=gaps.filter(([s,b])=>s===side && b===band).map(([,,a,b])=>[a,b]);
      for(let k=0;k<joints.length-1;k++)for(const [from,to,aft,fore] of remains(joints[k],joints[k+1],open)){
        const seed=first+13*(band*4+k)+(band*5+k*4)%13+(side>0?600:0)+(from>joints[k]?7:0), fresh=chance(seed*.83)>.90;
        const proud=.003*wander(seed*.37,5), left=clamp((band<4?1:tar)+.18*wander(seed*.7,2),0,1);
        runPlank(part,plank,{from,to,side:1,seed,spacing:.24*size,butts:[k>0||!aft,k<joints.length-2||!fore]},(offset,f,z)=>{
          const corner=f===0||f===1?.7:0, fair=smooth(0,.4,hull.halfBeam(z)), bow=smooth(.72,.97,z/half)*smooth(4,7,band);
          const knocked=.34*smooth(.1,.8,wander(z*1.1,seed+4))+.35*bow;
          const flaked=painted?clamp(paint[0]+.45*wander(z*1.6,seed+1)+.2*wander(z*6.1,seed)-.4*bow,0,1):fresh?.15:left;
          return {point:hull.section(0,z,lerp(levels[band],levels[band+1],f),1,size*(offset+(offset>0?proud+.003*wander(z*1.9,seed+2):0))*(.25+.75*fair)),
            history:[flaked,knocked*(1-corner)-corner,painted?paint[1]:fresh?newer:wood(.05+.3*chance(seed))]};
        },painted?agedPaint:agedPlanking);
      }
    }
    const rail=(section,from,to,seed,at)=>{
      for(const [k,[a,b,m,n]] of remains(from,to,railGaps.filter(([s])=>s===side).map(([,u,v])=>[u,v])).entries())
        runPlank(part,section,{from:a,to:b,side:1,seed:seed+k*13,spacing:.2*size,butts:[!m,!n]},at);
    };
    rail(rub,-half,half-.02,first+700,(proud,f,z)=>{
      const nose=smooth(.012,.034,proud), bite=nose*.012*smooth(.1,.9,wander(z*2.3,side+first));
      return {point:hull.section(0,z,.885+.05*f,1,size*(proud-bite)*smooth(0,.5,hull.halfBeam(z))),history:[.8-.6*nose,nose*(.45+.4*wander(z*1.5,side+4))-(f===0||f===1?.6:0),wood(.2)]};
    });
    for(const section of [wash,cap])rail(section,-half,half-.03,first+(section===cap?760:730),(offset,rise,z)=>{
      const beam=hull.halfBeam(z), top=section===cap;
      return {point:[Math.max(0,beam+size*offset*(offset<0?smooth(0,.2,beam):1)),hull.deck(z)+rise,z],
        history:[top?.35:tar,top?(rise<.11?-.5:.35+.4*wander(z*1.3,side+first+9)):-.1+.2*wander(z*2,3),wood(top?.3:.15)],across:top?clamp((offset+.07)/.09,0,1):clamp((rise+.02)/.135,0,1)};
    });
  });
  addGeometry(mesh,shapedTimber({section:keelson,steps:24,frame:(x,rise,t)=>{
    const z=length*(t-.5)*.995;
    return {point:[x*size,hull.keel(z)+rise*size,z],tint:[1,-.2,wood(.1)],cut:boardCut(first+800,z,.5+4*x)};
  }}),white,agedPlanking);
  const foot=hull.keel(half), head=hull.deck(half);
  addGeometry(mesh,sweptTimber({rows:[[foot-.10,half-.20,.045*size],[foot+.06,half-.02,.055*size],[lerp(foot,head,.55),half+.012,.050*size],[head+.12,half+.02,.056*size],[head+.27,half,.047*size]],seed:first+810,history:[.6,.2,wood(.15)]}),white,agedSpar);
  // Broad boards across the stern, each landing on the ends of the side planks.
  for(const [i,[a,b]] of [[0,3],[3,5],[5,7],[7,9]].entries()){
    const edge=levels.slice(a,b+1).map(s=>{ const [x,y]=hull.section(0,-half,s,1,.006); return new Vector2(x,y); });
    const outline=new Shape([...edge,...edge.map(v=>new Vector2(-v.x,v.y)).reverse()]);
    const board=new ExtrudeGeometry(outline,{depth:.036,bevelSize:.005,bevelOffset:-.005,bevelThickness:.006,bevelSegments:1}).translate(0,0,-half-.030);
    addGeometry(mesh,sawn(toCreasedNormals(board),{seed:first+820+i*9,grain:'x',coat:[1,.9,tar,tar*.7][i],rub:.08,stock:i===2?newer:wood(.15)}),white,agedPlanking);
  }
  addBoard(mesh,[-hull.halfBeam(-half),hull.deck(-half)-.03,-half-.05],[hull.halfBeam(-half),hull.deck(-half)+.14,-half+.02],{seed:first+870,grain:'x',coat:.3,rub:.4,stock:wood(.25),bevel:.012});
  layDeck(mesh,{from:-half+.02,to:half-.16*size,beam:z=>Math.max(.02,hull.halfBeam(z)-.040*size),level:hull.deckSurface,lanes:13,seed:first+900,spacing:.55,wood,newer,walked:(x,z)=>.75-.4*smooth(.55,.9,Math.abs(z)/half)});
}

/** A rudder hung on the transom, with its tiller lashed amidships. */
export function hangRudder(mesh,hull,{length,wood,seed}) {
  const stern=-length/2-.045, top=hull.deck(-length/2)+.30, foot=hull.keel(-length/2+.5)-.02;
  addBoard(mesh,[-.030,foot,stern-.17],[.030,top,stern-.015],{seed,grain:'y',coat:.85,rub:.15,stock:wood(.2),bevel:.010},agedTimber);
  addBoard(mesh,[-.024,foot+.03,stern-.36],[.024,lerp(foot,top,.52),stern-.172],{seed:seed+3,grain:'y',coat:.95,rub:.05,stock:wood(.15),bevel:.010},agedTimber);
  for(const y of [lerp(foot,top,.24),lerp(foot,top,.62)])mesh.box(-.036,y,stern-.19,.036,y+.034,stern+.03,[.050,.036,.027],vesselMaterial.rustedIron);
  addBoard(mesh,[-.020,top-.06,stern-.12],[.020,top-.015,stern+.92],{seed:seed+6,grain:'z',coat:.1,rub:.75,stock:wood(.4),bevel:.010,skew:-.05,about:'x'},agedTimber);
}
