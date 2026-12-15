import { ExtrudeGeometry, Path, Shape, Vector3 } from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { lerp } from '../../core/math.js';
import { vesselMaterial } from '../materials.js';
import { bevelledBeam, shapedTimber } from './timber.js';
import { layCord, roundStock } from './fittings.js';
import { addGeometry } from './to-mesh.js';

export const companion=-.36;
const front=1.66, floor=.637, sill=.831, lintel=1.054;
const lights=[[-.10,.19],[.32,.61],[.77,1.06]];
const roofSection=[[-.5,-.054],[.5,-.054],[.5,-.008],[.46,0],[-.46,0],[-.5,-.008]];
const runnerSection=[[.211,0],[.264,0],[.264,.045],[.259,.05],[.244,.05],[.239,.045],[.239,.006],[.211,.006]];
const hatchSection=[[-.055,-.034],[.055,-.034],[.055,-.005],[.050,0],[-.050,0],[-.055,-.005]];
const halfBeam=z=>lerp(.555,.489,(z-companion)/(front-companion));
export const roof=(x,z=0)=>1.245+.050*z-.103*(x/halfBeam(z))**2;
export const hatch=(x,z,h=0)=>[x,1.325+.047*z-.029*(x/.237)**2+h,z];

// Cut through the whole thickness of the timber before the bevel is made.
// The return along the sill catches light without a glass or shadow card.
function openLight(panel,lo,hi,base,top) {
  const edge=new Path();
  edge.moveTo(lo,base); edge.lineTo(hi,base);
  edge.lineTo(hi,top); edge.lineTo(lo,top); edge.closePath();
  panel.holes.push(edge);
}

function joinery(panel,thickness) {
  const bevel=.008;
  return new ExtrudeGeometry(panel,{depth:thickness-2*bevel,bevelSize:bevel,bevelThickness:bevel,
    bevelOffset:-bevel,bevelSegments:1,curveSegments:4}).translate(0,0,bevel);
}

function walls(mesh,{oak,wornOak,iron,tar}) {
  for(const side of [-1,1]){
    const sideWall=new Shape();
    const aft=companion+.043,bow=front-.043;
    sideWall.moveTo(side*aft,floor);sideWall.lineTo(side*bow,floor);
    sideWall.lineTo(side*bow,roof(halfBeam(bow),bow));sideWall.lineTo(side*aft,roof(halfBeam(aft),aft));
    for(const [from,to] of lights)openLight(sideWall,side*from,side*to,sill,lintel);
    const plank=joinery(sideWall,.052),p=plank.attributes.position;
    for(let i=0;i<p.count;i++){
      const z=side*p.getX(i);
      p.setXYZ(i,side*(halfBeam(z)-p.getZ(i)),p.getY(i),z);
    }
    addGeometry(mesh,toCreasedNormals(plank),wornOak,15);
    const latch=roundStock({from:[side*.474,.765,companion],to:[side*.474,.765,companion-.028],radius:.023,tip:.019});
    addGeometry(mesh,latch,iron,vesselMaterial.forgedIron);
  }
  for(const z of [front,companion]){
    const width=halfBeam(z),outline=new Shape();
    outline.moveTo(-width,floor);outline.lineTo(width,floor);
    for(let i=0;i<=8;i++){
      const x=width*(1-i/4);
      outline.lineTo(x,roof(x,z));
    }
    if(z===companion){
      for(const side of [-1,1])openLight(outline,side*.252,side*.480,.858,1.094);
      openLight(outline,-.205,.205,.658,roof(0,z)-.038);
    }
    const panel=joinery(outline,.048);
    addGeometry(mesh,panel.translate(0,0,z===front?front-.048:companion),oak,vesselMaterial.transom);
  }
  const berth=bevelledBeam({width:.96,height:.04,length:front-companion-.08,bevel:.006});
  addGeometry(mesh,berth.translate(0,.645,(front+companion)/2),tar,15);
  for(let j=0;j<3;j++){
    const drop=bevelledBeam({width:.40,height:.095,length:.042,bevel:.005});
    addGeometry(mesh,drop.translate(0,.695+j*.102,companion+.033),j===1?wornOak:oak,vesselMaterial.transom);
  }
}

