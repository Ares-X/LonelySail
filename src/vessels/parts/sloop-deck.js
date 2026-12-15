import { BufferAttribute, CircleGeometry, CylinderGeometry, LatheGeometry, Vector2, Vector3 } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mix3, scale3, smooth } from '../../core/math.js';
import { vesselMaterial } from '../materials.js';
import { sloopStock } from './sloop-hull.js';
import { layCord } from './fittings.js';
import { addGeometry } from './to-mesh.js';
import { bevelledBeam, shapedTimber } from './timber.js';

const {oak,wornOak,iron}=sloopStock;
const pale=[.175,.142,.102], dark=[.053,.039,.029], pitch=[.012,.011,.009];
const natural=[1,1,1];
// Cross-section: lateral fraction of a board and height below the walking
// surface (metres). Oakum lies in the shadow under each 4 mm arris.
const plank=[[-.5,-.03],[.5,-.03],[.5,-.005],[.46,0],[-.46,0],[-.5,-.005]];
const lining=[[-.009,0],[.026,0],[.026,.94],[.020,1],[-.009,1]];
const horn=[[.012,-.136],[.018,-.128],[.022,-.052],[.022,.052],[.018,.128],[.012,.136]];
// The crown wears back to polished iron. Rust survives around its rim.
const nail=new CircleGeometry(.009,7).rotateX(-Math.PI/2);
const oxide=new BufferAttribute(new Float32Array(nail.attributes.position.count*3),3);
oxide.setXYZ(0,.13,.119,.09);
for(let i=1;i<oxide.count;i++)oxide.setXYZ(i,.115,.034,.011);
nail.setAttribute('color',oxide);
const bolt=new CylinderGeometry(.012,.014,.007,6);

function planks(mesh,hull,{from,to,lo,hi,count,height}) {
  const width=(hi-lo)/count;
  // The sole has a gentler rise than the foredeck. Keep chord error
  // under two millimetres on both standing surfaces.
  const span=height===hull.cockpit.sole ? .65 : .50;
  const steps=Math.ceil((to-from)/span);
  for(let i=0;i<count;i++){
    const mid=lo+width*(i+.5);
    const stock=mix3(dark,pale,.47+.34*Math.sin(2.82*i+lo)+.14*Math.sin(i*1.27));
    const timber=shapedTimber({section:plank,steps,frame:(across,depth,t)=>{
      const z=from+t*(to-from), x=(mid+across*width)*hull.halfBeam(z);
      // Salt bleaches the walked line. Water sits longer at the edges
      // of the sole and under the knees, darkening the end grain.
      const damp=smooth(.51,.95,Math.abs(mid))*(.34+.14*Math.cos(6*z+i));
      const track=height===hull.cockpit.sole ? Math.abs(x+.09) : Math.abs(Math.abs(x)-.72);
      const footfall=(1-smooth(.06,.36,track))*(.54+.17*Math.cos(z*3+i));
      const grain=scale3(stock,1-damp+.10*Math.sin(z*4+i));
      const tint=depth<0?pitch:mix3(grain,pale,footfall);
      return {point:[x,height(z)+depth,z],tint};
    }});
    addGeometry(mesh,timber,natural,vesselMaterial.washDeck);
    if(to-from<.4)continue;
    // Clinch the nails over the end beams, leaving enough edge distance at the bow.
    for(const z of [from+.068,to-.068]){
      const beam=hull.halfBeam(z);
      if(width*beam<.07)continue;
      for(const offset of [-.24,.24]){
        const x=(mid+offset*width)*beam;
        addGeometry(mesh,nail.clone().translate(x,height(z)+.002,z),natural,vesselMaterial.forgedIron);
      }
    }
  }
}

function cockpitSides(mesh,hull) {
  const {from,to,width,sole}=hull.cockpit;
  for(const side of [-1,1]){
    const liner=shapedTimber({section:lining,steps:8,frame:(offset,h,t)=>{
      const z=side>0?from+t*(to-from):to-t*(to-from);
      const y=sole(z)+(hull.deckSurface(z)-sole(z)-.002)*h;
      return {point:[side*(width*hull.halfBeam(z)+offset),y,z],tint:h>.9?wornOak:scale3(oak,.58)};
    }});
    addGeometry(mesh,liner,natural,15);
  }
  for(const z of [from,to]){
    const span=2*width*hull.halfBeam(z), h=hull.deckSurface(z)-sole(z);
    const beam=bevelledBeam({width:span,height:h,length:.049,bevel:.005});
    addGeometry(mesh,beam.translate(0,sole(z)+h/2,z+(z===from?-.022:.022)),oak,vesselMaterial.transom);
  }
}

