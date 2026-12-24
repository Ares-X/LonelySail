// The Sanchuan, abandoned at sea: her mast snapped over the side, the port planking gone from her frames, two gulls in possession.
import { add3, clamp, lerp, mix3, scale3 } from '../core/math.js';
import { MeshBuilder } from './geometry.js';
import { hullData } from './hull-data.js';
import { vesselMaterial } from './materials.js';
import { addBoard, addSpar, chalk, chance, grown, pine, wander } from './parts/aged-timber.js';
import { bareRibs } from './parts/bare-ribs.js';
import { loft } from './parts/carving.js';
import { looseEnd, rag, rope, spar } from './parts/old-rigging.js';
import { buildWorkboat } from './parts/workboat.js';

const wood=newness=>grown(pine,newness), {agedPlanking,agedTimber,rustedIron}=vesselMaterial;
const ship={length:9,beam:3,depth:1.24,sternTaper:.42};

function nameBoard(mesh) {
  const z=-4.60;
  addBoard(mesh,[-.84,.56,z],[.84,1.22,z+.10],{seed:42600,grain:'x',coat:.55,rub:.2,stock:wood(.1),bevel:.012,skew:.035},agedTimber);
  for(const [k,y] of [.55,1.19].entries())addBoard(mesh,[-.88,y-.03,z-.02],[.88,y+.03,z+.12],{seed:42610+k,grain:'x',coat:.3,rub:.35,stock:wood(.2),bevel:.010,skew:.035},agedTimber);
  // White paint, thin where the brush ran dry, spells her original name.
  const face=z-.004, tilt=(x,y)=>[x-.035*(y-.89),y+.035*x,face];
  const stroke=(k,x,y,u,v)=>{
    const long=Math.hypot(u-x,v-y), side=[-(v-y)/long,(u-x)/long], n=9;
    for(let i=0;i<n;i++){
      if(chance(k*31+i)<.10)continue;
      const at=(t,s)=>{ const w=s*(.030-.010*Math.abs(2*t-1)+.004*wander(t*9,k)); return tilt(lerp(x,u,t)+w*side[0],lerp(y,v,t)+w*side[1]); };
      const a=i/n,b=(i+1)/n, tone=scale3([.56,.53,.44],.6+.4*chance(k*17+i));
      mesh.quad(at(a,-1),at(b,-1),at(b,1),at(a,1),tone,0); mesh.quad(at(a,1),at(b,1),at(b,-1),at(a,-1),tone,0);
    }
  };
  [[.55,1.06,.17,1.08],[.51,.90,.22,.92],[.62,.71,.11,.72],[-.18,1.09,-.19,.69],[-.36,1.04,-.36,.75],[-.56,1.10,-.57,.68]].forEach((s,k)=>stroke(k,...s));
  for(const x of [-.75,.75])mesh.cyl([x,.9,z+.01],[x,.9,z-.012],.024,.020,7,[.050,.036,.027],rustedIron,true);
}

/** A gull settled on the yard, facing the way of `turn`. */
function gull(mesh,[x,y,z],turn) {
  const white=[.70,.69,.65], grey=[.225,.240,.255], black=[.030,.030,.032], bill=[.62,.36,.055];
  const c=Math.cos(turn),s=Math.sin(turn), place=([a,b,d])=>[x+a*c+d*s,y+b,z-a*s+d*c];
  loft(mesh,[[0,.150,-.235,.008,.006],[0,.158,-.15,.036,.026],[0,.160,-.03,.066,.066],[0,.180,.075,.062,.070],[0,.235,.135,.040,.044],[0,.283,.158,.041,.040],[0,.292,.196,.030,.028],[0,.286,.222,.010,.010]],
    {sides:10,steps:3,material:0,place,tint:(t,a)=>scale3(white,.80+.20*clamp(Math.sin(a)+.4,0,1))});
  for(const e of [-1,1]){
    loft(mesh,[[e*.030,.165,-.330,.004,.004],[e*.044,.178,-.20,.012,.026],[e*.058,.190,-.05,.014,.050],[e*.052,.200,.060,.012,.042],[e*.036,.200,.110,.004,.012]],
      {sides:8,steps:3,material:0,place,tint:t=>t<.32?black:scale3(grey,.85+.3*t)});
    mesh.cyl(place([e*.022,-.005,.01]),place([e*.024,.115,.0]),.006,.007,5,bill,0);
    mesh.cyl(place([e*.0385,.294,.176]),place([e*.0415,.294,.177]),.0065,.0065,6,black,0,true);
  }
  mesh.cyl(place([0,.284,.215]),place([0,.272,.280]),.012,.003,6,bill,0,true);
}

