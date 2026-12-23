import { ExtrudeGeometry, Shape, Vector2 } from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, lerp, smooth } from '../../core/math.js';
import { vesselMaterial } from '../materials.js';
import { addGeometry } from './to-mesh.js';
import { shapedTimber } from './timber.js';
import { boardCut, buttedStations, chance, sawn, sweptTimber, wander } from './aged-timber.js';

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
  tar:[.021,.019,.015], rust:[.10,.05,.028],
  hemp:[.125,.093,.058], iron:[.068,.061,.049], flax:[.383,.312,.192]
};
const white=[1,1,1];
// Twelve frames at an even room and space. The shader sets its fastenings and their rust by the same stations.
const frames=Array.from({length:12},(_,i)=>-3.15+.565*i);
// Rise, setback from the bow and radius of the apron, in metres.
const stem=[[.018,-.13,.034],[.23,-.02,.047],[.66,.05,.055],[1.15,.04,.065],[1.30,-.02,.049]];

function plankEnd(hull,z,s,side,offset) {
  // The garboard seats on a solid keel. Taper into the stem rabbet
  // with a real end section instead of collapsing the mould to a line.
  const heel=.022*(1-smooth(0,.14,s));
  const feather=.27+.73*smooth(0,.44,hull.halfBeam(z));
  return hull.section(0,z,s,side,heel+offset*feather);
}

// Strakes are too long for one tree. Each is made up of two or three boards butted on a frame,
// with the butts of neighbouring strakes kept well apart.
function strakeButts(band,side,stern,bow) {
  const jog=.17*wander(band*2.7,side+3);
  return band%2 ? [stern,-.33+jog+.2*side,1.78-jog,bow] : [stern,-1.52+jog,.79+.16*side+jog,bow];
}
// Boards put in since she was built, by side, strake and place in the strake counted from the stern.
const renewed=new Set(['1,8,1','-1,7,0','-1,9,1','1,6,2']);
const pitchLeft=[1,1,1,1,1,.97,.88,.70,.50,.42];

// Position along the shell with stations clustered at the stem, where half-breadth changes fastest.
const stationShare=(z,bow,length)=>((bow-.004-z)/(length-.004))**(1/1.35);
const stationAt=(q,bow,length)=>bow-.004-(length-.004)*q**1.35;

function planking(mesh,hull,side,length) {
  const bow=length/2;
  for(let band=0;band<levels.length-1;band++){
    const cuts=strakeButts(band,side,-bow,bow-.004);
    for(let k=0;k<cuts.length-1;k++){
      const seed=13*(band*3+k)+(band*5+k*4+(side>0?7:0))%13+400*(side>0?1:0);
      const fresh=renewed.has([side,band,k].join()), butts=[k>0,k<cuts.length-2];
      const long=cuts[k+1]-cuts[k], knots=buttedStations(long,.105);
      // A board shrinks, cups and stands a little proud of its neighbours; a new one most of all.
      const proud=(fresh?.0035:0)+.0016*wander(seed*.37,5), coat=fresh?.16:clamp(pitchLeft[band]+.16*wander(seed*.71,2),0,1);
      const stock=fresh?.86:.10+.26*chance(seed);
      const from=stationShare(cuts[side>0?k:k+1],bow,length),to=stationShare(cuts[side>0?k+1:k],bow,length);
      const board=shapedTimber({section:strake,steps:knots.length-1,frame:(offset,f,t)=>{
        // Keep the section right-handed on both tacks: stations run aft to forward on the port-hand mould only.
        const n=Math.round(t*(knots.length-1)), z=stationAt(lerp(from,to,knots[n]),bow,length);
        const first=side>0?butts[0]:butts[1], last=side>0?butts[1]:butts[0];
        const sunk=n===0&&first || n===knots.length-1&&last;
        // Knocks have split pieces off the lower edge. It only ever hangs lower, so no seam opens to daylight.
        const lip=f<.1 && band>0 ? .014+.045*Math.max(0,wander(z*3.1,seed))+.03*Math.max(0,wander(z*9.3,seed+1)) : 0;
        const s=lerp(levels[band],levels[band+1],f-lip);
        const relief=offset+proud+.0024*wander(z*1.7,seed+2)*smooth(0,.2,s)-(sunk?.005:0);
        const point=plankEnd(hull,z,s,side,relief);
        const shoulder=smooth(2.5,3.3,z), alongside=side<0?smooth(-.1,.6,wander(z*1.3,band+40))*smooth(6.5,8,band):0;
        const worn=(f===.052?.30+.3*wander(z*2.3,seed+4):0)+.42*shoulder*smooth(5.5,7,band)+.5*alongside;
        const corner=f===0?.62:f===1?.60:f===.92?.12:0;
        return {point,tint:[coat*(1-.4*shoulder),(sunk?-1:worn-corner),stock],cut:boardCut(seed,z,f,offset)};
      }});
      addGeometry(mesh,board,white,vesselMaterial.agedPlanking);
    }
  }
}

