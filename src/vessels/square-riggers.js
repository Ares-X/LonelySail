import { TAU, add3, clamp, cross3, lerp, mix3, norm3, scale3, smooth } from '../core/math.js';
import { pearlCordMaterial, pearlDeckMaterial, vesselMaterial } from './materials.js';
import { pearlFinish, pearlGlass, pearlMastMaterial, pearlSideLamp, pearlYardZ } from '../shaders/vessels.js';
import { addFleetHull, addPaneLantern, addPennant, addRudderBlade, deckStation, fishingHand } from './hull-geometry.js';
import { hullData } from './hull-data.js';
import { MeshBuilder, addCapstan, addWheelBitts, buildShipsWheel } from './geometry.js';
import { measureCanvas } from './sail-plan.js';

function buildCorsair(ship) {
  const B = new MeshBuilder(), sails = [];
  const oak = [.156, .101, .066], tar = [.046, .040, .033], brass = [.32, .235, .135];
  const rubbed = [.31, .235, .165], glass = [.52, .40, .235], rope = [.148, .122, .089];
  addFleetHull(B, ship, 0, {
    bottom: [.083, .072, .057], side: [.172, .116, .080],
    sideAlt: [.20, .15, .112], deck: [.309, .250, .183], deckAlt: [.274, .222, .171]
  });
  const deck = z => hullData(ship).deck(z);
  const half = z => hullData(ship).halfBeam(z);
  const railHeight = z => .51 + .69 * smooth(2.9, 4.2, -z) + .24 * smooth(3.1, 5, z);

  // Shipwright's bulwark: strakes wrap both faces of a timber rail and meet a solid cap.
  for (const sign of [-1, 1]) {
    const point = (z,h,inset=0) => [sign * Math.max(0, half(z)*.994-inset), deck(z)+h, z];
    for (let i = 0; i < 38; i++) {
      const z0 = (i / 38 - .5) * ship.length, z1 = ((i + 1) / 38 - .5) * ship.length;
      const h0 = railHeight(z0), h1 = railHeight(z1);
      for (let row=0; row<3; row++) {
        if (row===2 && z0>-3.48 && z1<3.55) continue;
        const lo=row/3, hi=(row+1)/3;
        const plank=scale3(oak,.90+.24*Math.sin(72.4*Math.floor((i+row*3)/8)+row));
        B.quad(point(z0,lo*h0-.018),point(z1,lo*h1-.018),point(z1,hi*h1-.018),point(z0,hi*h0-.018),plank,15);
        B.quad(point(z0,lo*h0,.112),point(z1,lo*h1,.112),point(z1,hi*h1,.112),point(z0,hi*h0,.112),plank,15);
      }
      B.quad(point(z0,h0,-.027),point(z1,h1,-.027),point(z1,h1,.148),point(z0,h0,.148),rubbed,15);
      B.quad(point(z0,h0-.06,-.027),point(z1,h1-.06,-.027),point(z1,h1,-.027),point(z0,h0,-.027),oak,15);
      B.quad(point(z0,h0-.06,.148),point(z1,h1-.06,.148),point(z1,h1,.148),point(z0,h0,.148),oak,15);
      // Broad rubbing wales sit on the shell's actual curved half-breadth.
      for (const h of [.08,.38]) {
        const wale=(z,dy)=> {
          const y=h+dy+.69*(deck(z)-deck(0)), keel=hullData(ship).keel(z);
          const t=Math.pow(clamp((y-keel)/(deck(z)-keel),0,1),1/.85);
          return [sign*(half(z)*Math.pow(t*(2-t),.30)+.031),y,z];
        };
        B.quad(wale(z0,0),wale(z1,0),wale(z1,.067),wale(z0,.067),tar,0);
      }
      // Frame heads and knees are visible inside the bulwarks from the quarterdeck.
      if(i%3===1 && z0<4.95) {
        const z=.5*(z0+z1), h=railHeight(z);
        B.cyl(point(z,.005,.20),point(z,h-.043,.131),.061,.053,5,oak,15);
        B.cyl(point(z,.005,.40),point(z,.20,.14),.049,.044,5,oak,15);
      }
    }
    // Framed, shuttered ports along each broadside.
    for (const z of [-2.6, -1.1, .4, 1.9]) {
      const za = z - .22, zb = z + .22;
      const panel = (zz, yy) => [sign * (half(zz) + .02), deck(zz) + yy, zz];
      B.quad(panel(za, -.05), panel(zb, -.05), panel(zb, .24), panel(za, .24), [.074,.062,.046], 0);
      B.cyl(panel(za, .25), panel(zb, .25), .029, .029, 6, oak,15);
    }
  }
  const aftZ = -5.78, cabinTop = deck(aftZ) + 1.18, cabinBeam = half(aftZ) * .99;
  const roof = [.20, .158, .126], transomOak=[.077,.060,.045], sash=scale3(transomOak,.72);
  const baseY=deck(-3.9)-.02, sillY=cabinTop-.77;
  // The planked wall is behind the sash. Deep jambs and a continuous sill form
  // five actual recesses in the outer transom face.
  B.box(-cabinBeam,baseY,aftZ+.18,cabinBeam,cabinTop,-3.67,oak,15);
  B.box(-cabinBeam,baseY,aftZ,cabinBeam,sillY,aftZ+.18,transomOak,15);
  B.box(-cabinBeam-.09,cabinTop,aftZ-.11,cabinBeam+.09,cabinTop+.10,-3.56,roof,15);
  B.quad([-cabinBeam-.08,cabinTop+.101,aftZ-.10],[cabinBeam+.08,cabinTop+.101,aftZ-.10],
         [cabinBeam+.08,cabinTop+.101,-3.57],[-cabinBeam-.08,cabinTop+.101,-3.57],roof,pearlDeckMaterial);
  let lastEdge=-cabinBeam;
  for (let i=-2;i<=2;i++) {
    const x=i*cabinBeam*.375, w=cabinBeam*.149, left=x-w, right=x+w;
    const top=cabinTop-.185-.014*i*i;
    B.box(lastEdge,sillY,aftZ,left,cabinTop,aftZ+.18,transomOak,15);
    B.box(left,top,aftZ,right,cabinTop,aftZ+.18,transomOak,15);
    if (i===2) B.box(right,sillY,aftZ,cabinBeam,cabinTop,aftZ+.18,transomOak,15);
    lastEdge=right;
    B.box(left-.031,top-.012,aftZ-.035,right+.031,top+.037,aftZ+.085,rubbed,15);
    B.box(left-.020,sillY-.013,aftZ-.070,right+.020,sillY+.040,aftZ+.100,rubbed,15);
    const glassZ=aftZ+.054, foot=sillY+.037, lintel=top-.021;
    for (let row=0;row<2;row++) for (let col=0;col<2;col++) {
      const xa=lerp(left,right,col/2), xb=lerp(left,right,(col+1)/2);
      const ya=lerp(foot,lintel,row/2), yb=lerp(foot,lintel,(row+1)/2);
      const transmission=.83+.055*row+.052*Math.sin(i*4.7+col);
      const corners=[[xa,ya,glassZ],[xb,ya,glassZ],[xb,yb,glassZ],[xa,yb,glassZ]];
      const pane=[[col,row],[col+1,row],[col+1,row+1],[col,row+1]].map(([u,v])=>[u*.5,v*.5,transmission]);
      for(const [a,b,c] of [[0,2,1],[0,3,2]])
        B.tri(corners[a],corners[b],corners[c],[pane[a],pane[b],pane[c]],vesselMaterial.cabinPane);
    }
    // A couple of interior shutters stand ajar. They interrupt the cabin
    // light while leaving every window visibly glazed at night.
    if (i===-2 || i===1) {
      const sign=i<0?1:-1, hinge=x-sign*w;
      const tip=hinge+sign*w*(i<0?.78:.45);
      B.quad([hinge,foot,glassZ-.025],[tip,foot+.014,glassZ-.077],
        [tip,lintel-.009,glassZ-.077],[hinge,lintel,glassZ-.025],oak,15);
    }
    B.box(x-.018,foot,glassZ-.037,x+.018,lintel,glassZ+.008,sash,15);
    const mid=(foot+lintel)*.5;
    B.box(left,mid-.014,glassZ-.027,right,mid+.016,glassZ+.005,sash,15);
  }
  // A projecting stern gallery, supported on knees beneath the window row.
  B.box(-cabinBeam-.105,sillY-.08,aftZ-.29,cabinBeam+.105,sillY,aftZ+.045,rubbed,15);
  // Counter planks flare out from the heel of the transom to the heavy gallery sill.
  const counter=(u,t)=>[u*cabinBeam*lerp(.71,1.036,t),lerp(.12,sillY-.08,t),
    aftZ-.035-.225*t-.06*(1-u*u)];
  for(let i=0;i<12;i++){
    const u=i/6-1, next=(i+1)/6-1;
    const timber=scale3(transomOak,.80+.16*Math.sin(i*2.9));
    B.quad(counter(u,0),counter(next,0),counter(next,1),counter(u,1),timber,vesselMaterial.transom);
  }
  // The crowned taffrail shelters the aft end of the quarterdeck and frames the window band.
  const crest=(x,dz)=>[x,cabinTop+.375+.09*(1-(x/cabinBeam)**2),aftZ+dz];
  for(let i=0;i<12;i++){
    const a=cabinBeam*(i/6-1), b=cabinBeam*((i+1)/6-1);
    const plinth=x=>[x,cabinTop+.09,aftZ+.04];
    B.quad(plinth(a),plinth(b),crest(b,.04),crest(a,.04),transomOak,15);
    B.quad(crest(a,.04),crest(b,.04),crest(b,.15),crest(a,.15),rubbed,15);
  }
  for (let k=-2;k<=2;k++) {
    const x=k*cabinBeam*.43;
    B.cyl([x,cabinTop-1.07,aftZ+.05],[x,cabinTop-.75,aftZ-.25],.061,.055,6,oak,15);
  }
  for(const side of [-1,1]) {
    const x=side*cabinBeam;
    B.box(x-.045,cabinTop+.09,aftZ+.18,x+.045,cabinTop+.49,aftZ+.27,oak,15);
    B.box(x-.045,cabinTop+.09,-4.86,x+.045,cabinTop+.43,-4.77,oak,15);
    B.cyl([x,cabinTop+.48,aftZ+.22],[x,cabinTop+.42,-4.81],.043,.043,8,rubbed,15);
  }
  const lantern = [cabinBeam, cabinTop + .63, aftZ + .24];
  const [lx, ly, lz] = lantern;
  B.cyl([lx,cabinTop,lz],[lx,ly-.17,lz],.048,.039,8,tar,2);
  addPaneLantern(B,lantern,1,brass,tar,glass);

  // The wheel stands on the raised quarterdeck. A brass-bound king spoke marks amidships.
  const wheelHub = [0, cabinTop + .94, -4.13];
  addWheelBitts(B,wheelHub,cabinTop+.10,oak,brass);
  const rudder = new MeshBuilder(), rudderPivot = [0, deck(aftZ) - .35, aftZ - .17];
  addRudderBlade(rudder, [[.53, .045], [.45, -.32], [-.28, -.69], [-1.35, -.60], [-1.43, -.18], [-.61, .045]], .145, oak);
  for (const y of [-.24, .27]) {
    B.cyl([0, rudderPivot[1] + y, aftZ + .035], [0, rudderPivot[1] + y, rudderPivot[2]], .093, .08, 8, tar, 2);
    rudder.box(-.082, y - .043, -.35, .082, y + .043, .012, tar, 2);
  }
  addCapstan(B, -.05, deck(-.05), oak, tar, brass);

  const masts = [{z:-2.51, h:9.34, lowerY:7.22, w:2.67}, {z:1.57, h:11.70, lowerY:6.61, w:3.32}];
  for (const [index, m] of masts.entries()) {
    B.cyl([0, deck(m.z), m.z], [0, m.h, m.z], .134, .056, 12, rubbed,15);
    B.cyl([0, m.lowerY + .19, m.z], [0, m.lowerY + .43, m.z], .19, .35, 10, tar, 0);
    B.cyl([-.49,m.lowerY+.41,m.z],[.49,m.lowerY+.41,m.z],.059,.059,8,oak,15,true);
    for (const side of [-1, 1]) {
      B.stay([side*.46,m.lowerY+.43,m.z],[0,m.h-.36,m.z],.016,.012,5,rope,2);
      const bottom = deck(m.z) + .32, top = m.lowerY + .24;
      const anchor = side * (half(m.z) + .13);
      const chainplate = (z, y) => [side * (half(z) + .055), y, z];
      B.cyl(chainplate(m.z-.72,bottom-.18),chainplate(m.z+.70,bottom-.18),.083,.083,6,oak,15);
      for (const dz of [-.55, 0, .55]) {
        const z=m.z+dz;
        B.cyl(chainplate(z,deck(z)-.36),[anchor,bottom-.115,z],.031,.035,6,tar,2);
        B.cyl([anchor-.045,bottom-.09,z],[anchor+.045,bottom-.09,z],.085,.085,9,oak,15,true);
        B.cyl([anchor,bottom-.05,z],[anchor,bottom+.055,z],.042,.042,7,rope,0);
        B.stay([anchor,bottom+.055,z], [side*.18,top,m.z+dz*.15], .026, .016, 6, rope, 2);
      }
      for (let rung = 1; rung <= 12; rung++) {
        const t = rung / 13, y = lerp(bottom, top, t), x = lerp(anchor, side * .18, t);
        const offset = .55 * (1 - .85 * t);
        B.stay([x, y, m.z - offset], [x, y, m.z + offset], .012, .012, 4, rope, 2);
      }
    }
    // Each yard and its sail turn together. The foot is scalloped between the clews.
    for (const upper of index===1 ? [false,true] : [false]) {
      const mesh = new MeshBuilder(), P = [], C = [];
      const top = upper ? m.h-1.03 : m.lowerY, width = m.w*(upper ? .78 : 1);
      const height = upper ? top-m.lowerY-.22 : top-(index===0 ? 2.83 : 2.11);
      for(const side of [-1,1]){
        mesh.cyl([0,top+.045,.105],[side*(width+.20),top+.045,.105],.106,.044,10,rubbed,15,true);
        // Lifts meet at the mast axis, so they stay attached as the yard is braced.
        mesh.cyl([0,upper ? m.h-.14 : top+1.75,0],[side*(width+.07),top+.06,.105],.016,.016,5,rope,2);
        const footrope=t=>[side*width*t,top-.08-.31*Math.sin(Math.PI*t),-.035];
        for(let j=0;j<6;j++) mesh.cyl(footrope(j/6),footrope((j+1)/6),.014,.014,5,rope,2);
      }
      for (let i = 0; i <= 28; i++) {
        P[i] = []; C[i] = [];
        for (let j = 0; j <= 18; j++) {
          const u=i/28, v=j/18, center=Math.sin(Math.PI*u), leech=Math.sin(Math.PI*v);
          const x=(2*u-1)*width*(lerp(upper ? 1.12 : 1.055,1,v)-.046*leech);
          const y=top-height*(1-v)+height*(.145*center+.009*Math.sin(24*u+index)*center)*(1-v);
          // Bias the strongest creases toward the taut clews rather than
          // corrugating the whole wind-filled belly between the two yards.
          const corner=Math.abs(2*u-1)*(1-v);
          const fold=(.012+.021*corner)*Math.sin(27*u+(2.1-v)*v+index)*center*(leech+.35*(1-v));
          P[i][j]=[x,y,.105+fold]; C[i][j]=[u,v,width];
        }
      }
      mesh.grid(P, C, 1, false);
      const braceZ = index === 0 ? -4.72 : -.78;
      const sheetLeads = upper ? [] : [-1, 1].map(side => ({
        spars: [[side * (width + .13), top + .045, .105]],
        deck: [side * half(braceZ) * .994, deck(braceZ) + railHeight(braceZ), braceZ]
      }));
      for(const side of [-1,1]){
        const leadZ=braceZ+.52;
        // The courses are sheeted to the rail, the topsail to the yard below.
        sheetLeads.push({squareClew:true,toYard:upper,
          spars:[[side*width*(upper ? 1.12 : 1.055),top-height,.105]],
          deck:upper ? [side*(m.w-.09),m.lowerY+.045,.105]
                     : [side*(half(leadZ)-.06),deck(leadZ)+railHeight(leadZ)-.10,leadZ]});
      }
      sails.push({mesh: mesh.build(), plan: measureCanvas(true,mesh), z: m.z, footY: top, rig: 'square', sheetLeads,
        reefBand: upper ? [.72,1] : [0,.72],
        color: upper ? [.069,.060,.065] : index===0 ? [.060,.051,.056] : [.065,.056,.061]});
    }
  }
  const tip = [0, 2.85, 7.95], aftHead = [0, masts[0].h - .12, masts[0].z], foreHead = [0, masts[1].h - .35, masts[1].z];
  const jibHead = [0,masts[1].lowerY+.20,masts[1].z+.05];
  const heel=[0,deck(4.3),4.3];
  B.cyl(heel, tip, .16, .052, 12, rubbed,15);
  const sprit=t=>mix3(heel,tip,t);
  for(const t of [.19,.25,.36,.72,.88]){
    const radius=lerp(.16,.052,t)+.017;
    B.cyl(sprit(t),sprit(t+.018),radius,radius,10,rope,2);
  }
  B.stay([0, .44, 5.55], tip, .025, .025, 6, rope, 2);
  // Bobstay and whisker stays lead into the heavy stem; a knee supports the spar heel.
  B.cyl([0,.24,5.64],[0,deck(5.58)+.47,5.58],.13,.145,9,oak,15);
  B.cyl([0,deck(5.58)+.44,5.58],sprit(.60),.135,.072,9,oak,15);
  for(const side of [-1,1]) B.stay([side*half(4.18),deck(4.18)+.20,4.18],sprit(.88),.022,.018,6,rope,2);
  B.stay(aftHead, foreHead, .018, .018, 5, rope, 2);
  B.stay(foreHead,sprit(.72),.021,.018,5,rope,2);
  B.stay(jibHead,tip,.024,.020,5,rope,2);
  for (const x of [-1, 1]) B.stay(aftHead, [x * cabinBeam, cabinTop, aftZ + .17], .023, .023, 5, rope, 2);
  // Salt-bleached staysail and a narrow, weathered commissioning pennant.
  const J = new MeshBuilder(), P = [], UV = [];
  for (let i = 0; i <= 10; i++) {
    P[i] = []; UV[i] = [];
    for (let j = 0; j <= 10; j++) {
      const u = i / 10, v = j / 10;
      P[i][j] = [.16*Math.sin(Math.PI*u)*(1-v),lerp(tip[1]+u*.32,jibHead[1],v),
        lerp(-u*4.16,jibHead[2]-tip[2],v)];
      UV[i][j] = [u, v, 0];
    }
  }
  J.grid(P, UV, 1, false);
  sails.push({mesh:J.build(),plan:measureCanvas(false,J),z:tip[2],footY:tip[1],rig:'jib',headZ:jibHead[2]-tip[2],headY:jibHead[1],color:[.61,.564,.48]});
  addPennant(B,masts[1].z,masts[1].h,.98,.17,[.155,.111,.093],.36);
  return {hull: B.build(), sails,
    attach:{
      eye:{at:[.27, cabinTop + 1.64, -5.55]}, 'lamp.stern':{at:lantern}, 'cargo.bed':{at:[.91,cabinTop+.097,-4.02]},
      'crew.bow.feet':deckStation(.63,hullData(ship).walkable(.63,4.22),4.22,.18),
      'crew.mast.feet':deckStation(-.80,hullData(ship).walkable(-.80,1.57),1.57,-1.08),
      'crew.stern.feet':deckStation(-.37,cabinTop+.10,-5.35,-Math.PI+.26),
      // Work in the clear waist between the shrouds. The aft quarter is
      // under the edge of the raised cabin roof, clear only looking astern.
      'fishing.hand':fishingHand(ship,-.07,1.06,1.42),
      'fishing.troll':fishingHand(ship,-.32,1.06,1.42)
    }, helmParts: [
    {mesh: buildShipsWheel(oak, brass), pivot: wheelHub, axis: 'wheel', gain: -3.2},
    {mesh: rudder.build(), pivot: rudderPivot, axis: 'rudder', gain: -1}
  ]};
}

