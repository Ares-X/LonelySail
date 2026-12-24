import { M4, TAU, add3, clamp, cross3, mix3, norm3, scale3 } from '../core/math.js';
import { draw, setU } from '../render/gpu.js';
import { Ledger } from '../voyage/aboard.js';
import { MeshBuilder } from './geometry.js';
import { vesselMaterial } from './materials.js';
import { MeshGeometry } from './mesh-geometry.js';
import { addBoard, addSpar, grown, hardwood, pine } from './parts/aged-timber.js';

// Things found along a tide line, in metres, resting on y = 0. The beach lays one on its sand and the ship keeps them all
// in a shallow tray in front of the cabin seat, from the same geometry.
const hemp=[.34,.235,.12], shell=[.62,.44,.27], pale=[.70,.58,.41], rust=[.46,.20,.09], glass=[.10,.40,.31], brown=[.22,.105,.03];

// The finds in the order of their places in the tray (camping/strandings.js).
const keepsakes=['whelk','float','bottle','boat','coral','stone','nautilus','bone'];

// A profile of [height, radius] turned about the upright axis, then carried to where it lies.
function turned(b,profile,colour,material=0,place=p=>p,sides=20) {
  const rings=Array.from({length:sides+1},(_,i)=>{
    const a=TAU*i/sides;
    return profile.map(([y,r])=>place([r*Math.cos(a),y,r*Math.sin(a)]));
  });
  b.grid(rings,rings.map((_,i)=>profile.map((__,j)=>typeof colour==='function' ? colour(j/(profile.length-1),i/sides) : colour)),material,false);
}
function twine(b,points,radius) { for (let i=1;i<points.length;i++) b.cyl(points[i-1],points[i],radius,radius,5,hemp,0); }
// The tube of a shell winds out from its point, growing by the same share with every turn.
function wound(b,{turns,grow,size,width,drop,colour,place,fine=18}) {
  const steps=Math.round(turns*fine), sides=fine>18 ? 18 : 12, rows=[], tints=[];
  for (let i=0;i<=steps;i++) {
    const a=TAU*turns*i/steps, k=size*Math.exp(grow*(a-TAU*turns)), out=[Math.cos(a),0,Math.sin(a)], centre=[k*out[0],-drop*k,k*out[2]];
    const row=[], tint=[];
    for (let j=0;j<=sides;j++) {
      const s=TAU*j/sides, r=k*width*(1+.05*Math.sin(5*s));
      row.push(place(add3(centre,add3(scale3(out,r*Math.cos(s)),[0,r*1.12*Math.sin(s),0])))); tint.push(colour(i/steps,s,a));
    }
    rows.push(row); tints.push(tint);
  }
  b.grid(rows,tints,0,true);
}

