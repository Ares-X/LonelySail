import { CircleGeometry, CylinderGeometry, LatheGeometry, Vector2, Vector3 } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { smooth } from '../../core/math.js';
import { vesselMaterial } from '../materials.js';
import { sloopStock } from './sloop-hull.js';
import { addGeometry } from './to-mesh.js';
import { bevelledBeam, shapedTimber } from './timber.js';
import { agedCord, boardCut, buttedStations, chance, sawn, wander } from './aged-timber.js';

const {iron,rust}=sloopStock;
const natural=[1,1,1];
// Cross-section: lateral fraction of a board and height below the walking surface (metres). Traffic has rounded the
// arrises; the seam between two boards drops 13 mm to its line of old pitch.
const plank=[[-.5,-.03],[.5,-.03],[.5,-.013],[.479,-.013],[.474,-.005],[.432,0],[-.432,0],[-.474,-.005],[-.479,-.013],[-.5,-.013]];
const lining=[[-.009,0],[.026,0],[.026,.94],[.020,1],[-.009,1]];
const horn=[[.012,-.136],[.018,-.128],[.022,-.052],[.022,.052],[.018,.128],[.012,.136]];
const nail=new CircleGeometry(.009,7).rotateX(-Math.PI/2);
const bolt=new CylinderGeometry(.012,.014,.007,6);

// Deck boards replaced over the years, by the area they lie in and their place across it.
const renewedDeck={fore:[4,11],sole:[3,9],aft:[8],side:[]};

function planks(mesh,hull,{from,to,lo,hi,count,height,area}) {
  const width=(hi-lo)/count, long=to-from, areaSeed={fore:2000,sole:3000,aft:4000,side:lo<0?5000:5200}[area];
  for(let i=0;i<count;i++){
    const mid=lo+width*(i+.5);
    // Two lengths to a run, the butts shifted from board to board.
    const joint=long>1.2 ? from+long*(i%2?.63:.34)+.14*wander(i*1.7,areaSeed) : to;
    const cuts=joint<to?[from,joint,to]:[from,to];
    for(let k=0;k<cuts.length-1;k++){
      const seed=areaSeed+13*(2*i+k)+(i*6+k*5)%13, fresh=k===0 && renewedDeck[area].includes(i);
      const stock=fresh?.70:.04+.30*chance(seed), start=cuts[k], run=cuts[k+1]-start;
      // The sole has a gentler rise than the foredeck; the spacing keeps chord error under two millimetres on both.
      const knots=buttedStations(run,.24), last=knots.length-1;
      const set=(fresh?.0012:0)-.0012*chance(seed+3);
      const timber=shapedTimber({section:plank,steps:last,frame:(across,depth,t)=>{
        const n=Math.round(t*last), z=start+run*knots[n], beam=hull.halfBeam(z);
        const sunk=n===0&&k>0 || n===last&&k<cuts.length-2;
        // Worn corners and shakes leave no board edge quite straight. The pitch between them takes up the difference.
        const edge=Math.abs(across)>.4 && Math.abs(across)<.5 ? .016*wander(z*4.3,seed+(across>0?1:2)) : 0;
        const x=(mid+(across+edge)*width)*beam;
        // Boots polish the way forward and the place before the thwart; water sits along the sides and under the knees.
        const track=height===hull.cockpit.sole ? Math.abs(x+.09) : Math.abs(Math.abs(x)-.72);
        const walked=1-smooth(.08,.40,track), tread=walked*(.78+.2*wander(z*1.6,i*.4+9))-.13*(1-walked);
        const wetSide=smooth(.62,.98,Math.abs(mid))*(.36+.14*wander(z*3,i));
        const seam=depth<-.01;
        const top=height(z)+depth+(depth>-.01?set:0)-(sunk&&!seam?.007:0);
        return {point:[x,top,z],tint:[seam?1:.10,seam?-.72:sunk?-.6:tread-wetSide,stock],cut:boardCut(seed,z,across+edge+.5,depth)};
      }});
      addGeometry(mesh,timber,natural,vesselMaterial.agedDeck);
    }
    if(to-from<.4)continue;
    // Clinch the nails over the end beams, leaving enough edge distance at the bow.
    for(const z of [from+.068,to-.068]){
      const beam=hull.halfBeam(z);
      if(width*beam<.07)continue;
      for(const offset of [-.24,.24]){
        const x=(mid+offset*width)*beam;
        addGeometry(mesh,nail.clone().translate(x,height(z)+.002,z),rust,vesselMaterial.rustedIron);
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
      return {point:[side*(width*hull.halfBeam(z)+offset),y,z],tint:[.35,h>.9?.45:h<.1?-.55:-.12,.15],
        cut:boardCut(5400+(side>0?13:0),z,offset>.02||offset<0?h:.5+offset*8)};
    }});
    addGeometry(mesh,liner,natural,vesselMaterial.agedTimber);
  }
  for(const z of [from,to]){
    const span=2*width*hull.halfBeam(z), h=hull.deckSurface(z)-sole(z);
    const beam=bevelledBeam({width:span,height:h,length:.049,bevel:.005});
    const sill=sawn(beam,{seed:5430+(z===from?8:0),grain:'x',coat:.2,rub:.1,wear:(x,y)=>.5*smooth(h*.3,h*.5,y)*(1-smooth(.25,.7,Math.abs(x)))});
    addGeometry(mesh,sill.translate(0,sole(z)+h/2,z+(z===from?-.022:.022)),natural,vesselMaterial.agedTimber);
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
    addGeometry(mesh,sawn(foot,{seed:5460,grain:'y',coat:.3}).translate(x,bottom+height/2,seatZ),natural,vesselMaterial.agedTimber);
    const tie=bevelledBeam({width:.113,height:.024,length:.224,bevel:.004});
    addGeometry(mesh,tie.translate(x,bottom+.012,seatZ),iron,vesselMaterial.rustedIron);
    for(const dz of [-.067,.067]) addGeometry(mesh,nail.clone().translate(x,seatY+.001,seatZ+dz),rust,vesselMaterial.rustedIron);
  }
  for(const dz of [-.064,.081]){
    // Sat smooth over the years where he steers from, and grey towards the ends.
    const seat=sawn(new RoundedBoxGeometry(1.54,thickness,.132,2,.012),{seed:5480+(dz>0?9:0),grain:'x',rub:.02,stock:dz>0?.55:.12,
      wear:x=>.75*Math.exp(-(((x+.2)/.34)**2))});
    addGeometry(mesh,seat.translate(0,seatY-thickness/2,seatZ+dz),natural,vesselMaterial.agedTimber);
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
  agedCord(mesh,{points,radius:.009,segments:120,sides:8,tint:sloopStock.hemp,cutEnds:true});
}