function addPearlGallery(B, ship, top) {
  const oak = [.049,.043,.038], pitch = [.024,.024,.023], carving = [.099,.078,.052];
  const rubbed = [.173,.143,.099], iron = [.042,.045,.041], deck = [.174,.143,.108];
  const cutWood=pearlFinish.carved;
  const wood = vesselMaterial.planking, endwood = vesselMaterial.transom;
  // The quarter galleries project beyond the stern timbers, then turn inwards
  // around the two companion ladders at the forward end of the quarterdeck.
  const stations = [[-14.06,2.85],[-13.40,3.17],[-9.28,3.08],[-8.92,2.78],[-8.40,1.74],[-6.64,1.74]];
  const outline = [
    ...stations.slice().reverse().map(([z,x])=>[-x,z]),
    ...stations.map(([z,x])=>[x,z])
  ];
  const normal = (a,b) => {
    const dx=b[0]-a[0], dz=b[1]-a[1], length=Math.hypot(dx,dz);
    return [dz/length,-dx/length];
  };
  const miters=outline.map((p,i)=>{
    const before=normal(outline[(i+outline.length-1)%outline.length],p);
    const after=normal(p,outline[(i+1)%outline.length]);
    const k=1/(1+before[0]*after[0]+before[1]*after[1]);
    return [(before[0]+after[0])*k,(before[1]+after[1])*k];
  });
  // Each moulding follows the same mitred footprint around the transom,
  // the angled corner lights and the returning windows in the ship's sides.
  const faces=outline.map((p,i)=>{
    const j=(i+1)%outline.length, q=outline[j], length=Math.hypot(q[0]-p[0],q[1]-p[1]);
    return {length, at:(s,y,relief=0)=>{
      const f=s/length, d=relief-.102*(top-y);
      return [lerp(p[0],q[0],f)+lerp(miters[i][0],miters[j][0],f)*d,
              y,lerp(p[1],q[1],f)+lerp(miters[i][1],miters[j][1],f)*d];
    }};
  });
  function bead(at, path, radius, color, material=cutWood) {
    for(let i=1;i<path.length;i++) {
      B.cyl(at(...path[i-1]),at(...path[i]),radius,radius,5,color,material);
    }
  }
  function windowBay(at, s, half, sill, spring, crown, roomLight) {
    const lit=roomLight>0;
    // A recessed sash, arched head and carved jamb form a continuous reveal.
    const arch=(w,foot,shoulder,peak)=>{
      const v=[[s-w,foot],[s+w,foot]];
      for(let i=0;i<=8;i++) {
        const a=i*Math.PI/8;
        v.push([s+w*Math.cos(a),shoulder+(peak-shoulder)*Math.sin(a)]);
      }
      return v;
    };
    const inner=arch(half,sill,spring,crown), rim=.062;
    const outer=arch(half+rim,sill-rim,spring,crown+rim);
    // Slightly bowed, individually set lights. The transmitted lantern light
    // falls away across the cabin instead of making every pane equally bright.
    const cuts=[sill,lerp(sill,spring,.5),spring,crown];
    if(!lit){
      for(let j=1;j<inner.length-1;j++) B.tri(at(...inner[0],-.046),at(...inner[j],-.046),at(...inner[j+1],-.046),pitch,endwood);
      for(const sign of [-1,1]){
        const motif=[[.08,.08],[.31,.13],[.41,.23],[.35,.31],[.19,.34],[.08,.29],
                     [.11,.24],[.21,.23],[.13,.37],[.30,.46],[.42,.53],[.42,.66],[.34,.73],
                     [.23,.74],[.19,.69],[.22,.65],[.29,.64],[.17,.81],[0,.90]];
        bead(at,motif.map(([u,v])=>[s+sign*u*half,lerp(sill,crown,v),.006]),.023,carving);
      }
    }
    if(lit) for(let col=0;col<2;col++) for(let row=1;row<cuts.length;row++) {
      const low=cuts[row-1], high=cuts[row], left=s+(col-1)*half, right=left+half;
      const head=row===cuts.length-1, points=[[left,low],[right,low]];
      if(head){
        for(let k=0;k<=4;k++){
          const angle=(1-col+k/4)*Math.PI/2;
          const pos=[s+half*Math.cos(angle),spring+(crown-spring)*Math.sin(angle)];
          if(pos[1]>low+.001) points.push(pos);
        }
      }else points.push([right,high],[left,high]);
      const sx=points.reduce((v,q)=>v+q[0],0)/points.length;
      const sy=points.reduce((v,q)=>v+q[1],0)/points.length;
      const pane=.84+.12*Math.cos(s*17.6+col*9.4+row*2.1);
      const pigment=(x,y)=>[(x-left)/half,(y-low)/(high-low),
        roomLight*pane*(.61+.49*Math.exp(-((y-sill-.26)**2)*4.4))];
      for(let j=0;j<points.length;j++){
        const a=points[j],b=points[(j+1)%points.length];
        B.tri(at(sx,sy,-.039),at(...b,-.050),at(...a,-.050),
          [pigment(sx,sy),pigment(...b),pigment(...a)],pearlGlass.sash);
      }
    }
    for(let i=0;i<inner.length;i++) {
      const j=(i+1)%inner.length, a=inner[i], b=inner[j];
      B.quad(at(...a,-.051),at(...b,-.051),at(...b,.052),at(...a,.052),oak,15);
      B.quad(at(...a,.052),at(...b,.052),at(...outer[j],.052),at(...outer[i],.052),
        i>=3?carving:oak,15);
      B.quad(at(...outer[i],.052),at(...outer[j],.052),at(...outer[j],-.084),at(...outer[i],-.084),pitch,15);
    }
    const rail=(x0,y0,x1,y1,r)=>B.cyl(at(x0,y0,-.012),at(x1,y1,-.012),r,r,5,iron,pearlFinish.bronze);
    if(lit){
      for(const k of [-.64,-.21,.21,.64])
        rail(s+k*half,sill,s+k*half,spring+(crown-spring)*Math.sqrt(1-k*k),.015);
      for(let j=1;j<=4;j++){const y=lerp(sill,spring,j/4);rail(s-half,y,s+half,y,.015);}
    }
  }
  for(let i=0;i<faces.length;i++) {
    const {length,at}=faces[i], rear=i===5, corner=i===4||i===6;
    const quarter=i===3||i===7, bank=rear||corner||quarter;
    const bottom=hullData(ship).deck(outline[i][1])-.085, end=hullData(ship).deck(outline[(i+1)%outline.length][1])-.085;
    const siding=rear?endwood:wood;
    B.quad(at(0,bottom,-.085),at(length,end,-.085),at(length,top,-.085),at(0,top,-.085),oak,siding);
    const bands=bank?[[1.88,2.04,.17],[3.49,3.59,.15],[3.60,3.67,.23]]:[[3.56,3.65,.07]];
    for(const [lo,hi,d] of bands) {
      B.quad(at(0,lo,-.085),at(length,lo,-.085),at(length,lo,d*.70),at(0,lo,d*.70),pitch,siding);
      B.quad(at(0,lo,d*.70),at(length,lo,d*.70),at(length,hi-.035,d),at(0,hi-.035,d),carving,siding);
      B.quad(at(0,hi-.035,d),at(length,hi-.035,d),at(length,hi,d*.80),at(0,hi,d*.80),rubbed,siding);
      B.quad(at(0,hi,d*.80),at(length,hi,d*.80),at(length,hi,-.086),at(0,hi,-.086),oak,siding);
    }
    if(!bank) continue;
    const sill=2.095,spring=3.10,crown=3.36;
    if(!corner){
      const count=rear?5:3;
      for(let j=0;j<count;j++) {
        const s=(j+.5)*length/count,half=.397*length/count;
        const blind=rear&&(j===0||j===count-1);
        const light=rear ? .65+.30*Math.exp(-.60*(j-1.1)**2) : .45+.32*Math.exp(-.62*(j-1.4)**2);
        windowBay(at,s,half,sill,spring,crown,blind?0:light);
        // A pair of carved brackets holds the projecting sill over the counter.
        const support=(f,y,d)=>at(s+f,y,d), color=j%2?oak:carving;
        B.cyl(support(0,1.43,-.08),support(0,1.79,.07),.065,.122,7,color,15,true);
        for(const side of [-1,1])
          bead(at,[[s,1.45,-.07],[s+side*.073,1.65,.02],[s+side*.12,1.86,.14],[s+side*.15,1.92,.15]],.046,carving);
        B.cyl(at(s-half-.065,sill-.04,.033),at(s-half-.065,spring+.14,.056),.051,.079,8,carving,15);
      }
    }
    // The round shoulder of the tile roof sweeps continuously around the
    // corners. Scallop the free ends of the slate shingles in staggered courses.
    const roof=(u,t,lift=0)=>at(u,3.665+.78*t,.230-.508*(1-Math.cos(1.42*t))+lift);
    const roofNormal=(u,t)=>{
      const p=roof(u,t),a=roof(u+.02,t),b=roof(u,t+.012);
      return norm3(cross3(a.map((v,k)=>v-p[k]),b.map((v,k)=>v-p[k])));
    };
    for(let row=0;row<7;row++){
      const lo=row/7,hi=(row+1)/7;
      B.quad(roof(0,lo),roof(length,lo),roof(length,hi),roof(0,hi),pitch,13);
      const count=Math.max(2,Math.round(length/.145)),width=length/count;
      for(let j=(row%2?-1:0);j<count;j++){
        const x=(j+(row%2)*.5)*width,left=Math.max(0,x),right=Math.min(length,x+width);
        if(right<=left+.002)continue;
        const scallop=u=>lo+.045*(1-Math.sin(Math.PI*(u-x)/width));
        const mid=(left+right)*.5,tint=scale3([.069,.074,.065],.80+.24*Math.cos(j*6.79+row*2.30+i));
        for(const [a,b] of [[left,mid],[mid,right]]){
          const parameters=[[a,scallop(a),.007],[b,scallop(b),.007],[b,hi,.004],[a,hi,.004]];
          const q=parameters.map(v=>roof(...v)),n=parameters.map(v=>roofNormal(v[0],v[1]));
          const lip=scale3(tint,1.39), body=scale3(tint,.90), material=pearlFinish.shingle;
          B.tri(q[0],q[1],q[2],[lip,lip,body],material,[n[0],n[1],n[2]]);
          B.tri(q[0],q[2],q[3],[lip,body,body],material,[n[0],n[2],n[3]]);
        }
      }
    }
  }

  // The dark counter cap bridges the rake of the gallery and the square
  // transom. Its thicker aft lip meets the hull above the rudder straps.
  const stern=-ship.length/2;
  for(let i=0;i<16;i++) {
    const u=i/8-1, v=(i+1)/8-1;
    const cap=(s,z,h)=>[s*hullData(ship).halfBeam(z),hullData(ship).deck(z)+h,z];
    B.quad(cap(u,stern,.086),cap(u,-12.01,.021),cap(v,-12.01,.021),cap(v,stern,.086),
      scale3(oak,.83+.13*Math.cos(i*2.3)),endwood);
    B.quad(cap(v,stern,.004),cap(u,stern,.004),cap(u,stern,.086),cap(v,stern,.086),carving,endwood);
    B.quad(cap(u,stern,.089),cap(u,stern+.072,.086),cap(v,stern+.072,.086),cap(v,stern,.089),carving,endwood);
  }

  // The raked counter lands against the real transom at the rudder head,
  // leaving the overhanging cabin sill and the rudder on separate planes.
  const backFace=faces[5],counter=(u,t)=>{
    const foot=[u*hullData(ship).halfBeam(stern)*.90,1.02+.21*u*u,stern-.012];
    return mix3(foot,backFace.at((u+1)*backFace.length*.5,1.905,.058),t);
  };
  for(let j=0;j<18;j++) for(let row=0;row<3;row++){
    const a=j/9-1,b=(j+1)/9-1,lo=row/3,hi=(row+1)/3;
    B.quad(counter(a,lo),counter(b,lo),counter(b,hi),counter(a,hi),row%2?oak:pitch,endwood);
  }

  // Quarterdeck boards meet the projecting galleries at the actual deck edge.
  for(let i=0;i<stations.length-1;i++) {
    const [za,wa]=stations[i], [zb,wb]=stations[i+1];
    B.quad([-wa,top-.030,za],[-wb,top-.030,zb],[wb,top-.030,zb],[wa,top-.030,za],pitch,5);
    for(let k=-12;k<12;k++) {
      const a=k*.28+.005, b=(k+1)*.28-.005;
      if(a>=Math.max(wa,wb)||b<=-Math.max(wa,wb)) continue;
      const strip=(z,w)=>[clamp(a,-w,w),clamp(b,-w,w)].map(x=>[x,top,z]);
      // Intersect a plank edge with the tapered waterway before clipping its
      // ends. This keeps the two triangular ends from stretching sideways.
      const cuts=[za,zb];
      if(wa!==wb) for(const edge of [Math.abs(a),Math.abs(b)]) {
        const f=(edge-wa)/(wb-wa);
        if(f>0&&f<1) cuts.push(lerp(za,zb,f));
      }
      cuts.sort((x,y)=>x-y);
      for(let j=1;j<cuts.length;j++) {
        const first=cuts[j-1],last=cuts[j], half=z=>lerp(wa,wb,(z-za)/(zb-za));
        const [pa,pb]=strip(first,half(first)),[pc,pd]=strip(last,half(last));
        const tint=scale3(deck,.88+.11*Math.cos(k*8.3+i*.7));
        if(pb[0]>pa[0]+.0001) B.tri(pa,pd,pb,tint,pearlDeckMaterial);
        if(pd[0]>pc[0]+.0001) B.tri(pa,pc,pd,tint,pearlDeckMaterial);
      }
    }
  }
  // A paired flight of companion ladders gives access beside the narrower
  // forward cabin wall. The coach door is tucked between their feet.
  for(const sign of [-1,1]) {
    const xa=sign*1.97, xb=sign*2.61, low=hullData(ship).deck(-6.55)+.014;
    const railX=sign*2.67;
    for(let j=0;j<10;j++) {
      const z=lerp(-6.52,-8.94,j/10), z1=z-.259, y=lerp(low,top,(j+1)/10);
      B.box(Math.min(xa,xb),y-.082,z1,Math.max(xa,xb),y,z,j%3===1?deck:carving,5);
      if(j%3===0) B.cyl([railX,y-.11,z-.14],[railX,y+.71,z-.14],.047,.045,6,oak,15);
    }
    for(const x of [xa,xb]) B.cyl([x,low+.035,-6.58],[x,top-.08,-8.96],.095,.095,5,oak,15);
    B.cyl([railX,low+.86,-6.56],[railX,top+.70,-8.96],.063,.068,7,carving,15);
  }
  const fore=faces[11], center=fore.length/2, threshold=hullData(ship).deck(stations.at(-1)[0]);
  const door=(x,y,d)=>fore.at(center+x,y,d);
  B.quad(door(-.59,threshold,-.03),door(.59,threshold,-.03),door(.59,4.07,-.03),door(-.59,4.07,-.03),pitch,15);
  for(let i=0;i<6;i++) {
    const x=-.53+i*.177;
    B.quad(door(x,threshold+.038,.006),door(x+.163,threshold+.038,.006),
      door(x+.163,3.93,.006),door(x,3.93,.006),i%2?carving:oak,endwood);
  }
  bead(fore.at,[[center-.66,threshold,.065],[center-.66,3.91,.065],[center-.45,4.11,.065],
    [center+.45,4.11,.065],[center+.66,3.91,.065],[center+.66,threshold,.065]],.077,oak);
  for(const s of [-1,1]) B.cyl(door(s*.137,2.80,.011),door(s*.137,2.80,.099),.038,.052,7,rubbed,2,true);

  // A high, raked taffrail stands behind the helm. It is distinct from the
  // broader window gallery below. Its cheeks sweep down to the quarterdeck.
  const screen=(x,y,d=0)=>[x,y,-13.61-.235*(y-top)-d];
  const crestY=x=>5.83-.32*(x/2.30)**2, endX=2.30;
  for(let j=0;j<20;j++){
    const a=lerp(-endX,endX,j/20),b=lerp(-endX,endX,(j+1)/20);
    for(let row=0;row<5;row++){
      const low=x=>lerp(top,crestY(x),row/5), high=x=>lerp(top,crestY(x),(row+1)/5);
      const front=row%2?.015:.020;
      B.quad(screen(a,low(a),front),screen(b,low(b),front),screen(b,high(b)-.011,front),screen(a,high(a)-.011,front),row%2?oak:pitch,endwood);
      B.quad(screen(b,low(b),-.17),screen(a,low(a),-.17),screen(a,high(a),-.17),screen(b,high(b),-.17),oak,endwood);
    }
    for(const [dy,r,c] of [[0,.079,carving],[-.13,.036,rubbed],[-1.0,.028,oak]]){
      B.cyl(screen(a,crestY(a)+dy,.052),screen(b,crestY(b)+dy,.052),r,r,7,c,15);
    }
    B.quad(screen(a,crestY(a),-.18),screen(b,crestY(b),-.18),screen(b,crestY(b),.063),screen(a,crestY(a),.063),oak,15);
  }
  for(const side of [-1,1]){
    const contour=[[-13.86,2.30,crestY(2.30)],[-13.52,2.51,5.24],[-13.05,2.69,5.02],[-12.01,2.77,4.94],
                   [-9.40,2.78,4.72],[-9.04,2.65,4.69]];
    const cheek=(p,v,inset=0)=>[side*(p[1]-inset),lerp(top-.015,p[2],v),p[0]];
    for(let j=1;j<contour.length;j++){
      const a=contour[j-1],b=contour[j];
      for(let row=0;row<3;row++){
        const lo=row/3,hi=(row+1)/3;
        B.quad(cheek(a,lo),cheek(b,lo),cheek(b,hi-.007),cheek(a,hi-.007),row%2?carving:oak,wood);
      }
      B.quad(cheek(a,1,.105),cheek(b,1,.105),cheek(b,0,.105),cheek(a,0,.105),oak,wood);
      B.cyl(cheek(a,1),cheek(b,1),.068,.068,7,carving,15,true);
    }
  }
  // The scrolling relief is broad enough to cast a shadow across the screen.
  // The small leaves fork from each continuous S-shaped stem.
  function relief(sign,path,radii,shade) {
    const samples=[],widths=[];
    for(let j=0;j+1<path.length;j++){
      const p=path[Math.max(0,j-1)],a=path[j],b=path[j+1],q=path[Math.min(path.length-1,j+2)];
      for(let i=0;i<3;i++){
        const t=i/3;
        samples.push(a.map((v,k)=>((2*v+(-p[k]+b[k])*t+
          (2*p[k]-5*v+4*b[k]-q[k])*t*t+(-p[k]+3*v-3*b[k]+q[k])*t*t*t)/2)));
        widths.push(lerp(radii[j],radii[j+1],t));
      }
    }
    samples.push(path.at(-1));widths.push(radii.at(-1));
    const rib=samples.map(([x,y],j)=>{
      const before=samples[Math.max(0,j-1)],after=samples[Math.min(samples.length-1,j+1)];
      const dx=after[0]-before[0],dy=after[1]-before[1],len=Math.hypot(dx,dy);
      // A tapered gouge has a narrow cut beside its raised arris. Its point
      // dies into the ground of the panel, including on the smallest leaves.
      return [[-1,.0],[-.73,.34],[-.51,.75],[-.32,.52],[.08,1.],[.61,.48],[1,.0]].map(([u,d])=>
        screen(sign*(x-u*widths[j]*dy/len),y+u*widths[j]*dx/len,.032+d*Math.min(.139,widths[j]*1.45)));
    });
    const flanks=[oak,carving,shade,carving,shade,oak];
    for(let j=1;j<rib.length;j++) for(let k=1;k<rib[j].length;k++){
      const a=rib[j-1],b=rib[j];
      B.quad(a[k-1],b[k-1],b[k],a[k],flanks[k-1],cutWood);
    }
  }
  for(const sign of [-1,1]){
    const flourish=[[.025,4.59],[.33,4.63],[.69,4.75],[.93,4.93],[1.11,5.10],[1.36,5.15],
                    [1.55,5.04],[1.57,4.86],[1.43,4.78],[1.32,4.86],[1.37,4.94]];
    relief(sign,flourish,[.041,.075,.094,.12,.15,.16,.145,.125,.092,.065,.024],rubbed);
    const vine=[[.04,5.40],[.32,5.57],[.65,5.59],[.91,5.47],[1.13,5.38],[1.36,5.40],
                [1.59,5.50],[1.83,5.43],[2.07,5.25],[2.14,5.04],[2.08,4.96],[1.99,5.01]];
    relief(sign,vine,[.038,.068,.070,.09,.098,.104,.11,.101,.083,.065,.05,.02],carving);
    relief(sign,[[.01,5.06],[.21,5.18],[.46,5.21],[.70,5.15],[.84,5.03],[.77,4.97],[.68,5.02]],
      [.051,.074,.068,.063,.054,.032,.011],carving);
    relief(sign,[[.01,5.32],[.09,5.18],[.20,5.09],[.40,5.05],[.54,5.07],[.57,5.14],[.52,5.16]],
      [.045,.057,.049,.048,.035,.023,.007],carving);
    for(const [x,y,size] of [[.33,5.52,.39],[.70,5.51,.27],[1.86,5.35,.29],[.45,4.69,.38],[1.87,4.60,.32]]){
      const leaf=[[x,y],[x+.16*size,y+.20*size],[x+.42*size,y+.33*size],[x+.64*size,y+.59*size],[x+.76*size,y+.80*size]];
      relief(sign,leaf,[.018,.044,.063,.043,.007],rubbed);
    }
    // Each acanthus leaf grows out of a scroll, splits into lobes and
    // folds along its midrib. A gouged vein separates the two bevels.
    for(const [x,y,dx,dy,w] of [[.30,5.57,.34,-.29,.10],[.69,5.58,.38,-.31,.11],
      [1.08,5.39,-.12,.24,.074],[1.44,5.41,.34,-.24,.09],[1.79,5.46,.25,-.28,.085],
      [.40,4.66,.05,.29,.074],[.69,4.77,-.04,.30,.078],[1.10,5.05,.02,-.26,.082],
      [1.56,4.89,.21,.19,.077],[.18,5.10,.19,.20,.068]]){
      const len=Math.hypot(dx,dy), ribs=[];
      for(const [t,spread] of [[0,.17],[.26,.68],[.44,1],[.53,.70],[.63,.94],[.72,.55],[.81,.70],[1,.035]]){
        const bias=.028*Math.sin(Math.PI*t);
        ribs.push([[-1,.0],[-.30,.61],[-.06,.38],[.13,.93],[.57,.44],[1,.0]].map(([u,lift])=>{
          const away=w*spread*u+bias;
          return screen(sign*(x+dx*t-dy*away/len),y+dy*t+dx*away/len,.043+lift*spread*.094);
        }));
      }
      const faces=[carving,rubbed,oak,rubbed,carving];
      for(let j=1;j<ribs.length;j++) for(let k=0;k<faces.length;k++)
        B.quad(ribs[j-1][k],ribs[j][k],ribs[j][k+1],ribs[j-1][k+1],faces[k],cutWood);
    }
  }

  // Sculptural groups restored on the ILM model show a sea god and an
  // upturned whale on each side of the tall centre light. All are solid
  // carvings, with the tails and raised arms breaking the sky silhouette.
  const patina=[.153,.153,.124], highWood=[.221,.205,.153], darkWood=[.068,.070,.057];
  for(const sign of [-1,1]){
    const place=(x,y,d)=>screen(sign*x,y,d);
    const spar=(a,b,r0,r1,c=patina)=>B.cyl(place(...a),place(...b),r0,r1,8,c,cutWood,true);
    const form=(spine,col)=>{
      const rows=[],cols=[];
      for(let j=0;j<spine.length;j++){
        const [x,y,d,r,g]=spine[j],before=spine[Math.max(0,j-1)],after=spine[Math.min(spine.length-1,j+1)];
        const dx=after[0]-before[0],dy=after[1]-before[1],len=Math.max(.001,Math.hypot(dx,dy)), pts=[],tints=[];
        for(let k=0;k<=10;k++){
          const a=TAU*k/10,offset=r*Math.cos(a);
          pts.push(place(x-offset*dy/len,y+offset*dx/len,d+g*Math.sin(a)));
          tints.push(scale3(col,.88+.17*Math.cos(a-.8)));
        }
        rows.push(pts);cols.push(tints);
      }
      B.grid(rows,cols,cutWood,false);
      for(const j of [0,spine.length-1]){
        const center=place(...spine[j].slice(0,3)),ring=rows[j];
        for(let k=0;k<10;k++) B.tri(center,ring[k],ring[k+1],col,cutWood);
      }
    };
    const fin=(points,col)=>{
      const mid=points.reduce((v,p)=>v.map((s,k)=>s+p[k]/points.length),[0,0,0]), tip=place(mid[0],mid[1],mid[2]+.041);
      for(let j=0;j<points.length;j++) B.tri(tip,place(...points[j]),place(...points[(j+1)%points.length]),col,cutWood);
    };
    // The outside head bears down on the scroll. Its tail folds up toward
    // the central lamp, leaving a separate fork visible against the sky.
    form([[2.11,5.69,.14,.07,.10],[2.01,5.78,.14,.19,.195],[1.80,5.77,.14,.235,.245],
          [1.60,5.83,.14,.19,.21],[1.39,5.98,.14,.14,.15],[1.25,6.18,.13,.10,.10],[1.22,6.33,.13,.050,.05]],patina);
    fin([[1.22,6.26,.13],[1.15,6.42,.16],[1.10,6.60,.15],[1.24,6.54,.14],[1.29,6.45,.14],[1.56,6.55,.13],[1.48,6.39,.14],[1.28,6.28,.13]],highWood);
    fin([[1.85,5.81,.28],[1.77,5.70,.35],[1.62,5.66,.36],[1.70,5.78,.29]],highWood);
    spar([1.95,5.82,.31],[1.95,5.82,.36],.055,.038,darkWood);
    for(const [a,b] of [[[2.08,5.68,.21],[1.98,5.67,.304]],[[1.98,5.67,.304],[1.87,5.70,.34]],
                         [[1.76,5.80,.35],[1.67,5.87,.32]]]) spar(a,b,.020,.010,darkWood);
    for(let j=0;j<4;j++){
      const x=1.47+.105*j,y=6.09-.062*j;
      fin([[x-.10,y,.13],[x-.07,y+.087,.13],[x+.042,y-.01,.14]],patina);
    }
    for(let j=0;j<5;j++){
      const x=.24+j*.365,y=crestY(x)+.028;
      form([[x,y,.106,.014,.013],[x+.05,y+.086,.116,.045,.05],[x+.13,y+.13,.116,.066,.074],
            [x+.23,y+.127,.109,.064,.061],[x+.30,y+.086,.103,.044,.034]],patina);
    }
    form([[.24,5.79,.085,.070,.072],[.49,5.85,.085,.23,.185],[.73,5.97,.085,.20,.163],
          [.79,6.11,.083,.129,.14],[.81,6.29,.065,.18,.153],[.92,6.44,.058,.205,.155],
          [.97,6.50,.054,.09,.10]],patina);
    form([[.99,6.48,.065,.076,.085],[1.02,6.60,.075,.146,.139],[1.045,6.70,.105,.155,.151],
          [1.03,6.82,.104,.128,.117],[1.005,6.86,.085,.061,.060]],highWood);
    form([[1.05,6.81,.11,.066,.059],[1.14,6.72,.116,.100,.090],[1.14,6.58,.16,.082,.070],
          [1.08,6.50,.179,.048,.047]],patina);
    spar([.82,6.39,.095],[.64,6.56,.143],.087,.069);
    spar([.64,6.56,.143],[.85,6.75,.156],.069,.049,highWood);
    spar([1.03,6.40,.10],[1.15,6.53,.12],.083,.062);
    spar([1.15,6.53,.12],[1.00,6.97,.16],.064,.048,highWood);
    for(let j=0;j<6;j++){
      const x=.941+j*.032;
      spar([x,6.79,.20],[x+.031,6.70,.234],.022,.025,patina);
      spar([x+.031,6.70,.234],[x+.05,6.55+.033*Math.sin(2*j),.229],.025,.011,patina);
    }
    spar([.58,6.37,.13],[1.125,7.14,.15],.021,.018,darkWood);
    for(const k of [-1,0,1]){
      const u=1.12+k*.067;
      spar([1.08,7.08,.15],[u,7.14-k*.044,.15],.019,.014,darkWood);
      spar([u,7.14-k*.044,.15],[u+.071,7.265-k*.043,.15],.014,.006,darkWood);
    }
  }
  function sternLamp(x,y,z,size){
    const p=(r,h,a=0)=>[x+size*r*Math.sin(a),y+size*h,z-size*r*Math.cos(a)];
    const spin=(h0,r0,h1,r1,shade,mat,caps=false)=>B.cyl(p(0,h0),p(0,h1),size*r0,size*r1,8,shade,mat,caps);
    const bronze=[.108,.106,.082], rubbedMetal=[.157,.138,.098], metal=pearlFinish.bronze;
    spin(-.73,.075,-.49,.100,iron,metal);spin(-.49,.100,-.41,.168,bronze,metal);spin(-.41,.168,-.33,.200,iron,metal);
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4,b=(i+1)*Math.PI/4,middle=(a+b)*.5;
      const pane=[[0,0,middle],[1,0,middle],[1,1,middle],[0,1,middle]];
      const q=[p(.178,-.35,a),p(.178,-.35,b),p(.316,.36,b),p(.316,.36,a)];
      B.tri(q[0],q[1],q[2],pane.slice(0,3),pearlGlass.lantern);
      B.tri(q[0],q[2],q[3],[pane[0],pane[2],pane[3]],pearlGlass.lantern);
      B.cyl(p(.181,-.35,a),p(.323,.365,a),.012*size,.014*size,5,iron,metal);
    }
    for(const t of [.20,.42,.67,.96]){
      const h=lerp(-.35,.36,t),r=lerp(.178,.316,t);
      spin(h,r+.005,h+.017,r+.009,iron,metal);
    }
    spin(.35,.333,.383,.357,rubbedMetal,metal);
    for(const [h0,r0,h1,r1] of [[.383,.337,.47,.304],[.47,.304,.54,.208],[.54,.208,.57,.112],
      [.57,.112,.605,.110],[.605,.11,.641,.080],[.641,.080,.675,.048],[.675,.048,.711,.060],[.711,.06,.837,.006]])
      spin(h0,r0,h1,r1,bronze,metal);
    // Raised seams catch the light on the eight folded pieces of the hood.
    for(let i=0;i<8;i++){
      const a=TAU*i/8;
      B.cyl(p(.335,.387,a),p(.304,.471,a),.006*size,.006*size,5,rubbedMetal,metal);
      B.cyl(p(.304,.471,a),p(.209,.540,a),.006*size,.004*size,5,rubbedMetal,metal);
    }
  }
  const lantern=[0,6.92,-14.19];
  sternLamp(...lantern,1.53);
  for(const side of [-1,1]) sternLamp(side*pearlSideLamp[0],pearlSideLamp[1],pearlSideLamp[2],1.30);
  return lantern;
}

