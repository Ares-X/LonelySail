import { BoxGeometry, CylinderGeometry, LatheGeometry, Vector2 } from 'three';
import { clamp, lerp, smooth } from '../../core/math.js';
import { vesselMaterial } from '../materials.js';
import { bothSides, finished, loft } from './carving.js';
import { addBoard, boardCut, buttedStations, chance, charred, grown, sawn, wander } from './aged-timber.js';
import { runPlank } from './planking.js';
import { bevelledBeam, shapedTimber } from './timber.js';
import { addGeometry } from './to-mesh.js';

const white=[1,1,1];
const {agedDeck,agedTimber,agedBronze,rustedIron}=vesselMaterial;
/** Charred oak, the timber she was built of. At newness 1 it is what the sea has put back in its place, and that is no longer wood. */
export const oak=newness=>grown(charred,newness);
export const regrown=oak(.98);
/** Bronze keeps its history too: [rubbed bright, verdigris, 0]. */
export const bronze=(bright,green)=>[bright,green,0];
export const iron=[.050,.036,.027];
export const quarterdeck=4.45, forecastle=.73;
export const breakAt=7.5;

// Strakes from the garboard to the sheer, as shares of the moulded girth. The gunports sit between .80 and .94.
const levels=[0,.13,.25,.35,.44,.52,.59,.648,.70,.75,.80,.8467,.8933,.94,1];
const ports=[-5.75,-3.6,.1,2.2,4.3,10.3], port={reach:.31,sill:.80,head:.94};
const plank=[[-.03,0],[.002,0],[.015,.07],[.019,.5],[.015,.93],[.002,1],[-.03,1]];
const sunken=[[-.03,0],[.008,0],[.008,1],[-.03,1]];
const wale=[[-.004,0],[.050,.06],[.072,.30],[.072,.70],[.050,.94],[-.004,1]];
const bead=[[0,0],[.020,.10],[.030,.5],[.020,.90],[0,1]];
const inner=[[-.115,0],[-.03,0],[-.002,0],[.012,.08],[.012,.92],[-.002,1],[-.03,1],[-.115,1]];
const cap=[[-.15,0],[.045,0],[.058,.35],[.040,.92],[.015,1],[-.125,1],[-.15,.7]];
const board=[[-.5,-.03],[.5,-.03],[.5,-.012],[.47,0],[-.47,0],[-.5,-.012]];

/** Height of the solid bulwark above the sheer. */
export const wall=z=>.51+1.63*(1-smooth(-8.9,-3.9,z))+.81*smooth(5.1,7.9,z);
/** A point on the topsides h metres above the sheer: they lean back inboard. */
export const topside=(hull,z,h,out=0)=>[Math.max(0,hull.halfBeam(z)-.12*Math.max(0,h))+out,hull.deck(z)+h,z];