const shapes={
  // Lying on its mouth, the spire to one side.
  whelk(b) {
    wound(b,{turns:4.6,grow:.105,size:.026,width:.86,drop:2.1,
      colour:(t,s,a)=>scale3(mix3(shell,rust,.35*clamp(Math.sin(3*s+a*.3),0,1)),.74+.26*Math.cos(2*s)*.4+.2*t),
      place:([x,y,z])=>[-y*.92-.052,.029+x*.88,z*.88]});
    b.cyl([-.006,.020,.004],[.044,.010,.010],.0145,.0035,10,scale3(shell,.92),0,true);
  },
  float(b) {
    const r=.055, ball=Array.from({length:15},(_,j)=>{const a=Math.PI*(j/14-.5);return [r+r*Math.sin(a),Math.max(.0003,r*Math.cos(a))];});
    turned(b,ball,(t,s)=>scale3(glass,.74+.4*t+.10*Math.sin(TAU*s)),vesselMaterial.parcelGlass,p=>p,26);
    const at=(a,t)=>{const l=Math.PI*(t-.5);return [1.025*r*Math.cos(l)*Math.cos(a),r+1.025*r*Math.sin(l),1.025*r*Math.cos(l)*Math.sin(a)];};
    for (let i=0;i<5;i++) for (const twist of [-1,1]) twine(b,Array.from({length:13},(_,k)=>at(TAU*i/5+twist*1.25*(k/12-.5),.08+.84*k/12)),.0021);
    twine(b,Array.from({length:17},(_,i)=>at(TAU*i/16,.91)),.003);
  },
  // Short, thick and scoured dull, with the cork still in it.
  bottle(b) {
    const lie=([x,y,z])=>[y-.068,.0305+x,z];
    turned(b,[[.004,.001],[0,.024],[.004,.030],[.082,.0305],[.096,.024],[.106,.013],[.126,.0115],[.127,.015],[.136,.015],[.137,.010]],
      (t,s)=>scale3(brown,.8+.5*t+.12*Math.sin(TAU*s*3)),vesselMaterial.parcelGlass,lie,22);
    turned(b,[[.132,.0095],[.146,.0105],[.147,.001]],[.42,.27,.13],0,lie,12);
  },
  // Someone's knife made it. The mast has gone and most of the red.
  boat(b) {
    const stations=[[-.070,.018,.010],[-.045,.027,.003],[0,.031,0],[.035,.024,.003],[.062,.010,.012],[.074,.002,.022]];
    const wood=[.43,.30,.18], paint=[.36,.10,.06], skin=stations.map(([x,w,keel])=>[[x,.040+x*x*2,-w],[x,.024,-w*.93],[x,keel+.004,-w*.45],[x,keel,0],[x,keel+.004,w*.45],[x,.024,w*.93],[x,.040+x*x*2,w]]);
    b.grid(skin,skin.map((row,i)=>row.map((_,j)=>j===0 || j===6 ? scale3(paint,1-.5*(i%2)) : j===1 || j===5 ? mix3(paint,wood,i%2 ? .75 : .3) : scale3(wood,.72))),0,false);
    const deck=stations.map(([x,w])=>[[x,.034+x*x*2,-w*.95],[x,.034+x*x*2,w*.95]]);
    b.grid(deck,deck.map((_,i)=>[scale3(wood,.95+.1*(i%2)),wood]),0,false);
    b.quad(skin[0][0],skin[0][6],skin[0][4],skin[0][2],scale3(wood,.6),0); b.tri(skin[0][2],skin[0][4],skin[0][3],scale3(wood,.55),0);
    b.box(-.046,.034,-.013,-.018,.052,.013,scale3(wood,.8),0);
    b.cyl([.012,.032,0],[.0135,.058,.002],.0042,.0034,7,scale3(wood,.66),0,true);
  },
  coral(b) {
    const grow=(from,way,length,radius,left,seed)=>{
      const to=add3(from,scale3(way,length)), tone=scale3(pale,.84+.05*left+.05*Math.sin(seed*5));
      b.cyl(from,to,radius,radius*.8,8,tone,0,left===0);
      if (!left) return;
      const side=norm3(cross3(way,[Math.sin(seed*2.1),.2,Math.cos(seed*2.1)]));
      for (const [i,s] of [-1,1].entries()) grow(to,norm3(add3(way,add3(scale3(side,s*(.62+.2*Math.sin(seed+i))),[0,.12,0]))),length*(.74+.12*Math.sin(seed*3+i)),radius*.78,left-1,seed*1.7+i+1);
    };
    turned(b,[[0,.022],[.008,.019],[.014,.010],[.015,.001]],scale3(pale,.72),0,p=>p,11);
    for (let i=0;i<4;i++) { const a=TAU*i/4+.5; grow([.006*Math.cos(a),.008,.006*Math.sin(a)],norm3([.72*Math.cos(a),1,.72*Math.sin(a)]),.030,.0068,3,i+1.3); }
  },
  // Black, worn quite smooth, with one white vein all the way round.
  stone(b) {
    const oval=Array.from({length:21},(_,j)=>{const a=Math.PI*(j/20-.5);return [Math.sin(a),Math.max(.002,Math.cos(a))];});
    turned(b,oval,(t,s)=>{const band=Math.abs(t-.58-.03*Math.sin(TAU*s));return mix3([.60,.58,.53],scale3([.060,.064,.070],.9+.2*Math.sin(TAU*s*2)),clamp(band*30-.7,0,1));},0,
      ([x,y,z])=>[.050*(y*.94+x*.2)+.004*z,.026+.026*(x*.96-y*.12),.037*z],26);
  },
  nautilus(b) {
    wound(b,{turns:2.35,grow:.172,size:.037,width:.72,drop:0,fine:60,
      colour:(t,s,a)=>{const flame=clamp(1.6*Math.sin(a*7+1.6*Math.cos(s))-.2,0,1)*clamp(4-3.8*t,0,1)*clamp(1.2*Math.cos(s)+1,0,1);return mix3(scale3(pale,1.05),scale3(rust,.8),flame);},
      place:([x,y,z])=>[x,.028+y*.92,z]});
  },
  // The ear bone of a whale: heavy, folded over on itself like a shell.
  bone(b) {
    const rows=Array.from({length:17},(_,i)=>Array.from({length:19},(_,j)=>{
      const a=Math.PI*(i/16-.5), s=TAU*j/18, fold=1-.34*Math.exp(-(((s-1.45)/.42)**2)), r=Math.max(.001,Math.cos(a))**.8*fold;
      return [.052*Math.sin(a),.031+.031*r*Math.sin(s)*(.9+.1*Math.sin(3*a)),.036*r*Math.cos(s)+.007*Math.sin(2*a)];
    }));
    b.grid(rows,rows.map(row=>row.map((_,j)=>{const deep=Math.exp(-(((TAU*j/18-1.45)/.36)**2));return mix3([.55,.51,.44],[.20,.165,.125],.8*deep);})),0,true);
  },
  clams(b) {
    for (const [x,z,turn,size] of [[-.035,.004,.4,1],[.018,-.022,2.1,.86],[.030,.026,4,.94],[-.008,.034,5.2,.72]]) {
      const c=Math.cos(turn), s=Math.sin(turn);
      turned(b,[[0,.002],[.004,.019],[.0095,.0235],[.011,.024],[.0125,.0235],[.019,.017],[.023,.002]],t=>scale3(shell,.62+.30*Math.abs(Math.sin(t*21))+(t>.45 && t<.55 ? -.35 : 0)),0,
        ([px,y,pz])=>[x+size*(c*px*1.2-s*pz),size*y,z+size*(s*px*1.2+c*pz)],16);
    }
  }
};
export function keepsakeShape(kind) {
  const geometry=new MeshGeometry();
  shapes[kind](geometry);
  return geometry;
}

