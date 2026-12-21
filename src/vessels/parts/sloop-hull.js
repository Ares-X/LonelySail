import { CylinderGeometry, ExtrudeGeometry, Shape, Vector2, Vector3 } from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { lerp, mix3, scale3, smooth } from '../../core/math.js';
import { vesselMaterial } from '../materials.js';
import { addGeometry } from './to-mesh.js';
import { shapedTimber } from './timber.js';

// Offsets from the moulded section in metres, height as a fraction of
// a board. The thin end of each strake lands beneath the next one's lip.
const strake=[[-.014,0],[.017,0],[.023,.052],[.009,.92],[.003,1],[-.015,1]];
const keelson=[[-.026,0],[.026,0],[.031,.012],[.031,.054],[-.031,.054],[-.031,.012]];
const levels=[0,.19,.32,.44,.55,.64,.72,.80,.873,.94,1];
const transomBreaks=[0,3,5,7,10];
const rubbingBead=[[.006,0],[.022,0],[.038,.21],[.046,.52],[.037,.84],[.020,1],[.006,1]];
const washboard=[[-.059,-.018],[.001,-.014],[.008,.160],[.004,.170],[-.058,.170]];
const cap=[[-.079,.163],[.017,.163],[.023,.169],[.021,.191],[-.078,.196]];
const railSection=[[0,-.034],[1,-.034],[1,-.006],[.965,.003],[.045,.003],[0,-.006]];
// Linear albedo shared by the shell, deck, joinery and fittings.
export const sloopStock={
  oak:[.084,.058,.039], wornOak:[.159,.124,.090], tar:[.021,.019,.015],
  hemp:[.125,.093,.058], iron:[.068,.061,.049], flax:[.383,.312,.192]
};
const {oak,tar}=sloopStock, ash=[.228,.172,.113];
const bottom=[.017,.022,.017], plank=[.124,.091,.056], smoke=[.035,.028,.023];
const white=[1,1,1];
const frames=[-3.15,-2.62,-2.05,-1.47,-.87,-.30,.28,.86,1.44,2.02,2.60,3.08];
// Rise, setback from the bow and radius of the apron, in metres.
const stem=[[.018,-.13,.034],[.23,-.02,.047],[.66,.05,.055],[1.15,.04,.065],[1.30,-.02,.049]];

function plankEnd(hull,z,s,side,offset) {
  // The garboard seats on a solid keel. Taper into the stem rabbet
  // with a real end section instead of collapsing the mould to a line.
  const heel=.022*(1-smooth(0,.14,s));
  const feather=.27+.73*smooth(0,.44,hull.halfBeam(z));
  return hull.section(0,z,s,side,heel+offset*feather);
}

function planking(mesh,hull,side,station) {
  for(let band=0;band<levels.length-1;band++){
    const wood=mix3(smoke,plank,.45+.43*Math.sin(band*8.84+side*1.6));
    const board=shapedTimber({section:strake,steps:32,frame:(offset,f,t)=>{
      const z=station(t), s=lerp(levels[band],levels[band+1],f);
      const point=plankEnd(hull,z,s,side,offset);
      // Tar at the waterline gives way to bleached shoulders between the
      // laps. The shader lays the moving wash over that old tide mark.
      const tide=point[1]-.048*Math.sin(z*4.2+side)-.029*Math.sin(z*8.6);
      const stain=smooth(-.11,.24,tide);
      const stock=mix3(bottom,wood,stain*(.91+.09*Math.cos(6*z+band)));
      const edge=f===0 ? .24 : f===1 ? .47 : f<.1 ? 1.36 : 1;
      return {point,tint:scale3(stock,edge)};
    }});
    addGeometry(mesh,board,white,vesselMaterial.planking);
  }
}

function topsides(mesh,hull,side,station,length) {
  const bead=shapedTimber({section:rubbingBead,steps:34,frame:(proud,f,t)=>{
    const z=station(t),s=.903+.035*f;
    const polish=smooth(.022,.043,proud)*(.58+.34*Math.cos(1.7*z+side));
    const tint=mix3(smoke,ash,polish);
    return {point:hull.section(0,z,s,side,proud*smooth(0,.6,hull.halfBeam(z))),tint};
  }});
  addGeometry(mesh,bead,white,vesselMaterial.planking);
  for(const section of [washboard,cap]){
    const member=shapedTimber({section,steps:32,frame:(offset,rise,t)=>{
      // Same 32 stations as the separately mounted worn cap.
      const z=side*length*(t-.5), beam=hull.halfBeam(z);
      const x=side*(beam+(offset<0?offset*smooth(0,.1,beam):offset));
      const base=section===cap?tar:oak;
      return {point:[x,hull.deck(z)+rise,z],tint:scale3(base,rise<0 ? .53 : .90)};
    }});
    addGeometry(mesh,member,white,vesselMaterial.planking);
  }
}

