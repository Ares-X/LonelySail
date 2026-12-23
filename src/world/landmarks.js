import sceneLabels from '../core/scene-identifiers.js';
import { homeBank } from './home-relief.js';
import { nearestLane, shores, townGround } from './port-shores.js';
import { Globe, HARBOURS, homeBayBerth, moonGateSight } from './geography.js';
import { makeTexture, writeTexture } from '../render/gpu.js';
import { M4, TAU, add3, clamp, lerp, mix3, mulberry32, norm3, scale3, smooth } from '../core/math.js';
import { coastMaterial, farPierLens, pearlFinish, shoreCanvas } from '../shaders/vessels.js';
import { pearlDeckMaterial, vesselMaterial } from '../vessels/materials.js';
import { PINE_HEIGHT_WIDTH } from '../shaders/composite.js';
import { Waves } from './waves.js';
import { addCapeStageDeck, addCapeGangwayDeck } from '../vessels/parts/cape-deck.js';
import { addCapeCrossBrace, addCapePileCollar, addCapePileKnee } from '../vessels/parts/cape-pile-braces.js';
import { addWhale } from '../wildlife/whale-geometry.js';
import { MeshBuilder } from '../vessels/geometry.js';
import { fbmJ, vnJ } from '../core/noise.js';
import { needleSpires } from './needle-rock.js';
import { Islands, WoodlandMesh, addIslandScrub, finishScenery, islHeightJ, islShapeJ } from './coastlines.js';

/* ---------------- Whale & lighthouse geometry ---------------- */
function buildWhale() {
  const mesh = new MeshBuilder();
  addWhale(mesh);
  return mesh.build();
}
const lighthouseLensY=19.4;
function addShoreOilBurner(mesh,x,y,z,radius,wickMaterial=3){
  const brass=[.33,.211,.093], soot=[.093,.062,.034];
  mesh.cyl([x,y-radius*1.26,z],[x,y-radius*.74,z],radius,radius*.86,10,brass,pearlFinish.bronze,true);
  mesh.cyl([x,y-radius*.74,z],[x,y-radius*.28,z],radius*.37,radius*.29,8,soot,2,true);
  mesh.cyl([x,y-radius*.28,z],[x,y+radius*.52,z],radius*.19,radius*.075,7,[.84,.56,.24],wickMaterial,true);
}

const lighthouseLimewash=[.76,.70,.57];
function addLighthouseShaft(B,courses){
  const {towerPaint}=vesselMaterial,ochre=[.49,.14,.075];
  for (let i = 0; i < courses; i++) {
    const y0=i*3, y1=y0+3;
    B.cyl([0,y0,0],[0,y1,0],2.3-i*.14,2.3-(i+1)*.14,20,i===3||i===4?ochre:scale3(lighthouseLimewash,.90+.019*i),towerPaint);
  }
}
function buildLighthouseRuin(){
  const B=new MeshBuilder(),{towerPaint}=vesselMaterial,limewash=lighthouseLimewash;
  addLighthouseShaft(B,3);
  // Broken masonry, no room left for a lantern or its iron balcony.
  const rim=[9,9,9.4,10.1,10.7,10.4,9.8,9.2,9,9,9,9,9,9.5,10.2,10.5,10,9.6,9.25,9];
  for(let i=0;i<rim.length;i++){
    const k=(i+1)%rim.length;
    if(rim[i]===9 && rim[k]===9) continue;
    const at=(j,r,y)=>[r*Math.cos(j*TAU/rim.length),y,r*Math.sin(j*TAU/rim.length)];
    const a=at(i,1.88,rim[i]), b=at(k,1.88,rim[k]);
    const innerA=at(i,1.44,Math.max(9,rim[i]-.2)),innerB=at(k,1.44,Math.max(9,rim[k]-.2));
    B.quad(at(i,1.88,9),a,b,at(k,1.88,9),scale3(limewash,.68),towerPaint);
    B.quad(a,innerA,innerB,b,scale3(limewash,.56),towerPaint);
    B.quad(at(i,1.44,9),at(k,1.44,9),innerB,innerA,scale3(limewash,.52),towerPaint);
  }
  B.box(-3,-1,-3,3,.2,3,[.40,.35,.28],coastMaterial.quayStone);
  return B.build();
}
// furnish adds what only one tower has (keepers-tower.js) before the mesh is built.
function buildLighthouse(state='lit',furnish) {
  const B=new MeshBuilder(),{towerPaint,forgedIron}=vesselMaterial,limewash=lighthouseLimewash;
  addLighthouseShaft(B,6);
  B.cyl([0, 18, 0], [0, 18.4, 0], 2.2, 2.2, 14, [0.08, 0.08, 0.08], forgedIron);
  const iron = [0.047, 0.061, 0.061];
  B.cyl([0,18.40,0],[0,18.71,0],1.28,1.19,16,iron,forgedIron,true);
  B.cyl([0,18.70,0],[0,18.94,0],.30,.34,10,iron,forgedIron,true);
  // The new towers' flashes use the shared glow; a closed shutter must not leave a luminous wick mesh.
  if(state==='lit') addShoreOilBurner(B,0,lighthouseLensY,0,.36);
  // A brass backplate reflects the oil flame through the seaward opening.
  B.cyl([0,19.39,-.47],[0,19.39,-.34],.48,.56,14,[.38,.25,.116],pearlFinish.bronze,true);
  // Recessed landings follow the stairs around the limewashed shaft.
  for(let i=0;i<4;i++){
    const y=3.1+3.6*i, a=.47+i*1.79, rad=2.3-.14*y/3+.012;
    const wall=(side,height)=>[(rad-.0467*height)*Math.cos(a)+side*Math.sin(a),y+height,
      (rad-.0467*height)*Math.sin(a)-side*Math.cos(a)];
    B.quad(wall(-.24,0),wall(.24,0),wall(.24,.71),wall(-.24,.71),iron,forgedIron);
  }
  for (let i = 0; i < 8; i++) {
    const phi = i / 8 * TAU, x = 1.28 * Math.cos(phi), z = 1.28 * Math.sin(phi);
    B.cyl([x,18.3,z], [x,20.5,z], 0.095, 0.095, 4, iron, forgedIron);
    const rail=[2.04*Math.cos(phi),19.03,2.04*Math.sin(phi)];
    B.cyl([rail[0],18.33,rail[2]],rail,.046,.046,5,iron,forgedIron);
    B.cyl(rail,[2.04*Math.cos(phi+TAU/8),19.03,2.04*Math.sin(phi+TAU/8)],.053,.053,5,iron,forgedIron);
  }
  B.cyl([0, 20.4, 0], [0, 21.8, 0], 1.45, 0.15, 12, [0.08, 0.08, 0.08], forgedIron);
  B.cyl([0, 21.7, 0], [0, 22.7, 0], .09, .035, 6, iron, forgedIron);
  B.box(-3, -1, -3, 3, 0.2, 3, [0.40, 0.35, 0.28], coastMaterial.quayStone);
  B.box(1.5, 0, -1.4, 5.5, 3.2, 1.4, limewash, towerPaint);
  const roof = [0.27,0.09,0.067];
  B.quad([1.2,3.15,-1.7], [1.2,4.35,0], [5.8,4.35,0], [5.8,3.15,-1.7], roof, towerPaint);
  B.quad([5.8,3.15,1.7], [5.8,4.35,0], [1.2,4.35,0], [1.2,3.15,1.7], roof, towerPaint);
  B.tri([5.55,3.2,-1.4], [5.55,4.22,0], [5.55,3.2,1.4], [0.72,0.67,0.57], towerPaint);
  furnish?.(B);
  return B.build();
}

// Fixed landing stages use metres relative to their charted mooring. The
// centre of each mooring stays clear for a frigate to swing alongside.
const harbourWorks = {
  home:{x:24,z:19,deck:1.10,halfWidth:2.45,halfLength:8.2,gangway:0},
  cape:{x:-22,z:16,deck:1.76,halfWidth:3.1,halfLength:9.4,gangway:46},
};
// The lighter rides the local swell in every harbour pass. The fixed pier
// stays level. Reuse the output when a renderer retains its scene transform.
function harbourModel(x,z,floating,out=M4.ident()){
  const h=floating?Waves.height(x,z):0;
  const roll=floating?clamp((Waves.height(x+2,z)-Waves.height(x-2,z))/4,-.13,.13):0;
  const pitch=floating?clamp((Waves.height(x,z-6)-Waves.height(x,z+6))/12,-.13,.13):0;
  const cr=Math.cos(roll),sr=Math.sin(roll),cp=Math.cos(pitch),sp=Math.sin(pitch);
  out[0]=cr; out[1]=cp*sr; out[2]=sp*sr;
  out[4]=-sr; out[5]=cp*cr; out[6]=sp*cr;
  out[9]=-sp; out[10]=cp; out[12]=x; out[13]=h; out[14]=z;
  return out;
}
const homeBayPier={x:46,z:-20,halfWidth:25,halfLength:1.55,gangway:0,
  fenders:[{x:0,z:0,width:25,length:1.55}]};
const collisionPiers=[...HARBOURS,homeBayBerth];
// The fixed bridge meets the moving lighter at its south end. Keep its
// fender independent of the lighter mesh and of the harbour sound sources.
const bridge=shores.home.walks[0];
const [startX,,startZ]=bridge.points[0], endZ=bridge.points.at(-1)[2];
const bridgePier={...shores.home.origin};
const bridgeWork={x:startX,z:(startZ+endZ)/2,halfWidth:bridge.width/2,halfLength:(startZ-endZ)/2,gangway:0,
  fenders:[{x:0,z:0,width:bridge.width/2,length:(startZ-endZ)/2}]};
// The tied boat lies along the seawall. Its fender doesn't widen the
// approach to the rest of the bridge.
const dory=shores.home.dory;
bridgeWork.fenders.push({x:dory.x-startX,z:dory.z-bridgeWork.z,width:2.42,length:1.24});
bridgeWork.halfWidth=dory.x-startX+2.42;
const contactPiers=[...collisionPiers,bridgePier];

