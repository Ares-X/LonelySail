import { TAU, lerp, mix3, scale3, smooth } from '../core/math.js';
import { pearlDeckMaterial, vesselMaterial } from './materials.js';

const waistStations=[-6.55,-3.8,7.4,10.0];
const HULL = {
  len: 7, hb(z, sternTaper) { const t = z / 3.5; return z > 0 ? 1.12 * Math.pow(Math.max(1 - t * t, 0), 0.62) : 1.12 * Math.sqrt(Math.max(1 - sternTaper * t * t, 0)); },
  deck(z) { const t = z / 3.5; return 0.62 + 0.36 * Math.pow(Math.max(t, 0), 2) + 0.08 * Math.pow(Math.max(-t, 0), 2); },
  keel(z) { return -0.62 * (1 - Math.pow(Math.abs(z) / 3.62, 3)) - 0.02; },
};
// Standing and seated eye heights are added above the same navigable deck point.
function deckStation(x,y,z,yaw=0) {
  return {foot:[x,y,z],yaw};
}
function fleetHalfBeam(ship, z) {
  return HULL.hb(z * 7 / ship.length, ship.sternTaper) * ship.beam / 2.24;
}
function fleetDeck(ship, z) {
  const deck=HULL.deck(z * 7 / ship.length) * ship.depth;
  // The frigate's enclosed lower deck needs headroom through the waist.
  // The offsets run fair into the original stem and quarter-gallery landings.
  return ship.waistRise ? deck+ship.waistRise*smooth(waistStations[0],waistStations[1],z)*(1-smooth(waistStations[2],waistStations[3],z)) : deck;
}
function fleetHullSection(ship, centerX, z, s, side, relief) {
  const keel = HULL.keel(z * 7 / ship.length) * ship.depth;
  const x = fleetHalfBeam(ship, z) * Math.pow(Math.sin(s * Math.PI / 2), .6);
  const y = lerp(keel, fleetDeck(ship, z), Math.pow(1 - Math.cos(s * Math.PI / 2), .85));
  return [centerX + side * (x + relief), y, z];
}
function addFleetHull(B, ship, centerX, palette, battery) {
  const stations = 44, stern = -ship.length / 2, fishing = ship.id === 'sloop';
  const section = (z,s,side,relief=0) => fleetHullSection(ship,centerX,z,s,side,relief);
  const stationsZ=Array.from({length:stations+1},(_,i)=>stern+ship.length*i/stations);
  const solidRuns=[];
  if(battery){
    // Keep both jambs as real section planes; the other strakes continue
    // unbroken alongside them. No underlying face closes an open embrasure.
    for(const z of battery.centres) stationsZ.push(z-battery.halfWidth,z+battery.halfWidth);
    stationsZ.sort((a,b)=>a-b);
    let first=0;
    for(const z of battery.centres){
      solidRuns.push([first,stationsZ.indexOf(z-battery.halfWidth)+1]);
      first=stationsZ.indexOf(z+battery.halfWidth);
    }
    solidRuns.push([first,stationsZ.length]);
  }
  const tarred = palette.tarred, sideWood = tarred ? vesselMaterial.tarredPlank : vesselMaterial.planking;
  const endWood = tarred ? vesselMaterial.tarredTransom : vesselMaterial.transom;
  const easedFace = tarred ? [0,.055,.48,.945,1] : [0,.09,.92,1];
  const crown = (z,s,f) => .024*Math.sin(Math.PI*f)*smooth(0,.22,s)*smooth(0,.82,ship.length/2-Math.abs(z));
  const stain = [.044,.042,.036];
  // Each board has its own face. The lower edge of a clinker plank stands
  // proud of the one beneath; both edges feather into the stem rabbet.
  const levels = [0,.19,.32,.44,.55,.64,.72,.80,.873,.94,1];
  const lapAt = (z, band) => fishing && band ? .026 * Math.min(1, (ship.length/2-z)*1.9) : 0;
  for (const side of [-1,1]) {
    if (ship.hullOffset) {
      // The canoe bottom is hewn from a trunk. Carry its grain through the
      // whole turn of the bilge up to the separate sewn-on washstrake.
      const rows=stationsZ.map(z=>levels.map(s=>section(z,s,side)));
      const colors=rows.map(row=>row.map(p=>mix3(palette.bottom,palette.side,smooth(-.26,.18,p[1]/ship.depth))));
      B.grid(rows,colors,sideWood,side>0);
      continue;
    }
    for(let band=0;band<levels.length-1;band++){
      const low=levels[band],high=levels[band+1], rows=[], colors=[];
      const face=tarred || band>=4 ? easedFace : [0,.5,1];
      // Clinker has an overhanging land; carvel has two eased arrises
      // either side of the caulking. Both lose their moulding in the stem.
      const mould=(z,f)=>{
        const s=lerp(low,high,f);
        if(tarred) return crown(z,s,f);
        const shoulder=Math.min(1,f/.09,(1-f)/.08);
        const eased=.009*ship.depth*shoulder*smooth(0,.32,s)*smooth(0,.34,ship.length/2-z);
        return lapAt(z,band)*(1-f)+eased;
      };
      const timber=mix3(palette.sideAlt,palette.side,.5+.37*Math.sin(band*8.84+side*1.6));
      // A staggered scarf between board ends accommodates the hull's changing girth.
      const joint=11+(band*11+(side+1)*3)%24;
      const pierced=battery && low>=battery.sill && high<=battery.head;
      for(let i=0;i<stationsZ.length;i++){
        const z=stationsZ[i];
        const plank=[], tint=[];
        for(const f of face){
          const level=lerp(low,high,f);
          const pos=section(z,level,side,mould(z,f));
          const wetWood=mix3(palette.bottom,timber,smooth(-.30,.17,pos[1]/ship.depth));
          plank.push(pos);
          const bevel=f===0 || f===1 ? (tarred ? .42 : band>=4 ? .56 : 1) : 1;
          tint.push(scale3(wetWood,bevel*(i<=joint?.91:1.065)*(.94+.06*f)));
        }
        rows.push(plank); colors.push(tint);
        if(i===0)continue;
        const prev=rows[i-1], z0=prev[0][2];
        if(lapAt(z0,band)>0){
          B.quad(section(z0,low,side),section(z,low,side),plank[0],prev[0],scale3(timber,.40),vesselMaterial.planking);
        }
        if(tarred && band>=4 && i>=2 && i<stationsZ.length-2 && i%10===joint%10
           && !(pierced && battery.centres.some(c=>Math.abs(c-z)<battery.halfWidth+.18))){
          // A sloping plank butt and two sunken wooden plugs cross the fair
          // curve of the board. The plugs are flush, including at the bow.
          const at=(dz,f) => {
            const level=lerp(low,high,f), along=z+dz;
            return section(along,level,side,crown(along,level,f)+.004);
          };
          for(const [a,b] of [[0,.48],[.48,1]]){
            const scarf=(f,w)=>at(.115*(f-.5)+w,f);
            B.quad(scarf(a,0),scarf(a,.014),scarf(b,.014),scarf(b,0),stain,0);
          }
          for(const [dz,f] of [[-.092,.31],[.093,.69]]){
            const peg=scale3(timber,1.24);
            for(let k=0;k<6;k++){
              const ring=j=>at(dz+.029*Math.cos(j*TAU/6),f+.078*Math.sin(j*TAU/6));
              B.tri(at(dz,f),ring(k),ring(k+1),peg,sideWood);
            }
          }
        }
        if(!tarred && band>=4 && i===joint){
          const width=.008*ship.depth, rake=(fishing?.16:.072)*ship.depth;
          const at=(dz,f)=>{
            const zz=z+dz+rake*(f-.5);
            return section(zz,lerp(low,high,f),side,mould(zz,f)+.002);
          };
          for(let j=1;j<face.length;j++){
            const a=face[j-1], b=face[j];
            B.quad(at(-width/2,a),at(width/2,a),at(width/2,b),at(-width/2,b),stain,0);
          }
          for(const [d,f] of [[-.055,.34],[.055,.68]]){
            const plug=scale3(timber,fishing?.40:1.19);
            const ring=k=>at(ship.depth*(d+.012*Math.cos(k*TAU/6)),f+.065*Math.sin(k*TAU/6));
            for(let k=0;k<6;k++) B.tri(at(d*ship.depth,f),ring(k),ring(k+1),plug,sideWood);
          }
        }
      }
      if(pierced){
        for(const [a,b] of solidRuns) B.grid(rows.slice(a,b),colors.slice(a,b),sideWood,side>0);
      } else B.grid(rows,colors,sideWood,side>0);
    }
    if(fishing || ship.id==='junk'){
      // A replaceable rubbing strake stands off the working side below the
      // gunwale. Dock contact polishes the rounded nose, mostly amidships.
      const rows=[], colors=[], level=fishing?.922:.865;
      const bead=[[0,0],[.18,.57],[.50,1],[.84,.80],[1,.16]];
      for(const z of stationsZ){
        const run=z*2/ship.length;
        const fair=smooth(0,.32,1-run)*(.86+.14*(1-run*run));
        const rubbed=(1-run*run)*smooth(-.35,.66,.58*Math.sin(z*1.7+side)+.42*Math.cos(z*.83-side));
        const stock=mix3(palette.sideAlt,palette.side,z<.16*ship.length?.30:.78);
        rows.push(bead.map(([f,r])=>section(z,level+(f-.5)*.026,side,fair*ship.depth*(.014+.032*r))));
        colors.push(bead.map(([f,r])=>mix3(scale3(stock,.54+.18*f),[.26,.190,.127],r*r*(.14+.57*rubbed))));
      }
      B.grid(rows,colors,sideWood,side>0);
    }
  }
  // Bevelled transom boards between the exposed ends of the side planks.
  // A shallow camber rolls the light across the stern while the rudder
  // hardware retains its original clearance along the centreline.
  if (!ship.hullOffset) {
    const faceAt=(s,x,proud)=>{
      const p=section(stern,s,x<0?-1:1);
      p[0]=lerp(centerX,p[0],Math.abs(x));
      p[2]-=proud+.014*ship.depth*(1-x*x)*Math.sin(Math.PI*s);
      return p;
    };
    const across=[-1,-.5,0,.5,1], edge=.013*ship.depth;
    for(let k=0;k<9;k++){
      const board=mix3(palette.bottom,palette.side,.22+.68*k/9);
      const stock=scale3(board,1+.12*Math.sin(3.8*k+.46));
      const slice=(f,x,depth)=>faceAt((k+f)/9,x,depth);
      // The upper arris catches skylight; the recessed lower land is dark.
      const face=[[0,0],[.065,0],[.15,edge],[.89,edge],[1,0]];
      for(let j=1;j<face.length;j++){
        const [a,lo]=face[j-1],[b,hi]=face[j];
        const tint=j===1?scale3(stain,.80):j===2?scale3(stock,.69):stock;
        for(let i=1;i<across.length;i++){
          const x=across[i-1],next=across[i];
          B.quad(slice(a,next,lo),slice(a,x,lo),slice(b,x,hi),slice(b,next,hi),tint,endWood);
        }
      }
    }
    // At each quarter the after ends of the side strakes show their cut
    // thickness, with a pitch line where they seat against the transom.
    for(const side of [-1,1]) for(let band=3;band<levels.length-1;band++){
      const end=(f,inset,depth)=>{
        const p=section(stern,lerp(levels[band],levels[band+1],f),side,lapAt(stern,band)*(1-f));
        p[0]-=side*inset; p[2]-=depth;
        return p;
      };
      const t=.032*ship.depth, proud=edge+.006;
      const stock=scale3(mix3(palette.side,palette.sideAlt,.5+.36*Math.sin(band*4.3)),1.31);
      B.quad(end(0,0,0),end(0,0,proud),end(.96,0,proud),end(.96,0,0),stock,sideWood);
      B.quad(end(.03,0,proud),end(.03,t,proud),end(.96,t,proud),end(.96,0,proud),stock,endWood);
      B.quad(end(.03,t,proud),end(.03,t+.005,0),end(.96,t+.005,0),end(.96,t,proud),stain,0);
    }
  } else {
    // The carved counter closes the after end of each canoe.
    for(let j=0;j<levels.length-1;j++) B.quad(section(stern,levels[j],1),section(stern,levels[j],-1),
      section(stern,levels[j+1],-1),section(stern,levels[j+1],1),palette.bottom,endWood);
  }
  const deckPoint=(z,f)=>[centerX+f*fleetHalfBeam(ship,z)*.985,fleetDeck(ship,z)-.015,z];
  const deckMaterial=ship.id==='junk' ? vesselMaterial.washDeck : 15;
  const cockpitStart=-3.30, cockpitEnd=-.44;
  // Cut the deck around the after cockpit at the actual end beams.
  const cuts=Array.from({length:stations+1},(_,i)=>stern+ship.length*i/stations);
  if(fishing) cuts.push(cockpitStart,cockpitEnd);
  cuts.sort((a,b)=>a-b);
  for(let i=0;i<cuts.length-1;i++){
    const z0=cuts[i],z1=cuts[i+1], open=fishing && z0>=cockpitStart && z1<=cockpitEnd;
    if(tarred){
      B.quad(deckPoint(z0,1),deckPoint(z0,-1),deckPoint(z1,-1),deckPoint(z1,1),palette.deck,pearlDeckMaterial);
      continue;
    }
    for(let p=0;p<10;p++){
      if(open && p>=1 && p<=8)continue;
      const a=-1+p*.2, b=(p+1)*.2-1, seam=p?.008:0;
      const board=Math.floor((i+p*3+8)/16);
      const sap=.49+.27*Math.sin(2.83*p+5.07*board)+.18*Math.sin(1.32*p-2.17*board);
      const wood=mix3(palette.deckAlt,palette.deck,sap);
      B.quad(deckPoint(z0,b),deckPoint(z0,a+seam),deckPoint(z1,a+seam),deckPoint(z1,b),wood,deckMaterial);
      if(seam) B.quad(deckPoint(z0,a+seam),deckPoint(z0,a),deckPoint(z1,a),deckPoint(z1,a+seam),stain,0);
      if((i+p*3)%16===8){
        const joint=[deckPoint(z0,b),deckPoint(z0,a+seam),deckPoint(z0+.011,a+seam),deckPoint(z0+.011,b)];
        for(const point of joint)point[1]+=.002;
        B.quad(...joint,stain,0);
        // Flush oak plugs hold the board on either side of its butt joint.
        // Leave enough timber around each hole where boards narrow at the bow.
        if(fishing && fleetHalfBeam(ship,z0)>.53){
          for(const [dz,f] of [[-.035,.32],[.045,.69]]){
            const center=deckPoint(z0+dz,lerp(a,b,f));
            const face=[center[0],center[1]+.0026,center[2]];
            B.cyl(center,face,.009,.009,8,scale3(wood,.72),5,true);
          }
        }
      }
    }
    if(!open)continue;
    const sole=(z,f)=>[deckPoint(z,f)[0],.503+.009*(z+2.5)**2,z];
    for(const side of [-1,1]){
      const edge=.80*side;
      B.quad(deckPoint(z0,edge),deckPoint(z1,edge),sole(z1,edge),sole(z0,edge),scale3(palette.side,.76),15);
    }
    for(let j=0;j<8;j++){
      const a=-.8+j*.2,b=a+.2;
      const wood=scale3(mix3(palette.deckAlt,palette.deck,.50+.38*Math.sin(2.72*j+.58)),.81);
      B.quad(sole(z0,b),sole(z0,a+.008),sole(z1,a+.008),sole(z1,b),wood,15);
      B.quad(sole(z0,a+.008),sole(z0,a),sole(z1,a),sole(z1,a+.008),stain,0);
    }
    for(const z of [z0,z1]) if(z===cockpitStart || z===cockpitEnd)
      B.quad(deckPoint(z,-.8),deckPoint(z,.8),sole(z,.8),sole(z,-.8),palette.sideAlt,vesselMaterial.transom);
  }
}

