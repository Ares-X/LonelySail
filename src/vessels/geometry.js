import { gl } from '../render/context.js';
import { TAU, add3, cross3, dot3, lerp, mix3, norm3, scale3, smooth } from '../core/math.js';
import { makeVAO } from '../render/webgl.js';
import { waistStations } from '../shaders/ocean.js';
import { pearlCordMaterial, pearlDeckMaterial, pearlHemp, vesselMaterial, wheelWood } from '../shaders/vessels.js';
import { Waves } from '../world/waves.js';
import { buildBoat, rigSpanBuffer } from './shipyard.js';
import { finishScenery } from '../world/coastlines.js';

/* ---------------- Boat geometry ---------------- */
const HULL = {
  len: 7, hb(z, sternTaper) { const t = z / 3.5; return z > 0 ? 1.12 * Math.pow(Math.max(1 - t * t, 0), 0.62) : 1.12 * Math.sqrt(Math.max(1 - sternTaper * t * t, 0)); },
  deck(z) { const t = z / 3.5; return 0.62 + 0.36 * Math.pow(Math.max(t, 0), 2) + 0.08 * Math.pow(Math.max(-t, 0), 2); },
  keel(z) { return -0.62 * (1 - Math.pow(Math.abs(z) / 3.62, 3)) - 0.02; },
};
class MeshBuilder {
  constructor() { this.p = []; this.n = []; this.c = []; this.m = []; }
  tri(a, b, c, col, mat, nrm) {
    const n = nrm || norm3(cross3([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]));
    const smooth = Array.isArray(n[0]), shaded = Array.isArray(col[0]);
    for (let i=0;i<3;i++) {
      const point=i===0?a:i===1?b:c, normal=smooth?n[i]:n, color=shaded?col[i]:col;
      this.p.push(point[0],point[1],point[2]);
      this.n.push(normal[0],normal[1],normal[2]);
      this.c.push(color[0],color[1],color[2]);
      this.m.push(mat);
    }
  }
  quad(a, b, c, d, col, mat) { this.tri(a, b, c, col, mat); this.tri(a, c, d, col, mat); }
  // grid of points P[i][j] with colours C[i][j]; smooth normals
  grid(P, C, mat, flip) { finishScenery(this.gridRows(P,C,mat,flip)); }
  *gridRows(P, C, mat, flip) {
    const ni = P.length, nj = P[0].length;
    // Full rings repeat their first point for the colour/UV seam. Share only the
    // normal sums at those edges; separate patches (e.g. plank faces) stay sharp.
    const coincident = (a,b) => Math.max(Math.abs(a[0]-b[0]),Math.abs(a[1]-b[1]),Math.abs(a[2]-b[2])) < 1e-8;
    const wrapI = ni > 3 && P[0].every((v,j) => coincident(v,P[ni-1][j]));
    const wrapJ = nj > 3 && P.every(row => coincident(row[0],row[nj-1]));
    const N = P.map(row => {
      const sums = row.map(() => [0,0,0]);
      if (wrapJ) sums[nj-1] = sums[0];
      return sums;
    });
    if (wrapI) N[ni-1] = N[0];
    const addFace = (a,b,c,na,nb,nc) => {
      const face = cross3([b[0]-a[0],b[1]-a[1],b[2]-a[2]], [c[0]-a[0],c[1]-a[1],c[2]-a[2]]);
      for (const sum of [na,nb,nc]) {
        sum[0] += face[0]; sum[1] += face[1]; sum[2] += face[2];
      }
    };
    for (let i = 0; i < ni - 1; i++) {
      yield;
      for (let j = 0; j < nj - 1; j++) {
        const a=P[i][j], b=P[i+1][j], c=P[i+1][j+1], d=P[i][j+1];
        const na=N[i][j], nb=N[i+1][j], nc=N[i+1][j+1], nd=N[i][j+1];
        addFace(a,b,c,na,nb,nc);
        addFace(a,c,d,na,nc,nd);
      }
    }
    const sign = flip ? -1 : 1;
    for (let i = 0; i < ni; i++) {
      yield;
      N[i] = N[i].map(sum => {
        const length = Math.hypot(...sum);
        return length ? scale3(sum,sign/length) : [0,sign,0];
      });
    }
    for (let i = 0; i < ni - 1; i++) {
      yield;
      for (let j = 0; j < nj - 1; j++) {
        const a=P[i][j], b=P[i+1][j], c=P[i+1][j+1], d=P[i][j+1];
        const ca=C[i][j], cb=C[i+1][j], cc=C[i+1][j+1], cd=C[i][j+1];
        const na=N[i][j], nb=N[i+1][j], nc=N[i+1][j+1], nd=N[i][j+1];
        if (flip) {
          this.tri(a,c,b,[ca,cc,cb],mat,[na,nc,nb]);
          this.tri(a,d,c,[ca,cd,cc],mat,[na,nd,nc]);
        } else {
          this.tri(a,b,c,[ca,cb,cc],mat,[na,nb,nc]);
          this.tri(a,c,d,[ca,cc,cd],mat,[na,nc,nd]);
        }
      }
    }
  }
  box(x0, y0, z0, x1, y1, z1, col, mat) {
    const v = (x, y, z) => [x ? x1 : x0, y ? y1 : y0, z ? z1 : z0];
    this.quad(v(0, 0, 1), v(1, 0, 1), v(1, 1, 1), v(0, 1, 1), col, mat); this.quad(v(1, 0, 0), v(0, 0, 0), v(0, 1, 0), v(1, 1, 0), col, mat);
    this.quad(v(0, 0, 0), v(0, 0, 1), v(0, 1, 1), v(0, 1, 0), col, mat); this.quad(v(1, 0, 1), v(1, 0, 0), v(1, 1, 0), v(1, 1, 1), col, mat);
    this.quad(v(0, 1, 1), v(1, 1, 1), v(1, 1, 0), v(0, 1, 0), col, mat); this.quad(v(0, 0, 0), v(1, 0, 0), v(1, 0, 1), v(0, 0, 1), col, mat);
  }
  cyl(a, b, r0, r1, seg, col, mat, capped = false) {
    const ax = norm3([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
    const t = norm3(cross3(ax, Math.abs(ax[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), u = cross3(ax, t);
    const cord=mat===pearlCordMaterial, turns=cord ? Math.hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2])/(4*r0) : 0;
    for (let i = 0; i < seg; i++) {
      const a0 = i / seg * TAU, a1 = (i + 1) / seg * TAU;
      const d0 = add3(scale3(t, Math.cos(a0)), scale3(u, Math.sin(a0))), d1 = add3(scale3(t, Math.cos(a1)), scale3(u, Math.sin(a1)));
      const p00 = add3(a, scale3(d0, r0)), p01 = add3(a, scale3(d1, r0)), p10 = add3(b, scale3(d0, r1)), p11 = add3(b, scale3(d1, r1));
      const first=cord ? [[i/seg,0,col[0]],[(i+1)/seg,0,col[0]],[(i+1)/seg,turns,col[0]]] : col;
      const second=cord ? [first[0],first[2],[i/seg,turns,col[0]]] : col;
      this.tri(p00,p01,p11,first,mat,[d0,d1,d1]); this.tri(p00,p11,p10,second,mat,[d0,d1,d0]);
      if (capped) {
        this.tri(a,p01,p00,col,mat,scale3(ax,-1));
        this.tri(b,p10,p11,col,mat,ax);
      }
    }
  }
  cord(points, radius, tone, sides=6) {
    // Transport one cross-section along the rope so bends share vertices and yarn phase.
    let lastRing, lastAxis, turns=0;
    const delta=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
    for(let i=0;i<points.length;i++){
      const p=points[i], before=points[Math.max(0,i-1)], after=points[Math.min(points.length-1,i+1)];
      const tangent=norm3(delta(after,before));
      const seed=lastAxis || (Math.abs(tangent[1])<.9?[0,1,0]:[1,0,0]);
      const axis=norm3(delta(seed,scale3(tangent,dot3(seed,tangent)))), across=cross3(tangent,axis);
      const ring=[];
      turns+=Math.hypot(...delta(p,before))/(4*radius);
      for(let k=0;k<=sides;k++){
        const a=TAU*k/sides, n=add3(scale3(axis,Math.cos(a)),scale3(across,Math.sin(a)));
        ring.push({p:add3(p,scale3(n,radius)),n,uv:[k/sides,turns,tone]});
      }
      if(lastRing) for(let k=0;k<sides;k++){
        const a=lastRing[k],b=lastRing[k+1],c=ring[k+1],d=ring[k];
        this.tri(a.p,b.p,c.p,[a.uv,b.uv,c.uv],pearlCordMaterial,[a.n,b.n,c.n]);
        this.tri(a.p,c.p,d.p,[a.uv,c.uv,d.uv],pearlCordMaterial,[a.n,c.n,d.n]);
      }
      lastRing=ring; lastAxis=axis;
    }
  }
  stay(...segment) {
    (this.stays ||= []).push(segment);
  }
  build() {
    const solidCount = this.p.length / 3;
    for (const segment of this.stays || []) this.cyl(...segment);
    const m = makeVAO([{ loc: 0, size: 3, data: new Float32Array(this.p) }, { loc: 1, size: 3, data: new Float32Array(this.n) },
    { loc: 2, size: 3, data: new Float32Array(this.c) }, { loc: 3, size: 1, data: new Float32Array(this.m) }]);
    m.count = this.p.length / 3;
    m.solidCount = solidCount;
    if (this.stays) {
      const spans = this.stays.flatMap(([a,b,r0,r1,,color,mat]) => {
        const fiber=mat===pearlCordMaterial ? scale3(pearlHemp,color[0]) : color;
        return [...a,r0,...b,r1,...fiber,0];
      });
      m.stays = rigSpanBuffer(new Float32Array(spans), gl.STATIC_DRAW);
      this.p.length=this.n.length=this.c.length=solidCount*3;
      this.m.length=solidCount;
    }
    return m;
  }
}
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
// Intersect a vertical line in the tilted hull frame with the travelling sea.
// The previous local height can seed a second sample near a heeled shoulder.
function hullWaterlineAt(m,x,z,guessY=0,materialXZ) {
  const baseX=m[12]+m[0]*x+m[8]*z, baseZ=m[14]+m[2]*x+m[10]*z;
  const waterY=Waves.height(baseX+m[4]*guessY,baseZ+m[6]*guessY,materialXZ);
  const localY=(waterY-m[13]-m[1]*x-m[9]*z)/m[5];
  return {x:baseX+m[4]*localY,z:baseZ+m[6]*localY,waterY,localY};
}
function fleetHullSection(ship, centerX, z, s, side, relief) {
  const keel = HULL.keel(z * 7 / ship.length) * ship.depth;
  const x = fleetHalfBeam(ship, z) * Math.pow(Math.sin(s * Math.PI / 2), .6);
  const y = lerp(keel, fleetDeck(ship, z), Math.pow(1 - Math.cos(s * Math.PI / 2), .85));
  return [centerX + side * (x + relief), y, z];
}
function addFleetHull(B, ship, centerX, palette, battery) {
  const stations = 44, stern = -ship.length / 2, fishing = ship.build === buildBoat;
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
  for(const [lo,hi,r0,r1,tone] of [
    [-.185,-.155,.077,.124,brass],[-.155,-.124,.124,.101,frame],
    [.130,.148,.142,.158,brass],[.148,.209,.158,.087,frame],
    [.209,.242,.082,.061,brass],[.253,.269,.081,.042,frame]
  ]) mesh.cyl(point(0,lo),point(0,hi),r0*size,r1*size,8,tone,2,true);
  for(let i=0;i<8;i++){
    const a=i*TAU/8, b=(i+1)*TAU/8;
    const low=point(.099,-.124,a), high=point(.14,.130,a);
    mesh.quad(low,point(.099,-.124,b),point(.14,.130,b),high,scale3(pane,.89+.09*Math.cos(i*2)),3);
    mesh.cyl(low,high,.009*size,.008*size,6,brass,2);
    if(i%2===0) mesh.cyl(point(.055,.23,a),point(.055,.259,a),.008*size,.005*size,5,brass,2);
  }
}

function buildShipsWheel(oak, brass) {
  const wheel = new MeshBuilder();
  // Eight felloe pieces, each with a scarf and rounded, hand-worn arrises.
  const profile=[[.426,-.026],[.437,-.043],[.449,-.049],[.495,-.049],[.508,-.037],
    [.516,-.019],[.516,.022],[.499,.047],[.444,.047],[.427,.031],[.426,-.026]];
  for (let piece=0;piece<8;piece++) {
    const rim=[], finish=[];
    for (const t of [0,.022,.20,.40,.60,.80,.978,1]) {
      const row=[], tones=[];
      for (const [r,z] of profile) {
        const a=(piece+t)*TAU/8+.29+(r-.47)*1.6;
        row.push([r*Math.sin(a),r*Math.cos(a),z]);
        const joint=t===0 || t===1, rubbed=r>.495 || z<-.04;
        tones.push(scale3(oak,(joint?.60:rubbed?1.19:1)*(.77+.07*Math.sin(piece*2.6))));
      }
      rim.push(row); finish.push(tones);
    }
    wheel.grid(rim,finish,wheelWood.felloe,false);
  }
  const grip = (angle,r) => [Math.sin(angle)*r,Math.cos(angle)*r,0];
  const turns = [[.065,.035],[.31,.025],[.42,.043],[.51,.035],[.54,.027],[.59,.045],[.63,.044],[.655,.030],[.662,.014]];
  for (let i = 0; i < 8; i++) {
    const a = TAU*i/8;
    for (let j = 1; j < turns.length; j++) {
      const [r0,w0] = turns[j-1], [r1,w1] = turns[j];
      const band = i === 0 && j >= 6;
      wheel.cyl(grip(a,r0),grip(a,r1),w0,w1,12,band ? brass : oak,band ? 2 : wheelWood.spoke,j===turns.length-1);
    }
  }
  // The iron spindle passes through a timber nave and turns the barrel ahead of it.
  wheel.cyl([0,0,-.095],[0,0,.082],.103,.133,16,oak,15,true);
  wheel.cyl([0,0,-.074],[0,0,-.049],.113,.117,16,brass,2,true);
  wheel.cyl([0,0,-.107],[0,0,-.095],.043,.047,8,brass,2,true);
  wheel.cyl([0,0,.075],[0,0,.545],.048,.048,12,brass,2,true);
  wheel.cyl([0,0,.177],[0,0,.407],.115,.115,18,oak,15,true);
  for (const z of [.169,.404]) wheel.cyl([0,0,z],[0,0,z+.012],.133,.133,18,oak,15,true);
  return wheel.build();
}

function addWheelBitts(B, hub, deckY, oak, bronze) {
  const [x,y,z]=hub;
  const foot=deckY-y, at=(side,h,d)=>[x+side,y+h,z+d];
  const iron=[.076,.069,.054], ropeTone=.156;
  B.box(x-.193,deckY,z+.065,x+.193,deckY+.044,z+.54,oak,15);
  // Bearing cheeks stand clear of the turns of rope between them.
  for (const d of [.116,.469]) {
    const levels=[[foot+.04,.151],[foot+.115,.151],[-.22,.079],[-.088,.090],[.02,.076],[.065,.038]];
    for (let i=1;i<levels.length;i++) {
      const [a,wa]=levels[i-1], [b,wb]=levels[i];
      for (const face of [-.032,.032])
        B.quad(at(-wa,a,d+face),at(wa,a,d+face),at(wb,b,d+face),at(-wb,b,d+face),oak,15);
      for (const side of [-1,1])
        B.quad(at(wa*side,a,d-.032),at(wa*side,a,d+.032),at(wb*side,b,d+.032),at(wb*side,b,d-.032),oak,15);
    }
    B.quad(at(-.038,.065,d-.032),at(.038,.065,d-.032),at(.038,.065,d+.032),at(-.038,.065,d+.032),oak,15);
    B.cyl(at(0,0,d-.038),at(0,0,d+.038),.061,.061,14,bronze,2,true);
    for(const side of [-1,1]) B.cyl(at(side*.101,foot+.09,d-.038),at(side*.101,foot+.09,d+.038),.015,.015,7,iron,2,true);
  }
  // Each end leaves the barrel tangentially and descends into a deck fairlead.
  // The axle turns inside the rope as one fall pays out and the other hauls in.
  const wrap=t=>at(.135*Math.cos(t*9*Math.PI),.135*Math.sin(t*9*Math.PI),.195+.193*t);
  const falls=Array.from({length:73},(_,i)=>wrap(i/72));
  for(const t of [0,1]) {
    const [sx,,sz]=wrap(t), offset=t?-.018:.018;
    const foot=[sx+offset,deckY+.075,sz];
    if(t===0) falls.unshift(foot); else falls.push(foot);
    B.cyl([sx+offset,deckY+.044,sz],[sx+offset,deckY+.078,sz],.051,.042,10,iron,2,true);
    B.cyl([sx+offset,deckY+.078,sz],[sx+offset,deckY+.080,sz],.027,.027,10,scale3(iron,.41),0,true);
  }
  B.cord(falls,.021,ropeTone);
}

function addCapstan(B, capstanZ, capstanY, oak, tar, brass) {
  // The capstan's bars cross above its bell, leaving room to walk around it.
  B.cyl([0, capstanY, capstanZ], [0, capstanY + .11, capstanZ], .37, .31, 12, tar, 2);
  B.cyl([0, capstanY + .10, capstanZ], [0, capstanY + .66, capstanZ], .30, .19, 12, oak,15);
  B.cyl([0, capstanY + .64, capstanZ], [0, capstanY + .76, capstanZ], .285, .27, 12, brass, 2);
  for (let i = 0; i < 12; i++) {
    const rim = k => [.27 * Math.cos(k * TAU / 12), capstanY + .76, capstanZ + .27 * Math.sin(k * TAU / 12)];
    B.tri([0, capstanY + .78, capstanZ], rim(i + 1), rim(i), oak,15);
  }
  for (const dx of [-1, 1]) B.cyl([-.57, capstanY + .70, capstanZ - .46 * dx],
    [.57, capstanY + .70, capstanZ + .46 * dx], .037, .037, 8, oak,15,true);
}

export {
  HULL, MeshBuilder, addCapstan, addFleetHull, addPaneLantern, addPennant, addRudderBlade,
  addWheelBitts, buildShipsWheel, deckStation, fleetDeck, fleetHalfBeam, fleetHullSection,
  hullWaterlineAt
};
