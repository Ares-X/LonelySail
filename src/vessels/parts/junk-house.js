import { lerp, scale3, smooth } from '../../core/math.js';
import { vesselMaterial } from '../materials.js';
import { addBoard, addSpar, bamboo, bentPole, chance, grown, lashing, wander } from './aged-timber.js';
import { oiled } from './junk-hull.js';

const {reedMat}=vesselMaterial;
const eave=1.49, coir=[.115,.088,.055], joint=.31;
const cane=newness=>grown(bamboo,newness);

function fitJunkShelter(hull) {
  const binding=[.105,.052,.030], end=[.060,.034,.022];
  const cloth=[.098,.112,.104], paper=[.40,.33,.21], ceramic=[.150,.172,.150];
  const box=(a,b,color,material=0)=>hull.box(...a,...b,color,material);
  // Folded blanket and headrest on the existing stern bench leave a clear aisle.
  box([.22,1.09,-3.90],[.88,1.16,-3.59],cloth);
  box([.69,1.16,-3.87],[.87,1.235,-3.62],scale3(cloth,1.2));
  for(let x=.29;x<.68;x+=.048)
    box([x,1.157,-3.895],[x+.009,1.164,-3.594],scale3(cloth,.77));

  // Small low table to port, with a tea bowl and a bound notebook. Three boards on four legs, dark from years of hands and lamp oil.
  for(let k=0;k<3;k++)addBoard(hull,[-.99+.211*k,1.196,-3.16],[-.783+.211*k,1.24,-2.47],{seed:4650+k*15,coat:.12,rub:.75,stock:oiled(.72+.1*k)});
  for(const z of [-3.05,-2.58])addBoard(hull,[-.95,1.13,z-.025],[-.40,1.196,z+.025],{seed:4700+Math.round(-z*9),grain:'x',coat:.4,rub:.1,stock:oiled(.3)});
  for(const x of [-.91,-.47])for(const z of [-3.08,-2.54])addBoard(hull,[x-.024,.79,z-.024],[x+.024,1.19,z+.024],{seed:4720+Math.round(30*(x-z)),grain:'y',coat:.4,rub:.15,stock:oiled(.3)});
  box([-.64,1.244,-3.13],[-.405,1.264,-2.93],end);
  box([-.624,1.265,-3.12],[-.425,1.280,-2.942],paper);
  box([-.625,1.280,-3.124],[-.609,1.286,-2.94],binding);
  for(let z=-3.096;z< -2.952;z+=.022)
    box([-.59,1.280,z],[-.447,1.281,z+.0025],scale3(paper,.58));
  const turn=(x,z,y0,y1,r0,r1,col,material=0)=>
    hull.cyl([x,y0,z],[x,y1,z],r0,r1,14,col,material,true);
  turn(-.80,-2.90,1.243,1.276,.041,.069,ceramic);
  turn(-.80,-2.90,1.276,1.324,.069,.075,ceramic);
  turn(-.80,-2.90,1.321,1.325,.062,.061,scale3(ceramic,.34));
}