// Where the tray stands on each ship, in hull metres: forward of the seat and clear of the freight and the sheets.
// A locker or a low stand carries it; stand is that stand's height.
const LONG=.27, WIDE=.14;
const stations={sloop:{at:[.655,.786,-.675],yaw:0,stand:0}, junk:{at:[.80,1.19,-2.36],yaw:Math.PI/2,stand:.43}, corsair:{at:[-.72,2.72,-4.30],yaw:-.12,stand:.42},
  catamaran:{at:[-.16,1.50,-1.02],yaw:.08,stand:.29}, 'black-pearl':{at:[.72,4.90,-7.28],yaw:.10,stand:.45}};
const cell=i=>[(i%4-1.5)*.127,((i>>2)-.5)*.127];

// Knocked together from what was lying about, and as weathered as the boards around it.
function fittedTray({stand}) {
  const b=new MeshBuilder(), stock=grown(pine,.25), leg=grown(hardwood,.2);
  let seed=6100;
  const board=(lo,hi,grain,rub=.25)=>addBoard(b,lo,hi,{seed:seed+=20,grain,coat:.1,rub,stock,bevel:.003});
  for (const [near,far] of [[-WIDE,-.048],[-.046,.045],[.047,WIDE]]) board([-LONG,0,near],[LONG,.010,far],'x',.12);
  for (const s of [-1,1]) {
    board([-LONG-.004,0,s*WIDE-.007],[LONG+.003,.031,s*WIDE+.007],'x',.35);
    board([s*LONG-.007,0,-WIDE+.007],[s*LONG+.007,.029,WIDE-.007],'z',.35);
  }
  if (!stand) return b.build();
  for (const x of [-1,1]) {
    for (const z of [-1,1]) addSpar(b,{from:[x*(LONG-.035),0,z*(WIDE-.025)],to:[x*(LONG-.012),-stand,z*(WIDE-.004)],radius:t=>.013+.002*t,
      seed:seed+=20,finish:t=>[.05,.2-.4*t,leg],sides:9,steps:6,crook:.003});
    board([x*(LONG-.028)-.008,-.62*stand,-WIDE+.02],[x*(LONG-.028)+.008,-.62*stand+.022,WIDE-.02],'z');
  }
  board([-LONG+.02,-.62*stand,-.010],[LONG-.02,-.62*stand+.020,.010],'x');
  return b.build();
}

const trays={}, meshes={};
/** The tray comes out with the first find, and goes with the captain from ship to ship. */
export function drawKeepsakes(P,state,render) {
  const kept=Ledger.state?.camp?.kept, station=stations[state.ship.id];
  if (!kept?.length) return;
  const tray=M4.mul(state.model,M4.trs(station.at,station.yaw,0,0));
  setU(P,'uModel',tray); draw(P,trays[state.ship.id]??=fittedTray(station),render);
  for (const kind of kept) {
    const place=keepsakes.indexOf(kind);
    if (place<0) continue;
    const [x,z]=cell(place), mesh=meshes[kind]??=Object.assign(new MeshBuilder(),keepsakeShape(kind)).build();
    setU(P,'uModel',M4.mul(tray,M4.trs([x,.010,z],.5+1.9*place,0,0))); draw(P,mesh,render);
  }
  setU(P,'uModel',state.model);
}
