// What the tide brings in: a potter's glass float, a net reel, a chest, a cape fisherman's float, and the corks that drift with them.
import { CylinderGeometry, SphereGeometry } from 'three';
import { TAU, lerp, scale3 } from '../core/math.js';
import { MeshBuilder } from '../vessels/geometry.js';
import { vesselMaterial } from '../vessels/materials.js';
import { addSpar, agedCord, chance, lashing, sawn, wander } from '../vessels/parts/aged-timber.js';
import { bevelledBeam } from '../vessels/parts/timber.js';
import { addGeometry } from '../vessels/parts/to-mesh.js';
import { addShorePennant } from '../world/landmarks.js';

const white=[1,1,1], twine=[.092,.078,.052], hemp=[.205,.163,.108], rust=[.055,.043,.036];

function board(mesh,[width,height,length],at,finish,material=vesselMaterial.agedTimber) {
  const part=sawn(bevelledBeam({width,height,length,bevel:Math.min(.007,.25*Math.min(width,height,length))}),{coat:.1,...finish});
  addGeometry(mesh,part.translate(...at),white,material);
}

/** A hand-blown float in its net, a forearm across. The gather was never even, and the seal sits where the pipe was cracked off. */
function glassFloat(mesh,[x,y,z],radius,glass,seed) {
  const shell=(a,lat,off=0)=>{
    const r=radius*(1+.022*Math.sin(2*a+seed)+.018*Math.sin(3*lat+seed))+off;
    return [x+r*Math.cos(lat)*Math.cos(a),y+r*.96*Math.sin(lat),z+r*Math.cos(lat)*Math.sin(a)];
  };
  const rows=[],inks=[];
  for(let i=0;i<=30;i++){
    const a=TAU*i/30,row=[],ink=[];
    for(let j=0;j<=16;j++){
      const lat=(j/16-.5)*(Math.PI-.002);
      row.push(shell(a,lat));
      // Swirls from the melt, and a tide mark of lime round the waist where it sat in the water.
      const melt=.5+.5*Math.sin(3*a+5*lat+1.7*Math.sin(2*a-3*lat)+seed), scum=.45*Math.exp(-(((lat+.18)/.10)**2))*(.6+.4*wander(a*4,seed));
      ink.push(glass.map((v,k)=>lerp(v*(.74+.44*melt),[.46,.48,.38][k],scum)));
    }
    rows.push(row);inks.push(ink);
  }
  mesh.grid(rows,inks,vesselMaterial.parcelGlass,true);
  addGeometry(mesh,new SphereGeometry(radius*.21,10,6).scale(1,.42,1).translate(x,y+radius*.955,z),scale3(glass,.6),vesselMaterial.parcelGlass);
  for(let i=0;i<8;i++)for(const twist of [-1,1]){
    const strand=Array.from({length:13},(_,j)=>{ const t=j/12; return shell(TAU*i/8+twist*(t-.5)*1.45+.05*wander(j,i),-1.32+2.62*t,.0045); });
    agedCord(mesh,{points:strand,radius:.0048,segments:20,sides:4,tint:scale3(twine,.8+.5*chance(i+twist+seed))});
  }
  for(const lat of [-1.30,1.28])agedCord(mesh,{points:Array.from({length:12},(_,i)=>shell(TAU*i/12,lat,.007)),radius:.0095,segments:24,sides:5,tint:hemp,closed:true});
  // The tail it was made fast by, chafed through.
  const top=y+radius*.98;
  agedCord(mesh,{points:[[x+.03,top,z],[x+.05,top+.05,z+.02],[x+radius*.9,y+radius*.62,z+.05],[x+radius*1.16,y,z+.10],[x+radius*1.25,y-radius*.7,z+.02],[x+radius*1.7,y-radius*.94,z+.10],[x+radius*1.95,y-radius*.93,z-.05]],
    radius:.0085,segments:28,sides:5,tint:hemp});
}

/** The potter's tally: five pale cuts in a wooden tag form the character for a grain stalk. */
function tally(mesh,[x,y,z],size) {
  board(mesh,[size,size*1.12,.014],[x,y,z],{seed:71,grain:'y',coat:.5,rub:.2,stock:.5});
  const k=size/.30, pale=[.80,.72,.50];
  for(const [a,b,c,d] of [[.086,.133,-.078,.095],[-.118,.045,.118,.045],[0,.099,0,-.128],[0,.035,-.114,-.093],[0,.035,.113,-.087]])
    mesh.cyl([x+a*k,y+b*k,z+.008],[x+c*k,y+d*k,z+.008],.010*k,.009*k,5,pale,0);
}

/** Corks threaded on a weighted pole, with a rag of bunting to find it by. */
function danBuoy(mesh,length,colour) {
  addSpar(mesh,{from:[.42,-.55,0],to:[.50,1.62,.02],radius:t=>.024-.008*t,seed:88,sides:7,steps:8,crook:.02,finish:t=>[.1,.2+.3*t,.4]});
  for(let i=0;i<3;i++){
    const cork=new CylinderGeometry(.165-.02*i,.175-.015*i,.085,11).rotateZ(.04*wander(i,3)).translate(.438+.004*i,-.04+.09*i,0);
    addGeometry(mesh,cork,[.150-.02*i,.098-.01*i,.055],0);
  }
  lashing(mesh,{at:[.449,.26,.004],along:[.04,1,0],radius:.020,turns:4,rope:.008,tint:hemp});
  addShorePennant(mesh,.495,1.44,.02,length,.40,colour);
  agedCord(mesh,{points:[[.44,.02,.16],[.26,.03,.27],[.10,.05,.20],[.03,.10,.12]],radius:.009,segments:14,sides:5,tint:hemp});
}

