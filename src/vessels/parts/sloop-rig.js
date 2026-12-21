import { CatmullRomCurve3, PlaneGeometry, TorusGeometry, TubeGeometry, Vector3 } from 'three';
import { lerp, mix3 } from '../../core/math.js';
import { vesselMaterial } from '../materials.js';
import { roundStock } from './fittings.js';
import { bevelledBeam } from './timber.js';
import { addGeometry } from './to-mesh.js';

function stepMast(mast,{mastZ,mastFoot,mastH},{oak,wornOak,hemp}) {
  for(const x of [-.12,.12]){
    const cheek=bevelledBeam({width:.07,height:.145,length:.35,bevel:.007});
    addGeometry(mast,cheek.translate(x,mastFoot+.0275,mastZ-.015),oak,15);
  }
  const wedge=bevelledBeam({width:.34,height:.038,length:.036,bevel:.005});
  addGeometry(mast,wedge.translate(0,mastFoot+.066,mastZ-.127),wornOak,vesselMaterial.transom);
  const step=bevelledBeam({width:.28,height:.053,length:.31,bevel:.007});
  addGeometry(mast,step.translate(0,.691,mastZ),oak,15);
  const timber=roundStock({from:[0,.70,mastZ],to:[0,mastH,mastZ],radius:.103,tip:.042,sides:12});
  addGeometry(mast,timber,wornOak,15);
  for(const y of [1.12,1.17,1.22,5.91,5.96]){
    const band=roundStock({from:[0,y,mastZ],to:[0,y+.032,mastZ],radius:y<2?.107:.058,sides:10,open:true});
    addGeometry(mast,band,hemp,2);
  }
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

function shrouds(hull,lines,{mastH,mastZ},{oak,iron,tar,hemp}) {
  hull.stay([0,mastH-.13,mastZ],[0,1.237,3.50],.012,.017,5,tar,2);
  // Both shrouds land abreast of the mast or ahead of it: the boom swings out
  // to 83 degrees, and any further aft they would stand through the sail. The
  // lanyards run through two deadeyes on each side, down to the iron strap.
  for(const side of [-1,1])for(const z of [mastZ-.06,mastZ+.38]){
    const x=side*(lines.halfBeam(z)+.021),y=lines.deck(z);
    const eye=(dy,fore,across=0)=>[x+side*(across-.061*dy),y+dy,z+fore];
    addGeometry(hull,roundStock({from:eye(-.11,0),to:eye(.223,0),radius:.029,tip:.023,sides:6}),iron,2);
    for(const h of [.23,.425]){
      const disc=roundStock({from:eye(h,0,-.022),to:eye(h,0,.022),radius:.058,tip:.055,sides:10});
      addGeometry(hull,disc,oak,15);
      for(const dz of [-.026,0,.026]){
        const hole=roundStock({from:eye(h,dz,.019),to:eye(h,dz,.024),radius:.010,sides:6});
        addGeometry(hull,hole,tar,2);
      }
    }
    for(const dz of [-.026,0,.026]){
      const rope=roundStock({from:eye(.239,dz),to:eye(.419,dz+.006),radius:.008,sides:5,open:true});
      addGeometry(hull,rope,hemp,2);
    }
    hull.stay(eye(.449,0),[side*.045,mastH-.62,mastZ],.017,.011,6,tar,2);
    addGeometry(hull,roundStock({from:eye(.436,-.038),to:eye(.548,0),radius:.011,tip:.010,sides:5}),hemp,2);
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
  const seize=(from,to,radius,tip=radius)=>{
    const line=roundStock({from,to,radius,tip,sides:5,open:true});
    addGeometry(sail,line,hemp,vesselMaterial.boltRope);
  };
  for(const u of [0,1])for(let j=0;j<hoistSteps;j++){
    seize(point(u,j/hoistSteps),point(u,(j+1)/hoistSteps),u===0?.020:.016);
  }
  // Reef nettles on both faces move with their own row of cloth. Each is a
  // finger-thick cord that hangs slack from its eyelet, no two quite alike.
  for(const v of [.24,.46])for(let i=1;i<6;i++){
    const u=i/6,[x,y,z]=point(u,v-.035*u);
    for(const side of [-1,1]){
      const lay=Math.sin(i*2.4+v*31+side),drop=.25+.035*lay;
      const fall=[0,.2,.45,.7,1].map(t=>new Vector3(x+side*(.012+.030*Math.sin(Math.PI*Math.min(1,t*1.4))),
        y-drop*t,z+.020*lay*t+.012*Math.sin(5*t+3*lay)*t));
      addGeometry(sail,new TubeGeometry(new CatmullRomCurve3(fall),10,.0068,5),hemp,vesselMaterial.boltRope);
    }
  }
}

function laceSpars(spars,{tack,clew,throat,peak},{wornOak,hemp}) {
  for(const [a,b,r] of [[throat,peak,.052],[tack,clew,.058]]){
    const first=mix3(a,b,-.047),last=mix3(a,b,1.055);
    first[1]+=.035;last[1]+=.035;
    addGeometry(spars,roundStock({from:first,to:last,radius:r,tip:r*.67,sides:9}),wornOak,15);
    for(let k=0;k<8;k++){
      const [,y,z]=mix3(a,b,.035+k*.132);
      const loop=roundStock({from:[-.027,y-.04,z],to:[.022,y+r+.042,z+.008],radius:.012,sides:5,open:true});
      addGeometry(spars,loop,hemp,2);
    }
  }
  // Sliding parrels hold the luff against the mast as the gaff is lowered.
  for(let j=0;j<6;j++){
    const y=lerp(tack[1]+.15,throat[1]-.07,j/5);
    const ring=new TorusGeometry(.094,.012,5,8).rotateX(Math.PI/2);
    addGeometry(spars,ring.translate(0,y,0),hemp,2);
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
    addGeometry(hull,roundStock({from:pin,to:eye,radius:.032,tip:.028,sides:6}),wood.tar,2);
    const block=roundStock({from:[eye[0]-.024,eye[1],leadZ],to:[eye[0]+.024,eye[1],leadZ],radius:.047});
    addGeometry(hull,block,wood.oak,15);
    return {spars:[bail],deck:eye};
  });
  leads.push({spars:[throat],gaffHeadU:0,deck:[0,mastH-.17,mastZ]},
    {spars:[mix3(throat,peak,.74)],gaffHeadU:.74,deck:[0,mastH-.08,mastZ]});
  return {footY,...cut,leads};
}
