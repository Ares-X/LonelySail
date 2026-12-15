import { TAU, add3, lerp, mix3, scale3, smooth } from '../core/math.js';
import { MeshGeometry } from './mesh-geometry.js';
import { addFleetHull, addPaneLantern, addPennant, addRudderBlade, deckStation, fishingHand } from './hull-geometry.js';
import { hullData } from './hull-data.js';
import { addSeatedHelmsman } from './helmsman-geometry.js';
import { pearlCordMaterial, vesselMaterial } from './materials.js';
import { buildPartPlaceholderGeometry, buildSloopPartContract, measurePartGeometry } from './part-contract.js';
import { measureCanvas } from './sail-plan.js';

export const sloopSpecification = { id: 'sloop', name: '白鹭', handling: '灵活转舵', type: '单桅斜桁渔船', note: '掌舵人坐在艉板上，一面补过的灰麻帆撑开两根木桁。船轻，遇短浪抬头快。',
    grade: 1, price: 0, directPrice: 0, capacityKg: 240, seaworthiness: 1,
    motion: {heave: 2.05, pitch: 2.20, roll: 2.85, rollDamping: .55},
    length: 7, beam: 2.24, loadDraft: .18, coaming: .193, sternTaper: .68, depth: 1, hullOffset: 0, inertia: 1, drive: 1, hullSpeed: 2.7, helm: 1, heel: 1 };

function addCoirFender(hull,ship,station) {
  // A two-eyed rope fender is seized to adjacent frames, keeping it clear of the water.
  const middle=t=>{
    const z=station+(t-.5)*.59, sag=Math.sin(Math.PI*t);
    return [-hullData(ship).halfBeam(z)-.042-.063*sag,hullData(ship).deck(z)+.08-.071*sag,z];
  };
  const radius=t=>.025+.078*Math.pow(Math.max(0,Math.sin(Math.PI*t)),.62);
  const rings=10;
  for(let i=0;i<rings;i++) {
    const t=i/rings,u=(i+1)/rings;
    hull.cyl(middle(t),middle(u),radius(t)*.95,radius(u)*.95,12,[.125,.089,.052],0,true);
  }
  // Two counterwound sets pass alternately over and under at every crossing.
  for(const hand of [-1,1]) for(let strand=0;strand<6;strand++) {
    const path=t=>{
      const c=middle(t), a=TAU*(strand/6+hand*1.5*t);
      const r=radius(t)+.007*hand*Math.cos(18*Math.PI*t);
      return [c[0]+r*Math.cos(a),c[1]+r*Math.sin(a),c[2]];
    };
    hull.cord(Array.from({length:37},(_,j)=>path(j/36)),.014,hand<0?.131:.157,5);
  }
  for(const t of [0,1]) {
    const [cx,cy,z]=middle(t), end=t?1:-1;
    const railX=-hullData(ship).halfBeam(z), cap=hullData(ship).deck(z)+.218;
    const line=[[cx,cy,z],[cx+.006,cy+.045,z+end*.038],[railX-.029,cap,z+end*.064],
      [railX+.064,cap+.014,z+end*.074],[railX+.095,cap-.04,z+end*.069],[railX+.085,cap-.138,z+end*.024]];
    hull.cord(line,.012,.153);
    for(let i=0;i<3;i++){
      const p=add3(line[1],[0,(i-1)*.014,0]);
      hull.cyl(p,add3(p,[0,.012,0]),.022,.021,8,[.161,0,0],pearlCordMaterial,true);
    }
  }
}

