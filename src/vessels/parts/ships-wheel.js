import { CylinderGeometry, LatheGeometry, Shape, ExtrudeGeometry, Vector2 } from 'three';
import { TAU, lerp } from '../../core/math.js';
import { vesselMaterial } from '../materials.js';
import { finished } from './carving.js';
import { addBoard, agedCord, sawn } from './aged-timber.js';
import { bevelledBeam } from './timber.js';
import { addGeometry } from './to-mesh.js';

const white=[1,1,1], iron=[.050,.036,.027];
const {agedTimber,agedBronze,rustedIron}=vesselMaterial;
const lathe=(rows,sides)=>new LatheGeometry(rows.map(([r,y])=>new Vector2(r,y)),sides);

/** An old wheel in the frame of its own axle. stock is the timber, bright the history of its metal. */
export function buildAgedWheel(wheel,{stock,worn,metal}) {
  // Eight felloes, scarfed end to end between two bronze rings. Hands have blackened them.
  for(let k=0;k<8;k++){
    const rim=new Shape(), a0=k*TAU/8+.012, a1=(k+1)*TAU/8-.012;
    rim.absarc(0,0,.512,a0,a1,false);rim.absarc(0,0,.428,a1,a0,true);
    const felloe=new ExtrudeGeometry(rim,{depth:.066,curveSegments:6,bevelSize:.012,bevelOffset:-.012,bevelThickness:.012,bevelSegments:1}).translate(0,0,-.033);
    addGeometry(wheel,sawn(felloe,{seed:12000+k*9,grain:k%4<2?'y':'x',coat:.12,rub:.55,stock:k===5?stock:worn}),white,agedTimber);
    // One spoke stands a turned ring higher than the rest, so a hand finds amidships in the dark.
    const spoke=lathe([[.001,.09],[.030,.09],[.030,.14],[.022,.17],[.034,.27],[.026,.36],[.036,.40],[.036,.54],[.024,.56],[.040,.61],[.044,.66],[.032,.72],[.020,.735],[.001,.74]],9);
    addGeometry(wheel,sawn(spoke,{seed:12100+k*7,grain:'y',coat:.10,rub:.45,stock:worn,wear:(x,y)=>y>.56?.4:0}).rotateZ(-k*TAU/8),white,agedTimber);
    if(k===0)addGeometry(wheel,finished(lathe([[.041,.575],[.047,.58],[.047,.60],[.041,.605]],10),metal),white,agedBronze);
  }
  for(const face of [-.036,.036])addGeometry(wheel,finished(lathe([[.455,-.004],[.485,-.004],[.485,.004],[.455,.004],[.455,-.004]],40).rotateX(Math.PI/2).translate(0,0,face),metal),white,agedBronze);
  const drum=(r0,r1,z0,z1,seed)=>addGeometry(wheel,sawn(new CylinderGeometry(r1,r0,z1-z0,16).rotateX(Math.PI/2),{seed,grain:'z',coat:.25,rub:.25,stock}).translate(0,0,(z0+z1)/2),white,agedTimber);
  drum(.128,.105,-.075,.075,12300);
  addGeometry(wheel,finished(lathe([[.001,-.105],[.030,-.10],[.075,-.085],[.112,-.075],[.112,-.066]],16).rotateX(Math.PI/2),metal),white,agedBronze);
  wheel.cyl([0,0,.075],[0,0,.545],.046,.046,10,iron,rustedIron);
  drum(.115,.115,.177,.407,12320);drum(.135,.135,.165,.180,12330);drum(.135,.135,.402,.417,12340);
}

/** The stand it turns in, with the tiller rope led down through the deck. */
export function addWheelStand(mesh,[x,y,z],deckY,{stock,metal,hemp}) {
  const height=y-deckY;
  addBoard(mesh,[x-.26,deckY-.01,z+.055],[x+.26,deckY+.055,z+.55],{seed:12400,grain:'x',coat:.35,rub:.35,stock,bevel:.016});
  for(const d of [.105,.480]){
    const cheek=new Shape([[-.17,.05],[.17,.05],[.165,.12],[.085,.24],[.080,height-.20],[.105,height-.10],[.095,height+.02],[.045,height+.085],[-.045,height+.085],[-.095,height+.02],[-.105,height-.10],[-.080,height-.20],[-.085,.24],[-.165,.12]].map(([a,b])=>new Vector2(a,b)));
    const board=new ExtrudeGeometry(cheek,{depth:.06,bevelSize:.008,bevelOffset:-.008,bevelThickness:.008,bevelSegments:1}).translate(0,0,-.03);
    addGeometry(mesh,sawn(board,{seed:12420+Math.round(d*30),grain:'y',coat:.40,rub:.18,stock}).translate(x,deckY,z+d),white,agedTimber);
    addGeometry(mesh,finished(new CylinderGeometry(.064,.064,.085,14).rotateX(Math.PI/2),metal).translate(x,y,z+d),white,agedBronze);
  }
  addGeometry(mesh,sawn(bevelledBeam({width:.07,height:.07,length:.36,bevel:.01}),{seed:12460,coat:.3,rub:.2,stock}).translate(x,deckY+.34,z+.29),white,agedTimber);
  // As one fall pays out the other hauls in, so the turns on the drum never change.
  const turns=9, points=[[x+.137,deckY+.02,z+.200]];
  for(let i=0;i<=54;i++){ const t=i/54, a=TAU*turns/2*t; points.push([x+.137*Math.cos(a),y+.137*Math.sin(a),z+lerp(.200,.386,t)]); }
  points.push([x-.137,deckY+.02,z+.386]);
  agedCord(mesh,{points,radius:.020,segments:130,sides:6,tint:hemp});
}