function addPearlProw(B, ship) {
  const stem=ship.length/2, P=(x,y,run)=>[x,y,stem+run];
  const pitch=[.041,.044,.045], edge=[.084,.085,.078];
  const dress=[.080,.086,.081], fold=[.151,.151,.129], oak=[.134,.139,.126];
  const skin=[.173,.176,.159], hair=[.068,.070,.064], ash=[.195,.193,.163];
  const figure=(x,y,z)=>P(1.12*x,1.04+1.04*y,1.22+.76*z+.11*(y-2));
  const timber=pearlFinish.carved;
  // A section is given in metres from the stem: x, height, run, and two radii.
  // Pawls, drapery, limbs and quills all have a back and a cut end in silhouette.
  function carve(rows,color,sides=12,upright=false,map=figure) {
    const rings=rows.map(([x,y,z,w,h],i)=>{
      const a=rows[Math.max(0,i-1)],b=rows[Math.min(i+1,rows.length-1)];
      const tangent=upright?[0,1,0]:norm3([b[0]-a[0],b[1]-a[1],b[2]-a[2]]);
      const ref=Math.abs(tangent[0])>.92?[0,0,1]:[1,0,0];
      const v=norm3(cross3(tangent,ref)), u=cross3(v,tangent);
      return Array.from({length:sides},(_,j)=>{
        const t=TAU*j/sides, cu=w*Math.cos(t),sv=h*Math.sin(t);
        return map(x+u[0]*cu+v[0]*sv,y+u[1]*cu+v[1]*sv,z+u[2]*cu+v[2]*sv);
      });
    });
    const points=[],colors=[];
    for(let j=0;j<=sides;j++){
      points.push(rings.map(r=>r[j%sides]));
      colors.push(rows.map((_,i)=>scale3(color,.955+.045*Math.cos(j*TAU/sides+.33*i))));
    }
    B.grid(points,colors,timber,false);
    for(const end of [0,rows.length-1]){
      const [x,y,z]=rows[end],center=map(x,y,z);
      for(let j=0;j<sides;j++){
        const a=rings[end][j], b=rings[end][(j+1)%sides];
        B.tri(center,end? a:b,end? b:a,color,timber);
      }
    }
  }
  // The cutwater rises out of the forefoot as one thick timber under the angel.
  // Its full-thickness cheeks are visible through the sweep of the head rails.
  const knee=[[-1.14,-.39,2.49,.28],[-.48,-.21,2.14,.29],[.10,.12,1.97,.26],
    [.77,.49,1.94,.22],[1.38,.88,2.13,.20],[1.91,1.36,2.43,.18],
    [2.32,1.87,2.96,.16],[2.57,2.45,3.63,.12],[2.65,3.18,3.95,.07]];
  for(let i=0;i<knee.length-1;i++){
    const board=(j,u,v)=>{const [z,b,t,w]=knee[j];return P(u*w,lerp(b,t,v),z);};
    for(const side of [-1,1]){
      for(let k=0;k<4;k++){
        const a=k/4,b=(k+1)/4, col=scale3(pitch,.88+.13*Math.sin(k*3.8));
        B.quad(board(i,side,a),board(i+1,side,a),board(i+1,side,b),board(i,side,b),col,timber);
      }
    }
    for(const v of [0,1]) B.quad(board(i,-1,v),board(i,1,v),board(i+1,1,v),board(i+1,-1,v),v?edge:pitch,timber);
  }
  // The three cheek rails sweep down from the forecastle, then return
  // sharply up the stem. The spaces between them are open all the way through.
  function rail(side,t,tier) {
    const z=lerp(-3.07,2.62,t), back=[2.53,3.33,4.16][tier], head=[2.98,3.65,4.45][tier];
    const y=lerp(back,head,t)-Math.sin(Math.PI*t)*[.92,1.20,1.55][tier];
    const w=Math.max(hullData(ship).halfBeam(Math.min(stem,z+stem))+.09,
      2.08*(1-t)+.11*t+.08*Math.sin(Math.PI*t));
    return [side*(w+(.060*tier)*Math.sin(Math.PI*t)),y,z];
  }
  for(const side of [-1,1]){
    for(let tier=0;tier<3;tier++){
      const rows=Array.from({length:22},(_,i)=>{
        const t=i/21;
        return [...rail(side,t,tier),(.080+.018*tier)*(.82+.18*Math.sin(Math.PI*t)),.087+.013*tier];
      });
      carve(rows,tier===2?edge:pitch,8,false,P);
      const beading=rows.map(([x,y,z])=>[x+side*.045,y+.064,z,.035,.028]);
      carve(beading,edge,7,false,P);
    }
    for(let j=1;j<9;j++){
      const t=j/9,a=rail(side,t,0),b=rail(side,t-.040,2);
      const mid=mix3(a,b,.53); mid[0]-=side*.047;
      carve([[...a,.059,.066],[...mid,.055,.063],[...b,.064,.066]],pitch,7,false,P);
    }
  }
  // A close-wrapped peplos follows the figure and flows back into the stem,
  // keeping a single raked outline from the waterline to the raised hand.
  carve([[-.04,2.09,1.12,.235,.19],[-.02,2.31,1.22,.208,.18],
    [.004,2.52,1.32,.232,.18],[.012,2.71,1.42,.28,.206],[.014,2.89,1.47,.318,.19],
    [.015,3.015,1.48,.278,.142],[.01,3.075,1.51,.146,.097]],dress,18,true);
  const robe=[],finish=[];
  for(let i=0;i<=21;i++){
    const v=i/21, radius=.19+.145*Math.sin(v*Math.PI), ring=[],colors=[];
    for(let j=0;j<=40;j++){
      const a=j*TAU/40, sin=Math.sin(a),cos=Math.cos(a);
      const sweep=TAU*(3.35*v+.20*sin-.19*cos+.10*Math.sin(v*9.+a));
      const deep=.5+.5*Math.cos(sweep), curl=deep**2.5, loose=(1-.63*v)*(.60+.22*sin+.17*cos);
      const x=(radius+.12*loose*curl)*cos;
      const z=.50+.88*v+.09*Math.sin(v*Math.PI)+(.21+.08*loose*curl)*sin;
      ring.push(figure(x,1.07+1.74*v+.105*(1-v)**3*(1+Math.cos(3*a)),z));
      colors.push(mix3(dress,fold,.08+.52*loose*curl));
    }
    robe.push(ring);finish.push(colors);
  }
  B.grid(robe,finish,timber,false);
  for(const side of [-1,1]){
    carve([[side*.090,2.99,1.56,.025,.026],[side*.168,2.97,1.54,.043,.032],
      [side*.231,2.88,1.47,.044,.034],[side*.259,2.81,1.38,.023,.019]],fold,8);
    carve([[side*.074,1.34,.59,.018,.027],[side*.252,1.57,.80,.041,.042],
      [side*.291,1.93,1.03,.041,.052],[side*.231,2.20,1.26,.034,.051],[side*.12,2.35,1.43,.016,.022]],fold,8);
  }
  // A diagonal swathe across the bodice catches grazing light on the shoulder.
  carve([[-.237,2.54,1.34,.036,.050],[-.17,2.63,1.53,.056,.071],
    [.012,2.74,1.61,.067,.082],[.182,2.89,1.62,.054,.072],[.254,3.01,1.48,.036,.064]],fold,9);
  carve([[.015,2.99,1.48,.123,.102],[.016,3.115,1.55,.106,.10],
    [.011,3.255,1.69,.109,.10]],oak,13,true);

  // The lifted chin, brow and nose are distinct cuts in the side profile.
  // Rings follow the profile from throat to crown. The eye recess sits
  // behind the brow; the nose, upper lip and chin catch separate slivers of light.
  carve([[.012,3.215,1.704,.055,.063],[.011,3.247,1.751,.094,.099],
    [.010,3.279,1.758,.111,.123],[.009,3.307,1.747,.122,.121],
    [.008,3.335,1.739,.134,.137],[.007,3.366,1.730,.144,.126],
    [.004,3.405,1.705,.157,.147],[.003,3.452,1.695,.155,.149],
    [.001,3.492,1.690,.148,.151],[0,3.522,1.680,.158,.166],
    [0,3.600,1.657,.147,.157],[-.004,3.668,1.625,.119,.122],
    [-.007,3.706,1.604,.066,.070]],skin,22,true);
  carve([[.005,3.505,1.822,.030,.020],[.005,3.466,1.859,.021,.026],
    [.006,3.419,1.897,.030,.033],[.006,3.401,1.874,.036,.023]],skin,11,true);
  for(const side of [-1,1]){
    carve([[side*.036,3.505,1.828,.010,.009],[side*.081,3.508,1.818,.014,.012],
      [side*.115,3.498,1.794,.012,.009],[side*.131,3.487,1.769,.004,.005]],oak,8);
    carve([[side*.039,3.467,1.839,.004,.004],[side*.073,3.474,1.830,.008,.007],
      [side*.103,3.470,1.813,.007,.006],[side*.118,3.473,1.792,.003,.004]],hair,7);
    carve([[side*.153,3.438,1.666,.015,.016],[side*.158,3.418,1.635,.028,.019],
      [side*.151,3.381,1.639,.019,.013],[side*.144,3.369,1.655,.008,.010]],oak,9);
  }
  carve([[-.043,3.340,1.858,.006,.006],[-.015,3.344,1.873,.009,.009],
    [.003,3.341,1.879,.009,.006],[.022,3.345,1.870,.009,.007],[.050,3.341,1.852,.005,.005]],oak,8);
  // A compact cap of curls frames the face without changing its classical profile.
  carve([[0,3.08,1.45,.081,.049],[-.008,3.22,1.44,.107,.066],[-.015,3.44,1.50,.155,.087],
    [-.012,3.60,1.53,.157,.105],[-.006,3.70,1.60,.117,.089],[0,3.73,1.66,.056,.053]],hair,16,true);
  for(let i=0;i<14;i++){
    const a=(i/13)*Math.PI*1.70+.65, sn=Math.sin(a),cs=Math.cos(a);
    const h=3.56+.047*Math.cos(i*2.18), x=.137*cs, z=1.62+.123*sn;
    carve([[x*.65,h+.146,1.64+.074*sn,.033,.033],[x*1.04,h+.077,z,.047,.045],
      [x*1.11,h+.018,z+.017,.040,.041],[x*1.04,h-.036,z-.004,.022,.024]],
      mix3(hair,oak,.28+.14*Math.sin(i*3.13)),9);
  }
  // One arm crosses the bodice, one rises well above the head. The wrist is
  // straight under the bird, with daylight between face and forearm.
  carve([[.22,2.96,1.45,.107,.112],[.31,2.99,1.50,.113,.112],
    [.42,3.14,1.57,.096,.086],[.51,3.29,1.66,.077,.077],[.55,3.37,1.69,.089,.076],
    [.59,3.58,1.77,.083,.070],[.62,3.84,1.87,.054,.049],[.64,4.04,1.99,.044,.038]],oak,13);
  carve([[.638,4.01,1.98,.045,.043],[.651,4.096,2.025,.062,.051],
    [.665,4.14,2.080,.070,.045],[.676,4.18,2.12,.051,.034]],skin,12);
  for(let j=0;j<4;j++){
    const x=.625+.031*j;
    carve([[x,4.154,2.08,.021,.019],[x+.005,4.206,2.126,.020,.016],
      [x+.008,4.242+.008*(1-j),2.132,.014,.013],[x+.013,4.257,2.106,.010,.009]],skin,8);
  }
  carve([[.622,4.08,2.03,.025,.025],[.595,4.14,2.08,.021,.019],[.611,4.204,2.10,.016,.013]],skin,8);
  carve([[-.215,2.95,1.43,.110,.110],[-.287,2.904,1.51,.115,.100],
    [-.31,2.75,1.62,.089,.085],[-.291,2.68,1.68,.085,.079],[-.22,2.70,1.72,.093,.076],
    [-.12,2.80,1.75,.071,.059],[-.028,2.938,1.708,.050,.043]],oak,12);
  carve([[-.045,2.91,1.71,.052,.042],[-.01,2.986,1.709,.059,.036],
    [.034,3.032,1.669,.054,.035],[.06,3.078,1.633,.021,.017]],skin,10);

  // Long overlapping primaries grow from a raised wrist. Each feather has
  // a convex front and a quill catching a thin strip of rubbed-through gilt.
  const feather=(root,tip,width,depth,col)=>{
    const axis=norm3(tip.map((v,i)=>v-root[i])), vane=norm3(cross3(axis,[0,0,1])), normal=cross3(vane,axis);
    const shape=[[.035,.16],[.18,.75],[.38,1],[.69,.84],[.89,.50],[.992,.035]];
    const points=[],tones=[];
    for(const [t,f] of shape){
      const centre=mix3(root,tip,t), row=[], shade=[];
      for(const [w,h] of [[1,0],[.29,.68],[0,1],[-.41,.50],[-1,0],[-.18,-.55],[.48,-.30],[1,0]]){
        const v=add3(centre,add3(scale3(vane,w*width*f),scale3(normal,h*depth*f)));
        row.push(figure(...v));shade.push(scale3(col,.82+.19*Math.max(h,0)));
      }
      points.push(row);tones.push(shade);
    }
    B.grid(points,tones,timber,false);
  };
  for(const side of [-1,1]){
    const S=(x,y,z)=>[side*x,y,z];
    // The primaries overlap a continuous fan; only the last few centimetres
    // of each tip part against the sky.
    const fan=[],fanTones=[];
    for(let row=0;row<2;row++){
      const r=[],tints=[];
      for(let i=0;i<=10;i++){
        const t=i/10;
        const root=S(.18+.57*t,2.96+.24*Math.sin(t*Math.PI*.86),1.30-.59*t);
        const tip=S(.49+.75*t,2.64+.155*t-.10*Math.sin(t*Math.PI),.705-.576*t);
        const v=mix3(root,tip,row?.81:0);
        r.push(figure(...v));tints.push(mix3(dress,fold,.14+.31*t));
      }
      fan.push(r);fanTones.push(tints);
    }
    B.grid(fan,fanTones,timber,side<0);
    carve([[...S(.19,2.91,1.35),.11,.13],[...S(.37,3.04,1.18),.14,.14],
      [...S(.59,3.23,.979),.144,.11],[...S(.77,3.16,.75),.11,.080],
      [...S(.98,2.96,.45),.084,.057],[...S(1.22,2.78,.17),.018,.019]],fold,12);
    for(let j=0;j<8;j++){
      const t=j/7;
      feather(S(.26+.53*t,2.996+.162*Math.sin(Math.PI*t),1.27-.54*t),
        S(.50+.75*t,2.59+.16*t-.11*Math.sin(t*Math.PI),.70-.59*t),.117+.029*t,.041,mix3(dress,fold,.40+.52*t));
      if(j<7) feather(S(.28+.47*t,3.05+.145*Math.sin(Math.PI*t),1.26-.47*t),
        S(.46+.57*t,2.81+.16*t,.88-.45*t),.084,.049,mix3(fold,ash,.15+.20*Math.sin(t*Math.PI)));
    }
  }
  // A small bird balances on the upturned fingers. Its horizontal wingspan
  // contrasts with the long, lowered wings of the figure itself.
  carve([[.66,4.23,2.10,.019,.018],[.66,4.278,2.12,.019,.017],
    [.65,4.314,2.17,.025,.021]],oak,8);
  carve([[.66,4.262,1.89,.063,.025],[.66,4.292,2.012,.059,.046],
    [.66,4.336,2.152,.076,.060],[.66,4.348,2.220,.058,.059],
    [.66,4.404,2.27,.045,.044],[.66,4.419,2.32,.055,.047],[.66,4.413,2.365,.033,.026]],ash,12);
  carve([[.66,4.416,2.35,.030,.021],[.66,4.405,2.41,.014,.009],[.66,4.394,2.44,.004,.005]],oak,8);
  for(const side of [-1,1]){
    const V=(span,y,z)=>[.66+side*span,y,z];
    for(let i=0;i<6;i++){
      const t=i/5;
      feather(V(.025+.10*t,4.342+.029*t,2.18-.04*t),
        V(.21+.34*t,4.40+.12*t+(side>0?.07:-.06)*t,2.04-.14*t),
        .045,.023,mix3(oak,ash,.49+.45*t));
    }
  }
}