// A solid blade from ordered convex sections in the y/z plane. Its stock is the local y axis.
function addRudderBlade(mesh, outline, thickness, color) {
  const faces = [-1, 1].map(side => outline.map(([y, z]) => [side * thickness / 2, y, z]));
  for (let i = 1; i < outline.length - 1; i++) {
    mesh.tri(faces[0][0], faces[0][i], faces[0][i + 1], color, 5);
    mesh.tri(faces[1][0], faces[1][i + 1], faces[1][i], color, 5);
  }
  for (let i = 0; i < outline.length; i++) {
    const next = (i + 1) % outline.length;
    mesh.quad(faces[0][i], faces[1][i], faces[1][next], faces[0][next], color, 5);
  }
}

function addPennant(mesh, z, top, length, height, color, notch) {
  // Both edges reach the tip; the midline is shortened for a swallowtail.
  const painted = typeof color === 'function';
  const columns = painted ? 48 : 12, rows = painted ? 32 : 2;
  const point = (station, hem) => {
    const t = station / columns * (1 - notch * (1 - Math.abs(hem * 2 - 1)));
    return {pos: [0, top - height * hem, z - length * t], cloth: [t, length, hem], ink: painted ? color(t, hem) : color};
  };
  for (let i = 0; i < columns; i++) for (let j = 0; j < rows; j++) {
    const a = point(i, j/rows), b = point(i+1, j/rows);
    const c = point(i+1, (j+1)/rows), d = point(i, (j+1)/rows);
    mesh.tri(a.pos,b.pos,c.pos,[a.ink,b.ink,c.ink],14,[a.cloth,b.cloth,c.cloth]);
    mesh.tri(a.pos,c.pos,d.pos,[a.ink,c.ink,d.ink],14,[a.cloth,c.cloth,d.cloth]);
  }
}