// Test the oriented waterline against each fender face. Chart soundings use
// point probes here as well, so the pilot leaves the same structures clear.
function harbourContact(wx,wz,sinH,cosH,halfLength,halfBeam){
  const reach=halfLength+halfBeam;
  for(const port of contactPiers){
    const work=port===bridgePier?bridgeWork:port===homeBayBerth?homeBayPier:harbourWorks[port.id];
    const x=Globe.dx(wx-port.x)-work.x,z=wz-port.z-work.z;
    if(Math.abs(z)>work.halfLength+reach || x>work.halfWidth+reach || x < -Math.max(work.halfWidth,work.gangway)-reach) continue;
    for(const box of work.fenders){
      const dx=x-box.x,dz=z-box.z;
      let depth=Infinity,nx=0,nz=0;
      for(const [ax,az] of [[1,0],[0,1],[sinH,cosH],[cosH,-sinH]]){
        const offset=dx*ax+dz*az;
        const pier=box.width*Math.abs(ax)+box.length*Math.abs(az);
        const hull=halfLength*Math.abs(ax*sinH+az*cosH)+halfBeam*Math.abs(ax*cosH-az*sinH);
        const overlap=pier+hull-Math.abs(offset);
        if(overlap<=0){depth=0;break;}
        if(overlap<depth){depth=overlap;const toward=offset>0?-1:1;nx=toward*ax;nz=toward*az;}
      }
      if(depth>0){
        const rx=clamp(dx,-box.width,box.width)-dx,rz=clamp(dz,-box.length,box.length)-dz;
        return {nx,nz,depth,lever:rz*nx-rx*nz};
      }
    }
  }
  return null;
}
// Small mooring signals are cut on the bias. The tied hoist stays straight while
// the unsupported tip falls to leeward, exposing both sides of the cloth.
function addShorePennant(mesh,x,y,z,length,drop,colour) {
  const rows=[], colours=[];
  for(let i=0;i<=12;i++){
    const u=i/12, remaining=1-.98*u;
    const curl=length*.14*Math.sin(8.4*u+.5)*u;
    const mid=y-drop*(.32*u+.21*Math.sin(Math.PI*u));
    rows.push([[x+length*u,mid+.5*drop*remaining,z+curl],
      [x+length*u,mid-.5*drop*remaining,z+curl+.047*length*Math.sin(Math.PI*u)]]);
    colours.push([scale3(colour,1.01-.05*u),scale3(colour,.84+.08*u)]);
  }
  mesh.grid(rows,colours,shoreCanvas,false);
  mesh.grid(rows,colours,shoreCanvas,true);
}
function buildHarbourWorks(id) {
  const B=new MeshBuilder(), work=harbourWorks[id], {deck,halfWidth:w,halfLength:l}=work;
  const wood=[.31,.185,.087], worn=[.47,.319,.169], tar=[.045,.047,.039];
  const iron=[.085,.106,.101], brass=[.46,.29,.111];
  const lamps=[], timber=5;
  function signal(x,z,height){
    const y=deck+height;
    B.cyl([x,deck,z],[x,y-.52,z],.145,.115,8,worn,timber,true);
    B.cyl([x,y-.52,z],[x,y-.37,z],.35,.30,12,iron,vesselMaterial.forgedIron,true);
    const wickMaterial=lamps.length?farPierLens:3, wickY=y-.06;
    addShoreOilBurner(B,x,wickY,z,.18,wickMaterial);
    for(let i=0;i<4;i++){
      const a=(i+.5)*Math.PI/2, p=[x+.30*Math.sin(a),z+.30*Math.cos(a)];
      const q=[x+.30*Math.sin(a+Math.PI/2),z+.30*Math.cos(a+Math.PI/2)];
      B.quad([p[0],y-.28,p[1]],[q[0],y-.28,q[1]],[q[0],y+.16,q[1]],[p[0],y+.16,p[1]],
        id==='home'?[.47,.37,.23]:[.40,.56,.42],wickMaterial);
      B.cyl([p[0],y-.38,p[1]],[p[0],y+.27,p[1]],.025,.021,5,brass,pearlFinish.bronze);
    }
    B.cyl([x,y+.25,z],[x,y+.48,z],.35,.09,12,iron,vesselMaterial.forgedIron,true);
    lamps.push([x,wickY,z]);
  }
  function crate(x,y,z,size){
    const h=1.27*size, half=.72*size;
    const crateWood=id==='home'?[.29,.227,.164]:worn;
    for(let i=0;i<5;i++){
      const bx=x-size+2*size*i/5;
      B.box(bx,y,z-half,bx+2*size/5-.012,y+h,z+half,scale3(crateWood,id==='home'?.76+.043*i:.72+.051*i),vesselMaterial.uprightBoard);
    }
    for(const side of [-1,1]){
      const px=x+side*size;
      for(const by of [y+.085,y+h-.085]) B.box(px-.025,by-.054,z-half,px+.025,by+.054,z+half,wood,timber);
    }
    if(id==='home') for(const side of [-1,1]){
      const face=z+side*(half+.014), start=x-size*.91,end=x+size*.91;
      B.quad([start,y+.10,face],[start,y+.21,face],[end,y+h-.09,face],[end,y+h-.20,face],[.208,.168,.121],timber);
      for(const [px,py] of [[start+.064,y+.163],[end-.064,y+h-.157]]){
        B.cyl([px,py,face],[px,py,face+side*.012],.018,.018,7,iron,vesselMaterial.forgedIron,true);
      }
    }
    for(const a of [-.74,.74]) B.box(x+size*a-.055,y-.012,z-size*.73,
      x+size*a+.055,y+1.29*size,z+size*.73,tar,2);
  }
  if(id==='home'){
    // The stores lighter has a tarred waterline, oak strakes and an awning
    // lashed over the delivery deck.
    const stations=[[-l,.44],[-l*.87,.87],[-l*.55,1],[l*.52,1],[l*.87,.71],[l,.08]];
    // Fair the waterline through the surveyed ends and the parallel cargo hold.
    const slope=i=>(stations[i+1][1]-stations[i][1])/(stations[i+1][0]-stations[i][0]);
    const tangent=i=>{
      if(i===0) return slope(0);
      if(i===stations.length-1) return slope(i-1);
      const a=slope(i-1), b=slope(i);
      return a*b>0?2*a*b/(a+b):0;
    };
    const sections=[];
    for(let i=0;i<stations.length-1;i++){
      const [z,f]=stations[i], [end,g]=stations[i+1], dz=end-z, count=Math.ceil(dz/.55);
      for(let j=0;j<count;j++){
        const t=j/count, k=t*(1-t);
        const wide=lerp(f,g,t*t*(3-2*t))+dz*k*((1-t)*tangent(i)-t*tangent(i+1));
        sections.push([z+dz*t,w*wide]);
      }
    }
    sections.push([l,w*.08]);
    const boards=[[-.58,.18,.68,.94,tar],[.18,.43,.94,.975,[.103,.065,.034]],
      [.43,.65,.975,.996,[.147,.088,.041]],[.65,.72,.996,1,[.101,.067,.037]],
      [.72,.87,1,1,[.220,.138,.064]],[.87,deck,1,1,[.304,.209,.111]]];
    for(let i=1;i<sections.length;i++){
      const [z0,r0]=sections[i-1], [z1,r1]=sections[i];
      for(const side of [-1,1]){
        for(const [low,high,k0,k1,col] of boards){
          const a=[side*r0*k0,low,z0], b=[side*r1*k0,low,z1], c=[side*r1*k1,high,z1], d=[side*r0*k1,high,z0];
          if(side>0) B.quad(a,d,c,b,col,col===wood?timber:vesselMaterial.paintedPlank);
          else B.quad(a,b,c,d,col,col===wood?timber:vesselMaterial.paintedPlank);
        }
        // A projecting rubbing strake and a rounded rail throw a narrow shadow.
        for(const [y,radius,pigment] of [[.76,.038,[.138,.115,.086]],[deck,.064,[.180,.157,.124]]]){
          B.cyl([side*r0,y,z0],[side*r1,y,z1],radius,radius,8,pigment,timber);
        }
      }
      B.quad([-r0,deck,z0],[-r1,deck,z1],[r1,deck,z1],[r0,deck,z0],[.283,.228,.167],pearlDeckMaterial);
    }
    for(const [z,r] of [sections[0],sections.at(-1)]) {
      B.box(-r,-.30,z-.035,r,deck-.12,z+.035,[.128,.080,.042],timber);
      B.box(-r,deck-.12,z-.039,r,deck,z+.039,wood,timber);
    }
    B.cyl([0,-.24,l-.07],[0,deck+.16,l+.055],.124,.092,8,worn,timber,true);
    // A spare sweep rests on the aft deck. Its broad blade and scarf joint
    // read from the side even when the berth is otherwise fully laden.
    const sweepStart=[.50,deck+.095,-4.58], sweepNeck=[.47,deck+.092,-6.74];
    B.cyl(sweepStart,sweepNeck,.035,.055,8,worn,timber,true);
    B.quad([.42,deck+.099,-6.65],[.51,deck+.099,-6.65],
      [.59,deck+.085,-7.74],[.33,deck+.085,-7.74],[.441,.296,.150],timber);
    B.quad([.33,deck+.085,-7.74],[.59,deck+.085,-7.74],
      [.56,deck+.080,-8.01],[.36,deck+.080,-8.01],[.309,.209,.106],timber);
    const canopy=[.302,.260,.206], binding=[.401,.368,.312], posts=[-4.9,.55];
    for(const z of posts){
      for(const x of [-1.73,1.73]) B.cyl([x,deck,z],[x,3.32,z],.076,.063,7,wood,timber);
      B.cyl([-1.8,3.24,z],[1.8,3.24,z],.076,.076,7,worn,timber);
    }
    for(const side of [-1,1]){
      const cloth=(u,t)=>{
        const z=-5.3+6.24*t, sag=Math.sin(Math.PI*t);
        const scallop=Math.sin(4*Math.PI*t+.25)*Math.sin(Math.PI*u);
        return [side*(2.01*u+.018*scallop),3.94-.80*u-.20*Math.sin(Math.PI*u)
          -.16*sag*(.68+.32*u)+.042*scallop,z];
      };
      for(let panel=0;panel<6;panel++){
        const surface=[], shade=[], tone=scale3(canopy,1+.08*Math.sin(panel*5.7));
        for(let j=0;j<=5;j++){
          const t=(panel+j/5)/6, row=[], ink=[];
          for(let k=0;k<=8;k++){
            const u=k/8; row.push(cloth(u,t));
            ink.push(scale3(tone,.92+.08*u-.05*Math.sin(Math.PI*j/5)*u+.04*Math.sin(k*1.7+t*.8)));
          }
          surface.push(row); shade.push(ink);
          if(j>0){
            const last=surface[j-1][8], hem=row[8];
            B.quad(last,hem,[hem[0],hem[1]-.068,hem[2]],[last[0],last[1]-.068,last[2]],binding,shoreCanvas);
          }
        }
        B.grid(surface,shade,shoreCanvas,side<0);
        B.grid(surface,shade,shoreCanvas,side>0);
        B.cord(surface[0].map(([x,y,z])=>[x,y+.009,z]),.010,.36,5);
      }
      for(const z of posts) {
        const tip=cloth(1,(z+5.3)/6.24);
        B.cord([tip,[side*2.14,2.44,z+.18],[side*2.26,deck+.07,z+.52]],.024,.50);
      }
      for(const z of [-4.9,-.6,3.5]){
        // A continuous coil swells around the core of the hanging fender.
        const length=Array.from({length:55},(_,j)=>{
          const t=j/54,a=TAU*5.5*t,r=.085+.059*Math.sin(Math.PI*t);
          return [side*(w+.073)+r*Math.cos(a),.40+.49*t,z+r*Math.sin(a)];
        });
        B.cord(length,.047,.33,6);
        B.cord([[side*(w+.073),.87,z],[side*w,deck+.06,z+.07],[side*(w-.25),deck+.04,z+.18]],.026,.34,6);
      }
    }
    crate(-.91,deck,-3.1,.75); crate(.68,deck,-3.8,.71); crate(.60,deck,-2.27,.65);
    crate(-.65,deck,1.7,.71); crate(.42,deck,3.4,.83);
    const mastZ=4.75;
    B.cyl([0,deck,mastZ],[0,5.16,mastZ],.115,.073,8,wood,timber,true);
    addShorePennant(B,0,4.78,mastZ,-1.72,.65,[.42,.13,.076]);
    signal(-1.42,-5.89,2.46);
  } else {
    const top=deck-.13, joist=[.108,.087,.060], greyOak=[.246,.209,.149], damp=[.051,.064,.050];
    const island=Islands.landmarks.find(i=>i.kind==='lighthouse'),port=HARBOURS.find(p=>p.id===id);
    const bed=(x,z)=>islHeightJ(island,Globe.dx(port.x+work.x-island.x)+x,port.z+work.z-island.z+z);
    const r=mulberry32(23904);
    function pile(x,z,radius,cap){
      const toe=bed(x,z)-.58,phase=r()*TAU,capTone=scale3(greyOak,.85+.19*r());
      // Uneven splash marks wind round the whole trunk. At low water the
      // dark tidal foot emerges below the silvered, end-grain head.
      const rings=[],colour=[];
      for(const [y,rad,col] of [[toe,.90,damp],[.02,.96,damp],[.51,.95,[.076,.077,.058]],
        [.81,.98,[.142,.120,.083]],[cap-.05,1,capTone],[cap,.93,capTone]]){
        const ring=[],tones=[];
        for(let j=0;j<=12;j++){
          const a=TAU*j/12,flute=1+.049*Math.sin(3*a+phase)+.025*Math.sin(5*a-phase);
          const level=y===toe || y>cap-.09 ? y : y+.08*Math.sin(a+phase)+.035*Math.sin(3*a+phase);
          ring.push([x+radius*flute*rad*Math.cos(a),Math.max(toe,level),z+radius*flute*rad*Math.sin(a)]);
          tones.push(scale3(col,.92+.10*Math.sin(3*a+phase)));
        }
        rings.push(ring);colour.push(tones);
      }
      B.grid(rings,colour,timber,false);
      const rim=rings.at(-1);
      for(let i=0;i<12;i++)B.tri(rim[i+1],rim[i],[x,cap,z],capTone,timber);
    }
    const ties=[-8.4,-3,3,8.4],px=w-.39,capUnderside=top-.35;
    addCapeStageDeck(B,{halfLength:l,halfWidth:w,top,pileX:px,random:r,oak:greyOak,joist,timber});
    for(const z of ties){
      B.box(-w+.05,top-.53,z-.19,w-.05,top-.26,z+.19,scale3(joist,1.18),timber);
      for(const side of [-1,1]){
        const x=side*px;
        pile(x,z,.25,deck+.22);
        addCapePileCollar(B,{x,z,deck,iron});
        addCapePileKnee(B,{x,z,side,capUnderside,joist,timber});
      }
    }
    for(const side of [-1,1]){
      const x=side*(px+.13);
      for(let i=1;i<ties.length;i++){
        addCapeCrossBrace(B,{x,side,fromZ:ties[i-1],toZ:ties[i],rises:i%2===1,
          capUnderside,joist,timber,iron});
      }
    }
    // The bed rises across the gangway at a skew. End the timber at the dry
    // shoulder and bed the last treads into that slope, well above the wash.
    let landing=-w;
    while(landing> -work.gangway && bed(landing,0)<.12)landing-=.25;
    const bays=Math.ceil((-landing-w)/3.75),bay=(-landing-w)/bays;
    addCapeGangwayDeck(B,{landing,outerEdge:-w,top,random:r,oak:greyOak,joist,timber});
    for(let i=0;i<=bays;i++){
      const x=landing+i*bay;
      B.box(x-.14,top-.45,-1.22,x+.14,top-.24,1.22,joist,timber);
      for(const z of [-1.05,1.05]){
        // The dressed timber posts and rail above deck travel with the town.
        pile(x,z,.155,deck);
      }
    }
    const sandstone=[.163,.149,.113];
    // Trace both cheeks back to the measured bed at each riser. A straight
    // flight here would stand clear of the falling side of the shore.
    function shoulder(z,h){
      let x=landing;
      while(x> -work.gangway && bed(x,z)<h)x-=.20;
      const low=bed(x+.20,z),rise=bed(x,z)-low;
      return rise>.001 ? x+.20*(1-clamp((h-low)/rise,0,1)) : x;
    }
    // The first landing rests on coursed rubble. Only exposed cheeks are
    // faced; the uphill ends of the courses disappear into the surveyed bed.
    function abutment(a,b,cap){
      const dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz);
      const at=(u,y,push)=>[a[0]+dx*u-dz/length*push,y,a[1]+dz*u+dx/length*push];
      for(let y=-.4;y<cap-.08;){
        const high=Math.min(cap,y+.26+.11*r());
        for(let u=0;u<1-.001;){
          const v=Math.min(1,u+(.48+.54*r())/length),p=(v-u)*.026;
          if(Math.min(bed(a[0]+dx*u,a[1]+dz*u),bed(a[0]+dx*v,a[1]+dz*v))<high){
            const stone=scale3(sandstone,.56+.39*r()),rise=r()*.016,belly=.026+.024*r();
            const lo=[at(u+p,y+.010,belly*.45),at(v-p,y+.013,belly*.48)];
            const lip=[at(u+p*.4,high-.030-rise,belly),at(v-p*.5,high-.024,belly)];
            const crown=[at(u+p,high-.008-rise,.010),at(v-p,high-.006,.010)];
            B.quad(lo[0],lo[1],lip[1],lip[0],stone,coastMaterial.quayStone);
            B.quad(lip[0],lip[1],crown[1],crown[0],scale3(stone,1.08),coastMaterial.quayStone);
          }
          u=v;
        }
        y=high;
      }
    }
    const stepCorner=(i,t)=>{
      const z=-.095*i+(2*t-1)*(1.13-.023*i);
      return [i===0?landing:shoulder(z,deck+.165*(i-1)-.21),z];
    };
    for(let i=0;i<10;i++){
      const h=deck+.165*i;
      const cuts=[0,.27+.14*r(),.63+.13*r(),1];
      for(let j=0;j<3;j++){
        const a=cuts[j]+.003,b=cuts[j+1]-.003;
        const outline=[stepCorner(i,a),stepCorner(i+1,a),stepCorner(i+1,b),stepCorner(i,b)];
        const cx=outline.reduce((v,p)=>v+p[0],0)*.25,cz=outline.reduce((v,p)=>v+p[1],0)*.25;
        const foot=outline.map(([x,z])=>[x,Math.min(h-.21,bed(x,z)-.16),z]);
        const edge=outline.map(([x,z])=>[x,h-.035-.018*r(),z]);
        const cap=outline.map(([x,z])=>[lerp(x,cx,.045),h+.012*r(),lerp(z,cz,.035)]);
        const stone=scale3(sandstone,.76+.29*r());
        for(let k=0;k<4;k++){
          const next=(k+1)%4;
          B.quad(foot[k],foot[next],edge[next],edge[k],scale3(stone,i===0?.46:.76),coastMaterial.quayStone);
          B.quad(edge[k],edge[next],cap[next],cap[k],stone,coastMaterial.quayStone);
        }
        B.quad(...cap,stone,coastMaterial.quayStone);
        if(i===0){
          if(j===0)abutment(outline[0],outline[1],h-.14);
          if(j===2)abutment(outline[2],outline[3],h-.14);
          abutment(outline[3],outline[0],h-.14);
        }
      }
    }
    crate(-1.36,deck,-3.0,.77);crate(-1.38,deck,-4.39,.65);crate(-1.38,deck+.98,-3,.58);
    // Braced unloading jib, head sheave and the slack return to the hand winch.
    const z=1.85;
    B.cyl([-1.32,deck,z],[-1.32,deck+4.6,z],.19,.145,9,wood,timber,true);
    B.cyl([-1.32,deck+3.24,z],[2.72,deck+4.6,z],.141,.106,8,worn,timber,true);
    B.cyl([-1.32,deck+1.02,z],[.92,deck+3.98,z],.12,.089,7,wood,timber);
    B.cyl([-1.32,deck+4.54,z],[2.72,deck+4.60,z],.044,.044,6,tar,0);
    B.cyl([2.63,deck+4.59,z-.14],[2.63,deck+4.59,z+.14],.21,.21,9,iron,vesselMaterial.forgedIron,true);
    B.cyl([2.63,deck+4.41,z],[2.63,deck+1.68,z],.034,.034,6,tar,0);
    for(const pz of [-7.08,7.08]) signal(w-.38,pz,3.30);
  }
  for(const z of [-l*.70,l*.69]) {
    B.cyl([w-.56,deck,z],[w-.56,deck+.39,z],.12,.14,8,iron,vesselMaterial.forgedIron,true);
    B.cyl([w-.56,deck+.37,z-.24],[w-.56,deck+.37,z+.24],.086,.086,8,iron,vesselMaterial.forgedIron,true);
  }
  const fenders=[{x:0,z:0,width:w,length:l}];
  if(work.gangway) fenders.push({x:-(work.gangway+w)/2,z:0,width:(work.gangway-w)/2,length:1.18});
  return {mesh:B.build(),lamps,fenders};
}

