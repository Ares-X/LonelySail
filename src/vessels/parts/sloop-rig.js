import { PlaneGeometry, Vector3 } from 'three';
import { TAU, lerp, mix3, scale3, smooth } from '../../core/math.js';
import { vesselMaterial } from '../materials.js';
import { addSpar, agedCord, lashing, sawn, wander } from './aged-timber.js';
import { roundStock } from './fittings.js';
import { bevelledBeam } from './timber.js';
import { sloopStock } from './sloop-hull.js';
import { addGeometry } from './to-mesh.js';

const tarredHemp=[.062,.049,.034];
const white=[1,1,1], {rust}=sloopStock;

function stepMast(mast,{mastZ,mastFoot,mastH},{hemp}) {
  for(const x of [-.12,.12]){
    const cheek=bevelledBeam({width:.07,height:.145,length:.35,bevel:.007});
    addGeometry(mast,sawn(cheek,{seed:7000,coat:.4,rub:.12}).translate(x,mastFoot+.0275,mastZ-.015),white,vesselMaterial.agedTimber);
  }
  const wedge=bevelledBeam({width:.34,height:.038,length:.036,bevel:.005});
  addGeometry(mast,sawn(wedge,{seed:7010,grain:'x',stock:.85}).translate(0,mastFoot+.066,mastZ-.127),white,vesselMaterial.agedTimber);
  const step=bevelledBeam({width:.28,height:.053,length:.31,bevel:.007});
  addGeometry(mast,sawn(step,{seed:7020,coat:.6}).translate(0,.691,mastZ),white,vesselMaterial.agedTimber);
  // Pitch holds at the partners and under the hounds. Between them the hoops have worn the pole bright.
  const bare=t=>{ const y=lerp(.70,mastH,t); return smooth(1.25,1.75,y)*(1-smooth(4.7,5.2,y)); };
  addSpar(mast,{from:[0,.70,mastZ],to:[0,mastH,mastZ],radius:t=>lerp(.103,.042,t)-.0022*bare(t),seed:7030,sides:18,steps:26,crook:.006,
    finish:(t,a)=>[.62-.62*bare(t)+.2*wander(6*t,2),bare(t)*(.34+.22*wander(17*t,Math.round(a)))-.3*(1-smooth(.08,.16,t)),.56]});
  lashing(mast,{at:[0,1.185,mastZ],along:[0,1,0],radius:.101,turns:7,rope:.0095,tint:hemp});
  lashing(mast,{at:[0,5.935,mastZ],along:[0,1,0],radius:.054,turns:6,rope:.0075,tint:hemp});
  const pennant=new PlaneGeometry(1,1,12,2);
  const {position,normal,uv}=pennant.attributes;
  for(let i=0;i<uv.count;i++){
    const hem=uv.getY(i),t=uv.getX(i)*(1-.18*(1-Math.abs(hem*2-1)));
    position.setXYZ(i,0,mastH+.035-.13*hem,mastZ-1.04*t);
    // The flag shader reads the station, length and hem from this attribute.
    normal.setXYZ(i,t,1.04,hem);
  }
  addGeometry(mast,pennant,[.19,.152,.105],14);
}