function addPaneLantern(mesh, [x,y,z], size, brass, frame, pane) {
  const point=(r,h,a=0)=>[x+size*r*Math.sin(a),y+size*h,z+size*r*Math.cos(a)];
  const cover=[];
  let capStart;
  for(const [lo,hi,r0,r1,tone] of [
    [-.185,-.155,.077,.124,brass],[-.155,-.124,.124,.101,frame],
    [.130,.148,.142,.158,brass],[.148,.209,.158,.087,frame],
    [.209,.242,.082,.061,brass],[.253,.269,.081,.042,frame]
  ]) {
    if (lo===.130) capStart=mesh.p.length/3;
    mesh.cyl(point(0,lo),point(0,hi),r0*size,r1*size,8,tone,2,true);
  }
  cover.push([capStart,mesh.p.length/3]);
  for(let i=0;i<8;i++){
    const a=i*TAU/8, b=(i+1)*TAU/8;
    const low=point(.099,-.124,a), high=point(.14,.130,a);
    mesh.quad(low,point(.099,-.124,b),point(.14,.130,b),high,scale3(pane,.89+.09*Math.cos(i*2)),3);
    mesh.cyl(low,high,.009*size,.008*size,6,brass,2);
    if(i%2===0) {
      const finial=mesh.p.length/3;
      mesh.cyl(point(.055,.23,a),point(.055,.259,a),.008*size,.005*size,5,brass,2);
      cover.push([finial,mesh.p.length/3]);
    }
  }
  return cover;
}

export { HULL, addFleetHull, addPaneLantern, addPennant, addRudderBlade, deckStation, fleetDeck, fleetHalfBeam, fleetHullSection };