function buildCapeScenery(island) {
  const basalt=island.kind==='needles', builder=new WoodlandMesh();
  if (!basalt) {
    finishScenery(addIslandScrub(builder,island));
    finishScenery(addCliffFall(builder,island));
    addKeeperGrasses(builder,island);
  }
  addShoreRocks(builder,island,basalt?[.13,.145,.148]:[.25,.235,.187],basalt?815:392,basalt?560:110);
  if (basalt) addNeedleTalus(builder,island);
  return builder.build();
}

// What the stacks have shed lies against their walls: a few big blocks, and rubble spilling over the shelf.
function addNeedleTalus(B,I){
  const r=mulberry32(6173),stone=[.13,.137,.134];
  for(const [cx,cz] of needleSpires)for(let fan=0;fan<23;fan++){
    const a=TAU*(fan+.8*r())/23,ux=Math.cos(a),uz=Math.sin(a);
    let foot=38;
    while(foot>2 && islHeightJ(I,cx+ux*foot,cz+uz*foot)<3.4)foot-=.5;
    const size=.7+2.2*r()*r(),pieces=5+Math.floor(7*r());
    for(let k=0;k<pieces;k++){
      const w=size*(k?.14+.5*r()*r():1),out=foot+.4+w+(k?11*r()*r():0),shift=k?(r()-.5)*9:0;
      const x=cx+ux*out-uz*shift,z=cz+uz*out+ux*shift;
      addShoreBoulder(B,I,r,x,islHeightJ(I,x,z),z,w,w*(.6+.35*r()),w*(.55+.5*r()),scale3(stone,.8+.4*r()),r()*TAU);
    }
  }
}

