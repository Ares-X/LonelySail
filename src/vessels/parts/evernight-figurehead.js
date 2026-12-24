import { SphereGeometry, TorusGeometry } from 'three';
import { TAU, add3, clamp, cross3, lerp, mix3, norm3, scale3, smooth } from '../../core/math.js';
import { vesselMaterial } from '../materials.js';
import { bothSides, finished, loft, swept } from './carving.js';
import { boardCut, chance, wander } from './aged-timber.js';
import { oak, topside } from './evernight-hull.js';
import { bronze } from './ship-gear.js';
import { shapedTimber } from './timber.js';
import { addGeometry } from './to-mesh.js';

const white=[1,1,1];
const {agedTimber,agedBronze,agedCarving}=vesselMaterial;
// Carved wood keeps [lime white left, rubbed (negative: grime in a cut), 2 for horn + how far the weed has climbed it].
const plume=(white,rub,weed)=>[clamp(white,0,1),clamp(rub,-1,1),clamp(weed,0,.99)];
const horn=(white,rub)=>[clamp(white,0,1),clamp(rub,-1,1),2];
const weedAt=y=>.95*smooth(3.5,1.0,y);

// Small feathers cut like slates over a limb, each tip lifting off the root of the next. They thin out where the limb ends.
function slates(mesh,rows,{count,round,length,width,from=0,to=1,back=false,tint,seed}) {
  const at=swept(rows);
  for(let i=0;i<count;i++)for(let k=0;k<round;k++){
    const t=lerp(from,to,(i+.35*chance(seed+i*7+k))/count), a=TAU*(k+.5*(i%2)+.18*wander(i*1.3+k,seed))/round, {centre,w,h,along,u,v}=at(t);
    const out=norm3(add3(scale3(u,Math.cos(a)/w),scale3(v,Math.sin(a)/h))), root=add3(centre,add3(scale3(u,w*Math.cos(a)),scale3(v,h*Math.sin(a))));
    const down=back?along:scale3(along,-1), side=norm3(cross3(down,out)), size=clamp((w+h)/.9,.42,1.1), long=length*size*(.85+.3*chance(seed+i+k*3)), wide=width*size;
    const rim=[.62,1,.92,.34], rise=[.004,.016,.034,.046], P=[],C=[];
    for(let q=0;q<4;q++){
      const f=q/3, sag=-.5*(long*f)**2*.55/Math.max(w,h);
      const row=add3(root,add3(scale3(down,long*f),scale3(out,rise[q]*size*1.3+sag)));
      P.push([-1,0,1].map(n=>add3(row,add3(scale3(side,.5*wide*rim[q]*n),scale3(out,n?-.018*size:.006)))));
      C.push([-1,0,1].map(n=>tint(t,a,q===3?.55:n?-.25-.35*(1-f):.12,f)));
    }
    mesh.grid(P,C,agedCarving,false);
  }
}