// The thwart top remains at the seated helmsman's hip. Its two oak feet
// are scribed to the curved sole rather than poking through the shell.
function thwart(mesh,hull,{seatY,seatZ}) {
  const bottom=hull.cockpit.sole(seatZ),thickness=.068;
  const height=seatY-thickness-bottom;
  for(const side of [-1,1]){
    const x=side*(hull.halfBeam(seatZ)*hull.cockpit.width-.076);
    const foot=bevelledBeam({width:.080,height,length:.192,bevel:.009});
    addGeometry(mesh,foot.translate(x,bottom+height/2,seatZ),oak,15);
    const tie=bevelledBeam({width:.113,height:.024,length:.224,bevel:.004});
    addGeometry(mesh,tie.translate(x,bottom+.012,seatZ),iron,vesselMaterial.forgedIron);
    for(const dz of [-.067,.067]) addGeometry(mesh,nail.clone().translate(x,seatY+.001,seatZ+dz),natural,vesselMaterial.forgedIron);
  }
  for(const dz of [-.064,.081]){
    const seat=new RoundedBoxGeometry(1.54,thickness,.132,1,.008);
    addGeometry(mesh,seat.translate(0,seatY-thickness/2,seatZ+dz),wornOak,vesselMaterial.transom);
  }
}

// Pass below each horn and separate the two crossings by more than a
// rope diameter. The returning tail runs down the inboard leg to the deck.
function hitch(mesh,x,y,z) {
  const points=[new Vector3(x-.028,y+.011,z+.251),new Vector3(x-.054,y+.025,z+.14),
    new Vector3(x-.035,y+.044,z+.098)];
  for(let i=0;i<=18;i++){
    const a=i*Math.PI/12, pass=.013*Math.sin(a)**3;
    points.push(new Vector3(x+.044*Math.sin(2*a),y+.097-.048*Math.cos(2*a)+pass,z+.096*Math.cos(a)));
  }
  points.push(new Vector3(x-.047,y+.104,z+.046),new Vector3(x-.055,y+.047,z+.048),
    new Vector3(x-.058,y+.015,z-.09),new Vector3(x-.048,y+.012,z-.245));
  layCord(mesh,{points,radius:.009,segments:59,tone:.106});
}

function mooringCleat(mesh,hull,side,z) {
  const x=side*.879*hull.halfBeam(z), y=hull.deckSurface(z);
  const bed=bevelledBeam({width:.086,height:.022,length:.228,bevel:.006});
  addGeometry(mesh,bed.translate(x,y+.009,z),oak,15);
  const horns=new LatheGeometry(horn.map(([r,h])=>new Vector2(r,h)),10);
  addGeometry(mesh,horns.rotateX(Math.PI/2).translate(x,y+.091,z),iron,vesselMaterial.forgedIron);
  for(const sign of [-1,1]){
    const tip=new CircleGeometry(horn[0][0],10,-Math.PI/2);
    if(sign<0)tip.rotateY(Math.PI);
    addGeometry(mesh,tip.translate(x,y+.091,z+sign*horn.at(-1)[1]),iron,vesselMaterial.forgedIron);
    const leg=new CylinderGeometry(.019,.024,.072,8);
    addGeometry(mesh,leg.translate(x,y+.053,z+sign*.045),iron,vesselMaterial.forgedIron);
    addGeometry(mesh,bolt.clone().translate(x,y+.022,z+sign*.091),iron,vesselMaterial.forgedIron);
  }
  if(side>0)hitch(mesh,x,y,z);
}

/** Fit side decks and cockpit directly to the walking surfaces. All distances in metres. */
export function buildSloopDeck(mesh,hull,{length,seatY,seatZ}) {
  const {from,to,width,sole}=hull.cockpit;
  const bow=length/2-.013, height=hull.deckSurface;
  const edge=.985;
  planks(mesh,hull,{from:-length/2,to:from,lo:-edge,hi:edge,count:14,height});
  planks(mesh,hull,{from:to,to:bow,lo:-edge,hi:edge,count:16,height});
  planks(mesh,hull,{from,to,lo:-width,hi:width,count:13,height:sole});
  for(const side of [-1,1]){
    const lo=side<0?-edge:width,hi=side<0?-width:edge;
    planks(mesh,hull,{from,to,lo,hi,count:2,height});
    mooringCleat(mesh,hull,side,-1.19);
  }
  cockpitSides(mesh,hull);
  thwart(mesh,hull,{seatY,seatZ});
}