function shrouds(hull,lines,{mastH,mastZ},{tar,hemp}) {
  hull.stay([0,mastH-.13,mastZ],[0,1.237,3.50],.012,.017,5,tarredHemp,2);
  // Both shrouds land abreast of the mast or ahead of it: the boom swings out
  // to 83 degrees, and any further aft they would stand through the sail. The
  // lanyards run through two deadeyes on each side, down to the iron strap.
  for(const side of [-1,1])for(const z of [mastZ-.06,mastZ+.38]){
    const x=side*(lines.halfBeam(z)+.021),y=lines.deck(z);
    const eye=(dy,fore,across=0)=>[x+side*(across-.061*dy),y+dy,z+fore];
    addGeometry(hull,roundStock({from:eye(-.11,0),to:eye(.223,0),radius:.025,tip:.020,sides:6}),rust,vesselMaterial.rustedIron);
    for(const h of [.23,.425]){
      const disc=roundStock({from:eye(h,0,-.022),to:eye(h,0,.022),radius:.058,tip:.055,sides:10});
      addGeometry(hull,sawn(disc,{seed:7050+Math.round(9*h),grain:'y',coat:.75,rub:.12}),white,vesselMaterial.agedTimber);
      for(const dz of [-.026,0,.026]){
        const hole=roundStock({from:eye(h,dz,.019),to:eye(h,dz,.024),radius:.010,sides:6});
        addGeometry(hull,hole,tar,vesselMaterial.agedCord);
      }
    }
    for(const dz of [-.026,0,.026]){
      const rope=roundStock({from:eye(.239,dz),to:eye(.419,dz+.006),radius:.008,sides:5,open:true});
      addGeometry(hull,rope,hemp,vesselMaterial.agedCord);
    }
    hull.stay(eye(.449,0),[side*.045,mastH-.62,mastZ],.017,.011,6,tarredHemp,2);
    addGeometry(hull,roundStock({from:eye(.436,-.038),to:eye(.548,0),radius:.011,tip:.010,sides:5}),hemp,vesselMaterial.agedCord);
  }
}

// Keep the hoist/chord grid in sail coordinates. It also defines the area
// and centre of effort for the sailing simulation.
function cutSail(sail,{tack,clew,throat,peak},hemp) {
  const point = (u, v) => {
    const p = mix3(mix3(tack,clew,u), mix3(throat,peak,u), v);
    // A slightly hollow leech puts the edge in tension. The small scallops
    // between lacing points are cut into the cloth, including its boltrope.
    p[2] += (.095 + .026*Math.sin(v*24. + .6)) * u**7 * Math.sin(Math.PI*v);
    p[1] += .025 * Math.sin(u*Math.PI*8)**2 * (1-v)**12;
    return p;
  };
  const grid=[], colors=[];
  const chordSteps=36, hoistSteps=40;
  for(let i=0;i<=chordSteps;i++) {
    grid[i]=[]; colors[i]=[];
    for(let j=0;j<=hoistSteps;j++) {
      const u=i/chordSteps, v=j/hoistSteps;
      grid[i].push(point(u,v)); colors[i].push([u,v,0]);
    }
  }
  sail.grid(grid,colors,1,false);
  // The bolt rope is sewn on slack: it creeps in and out of the hem between the stitches.
  for(const u of [0,1]){
    const rope=Array.from({length:hoistSteps+1},(_,j)=>{ const p=point(u,j/hoistSteps); p[0]+=.005*wander(j*.9,u); p[2]+=.006*wander(j*.7,u+5); return p; });
    agedCord(sail,{points:rope,radius:u===0?.019:.015,segments:hoistSteps*2,sides:7,tint:hemp},vesselMaterial.boltRope);
  }
  // Reef nettles on both faces move with their own row of cloth. Each is a
  // finger-thick cord that hangs slack from its eyelet, no two quite alike.
  for(const v of [.24,.46])for(let i=1;i<6;i++){
    const u=i/6,[x,y,z]=point(u,v-.035*u);
    for(const side of [-1,1]){
      const lay=Math.sin(i*2.4+v*31+side),drop=.21+.075*lay;
      const fall=[0,.2,.45,.7,1].map(t=>new Vector3(x+side*(.012+.030*Math.sin(Math.PI*Math.min(1,t*1.4))),
        y-drop*t,z+.020*lay*t+.012*Math.sin(5*t+3*lay)*t));
      agedCord(sail,{points:fall,radius:.0052,segments:10,sides:5,tint:scale3(hemp,1.5)},vesselMaterial.boltRope);
    }
  }
}