/** The woven barrel roof over the stern hold: mats on bamboo bows, with poles lashed over them against the wind. */
export function buildJunkHouse(mesh,hull,{stern,bow}) {
  const roof=(angle,z,out=0)=>{
    const bowing=1+.038*Math.sin(Math.PI*(z-stern)/(bow-stern)), r=1.14*bowing+out, h=1.10*bowing+out;
    return [r*Math.sin(angle),1.17+h*Math.cos(angle),z];
  };
  // Three removable mats overlap the hoops. Each weather edge lifts off the next mat, then settles into the dip between
  // its supporting bows. Years of rain have let every one of them sag by a different amount.
  const hoops=[stern,-3.54,-2.57,bow];
  for(let bay=0;bay<3;bay++){
    const from=hoops[bay]-(bay?.074:.05), to=hoops[bay+1]+(bay===2?.045:0), rows=[], coords=[];
    for(let i=0;i<=30;i++){
      const angle=lerp(-eave,eave,i/30), points=[], uv=[];
      for(const t of [0,.045,.12,.24,.38,.52,.66,.78,.89,1]){
        const a=angle+Math.sign(angle)*.024*smooth(1.10,eave,Math.abs(angle))*Math.sin(6.2*t+1.7*bay);
        const ragged=t===0||t===1?.022*wander(i*.9,bay+(t?7:3)):0, z=lerp(from,to,t)+ragged;
        const sag=.030*Math.sin(t*Math.PI)*(1+.7*wander(i*.33+bay*4,5)), spring=.012+(bay?.038*(1-smooth(0,.13,t)):0)-sag+.007*wander(i*.8+t*4,bay+20);
        points.push(roof(a,z,spring));
        uv.push([z-from+bay*3.37,1.12*(a+eave)+bay*4.79,0]);
      }
      rows.push(points);coords.push(uv);
    }
    if(bay!==2) mesh.grid(rows,coords,reedMat,true);
    else {
      const panel=(a,b,c,d)=>mesh.grid(rows.slice(a,b+1).map(row=>row.slice(c,d+1)),
        coords.slice(a,b+1).map(row=>row.slice(c,d+1)),reedMat,true);
      for(const [lo,hi] of [[0,1],[6,24],[29,30]]) panel(lo,hi,0,9);
      for(const [lo,hi] of [[1,6],[24,29]]){
        panel(lo,hi,0,2); panel(lo,hi,7,9);
        // The rolled side mat leaves a direct view of the sea.
        for(const i of [lo,hi])bentPole(mesh,{points:rows[i].slice(2,8),radius:()=>.022,seed:4100+i,history:[0,.1,cane(.2)],nodes:joint,sides:7,bend:[1,0,0]});
        for(const j of [2,7])bentPole(mesh,{points:rows.slice(lo,hi+1).map(row=>row[j]),radius:()=>.020,seed:4140+j+lo,history:[0,.1,cane(.2)],nodes:joint,sides:7,bend:[0,0,1]});
      }
    }
    // Split ends stick out of the weather edge where the plait has come undone.
    for(let i=0;i<44;i++){
      const n=bay*50+i, a=lerp(-eave,eave,chance(n+.3)), long=.03+.09*chance(n+.6), base=roof(a,to-.01,.012), tip=roof(a+.05*wander(n,1),to+long,.012-.05*chance(n+.9));
      const wide=roof(a+.010,to-.01,.012);
      mesh.tri(base,wide,tip,[[0,0,0],[.02,0,0],[.02,.2,0]],reedMat);
    }
  }
  for(const z of hoops){
    const outer=z===stern||z===bow, radius=outer?.044:.032;
    bentPole(mesh,{points:Array.from({length:13},(_,i)=>roof(lerp(-eave,eave,i/12),z)),radius:()=>radius,seed:Math.round(4200-40*z),
      history:[0,.05,cane(.1)],nodes:joint,sides:9,bend:[0,0,1]});
    // Split cane binds the mat to each hoop.
    for(const angle of [-1.32,-.62,.05,.66,1.32]){
      const at=roof(angle,z);
      lashing(mesh,{at,along:[Math.cos(angle),-Math.sin(angle),0],radius:radius+.004,turns:outer?4:3,rope:.0085,tint:coir,sides:4,round:9});
    }
  }
  // Poles laid over the mats and tied down through them. One has slipped.
  for(const [k,angle] of [-.86,-.30,.34,.90].entries()){
    const slip=k===2?.10:0;
    bentPole(mesh,{points:[0,.25,.5,.75,1].map(t=>roof(angle+slip*(t-.5),lerp(stern-.16+.09*k,bow+.12-.05*k,t),.062)),radius:t=>.021-.005*t,
      seed:4400+k*7,history:[0,.10,cane(k===1?.7:.05)],nodes:joint,sides:8});
    for(const z of hoops.slice(k%2,k%2+3))lashing(mesh,{at:roof(angle+slip*((z-stern)/(bow-stern)-.5),z,.045),along:[0,0,1],radius:.034,turns:3,rope:.008,tint:coir,sides:4,round:9});
  }
  // The woven hood is open at the stern. A slatted partition and a bench inside the arch give it depth.
  for(let i=-7;i<=7;i++){
    if(i>-3&&i<3)continue;
    const x=i*.137, top=1.17+1.10*Math.sqrt(1-(x/1.14)**2)-.052, seed=4500+i*13+(i+7)%13;
    addBoard(mesh,[x-.064,.80,bow-.13],[x+.063,top,bow-.088],{seed,grain:'y',coat:.35,rub:.05,stock:oiled(i===5?.8:.3*chance(seed)),skew:.010*wander(i*1.7,3),wear:(_,y)=>-.45*smooth(-.30,-.62,y)});
  }
  addBoard(mesh,[-.95,.96,-3.94],[.96,1.09,-3.54],{seed:4620,grain:'x',coat:.2,rub:.5,stock:oiled(.3),bevel:.012});
  fitJunkShelter(mesh);
  for(const side of [-1,1]){
    const x=1.12*side;
    [stern+.06,-3.54,-2.57,bow-.06].forEach((z,k)=>addSpar(mesh,{from:[x,hull.deckSurface(z)-.02,z],to:roof(side*eave,z),radius:t=>.043+.003*t,seed:4700+k*9+(side>0?40:0),
      sides:9,steps:5,crook:.008,finish:t=>[.35,.2-.7*smooth(.3,0,t),oiled(.15)]}));
    bentPole(mesh,{points:[0,.5,1].map(t=>roof(side*eave,lerp(stern-.10,bow+.08,t))),radius:()=>.036,seed:4800+side,history:[0,.35,cane(.15)],nodes:joint,sides:9});
  }
  return roof;
}