function grabRail(mesh,oak) {
  // A single sawn strip with two hand spaces and three feet.
  const profile=new Shape(),length=1.43,depth=.054;
  profile.moveTo(0,0);profile.lineTo(0,.035);
  profile.quadraticCurveTo(.032,.12,.14,.12);profile.lineTo(length-.14,.12);
  profile.quadraticCurveTo(length-.032,.12,length,.035);profile.lineTo(length,0);
  for(const start of [.78,.065]){
    const end=start+.59;
    profile.lineTo(end,0);profile.quadraticCurveTo(end,.074,end-.075,.074);
    profile.lineTo(start+.075,.074);profile.quadraticCurveTo(start,.074,start,0);
  }
  const handle=joinery(profile,depth),p=handle.attributes.position;
  for(let i=0;i<p.count;i++){
    const z=-.255+p.getX(i),x=-.361+.016*p.getX(i)/length+depth/2-p.getZ(i);
    p.setXYZ(i,x,roof(x,z)+.031+p.getY(i),z);
  }
  addGeometry(mesh,toCreasedNormals(handle),oak,15);
}

/** Crown boards and companionway of the Egret. All stations in metres. */
export function buildCuddy(mesh,wood) {
  walls(mesh,wood);
  for(let i=0;i<7;i++){
    const board=shapedTimber({section:roofSection,steps:3,frame:(f,depth,t)=>{
      const z=lerp(companion-.09,front+.06,t);
      const x=(halfBeam(z)+.045)*(2*(i+.5+f)/7-1);
      return {point:[x,roof(x,z)+.032+depth,z],tint:depth<0?wood.tar:wood.wornOak};
    }});
    addGeometry(mesh,board,i%3?[1,1,1]:[.8,.8,.8],15);
  }
  grabRail(mesh,wood.oak);
}

/** Cambered sliding hatch and its two runners. The pull sits 41 mm above the boards. */
export function buildHatch(mesh,{wornOak,oak,iron}) {
  for(const side of [-1,1]){
    const runner=shapedTimber({section:runnerSection,steps:1,frame:(x,h,t)=>{
      const z=.005+side*.81*(t-.5);
      return {point:[side*x,roof(x,z)+.03+h,z],tint:h>.044?wornOak:oak};
    }});
    addGeometry(mesh,runner,[1,1,1],15);
  }
  for(let i=0;i<5;i++){
    const cover=shapedTimber({section:hatchSection,steps:6,frame:(offset,depth,t)=>{
      const x=.237*(1-2*t),z=-.17+(i+.5)*.11+offset;
      return {point:hatch(x,z,depth),tint:depth<0?oak:wornOak};
    }});
    const tone=.85+.1*Math.sin(i*2.8);
    addGeometry(mesh,cover,[tone,tone,tone],vesselMaterial.transom);
  }
  const at=(x,h)=>hatch(x,-.092,h);
  for(const x of [-.085,.085]){
    addGeometry(mesh,roundStock({from:at(x,0),to:at(x,.041),radius:.014,tip:.012,sides:7,open:true}),iron,2);
  }
  addGeometry(mesh,roundStock({from:at(-.09,.041),to:at(.09,.041),radius:.016}),wornOak,vesselMaterial.transom);
}

/** A corked seine draped over the roof and a separate coil on the cockpit sole. */
export function buildTackle(mesh,{wornOak,hemp,tar}) {
  function net(u,v){
    const z=.26+1.10*v+.045*Math.sin(9*u+3*v),edge=halfBeam(z)+.043;
    const x=.28+.42*u+.026*Math.sin(v*9.1), spill=Math.max(0,x-edge);
    return [x-.75*spill,roof(Math.min(x,edge),z)+.046+.040*Math.sin(Math.PI*u)*Math.sin(3.5*Math.PI*v)-2.35*spill,z];
  }
  for(let row=0;row<10;row++){
    const v=row/10,w=(row+1)/10;
    for(let k=0;k<7;k++){
      const to=net((k+1)/7,w);
      addGeometry(mesh,roundStock({from:net(k/7,v),to,radius:.007,sides:4,open:true}),hemp,2);
      if(k<6)addGeometry(mesh,roundStock({from:net((k+2)/7,v),to,radius:.006,sides:4,open:true}),tar,2);
    }
    addGeometry(mesh,roundStock({from:net(1,v),to:net(1,w),radius:.015,sides:6,open:true}),hemp,2);
  }
  for(let i=0;i<5;i++){
    const [x,y,z]=net(.97,.08+i*.204);
    const cork=roundStock({from:[x,y+.019,z-.06],to:[x,y+.018,z+.06],radius:.034,tip:.038,sides:7});
    addGeometry(mesh,cork,wornOak,15);
  }
  const points=Array.from({length:51},(_,i)=>{
    const t=i*.43;
    return new Vector3(.36+(.107+.004*t)*Math.cos(t),.528+.004*t/Math.PI,-1.24+.185*Math.sin(t));
  });
  layCord(mesh,{points,radius:.014,segments:50,sides:5,tone:.197});
  return net(0,0);
}