export function buildSloopGeometry(ship = sloopSpecification) {
  const hull = new MeshGeometry(), deck = new MeshGeometry(), cabin = new MeshGeometry(), tackle = new MeshGeometry();
  const shell = new MeshGeometry(), wear = new MeshGeometry(), hatchCover = new MeshGeometry();
  const mast = new MeshGeometry(), spars = new MeshGeometry(), lanternCover = new MeshGeometry();
  const sail = new MeshGeometry(), rudder = new MeshGeometry();
  const oak = [.120,.078,.047], wornOak = [.223,.154,.094], tar = [.036,.030,.023];
  const hemp = [.172,.139,.092], iron = [.088,.086,.073], flax = [.397,.393,.368];
  const mastZ = 1.04, mastH = 6.63, stern = -ship.length/2;
  addFleetHull(shell, ship, 0, {
    bottom: [.032,.037,.031], side: [.092,.061,.038],
    sideAlt: [.052,.039,.030], deck: [.226,.176,.115], deckAlt: [.154,.114,.075]
  }, undefined, deck);
  // The worn cap, roves and stem shoe share the replaceable surface detail layer.
  // A cap rail, inner lining and sawn knees close the ends of the strakes.
  const rail=(side,z,height,inset=0)=>[side*Math.max(0,hullData(ship).halfBeam(z)-inset),hullData(ship).deck(z)+height,z];
  for (const side of [-1,1]) {
    for (let i=0;i<32;i++) {
      const z0=stern+ship.length*i/32,z1=stern+ship.length*(i+1)/32;
      const edge=(z,h,inset)=>rail(side,z,h,inset);
      const timber=scale3(oak,i<11 || i>=24?.75:.62);
      shell.quad(edge(z0,-.012,0),edge(z1,-.012,0),edge(z1,.170,-.008),edge(z0,.170,-.008),timber,vesselMaterial.planking);
      shell.quad(edge(z0,.165,.058),edge(z1,.165,.058),edge(z1,-.018,.059),edge(z0,-.018,.059),scale3(oak,.69),15);
      shell.quad(edge(z0,.165,-.023),edge(z1,.165,-.023),edge(z1,ship.coaming,-.021),edge(z0,ship.coaming,-.021),tar,vesselMaterial.planking);
      wear.quad(edge(z0,ship.coaming,-.021),edge(z1,ship.coaming,-.021),edge(z1,.198,.078),edge(z0,.198,.078),wornOak,15);
      shell.quad(edge(z0,.198,.078),edge(z1,.198,.078),edge(z1,.164,.079),edge(z0,.164,.079),oak,15);
    }
    for(const z of [-3.15,-2.62,-2.05,-1.47,-.87,-.30,.28,.86,1.44,2.02,2.60,3.08]){
      // Wooden top timber and one rove in the sheer strake at each frame.
      const foot=rail(side,z,-.018,.087),top=rail(side,z,.15,.064);
      shell.cyl(foot,top,.033,.030,6,oak,15,true);
      for(const dy of [-.07,.068]){
        const at=rail(side,z,dy,-.005), tip=at.slice(); tip[0]+=side*.008;
        wear.cyl(at,tip,.014,.012,7,scale3(tar,1.3),2,true);
      }
    }
  }
  addCoirFender(hull,ship,-1.96);
  const transomY=hullData(ship).deck(stern), sternBeam=hullData(ship).halfBeam(stern);
  const back=(x,y)=>[x*sternBeam,y,stern-.014];
  shell.quad(back(-1,transomY-.015),back(1,transomY-.015),back(1,transomY+.178),back(-1,transomY+.178),oak,vesselMaterial.transom);
  wear.box(-sternBeam-.011,transomY+.164,stern-.041,sternBeam+.011,transomY+.200,stern+.054,wornOak,vesselMaterial.transom);
  for(const side of [-1,1]){
    const beam=side*sternBeam;
    wear.tri([beam,transomY+.162,stern+.05],[beam-side*.28,transomY+.162,stern+.05],
      rail(side,stern+.37,.13,.068),wornOak,15);
  }
  // A small cuddy has open lights cut between its posts and a sliding companion.
  // The aft opening looks into the shaded interior under the crown of the roof.
  const cabinA=-.36,cabinB=1.66, halfCabin=z=>lerp(.555,.489,(z-cabinA)/(cabinB-cabinA));
  const roof=(x,z=0)=>1.245+.050*z-.103*(x/halfCabin(z))**2;
  const panel=(side,z,h,inner=0)=>[side*(halfCabin(z)-inner),h,z];
  const sill=.831, lintel=1.054;
  const bays=[cabinA,-.10,.19,.32,.61,.77,1.06,cabinB];
  for(const side of [-1,1]){
    for(let i=0;i<bays.length-1;i++){
      const z0=bays[i],z1=bays[i+1], a=halfCabin(z0), b=halfCabin(z1);
      const board=(y0,y1,c)=>{
        cabin.quad(panel(side,z0,y0),panel(side,z1,y0),panel(side,z1,y1),panel(side,z0,y1),c,15);
      };
      board(.637,sill,oak);
      cabin.quad(panel(side,z0,lintel),panel(side,z1,lintel),panel(side,z1,roof(b,z1)),panel(side,z0,roof(a,z0)),wornOak,15);
      if(i%2===0){board(sill,lintel,wornOak);continue;}
      // The dark bevels return 4 cm into the cabin, catching different noon and dusk light.
      const outer=[panel(side,z0,sill),panel(side,z1,sill),panel(side,z1,lintel),panel(side,z0,lintel)];
      const inner=[panel(side,z0+.027,sill+.020,.052),panel(side,z1-.027,sill+.020,.052),
        panel(side,z1-.027,lintel-.019,.052),panel(side,z0+.027,lintel-.019,.052)];
      for(let edge=0;edge<4;edge++){
        const next=(edge+1)%4; cabin.quad(outer[edge],outer[next],inner[next],inner[edge],edge===0?wornOak:oak,15);
      }
    }
  }
  cabin.box(-.47,.64,cabinB-.040,.47,roof(.47,cabinB),cabinB,oak,vesselMaterial.transom);
  cabin.box(-.48,.625,cabinA+.04,.48,.665,cabinB-.03,tar,15);
  for(const side of [-1,1]){
    // Two open stern lights flank the companionway. Their inner sills catch
    // grazing light; the dark berth is visible beyond them from the tiller.
    const point=(w,y,depth=0)=>[side*w,y,cabinA+depth];
    const frame=[.205,.252,.480,halfCabin(cabinA)];
    for(let i=0;i<3;i++){
      const a=frame[i],b=frame[i+1];
      const base=i===1?1.094:.633;
      cabin.quad(point(a,base),point(b,base),point(b,roof(b,cabinA)),point(a,roof(a,cabinA)),oak,vesselMaterial.transom);
    }
    const a=frame[1],b=frame[2],lo=.858,hi=1.094;
    cabin.quad(point(a,.633),point(b,.633),point(b,lo),point(a,lo),oak,vesselMaterial.transom);
    const outer=[point(a,lo),point(b,lo),point(b,hi),point(a,hi)];
    const inner=[point(a+.014,lo+.013,.057),point(b-.014,lo+.013,.057),
      point(b-.014,hi-.013,.057),point(a+.014,hi-.013,.057)];
    for(let k=0;k<4;k++){
      const next=(k+1)%4;
      cabin.quad(outer[k],outer[next],inner[next],inner[k],k===0?wornOak:scale3(oak,.66),15);
    }
  }
  for(let j=0;j<3;j++){
    const y=.648+j*.102;
    cabin.box(-.192,y,cabinA+.012,.192,y+.095,cabinA+.054,j===1?wornOak:oak,vesselMaterial.transom);
  }
  for(let j=0;j<7;j++){
    const a=2*j/7-1,b=2*(j+1)/7-1;
    const point=(z,f)=>{const x=(halfCabin(z)+.045)*f;return [x,roof(x,z)+.032,z];};
    const a0=point(cabinA-.09,a),a1=point(cabinB+.06,a),b1=point(cabinB+.06,b),b0=point(cabinA-.09,b);
    cabin.quad(a0,a1,b1,b0,j%3?wornOak:scale3(wornOak,.80),15);
    cabin.quad(a0,b0,[b0[0],b0[1]-.054,b0[2]],[a0[0],a0[1]-.054,a0[2]],oak,vesselMaterial.transom);
    if(j>0)cabin.cyl(a0,a1,.005,.005,4,tar,2);
  }
  for(const x of [-.215,.215]){
    const y=roof(x,-.30)+.044;
    hatchCover.box(x-.024,y,-.40,x+.024,y+.039,.41,oak,15);
  }
  // A cambered sliding cover rides on the companionway rails.
  const hatch=(x,z,h)=>[x,1.325+.047*z-.029*(x/.237)**2+h,z];
  for(let i=0;i<5;i++) {
    const za=-.17+i*.11, zb=za+.109;
    const tint=scale3(wornOak,.85+.10*Math.sin(i*2.8));
    for(let j=0;j<6;j++) {
      const a=.237*(j/3-1),b=.237*((j+1)/3-1);
      hatchCover.quad(hatch(a,za,0),hatch(b,za,0),hatch(b,zb,0),hatch(a,zb,0),tint,vesselMaterial.transom);
      for(const z of [za,zb]) hatchCover.quad(hatch(a,z,-.034),hatch(b,z,-.034),hatch(b,z,0),hatch(a,z,0),oak,vesselMaterial.transom);
    }
    for(const x of [-.237,.237])
      hatchCover.quad(hatch(x,za,0),hatch(x,zb,0),hatch(x,zb,-.034),hatch(x,za,-.034),oak,15);
  }
  for(const x of [-.085,.085]) hatchCover.cyl(hatch(x,-.092,0),hatch(x,-.092,.041),.014,.012,7,iron,2);
  hatchCover.cyl(hatch(-.09,-.092,.041),hatch(.09,-.092,.041),.016,.016,8,wornOak,vesselMaterial.transom,true);
  // The grab rail is sawn from a single piece. Two clear handholes span its three feet.
  const gripRows=[],gripTones=[];
  for(let i=0;i<=32;i++){
    const t=i/32,z=-.255+1.43*t,x=-.361+.016*t,base=roof(x,z)+.03;
    const foot=Math.min(t,1-t,Math.abs(t-.52));
    const lo=.074*smooth(.045,.115,foot), hi=.026+.094*smooth(0,.095,Math.min(t,1-t));
    const section=[[-.027,lo+.008],[-.019,lo],[.018,lo],[.027,lo+.01],[.026,hi-.011],
      [.015,hi],[-.014,hi],[-.026,hi-.009],[-.027,lo+.008]];
    gripRows.push(section.map(([dx,h])=>[x+dx,base+h,z]));
    gripTones.push(section.map((_,j)=>j===5 || j===6 ? wornOak : oak));
  }
  cabin.grid(gripRows,gripTones,15,false);
  for(const i of [0,32]){
    const row=gripRows[i];
    for(let j=1;j<7;j++) cabin.tri(row[0],row[j],row[j+1],oak,vesselMaterial.transom);
  }
  for(const side of [-1,1]){
    const x=side*.474;
    cabin.cyl([x,.765,cabinA-.013],[x,.765,cabinA-.028],.023,.019,7,iron,2,true);
  }
  // The seine dries over the starboard roof edge. Only alternate diagonals
  // meet at each knot and the corked headline carries the loose mesh.
  const net=(u,v)=>{
    const z=.26+1.10*v+.045*Math.sin(9*u+3*v),edge=halfCabin(z)+.043;
    const x=.28+.42*u+.026*Math.sin(v*9.1), spill=Math.max(0,x-edge);
    return [x-.75*spill,roof(Math.min(x,edge),z)+.046+.040*Math.sin(Math.PI*u)*Math.sin(3.5*Math.PI*v)-2.35*spill,z];
  };
  for(let row=0;row<10;row++)for(let k=0;k<7;k++){
    const u=k/7,v=row/10,endV=(row+1)/10;
    tackle.cyl(net(u,v),net((k+1)/7,endV),.007,.007,4,hemp,2);
    if(k<6)tackle.cyl(net((k+2)/7,v),net((k+1)/7,endV),.006,.006,4,tar,2);
  }
  for(let i=0;i<10;i++)tackle.cyl(net(1,i/10),net(1,(i+1)/10),.015,.015,6,hemp,2);
  for(let i=0;i<5;i++){
    const [x,y,z]=net(.97,.08+i*.204);
    tackle.cyl([x,y+.019,z-.06],[x,y+.018,z+.06],.034,.038,7,wornOak,15,true);
  }
  const coil=t=>[.36+(.107+.004*t)*Math.cos(t),.528+.004*t/Math.PI,-1.24+.185*Math.sin(t)];
  for(let i=0;i<50;i++) tackle.cyl(coil(i*.43),coil((i+1)*.43),.014,.014,5,hemp,2);
  // The oak thwart spans the cockpit and its feet land on the lowered sole.
  const seatZ=-2.73, seatY=.88;
  for(const x of [-.65,.65]) hull.box(x-.04,.47,seatZ-.09,x+.04,seatY,seatZ+.09,oak,15);
  for(const z of [seatZ-.13,seatZ+.015]) hull.box(-.77,seatY-.078,z,.77,seatY,z+.132,wornOak,15);
  const stockZ=stern-.062, stockY=transomY+.14;
  addRudderBlade(rudder,[[.13,.043],[.12,-.16],[-.60,-.275],[-.91,-.37],[-1.04,-.24],[-.93,.039]],.096,oak);
  for(const y of [-.35,-.06]) {
    hull.cyl([0,stockY+y,stockZ],[0,stockY+y,stern+.04],.074,.052,8,iron,2);
    rudder.cyl([0,y-.055,0],[0,y+.051,0],.066,.066,8,iron,2);
  }
  const heel=[0,.18,.40], tip=[.017,.28,1.17], grip=mix3(heel,tip,.625);
  rudder.cyl([0,.04,0],heel,.064,.045,9,oak,15,true);
  rudder.cyl(heel,tip,.046,.031,9,wornOak,15,true);
  // His grip turns with the tiller but stays on his wrist when the timber is replaced.
  const hand=new MeshGeometry(), crewStart=hull.m.length;
  const {eye,neck,sleeve,headSpan}=addSeatedHelmsman(hull,-.30,seatY,seatZ,hand,grip,tip);
  const crewSpan=[crewStart,hull.m.length];

  const lantern=[.63,1.13,stern+.27];
  hull.cyl([.72,1.306,lantern[2]],[.63,1.306,lantern[2]],.018,.014,6,iron,2);
  hull.cyl([.72,transomY,lantern[2]],[.72,1.38,lantern[2]],.030,.023,7,oak,15);
  addPaneLantern(hull,lantern,.68,[.158,.119,.062],iron,[.47,.326,.166],lanternCover);

  // The outer stem ties the plank ends together. The iron shoe follows its
  // leading edge; the forestay is seized through the head of the timber.
  const stemShape=[[.018,3.37,.034],[.23,3.48,.047],[.66,3.55,.055],[1.15,3.54,.065],[1.30,3.48,.049]];
  for(let i=1;i<stemShape.length;i++){
    const [y0,z0,r0]=stemShape[i-1],[y1,z1,r1]=stemShape[i];
    shell.cyl([0,y0,z0],[0,y1,z1],r0,r1,8,oak,15,true);
    wear.cyl([0,y0,z0+.80*r0],[0,y1,z1+.80*r1],r0*.40,r1*.40,6,iron,2);
  }
  const mastFoot=roof(0,mastZ)+.04;
  for(const x of [-.12,.12])mast.box(x-.035,mastFoot-.045,mastZ-.19,x+.035,mastFoot+.1,mastZ+.16,oak,15);
  mast.box(-.17,mastFoot+.047,mastZ-.145,.17,mastFoot+.085,mastZ-.109,wornOak,vesselMaterial.transom);
  mast.cyl([0,.70,mastZ],[0,mastH,mastZ],.103,.042,12,wornOak,15,true);
  for(const y of [1.12,1.17,1.22,5.91,5.96])
    mast.cyl([0,y,mastZ],[0,y+.032,mastZ],y<2?.107:.058,y<2?.107:.058,10,hemp,2);
  addPennant(mast,mastZ,mastH+.035,1.04,.13,[.19,.152,.105],.18);
  const forestay=[0,1.237,3.50];
  hull.stay([0,mastH-.13,mastZ],forestay,.012,.017,5,tar,2);
  // The forward shroud lands abreast of the mast, clear of the eased sail.
  // The after pair still carries the pull of the forestay.
  for(const side of [-1,1]) for(const z of [-.84,mastZ+.12]){
    const x=side*(hullData(ship).halfBeam(z)+.021), y=hullData(ship).deck(z);
    // A tarred stay turns around the upper deadeye. Three short lanyard
    // passes run down to the strapped lower one and actually meet both discs.
    const eye=(dy,fore)=>[x-side*.061*dy,y+dy,z+fore];
    hull.cyl(eye(-.11,0),eye(.223,0),.029,.023,6,iron,2);
    for(const h of [.23,.425]){
      const c=eye(h,0);
      hull.cyl([c[0]-side*.022,c[1],c[2]],[c[0]+side*.022,c[1],c[2]],.058,.055,10,oak,15,true);
      for(const dz of [-.026,0,.026]){
        const socket=eye(h,dz);
        hull.cyl([socket[0]+side*.019,socket[1]-.005,socket[2]],
          [socket[0]+side*.024,socket[1]-.005,socket[2]],.010,.010,6,tar,2,true);
      }
    }
    for(const dz of [-.026,0,.026])
      hull.cyl(eye(.239,dz),eye(.419,dz+.006),.008,.008,5,hemp,2);
    hull.stay(eye(.449,0),[side*.045,mastH-.62,mastZ],.017,.011,6,tar,2);
    hull.cyl(eye(.436,-.038),eye(.548,0),.011,.010,5,hemp,2);
  }
  // A single gaff sail. The peak stands abaft and above the throat, giving the
  // working boat a broad four-cornered silhouette even when the sheet is eased.
  const footY=2.02;
  const tack=[0,footY,-.12], clew=[0,footY+.18,-3.69];
  const throat=[0,4.88,-.11], peak=[0,6.42,-2.63];
  const point = (u, v) => {
    const p = mix3(mix3(tack,clew,u), mix3(throat,peak,u), v);
    // A slightly hollow leech puts the edge in tension. The small scallops
    // between lacing points are cut into the cloth, including its boltrope.
    p[2] += (.095 + .026*Math.sin(v*24. + .6)) * u**7 * Math.sin(Math.PI*v);
    p[1] += .025 * Math.sin(u*Math.PI*8)**2 * (1-v)**12;
    return p;
  };
  const grid=[], colors=[];
  const chordSteps=36, hoistSteps=40;
  for(let i=0;i<=chordSteps;i++) {
    grid[i]=[]; colors[i]=[];
    for(let j=0;j<=hoistSteps;j++) {
      const u=i/chordSteps, v=j/hoistSteps;
      grid[i].push(point(u,v)); colors[i].push([u,v,0]);
    }
  }
  sail.grid(grid,colors,1,false);
  for (const u of [0,1]) for (let j=0; j<hoistSteps; j++) {
    const r=u===0 ? .020 : .016;
    sail.cyl(point(u,j/hoistSteps),point(u,(j+1)/hoistSteps),r,r,5,hemp,vesselMaterial.boltRope);
  }
  // Short reef nettles are seized through the thickened cloth, one leg on
  // either face. They move with their own row as the bundle settles on the boom.
  for (const v of [.24,.46]) for (let i=1; i<6; i++) {
    const u=i/6, [x,y,z]=point(u,v-.035*u);
    for (const side of [-1,1]) {
      const root=[x+side*.015,y,z], knee=[x+side*.033,y-.082,z+.018];
      sail.cyl(root,knee,.013,.011,5,hemp,vesselMaterial.boltRope);
      sail.cyl(knee,[x+side*.025,y-.17-.045*u,z-.005],.011,.007,5,hemp,vesselMaterial.boltRope);
    }
  }
  for(const [a,b,r] of [[throat,peak,.052],[tack,clew,.058]]) {
    const first=mix3(a,b,-.047), last=mix3(a,b,1.055);
    first[1]+=.035; last[1]+=.035;
    spars.cyl(first,last,r,r*.67,9,wornOak,15,true);
    for(let k=0;k<8;k++) {
      const t=.035+k*.132, eye=mix3(a,b,t);
      const lo=[-.027,eye[1]-.04,eye[2]], hi=[.022,eye[1]+r+.042,eye[2]+.008];
      spars.cyl(lo,hi,.012,.012,5,hemp,2);
    }
  }
  // Sliding parrels hold the luff against the mast as the gaff is lowered.
  for(let j=0;j<6;j++) {
    const y=lerp(tack[1]+.15,throat[1]-.07,j/5);
    for(let k=0;k<8;k++) {
      const a=k*TAU/8,b=(k+1)*TAU/8;
      spars.cyl([.094*Math.sin(a),y,.094*Math.cos(a)],[.094*Math.sin(b),y,.094*Math.cos(b)],.012,.012,5,hemp,2);
    }
  }
  // Lead the mainsheet forward of the stern thwart, clear of
  // the seated helmsman's shoulders on both tacks.
  const bail=mix3(tack,clew,.79), leadZ=-1.72;
  const leads=[-1,1].map(side=>{
    const pin=rail(side,leadZ,.06,.072);
    const eye=[pin[0]-side*.034,pin[1]+.083,leadZ];
    hull.cyl(pin,eye,.032,.028,6,tar,2);
    hull.cyl([eye[0]-.024,eye[1],leadZ],[eye[0]+.024,eye[1],leadZ],.047,.047,8,oak,15,true);
    return {spars:[bail],deck:eye};
  });
  leads.push({spars:[throat],gaffHeadU:0,deck:[0,mastH-.17,mastZ]},
    {spars:[mix3(throat,peak,.74)],gaffHeadU:.74,deck:[0,mastH-.08,mastZ]});
  // Fittings, crew and stays remain on the carrier. The stock and spars have
  // their own moving frames, shared with the helmsman's hand and canvas.
  mast.spars=spars;
  const stock=[0,stockY,stockZ];
  const attach={
    'sloop.hull':{at:[0,0,0],mesh:shell},
    'sloop.deck':{at:[0,hullData(ship).deck(0),0],mesh:deck},
    'sloop.cabin':{at:[0,.625,cabinA],mesh:cabin},
    'sloop.carvingWear':{at:[0,transomY+.164,stern],mesh:wear},
    'sloop.rudderTiller':{at:stock,mesh:rudder,pivot:stock,axis:'rudder',gain:-1,hand,sleeve},
    'sloop.mastSpars':{at:[0,mastFoot,mastZ],mesh:mast},
    'sloop.hatch':{at:hatch(0,-.17,0),mesh:hatchCover},
    'sloop.lanternCover':{at:lantern,mesh:lanternCover},
    'fishing.tackle':{at:net(0,0),mesh:tackle},
    eye:{at:eye}, 'crew.neck':{at:neck}, 'lamp.stern':{at:lantern}, 'cargo.bed':{at:[-.36,.513,-1.19]},
    'crew.bow.feet':deckStation(.29,hullData(ship).walkable(.29,2.20),2.20,.24),
    'crew.mast.feet':deckStation(-.83,hullData(ship).walkable(-.83,.66),.66,-1.10),
    'crew.stern.feet':deckStation(.52,hullData(ship).walkable(.52,-2.83),-2.83,Math.PI-.2),
    'fishing.hand':fishingHand(ship,-.32,1.06,1.42)
  };
  const partContract=buildSloopPartContract(attach);
  const helm=attach['sloop.rudderTiller'], mastMount=attach['sloop.mastSpars'];
  const staticParts=Object.values(partContract).map(part=>attach[part.mountId]).filter(part=>part!==helm);
  staticParts.push(attach['fishing.tackle']);
  return {hull, staticParts, partContract, attach,
    headSpan, crewSpan, sprayPlatform:[.56,1.265,-.45,1.72],
    flexMasts:[{z:mastZ,base:mastFoot,top:mastH}],
    helmParts:[helm],
    sails:[{mesh:sail,mast:mastMount,plan:measureCanvas(false,sail),z:mastMount.at[2],footY,rig:'gaff',color:flax,sheetLeads:leads,
      foot:[tack[1],tack[2],clew[1],clew[2]],head:[throat[1],throat[2],peak[1],peak[2]]}]};
}