function chest(mesh) {
  // Outside measurements stay as the crew know them: they fit her cap rail (ShoreSalvage).
  for(const side of [-1,1]){
    for(let r=0;r<3;r++){
      const y=-.145+.205*r, stock=r===1&&side>0?.8:.2+.1*r;
      board(mesh,[1.28,.196,.030],[0,y,side*.400],{seed:300+r*5+side,grain:'x',rub:.12,stock,coat:.22});
      board(mesh,[.030,.196,.77],[side*.632,y,0],{seed:330+r*5+side,rub:.1,stock:.22,coat:.22});
    }
    for(const x of [-.41,.41])board(mesh,[.085,.64,.022],[x,.07,side*.424],{seed:360+side,grain:'y',rub:.35,coat:.3});
    for(const x of [-1,1])addGeometry(mesh,bevelledBeam({width:.06,height:.62,length:.010,bevel:.002}).translate(x*.60,.06,side*.419),rust,vesselMaterial.rustedIron);
    const at=(q,y,out)=>[side*(.652+out),y,q];
    agedCord(mesh,{points:[at(-.14,.20,0),at(-.14,.10,.015),at(0,.035,.045),at(.14,.10,.015),at(.14,.20,0)],radius:.014,segments:18,sides:5,tint:hemp});
    board(mesh,[.10,.045,.86],[side*.44,-.232,0],{seed:380+side,rub:-.1});
  }
  board(mesh,[1.22,.02,.74],[0,-.21,0],{seed:390,grain:'x',rub:-.5});
  for(let r=0;r<4;r++)board(mesh,[1.35,.036,.212],[0,.408+.004*wander(r,4),-.324+.216*r],{seed:400+r*3,grain:'x',rub:.35+.2*chance(r),stock:r===2?.75:.2,coat:.08},vesselMaterial.agedDeck);
  for(const x of [-.41,.41])board(mesh,[.095,.024,.88],[x,.438,0],{seed:420+x*10,rub:.45,coat:.12});
}

function reel(mesh,y) {
  addSpar(mesh,{from:[-.60,y,0],to:[.60,y,0],radius:()=>.034,seed:501,sides:8,steps:3,finish:()=>[.1,.6,.4]});
  for(const side of [-1,1]){
    const x=side*.43;
    for(let i=0;i<5;i++){
      const at=-.32+.16*i, span=2*Math.sqrt(.41**2-Math.max(0,Math.abs(at)-.04)**2);
      board(mesh,[.034,.153,span],[x,y+at,0],{seed:510+i*3+side,rub:i===2?.4:.15,stock:i===3&&side>0?.8:.2,coat:.2});
    }
    for(const z of [-.17,.17])board(mesh,[.026,.70,.07],[x+side*.03,y,z],{seed:530+side,grain:'y',rub:.3,coat:.25});
  }
  // Old net wound on wet and dried hard.
  const wound=[];
  for(let i=0;i<=190;i++){
    const layer=Math.floor(i/95), along=(i%95)/95;
    wound.push([lerp(-.37,.37,layer%2?1-along:along)+.02*wander(i*.7,2),y+(.215+.025*layer+.015*wander(i*.4,6))*Math.cos(i*.72),(.215+.025*layer+.015*wander(i*.4,9))*Math.sin(i*.72)]);
  }
  addGeometry(mesh,new CylinderGeometry(.20,.20,.80,14).rotateZ(Math.PI/2).translate(0,y,0),scale3(twine,.5),0);
  agedCord(mesh,{points:wound,radius:.026,segments:380,sides:5,tint:[.088,.098,.080]});
}

// Where each lies when it is stood on a deck: how far its origin is above its underside.
export const restingHeight=kind=>kind==='box'?.255:0;

/** adrift adds the pole and corks the find was made fast to, and sinks it to its own waterline. */
export function buildFind(kind,adrift) {
  const mesh=new MeshBuilder();
  if(kind==='float'||kind==='keepsake'){
    const radius=kind==='float'?.215:.185, y=adrift?radius*.42:radius;
    glassFloat(mesh,[0,y,0],radius,kind==='float'?[.19,.33,.15]:[.16,.33,.19],kind==='float'?4:1);
    if(kind==='keepsake')tally(mesh,[-.01,y+.02,radius+.022],.135);
  } else if(kind==='reel')reel(mesh,adrift?.06:.42);
  else if(kind==='box')chest(mesh);
  else for(const [x,z,turn] of [[0,0,.2],[.36,.12,1.1]]){
    const u=.16*Math.cos(turn),v=.16*Math.sin(turn);
    addSpar(mesh,{from:[x-u,.05,z-v],to:[x+u,.05,z+v],radius:t=>.10-.03*(2*t-1)**2,seed:601+x,sides:9,steps:4,finish:()=>[0,.3,.75]});
  }
  if(adrift&&kind!=='cork'&&kind!=='box')danBuoy(mesh,kind==='float'?1.10:.92,kind==='float'?[.50,.125,.052]:[.33,.082,.052]);
  if(kind==='box')agedCord(mesh,{points:[[-.62,.10,.30],[-.76,.02,.42],[-.86,-.16,.36],[-.80,-.235,.18],[-.93,-.24,.05]],radius:.015,segments:20,sides:5,tint:hemp});
  return mesh.build();
}