function strakes(mesh,hull,half,side) {
  const fine=z=>smooth(0,.9,hull.halfBeam(z));
  for(let band=0;band<levels.length-1;band++){
    const pierced=levels[band]>port.sill-.001 && levels[band+1]<port.head+.001, deep=band<4;
    const jog=.9*wander(band*2.7,side+3);
    const joints=pierced?ports.flatMap(z=>[z-port.reach,z+port.reach]):band%2?[-8.1+jog,-2.6+jog,3.4+jog,8.6]:[-5.3+jog,.6-jog,6.2+jog];
    const cuts=[-half,...joints,half-.01];
    for(let k=0;k<cuts.length-1;k++){
      if(pierced && k%2)continue;
      const seed=13*(band*7+k)+(band*5+k*4+(side>0?7:0))%13+(side>0?1300:0);
      // A few boards are not hers any more. They came back overnight, darker and closer than any oak.
      const back=band>5 && chance(seed*.83+2)>.90, sprung=.004*wander(seed*.37,5);
      const tar=clamp((deep?1:.93-.02*(band-4))+.16*wander(seed*.71,2),0,1), stock=back?regrown:oak(.05+.32*chance(seed));
      runPlank(mesh,deep?sunken:plank,{from:cuts[k],to:cuts[k+1],side:1,seed,spacing:deep?.95:.56,butts:[k>0,k<cuts.length-2]},(offset,f,z)=>{
        const s=lerp(levels[band],levels[band+1],f), corner=f===0||f===1?.75:0;
        const ridge=back&&offset>.01?.010*Math.sin(z*17+3*wander(z*2,seed)):0;
        const point=hull.section(0,z,s,1,(offset+(offset>0?sprung+.005*wander(z*.9,seed+2)+ridge:0))*fine(z));
        const knocked=.34*smooth(.05,.7,wander(z*.55,seed+4))+.30*smooth(6,12,z)*smooth(8,13,band);
        return {point,history:[back?.10:tar,knocked*(1-corner)-corner,stock]};
      });
    }
  }
  // Heavy wales, and over two of them what is left of a bronze moulding that once ran from stem to stern.
  for(const [level,girth] of [[.625,.040],[.775,.036],[.965,.040]])for(const [k,[from,to]] of [[-half,-3+2*side],[-3+2*side,5-side],[5-side,half-.05]].entries()){
    const seed=2100+k*17+Math.round(level*400)+(side>0?52:0);
    runPlank(mesh,wale,{from,to,side:1,seed,spacing:.36,butts:[k>0,k<2]},(proud,f,z)=>{
      const nose=smooth(.04,.07,proud), bite=nose*(.026*smooth(.2,.9,wander(z*1.3,seed))+.006*wander(z*5.1,seed+1));
      return {point:hull.section(0,z,level+(f-.5)*girth,1,(proud-bite)*fine(z)),
        history:[.88-.45*nose,nose*(.38+.4*wander(z*1.1,seed+3))-(f<.05||f>.95?.7:0),oak(.12)]};
    });
  }
  for(const [level,girth] of [[.803,.011],[.990,.014]])for(let z=-half+.02,k=0;z<half-.2;k++){
    const to=Math.min(half-.06,z+2.4+1.6*chance(k*3.1+level*90+side)), lost=chance(k*7.7+level*50+side)>.70;
    if(!lost)runPlank(mesh,bead,{from:z,to,side:1,seed:k,spacing:.4,butts:[true,true]},(offset,f,at)=>({
      point:hull.section(0,at,level+(f-.5)*girth,1,.020+offset*(1+.12*wander(at*4,k))),history:bronze(.45+.5*wander(at*1.7,k+side),.35+.5*wander(at*.9,k+4))}),agedBronze);
    z=to+.012;
  }
}

function gunports(mesh,hull,side) {
  for(const [i,z] of ports.entries()){
    const at=(dz,level,out)=>hull.section(0,z+dz,level,1,out), reach=port.reach;
    // Four timbers line the opening; beyond them there is only the dark of the gun deck.
    const lip=[[-reach,port.sill],[reach,port.sill],[reach,port.head],[-reach,port.head]];
    for(let k=0;k<4;k++){
      const [a,b]=[lip[k],lip[(k+1)%4]];
      mesh.quad(at(...a,.01),at(...b,.01),at(...b,-.34),at(...a,-.34),[.014,.012,.011],0);
      const out=k%2?[.045*(k===1?1:-1),0]:[0,.010*(k===0?-1:1)];
      const corner=(p,far,proud)=>at(p[0]+(far?out[0]*1.6:0)+(k%2?0:Math.sign(p[0])*(far?.07:0)),p[1]+(far?out[1]*1.6:0),proud);
      const strip=shapedTimber({section:[[0,-.02],[1,-.02],[1,.050],[0,.062]],steps:1,frame:(far,proud,t)=>{
        const p=[lerp(b[0],a[0],t),lerp(b[1],a[1],t)];
        return {point:corner(p,far>.5,proud),tint:[.55,proud<0?-.6:.35,oak(.2)],cut:boardCut(2400+i*20+k*3+(side>0?90:0),t*.65,far,proud)};
      }});
      addGeometry(mesh,strip,white,agedTimber);
    }
    mesh.quad(at(-reach,port.sill,-.33),at(reach,port.sill,-.33),at(reach,port.head,-.33),at(-reach,port.head,-.33),[.006,.005,.005],0);
    const mid=at(0,.866,0), gun=new LatheGeometry([[.001,-.30],[.105,-.30],[.098,-.05],[.110,.02],[.118,.05],[.110,.085],[.070,.090],[.062,.02],[.001,.02]].map(([r,y])=>new Vector2(r,y)),12);
    addGeometry(mesh,gun.rotateZ(-Math.PI/2).rotateY(Math.atan((hull.halfBeam(z+.1)-hull.halfBeam(z-.1))/-.2)*-1).translate(mid[0]-.02,mid[1]-.05,z),iron,rustedIron);
    // The lids stand open on their hinges. One hangs by a single strap and one is gone altogether.
    const lost=i===(side>0?3:1), hung=i===(side>0?1:4)?.22:0;
    if(lost)continue;
    const [x,y]=at(0,port.head+.012,.04), swing=1.05+.12*chance(i+side*3)-hung;
    const lid=sawn(bevelledBeam({width:.075,height:.70,length:2*reach+.06,bevel:.010}),{seed:2600+i*17+(side>0?100:0),coat:.8,rub:.12,stock:i===2&&side<0?regrown:oak(.2)});
    addGeometry(mesh,lid.translate(0,-.36,0).rotateX(hung*1.1).rotateZ(swing).translate(x+.03,y+.02,z),white,agedTimber);
    for(const dz of [-.18,.18]){
      if(hung && dz>0)continue;
      addGeometry(mesh,new BoxGeometry(.022,.52,.055).translate(.050,-.24,dz).rotateX(hung*1.1).rotateZ(swing).translate(x+.03,y+.02,z),iron,rustedIron);
    }
  }
}