function addPearlDeadeye(B, x, y, z, flip, timber, strap) {
  const radius=.153, rim=angle=>[radius*Math.cos(angle),radius*Math.sin(angle)];
  const point=(yz,t)=>[x+t,y+flip*yz[1],z+yz[0]], exits=[];
  for(let hole=0;hole<3;hole++){
    const angle=-Math.PI/2+hole*TAU/3, start=angle-Math.PI/3;
    const edge=Array.from({length:5},(_,i)=>rim(start+i*TAU/12));
    const boundary=[[0,0],edge[0].map(v=>v*.51),...edge,edge[4].map(v=>v*.51)];
    const centre=[.070*Math.cos(angle),.070*Math.sin(angle)];
    const bore=boundary.map(([u,v])=>{
      const du=u-centre[0],dv=v-centre[1],k=.035/Math.hypot(du,dv);
      return [centre[0]+du*k,centre[1]+dv*k];
    });
    exits.push(point(centre,0));
    for(let j=0;j<boundary.length;j++){
      const k=(j+1)%boundary.length, a=boundary[j], b=boundary[k], c=bore[k], d=bore[j];
      for(const t of [-.047,.047]) B.quad(point(a,t),point(b,t),point(c,t),point(d,t),timber,15);
      B.quad(point(c,.047),point(d,.047),point(d,-.047),point(c,-.047),strap,0);
    }
    for(let j=0;j+1<edge.length;j++){
      for(const side of [-1,1]){
        const outer=v=>point(v.map(t=>t*1.078),side*.028);
        B.quad(point(edge[j],side*.047),point(edge[j+1],side*.047),outer(edge[j+1]),outer(edge[j]),timber,15);
        if(side===1) B.quad(outer(edge[j]),outer(edge[j+1]),point(edge[j+1].map(t=>t*1.078),-.028),point(edge[j].map(t=>t*1.078),-.028),strap,0);
      }
    }
  }
  return exits;
}