// Close salt heath has woody stems and paired leaves, not the distant
// scrub silhouettes. Keep the seed stream local to the lighthouse bank.
function keeperHeath(B,x,y,z,r){
  const first=B.count, foot=[x,y-.047,z];
  const size=.13+.28*r(), bark=[.081,.047,.029];
  for(let i=0;i<8;i++){
    const a=i*2.4+r(),dx=Math.cos(a),dz=Math.sin(a),h=size*(.7+.6*r());
    const top=[x+h*(dx-.39),y+h,z+h*dz];
    B.cyl(foot,top,.008,.003,3,bark,0);
    for(let j=0;j<5;j++){
      const p=mix3(foot,top,.41+.142*j), side=j%2?1:-1;
      const tip=add3(p,[.073*dz*side-.042,.05+.03*r(),-.073*dx*side]);
      const mid=mix3(p,tip,.57), span=[dx*.033,.012,dz*.033];
      const colour=mix3([.022,.045,.026],[.119,.159,.069],.17*j+.14*r());
      const n=norm3([dx*.4,1,dz*.4]);
      B.tri(p,add3(mid,span),tip,colour,0,[n,n,n]);
      B.tri(p,tip,add3(mid,scale3(span,-1)),colour,0,[n,n,n]);
    }
  }
  B.rooted(first,y,.42);
}

// Short bent-grass tussocks catch side light along the lighthouse terraces.
// Sample the real cliff before planting each stool, including sloping roots.
function addKeeperGrasses(B,I){
  const r=mulberry32(45803),wind=I.s[1]+.45,wx=Math.cos(wind),wz=Math.sin(wind);
  const cape=shores.cape.origin,ox=Globe.dx(I.x-cape.x),oz=I.z-cape.z;
  // Dense patches on the exposed bank above the stairs. Scatter in island
  // metres and keep the paved forecourt, steps and cottage thresholds bare.
  for(let i=0;i<466;i++){
    const a=r()*TAU,rad=.96*Math.sqrt(r())*I.R*islShapeJ(I,a);
    const bank=i>=200;
    const cx=bank?-82-ox+(r()-.5)*36:Math.cos(a)*rad,cz=bank?61-oz+(r()-.5)*29:Math.sin(a)*rad;
    const spread=bank?.42+1.28*r():1.1+3.5*r();
    const size=.20+.29*r(),sunlit=r(),count=3+Math.floor(9*r());
    for(let j=0;j<count;j++){
      const u=(r()-.5)*spread*2.8,v=(r()-.5)*spread;
      const x=cx+wx*u-wz*v,z=cz+wz*u+wx*v,y=islHeightJ(I,x,z);
      const px=x+ox,pz=z+oz;
      if(y<3.2 || (Math.abs(px+82.3)<9.4 && Math.abs(pz-61.5)<4.14) ||
        (x>8.7 && x<18.9 && z>-12.4 && z<-5.6) || nearestLane('cape',px,pz).nearest<1.55)continue;
      const gx=(islHeightJ(I,x+.35,z)-islHeightJ(I,x-.35,z))/.70;
      const gz=(islHeightJ(I,x,z+.35)-islHeightJ(I,x,z-.35))/.70;
      const grade=Math.hypot(gx,gz);
      if(grade>1.24)continue;
      const h=size*(.78+.48*r())/(1+.26*grade);
      if(bank && j===0 && grade<.72)keeperHeath(B,x,y,z,r);
      const straw=bank && r()<.19;
      const root=mix3([.022,.035,.014],[.064,.080,.034],sunlit);
      for(let k=0;k<(bank?13:8);k++){
        const f=r()*TAU,dx=Math.cos(f),dz=Math.sin(f),reach=h*(.28+.52*r());
        const sx=x+dx*h*.28,sz=z+dz*h*.28,sy=y+gx*(sx-x)+gz*(sz-z)-.018;
        const ex=dx*reach+wx*h*.46,ez=dz*reach+wz*h*.46,length=h*(.66+.50*r());
        const width=.003+.010*h;
        const tip=mix3(root,straw?[.295,.228,.127]:[.177,.225,.093],.34+.49*r());
        const n=norm3([dx*.43-gx*.31,1,dz*.43-gz*.31]);
        const left=[sx-dz*width,sy,sz+dx*width],right=[sx+dz*width,sy,sz-dx*width];
        const bend=s=>[sx+ex*.33-dz*s,sy+length*.68,sz+ez*.33+dx*s];
        const a=bend(.72*width),b=bend(-.72*width);
        const first=B.count;
        B.tri(left,right,a,[root,root,tip],0,[n,n,n]);
        B.tri(right,b,a,[root,tip,tip],0,[n,n,n]);
        B.tri(b,[sx+ex,sy+length,sz+ez],a,tip,0,[n,n,n]);
        B.rooted(first,sy,0);
      }
    }
  }
}

function* addCliffFall(B,I){
  const r=mulberry32(5419),stone=I.kind==='setsail'?[.19,.162,.12]:[.106,.092,.072],fans=Math.round(I.R*.66);
  // Detached bedding slabs fall in fans below the sandstone scarps. Find the
  // foot of the wall on each ray. The existing quay and gangway each get clearance.
  for(let fan=0;fan<fans;fan++){
    yield;
    const a=TAU*(fan+.13+.74*r())/fans,ux=Math.cos(a),uz=Math.sin(a);
    const rim=I.R*islShapeJ(I,a);
    let toe=2;
    while(toe<27 && islHeightJ(I,ux*(rim-toe-1.5),uz*(rim-toe-1.5))-islHeightJ(I,ux*(rim-toe),uz*(rim-toe))<1.2)toe+=.5;
    if(toe===27)continue;
    const apron=rim-toe;
    // Many small pieces to one large one, spread back over the scree they came down with.
    const size=(.7+2.1*r()*r())*(I.kind==='setsail'?.62:1),strike=a+Math.PI*.5+(r()-.5)*1.6;
    const pieces=5+Math.floor(5*r());
    for(let k=0;k<pieces;k++){
      const shift=(r()-.5)*(4+4*size);
      const rad=apron+1+7*r()*r(),x=rad*ux-shift*uz,z=rad*uz+shift*ux;
      const y=islHeightJ(I,x,z),w=size*(k===1?1.17:.22+.6*r()*r()),d=w*(.55+.4*r());
      if(y<1.3 || y>6 || Math.hypot(islHeightJ(I,x+1,z)-y,islHeightJ(I,x,z+1)-y)>.85 || harbourContact(I.x+x,I.z+z,0,1,w+2,w+2))continue;
      const h=w*(.5+.4*r()),tint=scale3(stone,.72+.5*r());
      addShoreBoulder(B,I,r,x,y,z,w,d,h,tint,strike+(r()-.5)*.37,true);
      // The cracked toe sheds smaller fragments down the same bedding plane.
      const chips=mulberry32(8271+fan*217+k*19);
      for(let j=0;j<3;j++){
        const u=(chips()-.5)*w*3.2,v=(chips()-.26)*d*1.8;
        const bx=x-uz*u+ux*v,bz=z+ux*u+uz*v,base=islHeightJ(I,bx,bz);
        const width=w*(.15+.25*chips());
        if(base<.25 || base>3.9 || harbourContact(I.x+bx,I.z+bz,0,1,width+2,width+2))continue;
        addShoreBoulder(B,I,chips,bx,base,bz,width,width*.62,width*.44,tint,strike+.8*(chips()-.5),true);
      }
    }
  }
}

// Quarry waste tipped along the bank keeps the sea from working in behind either end of the quay.
function* addQuayArmour(B,I){
  const r=mulberry32(2711),{origin}=shores.home,stone=[.19,.165,.125];
  for(const [side,end] of [[-1,121],[1,93]])for(let u=60.4;u<end;u+=.7+.3*r()){
    yield;
    const x=side*u,lx=x-Globe.dx(I.x-origin.x),off=I.z-origin.z,ground=d=>islHeightJ(I,lx,-d-off);
    // The bank drops straight to the dredged bottom. Tiers of heavy stone lean on that face, a third
    // where it is highest beside the quay, below a loose scatter.
    let d=homeBank(x)-2;
    while(ground(d)<-1.2 && d<homeBank(x)+3)d+=.25;
    for(const [out,y,least,more] of [[-.3,-1.5,1.05,.6],[.55,-.4,.7,.6],...u<69?[[.7,.45,.75,.5]]:[],[1.2+3*r()*r(),null,.28,.5]]){
      const w=least+more*r(),at=d+out+.3*(r()-.5);
      addShoreBoulder(B,I,r,lx,y===null?ground(at):y+.35*(r()-.5),-at-off,w,w*(.62+.3*r()),w*(.7+.35*r()),
        scale3(stone,.7+.6*r()),r()*TAU,false,y!==null);
    }
  }
}