function bulwarks(mesh,hull,half,side) {
  const from=-9.35, to=half-.02;
  for(const [band,[lo,hi]] of [[0,.34],[.34,.67],[.67,1]].entries()){
    const jog=.8*wander(band*3.1,side+8), cuts=[from,-4.6+jog,.4-jog,5.0+jog,9.6-jog,to];
    for(let k=0;k<cuts.length-1;k++){
      const seed=2800+13*(band*6+k)+(band*5+k*3)%13+(side>0?200:0), back=chance(seed*.47)>.92;
      runPlank(mesh,inner,{from:cuts[k],to:cuts[k+1],side:1,seed,spacing:.60,butts:[k>0,k<4]},(offset,f,z)=>{
        const inboard=offset<-.05, h=wall(z), thin=smooth(0,.5,hull.halfBeam(z)-.12*h);
        const point=topside(hull,z,lerp(-.02,h,lerp(lo,hi,f)),offset*(offset<0?thin:1));
        const edge=f===0||f===1?.6:0;
        return {point,history:[back?.1:inboard?.55:.90+.12*wander(z*.7,seed+1),(.28*smooth(.1,.8,wander(z*.8,seed+5))-(inboard?.25*(1-f):0))*(1-edge)-edge,back?regrown:oak(.06+.3*chance(seed))]};
      });
    }
  }
  const h=z=>wall(z);
  for(const [k,[a,b]] of [[from,-2.2+side],[-2.2+side,5.2],[5.2,half+.02]].entries())runPlank(mesh,cap,{from:a,to:b,side:1,seed:3100+13*k+(side>0?39:0),spacing:.34,butts:[k>0,k<2]},(offset,rise,at)=>{
    const z=Math.min(at,half-.004), [x,y]=topside(hull,z,h(z)), bite=offset>.03?.022*Math.max(0,wander(z*2.3,3+side)):0;
    return {point:[Math.max(0,x+(offset<0?offset*Math.min(1,x/.3):offset)-bite),y-.01+.085*rise,at],history:[.45,rise<.1?-.6:.28+.4*smooth(.1,.8,wander(z*.9,40+k)),oak(.2)],across:clamp((offset+.15)/.21,0,1)};
  });
  // Hand rail above it, on turned stanchions. Every so often a timber head stands through, to belay to.
  const lift=.40, rail=z=>topside(hull,z,h(z)+lift,-.055);
  const line=Array.from({length:44},(_,i)=>lerp(from+.05,half-.75,i/43));
  loft(mesh,line.map((z,i)=>[...rail(z),.050+.004*wander(i*.9,2),.040]),{sides:8,steps:1,material:agedTimber,tint:()=>[.35,.5,oak(.2)]});
  cutAlong(mesh,line.length,8,3200);
  const turned=[[.030,0],[.044,.02],[.044,.05],[.026,.075],[.040,.16],[.046,.20],[.028,.29],[.022,.33],[.034,.355],[.034,.375],[.026,.40]].map(([r,y])=>new Vector2(r,y));
  for(let z=from+.35,k=0;z<half-1.0;z+=.52,k++){
    const [x,y]=topside(hull,z,h(z),-.055);
    if(k%5===2){
      const w=.085;
      const post=sawn(bevelledBeam({width:2*w,height:lift+.42,length:2*w,bevel:.022}),{seed:3300+k*7+(side>0?3:0),grain:'y',coat:.5,rub:.15,stock:oak(.2)});
      addGeometry(mesh,post.rotateZ(.05).translate(x,y+.22+.06,z),white,agedTimber);
      addBoard(mesh,[x-.12,y+.44+.26,z-.12],[x+.10,y+.44+.33,z+.12],{seed:3350+k,grain:'x',coat:.4,rub:.35,stock:oak(.3),bevel:.02});
    }else if(chance(k*3.7+side)>.06){
      const post=sawn(new LatheGeometry(turned,8),{seed:3400+k*5,grain:'y',coat:.55,rub:.1,stock:oak(chance(k+.3)>.9?.98:.2)});
      addGeometry(mesh,post.rotateZ(.03*wander(k*1.3,side)).translate(x,y+.06,z),white,agedTimber);
    }
  }
}
// A loft in timber still needs its cut, for the grain to follow it.
function cutAlong(mesh,rings,sides,seed) {
  const count=(rings-1)*sides*6+2*sides*3;
  mesh.cut||=[];
  const first=mesh.count-count;
  while(mesh.cut.length<2*first)mesh.cut.push(0);
  for(let i=first;i<mesh.count;i++){ const [x,y,z]=mesh.p.slice(3*i,3*i+3); mesh.cut.push(z,seed+.5+.35*Math.sin(9*(x+y))); }
}