function addPearlRig(B, ship, tip) {
  const sails = [];
  const spar = [.135,.110,.084], wornWood = [.194,.157,.115], pitch = [.036,.033,.030];
  const standing = [.061,.058,.052], braid = [.143,.120,.090];
  const deck = z => hullData(ship).deck(z), beam = z => hullData(ship).halfBeam(z);
  const fore = {z:7.15, top:21.35, partners:deck(7.15), platform:10.89, radius:.27};
  const main = {z:-1.30, top:ship.rigHeight, partners:deck(-1.30), platform:12.22, radius:.315};
  const mizzen = {z:-7.25, top:17.15, partners:4.45, platform:11.08, radius:.215};
  const point = (m,y,dz=0) => [0,y,m.z+dz];
  const line = (a,b,r,color=standing) => B.stay(a,b,r,r*.94,6,color,pearlCordMaterial);
  for (const m of [fore,main,mizzen]) {
    const p = m.platform, r = m.radius;
    // The lower mast and topmast overlap through the trestletrees. The
    // bindings and the top's underside read in silhouette from the deck.
    B.cyl(point(m,m.partners-.30),point(m,p+.92),r,r*.71,14,spar,pearlMastMaterial,true);
    B.cyl(point(m,p+.18),point(m,m.top-.93),r*.67,r*.27,12,wornWood,pearlMastMaterial,true);
    B.cyl(point(m,m.top-.97),point(m,m.top+.06),r*.28,r*.18,10,spar,pearlMastMaterial,true);
    // A pitched mast coat laps over the wooden wedges where the spar
    // passes through the deck. Its foot remains visible from the helm.
    B.cyl(point(m,m.partners+.006),point(m,m.partners+.069),r*1.86,r*1.70,16,pitch,2,true);
    B.cyl(point(m,m.partners+.068),point(m,m.partners+.27),r*1.70,r*1.04,16,standing,2);
    for (const y of [m.partners+.32,p-.80,p-.61,p+.46,p+.79]) {
      const rad=r*(y<p-1 ? 1.04 : .79);
      B.cyl(point(m,y),point(m,y+.095),rad,rad,12,pitch,2);
    }
    const topWidth=r*4.0, corners=[];
    for (let i=0;i<14;i++) {
      const t=i*TAU/14;
      corners.push([topWidth*Math.cos(t),p+.14,m.z-.10+.73*topWidth*Math.sin(t)]);
    }
    for (let i=0;i<corners.length;i++) {
      const a=corners[i], b=corners[(i+1)%corners.length];
      const under=v=>[v[0]*.83,v[1]-.24,m.z+(v[2]-m.z)*.83];
      B.tri(point(m,p+.14,-.10),b,a,wornWood,15);
      B.quad(a,b,under(b),under(a),spar,15);
      B.tri(point(m,p-.10,-.10),under(a),under(b),pitch,15);
    }
    for (const side of [-1,1]) {
      const boardX=side*(beam(m.z)+.18), boardY=deck(m.z)+.13;
      const base=z=>[boardX,boardY+.05,z];
      B.box(Math.min(boardX,boardX-side*.29),boardY-.105,m.z-1.52,
            Math.max(boardX,boardX-side*.29),boardY+.04,m.z+.58,spar,15);
      // Four shrouds fan from the aft-raked channel into the masthead.
      const loft=[side*topWidth*.49,p-.13,m.z-.04];
      const offsets=[-1.38,-.76,-.15,.47];
      for (const dz of offsets) {
        const z=m.z+dz, foot=base(z);
        B.cyl([side*beam(z)*.991,deck(z)-.57,z],foot,.055,.050,6,pitch,vesselMaterial.forgedIron);
        const tarredElm=[.085,.065,.046];
        const low=addPearlDeadeye(B,boardX,boardY+.19,z,1,tarredElm,pitch);
        const high=addPearlDeadeye(B,boardX,boardY+.64,z,-1,tarredElm,standing);
        // The lanyard reeves through both blocks, alternating sides on each turn.
        for(let j=0;j<3;j++){
          const hi=high[j], lo=low[j], next=low[(j+1)%3];
          const face=(p,t)=>[p[0]+side*t,p[1],p[2]];
          line(face(lo,.044),face(hi,.044),.016,braid);
          line(face(hi,.046),face(hi,-.046),.016,braid);
          if(j<2) line(face(hi,-.044),face(next,-.044),.016,braid);
          line(face(lo,-.046),face(lo,.046),.016,braid);
        }
        line([boardX,boardY+.788,z],[loft[0],loft[1],loft[2]+dz*.12],.041);
      }
      const rungCount=Math.round((p-boardY)/.49);
      for (let j=1;j<rungCount;j++) {
        const t=j/rungCount, at=dz=>mix3([boardX,boardY+.788,m.z+dz],[loft[0],loft[1],loft[2]+dz*.12],t);
        line(at(offsets[0]),at(offsets[3]),.021);
      }
      line([side*topWidth*.92,p+.14,m.z-.22],point(m,m.top-.91),.030);
      line([side*topWidth*.78,p+.14,m.z+.18],point(m,m.top-2.02),.023);
    }
  }
  // The two stays between fore and main carry the main staysails. The
  // sister stays continue above the sails as fine, slack catenaries.
  const spanLine=(a,b,r,sag)=>{
    let last=a;
    for(let i=1;i<=8;i++){
      const t=i/8, next=mix3(a,b,t); next[1]-=4*sag*t*(1-t);
      line(last,next,r); last=next;
    }
  };
  spanLine(point(main,main.top-.47),point(fore,fore.top-.56),.025,.48);
  spanLine(point(main,main.platform+4.9),point(fore,fore.platform+3.03),.028,.37);
  spanLine(point(mizzen,mizzen.top-.48),point(main,main.platform+4.2),.024,.38);
  line(point(mizzen,mizzen.top-.81),point(main,main.platform+.63),.039);
  line(point(mizzen,mizzen.platform+.4),point(main,deck(main.z)+1.0),.046);

  for (const side of [-1,1]) {
    line(point(mizzen,mizzen.top-1.04),[side*beam(-10.55)*.89,4.62,-10.55],.039);
    line(point(main,main.top-1.15),[side*beam(-3.98),deck(-3.98)+.22,-3.98],.036);
  }
  // The skull and crossed bones are dyed into the wind-deformed flag mesh.
  const ensign = (u,v) => {
    const x = Math.abs((u-.49)*1.69);
    const oval = (cx,cy,rx,ry) => ((x-cx)/rx)**2+((v-cy)/ry)**2<1;
    const head = oval(0,.355,.193,.181) || oval(0,.455,.149,.106) || (x<.084 && v>.47 && v<.557);
    const gaps = oval(.076,.39,.045,.039) || (v>.418 && v<.473 && x<(v-.41)*.41);
    const crossed = Math.abs(Math.abs(v-.705)-.34*x)<.020 && x<.31;
    const knuckles = [-1,1].some(side=>oval(.30,.705+side*.122,.031,.027)||oval(.327,.705+side*.087,.028,.028));
    return ((head && !gaps) || crossed || knuckles) ? [.54,.49,.37] : [.027,.026,.025];
  };
  addPennant(B,main.z,main.top,3.62,1.83,ensign,.045);


  // The hems are actually cut: each notch removes a short, irregular wedge.
  // Re-opening a panel seam separates the mesh on its two sides, so daylight
  // can come through the tear without a decal or an extra material pass.
  const canvas = [[.031,.030,.029],[.043,.041,.039],[.056,.053,.051],
                  [.033,.036,.038],[.044,.045,.045],[.064,.061,.056]];
  const yardZ=pearlYardZ, chordSteps=36, hoistSteps=18;
  function square(m,top,foot,half,lower,layer,ink,wear) {
    const part=new MeshBuilder(), height=top-foot, footHalf=lower ? Math.min(lower.half-.20,half*1.39) : half*.95;
    const r=half*.022+.025, braceZ=m.z-(m===mizzen ? 3.73 : 4.12);
    for(const side of [-1,1]) {
      const end=side*(half+.24);
      part.cyl([0,top+.035,yardZ],[end,top+.035,yardZ],r,r*.40,10,spar,15,true);
      part.cyl([side*half*.84,top+.035,yardZ],[side*half*.88,top+.035,yardZ],r*.60,r*.59,8,pitch,2);
      part.cyl([0,Math.min(m.top-.21,top+half*.52+.57),0],[side*(half+.13),top+.06,yardZ],.031,.024,6,standing,2);
      const footrope=t=>[side*(.25+(half-.17)*t),top-.21-.40*Math.sin(Math.PI*t),yardZ-.16];
      for(let i=0;i<5;i++) part.cyl(footrope(i/5),footrope((i+1)/5),.023,.023,5,braid,2);
      for(const t of [.04,.39,.74]) {
        const foot=footrope(t);
        part.cyl([foot[0],top+.015,yardZ],foot,.018,.018,5,standing,2);
      }
      if(m===mizzen) {
        // The mizzen topsail sheets to a bare crossjack yard. The spanker
        // passes abaft this spar instead of fouling sheets led to the deck.
        const end=[side*(lower.half+.15),lower.top+.035,yardZ];
        part.cyl([0,lower.top+.035,yardZ],end,.095,.038,9,spar,15,true);
        part.cyl([0,lower.top+1.55,0],end,.026,.024,5,standing,2);
      }
    }
    // Short rope gaskets turn around the pinched cloth and the yard.
    // Their stations coincide with grid columns at every tier of sail.
    const bays=half>=5 ? 6 : half>=3.5 ? 4 : 3;
    const bundleDrop=Math.min(1.01,.19+.094*height);
    for(let i=1;i<bays;i++){
      const u=i/bays,x=(2*u-1)*half;
      const woodRadius=r*lerp(1,.40,Math.abs(x)/(half+.24));
      const lowerRadius=bundleDrop*.16+.048;
      const around=t=>[x+.055*Math.sin(t),
        top+.035+Math.cos(t)*(Math.cos(t)>0?woodRadius+.018:lowerRadius),
        yardZ+Math.sin(t)*(woodRadius+.022)];
      for(let j=0;j<12;j++) part.cyl(around(TAU*j/12),around(TAU*(j+1)/12),.024,.024,5,braid,vesselMaterial.boltRope);
    }
    const notchAt=wear<.5 ? .26+.06*ink : .75-.035*ink;
    const seam=wear>.67 ? (ink%2===0 ? 21 : 11) : -1;
    const seamRows=seam<0 ? [0,chordSteps] : [0,seam,chordSteps];
    function clothPoint(i,j,lip) {
      const u=i/chordSteps, v=j/hoistSteps, centre=Math.sin(Math.PI*u), mid=Math.sin(Math.PI*v);
      const loose=1-v, side=Math.min(u,1-u), crease=centre*(mid+.32*loose);
      const x=(2*u-1)*(lerp(footHalf,half,v)-half*(lower?.064:.088)*mid);
      const split=i===seam ? Math.max(0,1-Math.abs((v-.32)/.24)) : 0;
      const notch=Math.max(0,1-Math.abs((u-notchAt)/.067));
      const nick=Math.max(0,1-Math.abs((u-(1-notchAt*.82))/.044));
      const fray=centre*(.052*Math.sin(i*2.82+ink)+wear*(.92*notch+.41*nick));
      const y=lerp(foot,top,v)+height*(lower?.084:.210)*centre*loose+fray*loose**4;
      // Radial creases concentrate near a loaded clew. The split selvedges
      // curl in opposite directions while the head and clews stay pinned.
      const fan=Math.sin(13*Math.atan2(v+.04,side+.08)+3*side)*Math.exp(-4*side-2.6*v);
      const ripple=.062*crease*Math.sin(32*u+3.4*v+.65*Math.sin(7*v)+ink);
      const curl=.16*lip*split+.155*wear*notch*loose**5;
      return {p:[x+.17*split*lip,y,yardZ+ripple+.24*fan*mid+curl],uv:[u,v,half*(lower?1.23:1.35)]};
    }
    for(let strip=1;strip<seamRows.length;strip++) {
      const P=[], UV=[];
      for(let i=seamRows[strip-1];i<=seamRows[strip];i++) {
        const row=[], colours=[];
        for(let j=0;j<=hoistSteps;j++) {
          const q=clothPoint(i,j,strip===1?-1:1);
          row.push(q.p);colours.push(q.uv);
        }
        P.push(row);UV.push(colours);
      }
      part.grid(P,UV,1,false);
    }
    if(seam>=0){
      // A few surviving weft bundles bridge the opened seam. They inherit
      // the same cloth coordinates, reef and wind load as each torn lip.
      for(const j of [3,4,8]){
        const a=clothPoint(seam,j,-1), b=clothPoint(seam,j,1);
        const mid=mix3(a.p,b.p,.48); mid[1]-=.022;
        for(const [from,to] of [[a.p,mid],[mid,b.p]]){
          const low=p=>[p[0],p[1]-.012,p[2]];
          part.tri(from,to,low(to),a.uv,1);
          part.tri(from,low(to),low(from),a.uv,1);
        }
      }
    }
    const sheetLeads=[];
    for(const side of [-1,1]) {
      const after=m===fore ? main : mizzen;
      const brace=lower && m!==mizzen
        ? [side*.29,Math.min(top-1.65,after.platform+.95),after.z-.12]
        : [side*beam(braceZ)*(m===mizzen?.85:.975),m===mizzen?4.58:deck(braceZ)+.39,braceZ];
      sheetLeads.push({spars:[[side*(half+.13),top+.06,yardZ]],deck:brace});
      const z=braceZ+.78;
      sheetLeads.push({squareClew:true,toYard:!!lower,spars:[[side*footHalf,foot,yardZ]],
        deck:lower ? [side*(lower.half-.06),lower.top+.07,yardZ] : [side*beam(z)*.97,deck(z)+.40,z]});
    }
    sails.push({rig:'square',z:m.z,footY:top,reefBand:layer,clothSize:[2*half,height],gaskets:[bays,bundleDrop],color:canvas[ink],sheetLeads,mesh:part.build(),plan:measureCanvas(true,part)});
    return {top,half};
  }
  const courses=[0,.52], topsails=[.52,.84], topgallants=[.84,1];
  const foresail=square(fore,10.43,4.06,5.82,null,courses,1,.75);
  const foretop=square(fore,15.44,10.77,4.34,foresail,topsails,3,.41);
  square(fore,19.48,15.83,2.94,foretop,topgallants,5,.38);
  const mainsail=square(main,11.80,4.10,6.48,null,courses,0,.96);
  const maintop=square(main,17.74,12.10,4.93,mainsail,topsails,2,.43);
  square(main,21.90,18.06,3.37,maintop,topgallants,4,.77);
  square(mizzen,15.63,11.45,2.72,{top:10.97,half:3.34},topsails,2,.37);

  // A staysail lies along a fixed diagonal stay. Its free clew swings to
  // leeward and gathers along that stay. The mizzen is laced to a lateen
  // yard, so its leading edge uses exactly the same geometry and motion.
  function triangle(rig,tack,head,clew,colour,reefBand,leadZ) {
    const part=new MeshBuilder(), columns=24, rows=27, mesh=[];
    const length=tack[2]-clew[2], height=head[1]-tack[1];
    const scarRow=6+Math.floor(13*(.5+.5*Math.sin(head[1]*2.61)));
    const weathered=rig==='lateen' || height>6.5;
    for(let i=0;i<=columns;i++){
      const u=i/columns, hem=mix3(tack,clew,u), col=[];
      hem[1]+=.30*Math.sin(Math.PI*u);
      for(let j=0;j<=rows;j++){
        const v=j/rows, p=mix3(hem,head,v);
        const body=Math.sin(Math.PI*u)*(1-v);
        p[0]+=.18*body*(.35+.65*Math.sin(Math.PI*v));
        const leech=u**4*Math.sin(Math.PI*v);
        // The longest free leeches have a split hem. The bitten edge and
        // its turned lip cast the same silhouette into the shadow pass.
        const bite=weathered ? Math.max(0,1-Math.abs(j-scarRow)/1.65) : 0;
        p[2]-=tack[2]-(.35+.46*bite+.045*Math.sin(j*2.7))*leech;
        p[0]+=.095*bite*leech;
        col.push({p,uv:[u,v,0]});
      }
      mesh.push(col);
    }
    const face=(a,b,c)=>part.tri(a.p,b.p,c.p,[a.uv,b.uv,c.uv],1);
    for(let i=0;i<columns;i++) for(let j=0;j<rows;j++){
      face(mesh[i][j],mesh[i+1][j],mesh[i+1][j+1]);
      if(j+1<rows) face(mesh[i][j],mesh[i+1][j+1],mesh[i][j+1]);
    }
    const fairlead=rig==='lateen'?4.78:deck(leadZ)+.76;
    const sheetLeads=[-1,1].map(side=>({stayClew:true,spars:[[0,clew[1],-length]],
      deck:[side*beam(leadZ)*.92,fairlead,leadZ]}));
    sails.push({rig,z:tack[2],footY:tack[1],headY:head[1],headZ:head[2]-tack[2],reefBand,
      sheetTravel:rig==='lateen'?.37:.56,
      clothSize:[length,height],color:colour,sheetLeads,mesh:part.build(),plan:measureCanvas(false,part)});
  }
  function staysail(from,to,lo,hi,length,rise,colour,reef,leadZ){
    line(from,to,.039);
    const tack=mix3(from,to,lo), head=mix3(from,to,hi);
    triangle('jib',tack,head,[0,tack[1]+rise,tack[2]-length],colour,reef,leadZ);
  }
  // Two headsails on the long bowsprit; two more triangles span fore and
  // main. Their differing heights leave daylight above the waist of the ship.
  staysail(tip,point(fore,fore.top-2.03),.10,.73,6.22,-.63,[.054,.052,.048],[.27,.89],9.65);
  staysail([0,deck(12.55)+.94,12.55],point(fore,fore.platform+.54),.06,.83,4.31,.36,[.040,.039,.038],courses,6.53);
  staysail(point(fore,deck(fore.z)+.95,-.20),point(main,main.platform+.55,.27),
    .09,.626,6.62,.29,[.035,.034,.033],courses,-1.94);
  staysail(point(fore,fore.platform+.72,-.20),point(main,main.top-2.24,.27),
    .06,.625,6.76,-.22,[.045,.043,.040],topsails,-2.48);
  const heel=point(mizzen,6.12,3.16), peak=point(mizzen,14.18,-5.43);
  B.cyl(heel,peak,.117,.055,12,spar,15,true);
  for(let j=0;j<11;j++){
    const t=(j+.28)/11,r=lerp(.117,.055,t)+.012;
    B.cyl(mix3(heel,peak,t),mix3(heel,peak,t+.014),r,r,9,braid,2);
  }
  const sling=mix3(heel,peak,.39);
  line(point(mizzen,mizzen.platform+.28),sling,.053);
  line(point(mizzen,mizzen.top-.61),mix3(heel,peak,.82),.031);
  const lateenTack=mix3(heel,peak,.035), lateenHead=mix3(heel,peak,.96);
  triangle('lateen',lateenTack,lateenHead,point(mizzen,6.55,-4.92),[.044,.041,.037],courses,-11.80);
  return {sails,flexMasts:[fore,main,mizzen].map(mast=>({z:mast.z,top:mast.top,base:mast.partners+.42}))};
}