function bird(mesh) {
  // One long sweep from the feathers that wrap the stem, over the breast, out along the neck to the level head.
  const body=[[0,.42,13.34,.12,.13],[0,1.15,13.74,.25,.28],[0,1.95,14.04,.42,.45],[0,2.70,14.28,.56,.60],[0,3.30,14.50,.57,.60],[0,3.80,14.80,.45,.48],
    [0,4.18,15.18,.32,.35],[0,4.45,15.58,.270,.290],[0,4.61,15.94,.305,.300],[0,4.61,16.24,.250,.240],[0,4.50,16.46,.125,.135]];
  const coat=(t,a,rub)=>{ const y=lerp(.4,4.7,t); return plume(.46+.30*wander(t*9,a)+.25*t,rub+.12*t,weedAt(y)+.22*wander(t*7+a,3)); };
  loft(mesh,body,{sides:22,steps:4,material:agedCarving,tint:(t,a)=>coat(t,a,t<.62?-.55:t<.8?-.2:.1)});
  slates(mesh,body,{count:19,round:13,length:.30,width:.24,from:.10,to:.66,seed:21,tint:(t,a,rub)=>coat(t,a,rub)});
  slates(mesh,body,{count:9,round:13,length:.17,width:.15,from:.66,to:.83,seed:27,tint:(t,a,rub)=>coat(t,a,.4*rub+.1)});
  // The bill is as long as the head, and hooks at the end.
  loft(mesh,[[0,4.545,16.34,.150,.125],[0,4.525,16.64,.114,.094],[0,4.485,16.96,.086,.076],[0,4.42,17.22,.072,.074],[0,4.24,17.40,.050,.062],[0,4.03,17.38,.010,.016]],
    {sides:12,steps:4,material:agedCarving,tint:(t,a)=>horn(.45+.3*wander(t*5,2),.35*Math.sin(a)+.2*t)});
  loft(mesh,[[0,4.41,16.32,.116,.050],[0,4.385,16.64,.082,.042],[0,4.355,16.94,.062,.034],[0,4.30,17.16,.040,.026],[0,4.26,17.23,.008,.008]],
    {sides:9,steps:3,material:agedCarving,tint:()=>horn(.2,-.3)});
  bothSides(mesh,(part,side)=>{
    // Brow, eye and the tube of the nostril.
    loft(part,[[.10,4.76,16.40,.02,.02],[.195,4.775,16.24,.060,.034],[.245,4.76,16.04,.062,.036],[.22,4.72,15.84,.02,.02]],{sides:8,steps:3,material:agedCarving,tint:()=>plume(.6,.30,0)});
    addGeometry(part,finished(new TorusGeometry(.050,.013,6,14).rotateY(Math.PI/2-.30).translate(.226,4.655,16.15),bronze(.8,.2)),white,agedBronze);
    addGeometry(part,new SphereGeometry(.046,10,8).translate(.202,4.655,16.145),[.115,.045,.010],2);
    loft(part,[[.105,4.60,16.44,.022,.022],[.100,4.60,16.62,.024,.024],[.085,4.57,16.74,.008,.008]],{sides:6,steps:3,material:agedCarving,tint:()=>horn(.3,-.1)});
    // Its feet hold on to the stem.
    loft(part,[[.24,2.05,14.10,.13,.13],[.27,1.62,14.18,.075,.08],[.23,1.22,14.12,.050,.055],[.20,1.00,14.02,.055,.06]],{sides:9,material:agedCarving,tint:t=>horn(.3,-.1-.2*t)});
    for(const [dy,dz] of [[-.02,.16],[-.16,.12],[-.24,-.02]])
      loft(part,[[.20,1.02,14.02,.045,.045],[.205,1.02+.5*dy,14.02+.6*dz,.038,.036],[.18,1.0+dy,14.0+dz,.028,.028],[.13,.94+1.15*dy,13.98+1.15*dz,.006,.008]],{sides:7,steps:3,material:agedCarving,tint:()=>horn(.25,.1*side)});
  });
}

/** A carved feather between two points: a quill down the middle, the web falling away on both sides and split near the tip. */
function feather(mesh,root,tip,width,out,seed) {
  const axis=norm3(tip.map((v,i)=>v-root[i])), web=norm3(cross3(axis,out)), face=cross3(web,axis);
  const along=[0,.10,.26,.46,.66,.82,.93,1], shape=[.34,.62,.90,1,.95,.76,.46,.04], over=[-1,-.52,0,.52,1], vane=[],tints=[];
  along.forEach((t,i)=>{
    const middle=add3(mix3(root,tip,t),scale3(face,.10*width*Math.sin(Math.PI*t)-.28*width*t*t)), nick=i===5?.72+.28*chance(seed*3.1):1;
    const row=over.map(v=>add3(middle,add3(scale3(web,.5*width*shape[i]*v*(v<0?nick:1)),scale3(face,.17*width*(1-Math.abs(v)**1.5)*shape[i]))));
    vane.push(row);
    tints.push(over.map((v,j)=>plume(.38+.35*wander(t*3+j,seed)+.2*t,j===2?.5:Math.abs(v)===1?.2:-.34-.30*(1-t),weedAt(middle[1])*.8+.2*wander(t*4,seed+2))));
  });
  mesh.grid(vane,tints,agedCarving,false);
}