function laceSpars(spars,{tack,clew,throat,peak},{hemp}) {
  for(const [a,b,r,seed] of [[throat,peak,.052,7100],[tack,clew,.058,7110]]){
    const first=mix3(a,b,-.047),last=mix3(a,b,1.055), along=last.map((v,i)=>v-first[i]);
    first[1]+=.035;last[1]+=.035;
    const jaw=t=>1-smooth(.03,.16,t);
    addSpar(spars,{from:first,to:last,radius:t=>r*lerp(1,.67,t),seed,sides:14,steps:18,crook:.007,
      finish:(t,a)=>[.12+.55*jaw(t),.22+.3*wander(8*t,seed+Math.round(a))-.2*jaw(t),.60]});
    // Two turns of lacing at every eyelet, drawn up on the cloth side.
    for(let k=0;k<8;k++){
      const at=mix3(a,b,.035+k*.132+(k&&k<7?.022*wander(k*1.7,seed):0)); at[1]+=.030;
      lashing(spars,{at,along,radius:r*lerp(1,.67,.08+k*.12)+.002,turns:k%3===1?3:2,rope:.0085,tint:hemp});
    }
  }
  // The boom cracked in a gybe. It was fished with three battens and never replaced.
  const from=mix3(tack,clew,.48),to=mix3(tack,clew,.66),axis=to.map((v,i)=>v-from[i]);
  const long=Math.hypot(...axis), lift=Math.atan2(axis[1],-axis[2]);
  for(const [turn,k] of [[.35,0],[2.45,1],[4.55,2]]){
    const batten=sawn(bevelledBeam({width:.040,height:.017,length:long*(1-.06*k),bevel:.004}),{seed:7130+k*9,rub:.1,stock:[.75,.9,.62][k]});
    batten.translate(0,.049+.008,.012*k).rotateZ(turn).rotateX(lift).translate(from[0]+axis[0]/2,from[1]+axis[1]/2+.035,from[2]+axis[2]/2);
    addGeometry(spars,batten,white,vesselMaterial.agedTimber);
  }
  for(const t of [.12,.5,.86])lashing(spars,{at:from.map((v,i)=>v+axis[i]*t+(i===1?.035:0)),along:axis,radius:.066,turns:6,rope:.0065,tint:hemp});
  // Sliding parrels hold the luff against the mast as the gaff is lowered.
  for(let j=0;j<6;j++){
    const y=lerp(tack[1]+.15,throat[1]-.07,j/5);
    const hoop=Array.from({length:12},(_,i)=>new Vector3(.098*Math.cos(i*TAU/12),y+.006*Math.sin(3*j+i*TAU/12),.098*Math.sin(i*TAU/12)));
    agedCord(spars,{points:hoop,radius:.0125,segments:28,sides:6,tint:hemp,closed:true});
  }
}

/** Fixed stays on the carrier, moving spars and canvas in their own frames. */
export function buildGaffRig({mast,spars,sail,hull},lines,step,wood) {
  stepMast(mast,step,wood);
  shrouds(hull,lines,step,wood);
  const {mastZ,mastH}=step,footY=2.02;
  const tack=[0,footY,-.12],clew=[0,footY+.18,-3.69];
  const throat=[0,4.88,-.11],peak=[0,6.42,-2.63];
  const cut={tack,clew,throat,peak};
  cutSail(sail,cut,wood.hemp);
  laceSpars(spars,cut,wood);
  // Lead the mainsheet forward of the stern thwart, clear of the helmsman.
  const bail=mix3(tack,clew,.79),leadZ=-1.72;
  const leads=[-1,1].map(side=>{
    const pin=[side*(lines.halfBeam(leadZ)-.072),lines.deck(leadZ)+.06,leadZ];
    const eye=[pin[0]-side*.034,pin[1]+.083,leadZ];
    addGeometry(hull,roundStock({from:pin,to:eye,radius:.032,tip:.028,sides:6}),rust,vesselMaterial.rustedIron);
    const block=roundStock({from:[eye[0]-.024,eye[1],leadZ],to:[eye[0]+.024,eye[1],leadZ],radius:.047});
    addGeometry(hull,sawn(block,{seed:7160,grain:'x',coat:.3,rub:.2}),white,vesselMaterial.agedTimber);
    return {spars:[bail],deck:eye};
  });
  leads.push({spars:[throat],gaffHeadU:0,deck:[0,mastH-.17,mastZ]},
    {spars:[mix3(throat,peak,.74)],gaffHeadU:.74,deck:[0,mastH-.08,mastZ]});
  return {footY,...cut,leads};
}