// One vertex stream per transform. Colour and material are vertex attributes,
// so the GPU does not need a new draw for each mount on the same frame.
function appendPieces(target, pieces) {
  for (const key of ['p','n','c','m']) target[key]=target[key].concat(...pieces.map(piece=>piece[key]));
}

export function batchSloopGeometry(vessel, replacements = new Set()) {
  const {partContract, attach, hull, staticParts, helmParts:[helm], sails:[sail]}=vessel;
  for (const [id,spec] of Object.entries(partContract)) {
    const slot=attach[spec.mountId], replaced=replacements.has(id);
    if (replaced) slot.mesh=buildPartPlaceholderGeometry(spec);
    const {mesh}=slot;
    slot.range={first:0,count:mesh.count,replaced,hash:replaced ? measurePartGeometry(mesh).hash : spec.hash};
  }
  const tackle=attach['fishing.tackle'];
  tackle.range={count:tackle.mesh.count};
  let first=hull.count;
  for (const part of staticParts) {
    part.range.first=first;
    first+=part.range.count;
  }
  appendPieces(hull,staticParts.map(part=>part.mesh));
  const cap=attach[partContract.lanternCover.mountId].range;
  vessel.lanternCover=[[cap.first,cap.first+cap.count]];
  const {spars}=sail.mast.mesh;
  for (const part of staticParts) part.mesh=part.range;
  // Cloth keeps its original buffer when the mast is removed. Its trailing
  // spars belong to that mount and are drawn only while it is equipped.
  sail.mast.range.spars={first:sail.mesh.count,count:spars?.count || 0};
  if (spars) appendPieces(sail.mesh,[spars]);
  appendPieces(helm.mesh,[helm.hand]);
  helm.hand={first:helm.range.count,count:helm.hand.count};
  return vessel;
}