function* placeShoreRocks(B,I,color,seed,count,size=1) {
  const r=mulberry32(seed),strike=I.s[0]+.36*Math.sin(I.s[2]);
  // A fractured rib supplies both the exposed cap and a tail of progressively
  // smaller stones. Leave stretches of sand between these talus fans.
  for(let i=0;i<Math.ceil(count/3);i++){
    yield;
    const a=r()*TAU,ux=Math.cos(a),uz=Math.sin(a),rim=I.R*islShapeJ(I,a);
    const radius=(.65+.35*r())*rim,cx=radius*ux,cz=radius*uz,y=islHeightJ(I,cx,cz);
    if(y<-.45 || y>10)continue;
    const rise=islHeightJ(I,cx-ux*2,cz-uz*2)-y;
    if(rise<.40 && r()>.23)continue;
    const width=size*(.45+1.9*r()*r())*(1+.16*clamp(rise,0,2)),drift=strike+.43*(r()-.5);
    const pieces=3+Math.floor(4*r());
    for(let k=0;k<pieces;k++){
      const toe=k/pieces,fan=(r()-.5)*width*(1+1.7*toe);
      const x=cx+ux*width*2.5*toe+Math.cos(drift)*fan,z=cz+uz*width*2.5*toe+Math.sin(drift)*fan;
      const ground=islHeightJ(I,x,z);
      if(ground<-.6 || ground>10.3)continue;
      const w=width*(k?(.20+.32*r())*(1-.60*toe):1);
      if(I.kind==='setsail' && townGround(Globe.dx(I.x-shores.home.origin.x)+x,I.z-shores.home.origin.z+z,1.15*w))continue;
      addShoreBoulder(B,I,r,x,ground,z,w,w*(.58+.34*r()),w*(.50+.42*r()),color,drift+.9*(r()-.5));
    }
  }
}
function addShoreRocks(B,I,color,seed,count,size=1){
  finishScenery(placeShoreRocks(B,I,color,seed,count,size));
}
// Joints cut a block out of its bed and the sea rounds the corners. Each stone is the space
// inside a dozen such planes, blended where they meet, more softly within reach of the waves.
const blockFaces=[[1,0,0],[-1,0,0],[0,0,1],[0,0,-1],[0,1,0],[.7,.5,.5],[-.6,.6,.5],[.5,.6,-.6],[-.6,.4,-.7]].map(norm3);
const boulderRings=[-.62,-.12,.34,.76,1.17], cobbleRings=[-.5,.16,.85];
function addShoreBoulder(B,I,r,x,y,z,w,d,h,color,stance,rockfall=false,wedged=false){
  const strike=stance??(I.s[0]+.30*Math.sin(x*.034+z*.017)+.44*(r()-.5));
  const co=Math.cos(strike),si=Math.sin(strike),dip=.34*(r()-.5),turn=r()*TAU;
  const cuts=blockFaces.map(([a,b,c])=>[...norm3([a+.85*(r()-.5),b+.7*(r()-.5),c+.85*(r()-.5)]),.56+.44*r()]);
  const sharp=lerp(11,26,smooth(.4,2.6,y)),sides=w>.6?9:6;
  const dry=smooth(1.3,6,y),weather=scale3(color,.62+.24*r());
  const cap=mix3(scale3(weather,1.08),rockfall?[.133,.107,.076]:[.26,.264,.167],dry*(.12+.19*r()));
  let low=y,high=y,open=true;
  const point=(a,lift,foot)=>{
    const dir=[Math.cos(a)*Math.cos(lift),Math.sin(lift),Math.sin(a)*Math.cos(lift)];
    let sum=0,nx=0,ny=0,nz=0;
    for(const [a,b,c,span] of cuts){
      const reach=(a*dir[0]+b*dir[1]+c*dir[2])/span;
      if(reach<=0)continue;
      const pull=Math.pow(reach,sharp-1)/span;
      sum+=pull*span*reach; nx+=pull*a; ny+=pull*b; nz+=pull*c;
    }
    const size=Math.pow(Math.max(sum,1e-6),-1/sharp)*(foot?1.14:1),u=dir[0]*size*w,v=dir[2]*size*d;
    const px=x+u*co-v*si,pz=z+u*si+v*co;
    let py=y+.26*h+.66*h*size*dir[1]+dip*u;
    if(foot && !wedged){
      // The buried side follows the measured slope.
      const ground=islHeightJ(I,px,pz);
      if(ground<(rockfall?.12:-.75))open=false;
      low=Math.min(low,ground); high=Math.max(high,ground);
      py=Math.min(py,ground-.16-.12*w);
    }
    const mx=nx/w,mz=nz/d,n=norm3([mx*co-mz*si,ny/(.66*h),mx*si+mz*co]);
    return {p:[px,py,pz],n,c:mix3(scale3(weather,.80),cap,smooth(.15,.85,n[1]))};
  };
  const rows=(w>.6?boulderRings:cobbleRings).map((lift,row)=>Array.from({length:sides},(_,k)=>point(turn+(k+.5*(row&1))/sides*TAU,lift,row===0)));
  // Loose blocks settle against a bank or in a pocket. Reject sites
  // where the lower end would cantilever clear of a steep escarpment.
  if(!open || !rockfall && high-low>.68*w+.48*h)return;
  const face=(a,b,c)=>B.tri(a.p,b.p,c.p,[a.c,b.c,c.c],coastMaterial.talus,[a.n,b.n,c.n]);
  const top=point(0,Math.PI/2,false);
  for(let k=0;k<sides;k++){
    const j=(k+1)%sides;
    for(let row=0;row+1<rows.length;row++){
      const a=rows[row],b=rows[row+1];
      if(row&1){face(a[k],b[k],b[j]);face(a[k],b[j],a[j]);}
      else{face(a[k],b[k],a[j]);face(a[j],b[k],b[j]);}
    }
    face(rows.at(-1)[j],rows.at(-1)[k],top);
  }
}
// The two drowned reefs retain a few stones above their surveyed shelves.
// The low broken footing and the tilted tablets remain visible in clear air.
function buildReefRemains(I) {
  const city=I.kind==='rlyeh', random=mulberry32(city?141:253), b=new MeshBuilder();
  const blocks=city ? [
    [65,-26,7.0,3.8,2.2,1.36], [66,-12,6.3,3.8,2.6,1.41], [67,1,5.7,3.6,2.4,1.44],
    [69,15,4.6,3.4,1.4,1.31], [62,-30,4.6,3.2,1.6,-.24], [50,-28,5.1,3.0,1.25,-.22],
    [54,-12,5.9,2.9,1.8,1.38], [57,1,4.5,2.4,1.4,1.43], [72,-6,3.0,1.8,1.1,-.61]
  ] : [
    [14,-14,3.3,1.6,5.5,.28], [20,-12,2.3,1.2,2.0,.31], [15,-21,5.7,2.1,1.7,-1.08],
    [-2,-8,4.6,1.5,2.3,.40], [-10,9,3.0,1.7,1.6,-.74], [26,-9,2.3,1.4,.9,.61]
  ];
  for(const [x,z,halfLength,halfWidth,height,angle] of blocks){
    const co=Math.cos(angle),si=Math.sin(angle),foot=[],joint=[],rim=[],cap=[];
    const base=islHeightJ(I,x,z),lean=height*(city?.13:.29),fracture=(random()-.5)*.48;
    const tint=scale3(city?[.094,.098,.083]:[.092,.112,.104],.88+.26*random());
    for(const [u,v] of [[-.97,-.62],[-.73,-1],[.64,-1],[1,-.63],[.96,.62],[.57,1],[-.79,.92],[-1,.43]]){
      const along=u*halfLength,across=v*halfWidth;
      const dx=co*along-si*across,dz=si*along+co*across;
      const ground=islHeightJ(I,x+dx,z+dz);
      const top=base+height*(.85+fracture*u+.12*v+.10*random());
      foot.push([x+dx,Math.min(ground-.42,top-.55*height),z+dz]);
      joint.push([x+.99*dx-.13*si*lean,top-.36*height,z+.99*dz+.13*co*lean]);
      rim.push([x+.97*dx-.70*si*lean,top-.13*height,z+.97*dz+.70*co*lean]);
      cap.push([x+.84*dx-si*lean,top,z+.84*dz+co*lean]);
    }
    const crest=[x-si*lean,base+.92*height,z+co*lean];
    for(let i=0;i<cap.length;i++){
      const j=(i+1)%cap.length,face=scale3(tint,.72+.15*random());
      b.quad(foot[i],joint[i],joint[j],foot[j],face,8);
      b.quad(joint[i],rim[i],rim[j],joint[j],scale3(face,.86),8);
      b.quad(rim[i],cap[i],cap[j],rim[j],tint,8);
      b.tri(cap[j],cap[i],crest,scale3(tint,1.27),8);
    }
  }
  return b.build();
}
// Eroded arch on a low rock shelf. Each section joins inner wall, outer
// crown and both faces, so the opening reads from either side of the island.
function buildStoneArch(I) {
  const B = new MeshBuilder(), r = mulberry32(321);
  const rings = [], shades = [];
  const yaw = moonGateSight.angle, co = Math.cos(yaw), si = Math.sin(yaw);
  addShoreRocks(B,I,[.44,.375,.265],901,145);
  // The soffit follows the tidal cut. Sheet bedding gives the outside a broad,
  // sloping roof and undercut lips, independent of the curve inside the vault.
  const section = [[0,-.80],[.08,-1.01],[.23,-.89],[.26,-1.08],[.43,-1.02],[.48,-.88],[.54,-1.03],
    [.70,-.94],[.79,-1.06],[.92,-.85],[.97,-.50],[1,-.14],[.99,.24],[.95,.69],[.84,.96],
    [.78,1.04],[.72,.90],[.52,.96],[.41,1.05],[.27,.90],[.18,1.04],[.06,.92],[0,.74],[-.02,.19],[.02,-.27]];
  for (let i=0;i<=106;i++) {
    const t=Math.PI*i/106, sn=Math.sin(t), cs=Math.cos(t);
    const vaultX = 15.4*cs+2.1*sn+.84*Math.sin(2*t);
    const vaultY = -1.6+16.3*Math.pow(sn,.83)+1.16*Math.sin(3*t-.32)+.61*Math.sin(8*t);
    const outerX = 41*cs+4.2*sn;
    const outerY=.7+24.3*Math.pow(sn,.65)+4.1*cs+2.8*Math.sin(4*t+.6);
    const depth = 7.2+3.6*cs*cs+1.9*Math.cos(3*t);
    const drift = 2.1*Math.sin(2*t) + 1.6*cs;
    rings[i] = []; shades[i] = [];
    for (const [height, side] of section) {
      const strata=fbmJ(t*11.7+.42*side,height*5.8+side*1.7,440,3);
      const crack=smooth(.58,.80,strata);
      const inner=smooth(.0,.46,height),weather=fbmJ(13.3*t+.37*side,1.8*side,791,3);
      const xx=lerp(vaultX,outerX,height)+(strata-.5)*(1.15+.92*inner);
      const zz=drift+side*(depth+(strata-.5)*4.1-2.0*crack)+1.05*Math.sin(5*t+height*2);
      const y=lerp(vaultY,outerY,height)+.62*Math.sin(t*7+side)+(2.2+1.1*inner)*(strata-.5)-1.08*crack+.63*(weather-.44);
      rings[i].push([co*xx+si*zz,y,-si*xx+co*zz]);
      const exposure=.48+.46*height+.19*strata-.13*crack;
      const shelter=(1-smooth(.055,.44,height))*(1-.52*smooth(.42,1.04,Math.abs(side)));
      shades[i].push([exposure,shelter,side]);
    }
  }
  // The two open ends are buried beneath the shelf.
  rings.forEach(row => row.push(row[0]));
  shades.forEach(row => row.push(row[0]));
  B.grid(rings, shades, 8.375, false);
  // Broken abutments taper into the shelf on each side of the opening.
  for (const [cx, cz, rx, rz, h, chalk] of [[-30,1,16,14,12],[-42,2,12,11,6],[31,1,17,12,14],
    [40,-6,15,9,10],[44,6,11,8,8],[23,-9,10,5,8],[-24,8,11,5,6],[moonGateSight.u,moonGateSight.v,3.3,3,7.2,true]]) {
    const strata = [], colors = [], faults = Array.from({length:12}, () => .78 + .33*r());
    const shelf = islHeightJ(I, co*cx+si*cz, -si*cx+co*cz);
    for (const [height, radius] of [[-.2,1],[.19,.98],[.35,.86],[.68,.79],[.75,.66],[.93,.51],[1,.12]]) {
      const row = [], color = [];
      for (let k = 0; k < faults.length; k++) {
        const a = k/faults.length*TAU, rad = radius*faults[k]*(.97+.06*r());
        const x = cx + rx*rad*Math.cos(a) - Math.sign(cx)*height*2, z = cz + rz*rad*Math.sin(a);
        row.push([co*x+si*z,shelf+h*height+.7*Math.sin(a+.5),-si*x+co*z]);
        color.push(scale3(chalk?[.94,.91,.80]:[.59,.51,.405],.76+.24*r()));
      }
      row.push(row[0]); color.push(color[0]); strata.push(row); colors.push(color);
    }
    B.grid(strata, colors, 8.25, false);
    const cap = strata[strata.length-1];
    for (let i=1;i<cap.length-2;i++) B.tri(cap[0],cap[i],cap[i+1],[.45,.36,.26],8.25);
  }
  return B.build();
}