/** Lay a deck of long planks. beam(z) is its half-width, level(z) its walking surface; walked(x,z) how much it has been trodden, 0-1. */
export function layDeck(mesh,{from,to,beam,level,walked,lanes,seed:first,spacing=.75}) {
  const width=2/lanes, long=to-from;
  for(let i=0;i<lanes;i++){
    const mid=-1+width*(i+.5), jog=.10*wander(i*1.9,71+first);
    const cuts=long<5?[from,to]:[from,...(i%3===0?[.34+jog,.70+jog]:i%3===1?[.20+jog,.55+jog,.86+.4*jog]:[.45+jog,.78+jog]).map(f=>from+long*f),to];
    for(let k=0;k<cuts.length-1;k++){
      const seed=first+13*(4*i+k)+(i*6+k*5)%13, back=chance(seed*.61)>.955, stock=back?regrown:oak(.05+.36*chance(seed));
      const start=cuts[k], knots=buttedStations(cuts[k+1]-start,spacing), last=knots.length-1;
      addGeometry(mesh,shapedTimber({section:board,steps:last,frame:(across,depth,t)=>{
        const n=Math.round(t*last), z=lerp(start,cuts[k+1],knots[n]), seam=depth<-.01, sunk=n===0||n===last;
        const x=(mid+across*width)*beam(z), tread=walked(x,z)*(.75+.25*wander(z*.9,i*.4+9));
        const damp=smooth(.74,.99,Math.abs(mid))*(.40+.16*wander(z*1.7,i));
        return {point:[x,level(z)+depth-(sunk&&!seam?.006:0),z],tint:[seam?.9:back?.05:.16+.1*wander(z*.6,seed),seam?-.65:sunk?-.6:tread-damp,stock],cut:boardCut(seed,z,across+.5,depth)};
      }}),white,agedDeck);
    }
  }
}

