// What the boat carries on deck, and what has gone over her side.
import { Activity } from '../../voyage/activity.js';
import { Boat } from '../../vessels/boat-state.js';
import { M4, TAU, clamp, lerp, norm3, smooth } from '../../core/math.js';
import { MeshBuilder } from '../../vessels/geometry.js';
import { hullData } from '../../vessels/hull-data.js';
import { vesselMaterial } from '../../vessels/materials.js';
import { addBoard } from '../../vessels/parts/aged-timber.js';
import { pearlFinish } from '../../shaders/vessels.js';
import { Freight, Ledger, VoyageSurvival } from '../../voyage/aboard.js';
import { State, draw, setU } from '../gpu.js';

// Freight is loaded into the hull model's local frame. One immutable mesh per
// parcel serves the water reflection, the sun shadow and the player's boat.
const freightMeshes=new Map();
function deckParcel(kind) {
  if (freightMeshes.has(kind)) return freightMeshes.get(kind);
  const b=new MeshBuilder(), wood=[.28,.14,.06], end=[.18,.082,.032];
  const rope=[.39,.28,.14], brass=[.36,.222,.078], rim=[.165,.113,.058];
  const cord=(a,c,r=.012)=>b.cyl(a,c,r,r,6,rope,0);
  // A lathed rim can turn inwards across the lip. Its slope supplies the
  // normals for the metal rims and the curved shoulders of a float.
  const stave=(y0,y1,r0,r1,color,mat=pearlFinish.bronze)=>{
    for (let j=0;j<32;j++) {
      const a=j*TAU/32,c=(j+1)*TAU/32;
      const point=(angle,y,r)=>[r*Math.cos(angle),y,r*Math.sin(angle)];
      const normal=angle=>norm3([(y1-y0)*Math.cos(angle),r0-r1,(y1-y0)*Math.sin(angle)]);
      const p=point(a,y0,r0),q=point(c,y0,r0),u=point(a,y1,r1),v=point(c,y1,r1),n=normal(a),m=normal(c);
      b.tri(p,u,v,color,mat,[n,n,m]); b.tri(p,v,q,color,mat,[n,m,m]);
    }
  };
  if (kind==='fish') {
    // A split-cane basket, heaped with the day's catch.
    const cane=[.33,.235,.12], dark=[.20,.13,.065];
    for (let i=0;i<6;i++) stave(.05*i,.05*(i+1),.185+.014*i,.185+.014*(i+1),i%2 ? cane : dark,15);
    stave(.30,.33,.275,.268,cane,15);
    b.cyl([0,.0,0],[0,.24,0],.17,.22,16,dark,15,true);
    const side=[.36,.42,.45], back=[.095,.145,.18];
    for (let i=0;i<9;i++) {
      const a=i*2.4, r=.045+.013*i, x=r*Math.cos(a), z=r*Math.sin(a), y=.29+.045*((i*7)%4)/3, turn=a+.7*(i%3);
      const dx=.17*Math.cos(turn), dz=.17*Math.sin(turn);
      b.cyl([x-dx,y,z-dz],[x,y+.03,z],.012,.045,8,i%3 ? side : back,vesselMaterial.skin);
      b.cyl([x,y+.03,z],[x+dx*.8,y,z+dz*.8],.045,.016,8,side,vesselMaterial.skin);
      b.cyl([x-dx,y,z-dz],[x-1.3*dx,y+.02,z-1.3*dz],.006,.04,6,back,vesselMaterial.skin);
    }
  } else if (kind==='mail') {
    // Waxed chart case with a rolled seam, two tie straps and a sealed docket.
    b.box(-.25,0,-.16,.25,.115,.16,[.33,.125,.046],vesselMaterial.oilskin);
    b.box(-.26,.095,-.157,.26,.128,.045,[.50,.236,.075],vesselMaterial.oilskin);
    b.box(-.09,.128,-.072,.099,.136,.12,[.74,.64,.43],0);
    b.cyl([.04,.136,.078],[.04,.146,.078],.031,.027,12,[.38,.03,.018],0,true);
    for (const x of [-.17,.17]) {
      cord([x,.014,-.166],[x,.135,-.151]); cord([x,.135,-.151],[x,.130,.156]); cord([x,.130,.156],[x,.014,.163]);
    }
  } else if (kind==='timber') {
    // Squared oak on two bearers, lashed twice, with the ironwork and a coil of line on top.
    const balk=(x,y,seed)=>addBoard(b,[x-.082,y,-.68+.05*(seed%3)],[x+.082,y+.135,.66+.04*(seed%2)],{seed,rub:.1,stock:.5,turn:.5});
    for (const z of [-.42,.40]) b.box(-.31,0,z-.045,.31,.055,z+.045,end,15);
    [-.20,.0,.20].forEach((x,i)=>balk(x,.058,31+i)); [-.10,.10].forEach((x,i)=>balk(x,.198,41+i));
    for (const z of [-.42,.40]) {
      const over=[[-.30,.02],[-.295,.20],[-.19,.345],[.19,.345],[.295,.20],[.30,.02]];
      over.slice(1).forEach(([x,y],i)=>cord([over[i][0],over[i][1],z],[x,y,z],.014));
    }
    const loop=(r,y,x,z,thick,color,mat)=>{ for (let i=0;i<16;i++) { const p=a=>[x+r*Math.cos(a*TAU/16),y,z+r*Math.sin(a*TAU/16)]; b.cyl(p(i),p(i+1),thick,thick,6,color,mat); } };
    for (let i=0;i<3;i++) loop(.165-.012*i,.348+.026*i,0,-.13,.013,[.05,.05,.05],vesselMaterial.rustedIron);
    for (let i=0;i<4;i++) loop(.17-.018*(i%2),.352+.030*i,.01,.21,.018,rope,0);
  } else {
    // Open-sided wooden carrier: the glass is visible between the uprights.
    b.box(-.30,.005,-.28,.30,.075,.28,wood,15);
    for (const x of [-.27,.27]) for (const z of [-.25,.25]) {
      b.box(x-.025,.014,z-.025,x+.025,.345,z+.025,end,15);
    }
    for (const z of [-.253,.253]) b.box(-.29,.158,z-.023,.29,.219,z+.023,wood,15);
    for (const x of [-.271,.271]) b.box(x-.024,.105,-.275,x+.024,.167,.275,wood,15);
    if (kind==='lens') {
      stave(.075,.154,.195,.230,rim); stave(.154,.184,.233,.235,brass);
      const glass=[.33,.62,.46], corner=.149;
      const panes=[[-corner,-corner],[corner,-corner],[corner,corner],[-corner,corner]];
      for (let i=0;i<panes.length;i++) {
        const [x,z]=panes[i], [a,c]=panes[(i+1)%panes.length];
        b.quad([x,.188,z],[a,.188,c],[a,.501,c],[x,.501,z],glass,vesselMaterial.parcelGlass);
        b.cyl([x,.174,z],[x,.519,z],.018,.017,7,brass,pearlFinish.bronze);
      }
      stave(.501,.529,.221,.231,brass);
      stave(.529,.589,.231,.122,rim);
      b.cyl([0,.589,0],[0,.616,0],.122,.109,14,brass,pearlFinish.bronze,true);
      for (let i=0;i<14;i++) {
        const bail=a=>[.04,.548+.147*Math.sin(a),.20*Math.cos(a)];
        b.cyl(bail(i*Math.PI/14),bail((i+1)*Math.PI/14),.011,.011,7,rim,pearlFinish.bronze);
      }
    } else {
      const radius=.222, middle=.298;
      const at=(lat,lon,r=radius)=>[r*Math.cos(lat)*Math.cos(lon),middle+r*Math.sin(lat),r*Math.cos(lat)*Math.sin(lon)];
      for (let i=0;i<12;i++) {
        const a=(i/12-.5)*Math.PI,c=((i+1)/12-.5)*Math.PI;
        stave(middle+radius*Math.sin(a),middle+radius*Math.sin(c),radius*Math.cos(a),radius*Math.cos(c),[.11,.54,.37],vesselMaterial.parcelGlass);
      }
      // Knotted diamond net hugs the sphere down to its supporting tray.
      for (let band=0;band<4;band++) for (let j=0;j<8;j++) {
        const a=(band-2)*.55,angle=(j+(band%2)*.5)*TAU/8;
        for (const sign of [-1,1]) {
          const to=angle+sign*TAU/16, half=at(a+.275,(angle+to)/2,radius+.007);
          cord(at(a,angle,radius+.007),half,.0075); cord(half,at(a+.55,to,radius+.007),.0075);
        }
      }
      stave(.512,.536,.053,.044,[.10,.29,.20],4);
    }
    for (const z of [-.24,.24]) {
      cord([-.325,.006,z],[0,.160,z+.03]); cord([0,.160,z+.03],[.325,.006,z]);
    }
  }
  const mesh=b.build(); freightMeshes.set(kind,mesh); return mesh;
}