// The engraved foreplate and the fractured bedding behind it occupy separate
// volumes. All of the relief depths are measured along the normal of the slab.
function* buildDagonTablet(I,detailed) {
  const mesh=new MeshBuilder(), mat=coastMaterial.drownedStone, random=mulberry32(551);
  const yaw=-.19, co=Math.cos(yaw), si=Math.sin(yaw);
  const world=(x,y,z)=>[co*x+si*z,y,25-si*x+co*z];
  const stone=[.106,.117,.114], raw=[.075,.085,.086];
  const tint=(rgb,k)=>[rgb[0]*k,rgb[1]*k,rgb[2]*k];
  // Split fins rise through the broken crown and recede in several thick
  // leaves on the uncarved flank. Joined bed edges end at different heights.
  function splinter(x,z,half,depth,h,lean,slope,basal=false){
    const face=[[-1,-.59],[-.76,-1],[.45,-.96],[.92,-.75],[1,.12],[.81,.89],[.08,1],[-.93,.73]];
    const bed=face.map(([a,b])=>[a*(.93+.10*random()),b*(.92+.12*random()),random()]);
    const rings=[], colours=[];
    const breakAt=.36+.34*random(), topBias=.35+.92*random();
    const exposed=basal ? .91 : 1.-.57*smooth(1.4,8.,-z-2.);
    for(const [v,r] of [[0,1.04],[.16,1],[breakAt-.035,.97],[breakAt,.955],
      [.79,.965],[.925,.94],[.974,.93],[1,.88]]){
      const ring=[], shades=[];
      for(const [a,b,k] of bed){
        const top=h*(1+slope*a-(basal ? .07 : .047)*b)+Math.min(1.65,.18*h)*(k-.5)*topBias;
        const yy=lerp(-1.,top,v);
        const split=(k-.5)*.69*Math.sin(v*7.8+.7*k)+.15*Math.sin(11*v+.4*x);
        const shear=smooth(breakAt-.035,breakAt,v)*(basal ? .22 : .56);
        const chipped=v>.97 ? (1-k)**2*(basal ? .32 : .83) : 0;
        ring.push(world(x+a*(r*half-chipped)+lean*v+split+shear,yy,
          z+b*(r*depth-chipped)-(basal ? 0 : .14)*yy-.72*shear));
        shades.push(tint(raw,exposed*(.76+.37*k+.24*v)*(b>.5?1.05:.81)*(v===breakAt ? .76 : 1)));
      }
      ring.push(ring[0]); shades.push(shades[0]); rings.push(ring); colours.push(shades);
    }
    // Geometric facet normals at the joints keep the rock angular at all distances.
    for(let j=0;j<bed.length;j++)for(let i=0;i<rings.length-1;i++){
      const a=rings[i][j],b=rings[i+1][j],c=rings[i+1][j+1],d=rings[i][j+1];
      mesh.tri(a,b,c,[colours[i][j],colours[i+1][j],colours[i+1][j+1]],mat);
      mesh.tri(a,c,d,[colours[i][j],colours[i+1][j+1],colours[i][j+1]],mat);
    }
    const last=rings.at(-1);
    for(let j=1;j<bed.length-1;j++)mesh.tri(last[0],last[j+1],last[j],tint(stone,.99+.12*random()),mat);
  }
  for(const plate of [
    [-9.2,-3,2.1,2.5,21.6,3.7,.055],[-6.9,-3.1,2,2.1,24.3,3.9,.050],
    [-4.5,-3.4,2.45,2.3,26.3,4.4,.045],[-1.9,-3.1,2.15,2.2,28.7,4.9,.035],
    [.6,-3.0,2.1,2.6,29.6,4.8,.048],[3.1,-3.3,1.72,2.15,29.1,4.9,.061],
    [5.1,-3.9,1.92,2.15,31.0,4.8,.036],[7.5,-4.2,2.3,2.6,32.8,5.0,.040],
    [9.7,-6,2.7,3.4,31.5,4.6,.040],[10.3,-7.5,1.35,2.4,29.2,5.1,-.058],
    [11.0,-8.8,2.4,3.45,27.4,4.1,-.078],[11.9,-9.6,1.55,3.5,24.3,3.8,-.072],
    [12.4,-11.0,2.7,3.4,22.4,4.0,-.096],[13.7,-13.5,3.3,4.5,16.8,3.7,-.10],
    [15.8,-17.2,5.2,5.5,11.4,2,-.18],[19.8,-19.8,7.3,5.3,8.8,.8,-.37],
    [23.3,-17.9,7.6,3.3,6.4,-.3,-.36]]) splinter(...plate);
  for(const ledge of [
    [-14,-5,6.8,3.1,5.5,1,.35],[-14,-.8,5.7,2.9,3.8,.3,.28],[-16,1.8,6.1,2.7,2.7,0,.25],
    [-10,4.1,7.5,2.3,2.4,0,-.24],[-8,6.1,5,1.8,1.48,-.3,-.18],
    [-1,5.0,6.5,2.6,1.53,-.3,-.18],[5.2,5.4,4.8,1.6,1.17,0,-.24],
    [10.6,3.1,5.6,3.1,2.46,0,-.16],[17.8,1.7,8.4,2.5,3.42,.2,-.39],
    [20.3,4.1,9.2,2.4,2.31,.2,-.31],[18.9,6.7,6.7,1.75,1.43,.1,-.28],
    [25.0,-2.1,8.2,2.65,3.95,0,-.46]]) splinter(...ledge,true);

  // Sculptor's layout coordinates on the face. Each closed silhouette gives
  // a rounded rise above the cut field; the shallow grooves never add ink.
  const sx=p=>(p-267)*.035, sy=p=>1.05+(725-p)*.035;
  function contour(path,closed){
    const pts=path.map(([x,y])=>[sx(x),sy(y)]);
    const segments=pts.slice(closed?0:1).map((_,i)=>{
      const [x,y]=pts[i], end=pts[(i+1)%pts.length], dx=end[0]-x,dy=end[1]-y;
      return [x,y,dx,dy,1/Math.max(.0000001,dx*dx+dy*dy)];
    });
    const xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]);
    const l=Math.min(...xs)-.38,r=Math.max(...xs)+.38,b=Math.min(...ys)-.38,t=Math.max(...ys)+.38;
    return (x,y)=>{
      if(x<l || x>r || y<b || y>t)return -3;
      let inside=false, near=1e6;
      for(const [ox,oy,dx,dy,inv] of segments){
        const a=x-ox,c=y-oy,f=clamp((a*dx+c*dy)*inv,0,1);
        near=Math.min(near,(a-dx*f)**2+(c-dy*f)**2);
        if(closed && (oy>y)!==(oy+dy>y) && a<c*dx/dy)inside=!inside;
      }
      return (inside?1:-1)*Math.sqrt(near);
    };
  }
  const whale=contour([[55,188],[59,173],[76,162],[115,156],[164,151],[186,142],[198,142],
    [207,137],[208,145],[271,139],[332,133],[356,126],[377,115],[384,114],[381,126],[418,139],
    [452,144],[479,139],[504,128],[525,107],[531,93],[518,86],[504,83],[494,77],
    [486,61],[485,55],[493,59],[510,59],[524,61],[534,70],[542,81],[550,71],[561,58],
    [575,52],[597,47],[609,40],[600,57],[590,73],[576,82],[552,91],[540,106],[534,127],
    [525,144],[509,163],[491,181],[459,202],[420,222],[373,236],[323,246],[305,245],
    [317,257],[337,273],[349,275],[335,280],[308,279],[294,287],[289,299],[286,287],
    [288,274],[271,261],[262,251],[248,259],[224,264],[194,262],[163,254],[130,242],
    [97,226],[71,211],[58,199]],true);
  const frog=contour([[87,696],[102,675],[109,658],[123,651],[139,627],[139,612],
    [130,596],[125,583],[126,564],[137,531],[150,499],[157,477],[148,478],[127,493],
    [115,501],[109,501],[104,484],[102,459],[102,438],[97,431],[78,430],[65,434],[49,440],
    [59,431],[68,417],[66,404],[59,388],[67,397],[80,406],[93,409],[87,388],[83,366],
    [92,380],[101,379],[108,369],[114,354],[115,381],[116,401],[128,391],[137,368],[138,387],
    [149,393],[139,398],[125,408],[113,425],[115,447],[120,476],[142,462],[160,451],
    [178,443],[191,432],[204,420],[200,413],[196,412],[210,401],[197,402],[214,386],
    [226,371],[241,360],[251,353],[266,349],[285,347],[297,349],[312,352],[308,361],[295,375],
    [287,388],[305,382],[317,378],[322,381],[314,387],[285,403],[275,415],[256,429],
    [260,433],[279,430],[293,430],[312,426],[339,420],[355,400],[376,372],[384,355],
    [383,343],[371,320],[366,312],[374,309],[389,327],[390,303],[397,282],[399,297],
    [409,293],[421,282],[432,266],[430,283],[419,308],[437,303],[449,290],[453,282],
    [455,289],[447,309],[469,308],[459,315],[438,331],[457,338],[466,350],[451,347],
    [422,352],[404,360],[392,380],[379,409],[360,432],[347,443],[324,450],[295,462],
    [275,468],[261,481],[251,508],[240,538],[221,560],[241,566],[266,572],[291,583],
    [310,591],[321,599],[323,612],[314,623],[292,638],[271,655],[249,666],[217,684],
    [216,689],[229,696],[242,706],[223,702],[218,707],[230,723],[215,715],[202,704],
    [195,712],[180,723],[189,708],[199,697],[198,689],[202,677],[222,668],[239,651],
    [254,629],[264,617],[272,607],[244,612],[220,616],[195,617],[176,613],[167,629],
    [159,649],[154,674],[157,681],[169,684],[179,692],[159,689],[152,688],[141,694],
    [125,707],[133,691],[111,697],[97,708],[105,690]],true);
  // Convex anatomy under the raised outline. Long axes follow the back, thighs
  // and forearms; several low lobes give the whale its characteristic arched jaw.
  const muscles=[
    [145,207,90,22,-.31,.43],[269,184,115,42,.07,.52],[401,169,87,27,.13,.44],
    [483,143,57,15,.49,.31],[305,258,34,10,-.61,.29],[531,83,26,6,-.27,.18],
    [263,369,32,18,.28,.40],[236,401,23,22,.37,.33],[203,482,68,27,.99,.65],
    [161,569,41,19,1.20,.30],[239,595,67,20,-.05,.65],[266,644,48,13,.70,.46],
    [288,442,49,12,.20,.47],[362,397,39,9,1.02,.35],[149,470,31,9,.49,.29],
    [110,453,29,5,1.63,.22]];
  const lobes=muscles.map(([x,y,a,b,angle,h])=>[sx(x),sy(y),a*.035,b*.035,Math.cos(angle),Math.sin(angle),h]);
  function muscle(x,y){
    let value=0;
    for(const [ox,oy,a,b,c,s,h] of lobes){
      const dx=x-ox,dy=y-oy,u=(dx*c+dy*s)/a,v=(dy*c-dx*s)/b;
      const d=1-u*u-v*v; if(d>0)value+=h*d*d;
    }
    return value;
  }
  const crown=[[-1,20.1],[-.94,20.74],[-.76,21.18],[-.66,21.05],[-.41,22.19],
    [-.36,22.04],[-.21,22.72],[.12,23.61],[.54,24.74],[.69,24.83],[.94,25.74],[1,25.86]];
  function summit(u){
    let i=1;while(i<crown.length-1 && crown[i][0]<u)i++;
    const a=crown[i-1],b=crown[i];return lerp(a[1],b[1],(u-a[0])/(b[0]-a[0]));
  }
  function carved(x,y){
    const basalt=fbmJ(x*.69,y*.77,461,2), grit=vnJ(x*3.4,y*3.7,854);
    const xx=x+.043*(grit-.5),yy=y+.048*(basalt-.5);
    const d=Math.max(whale(xx,yy),frog(xx,yy));
    if(d<=-.24) return [0,0,0];
    const skin=smooth(-.028,.10,d);
    const shoulder=skin*(.34+.23*smooth(0,.47,d)+muscle(xx,yy));
    const trough=(1-skin)*smooth(-.24,-.027,d);
    return [shoulder-.19*trough,skin,trough];
  }
  function faceZ(x,y){
    const coarse=fbmJ(x*.23,y*.25,733,2);
    const strike=vnJ(x*.12,(y-.43*x)*1.2,423);
    const fracture=x+.49*y-7.1+.23*Math.sin(y*.91);
    return 2.42-.159*y+.034*x+.24*(coarse-.5)+.075*strike
      -.18*(1-smooth(.05,.22,Math.abs(fracture)))*(1-smooth(4,11,y))
      -.44*Math.max(0,x-9.4-.083*y);
  }
  function panel(u,v,front){
    const y=lerp(-1.5,summit(u),v)-(1-front)*.25*v;
    const x=lerp(-11.7+.19*y,9.55+.143*y,(u+1)*.5)+.16*(vnJ(y*.65,u+5,85)-.5)*(u**6);
    const [rise,skin,trough]=front===1?carved(x,y):[0,0,0];
    const lip=smooth(.95,.995,v)-smooth(.995,1.,v);
    const z=faceZ(x,y)-(1-front)*(2.18+.35*Math.sin(.39*x)) +rise+.16*lip*front;
    const base=fbmJ(x*.47,y*.39,233,2), spall=vnJ(x*2.31,y*2.64,92), tide=1-smooth(1,4.6,y+.76*base);
    const worn=skin*(.90+.27*smooth(.36,.60,base));
    const col=tint([.102+.059*worn-.023*tide,.112+.057*worn-.023*tide,.122+.049*worn-.021*tide],
      (.78+.32*base+.18*spall)*(1-.50*trough)*(1-.36*tide)*(front===1?1+.12*lip:.64));
    return [world(x,y,z),col];
  }
  function* grid(cols,rows,coords,flip){
    const pp=[],cc=[];
    for(let i=0;i<=cols;i++){
      const row=[],shades=[];
      for(let j=0;j<=rows;j++){const [p,c]=panel(...coords(i/cols,j/rows));row.push(p);shades.push(c);}
      pp.push(row);cc.push(shades);
      yield;
    }
    yield* mesh.gridRows(pp,cc,mat,flip);
  }
  const cols=detailed?112:26,rows=detailed?138:31;
  yield* grid(cols,rows,(u,v)=>[2*u-1,v,1],false);
  yield* grid(18,16,(u,v)=>[2*u-1,v,0],true);
  yield* grid(cols,3,(u,v)=>[2*u-1,1,v],true);
  yield* grid(3,rows,(u,v)=>[-1,v,u],false);
  yield* grid(3,rows,(u,v)=>[1,v,u],true);
  function surfacePoint(px,py,offset){
    const x=sx(px),y=sy(py);return world(x,y,faceZ(x,y)+carved(x,y)[0]+offset);
  }
  I.reliefSamples=[[142,199],[269,365],[398,350]].map(([px,py])=>surfacePoint(px,py,.20));
  if(detailed){
    // The eye rims, scalloped throat, and load-bearing digits have tight edges
    // below the rough slab's sampling interval. Each is a curved stone rib
    // sunk into the figure, with a shadowed root and salt-rubbed crown.
    function rib(path,width,rise,tone=1){
      const points=[],colors=[];
      const centres=[];
      for(let k=0;k<path.length-1;k++){
        const a=path[k],b=path[k+1],p=path[Math.max(0,k-1)],q=path[Math.min(path.length-1,k+2)];
        const count=Math.max(2,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/6));
        for(let j=0;j<count;j++){
          const t=j/count,t2=t*t,t3=t2*t;
          centres.push([0,1].map(i=>.5*((2*a[i])+(-p[i]+b[i])*t+(2*p[i]-5*a[i]+4*b[i]-q[i])*t2+(-p[i]+3*a[i]-3*b[i]+q[i])*t3)));
        }
      }
      centres.push(path.at(-1));
      for(let i=0;i<centres.length;i++){
        const [x,y]=centres[i],a=centres[Math.max(i-1,0)],b=centres[Math.min(i+1,centres.length-1)];
        const dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy)||1;
        const abrasion=vnJ(x*.041,y*.037,383);
        const taper=(.20+.80*smooth(0,2.5,Math.min(i,centres.length-1-i)))*(.68+.37*abrasion);
        const row=[],sh=[];
        for(const [w,h,k] of [[-1,-.046,.45],[-.51,.56,1.08],[0,1,1.29],[.52,.47,.88],[1,-.048,.47]]){
          row.push(surfacePoint(x-w*dy/len*width*taper,y+w*dx/len*width*taper,h<0?h:h*rise*taper));
          sh.push(tint([.198,.205,.197],tone*k*(.76+.37*abrasion)));
        }
        points.push(row);colors.push(sh);
      }
      mesh.grid(points,colors,mat,true);
    }
    rib([[58,188],[78,181],[131,181],[164,184],[184,191],[198,203],[213,208],[228,205]],3.1,.14,1.18);
    rib([[194,204],[205,211],[219,214],[238,208],[248,201]],2.1,.12);
    for(let k=0;k<8;k++){
      const j=k*6;
      rib([[65+j,192],[77+j*1.35,208],[106+j*1.75,226],[157+j*1.46,246-j*.12],[202+j*.72,253-j*.63],[227+j*.41,252-j*.87]],2.0,.085,1.04);
    }
    rib([[210,196],[218,191],[225,194],[224,199],[217,201],[211,198]],2.3,.12);
    rib([[259,241],[258,228],[264,217],[275,217],[289,224]],2.3,.12);
    rib([[484,60],[495,76],[519,87],[532,95],[525,112],[507,133]],2.25,.11);
    rib([[532,95],[549,79],[570,65],[594,53]],2.1,.11);
    rib([[310,356],[296,364],[282,381],[273,399],[280,403],[299,393],[317,384]],3.1,.16,1.20);
    const eye=[];for(let k=0;k<=24;k++){const a=k/24*2*Math.PI;eye.push([267+10.4*Math.cos(a),364+9.4*Math.sin(a)]);}
    rib(eye,2.85,.19,1.28);
    // A surviving vitreous boss sits below its protective rim. The dark
    // central pit is cut towards the whale and is visible above the jawline.
    const eyeRows=[],eyeTones=[];
    for(const [r,h,t] of [[1,-.027,.45],[.83,.035,.72],[.49,.15,1.11],[.26,.19,.58],[.08,.16,.41]]){
      const row=[],shades=[];
      for(let k=0;k<=20;k++){
        const a=k*Math.PI/10;
        row.push(surfacePoint(267+7.7*r*Math.cos(a)+1.2*(1-r),364-7.1*r*Math.sin(a)-(1-r),h));
        shades.push(tint([.136,.146,.14],t*(.89+.11*Math.sin(a))));
      }
      eyeRows.push(row);eyeTones.push(shades);
    }
    mesh.grid(eyeRows,eyeTones,mat,true);
    for(let k=0;k<3;k++){
      const s=1-.20*k;
      rib([[196,406],[214,394],[230,388],[241,393],[248,404],[244,416],[231,422],[210,416]].map(([a,b])=>[231+(a-231)*s,405+(b-405)*s]),2.3,.125,1.05);
    }
    rib([[152,551],[166,519],[190,484],[218,452],[239,437]],3.5,.14);
    rib([[172,584],[188,574],[211,571],[240,576],[280,590],[303,598]],3.3,.17);
    rib([[258,645],[271,630],[289,620],[306,613]],2.9,.12);
    for(const path of [
      [[64,388],[81,408],[102,424],[108,439],[111,464]],[[86,366],[92,387],[102,414],[105,426]],
      [[114,356],[112,384],[109,410],[105,426]],[[139,369],[130,394],[118,410],[105,426]],
      [[53,436],[77,427],[92,426],[105,426]],[[113,491],[125,478],[148,463],[161,453]],
      [[369,313],[382,333],[391,349],[382,366],[367,392]],[[399,282],[397,310],[396,332],[391,350]],
      [[432,270],[421,296],[407,324],[392,350]],[[454,284],[442,306],[418,329],[393,350]],
      [[468,310],[439,325],[418,337],[393,350]],[[466,350],[439,348],[414,349],[393,352]],
      [[269,453],[297,448],[322,439],[342,431],[352,417]]]) rib(path,2.1,.108,1.03);
  }
  return mesh.build();
}

