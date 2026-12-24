import { clamp, lerp, mix3, scale3, smooth } from '../core/math.js';
import { pearlDeckMaterial, vesselMaterial } from './materials.js';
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
      sails.push({mesh, plan: measureCanvas(true,mesh), z: m.z, footY: top, rig: 'square', sheetLeads,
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
  sails.push({mesh:J,plan:measureCanvas(false,J),z:tip[2],footY:tip[1],rig:'jib',headZ:jibHead[2]-tip[2],headY:jibHead[1],color:[.61,.564,.48]});
  addPennant(B,masts[1].z,masts[1].h,.98,.17,[.155,.111,.093],.36);
  return {hull: B, sails,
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
    {mesh: rudder, pivot: rudderPivot, axis: 'rudder', gain: -1}
  ]};
}

export { buildCorsair };