function decks(mesh,hull) {
  const inside=z=>hull.halfBeam(z)*.985;
  // The watch goes round the boat on both sides and gathers by the mainmast and the companion ladders.
  layDeck(mesh,{from:-9.0,to:breakAt+.05,beam:inside,level:hull.deckSurface,lanes:20,seed:4000,
    walked:(x,z)=>1-smooth(.25,1.05,Math.abs(Math.abs(x)-1.75))*smooth(-3.2,-.4,z)-.55*smooth(5.6,7.2,z)});
  const raised=z=>hull.deck(z)+forecastle;
  layDeck(mesh,{from:breakAt-.06,to:12.35,beam:z=>topside(hull,z,forecastle,-.10)[0],level:raised,lanes:15,seed:5200,spacing:.55,walked:(x,z)=>.7-.5*smooth(9,11.5,z)});
  // The break of the forecastle: a beam on edge, boards behind it, and two doors to the lockers under the deck.
  const front=hull.halfBeam(breakAt)-.05, low=hull.deck(breakAt)-.02;
  addBoard(mesh,[-front,low+forecastle-.13,breakAt-.09],[front,low+forecastle+.045,breakAt+.03],{seed:5700,grain:'x',coat:.4,rub:.4,stock:oak(.2),bevel:.02});
  for(let i=0;i<16;i++){
    const x=lerp(-front,front,i/16);
    addBoard(mesh,[x+.004,low,breakAt-.03+.006*(i%2)],[lerp(-front,front,(i+1)/16)-.004,low+forecastle-.12,breakAt+.03],{seed:5710+i*4,grain:'y',coat:.6,rub:.08,stock:i===5?regrown:oak(.25*chance(i))});
  }
  for(let i=0;i<3;i++)for(const side of [-1,1])addBoard(mesh,[side*1.35-.42,low+.03+i*.235,breakAt-.72+i*.22],[side*1.35+.42,low+.10+i*.235,breakAt-.44+i*.22],{seed:5800+i*9+side,grain:'x',coat:.15,rub:.6,stock:oak(.2),bevel:.012,skew:.008*side});
  // Gratings let light and rain down to the gun deck.
  for(const [z,x,reach] of [[-3.15,.90,.72],[5.75,.74,.56]]){
    const y=hull.deckSurface(z), seed=5900+Math.round(z*20);
    mesh.box(-x,y-.02,z-reach,x,y+.05,z+reach,[.006,.005,.005],0);
    for(const side of [-1,1]){
      addBoard(mesh,[side*x-.075,y,z-reach-.11],[side*x+.075,y+.24,z+reach+.11],{seed:seed+side,grain:'z',coat:.45,rub:.40,stock:oak(.2),bevel:.02});
      addBoard(mesh,[-x+.07,y,z+side*(reach+.03)-.075],[x-.07,y+.235,z+side*(reach+.03)+.075],{seed:seed+7+side,grain:'x',coat:.45,rub:.40,stock:oak(.2),bevel:.02});
    }
    const bars=Math.round(2*x/.17), slats=Math.round(2*reach/.17);
    for(let i=1;i<bars;i++)addBoard(mesh,[lerp(-x,x,i/bars)-.030,y+.13,z-reach],[lerp(-x,x,i/bars)+.030,y+.185,z+reach],{seed:seed+20+i*3,grain:'z',coat:.2,rub:.35,stock:oak(.2)});
    for(let i=1;i<slats;i++)addBoard(mesh,[-x,y+.145,lerp(z-reach,z+reach,i/slats)-.030],[x,y+.196,lerp(z-reach,z+reach,i/slats)+.030],{seed:seed+80+i*3,grain:'x',coat:.2,rub:.4,stock:oak(i===3?.98:.2)});
  }
}

function boarding(mesh,hull,side) {
  for(let i=0;i<8;i++){
    const level=lerp(.715,.995,i/8), [x,y]=hull.section(0,1.15,level,1,.02);
    if(i===5&&side<0)continue;
    addBoard(mesh,[x-.02,y-.03,.86],[x+.115,y+.030,1.44],{seed:6100+i*5+side,grain:'z',coat:.4,rub:.45,stock:oak(.2),bevel:.012,skew:.02*wander(i*1.7,side),about:'x'});
  }
  // Scuppers have streaked the side below them for longer than anyone has been alive.
  for(const z of [-6.6,-2.1,1.9,6.1]){
    const [x,y]=hull.section(0,z,.985,1,.03);
    addGeometry(mesh,finished(new CylinderGeometry(.055,.060,.12,9,1,true).rotateZ(Math.PI/2).translate(x+.03,y,z),bronze(.2,.95)),white,agedBronze);
  }
}

/** The Evernight's shell, ports, bulwarks and decks, from the wing transom to the stem. */
export function buildEvernightHull(mesh,hull,{length}) {
  const half=length/2;
  bothSides(mesh,(part,side)=>{
    strakes(part,hull,half,side);
    gunports(part,hull,side);
    bulwarks(part,hull,half,side);
    boarding(part,hull,side);
  });
  decks(mesh,hull);
}