function mooringCleat(mesh,hull,side,z) {
  const x=side*.879*hull.halfBeam(z), y=hull.deckSurface(z);
  const bed=bevelledBeam({width:.086,height:.022,length:.228,bevel:.006});
  addGeometry(mesh,sawn(bed,{seed:5510,coat:.4}).translate(x,y+.009,z),natural,vesselMaterial.agedTimber);
  const horns=new LatheGeometry(horn.map(([r,h])=>new Vector2(r,h)),10);
  addGeometry(mesh,horns.rotateX(Math.PI/2).translate(x,y+.091,z),iron,vesselMaterial.rustedIron);
  for(const sign of [-1,1]){
    const tip=new CircleGeometry(horn[0][0],10,-Math.PI/2);
    if(sign<0)tip.rotateY(Math.PI);
    addGeometry(mesh,tip.translate(x,y+.091,z+sign*horn.at(-1)[1]),iron,vesselMaterial.rustedIron);
    const leg=new CylinderGeometry(.019,.024,.072,8);
    addGeometry(mesh,leg.translate(x,y+.053,z+sign*.045),iron,vesselMaterial.rustedIron);
    addGeometry(mesh,bolt.clone().translate(x,y+.022,z+sign*.091),iron,vesselMaterial.rustedIron);
  }
  if(side>0)hitch(mesh,x,y,z);
}

/** Fit side decks and cockpit directly to the walking surfaces. All distances in metres. */
export function buildSloopDeck(mesh,hull,{length,seatY,seatZ}) {
  const {from,to,width,sole}=hull.cockpit;
  const bow=length/2-.013, height=hull.deckSurface;
  const edge=.985;
  planks(mesh,hull,{from:-length/2,to:from,lo:-edge,hi:edge,count:14,height,area:'aft'});
  planks(mesh,hull,{from:to,to:bow,lo:-edge,hi:edge,count:16,height,area:'fore'});
  planks(mesh,hull,{from,to,lo:-width,hi:width,count:13,height:sole,area:'sole'});
  for(const side of [-1,1]){
    const lo=side<0?-edge:width,hi=side<0?-width:edge;
    planks(mesh,hull,{from,to,lo,hi,count:2,height,area:'side'});
    mooringCleat(mesh,hull,side,-1.19);
  }
  cockpitSides(mesh,hull);
  thwart(mesh,hull,{seatY,seatZ});
}