function addPearlAnchor(B,ship,side) {
  const metal=vesselMaterial.forgedIron;
  const timber=[.104,.079,.055], band=[.041,.039,.032], iron=[.044,.045,.044], hemp=[.184,.145,.094];
  const shoulder=z=>hullData(ship).halfBeam(z);
  const tip=[side*(shoulder(10.38)+.85),hullData(ship).deck(10.38)+1.97,10.38];
  const heel=[side*(shoulder(10.04)-.69),tip[1]-.10,10.04];
  B.cyl(heel,tip,.153,.131,4,timber,15,true);
  B.cyl(mix3(heel,tip,.81),mix3(heel,tip,.89),.144,.141,4,band,metal);
  const ring=[tip[0],tip[1]-.39,tip[2]], crown=[side*(shoulder(8.92)+.35),ring[1]-1.32,8.92];
  const along=t=>mix3(ring,crown,t);
  const eye=a=>[ring[0],ring[1]+.137*Math.cos(a),ring[2]+.137*Math.sin(a)];
  for(let i=0;i<12;i++) B.cyl(eye(TAU*i/12),eye(TAU*(i+1)/12),.029,.029,6,iron,metal);
  B.cyl(eye(Math.PI),crown,.066,.096,8,iron,metal,true);
  for(const dz of [-.053,.053]) B.stay(add3(tip,[0,-.025,dz]),eye(dz>0?.45:-.45),.028,.026,6,hemp,2);
  const stock=along(.22);
  for(const sign of [-1,1]){
    const end=add3(stock,[sign*.64,-.03,sign*.14]);
    B.cyl(stock,end,.100,.074,6,timber,15,true);
    B.cyl(mix3(stock,end,.76),mix3(stock,end,.86),.085,.084,6,band,metal);
    const knee=add3(crown,[0,.09,.38*sign]), palm=add3(crown,[0,.34,.64*sign]);
    B.cyl(crown,knee,.085,.070,7,iron,metal);
    B.cyl(knee,palm,.072,.051,7,iron,metal);
    const point=add3(palm,[side*.035,.280,.16*sign]);
    const left=add3(palm,[-side*.057,.012,-.185*sign]), right=add3(palm,[side*.057,-.14,.165*sign]);
    const ridge=add3(palm,[side*.058,.025,.042*sign]);
    B.tri(left,ridge,point,iron,metal);B.tri(point,ridge,right,iron,metal);B.tri(left,right,ridge,band,metal);
  }
  const belay=[side*(shoulder(8.78)-.09),hullData(ship).deck(8.78)+1.14,8.78];
  B.stay(belay,along(.83),.037,.034,7,hemp,2);
}
function buildBlackPearl(ship) {
  const hull = new MeshBuilder(), rudder = new MeshBuilder();
  const pitch=[.025,.028,.028], oak=[.064,.059,.052], edges=[.106,.098,.080];
  const iron=[.049,.050,.052], bronze=[.146,.125,.084], shadow=[.008,.010,.011];
  const deck=z=>hullData(ship).deck(z), half=z=>hullData(ship).halfBeam(z);
  const battery={centres:[-10.46,-7.89,-5.32,-2.75,-.18,2.39,4.96,7.53,10.10],halfWidth:.34,sill:.80,head:.94};
  addFleetHull(hull,ship,0,{tarred:true,bottom:[.048,.045,.036],side:[.048,.050,.047],sideAlt:[.028,.031,.034],
    deck:[.124,.109,.084],deckAlt:[.097,.083,.066]},battery);
  const darkRail=[.037,.040,.037], rubbing=[.067,.068,.057];
  const forecastleStart=7.50, forecastleRise=.73, forecastleEnd=10.28, quarterLevel=4.45;
  const wallHeight=z=>.51+1.63*(1-smooth(-8.9,-3.9,z))+.81*smooth(5.1,7.9,z)-1.26*smooth(9.90,11.75,z);
  const notches=[-6.61,-4.04,-1.47,1.10,3.67,6.24,8.81];
  const railStations=[-9.10,-8.5,-7.83,-5.51,-3.5,-.70,2.72,4.71,5.3,7.3,8.12,9.5,10.05,10.65,11.25,11.80,12.36,12.75,13,
    ...notches.flatMap(z=>[z-.29,z+.29])].sort((a,b)=>a-b);
  for(const side of [-1,1]){
    // The topsides turn back inboard over the round of the bilge.
    const wall=(z,h,inset=0)=>[side*Math.max(0,half(z)-inset-.12*Math.max(0,h)),deck(z)+h,z];
    const shell=(z,level,relief)=>hullData(ship).section(0,z,level,side,
      relief*smooth(0,.75,ship.length/2-Math.abs(z)));
    for(let j=0;j<54;j++){
      const z=ship.length*(j/54-.5),next=ship.length*((j+1)/54-.5);
      for(const band of [.651,.748,.948]){
        const foot=band-.009,top=band+.022;
        hull.quad(shell(z,foot,.003),shell(next,foot,.003),shell(next,band,.049),shell(z,band,.049),pitch,15);
        hull.quad(shell(z,band,.049),shell(next,band,.049),shell(next,top,.050),shell(z,top,.050),darkRail,vesselMaterial.tarredPlank);
        hull.quad(shell(z,top,.050),shell(next,top,.050),shell(next,top+.008,.005),shell(z,top+.008,.005),rubbing,15);
      }
    }
    for(const z of battery.centres){
      const a=z-battery.halfWidth,b=z+battery.halfWidth;
      const opening=inset=>[shell(a,battery.sill,-inset),shell(b,battery.sill,-inset),
        shell(b,battery.head,-inset),shell(a,battery.head,-inset)];
      const lip=opening(0), jamb=opening(.29);
      for(let i=0;i<4;i++) hull.quad(lip[i],lip[(i+1)%4],jamb[(i+1)%4],jamb[i],i===0?edges:pitch,15);
      hull.quad(...opening(.41),shadow,0);
      // A short blind casting reads as a dark circle inside the model's port.
      const centre=shell(z,(battery.sill+battery.head)*.5,-.11);
      const axis=[side,0,-(half(z+.05)-half(z-.05))/.10];
      const face=add3(centre,scale3(axis,.18));
      hull.cyl(add3(centre,scale3(axis,-.19)),face,.103,.113,10,iron,vesselMaterial.forgedIron,true);
      hull.cyl(face,add3(face,scale3(axis,.003)),.073,.073,10,shadow,0,true);
    }
    for(let i=0;i+1<railStations.length;i++){
      const a=railStations[i],b=railStations[i+1],mid=(a+b)*.5;
      // Small openings cut the upper edge of the waist between continuous rails.
      const cut=notches.some(z=>Math.abs(mid-z)<.285);
      const ha=wallHeight(a), hb=wallHeight(b);
      const topA=cut ? Math.max(.13,ha-.35) : ha, topB=cut ? Math.max(.13,hb-.35) : hb;
      hull.quad(wall(a,-.012),wall(b,-.012),wall(b,topB),wall(a,topA),darkRail,vesselMaterial.tarredPlank);
      hull.quad(wall(a,-.012,.13),wall(b,-.012,.13),wall(b,topB,.13),wall(a,topA,.13),oak,15);
      hull.quad(wall(a,topA,-.023),wall(b,topB,-.023),wall(b,topB,.15),wall(a,topA,.15),edges,15);
      if(cut){
        for(const z of [a,b]) hull.quad(wall(z,wallHeight(z)-.35),wall(z,wallHeight(z)),wall(z,wallHeight(z),.13),wall(z,wallHeight(z)-.35,.13),oak,15);
      }
      if(b<=10.05){
        // One sweep from the quarter to the waist and back over the forecastle.
        const rail=(z,h)=>wall(z,wallHeight(z)+h,.085);
        hull.cyl(rail(a,.32),rail(b,.32),.061,.061,6,darkRail,15);
        const n=Math.max(1,Math.round((b-a)/.48));
        for(let k=0;k<n;k++){
          const z=lerp(a,b,(k+.5)/n);
          hull.cyl(wall(z,cut?Math.max(.13,wallHeight(z)-.35):wallHeight(z),.084),rail(z,.32),.037,.033,7,oak,15);
        }
      }
    }
    // Boarding battens break the long waist halfway between the channels.
    for(let i=0;i<9;i++){
      const level=lerp(.72,.992,i/9);
      const step=shell(.91,level,.023);
      hull.box(Math.min(step[0],step[0]+side*.104),step[1]-.019,.63,
               Math.max(step[0],step[0]+side*.104),step[1]+.035,1.19,edges,15);
    }
  }
  for(let j=0;j<12;j++){
    const z=lerp(forecastleStart,forecastleEnd,j/12),next=lerp(forecastleStart,forecastleEnd,(j+1)/12);
    const surface=(station,u)=>[half(station)*u,deck(station)+forecastleRise,station];
    hull.quad(surface(z,-1),surface(next,-1),surface(next,1),surface(z,1),[.139,.119,.095],pearlDeckMaterial);
  }
  const breakY=deck(forecastleEnd), breakBeam=half(forecastleEnd);
  hull.box(-breakBeam,breakY-.045,forecastleEnd-.12,breakBeam,breakY+forecastleRise,forecastleEnd,oak,vesselMaterial.tarredTransom);
  for(const sign of [-1,1]){
    const x=sign*breakBeam*.45;
    hull.box(x-.209,breakY+.015,forecastleEnd,x+.209,breakY+.61,forecastleEnd+.023,pitch,vesselMaterial.tarredTransom);
    hull.box(x-.235,breakY+.59,forecastleEnd+.018,x+.235,breakY+.65,forecastleEnd+.047,edges,15);
  }
  const frontY=deck(forecastleStart),frontBeam=half(forecastleStart);
  hull.box(-frontBeam,frontY-.02,forecastleStart,frontBeam,frontY+forecastleRise,forecastleStart+.11,oak,vesselMaterial.transom);
  for(let i=0;i<3;i++){const z=forecastleStart-.68+i*.22;hull.box(-.52,frontY-.03,z,.52,frontY+(i+1)*.18,z+.235,edges,15);}
  for(const z of [-3.15,3.68]){
    const y=deck(z), halfHatch=z<0?.90:.76;
    hull.box(-halfHatch,y-.02,z-.72,halfHatch,y+.105,z+.72,shadow,0);
    for(const edge of [-1,1]){
      hull.box(edge*halfHatch-.065,y+.078,z-.82,edge*halfHatch+.065,y+.24,z+.82,oak,15);
      hull.box(-halfHatch,y+.078,z+edge*.75-.060,halfHatch,y+.24,z+edge*.75+.060,edges,15);
    }
    for(let i=1;i<9;i++){
      const x=lerp(-halfHatch,halfHatch,i/9),v=lerp(z-.72,z+.72,i/9);
      hull.box(x-.026,y+.146,z-.72,x+.026,y+.180,z+.72,oak,15);
      hull.box(-halfHatch,y+.115,v-.026,halfHatch,y+.148,v+.026,edges,15);
    }
  }
  for(const side of [-1,1]){
    for(const z of [9.0,10.0]){
      const y=deck(z)+forecastleRise;
      hull.cyl([side*.73,y,z],[side*.73,y+.53,z],.098,.114,8,oak,15,true);
    }
    hull.cyl([side*.73,deck(9)+1.12,8.73],[side*.73,deck(10)+1.12,10.28],.073,.073,7,edges,15,true);
  }
  // The bowsprit and flying jib-boom overlap at the cap. The stays attach
  // to the timber below its iron traveller and run forward from both bows.
  const heel=[0,3.05,9.0],tip=[0,8.35,21.2],spar=t=>mix3(heel,tip,t);
  hull.cyl(heel,spar(.72),.305,.165,14,oak,15,true);
  hull.cyl(add3(spar(.58),[0,.22,-.08]),tip,.141,.066,12,darkRail,15,true);
  for(const t of [.15,.30,.45,.57,.64,.698,.79,.93]){
    const foot=t<.57,radius=foot?lerp(.305,.165,t/.72)+.022:t<.72?.192:lerp(.14,.066,(t-.58)/.42)+.018;
    const at=u=>foot?spar(u):add3(spar(u),[0,.12*(1-u)/.42,0]);
    hull.cyl(at(t),at(t+.011),radius,radius,12,iron,2);
  }
  hull.cyl([0,2.56,15.54],spar(.72),.044,.029,7,iron,2);
  for(const side of [-1,1]) hull.cyl([side*(half(10.37)+.035),deck(10.37)+.65,10.37],
    spar(.84),.032,.025,6,iron,2);
  addCapstan(hull,1.96,deck(1.96),oak,iron,bronze);
  for(const side of [-1,1]) addPearlAnchor(hull,ship,side);
  const lantern=addPearlGallery(hull,ship,quarterLevel);
  addPearlProw(hull,ship);
  const {sails,flexMasts}=addPearlRig(hull,ship,tip);
  const hub=[0,quarterLevel+.94,-8.4],pivot=[0,deck(-13)-.24,-13.09];
  addWheelBitts(hull,hub,quarterLevel,oak,bronze);
  addRudderBlade(rudder,[[.78,.10],[.64,-.52],[-1.08,-1.02],[-2.43,-.85],[-2.66,-.30],[-1.47,.08]],.28,oak);
  for(const y of [-.57,.22]){
    hull.cyl([0,pivot[1]+y,-12.85],[0,pivot[1]+y,pivot[2]],.135,.12,8,iron,2);
    rudder.box(-.153,y-.061,-.65,.153,y+.061,.09,iron,2);
  }
  return {hull:hull.build(),sails,flexMasts,
    sprayPlatform:[half(-10.0),quarterLevel,-13,-6.50],
    attach:{
      // Keep both eye heights outside the sheets' sweep as the staysails reef.
      eye:{at:[1.72,quarterLevel+1.64,-8.90]}, 'lamp.stern':{at:lantern}, 'cargo.bed':{at:[1.23,quarterLevel-.003,-7.37]},
      'crew.bow.feet':deckStation(1.68,deck(7.72)+forecastleRise,7.72,.17),
      'crew.mast.feet':deckStation(-.68,hullData(ship).walkable(-.68,-1.60),-1.60,-1.07),
      'crew.stern.feet':deckStation(-1.47,quarterLevel,-12.45,-Math.PI+.97),
      // Forward of the raised quarterdeck, with the hand at the higher rail.
      'fishing.hand':fishingHand(ship,-.186,1.39,1.42)
    },
    helmParts:[{mesh:buildShipsWheel(oak,bronze),pivot:hub,axis:'wheel',gain:-4.2},
      {mesh:rudder.build(),pivot,axis:'rudder',gain:-1}]};
}

export { buildBlackPearl, buildCorsair };