// The curved throat of each knee braces the gunwale against the side deck.
function sawnKnees(mesh,hull) {
  const knee=new Shape();
  knee.moveTo(0,0);knee.lineTo(.121,0);knee.lineTo(.121,.022);
  knee.quadraticCurveTo(.042,.048,.038,.165);
  knee.lineTo(0,.165);knee.closePath();
  const timber=new ExtrudeGeometry(knee,{depth:.046,curveSegments:4,bevelSegments:1,bevelThickness:.004,bevelSize:.004});
  const frame=toCreasedNormals(timber,Math.PI/5);
  for(const side of [-1,1])for(const z of frames){
    const x=side*(hull.halfBeam(z)-.056);
    const rib=frame.clone().translate(0,0,-.023).rotateY(side>0?Math.PI:0);
    rib.rotateY(-Math.atan(side*(hull.halfBeam(z-.05)-hull.halfBeam(z+.05))/.10));
    addGeometry(mesh,rib.translate(x,hull.deckSurface(z),z),oak,15);
  }
}

// Four transverse planks, bevels meeting on a recessed pitch line.
// The original sternpost and rudder bearings retain their clearance.
function transom(mesh,hull,stern,coaming) {
  for(let i=1;i<transomBreaks.length;i++){
    // Follow every plank landing, including the sharp turn of the bilge.
    // A chord through this corner would leave daylight under the counter.
    const courses=levels.slice(transomBreaks[i-1],transomBreaks[i]+1);
    const edge=courses.map(s=>{
      const [x,y]=plankEnd(hull,stern,s,1,.005);
      return new Vector2(x,y);
    });
    const outline=new Shape([...edge,...edge.map(({x,y})=>new Vector2(-x,y)).reverse()]);
    const board=new ExtrudeGeometry(outline,{
      depth:.032,bevelSize:.004,bevelOffset:-.004,bevelThickness:.005,bevelSegments:1
    });
    const timber=mix3(bottom,oak,.22*i);
    addGeometry(mesh,toCreasedNormals(board.translate(0,0,stern-.009)),timber,vesselMaterial.transom);
  }
  const rail=shapedTimber({section:railSection,steps:1,frame:(f,depth,t)=>({
    point:[(1-2*t)*hull.halfBeam(stern),hull.deckSurface(stern)+f*coaming,stern-.012-depth],
    tint:depth<0?smoke:oak
  })});
  addGeometry(mesh,rail,white,vesselMaterial.transom);
}

/** Build the Egret's clinker shell. length and coaming are measured in metres. */
export function buildSloopHull(mesh,hull,{length,coaming}) {
  const bow=length/2;
  for(const side of [-1,1]){
    // Keep the profile right-handed on both tacks. Cluster stations at
    // the stem, where half-breadth changes fastest.
    const station=t=>bow-.004-(length-.004)*(side>0?1-t:t)**1.35;
    planking(mesh,hull,side,station);
    topsides(mesh,hull,side,station,length);
  }
  const keel=shapedTimber({section:keelson,steps:32,frame:(x,rise,t)=>{
    const z=length*(t-.5);
    return {point:[x,hull.keel(z)+rise,z],tint:bottom};
  }});
  addGeometry(mesh,keel,white,vesselMaterial.planking);
  transom(mesh,hull,-bow,coaming);
  sawnKnees(mesh,hull);
  for(let i=1;i<stem.length;i++){
    const [y,z,r]=stem[i-1], [top,end,rTop]=stem[i];
    const delta=new Vector3(0,top-y,end-z);
    const apron=new CylinderGeometry(rTop,r,delta.length(),10);
    apron.rotateX(Math.atan2(delta.z,delta.y)).translate(0,(top+y)/2,bow+(end+z)/2);
    addGeometry(mesh,apron,oak,15);
  }
}

export { frames, stem };
