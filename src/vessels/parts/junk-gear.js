import { LatheGeometry, Vector2 } from 'three';
import { TAU, lerp } from '../../core/math.js';
import { vesselMaterial } from '../materials.js';
import { addGeometry } from './to-mesh.js';
import { addBoard, agedCord, bamboo, bentPole, chance, grown, lashing, wander } from './aged-timber.js';
import { oiled } from './junk-hull.js';

const manila=[.140,.108,.066], straw=[.185,.150,.090];

/** A flat coil, laid down by hand: every fake lies a little off the one under it. */
function coil(mesh,{at:[x,y,z],radius,turns,rope,tail,tint}) {
  const steps=turns*14, points=[];
  for(let i=0;i<=steps;i++){
    const t=i/14, a=TAU*t, r=radius*(1-.075*(t%4))+.022*wander(t*1.7,x*9), rise=rope*(1+1.7*Math.floor(t/4)+.35*wander(t*2.3,3));
    points.push([x+r*Math.cos(a),y+rise,z+.86*r*Math.sin(a)]);
  }
  for(const [dx,dz] of tail)points.push([x+dx,y+rope,z+dz]);
  agedCord(mesh,{points,radius:rope,segments:steps+tail.length*4,sides:6,tint});
}

/** What lives on Danxia's deck, clear of the hatch, the cargo bed, the crew's places and the way fore and aft. */
export function stowJunkGear(mesh,hull,face) {
  const deck=hull.deckSurface;
  coil(mesh,{at:[-.66,deck(3.55),3.55],radius:.27,turns:11,rope:.017,tail:[[.33,-.10],[.40,-.34],[.24,-.52]],tint:manila});
  // Hatch: a coaming of heavy boards and six loose covers, none of them the same age.
  addBoard(mesh,[-.58,.70,.50],[.58,.855,1.58],{seed:5300,grain:'z',coat:.5,rub:-.1,stock:oiled(.2)});
  for(const side of [-1,1])addBoard(mesh,[side*.55-.036,.84,.48],[side*.55+.036,.957,1.60],{seed:5310+side,grain:'z',coat:.3,rub:.3,stock:oiled(.2),bevel:.010});
  for(const z of [.53,1.55])addBoard(mesh,[-.53,.84,z-.036],[.53,.952,z+.036],{seed:5320+Math.round(z*9),grain:'x',coat:.3,rub:.25,stock:oiled(.25),bevel:.010});
  for(let i=0;i<6;i++){
    const x=-.50+i*.17;
    addBoard(mesh,[x,.862,.575],[x+.160,.912+.006*chance(i+.4),1.505],{seed:5330+i*15,grain:'z',coat:i===2?.05:.22,rub:.30,stock:oiled(i===2?.85:.35*chance(i)),skew:.010*wander(i*2.1,6)});
  }
  // The water jar stands in a grommet of rope with a board and a stone on top.
  const jar=[-1.02,deck(1.96),1.96], glaze=[.060,.034,.019];
  const profile=[[.001,.0],[.105,0],[.128,.035],[.172,.16],[.184,.26],[.160,.36],[.112,.415],[.098,.432],[.106,.452],[.098,.462],[.084,.445],[.078,.40]].map(([r,y])=>new Vector2(r,y));
  addGeometry(mesh,new LatheGeometry(profile,20).translate(...jar),glaze,vesselMaterial.rustedIron);
  coil(mesh,{at:jar,radius:.17,turns:3,rope:.020,tail:[],tint:straw});
  addBoard(mesh,[jar[0]-.115,jar[1]+.462,jar[2]-.10],[jar[0]+.11,jar[1]+.484,jar[2]+.11],{seed:5400,grain:'x',coat:0,rub:.4,stock:oiled(.3)});
  lashing(mesh,{at:[jar[0],jar[1]+.418,jar[2]],along:[0,1,0],radius:.105,turns:2,rope:.007,tint:manila,sides:4});
  // Spare battens and a sounding pole, lashed under the port rail.
  for(let k=0;k<3;k++){
    const z0=-1.15+.24*k,z1=2.65-.33*k;
    bentPole(mesh,{points:[0,.33,.66,1].map(t=>{ const z=lerp(z0,z1,t),p=face(-1,z,0); return [p[0]+.115+.052*(k%2),deck(z)+.055+.052*k,z]; }),
      radius:t=>.027-.006*t,seed:5500+k*11,history:[0,.05,grown(bamboo,k===1?.65:.1)],nodes:.31,sides:8});
  }
  for(const z of [-.55,1.35]){ const p=face(-1,z,0); lashing(mesh,{at:[p[0]+.135,deck(z)+.10,z],along:[0,0,1],radius:.082,turns:3,rope:.009,tint:manila}); }
  // Fenders of plaited straw hang where she is hauled alongside.
  for(const [side,z] of [[-1,-1.35],[-1,1.75],[1,2.05]]){
    const [x,y]=face(side,z,.9,.066), drop=.36;
    lashing(mesh,{at:[x+side*.022,y-drop,z],along:[.06*side,1,.04],radius:.030,turns:7,rope:.020,tint:straw,round:10});
    agedCord(mesh,{points:[[x+side*.02,y-drop+.14,z],[x+side*.012,y-.05,z+.01],[x-side*.03,y+.075,z],[x-side*.13,y+.03,z]],radius:.010,segments:10,sides:5,tint:manila});
  }
}