function wing(mesh,hull,side) {
  // The arm of the wing: out from the shoulder, up to the wrist and back along the bow.
  const arm=[[.30,3.42,14.36],[.62,3.92,13.98],[1.00,4.26,13.20],[1.58,4.20,12.00],[2.04,3.98,10.90],[2.40,3.70,9.80]];
  const edge=u=>{ const s=clamp(u,0,1)*(arm.length-1), i=Math.min(arm.length-2,Math.floor(s)); const f=s-i; return mix3(arm[i],arm[i+1],f*f*(3-2*f)*.35+f*.65); };
  const clear=(p,gap)=>{ const h=clamp(p[1]-hull.deck(Math.min(p[2],12.98)),-1,1.35), z=Math.min(p[2],12.98); return [Math.max(p[0],topside(hull,z,h,gap)[0]),p[1],p[2]]; };
  const plumes=(count,from,to,long,width,lift)=>{
    for(let k=0;k<count;k++){
      const u=lerp(from,to,k/(count-1)), root=edge(u), turn=lerp(.42,1.42,smooth(0,1,u)), l=long*(.62+.50*Math.sin(Math.PI*clamp(.18+.70*u,0,1)))*(1+.05*wander(k*1.7,side+4));
      const tip=clear([root[0]+.24*l*(1-u),root[1]-l*Math.cos(turn)*.92,root[2]-l*Math.sin(turn)],.08+lift);
      const from2=clear([root[0]+lift,root[1]-.04,root[2]],.12+lift);
      feather(mesh,from2,tip,width*(1-.22*u),[1,.10,.25],k*5+count+side);
    }
  };
  plumes(21,.10,1,1.85,.29,0);
  plumes(19,.08,.95,1.02,.25,.055);
  plumes(19,.06,.92,.58,.22,.105);
  const limb=arm.map((p,i)=>[...clear([p[0]+.09,p[1]-.03,p[2]],.20),[.21,.19,.17,.13,.10,.03][i],[.26,.23,.21,.16,.12,.03][i]]);
  const coat=(t,a,rub)=>plume(.50+.30*wander(t*8,a),rub,.12+.22*wander(t*6,4));
  loft(mesh,limb,{sides:14,steps:4,material:agedCarving,tint:(t,a)=>coat(t,a,-.45)});
  slates(mesh,limb,{count:17,round:9,length:.26,width:.20,from:.02,to:.93,back:true,seed:31+side,tint:coat});
}

function cutwater(mesh) {
  // [height, how far forward, half its thickness]
  const line=[[-1.15,12.40,.13],[-.45,12.86,.15],[.15,13.22,.17],[.75,13.56,.17],[1.4,13.86,.165],[2.1,14.05,.16],[2.8,14.10,.15],[3.5,14.0,.15],[4.1,13.78,.18],[4.74,13.62,.21]], bays=line.length-1;
  addGeometry(mesh,shapedTimber({section:[[-1,0],[1,0],[1,.86],[.55,1],[-.55,1],[-1,.86]],steps:bays*3,frame:(x,front,t)=>{
    const s=(1-t)*bays, k=Math.min(bays-1,Math.floor(s)), [y,z,w]=line[k].map((v,i)=>lerp(v,line[k+1][i],s-k));
    return {point:[x*w,y,lerp(12.72-1.8*smooth(.45,-.6,y),z,front)],tint:[.90,front>.9?.35+.3*wander(y*2,8):-.05,oak(.15)],cut:boardCut(9900+Math.round(front*3),y,front,0)};
  }}),white,agedTimber);
}

function headRails(mesh,hull,side) {
  for(const [level,from,rise,r] of [[.985,9.3,2.42,.058],[.90,10.2,1.72,.048]]){
    const rows=Array.from({length:9},(_,i)=>{
      const t=i/8, z=lerp(from,13.95,t), p=hull.section(0,Math.min(z,12.9),level,1,.05), y=lerp(p[1],rise,smooth(.45,1,t))-.16*Math.sin(Math.PI*t);
      return [Math.max(p[0],lerp(.9,.34,smooth(.6,1,t))),y,z,r,r*1.2];
    });
    loft(mesh,rows,{sides:8,steps:2,across:[1,0,0],material:agedBronze,tint:(t,a)=>bronze(clamp(.42+.35*Math.sin(a)+.25*wander(t*7,side),0,1),clamp(.5+.4*wander(t*4,side+3),0,1))});
  }
}

/** The albatross that can never come ashore, and the stem it grips. */
export function buildFigurehead(mesh,hull) {
  cutwater(mesh);
  bird(mesh);
  bothSides(mesh,(part,side)=>{ wing(part,hull,side); headRails(part,hull,side); });
}