function buildCoastalPines(I,site) {
  const edge=[];
  const B=new WoodlandMesh(), r=mulberry32(6831), bark=[.112,.085,.062];
  // Two-metre cells store the actual shore and crown elevations for mist lighting.
  const size=PINE_HEIGHT_WIDTH/2, heights=new Uint8Array(size*size*2);
  for(let z=0;z<size;z++) for(let x=0;x<size;x++){
    const terrain=islHeightJ(I,2*x+1-size,2*z+1-size);
    heights[2*(z*size+x)]=Math.round(clamp(terrain*4,0,255));
  }
  // Crossed sprays meet at a branchlet. Each has its own fringe, lit crown
  // and darker interior, with depth shared by the terrain and the trees.
  function spray(x,y,z,width,height,bearing,near=false,rand=r) {
    const peak=Math.round(clamp((y+height)*4,0,255)), rad=width+.8;
    for(let row=Math.max(0,Math.floor((z+size-rad)/2));row<size && 2*row+1-size<z+rad;row++){
      for(let col=Math.max(0,Math.floor((x+size-rad)/2));col<size && 2*col+1-size<x+rad;col++){
        if((2*col+1-size-x)**2+(2*row+1-size-z)**2>rad*rad) continue;
        const i=2*(row*size+col)+1; heights[i]=Math.max(heights[i],peak);
      }
    }
    for(let plane=0;plane<3;plane++){
      const a=bearing+plane*Math.PI/3, c=Math.cos(a), sn=Math.sin(a), seed=rand()+(near?2:0);
      const dx=c*width, dz=sn*width, lift=(rand()-.5)*height*.44;
      const at=(side,t)=>[x+side*dx+.22*t*width,y+t*height+side*lift,z+side*dz];
      const p=[at(-1,-1),at(1,-1),at(1,1),at(-1,1)];
      const uv=[[0,0,seed],[1,0,seed],[1,1,seed],[0,1,seed]];
      const left=norm3([-c,.54,-sn]),right=norm3([c,.58,sn]), up=[.08,.98,.15];
      B.tri(p[0],p[1],p[2],[uv[0],uv[1],uv[2]],coastMaterial.pineNeedles,[left,right,up]);
      B.tri(p[0],p[2],p[3],[uv[0],uv[2],uv[3]],coastMaterial.pineNeedles,[left,up,up]);
    }
  }
  // Keep the actual roots and twig sockets of the first row. On landing
  // the fine canopy grows from those same points, in clearing coordinates.
  function pine(x,y,z,h,rand){
    const first=B.count;
    const lean=h*(.27+.25*rand()), kink=(rand()-.5)*h*.24;
    const at=site?.local(I.x+x,I.z+z);
    const near=at && Math.hypot(at.u,at.v)<17 ? {...at,h,baseY:y,sprigs:[]} : null;
    if(near)edge.push(near);
    const material=near ? coastMaterial.pineBark : 7;
    const fork=[x+.17*lean,y+.42*h,z+kink], tip=[x+lean,y+.94*h,z+.41*kink];
    B.crowns.push(tip[0],tip[1],tip[2],h*.43);
    // Share trunk rings across the bend. Flare the foot and swell the
    // collar where the first limb joins, without a gap between cylinders.
    if(near){
      const rings=[], colours=[];
      for(const [t,radius] of [[0,.062],[.16,.041],[.34,.036],[.53,.033],[.76,.031],[.9,.029],[1,.033],[1.08,.029],[1.21,.024],[1.4,.019],[1.75,.013],[2,.007]]){
        const base=t<=1?[x,y,z]:fork, end=t<=1?fork:tip;
        const p=mix3(base,end,t<=1?t:t-1), row=[],tints=[];
        for(let i=0;i<=13;i++){
          const a=i*TAU/13,rad=h*radius*(1+.072*Math.sin(5*a+t)+.054*Math.cos(3*a));
          row.push([p[0]+rad*Math.cos(a),p[1],p[2]+rad*Math.sin(a)]);
          tints.push(scale3(bark,.66+.24*Math.cos(a*6)));
        }
        rings.push(row);colours.push(tints);
      }
      B.grid(rings,colours,material,false);
    }else{
      B.cyl([x,y,z],fork,.039*h,.027*h,6,bark,material);
      B.cyl(fork,tip,.028*h,.008*h,5,bark,material);
    }
    const phase=rand()*TAU;
    for(let tier=0;tier<5;tier++){
      const t=.03+tier*.226, arm=phase+tier*2.41+.36*rand();
      const root=[lerp(fork[0],tip[0],t),lerp(fork[1],tip[1],t),lerp(fork[2],tip[2],t)];
      const range=h*(.40-.060*tier)*(.85+.36*rand()), ax=.68+Math.cos(arm), az=.86*Math.sin(arm);
      const elbow=[root[0]+.53*range*ax,root[1]+.03*h,root[2]+.53*range*az];
      if(near){
        const joint=mix3(root,elbow,.26);
        B.cyl(root,joint,.027*h,.015*h,8,bark,material,true);
        B.cyl(mix3(root,joint,.83),mix3(root,elbow,1.04),.016*h,.009*h,7,bark,material,true);
      }else B.cyl(root,elbow,.018*h,.009*h,5,bark,material);
      for(let j=0;j<4;j++){
        const across=(j-1.5)*.42, x1=elbow[0]+range*(.45*ax-across*az), z1=elbow[2]+range*(.45*az+across*ax);
        const y1=elbow[1]+h*(.05+.04*rand()+.035*(j%2)), w=h*(.165+.065*rand());
        B.cyl(elbow,[x1,y1,z1],.0085*h,.002*h,4,bark,material);
        const width=w*(1.23-.055*tier), height=w*(.46+.2*rand());
        if(near){
          const p=site.local(I.x+x1,I.z+z1);
          near.sprigs.push({u:p.u,v:p.v,y:y1,width,height});
        }
        spray(x1,y1+.13*w,z1,width,height,arm+j*.69,!!near,rand);
      }
    }
    B.rooted(first,y);
  }
  // The oldest trees stand just below the crest. Front ranks are shorter,
  // overlapped stands descending diagonally toward the eastern beach.
  for(const [cx,cz,spread,count,scale] of [[-28,20,20,14,.90],[6,12,21,15,.80],[35,2,22,15,.68],[-19,45,23,19,.57],[19,42,15,14,.48],[6,-24,17,9,.66],[-15,-9,16,17,.64]]){
    for(let i=0;i<count;i++){
      const a=r()*TAU, radial=Math.sqrt(r())*spread;
      const x=cx+radial*Math.cos(a), z=cz+radial*Math.sin(a), y=islHeightJ(I,x,z)-.44;
      if(y<1.45) continue;
      pine(x,y,z,(4.7+5.8*r()**1.6)*scale,r);
    }
  }
  // Leave the whole walking rectangle free. A separate seed keeps the
  // island's original crowns, scrub and stone ledges in their old places.
  const fringe=mulberry32(21971);
  if(site)for(const [u,v,h] of [[-10.8,.6,4.1],[-7.2,9.3,6],[.8,9.8,5.4],[5.1,8.6,4.2],[10.7,2.9,5.3]]){
    const p=site.world(u,v);
    pine(Globe.dx(p.x-I.x),site.ground(u,v)-.35,p.z-I.z,h,fringe);
  }
  // Dwarf pine and heather grow in low mounds between the stands. Each mound
  // rises on its own feet: a taller centre spray ringed by upright sprays, so
  // it keeps its volume and shades itself when seen from the clearing.
  function shrub(xx,zz,y,size,rand){
    const tall=size*(.24+.14*rand()), ring=2+Math.floor(3*rand()), turn=rand()*TAU;
    const first=B.count;
    spray(xx,y+.72*tall,zz,.95*tall,.85*tall,turn,false,rand);
    for(let k=0;k<ring;k++){
      const b=turn+k*TAU/ring+.4*(rand()-.5), reach=tall*(.55+.25*rand()), h=tall*(.55+.2*rand());
      const sx=xx+reach*Math.cos(b), sz=zz+reach*Math.sin(b);
      spray(sx,islHeightJ(I,sx,sz)+.75*h,sz,1.05*h,.8*h,b+Math.PI/2,false,rand);
    }
    B.rooted(first,y,0);
  }
  for(let patch=0;patch<100;patch++){
    const a=r()*TAU, radius=I.R*(.30+.65*r())*islShapeJ(I,a), x=radius*Math.cos(a),z=radius*Math.sin(a);
    const size=.82+1.8*r();
    for(let j=0;j<7;j++){
      const xx=x+size*(r()-.5)*4.9, zz=z+size*(r()-.5)*3.4, y=islHeightJ(I,xx,zz);
      if(y<=2.75) continue;
      shrub(xx,zz,y,size,r);
    }
  }
  // Shelter beneath the first trees carries the same low heather down
  // to the clearing. Leave the walking strip and its detailed plants free.
  for(const tree of edge){
    for(let i=0;i<7;i++){
      const a=fringe()*TAU, reach=.45+fringe()*2.1;
      const u=tree.u+reach*Math.cos(a),v=tree.v+reach*Math.sin(a);
      if(Math.abs(u)<11 && v<9)continue;
      const p=site.world(u,v), y=site.ground(u,v);
      if(y>1.6)shrub(Globe.dx(p.x-I.x),p.z-I.z,y,.8+fringe()*1.5,fringe);
    }
  }
  // Jointed rock shelves emerge from the same surveyed slope under every
  // edge. Their low landward ends disappear into the shingle and heather.
  for(const [x,z,length] of [[-34,43,21],[2,57,27],[34,36,23],[40,18,13],[-10,21,22],[-51,8,18],[7,-13,16]]){
    for(let block=0;block<15;block++){
      const run=(r()-.5)*length, cx=x+run,cz=z+.41*run+5.2*(r()-.5);
      const foot=islHeightJ(I,cx,cz);
      if(foot<.75) continue;
      const width=.65+2.75*r(), height=.21+.16*width, rim=[], brow=[];
      const light=.77+.36*r(), top=scale3([.31,.306,.26],light), side=scale3(top,.71);
      for(let k=0;k<12;k++){
        const a=k/12*TAU, u=width*(.72+.27*r())*Math.cos(a),v=width*(.39+.07*r())*Math.sin(a);
        const dx=u-.38*v,dz=.38*u+v, px=cx+dx,pz=cz+dz;
        rim.push([px,islHeightJ(I,px,pz)-.38,pz]);
        const bx=cx+.80*dx,bz=cz+.80*dz;
        // A broken slab has a dipping upper face; its uphill edge is buried.
        brow.push([bx,foot+height*(.68+.17*r())+.11*u-.16*v,bz]);
      }
      const cap=[cx,foot+.77*height,cz];
      for(let k=0;k<12;k++){
        const j=(k+1)%12;
        B.quad(rim[k],brow[k],brow[j],rim[j],side,8);
        B.tri(brow[j],brow[k],cap,top,8);
      }
    }
  }
  I.mistHeights=makeTexture({label:sceneLabels['pine-mist-height'],size:[size,size],format:'rg8unorm'});
  writeTexture(I.mistHeights,heights,[size,size]);
  const mesh=B.build();
  mesh.edge=edge;
  return mesh;
}

export {
  addCliffFall, addQuayArmour, addShoreBoulder, addShoreOilBurner, addShorePennant, addShoreRocks, buildCapeScenery,
  buildCoastalPines, buildDagonTablet, buildHarbourWorks, buildLighthouse, buildLighthouseRuin, buildReefRemains,
  buildStoneArch, buildWhale, collisionPiers, harbourContact, harbourModel, harbourWorks,
  homeBayPier, lighthouseLensY, placeShoreRocks
};