// A piece on its way over: dragged to the side, lifted, then balanced on the rail.
function drawHeaved(P,parcel,model,hull,from,{side,time},render) {
  const p=clamp(time/VoyageSurvival.heaveTime,0,1), drag=smooth(0,.6,p), lift=smooth(.4,.9,p), tip=smooth(.75,1,p);
  const edge=hull.halfBeam(from[2]), at=[lerp(from[0],side*(edge-.12+.3*tip),drag),lerp(from[1],hull.deck(from[2])+.12,lift),from[2]];
  setU(P,'uModel',M4.mul(model,M4.trs(at,.3*side*drag,0,-side*(.12*lift+.5*tip))));
  draw(P,parcel,render);
}
// Goods given to the sea, afloat in world space until they fill.
export function drawAdrift(P) {
  for (const goods of VoyageSurvival.adrift) {
    const roll=goods.wet ? .35+.16*Math.sin(1.7*goods.age) : goods.age*goods.spin*2;
    setU(P,'uModel',M4.trs([goods.x,goods.y,goods.z],goods.turn,goods.wet ? .2*Math.sin(1.3*goods.age) : 0,roll));
    draw(P,deckParcel(goods.parcel),State.opaque);
  }
}
export function drawDeckCargo(P,parts,render) {
  const {heave}=VoyageSurvival, {model,ship}=Boat, hull=hullData(ship), bed=parts.attach['cargo.bed'].at;
  const cargo=Ledger.state?.freight.cargo;
  if (cargo && cargo.id!==Freight.lostCargoId && cargo.owner===Freight.owner && Activity.survival!=='wrecked') {
    const parcel=deckParcel(Freight.parcel(cargo));
    const shift=Freight.voyage?.shift || 0;
    // Up against the low side the crate twists and rests a corner on the coaming.
    const rail=(hull.cockpit && bed[2]<hull.cockpit.to ? hull.cockpit.width : 1)*hull.halfBeam(bed[2])-.36;
    const lying=[lerp(bed[0],Math.sign(shift)*rail,Math.abs(shift)),bed[1],bed[2]];
    // The last piece is carried to the rail itself; before that, one is taken off the stack.
    const last=(Freight.voyage?.lost || 0)+1>=Freight.pieces(cargo);
    if (heave?.kind!=='cargo' || !last) {
      setU(P,'uModel',M4.mul(model,M4.trs(lying,.45*shift,0,-.16*shift*Math.abs(shift))));
      draw(P,parcel,render);
    }
    if (heave?.kind==='cargo') drawHeaved(P,parcel,model,hull,lying,heave,render);
  }
  if (heave?.kind==='catch') drawHeaved(P,deckParcel('fish'),model,hull,[bed[0],bed[1],bed[2]+.7],heave,render);
}