export function buildDriftingHulk() {
  const mesh=new MeshBuilder(), hull=hullData(ship), deck=hull.deck(.7);
  const hole=[[-1,4,-1.9,-.55],[-1,5,-2.7,-.2],[-1,6,-3.1,.35],[-1,7,-3.35,.1],[-1,8,-3.7,-.75],[-1,7,2.0,2.75],[-1,8,1.7,2.45],[1,7,-.6,.5]];
  buildWorkboat(mesh,hull,{length:ship.length,wood,newer:wood(.9),seed:42000,tar:.30,paint:[.28,grown(chalk,.2)],gaps:hole,railGaps:[[-1,-3.7,.5],[-1,1.6,2.6],[1,-.8,.7]]});
  bareRibs(mesh,ship,0,[-1.6,0,1.9],42700); bareRibs(mesh,ship,0,[2.25,0,.45],42760);
  // Frame heads stand up out of the port side where the rail went.
  for(let i=0;i<6;i++){
    const z=-3.55+.78*i, x=-hull.halfBeam(z)+.10, tall=.28+.34*chance(i*3.1);
    addSpar(mesh,{from:[x+.02,hull.deck(z)-.35,z],to:[x-.06,hull.deck(z)+tall,z+.05*wander(i,4)],radius:t=>lerp(.060,.034,t*t),seed:42800+i*5,sides:8,steps:6,crook:.012,finish:t=>[.25,.25+.35*t,wood(.15)]});
  }
  addBoard(mesh,[-1.42,1.02,-3.62],[-1.29,1.09,-2.05],{seed:42840,grain:'z',coat:.15,rub:.4,stock:wood(.2),bevel:.010,skew:.05,about:'x'},agedTimber);
  // A sprung plank hangs by its last fastening.
  addBoard(mesh,[-1.50,.10,-1.0],[-1.46,.27,.55],{seed:42850,grain:'z',coat:.3,rub:.3,stock:wood(.15),bevel:.006,skew:.30,about:'x'},agedPlanking);
  const step=[0,deck-.04,.7], break_=[1.9,5.05,2], fall=t=>mix3(step,break_,t);
  spar(mesh,step,break_,.155,.076,42900,.35);
  for(let i=0;i<8;i++){
    const a=i*2.4, r=.045*(.3+chance(i*7)), from=add3(break_,[r*Math.cos(a),-.05,r*Math.sin(a)]);
    spar(mesh,from,add3(from,[.05+.05*Math.cos(a),.12+.30*chance(i*5+1),.05+.05*Math.sin(a)]),.024,.005,42910+i,.7);
  }
  addBoard(mesh,[-.30,deck-.03,.42],[.30,deck+.06,.98],{seed:42930,grain:'x',coat:.3,rub:.3,stock:wood(.2),bevel:.016},agedTimber);
  const a=[.37,4.43,1.84], b=[3.24,3.35,1.86], along=u=>mix3(a,b,u);
  spar(mesh,a,b,.080,.042,42940,.35);
  const cloth=[[.300,.265,.195],[.120,.098,.066]], point=(u,v)=>add3(along(u),[.42*v,-1.75*v,.05*v]);
  for(const [k,[from,to,end]] of [[.03,.17,.40],[.60,.74,.95],[.79,.95,.62]].entries())rag(mesh,point,from,to,end,42950+k*7,.25,cloth);
  rope(mesh,fall(.93),[.45,2.1,-1.7],.016,.03); rope(mesh,[.45,2.1,-1.7],[-1,.92,-3.5],.016,.02);
  rope(mesh,b,[3.10,.40,1.70],.014,.02); rope(mesh,fall(.88),[1.25,.80,3.1],.015,.05);
  looseEnd(mesh,fall(.80),2.3,42980); looseEnd(mesh,along(.55),1.4,42987);
  nameBoard(mesh);
  gull(mesh,[1.0,4.27,1.84],2.6); gull(mesh,[1.42,4.11,1.85],.5);
  return mesh.build();
}