function topsides(mesh,hull,side,length) {
  // Rail members come in two lengths, scarfed amidships at a different frame on each side.
  const joints=[-length/2,.31*side,length/2];
  for(let k=0;k<2;k++){
    const span=joints[k+1]-joints[k], knots=buttedStations(span,.12,.005), last=knots.length-1, scar=k*13+(side>0?26:0);
    const member=(section,seed,frame)=>addGeometry(mesh,shapedTimber({section,steps:last,frame:(a,b,t)=>{
      const n=Math.round((side>0?t:1-t)*last), z=joints[k]+span*knots[n], sunk=k===0?n===last:n===0;
      const {point,history,f}=frame(a,b,z);
      if(sunk){ point[0]-=side*.005; history[1]=-.7; }
      return {point,tint:history,cut:boardCut(seed+scar,z,f)};
    }}),white,vesselMaterial.agedPlanking);
    member(rubbingBead,907,(proud,f,at)=>{
      const z=Math.min(at,length/2-.004), s=.903+.035*f;
      // Every quay she has lain against has taken a little off the rubbing strake.
      const nose=smooth(.018,.044,proud), bite=nose*(.010*smooth(.15,.9,wander(z*2.1,side+11))+.004*wander(z*8.3,side+12));
      const scuffed=nose*(.55+.45*wander(z*1.4,side+20));
      return {point:hull.section(0,z,s,side,(proud-bite)*smooth(0,.6,hull.halfBeam(z))),history:[.55-.4*nose,scuffed-(f===0?.5:0),.18],f};
    });
    for(const section of [washboard,cap])member(section,section===cap?963:1015,(offset,rise,z)=>{
      const beam=hull.halfBeam(z), x=side*(beam+(offset<0?offset*smooth(0,.1,beam):offset));
      return {point:[x,hull.deck(z)+rise,z],history:[section===cap?.8:.46,rise<0?-.55:.12*wander(z*2,section.length),.16],
        f:section===cap?(offset+.079)/.102:clamp((rise+.018)/.188,0,1)};
    });
  }
}

// The curved throat of each knee braces the gunwale against the side deck.
function sawnKnees(mesh,hull) {
  const knee=new Shape();
  knee.moveTo(0,0);knee.lineTo(.121,0);knee.lineTo(.121,.022);
  knee.quadraticCurveTo(.042,.048,.038,.165);
  knee.lineTo(0,.165);knee.closePath();
  const timber=new ExtrudeGeometry(knee,{depth:.046,curveSegments:4,bevelSegments:1,bevelThickness:.004,bevelSize:.004});
  const frame=sawn(toCreasedNormals(timber,Math.PI/5),{seed:1100,grain:'y',coat:.42,rub:-.18,wear:(x,y)=>.5*smooth(.12,.165,y)});
  for(const side of [-1,1])for(const z of frames){
    const x=side*(hull.halfBeam(z)-.056);
    const rib=frame.clone().translate(0,0,-.023).rotateY(side>0?Math.PI:0);
    rib.rotateY(-Math.atan(side*(hull.halfBeam(z-.05)-hull.halfBeam(z+.05))/.10));
    addGeometry(mesh,rib.translate(x,hull.deckSurface(z),z),white,vesselMaterial.agedTimber);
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
    const plank=sawn(toCreasedNormals(board.translate(0,0,stern-.009)),{seed:1200+i*17,grain:'x',coat:[1,.95,.62,.46][i-1],rub:.05,stock:i===3?.62:.15});
    addGeometry(mesh,plank,white,vesselMaterial.agedPlanking);
  }
  const rail=shapedTimber({section:railSection,steps:1,frame:(f,depth,t)=>({
    point:[(1-2*t)*hull.halfBeam(stern),hull.deckSurface(stern)+f*coaming,stern-.012-depth],
    tint:[.25,depth<0?-.4:.4,.2],cut:boardCut(1300,2*t,.5+f*.4)
  })});
  addGeometry(mesh,rail,white,vesselMaterial.agedPlanking);
}

/** Build the Egret's clinker shell. length and coaming are measured in metres. */
export function buildSloopHull(mesh,hull,{length,coaming}) {
  const bow=length/2;
  for(const side of [-1,1]){
    planking(mesh,hull,side,length);
    topsides(mesh,hull,side,length);
  }
  const keel=shapedTimber({section:keelson,steps:32,frame:(x,rise,t)=>{
    const z=length*(t-.5);
    return {point:[x,hull.keel(z)+rise,z],tint:[1,-.2,.1],cut:boardCut(1320,z,.5+rise)};
  }});
  addGeometry(mesh,keel,white,vesselMaterial.agedPlanking);
  transom(mesh,hull,-bow,coaming);
  sawnKnees(mesh,hull);
  const apron=sweptTimber({rows:stem.map(([y,z,r])=>[y,bow+z,r]),seed:1340,history:[.42,.20,.12]});
  addGeometry(mesh,apron,white,vesselMaterial.agedSpar);
}

export { frames, stem };
